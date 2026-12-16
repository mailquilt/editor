import { isHtmlDocument, isSameDocument, loadDocument } from "@mailquilt/core";
import type { EmailDocument, LoadResult } from "@mailquilt/core";

import type { NotOnDevice } from "./canvas.js";
import type { MailquiltStrings, StringId } from "./strings.js";
import type { Text } from "./text.js";

/** The Shell's own buttons in their canonical display order. */
export const SHELL_ACTIONS = [
  "export-html",
  "export-json",
  "import-json",
] as const;

/** The Shell's own buttons. */
export type ShellAction = (typeof SHELL_ACTIONS)[number];

/**
 * Parses the space-separated `actions` attribute into the Shell's canonical
 * action order, ignoring unknown names and hiding `import-json` in read-only mode.
 */
export const parseShellActions = (
  actions: string | null | undefined,
  readOnly = false
): readonly ShellAction[] => {
  const named =
    actions === null || actions === undefined
      ? undefined
      : new Set(actions.split(/\s+/u));
  return SHELL_ACTIONS.filter((action) => {
    if (action === "import-json" && readOnly) {
      return false;
    }
    return named ? named.has(action) : true;
  });
};

/** String ID for the storage-failure banner based on whether JSON export is shown. */
export const cantSaveStringId = (
  visibleActions: readonly ShellAction[]
): "shell.cantSave" | "shell.cantSaveNoExport" =>
  visibleActions.includes("export-json")
    ? "shell.cantSave"
    : "shell.cantSaveNoExport";

/**
 * Why an email couldn't be read: core's reason, in English for developers, or
 * one of the Shell's own texts.
 */
export type Unread =
  | { ok: false; reason: string }
  | { ok: false; reasonId: StringId };

/** The reason, in the Host app's words where it's the Shell's own. */
export const reasonOf = (unread: Unread, text: Text): string =>
  "reasonId" in unread ? text(unread.reasonId) : unread.reason;

/** Never throws, as what it reads may have been damaged or edited by hand. */
export const parseEmail = (json: string): LoadResult | Unread => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reasonId: "shell.notJson" };
  }
  return loadDocument(parsed);
};

/** Reads and parses an imported JSON file, returning `shell.cantRead` on read failure. */
export const readImportedEmail = async (
  readText: () => Promise<string>
): Promise<LoadResult | Unread> => {
  try {
    return parseEmail(await readText());
  } catch {
    return { ok: false, reasonId: "shell.cantRead" };
  }
};

export const isDocumentEmpty = (doc: EmailDocument | undefined): boolean => {
  if (!doc) {
    return true;
  }
  return isHtmlDocument(doc)
    ? doc.html.trim().length === 0
    : doc.rows.length === 0;
};

export const emptyEmailText = (
  strings: MailquiltStrings | undefined,
  text: Text
): string => {
  if (typeof strings?.["shell.emptyEmail"] === "string") {
    return text("shell.emptyEmail");
  }
  if (typeof strings?.["topBar.emptyEmail"] === "string") {
    return text("topBar.emptyEmail");
  }
  return text("shell.emptyEmail");
};

export const LONG_NOTICE_CHARS = 140;

export interface ParsedNotice {
  readonly items: readonly string[];
  readonly lead: string;
  readonly long: boolean;
}

export const parseNotice = (fullText: string): ParsedNotice => {
  const colonAt = fullText.indexOf(": ");
  const wideColonAt = fullText.indexOf("：");
  const splitAt =
    colonAt !== -1 && (wideColonAt === -1 || colonAt < wideColonAt)
      ? colonAt
      : wideColonAt;
  if (splitAt !== -1) {
    const lead = fullText.slice(0, splitAt).trim();
    const rest = fullText
      .slice(splitAt + (fullText[splitAt] === "：" ? 1 : 2))
      .trim();
    const items = rest
      .split("; ")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (items.length > 1) {
      return { items, lead, long: true };
    }
  }
  return {
    items: [],
    lead: fullText,
    long: fullText.length > LONG_NOTICE_CHARS,
  };
};

/** Minimal `Storage` surface used by the Shell so storage logic can be tested without a DOM. */
export interface ShellStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

/**
 * Where the person's choice of how to show what isn't on a device is kept,
 * only while the Shell has a `save-key`, as without one it stores nothing.
 */
export const NOT_ON_DEVICE_KEY = "mailquilt:not-on-device";

export const NOT_ON_DEVICE = ["fold", "fade", "hide"] as const;

