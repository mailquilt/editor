import { describe, expect, it } from "vitest";

import { createEditor, createEmail, loadDocument } from "../src/index.js";
import type { BlocksDocument, RichTextHeadingDocument } from "../src/index.js";
import { blockSettingsFields, blockStyles } from "../src/internal.js";
import type { BlockProps, SettingsField } from "../src/internal.js";

const emptyText: RichTextHeadingDocument = {
  content: [{ type: "paragraph" }],
  type: "doc",
};

type Level = BlockProps["heading"]["level"];

const withHeading = (props: BlockProps["heading"]): BlocksDocument => {
  const document = createEmail();
  const column = document.rows[0]?.columns[0];
  if (column) {
    column.blocks = [{ id: "heading-1", props, type: "heading" }];
  }
  return document;
};

const setup = () => {
  const document = withHeading({ content: emptyText, level: 1 });
  return { editor: createEditor({ document }) };
};

const propsOf = (document: BlocksDocument) =>
  document.rows[0]?.columns[0]?.blocks[0]?.props;

const fontSizeField = (level: Level) =>
  blockSettingsFields({
    props: { content: emptyText, level },
    type: "heading",
  }).find(({ key }) => key === "fontSize") as SettingsField;

describe("Heading Block", () => {
  it("stores rich text, a level, alignment, color and font size", () => {
    const { editor } = setup();
    const content = {
      content: [
        {
          content: [
            {
              marks: [{ attrs: { href: "{{url}}" }, type: "link" as const }],
              text: "Hello {{first_name}}",
              type: "text" as const,
            },
          ],
          type: "paragraph" as const,
        },
      ],
      type: "doc" as const,
    };

    expect(
      editor.apply({
        blockId: "heading-1",
        props: {
          align: "center",
          color: "#ff0000",
          content,
          fontSize: 40,
          level: 3,
        },
        type: "updateBlockProps",
      })
    ).toStrictEqual({ ok: true });

    expect(propsOf(editor.getDocument())).toStrictEqual({
      align: "center",
      color: "#ff0000",
      content,
      fontSize: 40,
      level: 3,
    });
  });

  it.each([
    ["level 4", { level: 4 }, /level/u],
    ["no level", { level: null }, /level/u],
    [
      "a List",
      {
        content: {
          content: [
            {
              content: [{ content: [{ type: "paragraph" }], type: "listItem" }],
              type: "bulletList",
            },
          ],
          type: "doc",
        },
      },
      /content\.content\.0\.type: /u,
    ],
  ])("refuses %s", (_name, props, reason) => {
    const { editor } = setup();
    const before = editor.getDocument();

    const result = editor.apply({
      blockId: "heading-1",
      props: props as never,
      type: "updateBlockProps",
    });

    expect(result).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(reason),
    });
    expect(editor.getDocument()).toStrictEqual(before);
  });

  it("refuses a saved email with no content", () => {
    // Cast, as its props are wrong on purpose.
    const props = { level: 1 } as BlockProps["heading"];

    expect(loadDocument(withHeading(props))).toStrictEqual({
      code: "invalid-schema",
      ok: false,
      reason: expect.stringMatching(/blocks\.0\.props\.content: /u),
    });
  });

  it("sizes levels 1, 2 and 3 to their default font sizes until a font size is set", () => {
    for (const [level, fontSize, lineHeight] of [
      [1, "32px", "48px"],
      [2, "24px", "36px"],
      [3, "20px", "30px"],
    ] as const) {
      const props = { content: emptyText, level };

      expect(blockStyles({ props, type: "heading" })).toStrictEqual({
        color: "#000000",
        "font-size": fontSize,
        "font-weight": "700",
        "line-height": lineHeight,
        "text-align": "left",
      });
      expect(`${fontSizeField(level).default}px`).toBe(fontSize);
    }
  });
});
