import { describe, expect, it } from "vitest";

import {
  applySyncedRowUpdate,
  countTranslationProgress,
  createEditor,
  createEmail,
  evaluateCondition,
  evaluateLoopItems,
  formatMergeTag,
  isRtlLanguage,
  loadDocument,
  resolveDocumentLocale,
  resolvePathValue,
} from "../src/index.js";
import type { DisplayCondition, Row } from "../src/index.js";

const paragraph = (text: string) => ({
  content: [
    { content: [{ text, type: "text" as const }], type: "paragraph" as const },
  ],
  type: "doc" as const,
});

describe("Format v6 — Multi-ESP Merge Tags", () => {
  it("formats Merge Tags across built-in and custom syntaxes with fallbacks", () => {
    expect({
      custom: formatMergeTag("user_name", {
        syntax: { close: "%>", open: "<%=" },
      }),
      handlebarsDefault: formatMergeTag("first_name"),
      handlebarsFallback: formatMergeTag("first_name", {
        fallback: "there",
        syntax: "handlebars",
      }),
      jinjaFallback: formatMergeTag("first_name", {
        fallback: "there",
        syntax: "jinja",
      }),
      liquidFallback: formatMergeTag("first_name", {
        fallback: 'a "friend"',
        syntax: "liquid",
      }),
      mailchimp: formatMergeTag("fname", { syntax: "mailchimp" }),
      mailchimpFallback: formatMergeTag("fname", {
        fallback: "Friend",
        syntax: "mailchimp",
      }),
    }).toStrictEqual({
      custom: "<%=user_name%>",
      handlebarsDefault: "{{first_name}}",
      handlebarsFallback:
        "{{#if first_name}}{{first_name}}{{else}}there{{/if}}",
      jinjaFallback: '{{ first_name | default("there") }}',
      liquidFallback: '{{ first_name | default: "a \\"friend\\"" }}',
      mailchimp: "*|FNAME|*",
      mailchimpFallback: "*|IF:FNAME|**|FNAME|**|ELSE:|*Friend*|END:IF|*",
    });
  });

  it("persists direction, mergeTagSyntax, and Merge Tag fallback in v6 documents", () => {
    const editor = createEditor({ document: createEmail() });
    const blockId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;

    editor.apply({
      settings: { direction: "rtl", mergeTagSyntax: "liquid" },
      type: "updateEmailSettings",
    });
    editor.apply({
      blockId,
      props: {
        content: {
          content: [
            {
              content: [
                {
                  attrs: { fallback: "friend", name: "first_name" },
                  type: "mergeTag",
                },
              ],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
      },
      type: "updateBlockProps",
    });

    expect(loadDocument(editor.getDocument())).toMatchObject({
      document: {
        settings: { direction: "rtl", mergeTagSyntax: "liquid" },
        version: 6,
      },
      ok: true,
    });
  });
});

describe("Format v6 — Display Conditions & Repeating Loops", () => {
  it("evaluates all operators, combinators, nested paths, and blocks prototype keys", () => {
    const data = {
      order: { items: [{ name: "Guji" }, { name: "Filters" }], total: 47.5 },
      plan: "pro",
      tags: ["vip", "coffee"],
    };
    const allTrue: DisplayCondition = {
      match: "all",
      rules: [
        { field: "plan", operator: "equals", value: "pro" },
        { field: "plan", operator: "notEquals", value: "free" },
        { field: "tags", operator: "contains", value: "vip" },
        { field: "tags", operator: "notContains", value: "churned" },
        { field: "order.total", operator: "gt", value: 20 },
        { field: "order.total", operator: "lt", value: 100 },
        { field: "plan", operator: "exists" },
        { field: "missingField", operator: "notExists" },
      ],
    };
    const anyTrue: DisplayCondition = {
      match: "any",
      rules: [
        { field: "plan", operator: "equals", value: "enterprise" },
        { field: "order.total", operator: "gt", value: 40 },
      ],
    };

    expect({
      allMatch: evaluateCondition(allTrue, data),
      anyMatch: evaluateCondition(anyTrue, data),
      blockedCtor: resolvePathValue(data, "constructor.name"),
      blockedProto: resolvePathValue(data, "__proto__.polluted"),
      loopCount: evaluateLoopItems(
        { collection: "order.items", itemAlias: "item" },
        data
      ).length,
      missingLoop: evaluateLoopItems(
        { collection: "missing", itemAlias: "item" },
        data
      ),
      nested: resolvePathValue(data, "order.total"),
    }).toStrictEqual({
      allMatch: true,
      anyMatch: true,
      blockedCtor: undefined,
      blockedProto: undefined,
      loopCount: 2,
      missingLoop: [],
      nested: 47.5,
    });
  });

  it("refuses unsafe condition field paths or loop aliases", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;

    expect(
      editor.apply({
        props: {
          condition: {
            match: "all",
            rules: [
              { field: "plan; drop()", operator: "equals", value: "pro" },
            ],
          },
        },
        rowId,
        type: "updateRowProps",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });

    expect(
      editor.apply({
        props: {
          loop: { collection: "order.items", itemAlias: "1bad" },
        },
        rowId,
        type: "updateRowProps",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });
  });
});

describe("Format v6 — Design & Content Locks", () => {
  it("allows content edits under a design lock while refusing design, layout, removal, and unlock", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    const blockId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;

    editor.apply({
      props: { lock: { design: true } },
      rowId,
      type: "updateRowProps",
    });

    expect({
      contentEdit: editor.apply({
        blockId,
        props: { content: paragraph("Updated copy") },
        type: "updateBlockProps",
      }),
      designEdit: editor.apply({
        blockId,
        props: { paddingTop: 24 },
        type: "updateBlockProps",
      }),
      layoutEdit: editor.apply({
        layout: "50/50",
        rowId,
        type: "setRowLayout",
      }),
      removeRow: editor.apply({ rowId, type: "removeRow" }),
      unlockWithoutBypass: editor.apply({
        props: { lock: null },
        rowId,
        type: "updateRowProps",
      }),
    }).toMatchObject({
      contentEdit: { ok: true },
      designEdit: { code: "locked", ok: false },
      layoutEdit: { code: "locked", ok: false },
      removeRow: { code: "locked", ok: false },
      unlockWithoutBypass: { code: "locked", ok: false },
    });
  });

  it("refuses content edits under a content lock and honors bypassLocks for admins", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    const blockId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;

    editor.apply({
      props: { lock: { content: true, design: true } },
      rowId,
      type: "updateRowProps",
    });

    expect(
      editor.apply({
        blockId,
        props: { content: paragraph("Blocked") },
        type: "updateBlockProps",
      })
    ).toMatchObject({ code: "locked", ok: false });

    expect(
      editor.apply(
        { props: { lock: null }, rowId, type: "updateRowProps" },
        { bypassLocks: true }
      )
    ).toStrictEqual({ ok: true });

    expect(
      editor.apply({
        blockId,
        props: { paddingTop: 12 },
        type: "updateBlockProps",
      })
    ).toStrictEqual({ ok: true });
  });
});

describe("Format v6 — Synced Rows", () => {
  it("propagates edits across matching synced rows atomically with undo and supports detach", () => {
    const editor = createEditor({ document: createEmail() });
    const row1Id = editor.getDocument().rows[0]?.id as string;
    const block1Id = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;

    editor.apply({
      props: { syncedRowId: "footer-1", syncedRowName: "Legal footer" },
      rowId: row1Id,
      type: "updateRowProps",
    });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            { props: { content: paragraph("Old footer") }, type: "text" },
          ],
        },
      ],
      index: 1,
      layout: "100",
      props: { syncedRowId: "footer-1", syncedRowName: "Legal footer" },
      type: "insertRow",
    });
    const row2Id = inserted.ok ? (inserted.createdId as string) : "";

    editor.apply({
      blockId: block1Id,
      props: { content: paragraph("New legal footer 2026") },
      type: "updateBlockProps",
    });
    editor.apply({ rowId: row1Id, type: "syncRowFromInstance" });

    expect(
      editor.getDocument().rows[1]?.columns[0]?.blocks[0]?.props
    ).toMatchObject({ content: paragraph("New legal footer 2026") });

    editor.undo();
    expect(
      editor.getDocument().rows[1]?.columns[0]?.blocks[0]?.props
    ).toMatchObject({ content: paragraph("Old footer") });

    editor.apply({ rowId: row2Id, type: "detachSyncedRow" });
    expect({
      syncedRowId: editor.getDocument().rows[1]?.props.syncedRowId,
      syncedRowName: editor.getDocument().rows[1]?.props.syncedRowName,
    }).toStrictEqual({ syncedRowId: undefined, syncedRowName: undefined });
  });

  it("propagates synced rows across external documents via applySyncedRowUpdate", () => {
    const source = createEditor({ document: createEmail() });
    const sourceRowId = source.getDocument().rows[0]?.id as string;
    const sourceBlockId = source.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;
    source.apply({
      props: { syncedRowId: "footer-1" },
      rowId: sourceRowId,
      type: "updateRowProps",
    });
    source.apply({
      blockId: sourceBlockId,
      props: { content: paragraph("Shared footer") },
      type: "updateBlockProps",
    });

    const target = createEditor({ document: createEmail() });
    target.apply({
      props: { syncedRowId: "footer-1" },
      rowId: target.getDocument().rows[0]?.id as string,
      type: "updateRowProps",
    });

    const updated = applySyncedRowUpdate(
      target.getDocument(),
      "footer-1",
      source.getDocument().rows[0] as Row
    );
    expect(updated.rows[0]?.columns[0]?.blocks[0]?.props).toMatchObject({
      content: paragraph("Shared footer"),
    });
  });
});

