import { readFile } from "node:fs/promises";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import type { MailquiltEditor, MailquiltShell } from "../src/index.js";
import {
  palette,
  addPanel,
  openAddPanel,
  addBlock,
  boxOf,
  canvas,
  changeCount,
  changesSince,
  clickDisabledAndSettle,
  countHostEscapes,
  dropFileOn,
  emailWith,
  emailWithLink,
  focusStartOfTextBlock,
  letGo,
  pickUp,
  pretendPlatform,
  selectRow,
  setting,
  settle,
  sheet,
  test,
  textBlock,
  topMenuButton,
  violations,
  watchPrevented,
} from "./helpers.js";

const shell = (page: Page) => page.locator("mailquilt-shell");

/** The Shell's Export button in the top bar. */
const exportButton = (page: Page) =>
  shell(page).getByRole("button", { exact: true, name: "Export" });

/** Opens one of the Shell's menus in the top bar, and returns it. */
const openMenu = async (page: Page, name: "Export" | "More") => {
  await shell(page).getByRole("button", { exact: true, name }).click();
  return shell(page).getByRole("menu");
};

/** Exports from the Export menu, and returns the file it gives the person. */
const exportFile = async (page: Page, item: "HTML file" | "JSON file") => {
  const menu = await openMenu(page, "Export");
  const downloading = page.waitForEvent("download");
  await menu.getByRole("menuitem", { name: item }).click();
  const download = await downloading;
  return {
    name: download.suggestedFilename(),
    text: await readFile(await download.path(), "utf-8"),
  };
};

/** Stubs Blob.prototype.text so a test can resolve JSON imports in any order. */
const stubImportReads = async (page: Page) => {
  await page.evaluate(() => {
    const pending: { resolve: (text: string) => void }[] = [];
    (
      window as unknown as { __pendingImports: typeof pending }
    ).__pendingImports = pending;
    Blob.prototype.text = () =>
      // oxlint-disable-next-line promise/avoid-new -- The test settles each import.
      new Promise<string>((resolve) => {
        pending.push({ resolve });
      });
  });
  return (index: number, text: string) =>
    page.evaluate(
      ({ at, value }) => {
        (
          window as unknown as {
            __pendingImports: { resolve: (text: string) => void }[];
          }
        ).__pendingImports[at]?.resolve(value);
      },
      { at: index, value: text }
    );
};

const importFile = async (page: Page, text: string) => {
  const menu = await openMenu(page, "More");
  const choosing = page.waitForEvent("filechooser");
  await menu.getByRole("menuitem", { name: "Import JSON…" }).click();
  const chooser = await choosing;
  await chooser.setFiles({
    buffer: Buffer.from(text),
    mimeType: "application/json",
    name: "email.json",
  });
};

// Playwright stops intercepting file choosers when its last listener goes, and
// Firefox can then miss the chooser of a later import in the same test.
test.beforeEach(({ page }) => {
  page.on("filechooser", () => null);
});

/** The editor's top bar, which the Shell adds its own to. */
const header = (page: Page) =>
  shell(page).locator("mailquilt-editor").locator('[part="top-bar"]');

/** The Shell's own buttons, in the top bar. */
const actions = (page: Page) =>
  shell(page).locator('[part="actions"]').getByRole("button");

/** An element's box, with where it starts and ends going down. */
const boxWithEdges = async (target: Locator) => {
  const found = await boxOf(target);
  return { ...found, bottom: found.y + found.height, top: found.y };
};

const setShellValue = (page: Page, email: unknown) =>
  shell(page).evaluate((element, next) => {
    (element as MailquiltShell).value = next as MailquiltShell["value"];
  }, email);

const openShell = async (page: Page, query = "") => {
  await page.goto(`/shell.html${query}`);
  await expect(textBlock(page)).toHaveText("Hello");
};

test("a heading the host sets is in the page's language and its own text's direction, and Email is in English", async ({
  page,
}) => {
  await openShell(page);
  await page.evaluate(() =>
    document.documentElement.setAttribute("dir", "rtl")
  );
  const heading = shell(page).locator('[part="heading"]');

  await shell(page).evaluate((element) => {
    element.setAttribute("heading", "בריכה");
  });
  await expect(heading).toHaveCSS("direction", "rtl");

  await shell(page).evaluate((element) => {
    element.setAttribute("heading", "Welcome email");
  });
  await expect(heading).toHaveText("Welcome email");
  await expect(heading).not.toHaveAttribute("lang");
  await expect(heading).toHaveCSS("direction", "ltr");

  await shell(page).evaluate((element) => {
    element.removeAttribute("heading");
  });
  await expect(heading).toHaveText("Email");
  await expect(heading).toHaveAttribute("lang", "en");
  await expect(heading).toHaveCSS("direction", "ltr");

  await shell(page).evaluate((element) => {
    element.setAttribute("heading", "");
  });
  await expect(heading).toHaveText("Email");
  await expect(heading).toHaveAttribute("lang", "en");
});

test.describe("choosing the buttons with actions", () => {
  test("shows only the ones it names, in the Shell's own order", async ({
    page,
  }) => {
    await openShell(page, "?actions=export-json%20import-json%20export-html");

    await expect(actions(page)).toHaveCount(2);
    await expect(actions(page).first()).toHaveAccessibleName("More");
    await expect(actions(page).last()).toHaveAccessibleName("Export");
    const menu = await openMenu(page, "Export");
    await expect(menu.getByRole("menuitem")).toHaveText([
      /HTML file/u,
      /JSON file/u,
    ]);
  });

  test("shows only More, with what isn't on the device, when empty, and ignores names it doesn't know", async ({
    page,
  }) => {
    await openShell(page, "?actions=");
    await expect(actions(page)).toHaveCount(1);
    await expect(shell(page).locator('[part="heading"]')).toHaveText("Email");
    const more = await openMenu(page, "More");
    await expect(more.getByRole("menuitem")).toHaveCount(0);
    await expect(more.getByRole("menuitemradio")).toHaveText([
      /Fold/u,
      /Fade/u,
      /Hide/u,
    ]);
    await page.keyboard.press("Escape");

    await shell(page).evaluate((element) =>
      element.setAttribute("actions", "export-json send-test")
    );

    await expect(actions(page)).toHaveCount(2);
    const menu = await openMenu(page, "Export");
    await expect(menu.getByRole("menuitem")).toHaveText([/JSON file/u]);
  });

  test("the can't-save message only suggests Export JSON when it shows", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });
    await openShell(page, "?actions=export-html&save-key=test:email");

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");

    await expect(shell(page).getByRole("alert")).toHaveText(
      "This browser can't save your email here."
    );

    await shell(page).evaluate((element) =>
      element.setAttribute("actions", "export-json")
    );

    await expect(shell(page).getByRole("alert")).toHaveText(
      "This browser can't save your email here. Export it as JSON to keep it."
    );
  });
});

