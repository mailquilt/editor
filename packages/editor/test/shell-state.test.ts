import { createEmail, createHtmlEmail, richText } from "@mailquilt/core";
import type { BlocksDocument, EmailDocument } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  canStoreNotOnDevice,
  cantSaveStringId,
  emptyEmailText,
  INITIAL_OPENING,
  INITIAL_SAVE_STATUS,
  isAsyncExportCurrent,
  isAsyncImportCurrent,
  isDocumentEmpty,
  keepUnopened,
  LONG_NOTICE_CHARS,
  markRefused,
  markSuppressedChange,
  NOT_ON_DEVICE_KEY,
  openingAfterImport,
  openSavedForKey,
  parseEmail,
  parseNotice,
  parseShellActions,
  persistEmail,
  planHostValue,
  readImportedEmail,
  readNotOnDevice,
  readSavedEmail,
  reasonOf,
  reconcileSaveStatusAfterHostValue,
  saveStatusBadge,
  shouldApplyImportedDocument,
  writeNotOnDevice,
} from "../src/shell-state.js";
import type {
  OpenSavedOutcome,
  ShellStorage,
  Unread,
} from "../src/shell-state.js";
import { STRINGS } from "../src/strings.js";
import type { MailquiltStrings } from "../src/strings.js";
import { createText } from "../src/text.js";

const emailWithText = (text: string): BlocksDocument => ({
  ...createEmail(),
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "b1",
              props: { content: richText(text) },
              type: "text",
            },
          ],
          id: "c1",
          props: {},
          width: 100,
        },
      ],
      id: "r1",
      props: {},
    },
  ],
});

const emptyBlocksEmail = (): BlocksDocument => ({
  ...createEmail(),
  rows: [],
});

const createFakeStorage = (
  initial: Record<string, string> = {},
  options: {
    onGet?: (key: string) => void;
    onSet?: (key: string, value: string) => void;
  } = {}
) => {
  const data = new Map<string, string>(Object.entries(initial));
  const ops: string[] = [];
  const storage: ShellStorage = {
    getItem(key) {
      ops.push(`get:${key}`);
      options.onGet?.(key);
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      ops.push(`set:${key}`);
      options.onSet?.(key, value);
      data.set(key, value);
    },
  };
  return { data, ops, storage };
};

const defaultText = createText(() => ({}));
const unavailable: { storage?: ShellStorage } = {};
const noStorage = (): ShellStorage | undefined => unavailable.storage;

const expectChanged = (
  outcome: OpenSavedOutcome
): Extract<OpenSavedOutcome, { readonly changed: true }> => {
  if (!outcome.changed) {
    throw new Error("Expected openSavedForKey to produce a changed outcome");
  }
  return outcome;
};

const expectUnread = (result: ReturnType<typeof parseEmail>): Unread => {
  if (result.ok) {
    throw new Error("Expected parseEmail to fail");
  }
  return result;
};

describe(parseShellActions, () => {
  it("returns all actions in canonical order when unset or null", () => {
    expect(parseShellActions(undefined)).toStrictEqual([
      "export-html",
      "export-json",
      "import-json",
    ]);
    expect(parseShellActions(null)).toStrictEqual([
      "export-html",
      "export-json",
      "import-json",
    ]);
  });

  it("preserves canonical Shell order, deduplicates, and ignores unknown names", () => {
    expect(
      parseShellActions(
        "export-json import-json export-html export-json unknown-action"
      )
    ).toStrictEqual(["export-html", "export-json", "import-json"]);
    expect(
      parseShellActions("export-json\tsend-test\nexport-html")
    ).toStrictEqual(["export-html", "export-json"]);
  });

  it("hides all actions for empty or whitespace-only values", () => {
    expect(parseShellActions("")).toStrictEqual([]);
    expect(parseShellActions("   \t\n  ")).toStrictEqual([]);
  });

  it("always omits import-json when readOnly is true", () => {
    expect(parseShellActions(undefined, true)).toStrictEqual([
      "export-html",
      "export-json",
    ]);
    expect(parseShellActions("import-json export-json", true)).toStrictEqual([
      "export-json",
    ]);
    expect(parseShellActions("import-json", true)).toStrictEqual([]);
  });
});