describe("Format v6 — RTL & Translated Emails", () => {
  it("detects RTL language codes", () => {
    expect({
      ar: isRtlLanguage("ar"),
      arSa: isRtlLanguage("ar-SA"),
      enUs: isRtlLanguage("en-US"),
      he: isRtlLanguage("he"),
    }).toStrictEqual({ ar: true, arSa: true, enUs: false, he: true });
  });

  it("manages translations with undo/redo, resolves locales cleanly, and counts progress", () => {
    const editor = createEditor({ document: createEmail() });
    const blockId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;
    editor.apply({
      settings: { language: "en", preheader: "Fresh roast" },
      type: "updateEmailSettings",
    });
    editor.apply({
      blockId,
      props: { content: paragraph("Hello world") },
      type: "updateBlockProps",
    });
    editor.apply({
      locale: "ar",
      type: "setTranslation",
      variant: {
        blocks: { [blockId]: { content: paragraph("مرحباً بالعالم") } },
        direction: "rtl",
      },
    });

    const doc = editor.getDocument();
    const arabic = resolveDocumentLocale(doc, "ar");

    expect(countTranslationProgress(doc, "ar")).toStrictEqual({
      missingBlockIds: [],
      missingPreheader: true,
      total: 2,
      translated: 1,
    });
    expect({
      arabicBlock: arabic.rows[0]?.columns[0]?.blocks[0]?.props,
      arabicDir: arabic.settings.direction,
      arabicLang: arabic.settings.language,
      baseBlock: doc.rows[0]?.columns[0]?.blocks[0]?.props,
      baseLang: doc.settings.language,
    }).toMatchObject({
      arabicBlock: { content: paragraph("مرحباً بالعالم") },
      arabicDir: "rtl",
      arabicLang: "ar",
      baseBlock: { content: paragraph("Hello world") },
      baseLang: "en",
    });

    editor.apply({ locale: "ar", type: "removeTranslation" });
    expect(editor.getDocument().translations).toBeUndefined();
    editor.undo();
    expect(editor.getDocument().translations?.ar?.direction).toBe("rtl");
  });
});
