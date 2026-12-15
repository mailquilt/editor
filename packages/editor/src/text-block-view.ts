import { isSameDocument } from "@mailquilt/core";
import type { Block, Operation, RichTextDocument } from "@mailquilt/core";
import { EMAIL_LOOK } from "@mailquilt/core/internal";
import { css, unsafeCSS } from "lit";
import { baseKeymap } from "prosemirror-commands";
import { keydownHandler } from "prosemirror-keymap";
import { Slice } from "prosemirror-model";
import type { Mark, Node as ProseMirrorNode, Schema } from "prosemirror-model";
import {
  AllSelection,
  EditorState,
  Plugin,
  Selection,
  TextSelection,
} from "prosemirror-state";
import type { Command as TextCommand, Transaction } from "prosemirror-state";
import {
  AddMarkStep,
  RemoveMarkStep,
  ReplaceStep,
} from "prosemirror-transform";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import type { NodeViewConstructor } from "prosemirror-view";

import { hasRichText } from "./block-types.js";
import { place } from "./editor-places.js";
import { scaleOf } from "./geometry.js";
import { proseMirrorKeys } from "./key-map.js";
import {
  closeMergeTagPicker,
  mergeTagPicker,
  mergeTagsFromText,
  moveInMergeTagPicker,
  pickerOf,
  pickMergeTag,
  startMergeTag,
} from "./merge-tags.js";
import type { MergeTag, MergeTagPickerState } from "./merge-tags.js";
import { pastedHtmlParser, withoutStyles } from "./pasted-html.js";
import { asPasted } from "./pasted-text.js";
import {
  closeSlashMenu,
  deleteSlashQueryRange,
  moveInSlashMenu,
  slashMenuOf,
  slashMenuPlugin,
} from "./slash-menu.js";
import type { ShownSlashMenu, SlashMenuPluginConfig } from "./slash-menu.js";
import {
  atParagraphOffset,
  createTextCommands,
  LIST_FORMATTING,
  paragraphOffset,
} from "./text-commands.js";
import type { ListType, TextFormats, ToggleableMark } from "./text-commands.js";
import { cleanRichTextJson } from "./text-schema.js";
import type { TextSchema } from "./text-schema.js";

/** ProseMirror's base styles, for a Block's text (ADR 0002). */
export const textBlockStyles = css`
  .ProseMirror {
    font-variant-ligatures: none;
    overflow-wrap: break-word;
    padding: var(--_mq-block-padding, ${unsafeCSS(EMAIL_LOOK.blockPadding)});
    position: relative;
    white-space: pre-wrap;
    white-space: break-spaces;
  }

  .ProseMirror:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .ProseMirror p {
    margin: 0;
  }

  /* As the export writes them: indented by a margin, numbered from 1. */
  .ProseMirror :is(ul, ol) {
    margin-block: 0;
    margin-inline: 1.5em 0;
    padding: 0;
  }

  /* In the color the export writes, and underlined. */
  .ProseMirror a {
    color: var(--_mq-link-color, inherit);
  }

  /*
   * A Merge Tag, one unit showing its name, in the text's own color. Its edge is
   * what tells a tag from typed words, so it's in the text's color too: it stands
   * out from the email as the text does, whatever the editor's theme.
   */
  .ProseMirror [data-merge-tag] {
    background: var(--mq-color-accent-soft);
    border-radius: 5px;
    box-shadow: inset 0 0 0 1px currentColor;
    padding: 1px 5px;
    unicode-bidi: isolate;
  }

  /*
   * Hidden, but still inline, so a screen reader reads {{name}} with no space
   * added inside the braces, as it would around a block.
   */
  .ProseMirror .merge-tag-hidden {
    font-size: 0;
  }
`;

/** The open Merge Tag picker, with where it goes in the Block. */
export interface ShownMergeTagPicker extends MergeTagPickerState {
  /** The line the `{{` is on, from the Block's top left, in CSS pixels. */
  anchor: { bottom: number; left: number; top: number };
}

