import { describe, expect, it } from "vitest";

import {
  collectAssetUrls,
  createEmail,
  createHtmlEmail,
  defineCustomBlock,
  extractTranslationVariant,
  hasDocumentContent,
  headingText,
  loadBlocksDocument,
  loadDocument,
  rebaseDefaultLocale,
  removeTranslationLocale,
  resolveDocumentLocale,
  rewriteAssetUrls,
  richText,
} from "../src/index.js";
import type { BlocksDocument, Row } from "../src/index.js";
import { scanHtmlAssetUrls } from "../src/internal.js";

const withRows = (
  rows: Row[],
  settings?: BlocksDocument["settings"]
): BlocksDocument => {
  const doc = createEmail({ empty: true, settings });
  doc.rows = rows;
  return doc;
};

describe("multilingual lifecycle helpers", () => {
  it("extracts translatable fields without mutating the source document and omits empty blocks", () => {
    const emptyDoc = createEmail({ empty: true });
    expect(extractTranslationVariant(emptyDoc)).toStrictEqual({});

    const doc = withRows(
      [
        {
          columns: [
            {
              blocks: [
                {
                  id: "t1",
                  props: { content: richText("Hello world") },
                  type: "text",
                },
                {
                  id: "h1",
                  props: { content: headingText("Welcome"), level: 1 },
                  type: "heading",
                },
                {
                  id: "b1",
                  props: { href: "https://example.com/en", label: "Buy now" },
                  type: "button",
                },
                {
                  id: "i1",
                  props: {
                    alt: "Hero photo",
                    href: "https://example.com/hero",
                    src: "https://cdn.example/hero.png",
                  },
                  type: "image",
                },
                {
                  id: "i-dec",
                  props: {
                    decorative: true,
                    src: "https://cdn.example/dec.png",
                  },
                  type: "image",
                },
                {
                  id: "v1",
                  props: {
                    alt: "Demo clip",
                    label: "Watch demo",
                    url: "https://example.com/video",
                  },
                  type: "video",
                },
                {
                  id: "tb1",
                  props: {
                    rows: [[{ text: "Item" }, { text: "Price" }]],
                  },
                  type: "table",
                },
                {
                  id: "d1",
                  props: {},
                  type: "divider",
                },
                {
                  id: "__proto__",
                  props: { content: richText("Ignored") },
                  type: "text",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
      {
        backgroundColor: "#ffffff",
        direction: "ltr",
        fontFamily: "Arial, Helvetica, sans-serif",
        language: "en",
        plainText: "Plain EN",
        preheader: "Pre EN",
        width: 600,
      }
    );

    const variant = extractTranslationVariant(doc);
    // Mutating the extracted variant must not affect the source document.
    const tableOverride = variant.blocks?.tb1;
    if (tableOverride?.rows?.[0]?.[0]) {
      tableOverride.rows[0][0].text = "Mutated";
    }

    expect({
      blockKeys: Object.keys(variant.blocks ?? {}).toSorted(),
      button: variant.blocks?.b1,
      direction: variant.direction,
      image: variant.blocks?.i1,
      plainText: variant.plainText,
      preheader: variant.preheader,
      sourceTableCell:
        doc.rows[0]?.columns[0]?.blocks[6]?.type === "table"
          ? doc.rows[0].columns[0].blocks[6].props.rows[0]?.[0]?.text
          : undefined,
      video: variant.blocks?.v1,
    }).toStrictEqual({
      blockKeys: ["b1", "h1", "i1", "t1", "tb1", "v1"],
      button: { href: "https://example.com/en", label: "Buy now" },
      direction: "ltr",
      image: { alt: "Hero photo", href: "https://example.com/hero" },
      plainText: "Plain EN",
      preheader: "Pre EN",
      sourceTableCell: "Item",
      video: { alt: "Demo clip", label: "Watch demo" },
    });

    const resolved = resolveDocumentLocale(
      {
        ...createEmail({ empty: true }),
        rows: doc.rows,
        translations: { en: variant },
      },
      "en"
    );
    expect(resolved.settings.preheader).toBe("Pre EN");
    expect(resolved.settings.plainText).toBe("Plain EN");
    expect(resolved.settings.direction).toBe("ltr");
  });

  it("rebases default locale A -> B -> A cleanly with RTL/LTR updates and keeps input immutable", () => {
    const base = withRows(
      [
        {
          columns: [
            {
              blocks: [
                {
                  id: "t1",
                  props: { content: richText("Hello") },
                  type: "text",
                },
                {
                  id: "b1",
                  props: { href: "https://example.com/en", label: "Shop" },
                  type: "button",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
      {
        backgroundColor: "#ffffff",
        direction: "ltr",
        fontFamily: "Arial, Helvetica, sans-serif",
        language: "en",
        plainText: "EN plain",
        preheader: "EN preheader",
        width: 600,
      }
    );
    base.translations = {
      ckb: {
        blocks: {
          b1: { href: "https://example.com/ckb", label: "بکڕە" },
          t1: { content: richText("سڵاو") },
        },
        plainText: "CKB plain",
        preheader: "CKB preheader",
      },
    };
    const snapshot = structuredClone(base);

    const rebasedToCkb = rebaseDefaultLocale(base, "ckb");
    expect(loadBlocksDocument(rebasedToCkb).ok).toBe(true);
    expect(base).toStrictEqual(snapshot);
    expect({
      button: rebasedToCkb.rows[0]?.columns[0]?.blocks[1]?.props,
      direction: rebasedToCkb.settings.direction,
      hasCkbTranslation: Object.hasOwn(rebasedToCkb.translations ?? {}, "ckb"),
      language: rebasedToCkb.settings.language,
      plainText: rebasedToCkb.settings.plainText,
      preheader: rebasedToCkb.settings.preheader,
      savedEnPreheader: rebasedToCkb.translations?.en?.preheader,
    }).toStrictEqual({
      button: { href: "https://example.com/ckb", label: "بکڕە" },
      direction: "rtl",
      hasCkbTranslation: false,
      language: "ckb",
      plainText: "CKB plain",
      preheader: "CKB preheader",
      savedEnPreheader: "EN preheader",
    });

    const roundTripped = rebaseDefaultLocale(rebasedToCkb, "en");
    expect(loadBlocksDocument(roundTripped).ok).toBe(true);
    expect({
      button: roundTripped.rows[0]?.columns[0]?.blocks[1]?.props,
      direction: roundTripped.settings.direction,
      hasEnTranslation: Object.hasOwn(roundTripped.translations ?? {}, "en"),
      language: roundTripped.settings.language,
      plainText: roundTripped.settings.plainText,
      preheader: roundTripped.settings.preheader,
      savedCkbDirection: roundTripped.translations?.ckb?.direction,
      savedCkbPreheader: roundTripped.translations?.ckb?.preheader,
    }).toStrictEqual({
      button: { href: "https://example.com/en", label: "Shop" },
      direction: "ltr",
      hasEnTranslation: false,
      language: "en",
      plainText: "EN plain",
      preheader: "EN preheader",
      savedCkbDirection: "rtl",
      savedCkbPreheader: "CKB preheader",
    });
  });

  it("handles missing target locale, same locale, previousLocale override, and unsafe locale keys", () => {
    const doc = createEmail({
      settings: { direction: "ltr", language: "en", preheader: "Base copy" },
    });

    const missingTarget = rebaseDefaultLocale(doc, "ar");
    const sameLocale = rebaseDefaultLocale(doc, "en");
    const noLangDoc = createEmail({ settings: { preheader: "Untagged" } });
    const withOverride = rebaseDefaultLocale(noLangDoc, "fr", {
      previousLocale: "en-US",
    });
    const invalidTarget = rebaseDefaultLocale(doc, "__proto__");
    const invalidPrev = rebaseDefaultLocale(doc, "fr", {
      previousLocale: "constructor",
    });

    expect({
      invalidPrevLang: invalidPrev.settings.language,
      invalidPrevOk: loadBlocksDocument(invalidPrev).ok,
      invalidPrevTranslations: invalidPrev.translations,
      invalidTargetClone: invalidTarget !== doc,
      invalidTargetEqual: invalidTarget,
      missingDirection: missingTarget.settings.direction,
      missingLanguage: missingTarget.settings.language,
      missingOk: loadBlocksDocument(missingTarget).ok,
      missingPreheader: missingTarget.settings.preheader,
      missingSavedEn: missingTarget.translations?.en?.preheader,
      overrideOk: loadBlocksDocument(withOverride).ok,
      overrideSavedEnUs: withOverride.translations?.["en-US"]?.preheader,
      sameClone: sameLocale !== doc,
      sameEqual: sameLocale,
    }).toStrictEqual({
      invalidPrevLang: "fr",
      invalidPrevOk: true,
      invalidPrevTranslations: undefined,
      invalidTargetClone: true,
      invalidTargetEqual: doc,
      missingDirection: "rtl",
      missingLanguage: "ar",
      missingOk: true,
      missingPreheader: "Base copy",
      missingSavedEn: "Base copy",
      overrideOk: true,
      overrideSavedEnUs: "Untagged",
      sameClone: true,
      sameEqual: doc,
    });
  });

  it("removes translation locales safely and deletes translations when empty", () => {
    const doc = createEmail({ settings: { language: "en" } });
    doc.translations = {
      ar: { direction: "rtl", preheader: "AR" },
      fr: { direction: "ltr", preheader: "FR" },
    };

    const withoutProto = removeTranslationLocale(doc, "__proto__");
    expect(
      Object.keys(withoutProto.translations ?? {}).toSorted()
    ).toStrictEqual(["ar", "fr"]);

    const withoutFr = removeTranslationLocale(doc, "fr");
    expect(Object.keys(withoutFr.translations ?? {})).toStrictEqual(["ar"]);
    expect(Object.hasOwn(doc.translations ?? {}, "fr")).toBe(true);

    const withoutAll = removeTranslationLocale(withoutFr, "ar");
    expect("translations" in withoutAll).toBe(false);
    expect(loadBlocksDocument(withoutAll).ok).toBe(true);
  });
});

describe(hasDocumentContent, () => {
  it("distinguishes empty starter documents from authored content across all block types", () => {
    const emptyText = createEmail();
    const emptyRows = createEmail({ empty: true });
    const whitespaceHtml = createHtmlEmail({ html: "   \n\t  " });
    const realHtml = createHtmlEmail({ html: "<p>Hi</p>" });

    const mergeTagDoc = withRows([
      {
        columns: [
          {
            blocks: [
              {
                id: "t1",
                props: {
                  content: {
                    content: [
                      {
                        content: [
                          {
                            attrs: { name: "first_name" },
                            type: "mergeTag",
                          },
                        ],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
            ],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);

    const emptyImage = withRows([
      {
        columns: [
          {
            blocks: [{ id: "i1", props: {}, type: "image" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const filledImage = withRows([
      {
        columns: [
          {
            blocks: [
              {
                id: "i1",
                props: { src: "https://cdn.example/a.png" },
                type: "image",
              },
            ],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const emptySocial = withRows([
      {
        columns: [
          {
            blocks: [{ id: "s1", props: { links: [] }, type: "social" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const emptyMenu = withRows([
      {
        columns: [
          {
            blocks: [{ id: "m1", props: { links: [{}] }, type: "menu" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const emptyTable = withRows([
      {
        columns: [
          {
            blocks: [
              {
                id: "tb1",
                props: { rows: [[{ text: "   " }]] },
                type: "table",
              },
            ],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const emptyHtmlBlock = withRows([
      {
        columns: [
          {
            blocks: [{ id: "h1", props: { html: "  " }, type: "html" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const rowBg = withRows([
      {
        columns: [{ blocks: [], id: "c1", props: {}, width: 100 }],
        id: "r1",
        props: { backgroundImage: { url: "https://cdn.example/bg.png" } },
      },
    ]);
    const colBg = withRows([
      {
        columns: [
          {
            blocks: [],
            id: "c1",
            props: { backgroundImage: { url: "https://cdn.example/cbg.png" } },
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const dividerDoc = withRows([
      {
        columns: [
          {
            blocks: [{ id: "d1", props: {}, type: "divider" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const buttonDoc = withRows([
      {
        columns: [
          {
            blocks: [{ id: "b1", props: { label: "Go" }, type: "button" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const videoDoc = withRows([
      {
        columns: [
          {
            blocks: [{ id: "v1", props: {}, type: "video" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);
    const customDoc = withRows([
      {
        columns: [
          {
            blocks: [
              {
                id: "cu1",
                props: {
                  customType: "countdown",
                  data: { targetDate: "2030-01-01T00:00:00Z" },
                },
                type: "custom",
              },
            ],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ]);

    expect({
      buttonDoc: hasDocumentContent(buttonDoc),
      colBg: hasDocumentContent(colBg),
      customDoc: hasDocumentContent(customDoc),
      dividerDoc: hasDocumentContent(dividerDoc),
      emptyHtmlBlock: hasDocumentContent(emptyHtmlBlock),
      emptyImage: hasDocumentContent(emptyImage),
      emptyMenu: hasDocumentContent(emptyMenu),
      emptyRows: hasDocumentContent(emptyRows),
      emptySocial: hasDocumentContent(emptySocial),
      emptyTable: hasDocumentContent(emptyTable),
      emptyText: hasDocumentContent(emptyText),
      filledImage: hasDocumentContent(filledImage),
      mergeTagDoc: hasDocumentContent(mergeTagDoc),
      realHtml: hasDocumentContent(realHtml),
      rowBg: hasDocumentContent(rowBg),
      videoDoc: hasDocumentContent(videoDoc),
      whitespaceHtml: hasDocumentContent(whitespaceHtml),
    }).toStrictEqual({
      buttonDoc: true,
      colBg: true,
      customDoc: true,
      dividerDoc: true,
      emptyHtmlBlock: false,
      emptyImage: false,
      emptyMenu: false,
      emptyRows: false,
      emptySocial: false,
      emptyTable: false,
      emptyText: false,
      filledImage: true,
      mergeTagDoc: true,
      realHtml: true,
      rowBg: true,
      videoDoc: true,
      whitespaceHtml: false,
    });
  });
});

const makeRichAssetDoc = (): BlocksDocument =>
  withRows([
    {
      columns: [
        {
          blocks: [
            {
              id: "i1",
              props: { alt: "Hero", src: "https://old.example/hero.png" },
              type: "image",
            },
            {
              id: "i2",
              props: { alt: "Dup", src: "https://old.example/hero.png" },
              type: "image",
            },
            {
              id: "v1",
              props: {
                play: "on",
                playThumbnail: "https://old.example/play.png",
                thumbnail: "https://old.example/thumb.png",
                url: "https://example.com/v",
              },
              type: "video",
            },
            {
              id: "h1",
              props: {
                html: [
                  "<!-- <img src='https://ignored.example/comment.png'> -->",
                  "<script>const x = '<img src=\"https://ignored.example/script.png\">';</script>",
                  "<style>.box { background-image: url('https://old.example/style-bg.png'); }</style>",
                  'İ <img src="https://old.example/inline.png?a=1&amp;b=2">',
                  '<div style="background: url(https://old.example/css-bg.png)"></div>',
                  '<div style="background-image: url&lpar;https&colon;//old.example/ent.png&rpar;"></div>',
                  '<div background="https://old.example/attr-bg.png"></div>',
                ].join("\n"),
              },
              type: "html",
            },
            {
              id: "cd1",
              props: {
                customType: "countdown",
                data: {
                  imageUrl: "https://old.example/countdown.gif",
                  targetDate: "2030-01-01T00:00:00Z",
                },
              },
              type: "custom",
            },
            {
              id: "pc1",
              props: {
                customType: "product-card",
                data: {
                  photo: "https://old.example/product.png",
                  title: "Offer",
                },
              },
              type: "custom",
            },
          ],
          id: "c1",
          props: {
            backgroundImage: { url: "https://old.example/col-bg.png" },
          },
          width: 100,
        },
      ],
      id: "r1",
      props: { backgroundImage: { url: "https://old.example/row-bg.png" } },
    },
  ]);

describe("schema-aware asset URL helpers", () => {
  const productCard = defineCustomBlock({
    defaults: { photo: "", title: "Card" },
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "photo", label: "Photo", type: "image" },
    ],
    label: "Product Card",
    renderHtml: () => "<p>Card</p>",
    type: "product-card",
  });

  it("collects deduplicated asset URLs in deterministic order and ignores comments and scripts", () => {
    const doc = makeRichAssetDoc();
    expect(
      collectAssetUrls(doc, { customBlocks: [productCard] })
    ).toStrictEqual([
      "https://old.example/row-bg.png",
      "https://old.example/col-bg.png",
      "https://old.example/hero.png",
      "https://old.example/thumb.png",
      "https://old.example/play.png",
      "https://old.example/style-bg.png",
      "https://old.example/inline.png?a=1&b=2",
      "https://old.example/css-bg.png",
      "https://old.example/ent.png",
      "https://old.example/attr-bg.png",
      "https://old.example/countdown.gif",
      "https://old.example/product.png",
    ]);
  });

  it("rewrites URLs across all locations with escaping, pass-through undefined, and valid null removals", () => {
    const doc = makeRichAssetDoc();
    const before = structuredClone(doc);

    const rewritten = rewriteAssetUrls(
      doc,
      (url) => {
        if (url === "https://old.example/col-bg.png") {
          return;
        }
        return url.replace("https://old.example/", "https://cdn.new/");
      },
      { customBlocks: [productCard] }
    );
    expect(doc).toStrictEqual(before);
    expect(loadDocument(rewritten).ok).toBe(true);
    expect(
      collectAssetUrls(rewritten, { customBlocks: [productCard] })
    ).toStrictEqual([
      "https://cdn.new/row-bg.png",
      "https://old.example/col-bg.png",
      "https://cdn.new/hero.png",
      "https://cdn.new/thumb.png",
      "https://cdn.new/play.png",
      "https://cdn.new/style-bg.png",
      "https://cdn.new/inline.png?a=1&b=2",
      "https://cdn.new/css-bg.png",
      "https://cdn.new/ent.png",
      "https://cdn.new/attr-bg.png",
      "https://cdn.new/countdown.gif",
      "https://cdn.new/product.png",
    ]);

    const stripped = rewriteAssetUrls(doc, () => null, {
      customBlocks: [productCard],
    });
    const videoBlock = stripped.rows[0]?.columns[0]?.blocks[2];
    expect({
      colHasBg:
        "backgroundImage" in (stripped.rows[0]?.columns[0]?.props ?? {}),
      remainingUrls: collectAssetUrls(stripped, {
        customBlocks: [productCard],
      }),
      rowHasBg: "backgroundImage" in (stripped.rows[0]?.props ?? {}),
      strippedOk: loadDocument(stripped).ok,
      videoProps: videoBlock?.type === "video" ? videoBlock.props : undefined,
    }).toStrictEqual({
      colHasBg: false,
      remainingUrls: [],
      rowHasBg: false,
      strippedOk: true,
      videoProps: {
        play: "below",
        url: "https://example.com/v",
      },
    });
  });

  it("handles HtmlDocument, Turkish İ alignment, special-character escaping, and adversarial unclosed input linearly", () => {
    const htmlDoc = createHtmlEmail({
      html: 'İ <style>.a{background-image:url(https://old.example/s.png)}</style><img src=https://old.example/u.png alt="x">',
    });
    const rewritten = rewriteAssetUrls(
      htmlDoc,
      () => "https://cdn.new/a\"b'c?x=1&y=2</style>"
    );
    const evilHtml = createHtmlEmail({
      html: `${"<img ".repeat(20_000)}${"url(".repeat(20_000)}`,
    });
    const startMs = performance.now();
    const evilUrls = collectAssetUrls(evilHtml);
    const evilRewritten = rewriteAssetUrls(evilHtml, () => null);
    const elapsedMs = performance.now() - startMs;

    expect({
      evilHtmlUnchanged: evilRewritten.html === evilHtml.html,
      evilUrls,
      hasEscapedCloseStyle: rewritten.html.includes(String.raw`\3c /style>`),
      rewrittenOk: loadDocument(rewritten).ok,
      rewrittenStartsWithI: rewritten.html.startsWith("İ "),
      roundTrippedUrls: collectAssetUrls(rewritten),
    }).toStrictEqual({
      evilHtmlUnchanged: true,
      evilUrls: [],
      hasEscapedCloseStyle: true,
      rewrittenOk: true,
      rewrittenStartsWithI: true,
      roundTrippedUrls: ["https://cdn.new/a\"b'c?x=1&y=2</style>"],
    });
    expect(elapsedMs).toBeLessThan(2000);
  });

  it("escapes literal double quotes when rewriting unquoted style attributes", () => {
    const doc = createHtmlEmail({
      html: [
        '<img style=font-family:"Arial";background:url(https://old.example/a.png) src=x>',
        '<img style=a:"onerror=alert(1)"x;background:url(https://old.example/a.png) src=x>',
      ].join("\n"),
    });
    const rewritten = rewriteAssetUrls(doc, (url) =>
      url === "https://old.example/a.png" ? "https://cdn.new/a.png" : undefined
    );
    expect(rewritten.html).toBe(
      [
        '<img style="font-family:&quot;Arial&quot;;background:url(&quot;https://cdn.new/a.png&quot;)" src=x>',
        '<img style="a:&quot;onerror=alert(1)&quot;x;background:url(&quot;https://cdn.new/a.png&quot;)" src=x>',
      ].join("\n")
    );
  });

  it("scans repeated HTML comments in linear time", () => {
    const startMs = performance.now();
    const urls = scanHtmlAssetUrls("<!--x-->".repeat(20_000));
    const elapsedMs = performance.now() - startMs;
    expect(urls).toStrictEqual([]);
    expect(elapsedMs).toBeLessThan(2000);
  });

  it("preserves an attribute separator when removing src or background adjacent to another attribute", () => {
    const doc = createHtmlEmail({
      html: [
        '<table background="https://old.example/bg.png"cellpadding="0"></table>',
        '<img src="https://old.example/a.png"alt="Logo">',
        '<img  /src="https://old.example/a.png"alt="Logo">',
        '<img src="https://old.example/a.png" alt="Logo">',
        '<img src="https://old.example/a.png"/>',
      ].join("\n"),
    });
    const stripped = rewriteAssetUrls(doc, () => null);
    expect(stripped.html).toBe(
      [
        '<table cellpadding="0"></table>',
        '<img alt="Logo">',
        '<img alt="Logo">',
        '<img alt="Logo">',
        "<img/>",
      ].join("\n")
    );
  });

  it("ignores comment markers inside CSS strings and terminates unclosed CSS quotes at unescaped newlines", () => {
    const cases = [
      {
        html: '<style>.a { content: "/*"; } .b { background-image: url(https://cdn.example/hero.png); }</style>',
        url: "https://cdn.example/hero.png",
      },
      {
        html: '<style>.a { background-image: url("https://cdn.example/a/*b*/c.png"); }</style>',
        url: "https://cdn.example/a/*b*/c.png",
      },
      {
        html: `<div style="background-image: url('https://cdn.example/a/*b/c.png')"></div>`,
        url: "https://cdn.example/a/*b/c.png",
      },
      {
        html: '<style>\n.a { content: "unclosed\n}\n.b { background-image: url(https://cdn.example/hero.png); }\n</style>',
        url: "https://cdn.example/hero.png",
      },
    ];
    for (const item of cases) {
      const doc = createHtmlEmail({ html: item.html });
      expect(collectAssetUrls(doc)).toStrictEqual([item.url]);
      const rewritten = rewriteAssetUrls(doc, (url) =>
        url.replace("https://cdn.example/", "https://cdn.new/")
      );
      expect(collectAssetUrls(rewritten)).toStrictEqual([
        item.url.replace("https://cdn.example/", "https://cdn.new/"),
      ]);
    }
  });

  it("preserves CSS string quote state across escaped quotes, backslashes, and line continuations", () => {
    const doc = createHtmlEmail({
      html: '<style>.a { content: "a\\"/*\\\n*/"; } .b { background-image: url(https://cdn.example/esc.png); } .c { content: "z\\\\"; } .d { background-image: url(https://cdn.example/bs.png); }</style>',
    });
    expect(collectAssetUrls(doc)).toStrictEqual([
      "https://cdn.example/esc.png",
      "https://cdn.example/bs.png",
    ]);
  });

  it("does not treat aborted script or style tags as raw text bodies", () => {
    const doc = createHtmlEmail({
      html: '<script<img src="https://cdn.example/a.png"><style<img src="https://cdn.example/b.png">',
    });
    expect(collectAssetUrls(doc)).toStrictEqual([
      "https://cdn.example/a.png",
      "https://cdn.example/b.png",
    ]);
    const rewritten = rewriteAssetUrls(doc, (url) =>
      url.replace("https://cdn.example/", "https://cdn.new/")
    );
    expect(collectAssetUrls(rewritten)).toStrictEqual([
      "https://cdn.new/a.png",
      "https://cdn.new/b.png",
    ]);
  });

  it("scans MSO conditional comments with tab or newline after if", () => {
    const doc = createHtmlEmail({
      html: [
        '<!--[if\tmso]><img src="https://cdn.example/mso-tab.png"><![endif]-->',
        '<!--[if\nmso]><img src="https://cdn.example/mso-nl.png"><![endif]-->',
      ].join("\n"),
    });
    expect(collectAssetUrls(doc)).toStrictEqual([
      "https://cdn.example/mso-tab.png",
      "https://cdn.example/mso-nl.png",
    ]);
  });

  it("decodes zero-padded numeric HTML entities past 16 digits", () => {
    const doc = createHtmlEmail({
      html: '<img src="&#00000000000000000104;ttps://cdn.example/a.png">',
    });
    expect(collectAssetUrls(doc)).toStrictEqual(["https://cdn.example/a.png"]);
    const rewritten = rewriteAssetUrls(doc, (url) =>
      url.replace("https://cdn.example/", "https://cdn.new/")
    );
    expect(rewritten.html).toBe('<img src="https://cdn.new/a.png">');
  });

  it("skips whitespace-only image fields across blocks and custom blocks", () => {
    const card = defineCustomBlock({
      defaults: { photo: "" },
      fields: [{ key: "photo", label: "Photo", type: "image" }],
      label: "Card",
      renderHtml: () => "<p>Card</p>",
      type: "card",
    });
    const doc = withRows([
      {
        columns: [
          {
            blocks: [
              { id: "i1", props: { src: "   " }, type: "image" },
              {
                id: "v1",
                props: {
                  playThumbnail: "\t",
                  thumbnail: "  ",
                  url: "https://example.com/v",
                },
                type: "video",
              },
              {
                id: "c1",
                props: { customType: "card", data: { photo: "   " } },
                type: "custom",
              },
            ],
            id: "col1",
            props: { backgroundImage: { url: "  " } },
            width: 100,
          },
        ],
        id: "row1",
        props: { backgroundImage: { url: "\n" } },
      },
    ]);
    const seen: string[] = [];
    expect(collectAssetUrls(doc, { customBlocks: [card] })).toStrictEqual([]);
    rewriteAssetUrls(
      doc,
      (url) => {
        seen.push(url);
        return "https://cdn.new/unexpected.png";
      },
      { customBlocks: [card] }
    );
    expect(seen).toStrictEqual([]);
  });

  it("preserves CSS token boundaries across stripped tabs, newlines, and comments while ignoring identifier prefixes like myurl()", () => {
    const html = [
      "<style>",
      ".a { background: #fff\nurl(https://cdn.old/nl.png); }",
      ".b { background: red\turl(https://cdn.old/tab.png); }",
      ".c { background: red/*c*/url(https://cdn.old/comment.png); }",
      "@import\nurl(https://cdn.old/font.css);",
      ".d { background: myurl(https://cdn.old/not-a-url.png); }",
      "</style>",
      '<div style="background: red&#10;url(https://cdn.old/inline-nl.png)"></div>',
    ].join("\n");
    const doc = createHtmlEmail({ html });

    expect(collectAssetUrls(doc)).toStrictEqual([
      "https://cdn.old/nl.png",
      "https://cdn.old/tab.png",
      "https://cdn.old/comment.png",
      "https://cdn.old/font.css",
      "https://cdn.old/inline-nl.png",
    ]);

    const rewritten = rewriteAssetUrls(doc, (url) =>
      url.replace("https://cdn.old/", "https://cdn.new/")
    );
    expect(collectAssetUrls(rewritten)).toStrictEqual([
      "https://cdn.new/nl.png",
      "https://cdn.new/tab.png",
      "https://cdn.new/comment.png",
      "https://cdn.new/font.css",
      "https://cdn.new/inline-nl.png",
    ]);
    expect(rewritten.html).toContain("myurl(https://cdn.old/not-a-url.png)");
  });

  it("decodes zero-padded hex entities, ignores overflowing numeric entities, and stops unclosed url() quotes at newlines", () => {
    const doc = createHtmlEmail({
      html: [
        '<img src="&#x00000000000000000068;ttps://cdn.old/hex.png">',
        '<img src="&#999999999999999;https://cdn.old/overflow.png">',
        '<style>.a { background: url("https://cdn.old/unclosed\n); } .b { background: url(https://cdn.old/after.png); }</style>',
      ].join(""),
    });

    expect(collectAssetUrls(doc)).toStrictEqual([
      "https://cdn.old/hex.png",
      "https://cdn.old/overflow.png",
      "https://cdn.old/after.png",
    ]);
  });
});
