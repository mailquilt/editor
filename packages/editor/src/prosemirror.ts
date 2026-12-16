// Headless ProseMirror helpers for custom editors targeting Format v7
// `RichTextDocument` / `RichTextHeadingDocument`, without registering
// `<mailquilt-editor>` or loading Lit.
import type {
  RichTextDocument,
  RichTextHeadingDocument,
} from "@mailquilt/core";
import { Slice } from "prosemirror-model";
import type { DOMParser } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import type { Command, Plugin, Transaction } from "prosemirror-state";
import {
  AddMarkStep,
  RemoveMarkStep,
  ReplaceStep,
} from "prosemirror-transform";

import { mergeTagPicker, mergeTagsFromText, pickerOf } from "./merge-tags.js";
import type {
  MergeTag,
  MergeTagPickerOptions,
  MergeTagPickerState,
} from "./merge-tags.js";
import { pastedHtmlParser, withoutStyles } from "./pasted-html.js";
import { asPasted } from "./pasted-text.js";
import { createTextCommands, LIST_FORMATTING } from "./text-commands.js";
import type { ListType, TextFormats, ToggleableMark } from "./text-commands.js";
import { FROM_SET_CONTENT, reconcileTextContent } from "./text-reconcile.js";
import { cleanRichTextJson, createTextSchema } from "./text-schema.js";
import type { TextSchema } from "./text-schema.js";

export {
  closeMergeTagPicker,
  MERGE_TAG_PICKER_ID,
  mergeTagPicker,
  mergeTagPickerOptionId,
  mergeTagsFromText,
  moveInMergeTagPicker,
  pickerOf,
  pickMergeTag,
  startMergeTag,
} from "./merge-tags.js";
export type {
  MergeTag,
  MergeTagPickerOptions,
  MergeTagPickerState,
} from "./merge-tags.js";
export { pastedHtmlParser, withoutStyles } from "./pasted-html.js";
export { asPasted, pastedContent } from "./pasted-text.js";
export { LIST_FORMATTING } from "./text-commands.js";
export type { ListType, TextFormats, ToggleableMark } from "./text-commands.js";
export { FROM_SET_CONTENT, reconcileTextContent } from "./text-reconcile.js";
export { cleanRichTextJson, createTextSchema } from "./text-schema.js";
export type { TextSchema } from "./text-schema.js";

/** Public rich-text ProseMirror command set without internal key-map couplings. */
export interface RichTextCommands {
  readonly deleteBackward: Command;
  readonly deleteForward: Command;
  readonly formats: (state: EditorState) => TextFormats;
  readonly insertLineBreak: Command;
  readonly newParagraph: Command;
  readonly removeLink: Command;
  readonly setLink: (href: string) => Command;
  readonly toggleList: (type: ListType) => Command;
  readonly toggleMark: (mark: ToggleableMark) => Command;
}

/**
 * Creates Format `v7`-compatible ProseMirror formatting & editing commands
 * (`bold`, `italic`, `underline`, `link`, `bulletList`, `orderedList`,
 * `hardBreak`, plus list-aware `newParagraph`, `deleteBackward`, `deleteForward`)
 * for a schema returned by `createTextSchema()`.
 */
export const createRichTextCommands = (
  schema: TextSchema,
  options: { readonly canBold?: boolean | undefined } = {}
): RichTextCommands => {
  const {
    forKey,
    formats,
    insertLineBreak,
    removeLink,
    setLink,
    toggleList,
    toggleMark,
  } = createTextCommands(schema, { canBold: options.canBold ?? true });
  return {
    deleteBackward: forKey.deleteBackward,
    deleteForward: forKey.deleteForward,
    formats,
    insertLineBreak,
    newParagraph: forKey.newParagraph,
    removeLink,
    setLink,
    toggleList,
    toggleMark,
  };
};

const DEFAULT_TYPING_PAUSE_MS = 1000;

const isFormattingTransaction = (transaction: Transaction): boolean =>
  transaction.getMeta(LIST_FORMATTING) === true ||
  transaction.steps.some(
    (step) =>
      step instanceof AddMarkStep ||
      step instanceof RemoveMarkStep ||
      (step instanceof ReplaceStep &&
        step.slice.content.firstChild?.type.name === "hardBreak")
  );