test.describe("moving an email with JSON", () => {
  test("an exported email comes back when imported", async ({ page }) => {
    await openShell(page);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Exported ");
    const { name, text } = await exportFile(page, "JSON file");
    expect(name).toBe("email.json");
    // Formatted, so a person can read it.
    expect(text).toContain('\n  "kind": "blocks"');
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Later ");
    await expect(textBlock(page)).toHaveText("Later Exported Hello");
    const expectChanges = await changesSince(page);
    await shell(page).evaluate((element) => {
      (element as MailquiltShell).addEventListener(
        "mq-change",
        ({ detail }) => {
          (window as unknown as { changed: unknown }).changed = detail.document;
        }
      );
    });

    await importFile(page, text);

    await expect(textBlock(page)).toHaveText("Exported Hello");
    // The host hears an import, as it would any other change, with the email.
    await expectChanges(1);
    expect(
      await page.evaluate(
        () => (window as unknown as { changed: unknown }).changed
      )
    ).toStrictEqual(JSON.parse(text));
  });

  test("importing the open email isn't a change", async ({ page }) => {
    await openShell(page);
    const { text } = await exportFile(page, "JSON file");
    await importFile(page, text);

    // One that is a change, so the one before it would be counted too.
    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));

    await expect(textBlock(page)).toHaveText("Imported");
    await expect(changeCount(page)).toHaveText("1");
  });

  test("a slow JSON import finishing after a newer import is ignored", async ({
    page,
  }) => {
    const key = "test:import-race-newer";
    await openShell(page, `?save-key=${key}`);
    const resolveImport = await stubImportReads(page);

    await importFile(page, "ignored-by-stub-1");
    await importFile(page, "ignored-by-stub-2");
    await resolveImport(1, JSON.stringify(emailWith([[["Fresh 2"]]])));
    await expect(textBlock(page)).toHaveText("Fresh 2");
    await resolveImport(0, JSON.stringify(emailWith([[["Stale 1"]]])));
    await settle(page);

    await expect(textBlock(page)).toHaveText("Fresh 2");
    expect(
      await page.evaluate((each) => localStorage.getItem(each), key)
    ).toContain("Fresh 2");
  });

  test("a slow JSON import finishing after a user edit is ignored", async ({
    page,
  }) => {
    await openShell(page, "?save-key=test:import-race-edit");
    const resolveImport = await stubImportReads(page);

    await importFile(page, "ignored-by-stub");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(textBlock(page)).toHaveText("Edited Hello");
    await resolveImport(0, JSON.stringify(emailWith([[["Stale edit"]]])));
    await settle(page);

    await expect(textBlock(page)).toHaveText("Edited Hello");
  });

  test("a slow JSON import finishing after save-key changes is ignored", async ({
    page,
  }) => {
    await openShell(page, "?save-key=test:import-race-key");
    const resolveImport = await stubImportReads(page);

    await importFile(page, "ignored-by-stub");
    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:import-other");
    });
    await resolveImport(0, JSON.stringify(emailWith([[["Stale key"]]])));
    await settle(page);

    await expect(textBlock(page)).toHaveText("Hello");
    expect(
      await page.evaluate(() => localStorage.getItem("test:import-other"))
    ).toBeNull();
  });

  test("a slow JSON import finishing after the host sets a new value is ignored", async ({
    page,
  }) => {
    await openShell(page, "?save-key=test:import-race-host");
    const resolveImport = await stubImportReads(page);

    await importFile(page, "ignored-by-stub");
    await setShellValue(page, emailWith([[["Host"]]]));
    await expect(textBlock(page)).toHaveText("Host");
    await resolveImport(0, JSON.stringify(emailWith([[["Stale host"]]])));
    await settle(page);

    await expect(textBlock(page)).toHaveText("Host");
  });

  test("a slow JSON import finishing after the Shell disconnects is ignored", async ({
    page,
  }) => {
    const key = "test:import-race-disconnect";
    await openShell(page, `?save-key=${key}`);
    await stubImportReads(page);

    await importFile(page, "ignored-by-stub");
    const detachedValue = await shell(page).evaluate(
      async (element, staleJson) => {
        element.remove();
        (
          window as unknown as {
            __pendingImports: { resolve: (text: string) => void }[];
          }
        ).__pendingImports[0]?.resolve(staleJson);
        await Promise.resolve();
        await Promise.resolve();
        return JSON.stringify((element as MailquiltShell).value);
      },
      JSON.stringify(emailWith([[["Stale detached"]]]))
    );

    expect(detachedValue).toContain("Hello");
    expect(
      await page.evaluate((each) => localStorage.getItem(each), key)
    ).toBeNull();
  });

  test("an import with a link that isn't allowed is refused, and keeps the current email", async ({
    page,
  }) => {
    await openShell(page);

    await importFile(
      page,
      // oxlint-disable-next-line eslint/no-script-url -- This is what's refused.
      JSON.stringify(emailWithLink("Click", "javascript:alert(1)"))
    );

    await expect(shell(page).getByRole("alert")).toContainText(
      "couldn't be imported"
    );
    await expect(shell(page).getByRole("alert")).toContainText(
      "A link must start with http:"
    );
    await expect(textBlock(page)).toHaveText("Hello");
    // mq-error is for an email the host sets, not one the person imports.
    expect(await page.getByTestId("errors").textContent()).toBe("");
  });

  test("a file that can't be read is refused, and says so", async ({
    page,
  }) => {
    await openShell(page);
    await page.evaluate(() => {
      Blob.prototype.text = () =>
        Promise.reject(new DOMException("Gone", "NotReadableError"));
    });

    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));

    await expect(shell(page).getByRole("alert")).toHaveText(
      "That file couldn't be imported: The file couldn't be read"
    );
    await expect(textBlock(page)).toHaveText("Hello");
  });

  test("the same reason again is a new alert, read out again", async ({
    page,
  }) => {
    await openShell(page);
    await importFile(page, "{not json");
    const alert = shell(page).getByRole("alert");
    await alert.evaluate((element) => {
      element.dataset.seen = "true";
    });

    await importFile(page, "{not json");

    await expect(alert).toContainText("valid JSON");
    await expect(alert).not.toHaveAttribute("data-seen");
  });

  test("a refused file is cleared from the file input, so it can be chosen again", async ({
    page,
  }) => {
    await openShell(page);
    await importFile(page, "{not json");
    await expect(shell(page).getByRole("alert")).toContainText("valid JSON");

    // A browser only reports a choice that differs from the input's value.
    await expect(shell(page).getByTestId("file-input")).toHaveValue("");
  });

  test("a reason goes away with the next edit or good file", async ({
    page,
  }) => {
    await openShell(page);
    const { text } = await exportFile(page, "JSON file");

    await importFile(page, "{not json");
    await expect(shell(page).getByRole("alert")).toBeVisible();
    await importFile(page, text);
    await expect(shell(page).getByRole("alert")).toHaveCount(0);

    await importFile(page, "{not json");
    await expect(shell(page).getByRole("alert")).toBeVisible();
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(shell(page).getByRole("alert")).toHaveCount(0);
  });

  test("a multi-error refusal floats without shifting the email, expands details, and dismisses", async ({
    page,
  }) => {
    await openShell(page);
    const beforeHeader = await boxWithEdges(header(page));
    const beforeCanvas = await boxWithEdges(textBlock(page));

    await setShellValue(page, {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "b1",
                  props: { padding: 12, text: "Hi", unknownA: 1 },
                  type: "button",
                },
                {
                  id: "b2",
                  props: { align: "left", iconSize: 24, padding: 8 },
                  type: "social",
                },
              ],
              id: "c1",
              props: { badCol: true },
              width: 100,
            },
          ],
          id: "r1",
          props: { padding: 16 },
        },
      ],
      settings: { emailBackgroundColor: "#fff" },
      style: {},
      version: 3,
    });

    const alert = shell(page).getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("couldn't be opened");

    // Floating toast must not push the email down inside the Shell.
    const afterHeader = await boxWithEdges(header(page));
    const afterCanvas = await boxWithEdges(textBlock(page));
    expect(afterCanvas.top - afterHeader.top).toBe(
      beforeCanvas.top - beforeHeader.top
    );

    // Collapsed by default with a Show details toggle (at least 24px target).
    const showDetails = shell(page).getByRole("button", {
      name: "Show details",
    });
    await expect(showDetails).toBeVisible();
    await expect
      .poll(async () => {
        const box = await boxWithEdges(showDetails);
        return box.height;
      })
      .toBeGreaterThanOrEqual(24);
    await showDetails.click();

    await expect(
      shell(page).getByRole("button", { name: "Hide details" })
    ).toBeVisible();
    await expect(
      shell(page).getByRole("button", { name: "Copy" })
    ).toBeVisible();
    const list = shell(page).locator(".message-list");
    expect(await list.locator("li").count()).toBeGreaterThan(2);
    expect(
      await list.evaluate((element) => getComputedStyle(element).fontFamily)
    ).toMatch(/mono|menlo|consolas|sfmono/iu);

    // Dismissing with keyboard clears the notice and restores focus into the editor.
    const close = shell(page).getByRole("button", { name: "Close" });
    await close.focus();
    await page.keyboard.press("Enter");
    await expect(shell(page).getByRole("alert")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.activeElement?.tagName.toLowerCase() ?? ""
      )
    ).toBe("mailquilt-shell");
  });

  test("with no email, Export is off and says why, and downloads nothing", async ({
    page,
  }) => {
    let downloads = 0;
    page.on("download", () => {
      downloads += 1;
    });
    await page.goto("/shell.html?refused-first");
    await expect(shell(page).getByRole("alert")).toContainText("newer");

    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(exportButton(page)).toHaveAccessibleDescription(
      "Add something to the email first"
    );
    await exportButton(page).hover({ force: true });
    await expect(canvas(page).getByRole("tooltip")).toHaveText(
      "Add something to the email first"
    );
    await clickDisabledAndSettle(page, exportButton(page));
    await expect(shell(page).getByRole("menu")).toHaveCount(0);
    await expect(
      shell(page).evaluate((element) =>
        (element as MailquiltShell).exportHtml()
      )
    ).rejects.toThrow("<mailquilt-shell> has no document to export");

    await shell(page).evaluate((element) => {
      (element as MailquiltShell).strings = {
        "topBar.emptyEmail": "Fill the email first",
      };
    });
    await expect(exportButton(page)).toHaveAccessibleDescription(
      "Fill the email first"
    );
    await shell(page).evaluate((element) => {
      (element as MailquiltShell).strings = {
        "shell.emptyEmail": "Shell custom empty",
        "topBar.emptyEmail": "Fill the email first",
      };
    });
    await expect(exportButton(page)).toHaveAccessibleDescription(
      "Shell custom empty"
    );

    // A download is reported a moment after it starts, so one that does start
    // afterwards shows whether any started before it.
    await openShell(page);
    await expect(exportButton(page)).toHaveAccessibleDescription("");
    await exportFile(page, "JSON file");
    expect(downloads).toBe(1);
  });

  test("Export turns off when the email is emptied, and back on with undo", async ({
    page,
  }) => {
    await openShell(page);
    // Delete in the Selection bar, with a Row selected, deletes that Row.
    await selectRow(page, 1);
    await page.keyboard.press("Delete");

    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(exportButton(page)).not.toHaveAttribute("aria-disabled");
  });
});

