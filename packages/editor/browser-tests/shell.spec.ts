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

const emailWithPhoneRow = (firstText: string) => {
  const base = emailWith([[[firstText]], [["Phones"]]]);
  return {
    ...base,
    rows: base.rows.map((row, index) =>
      index === 1 ? { ...row, props: { showOn: "phone" } } : row
    ),
  };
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
  test('actions="export-html" hides the other Shell action buttons', async ({
    page,
  }) => {
    await openShell(page, "?actions=export-html");

    await expect(actions(page)).toHaveCount(2);
    const exportMenu = await openMenu(page, "Export");
    await expect(exportMenu.getByRole("menuitem")).toHaveText([/HTML file/u]);
    await page.keyboard.press("Escape");

    const moreMenu = await openMenu(page, "More");
    await expect(moreMenu.getByRole("menuitem")).toHaveCount(0);
    await expect(moreMenu.getByRole("menuitemradio")).toHaveText([
      /Fold/u,
      /Fade/u,
      /Hide/u,
    ]);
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

    // Setting a valid email enables Export and triggers exactly one download.
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(exportButton(page)).toHaveAccessibleDescription("");
    await exportFile(page, "JSON file");
    expect(downloads).toBe(1);
  });
});

test.describe("the menus", () => {
  test("open from the keyboard, navigate with arrows, close with Escape or Tab, and keep focus when disabled or removed", async ({
    page,
  }) => {
    await openShell(page);
    const menu = shell(page).getByRole("menu");
    const more = shell(page).getByRole("button", { exact: true, name: "More" });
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

    // Tab closes an open menu too.
    await openMenu(page, "More");
    await page.keyboard.press("Tab");
    await expect(menu).toHaveCount(0);

    // Emptying the email closes the Export menu and keeps focus on the trigger.
    await openMenu(page, "Export");
    await expect(menu).toBeVisible();
    await setShellValue(page, undefined);
    await expect(menu).toHaveCount(0);
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(exportButton(page)).toHaveAttribute("aria-expanded", "false");
    await expect(exportButton(page)).toBeFocused();

    // Removing export actions while open moves focus to More.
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
      await setShellValue(page, undefined);
      await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
      await openMenu(page, "More");
      await expect(menu).toBeVisible();
      await exportButton(page).click({ force: true });
      await expect(menu).toHaveCount(0);
      await expect(more).toBeFocused();
    }
  );

  test("Alt+← and Alt+→ don't go back or forward a page from the Shell's menus or buttons", async ({
    page,
  }) => {
    await pretendPlatform(page, "Win32");
    await openShell(page);
    await page.evaluate(() => {
      history.pushState(null, "", "/shell.html?step=1");
      history.pushState(null, "", "/shell.html?step=2");
      history.back();
    });
    await expect(page).toHaveURL(/step=1/u);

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
    await setShellValue(page, undefined);
    await expect(exportButton(page)).toHaveAttribute("aria-disabled", "true");
    await checkNoNav(exportButton(page));

    // Export JSON button inside the can't-save alert.
    await setShellValue(page, emailWith([[["Hello"]]]));
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });
    await shell(page).evaluate(async (element) => {
      element.setAttribute("save-key", "test:cant-save-nav");
      await (element as MailquiltShell).updateComplete;
    });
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
  test("value, mq-change, exportHtml() and exportText() work on mounted and newly created Shells", async ({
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

    // Straight after mount, exportHtml()/exportText() forward socialIconsUrl and throw when empty.
    const email = emailWith([[["Straight away"]]]);
    email.rows[0]?.columns[0]?.blocks.push({
      id: "social",
      props: { links: [{ network: "x", url: "https://x.com/shop" }] },
      type: "social",
    });
    const immediate = await page.evaluate(async (nextValue) => {
      const withValue = document.createElement(
        "mailquilt-shell"
      ) as MailquiltShell;
      withValue.socialIconsUrl = "https://icons.example/mail/";
      withValue.value = nextValue;
      document.body.append(withValue);
      const text = withValue.exportText();
      const exportedHtml = await withValue.exportHtml();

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
      return { exportedHtml, htmlError, text, textError };
    }, email);

    expect(immediate.text).toContain("Straight away");
    expect(immediate.exportedHtml).toContain("Straight away");
    expect(immediate.exportedHtml).toContain(
      'src="https://icons.example/mail/x-color.png"'
    );
    expect(immediate.textError).toBe(
      "<mailquilt-shell> has no document to export"
    );
    expect(immediate.htmlError).toBe(
      "<mailquilt-shell> has no document to export"
    );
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

  test("failed export and refused import notices stay separate, re-announce, reset the file input, and clear on recovery", async ({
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
    // A browser only reports a choice that differs from the input's value.
    await expect(shell(page).getByTestId("file-input")).toHaveValue("");

    // Re-importing the same invalid JSON re-announces with a fresh alert node.
    await refused.evaluate((element) => {
      element.dataset.seen = "true";
    });
    await importFile(page, "{not json");
    await expect(refused).toBeVisible();
    await expect(refused).not.toHaveAttribute("data-seen");

    // Exporting clears only the export notice while leaving the import notice.
    const { text: exportedJson } = await exportFile(page, "JSON file");
    await expect(failed).toHaveCount(0);
    const { name, text } = await exportFile(page, "HTML file");
    expect(name).toBe("email.html");
    expect(text).toContain("Hello");
    await expect(refused).toBeVisible();

    // A valid import or local edit clears the import refusal notice.
    await importFile(page, exportedJson);
    await expect(refused).toHaveCount(0);

    await importFile(page, "{not json");
    await expect(refused).toBeVisible();
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(refused).toHaveCount(0);
  });
});

test.describe("saving in the browser", () => {
  const key = "test:email";
  const saved = (page: Page, storageKey = key) =>
    page.evaluate((each) => localStorage.getItem(each), storageKey);

  test("persists typed and imported emails across reloads, shows Saved status, and stops saving when save-key is removed", async ({
    page,
  }) => {
    await openShell(page, `?save-key=${key}`);
    const status = shell(page).locator('[part="status"]');
    await expect(status).toHaveCount(0);

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect.poll(() => saved(page)).toContain("Saved Hello");
    await expect(status).toHaveText("Saved");

    // Reloading reopens saved work with Saved status and without firing mq-change.
    await page.reload();
    await expect(textBlock(page)).toHaveText("Saved Hello");
    await expect(status).toHaveText("Saved");
    await expect(changeCount(page)).toHaveText("0");

    // Host passing its first email again keeps saved work; a different email opens.
    await setShellValue(page, emailWith([[["Hello"]]]));
    await expect(textBlock(page)).toHaveText("Saved Hello");
    await setShellValue(page, emailWith([[["Other"]]]));
    await expect(textBlock(page)).toHaveText("Other");
    await expect(status).toHaveCount(0);

    // Imported JSON saves and reopens after reload.
    await importFile(page, JSON.stringify(emailWith([[["Imported"]]])));
    await expect(textBlock(page)).toHaveText("Imported");
    await expect(status).toHaveText("Saved");
    await page.reload();
    await expect(textBlock(page)).toHaveText("Imported");

    // Removing save-key stops saving subsequent edits.
    await shell(page).evaluate((element) =>
      element.removeAttribute("save-key")
    );
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Unsaved ");
    await expect(textBlock(page)).toHaveText("Unsaved Imported");
    await settle(page);
    expect(await saved(page)).toContain("Imported");
    expect(await saved(page)).not.toContain("Unsaved");
  });

  test("damaged saved emails, refused-value edits, and full storage wire up alerts and Not saved status", async ({
    page,
  }) => {
    const damagedKey = "test:damaged-ui";
    await page.addInitScript((each) => {
      if (localStorage.getItem(each) === null) {
        localStorage.setItem(each, "{damaged");
      }
    }, damagedKey);
    await openShell(page, `?save-key=${damagedKey}`);

    const alerts = shell(page).getByRole("alert");
    const status = shell(page).locator('[part="status"]');
    await expect(alerts).toContainText("saved email couldn't be opened");
    expect(await saved(page, `${damagedKey}:unopened`)).toBe("{damaged");

    // Editing saves over the damaged key, clears the alert, and shows Saved.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect.poll(() => saved(page, damagedKey)).toContain("Saved Hello");
    await expect(alerts).toHaveCount(0);
    await expect(status).toHaveText("Saved");

    // Edits after a refused host value show Not saved, withhold mq-change, and keep storage untouched.
    const keptBefore = await saved(page, damagedKey);
    const since = await changesSince(page);
    await setShellValue(page, { ...emailWith([[["Newer"]]]), version: 999 });
    await expect(alerts).toContainText("newer");
    await expect(status).toHaveCount(0);

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Edited ");
    await expect(alerts).toHaveCount(0);
    await expect(status).toHaveText("Not saved");
    await expect(status).toHaveAttribute("data-failed", "");
    expect(await saved(page, damagedKey)).toBe(keptBefore);
    await since(0);

    // Full storage shows the can't-save banner with Export JSON, and clears once room returns.
    await setShellValue(page, emailWith([[["Valid"]]]));
    await expect(textBlock(page)).toHaveText("Valid");
    await page.evaluate(() => {
      const { setItem } = Storage.prototype;
      Object.assign(window, {
        restoreSetItem: () => {
          Storage.prototype.setItem = setItem;
        },
      });
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });

    await focusStartOfTextBlock(page);
    await page.keyboard.type("Full ");
    await expect(alerts).toHaveText(
      "This browser can't save your email here. Export it as JSON to keep it."
    );
    await expect(
      shell(page).getByRole("button", { exact: true, name: "Export JSON" })
    ).toBeVisible();
    await expect(status).toHaveText("Not saved");

    await page.evaluate(() =>
      (window as unknown as { restoreSetItem: () => void }).restoreSetItem()
    );
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Ok ");
    await expect.poll(() => saved(page, damagedKey)).toContain("Ok Full Valid");
    await expect(alerts).toHaveCount(0);
    await expect(status).toHaveText("Saved");
  });

  test("switching save-key opens saved emails and loads and persists the More not-on-device choice", async ({
    page,
  }) => {
    await page.addInitScript((email) => {
      if (localStorage.getItem("test:second") === null) {
        localStorage.setItem("test:second", JSON.stringify(email));
      }
      if (localStorage.getItem("mailquilt:not-on-device") === null) {
        localStorage.setItem("mailquilt:not-on-device", "hide");
      }
    }, emailWithPhoneRow("Second"));

    await openShell(page);
    await setShellValue(page, emailWithPhoneRow("Hello"));
    const strip = shell(page).getByTestId("away-strip");
    await expect(strip).toHaveText("Row 2 · Phones only");
    const before = await openMenu(page, "More");
    await expect(
      before.getByRole("menuitemradio", { name: /^Fold/u })
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    // Setting save-key opens the email saved there and loads the kept not-on-device choice ("hide").
    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:second");
    });
    await expect(textBlock(page).first()).toHaveText("Second");
    await expect(strip).toHaveCount(0);
    const afterKey = await openMenu(page, "More");
    await expect(
      afterKey.getByRole("menuitemradio", { name: /^Hide/u })
    ).toHaveAttribute("aria-checked", "true");
    await afterKey.getByRole("menuitemradio", { name: /^Fold/u }).click();
    await expect(strip).toHaveText("Row 2 · Phones only");

    // Edits and choosing Hide persist across a reload.
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await expect
      .poll(() => saved(page, "test:second"))
      .toContain("Saved Second");
    const menu = await openMenu(page, "More");
    await menu.getByRole("menuitemradio", { name: /^Hide/u }).click();
    await expect(strip).toHaveCount(0);

    await page.goto("/shell.html?save-key=test:second");
    await expect(textBlock(page).first()).toHaveText("Saved Second");
    await expect(strip).toHaveCount(0);
    const reopened = await openMenu(page, "More");
    await expect(
      reopened.getByRole("menuitemradio", { name: /^Hide/u })
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    // Switching to an empty save-key keeps the open email and saves there on next edit.
    await shell(page).evaluate((element) => {
      element.setAttribute("save-key", "test:third");
    });
    await expect(textBlock(page).first()).toHaveText("Saved Second");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Third ");
    await expect
      .poll(() => saved(page, "test:third"))
      .toContain("Third Saved Second");
  });
});

test.describe("look", () => {
  test("fills the space the host gives it, inherits tokens and dark theme, and hides with hidden", async ({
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
  test("a long email moves tooltips with scroll and keeps the Add panel in view after moving and resizing", async ({
    page,
  }) => {
    await page.goto("/shell.html?long");
    await expect(textBlock(page).first()).toBeVisible();

    // The format bar's first button, whose tooltip scrolls with the text.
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

    await shell(page).evaluate((element) => {
      const body = element.shadowRoot?.querySelector('[data-testid="body"]');
      if (body) {
        body.scrollTop = 0;
      }
    });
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
    await setTheme(page, "light");
    expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    await setTheme(page, "dark");
    expect(
      await violations(page, "mailquilt-shell", { contrastOnly: true })
    ).toStrictEqual([]);

    await openShell(page, "?save-key=test:email");
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Oh ");
    const status = shell(page).locator('[part="status"]');
    await expect(status).toBeVisible();
    await expect(status).toHaveText("Saved");
    const menu = await openMenu(page, "Export");
    await expect(menu).toHaveCSS("opacity", "1");
    await setTheme(page, "light");
    await expect(menu).toHaveCSS("opacity", "1");
    expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    await setTheme(page, "dark");
    await expect(menu).toHaveCSS("opacity", "1");
    expect(
      await violations(page, "mailquilt-shell", { contrastOnly: true })
    ).toStrictEqual([]);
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
