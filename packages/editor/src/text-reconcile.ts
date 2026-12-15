import type { RichTextDocument } from "@mailquilt/core";
import type { Node as ProseMirrorNode } from "prosemirror-model";
import { AllSelection, Selection, TextSelection } from "prosemirror-state";
import type { EditorState, Transaction } from "prosemirror-state";

import { atParagraphOffset, paragraphOffset } from "./text-commands.js";

/** Marks what external `setContent` shows, as on undo/remote sync, which isn't the user's to report. */
export const FROM_SET_CONTENT = "mailquilt:fromSetContent";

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