test.describe("the menus", () => {
  test("open from the keyboard, go along with the arrow keys, and close with Escape back on their button", async ({
    page,
  }) => {
    await openShell(page);
    const menu = shell(page).getByRole("menu");
    await exportButton(page).focus();

    await page.keyboard.press("Enter");
    await expect(exportButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem").last()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    // Back on its button, the menu stays open, and the arrow keys go into it.
    await page.keyboard.press("Shift+Tab");
    await expect(exportButton(page)).toBeFocused();
    await expect(exportButton(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem").last()).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem").last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    const escapes = await countHostEscapes(page);
    await page.keyboard.press("Escape");

    await expect(menu).toHaveCount(0);
    await expect(exportButton(page)).toBeFocused();
    await expect(exportButton(page)).toHaveAttribute("aria-expanded", "false");
    // As Escape acts with any modifiers.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+Escape");
    await expect(menu).toHaveCount(0);
    // A host's dialog around the Shell stays open.
    expect(await escapes()).toBe(0);
  });

  test("close again with a click on their button, and choose an item with a click", async ({
    page,
  }) => {
    await openShell(page);
    const menu = shell(page).getByRole("menu");

    await openMenu(page, "Export");
    await exportButton(page).click();
    await expect(menu).toHaveCount(0);

    // As Safari and Firefox on a Mac don't focus a button that's clicked.
    await exportFile(page, "JSON file");
    await expect(menu).toHaveCount(0);
  });

  test("close with Tab, or a press anywhere else", async ({ page }) => {
    await openShell(page);
    const menu = shell(page).getByRole("menu");

    await openMenu(page, "More");
    await page.keyboard.press("Tab");
    await expect(menu).toHaveCount(0);

    await openMenu(page, "Export");
    // On the Canvas's workspace, which keeps focus where it is.
    const area = await boxOf(canvas(page).getByTestId("workspace"));
    // Below the Selection bar, beside the email.
    await page.mouse.click(area.x + 10, area.y + 80);
    await expect(menu).toHaveCount(0);
  });

  test("close on a press on disabled Export or non-button space inside keepsFocus controls without dropping focus", async ({
    page,
  }) => {
    await openShell(page);
    const menu = shell(page).getByRole("menu");
    const more = shell(page).getByRole("button", { exact: true, name: "More" });

    // Clicking editable text closes the menu and focuses the text, not More.
    await openMenu(page, "More");
    await expect(menu).toBeVisible();
    await textBlock(page).click();
    await expect(menu).toHaveCount(0);
    await expect(textBlock(page)).toBeFocused();

    // Non-button space inside the Inspector keeps focus where it is.
    await selectRow(page, 1);
    await openMenu(page, "More");
    await expect(menu).toBeVisible();
    const panel = await boxOf(canvas(page).getByTestId("more-panel"));
    await page.mouse.click(panel.x + 6, panel.y + panel.height - 6);
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();

    // Disabled Export button while More is open on an empty email.
    await page.goto("/shell.html?refused-first");
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await openMenu(page, "More");
    await expect(menu).toBeVisible();
    await exportButton(page).click({ force: true });
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();
  });

  test("Export menu closes and keeps focus in the top bar when the email becomes empty or export actions are removed", async ({
    page,
  }) => {
    await openShell(page);
    const menu = shell(page).getByRole("menu");
    const more = shell(page).getByRole("button", { exact: true, name: "More" });

    await openMenu(page, "Export");
    await expect(menu).toBeVisible();
    await setShellValue(page, undefined);

    await expect(menu).toHaveCount(0);
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(exportButton(page)).toHaveAttribute("aria-expanded", "false");
    await expect(exportButton(page)).toBeFocused();

    await setShellValue(page, emailWith([[["Back"]]]));
    await openMenu(page, "Export");
    await expect(menu).toBeVisible();
    await shell(page).evaluate((element) => {
      element.setAttribute("actions", "import-json");
    });

    await expect(exportButton(page)).toHaveCount(0);
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();

    // Bringing export actions back leaves the menu closed.
    await shell(page).evaluate((element) => {
      element.setAttribute("actions", "export-html export-json");
    });
    await expect(exportButton(page)).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toHaveCount(0);
  });

  test("their button shows its tooltip with focus from the keyboard", async ({
    page,
  }) => {
    await openShell(page);
    await shell(page)
      .getByRole("button", { exact: true, name: "More" })
      .focus();
    // Browsers only show focus from a script after keyboard use.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");

    await expect(canvas(page).getByRole("tooltip")).toHaveText("More");
  });

  test("Alt+← and Alt+→ don't go back or forward a page from the Shell's menus or buttons", async ({
    page,
  }) => {
    await pretendPlatform(page, "Win32");
    await page.goto("/");
    await openShell(page);
    await page.goto("/shell.html?next");
    await page.goBack();
    await expect(textBlock(page)).toHaveText("Hello");
    const checkNoNav = async (target: Locator) => {
      const url = page.url();
      await target.focus();
      await expect(target).toBeFocused();
      const leftPrevented = await watchPrevented(page, "ArrowLeft");
      const rightPrevented = await watchPrevented(page, "ArrowRight");
      await page.keyboard.press("Alt+ArrowLeft");
      expect(await leftPrevented()).toBe(true);
      await page.keyboard.press("Alt+ArrowRight");
      expect(await rightPrevented()).toBe(true);
      await expect(target).toBeFocused();
      expect(page.url()).toBe(url);
    };

    const more = shell(page).getByRole("button", { exact: true, name: "More" });
    await checkNoNav(more);
    await page.keyboard.press("Enter");
    const menu = shell(page).getByRole("menu");
    await expect(menu).toBeVisible();
    await checkNoNav(menu.getByRole("menuitemradio").first());
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");

    await checkNoNav(exportButton(page));
    await page.keyboard.press("Enter");
    await checkNoNav(menu.getByRole("menuitem").first());
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");

    // Disabled Export button on an empty email.
    await page.goto("/shell.html?refused-first");
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await checkNoNav(exportButton(page));

    // Export JSON button inside the can't-save alert.
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });
    await openShell(page, "?save-key=test:cant-save-nav");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");
    const exportJsonNow = shell(page).getByRole("button", {
      exact: true,
      name: "Export JSON",
    });
    await expect(exportJsonNow).toBeVisible();
    await checkNoNav(exportJsonNow);
  });
});

