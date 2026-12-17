import { describe, expect, it } from "vitest";

import {
  BLOCK_TYPES,
  createEditor,
  createEmail,
  getBlockDefaults,
  getBlockFieldSpecs,
  getColumnFieldSpecs,
  getEmailFieldSpecs,
  getEmailStyleFieldSpecs,
  getRowFieldSpecs,
  headingText,
  isWebFont,
  resolveBlockStyle,
  resolveColumnStyle,
  resolveRowStyle,
  rewriteCommandsForLocale,
  richText,
} from "../src/index.js";
import type { Block, FieldSpec } from "../src/index.js";

const RAW_KEY_PATTERN =
  /^(?:field|align|level|iconStyle|iconSize|play|verticalAlign|borderStyle|font|network)\./u;

const assertPlainEnglishSpecs = (specs: readonly FieldSpec[]) => {
  for (const spec of specs) {
    if (RAW_KEY_PATTERN.test(spec.label)) {
      throw new Error(`Unresolved label "${spec.label}" for key "${spec.key}"`);
    }
    if (spec.description && RAW_KEY_PATTERN.test(spec.description)) {
      throw new Error(
        `Unresolved description "${spec.description}" for key "${spec.key}"`
      );
    }
    if (spec.type === "select") {
      for (const opt of spec.options) {
        if (RAW_KEY_PATTERN.test(opt.label)) {
          throw new Error(`Unresolved option label "${opt.label}"`);
        }
      }
    }
    if (spec.type === "list") {
      for (const item of spec.itemFields) {
        if (RAW_KEY_PATTERN.test(item.label)) {
          throw new Error(`Unresolved list item label "${item.label}"`);
        }
      }
      for (const opt of spec.options ?? []) {
        if (RAW_KEY_PATTERN.test(opt.label)) {
          throw new Error(`Unresolved list option label "${opt.label}"`);
        }
      }
    }
  }
};

