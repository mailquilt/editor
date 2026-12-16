import { describe, expect, it } from "vitest";

import { createEditor, createEmail } from "../src/index.js";
import type { ApplyResult, Operation, RichTextDocument } from "../src/index.js";

const paragraph = (text: string): RichTextDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const setup = () => {
  const document = createEmail();
  const blockId = document.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
  const editor = createEditor({ document });
  const setText = (text: string, options?: { mergeKey: string }) =>
    editor.apply(
      {
        blockId,
        props: { content: paragraph(text) },
        type: "updateBlockProps",
      },
      options
    );
  return { blockId, document, editor, setText };
};

describe("undo and redo", () => {
  it("restores the document on undo and reapplies it on redo", () => {
    const { document, editor, setText } = setup();
    setText("Changed");
    const changed = editor.getDocument();

    expect(editor.undo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(document);

    expect(editor.redo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(changed);
  });
});

describe("the undo history", () => {
  it("undoes one Command per step, most recent first", () => {
    const { editor, setText } = setup();
    setText("First");
    const afterFirst = editor.getDocument();
    setText("Second");

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(afterFirst);
  });

  it("has nothing to undo or redo in a new editor", () => {
    const { document, editor } = setup();

    expect(editor.undo()).toBe(false);
    expect(editor.redo()).toBe(false);
    expect(editor.getDocument()).toStrictEqual(document);
  });

  it("says whether undo or redo would do anything", () => {
    const { editor, setText } = setup();
    const can = () => [editor.canUndo(), editor.canRedo()];
    expect(can()).toStrictEqual([false, false]);

    setText("Changed");
    expect(can()).toStrictEqual([true, false]);

    editor.undo();
    expect(can()).toStrictEqual([false, true]);
  });

  it("has no step for a refused Command", () => {
    const { blockId, editor, setText } = setup();
    setText("Kept");
    const before = editor.getDocument();

    const result = editor.apply({
      blockId,
      props: { colour: "red" } as never,
      type: "updateBlockProps",
    });

    expect(result.ok).toBe(false);
    expect(editor.getDocument()).toStrictEqual(before);
    editor.undo();
    expect(editor.getDocument()).not.toStrictEqual(before);
  });

  it("clears redo when a new Command is accepted", () => {
    const { editor, setText } = setup();
    setText("Undone");
    editor.undo();
    setText("New");
    const afterNew = editor.getDocument();

    expect(editor.redo()).toBe(false);
    expect(editor.getDocument()).toStrictEqual(afterNew);
  });
});

describe("merging Commands into one undo step", () => {
  it("undoes and redoes Commands with the same merge key as one step", () => {
    const { document, editor, setText } = setup();
    setText("H", { mergeKey: "typing" });
    setText("Hi", { mergeKey: "typing" });
    const typed = editor.getDocument();

    editor.undo();
    expect(editor.getDocument()).toStrictEqual(document);

    editor.redo();
    expect(editor.getDocument()).toStrictEqual(typed);
  });

  it("starts a new step when the merge key changes", () => {
    const { editor, setText } = setup();
    setText("H", { mergeKey: "first" });
    const afterFirst = editor.getDocument();
    setText("Hi", { mergeKey: "second" });

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(afterFirst);
  });

  it("doesn't merge a Command without a merge key", () => {
    const { editor, setText } = setup();
    setText("H", { mergeKey: "typing" });
    const afterTyping = editor.getDocument();
    setText("Hi");

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(afterTyping);
  });

  it("doesn't merge across a Command without a merge key", () => {
    const { editor, setText } = setup();
    setText("H", { mergeKey: "typing" });
    setText("Hi");
    const beforeLast = editor.getDocument();
    setText("Hi there", { mergeKey: "typing" });

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(beforeLast);
  });

  it("doesn't merge into a step after undo", () => {
    const { editor, setText } = setup();
    setText("A", { mergeKey: "older" });
    const afterOlder = editor.getDocument();
    setText("B", { mergeKey: "typing" });
    setText("BC", { mergeKey: "typing" });
    editor.undo();
    setText("D", { mergeKey: "older" });

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(afterOlder);
  });

  it("doesn't merge into a step after redo", () => {
    const { editor, setText } = setup();
    setText("A", { mergeKey: "typing" });
    const afterA = editor.getDocument();
    editor.undo();
    editor.redo();
    setText("AB", { mergeKey: "typing" });

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(afterA);
  });

  it("keeps merging after a refused Command", () => {
    const { blockId, document, editor, setText } = setup();
    setText("H", { mergeKey: "typing" });
    editor.apply(
      { blockId, props: { colour: "red" } as never, type: "updateBlockProps" },
      { mergeKey: "other" }
    );
    setText("Hi", { mergeKey: "typing" });

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(document);
  });

  it("undoes merged changes to different Blocks and a Row together", () => {
    const { editor, setText } = setup();
    const [row] = editor.getDocument().rows;
    const added = editor.apply({
      blockType: "text",
      columnId: row?.columns[0]?.id ?? "",
      index: 1,
      type: "insertBlock",
    });
    const before = editor.getDocument();
    setText("A", { mergeKey: "typing" });
    editor.apply(
      {
        blockId: added.ok ? (added.createdId ?? "") : "",
        props: { content: paragraph("B") },
        type: "updateBlockProps",
      },
      { mergeKey: "typing" }
    );
    editor.apply(
      {
        props: { backgroundColor: "#ff0000" },
        rowId: row?.id ?? "",
        type: "updateRowProps",
      },
      { mergeKey: "typing" }
    );

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(before);
  });

  it("keeps merged changes to a Column and to the email's settings apart", () => {
    const { editor } = setup();
    const columnId = editor.getDocument().rows[0]?.columns[0]?.id ?? "";
    const before = editor.getDocument();
    editor.apply(
      {
        columnId,
        props: { verticalAlign: "middle" },
        type: "updateColumnProps",
      },
      { mergeKey: "typing" }
    );
    editor.apply(
      { settings: { preheader: "Hi" }, type: "updateEmailSettings" },
      { mergeKey: "typing" }
    );
    const after = editor.getDocument();

    editor.undo();
    expect(editor.getDocument()).toStrictEqual(before);
    editor.redo();
    expect(editor.getDocument()).toStrictEqual(after);
  });

  it("leaves no step for changes that end where they started", () => {
    const { blockId, document, editor, setText } = setup();
    const original = document.rows[0]?.columns[0]?.blocks[0]?.props ?? {};
    setText("A", { mergeKey: "typing" });
    editor.apply(
      { blockId, props: original, type: "updateBlockProps" },
      { mergeKey: "typing" }
    );

    expect(editor.undo()).toBe(false);
  });

  it.each([
    [
      "a Row's",
      (rowId: string, _columnId: string, color: string | null) => ({
        props: { backgroundColor: color },
        rowId,
        type: "updateRowProps" as const,
      }),
    ],
    [
      "a Column's",
      (_rowId: string, columnId: string, color: string | null) => ({
        columnId,
        props: { backgroundColor: color },
        type: "updateColumnProps" as const,
      }),
    ],
    [
      "the email's",
      (_rowId: string, _columnId: string, color: string | null) => ({
        settings: { backgroundColor: color ?? "#ffffff" },
        type: "updateEmailSettings" as const,
      }),
    ],
  ])(
    "leaves no step when %s settings end where they started",
    (_name, command) => {
      const { document, editor } = setup();
      const rowId = document.rows[0]?.id ?? "";
      const columnId = document.rows[0]?.columns[0]?.id ?? "";
      expect(document.settings.backgroundColor).toBe("#ffffff");

      editor.apply(command(rowId, columnId, "#ff0000"), {
        mergeKey: "settings",
      });
      editor.apply(command(rowId, columnId, null), { mergeKey: "settings" });

      expect(editor.undo()).toBe(false);
    }
  );

  it("keeps the rest of a step when one Block's changes end where they started", () => {
    const { blockId, document, editor, setText } = setup();
    const original = document.rows[0]?.columns[0]?.blocks[0]?.props ?? {};
    editor.apply(
      {
        props: { backgroundColor: "#ff0000" },
        rowId: document.rows[0]?.id ?? "",
        type: "updateRowProps",
      },
      { mergeKey: "typing" }
    );
    setText("A", { mergeKey: "typing" });
    editor.apply(
      { blockId, props: original, type: "updateBlockProps" },
      { mergeKey: "typing" }
    );
    const undone: Operation[][] = [];
    editor.subscribe((operations) => undone.push(operations));

    expect(editor.undo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(document);
    // The Block's change is gone from the step, so only the Row's is undone.
    expect(undone).toStrictEqual([
      [expect.objectContaining({ rowId: document.rows[0]?.id })],
    ]);
    expect(editor.undo()).toBe(false);
  });

  it("leaves no step when changes to a Block and a Row take turns and end where they started", () => {
    const { blockId, document, editor, setText } = setup();
    const [row] = document.rows;
    const rowColor = (backgroundColor: string | null) =>
      editor.apply(
        {
          props: { backgroundColor },
          rowId: row?.id ?? "",
          type: "updateRowProps",
        },
        { mergeKey: "typing" }
      );
    setText("A", { mergeKey: "typing" });
    rowColor("#ff0000");
    editor.apply(
      {
        blockId,
        props: row?.columns[0]?.blocks[0]?.props ?? {},
        type: "updateBlockProps",
      },
      { mergeKey: "typing" }
    );
    rowColor(null);

    expect(editor.canUndo()).toBe(false);
    expect(editor.getDocument()).toStrictEqual(document);
  });

  it("starts a new step after changes that ended where they started", () => {
    const { editor, setText } = setup();
    setText("X");
    const afterX = editor.getDocument();
    setText("XA", { mergeKey: "typing" });
    setText("X", { mergeKey: "typing" });
    setText("XB", { mergeKey: "typing" });

    editor.undo();

    expect(editor.getDocument()).toStrictEqual(afterX);
  });
});

describe("subscribing to Operations", () => {
  it("sends a set properties Operation for an accepted Command", () => {
    const { blockId, document, editor, setText } = setup();
    const received: unknown[] = [];
    editor.subscribe((operations) => received.push(operations));

    setText("Hi");

    expect(received).toStrictEqual([
      [
        {
          blockId,
          previousProps: document.rows[0]?.columns[0]?.blocks[0]?.props,
          props: { content: paragraph("Hi") },
          type: "setProps",
        },
      ],
    ]);
  });

  it("sends the reverse Operations for undo and the originals for redo", () => {
    const { blockId, document, editor, setText } = setup();
    const original = document.rows[0]?.columns[0]?.blocks[0]?.props;
    const changed = { content: paragraph("Hi") };
    setText("Hi");
    const received: unknown[] = [];
    editor.subscribe((operations) => received.push(operations));

    editor.undo();
    editor.redo();

    expect(received).toStrictEqual([
      [{ blockId, previousProps: changed, props: original, type: "setProps" }],
      [{ blockId, previousProps: original, props: changed, type: "setProps" }],
    ]);
  });

  it("sends one Operation for a merged run of changes to one Block", () => {
    const { blockId, document, editor, setText } = setup();
    const before = document.rows[0]?.columns[0]?.blocks[0]?.props;
    setText("A", { mergeKey: "typing" });
    setText("AB", { mergeKey: "typing" });
    const received: unknown[][] = [];
    editor.subscribe((operations) => received.push(operations));

    editor.undo();

    expect(received).toStrictEqual([
      [
        {
          blockId,
          previousProps: { content: paragraph("AB") },
          props: before,
          type: "setProps",
        },
      ],
    ]);
  });

  it("sends nothing for a refused Command or an empty undo", () => {
    const { blockId, editor } = setup();
    const received: unknown[] = [];
    editor.subscribe((operations) => received.push(operations));

    editor.apply({
      blockId,
      props: { colour: "red" } as never,
      type: "updateBlockProps",
    });
    editor.undo();
    editor.redo();

    expect(received).toStrictEqual([]);
  });

  it("stops sending once the subscription ends", () => {
    const { editor, setText } = setup();
    const received: unknown[] = [];
    const unsubscribe = editor.subscribe((operations) =>
      received.push(operations)
    );

    unsubscribe();
    setText("Hi");

    expect(received).toStrictEqual([]);
  });

  it("adds nothing for a function subscribed again, and ends it with one unsubscribe", () => {
    const { editor, setText } = setup();
    let heard = 0;
    const listener = () => {
      heard += 1;
    };
    const unsubscribe = editor.subscribe(listener);
    editor.subscribe(listener);

    setText("A");
    expect(heard).toBe(1);

    expect(unsubscribe()).toBeUndefined();
    setText("B");
    expect(heard).toBe(1);
  });

  it("keeps the history safe from a listener changing what it received", () => {
    const { document, editor, setText } = setup();
    editor.subscribe((operations) => {
      for (const operation of operations) {
        if (operation.type === "setProps") {
          (operation.previousProps as Record<string, unknown>).content =
            "damaged";
        }
      }
    });
    setText("Hi");

    editor.undo();

    expect(editor.getDocument().rows).toStrictEqual(document.rows);
  });

  it("sends Operations that survive a JSON round trip", () => {
    const { editor, setText } = setup();
    const received: unknown[] = [];
    editor.subscribe((operations) => received.push(operations));

    setText("Hi");
    editor.undo();

    // oxlint-disable-next-line unicorn/prefer-structured-clone -- JSON is what hosts send Operations as, so this tests JSON itself.
    expect(JSON.parse(JSON.stringify(received))).toStrictEqual(received);
  });

  it("keeps the history consistent when a listener throws during apply, undo, and redo", () => {
    const { document, editor, setText } = setup();
    const unsubscribe = editor.subscribe(() => {
      throw new Error("Listener failed");
    });

    expect(() => setText("Hi")).toThrow("Listener failed");
    const changed = editor.getDocument();
    expect(() => editor.undo()).toThrow("Listener failed");
    const afterUndo = editor.getDocument();
    expect(() => editor.redo()).toThrow("Listener failed");
    const afterRedo = editor.getDocument();

    unsubscribe();
    editor.undo();
    expect({
      afterFinalUndo: editor.getDocument(),
      afterRedo,
      afterUndo,
    }).toStrictEqual({
      afterFinalUndo: document,
      afterRedo: changed,
      afterUndo: document,
    });
  });

  it("tells every listener of each change when listeners throw, throwing the first error", () => {
    const { editor, setText } = setup();
    let isFirst = true;
    editor.subscribe(() => {
      if (isFirst) {
        isFirst = false;
        setText("From listener");
      }
    });
    const firstError = new Error("First listener failed");
    const secondError = new Error("Second listener failed");
    editor.subscribe(() => {
      throw firstError;
    });
    editor.subscribe(() => {
      throw secondError;
    });
    const heard: string[] = [];
    editor.subscribe((operations) => {
      heard.push(JSON.stringify(operations));
    });

    let thrown: unknown;
    try {
      setText("First");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBe(firstError);
    expect(heard).toHaveLength(2);
    expect(heard[0]).toContain("First");
    expect(heard[1]).toContain("From listener");
  });

  it("throws an error from hearing of a listener's Command from the call that made the first change", () => {
    const { editor, setText } = setup();
    let fromListener: ApplyResult | undefined;
    editor.subscribe(() => {
      fromListener ??= setText("From listener");
    });
    editor.subscribe((operations) => {
      if (JSON.stringify(operations).includes("From listener")) {
        throw new Error("Listener failed");
      }
    });

    expect(() => setText("First")).toThrow("Listener failed");
    expect(fromListener).toStrictEqual({ ok: true });
  });

  it("tells every listener exactly the Operations of a change that a listener joins to its step", () => {
    const { blockId, document, editor, setText } = setup();
    let joined = false;
    editor.subscribe(() => {
      if (!joined) {
        joined = true;
        setText("AB", { mergeKey: "typing" });
      }
    });
    const heard: Operation[][] = [];
    editor.subscribe((operations) => heard.push(operations));

    setText("A", { mergeKey: "typing" });

    expect(heard).toStrictEqual([
      [
        {
          blockId,
          previousProps: document.rows[0]?.columns[0]?.blocks[0]?.props,
          props: { content: paragraph("A") },
          type: "setProps",
        },
      ],
      [
        {
          blockId,
          previousProps: { content: paragraph("A") },
          props: { content: paragraph("AB") },
          type: "setProps",
        },
      ],
    ]);
  });

  it("keeps steps in order when a listener applies a Command", () => {
    const { document, editor, setText } = setup();
    let isFirst = true;
    const unsubscribe = editor.subscribe(() => {
      if (isFirst) {
        isFirst = false;
        setText("From listener");
      }
    });
    setText("First");
    unsubscribe();
    const afterFirst = structuredClone(document);
    const block = afterFirst.rows[0]?.columns[0]?.blocks[0];
    if (block) {
      block.props = { content: paragraph("First") };
    }

    editor.undo();
    expect(editor.getDocument()).toStrictEqual(afterFirst);
    editor.undo();
    expect(editor.getDocument()).toStrictEqual(document);
  });

  it("delivers each change to a snapshot of listeners, not one subscribed mid-delivery", () => {
    const { editor, setText } = setup();
    const lateCalls: string[] = [];
    let added = false;
    editor.subscribe(() => {
      if (!added) {
        added = true;
        editor.subscribe((operations) => {
          lateCalls.push(JSON.stringify(operations));
        });
        setText("Queued");
      }
    });

    setText("First");

    expect(lateCalls).toHaveLength(1);
    expect(lateCalls[0]).toContain("Queued");
  });

  it("still notifies a listener unsubscribed mid-delivery for the current change, not later ones", () => {
    const { editor, setText } = setup();
    const removedCalls: string[] = [];
    const stop: { current?: () => void } = {};
    let unsubscribed = false;
    editor.subscribe(() => {
      if (!unsubscribed) {
        unsubscribed = true;
        stop.current?.();
        setText("Queued");
      }
    });
    stop.current = editor.subscribe((operations) => {
      removedCalls.push(JSON.stringify(operations));
    });

    setText("First");

    expect(removedCalls).toHaveLength(1);
    expect(removedCalls[0]).toContain("First");
  });

  it("coalesces sequential setTranslation edits under a mergeKey and drops no-op steps", () => {
    const { blockId, document, editor } = setup();
    const opBatches: Operation[][] = [];
    editor.subscribe((ops) => opBatches.push(ops));

    editor.apply(
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [blockId]: { content: paragraph("B") } } },
      },
      { mergeKey: "tr-typing" }
    );
    editor.apply(
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [blockId]: { content: paragraph("Bo") } } },
      },
      { mergeKey: "tr-typing" }
    );
    editor.apply(
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [blockId]: { content: paragraph("Bon") } } },
      },
      { mergeKey: "tr-typing" }
    );

    opBatches.length = 0;
    expect(editor.undo()).toBe(true);
    expect(opBatches[0]).toHaveLength(1);
    expect(editor.getDocument()).toStrictEqual(document);

    // Reverting back to the initial translation value pops the open step completely
    editor.apply({
      locale: "fr",
      type: "setTranslation",
      variant: { blocks: { [blockId]: { content: paragraph("Start") } } },
    });
    const afterStart = editor.getDocument();
    editor.apply(
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [blockId]: { content: paragraph("Start!") } } },
      },
      { mergeKey: "tr-edit" }
    );
    editor.apply(
      {
        locale: "fr",
        type: "setTranslation",
        variant: { blocks: { [blockId]: { content: paragraph("Start") } } },
      },
      { mergeKey: "tr-edit" }
    );
    expect(editor.getDocument()).toStrictEqual(afterStart);
    editor.undo();
    expect(editor.getDocument()).toStrictEqual(document);
  });

  it("does not corrupt undo when a mergeKey step replaces a Row between setProps ops", () => {
    const { editor } = setup();
    const row1Id = editor.getDocument().rows[0]?.id as string;
    editor.apply({
      props: { backgroundColor: "#fafafa", syncedRowId: "footer-v1" },
      rowId: row1Id,
      type: "updateRowProps",
    });
    const inserted = editor.apply({
      index: 1,
      layout: "100",
      props: { backgroundColor: "#ffffff", syncedRowId: "footer-v1" },
      type: "insertRow",
    });
    const row2Id = inserted.ok ? (inserted.createdId ?? "") : "";
    const baseline = editor.getDocument();

    editor.apply(
      {
        props: { backgroundColor: "#111111" },
        rowId: row2Id,
        type: "updateRowProps",
      },
      { mergeKey: "sync-combo" }
    );
    editor.apply(
      { rowId: row1Id, type: "syncRowFromInstance" },
      { mergeKey: "sync-combo" }
    );
    editor.apply(
      {
        props: { backgroundColor: "#222222" },
        rowId: row2Id,
        type: "updateRowProps",
      },
      { mergeKey: "sync-combo" }
    );

    expect(editor.undo()).toBe(true);
    expect(editor.getDocument()).toStrictEqual(baseline);
  });
});
