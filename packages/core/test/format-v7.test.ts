import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  createEmail,
  createHtmlEditor,
  createHtmlEmail,
  isBlocksDocument,
  isHtmlDocument,
  loadBlocksDocument,
  loadDocument,
  loadHtmlDocument,
  toBlocksDocument,
  toHtmlDocument,
} from "../src/index.js";
import type { EmailDocument, HtmlOperation } from "../src/index.js";

const readHtmlFixture = () =>
  JSON.parse(
    readFileSync(
      new URL("fixtures/version-7-html.json", import.meta.url),
      "utf-8"
    )
  );

describe("Format v7 — HtmlDocument & loadDocument", () => {
  it("loads a valid v7 HtmlDocument and narrows type guards", () => {
    const fixture = readHtmlFixture();
    const loaded = loadDocument(fixture);
    expect(loaded).toStrictEqual({ document: fixture, ok: true });
    expect({
      isBlocks: loaded.ok && isBlocksDocument(loaded.document),
      isHtml: loaded.ok && isHtmlDocument(loaded.document),
    }).toStrictEqual({ isBlocks: false, isHtml: true });
    expect(loadHtmlDocument(fixture)).toMatchObject({ ok: true });
    expect(loadBlocksDocument(fixture)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/Blocks document/u),
    });
  });

  it("creates a valid v7 HtmlDocument with createHtmlEmail", () => {
    const doc = createHtmlEmail({
      html: "<html><body><p>Custom</p></body></html>",
      settings: { direction: "rtl", language: "ar", preheader: "مرحباً" },
    });
    expect(doc.kind).toBe("html");
    expect(doc.version).toBe(7);
    expect(loadDocument(doc)).toStrictEqual({ document: doc, ok: true });
    expect(loadHtmlDocument(createEmail())).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/HTML document/u),
    });
  });

  it("refuses malformed HtmlDocuments, unknown keys, pre-v7 HTML docs, and invalid previousBlocks", () => {
    expect(loadDocument({ ...readHtmlFixture(), version: 6 })).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/version 7 or later/u),
    });

    expect(loadDocument({ ...readHtmlFixture(), extra: true })).toMatchObject({
      ok: false,
    });

    expect(loadDocument({ ...readHtmlFixture(), html: 123 })).toMatchObject({
      ok: false,
    });

    const badPrev = createEmail();
    badPrev.rows[0] = {
      ...(badPrev.rows[0] as NonNullable<(typeof badPrev.rows)[0]>),
      columns: [
        { blocks: [], id: "dup", props: {}, width: 50 },
        { blocks: [], id: "dup", props: {}, width: 50 },
      ],
    };
    expect(
      loadDocument({ ...readHtmlFixture(), previousBlocks: badPrev })
    ).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/previousBlocks.*Duplicate ID/u),
    });

    const stalePrev = { ...createEmail(), version: 6 };
    expect(
      loadDocument({ ...readHtmlFixture(), previousBlocks: stalePrev })
    ).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/previousBlocks version 6/u),
    });
  });
});

describe("Format v7 — toHtmlDocument & toBlocksDocument transitions", () => {
  it("converts BlocksDocument -> HtmlDocument carrying shared settings and previousBlocks, then reverts losslessly", () => {
    const blocks = createEmail();
    blocks.settings.language = "fr";
    blocks.settings.preheader = "Bonjour";
    blocks.settings.direction = "ltr";
    blocks.settings.mergeTagSyntax = "liquid";

    const htmlDoc = toHtmlDocument(
      blocks,
      "<html><body><p>Edited HTML</p></body></html>"
    );
    expect(htmlDoc.kind).toBe("html");
    expect(htmlDoc.settings).toStrictEqual({
      direction: "ltr",
      language: "fr",
      mergeTagSyntax: "liquid",
      preheader: "Bonjour",
    });
    expect(htmlDoc.previousBlocks).toStrictEqual(blocks);

    const reverted = toBlocksDocument(htmlDoc);
    expect(reverted).toStrictEqual({ document: blocks, ok: true });
  });

  it("supports explicit converted Blocks on revert and refuses revert when previousBlocks was omitted", () => {
    const blocks = createEmail();
    const withoutSnapshot = toHtmlDocument(blocks, "<p>Raw</p>", {
      keepPreviousBlocks: false,
    });
    expect(withoutSnapshot.previousBlocks).toBeUndefined();
    expect(toBlocksDocument(withoutSnapshot)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/no saved Blocks snapshot/u),
    });

    const converted = createEmail();
    converted.settings.preheader = "Converted";
    expect(toBlocksDocument(withoutSnapshot, converted)).toStrictEqual({
      document: converted,
      ok: true,
    });
  });
});

