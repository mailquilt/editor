import { describe, expect, it } from "vitest";

import {
  BLOCK_TYPES,
  createEditor,
  createEmail,
  loadDocument,
} from "../src/index.js";
import type { BlocksDocument, BlockType, Operation } from "../src/index.js";
import {
  blockBoxStyles,
  blockSettingsFields,
  blockStyles,
  columnStyles,
  EMAIL_SETTINGS_FIELDS,
  hexColor,
  isSolidColor,
  parseColor,
  phoneValueKeys,
  rowBackground,
  rowSettingsFields,
  rowStyles,
  sameColor,
} from "../src/internal.js";
import type { PhoneValueTarget, SettingsField } from "../src/internal.js";

const setup = () => {
  const document = createEmail();
  const [row] = document.rows;
  const blockId = row?.columns[0]?.blocks[0]?.id as string;
  const editor = createEditor({ document });
  const operations: Operation[][] = [];
  editor.subscribe((step) => operations.push(step));
  return {
    blockId,
    columnId: row?.columns[0]?.id as string,
    editor,
    operations,
    rowId: row?.id as string,
  };
};

const blockProps = (document: BlocksDocument) =>
  document.rows[0]?.columns[0]?.blocks[0]?.props;

describe("Text Block settings", () => {
  it("stores alignment, color and font size, keeping the text", () => {
    const { blockId, editor } = setup();
    const { content } = blockProps(editor.getDocument()) as {
      content: unknown;
    };

    expect(
      editor.apply({
        blockId,
        props: { align: "center", color: "#ff0000", fontSize: 24 },
        type: "updateBlockProps",
      })
    ).toStrictEqual({ ok: true });

    expect(blockProps(editor.getDocument())).toStrictEqual({
      align: "center",
      color: "#ff0000",
      content,
      fontSize: 24,
    });
  });

  it.each([
    ["an unknown alignment", { align: "middle" }, /align/u],
    ["a color that isn't hex or rgb()", { color: "red" }, /color/u],
    ["a font size past the limit", { fontSize: 201 }, /fontSize/u],
  ])("refuses %s", (_name, props, reason) => {
    const { blockId, editor } = setup();

    expect(
      editor.apply({
        blockId,
        props: props as never,
        type: "updateBlockProps",
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(reason),
    });
  });

  it("goes back to the default when a null removes a setting", () => {
    const { blockId, editor } = setup();
    editor.apply({
      blockId,
      props: { color: "#ff0000" },
      type: "updateBlockProps",
    });

    editor.apply({ blockId, props: { color: null }, type: "updateBlockProps" });

    expect(blockProps(editor.getDocument())).not.toHaveProperty("color");
  });

  it("can't remove the text with a null", () => {
    const { blockId, editor } = setup();

    const result = editor.apply({
      blockId,
      props: { content: null },
      type: "updateBlockProps",
    });

    expect(result).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(/content/u),
    });
  });

  it("makes no undo step for a change to the same value", () => {
    const { blockId, editor, operations } = setup();
    const before = editor.getDocument();
    editor.apply({
      blockId,
      props: { color: "#ff0000" },
      type: "updateBlockProps",
    });

    const result = editor.apply({
      blockId,
      props: { color: "#ff0000" },
      type: "updateBlockProps",
    });

    expect(result).toMatchObject({ code: "unchanged", ok: false });
    expect(operations).toHaveLength(1);
    expect(editor.undo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(before);
    expect(editor.canUndo()).toBe(false);
  });

  it("refuses unknown properties set to null across prop and settings Commands", () => {
    const { blockId, columnId, editor, rowId } = setup();

    for (const command of [
      {
        blockId,
        props: { typoKey: null },
        type: "updateBlockProps" as const,
      },
      {
        blockId,
        props: { color: "#111111", typoKey: null },
        type: "updateBlockProps" as const,
      },
      {
        props: { typoKey: null },
        rowId,
        type: "updateRowProps" as const,
      },
      {
        columnId,
        props: { typoKey: null },
        type: "updateColumnProps" as const,
      },
      {
        settings: { typoKey: null },
        type: "updateEmailSettings" as const,
      },
    ]) {
      expect(editor.apply(command as never)).toMatchObject({
        code: "invalidProps",
        ok: false,
      });
    }
  });
});