const hiddenText = (text: string) => {
  const span = document.createElement("span");
  span.className = "merge-tag-hidden";
  span.textContent = text;
  return span;
};

/**
 * A Merge Tag on the Canvas, showing its label from the Host app's list, or else
 * its name. A screen reader reads `{{name}}`, which its tooltip shows too. The
 * schema's own DOM, with the name, is what's copied.
 */
const mergeTagView =
  (tags: () => readonly MergeTag[]): NodeViewConstructor =>
  (node) => {
    const name = node.attrs.name as string;
    const fallback = (node.attrs.fallback as string | null) ?? undefined;
    const label = tags().find((tag) => tag.name === name)?.label;
    const dom = document.createElement("span");
    dom.dataset.mergeTag = name;
    if (fallback) {
      dom.dataset.mergeTagFallback = fallback;
    }
    dom.dataset.tooltip = fallback
      ? `{{${name}}} · ${fallback}`
      : `{{${name}}}`;
    if (label) {
      const shown = document.createElement("span");
      shown.setAttribute("aria-hidden", "true");
      shown.textContent = label;
      dom.append(hiddenText(`{{${name}}}`), shown);
    } else {
      dom.append(hiddenText("{{"), name, hiddenText("}}"));
    }
    return { dom };
  };

export interface TextBlockView {
  element: HTMLElement;
  /**
   * True when a host-provided `richTextPlugins` binding (such as `y-prosemirror`)
   * owns remote text sync for this Block, so remote `Operation` batches skip
   * overwriting this view via `setContent()`.
   */
  readonly managesRemoteSync: boolean;
  /**
   * Shows `content` without reporting a change, and puts the cursor after the
   * text that changed.
   */
  setContent: (content: RichTextDocument) => void;
  /**
   * The email's language, on each paragraph. The text box around them keeps the
   * editor's, as its name is the editor's own.
   */
  setLang: (lang: string) => void;
  /** What a screen reader calls the text box, as the Host app's texts change. */
  setLabel: (label: string) => void;
  /** Switches the ProseMirror view between editable and read-only without remounting. */
  setReadOnly: (readOnly: boolean) => void;
  /** Whether Tab stops in the text, which it does only in the selected Block's. */
  setTabStop: (isTabStop: boolean) => void;
  focus: () => void;
  formats: () => TextFormats;
  toggleMark: (mark: ToggleableMark) => void;
  toggleList: (type: ListType) => void;
  insertLineBreak: () => void;
  /**
   * Links the selected text. With none, changes the link the cursor is in, or
   * else adds the URL as the linked text.
   */
  setLink: (href: string) => void;
  removeLink: () => void;
  /** Types `{{` at the cursor, which opens the Merge Tag picker. */
  startMergeTag: () => void;
  /** The open Merge Tag picker, or undefined while it's closed. */
  mergeTagPicker: () => ShownMergeTagPicker | undefined;
  /** Highlights the next tag in the open picker, or the one before. */
  moveInMergeTagPicker: (step: -1 | 1) => void;
  /** Puts in the highlighted tag, or the one at `index`. */
  pickMergeTag: (index?: number, fallbackOverride?: string) => void;
  closeMergeTagPicker: () => boolean;
  /** Shows the tags with the Host app's labels again, after its list changed. */
  showMergeTags: () => void;
  /** The open inline `/` slash menu in Simple mode, or undefined while closed. */
  slashMenu: () => ShownSlashMenu | undefined;
  /** Highlights the next or previous item in the open slash menu. */
  moveInSlashMenu: (step: -1 | 1) => void;
  /** Closes the open slash menu, leaving typed `/` text intact. */
  closeSlashMenu: () => boolean;
  /** Refreshes decorations and slash state when Simple mode or email state changes. */
  refreshSlash: () => void;
  /** Current ProseMirror document for atomic slash-command block splitting. */
  doc: () => ProseMirrorNode;
  /** Removes `/query` and turns the paragraph into a List in one undo step. */
  applySlashList: (type: ListType, from: number, to: number) => void;
  /** Returns the active text selection (or whole Block text when collapsed) for AI rewrite. */
  rewriteRange: () => {
    from: number;
    isWholeBlock: boolean;
    text: string;
    to: number;
  };
  /** Replaces `[from, to]` with `suggested` in one undo step, converting `{{tag}}` tokens to Merge Tag nodes. */
  replaceRange: (
    from: number,
    to: number,
    suggested: string,
    isWholeBlock: boolean
  ) => boolean;
  destroy: () => void;
}

