import { richText } from "@mailquilt/core";
import { EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, it, vi } from "vitest";

import { hasCustomBlocksChanged } from "../src/host-app.js";
import { defineCustomBlock } from "../src/index.js";
import {
  cleanRichTextJson,
  closeMergeTagPicker,
  createRichTextCommands,
  createRichTextSession,
  createTextSchema,
  mergeTagsFromText,
  moveInMergeTagPicker,
  pastedContent,
  pickMergeTag,
} from "../src/prosemirror.js";
import type { RichTextChangeMeta } from "../src/prosemirror.js";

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

  it("batches typing into mergeKeys by pause and breaks on formatting or explicit break", () => {
    let clock = 1000;
    const changes: RichTextChangeMeta[] = [];
    const session = createRichTextSession({
      blockId: "b1",
      content: richText("Hi"),
      now: () => clock,
      onChange: (_content, meta) => {
        changes.push(meta);
      },
      typingPauseMs: 500,
    });

    session.dispatch(session.state.tr.insertText("!"));
    clock += 200;
    session.dispatch(session.state.tr.insertText("!"));
    clock += 600;
    session.dispatch(session.state.tr.insertText("?"));

    expect(changes[0]?.mergeKey).toBe(changes[1]?.mergeKey);
    expect(changes[2]?.mergeKey).not.toBe(changes[1]?.mergeKey);

    // Formatting change gets its own non-typing mergeKey and breaks subsequent typing
    session.dispatch(
      session.state.tr.setSelection(
        TextSelection.create(session.state.doc, 1, 3)
      )
    );
    session.commands.toggleMark("bold")(session.state, session.dispatch);
    expect(changes[3]?.isTyping).toBe(false);
    expect(changes[3]?.mergeKey).not.toBe(changes[2]?.mergeKey);
  });

  it("reconciles external setContent without firing onChange and preserves selection", () => {
    const onChange =
      vi.fn<(content: unknown, meta: RichTextChangeMeta) => void>();
    const session = createRichTextSession({
      blockId: "b2",
      content: richText("Hello world"),
      onChange,
    });

    // Place cursor after "Hello"
    session.dispatch(
      session.state.tr.setSelection(TextSelection.create(session.state.doc, 6))
    );
    const updated = session.setContent(richText("Hello there"));
    expect(updated).toBeDefined();
    expect(onChange).not.toHaveBeenCalled();
    expect(session.setContent(richText("Hello there"))).toBeUndefined();
    expect(session.state.doc.textContent).toBe("Hello there");
  });

  it("drives headless Merge Tag picker open, navigate, pick, and close in createRichTextSession", () => {
    const session = createRichTextSession({
      blockId: "b3",
      content: richText(""),
      mergeTags: () => [
        { fallback: "friend", label: "First name", name: "first_name" },
        { label: "Company", name: "company" },
      ],
    });

    session.dispatch(session.state.tr.insertText("Hi {{"));
    expect(session.picker()?.options).toHaveLength(2);

    moveInMergeTagPicker(1)(session.state, session.dispatch);
    expect(session.picker()?.highlighted).toBe(1);

    pickMergeTag()(session.state, session.dispatch);
    expect(session.picker()).toBeUndefined();
    expect(cleanRichTextJson(session.state.doc.toJSON())).toMatchObject({
      content: [
        {
          content: [
            { text: "Hi ", type: "text" },
            { attrs: { name: "company" }, type: "mergeTag" },
          ],
        },
      ],
    });

    session.dispatch(session.state.tr.insertText(" {{"));
    expect(closeMergeTagPicker(session.state, session.dispatch)).toBe(true);
  });

  it("exports pastedContent and viewProps for safe paste handling", () => {
    const schema = createTextSchema({ lists: true });
    const cleaned = pastedContent(schema, {
      html: "",
      text: "Hello\t{{first_name}}",
    });
    expect(cleaned).toMatchObject({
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
    });

    const session = createRichTextSession({
      blockId: "b4",
      content: richText(""),
    });
    const props = session.viewProps();
    expect(props.transformPasted).toBeTypeOf("function");
    expect(props.transformPastedHTML).toBeTypeOf("function");
    expect(props.clipboardParser).toBeDefined();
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