test.describe("the editor's API", () => {
  test("value, mq-change, exportHtml() and exportText() behave as on <mailquilt-editor>", async ({
    page,
  }) => {
    await openShell(page);
    await focusStartOfTextBlock(page);

    await page.keyboard.type("Oh ");

    await expect(changeCount(page)).toHaveText("3");
    const { html, plainText, value } = await shell(page).evaluate(
      async (element) => {
        const host = element as MailquiltShell;
        return {
          html: await host.exportHtml(),
          plainText: host.exportText(),
          value: host.value,
        };
      }
    );
    expect(JSON.stringify(value)).toContain("Oh Hello");
    expect(html).toMatch(/<!doctype html>/iu);
    expect(html).toContain("Oh Hello");
    expect(plainText).toBe("Oh Hello");
  });

  test("uploadImage reaches the editor, and can be taken away", async ({
    page,
  }) => {
    const uploaded = "https://cdn.example/uploaded.png";
    await page
      .context()
      .route("https://cdn.example/**", (route) =>
        route.fulfill({ body: "", contentType: "image/png" })
      );
    await openShell(page);
    await shell(page).evaluate((element, url) => {
      (element as MailquiltShell).uploadImage = () => Promise.resolve({ url });
    }, uploaded);
    await addBlock(page, "Image");

    const choosing = page.waitForEvent("filechooser");
    await shell(page)
      .getByRole("button", { name: /^(?:Upload|Replace)$/u })
      .click();
    const chooser = await choosing;
    await chooser.setFiles({
      buffer: Buffer.from("x"),
      mimeType: "image/png",
      name: "photo.png",
    });

    // With an image, its URL is in More.
    await expect(await setting(page, "Image URL")).toHaveValue(uploaded);

    await shell(page).evaluate((element) => {
      (element as MailquiltShell).uploadImage = undefined;
    });

    await expect(
      shell(page).getByRole("button", { name: /^(?:Upload|Replace)$/u })
    ).toHaveCount(0);
  });

  test("mergeTags reaches the editor, and can be taken away", async ({
    page,
  }) => {
    await openShell(page);
    await shell(page).evaluate((element) => {
      (element as MailquiltShell).mergeTags = [{ name: "first_name" }];
    });
    await textBlock(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("{{");

    const picker = shell(page).getByRole("listbox", { name: "Merge Tags" });
    await expect(picker.getByRole("option")).toHaveText(["first_name"]);

    await shell(page).evaluate((element) => {
      (element as MailquiltShell).mergeTags = undefined;
    });

    await expect(picker).toHaveCount(0);
  });

  test("fonts, sender, subject, sendTest, starterEmails, savedRows and a Merge Tag's sample reach the editor", async ({
    page,
  }) => {
    const fonts = [
      {
        fallback: "Georgia, serif",
        name: "Fraunces",
        url: "https://fonts.googleapis.com/css2?family=Fraunces",
      },
    ];
    const starterEmails = [{ email: emailWith([[["Hi"]]]), name: "Letter" }];
    const footer = emailWith([[["Bye"]]]);
    const savedRows = [
      { name: "Footer", row: footer.rows[0], version: footer.version },
    ];
    await openShell(page);
    await shell(page).evaluate(
      (element, given) => {
        Object.assign(element as MailquiltShell, {
          fonts: given.fonts,
          mergeTags: [{ name: "first_name", sample: "Ana" }],
          sender: "Northbound",
          sendTest: () => Promise.resolve(),
          savedRows: given.savedRows,
          starterEmails: given.starterEmails,
          subject: "Spring roast",
        });
      },
      { fonts, savedRows, starterEmails }
    );

    const editor = shell(page).locator("mailquilt-editor");
    await expect
      .poll(() =>
        editor.evaluate((element) => {
          const {
            fonts: given,
            mergeTags,
            sender,
            sendTest,
            savedRows: saved,
            starterEmails: starters,
            subject,
          } = element as MailquiltEditor;
          return [
            given,
            mergeTags,
            sender,
            subject,
            typeof sendTest,
            starters,
            saved,
          ];
        })
      )
      .toEqual([
        fonts,
        [{ name: "first_name", sample: "Ana" }],
        "Northbound",
        "Spring roast",
        "function",
        starterEmails,
        savedRows,
      ]);
  });

  test("strings reaches the editor, and names the Shell's own buttons", async ({
    page,
  }) => {
    await openShell(page);
    await shell(page).evaluate((element) => {
      (element as MailquiltShell).strings = {
        "topBar.undo": "Annuler",
        "shell.exportHtml": "Fichier HTML",
      };
    });

    await expect(
      shell(page).getByRole("button", { exact: true, name: "Annuler" })
    ).toBeVisible();
    const menu = await openMenu(page, "Export");
    await expect(
      menu.getByRole("menuitem", { name: "Fichier HTML" })
    ).toBeVisible();
  });

  test("a message on show takes the Host app's words when strings changes", async ({
    page,
  }) => {
    await page.goto("/shell.html?refused-first");
    const message = shell(page)
      .getByRole("alert")
      .filter({ hasText: "This email couldn't be opened" });
    await expect(message).toBeVisible();

    await shell(page).evaluate((element) => {
      (element as MailquiltShell).strings = {
        "shell.cantOpen": "Cet e-mail n'a pas pu être ouvert : {reason}",
      };
    });

    await expect(
      shell(page)
        .getByRole("alert")
        .filter({ hasText: "Cet e-mail n'a pas pu être ouvert" })
    ).toBeVisible();
    await expect(message).toHaveCount(0);
  });

  test("exportHtml() works straight after the Shell is added", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const html = await page.evaluate(
      async (email) => {
        const added = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        added.value = email;
        document.body.append(added);
        return await added.exportHtml();
      },
      emailWith([[["Straight away"]]])
    );

    expect(html).toContain("Straight away");
  });

  test("exportText() works straight after the Shell is added, and both exports throw when empty", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const result = await page.evaluate(
      async (email) => {
        const withValue = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        withValue.value = email;
        document.body.append(withValue);
        const text = withValue.exportText();

        const empty = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        document.body.append(empty);
        let textError = "";
        try {
          empty.exportText();
        } catch (error) {
          textError = error instanceof Error ? error.message : String(error);
        }
        let htmlError = "";
        try {
          await empty.exportHtml();
        } catch (error) {
          htmlError = error instanceof Error ? error.message : String(error);
        }
        return { htmlError, text, textError };
      },
      emailWith([[["Straight away"]]])
    );

    expect(result.text).toContain("Straight away");
    expect(result.textError).toBe(
      "<mailquilt-shell> has no document to export"
    );
    expect(result.htmlError).toBe(
      "<mailquilt-shell> has no document to export"
    );
  });

  test("exportHtml() straight after socialIconsUrl is set uses its folder", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const email = emailWith([[[]]]);
    email.rows[0]?.columns[0]?.blocks.push({
      id: "social",
      props: { links: [{ network: "x", url: "https://x.com/shop" }] },
      type: "social",
    });
    const html = await page.evaluate(async (value) => {
      const added = document.createElement("mailquilt-shell") as MailquiltShell;
      added.socialIconsUrl = "https://icons.example/mail/";
      added.value = value;
      document.body.append(added);
      return await added.exportHtml();
    }, email);

    expect(html).toContain('src="https://icons.example/mail/x-color.png"');
  });

  test("before it starts, value is the email the editor opens", async ({
    page,
  }) => {
    await page.addInitScript(
      (email) => localStorage.setItem("test:saved", JSON.stringify(email)),
      emailWith([[["Saved"]]])
    );
    await page.goto("/shell.html");
    const email = emailWith([[["Early"]]]);

    const read = await page.evaluate((first) => {
      const unstarted = (saveKey?: string) => {
        const created = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        if (saveKey) {
          created.setAttribute("save-key", saveKey);
        }
        created.value = first;
        return created.value;
      };
      return { plain: unstarted(), saved: unstarted("test:saved") };
    }, email);

    expect(read.plain).toStrictEqual(email);
    expect(JSON.stringify(read.saved)).toContain("Saved");
  });

  test("a value set before the element is defined still opens", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const html = await page.evaluate(
      async (email) => {
        const late = document.createElement(
          "mailquilt-shell-late"
        ) as MailquiltShell;
        late.value = email;
        document.body.append(late);
        const defined = customElements.get(
          "mailquilt-shell"
        ) as typeof MailquiltShell;
        customElements.define("mailquilt-shell-late", class extends defined {});
        await late.updateComplete;
        return await late.exportHtml();
      },
      emailWith([[["Early"]]])
    );

    expect(html).toContain("Early");
  });

  test("a refused first email fires mq-error and shows its reason", async ({
    page,
  }) => {
    await page.goto("/shell.html?refused-first");

    await expect(page.getByTestId("errors")).toContainText("newer");
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await expect(textBlock(page)).toHaveCount(0);
  });

  test("a failed export says so until either export downloads, which leaves other reasons", async ({
    page,
  }) => {
    await openShell(page);
    // MJML loads on first export, so this is when that request can fail.
    await page.route("**/*.js", (route) => route.abort());

    const menu = await openMenu(page, "Export");
    await menu.getByRole("menuitem", { name: "HTML file" }).click();

    const alerts = shell(page).getByRole("alert");
    const failed = alerts.filter({ hasText: "couldn't be exported" });
    await expect(failed).toBeVisible();
    // The reason, without the name of the error it came in.
    await expect(failed).not.toContainText("TypeError");
    await page.unrouteAll();
    await importFile(page, "{not json");
    const refused = alerts.filter({ hasText: "valid JSON" });
    await expect(refused).toBeVisible();

    await exportFile(page, "JSON file");
    await expect(failed).toHaveCount(0);
    const { name, text } = await exportFile(page, "HTML file");
    expect(name).toBe("email.html");
    expect(text).toContain("Hello");
    await expect(refused).toBeVisible();
  });

  test("a refused value synchronously replaced by a valid value shows no stale refusal alert", async ({
    page,
  }) => {
    await openShell(page);
    await shell(page).evaluate(
      (element, { bad, good }) => {
        const host = element as MailquiltShell;
        host.value = bad;
        host.value = good;
      },
      {
        bad: { ...emailWith([[["Newer"]]]), version: 999 },
        good: emailWith([[["Valid"]]]),
      }
    );

    await expect(textBlock(page)).toHaveText("Valid");
    await settle(page);
    await expect(shell(page).getByRole("alert")).toHaveCount(0);
  });

  test("an in-flight HTML export is ignored after the email is replaced or the Shell disconnects", async ({
    page,
  }) => {
    let downloads = 0;
    page.on("download", () => {
      downloads += 1;
    });
    await openShell(page);
    await shell(page).evaluate((element) => {
      const pending: {
        reject: (error: Error) => void;
        resolve: (value: string) => void;
      }[] = [];
      (
        window as unknown as { __pendingExports: typeof pending }
      ).__pendingExports = pending;
      (element as MailquiltShell).exportHtml = () =>
        // oxlint-disable-next-line promise/avoid-new -- The test settles each export.
        new Promise<string>((resolve, reject) => {
          pending.push({ reject, resolve });
        });
    });

    const menu = await openMenu(page, "Export");
    await menu.getByRole("menuitem", { name: "HTML file" }).click();
    await setShellValue(page, emailWith([[["Replaced"]]]));
    await page.evaluate(() => {
      (
        window as unknown as {
          __pendingExports: { resolve: (value: string) => void }[];
        }
      ).__pendingExports
        .shift()
        ?.resolve("<!doctype html><html><body>Stale</body></html>");
    });
    await settle(page);
    expect(downloads).toBe(0);

    // Rejecting after disconnect leaves no export alert and triggers no download.
    const menuAgain = await openMenu(page, "Export");
    await menuAgain.getByRole("menuitem", { name: "HTML file" }).click();
    const detachedAlerts = await shell(page).evaluate(async (element) => {
      element.remove();
      (
        window as unknown as {
          __pendingExports: { reject: (error: Error) => void }[];
        }
      ).__pendingExports
        .shift()
        ?.reject(new Error("Export failed"));
      await Promise.resolve();
      await Promise.resolve();
      return element.shadowRoot?.querySelectorAll('[role="alert"]').length ?? 0;
    });
    expect(detachedAlerts).toBe(0);
    expect(downloads).toBe(0);
  });
});