/**
 * Formatting is its own undo step, unlike the typing around it. A line break
 * and a List count as formatting, as they're added from the format bar too.
 */
const changesFormatting = (transaction: Transaction) =>
  transaction.getMeta(LIST_FORMATTING) === true ||
  transaction.steps.some(
    (step) =>
      step instanceof AddMarkStep ||
      step instanceof RemoveMarkStep ||
      (step instanceof ReplaceStep &&
        step.slice.content.firstChild?.type.name === "hardBreak")
  );

/** Marks what `setContent` shows, as on undo, which isn't the user's to report. */
const FROM_SET_CONTENT = "mailquilt:fromSetContent";

/**
 * Where the cursor belongs once `current` has become `next`, or undefined if
 * they match. Removing the "l" typed in "Hell|lo" could be read as a change at
 * several points, so the cursor's own position chooses between them.
 */
const cursorAfterChange = (
  current: ProseMirrorNode,
  next: ProseMirrorNode,
  cursor: number
) => {
  const start = current.content.findDiffStart(next.content);
  const end = next.content.findDiffEnd(current.content);
  if (start === null || !end) {
    return;
  }
  const moved = cursor + next.content.size - current.content.size;
  return Math.max(
    Math.min(start, end.a),
    Math.min(moved, Math.max(start, end.a))
  );
};

/**
 * Each paragraph's text, as an array so paragraph boundaries never collide with
 * literal separator characters in text and a change of structure alone, such as
 * a List turned on or off, reads as no change.
 */
const paragraphsOf = (doc: ProseMirrorNode) => {
  const paragraphs: string[] = [];
  doc.descendants((node) => {
    if (node.isTextblock) {
      paragraphs.push(node.textBetween(0, node.content.size));
    }
    return !node.isTextblock;
  });
  return paragraphs;
};

const sameParagraphs = (left: ProseMirrorNode, right: ProseMirrorNode) => {
  const leftText = paragraphsOf(left);
  const rightText = paragraphsOf(right);
  return (
    leftText.length === rightText.length &&
    leftText.every((text, index) => text === rightText[index])
  );
};

/** Where each of a text's paragraphs starts, which a List moves. */
const paragraphStarts = (doc: ProseMirrorNode) => {
  const starts: number[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      starts.push(pos);
    }
    return !node.isTextblock;
  });
  return starts.join(",");
};

/**
 * Each paragraph's ProseMirror content size. A Merge Tag (size 1) and its
 * plain-text `{{name}}` (size > 1) read the same via `leafText` in
 * `paragraphsOf`, so matching sizes keeps bookmark reuse from misplacing the
 * selection across that replacement.
 */
const paragraphSizes = (doc: ProseMirrorNode) => {
  const sizes: number[] = [];
  doc.descendants((node) => {
    if (node.isTextblock) {
      sizes.push(node.content.size);
    }
    return !node.isTextblock;
  });
  return sizes.join(",");
};

/**
 * Builds a non-reporting transaction that reconciles `state` with `next`,
 * preserving or clamping the selection cleanly, or returns `undefined` when
 * `state.doc` already matches `next`.
 */