/** Metadata emitted alongside every user-initiated rich-text change. */
export interface RichTextChangeMeta {
  /** True for ordinary typing; false for formatting, pastes, cuts, and drops. */
  readonly isTyping: boolean;
  /** Coalescing `mergeKey` ready to pass to `controller.setFieldValue(..., { mergeKey })` or `editor.apply(..., { mergeKey })`. */
  readonly mergeKey: string;
}

/** Paste-sanitizing `EditorView` props returned by `session.viewProps()`. */
export interface RichTextSessionViewProps {
  readonly clipboardParser: DOMParser;
  readonly transformPasted: (slice: Slice) => Slice;
  readonly transformPastedHTML: (html: string) => string;
}

/** Content type emitted by `createRichTextSession()` based on `lists`. */
export type RichTextSessionContent<Lists extends boolean = boolean> = [
  Lists,
] extends [false]
  ? RichTextHeadingDocument
  : RichTextDocument;

/** Options for `createRichTextSession()`. */
export interface RichTextSessionOptions<Lists extends boolean = boolean> {
  /** Block ID prefix used to scope undo `mergeKey` strings. */
  readonly blockId: string;
  /** Whether bold toggling/pasting is enabled (`false` for Headings, which are always bold). Defaults to `true`. */
  readonly canBold?: boolean | undefined;
  /** Initial Format `v7` rich-text content (`RichTextDocument` or `RichTextHeadingDocument`). */
  readonly content: RichTextDocument | RichTextHeadingDocument;
  /** Optional extra ProseMirror plugins (such as `y-prosemirror` or keymaps). */
  readonly extraPlugins?: readonly Plugin[] | undefined;
  /**
   * Optional DOM predicate returning `true` when focus moves into a custom
   * headless Merge Tag picker so editor blur does not close the picker.
   */
  readonly isInPicker?: MergeTagPickerOptions["isInPicker"];
  /** Enables bullet/ordered lists (`true` for Text Blocks, `false` for Headings). Defaults to `true`. */
  readonly lists?: Lists | undefined;
  /** Optional Merge Tags provider enabling `{{` autocomplete picker state via `session.picker()`. */
  readonly mergeTags?: (() => readonly MergeTag[]) | undefined;
  /** Optional clock for typing-pause batching (defaults to `performance.now`). */
  readonly now?: (() => number) | undefined;
  /** Called on every user edit with Format `v7`-clean JSON and typing-pause `mergeKey`. */
  readonly onChange?:
    | ((
        content: RichTextSessionContent<Lists>,
        meta: RichTextChangeMeta
      ) => void)
    | undefined;
  /** Called after every dispatched transaction (selection, storedMarks, picker, or doc change). */
  readonly onStateChange?: ((state: EditorState) => void) | undefined;
  /** Pause duration in ms before starting a fresh undo `mergeKey`. Defaults to `1000`. */
  readonly typingPauseMs?: number | undefined;
}

/**
 * Headless, zero-Lit ProseMirror session for editing a single Format `v7`
 * Text or Heading Block inside a custom editor UI.
 */
export interface RichTextSession {
  /** Forces the next edit to start a fresh undo `mergeKey` (call on blur or toolbar actions). */
  readonly breakTypingSession: () => void;
  /** Format `v7`-compatible ProseMirror formatting and editing commands. */
  readonly commands: RichTextCommands;
  /** Applies a ProseMirror transaction, updates internal state, and emits `onChange` / `onStateChange`. */
  readonly dispatch: (transaction: Transaction) => EditorState;
  /** Active formatting state (`bold`, `italic`, `underline`, `link`, `list`, `canBold`, `canList`) at the current selection. */
  readonly formats: () => TextFormats;
  /** Current open `{{` Merge Tag picker state, or `undefined` when closed. */
  readonly picker: () => MergeTagPickerState | undefined;
  /** ProseMirror schema configured for this Text or Heading Block. */
  readonly schema: TextSchema;
  /**
   * Reconciles the session with external Format `v7` content (such as undo,
   * redo, or remote sync) while preserving or clamping the cursor and without
   * firing `onChange`. Returns the updated `EditorState`, or `undefined` if
   * content already matches.
   */
  readonly setContent: (
    next: RichTextDocument | RichTextHeadingDocument
  ) => EditorState | undefined;
  /** Current ProseMirror `EditorState`. */
  readonly state: EditorState;
  /** Returns CSP-safe clipboard parser and paste transforms ready to spread into `new EditorView(...)`. */
  readonly viewProps: () => RichTextSessionViewProps;
}

