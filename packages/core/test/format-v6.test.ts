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
  stripSyncedRowIdentity,
  stripSyncedRowReferences,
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
      liquidFallback: "{{ first_name | default: 'a \"friend\"' }}",
      mailchimp: "*|FNAME|*",
      mailchimpFallback: "*|IF:FNAME|**|FNAME|**|ELSE:|*Friend*|END:IF|*",
    });
  });

  it("delegates to CustomMergeTagSyntax.formatMergeTag when provided", () => {
    const custom = {
      close: "}",
      formatMergeTag: (name: string, fallback?: string) =>
        fallback === undefined ? `\${${name}}` : `\${${name}!"${fallback}"}`,
      open: "${",
    };

    expect({
      emptyFallback: formatMergeTag("first_name", {
        fallback: "",
        syntax: custom,
      }),
      fallbackOnlyDelimiter: formatMergeTag("first_name", {
        fallback: "friend",
        syntax: { close: "}}", open: "{{" },
      }),
      noFallback: formatMergeTag("first_name", { syntax: custom }),
      withFallback: formatMergeTag("first_name", {
        fallback: "friend",
        syntax: custom,
      }),
    }).toStrictEqual({
      emptyFallback: `\${first_name}`,
      fallbackOnlyDelimiter: "{{first_name}}",
      noFallback: `\${first_name}`,
      withFallback: `\${first_name!"friend"}`,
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
        version: 7,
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

  it("preserves column and block IDs only for preserveRowId in applySyncedRowUpdate", () => {
    const source = createEditor({ document: createEmail() });
    const sourceRow = source.getDocument().rows[0] as Row;
    const sourceColId = sourceRow.columns[0]?.id as string;
    const sourceBlockId = sourceRow.columns[0]?.blocks[0]?.id as string;
    source.apply({
      props: {
        backgroundColor: "#f8fafc",
        syncedRowId: "shared-cta",
        syncedRowName: "Shared CTA",
      },
      rowId: sourceRow.id,
      type: "updateRowProps",
    });
    const updatedSourceRow = source.getDocument().rows[0] as Row;

    const target = createEditor({ document: createEmail() });
    const keepRowId = target.getDocument().rows[0]?.id as string;
    target.apply({
      props: { syncedRowId: "shared-cta" },
      rowId: keepRowId,
      type: "updateRowProps",
    });
    const otherInsert = target.apply({
      columns: [
        { blocks: [{ props: { content: paragraph("Old") }, type: "text" }] },
      ],
      index: 1,
      layout: "100",
      props: { syncedRowId: "shared-cta" },
      type: "insertRow",
    });
    const otherRowId = otherInsert.ok ? (otherInsert.createdId as string) : "";

    const updated = applySyncedRowUpdate(
      target.getDocument(),
      "shared-cta",
      updatedSourceRow,
      { preserveRowId: keepRowId }
    );
    const preserved = updated.rows.find((row) => row.id === keepRowId);
    const regenerated = updated.rows.find((row) => row.id === otherRowId);

    expect({
      preservedBlockId: preserved?.columns[0]?.blocks[0]?.id,
      preservedColId: preserved?.columns[0]?.id,
      preservedProps: preserved?.props,
      regeneratedDiffersBlock:
        regenerated?.columns[0]?.blocks[0]?.id !== sourceBlockId,
      regeneratedDiffersCol: regenerated?.columns[0]?.id !== sourceColId,
      regeneratedProps: regenerated?.props,
    }).toStrictEqual({
      preservedBlockId: sourceBlockId,
      preservedColId: sourceColId,
      preservedProps: {
        backgroundColor: "#f8fafc",
        syncedRowId: "shared-cta",
        syncedRowName: "Shared CTA",
      },
      regeneratedDiffersBlock: true,
      regeneratedDiffersCol: true,
      regeneratedProps: {
        backgroundColor: "#f8fafc",
        syncedRowId: "shared-cta",
        syncedRowName: "Shared CTA",
      },
    });
  });

  it("regenerates colliding column or block IDs when preserveRowId is passed across documents", () => {
    const base = createEmail();
    const targetDoc = structuredClone(base);
    const unsyncedRow = targetDoc.rows[0] as Row;
    const sharedColId = unsyncedRow.columns[0]?.id as string;
    const sharedBlockId = unsyncedRow.columns[0]?.blocks[0]?.id as string;
    const syncedRow: Row = {
      columns: [
        {
          blocks: [
            { id: "old-b", props: { content: paragraph("Old") }, type: "text" },
          ],
          id: "old-c",
          props: {},
          width: 100,
        },
      ],
      id: "synced-row-1",
      props: { syncedRowId: "brand-banner" },
    };
    targetDoc.rows.push(syncedRow);

    const externalSource: Row = {
      columns: [
        {
          blocks: [
            {
              id: sharedBlockId,
              props: { content: paragraph("New") },
              type: "text",
            },
          ],
          id: sharedColId,
          props: {},
          width: 100,
        },
      ],
      id: "external-row",
      props: { syncedRowId: "brand-banner" },
    };

    const updated = applySyncedRowUpdate(
      targetDoc,
      "brand-banner",
      externalSource,
      { preserveRowId: "synced-row-1" }
    );
    const loaded = loadDocument(updated);
    const updatedSynced = updated.rows.find((row) => row.id === "synced-row-1");

    expect({
      blockIdRegenerated:
        updatedSynced?.columns[0]?.blocks[0]?.id !== sharedBlockId,
      colIdRegenerated: updatedSynced?.columns[0]?.id !== sharedColId,
      ok: loaded.ok,
    }).toStrictEqual({
      blockIdRegenerated: true,
      colIdRegenerated: true,
      ok: true,
    });
  });

  it("strips synced identity from a single Row and all Rows in a document while keeping locks", () => {
    const editor = createEditor({ document: createEmail() });
    const row1Id = editor.getDocument().rows[0]?.id as string;
    editor.apply({
      props: {
        backgroundColor: "#fafafa",
        lock: { content: true, design: true },
        syncedRowId: "global-header",
        syncedRowName: "Global header",
      },
      rowId: row1Id,
      type: "updateRowProps",
    });
    editor.apply({
      columns: [
        { blocks: [{ props: { content: paragraph("Two") }, type: "text" }] },
      ],
      index: 1,
      layout: "100",
      props: {
        lock: { design: true },
        syncedRowId: "global-footer",
        syncedRowName: "Global footer",
      },
      type: "insertRow",
    });

    const originalDoc = editor.getDocument();
    const originalRow = originalDoc.rows[0] as Row;
    const strippedRow = stripSyncedRowIdentity(originalRow);
    const strippedDoc = stripSyncedRowReferences(originalDoc);

    expect({
      docRow0Props: strippedDoc.rows[0]?.props,
      docRow1Props: strippedDoc.rows[1]?.props,
      originalRowHasId: "syncedRowId" in originalRow.props,
      rowHasId: "syncedRowId" in strippedRow.props,
      rowHasName: "syncedRowName" in strippedRow.props,
      rowProps: strippedRow.props,
    }).toStrictEqual({
      docRow0Props: {
        backgroundColor: "#fafafa",
        lock: { content: true, design: true },
      },
      docRow1Props: { lock: { design: true } },
      originalRowHasId: true,
      rowHasId: false,
      rowHasName: false,
      rowProps: {
        backgroundColor: "#fafafa",
        lock: { content: true, design: true },
      },
    });
  });
});

describe("Format v6 — RTL & Translated Emails", () => {
  it("detects RTL language codes", () => {
    expect({
      ar: isRtlLanguage("ar"),
      arSa: isRtlLanguage("ar-SA"),
      ckb: isRtlLanguage("ckb"),
      ckbIq: isRtlLanguage("ckb-IQ"),
      enUs: isRtlLanguage("en-US"),
      he: isRtlLanguage("he"),
    }).toStrictEqual({
      ar: true,
      arSa: true,
      ckb: true,
      ckbIq: true,
      enUs: false,
      he: true,
    });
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

  it("enforces lock.content and block schema invariants on setTranslation and removeTranslation", () => {
    const editor = createEditor({ document: createEmail() });
    const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
    const textId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;
    const headingRes = editor.apply({
      blockType: "heading",
      columnId,
      index: 1,
      type: "insertBlock",
    });
    const headingId = headingRes.ok ? (headingRes.createdId ?? "") : "";
    const btnRes = editor.apply({
      blockType: "button",
      columnId,
      index: 2,
      props: { label: "Buy" },
      type: "insertBlock",
    });
    const btnId = btnRes.ok ? (btnRes.createdId ?? "") : "";
    const imgRes = editor.apply({
      blockType: "image",
      columnId,
      index: 3,
      props: { decorative: true, src: "https://cdn.example/a.png" },
      type: "insertBlock",
    });
    const imgId = imgRes.ok ? (imgRes.createdId ?? "") : "";

    // Lock text content
    editor.apply(
      {
        blockId: textId,
        props: { lock: { content: true } },
        type: "updateBlockProps",
      },
      { bypassLocks: true }
    );

    const lockedSet = editor.apply({
      locale: "fr",
      type: "setTranslation",
      variant: { blocks: { [textId]: { content: paragraph("Bonjour") } } },
    });
    const bypassedSet = editor.apply(
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [textId]: { content: paragraph("Bonjour") } } },
      },
      { bypassLocks: true }
    );
    const lockedRemove = editor.apply({
      locale: "fr",
      type: "removeTranslation",
    });

    expect({ bypassedSet, lockedRemove, lockedSet }).toMatchObject({
      bypassedSet: { ok: true },
      lockedRemove: { code: "locked", ok: false },
      lockedSet: { code: "locked", ok: false },
    });

    expect({
      blankBtn: editor.apply({
        locale: "es",
        type: "setTranslation",
        variant: { blocks: { [btnId]: { label: "   " } } },
      }),
      decorativeImg: editor.apply({
        locale: "es",
        type: "setTranslation",
        variant: { blocks: { [imgId]: { alt: "Photo" } } },
      }),
      headingList: editor.apply({
        locale: "es",
        type: "setTranslation",
        variant: {
          blocks: {
            [headingId]: {
              content: {
                content: [
                  {
                    content: [
                      {
                        content: [
                          {
                            content: [{ text: "Bullet", type: "text" }],
                            type: "paragraph",
                          },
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
          },
        },
      }),
    }).toMatchObject({
      blankBtn: { code: "invalidProps", ok: false },
      decorativeImg: { code: "invalidProps", ok: false },
      headingList: { code: "invalidProps", ok: false },
    });

    // Saved document with blank button override still resolves to a loadDocument()-valid doc
    const docWithBadOverride = structuredClone(editor.getDocument());
    docWithBadOverride.translations = {
      de: { blocks: { [btnId]: { label: "   " }, [imgId]: { alt: "Bad" } } },
    };
    expect(
      loadDocument(resolveDocumentLocale(docWithBadOverride, "de")).ok
    ).toBe(true);
  });

  it("refuses removed title overrides, keeps linked-image blank alt safe, and leaves unrelated locale edits unblocked", () => {
    const editor = createEditor({ document: createEmail() });
    const colId = editor.getDocument().rows[0]?.columns[0]?.id as string;
    const textId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;
    const imgRes = editor.apply({
      blockType: "image",
      columnId: colId,
      index: 1,
      props: { alt: "Hero", src: "https://cdn.example/hero.png" },
      type: "insertBlock",
    });
    const imgId = imgRes.ok ? (imgRes.createdId ?? "") : "";

    editor.apply({
      locale: "fr",
      type: "setTranslation",
      variant: { blocks: { [imgId]: { alt: "" } } },
    });
    editor.apply({
      blockId: imgId,
      props: { href: "https://example.com" },
      type: "updateBlockProps",
    });
    const resolvedLinked = resolveDocumentLocale(editor.getDocument(), "fr");
    expect(loadDocument(resolvedLinked).ok).toBe(true);

    editor.apply({
      blockId: imgId,
      props: { alt: null, decorative: true, href: null },
      type: "updateBlockProps",
    });
    const prevFr = editor.getDocument().translations?.fr;
    const editOther = editor.apply({
      locale: "fr",
      type: "setTranslation",
      variant: {
        ...prevFr,
        blocks: {
          ...prevFr?.blocks,
          [textId]: { content: paragraph("Salut") },
        },
      },
    });
    expect(editOther).toStrictEqual({ ok: true });

    const v7WithTitle = structuredClone(
      editor.getDocument()
    ) as unknown as Record<string, unknown>;
    v7WithTitle.translations = {
      es: { blocks: { [textId]: { title: "Legacy" } } },
    };

    const v6WithTitle = structuredClone(v7WithTitle);
    v6WithTitle.version = 6;
    const migrated = loadDocument(v6WithTitle);

    expect({
      migratedOk: migrated.ok,
      migratedOverride:
        migrated.ok && migrated.document.kind === "blocks"
          ? migrated.document.translations?.es?.blocks?.[textId]
          : undefined,
      v7Rejected: loadDocument(v7WithTitle).ok,
    }).toStrictEqual({
      migratedOk: true,
      migratedOverride: {},
      v7Rejected: false,
    });
  });

  it("rejects prototype keys in translations maps and blocks unsafe paths", () => {
    const doc = createEmail();
    const withProtoLocale = structuredClone(doc) as unknown as Record<
      string,
      unknown
    >;
    withProtoLocale.translations = JSON.parse(
      '{"__proto__":{"direction":"ltr"}}'
    );
    const withProtoBlock = structuredClone(doc) as unknown as Record<
      string,
      unknown
    >;
    withProtoBlock.translations = {
      fr: { blocks: JSON.parse('{"__proto__":{"label":"x"}}') },
    };
    const poisoned = JSON.parse(
      '{"__proto__":{"polluted":1},"constructor":"evil"}'
    ) as Record<string, unknown>;

    expect({
      ctorPath: resolvePathValue(poisoned, "constructor"),
      protoBlock: loadDocument(withProtoBlock).ok,
      protoLocale: loadDocument(withProtoLocale).ok,
      protoPath: resolvePathValue(poisoned, "__proto__"),
    }).toStrictEqual({
      ctorPath: undefined,
      protoBlock: false,
      protoLocale: false,
      protoPath: undefined,
    });
  });

  it("validates condition comparisons, finite rule values, and video thumbnail content locks", () => {
    expect({
      missingEq: evaluateCondition(
        {
          match: "all",
          rules: [{ field: "missing", operator: "equals", value: "undefined" }],
        },
        {}
      ),
      nullEq: evaluateCondition(
        {
          match: "all",
          rules: [{ field: "empty", operator: "equals", value: "null" }],
        },
        { empty: null }
      ),
      objEq: evaluateCondition(
        {
          match: "all",
          rules: [
            { field: "obj", operator: "equals", value: "[object Object]" },
          ],
        },
        { obj: { a: 1 } }
      ),
    }).toStrictEqual({ missingEq: false, nullEq: false, objEq: false });

    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
    const vid = editor.apply({
      blockType: "video",
      columnId,
      index: 1,
      props: {
        label: "Watch",
        lock: { design: true },
        url: "https://example.com/v",
      },
      type: "insertBlock",
    });
    const vidId = vid.ok ? (vid.createdId ?? "") : "";

    expect({
      nanRule: editor.apply({
        props: {
          condition: {
            match: "all",
            rules: [{ field: "total", operator: "gt", value: Number.NaN }],
          },
        },
        rowId,
        type: "updateRowProps",
      }),
      videoThumb: editor.apply({
        blockId: vidId,
        props: { thumbnail: "https://cdn.example/thumb.png" },
        type: "updateBlockProps",
      }),
    }).toMatchObject({
      nanRule: { code: "invalidProps", ok: false },
      videoThumb: { ok: true },
    });
  });

  it("hardens Merge Tag fallback values against ESP template injection across all built-in syntaxes", () => {
    const liquid = formatMergeTag("name", {
      fallback: 'x" }} {% assign pwn = 1 %} {{"',
      syntax: "liquid",
    });
    const liquidQuoteSplit = formatMergeTag("name", {
      fallback: `'}"}{"% assign pwn = 1 %"}'`,
      syntax: "liquid",
    });
    const handlebars = formatMergeTag("name", {
      fallback: "{{/if}}{{secret}}{{#if true}}",
      syntax: "handlebars",
    });
    const handlebarsBoundary = formatMergeTag("name", {
      fallback: "}there{\\",
      syntax: "handlebars",
    });
    const mailchimp = formatMergeTag("name", {
      fallback: "*|END:IF|**|SECRET|*",
      syntax: "mailchimp",
    });
    const mailchimpBoundary = formatMergeTag("name", {
      fallback: "|SECRET|",
      syntax: "mailchimp",
    });
    const jinja = formatMergeTag("name", {
      fallback: 'hi\n"}} {% set pwn = 1 %}',
      syntax: "jinja",
    });

    expect({
      handlebarsBoundary,
      handlebarsHasInjectedTag: handlebars.includes("{{secret}}"),
      jinjaHasNewline: jinja.includes("\n"),
      jinjaHasRawTag: jinja.includes("{%"),
      liquidHasTag: liquid.includes("{%"),
      liquidQuoteSplitHasTag:
        liquidQuoteSplit.includes("{%") || liquidQuoteSplit.includes("}} "),
      mailchimpBoundary,
      mailchimpHasInjectedTag: mailchimp.includes("*|SECRET|*"),
    }).toStrictEqual({
      handlebarsBoundary: "{{#if name}}{{name}}{{else}}there{{/if}}",
      handlebarsHasInjectedTag: false,
      jinjaHasNewline: false,
      jinjaHasRawTag: false,
      liquidHasTag: false,
      liquidQuoteSplitHasTag: false,
      mailchimpBoundary: "*|IF:NAME|**|NAME|**|ELSE:|*SECRET*|END:IF|*",
      mailchimpHasInjectedTag: false,
    });
  });

  it("blocks lock self-clearing on content-locked Blocks and guards child locked Blocks during Row mutations", () => {
    const editor = createEditor({ document: createEmail() });
    const row1Id = editor.getDocument().rows[0]?.id as string;
    const block1Id = editor.getDocument().rows[0]?.columns[0]?.blocks[0]
      ?.id as string;

    // Lock only content on block1
    editor.apply(
      {
        blockId: block1Id,
        props: { lock: { content: true } },
        type: "updateBlockProps",
      },
      { bypassLocks: true }
    );

    const clearLock = editor.apply({
      blockId: block1Id,
      props: { lock: null },
      type: "updateBlockProps",
    });
    const removeRow = editor.apply({ rowId: row1Id, type: "removeRow" });

    // Multi-column row with a locked block in column 2
    const insertedRow = editor.apply({
      columns: [
        { blocks: [{ props: { content: paragraph("A") }, type: "text" }] },
        {
          blocks: [
            {
              props: { content: paragraph("B"), lock: { content: true } },
              type: "text",
            },
          ],
        },
      ],
      index: editor.getDocument().rows.length,
      layout: "50/50",
      type: "insertRow",
    });
    const row2Id = insertedRow.ok ? (insertedRow.createdId ?? "") : "";
    const collapseLayout = editor.apply({
      layout: "100",
      rowId: row2Id,
      type: "setRowLayout",
    });

    // Synced row pair where target row holds a locked child block
    const syncedSource = editor.apply({
      columns: [
        { blocks: [{ props: { content: paragraph("Source") }, type: "text" }] },
      ],
      index: editor.getDocument().rows.length,
      layout: "100",
      props: { syncedRowId: "footer-sync" },
      type: "insertRow",
    });
    const sourceRowId = syncedSource.ok ? (syncedSource.createdId ?? "") : "";
    editor.apply({
      columns: [
        {
          blocks: [
            {
              props: { content: paragraph("Locked"), lock: { design: true } },
              type: "text",
            },
          ],
        },
      ],
      index: editor.getDocument().rows.length,
      layout: "100",
      props: { syncedRowId: "footer-sync" },
      type: "insertRow",
    });
    const syncOverLocked = editor.apply({
      rowId: sourceRowId,
      type: "syncRowFromInstance",
    });

    expect({
      clearLock,
      collapseLayout,
      removeRow,
      syncOverLocked,
    }).toMatchObject({
      clearLock: { code: "locked", ok: false },
      collapseLayout: { code: "locked", ok: false },
      removeRow: { code: "locked", ok: false },
      syncOverLocked: { code: "locked", ok: false },
    });
  });

  it("resets direction to ltr when resolving an LTR translation on an RTL base email", () => {
    const doc = createEmail({
      settings: { direction: "rtl", language: "ar" },
    });
    const withFr = {
      ...doc,
      translations: {
        fr: { blocks: {}, preheader: "Bonjour" },
      },
    };
    const resolved = resolveDocumentLocale(withFr, "fr");
    expect({
      direction: resolved.settings.direction,
      language: resolved.settings.language,
    }).toStrictEqual({
      direction: "ltr",
      language: "fr",
    });
  });
});
