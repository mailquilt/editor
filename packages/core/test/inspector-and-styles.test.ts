import { describe, expect, it } from "vitest";

import {
  BLOCK_TYPES,
  createEmail,
  getBlockDefaults,
  getBlockFieldSpecs,
  getColumnFieldSpecs,
  getEmailFieldSpecs,
  getEmailStyleFieldSpecs,
  getRowFieldSpecs,
  resolveBlockStyle,
  resolveColumnStyle,
  resolveRowStyle,
  rewriteCommandForLocale,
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
    expect(singleRowSpecs.some((s) => s.key === "stackOnPhone")).toBe(false);
    expect(multiRowSpecs.some((s) => s.key === "stackOnPhone")).toBe(true);
    expect(multiRowSpecs.some((s) => s.key === "reverseOnPhone")).toBe(true);
    expect(colSpecs.find((s) => s.key === "paddingTop")?.supportsPhone).toBe(
      true
    );
    expect(
      styleSpecs.find((s) => s.key === "buttonBackgroundColor")
    ).toMatchObject({ solidOnly: true, type: "color" });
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
      { props: { content: richText("Title"), level: 1 }, type: "heading" },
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
    expect(button).toMatchObject({
      backgroundColor: "#0f172a",
      borderRadius: 8,
      color: "#ffffff",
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

describe(rewriteCommandForLocale, () => {
  it("rewrites translatable copy edits into setTranslation and leaves layout/style edits on base", () => {
    const doc = createEmail();
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    const translated = rewriteCommandForLocale(doc, "ar", {
      blockId,
      props: { content: richText("مرحبا") },
      type: "updateBlockProps",
    });
    expect(translated).toMatchObject({
      locale: "ar",
      type: "setTranslation",
      variant: { direction: "rtl" },
    });

    const layoutOnly = rewriteCommandForLocale(doc, "ar", {
      blockId,
      props: { paddingTop: 32 },
      type: "updateBlockProps",
    });
    expect(layoutOnly).toBeUndefined();
  });
});
