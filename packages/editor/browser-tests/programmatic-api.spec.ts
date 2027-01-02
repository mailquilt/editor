import type {
  ApplyOptions,
  Command,
  Operation,
  RichTextDocument,
} from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type {
  MailquiltEditor,
  MailquiltShell,
  SelectionTarget,
} from "../src/index.js";
import {
  canvas,
  changeCount,
  currentValue,
  emailWith,
  focusStartOfTextBlock,
  moveCursorToLineEnd,
  openTestPage,
  redoByKey,
  setEmail,
  settle,
  setValue,
  stopClock,
  structure,
  test,
  textBlock,
  undoByKey,
} from "./helpers.js";

const docWith = (text: string): RichTextDocument => ({
  content: [
    text === ""
      ? { type: "paragraph" }
      : { content: [{ text, type: "text" }], type: "paragraph" },
  ],
  type: "doc",
});

const applyCommand = (page: Page, command: Command, options?: ApplyOptions) =>
  canvas(page).evaluate(
    (element, { cmd, opts }) => (element as MailquiltEditor).apply(cmd, opts),
    { cmd: command, opts: options }
  );

const selectTarget = (page: Page, target: SelectionTarget | null) =>
  canvas(page).evaluate((element, next) => {
    (element as MailquiltEditor).select(next);
  }, target);

const getSelection = (page: Page) =>
  canvas(page).evaluate((element) =>
    (element as MailquiltEditor).getSelection()
  );

const shell = (page: Page) => page.locator("mailquilt-shell");