const fieldKeys = (row: BlocksDocument["rows"][0]) =>
  rowSettingsFields(row).map(({ key }) => key);

describe("Row settings", () => {
  it("sets the background color", () => {
    const { editor, rowId } = setup();

    expect(
      editor.apply({
        props: { backgroundColor: "#00ff00" },
        rowId,
        type: "updateRowProps",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().rows[0]?.props).toStrictEqual({
      backgroundColor: "#00ff00",
    });
  });

  it("stores padding on each side, the devices it shows on and stacking on phones", () => {
    const { editor, rowId } = setup();
    const props = {
      showOn: "desktop" as const,
      paddingBottom: 200,
      paddingLeft: 0,
      paddingRight: 24,
      paddingTop: 8,
      stackOnPhone: false,
    };

    expect(
      editor.apply({ props: props as never, rowId, type: "updateRowProps" })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().rows[0]?.props).toStrictEqual(props);
    expect(loadDocument(editor.getDocument())).toMatchObject({ ok: true });
  });

  it.each([
    ["padding past 200", { paddingTop: 201 }, /paddingTop/u],
    ["padding below 0", { paddingLeft: -1 }, /paddingLeft/u],
    [
      "padding that isn't a whole number",
      { paddingRight: 1.5 },
      /paddingRight/u,
    ],
    ["a device it doesn't know", { showOn: "tablet" }, /showOn/u],
    ["the hiding version 3 had", { hideOnPhone: true }, /hideOnPhone/u],
  ])("refuses %s", (_name, props, reason) => {
    const { editor, rowId } = setup();

    expect(
      editor.apply({ props: props as never, rowId, type: "updateRowProps" })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(reason),
    });
  });

  it("offers stacking on phones only for a Row with more than one Column", () => {
    const [oneColumn] = createEmail().rows;
    const twoColumns = {
      ...oneColumn,
      columns: [oneColumn?.columns[0], oneColumn?.columns[0]],
    } as BlocksDocument["rows"][0];
    expect(fieldKeys(oneColumn as BlocksDocument["rows"][0])).not.toContain(
      "stackOnPhone"
    );
    expect(fieldKeys(twoColumns)).toContain("stackOnPhone");
  });

  it("refuses a Row that isn't there", () => {
    const { editor } = setup();

    expect(
      editor.apply({ props: {}, rowId: "nope", type: "updateRowProps" })
    ).toStrictEqual({
      code: "noSuchRow",
      ok: false,
      reason: 'No Row with ID "nope"',
    });
  });

  it("reports its change as a setProps Operation for the Row", () => {
    const { editor, operations, rowId } = setup();

    editor.apply({
      props: { backgroundColor: "#00ff00" },
      rowId,
      type: "updateRowProps",
    });

    expect(operations).toStrictEqual([
      [
        {
          previousProps: {},
          props: { backgroundColor: "#00ff00" },
          rowId,
          type: "setProps",
        },
      ],
    ]);
  });
});

// The Box is the same schema on every type, so a Text Block stands for all.
describe("Box settings", () => {
  const box = {
    borderColor: "#b5652b",
    borderRadius: 8,
    borderStyle: "dashed" as const,
    borderWidth: 2,
    boxBackgroundColor: "#efe6da",
    paddingBottom: 0,
    paddingLeft: 20,
    paddingRight: 20,
    paddingTop: 200,
  };

  it("stores padding, background, border and corners", () => {
    const { blockId, editor } = setup();

    expect(
      editor.apply({ blockId, props: box, type: "updateBlockProps" })
    ).toStrictEqual({ ok: true });
    expect(blockProps(editor.getDocument())).toMatchObject(box);
    expect(loadDocument(editor.getDocument())).toMatchObject({ ok: true });
  });

  it.each([
    ["a border wider than 20", { borderWidth: 21 }, /borderWidth/u],
    ["a border of no width", { borderWidth: 0 }, /borderWidth/u],
    [
      "a border style it doesn't draw",
      { borderStyle: "double" },
      /borderStyle/u,
    ],
    ["corners past 100", { borderRadius: 101 }, /borderRadius/u],
  ])("refuses %s", (_name, props, reason) => {
    const { blockId, editor } = setup();

    expect(
      editor.apply({
        blockId,
        props: props as never,
        type: "updateBlockProps",
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(reason),
    });
  });
});

/** Inserts a new Block of a type with `props`, as the first in the email. */
const insert = (blockType: BlockType, props: Record<string, unknown>) => {
  const editor = createEditor({ document: createEmail() });
  const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
  return editor.apply({
    blockType,
    columnId,
    index: 0,
    props,
    type: "insertBlock",
  } as never);
};

/** A target's settings that can have a Phone value, in order. */
const sorted = (target: PhoneValueTarget) =>
  [...phoneValueKeys(target)].toSorted();

describe(phoneValueKeys, () => {
  it("names the settings each kind of thing can have a Phone value for", () => {
    const padding = [
      "paddingBottom",
      "paddingLeft",
      "paddingRight",
      "paddingTop",
    ];

    expect({
      button: sorted({ kind: "block", type: "button" }),
      column: sorted({ kind: "column" }),
      divider: sorted({ kind: "block", type: "divider" }),
      heading: sorted({ kind: "block", type: "heading" }),
      image: sorted({ kind: "block", type: "image" }),
      menu: sorted({ kind: "block", type: "menu" }),
      row: sorted({ kind: "row" }),
      social: sorted({ kind: "block", type: "social" }),
      spacer: sorted({ kind: "block", type: "spacer" }),
      text: sorted({ kind: "block", type: "text" }),
      video: sorted({ kind: "block", type: "video" }),
    }).toStrictEqual({
      button: ["align", "fontSize", ...padding],
      column: padding,
      divider: padding,
      heading: ["align", "fontSize", ...padding],
      image: ["align", ...padding, "width"],
      menu: ["align", "fontSize", ...padding],
      row: padding,
      social: ["align", ...padding],
      spacer: ["height", ...padding],
      text: ["align", "fontSize", ...padding],
      video: ["fontSize", ...padding],
    });
  });
});

describe("showing on a device, and Phone values", () => {
  it("stores the devices a Block shows on, and its Phone values for alignment, font size and padding", () => {
    const { blockId, editor } = setup();
    const props = {
      phone: {
        align: "center" as const,
        fontSize: 14,
        paddingLeft: 8,
        paddingRight: 8,
      },
      showOn: "phone" as const,
    };

    expect(
      editor.apply({ blockId, props, type: "updateBlockProps" })
    ).toStrictEqual({ ok: true });
    expect(blockProps(editor.getDocument())).toMatchObject(props);
    expect(loadDocument(editor.getDocument())).toMatchObject({ ok: true });
  });

  it("stores expanded Phone values for Image, Spacer, Social, Menu, and Video Blocks", () => {
    expect(
      insert("image", {
        align: "left",
        phone: { align: "center", width: 120 },
        src: "https://example.com/a.png",
      })
    ).toMatchObject({ ok: true });
    expect(
      insert("spacer", { height: 48, phone: { height: 16 } })
    ).toMatchObject({ ok: true });
    expect(
      insert("social", { links: [], phone: { align: "right" } })
    ).toMatchObject({ ok: true });
    expect(
      insert("menu", { links: [], phone: { align: "center", fontSize: 13 } })
    ).toMatchObject({ ok: true });
    expect(insert("video", { phone: { fontSize: 13 } })).toMatchObject({
      ok: true,
    });
  });

  it.each([
    ["a Phone value for a setting that has none", "divider", { thickness: 2 }],
    ["a Phone width on a Button", "button", { width: 120 }],
    ["a Phone font size on a Divider", "divider", { fontSize: 14 }],
    ["a Phone font size past the limit", "button", { fontSize: 201 }],
    ["a Phone Spacer height past 1000", "spacer", { height: 1001 }],
    ["Phone padding past 200", "spacer", { paddingTop: 201 }],
  ] as const)("refuses %s", (_name, blockType, phone) => {
    expect(
      insert(blockType, {
        ...(blockType === "button" ? { label: "Go" } : {}),
        phone,
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(/phone/u),
    });
  });

  it("stores a Row's and a Column's Phone padding, and refuses a Column's device", () => {
    const { editor, rowId } = setup();
    const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
    const phone = { paddingTop: 0 };

    expect(
      editor.apply({ props: { phone }, rowId, type: "updateRowProps" })
    ).toStrictEqual({ ok: true });
    expect(
      editor.apply({ columnId, props: { phone }, type: "updateColumnProps" })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().rows[0]?.props).toStrictEqual({ phone });
    expect(columnProps(editor.getDocument())).toStrictEqual({ phone });
    expect(
      editor.apply({
        columnId,
        props: { showOn: "phone" } as never,
        type: "updateColumnProps",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });
  });

  it("stores Row reverseOnPhone and Row/Column backgroundImage with safe CSS styles", () => {
    const { editor, rowId } = setup();
    const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
    const backgroundImage = {
      position: "top center" as const,
      repeat: "no-repeat" as const,
      size: "cover" as const,
      url: 'https://cdn.example/hero"1.jpg',
    };

    const rowResult = editor.apply({
      props: { backgroundImage, reverseOnPhone: true },
      rowId,
      type: "updateRowProps",
    });
    const colResult = editor.apply({
      columnId,
      props: { backgroundImage: { url: "{{col_bg}}" } },
      type: "updateColumnProps",
    });
    const badResult = editor.apply({
      props: {
        backgroundImage: {
          // oxlint-disable-next-line no-script-url -- Verifying refusal.
          url: "javascript:alert(1)",
        },
      },
      rowId,
      type: "updateRowProps",
    });

    const [row] = editor.getDocument().rows;
    expect({
      badCode: badResult.ok ? undefined : badResult.code,
      colOk: colResult.ok,
      colStyles: columnStyles(row?.columns[0] as never),
      rowOk: rowResult.ok,
      rowProps: row?.props,
      rowStyles: rowStyles(row as never),
    }).toStrictEqual({
      badCode: "invalidProps",
      colOk: true,
      colStyles: {
        "background-image": 'url("{{col_bg}}")',
        "background-position": "center",
        "background-repeat": "no-repeat",
        "background-size": "cover",
      },
      rowOk: true,
      rowProps: { backgroundImage, reverseOnPhone: true },
      rowStyles: {
        "background-image": 'url("https://cdn.example/hero\\"1.jpg")',
        "background-position": "top center",
        "background-repeat": "no-repeat",
        "background-size": "cover",
      },
    });
  });

  it("stores and clears settings.plainText via updateEmailSettings", () => {
    const { editor } = setup();

    expect(
      editor.apply({
        settings: { plainText: "Hello {{first_name}}!" },
        type: "updateEmailSettings",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings.plainText).toBe(
      "Hello {{first_name}}!"
    );

    expect(
      editor.apply({
        settings: { plainText: null },
        type: "updateEmailSettings",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings).not.toHaveProperty("plainText");

    expect(
      editor.apply({
        settings: { plainText: 123 } as never,
        type: "updateEmailSettings",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });
  });
});

const columnSetup = () => {
  const { editor, operations } = setup();
  const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
  return { columnId, editor, operations };
};

const columnProps = (document: BlocksDocument) =>
  document.rows[0]?.columns[0]?.props;

describe("Column settings", () => {
  const settings = {
    backgroundColor: "#ffffff",
    borderColor: "#b5652b",
    borderStyle: "solid" as const,
    borderWidth: 1,
    paddingBottom: 12,
    paddingLeft: 12,
    paddingRight: 12,
    paddingTop: 12,
    verticalAlign: "middle" as const,
  };

  it("stores background, padding, alignment and border", () => {
    const { columnId, editor } = columnSetup();

    expect(
      editor.apply({ columnId, props: settings, type: "updateColumnProps" })
    ).toStrictEqual({ ok: true });
    expect(columnProps(editor.getDocument())).toStrictEqual(settings);
    expect(loadDocument(editor.getDocument())).toMatchObject({ ok: true });
  });

  it("reports its change as a setProps Operation for the Column", () => {
    const { columnId, editor, operations } = columnSetup();

    editor.apply({
      columnId,
      props: { verticalAlign: "bottom" },
      type: "updateColumnProps",
    });

    expect(operations).toStrictEqual([
      [
        {
          columnId,
          previousProps: {},
          props: { verticalAlign: "bottom" },
          type: "setProps",
        },
      ],
    ]);
  });

  it("refuses an alignment it doesn't know", () => {
    const { columnId, editor } = columnSetup();

    expect(
      editor.apply({
        columnId,
        props: { verticalAlign: "center" } as never,
        type: "updateColumnProps",
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(/verticalAlign/u),
    });
  });

  it("refuses a Column that isn't there", () => {
    const { editor } = columnSetup();

    expect(
      editor.apply({ columnId: "nope", props: {}, type: "updateColumnProps" })
    ).toStrictEqual({
      code: "noSuchColumn",
      ok: false,
      reason: 'No Column with ID "nope"',
    });
  });

  it("are kept by a new Row's Columns, as a copied Row has them", () => {
    const { editor } = columnSetup();

    editor.apply({
      columns: [{ blocks: [], props: { verticalAlign: "bottom" } }],
      index: 0,
      layout: "100",
      type: "insertRow",
    });

    expect(columnProps(editor.getDocument())).toStrictEqual({
      verticalAlign: "bottom",
    });
  });

  it("are checked in a new Row's Columns", () => {
    const { editor } = columnSetup();

    expect(
      editor.apply({
        columns: [{ blocks: [], props: { verticalAlign: "center" } as never }],
        index: 0,
        layout: "100",
        type: "insertRow",
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(/Column 1 in the new Row/u),
    });
  });
});

describe("Email settings", () => {
  const everything = {
    backgroundColor: "#eeeeee",
    fontFamily: `Georgia, 'Times New Roman', "Helvetica Neue", serif`,
    language: "pt-BR",
    preheader: "Hello {{first_name}}",
    width: 640,
  };

  it("sets width, background color, font, preheader and language", () => {
    const { editor } = setup();

    expect(
      editor.apply({ settings: everything, type: "updateEmailSettings" })
    ).toStrictEqual({ ok: true });

    expect(editor.getDocument().settings).toStrictEqual(everything);
  });

  it("reports its change as a setProps Operation for the email", () => {
    const { editor, operations } = setup();
    const before = editor.getDocument().settings;

    editor.apply({ settings: { width: 640 }, type: "updateEmailSettings" });

    expect(operations).toStrictEqual([
      [
        {
          emailSettings: true,
          previousProps: before,
          props: { ...before, width: 640 },
          type: "setProps",
        },
      ],
    ]);
  });

  it("changes only what it names", () => {
    const { editor } = setup();
    const before = editor.getDocument();

    editor.apply({ settings: { width: 640 }, type: "updateEmailSettings" });
    expect(editor.getDocument().settings).toStrictEqual({
      ...before.settings,
      width: 640,
    });
  });

  it.each([
    ["a width that isn't whole", { width: 600.5 }, /width/u],
    ["a width of zero", { width: 0 }, /width/u],
    ["a width wider than any inbox", { width: 1201 }, /width/u],
    ["no width", { width: null }, /width/u],
    [
      "a color with a line break in it",
      { backgroundColor: "rgb(1,\n2,3)" },
      /backgroundColor/u,
    ],
    // As MJML's strict check, which the export runs, refuses it. The reason
    // shows how to write it.
    [
      "an alpha written without its 0",
      { backgroundColor: "rgba(0, 0, 0, .5)" },
      /backgroundColor: .*rgba\(255, 0, 0, 0\.5\)/u,
    ],
    [
      "a font that adds a CSS rule",
      { fontFamily: "Arial;display:none" },
      /fontFamily/u,
    ],
    [
      "a font that ends the CSS block",
      { fontFamily: "Arial}p{color:red" },
      /fontFamily/u,
    ],
    [
      "a font that loads a URL",
      { fontFamily: "url(https://x)" },
      /fontFamily/u,
    ],
    ["no font name", { fontFamily: " , " }, /fontFamily/u],
    ["a trailing comma in fontFamily", { fontFamily: "Arial," }, /fontFamily/u],
    ["a leading comma in fontFamily", { fontFamily: ",Arial" }, /fontFamily/u],
    [
      "a doubled comma in fontFamily",
      { fontFamily: "Arial,,Helvetica" },
      /fontFamily/u,
    ],
    ["an empty quoted font name", { fontFamily: "'', Arial" }, /fontFamily/u],
    ["a blank quoted font name", { fontFamily: "'   ', Arial" }, /fontFamily/u],
    [
      "adjacent quoted and unquoted font names",
      { fontFamily: "'Arial'Helvetica" },
      /fontFamily/u,
    ],
    [
      "adjacent quoted font names",
      { fontFamily: "'Arial''Helvetica'" },
      /fontFamily/u,
    ],
    [
      "an unquoted name running into a quoted one",
      { fontFamily: "Arial'Helvetica'" },
      /fontFamily/u,
    ],
    [
      "an unquoted font starting with a digit",
      { fontFamily: "123, Arial" },
      /fontFamily/u,
    ],
    [
      "a multiword unquoted font with a digit-leading word",
      { fontFamily: "Hawaii 5-0" },
      /fontFamily/u,
    ],
    [
      "an unquoted font starting with a hyphen and a digit",
      { fontFamily: "-1, Arial" },
      /fontFamily/u,
    ],
    ["an unquoted bare hyphen font", { fontFamily: "-, Arial" }, /fontFamily/u],
    ["the CSS-wide keyword inherit", { fontFamily: "inherit" }, /fontFamily/u],
    [
      "the CSS-wide keyword initial",
      { fontFamily: "Arial, initial" },
      /fontFamily/u,
    ],
    ["the CSS-wide keyword unset", { fontFamily: "unset" }, /fontFamily/u],
    ["the CSS-wide keyword revert", { fontFamily: "revert" }, /fontFamily/u],
    [
      "the CSS-wide keyword revert-layer",
      { fontFamily: "revert-layer" },
      /fontFamily/u,
    ],
    [
      "the reserved font keyword default",
      { fontFamily: "default" },
      /fontFamily/u,
    ],
    [
      "a CSS-wide keyword in capitals",
      { fontFamily: "INHERIT, sans-serif" },
      /fontFamily/u,
    ],
    [
      "a font with a quote that doesn't close",
      { fontFamily: '"Helvetica Neue, Arial' },
      /fontFamily/u,
    ],
    ["a preheader that isn't text", { preheader: 1 }, /preheader/u],
    ["a language that isn't a code", { language: "English" }, /language/u],
    // Unicode case folding would read ſ as s.
    ["a language with ſ for s", { language: "ſv" }, /language/u],
    [
      "a language with more than its Merge Tag",
      { language: "en-{{region}}" },
      /language/u,
    ],
    ["a setting it doesn't have", { subject: "Hi" }, /subject/u],
  ])("refuses %s", (_name, settings, reason) => {
    const { editor } = setup();

    expect(
      editor.apply({
        settings: settings as never,
        type: "updateEmailSettings",
      })
    ).toStrictEqual({
      code: "invalidProps",
      ok: false,
      reason: expect.stringMatching(reason),
    });
  });

  // en-x-pirate has a one-letter subtag, which starts a private one.
  it.each(["en", "fil", "pt-BR", "zh-Hant-TW", "en-x-pirate"])(
    "accepts %s",
    (language) => {
      const { editor } = setup();

      expect(
        editor.apply({ settings: { language }, type: "updateEmailSettings" })
      ).toStrictEqual({ ok: true });
    }
  );

  it.each([
    "'21st Century', Arial",
    '"Brand, Sans", Arial',
    "-apple-system, BlinkMacSystemFont, sans-serif",
    "'inherit', sans-serif",
    "Default Sans, sans-serif",
    "  Open   Sans  ",
  ])("accepts valid font stack %s", (fontFamily) => {
    const { editor } = setup();

    expect(
      editor.apply({ settings: { fontFamily }, type: "updateEmailSettings" })
    ).toStrictEqual({ ok: true });
  });
});

const withLanguage = (language: string) => {
  const document = createEmail();
  document.settings.language = language;
  return document;
};

describe("a saved language that isn't a code", () => {
  it("still loads one, unchanged", () => {
    expect(loadDocument(withLanguage("en_US"))).toMatchObject({
      document: { settings: { language: "en_US" } },
      ok: true,
    });
  });

  it("doesn't stop other settings from changing", () => {
    const editor = createEditor({ document: withLanguage("en_US") });

    expect(
      editor.apply({ settings: { width: 640 }, type: "updateEmailSettings" })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings).toMatchObject({
      language: "en_US",
      width: 640,
    });
  });

  it("can be sent back unchanged with another setting, as a whole form sends it", () => {
    const editor = createEditor({ document: withLanguage("en_US") });

    expect(
      editor.apply({
        settings: { language: "en_US", width: 640 },
        type: "updateEmailSettings",
      })
    ).toStrictEqual({ ok: true });
  });

  it("is kept by an undefined, as JSON would drop that key", () => {
    const editor = createEditor({ document: withLanguage("en_US") });
    const before = editor.getDocument().settings;

    editor.apply({
      settings: { language: undefined, width: 640 },
      type: "updateEmailSettings",
    });

    expect(editor.getDocument().settings).toStrictEqual({
      ...before,
      width: 640,
    });
  });

  it("can be removed", () => {
    const editor = createEditor({ document: withLanguage("en_US") });

    editor.apply({ settings: { language: null }, type: "updateEmailSettings" });

    expect(editor.getDocument().settings).not.toHaveProperty("language");
  });
});

describe(hexColor, () => {
  it.each([
    ["a short hex color", "#ABC", "#aabbcc"],
    ["a hex color", "#AbCdEf", "#abcdef"],
    ["rgb()", "rgb(255, 0, 16)", "#ff0010"],
    ["rgba(), dropping its alpha", "rgba(0, 128, 255, 0.5)", "#0080ff"],
    ["a channel past 255, capped", "rgb(300, 0, 0)", "#ff0000"],
    ["text with numbers but no color", "12 apples", undefined],
  ])("reads %s", (_name, color, hex) => {
    expect(hexColor(color)).toBe(hex);
  });
});

describe("RGBA colors and solid colors", () => {
  it("parses channels and alpha, clamping alpha over 1 and rejecting unknown colors", () => {
    expect(parseColor("rgba(0, 0, 0, 0.5)")).toStrictEqual([0, 0, 0, 0.5]);
    expect(parseColor("rgba(255, 0, 0, 1.5)")).toStrictEqual([1, 0, 0, 1]);
    expect(parseColor("#2563eb")).toStrictEqual([
      37 / 255,
      99 / 255,
      235 / 255,
      1,
    ]);
    expect(parseColor("red")).toBeUndefined();
  });

  it("compares RGBA channels without dropping alpha", () => {
    expect(sameColor("rgba(0, 0, 0, 0.5)", "#000000")).toBe(false);
    expect(sameColor("rgba(37, 99, 235, 1)", "#2563eb")).toBe(true);
    expect(sameColor("rgba(0,0,0,0.5)", "rgba(0, 0, 0, 0.5)")).toBe(true);
    expect(sameColor("red", "#ff0000")).toBeUndefined();
  });

  it("checks whether a color is solid", () => {
    expect(isSolidColor("#fff")).toBe(true);
    expect(isSolidColor("rgb(0, 0, 0)")).toBe(true);
    expect(isSolidColor("rgba(0, 0, 0, 0.5)")).toBe(false);
  });
});

describe(blockStyles, () => {
  it("treats a setting that's undefined as not set", () => {
    expect(
      blockStyles({
        props: { align: undefined, color: undefined, fontSize: undefined },
        type: "text",
      })
    ).toStrictEqual({
      color: "#000000",
      "font-size": "16px",
      "line-height": "24px",
      "text-align": "left",
    });
  });
});

describe(blockBoxStyles, () => {
  it("writes only the padding a Block sets, and a border solid and black until picked", () => {
    expect(
      blockBoxStyles({
        props: { borderWidth: 2, content: { type: "doc" }, paddingTop: 0 },
        type: "text",
      } as never)
    ).toStrictEqual({ border: "2px solid #000000", "padding-top": "0px" });
  });

  it("leaves a Button's corners to its own shape, over Email style's", () => {
    const button = {
      props: { borderRadius: 100, label: "Shop" },
      type: "button",
    } as const;

    expect(blockBoxStyles(button)).toStrictEqual({});
    expect(
      blockStyles(button, { buttonBorderRadius: 8 })["border-radius"]
    ).toBe("100px");
  });
});

describe(columnStyles, () => {
  it("adds nothing for a Column with no settings", () => {
    expect(columnStyles({ props: {} })).toStrictEqual({});
  });

  it("writes the Column's background color, padding and border", () => {
    expect(
      columnStyles({
        props: {
          backgroundColor: "#f3f4f6",
          borderColor: "#112233",
          borderStyle: "dashed",
          borderWidth: 2,
          paddingBottom: 12,
          paddingTop: 8,
        },
      })
    ).toStrictEqual({
      "background-color": "#f3f4f6",
      border: "2px dashed #112233",
      "padding-bottom": "12px",
      "padding-top": "8px",
    });
  });
});

describe(rowStyles, () => {
  it("adds nothing for a Row with no settings", () => {
    expect(rowStyles({ props: {} })).toStrictEqual({});
  });

  it("writes the Row's background color and padding", () => {
    expect(
      rowStyles({
        props: {
          backgroundColor: "#fef3c7",
          paddingLeft: 16,
          paddingRight: 16,
        },
      })
    ).toStrictEqual({
      "background-color": "#fef3c7",
      "padding-left": "16px",
      "padding-right": "16px",
    });
  });
});

describe(rowBackground, () => {
  it("uses the Row's own background color, or else the Email style's", () => {
    expect(
      rowBackground(
        { props: { backgroundColor: "#112233" } },
        { emailBackgroundColor: "#eeeeee" }
      )
    ).toBe("#112233");
    expect(
      rowBackground({ props: {} }, { emailBackgroundColor: "#eeeeee" })
    ).toBe("#eeeeee");
    expect(rowBackground({ props: {} }, {})).toBeUndefined();
  });
});

describe("settings fields", () => {
  it("offer the font of a new email", () => {
    const font = EMAIL_SETTINGS_FIELDS.find(({ key }) => key === "fontFamily");
    const options = font?.type === "select" ? font.options : [];

    expect(options.map(({ value }) => value)).toContain(
      createEmail().settings.fontFamily
    );
  });
});

const holdsText = ({ type }: SettingsField) =>
  type === "text" || type === "list";

/**
 * What each field of `fields` that holds text gave for a Merge Tag, by its key.
 * A list's are each of its item's texts, in a list of one item.
 */
const acceptedTags = (
  fields: () => readonly SettingsField[],
  apply: (key: string, value: unknown) => unknown,
  tag: string
) => {
  const results: Record<string, unknown> = {};
  // One field at a time, in the panel's order, reading the fields again after
  // each, as a field such as an Image's link waits for the one before it.
  for (let index = 0; ; index += 1) {
    const field = fields().filter(holdsText)[index];
    if (!field) {
      return results;
    }
    if (field.type === "list") {
      const keyed =
        field.itemKey === undefined
          ? {}
          : { [field.itemKey]: field.options[0]?.value };
      for (const { key } of field.itemFields) {
        results[`${field.key}.${key}`] = apply(field.key, [
          { ...keyed, [key]: tag },
        ]);
      }
    } else {
      results[field.key] = field.disabled ? "disabled" : apply(field.key, tag);
    }
  }
};

const allAccepted = (results: Record<string, unknown>) =>
  Object.fromEntries(Object.keys(results).map((key) => [key, { ok: true }]));

describe("a Merge Tag in a text setting", () => {
  const TAG = "{{name}}";
  // The sweep would pass with nothing tried, so a type that has text settings
  // must show some. A Row has none.
  const WITH_TEXT_SETTINGS = new Set([
    "button",
    "image",
    "menu",
    "social",
    "video",
  ]);

  it.each(BLOCK_TYPES.map(({ type }) => type))(
    "is accepted as the whole value of each of a %s Block's",
    (blockType) => {
      const { editor } = setup();
      const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
      editor.apply({ blockType, columnId, index: 0, type: "insertBlock" });
      const block = () => {
        const [first] = editor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
        return first as NonNullable<typeof first>;
      };

      const results = acceptedTags(
        () => blockSettingsFields(block()),
        (key, value) =>
          editor.apply({
            blockId: block().id,
            props: { [key]: value },
            type: "updateBlockProps",
          }),
        TAG
      );

      expect(Object.keys(results).length > 0).toBe(
        WITH_TEXT_SETTINGS.has(blockType)
      );
      expect(results).toStrictEqual(allAccepted(results));
    }
  );

  it("is accepted as the whole value of each of the email's", () => {
    const { editor } = setup();

    const results = acceptedTags(
      () => EMAIL_SETTINGS_FIELDS,
      (key, value) =>
        editor.apply({
          settings: { [key]: value },
          type: "updateEmailSettings",
        }),
      TAG
    );

    expect(Object.keys(results)).toStrictEqual(
      expect.arrayContaining(["preheader", "language"])
    );
    expect(results).toStrictEqual(allAccepted(results));
  });
});