export const reconcileTextContent = (
  state: EditorState,
  next: RichTextDocument
): Transaction | undefined => {
  const { doc, schema, selection } = state;
  const nextDoc = schema.nodeFromJSON(next);
  if (doc.eq(nextDoc)) {
    return undefined;
  }
  const cursor = cursorAfterChange(doc, nextDoc, selection.head);
  if (cursor === undefined) {
    return undefined;
  }
  // Undoing a List or a Merge Tag <-> literal text change keeps the
  // selection on the same text, whose positions have moved, so it maps by
  // paragraph offset.
  const keepsText = sameParagraphs(doc, nextDoc);
  // Undoing a format change leaves every position where it was. A Merge
  // Tag and its plain-text `{{name}}` read the same, but differ in
  // paragraph content size, so bookmark reuse requires matching sizes too.
  const keepsSelection =
    keepsText &&
    doc.content.size === nextDoc.content.size &&
    paragraphSizes(doc) === paragraphSizes(nextDoc) &&
    paragraphStarts(doc) === paragraphStarts(nextDoc);
  const tr = state.tr.replaceWith(0, doc.content.size, nextDoc.content);
  const onSameText = (pos: number) =>
    atParagraphOffset(tr.doc, paragraphOffset(doc, pos));
  if (keepsSelection) {
    tr.setSelection(selection.getBookmark().resolve(tr.doc));
  } else if (keepsText) {
    tr.setSelection(
      selection instanceof AllSelection
        ? new AllSelection(tr.doc)
        : TextSelection.create(
            tr.doc,
            onSameText(selection.anchor),
            onSameText(selection.head)
          )
    );
  } else {
    // The position can fall outside or between paragraphs, which can't hold a cursor.
    const clamped = Math.max(0, Math.min(cursor, tr.doc.content.size));
    tr.setSelection(Selection.near(tr.doc.resolve(clamped)));
  }
  return tr.setMeta(FROM_SET_CONTENT, true);
};

/**
 * Collects the final rich-text `content` for each Block whose text changed
 * across `operations`, skipping `setProps` Operations whose `content` didn't
 * change (such as color or alignment updates).
 */
export const richTextUpdatesFromOperations = (
  operations: readonly Operation[]
): Map<string, RichTextDocument> => {
  const updates = new Map<string, RichTextDocument>();
  const recordBlock = (block: Block) => {
    if (hasRichText(block)) {
      updates.set(block.id, block.props.content);
    }
  };
  for (const operation of operations) {
    if (operation.type === "setProps" && "blockId" in operation) {
      if (
        "content" in operation.props &&
        !(
          "content" in operation.previousProps &&
          isSameDocument(
            operation.props.content,
            operation.previousProps.content
          )
        )
      ) {
        updates.set(operation.blockId, operation.props.content);
      }
    } else if (operation.type === "insert") {
      if ("block" in operation) {
        recordBlock(operation.block);
      } else if ("column" in operation) {
        for (const block of operation.column.blocks) {
          recordBlock(block);
        }
      } else {
        for (const column of operation.row.columns) {
          for (const block of column.blocks) {
            recordBlock(block);
          }
        }
      }
    } else if (operation.type === "remove") {
      if ("block" in operation) {
        updates.delete(operation.block.id);
      } else if ("column" in operation) {
        for (const block of operation.column.blocks) {
          updates.delete(block.id);
        }
      } else {
        for (const column of operation.row.columns) {
          for (const block of column.blocks) {
            updates.delete(block.id);
          }
        }
      }
    }
  }
  return updates;
};

/** Whether `view`'s editable DOM currently holds focus inside its root. */
const isViewFocused = (view: EditorView) => {
  const root = view.dom.getRootNode();
  const active =
    root instanceof Document || root instanceof ShadowRoot
      ? root.activeElement
      : null;
  return active !== null && view.dom.contains(active);
};

/** Marks a focus change: true when the text gains focus, false when it loses it. */
const FOCUSED = "mailquilt:focused";

