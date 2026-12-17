// Tab-scoped sessionStorage handoff into /playground.
// Keeps user emails strictly inside the browser (never in URLs or logs) and
// validates through @mailquilt/core before the Playground opens the document.
import { loadBlocksDocument } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";

export const PLAYGROUND_HANDOFF_KEY = "mailquilt:playground:handoff";

const defaultStorage = (): Storage | undefined => {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
};

/** Stores a validated Format v7 document for the next `/playground` load. */
export const stagePlaygroundDocument = (
  document: BlocksDocument,
  storage: Pick<Storage, "setItem"> | undefined = defaultStorage()
): boolean => {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(PLAYGROUND_HANDOFF_KEY, JSON.stringify(document));
    return true;
  } catch {
    return false;
  }
};

/** Clears any pending `/playground` handoff entry. */
export const clearPlaygroundDocument = (
  storage: Pick<Storage, "removeItem"> | undefined = defaultStorage()
): void => {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(PLAYGROUND_HANDOFF_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
};

/**
 * Reads any pending document staged for `/playground` without clearing valid
 * entries (React StrictMode safe). Corrupt or invalid entries are cleared
 * immediately so they do not linger in sessionStorage.
 */
export const peekPlaygroundDocument = (
  storage:
    | (Pick<Storage, "getItem"> & Partial<Pick<Storage, "removeItem">>)
    | undefined = defaultStorage()
): BlocksDocument | undefined => {
  if (!storage) {
    return undefined;
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(PLAYGROUND_HANDOFF_KEY);
  } catch {
    return undefined;
  }
  if (!raw) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const loaded = loadBlocksDocument(parsed);
    if (loaded.ok) {
      return loaded.document;
    }
  } catch {
    // Fall through and clear corrupt data.
  }
  try {
    storage.removeItem?.(PLAYGROUND_HANDOFF_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
  return undefined;
};