/** Whether the Shell may read/write `mailquilt:not-on-device` without colliding with `save-key`. */
export const canStoreNotOnDevice = (
  saveKey: string | null | undefined
): boolean => Boolean(saveKey && saveKey !== NOT_ON_DEVICE_KEY);

/** The person's choice, kept in storage, or none where it can't be read or shouldn't be used. */
export const readNotOnDevice = (
  storage: ShellStorage | undefined,
  saveKey: string | null | undefined
): NotOnDevice | undefined => {
  if (!(storage && canStoreNotOnDevice(saveKey))) {
    return undefined;
  }
  try {
    const kept = storage.getItem(NOT_ON_DEVICE_KEY);
    return NOT_ON_DEVICE.find((choice) => choice === kept);
  } catch {
    return undefined;
  }
};

/** Saves the person's choice unless `save-key` is absent or collides with `NOT_ON_DEVICE_KEY`. */
export const writeNotOnDevice = (
  storage: ShellStorage | undefined,
  saveKey: string | null | undefined,
  choice: NotOnDevice
): boolean => {
  if (!(storage && canStoreNotOnDevice(saveKey))) {
    return false;
  }
  try {
    storage.setItem(NOT_ON_DEVICE_KEY, choice);
    return true;
  } catch {
    return false;
  }
};

/**
 * Keeps a saved email that couldn't be opened where nothing saves, as it may
 * only be from a newer version: under `<key>:unopened`, or `:unopened:2` and
 * on if those keep others. The same one opened again isn't kept twice. Throws
 * if storage can't keep it.
 */
export const keepUnopened = (
  storage: ShellStorage,
  key: string,
  text: string
): string | undefined => {
  let name = `${key}:unopened`;
  let kept = storage.getItem(name);
  for (let count = 2; kept !== null && kept !== text; count += 1) {
    name = `${key}:unopened:${count}`;
    kept = storage.getItem(name);
  }
  if (kept === null) {
    storage.setItem(name, text);
    return name;
  }
  return undefined;
};

export type ReadSavedEmailResult =
  | { readonly kind: "empty" }
  | { readonly kind: "loaded"; readonly document: EmailDocument }
  | {
      readonly backupFailed: boolean;
      readonly kind: "unreadable";
      readonly unread: Unread;
    }
  | { readonly kind: "storage-error" };

/** Reads a saved email under `key`, backing up unreadable text into `:unopened*`. */
export const readSavedEmail = (
  storage: ShellStorage | undefined,
  key: string
): ReadSavedEmailResult => {
  if (!storage) {
    return { kind: "storage-error" };
  }
  let saved: string | null;
  try {
    saved = storage.getItem(key);
  } catch {
    return { kind: "storage-error" };
  }
  if (saved === null) {
    return { kind: "empty" };
  }
  const loaded = parseEmail(saved);
  if (!loaded.ok) {
    let backupFailed = false;
    try {
      keepUnopened(storage, key, saved);
    } catch {
      backupFailed = true;
    }
    return { backupFailed, kind: "unreadable", unread: loaded };
  }
  return { document: loaded.document, kind: "loaded" };
};

/** What the host's next `value` does to the open email, once the Shell starts. */
export type Opened =
  /**
   * A saved email opened instead of the host's `value`, or of its first one
   * if it hasn't set one yet, or the person imported one instead of that
   * first one. That first one, or a copy of it, doesn't open.
   */
  | "saved"
  /**
   * With `save-key` and no saved email that opens, the host's first `value`
   * opened, when it was set. A copy of it doesn't open, so the person's work
   * stays.
   */
  | "first"
  /**
   * Every `value` the host sets opens, as on `<mailquilt-editor>`: without
   * `save-key` at the first update, or once the host has set a different email.
   */
  | "open";

/**
 * Only `#hostSets()`, `#openSaved()` and an import change it. `value` is the
 * host's latest `value`, and `key` is the `save-key` the Shell last read, to
 * tell when it changes.
 */
export type Opening =
  /** Before the first update. */
  | { readonly state: "waiting"; readonly value: unknown }
  | {
      readonly key: string | null | undefined;
      readonly state: Opened;
      readonly value: unknown;
    };

export const INITIAL_OPENING: Opening = { state: "waiting", value: undefined };

/** Persistence and refusal status flags tracked by the Shell. */
export interface SaveStatusState {
  readonly cantSave: boolean;
  readonly saved: boolean;
  readonly savedBeforeRefusal: boolean;
  readonly uncopiedKey: string | undefined;
  readonly unsaved: boolean;
}

