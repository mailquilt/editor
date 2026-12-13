import { createEmail, loadBlocksDocument } from "@mailquilt/core";
import type { ApplyResult, BlocksDocument, Command } from "@mailquilt/core";
import { editorOfLoaded } from "@mailquilt/core/internal";
import type { InternalEditor } from "@mailquilt/core/internal";

import { copyRowCommand } from "./editing-actions.js";
import { usableHostList } from "./host-list.js";

/** A Starter email as the Host app gives it, its `email` not yet checked. */
export interface StarterEmail {
  /** What the start screen calls it, such as "Product launch". */
  name: string;
  /** A line under its name, such as "Hero, two products, quote". */
  description?: string | undefined;
  /** The email, as `value` takes one, such as JSON the Shell exported. */
  email: unknown;
}

/** A Starter email the editor can offer, its email checked and migrated. */
export interface OfferedStarter {
  name: string;
  description?: string | undefined;
  email: BlocksDocument;
}

/**
 * Makes an empty email the Starter email, in one undo step: its settings, then
 * each of its Rows, with new IDs, as a pasted Row is added. Any refusal leaves
 * the email and its history untouched, and returns that refusal.
 */
export const startFrom = (
  editor: InternalEditor,
  starter: BlocksDocument
): ApplyResult => {
  const current = editor.getDocument().settings;
  const commands: Command[] = [
    {
      // Whole, so nothing of the empty email's settings stays.
      settings: {
        ...Object.fromEntries(Object.keys(current).map((key) => [key, null])),
        ...starter.settings,
      },
      type: "updateEmailSettings",
    },
    // Every Row has one, as a Row has 1 to 4 Columns.
    ...starter.rows.map((row, index) => copyRowCommand(row, index)),
  ];
  return editor.applyAll(commands);
};

/** Why picking the email would be refused, from an empty one, or nothing. */
const tryPick = (email: BlocksDocument) => {
  const loaded = loadBlocksDocument({ ...createEmail(), rows: [] });
  if (!loaded.ok) {
    return loaded.reason;
  }
  const result = startFrom(editorOfLoaded(loaded), email);
  return result.ok ? undefined : result.reason;
};

/**
 * The Host app's Starter emails the editor can offer, in its order: each with
 * a name, an email `loadDocument` accepts, as `value` checks one, and a pick
 * core takes. Each other one is left out, and said on the console, so it's
 * called once for each list the Host app gives.
 */
export const usableStarters = (given: readonly StarterEmail[] | undefined) =>
  usableHostList<StarterEmail, OfferedStarter>(given, {
    check: ({ description, email }, name) => {
      if (!(description === undefined || typeof description === "string")) {
        return { ok: false, reason: "its description isn't text" };
      }
      const loaded = loadBlocksDocument(email);
      if (!loaded.ok) {
        return { ok: false, reason: loaded.reason };
      }
      const pickReason = tryPick(loaded.document);
      if (pickReason !== undefined) {
        return { ok: false, reason: pickReason };
      }
      return {
        ok: true,
        value: {
          ...(description === undefined ? {} : { description }),
          email: loaded.document,
          name,
        },
      };
    },
    item: "a Starter email",
    property: "starterEmails",
  });