test.describe("saving in the browser", () => {
  const key = "test:email";
  const saved = (page: Page) =>
    page.evaluate((each) => localStorage.getItem(each), key);

  test("a reload reopens the last email", async ({ page }) => {
    await openShell(page, `?save-key=${key}`);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect.poll(() => saved(page)).toContain("Saved Hello");

    await page.reload();

    await expect(textBlock(page)).toHaveText("Saved Hello");
  });

  test("on a first visit, typing stays when the host passes its first email again", async ({
    page,
  }) => {
    await openShell(page, `?save-key=${key}`);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Typed ");
    await expect(textBlock(page)).toHaveText("Typed Hello");

    // A copy, as a re-render that builds the email again would pass.
    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Typed Hello");
    // A different email still opens, as on <mailquilt-editor>.
    await setShellValue(page, emailWith([[["Other"]]]));
    await expect(textBlock(page)).toHaveText("Other");
  });

  test("on a first visit, a first email set late opens, and typing stays when it's set again", async ({
    page,
  }) => {
    await page.goto(`/shell.html?save-key=${key}&late-value`);
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Hello");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Typed ");
    await expect(textBlock(page)).toHaveText("Typed Hello");

    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Typed Hello");
  });

  test("on a first visit, a refused first email set again fires mq-error again", async ({
    page,
  }) => {
    await page.goto(`/shell.html?save-key=${key}&refused-first`);
    const errors = page.getByTestId("errors");
    await expect(errors).toContainText("newer");
    const reason = await errors.textContent();

    await setShellValue(page, {
      ...emailWith([[["Refused"]]]),
      version: 999,
    });

    await expect(errors).toHaveText(`${reason}${reason}`);
  });

  test("a reload reopens an imported email", async ({ page }) => {
    await openShell(page, `?save-key=${key}`);
    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));
    await expect(textBlock(page)).toHaveText("Imported");

    await page.reload();

    await expect(textBlock(page)).toHaveText("Imported");
  });

  test("on a first visit, an import stays when the host's first email arrives late", async ({
    page,
  }) => {
    await page.goto(`/shell.html?save-key=${key}&late-value`);
    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));
    await expect(textBlock(page)).toHaveText("Imported");

    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Imported");
  });

  test("a damaged saved email shows why, and is kept apart from the next save", async ({
    page,
  }) => {
    await page.addInitScript(
      (each) => localStorage.setItem(each, "{not json"),
      key
    );
    await openShell(page, `?save-key=${key}`);

    await expect(shell(page).getByRole("alert")).toContainText(
      "saved email couldn't be opened"
    );
    expect(await saved(page)).toBe("{not json");

    await focusStartOfTextBlock(page);
    await page.keyboard.type("New ");

    await expect.poll(() => saved(page)).toContain("New Hello");
    await expect(shell(page).getByRole("alert")).toHaveCount(0);
    expect(
      await page.evaluate(
        (each) => localStorage.getItem(`${each}:unopened`),
        key
      )
    ).toBe("{not json");
  });

  test("a second damaged saved email is kept beside the first's copy, once", async ({
    page,
  }) => {
    await page.addInitScript((each) => {
      localStorage.setItem(each, "{second");
      localStorage.setItem(`${each}:unopened`, "{first");
    }, key);
    const copies = () =>
      page.evaluate(
        (each) =>
          ["", ":2", ":3"].map((suffix) =>
            localStorage.getItem(`${each}:unopened${suffix}`)
          ),
        key
      );
    await openShell(page, `?save-key=${key}`);
    expect(await copies()).toStrictEqual(["{first", "{second", null]);

    // The same one, opened again before any change.
    await page.reload();
    await expect(textBlock(page)).toHaveText("Hello");

    expect(await copies()).toStrictEqual(["{first", "{second", null]);
  });

  test("a refused email doesn't hide why the saved email couldn't be opened", async ({
    page,
  }) => {
    await page.addInitScript(
      (each) => localStorage.setItem(each, "{not json"),
      key
    );
    await openShell(page, `?save-key=${key}`);
    const alerts = shell(page).getByRole("alert");
    await expect(alerts).toContainText("saved email couldn't be opened");

    await setShellValue(page, { ...emailWith([[["Refused"]]]), version: 999 });

    await expect(alerts.filter({ hasText: "newer" })).toBeVisible();
    await expect(
      alerts.filter({ hasText: "saved email couldn't be opened" })
    ).toBeVisible();
  });

  test("a damaged saved email that can't be copied apart isn't saved over, and says so", async ({
    page,
  }) => {
    await page.addInitScript((each) => {
      localStorage.setItem(each, "{not json");
      const { setItem: realSetItem } = Storage.prototype;
      Storage.prototype.setItem = function setItem(name, value) {
        if (name === `${each}:unopened`) {
          throw new DOMException("Full", "QuotaExceededError");
        }
        realSetItem.call(this, name, value);
      };
    }, key);
    await openShell(page, `?save-key=${key}`);

    await focusStartOfTextBlock(page);
    await page.keyboard.type("New ");

    await expect(textBlock(page)).toHaveText("New Hello");
    await expect(shell(page).getByRole("alert")).toContainText("can't save");
    expect(await saved(page)).toBe("{not json");
  });

  test("says it can't save when storage is full, until it can again", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const { setItem } = Storage.prototype;
      Object.assign(window, {
        makeRoom: () => {
          Storage.prototype.setItem = setItem;
        },
      });
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });
    await openShell(page, `?save-key=${key}`);

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");

    await expect(shell(page).getByRole("alert")).toContainText("can't save");
    await expect(shell(page).getByRole("alert")).toContainText(
      "Export it as JSON"
    );
    await expect(textBlock(page)).toHaveText("Unsaved Hello");

    await page.evaluate(() =>
      (window as unknown as { makeRoom: () => void }).makeRoom()
    );
    await page.keyboard.type("Saved ");

    await expect.poll(() => saved(page)).toContain("Unsaved Saved Hello");
    await expect(shell(page).getByRole("alert")).toHaveCount(0);
  });

  test("says Saved only once the email it shows is saved", async ({ page }) => {
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    // The host's first email, which nothing has saved yet.
    await expect(status).toHaveCount(0);

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect(status).toHaveText("Saved");
    // A controlled host sets the email it already shows, which changes nothing.
    await shell(page).evaluate((element) => {
      const shellElement = element as MailquiltShell;
      shellElement.value = structuredClone(shellElement.value);
    });
    await expect(status).toHaveText("Saved");
    await setShellValue(page, emailWith([[["Other"]]]));
    await expect(status).toHaveCount(0);

    await page.reload();
    await expect(textBlock(page)).toHaveText("Saved Hello");
    await expect(status).toHaveText("Saved");
  });

  test("after a refused value, edits show Not saved, clear the refusal, update Export, and don't overwrite what's saved", async ({
    page,
  }) => {
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect(status).toHaveText("Saved");
    const keptBefore = await saved(page);
    const since = await changesSince(page);

    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await expect(status).toHaveCount(0);
    await expect(textBlock(page)).toHaveText("Saved Hello");

    // Subsequent edits clear the refusal notice, mark Not saved, and withhold
    // mq-change and localStorage writes without triggering the storage-failure banner.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(shell(page).getByRole("alert")).toHaveCount(0);
    await expect(status).toHaveText("Not saved");
    await expect(status).toHaveAttribute("data-failed", "");
    expect(await saved(page)).toBe(keptBefore);
    await since(0);

    // Export availability tracks emptying and restoring the email while refused.
    await selectRow(page, 1);
    await page.keyboard.press("Delete");
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(exportButton(page)).toHaveAccessibleDescription(
      "Add something to the email first"
    );
    expect(await saved(page)).toBe(keptBefore);
    await since(0);

    await shell(page)
      .getByRole("button", { exact: true, name: "Add 100 Row" })
      .click();
    await expect(exportButton(page)).not.toHaveAttribute("aria-disabled");
    await expect(exportButton(page)).toHaveAccessibleDescription("");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(exportButton(page)).not.toHaveAttribute("aria-disabled");
    await expect(status).toHaveText("Not saved");
    expect(await saved(page)).toBe(keptBefore);
    await since(0);

    // Another refused value brings the refusal alert back and keeps Not saved.
    await setShellValue(page, {
      ...emailWith([[["Newer again"]]]),
      version: 999,
    });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await expect(status).toHaveText("Not saved");

    // Accepting the current edited document clears Not saved without calling it Saved yet.
    await shell(page).evaluate((element) => {
      const shellElement = element as MailquiltShell;
      shellElement.value = structuredClone(shellElement.value);
    });
    await expect(status).toHaveCount(0);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("!");
    await since(1);
    await expect.poll(() => saved(page)).toContain("!Edited Saved Hello");
    await expect(status).toHaveText("Saved");
  });

  test("importing a valid JSON file equal to the open email after a refused value clears the refusal and saves", async ({
    page,
  }) => {
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    const currentJson = await shell(page).evaluate((element) =>
      JSON.stringify((element as MailquiltShell).value)
    );
    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    const since = await changesSince(page);

    await importFile(page, currentJson);

    await expect(shell(page).getByRole("alert")).toHaveCount(0);
    await expect(status).toHaveText("Saved");
    await since(1);
    await expect.poll(() => saved(page)).toContain("Hello");

    // Subsequent edits emit mq-change and save normally.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("After ");
    await expect.poll(() => saved(page)).toContain("After Hello");
    await expect(status).toHaveText("Saved");
  });

  test("restoring the already-saved email after a refused value shows Saved again", async ({
    page,
  }) => {
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect(status).toHaveText("Saved");

    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await expect(status).toHaveCount(0);

    // No edits occurred, so setting the saved email again restores Saved.
    await shell(page).evaluate((element) => {
      const host = element as MailquiltShell;
      host.value = structuredClone(host.value);
    });
    await expect(status).toHaveText("Saved");
  });

  test("switching save-key to an empty key while refused keeps Not saved status", async ({
    page,
  }) => {
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");
    await expect(status).toHaveText("Not saved");

    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:empty-refused-key");
    });

    await expect(status).toHaveText("Not saved");
  });

  test("keeps saying it can't save while showing another reason", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
    });
    await openShell(page, `?save-key=${key}`);

    await importFile(page, "{not json");

    const alerts = shell(page).getByRole("alert");
    await expect(alerts.filter({ hasText: "valid JSON" })).toBeVisible();
    await expect(alerts.filter({ hasText: "can't save" })).toBeVisible();
  });

  test("stops saying it can't save when save-key changes or is removed", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });
    await openShell(page, `?save-key=${key}`);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");
    const alert = shell(page).getByRole("alert");
    await expect(alert).toContainText("can't save");

    await shell(page).evaluate((element) =>
      element.setAttribute("save-key", "test:other")
    );
    await expect(alert).toHaveCount(0);
    await page.keyboard.type("Again ");
    await expect(alert).toContainText("can't save");

    await shell(page).evaluate((element) =>
      element.removeAttribute("save-key")
    );
    await expect(alert).toHaveCount(0);
  });

  test("removing save-key stops the saving", async ({ page }) => {
    await openShell(page, `?save-key=${key}`);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect.poll(() => saved(page)).toContain("Saved Hello");

    await shell(page).evaluate((element) =>
      element.removeAttribute("save-key")
    );
    await page.keyboard.type("Unsaved ");

    await expect(textBlock(page)).toHaveText("Saved Unsaved Hello");
    await settle(page);
    expect(await saved(page)).toContain("Saved Hello");
    expect(await saved(page)).not.toContain("Unsaved");
  });

  test("without a save key, nothing is stored", async ({ page }) => {
    await page.addInitScript(() => {
      const touched: string[] = [];
      (window as unknown as { touched: string[] }).touched = touched;
      const { getItem: realGetItem, setItem: realSetItem } = Storage.prototype;
      Storage.prototype.getItem = function getItem(name) {
        touched.push(`get ${name}`);
        return realGetItem.call(this, name);
      };
      Storage.prototype.setItem = function setItem(name, value) {
        touched.push(`set ${name}`);
        realSetItem.call(this, name, value);
      };
    });
    await openShell(page);

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Oh ");
    await expect(textBlock(page)).toHaveText("Oh Hello");
    const menu = await openMenu(page, "More");
    await menu.getByRole("menuitemradio", { name: /^Hide/u }).click();
    await settle(page);

    expect(
      await page.evaluate(
        () => (window as unknown as { touched: string[] }).touched
      )
    ).toStrictEqual([]);
  });
});