test.describe("programmatic API on <mailquilt-editor>", () => {
  test.beforeEach(async ({ page }) => {
    await openTestPage(page);
  });

  test("apply() updates value synchronously, fires mq-change, supports mergeKey, returns refusals cleanly, and throws with no document", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });

    const initial = await currentValue(page);
    const columnId = initial.rows[0]?.columns[0]?.id ?? "";
    const firstBlockId = initial.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    const inserted = await applyCommand(page, {
      blockType: "text",
      columnId,
      index: 1,
      props: { content: docWith("Added") },
      type: "insertBlock",
    });
    expect(inserted).toStrictEqual({
      createdId: expect.any(String),
      ok: true,
    });
    expect(await structure(page)).toStrictEqual([[["Hello", "Added"]]]);
    await expect(changeCount(page)).toHaveText("1");
    await expect(textBlock(page).nth(1)).toHaveText("Added");

    // Two programmatic edits with the same mergeKey collapse into one undo step.
    expect(
      await applyCommand(
        page,
        {
          blockId: firstBlockId,
          props: { content: docWith("Step 1") },
          type: "updateBlockProps",
        },
        { mergeKey: "batch-1" }
      )
    ).toStrictEqual({ ok: true });
    expect(
      await applyCommand(
        page,
        {
          blockId: firstBlockId,
          props: { content: docWith("Step 2") },
          type: "updateBlockProps",
        },
        { mergeKey: "batch-1" }
      )
    ).toStrictEqual({ ok: true });
    await expect(textBlock(page).first()).toHaveText("Step 2");

    await textBlock(page).first().click();
    await undoByKey(page);
    await expect(textBlock(page).first()).toHaveText("Hello");
    await expect(changeCount(page)).toHaveText("4");

    // Refused Commands return a structured refusal without firing mq-change or logging.
    const countBeforeRefusal = await changeCount(page).textContent();
    const refused = await applyCommand(page, {
      blockId: "no-such-block",
      type: "removeBlock",
    });
    expect(refused).toStrictEqual({
      code: "noSuchBlock",
      ok: false,
      reason: 'No Block with ID "no-such-block"',
    });
    await settle(page);
    await expect(changeCount(page)).toHaveText(countBeforeRefusal ?? "");
    expect(errors).toStrictEqual([]);

    // Without a loaded document, apply() throws as exportText() does.
    await setValue(page, null);
    const errorMessage = await canvas(page).evaluate((element) => {
      try {
        (element as MailquiltEditor).apply({
          index: 0,
          layout: "100",
          type: "insertRow",
        });
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    });
    expect(errorMessage).toBe("<mailquilt-editor> has no document");
  });

  test(
    "external updateBlockProps on a focused Text Block updates ProseMirror immediately without dropping focus or throwing on clamped cursor",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      const warnings: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "warning" || message.type() === "error") {
          warnings.push(message.text());
        }
      });

      await setEmail(page, [[["Hello world, this is a longer sentence."]]]);
      const email = await currentValue(page);
      const blockId = email.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

      await focusStartOfTextBlock(page);
      await moveCursorToLineEnd(page);
      await settle(page);

      const result = await applyCommand(page, {
        blockId,
        props: { content: docWith("Hi") },
        type: "updateBlockProps",
      });
      expect(result).toStrictEqual({ ok: true });
      await expect(textBlock(page)).toHaveText("Hi");
      await expect(textBlock(page)).toBeFocused();

      // Typing continues cleanly at the clamped cursor position as a new undo step.
      await page.keyboard.type("!");
      await expect(textBlock(page)).toHaveText("Hi!");
      expect(await structure(page)).toStrictEqual([[["Hi!"]]]);

      await undoByKey(page);
      await expect(textBlock(page)).toHaveText("Hi");
      await undoByKey(page);
      await expect(textBlock(page)).toHaveText(
        "Hello world, this is a longer sentence."
      );
      expect(warnings).toStrictEqual([]);
    }
  );

  test(
    "external updateBlockProps on an unfocused Text Block does not steal focus, and local typing keeps undo merging",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await setEmail(page, [[["First", "Second"]]]);
      const email = await currentValue(page);
      const firstId = email.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
      const secondId = email.rows[0]?.columns[0]?.blocks[1]?.id ?? "";
      const first = textBlock(page).first();
      const second = textBlock(page).last();

      await stopClock(page);
      await first.click();
      await expect(first).toBeFocused();
      await page.keyboard.type("ab");
      await expect(first).toHaveText("Firstab");

      // External update on the second Block leaves focus on the first.
      expect(
        await applyCommand(page, {
          blockId: secondId,
          props: { content: docWith("Updated remotely") },
          type: "updateBlockProps",
        })
      ).toStrictEqual({ ok: true });
      await expect(second).toHaveText("Updated remotely");
      await expect(first).toBeFocused();

      // Non-content update on the focused Block leaves text and focus untouched.
      expect(
        await applyCommand(page, {
          blockId: firstId,
          props: { color: "#1d4ed8" },
          type: "updateBlockProps",
        })
      ).toStrictEqual({ ok: true });
      await expect(first).toBeFocused();

      // Local typing after external changes still merges consecutive keystrokes into one undo step.
      await page.keyboard.type("cd");
      await expect(first).toHaveText("Firstabcd");
      await undoByKey(page);
      await expect(first).toHaveText("Firstab");
    }
  );

  test("select() and getSelection() manage Block, Column, Row, and null targets safely without stealing host focus", async ({
    page,
  }) => {
    const email = await currentValue(page);
    const rowId = email.rows[0]?.id ?? "";
    const columnId = email.rows[0]?.columns[0]?.id ?? "";
    const blockId = email.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    const hostButton = page.getByRole("button", { name: "Host button" });

    expect(await getSelection(page)).toBeNull();

    // Keep host focus outside the editor while selecting programmatically.
    await hostButton.focus();
    await expect(hostButton).toBeFocused();

    await selectTarget(page, { blockId });
    expect(await getSelection(page)).toStrictEqual({ blockId });
    await expect(
      canvas(page).locator(`[data-block-id="${blockId}"]`)
    ).toHaveAttribute("aria-current", "true");
    await expect(hostButton).toBeFocused();

    await selectTarget(page, { columnId });
    expect(await getSelection(page)).toStrictEqual({ columnId });
    await expect(
      canvas(page).locator(`[data-column-id="${columnId}"]`)
    ).toHaveAttribute("data-column-selected", "");
    await expect(hostButton).toBeFocused();

    await selectTarget(page, { rowId });
    expect(await getSelection(page)).toStrictEqual({ rowId });
    await expect(
      canvas(page).locator(`[data-row-id="${rowId}"]`)
    ).toHaveAttribute("data-row-selected", "");
    await expect(hostButton).toBeFocused();

    // Unknown IDs are ignored without corrupting the active selection.
    await selectTarget(page, { blockId: "unknown-block" });
    await selectTarget(page, { columnId: "unknown-column" });
    await selectTarget(page, { rowId: "unknown-row" });
    expect(await getSelection(page)).toStrictEqual({ rowId });

    // Removing the selected Block clears getSelection() synchronously.
    await selectTarget(page, { blockId });
    const selectionAfterRemove = await canvas(page).evaluate((element, id) => {
      const editor = element as MailquiltEditor;
      editor.apply({ blockId: id, type: "removeBlock" });
      return editor.getSelection();
    }, blockId);
    expect(selectionAfterRemove).toBeNull();

    // Explicit null clears selection.
    await selectTarget(page, { rowId });
    expect(await getSelection(page)).toStrictEqual({ rowId });
    await selectTarget(page, null);
    expect(await getSelection(page)).toBeNull();
  });

  test("subscribeOperations() reports UI typing, apply(), undo, redo, survives value loads, supports re-entrant apply(), and unsubscribes", async ({
    page,
  }) => {
    const email = await currentValue(page);
    const blockId = email.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    await canvas(page).evaluate((element) => {
      const editor = element as MailquiltEditor;
      const recorded: Operation[][] = [];
      const stop = editor.subscribeOperations((operations) => {
        recorded.push([...operations]);
      });
      (
        window as unknown as {
          __opLog: Operation[][];
          __stopOps: () => void;
        }
      ).__opLog = recorded;
      (
        window as unknown as {
          __opLog: Operation[][];
          __stopOps: () => void;
        }
      ).__stopOps = stop;
    });

    const readOpLog = () =>
      page.evaluate(
        () => (window as unknown as { __opLog: Operation[][] }).__opLog
      );

    // 1. UI typing
    await focusStartOfTextBlock(page);
    await page.keyboard.type("A");
    const afterTyping = await readOpLog();
    expect(
      afterTyping.map((batch) => batch.map((op) => op.type))
    ).toStrictEqual([["setProps"]]);

    // 2. Programmatic apply()
    await applyCommand(page, {
      blockId,
      props: { content: docWith("Programmatic") },
      type: "updateBlockProps",
    });
    expect(await readOpLog()).toHaveLength(2);

    // 3. Undo and redo
    await undoByKey(page);
    await redoByKey(page);
    expect(await readOpLog()).toHaveLength(4);

    // 4. Survives clearing and loading a new value (without firing on the load itself)
    await setValue(page, null);
    await setValue(page, emailWith([[["Fresh email"]]]));
    await expect(textBlock(page)).toHaveText("Fresh email");
    await settle(page);
    expect(await readOpLog()).toHaveLength(4);

    const fresh = await currentValue(page);
    const freshBlockId = fresh.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    await applyCommand(page, {
      blockId: freshBlockId,
      props: { content: docWith("After reload") },
      type: "updateBlockProps",
    });
    await expect(textBlock(page)).toHaveText("After reload");
    expect(await readOpLog()).toHaveLength(5);

    // 5. Unsubscribe stops further notifications
    await page.evaluate(() => {
      (window as unknown as { __stopOps: () => void }).__stopOps();
    });
    await applyCommand(page, {
      blockId: freshBlockId,
      props: { content: docWith("After unsubscribe") },
      type: "updateBlockProps",
    });
    await settle(page);
    expect(await readOpLog()).toHaveLength(5);

    // 6. Re-entrant apply() inside a subscriber reconciles mounted TextBlockView
    await canvas(page).evaluate(
      (element, { id, nextContent }) => {
        const editor = element as MailquiltEditor;
        let ran = false;
        const stop = editor.subscribeOperations(() => {
          if (ran) {
            return;
          }
          ran = true;
          editor.apply({
            blockId: id,
            props: { content: nextContent },
            type: "updateBlockProps",
          });
        });
        editor.apply({
          blockId: id,
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Trigger", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "updateBlockProps",
        });
        stop();
      },
      { id: freshBlockId, nextContent: docWith("Re-entrant final") }
    );
    await expect(textBlock(page)).toHaveText("Re-entrant final");

    // 7. A throwing listener does not block other listeners or prevent mq-change
    const outcome = await canvas(page).evaluate(
      (element, { id, nextContent }) => {
        const editor = element as MailquiltEditor;
        let secondSaw = 0;
        let changeFired = false;
        const onChange = () => {
          changeFired = true;
        };
        editor.addEventListener("mq-change", onChange);
        const stopFirst = editor.subscribeOperations(() => {
          throw new Error("boom");
        });
        const stopSecond = editor.subscribeOperations((ops) => {
          secondSaw += ops.length;
        });
        let caught = "";
        try {
          editor.apply({
            blockId: id,
            props: { content: nextContent },
            type: "updateBlockProps",
          });
        } catch (error) {
          caught = error instanceof Error ? error.message : String(error);
        } finally {
          stopFirst();
          stopSecond();
          editor.removeEventListener("mq-change", onChange);
        }
        return { caught, changeFired, secondSaw };
      },
      { id: freshBlockId, nextContent: docWith("After throw") }
    );
    expect(outcome).toStrictEqual({
      caught: "boom",
      changeFired: true,
      secondSaw: 1,
    });
    await expect(textBlock(page)).toHaveText("After throw");
  });
});

