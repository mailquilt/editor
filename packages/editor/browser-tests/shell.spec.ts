import { readFile } from "node:fs/promises";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import type { MailquiltEditor, MailquiltShell } from "../src/index.js";
import {
  addPanel,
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
  openAddPanel,
  palette,
  pickUp,
  pretendPlatform,
  selectRow,
  settle,
  test,
  textBlock,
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
  test("shows only named actions in the Shell's order, handles empty actions, and ignores unknown names", async ({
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
    await page.keyboard.press("Escape");

    await shell(page).evaluate((element) => {
      element.setAttribute("actions", "");
    });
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
    const filtered = await openMenu(page, "Export");
    await expect(filtered.getByRole("menuitem")).toHaveText([/JSON file/u]);
  });
});

test.describe("moving an email with JSON", () => {
  test(
    "an exported email comes back when imported, while importing the open email isn't a change",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openShell(page);
      await focusStartOfTextBlock(page);
      await page.keyboard.type("Exported ");
      const { name, text } = await exportFile(page, "JSON file");
      expect(name).toBe("email.json");
      // Formatted, so a person can read it.
      expect(text).toContain('\n  "kind": "blocks"');

      const expectChanges = await changesSince(page);
      await shell(page).evaluate((element) => {
        (element as MailquiltShell).addEventListener(
          "mq-change",
          ({ detail }) => {
            (window as unknown as { changed: unknown }).changed =
              detail.document;
          }
        );
      });

      // Importing the open email is a no-op; a later real change counts as 1.
      await importFile(page, text);
      await importFile(page, JSON.stringify(emailWith([[["Later"]]])));
      await expect(textBlock(page)).toHaveText("Later");
      await expectChanges(1);

      await importFile(page, text);

      await expect(textBlock(page)).toHaveText("Exported Hello");
      // The host hears an import, as it would any other change, with the email.
      await expectChanges(2);
      expect(
        await page.evaluate(
          () => (window as unknown as { changed: unknown }).changed
        )
      ).toStrictEqual(JSON.parse(text));
    }
  );

  test("a slow JSON import finishing after a newer import, user edit, or host value is ignored", async ({
    page,
  }) => {
    const key = "test:import-race-newer";
    await openShell(page, `?save-key=${key}`);
    const resolveImport = await stubImportReads(page);

    // Superseded by a newer import.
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

    // Superseded by a user edit.
    await importFile(page, "ignored-by-stub-3");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(textBlock(page)).toHaveText("Edited Fresh 2");
    await resolveImport(2, JSON.stringify(emailWith([[["Stale edit"]]])));
    await settle(page);
    await expect(textBlock(page)).toHaveText("Edited Fresh 2");

    // Superseded by the host setting a new value.
    await importFile(page, "ignored-by-stub-4");
    await setShellValue(page, emailWith([[["Host"]]]));
    await expect(textBlock(page)).toHaveText("Host");
    await resolveImport(3, JSON.stringify(emailWith([[["Stale host"]]])));
    await settle(page);
    await expect(textBlock(page)).toHaveText("Host");
  });

  test("a slow JSON import finishing after save-key changes or the Shell disconnects is ignored", async ({
    page,
  }) => {
    await openShell(page, "?save-key=test:import-race-key");
    const resolveImport = await stubImportReads(page);

    await importFile(page, "ignored-by-stub-key");
    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:import-other");
    });
    await resolveImport(0, JSON.stringify(emailWith([[["Stale key"]]])));
    await settle(page);

    await expect(textBlock(page)).toHaveText("Hello");
    expect(
      await page.evaluate(() => localStorage.getItem("test:import-other"))
    ).toBeNull();

    // Disconnecting the Shell before an import finishes also drops it.
    await importFile(page, "ignored-by-stub-disconnect");
    const detachedValue = await shell(page).evaluate(
      async (element, staleJson) => {
        element.remove();
        (
          window as unknown as {
            __pendingImports: { resolve: (text: string) => void }[];
          }
        ).__pendingImports[1]?.resolve(staleJson);
        await Promise.resolve();
        await Promise.resolve();
        return JSON.stringify((element as MailquiltShell).value);
      },
      JSON.stringify(emailWith([[["Stale detached"]]]))
    );

    expect(detachedValue).toContain("Hello");
    expect(
      await page.evaluate(() => localStorage.getItem("test:import-other"))
    ).toBeNull();
  });

  test(
    "an import with a link that isn't allowed is refused, and keeps the current email",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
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
    }
  );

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

  test("a refused import clears the file input, re-announces the same reason, and clears on a good file or edit", async ({
    page,
  }) => {
    await openShell(page);
    const { text } = await exportFile(page, "JSON file");

    await importFile(page, "{not json");
    const alert = shell(page).getByRole("alert");
    await expect(alert).toContainText("valid JSON");
    // A browser only reports a choice that differs from the input's value.
    await expect(shell(page).getByTestId("file-input")).toHaveValue("");

    await alert.evaluate((element) => {
      element.dataset.seen = "true";
    });
    await importFile(page, "{not json");
    await expect(alert).toContainText("valid JSON");
    await expect(alert).not.toHaveAttribute("data-seen");

    await importFile(page, text);
    await expect(alert).toHaveCount(0);

    await importFile(page, "{not json");
    await expect(alert).toBeVisible();
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(alert).toHaveCount(0);
  });

  test("a multi-error refusal floats without shifting the email, expands details, dismisses, and clears on synchronous valid replacement", async ({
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

    // A refused value synchronously replaced by a valid value shows no stale refusal alert.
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

  test("with no email, refused first email fires mq-error, Export is off and says why, and downloads nothing", async ({
    page,
  }) => {
    let downloads = 0;
    page.on("download", () => {
      downloads += 1;
    });
    await page.goto("/shell.html?refused-first");
    await expect(page.getByTestId("errors")).toContainText("newer");
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await expect(textBlock(page)).toHaveCount(0);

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
});

test.describe("the menus", () => {
  test(
    "open from the keyboard, go along with the arrow keys, and close with Escape or Tab",
    { tag: "@cross-browser" },
    async ({ page }) => {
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
      await expect(exportButton(page)).toHaveAttribute(
        "aria-expanded",
        "false"
      );
      // As Escape acts with any modifiers.
      await page.keyboard.press("Enter");
      await page.keyboard.press("Shift+Escape");
      await expect(menu).toHaveCount(0);
      // A host's dialog around the Shell stays open.
      expect(await escapes()).toBe(0);

      // Tab closes an open menu too.
      await openMenu(page, "More");
      await page.keyboard.press("Tab");
      await expect(menu).toHaveCount(0);
    }
  );

  test(
    "toggle and choose items by click, and close on outside presses without dropping focus",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openShell(page);
      const menu = shell(page).getByRole("menu");
      const more = shell(page).getByRole("button", {
        exact: true,
        name: "More",
      });

      // Clicking the trigger again closes it, and choosing an item works even
      // where Safari and Firefox on a Mac don't focus a clicked button.
      await openMenu(page, "Export");
      await exportButton(page).click();
      await expect(menu).toHaveCount(0);
      await exportFile(page, "JSON file");
      await expect(menu).toHaveCount(0);

      // On the Canvas's workspace, which keeps focus where it is.
      await openMenu(page, "Export");
      const area = await boxOf(canvas(page).getByTestId("workspace"));
      await page.mouse.click(area.x + 10, area.y + 80);
      await expect(menu).toHaveCount(0);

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
    }
  );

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

  test(
    "Alt+← and Alt+→ don't go back or forward a page from the Shell's menus or buttons",
    { tag: "@cross-browser" },
    async ({ page }) => {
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

      const more = shell(page).getByRole("button", {
        exact: true,
        name: "More",
      });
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
    }
  );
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

  test("host properties and collaboration methods reach the editor and can be cleared", async ({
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
    const presence = [
      { color: "#2563eb", name: "Shell Peer", userId: "u-peer" },
    ];
    const comments = [
      {
        createdAt: "2026-01-01T00:00:00.000Z",
        id: "t-1",
        messages: [
          {
            author: { id: "u-1", name: "Ada" },
            body: "Check copy",
            createdAt: "2026-01-01T00:00:00.000Z",
            id: "m-1",
          },
        ],
        resolved: false,
        target: { kind: "email" as const },
      },
    ];
    await openShell(page);
    const collab = await shell(page).evaluate(
      (element, given) => {
        const host = element as MailquiltShell;
        const aiStub = {
          extractEmailStyle: () =>
            Promise.resolve({
              code: "aborted" as const,
              message: "stub",
              ok: false as const,
              retryable: false,
            }),
          fixProblem: () =>
            Promise.resolve({
              code: "aborted" as const,
              message: "stub",
              ok: false as const,
              retryable: false,
            }),
          generateEmail: () =>
            Promise.resolve({
              code: "aborted" as const,
              message: "stub",
              ok: false as const,
              retryable: false,
            }),
          proposeEdits: () =>
            Promise.resolve({
              code: "aborted" as const,
              message: "stub",
              ok: false as const,
              retryable: false,
            }),
          rewriteText: () =>
            Promise.resolve({
              code: "aborted" as const,
              message: "stub",
              ok: false as const,
              retryable: false,
            }),
        };
        Object.assign(host, {
          ai: aiStub,
          comments: given.comments,
          fonts: given.fonts,
          media: { list: () => Promise.resolve({ items: [] }) },
          mergeTags: [{ name: "first_name", sample: "Ana" }],
          pickImage: () => Promise.resolve(null),
          presence: given.presence,
          savedRows: given.savedRows,
          saveRow: () => Promise.resolve(),
          sender: "Northbound",
          sendTest: () => Promise.resolve(),
          starterEmails: given.starterEmails,
          subject: "Spring roast",
          uploadImage: () =>
            Promise.resolve({ url: "https://cdn.example/uploaded.png" }),
        });

        const origins: string[] = [];
        const unsubscribe = host.subscribeOperations((_ops, meta) => {
          origins.push(meta.origin);
        });
        const doc = host.value;
        const block =
          doc && doc.kind === "blocks"
            ? doc.rows[0]?.columns[0]?.blocks[0]
            : undefined;
        const remote =
          block && block.type === "text"
            ? host.applyRemote([
                {
                  blockId: block.id,
                  previousProps: { content: block.props.content },
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Remote via shell", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                  },
                  type: "setProps",
                },
              ])
            : { code: "invalidOperation", ok: false, reason: "no block" };
        unsubscribe();
        return { origins, remote };
      },
      { comments, fonts, presence, savedRows, starterEmails }
    );

    expect(collab.remote).toStrictEqual({ appliedCount: 1, ok: true });
    expect(collab.origins).toStrictEqual(["remote"]);
    await expect(textBlock(page)).toHaveText("Remote via shell");

    const editor = shell(page).locator("mailquilt-editor");
    await expect
      .poll(() =>
        editor.evaluate((element) => {
          const {
            ai,
            comments: forwardedComments,
            fonts: given,
            media,
            mergeTags,
            pickImage,
            presence: forwardedPresence,
            savedRows: saved,
            saveRow,
            sender,
            sendTest,
            starterEmails: starters,
            subject,
            uploadImage,
          } = element as MailquiltEditor;
          return {
            ai: typeof ai?.generateEmail,
            comments: forwardedComments,
            fonts: given,
            media: typeof media?.list,
            mergeTags,
            pickImage: typeof pickImage,
            presence: forwardedPresence,
            savedRows: saved,
            saveRow: typeof saveRow,
            sender,
            sendTest: typeof sendTest,
            starterEmails: starters,
            subject,
            uploadImage: typeof uploadImage,
          };
        })
      )
      .toEqual({
        ai: "function",
        comments,
        fonts,
        media: "function",
        mergeTags: [{ name: "first_name", sample: "Ana" }],
        pickImage: "function",
        presence,
        savedRows,
        saveRow: "function",
        sender: "Northbound",
        sendTest: "function",
        starterEmails,
        subject: "Spring roast",
        uploadImage: "function",
      });

    // Clearing forwarded callbacks and lists reaches the editor too.
    await shell(page).evaluate((element) => {
      const host = element as MailquiltShell;
      host.uploadImage = undefined;
      host.mergeTags = undefined;
    });
    await expect
      .poll(() =>
        editor.evaluate((element) => {
          const inner = element as MailquiltEditor;
          return {
            mergeTags: inner.mergeTags,
            uploadImage: inner.uploadImage,
          };
        })
      )
      .toEqual({ mergeTags: undefined, uploadImage: undefined });
  });

  test("strings reaches the editor, names the Shell's own buttons, and updates live alerts", async ({
    page,
  }) => {
    await openShell(page);
    await shell(page).evaluate((element) => {
      (element as MailquiltShell).strings = {
        "shell.exportHtml": "Fichier HTML",
        "topBar.undo": "Annuler",
      };
    });

    await expect(
      shell(page).getByRole("button", { exact: true, name: "Annuler" })
    ).toBeVisible();
    const menu = await openMenu(page, "Export");
    await expect(
      menu.getByRole("menuitem", { name: "Fichier HTML" })
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // A message already on show updates when strings changes.
    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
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

  test("exportHtml() and exportText() work straight after the Shell is added, use socialIconsUrl, and throw when empty", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const email = emailWith([[["Straight away"]]]);
    email.rows[0]?.columns[0]?.blocks.push({
      id: "social",
      props: { links: [{ network: "x", url: "https://x.com/shop" }] },
      type: "social",
    });
    const result = await page.evaluate(async (value) => {
      const withValue = document.createElement(
        "mailquilt-shell"
      ) as MailquiltShell;
      withValue.socialIconsUrl = "https://icons.example/mail/";
      withValue.value = value;
      document.body.append(withValue);
      const text = withValue.exportText();
      const html = await withValue.exportHtml();

      const empty = document.createElement("mailquilt-shell") as MailquiltShell;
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
      return { html, htmlError, text, textError };
    }, email);

    expect(result.text).toContain("Straight away");
    expect(result.html).toContain("Straight away");
    expect(result.html).toContain(
      'src="https://icons.example/mail/x-color.png"'
    );
    expect(result.textError).toBe(
      "<mailquilt-shell> has no document to export"
    );
    expect(result.htmlError).toBe(
      "<mailquilt-shell> has no document to export"
    );
  });

  test("before it starts or straight after exportHtml(), value and save-key open the right email", async ({
    page,
  }) => {
    await page.addInitScript(
      (email) => localStorage.setItem("test:saved", JSON.stringify(email)),
      emailWith([[["Saved"]]])
    );
    await page.goto("/shell.html");
    const email = emailWith([[["Early"]]]);

    const read = await page.evaluate(
      async ({ first, other }) => {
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

        const replaced = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        replaced.setAttribute("save-key", "test:saved");
        replaced.value = first;
        document.body.append(replaced);
        const exportingReplaced = replaced.exportHtml();
        replaced.value = other;
        await exportingReplaced;
        await replaced.updateComplete;

        const lateKey = document.createElement(
          "mailquilt-shell"
        ) as MailquiltShell;
        lateKey.value = first;
        document.body.append(lateKey);
        const exportingLateKey = lateKey.exportHtml();
        lateKey.setAttribute("save-key", "test:saved");
        await exportingLateKey;
        await lateKey.updateComplete;

        return {
          lateKey: JSON.stringify(lateKey.value),
          plain: unstarted(),
          replaced: JSON.stringify(replaced.value),
          saved: unstarted("test:saved"),
        };
      },
      { first: email, other: emailWith([[["Other"]]]) }
    );

    expect(read.plain).toStrictEqual(email);
    expect(JSON.stringify(read.saved)).toContain("Saved");
    expect(read.replaced).toContain("Other");
    expect(read.lateKey).toContain("Saved");
  });

  test(
    "a value set before the element is defined still opens",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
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
          customElements.define(
            "mailquilt-shell-late",
            class extends defined {}
          );
          await late.updateComplete;
          return await late.exportHtml();
        },
        emailWith([[["Early"]]])
      );

      expect(html).toContain("Early");
    }
  );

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

  test("a reload reopens a typed or imported email", async ({ page }) => {
    await openShell(page, `?save-key=${key}`);
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect.poll(() => saved(page)).toContain("Saved Hello");

    await page.reload();
    await expect(textBlock(page)).toHaveText("Saved Hello");

    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));
    await expect(textBlock(page)).toHaveText("Imported");

    await page.reload();
    await expect(textBlock(page)).toHaveText("Imported");
  });

  test("on a first visit, typing or an early import stays when the host passes its first email again", async ({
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

    // A first email set late opens, and typing stays when it's set again.
    await page.goto("/shell.html?save-key=test:late-first&late-value");
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Hello");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Typed ");
    await expect(textBlock(page)).toHaveText("Typed Hello");
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Typed Hello");

    // An early import stays when the host's first email arrives late.
    await page.goto("/shell.html?save-key=test:late-import&late-value");
    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));
    await expect(textBlock(page)).toHaveText("Imported");
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Imported");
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

  test("a damaged saved email shows why beside other refusals, keeps numbered unopened copies once, and saves over on next edit", async ({
    page,
  }) => {
    await page.addInitScript((each) => {
      if (localStorage.getItem(each) === null) {
        localStorage.setItem(each, "{second");
        localStorage.setItem(`${each}:unopened`, "{first");
      }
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
    const alerts = shell(page).getByRole("alert");
    await expect(alerts).toContainText("saved email couldn't be opened");
    expect(await saved(page)).toBe("{second");
    expect(await copies()).toStrictEqual(["{first", "{second", null]);

    // The same one, opened again before any change, isn't copied twice.
    await page.reload();
    await expect(textBlock(page)).toHaveText("Hello");
    expect(await copies()).toStrictEqual(["{first", "{second", null]);

    // A refused host email doesn't hide why the saved email couldn't be opened.
    await setShellValue(page, { ...emailWith([[["Refused"]]]), version: 999 });
    await expect(alerts.filter({ hasText: "newer" })).toBeVisible();
    await expect(
      alerts.filter({ hasText: "saved email couldn't be opened" })
    ).toBeVisible();

    // Restore valid email so the next edit saves over the damaged key while
    // keeping its unopened backups intact.
    await setShellValue(page, emailWith([[["Hello"]]]));
    await focusStartOfTextBlock(page);
    await page.keyboard.type("New ");

    await expect.poll(() => saved(page)).toContain("New Hello");
    await expect(alerts).toHaveCount(0);
    expect(await copies()).toStrictEqual(["{first", "{second", null]);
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

  test("says it can't save when storage is full, updates for actions and save-key changes, and clears once it can save again", async ({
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
    await openShell(page, `?actions=export-html&save-key=${key}`);
    const alert = shell(page).getByRole("alert");

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");

    await expect(alert).toHaveText("This browser can't save your email here.");
    await expect(textBlock(page)).toHaveText("Unsaved Hello");

    await shell(page).evaluate((element) =>
      element.setAttribute("actions", "export-json")
    );
    await expect(alert).toHaveText(
      "This browser can't save your email here. Export it as JSON to keep it."
    );

    // Changing or removing save-key clears the banner until a new save fails.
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

    await shell(page).evaluate(
      (element, each) => element.setAttribute("save-key", each),
      key
    );
    await page.evaluate(() =>
      (window as unknown as { makeRoom: () => void }).makeRoom()
    );
    await page.keyboard.type("Saved ");

    await expect.poll(() => saved(page)).toContain("Unsaved Again Saved Hello");
    await expect(alert).toHaveCount(0);
  });

  test("says Saved only once saved, restores Saved after refusal, and stops saving when save-key is removed", async ({
    page,
  }) => {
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

    // Refusing a value clears Saved; restoring the already-saved email restores Saved.
    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await expect(status).toHaveCount(0);
    await shell(page).evaluate((element) => {
      const host = element as MailquiltShell;
      host.value = structuredClone(host.value);
    });
    await expect(status).toHaveText("Saved");

    await setShellValue(page, emailWith([[["Other"]]]));
    await expect(status).toHaveCount(0);

    await page.reload();
    await expect(textBlock(page)).toHaveText("Saved Hello");
    await expect(status).toHaveText("Saved");

    // Removing save-key stops saving subsequent edits.
    await shell(page).evaluate((element) =>
      element.removeAttribute("save-key")
    );
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");
    await expect(textBlock(page)).toHaveText("Unsaved Saved Hello");
    await settle(page);
    expect(await saved(page)).toContain("Saved Hello");
    expect(await saved(page)).not.toContain("Unsaved");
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

  test("switching save-key while refused keeps Not saved, and importing equal valid JSON clears the refusal and saves", async ({
    page,
  }) => {
    const emptyKey = "test:empty-refused-key";
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(shell(page).getByRole("alert")).toContainText("newer");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");
    await expect(status).toHaveText("Not saved");

    // Switching save-key to an empty key while refused keeps Not saved status.
    await shell(page).evaluate((element, nextKey) => {
      element.setAttribute("save-key", nextKey);
    }, emptyKey);
    await expect(status).toHaveText("Not saved");

    // Importing a valid JSON file equal to the open email clears the refusal and saves.
    const currentJson = await shell(page).evaluate((element) =>
      JSON.stringify((element as MailquiltShell).value)
    );
    const since = await changesSince(page);
    await importFile(page, currentJson);

    await expect(shell(page).getByRole("alert")).toHaveCount(0);
    await expect(status).toHaveText("Saved");
    await since(1);
    await expect
      .poll(() => page.evaluate((k) => localStorage.getItem(k), emptyKey))
      .toContain("Unsaved Hello");

    // Subsequent edits emit mq-change and save normally.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("After ");
    await expect
      .poll(() => page.evaluate((k) => localStorage.getItem(k), emptyKey))
      .toContain("After Unsaved Hello");
    await expect(status).toHaveText("Saved");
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

  test("opens without firing mq-change, stays when the host passes its first email again, and gives way to a different email", async ({
    page,
  }) => {
    await saveFirst(page);
    await page.goto(`/shell.html?save-key=${key}`);
    await expect(textBlock(page)).toHaveText("Saved");

    // A copy, as a re-render that builds the email again would pass.
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Saved");

    // One change of the person's own, so any mq-change on open would be counted too.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("O");
    await expect(changeCount(page)).toHaveText("1");

    // Gives way to a different email, after which the host can go back to its first.
    await setShellValue(page, emailWith([[["Other"]]]));
    await expect(textBlock(page)).toHaveText("Other");
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Hello");
  });

  test("stays across save-key toggles and late or null host values, and gives way when the host clears it", async ({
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

    await shell(page).evaluate(async (element) => {
      element.removeAttribute("save-key");
      await (element as MailquiltShell).updateComplete;
    });
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Saved");

    // Late value: null and first email keep Saved; undefined afterwards empties.
    await page.goto(`/shell.html?save-key=${key}&late-value`);
    await expect(textBlock(page)).toHaveText("Saved");
    // Null too, as JSON.parse gives for nothing saved.
    await setShellValue(page, null);
    await expect(textBlock(page)).toHaveText("Saved");
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Saved");

    await setShellValue(page, undefined);
    await expect(textBlock(page)).toHaveCount(0);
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
  test("fills the space the host gives it, the editor's top bar its header, and hidden hides both", async ({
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

    // On this page, as the editor's own test page loads Tailwind, whose reset
    // hides anything hidden whatever its own styles say.
    await page.evaluate(
      (email) => {
        const alone = document.createElement("mailquilt-editor");
        alone.dataset.testid = "alone";
        alone.value = email;
        document.body.append(alone);
        for (const element of [
          alone,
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

  test(
    "a Block shown after a change brings the Selection bar into view with it, where the page scrolled the Shell's top away",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.setViewportSize({ height: 500, width: 1280 });
      await page.goto("/shell.html?long");
      // As the site's own pages scroll.
      await page.addStyleTag({ content: "html { scroll-behavior: smooth }" });
      await textBlock(page).nth(2).click();
      await page.keyboard.press("Escape");
      await page.evaluate(() =>
        window.scrollTo({
          behavior: "instant",
          top: document.body.scrollHeight,
        })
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
    }
  );

  // Moving it stops the observer that sizes the Add panel, and starts it again.
  test(
    "a long email keeps the Add panel in view initially and after moving and resizing",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.goto("/shell.html?long");
      await expect(textBlock(page).first()).toBeVisible();
      await openAddPanel(page);

      const initialPanel = await boxWithEdges(addPanel(page));
      const initialFrame = await boxWithEdges(page.getByTestId("frame"));
      expect(initialPanel.bottom).toBeLessThanOrEqual(initialFrame.bottom);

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
    }
  );

  test(
    "a tooltip follows its button as the Shell scrolls",
    { tag: "@cross-browser" },
    async ({ page }) => {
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
    }
  );

  test("a token or dark theme set on the Shell restyles its header and the editor inside", async ({
    page,
  }) => {
    await openShell(page);
    const editor = shell(page).locator("mailquilt-editor");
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

    await shell(page).evaluate((element) => {
      (element as HTMLElement).style.removeProperty("--mq-color-surface");
      element.setAttribute("theme", "dark");
    });
    await expect(header(page)).toHaveCSS("background-color", "rgb(21, 22, 26)");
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

test(
  "a file dropped on the Shell's name doesn't open in the page, and one on the canvas is uploaded",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openShell(page);
    await shell(page).evaluate((element) => {
      (element as MailquiltShell).uploadImage = () =>
        Promise.resolve({ url: "https://cdn.example/uploaded.png" });
    });

    await expect(
      dropFileOn(shell(page).locator('[part="heading"]'))
    ).resolves.toBe("refused");
    await expect(
      dropFileOn(shell(page).getByTestId("workspace"))
    ).resolves.toBe("taken");
  }
);

const setTheme = (page: Page, theme: string) =>
  shell(page).evaluate((element, chosen) => {
    element.setAttribute("theme", chosen);
  }, theme);

test.describe("accessibility", () => {
  // The Export menu fades in; reduced motion turns the fade off so contrast is immediate.
  test.use({ reducedMotion: "reduce" });

  test("meets WCAG 2.2 AA in light and dark themes with alerts, save status, and open Export menu", async ({
    page,
  }) => {
    await page.goto("/shell.html?refused-first");
    await expect(shell(page).getByRole("alert")).toBeVisible();
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    }

    await openShell(page, "?save-key=test:email");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Oh ");
    const status = shell(page).locator('[part="status"]');
    await expect(status).toBeVisible();
    await expect(status).toHaveText("Saved");
    const menu = await openMenu(page, "Export");
    await expect(menu).toHaveCSS("opacity", "1");
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await expect(menu).toHaveCSS("opacity", "1");
      expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    }
  });
});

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
});

test.describe("what isn't on the device being viewed", () => {
  test("loads and persists the choice in More once a save key is present", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem("mailquilt:not-on-device") === null) {
        localStorage.setItem("mailquilt:not-on-device", "hide");
      }
    });
    await openShell(page);
    const email = emailWith([[["Hello"]], [["Phones"]]]);
    const phoneOnly = {
      ...email,
      rows: email.rows.map((row, index) =>
        index === 1 ? { ...row, props: { showOn: "phone" } } : row
      ),
    };
    await shell(page).evaluate((element, value) => {
      (element as MailquiltShell).value = value;
    }, phoneOnly);
    const strip = shell(page).getByTestId("away-strip");
    await expect(strip).toHaveText("Row 2 · Phones only");
    const before = await openMenu(page, "More");
    await expect(
      before.getByRole("menuitemradio", { name: /^Fold/u })
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    // Setting save-key loads the kept choice ("hide").
    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:email");
    });
    await expect(strip).toHaveCount(0);
    const afterKey = await openMenu(page, "More");
    await expect(
      afterKey.getByRole("menuitemradio", { name: /^Hide/u })
    ).toHaveAttribute("aria-checked", "true");
    await afterKey.getByRole("menuitemradio", { name: /^Fold/u }).click();
    await expect(strip).toHaveText("Row 2 · Phones only");

    // Saving the email and choosing Hide persists across a full reload.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("test:email") ?? ""))
      .toContain("Saved Hello");
    const menu = await openMenu(page, "More");
    await menu.getByRole("menuitemradio", { name: /^Hide/u }).click();
    await expect(strip).toHaveCount(0);

    await page.goto("/shell.html?save-key=test:email");
    await expect(textBlock(page).first()).toHaveText("Saved Hello");
    await expect(strip).toHaveCount(0);
    const reopened = await openMenu(page, "More");
    await expect(
      reopened.getByRole("menuitemradio", { name: /^Hide/u })
    ).toHaveAttribute("aria-checked", "true");
    await reopened.getByRole("menuitemradio", { name: /^Fold/u }).click();
    await expect(strip).toHaveText("Row 2 · Phones only");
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
