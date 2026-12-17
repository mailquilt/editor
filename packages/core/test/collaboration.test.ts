import { describe, expect, it } from "vitest";

import {
  createEditor,
  createEmail,
  createHtmlEditor,
  createHtmlEmail,
  defineCustomBlock,
  isSameDocument,
  loadDocument,
  loadHtmlOperations,
  loadOperations,
  validateOperation,
} from "../src/index.js";
import type {
  ChangeMeta,
  HtmlOperation,
  Operation,
  RichTextDocument,
} from "../src/index.js";

const textDoc = (text: string): RichTextDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const makeSeededEmail = () => {
  const doc = createEmail();
  const editor = createEditor({ document: doc });
  const rowRes = editor.apply({ index: 0, layout: "100", type: "insertRow" });
  if (!rowRes.ok || !rowRes.createdId) {
    throw new Error("Expected row");
  }
  const colId = editor.getDocument().rows[0]?.columns[0]?.id;
  if (!colId) {
    throw new Error("Expected column");
  }
  const blockRes = editor.apply({
    blockType: "text",
    columnId: colId,
    index: 0,
    props: { content: textDoc("Hello") },
    type: "insertBlock",
  });
  if (!blockRes.ok || !blockRes.createdId) {
    throw new Error("Expected block");
  }
  return {
    blockId: blockRes.createdId,
    columnId: colId,
    document: editor.getDocument(),
    rowId: rowRes.createdId,
  };
};

describe("loadOperations & validateOperation", () => {
  it("validates untrusted remote operations and rejects malicious or malformed payloads", () => {
    const { columnId } = makeSeededEmail();
    const valid = loadOperations([
      {
        at: { columnId, index: 0 },
        block: {
          id: "blk-safe",
          props: {
            href: "https://editor.mailquilt.com",
            label: "Click",
          },
          type: "button",
        },
        type: "insert",
      },
    ]);
    const badScheme = validateOperation({
      at: { columnId, index: 0 },
      block: {
        id: "blk-xss",
        props: {
          href: `${"javascript"}:alert(1)`,
          label: "Bad",
        },
        type: "button",
      },
      type: "insert",
    });

    expect({
      badScheme: badScheme.ok,
      negIndex: validateOperation({
        at: { columnId, index: -1 },
        block: { id: "b1", props: {}, type: "divider" },
        type: "insert",
      }).ok,
      notArray: loadOperations("not-an-array").ok,
      unknownType: loadOperations([{ type: "dropTable" }]).ok,
      valid: valid.ok,
    }).toStrictEqual({
      badScheme: false,
      negIndex: false,
      notArray: false,
      unknownType: false,
      valid: true,
    });
  });

  it("enforces custom block validate() on remote insert operations", () => {
    const { columnId } = makeSeededEmail();
    const badgeBlock = defineCustomBlock<{ code: string }>({
      defaults: { code: "OK" },
      fields: [],
      label: "Badge",
      renderCanvas: () => "<span>Badge</span>",
      renderHtml: () => "<span>Badge</span>",
      type: "badge",
      validate: (data) =>
        typeof data === "object" &&
        data !== null &&
        typeof (data as { code?: unknown }).code === "string" &&
        (data as { code: string }).code.length >= 2
          ? { ok: true, value: { code: (data as { code: string }).code } }
          : { ok: false, reason: "Badge code must be at least 2 characters" },
    });

    const bad = validateOperation(
      {
        at: { columnId, index: 0 },
        block: {
          id: "custom-1",
          props: { customType: "badge", data: { code: "X" } },
          type: "custom",
        },
        type: "insert",
      },
      { customBlocks: [badgeBlock] }
    );
    expect(bad).toMatchObject({
      ok: false,
      reason: "Badge code must be at least 2 characters",
    });
  });
});

