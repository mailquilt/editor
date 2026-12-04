import type { Block, BlocksDocument, EmailStyle } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { hexOfHsv, hsvOf, ownValuesOf, reachOf } from "../src/email-style.js";

describe("a color in the picker", () => {
  it("is read as hue, saturation and brightness from any color core takes", () => {
    expect(hsvOf("#ff0000")).toStrictEqual({ h: 0, s: 1, v: 1 });
    expect(hsvOf("#0f0")).toStrictEqual({ h: 120, s: 1, v: 1 });
    expect(hsvOf("rgb(0, 0, 255)")).toStrictEqual({ h: 240, s: 1, v: 1 });
    expect(hsvOf("#808080")).toStrictEqual({ h: 0, s: 0, v: 128 / 255 });
  });

  it("has no color to show when it's not one core takes", () => {
    expect(hsvOf("red")).toBeUndefined();
  });

  it("is written back as #rrggbb", () => {
    expect(hexOfHsv({ h: 0, s: 1, v: 1 })).toBe("#ff0000");
    expect(hexOfHsv({ h: 210, s: 0.5, v: 0.8 })).toBe("#6699cc");
    expect(hexOfHsv({ h: 360, s: 1, v: 1 })).toBe("#ff0000");
    expect(hexOfHsv({ h: 0, s: 0, v: 0 })).toBe("#000000");
  });
});

const paragraph = (
  text: string,
  marks?: { attrs: { href: string }; type: "link" }[]
) => ({
  content: [
    {
      content: [{ marks, text, type: "text" as const }],
      type: "paragraph" as const,
    },
  ],
  type: "doc" as const,
});

/**
 * Row a, without a color of its own: a Heading 1, a Heading 1 at 36px of its
 * own color, a Heading 2, Text, Text with a link, Text of its own color and size,
 * and two Buttons, one with its own fill and corners. Row b has its own color
 * and an Image.
 */
const email = (style: EmailStyle = {}): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "h1",
              props: { content: paragraph("A"), level: 1 },
              type: "heading",
            },
            {
              id: "h1Own",
              props: {
                color: "#b5652b",
                content: paragraph("B"),
                fontSize: 36,
                level: 1,
              },
              type: "heading",
            },
            {
              id: "h2",
              props: { content: paragraph("C"), level: 2 },
              type: "heading",
            },
            { id: "text", props: { content: paragraph("D") }, type: "text" },
            {
              id: "link",
              props: {
                content: paragraph("E", [
                  { attrs: { href: "https://a.example" }, type: "link" },
                ]),
              },
              type: "text",
            },
            {
              id: "textOwn",
              props: {
                color: "#112233",
                content: paragraph("F", [
                  { attrs: { href: "https://a.example" }, type: "link" },
                ]),
                fontSize: 18,
              },
              type: "text",
            },
            { id: "button", props: { label: "G" }, type: "button" },
            {
              id: "buttonOwn",
              props: {
                backgroundColor: "#445566",
                borderRadius: 12,
                label: "H",
              },
              type: "button",
            },
          ],
          id: "column-a",
          props: {},
          width: 100,
        },
      ],
      id: "row-a",
      props: {},
    },
    {
      columns: [
        {
          blocks: [{ id: "image", props: {}, type: "image" }],
          id: "column-b",
          props: {},
          width: 100,
        },
      ],
      id: "row-b",
      props: { backgroundColor: "#00ff00" },
    },
  ],
  settings: {
    backgroundColor: "#ffffff",
    fontFamily: "Arial",
    style,
    width: 600,
  },
  version: 4,
});

