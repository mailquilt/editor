// Headless ProseMirror helpers for custom editors targeting Format v7
// `RichTextDocument` / `RichTextHeadingDocument`, without registering
// `<mailquilt-editor>` or loading Lit.
import type { Command, EditorState } from "prosemirror-state";

import { createTextCommands } from "./text-commands.js";
import type { ListType, TextFormats, ToggleableMark } from "./text-commands.js";
import type { TextSchema } from "./text-schema.js";

export { mergeTagsFromText } from "./merge-tags.js";
export { LIST_FORMATTING } from "./text-commands.js";
export type { ListType, TextFormats, ToggleableMark } from "./text-commands.js";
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
