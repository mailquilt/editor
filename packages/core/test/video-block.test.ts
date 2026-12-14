import { describe, expect, it } from "vitest";

import { createEditor, createEmail } from "../src/index.js";
import type { BlocksDocument } from "../src/index.js";
import {
  blockSettingsFields,
  playMarkColor,
  videoAlt,
  videoLook,
  videoShown,
} from "../src/internal.js";

const withVideo = (): BlocksDocument => {
  const document = createEmail();
  const column = document.rows[0]?.columns[0];
  if (column) {
    column.blocks = [{ id: "video-1", props: {}, type: "video" }];
  }
  return document;
};

const propsOf = (document: BlocksDocument) =>
  document.rows[0]?.columns[0]?.blocks[0]?.props;

const setProps = (props: Record<string, unknown>) => {
  const editor = createEditor({ document: withVideo() });
  const result = editor.apply({
    blockId: "video-1",
    props,
    type: "updateBlockProps",
  });
  return { document: editor.getDocument(), result };
};

const fieldKeys = (props: Record<string, unknown>) =>
  blockSettingsFields({ props, type: "video" }).map(({ key }) => key);

describe("Video Block", () => {
  it("stores its link, thumbnail, alt text, play button and line", () => {
    const props = {
      alt: "Roaster tipping beans",
      color: "#9a4a1c",
      label: "Watch {{first_name}}'s roast",
      play: "on",
      playThumbnail: "https://cdn.example.com/q8Ln2kXa-play.jpg",
      thumbnail: "https://i.ytimg.com/vi/q8Ln2kXa/maxresdefault.jpg",
      url: "https://www.youtube.com/watch?v=q8Ln2kXa",
    };

    const { document, result } = setProps(props);

    expect(result).toStrictEqual({ ok: true });
    expect(propsOf(document)).toStrictEqual(props);
  });

  it("has nothing set when it's new", () => {
    const editor = createEditor({ document: createEmail() });
    const columnId = editor.getDocument().rows[0]?.columns[0]?.id ?? "";

    editor.apply({
      blockType: "video",
      columnId,
      index: 0,
      type: "insertBlock",
    });

    expect(propsOf(editor.getDocument())).toStrictEqual({});
  });

  it.each([
    [
      "a link the link allowlist refuses",
      // oxlint-disable-next-line no-script-url -- What's being refused.
      { url: "javascript:alert(1)" },
      /url/u,
    ],
    [
      "a thumbnail the image allowlist refuses",
      { thumbnail: "data:image/png;base64,AAAA" },
      /thumbnail/u,
    ],
    ["a blank line", { label: " " }, /blank/u],
    ["a play button it doesn't have", { play: "over" }, /play/u],
  ])("refuses %s", (_name, props, reason) => {
    expect(setProps(props).result).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(reason),
    });
  });

  it.each([
    [
      "forgets the copy drawn on the old thumbnail",
      { play: "none" },
      { play: "none", thumbnail: "https://a.co/new.jpg" },
    ],
    [
      "shows the line until a play button is drawn on the new one",
      { play: "on" },
      { play: "below", thumbnail: "https://a.co/new.jpg" },
    ],
  ])("given a new thumbnail, %s", (_name, before, after) => {
    const editor = createEditor({ document: withVideo() });
    const apply = (props: Record<string, unknown>) =>
      editor.apply({
        blockId: "video-1",
        props: props as never,
        type: "updateBlockProps",
      });
    apply({
      ...before,
      playThumbnail: "https://a.co/p.jpg",
      thumbnail: "https://a.co/old.jpg",
    });

    apply({ thumbnail: "https://a.co/new.jpg" });

    expect(propsOf(editor.getDocument())).toStrictEqual(after);
  });

  it("leaves the play button on when clearing a thumbnail it doesn't have", () => {
    const editor = createEditor({ document: withVideo() });
    const apply = (props: Record<string, unknown>) =>
      editor.apply({
        blockId: "video-1",
        props: props as never,
        type: "updateBlockProps",
      });
    apply({ play: "on" });

    apply({ thumbnail: null });

    expect(propsOf(editor.getDocument())).toMatchObject({ play: "on" });
  });

  it("keeps a copy given with the new thumbnail", () => {
    const props = {
      play: "on" as const,
      playThumbnail: "https://a.co/p2.jpg",
      thumbnail: "https://a.co/new.jpg",
    };
    const editor = createEditor({ document: withVideo() });
    editor.apply({
      blockId: "video-1",
      props: {
        ...props,
        playThumbnail: "https://a.co/p.jpg",
        thumbnail: "https://a.co/old.jpg",
      },
      type: "updateBlockProps",
    });

    editor.apply({ blockId: "video-1", props, type: "updateBlockProps" });

    expect(propsOf(editor.getDocument())).toStrictEqual(props);
  });

  it("resets play from on to below when a new thumbnail passes playThumbnail: null, and undoes in one step", () => {
    const editor = createEditor({ document: withVideo() });
    const apply = (props: Record<string, unknown>) =>
      editor.apply({
        blockId: "video-1",
        props: props as never,
        type: "updateBlockProps",
      });
    apply({
      play: "on",
      playThumbnail: "https://a.co/p.jpg",
      thumbnail: "https://a.co/old.jpg",
    });
    const before = editor.getDocument();

    expect(
      apply({ playThumbnail: null, thumbnail: "https://a.co/new.jpg" })
    ).toStrictEqual({ ok: true });
    expect(propsOf(editor.getDocument())).toStrictEqual({
      play: "below",
      thumbnail: "https://a.co/new.jpg",
    });

    editor.undo();
    expect(editor.getDocument()).toStrictEqual(before);
  });

  it("keeps an explicit play choice when replacing a thumbnail with playThumbnail: null", () => {
    const editor = createEditor({ document: withVideo() });
    const apply = (props: Record<string, unknown>) =>
      editor.apply({
        blockId: "video-1",
        props: props as never,
        type: "updateBlockProps",
      });
    apply({
      play: "on",
      playThumbnail: "https://a.co/p.jpg",
      thumbnail: "https://a.co/old.jpg",
    });

    expect(
      apply({
        play: "on",
        playThumbnail: null,
        thumbnail: "https://a.co/new.jpg",
      })
    ).toStrictEqual({ ok: true });
    expect(propsOf(editor.getDocument())).toStrictEqual({
      play: "on",
      thumbnail: "https://a.co/new.jpg",
    });
  });

  it("still refuses an invalid non-null playThumbnail given with a new thumbnail", () => {
    const editor = createEditor({ document: withVideo() });
    const apply = (props: Record<string, unknown>) =>
      editor.apply({
        blockId: "video-1",
        props: props as never,
        type: "updateBlockProps",
      });
    apply({
      play: "on",
      playThumbnail: "https://a.co/p.jpg",
      thumbnail: "https://a.co/old.jpg",
    });

    expect(
      apply({
        playThumbnail: "data:image/png;base64,AAAA",
        thumbnail: "https://a.co/new.jpg",
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(/playThumbnail/u),
    });
  });

  it("has the line's fields only while the line shows", () => {
    expect(fieldKeys({})).toContain("label");
    expect(fieldKeys({ play: "none" })).not.toContain("label");
  });
});

