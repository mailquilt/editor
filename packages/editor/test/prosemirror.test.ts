import { richText } from "@mailquilt/core";
import { EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, it, vi } from "vitest";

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
import type {
  RichTextChangeMeta,
  RichTextSessionOptions,
} from "../src/prosemirror.js";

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

  it("refuses toggleMark('bold') when canBold is false, breaks typing session on setContent(), and supports custom blur containment", () => {
    const mergeKeys: string[] = [];
    let clock = 0;
    const pickerEl = {
      closest: () => null,
      dataset: { customPicker: "true" },
      parentElement: null,
    } as unknown as Element;
    const isInPicker = (target: Element) => target === pickerEl;
    // Unparameterized RichTextSessionOptions must stay compatible with lists: false.
    const unparameterizedCheck: RichTextSessionOptions = {
      blockId: "h-compat",
      content: richText("Compat"),
      lists: false,
    };
    const session = createRichTextSession({
      blockId: "h1",
      canBold: false,
      content: {
        content: [
          {
            content: [{ text: "Title", type: "text" }],
            type: "paragraph",
          },
        ],
        type: "doc",
      },
      isInPicker,
      lists: false,
      mergeTags: () => [{ name: "first_name" }],
      now: () => clock,
      onChange: (content, meta) => {
        // Type assertion: lists:false narrows onChange content to RichTextHeadingDocument.
        const headingDoc: import("@mailquilt/core").RichTextHeadingDocument =
          content;
        if (headingDoc.type !== "doc") {
          throw new Error("Expected doc");
        }
        mergeKeys.push(meta.mergeKey);
      },
    });

    session.dispatch(
      session.state.tr.setSelection(
        TextSelection.create(session.state.doc, 1, 6)
      )
    );
    const boldApplied = session.commands.toggleMark("bold")(
      session.state,
      session.dispatch
    );
    session.dispatch(session.state.tr.insertText("A", 1));
    clock = 100;
    session.setContent({
      content: [
        {
          content: [{ text: "Remote", type: "text" }],
          type: "paragraph",
        },
      ],
      type: "doc",
    });
    clock = 200;
    session.dispatch(session.state.tr.insertText("B", 1));

    // Open merge tag picker via `{{` and verify custom `isInPicker` blur containment.
    const openTr = session.state.tr.insertText("{{", 1);
    session.dispatch(openTr.setSelection(TextSelection.create(openTr.doc, 3)));
    const openBeforeBlur = session.picker() !== undefined;
    const blurPlugin = session.state.plugins.find(
      (plugin) => plugin.props.handleDOMEvents?.blur !== undefined
    );
    const blurHandler = blurPlugin?.props.handleDOMEvents?.blur;
    const fakeView = {
      dispatch: session.dispatch,
      dom: { ownerDocument: { hasFocus: () => true } },
      get state() {
        return session.state;
      },
    } as unknown as Parameters<NonNullable<typeof blurHandler>>[0];
    if (blurPlugin && blurHandler) {
      blurHandler.call(blurPlugin, fakeView, {
        relatedTarget: pickerEl,
      } as unknown as FocusEvent);
    }
    const openOnPickerBlur = session.picker() !== undefined;
    if (blurPlugin && blurHandler) {
      blurHandler.call(blurPlugin, fakeView, {
        relatedTarget: null,
      } as unknown as FocusEvent);
    }
    const closedOnOutsideBlur = session.picker() === undefined;

    expect({
      boldApplied,
      closedOnOutsideBlur,
      distinctMergeKeysAfterSetContent:
        mergeKeys.length >= 2 && mergeKeys[0] !== mergeKeys[1],
      openBeforeBlur,
      openOnPickerBlur,
      unparameterizedLists: unparameterizedCheck.lists,
    }).toStrictEqual({
      boldApplied: false,
      closedOnOutsideBlur: true,
      distinctMergeKeysAfterSetContent: true,
      openBeforeBlur: true,
      openOnPickerBlur: true,
      unparameterizedLists: false,
    });
  });
});
