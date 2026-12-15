import { EditorState } from "prosemirror-state";
import { describe, expect, it } from "vitest";

import { hasCustomBlocksChanged } from "../src/host-app.js";
import { defineCustomBlock } from "../src/index.js";
import {
  cleanRichTextJson,
  createRichTextCommands,
  createTextSchema,
  mergeTagsFromText,
} from "../src/prosemirror.js";

const renderCardHtml = () => "<div>Card</div>";
const showWhenTrue = (p: { show: boolean }) => p.show;
const showWhenFalse = (p: { show: boolean }) => !p.show;
const runSetTrue = () => ({ show: true });
const runSetFalse = () => ({ show: false });

const makeCardBlock = (
  whenFn: (props: { show: boolean }) => boolean,
  runFn: () => { show: boolean }
) =>
  defineCustomBlock<{ show: boolean }>({
    actions: [{ id: "pick", label: "Pick", run: runFn }],
    defaults: { show: true },
    fields: [{ key: "show", label: "Show", type: "toggle", when: whenFn }],
    label: "Card",
    renderHtml: renderCardHtml,
    type: "card-v2",
  });

describe("@mailquilt/editor/prosemirror", () => {
  it("builds a Format v7 ProseMirror schema, formatting commands, and mergeTag cleaning without Lit", () => {
    const schema = createTextSchema({ lists: true });
    const commands = createRichTextCommands(schema);
    const state = EditorState.create({
      doc: schema.nodeFromJSON({
        content: [
          {
            content: [
              { text: "Hello ", type: "text" },
              { attrs: { name: "first_name" }, type: "mergeTag" },
            ],
            type: "paragraph",
          },
        ],
        type: "doc",
      }),
      plugins: [mergeTagsFromText(schema, () => false)],
    });

    expect(commands.formats(state).canList).toBe(true);
    expect(commands.formats(state).bold).toBe(false);
    expect(
      typeof commands.newParagraph === "function" &&
        typeof commands.deleteBackward === "function" &&
        typeof commands.deleteForward === "function"
    ).toBe(true);

    const cleaned = cleanRichTextJson(state.doc.toJSON()) as {
      content: {
        content: { attrs?: Record<string, unknown>; type: string }[];
      }[];
    };
    expect(cleaned.content[0]?.content[1]?.attrs).toStrictEqual({
      name: "first_name",
    });
  });
});

describe("hasCustomBlocksChanged with v2 when/actions functions", () => {
  it("detects changed field.when and action.run function references", () => {
    const a = [makeCardBlock(showWhenTrue, runSetTrue)];
    const same = [makeCardBlock(showWhenTrue, runSetTrue)];
    const diffWhen = [makeCardBlock(showWhenFalse, runSetTrue)];
    const diffAction = [makeCardBlock(showWhenTrue, runSetFalse)];

    expect(hasCustomBlocksChanged(a, same)).toBe(false);
    expect(hasCustomBlocksChanged(a, diffWhen)).toBe(true);
    expect(hasCustomBlocksChanged(a, diffAction)).toBe(true);
  });
});