describe(videoLook, () => {
  it("does not draw playThumbnail when thumbnail is missing", () => {
    expect(
      videoLook({
        play: "on",
        playThumbnail: "https://a.co/p.jpg",
        url: "https://a.co/v",
      })
    ).toStrictEqual({ line: true, picture: undefined });
  });
});

describe(videoShown, () => {
  const shown = {
    thumbnail: "https://a.co/t.jpg",
    url: "https://a.co/v",
  };

  it.each([
    ["without a link", { thumbnail: shown.thumbnail }, undefined],
    ["without a thumbnail", { url: shown.url }, undefined],
    [
      "with the line below",
      shown,
      { line: true, picture: shown.thumbnail, url: shown.url },
    ],
    [
      "with the play button drawn on a copy",
      { ...shown, play: "on", playThumbnail: "https://a.co/p.jpg" },
      { line: false, picture: "https://a.co/p.jpg", url: shown.url },
    ],
    [
      "with the line, set on the picture but with no copy drawn",
      { ...shown, play: "on" },
      { line: true, picture: shown.thumbnail, url: shown.url },
    ],
    [
      "with neither",
      { ...shown, play: "none", playThumbnail: "https://a.co/p.jpg" },
      { line: false, picture: shown.thumbnail, url: shown.url },
    ],
  ] as const)(
    "shows a Video %s as the email does",
    (_name, props, expected) => {
      expect(videoShown(props)).toStrictEqual(expected);
    }
  );
});

describe(playMarkColor, () => {
  it.each([
    ["a dark line", "#9a4a1c", "#ffffff"],
    ["a light line", "#fde68a", "#000000"],
    ["a light line written as rgb()", "rgb(255, 255, 255)", "#000000"],
    ["a translucent dark line over white", "rgba(0, 0, 0, 0.2)", "#000000"],
    ["a mostly opaque dark line over white", "rgba(0, 0, 0, 0.8)", "#ffffff"],
  ])("draws the ▶ in the color that reads best on %s", (_name, line, mark) => {
    expect(playMarkColor(line)).toBe(mark);
  });

  it("composites a translucent line over a dark backdrop", () => {
    expect(playMarkColor("rgba(0, 0, 0, 0.2)", "#000000")).toBe("#ffffff");
  });
});

describe(videoAlt, () => {
  it.each([
    [
      "keeps explicit alt text",
      { alt: "Roaster tipping beans" },
      "Roaster tipping beans",
    ],
    ["uses the default label when alt is omitted", {}, "Watch the video"],
    [
      "uses the Video's label when alt is blank",
      { alt: "   ", label: "Watch the roast" },
      "Watch the roast",
    ],
  ] as const)("%s", (_name, props, expected) => {
    expect(videoAlt(props)).toBe(expected);
  });
});