interface TextBlockViewHost {
  /** False for text that's bold already, where the mark would change nothing. */
  canBold: boolean;
  content: RichTextDocument;
  /** Optional host-provided ProseMirror plugins (e.g. `y-prosemirror`). */
  extraPlugins?: readonly Plugin[] | undefined;
  /** What a screen reader calls the text box. */
  label: string;
  /** Whether host plugins manage remote rich-text sync for this Block. */
  managesRemoteSync?: boolean | undefined;
  /** The Host app's Merge Tags, for the picker and the labels shown. */
  mergeTags: () => readonly MergeTag[];
  onChange: (content: RichTextDocument) => void;
  /** Optional cleanup hook paired with `extraPlugins`. */
  onDestroy?: (() => void) | undefined;
  onFocus: () => void;
  /**
   * Called for each key the text's own keys, or ProseMirror's base keys,
   * answered, which the key map then leaves alone.
   */
  onKeyAnswered: (event: KeyboardEvent) => void;
  /**
   * Asked first of each key while the Merge Tag picker is open, and whether it
   * answered the key.
   */
  onPickerKey: (event: KeyboardEvent) => boolean;
  /**
   * Asked first of each key while the inline `/` slash menu is open in Simple
   * mode, and whether it answered the key.
   */
  onSlashKey?: (event: KeyboardEvent) => boolean;
  /** Called after anything that may change what `formats` returns. */
  onStateChange: () => void;
  /** Called when the next change shouldn't merge with the last as typing. */
  onTypingBreak: () => void;
  /** When `true`, mounts the view read-only (`editable: () => false`). */
  readOnly?: boolean;
  /** What the Block's type of text can hold. */
  schema: TextSchema;
  /** Inline `/` slash menu and empty-paragraph placeholder configuration (Text Blocks only). */
  slashMenu?: SlashMenuPluginConfig;
}

/** The text box's attributes, named `label` for a screen reader. */
const textBoxAttributes = (label: string) => ({
  "aria-label": label,
  "aria-multiline": "true",
  "data-place": place("text"),
  role: "textbox",
});

/**
 * Owns the DOM and ProseMirror view of one Block's text. Lit only puts
 * `element` on the canvas, so the view survives re-renders. The editor keeps
 * the one undo history, so ProseMirror's isn't loaded.
 */
const commonMarksInRange = (
  doc: ProseMirrorNode,
  from: number,
  to: number
): readonly Mark[] => {
  let shared: readonly Mark[] | undefined;
  doc.nodesBetween(from, to, (node) => {
    if (!(node.isText || node.type.name === "mergeTag")) {
      return true;
    }
    if (shared === undefined) {
      shared = node.marks;
    } else if (shared.length > 0) {
      shared = shared.filter((mark) => mark.isInSet(node.marks));
    }
    return shared.length > 0;
  });
  return shared ?? doc.resolve(from).marks();
};

const hasPartialMarksInRange = (
  doc: ProseMirrorNode,
  from: number,
  to: number,
  commonMarks: readonly Mark[]
): boolean => {
  let partial = false;
  doc.nodesBetween(from, to, (node) => {
    if (partial) {
      return false;
    }
    if (!(node.isText || node.type.name === "mergeTag")) {
      return true;
    }
    if (node.marks.some((mark) => !mark.isInSet(commonMarks))) {
      partial = true;
      return false;
    }
    return true;
  });
  return partial;
};

const buildInlineLineNodes = (
  schema: Schema,
  lines: readonly string[],
  marks: readonly Mark[]
): ProseMirrorNode[] => {
  const { hardBreak } = schema.nodes;
  const nodes: ProseMirrorNode[] = [];
  for (const [index, line] of lines.entries()) {
    if (index > 0 && hardBreak) {
      nodes.push(hardBreak.create());
    }
    if (line.length > 0) {
      nodes.push(schema.text(line, marks));
    }
  }
  return nodes;
};

const replaceWholeBlockDoc = (
  schema: Schema,
  doc: ProseMirrorNode,
  lines: readonly string[],
  marks: readonly Mark[]
): ProseMirrorNode[] => {
  const { listItem, paragraph } = schema.nodes;
  if (!paragraph) {
    return [];
  }
  const listNode =
    doc.childCount === 1 &&
    (doc.firstChild?.type.name === "bulletList" ||
      doc.firstChild?.type.name === "orderedList")
      ? doc.firstChild
      : undefined;
  if (listNode && listItem) {
    const items = lines
      .filter((line) => line.length > 0)
      .map((line) =>
        listItem.create(null, [
          paragraph.create(null, [schema.text(line, marks)]),
        ])
      );
    if (items.length > 0) {
      return [listNode.type.create(listNode.attrs, items)];
    }
  }
  return lines.map((line) =>
    paragraph.create(
      null,
      line.length > 0 ? [schema.text(line, marks)] : undefined
    )
  );
};