export const INITIAL_SAVE_STATUS: SaveStatusState = {
  cantSave: false,
  saved: false,
  savedBeforeRefusal: false,
  uncopiedKey: undefined,
  unsaved: false,
};

export type SaveStatusBadge = "not-saved" | "saved" | undefined;

/** Which save badge to render for the current status and `save-key`. */
export const saveStatusBadge = (
  status: SaveStatusState,
  saveKey: string | null | undefined
): SaveStatusBadge => {
  if (!saveKey) {
    return undefined;
  }
  if (status.cantSave || status.unsaved) {
    return "not-saved";
  }
  return status.saved ? "saved" : undefined;
};

/** Updates save status when the inner editor refuses a host `value`. */
export const markRefused = (status: SaveStatusState): SaveStatusState => ({
  ...status,
  saved: false,
  savedBeforeRefusal: status.savedBeforeRefusal || status.saved,
});

export type HostValuePlan =
  | { readonly apply: false; readonly opening: Opening }
  | {
      readonly apply: true;
      readonly bumpGeneration: boolean;
      readonly opening: Opening;
    };

/** Plans how assigning `shell.value = value` updates `Opening` and whether it forwards to the editor. */
export const planHostValue = (
  opening: Opening,
  value: unknown,
  currentEditorValue: EmailDocument | undefined
): HostValuePlan => {
  if (opening.state === "waiting") {
    return { apply: false, opening: { state: "waiting", value } };
  }
  const isFirst = opening.value === undefined || opening.value === null;
  if (opening.state === "saved" && isFirst) {
    // The host's first email, or nothing yet, which the saved one stands in for.
    return { apply: false, opening: { ...opening, value } };
  }
  // With no email open, such as when the editor refused the first one, there's
  // nothing to keep, so a copy goes to the editor and is refused again.
  if (
    opening.state !== "open" &&
    currentEditorValue !== undefined &&
    isSameDocument(value, opening.value)
  ) {
    return { apply: false, opening };
  }
  // A first email set late opens, and a copy of it then doesn't.
  const state: Opened = opening.state === "first" && isFirst ? "first" : "open";
  return {
    apply: true,
    bumpGeneration: !isSameDocument(value, currentEditorValue),
    opening: { key: opening.key, state, value },
  };
};

/** Reconciles save status after forwarding a host `value` to `<mailquilt-editor>`. */
export const reconcileSaveStatusAfterHostValue = (
  status: SaveStatusState,
  outcome: {
    readonly editorValue: EmailDocument | undefined;
    readonly previousEditorValue: EmailDocument | undefined;
    readonly refused: boolean;
    readonly saveKey: string | null | undefined;
  }
): SaveStatusState => {
  if (outcome.refused) {
    return markRefused(status);
  }
  let { saved } = status;
  if (!isSameDocument(outcome.editorValue, outcome.previousEditorValue)) {
    saved = false;
  } else if (status.savedBeforeRefusal && Boolean(outcome.saveKey)) {
    saved = true;
  }
  return {
    ...status,
    saved,
    savedBeforeRefusal: false,
    unsaved: false,
  };
};

export type OpenSavedOutcome =
  | { readonly changed: false }
  | {
      readonly changed: true;
      readonly editorValue:
        | { readonly set: false }
        | { readonly set: true; readonly value: unknown };
      readonly notOnDevice: NotOnDevice | undefined;
      readonly opening: Opening;
      readonly savedUnread: Unread | undefined;
      readonly status: SaveStatusState;
    };

/**
 * Transitions the Shell's opening and save state on initial open or when
 * `save-key` changes. Never touches storage when `saveKey` is unset.
 */
