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
    vi.restoreAllMocks();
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
    expect(videos.isAdding("v1")).toBe(true);
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    resolveFirstFetch({
      blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
      ok: true,
    } as Response);
    await vi.waitFor(
      () => {
        expect(videos.isAdding("v1")).toBe(false);
      },
      { interval: 1 }
    );
    expect(uploadSpy).not.toHaveBeenCalled();

    // 2. Host returns rejected URL -> fails with invalid.imageUrl and whole play.failedSaid template.
    videos.choosePlay("v1", "on");
    await vi.advanceTimersByTimeAsync(600);
    await vi.waitFor(
      () => {
        expect(videos.failureOf("v1")).toBe("invalid.imageUrl");
      },
      { interval: 1 }
    );
    expect(uploadSpy).toHaveBeenCalledOnce();
    expect(announcements.at(-1)).toBe(
      'play.failedSaid:{"reason":"invalid.imageUrl"}'
    );

    // 3. Forced recovery with an unchanged thumbnail URL clears the failure and retries drawing.
    videos.wantPlay("v1");
    expect(videos.failureOf("v1")).toBeUndefined();
    await vi.waitFor(
      () => {
        expect(uploadSpy).toHaveBeenCalledTimes(2);
      },
      { interval: 1 }
    );
  });

  it("does not arm wanted or stay adding when choosing On the picture without a thumbnail", async () => {
    vi.useFakeTimers();
    stubCanvasApis();
    const fetchSpy = vi.fn<() => Promise<Response>>(() =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    vi.stubGlobal("fetch", fetchSpy);
    const requestUpdate = vi.fn<() => void>();
    let doc = docWithVideo({
      play: "below",
      url: "https://video.example/1",
    });
    const videos = createVideos({
      announcements: { say: () => {} },
      apply: () => ({ ok: true, operations: [] }) as never,
      email: () => doc,
      requestUpdate,
      text: (id) => id,
      uploadImage: () => () =>
        Promise.resolve({ url: "https://cdn.example/p.png" }),
    });

    videos.choosePlay("v1", "on");
    expect(videos.isAdding("v1")).toBe(false);
    expect(requestUpdate).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(600);
    // Adding a thumbnail later must not unexpectedly start drawing.
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/new.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("aborts an in-flight redraw when Undo restores play on with playThumbnail, without a false failure", async () => {
    stubCanvasApis();
    vi.stubGlobal("fetch", () =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    let resolveUpload!: (value: { url: string }) => void;
    let capturedSignal: AbortSignal | undefined;
    const uploadSpy = vi.fn<
      (file: File, options: { signal: AbortSignal }) => Promise<{ url: string }>
    >((_file, { signal }) => {
      capturedSignal = signal;
      // oxlint-disable-next-line promise/avoid-new -- Deferred upload resolved by the test.
      return new Promise((resolve) => {
        resolveUpload = resolve;
      });
    });

    let doc = docWithVideo({
      play: "on",
      playThumbnail: "https://cdn.example/play-1.png",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    const announcements: string[] = [];
    const apply = vi.fn<() => { ok: true }>(() => ({ ok: true }));
    const videos = createVideos({
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      apply: apply as never,
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => uploadSpy,
    });

    // Thumbnail changes -> triggers redraw for 2.png.
    videos.willChange("v1", { thumbnail: "https://thumbs.example/2.png" });
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await vi.waitFor(
      () => {
        expect(uploadSpy).toHaveBeenCalledOnce();
      },
      { interval: 1 }
    );

    // Undo restores the previous state that already has play "on" and playThumbnail.
    doc = docWithVideo({
      play: "on",
      playThumbnail: "https://cdn.example/play-1.png",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    expect(capturedSignal?.aborted).toBe(true);

    // Late upload resolution must not record a failure or announce play.failedSaid.
    resolveUpload({ url: "https://cdn.example/play-2.png" });
    await Promise.resolve();
    await Promise.resolve();
    expect(videos.failureOf("v1")).toBeUndefined();
    expect(announcements).not.toContain("play.failedSaid");
    expect(apply).not.toHaveBeenCalled();
  });

  it("cleans up quietly when thumbnail changes before uploadImage resolves", async () => {
    stubCanvasApis();
    vi.stubGlobal("fetch", () =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    let resolveUpload!: (value: { url: string }) => void;
    const uploadSpy = vi.fn<() => Promise<{ url: string }>>(
      () =>
        // oxlint-disable-next-line promise/avoid-new -- Deferred upload resolved by the test.
        new Promise((resolve) => {
          resolveUpload = resolve;
        })
    );
    let doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    const announcements: string[] = [];
    const videos = createVideos({
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      apply: () => ({ ok: true }) as never,
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => uploadSpy,
    });

    videos.wantPlay("v1");
    await vi.waitFor(
      () => {
        expect(uploadSpy).toHaveBeenCalledOnce();
      },
      { interval: 1 }
    );

    // Thumbnail changes before upload resolves without calling onChange().
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    resolveUpload({ url: "https://cdn.example/play-1.png" });
    await Promise.resolve();
    await Promise.resolve();
    expect(videos.isAdding("v1")).toBe(false);
    expect(videos.failureOf("v1")).toBeUndefined();
    expect(announcements).not.toContain("play.failedSaid");
  });

  it("closes the decoded ImageBitmap even when OffscreenCanvas has no 2D context", async () => {
    const close = vi.fn<() => void>();
    vi.stubGlobal("createImageBitmap", () =>
      Promise.resolve({ close, height: 2, width: 2 })
    );
    vi.stubGlobal("OffscreenCanvas", MockOffscreenCanvas);
    vi.spyOn(MockOffscreenCanvas.prototype, "getContext").mockReturnValue(
      null as never
    );
    vi.stubGlobal("fetch", () =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    const doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    const videos = createVideos({
      announcements: { say: () => {} },
      apply: () => ({ ok: true }) as never,
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => () =>
        Promise.resolve({ url: "https://cdn.example/p.png" }),
    });

    videos.wantPlay("v1");
    await vi.waitFor(
      () => {
        expect(videos.failureOf("v1")).toBe("play.cantDrawThis");
      },
      { interval: 1 }
    );
    expect(close).toHaveBeenCalledOnce();
  });

  it("invalidates in-flight fillThumbnail calls when clear() runs", async () => {
    let resolveDecode!: () => void;
    const DeferredImage = function DeferredImage(
      this: Record<string, unknown>
    ) {
      this.naturalWidth = 1280;
      this.src = "";
      this.decode = () =>
        // oxlint-disable-next-line promise/avoid-new -- Deferred decode resolved by the test.
        new Promise<void>((resolve) => {
          resolveDecode = resolve;
        });
    };
    vi.stubGlobal("Image", DeferredImage);
    const link = "https://www.youtube.com/watch?v=q8Ln2kXa_-9";
    const doc = docWithVideo({ play: "below", url: link });
    const apply = vi.fn<() => { ok: true }>(() => ({ ok: true }));
    const videos = createVideos({
      announcements: { say: () => {} },
      apply: apply as never,
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => {},
    });

    const pending = videos.fillThumbnail("v1", link);
    videos.clear();
    resolveDecode();
    await pending;
    expect(apply).not.toHaveBeenCalled();
  });

  it("clear() cancels a pending choosePlay timer and forgets wanted state on document replacement", async () => {
    vi.useFakeTimers();
    stubCanvasApis();
    const fetchSpy = vi.fn<() => Promise<Response>>(() =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    vi.stubGlobal("fetch", fetchSpy);
    const uploadSpy = vi.fn<() => Promise<{ url: string }>>(() =>
      Promise.resolve({ url: "https://cdn.example/play.png" })
    );
    let doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/1.png",
      url: "https://video.example/1",
    });
    const videos = createVideos({
      announcements: { say: () => {} },
      apply: () => ({ ok: true, operations: [] }) as never,
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => uploadSpy,
    });

    // Disconnect / reload cancels a scheduled choosePlay("on") draw timer.
    videos.choosePlay("v1", "on");
    expect(videos.isAdding("v1")).toBe(true);
    videos.clear();
    expect(videos.isAdding("v1")).toBe(false);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Replacing the document with another Video sharing the same block ID after
    // clear() does not bake a play button on onChange().
    doc = docWithVideo({
      play: "on",
      thumbnail: "https://thumbs.example/2.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it("cancelWant() drops wanted state after a refused thumbnail change so later updates do not draw", async () => {
    stubCanvasApis();
    const fetchSpy = vi.fn<() => Promise<Response>>(() =>
      Promise.resolve({
        blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
        ok: true,
      } as Response)
    );
    vi.stubGlobal("fetch", fetchSpy);
    const uploadSpy = vi.fn<() => Promise<{ url: string }>>(() =>
      Promise.resolve({ url: "https://cdn.example/play.png" })
    );
    let doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/unreadable.png",
      url: "https://video.example/1",
    });
    const videos = createVideos({
      announcements: { say: () => {} },
      apply: () => ({ ok: true, operations: [] }) as never,
      email: () => doc,
      requestUpdate: () => {},
      text: (id) => id,
      uploadImage: () => uploadSpy,
    });

    // Forced recovery upload (wantPlay=true) whose returned URL is refused by core.
    videos.willChange(
      "v1",
      { thumbnail: "https://thumbs.example/bad.png" },
      true
    );
    videos.cancelWant("v1");
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/readable.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(uploadSpy).not.toHaveBeenCalled();

    // Refused thumbnail change while play is "on" must not leave stale wanted state on undo.
    doc = docWithVideo({
      play: "on",
      playThumbnail: "https://cdn.example/play.png",
      thumbnail: "https://thumbs.example/readable.png",
      url: "https://video.example/1",
    });
    videos.willChange("v1", { thumbnail: "not a url" });
    videos.cancelWant("v1");
    doc = docWithVideo({
      play: "below",
      thumbnail: "https://thumbs.example/readable.png",
      url: "https://video.example/1",
    });
    videos.onChange();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(uploadSpy).not.toHaveBeenCalled();
  });
});