test.describe("programmatic API on <mailquilt-shell>", () => {
  test("forwards apply(), select(), getSelection(), and subscribeOperations(), saves under save-key, and survives value reloads", async ({
    page,
  }) => {
    await page.goto("/shell.html?save-key=test:programmatic-shell");
    await expect(textBlock(page)).toHaveText("Hello");

    const result = await shell(page).evaluate(
      (element, { nextContent, secondEmail }) => {
        const host = element as MailquiltShell;
        const email = host.value;
        if (!email || email.kind === "html") {
          throw new Error("Expected initial email");
        }
        const blockId = email.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
        const batches: string[][] = [];
        const stop = host.subscribeOperations((ops) => {
          batches.push(ops.map((op) => op.type));
        });

        host.select({ blockId });
        const selected = host.getSelection();
        const applied = host.apply({
          blockId,
          props: { content: nextContent },
          type: "updateBlockProps",
        });

        // Subscription survives loading a new email on the Shell.
        host.value = secondEmail;
        const secondBlockId =
          host.value?.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
        host.apply({
          blockId: secondBlockId,
          props: { content: nextContent },
          type: "updateBlockProps",
        });
        stop();

        return {
          applied,
          batches,
          saved: localStorage.getItem("test:programmatic-shell"),
          selected,
        };
      },
      {
        nextContent: docWith("Updated via Shell"),
        secondEmail: emailWith([[["Second email"]]]),
      }
    );

    expect(result.selected).toStrictEqual({ blockId: expect.any(String) });
    expect(result.applied).toStrictEqual({ ok: true });
    expect(result.batches).toStrictEqual([["setProps"], ["setProps"]]);
    expect(result.saved).toContain("Updated via Shell");
    await expect(textBlock(page)).toHaveText("Updated via Shell");
    await expect(changeCount(page)).toHaveText("2");
  });

  test("works straight after setting value before first update, and throws when empty", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    await expect(textBlock(page)).toHaveText("Hello");

    const outcome = await page.evaluate(
      ({ initial, nextContent }) => {
        const fresh = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        let emptyError = "";
        try {
          fresh.apply({ index: 0, layout: "100", type: "insertRow" });
        } catch (error) {
          emptyError = error instanceof Error ? error.message : String(error);
        }

        const early = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        const seen: string[][] = [];
        const stop = early.subscribeOperations((ops) => {
          seen.push(ops.map((op) => op.type));
        });
        early.value = initial;
        const blockId = initial.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
        early.select({ blockId });
        const selected = early.getSelection();
        const applied = early.apply({
          blockId,
          props: { content: nextContent },
          type: "updateBlockProps",
        });
        stop();
        return {
          applied,
          emptyError,
          seen,
          selected,
          text: early.exportText(),
        };
      },
      {
        initial: emailWith([[["Before mount"]]]),
        nextContent: docWith("Updated early"),
      }
    );

    expect(outcome).toStrictEqual({
      applied: { ok: true },
      emptyError: "<mailquilt-shell> has no document",
      seen: [["setProps"]],
      selected: { blockId: expect.any(String) },
      text: "Updated early",
    });
  });

  test("applyAll accumulates multi-block translation edits without clobbering and skips mq-change on no-op, and Shell syncs host props before first update", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    await expect(textBlock(page)).toHaveText("Hello");

    const outcome = await page.evaluate(async () => {
      const editor = document.createElement(
        "mailquilt-editor"
      ) as MailquiltEditor;
      document.body.append(editor);
      editor.availableLocales = [{ code: "fr", label: "Français" }];
      editor.value = {
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "b1",
                    props: { href: "https://example.com/1", label: "One" },
                    type: "button",
                  },
                  {
                    id: "b2",
                    props: { href: "https://example.com/2", label: "Two" },
                    type: "button",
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
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          language: "en",
          width: 600,
        },
        version: 7,
      };
      await editor.updateComplete;
      editor.setLocale("fr");

      let changeEvents = 0;
      editor.addEventListener("mq-change", () => {
        changeEvents += 1;
      });
      const res = editor.applyAll([
        { blockId: "b1", props: { label: "Un" }, type: "updateBlockProps" },
        { blockId: "b2", props: { label: "Deux" }, type: "updateBlockProps" },
      ]);
      const emptyRes = editor.applyAll([]);
      const frBlocks = (
        editor.value as {
          translations?: {
            fr?: { blocks?: Record<string, { label?: string }> };
          };
        }
      )?.translations?.fr?.blocks;
      editor.remove();

      // Shell syncs canUnlock before first update when apply() is called early
      const lockedShell = document.createElement(
        "mailquilt-shell"
      ) as MailquiltShell;
      lockedShell.canUnlock = true;
      lockedShell.value = {
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "lb1",
                    props: {
                      href: "https://example.com",
                      label: "Locked",
                      lock: { content: true, design: true },
                    },
                    type: "button",
                  },
                ],
                id: "lc1",
                props: {},
                width: 100,
              },
            ],
            id: "lr1",
            props: {},
          },
        ],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          width: 600,
        },
        version: 7,
      };
      const unlockedRes = lockedShell.apply({
        blockId: "lb1",
        props: { label: "Unlocked Early" },
        type: "updateBlockProps",
      });

      return {
        b1Label: frBlocks?.b1?.label,
        b2Label: frBlocks?.b2?.label,
        changeEvents,
        emptyOk: emptyRes.ok,
        resOk: res.ok,
        unlockedOk: unlockedRes.ok,
      };
    });

    expect(outcome).toStrictEqual({
      b1Label: "Un",
      b2Label: "Deux",
      changeEvents: 1,
      emptyOk: true,
      resOk: true,
      unlockedOk: true,
    });
  });

  test("exports base locale with { locale: null } and syncs declarative locale without redundant mq-view-change events", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    await expect(textBlock(page)).toHaveText("Hello");

    const result = await page.evaluate(async () => {
      const multilingualDoc = {
        kind: "blocks" as const,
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
                            content: [{ text: "Hello English", type: "text" }],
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
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          language: "en",
          width: 600,
        },
        translations: {
          de: {
            blocks: {
              b1: {
                content: {
                  content: [
                    {
                      content: [{ text: "Hallo Deutsch", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
            },
          },
          fr: {
            blocks: {
              b1: {
                content: {
                  content: [
                    {
                      content: [{ text: "Bonjour Francais", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
            },
          },
        },
        version: 7 as const,
      };

      // Editor: declarative locale set before value, export matrix, dedupe, and setLocale/getLocale interop.
      const editor = document.createElement(
        "mailquilt-editor"
      ) as MailquiltEditor;
      editor.availableLocales = [
        { code: "fr", label: "Français" },
        { code: "de", label: "Deutsch" },
      ];
      editor.locale = "fr";
      editor.value = multilingualDoc;
      document.body.append(editor);
      await editor.updateComplete;

      const viewLocales: (string | undefined)[] = [];
      editor.addEventListener("mq-view-change", (event) => {
        viewLocales.push(event.detail.locale);
      });

      const initialEditorLocale = {
        getLocale: editor.getLocale(),
        prop: editor.locale,
      };

      const editorExports = {
        baseHtml: await editor.exportHtml({ locale: null }),
        baseText: editor.exportText({ locale: null }),
        defaultHtml: await editor.exportHtml(),
        defaultText: editor.exportText(),
        germanHtml: await editor.exportHtml({ locale: "de" }),
        germanText: editor.exportText({ locale: "de" }),
      };

      // Setting the same normalized value should not emit mq-view-change.
      editor.locale = "fr";
      editor.locale = " fr ";
      editor.setLocale("fr");
      await editor.updateComplete;
      const afterSameCount = viewLocales.length;

      // Switching via setLocale keeps .locale in sync.
      editor.setLocale("de");
      await editor.updateComplete;
      const afterImperativeDe = {
        getLocale: editor.getLocale(),
        prop: editor.locale,
      };

      // Setting declarative .locale back to "fr" after imperative switch works.
      editor.locale = "fr";
      await editor.updateComplete;
      const afterBackToFr = {
        getLocale: editor.getLocale(),
        prop: editor.locale,
      };

      // Clearing via undefined and repeating with "" only emits once.
      editor.locale = undefined;
      await editor.updateComplete;
      const afterClearCount = viewLocales.length;
      editor.locale = "";
      editor.locale = undefined;
      await editor.updateComplete;
      const afterRedundantClearCount = viewLocales.length;

      // HTML attribute set and remove updates locale.
      editor.setAttribute("locale", "de");
      await editor.updateComplete;
      const afterAttrSet = editor.locale;
      editor.removeAttribute("locale");
      await editor.updateComplete;
      const afterAttrRemove = editor.locale;

      editor.remove();

      // Shell: declarative locale forwarding, export matrix, and interop.
      const testShell = document.createElement(
        "mailquilt-shell"
      ) as MailquiltShell;
      testShell.availableLocales = [
        { code: "fr", label: "Français" },
        { code: "de", label: "Deutsch" },
      ];
      testShell.locale = "fr";
      testShell.value = multilingualDoc;
      document.body.append(testShell);
      await testShell.updateComplete;

      const shellViewLocales: (string | undefined)[] = [];
      testShell.addEventListener("mq-view-change", (event) => {
        shellViewLocales.push(event.detail.locale);
      });

      const shellInitial = {
        getLocale: testShell.getLocale(),
        prop: testShell.locale,
      };
      const shellExports = {
        baseHtml: await testShell.exportHtml({ locale: null }),
        baseText: testShell.exportText({ locale: null }),
        defaultHtml: await testShell.exportHtml(),
        defaultText: testShell.exportText(),
        germanHtml: await testShell.exportHtml({ locale: "de" }),
        germanText: testShell.exportText({ locale: "de" }),
      };

      testShell.locale = "fr";
      await testShell.updateComplete;
      const shellAfterSameCount = shellViewLocales.length;

      testShell.locale = undefined;
      await testShell.updateComplete;
      const shellAfterClear = {
        events: shellViewLocales.length,
        getLocale: testShell.getLocale(),
        prop: testShell.locale,
      };

      testShell.remove();

      return {
        afterAttrRemove,
        afterAttrSet,
        afterBackToFr,
        afterClearCount,
        afterImperativeDe,
        afterRedundantClearCount,
        afterSameCount,
        editorBaseHasEnglish:
          editorExports.baseHtml.includes("Hello English") &&
          !editorExports.baseHtml.includes("Bonjour Francais") &&
          editorExports.baseText.includes("Hello English") &&
          !editorExports.baseText.includes("Bonjour Francais"),
        editorDefaultHasFrench:
          editorExports.defaultHtml.includes("Bonjour Francais") &&
          editorExports.defaultText.includes("Bonjour Francais"),
        editorGermanHasGerman:
          editorExports.germanHtml.includes("Hallo Deutsch") &&
          editorExports.germanText.includes("Hallo Deutsch"),
        initialEditorLocale,
        shellAfterClear,
        shellAfterSameCount,
        shellBaseHasEnglish:
          shellExports.baseHtml.includes("Hello English") &&
          !shellExports.baseHtml.includes("Bonjour Francais") &&
          shellExports.baseText.includes("Hello English") &&
          !shellExports.baseText.includes("Bonjour Francais"),
        shellDefaultHasFrench:
          shellExports.defaultHtml.includes("Bonjour Francais") &&
          shellExports.defaultText.includes("Bonjour Francais"),
        shellGermanHasGerman:
          shellExports.germanHtml.includes("Hallo Deutsch") &&
          shellExports.germanText.includes("Hallo Deutsch"),
        shellInitial,
        viewLocales,
      };
    });

    expect(result).toStrictEqual({
      afterAttrRemove: undefined,
      afterAttrSet: "de",
      afterBackToFr: { getLocale: "fr", prop: "fr" },
      afterClearCount: 3,
      afterImperativeDe: { getLocale: "de", prop: "de" },
      afterRedundantClearCount: 3,
      afterSameCount: 0,
      editorBaseHasEnglish: true,
      editorDefaultHasFrench: true,
      editorGermanHasGerman: true,
      initialEditorLocale: { getLocale: "fr", prop: "fr" },
      shellAfterClear: { events: 1, getLocale: undefined, prop: undefined },
      shellAfterSameCount: 0,
      shellBaseHasEnglish: true,
      shellDefaultHasFrench: true,
      shellGermanHasGerman: true,
      shellInitial: { getLocale: "fr", prop: "fr" },
      viewLocales: ["de", "fr", undefined, "de", undefined],
    });
  });
});