describe("Format v7 — createHtmlEditor undo/redo & coalescing", () => {
  it("edits html and settings with undo/redo, mergeKey coalescing, and subscriber notifications", () => {
    const initial = createHtmlEmail({ html: "<p>Hello</p>" });
    const editor = createHtmlEditor({ document: initial });
    const seen: HtmlOperation[][] = [];
    const unsubscribe = editor.subscribe((ops) => seen.push(ops));

    const first = editor.apply(
      { html: "<p>Hello w</p>", type: "setHtml" },
      { mergeKey: "typing" }
    );
    const second = editor.apply(
      { html: "<p>Hello world</p>", type: "setHtml" },
      { mergeKey: "typing" }
    );
    expect({
      first,
      html: editor.getDocument().html,
      notifications: seen.length,
      second,
    }).toStrictEqual({
      first: { ok: true },
      html: "<p>Hello world</p>",
      notifications: 2,
      second: { ok: true },
    });

    // Single undo reverts the whole coalesced typing step
    const undone = editor.undo();
    const afterUndo = {
      canUndo: editor.canUndo(),
      html: editor.getDocument().html,
      undone,
    };
    const redone = editor.redo();
    expect({
      afterRedoHtml: editor.getDocument().html,
      afterUndo,
      redone,
    }).toStrictEqual({
      afterRedoHtml: "<p>Hello world</p>",
      afterUndo: { canUndo: false, html: "<p>Hello</p>", undone: true },
      redone: true,
    });
    unsubscribe();
  });

  it("validates HtmlEmailSettings language codes and clears optional fields with null", () => {
    const editor = createHtmlEditor({ document: createHtmlEmail() });
    expect(
      editor.apply({
        settings: { language: "not a valid lang!" },
        type: "updateHtmlSettings",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });

    expect(
      editor.apply({
        settings: { direction: "rtl", language: "he", preheader: "שלום" },
        type: "updateHtmlSettings",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings).toStrictEqual({
      direction: "rtl",
      language: "he",
      preheader: "שלום",
    });

    expect(
      editor.apply({
        settings: { preheader: null },
        type: "updateHtmlSettings",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings).toStrictEqual({
      direction: "rtl",
      language: "he",
    });
  });

  it("drops an open undo step when mergeKey edits return to the starting HTML", () => {
    const editor = createHtmlEditor({
      document: createHtmlEmail({ html: "<p>A</p>" }),
    });
    editor.apply({ html: "<p>AB</p>", type: "setHtml" }, { mergeKey: "k" });
    editor.apply({ html: "<p>A</p>", type: "setHtml" }, { mergeKey: "k" });
    expect(editor.canUndo()).toBe(false);

    const unionDoc: EmailDocument = editor.getDocument();
    expect(isHtmlDocument(unionDoc)).toBe(true);
  });

  it("strips explicit undefined keys in createHtmlEmail and updateHtmlSettings, and keeps legacy languages editable", () => {
    const doc = createHtmlEmail({
      settings: { language: "en_US", preheader: undefined },
    });
    expect("preheader" in doc.settings).toBe(false);

    const editor = createHtmlEditor({ document: doc });
    // Legacy language untouched: updating preheader succeeds
    expect(
      editor.apply({
        settings: { preheader: "Hello" },
        type: "updateHtmlSettings",
      })
    ).toStrictEqual({ ok: true });

    // Explicit undefined in patch preserves existing preheader
    expect(
      editor.apply({
        settings: { direction: "rtl", preheader: undefined },
        type: "updateHtmlSettings",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings).toStrictEqual({
      direction: "rtl",
      language: "en_US",
      preheader: "Hello",
    });

    // Changing language to an invalid code is still refused
    expect(
      editor.apply({
        settings: { language: "bad_lang!" },
        type: "updateHtmlSettings",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });
  });
});