describe("public Inspector FieldSpec helpers", () => {
  it("produces plain-English labels and box fields for every built-in Block type", () => {
    for (const { type } of BLOCK_TYPES) {
      const block = {
        id: `b-${type}`,
        props: getBlockDefaults(type),
        type,
      } as Block;
      const specs = getBlockFieldSpecs(block, {
        buttonBackgroundColor: "#112233",
        textColor: "#222222",
        textFontSize: 18,
      });
      assertPlainEnglishSpecs(specs);
      expect(specs.some((spec) => spec.section === "box")).toBe(true);
      const keys = specs.map((spec) => spec.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("propagates style defaults, solidOnly, disabled image link, and supportsPhone metadata", () => {
    const buttonSpecs = getBlockFieldSpecs(
      { props: getBlockDefaults("button"), type: "button" },
      { buttonBackgroundColor: "#123456" }
    );
    const bg = buttonSpecs.find((s) => s.key === "backgroundColor");
    expect(bg).toMatchObject({
      default: "#123456",
      section: "content",
      solidOnly: true,
      supportsPhone: false,
      type: "color",
    });

    const textSpecs = getBlockFieldSpecs({
      props: getBlockDefaults("text"),
      type: "text",
    });
    const fontSize = textSpecs.find((s) => s.key === "fontSize");
    expect(fontSize?.supportsPhone).toBe(true);

    const imageNoAlt = getBlockFieldSpecs({
      props: {},
      type: "image",
    });
    const imageLink = imageNoAlt.find((s) => s.key === "href");
    expect(imageLink?.disabled).toBe(true);

    const decorativeImage = getBlockFieldSpecs({
      props: { decorative: true },
      type: "image",
    });
    expect(decorativeImage.some((s) => s.key === "alt")).toBe(false);
    expect(imageNoAlt.find((s) => s.key === "align")).toMatchObject({
      default: "center",
      section: "content",
      supportsPhone: true,
      type: "select",
    });
  });

  it("exposes Row, Column, Email, and EmailStyle field specs without internal IDs", () => {
    const singleRowSpecs = getRowFieldSpecs({
      columns: [{ blocks: [], id: "c1", props: {}, width: 100 }],
    });
    const multiRowSpecs = getRowFieldSpecs({
      columns: [
        { blocks: [], id: "c1", props: {}, width: 50 },
        { blocks: [], id: "c2", props: {}, width: 50 },
      ],
    });
    const colSpecs = getColumnFieldSpecs();
    const emailSpecs = getEmailFieldSpecs();
    const styleSpecs = getEmailStyleFieldSpecs();

    assertPlainEnglishSpecs([
      ...singleRowSpecs,
      ...multiRowSpecs,
      ...colSpecs,
      ...emailSpecs,
      ...styleSpecs,
    ]);
    expect({
      colPaddingPhone: colSpecs.find((s) => s.key === "paddingTop")
        ?.supportsPhone,
      emailKeys: emailSpecs.map((s) => s.key),
      multiHasReverse: multiRowSpecs.some((s) => s.key === "reverseOnPhone"),
      multiHasStack: multiRowSpecs.some((s) => s.key === "stackOnPhone"),
      singleHasStack: singleRowSpecs.some((s) => s.key === "stackOnPhone"),
      styleButtonBg: styleSpecs.find((s) => s.key === "buttonBackgroundColor"),
    }).toMatchObject({
      colPaddingPhone: true,
      emailKeys: expect.arrayContaining([
        "direction",
        "mergeTagSyntax",
        "plainText",
      ]),
      multiHasReverse: true,
      multiHasStack: true,
      singleHasStack: false,
      styleButtonBg: { solidOnly: true, type: "color" },
    });
  });
});

describe("cascading style resolvers", () => {
  it("resolves Text, Heading, and Button styles across Phone overrides, EmailStyle, and defaults", () => {
    const settings = {
      fontFamily: "Georgia, serif",
      style: {
        buttonBackgroundColor: "#0f172a",
        buttonBorderRadius: 8,
        heading1FontSize: 36,
        headingFontFamily: "Arial, sans-serif",
        linkColor: "#2563eb",
        textColor: "#1f2937",
        textFontSize: 18,
      },
    };

    const textDesktop = resolveBlockStyle(
      {
        props: {
          content: richText("Hi"),
          paddingTop: 24,
          phone: { fontSize: 14, paddingTop: 8 },
          showOn: "desktop",
        },
        type: "text",
      },
      { device: "desktop", settings }
    );
    expect(textDesktop).toMatchObject({
      color: "#1f2937",
      fontFamily: "Georgia, serif",
      fontSize: 18,
      hidden: false,
      lineHeight: 27,
      linkColor: "#2563eb",
      padding: { bottom: 16, left: 16, right: 16, top: 24 },
    });

    const textPhone = resolveBlockStyle(
      {
        props: {
          content: richText("Hi"),
          paddingTop: 24,
          phone: { fontSize: 14, paddingTop: 8 },
          showOn: "desktop",
        },
        type: "text",
      },
      { device: "phone", settings }
    );
    expect(textPhone).toMatchObject({
      fontSize: 14,
      hidden: true,
      lineHeight: 21,
      padding: { bottom: 16, left: 16, right: 16, top: 8 },
    });

    const heading = resolveBlockStyle(
      { props: { content: headingText("Title"), level: 1 }, type: "heading" },
      { settings }
    );
    expect(heading).toMatchObject({
      fontFamily: "Arial, sans-serif",
      fontSize: 36,
      fontWeight: 700,
    });

    const button = resolveBlockStyle(
      { props: { label: "Go" }, type: "button" },
      { settings }
    );
    const image = resolveBlockStyle({ props: {}, type: "image" }, { settings });
    expect({ button, imageAlign: image.align }).toMatchObject({
      button: {
        backgroundColor: "#0f172a",
        borderRadius: 8,
        color: "#ffffff",
      },
      imageAlign: "center",
    });
  });

  it("resolves Row and Column cascading styles including Phone overrides and borders", () => {
    const row = resolveRowStyle(
      {
        props: {
          paddingTop: 20,
          phone: { paddingTop: 10 },
          reverseOnPhone: true,
        },
      },
      {
        device: "phone",
        settings: { style: { emailBackgroundColor: "#f8fafc" } },
      }
    );
    expect(row).toStrictEqual({
      backgroundColor: "#f8fafc",
      hidden: false,
      padding: { bottom: 0, left: 0, right: 0, top: 10 },
      reverseOnPhone: true,
      stackOnPhone: true,
    });

    const col = resolveColumnStyle(
      {
        props: {
          backgroundColor: "#ffffff",
          borderWidth: 2,
          paddingLeft: 12,
          phone: { paddingLeft: 4 },
          verticalAlign: "middle",
        },
      },
      { device: "phone" }
    );
    expect(col).toStrictEqual({
      backgroundColor: "#ffffff",
      border: { color: "#000000", style: "solid", width: 2 },
      padding: { bottom: 0, left: 4, right: 0, top: 0 },
      verticalAlign: "middle",
    });
  });
});

describe(rewriteCommandsForLocale, () => {
  it("rewrites translatable copy edits into setTranslation and leaves layout/style edits on base", () => {
    const doc = createEmail();
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    const translated = rewriteCommandsForLocale(doc, "ar", [
      {
        blockId,
        props: { content: richText("مرحبا") },
        type: "updateBlockProps",
      },
    ]);
    expect(translated).toMatchObject([
      {
        locale: "ar",
        type: "setTranslation",
        variant: { direction: "rtl" },
      },
    ]);

    const layoutOnly = rewriteCommandsForLocale(doc, "ar", [
      {
        blockId,
        props: { paddingTop: 32 },
        type: "updateBlockProps",
      },
    ]);
    expect(layoutOnly).toStrictEqual([
      {
        blockId,
        props: { paddingTop: 32 },
        type: "updateBlockProps",
      },
    ]);

    // Missing block ID falls through to updateBlockProps instead of writing orphan translation
    expect(
      rewriteCommandsForLocale(doc, "ar", [
        {
          blockId: "missing-id",
          props: { content: richText("x") },
          type: "updateBlockProps",
        },
      ])
    ).toStrictEqual([
      {
        blockId: "missing-id",
        props: { content: richText("x") },
        type: "updateBlockProps",
      },
    ]);

    // Clearing preheader with null deletes preheader in variant
    const withAr = {
      ...doc,
      translations: {
        ar: { blocks: {}, direction: "rtl" as const, preheader: "مرحبا" },
      },
    };
    expect(
      rewriteCommandsForLocale(withAr, "ar", [
        {
          settings: { preheader: null },
          type: "updateEmailSettings",
        },
      ])
    ).toStrictEqual([
      {
        locale: "ar",
        type: "setTranslation",
        variant: { blocks: {}, direction: "rtl" },
      },
    ]);

    // Prototype locale keys don't hit Object.prototype
    expect(
      rewriteCommandsForLocale(doc, "toString", [
        {
          blockId,
          props: { content: richText("x") },
          type: "updateBlockProps",
        },
      ])
    ).toMatchObject([
      {
        locale: "toString",
        type: "setTranslation",
        variant: { direction: "ltr" },
      },
    ]);
  });

  it("allows toggling a linked/alt Image to decorative: true in a non-default locale", () => {
    const base = createEmail();
    const rowId = base.rows[0]?.id as string;
    const columnId = base.rows[0]?.columns[0]?.id as string;
    const editor = createEditor({ document: base });
    const added = editor.apply({
      blockType: "image",
      columnId,
      index: 0,
      props: {
        alt: "Hero banner",
        href: "https://example.com",
        src: "https://cdn.example/hero.png",
      },
      type: "insertBlock",
    });
    const imageId = added.ok ? (added.createdId ?? "") : "";
    editor.apply({
      locale: "fr",
      type: "setTranslation",
      variant: {
        blocks: { [imageId]: { alt: "Bannière" } },
        direction: "ltr",
      },
    });
    const commands = rewriteCommandsForLocale(editor.getDocument(), "fr", [
      {
        blockId: imageId,
        props: { alt: null, decorative: true, href: null },
        type: "updateBlockProps",
      },
    ]);
    const result = editor.applyAll(commands);
    const after = editor.getDocument();
    const img = after.rows
      .find((r) => r.id === rowId)
      ?.columns[0]?.blocks.find((b) => b.id === imageId);
    expect({
      decorative: img?.type === "image" ? img.props.decorative : undefined,
      frOverride: after.translations?.fr?.blocks?.[imageId],
      ok: result.ok,
    }).toStrictEqual({
      decorative: true,
      frOverride: undefined,
      ok: true,
    });
  });

  it("accumulates sequential translations and splits mixed patches in rewriteCommandsForLocale", () => {
    const doc = createEmail();
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    const batch = rewriteCommandsForLocale(doc, "fr", [
      {
        blockId,
        props: { content: richText("Bonjour"), paddingTop: 24 },
        type: "updateBlockProps",
      },
      {
        settings: { preheader: "Salut", width: 640 },
        type: "updateEmailSettings",
      },
    ]);
    expect(batch).toMatchObject([
      { blockId, props: { paddingTop: 24 }, type: "updateBlockProps" },
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [blockId]: { content: richText("Bonjour") } } },
      },
      { settings: { width: 640 }, type: "updateEmailSettings" },
      {
        locale: "fr",
        type: "setTranslation",
        variant: {
          blocks: { [blockId]: { content: richText("Bonjour") } },
          preheader: "Salut",
        },
      },
    ]);

    // removeTranslation clears accumulated state in the same batch instead of resurrecting deleted blocks
    const withFr = {
      ...doc,
      translations: {
        fr: {
          blocks: { [blockId]: { content: richText("Ancien") } },
          preheader: "Ancien",
        },
      },
    };
    const afterRemove = rewriteCommandsForLocale(withFr, "fr", [
      { locale: "fr", type: "removeTranslation" },
      { settings: { preheader: "Nouveau" }, type: "updateEmailSettings" },
    ]);
    expect(afterRemove[1]).toStrictEqual({
      locale: "fr",
      type: "setTranslation",
      variant: { blocks: {}, direction: "ltr", preheader: "Nouveau" },
    });
  });

  it("isWebFont safely narrows unknown inputs", () => {
    expect(isWebFont(null as never)).toBe(false);
    expect(isWebFont(undefined as never)).toBe(false);
    expect(isWebFont("Inter" as never)).toBe(false);
    expect(
      isWebFont({ name: "Inter", url: "https://fonts.example/inter.css" })
    ).toBe(true);
  });
});
