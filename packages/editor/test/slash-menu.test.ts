import { createEmail, loadBlocksDocument } from "@mailquilt/core";
import type { Block, BlocksDocument } from "@mailquilt/core";
import { editorOfLoaded } from "@mailquilt/core/internal";
import { EditorState, TextSelection } from "prosemirror-state";
import type { Transaction } from "prosemirror-state";
import { describe, expect, it } from "vitest";

import {
  closeSlashMenu,
  deleteSlashQueryRange,
  matchingSlashItems,
  moveInSlashMenu,
  planSlashBlockInsert,
  slashItemsFor,
  slashMenuOf,
  slashMenuPlugin,
  slashQueryAt,
} from "../src/slash-menu.js";
import { createTextSchema } from "../src/text-schema.js";
import { createText } from "../src/text.js";

const schema = createTextSchema({ lists: true });
const text = createText(() => {});

const paragraph = (...words: string[]) =>
  schema.nodes.paragraph.create(
    null,
    words.filter(Boolean).map((word) => schema.text(word))
  );

const docWith = (...paragraphs: ReturnType<typeof paragraph>[]) =>
  schema.nodes.doc.create(null, paragraphs);

const stateWith = (
  paragraphs: ReturnType<typeof paragraph>[],
  options: {
    allowedBlocks?: readonly (
      | "button"
      | "divider"
      | "heading"
      | "image"
      | "menu"
      | "social"
      | "spacer"
      | "text"
      | "video"
    )[];
    enabled?: boolean;
    pos?: number;
  } = {}
) => {
  const doc = docWith(...paragraphs);
  const pos = options.pos ?? doc.content.size - 1;
  return EditorState.create({
    doc,
    plugins: [
      slashMenuPlugin({
        allowedBlocks: () =>
          options.allowedBlocks ?? [
            "heading",
            "text",
            "image",
            "button",
            "divider",
            "spacer",
            "social",
            "menu",
            "video",
          ],
        enabled: () => options.enabled ?? true,
        placeholder: () => {},
        text,
      }),
    ],
    selection: TextSelection.create(doc, pos),
  });
};

const after = (state: EditorState, change: (tr: Transaction) => Transaction) =>
  state.applyTransaction(change(state.tr)).state;

const plainParagraphsOf = (block: Block | undefined) => {
  if (block?.type !== "text") {
    return [];
  }
  return block.props.content.content.map((node) =>
    node.type === "paragraph"
      ? (node.content ?? [])
          .map((inline) => (inline.type === "text" ? inline.text : ""))
          .join("")
      : node.type
  );
};

const emailWithTextBlock = (doc: ReturnType<typeof docWith>) => {
  const email: BlocksDocument = {
    ...createEmail(),
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "text-1",
                props: {
                  content: doc.toJSON() as Extract<
                    Block,
                    { type: "text" }
                  >["props"]["content"],
                },
                type: "text",
              },
            ],
            id: "col-1",
            props: {},
            width: 100,
          },
        ],
        id: "row-1",
        props: {},
      },
    ],
  };
  const loaded = loadBlocksDocument(email);
  if (!loaded.ok) {
    throw new Error(loaded.reason);
  }
  return editorOfLoaded(loaded);
};

describe("slashItemsFor and matchingSlashItems", () => {
  it("lists allowed Blocks and inserts Bulleted/Numbered lists after Heading with Text at the end", () => {
    const items = slashItemsFor(["heading", "text", "button", "divider"]);
    expect(items.map((item) => item.id)).toStrictEqual([
      "heading",
      "bulletList",
      "orderedList",
      "button",
      "divider",
      "text",
    ]);
  });

  it("omits list items when text is excluded from the host allowlist", () => {
    const items = slashItemsFor(["heading", "button", "image"]);
    expect(items.map((item) => item.id)).toStrictEqual([
      "heading",
      "button",
      "image",
    ]);
  });

  it("filters by label prefix, command, and keywords", () => {
    const allowed = [
      "heading",
      "text",
      "image",
      "button",
      "divider",
      "spacer",
      "social",
      "menu",
      "video",
    ] as const;
    expect({
      but: matchingSlashItems(allowed, "but", text).map((item) => item.id),
      head: matchingSlashItems(allowed, "head", text).map((item) => item.id),
      hr: matchingSlashItems(allowed, "hr", text).map((item) => item.id),
      list: matchingSlashItems(allowed, "list", text).map((item) => item.id),
      none: matchingSlashItems(allowed, "zzzz", text),
    }).toStrictEqual({
      but: ["button"],
      head: ["heading"],
      hr: ["divider"],
      list: ["bulletList", "orderedList"],
      none: [],
    });
  });
});

