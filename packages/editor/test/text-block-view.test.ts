import type {
  Block,
  Operation,
  RichTextDocument,
  RichTextHeadingDocument,
} from "@mailquilt/core";
import { AllSelection, EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, it } from "vitest";

import {
  reconcileTextContent,
  richTextUpdatesFromOperations,
} from "../src/text-block-view.js";
import { createTextSchema } from "../src/text-schema.js";

const textSchema = createTextSchema({ lists: true });
const headingSchema = createTextSchema({ lists: false });

const headingDocWith = (...paragraphs: string[]): RichTextHeadingDocument => ({
  content: paragraphs.map((text) =>
    text === ""
      ? { type: "paragraph" }
      : { content: [{ text, type: "text" }], type: "paragraph" }
  ),
  type: "doc",
});

const docWith = (...paragraphs: string[]): RichTextDocument =>
  headingDocWith(...paragraphs);

const applyReconcile = (state: EditorState, next: RichTextDocument) => {
  const tr = reconcileTextContent(state, next);
  if (!tr) {
    throw new Error("Expected a reconciliation transaction");
  }
  return state.apply(tr);
};

const stateWith = (
  content: RichTextDocument,
  from: number,
  to = from,
  schema = textSchema
) => {
  const doc = schema.nodeFromJSON(content);
  return EditorState.create({
    doc,
    selection: TextSelection.create(doc, from, to),
  });
};

describe(reconcileTextContent, () => {
  it("returns undefined when incoming content matches the current document", () => {
    const content = docWith("Hello");
    const state = stateWith(content, 3);

    expect(reconcileTextContent(state, content)).toBeUndefined();
  });

  it("clamps the cursor cleanly when external content shortens text or empties it", () => {
    const state = stateWith(docWith("Hello world, this is long"), 24);

    const afterShort = applyReconcile(state, docWith("Hi"));
    expect({
      inTextblock: afterShort.selection.$from.parent.isTextblock,
      text: afterShort.doc.textContent,
      validPos:
        afterShort.selection.from >= 1 && afterShort.selection.from <= 3,
    }).toStrictEqual({ inTextblock: true, text: "Hi", validPos: true });

    const afterEmpty = applyReconcile(afterShort, docWith(""));
    expect({
      from: afterEmpty.selection.from,
      inTextblock: afterEmpty.selection.$from.parent.isTextblock,
      text: afterEmpty.doc.textContent,
    }).toStrictEqual({ from: 1, inTextblock: true, text: "" });
  });

  it("preserves the exact selection when only formatting marks change", () => {
    const state = stateWith(docWith("Hello"), 2, 5);
    const boldHello: RichTextDocument = {
      content: [
        {
          content: [{ marks: [{ type: "bold" }], text: "Hello", type: "text" }],
          type: "paragraph",
        },
      ],
      type: "doc",
    };

    const after = applyReconcile(state, boldHello);
    expect(after.selection.anchor).toBe(2);
    expect(after.selection.head).toBe(5);
  });

  it("maps selection across List structure changes and preserves AllSelection", () => {
    const plain = docWith("Hello");
    const listDoc: RichTextDocument = {
      content: [
        {
          content: [
            {
              content: [
                {
                  content: [{ text: "Hello", type: "text" }],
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
    };

    const afterRanged = applyReconcile(stateWith(plain, 2, 5), listDoc);
    expect(afterRanged.selection.anchor).toBe(4);
    expect(afterRanged.selection.head).toBe(7);

    const doc = textSchema.nodeFromJSON(plain);
    const allSelected = EditorState.create({
      doc,
      selection: new AllSelection(doc),
    });
    expect(applyReconcile(allSelected, listDoc).selection).toBeInstanceOf(
      AllSelection
    );
  });

  it("handles literal U+2029 characters without placing selection outside a paragraph", () => {
    const twoParagraphs = stateWith(docWith("a", "b"), 5);
    const after = applyReconcile(twoParagraphs, docWith("a\u2029b"));
    expect(after.selection.$from.parent.isTextblock).toBe(true);
    expect(after.selection.from).toBeGreaterThanOrEqual(1);
  });

  it("reconciles Heading text schema content cleanly", () => {
    const state = stateWith(docWith("Old heading"), 10, 10, headingSchema);
    const after = applyReconcile(state, docWith("New"));
    expect(after.doc.textContent).toBe("New");
    expect(after.selection.$from.parent.isTextblock).toBe(true);
  });
});

describe(richTextUpdatesFromOperations, () => {
  const initial = headingDocWith("Initial");
  const updated = headingDocWith("Updated");
  const finalContent = headingDocWith("Final");

  it("collects changed rich-text setProps and skips non-content or non-block setProps", () => {
    const operations: Operation[] = [
      {
        blockId: "text-1",
        previousProps: { content: initial },
        props: { color: "#ff0000", content: initial },
        type: "setProps",
      },
      {
        blockId: "heading-1",
        previousProps: { content: initial, level: 2 },
        props: { content: updated, level: 2 },
        type: "setProps",
      },
      {
        emailSettings: true,
        previousProps: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, sans-serif",
          width: 600,
        },
        props: {
          backgroundColor: "#f0f0f0",
          fontFamily: "Arial, sans-serif",
          width: 600,
        },
        type: "setProps",
      },
      {
        previousProps: {},
        props: { backgroundColor: "#111111" },
        rowId: "row-1",
        type: "setProps",
      },
      {
        columnId: "col-1",
        previousProps: {},
        props: { backgroundColor: "#222222" },
        type: "setProps",
      },
    ];

    const updates = richTextUpdatesFromOperations(operations);
    expect([...updates.keys()]).toStrictEqual(["heading-1"]);
    expect(updates.get("heading-1")).toStrictEqual(updated);
  });

  it("tracks final content across batches, drops removed blocks, and records inserted rich-text blocks", () => {
    const insertedHeading: Block = {
      id: "heading-2",
      props: { content: finalContent, level: 2 },
      type: "heading",
    };
    const removedText: Block = {
      id: "text-1",
      props: { content: updated },
      type: "text",
    };
    const buttonBlock: Block = {
      id: "button-1",
      props: { href: "https://example.com", label: "Go" },
      type: "button",
    };

    const operations: Operation[] = [
      {
        blockId: "text-1",
        previousProps: { content: initial },
        props: { content: updated },
        type: "setProps",
      },
      {
        at: { columnId: "col-1", index: 0 },
        block: removedText,
        type: "remove",
      },
      {
        at: { index: 0 },
        row: {
          columns: [
            {
              blocks: [insertedHeading, buttonBlock],
              id: "col-2",
              props: {},
              width: 100,
            },
          ],
          id: "row-2",
          props: {},
        },
        type: "insert",
      },
    ];

    const updates = richTextUpdatesFromOperations(operations);
    expect([...updates.keys()]).toStrictEqual(["heading-2"]);
    expect(updates.get("heading-2")).toStrictEqual(finalContent);
  });
});