test.describe("a saved email standing in for the host's", () => {
  const key = "test:email";
  const saveFirst = async (page: Page) => {
    await page.addInitScript(
      ({ each, email }) => localStorage.setItem(each, JSON.stringify(email)),
      { each: key, email: emailWith([[["Saved"]]]) }
    );
  };

  test("stays when the host passes its first email again", async ({ page }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}`);
    await expect(textBlock(page)).toHaveText("Saved");

    // A copy, as a re-render that builds the email again would pass.
    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Saved");
  });

  test("stays when the host sets nothing before its first email", async ({
    page,
  }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}&late-value`);
    await expect(textBlock(page)).toHaveText("Saved");

    // Null too, as JSON.parse gives for nothing saved.
    await setShellValue(page, null);
    await expect(textBlock(page)).toHaveText("Saved");
    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Saved");
  });

  test("opens without firing mq-change", async ({ page }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}`);
    await expect(textBlock(page)).toHaveText("Saved");

    // One change of the person's own, so any before it would be counted too.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("O");

    await expect(changeCount(page)).toHaveText("1");
  });

  test("stays when save-key is removed and the host passes its first email again", async ({
    page,
  }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}`);
    await expect(textBlock(page)).toHaveText("Saved");

    await shell(page).evaluate(async (element) => {
      element.removeAttribute("save-key");
      await (element as MailquiltShell).updateComplete;
    });
    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Saved");
  });

  test("gives way to a different email set straight after exportHtml()", async ({
    page,
  }) => {
    await saveFirst(page);
    await page.goto("/shell.html");
    const opened = await page.evaluate(
      async ({ each, first, other }) => {
        const added = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        added.setAttribute("save-key", each);
        added.value = first;
        document.body.append(added);
        const exporting = added.exportHtml();
        added.value = other;
        await exporting;
        await added.updateComplete;
        return JSON.stringify(added.value);
      },
      {
        each: key,
        first: emailWith([[["Hello"]]]),
        other: emailWith([[["Other"]]]),
      }
    );

    expect(opened).toContain("Other");
  });

  test("opens when save-key is set after exportHtml() started the Shell", async ({
    page,
  }) => {
    await saveFirst(page);
    await page.goto("/shell.html");
    const opened = await page.evaluate(
      async ({ each, first }) => {
        const added = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        added.value = first;
        document.body.append(added);
        const exporting = added.exportHtml();
        added.setAttribute("save-key", each);
        await exporting;
        await added.updateComplete;
        return JSON.stringify(added.value);
      },
      { each: key, first: emailWith([[["Hello"]]]) }
    );

    expect(opened).toContain("Saved");
  });

  test("stays when it opened from a new save-key and the host passes its email again", async ({
    page,
  }) => {
    await saveFirst(page);
    await openShell(page);
    await shell(page).evaluate(
      (element, each) => element.setAttribute("save-key", each),
      key
    );
    await expect(textBlock(page)).toHaveText("Saved");

    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Saved");
  });

  test("gives way to nothing from the host, which empties the editor", async ({
    page,
  }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}`);
    await expect(textBlock(page)).toHaveText("Saved");

    await setShellValue(page, undefined);

    await expect(textBlock(page)).toHaveCount(0);
  });

  test("gives way to a different email from the host", async ({ page }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}`);
    await expect(textBlock(page)).toHaveText("Saved");

    await setShellValue(page, emailWith([[["Other"]]]));
    await expect(textBlock(page)).toHaveText("Other");
    // The host can go back to its first email once it has opened another.
    await setShellValue(page, emailWith([[["Hello"]]]));

    await expect(textBlock(page)).toHaveText("Hello");
  });
});