describe("slashQueryAt and slashMenuPlugin", () => {
  it("opens on `/` at the start of an empty paragraph or after whitespace", () => {
    const typed = after(stateWith([paragraph("")]), (tr) =>
      tr.insertText("/but")
    );
    expect(slashQueryAt(typed)).toStrictEqual({ from: 1, text: "but", to: 5 });
    expect(slashMenuOf(typed)?.options.map((item) => item.id)).toStrictEqual([
      "button",
    ]);

    const afterSpace = after(stateWith([paragraph("Hello ")]), (tr) =>
      tr.insertText("/head")
    );
    expect(slashQueryAt(afterSpace)?.text).toBe("head");
  });

  it("ignores mid-word slashes, URLs, and spaces after `/`", () => {
    const midWord = after(stateWith([paragraph("and")]), (tr) =>
      tr.insertText("/or")
    );
    const url = after(stateWith([paragraph("https:")]), (tr) =>
      tr.insertText("//example.com")
    );
    const withSpace = after(stateWith([paragraph("")]), (tr) =>
      tr.insertText("/ button")
    );
    expect([
      slashQueryAt(midWord),
      slashQueryAt(url),
      slashQueryAt(withSpace),
    ]).toStrictEqual([undefined, undefined, undefined]);
  });

  it("moves highlight with wrap-around", () => {
    let state = after(stateWith([paragraph("")]), (tr) => tr.insertText("/"));
    const total = slashMenuOf(state)?.options.length ?? 0;
    expect(total).toBeGreaterThan(2);

    const stepHighlight = (step: -1 | 1) => {
      moveInSlashMenu(step)(state, (tr) => {
        state = state.apply(tr);
      });
      return slashMenuOf(state)?.highlighted;
    };
    const highlights = [
      slashMenuOf(state)?.highlighted,
      stepHighlight(1),
      stepHighlight(-1),
      stepHighlight(-1),
    ];
    expect(highlights).toStrictEqual([0, 1, 0, total - 1]);
  });

  it("closes on Escape leaving text intact, and reopens after backspacing past /", () => {
    let state = after(stateWith([paragraph("")]), (tr) => tr.insertText("/"));
    closeSlashMenu(state, (tr) => {
      state = state.apply(tr);
    });
    expect(slashMenuOf(state)).toBeUndefined();
    expect(state.doc.textContent).toBe("/");

    state = after(state, (tr) => tr.delete(1, 2));
    expect(slashMenuOf(state)).toBeUndefined();
    state = after(state, (tr) => tr.insertText("/"));
    expect(slashMenuOf(state)).toBeDefined();
  });

  it("stays closed when Simple mode is disabled", () => {
    const state = after(stateWith([paragraph("")], { enabled: false }), (tr) =>
      tr.insertText("/but")
    );
    expect(slashMenuOf(state)).toBeUndefined();
  });
});