describe("what an Email style setting reaches", () => {
  it.each([
    ["backgroundColor", [], []],
    ["emailBackgroundColor", ["row-a"], [["row-b", "#00ff00"]]],
    [
      "textColor",
      ["h1", "h2", "text", "link"],
      [
        ["h1Own", "#b5652b"],
        ["textOwn", "#112233"],
      ],
    ],
    ["linkColor", ["link"], [["textOwn", "#112233"]]],
    ["buttonBackgroundColor", ["button"], [["buttonOwn", "#445566"]]],
    ["heading1FontSize", ["h1"], [["h1Own", 36]]],
    ["heading2FontSize", ["h2"], []],
    [
      "textFontSize",
      ["text", "link", "button", "buttonOwn"],
      [["textOwn", 18]],
    ],
    ["headingFontFamily", ["h1", "h1Own", "h2"], []],
    ["buttonBorderRadius", ["button"], [["buttonOwn", 12]]],
  ] as const)(
    "%s changes %j and leaves %j their own",
    (key, changes, keeps) => {
      expect(reachOf(key, email())).toStrictEqual({
        changes,
        keeps: keeps.map(([id, value]) => ({ id, value })),
      });
    }
  );

  it("Text color leaves out text that's all links while Email style sets the links' color", () => {
    expect(
      reachOf("textColor", email({ linkColor: "#0000ff" })).changes
    ).toStrictEqual(["h1", "h2", "text"]);
  });

  it("Text color still reaches a List of links, whose markers take it", () => {
    const value = email({ linkColor: "#0000ff" });
    value.rows[0]?.columns[0]?.blocks.push({
      id: "list",
      props: {
        content: {
          content: [
            {
              content: [
                {
                  content: [
                    paragraph("F", [
                      { attrs: { href: "https://a.example" }, type: "link" },
                    ]).content[0],
                  ],
                  type: "listItem",
                },
              ],
              type: "bulletList",
            },
          ],
          type: "doc",
        },
      },
      type: "text",
    } as Block);

    expect(reachOf("textColor", value).changes).toContain("list");
  });

  it("the body font reaches Headings only while they have no font of their own", () => {
    const body = ["text", "link", "textOwn", "button", "buttonOwn"];
    expect(reachOf("fontFamily", email()).changes).toStrictEqual([
      "h1",
      "h1Own",
      "h2",
      "text",
      "link",
      "textOwn",
      "button",
      "buttonOwn",
    ]);
    expect(
      reachOf("fontFamily", email({ headingFontFamily: "Georgia" })).changes
    ).toStrictEqual(body);
  });
});

/** The email above, with a Menu and one with a color and size of its own. */
const withMenus = () => {
  const value = email();
  value.rows[0]?.columns[0]?.blocks.push(
    { id: "menu", props: { links: [] }, type: "menu" },
    {
      id: "menuOwn",
      props: { color: "#3b2a20", fontSize: 13, links: [] },
      type: "menu",
    }
  );
  return value;
};

describe("what an Email style setting reaches in a Menu", () => {
  it.each(["textColor", "textFontSize", "fontFamily"] as const)(
    "%s changes a Menu without a value of its own",
    (key) => {
      expect(reachOf(key, withMenus()).changes).toContain("menu");
    }
  );

  it("its own color and size win, as the Style panel says", () => {
    expect(reachOf("textColor", withMenus()).keeps).toContainEqual({
      id: "menuOwn",
      value: "#3b2a20",
    });
    expect(
      ownValuesOf(
        {
          id: "m",
          props: { color: "#3b2a20", fontSize: 13, links: [] },
          type: "menu",
        },
        {}
      )
    ).toStrictEqual([
      { key: "textFontSize", own: 13, prop: "fontSize", shared: 16 },
      { key: "textColor", own: "#3b2a20", prop: "color", shared: "#000000" },
    ]);
  });
});

/** The email above, with a Video whose line shows, one with a color of its own, and one with no line. */
const withVideos = (style: EmailStyle = {}) => {
  const value = email(style);
  value.rows[0]?.columns[0]?.blocks.push(
    { id: "video", props: {}, type: "video" },
    { id: "videoOwn", props: { color: "#9a4a1c" }, type: "video" },
    { id: "videoNoLine", props: { play: "none" }, type: "video" }
  );
  return value;
};

