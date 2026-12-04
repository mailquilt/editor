import type { Editor } from "@mailquilt/core";

import { readPasted } from "./clipboard.js";
import type { Pasted } from "./clipboard.js";
import type { Text } from "./text.js";

/**
 * More's Paste below: what's on the clipboard, once the browser lets the
 * editor read it, pasted as Ctrl/⌘+V would paste it.
 */

export type PasteTarget =
  | { kind: "block"; id: string }
  | { kind: "row"; id: string }
  | { kind: "end" };

interface PasteBelowHost {
  /** Whether the editor is in a mode where a paste below is still valid. */
  active?: () => boolean;
  /** The editor of the email open now, which the host can replace. */
  editor: () => Editor | undefined;
  onNotAllowed?: () => void;
  paste: (pasted: Pasted, target: PasteTarget, fromKeyboard: boolean) => void;
  say: (words: string) => void;
  /** Where the paste was requested from before async clipboard reading. */
  target: () => PasteTarget | undefined;
  text: Text;
}

const isSupportedType = (type: string) =>
  type.startsWith("image/") || type === "text/html" || type === "text/plain";

export const createPasteBelow = ({
  active = () => true,
  editor: current,
  onNotAllowed,
  paste,
  say,
  target: targetOf,
  text,
}: PasteBelowHost) => {
  let pendingEditor: Editor | undefined;

  return async (fromKeyboard = true) => {
    // The email and place the paste is for, as either can change while the
    // browser asks the person for clipboard access.
    const editor = current();
    const target = targetOf();
    if (!editor || !target || pendingEditor === editor) {
      return;
    }
    pendingEditor = editor;
    try {
      const data = new DataTransfer();
      try {
        const items = await navigator.clipboard.read();
        // What a paste event's data has: HTML and text, and image files.
        const formats = await Promise.all(
          items.flatMap((item) =>
            item.types.filter(isSupportedType).map(async (type) => {
              const blob = await item.getType(type);
              return {
                blob,
                text:
                  type === "text/html" || type === "text/plain"
                    ? await blob.text()
                    : "",
                type,
              };
            })
          )
        );
        for (const { blob, text: typed, type } of formats) {
          if (type.startsWith("image/")) {
            data.items.add(new File([blob], "pasted", { type }));
          } else if (type === "text/html" || type === "text/plain") {
            data.setData(type, typed);
          }
        }
      } catch {
        if (current() !== editor || !active()) {
          return;
        }
        say(text("paste.notAllowed"));
        onNotAllowed?.();
        return;
      }
      if (current() !== editor || !active()) {
        return;
      }
      paste(readPasted(data), target, fromKeyboard);
    } finally {
      if (pendingEditor === editor) {
        pendingEditor = undefined;
      }
    }
  };
};