export const createTextBlockView = ({
  canBold,
  content,
  extraPlugins,
  label,
  managesRemoteSync = false,
  mergeTags,
  onChange,
  onDestroy,
  onFocus,
  onKeyAnswered,
  onPickerKey,
  onSlashKey,
  onStateChange,
  onTypingBreak,
  readOnly = false,
  schema,
  slashMenu: slashConfig,
}: TextBlockViewHost): TextBlockView => {
  const element = document.createElement("div");
  element.className = "text-block";
  // Unknown until set, as in the export of an email with no language.
  let lang = "";
  let isReadOnly = readOnly;
  const commands = createTextCommands(schema, { canBold });
  const textKeys = proseMirrorKeys();
  const answerTextKey = keydownHandler(
    Object.fromEntries(
      textKeys.map(([key, action]) => [key, commands.forKey[action]])
    )
  );
  // The keys the key map leaves to ProseMirror, such as select all.
  const answerBaseKey = keydownHandler(
    Object.fromEntries(
      Object.entries(baseKeymap).filter(
        ([key]) => !textKeys.some(([named]) => named === key)
      )
    )
  );

  let shownLabel = label;

  const view = new EditorView(element, {
    attributes: textBoxAttributes(label),
    clipboardParser: pastedHtmlParser(schema),
    // On each paragraph, a List's items' too.
    decorations: ({ doc }) => {
      const paragraphs: Decoration[] = [];
      doc.descendants((node, pos) => {
        if (!node.isTextblock) {
          return true;
        }
        paragraphs.push(Decoration.node(pos, pos + node.nodeSize, { lang }));
        return false;
      });
      return DecorationSet.create(doc, paragraphs);
    },
    dispatchTransaction(this: EditorView, transaction: Transaction) {
      // The editor can still call a view it has taken down.
      if (this.isDestroyed) {
        return;
      }
      if (
        isReadOnly &&
        transaction.docChanged &&
        !transaction.getMeta(FROM_SET_CONTENT)
      ) {
        return;
      }
      const before = this.state;
      // With what plugins add to it.
      const { state: after } = before.applyTransaction(transaction);
      this.updateState(after);
      // Turning bold on at the cursor changes the next text but not the email.
      if (transaction.storedMarksSet && !transaction.docChanged) {
        onTypingBreak();
      }
      onStateChange();
      if (!before.selection.eq(after.selection) && !transaction.docChanged) {
        onTypingBreak();
      }
      const focused = transaction.getMeta(FOCUSED) as boolean | undefined;
      if (focused === true) {
        onFocus();
      } else if (focused === false) {
        onTypingBreak();
      }
      if (transaction.getMeta(FROM_SET_CONTENT) || before.doc.eq(after.doc)) {
        return;
      }
      // ProseMirror marks a paste, cut or drop, which are never typing.
      const isTyping =
        transaction.getMeta("uiEvent") === undefined &&
        !changesFormatting(transaction);
      if (!isTyping) {
        onTypingBreak();
      }
      onChange(cleanRichTextJson(after.doc.toJSON()) as RichTextDocument);
      if (!isTyping) {
        onTypingBreak();
      }
    },
    editable: () => !isReadOnly,
    handleDOMEvents: {
      blur: ({ dispatch, state }) => {
        dispatch(state.tr.setMeta(FOCUSED, false));
        return false;
      },
      // A page's router, such as Astro's or Turbo's, follows a click on any
      // link to its own site, even inside the editor, unless it's handled.
      click: (_view, event) => {
        if (event.target instanceof Element && event.target.closest("a")) {
          event.preventDefault();
        }
        return false;
      },
      focus: ({ dispatch, state }) => {
        dispatch(state.tr.setMeta(FOCUSED, true));
        return false;
      },
    },
    nodeViews: { mergeTag: mergeTagView(mergeTags) },
    state: EditorState.create({
      doc: schema.nodeFromJSON(content),
      plugins: [
        new Plugin({
          props: {
            handleKeyDown: (target, event) => {
              const answered =
                (pickerOf(target.state) !== undefined && onPickerKey(event)) ||
                (slashConfig !== undefined &&
                  !event.isComposing &&
                  slashMenuOf(target.state) !== undefined &&
                  Boolean(onSlashKey?.(event))) ||
                answerTextKey(target, event) ||
                answerBaseKey(target, event);
              if (answered) {
                onKeyAnswered(event);
              }
              return answered;
            },
          },
        }),
        mergeTagsFromText(
          schema,
          (transaction) => transaction.getMeta(FROM_SET_CONTENT) === true
        ),
        mergeTagPicker(mergeTags),
        ...(slashConfig ? [slashMenuPlugin(slashConfig)] : []),
        ...(extraPlugins ?? []),
      ],
    }),
    transformPasted: (slice) =>
      new Slice(
        asPasted(slice.content, canBold ? undefined : schema.marks.bold),
        slice.openStart,
        slice.openEnd
      ),
    transformPastedHTML: withoutStyles,
  });

  /** Runs a command on the text, then puts focus back in it. */
  const run = (command: TextCommand) => {
    command(view.state, view.dispatch);
    view.focus();
  };

  /** Converts a ProseMirror document position to a Block-relative CSS pixel anchor. */
  const anchorAt = (pos: number) => {
    const at = view.coordsAtPos(pos);
    const box = element.getBoundingClientRect();
    const scaleX = scaleOf(box.width, element.offsetWidth);
    const scaleY = scaleOf(box.height, element.offsetHeight);
    return {
      bottom: (at.bottom - box.top) / scaleY + element.offsetTop,
      left: (at.left - box.left) / scaleX + element.offsetLeft,
      top: (at.top - box.top) / scaleY + element.offsetTop,
    };
  };

  return {
    applySlashList: (type, from, to) => {
      const { state } = view;
      const { deleteFrom, deleteTo } = deleteSlashQueryRange(
        state.doc,
        from,
        to
      );
      const tr = state.tr.delete(deleteFrom, deleteTo);
      const afterDelete = state.apply(tr);
      if (commands.formats(afterDelete).list !== type) {
        let listTr: Transaction | undefined;
        commands.toggleList(type)(afterDelete, (next) => {
          listTr = next;
        });
        if (listTr) {
          for (const step of listTr.steps) {
            tr.step(step);
          }
          tr.setSelection(listTr.selection.getBookmark().resolve(tr.doc));
        }
      }
      tr.setMeta(LIST_FORMATTING, true).scrollIntoView();
      view.dispatch(tr);
      view.focus();
    },
    closeMergeTagPicker: () => closeMergeTagPicker(view.state, view.dispatch),
    closeSlashMenu: () => closeSlashMenu(view.state, view.dispatch),
    destroy: () => {
      try {
        view.destroy();
      } finally {
        onDestroy?.();
      }
    },
    doc: () => view.state.doc,
    element,
    focus: () => view.focus(),
    formats: () => commands.formats(view.state),
    insertLineBreak: () => run(commands.insertLineBreak),
    managesRemoteSync,
    mergeTagPicker: () => {
      const picker = pickerOf(view.state);
      if (!picker) {
        return;
      }
      return {
        ...picker,
        anchor: anchorAt(picker.from),
      };
    },
    moveInMergeTagPicker: (step) =>
      moveInMergeTagPicker(step)(view.state, view.dispatch),
    moveInSlashMenu: (step) => moveInSlashMenu(step)(view.state, view.dispatch),
    pickMergeTag: (index, fallbackOverride) =>
      run(pickMergeTag(index, fallbackOverride)),
    refreshSlash: () => {
      if (!view.isDestroyed) {
        view.updateState(view.state);
      }
    },
    removeLink: () => run(commands.removeLink),
    replaceRange: (from, to, suggested, isWholeBlock) => {
      if (view.isDestroyed) {
        return false;
      }
      const { doc } = view.state;
      const safeFrom = Math.max(0, Math.min(from, doc.content.size));
      const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
      const preservedMarks = commonMarksInRange(doc, safeFrom, safeTo);
      const { tr } = view.state;
      const lines = suggested.split(/\r?\n/u);
      const isSingleListDoc =
        isWholeBlock &&
        doc.childCount === 1 &&
        (doc.firstChild?.type.name === "bulletList" ||
          doc.firstChild?.type.name === "orderedList");
      if (isSingleListDoc || (isWholeBlock && lines.length > 1)) {
        const blocks = replaceWholeBlockDoc(schema, doc, lines, preservedMarks);
        tr.replaceWith(0, doc.content.size, blocks);
        tr.setSelection(Selection.atEnd(tr.doc));
      } else {
        const nodes = buildInlineLineNodes(schema, lines, preservedMarks);
        tr.replaceWith(safeFrom, safeTo, nodes);
        const endPos = Math.min(tr.mapping.map(safeTo), tr.doc.content.size);
        tr.setSelection(Selection.near(tr.doc.resolve(endPos), -1));
      }
      tr.setMeta(LIST_FORMATTING, true).scrollIntoView();
      view.dispatch(tr);
      view.focus();
      return true;
    },
    rewriteRange: () => {
      const { doc, selection } = view.state;
      const isWholeBlock = selection.empty;
      const from = isWholeBlock ? Selection.atStart(doc).from : selection.from;
      const to = isWholeBlock ? Selection.atEnd(doc).to : selection.to;
      const commonMarks = commonMarksInRange(doc, from, to);
      const hasPartialMarks = hasPartialMarksInRange(
        doc,
        from,
        to,
        commonMarks
      );
      const text = doc.textBetween(from, to, "\n", (leaf) => {
        if (leaf.type.name === "mergeTag") {
          return `{{${String(leaf.attrs.name ?? "")}}}`;
        }
        return leaf.type.name === "hardBreak" ? "\n" : "";
      });
      return { from, hasPartialMarks, isWholeBlock, text, to };
    },
    setContent: (next) => {
      if (view.isDestroyed) {
        return;
      }
      const tr = reconcileTextContent(view.state, next);
      if (!tr) {
        return;
      }
      view.dispatch(tr);
      if (!isViewFocused(view)) {
        closeMergeTagPicker(view.state, view.dispatch);
      }
      if (slashConfig) {
        closeSlashMenu(view.state, view.dispatch);
      }
    },
    setLabel: (next) => {
      if (next !== shownLabel) {
        shownLabel = next;
        view.setProps({ attributes: textBoxAttributes(next) });
      }
    },
    setLang: (next) => {
      if (next !== lang) {
        lang = next;
        // Reads the decorations again.
        view.updateState(view.state);
      }
    },
    setLink: (href) => run(commands.setLink(href)),
    setReadOnly: (next) => {
      if (next !== isReadOnly) {
        isReadOnly = next;
        view.setProps({ editable: () => !isReadOnly });
      }
    },
    // Not one of the view's attributes, which it would set back on its next
    // update, as nothing updates it when another Block is selected.
    setTabStop: (isTabStop) => {
      view.dom.tabIndex = isTabStop ? 0 : -1;
    },
    // A new view for each tag redraws them all, and changes nothing else.
    showMergeTags: () =>
      view.setProps({ nodeViews: { mergeTag: mergeTagView(mergeTags) } }),
    slashMenu: () => {
      const menu = slashMenuOf(view.state);
      if (!menu) {
        return;
      }
      return {
        ...menu,
        anchor: anchorAt(menu.from),
      };
    },
    startMergeTag: () => run(startMergeTag),
    toggleList: (type) => run(commands.toggleList(type)),
    toggleMark: (mark) => run(commands.toggleMark(mark)),
  };
};
