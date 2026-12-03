import type { Row } from "@mailquilt/core";
import { loadCopied } from "@mailquilt/core/internal";

import { usableHostList } from "./host-list.js";

/** A Saved Row as the Host app gives it, its `row` not yet checked. */
export interface SavedRow {
  /** What the editor calls it where Rows are added, such as "Footer". */
  name: string;
  /** The Row, with its Columns and Blocks, as an email's `rows` holds one. */
  row: unknown;
  /** The `version` of the email the Row is from, so an older one is migrated. */
  version: number;
}

/** A Saved Row the editor can offer, its Row checked and migrated. */
export interface OfferedSavedRow {
  name: string;
  row: Row;
}

/** What a paste would bring from the Row, or why it would be refused. */
const load = (row: unknown, version: unknown) => {
  let json: string;
  try {
    json = JSON.stringify({ row, version });
  } catch (error) {
    return { ok: false as const, reason: String(error) };
  }
  return loadCopied(json);
};

/**
 * The Host app's Saved Rows the editor can offer, in its order: each with a
 * name and a Row a paste would take, checked as any email from outside is and
 * migrated from its `version`. Each other one is left out, and said on the
 * console, so it's called once for each list the Host app gives.
 */
export const usableSavedRows = (given: readonly SavedRow[] | undefined) =>
  usableHostList<SavedRow, OfferedSavedRow>(given, {
    check: ({ row, version }, name) => {
      if (row === undefined) {
        return { ok: false, reason: "it has no row" };
      }
      const loaded = load(row, version);
      if (!loaded.ok) {
        return { ok: false, reason: loaded.reason };
      }
      return "row" in loaded
        ? { ok: true, value: { name, row: loaded.row } }
        : { ok: false, reason: "it has no row" };
    },
    item: "a Saved Row",
    property: "savedRows",
  });