test("a new save-key opens the email saved under it, or keeps the current one", async ({
  page,
}) => {
  await page.addInitScript(
    (email) => {
      localStorage.setItem("test:second", JSON.stringify(email));
      localStorage.setItem("test:damaged", "{not json");
    },
    emailWith([[["Second"]]])
  );
  await openShell(page, "?save-key=test:first");
  const savedUnder = (key: string) =>
    page.evaluate((each) => localStorage.getItem(each), key);
  const setSaveKey = (key: string) =>
    shell(page).evaluate(
      (element, each) => element.setAttribute("save-key", each),
      key
    );

  await setSaveKey("test:second");
  await expect(textBlock(page)).toHaveText("Second");
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Oh ");
  await expect.poll(() => savedUnder("test:second")).toContain("Oh Second");

  // With nothing saved under it, the current email stays, and is saved there
  // from its next change.
  await setSaveKey("test:third");
  await expect(textBlock(page)).toHaveText("Oh Second");
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Third ");
  await expect
    .poll(() => savedUnder("test:third"))
    .toContain("Third Oh Second");

  // A damaged one says so, and is kept apart from the next save.
  await setSaveKey("test:damaged");
  await expect(shell(page).getByRole("alert")).toContainText(
    "saved email couldn't be opened"
  );
  await expect(textBlock(page)).toHaveText("Third Oh Second");
  expect(await savedUnder("test:damaged:unopened")).toBe("{not json");

  // That message was about the key before.
  await setSaveKey("test:second");
  await expect(textBlock(page)).toHaveText("Oh Second");
  await expect(shell(page).getByRole("alert")).toHaveCount(0);
});

test.describe("look", () => {
  // On this page, as the editor's own test page loads Tailwind, whose reset
  // hides anything hidden whatever its own styles say.
  test("hidden hides it, and <mailquilt-editor> too", async ({ page }) => {
    await openShell(page);

    await page.evaluate(
      (email) => {
        const editor = document.createElement("mailquilt-editor");
        editor.dataset.testid = "alone";
        editor.value = email;
        document.body.append(editor);
        for (const element of [
          editor,
          document.querySelector("mailquilt-shell"),
        ]) {
          element?.setAttribute("hidden", "");
        }
      },
      emailWith([[["Alone"]]])
    );

    await expect(shell(page)).toBeHidden();
    await expect(page.getByTestId("alone")).toBeHidden();
  });

  test("fills the space the host gives it, the editor's top bar its header", async ({
    page,
  }) => {
    await openShell(page);

    const editor = shell(page).locator("mailquilt-editor");
    const boxes = {
      editor: await boxWithEdges(editor),
      frame: await boxWithEdges(page.getByTestId("frame")),
      header: await boxWithEdges(header(page)),
      // The editor itself stretches, so its Canvas runs to the bottom.
      workspace: await boxWithEdges(editor.getByTestId("workspace")),
    };

    expect(boxes.header.top).toBe(boxes.frame.top);
    expect(boxes.header.width).toBe(boxes.frame.width);
    expect(boxes.editor.top).toBe(boxes.frame.top);
    expect(boxes.workspace.top).toBe(boxes.header.bottom);
    expect(boxes.editor.bottom).toBe(boxes.frame.bottom);
    expect(boxes.workspace.bottom).toBe(boxes.frame.bottom);
  });

  test("with its bottom below the window, editing doesn't scroll the page", async ({
    page,
  }) => {
    // The 700px Shell's bottom, with the floating toolbar, is below the window.
    await page.setViewportSize({ height: 500, width: 1280 });
    await openShell(page);
    const editor = shell(page).locator("mailquilt-editor");
    const pageScroll = () => page.evaluate(() => window.scrollY);

    // A Block added from the Add panel, which focus goes into.
    await editor.getByRole("button", { exact: true, name: "Add" }).click();
    await editor
      .getByTestId("add-panel")
      .getByRole("button", { name: "Add Text Block" })
      .click();
    await expect(textBlock(page)).toHaveCount(2);
    expect(await pageScroll()).toBe(0);

    // A click on the workspace, with the new Block selected.
    const area = await boxOf(editor.getByTestId("workspace"));
    // Below the Selection bar, beside the email.
    await page.mouse.click(area.x + 10, area.y + 80);
    await expect(editor.locator('[aria-current="true"]')).toHaveCount(0);
    expect(await pageScroll()).toBe(0);
  });

  test("a Block shown after a change brings the Selection bar into view with it, where the page scrolled the Shell's top away", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 500, width: 1280 });
    await page.goto("/shell.html?long");
    // As the site's own pages scroll.
    await page.addStyleTag({ content: "html { scroll-behavior: smooth }" });
    await textBlock(page).nth(2).click();
    await page.keyboard.press("Escape");
    await page.evaluate(() =>
      window.scrollTo({ behavior: "instant", top: document.body.scrollHeight })
    );
    const editor = shell(page).locator("mailquilt-editor");
    const panelTop = async () => {
      const { y } = await boxOf(editor.getByTestId("more-panel"));
      return y;
    };
    expect(await panelTop()).toBeLessThan(0);

    // Moved, so it's scrolled into view.
    await page.keyboard.press("Alt+ArrowDown");

    await expect(
      editor.getByTestId("email").locator('[aria-current="true"]')
    ).toBeInViewport();
    await expect.poll(panelTop).toBeGreaterThanOrEqual(0);
  });

  test("a long email keeps the whole Add panel in view", async ({ page }) => {
    await page.goto("/shell.html?long");
    await expect(textBlock(page).first()).toBeVisible();
    await openAddPanel(page);

    const panel = await boxWithEdges(addPanel(page));
    const frameBox = await boxWithEdges(page.getByTestId("frame"));

    expect(panel.bottom).toBeLessThanOrEqual(frameBox.bottom);
  });

  // Moving it stops the observer that sizes the Add panel, and starts it again.
  test("moved and put back, it still keeps the Add panel in view", async ({
    page,
  }) => {
    await page.goto("/shell.html?long");
    await expect(textBlock(page).first()).toBeVisible();
    await openAddPanel(page);

    await shell(page).evaluate((element) => {
      const parent = element.parentElement;
      element.remove();
      parent?.append(element);
    });
    await expect(textBlock(page).first()).toBeVisible();
    // A smaller space after the move, which only a running observer sees.
    await page.getByTestId("frame").evaluate((frame) => {
      frame.style.height = "500px";
    });

    await expect
      .poll(async () => {
        const panel = await boxWithEdges(addPanel(page));
        const frameBox = await boxWithEdges(page.getByTestId("frame"));
        return panel.bottom <= frameBox.bottom;
      })
      .toBe(true);
  });

  test("a tooltip follows its button as the Shell scrolls", async ({
    page,
  }) => {
    await page.goto("/shell.html?long");
    await expect(textBlock(page).first()).toBeVisible();
    // The format bar's first button, which scrolls with the text.
    await textBlock(page).nth(1).click();
    await page.keyboard.press("Alt+F10");
    // There and back, so the browser shows focus from the keyboard.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    const tooltip = canvas(page).getByRole("tooltip");
    await expect(tooltip).toBeVisible();
    const before = await boxWithEdges(tooltip);

    await shell(page).evaluate((element) => {
      const body = element.shadowRoot?.querySelector('[data-testid="body"]');
      if (body) {
        body.scrollTop += 40;
      }
    });

    await expect
      .poll(async () => {
        const { top } = await boxWithEdges(tooltip);
        return Math.round(top);
      })
      .toBe(Math.round(before.top - 40));
  });

  test("a token set on the Shell restyles its header and the editor", async ({
    page,
  }) => {
    await openShell(page);
    await expect(header(page)).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)"
    );

    await shell(page).evaluate((element) => {
      (element as HTMLElement).style.setProperty(
        "--mq-color-surface",
        "rgb(1, 2, 3)"
      );
    });

    await expect(header(page)).toHaveCSS("background-color", "rgb(1, 2, 3)");
    await openAddPanel(page);
    await expect(addPanel(page)).toHaveCSS("background-color", "rgb(1, 2, 3)");
  });

  test("theme on the Shell darkens its header and the editor inside", async ({
    page,
  }) => {
    await openShell(page);
    const editor = shell(page).locator("mailquilt-editor");

    await shell(page).evaluate((element) => {
      element.setAttribute("theme", "dark");
    });

    await expect(header(page)).toHaveCSS("background-color", "rgb(21, 22, 26)");
    await openAddPanel(page);
    await expect(addPanel(page)).toHaveCSS(
      "background-color",
      "rgb(21, 22, 26)"
    );
    // So what the editor draws from its own theme, not a token, is dark too.
    await expect(editor).toHaveAttribute("theme", "dark");
  });
});