describe("what an Email style setting reaches in a Video", () => {
  it.each(["linkColor", "textColor", "textFontSize", "fontFamily"] as const)(
    "%s changes the line of a Video without a color of its own, and no Video without a line",
    (key) => {
      const { changes } = reachOf(key, withVideos());
      expect(changes).toContain("video");
      expect(changes).not.toContain("videoNoLine");
    }
  );

  it("the links' color keeps a Video's own color, and takes the text's place", () => {
    expect(reachOf("linkColor", withVideos()).keeps).toContainEqual({
      id: "videoOwn",
      value: "#9a4a1c",
    });
    expect(
      reachOf("textColor", withVideos({ linkColor: "#0000ff" })).changes
    ).not.toContain("video");
  });
});

/** A Block of the email above, by its ID. */
const blockOf = (id: string) => {
  const found = email().rows[0]?.columns[0]?.blocks.find(
    (block) => block.id === id
  );
  if (!found) {
    throw new Error(id);
  }
  return found;
};

describe("a Block's own values", () => {
  it("are each value it sets over Email style, against what Email style gives every other", () => {
    expect(ownValuesOf(blockOf("h1Own"), {})).toStrictEqual([
      { key: "heading1FontSize", own: 36, prop: "fontSize", shared: 32 },
      { key: "textColor", own: "#b5652b", prop: "color", shared: "#000000" },
    ]);
    expect(
      ownValuesOf(blockOf("textOwn"), {
        textColor: "#2b1d14",
        textFontSize: 17,
      })
    ).toStrictEqual([
      { key: "textFontSize", own: 18, prop: "fontSize", shared: 17 },
      { key: "textColor", own: "#112233", prop: "color", shared: "#2b1d14" },
    ]);
    expect(ownValuesOf(blockOf("buttonOwn"), {})).toStrictEqual([
      {
        key: "buttonBackgroundColor",
        own: "#445566",
        prop: "backgroundColor",
        shared: "#2563eb",
      },
      { key: "buttonBorderRadius", own: 12, prop: "borderRadius", shared: 3 },
    ]);
  });

  it("leave out a value the same as Email style's, however it's written", () => {
    expect(
      ownValuesOf(blockOf("h1Own"), {
        heading1FontSize: 36,
        textColor: "#B5652B",
      })
    ).toStrictEqual([]);
  });

  it("are none for a Block that sets nothing", () => {
    expect(ownValuesOf(blockOf("h1"), {})).toStrictEqual([]);
  });

  it("includes a Video's own line color as text or links color, and ignores Videos without a line", () => {
    expect(
      ownValuesOf({ id: "v", props: { color: "#9a4a1c" }, type: "video" }, {})
    ).toStrictEqual([
      { key: "textColor", own: "#9a4a1c", prop: "color", shared: "#000000" },
    ]);
    expect(
      ownValuesOf(
        { id: "v", props: { color: "#9a4a1c" }, type: "video" },
        { linkColor: "#0000ff" }
      )
    ).toStrictEqual([
      { key: "linkColor", own: "#9a4a1c", prop: "color", shared: "#0000ff" },
    ]);
    expect(
      ownValuesOf(
        { id: "v", props: { color: "#9a4a1c", play: "none" }, type: "video" },
        { linkColor: "#0000ff" }
      )
    ).toStrictEqual([]);
  });

  it("treats Text and Heading own colors as overriding Links color when links have a shared color", () => {
    const style = { linkColor: "#0000ff", textColor: "#2b1d14" };
    // All-links text uses linkColor in REACHES, not textColor.
    expect(reachOf("textColor", email(style)).keeps).toStrictEqual([
      { id: "h1Own", value: "#b5652b" },
    ]);
    expect(reachOf("linkColor", email(style)).keeps).toStrictEqual([
      { id: "textOwn", value: "#112233" },
    ]);
    expect(ownValuesOf(blockOf("textOwn"), style)).toStrictEqual([
      { key: "textFontSize", own: 18, prop: "fontSize", shared: 16 },
      { key: "linkColor", own: "#112233", prop: "color", shared: "#0000ff" },
    ]);

    // A mixed paragraph containing text + a link still shares linkColor.
    const mixedHeading: Block = {
      id: "hMixed",
      props: {
        color: "#2b1d14",
        content: {
          content: [
            {
              content: [
                { text: "See ", type: "text" },
                {
                  marks: [
                    { attrs: { href: "https://a.example" }, type: "link" },
                  ],
                  text: "more",
                  type: "text",
                },
              ],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
        level: 2,
      },
      type: "heading",
    };
    expect(ownValuesOf(mixedHeading, style)).toStrictEqual([
      { key: "linkColor", own: "#2b1d14", prop: "color", shared: "#0000ff" },
    ]);
  });

  it("keeps rgba alpha differences as distinct from solid colors", () => {
    expect(
      ownValuesOf(
        {
          id: "tAlpha",
          props: {
            color: "rgba(0, 0, 0, 0.5)",
            content: paragraph("Half"),
          },
          type: "text",
        },
        { textColor: "#000000" }
      )
    ).toStrictEqual([
      {
        key: "textColor",
        own: "rgba(0, 0, 0, 0.5)",
        prop: "color",
        shared: "#000000",
      },
    ]);
  });

  it("reads Phone values when evaluating reaches in Phone view", () => {
    const doc = email();
    doc.rows[0]?.columns[0]?.blocks.push(
      {
        id: "textPhoneSize",
        props: { content: paragraph("Phone"), phone: { fontSize: 20 } },
        type: "text",
      },
      {
        id: "buttonPhoneSize",
        props: { label: "Tap", phone: { fontSize: 18 } },
        type: "button",
      }
    );

    expect(reachOf("textFontSize", doc, "desktop").changes).toContain(
      "buttonPhoneSize"
    );
    const phoneReach = reachOf("textFontSize", doc, "phone");
    expect(phoneReach.changes).not.toContain("buttonPhoneSize");
    expect(phoneReach.keeps).toContainEqual({
      id: "buttonPhoneSize",
      value: 18,
    });
    expect(phoneReach.keeps).toContainEqual({ id: "textPhoneSize", value: 20 });
  });

  it("reports Phone-only overrides as own values in Phone view only", () => {
    const button: Block = {
      id: "buttonPhoneSize",
      props: { label: "Tap", phone: { fontSize: 18 } },
      type: "button",
    };

    expect(ownValuesOf(button, {}, "desktop")).toStrictEqual([]);
    expect(ownValuesOf(button, {}, "phone")).toStrictEqual([
      {
        key: "textFontSize",
        own: 18,
        phone: true,
        prop: "fontSize",
        shared: 16,
      },
    ]);
  });

  it("excludes Rows and Blocks hidden on the active device from reachOf", () => {
    const doc: BlocksDocument = {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "inDesktopRow",
                  props: { content: paragraph("Desktop row") },
                  type: "text",
                },
              ],
              id: "c-desktop",
              props: {},
              width: 100,
            },
          ],
          id: "rowDesktopOnly",
          props: { showOn: "desktop" },
        },
        {
          columns: [
            {
              blocks: [
                {
                  id: "blockDesktopOnly",
                  props: {
                    content: paragraph("Desktop block"),
                    showOn: "desktop",
                  },
                  type: "text",
                },
                {
                  id: "blockPhoneOnly",
                  props: {
                    content: paragraph("Phone block"),
                    showOn: "phone",
                  },
                  type: "text",
                },
                {
                  id: "blockBoth",
                  props: { content: paragraph("Both") },
                  type: "text",
                },
              ],
              id: "c-both",
              props: {},
              width: 100,
            },
          ],
          id: "rowBoth",
          props: {},
        },
      ],
      settings: {
        backgroundColor: "#ffffff",
        fontFamily: "Arial, sans-serif",
        language: "en",
        width: 600,
      },
      version: 4,
    };

    expect(
      reachOf("emailBackgroundColor", doc, "desktop").changes
    ).toStrictEqual(["rowDesktopOnly", "rowBoth"]);
    expect(reachOf("emailBackgroundColor", doc, "phone").changes).toStrictEqual(
      ["rowBoth"]
    );
    expect(reachOf("textColor", doc, "desktop").changes).toStrictEqual([
      "inDesktopRow",
      "blockDesktopOnly",
      "blockBoth",
    ]);
    expect(reachOf("textColor", doc, "phone").changes).toStrictEqual([
      "blockPhoneOnly",
      "blockBoth",
    ]);
  });
});