/**
 * Creates a turnkey, zero-Lit ProseMirror session for a single Text or Heading
 * Block with automatic `{{merge_tag}}` node conversion, optional Merge Tag
 * picker state, CSP-safe paste cleaning, typing-pause `mergeKey` batching, and
 * cursor-preserving external `setContent()` reconciliation.
 */
export const createRichTextSession = <Lists extends boolean = boolean>(
  options: RichTextSessionOptions<Lists>
): RichTextSession => {
  const lists = options.lists ?? true;
  const canBold = options.canBold ?? true;
  const typingPauseMs = options.typingPauseMs ?? DEFAULT_TYPING_PAUSE_MS;
  const now = options.now ?? (() => performance.now());
  const schema = createTextSchema({ lists });
  const commands = createRichTextCommands(schema, { canBold });

  let currentState = EditorState.create({
    doc: schema.nodeFromJSON(options.content),
    plugins: [
      mergeTagsFromText(
        schema,
        (transaction) => transaction.getMeta(FROM_SET_CONTENT) === true
      ),
      ...(options.mergeTags
        ? [
            mergeTagPicker(options.mergeTags, {
              isInPicker: options.isInPicker,
            }),
          ]
        : []),
      ...(options.extraPlugins ?? []),
    ],
  });

  let typingSession = 0;
  let lastTypedAt = Number.NEGATIVE_INFINITY;

  const breakTypingSession = () => {
    typingSession += 1;
  };

  return {
    breakTypingSession,
    commands,

    dispatch: (transaction) => {
      const before = currentState;
      const { state: after } = before.applyTransaction(transaction);
      currentState = after;

      if (transaction.storedMarksSet && !transaction.docChanged) {
        breakTypingSession();
      }
      if (!before.selection.eq(after.selection) && !transaction.docChanged) {
        breakTypingSession();
      }
      options.onStateChange?.(after);

      if (transaction.getMeta(FROM_SET_CONTENT) || before.doc.eq(after.doc)) {
        return after;
      }

      const isTyping =
        transaction.getMeta("uiEvent") === undefined &&
        !isFormattingTransaction(transaction);
      if (isTyping) {
        const timestamp = now();
        if (timestamp - lastTypedAt >= typingPauseMs) {
          typingSession += 1;
        }
        lastTypedAt = timestamp;
      } else {
        breakTypingSession();
      }
      const mergeKey = `${options.blockId}:${typingSession}`;
      const cleaned = cleanRichTextJson(
        after.doc.toJSON()
      ) as RichTextSessionContent<Lists>;
      options.onChange?.(cleaned, { isTyping, mergeKey });
      if (!isTyping) {
        breakTypingSession();
      }
      return after;
    },

    formats: () => commands.formats(currentState),

    picker: () => pickerOf(currentState),

    schema,

    setContent: (next) => {
      const tr = reconcileTextContent(currentState, next as RichTextDocument);
      if (!tr) {
        return;
      }
      breakTypingSession();
      const { state: after } = currentState.applyTransaction(tr);
      currentState = after;
      options.onStateChange?.(after);
      return after;
    },

    get state() {
      return currentState;
    },

    viewProps: () => ({
      clipboardParser: pastedHtmlParser(schema),
      transformPasted: (slice) =>
        new Slice(
          asPasted(slice.content, canBold ? undefined : schema.marks.bold),
          slice.openStart,
          slice.openEnd
        ),
      transformPastedHTML: withoutStyles,
    }),
  };
};