describe("Editor.applyRemote & ChangeMeta", () => {
  it("syncs two peers with ChangeMeta.origin without echoing or polluting local undo/redo", () => {
    const { blockId, columnId, document } = makeSeededEmail();
    const peerA = createEditor({ document });
    const peerB = createEditor({ document });

    const originsA: ChangeMeta["origin"][] = [];
    const originsB: ChangeMeta["origin"][] = [];
    const remoteResults: boolean[] = [];

    peerA.subscribe((ops, meta) => {
      originsA.push(meta.origin);
      if (meta.origin !== "remote") {
        remoteResults.push(peerB.applyRemote(ops).ok);
      }
    });
    peerB.subscribe((ops, meta) => {
      originsB.push(meta.origin);
      if (meta.origin !== "remote") {
        remoteResults.push(peerA.applyRemote(ops).ok);
      }
    });

    const btn = peerA.apply({
      blockType: "button",
      columnId,
      index: 1,
      props: { href: "https://editor.mailquilt.com", label: "Launch" },
      type: "insertBlock",
    });
    const afterInsertMatch = isSameDocument(
      peerA.getDocument(),
      peerB.getDocument()
    );
    const undoAfterRemote = { a: peerA.canUndo(), b: peerB.canUndo() };

    peerB.apply({
      blockId,
      props: { content: textDoc("Updated by B") },
      type: "updateBlockProps",
    });
    const undone = peerB.undo();
    const afterUndoMatch = isSameDocument(
      peerA.getDocument(),
      peerB.getDocument()
    );
    const redone = peerB.redo();
    const afterRedoMatch = isSameDocument(
      peerA.getDocument(),
      peerB.getDocument()
    );

    expect({
      afterInsertMatch,
      afterRedoMatch,
      afterUndoMatch,
      allRemoteOk: remoteResults.every(Boolean),
      btnOk: btn.ok,
      originsA,
      originsB,
      redone,
      undoAfterRemote,
      undone,
    }).toStrictEqual({
      afterInsertMatch: true,
      afterRedoMatch: true,
      afterUndoMatch: true,
      allRemoteOk: true,
      btnOk: true,
      originsA: ["local", "remote", "remote", "remote"],
      originsB: ["remote", "local", "undo", "redo"],
      redone: true,
      undoAfterRemote: { a: true, b: false },
      undone: true,
    });
  });

  it("closes open mergeKey on applyRemote and preserves local redo stack", () => {
    const { blockId, document } = makeSeededEmail();
    const editor = createEditor({ document });

    editor.apply(
      {
        blockId,
        props: { content: textDoc("Draft 1") },
        type: "updateBlockProps",
      },
      { mergeKey: "typing" }
    );
    editor.apply(
      {
        blockId,
        props: { content: textDoc("Draft 2") },
        type: "updateBlockProps",
      },
      { mergeKey: "typing" }
    );
    const firstUndo = editor.undo();

    const prevSettings = editor.getDocument().settings;
    const remoteRes = editor.applyRemote([
      {
        emailSettings: true,
        previousProps: prevSettings,
        props: { ...prevSettings, preheader: "Remote preheader" },
        type: "setProps",
      },
    ]);
    const redoPreserved = editor.canRedo();

    editor.apply(
      {
        blockId,
        props: { content: textDoc("After remote 1") },
        type: "updateBlockProps",
      },
      { mergeKey: "typing" }
    );
    const settingsNow = editor.getDocument().settings;
    editor.applyRemote([
      {
        emailSettings: true,
        previousProps: settingsNow,
        props: { ...settingsNow, preheader: "Remote preheader 2" },
        type: "setProps",
      },
    ]);
    editor.apply(
      {
        blockId,
        props: { content: textDoc("After remote 2") },
        type: "updateBlockProps",
      },
      { mergeKey: "typing" }
    );
    const undoSplit = editor.undo();
    const afterSplit = editor.getDocument().rows[0]?.columns[0]?.blocks[0];

    expect({
      afterSplitContent:
        afterSplit?.type === "text" ? afterSplit.props.content : undefined,
      firstUndo,
      redoPreserved,
      remoteRes,
      undoSplit,
    }).toStrictEqual({
      afterSplitContent: textDoc("After remote 1"),
      firstUndo: true,
      redoPreserved: true,
      remoteRes: { appliedCount: 1, ok: true },
      undoSplit: true,
    });
  });

  it("rejects conflicting, duplicate-ID, type-mismatched, or out-of-bounds batches atomically", () => {
    const { blockId, columnId, document } = makeSeededEmail();
    const editor = createEditor({ document });
    const before = editor.getDocument();
    let notified = 0;
    editor.subscribe(() => {
      notified += 1;
    });

    const emptyRes = editor.applyRemote([]);

    const prevSettings = editor.getDocument().settings;
    const partialFail = editor.applyRemote([
      {
        emailSettings: true,
        previousProps: prevSettings,
        props: { ...prevSettings, preheader: "Should roll back" },
        type: "setProps",
      },
      {
        at: { columnId, index: 99 },
        block: { id: "oob-blk", props: {}, type: "divider" },
        type: "insert",
      },
    ]);

    const dupId = editor.applyRemote([
      {
        at: { columnId, index: 1 },
        block: { id: blockId, props: {}, type: "divider" },
        type: "insert",
      },
    ]);

    const mismatch = editor.applyRemote([
      {
        blockId,
        previousProps: { href: "https://example.com", label: "Old" },
        props: { href: "https://example.com", label: "New" },
        type: "setProps",
      } as unknown as Operation,
    ]);

    const badWidth = editor.applyRemote([
      {
        columnId,
        previousWidth: 100,
        type: "setColumnWidth",
        width: 50,
      },
    ]);

    expect({
      badWidthCode: badWidth.ok ? null : badWidth.code,
      docUnchanged: isSameDocument(editor.getDocument(), before),
      dupIdCode: dupId.ok ? null : dupId.code,
      emptyRes,
      mismatchCode: mismatch.ok ? null : mismatch.code,
      notified,
      partialFailOk: partialFail.ok,
    }).toStrictEqual({
      badWidthCode: "invalidDocument",
      docUnchanged: true,
      dupIdCode: "invalidDocument",
      emptyRes: { appliedCount: 0, ok: true },
      mismatchCode: "invalidDocument",
      notified: 0,
      partialFailOk: false,
    });
  });

  it("handles local undo gracefully when a remote edit deleted the target Block", () => {
    const { blockId, columnId, document } = makeSeededEmail();
    const editor = createEditor({ document });

    editor.apply({
      settings: { preheader: "Local preheader" },
      type: "updateEmailSettings",
    });
    editor.apply({
      blockId,
      props: { content: textDoc("Local edit") },
      type: "updateBlockProps",
    });

    const targetBlock = editor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (!targetBlock) {
      throw new Error("Expected target block");
    }
    const removed = editor.applyRemote([
      {
        at: { columnId, index: 0 },
        block: targetBlock,
        type: "remove",
      },
    ]);

    const firstUndo = editor.undo();
    const preheaderAfterUndo = editor.getDocument().settings.preheader;
    const secondUndo = editor.undo();

    expect({
      firstUndo,
      preheaderAfterUndo,
      removedOk: removed.ok,
      secondUndo,
    }).toStrictEqual({
      firstUndo: true,
      preheaderAfterUndo: undefined,
      removedOk: true,
      secondUndo: false,
    });
  });
});