test("shows the dragging cursor over the Shell during a drag", async ({
  page,
}) => {
  await openShell(page);
  const button = exportButton(page);
  const cursor = () =>
    button.evaluate((element) => getComputedStyle(element).cursor);
  const usual = await cursor();
  await openAddPanel(page);

  await pickUp(page, palette(page, "Text"));
  await expect.poll(cursor).toBe("grabbing");
  await page.keyboard.press("Escape");
  await letGo(page);

  await expect.poll(cursor).toBe(usual);
});

test("a file dropped on the Shell's name doesn't open in the page, and one on the canvas is uploaded", async ({
  page,
}) => {
  await openShell(page);
  await shell(page).evaluate((element) => {
    (element as MailquiltShell).uploadImage = () =>
      Promise.resolve({ url: "https://cdn.example/uploaded.png" });
  });

  await expect(
    dropFileOn(shell(page).locator('[part="heading"]'))
  ).resolves.toBe("refused");
  await expect(dropFileOn(shell(page).getByTestId("workspace"))).resolves.toBe(
    "taken"
  );
});

const setTheme = (page: Page, theme: string) =>
  shell(page).evaluate((element, chosen) => {
    element.setAttribute("theme", chosen);
  }, theme);

for (const theme of ["light", "dark"] as const) {
  test.describe(`accessibility in the ${theme} theme`, () => {
    // The Export menu fades in, and WebKit in CI has stopped a fade partway
    // until the page was next drawn. Reduced motion turns the fade off.
    test.use({ reducedMotion: "reduce" });

    test("meets WCAG 2.2 AA, with a message showing", async ({ page }) => {
      await page.goto("/shell.html?refused-first");
      await setTheme(page, theme);
      await expect(shell(page).getByRole("alert")).toBeVisible();

      expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    });

    test("meets WCAG 2.2 AA with the Export menu open and its save status", async ({
      page,
    }) => {
      await openShell(page, "?save-key=test:email");
      await setTheme(page, theme);
      await focusStartOfTextBlock(page);
      await page.keyboard.type("Oh ");
      const status = shell(page).locator('[part="status"]');
      await expect(status).toBeVisible();
      await expect(status).toHaveText("Saved");
      const menu = await openMenu(page, "Export");
      // Once it has grown in, as text that's fading in has less contrast.
      await expect(menu).toHaveCSS("opacity", "1");

      expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    });
  });
}

test.describe("laid out for a phone", () => {
  test("keeps the Selection bar at the bottom of the space it's given", async ({
    page,
  }) => {
    await page.goto("/shell.html?narrow");
    // A long email, which scrolls in the Shell under the top bar.
    await setShellValue(
      page,
      emailWith(Array.from({ length: 12 }, (_, index) => [[`Block ${index}`]]))
    );
    const bar = shell(page).getByTestId("selection-bar");
    await expect(bar).toContainText("Email");
    await expect(bar).toContainText("Edit");

    const barBox = await boxWithEdges(bar);
    const frameBox = await boxWithEdges(page.getByTestId("frame"));

    expect(barBox.bottom).toBeLessThanOrEqual(frameBox.bottom);
    expect(barBox.bottom).toBeGreaterThan(frameBox.bottom - 24);
  });

  test("phone menu omits the export-disabled description when no export actions are shown", async ({
    page,
  }) => {
    await page.goto("/shell.html?narrow&actions=import-json&refused-first");
    await expect(shell(page).getByRole("alert")).toContainText("newer");

    await topMenuButton(page).click();
    await expect(sheet(page, /^Email/u)).toBeVisible();
    const phoneActions = canvas(page).locator('[slot="phone-menu-actions"]');
    await expect(
      phoneActions.getByRole("button", {
        exact: true,
        name: "Export HTML file",
      })
    ).toHaveCount(0);
    await expect(
      phoneActions.getByText("Add something to the email first")
    ).toHaveCount(0);

    await shell(page).evaluate((element) => {
      element.setAttribute("actions", "export-html import-json");
    });
    const exportHtml = phoneActions.getByRole("button", {
      exact: true,
      name: "Export HTML file",
    });
    await expect(exportHtml).toHaveAttribute("aria-disabled", "true");
    await expect(exportHtml).toHaveAccessibleDescription(
      "Add something to the email first"
    );
  });
});

test.describe("what isn't on the device being viewed", () => {
  test("shows as chosen in More, which the Shell keeps where it has a save key", async ({
    page,
  }) => {
    await openShell(page, "?save-key=test:email");
    const email = emailWith([[["Hello"]], [["Phones"]]]);
    await shell(page).evaluate(
      (element, value) => {
        (element as MailquiltShell).value = value;
      },
      {
        ...email,
        rows: email.rows.map((row, index) =>
          index === 1 ? { ...row, props: { showOn: "phone" } } : row
        ),
      }
    );
    const strip = shell(page).getByTestId("away-strip");
    await expect(strip).toHaveText("Row 2 · Phones only");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("test:email") ?? ""))
      .toContain("Saved Hello");

    const menu = await openMenu(page, "More");
    await expect(
      menu.getByRole("menuitemradio", { name: /^Fold/u })
    ).toHaveAttribute("aria-checked", "true");
    await menu.getByRole("menuitemradio", { name: /^Hide/u }).click();

    await expect(strip).toHaveCount(0);
    await page.reload();
    await expect(textBlock(page).first()).toHaveText("Saved Hello");
    await expect(strip).toHaveCount(0);
    const reopened = await openMenu(page, "More");
    await expect(
      reopened.getByRole("menuitemradio", { name: /^Hide/u })
    ).toHaveAttribute("aria-checked", "true");
    await reopened.getByRole("menuitemradio", { name: /^Fold/u }).click();
    await expect(strip).toHaveText("Row 2 · Phones only");
  });

  test("loads the kept choice when save-key is set after the Shell opens", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("mailquilt:not-on-device", "hide")
    );
    await openShell(page);
    const email = emailWith([[["Hello"]], [["Phones"]]]);
    await shell(page).evaluate(
      (element, value) => {
        (element as MailquiltShell).value = value;
      },
      {
        ...email,
        rows: email.rows.map((row, index) =>
          index === 1 ? { ...row, props: { showOn: "phone" } } : row
        ),
      }
    );
    const strip = shell(page).getByTestId("away-strip");
    await expect(strip).toHaveText("Row 2 · Phones only");
    const before = await openMenu(page, "More");
    await expect(
      before.getByRole("menuitemradio", { name: /^Fold/u })
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:late");
    });

    await expect(strip).toHaveCount(0);
    const after = await openMenu(page, "More");
    await expect(
      after.getByRole("menuitemradio", { name: /^Hide/u })
    ).toHaveAttribute("aria-checked", "true");
  });
});

test("choosing what isn't on the device never replaces an email saved under the same key", async ({
  page,
}) => {
  await openShell(page, "?save-key=mailquilt:not-on-device");
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Kept ");
  const savedEmail = () =>
    page.evaluate(() => localStorage.getItem("mailquilt:not-on-device"));
  await expect.poll(savedEmail).toContain("Kept Hello");

  const menu = await openMenu(page, "More");
  await menu.getByRole("menuitemradio", { name: /^Hide/u }).click();

  expect(await savedEmail()).toContain("Kept Hello");
});

test.describe("parts", () => {
  test("name the frame and each piece of the header and the messages", async ({
    page,
  }) => {
    await page.goto("/shell.html?refused-first");
    await expect(shell(page).getByRole("alert")).toBeVisible();

    const parts = await shell(page).evaluate((element) =>
      [...(element.shadowRoot?.querySelectorAll("[part]") ?? [])].map((each) =>
        each.getAttribute("part")
      )
    );

    expect(parts).toStrictEqual([
      "frame",
      "heading",
      "actions",
      "import-json",
      "export",
      "export-html",
      "export-json",
      "messages",
      "message",
    ]);
    // The top bar is the editor's, and still the Shell's header part.
    await page.addStyleTag({
      content: "mailquilt-shell::part(header) { background: rgb(1, 2, 3) }",
    });
    await expect(header(page)).toHaveCSS("background-color", "rgb(1, 2, 3)");
  });
});