describe(cantSaveStringId, () => {
  it("selects the export-prompt string only when export-json is visible", () => {
    expect(cantSaveStringId(["export-json"])).toBe("shell.cantSave");
    expect(cantSaveStringId(["export-html", "import-json"])).toBe(
      "shell.cantSaveNoExport"
    );
    expect(cantSaveStringId([])).toBe("shell.cantSaveNoExport");
  });
});

describe("parsing emails, notices, and empty-email text", () => {
  it("parses valid blocks and HTML documents", () => {
    const blocks = emailWithText("Hello");
    expect(parseEmail(JSON.stringify(blocks))).toStrictEqual({
      document: blocks,
      ok: true,
    });

    const htmlDoc = createHtmlEmail({ html: "<p>Hello</p>" });
    expect(parseEmail(JSON.stringify(htmlDoc))).toStrictEqual({
      document: htmlDoc,
      ok: true,
    });
  });

  it("refuses invalid JSON, newer schema versions, and unsafe javascript: links", () => {
    const blocks = emailWithText("Hello");
    const badJson = expectUnread(parseEmail("{not json"));
    expect(badJson).toStrictEqual({ ok: false, reasonId: "shell.notJson" });
    expect(reasonOf(badJson, defaultText)).toBe(STRINGS["shell.notJson"]);

    const newer = expectUnread(
      parseEmail(JSON.stringify({ ...blocks, version: 999 }))
    );
    expect(reasonOf(newer, defaultText)).toContain("newer");

    const xssDoc = {
      ...blocks,
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "b1",
                  props: {
                    content: {
                      content: [
                        {
                          content: [
                            {
                              marks: [
                                {
                                  // oxlint-disable-next-line eslint/no-script-url -- Verifying core link refusal.
                                  attrs: { href: "javascript:alert(1)" },
                                  type: "link",
                                },
                              ],
                              text: "Click",
                              type: "text",
                            },
                          ],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                  },
                  type: "text",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
    };
    const refusedXss = expectUnread(parseEmail(JSON.stringify(xssDoc)));
    expect(reasonOf(refusedXss, defaultText)).toContain(
      "A link must start with http:"
    );
  });

  it("maps rejected file reads to shell.cantRead and resolves valid JSON", async () => {
    const unread = expectUnread(
      await readImportedEmail(() =>
        Promise.reject(new Error("NotReadableError"))
      )
    );
    expect(unread).toStrictEqual({ ok: false, reasonId: "shell.cantRead" });
    expect(reasonOf(unread, defaultText)).toBe(STRINGS["shell.cantRead"]);

    const ok = await readImportedEmail(() =>
      Promise.resolve(JSON.stringify(emailWithText("Read")))
    );
    expect(ok.ok).toBe(true);
  });

  it("detects empty undefined, blocks, and HTML documents", () => {
    expect(isDocumentEmpty(undefined)).toBe(true);
    expect(isDocumentEmpty(emptyBlocksEmail())).toBe(true);
    expect(isDocumentEmpty(emailWithText("Hello"))).toBe(false);
    expect(isDocumentEmpty(createHtmlEmail({ html: "   \n\t  " }))).toBe(true);
    expect(isDocumentEmpty(createHtmlEmail({ html: "<p>Hi</p>" }))).toBe(false);
  });

  it("resolves emptyEmailText with shell.emptyEmail taking precedence over topBar.emptyEmail", () => {
    expect(emptyEmailText(undefined, defaultText)).toBe(
      STRINGS["shell.emptyEmail"]
    );

    const topBarOnly: MailquiltStrings = {
      "topBar.emptyEmail": "Fill the email first",
    };
    expect(
      emptyEmailText(
        topBarOnly,
        createText(() => topBarOnly)
      )
    ).toBe("Fill the email first");

    const both: MailquiltStrings = {
      "shell.emptyEmail": "Shell custom empty",
      "topBar.emptyEmail": "Fill the email first",
    };
    expect(
      emptyEmailText(
        both,
        createText(() => both)
      )
    ).toBe("Shell custom empty");
  });

  it("parses short, long, ASCII-colon, and full-width-colon notices", () => {
    expect(parseNotice("Not valid JSON")).toStrictEqual({
      items: [],
      lead: "Not valid JSON",
      long: false,
    });

    const longPlain = "a".repeat(LONG_NOTICE_CHARS + 1);
    expect(parseNotice(longPlain)).toStrictEqual({
      items: [],
      lead: longPlain,
      long: true,
    });

    expect(
      parseNotice("This email couldn't be opened: bad col; bad block; bad row")
    ).toStrictEqual({
      items: ["bad col", "bad block", "bad row"],
      lead: "This email couldn't be opened",
      long: true,
    });

    expect(parseNotice("開けませんでした：項目1; 項目2")).toStrictEqual({
      items: ["項目1", "項目2"],
      lead: "開けませんでした",
      long: true,
    });

    // Single item after colon stays a plain notice rather than a list.
    expect(parseNotice("Lead: single reason")).toStrictEqual({
      items: [],
      lead: "Lead: single reason",
      long: false,
    });
  });
});

describe("storage helpers", () => {
  it("backs up damaged emails under :unopened, avoids collisions with :2/:3, and deduplicates", () => {
    const { data, storage } = createFakeStorage({
      "k:unopened": "{first",
    });

    expect(keepUnopened(storage, "k", "{second")).toBe("k:unopened:2");
    expect(keepUnopened(storage, "k", "{second")).toBeUndefined();
    expect(keepUnopened(storage, "k", "{third")).toBe("k:unopened:3");
    expect(Object.fromEntries(data)).toStrictEqual({
      "k:unopened": "{first",
      "k:unopened:2": "{second",
      "k:unopened:3": "{third",
    });
  });

  it("reads empty, valid, and blocked storage entries", () => {
    const valid = emailWithText("Saved");
    const { storage: emptyStorage } = createFakeStorage();
    expect(readSavedEmail(emptyStorage, "missing")).toStrictEqual({
      kind: "empty",
    });

    const { storage: validStorage } = createFakeStorage({
      "k:ok": JSON.stringify(valid),
    });
    expect(readSavedEmail(validStorage, "k:ok")).toStrictEqual({
      document: valid,
      kind: "loaded",
    });

    expect(readSavedEmail(undefined, "k:ok")).toStrictEqual({
      kind: "storage-error",
    });
    const { storage: throwingGet } = createFakeStorage(
      {},
      {
        onGet() {
          throw new Error("SecurityError");
        },
      }
    );
    expect(readSavedEmail(throwingGet, "k:ok")).toStrictEqual({
      kind: "storage-error",
    });
  });

  it("classifies unreadable saved emails with backup success vs QuotaExceededError", () => {
    const { data: damagedData, storage: damagedStorage } = createFakeStorage({
      "k:bad": "{bad",
    });
    expect(readSavedEmail(damagedStorage, "k:bad")).toStrictEqual({
      backupFailed: false,
      kind: "unreadable",
      unread: { ok: false, reasonId: "shell.notJson" },
    });
    expect(damagedData.get("k:bad:unopened")).toBe("{bad");

    const { storage: fullBackup } = createFakeStorage(
      { "k:bad": "{bad" },
      {
        onSet(name) {
          if (name === "k:bad:unopened") {
            throw new Error("QuotaExceededError");
          }
        },
      }
    );
    expect(readSavedEmail(fullBackup, "k:bad")).toStrictEqual({
      backupFailed: true,
      kind: "unreadable",
      unread: { ok: false, reasonId: "shell.notJson" },
    });
  });

  it("never reads or writes not-on-device without a save-key or on key collision", () => {
    const savedEmail = JSON.stringify(emailWithText("Kept"));
    const { data, ops, storage } = createFakeStorage({
      [NOT_ON_DEVICE_KEY]: savedEmail,
    });

    expect([
      canStoreNotOnDevice(undefined),
      canStoreNotOnDevice(""),
      canStoreNotOnDevice(NOT_ON_DEVICE_KEY),
      canStoreNotOnDevice("test:email"),
    ]).toStrictEqual([false, false, false, true]);
    expect([
      readNotOnDevice(storage, undefined),
      writeNotOnDevice(storage, undefined, "hide"),
      readNotOnDevice(storage, NOT_ON_DEVICE_KEY),
      writeNotOnDevice(storage, NOT_ON_DEVICE_KEY, "hide"),
    ]).toStrictEqual([undefined, false, undefined, false]);
    expect(ops).toStrictEqual([]);
    expect(data.get(NOT_ON_DEVICE_KEY)).toBe(savedEmail);
  });

  it("reads valid not-on-device values, ignores unknown values, and degrades on storage errors", () => {
    const { storage: normalStorage } = createFakeStorage({
      [NOT_ON_DEVICE_KEY]: "bogus",
    });
    expect(readNotOnDevice(normalStorage, "test:email")).toBeUndefined();
    expect(writeNotOnDevice(normalStorage, "test:email", "fade")).toBe(true);
    expect(readNotOnDevice(normalStorage, "test:email")).toBe("fade");

    const { storage: broken } = createFakeStorage(
      {},
      {
        onGet() {
          throw new Error("Blocked");
        },
        onSet() {
          throw new Error("Full");
        },
      }
    );
    expect(readNotOnDevice(broken, "test:email")).toBeUndefined();
    expect(writeNotOnDevice(broken, "test:email", "hide")).toBe(false);
  });
});

describe("opening and save-key state machine", () => {
  it("never touches storage without a save-key and applies every host value", () => {
    let storageReads = 0;
    const getStorage = () => {
      storageReads += 1;
      return createFakeStorage().storage;
    };
    const first = emailWithText("First");
    const second = emailWithText("Second");

    const queued = planHostValue(INITIAL_OPENING, first, undefined);
    const opened = expectChanged(
      openSavedForKey({
        getStorage,
        hasRefused: false,
        opening: queued.opening,
        saveKey: undefined,
        status: INITIAL_SAVE_STATUS,
      })
    );
    expect(opened.opening).toStrictEqual({
      key: undefined,
      state: "open",
      value: first,
    });
    expect(opened.editorValue).toStrictEqual({ set: true, value: first });

    const kept = persistEmail(opened.status, undefined, second, getStorage);
    expect(kept.statusChanged).toBe(false);
    expect(storageReads).toBe(0);

    expect(planHostValue(opened.opening, second, first)).toStrictEqual({
      apply: true,
      bumpGeneration: true,
      opening: { key: undefined, state: "open", value: second },
    });
  });

  it("ignores clones of the first host email on first visit, but opens different emails and retries refused ones", () => {
    const first = emailWithText("Hello");
    const typed = emailWithText("Typed Hello");
    const other = emailWithText("Other");
    const { data, storage } = createFakeStorage();

    const waiting = planHostValue(INITIAL_OPENING, first, undefined).opening;
    const opened = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: waiting,
        saveKey: "test:first",
        status: INITIAL_SAVE_STATUS,
      })
    );
    expect(opened.opening).toStrictEqual({
      key: "test:first",
      state: "first",
      value: first,
    });

    const saved = persistEmail(
      opened.status,
      "test:first",
      typed,
      () => storage
    );
    expect(data.get("test:first")).toContain("Typed Hello");
    expect(
      planHostValue(opened.opening, structuredClone(first), typed).apply
    ).toBe(false);

    // Different email opens and clears Saved; refused first email (editor undefined) retries.
    expect({
      differentPlan: planHostValue(opened.opening, other, typed),
      retryRefused: planHostValue(
        opened.opening,
        structuredClone(first),
        undefined
      ).apply,
    }).toStrictEqual({
      differentPlan: {
        apply: true,
        bumpGeneration: true,
        opening: { key: "test:first", state: "open", value: other },
      },
      retryRefused: true,
    });
    expect(
      reconcileSaveStatusAfterHostValue(saved.status, {
        editorValue: other,
        previousEditorValue: typed,
        refused: false,
        saveKey: "test:first",
      }).saved
    ).toBe(false);
  });

  it("handles late host values and early imports on first visit", () => {
    const first = emailWithText("Hello");
    const typed = emailWithText("Typed Hello");
    const { storage } = createFakeStorage();

    const lateOpen = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: INITIAL_OPENING,
        saveKey: "test:late",
        status: INITIAL_SAVE_STATUS,
      })
    );
    const lateFirst = planHostValue(lateOpen.opening, first, undefined);
    expect(lateFirst).toStrictEqual({
      apply: true,
      bumpGeneration: true,
      opening: { key: "test:late", state: "first", value: first },
    });
    expect(
      planHostValue(lateFirst.opening, structuredClone(first), typed).apply
    ).toBe(false);

    // Early import on "first" promotes to "saved" so late host first-value stays ignored.
    const importedOpening = openingAfterImport(lateOpen.opening);
    expect(importedOpening).toStrictEqual({
      key: "test:late",
      state: "saved",
      value: undefined,
    });
    expect(
      planHostValue(importedOpening, first, emailWithText("Imported"))
    ).toStrictEqual({
      apply: false,
      opening: { key: "test:late", state: "saved", value: first },
    });
  });

  it("opens saved email instead of host value, stays across null/first/save-key removal, and yields to clearing", () => {
    const savedDoc = emailWithText("Saved");
    const hostFirst = emailWithText("Hello");
    const { storage } = createFakeStorage({
      "test:saved": JSON.stringify(savedDoc),
      [NOT_ON_DEVICE_KEY]: "hide",
    });

    const opened = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: INITIAL_OPENING,
        saveKey: "test:saved",
        status: INITIAL_SAVE_STATUS,
      })
    );
    expect({
      badge: saveStatusBadge(opened.status, "test:saved"),
      editorValue: opened.editorValue,
      notOnDevice: opened.notOnDevice,
      opening: opened.opening,
    }).toStrictEqual({
      badge: "saved",
      editorValue: { set: true, value: savedDoc },
      notOnDevice: "hide",
      opening: { key: "test:saved", state: "saved", value: undefined },
    });

    // Late null then first host email both keep Saved open.
    const afterNull = planHostValue(opened.opening, null, savedDoc);
    const afterFirst = planHostValue(afterNull.opening, hostFirst, savedDoc);
    expect(afterFirst).toStrictEqual({
      apply: false,
      opening: { key: "test:saved", state: "saved", value: hostFirst },
    });

    // Removing save-key keeps standing-in protection against host's first email.
    const removedKey = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: afterFirst.opening,
        saveKey: null,
        status: opened.status,
      })
    );
    expect(
      planHostValue(removedKey.opening, structuredClone(hostFirst), savedDoc)
        .apply
    ).toBe(false);

    // Clearing to undefined afterwards opens empty; same save-key re-open is a no-op.
    const cleared = planHostValue(afterFirst.opening, undefined, savedDoc);
    expect(cleared).toStrictEqual({
      apply: true,
      bumpGeneration: true,
      opening: { key: "test:saved", state: "open", value: undefined },
    });
    expect(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: cleared.opening,
        saveKey: "test:saved",
        status: opened.status,
      })
    ).toStrictEqual({ changed: false });
  });

  it("protects uncopied damaged emails when backup hits QuotaExceededError", () => {
    const { data, storage } = createFakeStorage(
      { "test:damaged": "{not json" },
      {
        onSet(name) {
          if (name === "test:damaged:unopened") {
            throw new Error("QuotaExceededError");
          }
        },
      }
    );

    const opened = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: INITIAL_OPENING,
        saveKey: "test:damaged",
        status: INITIAL_SAVE_STATUS,
      })
    );
    expect(opened.savedUnread).toStrictEqual({
      ok: false,
      reasonId: "shell.notJson",
    });
    expect(opened.status).toStrictEqual({
      cantSave: true,
      saved: false,
      savedBeforeRefusal: false,
      uncopiedKey: "test:damaged",
      unsaved: false,
    });

    // Next edit refuses to overwrite the uncopied damaged key.
    const blocked = persistEmail(
      opened.status,
      "test:damaged",
      emailWithText("New"),
      () => storage
    );
    expect(blocked.status.cantSave).toBe(true);
    expect(data.get("test:damaged")).toBe("{not json");
  });

  it("recovers from full or blocked storage once writes succeed or save-key changes", () => {
    let failWrites = true;
    const { data, storage } = createFakeStorage(
      {},
      {
        onSet() {
          if (failWrites) {
            throw new Error("QuotaExceededError");
          }
        },
      }
    );

    const failed = persistEmail(
      INITIAL_SAVE_STATUS,
      "test:full",
      emailWithText("Unsaved"),
      () => storage
    );
    expect(saveStatusBadge(failed.status, "test:full")).toBe("not-saved");

    // Changing save-key clears cantSave; blocked storage marks cantSave.
    const switched = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: false,
        opening: { key: "test:full", state: "open", value: undefined },
        saveKey: "test:other",
        status: failed.status,
      })
    );
    expect(switched.status.cantSave).toBe(false);

    failWrites = false;
    const recovered = persistEmail(
      failed.status,
      "test:other",
      emailWithText("Recovered"),
      () => storage
    );
    expect(saveStatusBadge(recovered.status, "test:other")).toBe("saved");
    expect(data.get("test:other")).toContain("Recovered");

    const blockedStorage = persistEmail(
      INITIAL_SAVE_STATUS,
      "test:blocked",
      emailWithText("Blocked"),
      noStorage
    );
    expect(blockedStorage.status.cantSave).toBe(true);
  });

  it("restores Saved after refusal if restored cleanly, and marks Not saved across suppressed edits and key switches", () => {
    const doc: EmailDocument = emailWithText("Saved Hello");
    const editedDoc: EmailDocument = emailWithText("Edited Saved Hello");
    const { storage } = createFakeStorage();

    const saved = persistEmail(
      INITIAL_SAVE_STATUS,
      "test:email",
      doc,
      () => storage
    ).status;
    const refused = markRefused(saved);
    expect(
      reconcileSaveStatusAfterHostValue(refused, {
        editorValue: doc,
        previousEditorValue: doc,
        refused: false,
        saveKey: "test:email",
      }).saved
    ).toBe(true);

    const afterSuppressed = markSuppressedChange(refused, "test:email");
    expect(saveStatusBadge(afterSuppressed.status, "test:email")).toBe(
      "not-saved"
    );

    const switchedRefused = expectChanged(
      openSavedForKey({
        getStorage: () => storage,
        hasRefused: true,
        opening: { key: "test:email", state: "open", value: doc },
        saveKey: "test:empty-refused",
        status: afterSuppressed.status,
      })
    );
    expect(saveStatusBadge(switchedRefused.status, "test:empty-refused")).toBe(
      "not-saved"
    );

    // Accepting edited doc clears Not saved without calling it Saved yet.
    const acceptedEdited = reconcileSaveStatusAfterHostValue(
      switchedRefused.status,
      {
        editorValue: editedDoc,
        previousEditorValue: editedDoc,
        refused: false,
        saveKey: "test:empty-refused",
      }
    );
    expect(
      saveStatusBadge(acceptedEdited, "test:empty-refused")
    ).toBeUndefined();
  });

  it("applies equal-JSON imports only when the editor has a refused value", () => {
    const doc = emailWithText("Hello");
    const other = emailWithText("Other");

    expect(shouldApplyImportedDocument(doc, structuredClone(doc), false)).toBe(
      false
    );
    expect(shouldApplyImportedDocument(doc, structuredClone(doc), true)).toBe(
      true
    );
    expect(shouldApplyImportedDocument(other, doc, false)).toBe(true);
  });
});

describe("async import and export stale request guards", () => {
  it("accepts an in-flight export only while connected and on the same generation", () => {
    expect(isAsyncExportCurrent(3, 3, true)).toBe(true);
    expect(isAsyncExportCurrent(3, 4, true)).toBe(false);
    expect(isAsyncExportCurrent(3, 3, false)).toBe(false);
  });

  it("rejects an in-flight import after newer imports, edits, value changes, key changes, or disconnect", () => {
    const request = { generation: 5, saveKey: "test:key" };

    expect(
      isAsyncImportCurrent(request, {
        generation: 5,
        isConnected: true,
        saveKey: "test:key",
      })
    ).toBe(true);
    expect(
      isAsyncImportCurrent(request, {
        generation: 6,
        isConnected: true,
        saveKey: "test:key",
      })
    ).toBe(false);
    expect(
      isAsyncImportCurrent(request, {
        generation: 5,
        isConnected: true,
        saveKey: "test:other",
      })
    ).toBe(false);
    expect(
      isAsyncImportCurrent(request, {
        generation: 5,
        isConnected: false,
        saveKey: "test:key",
      })
    ).toBe(false);
  });
});
