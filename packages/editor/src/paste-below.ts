import type { Editor } from "@mailquilt/core";

import { readPasted } from "./clipboard.js";
import type { Pasted } from "./clipboard.js";
import type { Text } from "./text.js";

/**
 * More's Paste below: what's on the clipboard, once the browser lets the
 * editor read it, pasted as Ctrl/⌘+V would paste it.
 */

interface PasteBelowHost {
  /** The editor of the email open now, which the host can replace. */
  editor: () => Editor | undefined;
  paste: (pasted: Pasted) => void;
  say: (words: string) => void;
  text: Text;
}

export const createPasteBelow =
  ({ editor: current, paste, say, text }: PasteBelowHost) =>
  async () => {
    // The email the paste is for, as the host can give another while the
    // browser asks the person.
    const editor = current();
    const data = new DataTransfer();
    try {
      const items = await navigator.clipboard.read();
      // What a paste event's data has: HTML and text, and image files.
      const formats = await Promise.all(
        items.flatMap((item) =>
          item.types.map(async (type) => {
            const blob = await item.getType(type);
            return {
              blob,
              text: type.startsWith("text/") ? await blob.text() : "",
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
      say(text("paste.notAllowed"));
      return;
    }
    if (current() !== editor) {
      return;
    }
    paste(readPasted(data));
  };
