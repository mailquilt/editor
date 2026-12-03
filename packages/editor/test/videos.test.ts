import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createVideos, youTubeId } from "../src/videos.js";

describe(youTubeId, () => {
  it.each([
    ["a watch link", "https://www.youtube.com/watch?v=q8Ln2kXa_-9&t=42"],
    [
      "a phone's watch link",
      "https://m.youtube.com/watch?feature=x&v=q8Ln2kXa_-9",
    ],
    ["a short link", "https://youtu.be/q8Ln2kXa_-9?si=abc"],
    ["a Short", "https://youtube.com/shorts/q8Ln2kXa_-9"],
    ["an embed link", "https://www.youtube-nocookie.com/embed/q8Ln2kXa_-9"],
    ["a live link", "https://www.youtube.com/live/q8Ln2kXa_-9"],
    ["a YouTube Music link", "https://music.youtube.com/watch?v=q8Ln2kXa_-9"],
  ])("finds the video in %s", (_name, url) => {
    expect(youTubeId(url)).toBe("q8Ln2kXa_-9");
  });

  it.each([
    ["another site", "https://vimeo.com/824190553"],
    ["a channel", "https://www.youtube.com/@northbound"],
    ["a Merge Tag", "{{video_url}}"],
    [
      "a site that only ends like YouTube",
      "https://notyoutube.com/watch?v=q8Ln2kXa_-9",
    ],
    [
      "a watch link with a short video ID",
      "https://www.youtube.com/watch?v=q8Ln2kXa_-",
    ],
  ])("finds no video in %s", (_name, url) => {
    expect(youTubeId(url)).toBeUndefined();
  });
});

const docWithVideo = (props: Record<string, unknown>): BlocksDocument => ({
  ...createEmail(),
  rows: [
    {
      columns: [
        {
          blocks: [{ id: "v1", props: props as never, type: "video" }],
          id: "c1",
          props: {},
          width: 100,
        },
      ],
      id: "r1",
      props: {},
    },
  ],
});

class MockOffscreenCanvas {
  readonly #type = "image/png";

  convertToBlob() {
    return Promise.resolve(new Blob(["png"], { type: this.#type }));
  }

  getContext() {
    return {
      arc: () => {},
      beginPath: () => {},
      closePath: () => {},
      drawImage: () => {},
      fill: () => {},
      fillStyle: this.#type,
      lineTo: () => {},
      lineWidth: 1,
      moveTo: () => {},
      stroke: () => {},
      strokeStyle: "",
    };
  }
}

const stubCanvasApis = () => {
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({
      close: () => {},
      height: 2,
      width: 2,
    })
  );
  vi.stubGlobal("OffscreenCanvas", MockOffscreenCanvas);
};

describe(createVideos, () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ignores clearing thumbnail (null) in willChange and drops wanted when uploadImage is missing", async () => {
    stubCanvasApis();
    const fetchSpy = vi.fn<() => Promise<Response>>(() =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    vi.stubGlobal("fetch", fetchSpy);
    let doc = docWithVideo({
      play: "on",
      playThumbnail: "https://cdn.example/play.png",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    let uploadImage:
      | ((
          file: File,
          options: { signal: AbortSignal }
        ) => Promise<{ url: string }>)
      | undefined;

    const videos = createVideos({
      announcements: { say: () => {} },
      apply: (_id, props) => {
        const current = doc.rows[0]?.columns[0]?.blocks[0]?.props as Record<
          string,
          unknown
        >;
        doc = docWithVideo({ ...current, ...props });
        return { ok: true, operations: [] } as never;
      },
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => uploadImage,
    });

    // Clearing thumbnail (`null`) must not arm `wanted`.
    videos.willChange("v1", { thumbnail: null });
    doc = docWithVideo({ play: "below", url: "https://video.example/1" });
    videos.onChange();

    const uploadSpy = vi.fn<() => Promise<{ url: string }>>(() =>
      Promise.resolve({ url: "https://cdn.example/out.png" })
    );
    uploadImage = uploadSpy;
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Choosing "On the picture" / wantPlay without an uploader drops `wanted`
    // so adding an uploader and changing thumbnail later doesn't draw.
    uploadImage = undefined;
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    videos.wantPlay("v1");
    videos.onChange();
    await Promise.resolve();
    uploadImage = uploadSpy;
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/3.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("checks currency/thumbnail after drawnCopy before calling uploadImage, and reports invalid.imageUrl and play.failedSaid", async () => {
    vi.useFakeTimers();
    stubCanvasApis();
    let resolveFirstFetch!: (value: Response) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred fetch resolved by the test.
    const firstFetchPromise = new Promise<Response>((resolve) => {
      resolveFirstFetch = resolve;
    });
    let fetchCount = 0;
    vi.stubGlobal("fetch", () => {
      fetchCount += 1;
      return fetchCount === 1
        ? firstFetchPromise
        : Promise.resolve({
            blob: () =>
              Promise.resolve(new Blob(["png"], { type: "image/png" })),
            ok: true,
          } as Response);
    });

    let doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    const announcements: string[] = [];
    const uploadSpy = vi.fn<() => Promise<{ url: string }>>(() =>
      Promise.resolve({ url: "/relative.png" })
    );
    const videos = createVideos({
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      apply: () => ({
        code: "invalidProps",
        ok: false,
        reason: "bad image URL",
      }),
      email: () => doc,
      requestUpdate: () => {},
      text: (id, values) => (values ? `${id}:${JSON.stringify(values)}` : id),
      uploadImage: () => uploadSpy,
    });

    // 1. Thumbnail changes while drawnCopy fetch is in flight -> uploadImage must NOT be called.
    videos.choosePlay("v1", "on");
    await vi.advanceTimersByTimeAsync(600);
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    resolveFirstFetch({
      blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
      ok: true,
    } as Response);
    await Promise.resolve();
    await Promise.resolve();
    expect(uploadSpy).not.toHaveBeenCalled();

    // 2. Host returns rejected URL -> fails with invalid.imageUrl and whole play.failedSaid template.
    videos.choosePlay("v1", "on");
    await vi.advanceTimersByTimeAsync(600);
    await vi.waitFor(() => {
      expect(videos.failureOf("v1")).toBe("invalid.imageUrl");
    });
    expect(uploadSpy).toHaveBeenCalledOnce();
    expect(announcements.at(-1)).toBe(
      'play.failedSaid:{"reason":"invalid.imageUrl"}'
    );

    // 3. Forced recovery with an unchanged thumbnail URL clears the failure and retries drawing.
    videos.wantPlay("v1");
    expect(videos.failureOf("v1")).toBeUndefined();
    await vi.waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledTimes(2);
    });
  });
});