describe("HtmlEditor.applyRemote & loadHtmlOperations", () => {
  it("syncs HtmlDocument operations without polluting local undo and rejects invalid settings", () => {
    const initial = createHtmlEmail({
      html: "<!doctype html><html><body><h1>Initial</h1></body></html>",
      settings: { language: "en" },
    });
    const peerA = createHtmlEditor({ document: initial });
    const peerB = createHtmlEditor({ document: initial });
    const originsB: ChangeMeta["origin"][] = [];
    const syncResults: boolean[] = [];

    peerA.subscribe((ops, meta) => {
      if (meta.origin !== "remote") {
        syncResults.push(peerB.applyRemote(ops).ok);
      }
    });
    peerB.subscribe((_ops, meta) => {
      originsB.push(meta.origin);
    });

    peerA.apply({
      html: "<!doctype html><html><body><h1>Synced</h1></body></html>",
      type: "setHtml",
    });
    peerA.apply({
      settings: { direction: "rtl", language: "ar" },
      type: "updateHtmlSettings",
    });

    const badRemote = peerB.applyRemote([
      {
        previousSettings: { language: "ar" },
        settings: { direction: "diagonal" } as unknown as {
          direction: "ltr" | "rtl";
        },
        type: "setHtmlSettings",
      } as HtmlOperation,
    ]);

    expect({
      allSyncedOk: syncResults.every(Boolean),
      badLoad: loadHtmlOperations("bad").ok,
      badRemoteCode: badRemote.ok ? null : badRemote.code,
      canUndoB: peerB.canUndo(),
      docsMatch: isSameDocument(peerB.getDocument(), peerA.getDocument()),
      originsB,
    }).toStrictEqual({
      allSyncedOk: true,
      badLoad: false,
      badRemoteCode: "invalidOperation",
      canUndoB: false,
      docsMatch: true,
      originsB: ["remote", "remote"],
    });
  });

  it("refuses circular inputs cleanly instead of crashing with a stack overflow", () => {
    const cyc: Record<string, unknown> = { type: "setProps" };
    cyc.self = cyc;
    const editor = createEditor({ document: createEmail() });

    expect({
      applyRemote: editor.applyRemote([cyc as unknown as Operation]).ok,
      loadDoc: loadDocument(cyc).ok,
      loadHtmlOps: loadHtmlOperations([cyc]).ok,
      loadOps: loadOperations([cyc]).ok,
      validateOp: validateOperation(cyc).ok,
    }).toStrictEqual({
      applyRemote: false,
      loadDoc: false,
      loadHtmlOps: false,
      loadOps: false,
      validateOp: false,
    });
  });
});