describe(planSlashBlockInsert, () => {
  it("replaces an empty Text Block with the chosen Block in one atomic undo step", () => {
    const doc = docWith(paragraph("/but"));
    const editor = emailWithTextBlock(doc);
    const block = editor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (block?.type !== "text") {
      throw new Error("Expected text block");
    }

    const plan = planSlashBlockInsert({
      block,
      blockType: "button",
      columnId: "col-1",
      doc,
      from: 1,
      index: 0,
      to: 5,
    });
    expect({
      applied: editor.applyAll(plan.commands).ok,
      insertedIndex: plan.insertedIndex,
      updatedExistingContent: plan.updatedExistingContent,
    }).toStrictEqual({
      applied: true,
      insertedIndex: 0,
      updatedExistingContent: undefined,
    });
    expect(
      editor.getDocument().rows[0]?.columns[0]?.blocks.map(({ type }) => type)
    ).toStrictEqual(["button"]);

    // One undo restores the original Text Block atomically.
    expect(editor.undo()).toBe(true);
    const afterUndo = editor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
    expect({
      paragraphs: plainParagraphsOf(afterUndo[0]),
      types: afterUndo.map((entry) => entry.type),
    }).toStrictEqual({
      paragraphs: ["/but"],
      types: ["text"],
    });
  });

  it("splits multi-paragraph text around `/query` and restores in a single undo step", () => {
    const doc = docWith(
      paragraph("Intro"),
      paragraph("/div"),
      paragraph("Closing")
    );
    const editor = emailWithTextBlock(doc);
    const block = editor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (block?.type !== "text") {
      throw new Error("Expected text block");
    }
    const plan = planSlashBlockInsert({
      block,
      blockType: "divider",
      columnId: "col-1",
      doc,
      from: 8,
      index: 0,
      to: 12,
    });
    expect(editor.applyAll(plan.commands).ok).toBe(true);

    const blocks = editor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
    expect({
      after: plainParagraphsOf(blocks[2]),
      before: plainParagraphsOf(blocks[0]),
      insertedIndex: plan.insertedIndex,
      types: blocks.map((entry) => entry.type),
    }).toStrictEqual({
      after: ["Closing"],
      before: ["Intro"],
      insertedIndex: 1,
      types: ["text", "divider", "text"],
    });

    expect(editor.undo()).toBe(true);
    const restored = editor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
    expect({
      paragraphs: plainParagraphsOf(restored[0]),
      types: restored.map((entry) => entry.type),
    }).toStrictEqual({
      paragraphs: ["Intro", "/div", "Closing"],
      types: ["text"],
    });
  });

  it("strips the preceding space for inline `Hello /but` and inserts after the Text Block", () => {
    const doc = docWith(paragraph("Hello /but"));
    expect(deleteSlashQueryRange(doc, 7, 11)).toStrictEqual({
      deleteFrom: 6,
      deleteTo: 11,
    });
    const editor = emailWithTextBlock(doc);
    const block = editor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (block?.type !== "text") {
      throw new Error("Expected text block");
    }

    const plan = planSlashBlockInsert({
      block,
      blockType: "button",
      columnId: "col-1",
      doc,
      from: 7,
      index: 0,
      to: 11,
    });
    expect(editor.applyAll(plan.commands).ok).toBe(true);

    const blocks = editor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
    expect({
      paragraphs: plainParagraphsOf(blocks[0]),
      types: blocks.map((entry) => entry.type),
    }).toStrictEqual({
      paragraphs: ["Hello"],
      types: ["text", "button"],
    });
  });

  it("keeps the existing Text Block when `/text` is chosen on an empty Text Block", () => {
    const doc = docWith(paragraph("/text"));
    const editor = emailWithTextBlock(doc);
    const block = editor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (block?.type !== "text") {
      throw new Error("Expected text block");
    }

    const plan = planSlashBlockInsert({
      block,
      blockType: "text",
      columnId: "col-1",
      doc,
      from: 1,
      index: 0,
      to: 6,
    });
    expect(plan.insertedIndex).toBeUndefined();
    expect(editor.applyAll(plan.commands).ok).toBe(true);

    const blocks = editor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
    expect({
      paragraphs: plainParagraphsOf(blocks[0]),
      types: blocks.map((entry) => entry.type),
    }).toStrictEqual({
      paragraphs: [""],
      types: ["text"],
    });
  });

  it("preserves the existing Text Block without deleting or splitting translated copy when preserveExistingBlock is true", () => {
    // 1. Empty translated view does not emit removeBlock (which would delete primary-locale text).
    const emptyDoc = docWith(paragraph("/button"));
    const emptyEditor = emailWithTextBlock(emptyDoc);
    const emptyBlock = emptyEditor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (emptyBlock?.type !== "text") {
      throw new Error("Expected text block");
    }
    const emptyPlan = planSlashBlockInsert({
      block: emptyBlock,
      blockType: "button",
      columnId: "col-1",
      doc: emptyDoc,
      from: 1,
      index: 0,
      preserveExistingBlock: true,
      to: 8,
    });

    // 2. Multi-paragraph translated split keeps both paragraphs on the existing block instead of inserting a trailing primary Text Block.
    const splitDoc = docWith(
      paragraph("Bonjour"),
      paragraph("/button"),
      paragraph("Au revoir")
    );
    const splitEditor = emailWithTextBlock(splitDoc);
    const splitBlock = splitEditor.getDocument().rows[0]?.columns[0]?.blocks[0];
    if (splitBlock?.type !== "text") {
      throw new Error("Expected text block");
    }
    const splitFrom = splitDoc.child(0).nodeSize + 1;
    const splitPlan = planSlashBlockInsert({
      block: splitBlock,
      blockType: "button",
      columnId: "col-1",
      doc: splitDoc,
      from: splitFrom,
      index: 0,
      preserveExistingBlock: true,
      to: splitFrom + 7,
    });

    expect(splitEditor.applyAll(splitPlan.commands).ok).toBe(true);
    const splitBlocks =
      splitEditor.getDocument().rows[0]?.columns[0]?.blocks ?? [];
    expect({
      emptyCommandTypes: emptyPlan.commands.map((cmd) => cmd.type),
      emptyInsertedIndex: emptyPlan.insertedIndex,
      splitCommandTypes: splitPlan.commands.map((cmd) => cmd.type),
      splitInsertedIndex: splitPlan.insertedIndex,
      splitParagraphs: plainParagraphsOf(splitBlocks[0]),
      splitTypes: splitBlocks.map((entry) => entry.type),
    }).toStrictEqual({
      emptyCommandTypes: ["updateBlockProps", "insertBlock"],
      emptyInsertedIndex: 1,
      splitCommandTypes: ["updateBlockProps", "insertBlock"],
      splitInsertedIndex: 1,
      splitParagraphs: ["Bonjour", "Au revoir"],
      splitTypes: ["text", "button"],
    });
  });
});