export const openSavedForKey = (params: {
  readonly getStorage: () => ShellStorage | undefined;
  readonly hasRefused: boolean;
  readonly opening: Opening;
  readonly saveKey: string | null | undefined;
  readonly status: SaveStatusState;
}): OpenSavedOutcome => {
  const { getStorage, hasRefused, opening, saveKey, status } = params;
  // Also a key set after `exportHtml()` or `value` started the Shell early.
  if (opening.state !== "waiting" && saveKey === opening.key) {
    return { changed: false };
  }
  const storage = saveKey ? getStorage() : undefined;
  const notOnDevice = canStoreNotOnDevice(saveKey)
    ? readNotOnDevice(storage, saveKey)
    : undefined;
  const hadUnsaved = status.unsaved;
  const read: ReadSavedEmailResult = saveKey
    ? readSavedEmail(storage, saveKey)
    : { kind: "empty" };

  let cantSave = false;
  let uncopiedKey: string | undefined;
  let savedUnread: Unread | undefined;
  let savedDoc: EmailDocument | undefined;

  if (read.kind === "loaded") {
    savedDoc = read.document;
  } else if (read.kind === "storage-error") {
    cantSave = true;
  } else if (read.kind === "unreadable") {
    savedUnread = read.unread;
    if (read.backupFailed && saveKey) {
      uncopiedKey = saveKey;
      cantSave = true;
    }
  }

  if (savedDoc) {
    return {
      changed: true,
      editorValue: { set: true, value: savedDoc },
      notOnDevice,
      opening: { key: saveKey, state: "saved", value: opening.value },
      savedUnread,
      status: {
        cantSave,
        saved: true,
        savedBeforeRefusal: false,
        uncopiedKey,
        unsaved: false,
      },
    };
  }

  if (opening.state === "waiting") {
    return {
      changed: true,
      editorValue: { set: true, value: opening.value },
      notOnDevice,
      opening: {
        key: saveKey,
        state: saveKey ? "first" : "open",
        value: opening.value,
      },
      savedUnread,
      status: {
        cantSave,
        saved: false,
        savedBeforeRefusal: false,
        uncopiedKey,
        unsaved: false,
      },
    };
  }

  // Another key keeps another email. With none saved there, the current
  // email stays, and is saved under it from its next change.
  return {
    changed: true,
    editorValue: { set: false },
    notOnDevice,
    opening: { ...opening, key: saveKey },
    savedUnread,
    status: {
      cantSave,
      saved: false,
      savedBeforeRefusal: false,
      uncopiedKey,
      unsaved: hadUnsaved && hasRefused,
    },
  };
};

export interface PersistEmailResult {
  readonly status: SaveStatusState;
  readonly statusChanged: boolean;
}

/** Saves an edited email under `saveKey` unless that key holds an uncopied damaged email. */
export const persistEmail = (
  status: SaveStatusState,
  saveKey: string | null | undefined,
  email: EmailDocument,
  getStorage: () => ShellStorage | undefined
): PersistEmailResult => {
  if (saveKey) {
    let cantSave = saveKey === status.uncopiedKey;
    if (!cantSave) {
      const storage = getStorage();
      if (storage) {
        try {
          storage.setItem(saveKey, JSON.stringify(email));
        } catch {
          cantSave = true;
        }
      } else {
        cantSave = true;
      }
    }
    const statusChanged =
      cantSave !== status.cantSave ||
      cantSave === status.saved ||
      status.unsaved;
    return {
      status: {
        ...status,
        cantSave,
        saved: !cantSave,
        savedBeforeRefusal: false,
        unsaved: false,
      },
      statusChanged,
    };
  }
  return {
    status: {
      ...status,
      savedBeforeRefusal: false,
      unsaved: false,
    },
    statusChanged: status.unsaved,
  };
};

/** Updates save status when an edit's `mq-change` was withheld after a host refusal. */
export const markSuppressedChange = (
  status: SaveStatusState,
  saveKey: string | null | undefined
): PersistEmailResult => {
  const unsaved = Boolean(saveKey);
  const statusChanged = status.saved || status.unsaved !== unsaved;
  return {
    status: {
      ...status,
      saved: false,
      savedBeforeRefusal: false,
      unsaved,
    },
    statusChanged,
  };
};

/** Whether an imported document should replace the open editor value (or clear a refusal). */
export const shouldApplyImportedDocument = (
  imported: EmailDocument,
  currentEditorValue: EmailDocument | undefined,
  hasRefused: boolean
): boolean => hasRefused || !isSameDocument(imported, currentEditorValue);

/** Transitions `Opening` after a JSON import succeeds so a late host first-value won't overwrite it. */
export const openingAfterImport = (opening: Opening): Opening =>
  opening.state === "first" ? { ...opening, state: "saved" } : opening;

/** Guards an in-flight HTML export against document replacement or disconnect. */
export const isAsyncExportCurrent = (
  requestGeneration: number,
  currentGeneration: number,
  isConnected: boolean
): boolean => isConnected && requestGeneration === currentGeneration;

/** Guards an in-flight JSON import against newer imports, edits, value/key changes, or disconnect. */
export const isAsyncImportCurrent = (
  request: {
    readonly generation: number;
    readonly saveKey: string | null | undefined;
  },
  current: {
    readonly generation: number;
    readonly isConnected: boolean;
    readonly saveKey: string | null | undefined;
  }
): boolean =>
  current.isConnected &&
  request.generation === current.generation &&
  request.saveKey === current.saveKey;
