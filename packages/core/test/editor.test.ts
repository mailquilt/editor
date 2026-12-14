import { describe, expect, it, vi } from "vitest";

import {
  createEditor,
  createEmail,
  headingText,
  loadBlocksDocument,
  MailQuiltError,
  richText,
} from "../src/index.js";
import type { Operation, RichTextDocument } from "../src/index.js";
import { editorOfLoaded } from "../src/internal.js";

const paragraph = (text: string): RichTextDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const firstBlock = (document: ReturnType<typeof createEmail>) => {
  const block = document.rows[0]?.columns[0]?.blocks[0];
  if (!block) {
    throw new Error("Expected an email with one Block");
  }
  return block;
};

describe(createEmail, () => {
  it("gives every Row, Column and Block its own ID in each email", () => {
    const ids = [createEmail(), createEmail()].flatMap((email) =>
      email.rows.flatMap((row) => [
        row.id,
        ...row.columns.flatMap((column) => [
          column.id,
          ...column.blocks.map((block) => block.id),
        ]),
      ])
    );

    expect(new Set(ids).size).toBe(6);
  });

  it("supports empty starter emails and ignores undefined settings overrides", () => {
    const empty = createEmail({
      empty: true,
      settings: {
        backgroundColor: undefined as unknown as string,
        language: "en",
        preheader: "Preview",
        width: undefined as unknown as number,
      },
    });

    expect(empty.rows).toStrictEqual([]);
    expect(empty.settings).toMatchObject({
      backgroundColor: "#ffffff",
      language: "en",
      preheader: "Preview",
      width: 600,
    });
    expect(loadBlocksDocument(empty)).toMatchObject({ ok: true });
  });

  it("builds validated richText and headingText with inline Merge Tags and line breaks", () => {
    const body = richText("Hi {{first_name}},\nLine 2\n\nSecond paragraph");
    const heading = headingText("Welcome, {{company}}!");

    expect(body).toStrictEqual({
      content: [
        {
          content: [
            { text: "Hi ", type: "text" },
            { attrs: { name: "first_name" }, type: "mergeTag" },
            { text: ",", type: "text" },
            { type: "hardBreak" },
            { text: "Line 2", type: "text" },
          ],
          type: "paragraph",
        },
        {
          content: [{ text: "Second paragraph", type: "text" }],
          type: "paragraph",
        },
      ],
      type: "doc",
    });
    expect(richText("")).toStrictEqual({
      content: [{ type: "paragraph" }],
      type: "doc",
    });

    const editor = createEditor({ document: createEmail() });
    expect(
      editor.apply({
        blockType: "heading",
        props: { content: heading, level: 1 },
        rowIndex: 0,
        type: "insertBlockInNewRow",
      })
    ).toMatchObject({ ok: true });
  });

  it("throws MailQuiltError with a typed code when createEditor receives an invalid document", () => {
    let caught: unknown;
    try {
      createEditor({ document: null as never });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(MailQuiltError);
    expect(caught).toMatchObject({ code: "not-an-object" });
  });
});

describe("applying a Command", () => {
  it("changes a Text Block's text", () => {
    const document = createEmail();
    const editor = createEditor({ document });
    const blockId = firstBlock(document).id;

    const result = editor.apply({
      blockId,
      props: { content: paragraph("Hello {{first_name}}") },
      type: "updateBlockProps",
    });

    expect(result).toStrictEqual({ ok: true });
    expect(firstBlock(editor.getDocument()).props).toHaveProperty(
      "content",
      paragraph("Hello {{first_name}}")
    );
  });

  it("keeps the editor's document safe from changes to a document it returned", () => {
    const document = createEmail();
    const editor = createEditor({ document });

    editor.getDocument().settings.width = 1;

    expect(editor.getDocument().settings.width).toBe(document.settings.width);
  });
});

describe("refusing a Command", () => {
  type Email = ReturnType<typeof createEmail>;
  const refused: [string, (email: Email) => unknown, string, RegExp][] = [
    [
      "an unknown Command type",
      () => ({ type: "explode" }),
      "invalidCommand",
      /type:.*"explode"/u,
    ],
    [
      "a Block that doesn't exist",
      () => ({
        blockId: "missing",
        props: { content: paragraph("Hi") },
        type: "updateBlockProps",
      }),
      "noSuchBlock",
      /no block.*missing/iu,
    ],
    [
      "a Column that doesn't exist",
      () => ({
        blockType: "text",
        columnId: "missing",
        index: 0,
        type: "insertBlock",
      }),
      "noSuchColumn",
      /no column.*missing/iu,
    ],
    [
      "a Row that doesn't exist",
      () => ({ rowId: "missing", type: "removeRow" }),
      "noSuchRow",
      /no row.*missing/iu,
    ],
    [
      "a Block type that doesn't exist",
      (email) => ({
        blockType: "carousel",
        columnId: email.rows[0]?.columns[0]?.id,
        index: 0,
        type: "insertBlock",
      }),
      "unknownBlockType",
      /carousel/iu,
    ],
    [
      "an index past the end",
      () => ({ index: 5, layout: "100", type: "insertRow" }),
      "indexPastEnd",
      /past the end/iu,
    ],
    [
      "props that aren't an object",
      (email) => ({
        blockId: firstBlock(email).id,
        props: [],
        type: "updateBlockProps",
      }),
      "invalidCommand",
      /props/iu,
    ],
    [
      "a key the Block doesn't have, even one named like Object's own",
      (email) => ({
        blockId: firstBlock(email).id,
        props: JSON.parse('{"constructor":"x"}'),
        type: "updateBlockProps",
      }),
      "invalidProps",
      /constructor/iu,
    ],
  ];

  it.each(refused)(
    "refuses %s with a code and a reason",
    (_name, command, code, reason) => {
      const document = createEmail();
      const editor = createEditor({ document });

      expect(
        editor.apply(command(document) as Parameters<typeof editor.apply>[0])
      ).toStrictEqual({
        code,
        ok: false,
        reason: expect.stringMatching(reason),
      });
    }
  );
});

const internalEditorFor = (document: ReturnType<typeof createEmail>) => {
  const loaded = loadBlocksDocument(document);
  if (!loaded.ok) {
    throw new Error(loaded.reason);
  }
  return editorOfLoaded(loaded);
};

describe("applying a batch of Commands atomically", () => {
  it("exposes applyAll on createEditor for atomic multi-Command batches", () => {
    const editor = createEditor({ document: createEmail() });
    const result = editor.applyAll([
      { settings: { preheader: "Public batch" }, type: "updateEmailSettings" },
      { index: 1, layout: "100", type: "insertRow" },
    ]);
    expect(result).toStrictEqual({ ok: true });
    expect(editor.getDocument().settings.preheader).toBe("Public batch");
    expect(editor.getDocument().rows).toHaveLength(2);
    expect(editor.undo()).toBe(true);
    expect(editor.getDocument().rows).toHaveLength(1);
  });

  it("applies multiple Commands atomically and notifies subscribers once", () => {
    const document = createEmail();
    const editor = internalEditorFor(document);
    const columnId = document.rows[0]?.columns[0]?.id as string;
    const listener = vi.fn<(operations: Operation[]) => void>();
    editor.subscribe(listener);

    const result = editor.applyAll([
      { settings: { preheader: "Batch" }, type: "updateEmailSettings" },
      { blockType: "spacer", columnId, index: 1, type: "insertBlock" },
    ]);

    expect(result).toStrictEqual({ ok: true });
    const after = editor.getDocument();
    expect(after.settings.preheader).toBe("Batch");
    expect(after.rows[0]?.columns[0]?.blocks).toHaveLength(2);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0]?.[0]).toHaveLength(2);
  });

  it("undoes and redoes a batch in one step with stable IDs", () => {
    const document = createEmail();
    const editor = internalEditorFor(document);
    const columnId = document.rows[0]?.columns[0]?.id as string;

    editor.applyAll([
      { settings: { preheader: "Batch" }, type: "updateEmailSettings" },
      { blockType: "spacer", columnId, index: 1, type: "insertBlock" },
    ]);
    const after = editor.getDocument();

    expect(editor.undo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(document);
    expect(editor.canUndo()).toBe(false);
    expect(editor.redo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(after);
  });

  it("skips unchanged Commands and still applies later changes", () => {
    const document = createEmail();
    const editor = internalEditorFor(document);

    const result = editor.applyAll([
      {
        settings: { width: document.settings.width },
        type: "updateEmailSettings",
      },
      { index: 1, layout: "100", type: "insertRow" },
    ]);

    expect(result).toStrictEqual({ ok: true });
    expect(editor.getDocument().rows).toHaveLength(2);
    expect(editor.canUndo()).toBe(true);
  });

  it("succeeds with no history or notification when every Command is unchanged", () => {
    const document = createEmail();
    const editor = internalEditorFor(document);
    const listener = vi.fn<(operations: Operation[]) => void>();
    editor.subscribe(listener);

    const result = editor.applyAll([
      {
        settings: { width: document.settings.width },
        type: "updateEmailSettings",
      },
    ]);

    expect(result).toStrictEqual({ ok: true });
    expect(editor.canUndo()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  it("leaves document, undo, redo, and subscribers untouched when a later Command is refused", () => {
    const document = createEmail();
    const editor = internalEditorFor(document);
    editor.apply({
      settings: { preheader: "Keep" },
      type: "updateEmailSettings",
    });
    editor.undo();

    const listener = vi.fn<(operations: Operation[]) => void>();
    editor.subscribe(listener);
    const columnId = document.rows[0]?.columns[0]?.id as string;

    const result = editor.applyAll([
      { settings: { preheader: "Discard" }, type: "updateEmailSettings" },
      { blockType: "spacer", columnId, index: 99, type: "insertBlock" },
    ]);

    expect(result).toMatchObject({ code: "indexPastEnd", ok: false });
    expect(editor.getDocument()).toStrictEqual(document);
    expect([editor.canUndo(), editor.canRedo()]).toStrictEqual([false, true]);
    expect(listener).not.toHaveBeenCalled();
    expect([
      editor.redo(),
      editor.getDocument().settings.preheader,
    ]).toStrictEqual([true, "Keep"]);
  });
});
