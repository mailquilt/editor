import { NEW_EMAIL_WIDTH } from "./create-email.js";
import { createId, DOCUMENT_VERSION } from "./document.js";
import type { Block, EmailSettings, Row } from "./document.js";
import { loadBlocksDocument } from "./load-document.js";
import { isPlainObject } from "./value-schemas.js";

/**
 * What a copy of a Block or Row carries on the clipboard, as JSON, with the
 * format version (ADR 0018). A paste checks it as untrusted, as any email from
 * outside is.
 */
/** A single copied Block or Row carried on the clipboard. */
export type CopiedItem = { block: Block } | { row: Row };

/**
 * Why a paste is refused, for the editor to say in its own words: it isn't a
 * copy of one Block or Row, it's from a newer version of the format, or what
 * it holds isn't valid. `reason` says which part, in English, for developers.
 */
export type PasteRefusalCode = "notCopied" | "newerVersion" | "invalid";

/** Result returned by `parseClipboard()`. */
export type ParsedClipboardResult =
  | ({ ok: true } & CopiedItem)
  | { ok: false; code: PasteRefusalCode; reason: string };

const notCopied = (reason: string) => ({
  code: "notCopied" as const,
  ok: false as const,
  reason,
});

const NOT_COPIED = "Copied content holds one Block or one Row";

/**
 * Minimal valid settings for checking a copied Block or Row via
 * `loadBlocksDocument`, matching fields unchanged across versions 1–7.
 */
const CLIPBOARD_SETTINGS: Readonly<EmailSettings> = {
  backgroundColor: "#ffffff",
  fontFamily: "Arial, Helvetica, sans-serif",
  width: NEW_EMAIL_WIDTH,
};

/**
 * Serializes a single Block or Row into Mailquilt's versioned clipboard JSON
 * format, compatible with `<mailquilt-editor>` copy/paste.
 */
export const serializeClipboard = (item: CopiedItem): string =>
  JSON.stringify({ ...item, version: DOCUMENT_VERSION });

/**
 * Validates and migrates a Mailquilt clipboard JSON string produced by
 * `serializeClipboard()` or `<mailquilt-editor>`. Older format versions are
 * migrated forward; malformed payloads or newer format versions are refused
 * without throwing. The IDs are the copy's, so insertion Commands generate fresh ones.
 */
export const parseClipboard = (json: string): ParsedClipboardResult => {
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch {
    return notCopied("The copied content isn't JSON");
  }
  if (!isPlainObject(input)) {
    return notCopied(NOT_COPIED);
  }
  const { block, row, version, ...rest } = input as Record<string, unknown>;
  // A newer format may add keys of its own, so its version is looked at first.
  const newer =
    typeof version === "number" &&
    Number.isInteger(version) &&
    version > DOCUMENT_VERSION;
  if (
    !newer &&
    (Object.keys(rest).length > 0 ||
      (block === undefined) === (row === undefined))
  ) {
    return notCopied(NOT_COPIED);
  }
  // In an email of its own, which is checked and migrated as a whole.
  const holder =
    row === undefined
      ? {
          columns: [{ blocks: [block], id: createId(), props: {}, width: 100 }],
          id: createId(),
          props: {},
        }
      : row;
  const loaded = loadBlocksDocument({
    kind: "blocks",
    rows: [holder],
    settings: { ...CLIPBOARD_SETTINGS },
    version,
  });
  if (!loaded.ok) {
    return {
      code: newer ? "newerVersion" : "invalid",
      ok: false,
      // Named as what was copied, not the email it was checked in.
      reason:
        row === undefined
          ? loaded.reason.replaceAll("rows.0.columns.0.blocks.0", "block")
          : loaded.reason.replaceAll("rows.0", "row"),
    };
  }
  const [loadedRow] = loaded.document.rows as [Row];
  return row === undefined
    ? { block: loadedRow.columns[0]?.blocks[0] as Block, ok: true }
    : { ok: true, row: loadedRow };
};
