import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import type { MailquiltEditor, MailquiltShell } from "../src/index.js";
import {
  announcement,
  barButton,
  blockGroup,
  blockWith,
  boxOf,
  canvas,
  centerOf,
  change,
  checkPanel,
  checkTab,
  currentValue,
  dropFilesAt,
  editorOf,
  emailWith,
  fireClipboard,
  focusStartOfTextBlock,
  hostEvents,
  linkUrlField,
  moreButton,
  morePanel,
  moveCursorToLineEnd,
  openBlocks,
  openEmail,
  PHONE_VIEWPORT,
  pretendPlatform,
  selectionBar,
  serveImages,
  settle,
  setValue,
  sheet,
  structure,
  styleSetting,
  test,
  textBlock,
  textOf,
  topMenuButton,
  undoButton,
  violations,
  watchPrevented,
} from "./helpers.js";

/** Whether focus is on `locator` or inside it, looking through shadow roots. */
const holdsFocus = (locator: Locator) =>
  locator.evaluate((element) => {
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) {
      focused = focused.shadowRoot.activeElement;
    }
    return focused !== null && element.contains(focused);
  });

/**
 * Whether focus is in `locator`, or at the page itself. Chromium and WebKit
 * stop once there on the way round, for the browser's own controls.
 */
const heldOrAtPage = async (page: Page, locator: Locator) =>
  (await holdsFocus(locator)) ||
  (await page.evaluate(() => document.activeElement === document.body));

/** Selects a Text Block by tapping its text, then leaves the text for the Block. */
const selectBlock = async (page: Page, text: string) => {
  await textOf(page, text).click();
  await canvas(page).getByRole("button", { exact: true, name: "Done" }).click();
  await expect(blockWith(page, text)).toHaveAttribute("aria-current", "true");
};

const expectBarFits = async (page: Page) => {
  expect(
    await selectionBar(page).evaluate(
      ({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth
    )
  ).toBe(true);
};

const pickFromCrumbs = async (
  page: Page,
  text: string,
  target: "Column 1" | "Email" | "Row 1"
) => {
  await selectBlock(page, text);
  await moreButton(page).click();
  const more = morePanel(page);
  await expect(more).toBeVisible();
  await more
    .getByRole("navigation", { name: "Select" })
    .getByRole("button", { exact: true, name: target })
    .click();
  if (target !== "Row 1") {
    await expect(sheet(page, target)).toBeVisible();
    await sheet(page, target)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
  }
  await expect(more).toBeHidden();
};

/**
 * The Shell, as wide as the phone, rather than the test page's box, which is
 * narrower than any phone once its own styles have had their way.
 */
const openFullWidth = async (page: Page) => {
  await page.goto("/shell.html?narrow");
  await page
    .getByTestId("frame")
    .evaluate((frame) => frame.style.setProperty("width", "100%"));
  await expect(textBlock(page).first()).toBeVisible();
};

test.describe("on a phone", () => {
  test.use({ viewport: PHONE_VIEWPORT });

  test("edits the email, with the Selection bar docked under it", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);

    await textOf(page, "A").click();
    await moveCursorToLineEnd(page);
    await page.keyboard.type("bc");

    await expect(textOf(page, "Abc")).toBeVisible();
    // While typing, the format bar is at the bottom, and Done leaves the text.
    await expect(
      canvas(page).getByRole("toolbar", { name: "Text formatting" })
    ).toBeInViewport();
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    await expect(blockWith(page, "Abc")).toBeFocused();
    const bar = await boxOf(selectionBar(page));
    const email = await boxOf(canvas(page).getByTestId("email"));
    expect(bar.y).toBeGreaterThanOrEqual(email.y + email.height);
  });

  test("opens the Inspector sheet from the dock pill, with breadcrumbs to what it's in", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectBlock(page, "A");

    const pill = moreButton(page);
    await expect(pill).toContainText("Row 1 / Text");
    await expect(pill).toHaveAttribute("aria-haspopup", "dialog");
    await pill.click();

    const more = sheet(page, "Text");
    await expect(more).toBeVisible();
    const crumbs = more.getByRole("navigation", { name: "Select" });
    await expect(crumbs.getByRole("button")).toHaveText([
      "Email",
      "Row 1",
      "Column 1",
    ]);

    // Switching to Column keeps the Inspector sheet open on Column 1.
    await crumbs.getByRole("button", { exact: true, name: "Column 1" }).click();
    await expect(sheet(page, "Column 1")).toBeVisible();

    // Selecting Row 1 closes the sheet and updates the bottom dock pill.
    await sheet(page, "Column 1")
      .getByRole("navigation", { name: "Select" })
      .getByRole("button", { exact: true, name: "Row 1" })
      .click();
    await expect(morePanel(page)).toBeHidden();
    await expect(pill).toContainText("Row 1");

    // Done and Escape close the Inspector sheet back to the dock pill.
    await pill.click();
    const rowSheet = sheet(page, "Row 1");
    await expect(rowSheet).toBeVisible();
    await rowSheet.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(rowSheet).toBeHidden();
    await expect(pill).toBeFocused();
    await pill.click();
    await expect(rowSheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(rowSheet).toBeHidden();
    await expect(pill).toBeFocused();
  });

  test("keeps a Block's bottom dock to Add and the Edit pill, with its settings and actions in More", async ({
    page,
  }) => {
    await openFullWidth(page);
    const blocks = textBlock(page);
    await blocks.first().click();
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    const blockCount = async () => {
      const { rows } = await currentValue(page);
      return rows.flatMap(({ columns }) =>
        columns.flatMap((column) => column.blocks)
      ).length;
    };
    const count = await blockCount();

    const bar = selectionBar(page);
    // Only Add (+) and the target pill sit in the unified phone dock.
    await expect(bar.getByRole("button")).toHaveCount(2);
    await expect(barButton(page, "Move Block up")).toHaveCount(0);
    await expect(bar.getByRole("group", { name: "Alignment" })).toHaveCount(0);
    await expect(moreButton(page)).toContainText("Text");
    // It all fits, so nothing scrolls out of sight.
    await expectBarFits(page);

    await moreButton(page).click();
    const more = sheet(page, "Text");
    await expect(more.getByText("Alignment", { exact: true })).toBeVisible();
    await expect(more.getByLabel("Color", { exact: true })).toBeVisible();
    for (const name of ["Move up", "Move down", "Duplicate", "Delete"]) {
      const tile = more.getByRole("button", { exact: true, name });
      await expect(tile).toBeVisible();
      await expect(tile).not.toHaveAttribute("aria-keyshortcuts");
    }
    await more.getByRole("button", { exact: true, name: "Duplicate" }).click();
    // At once, as a Command applies.
    expect(await blockCount()).toBe(count + 1);
  });

  test("shows an Image's disabled Link field with its reason inside the phone Inspector sheet", async ({
    context,
    page,
  }) => {
    await serveImages(context);
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();

    await moreButton(page).focus();
    await page.keyboard.press("Enter");

    const dialog = sheet(page, "Image");
    await expect(dialog).toBeVisible();
    const link = dialog.getByRole("textbox", { exact: true, name: "Link" });
    await expect(link).toBeDisabled();
    await expect(link).toHaveAccessibleDescription(
      "Add alt text first, as a screen reader says it for the link."
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(moreButton(page)).toBeFocused();
  });

  test("exposes disabled reasons on phone More tiles and places Merge Tag picker above the bottom bar", async ({
    page,
  }) => {
    await openEmail(page, [
      [["Row 1"]],
      [["Row 2"]],
      [["Row 3"]],
      [["Row 4"]],
      [["Bottom"]],
    ]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).mergeTags = [
        { label: "First name", name: "first_name" },
        { label: "Last name", name: "last_name" },
        { name: "company" },
      ];
    });
    await pickFromCrumbs(page, "Row 1", "Row 1");
    await moreButton(page).click();
    const rowMore = sheet(page, "Row 1");
    await expect(
      rowMore.getByRole("button", { exact: true, name: "Move up" })
    ).toHaveAccessibleDescription("It's the first Row");
    await rowMore.getByRole("button", { exact: true, name: "Done" }).click();

    await textOf(page, "Bottom").scrollIntoViewIfNeeded();
    await textOf(page, "Bottom").click();
    await moveCursorToLineEnd(page);
    await page.keyboard.type(" {{");

    const picker = canvas(page).getByRole("listbox", { name: "Merge Tags" });
    await expect(picker).toBeVisible();
    const pickerBox = await boxOf(picker);
    const barBox = await boxOf(selectionBar(page));
    const formatBox = await boxOf(
      canvas(page).getByRole("toolbar", { name: "Text formatting" })
    );
    expect(pickerBox.y).toBeGreaterThanOrEqual(0);
    expect(pickerBox.y + pickerBox.height).toBeLessThanOrEqual(barBox.y);
    expect(pickerBox.y + pickerBox.height).toBeLessThanOrEqual(formatBox.y);
  });

  test("activating Duplicate, Select Row or Paste below in More closes More and focuses the target", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectBlock(page, "A");
    await moreButton(page).click();
    const more = sheet(page, "Text");
    await more.getByRole("button", { exact: true, name: "Duplicate" }).focus();
    await page.keyboard.press("Enter");
    await expect(more).toBeHidden();
    await expect(structure(page)).resolves.toEqual([[["A", "A"]]]);
    await expect(
      canvas(page).getByRole("group", {
        exact: true,
        name: "Text Block, Row 1, Column 1, position 2 of 2",
      })
    ).toBeFocused();

    // Select Row from a Block's More closes More and focuses the Row pill.
    await moreButton(page).click();
    await more
      .getByRole("button", { exact: true, name: "Select Row 1" })
      .focus();
    await page.keyboard.press("Enter");
    await expect(more).toBeHidden();
    const pill = moreButton(page);
    await expect(pill).toContainText("Row 1");
    await expect(pill).toBeFocused();

    // Denied Paste below keeps More open with focus inside it.
    await blockWith(page, "A").first().focus();
    await moreButton(page).click();
    // Modal sheet mounts its status region empty before any refusal arrives.
    await expect(more.getByRole("status")).toHaveCount(1);
    await expect(more.getByRole("status")).toHaveText("");
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "read", {
        configurable: true,
        value: () =>
          Promise.reject(new DOMException("Denied", "NotAllowedError")),
      });
    });
    const paste = more.getByRole("button", {
      exact: true,
      name: "Paste below",
    });
    await paste.focus();
    await page.keyboard.press("Enter");
    await expect(more).toBeVisible();
    await expect.poll(() => holdsFocus(more)).toBe(true);
    const sheetNotice = more.getByTestId("refusal-notice");
    await expect(sheetNotice).toBeVisible();
    await expect(sheetNotice).toContainText(
      "Can't paste. The browser didn't let the editor read the clipboard. Paste with the keyboard or the browser's Edit menu instead."
    );
    await expect(sheetNotice.getByRole("status")).toHaveCount(0);
    await expect(more.getByRole("status")).toHaveText(
      "Can't paste. The browser didn't let the editor read the clipboard. Paste with the keyboard or the browser's Edit menu instead."
    );
    expect(
      await canvas(page)
        .locator('[role="status"]')
        .evaluateAll((els) => els.filter((el) => el.textContent?.trim()).length)
    ).toBe(1);
    expect(await violations(page)).toStrictEqual([]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).theme = "dark";
    });
    expect(await violations(page)).toStrictEqual([]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).theme = "light";
    });
    // Escape directly from Paste below dismisses the notice first while keeping More open.
    await paste.focus();
    await page.keyboard.press("Escape");
    await expect(sheetNotice).toHaveCount(0);
    await expect(more).toBeVisible();
    await expect(paste).toBeFocused();

    // Re-trigger and dismiss from the notice's Close button with Enter.
    await page.keyboard.press("Enter");
    await expect(sheetNotice).toBeVisible();
    await sheetNotice
      .getByRole("button", { exact: true, name: "Close" })
      .focus();
    await page.keyboard.press("Enter");
    await expect(sheetNotice).toHaveCount(0);
    await expect(paste).toBeFocused();

    // Closing More clears any active sheet refusal so reopening starts clean.
    await paste.focus();
    await page.keyboard.press("Enter");
    await expect(sheetNotice).toBeVisible();
    await more.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(more).toBeHidden();
    await moreButton(page).click();
    await expect(more.getByTestId("refusal-notice")).toHaveCount(0);

    // Allowed Paste below closes More and focuses the pasted Block.
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "read", {
        configurable: true,
        value: () =>
          Promise.resolve([
            {
              getType: (type: string) =>
                Promise.resolve(
                  new Blob([type === "text/html" ? "<p>Pasted</p>" : "x"], {
                    type,
                  })
                ),
              types: ["text/html", "text/plain"],
            },
          ]),
      });
    });
    await paste.focus();
    await page.keyboard.press("Enter");
    await expect(more).toBeHidden();
    await expect(structure(page)).resolves.toEqual([[["A", "Pasted", "A"]]]);
    await expect(blockWith(page, "Pasted")).toBeFocused();
  });

  test("preserves a rejected-image refusal card and announcement when phone Paste below accepts another image and closes More", async ({
    context,
    page,
  }) => {
    await serveImages(context);
    await openEmail(page, [[["A"]]]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).uploadImage = () =>
        // oxlint-disable-next-line promise/avoid-new -- Defer completion so the initial paste announcement stays readable.
        new Promise((resolve) => {
          Object.assign(window, { finishPasteUpload: resolve });
        });
    });
    await selectBlock(page, "A");
    await moreButton(page).click();
    const more = morePanel(page);
    await expect(more).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "read", {
        configurable: true,
        value: () =>
          Promise.resolve([
            {
              getType: (type: string) =>
                Promise.resolve(new Blob(["image-bytes"], { type })),
              types: ["image/png", "image/webp"],
            },
          ]),
      });
    });

    await more
      .getByRole("button", { exact: true, name: "Paste below" })
      .click();

    await expect(more).toBeHidden();
    await expect(blockGroup(page, "Image")).toHaveCount(1);
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("pasted: Use a PNG, JPEG or GIF image.");
    await expect(announcement(page)).toContainText(
      "pasted: Use a PNG, JPEG or GIF image."
    );

    await page.evaluate(() => {
      (
        window as unknown as {
          finishPasteUpload: (result: { url: string }) => void;
        }
      ).finishPasteUpload({
        url: "https://cdn.example/pasted.png",
      });
    });
    await expect(announcement(page)).toHaveText("Image uploaded.");
    await expect(notice).toBeVisible();
  });

  test("shows a refused paste notice above the phone Selection bar at 390px without overflowing", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 390 });
    await openFullWidth(page);
    await textBlock(page).first().click();
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    await fireClipboard(blockWith(page, "Hello"), "paste", {
      formats: { "text/plain": "   " },
    });

    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "Can't paste. Nothing in what's copied can go in the email."
    );
    const noticeBox = await boxOf(notice);
    const barBox = await boxOf(selectionBar(page));
    expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(barBox.y);
    expect(noticeBox.x).toBeGreaterThanOrEqual(0);
    expect(noticeBox.x + noticeBox.width).toBeLessThanOrEqual(390);
    for (const theme of ["light", "dark"]) {
      await page.locator("mailquilt-shell").evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    }
    await page.locator("mailquilt-shell").evaluate((element) => {
      element.setAttribute("theme", "light");
    });

    // Opening a modal top menu or Rows sheet lets Escape close each dialog on the first press.
    await topMenuButton(page).click();
    const topMenu = sheet(page, /^Email/u);
    await expect(topMenu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(topMenu).toBeHidden();
    await expect(notice).toBeVisible();

    await topMenuButton(page).click();
    await topMenu.getByRole("button", { name: /^Rows\b/u }).click();
    const rowsDialog = sheet(page, "Rows");
    await expect(rowsDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(rowsDialog).toBeHidden();
    await expect(topMenu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(topMenu).toBeHidden();
    await expect(notice).toBeVisible();

    // Opening phone More prunes the occluded Canvas refusal card, so Escape closes More first.
    await moreButton(page).click();
    const more = morePanel(page);
    await expect(more).toBeVisible();
    await expect(more.getByTestId("refusal-notice")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(more).toBeHidden();
    await expect(notice).toHaveCount(0);
  });

  test("keeps a drop refusal notice clear of the wrapped 320px Selection bar when nothing is selected", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 320 });
    await openFullWidth(page);
    await page.locator("mailquilt-shell").evaluate((element) => {
      const shell = element as MailquiltShell;
      shell.strings = {
        "canvas.tapBlock": "Tap a Block in the email to change what it holds",
      };
      shell.uploadImage = (file: File) =>
        Promise.resolve({ url: `https://example.com/${file.name}` });
    });
    await dropFilesAt(page, await centerOf(blockWith(page, "Hello")), [
      { name: "notes.pdf", type: "application/pdf" },
    ]);

    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "notes.pdf: Use a PNG, JPEG or GIF image."
    );
    const barBox = await boxOf(selectionBar(page));
    expect(barBox.height).toBeGreaterThan(60);
    await expect
      .poll(async () => {
        const noticeBox = await boxOf(notice);
        const latestBarBox = await boxOf(selectionBar(page));
        return noticeBox.y + noticeBox.height <= latestBarBox.y;
      })
      .toBe(true);
    expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
  });

  for (const width of [390, 320]) {
    test(`fits a Button's bottom dock at ${width}px, with its link and fill in the Inspector sheet`, async ({
      page,
    }) => {
      await page.setViewportSize({ height: 800, width });
      await openFullWidth(page);
      await selectionBar(page)
        .getByRole("button", { exact: true, name: "Add" })
        .click();
      await sheet(page, "Add")
        .getByRole("button", { name: /Button/u })
        .click();

      const bar = selectionBar(page);
      await expectBarFits(page);
      // The target pill spans to the dock's end.
      const more = await boxOf(moreButton(page));
      const box = await boxOf(bar);
      expect(box.x + box.width - (more.x + more.width)).toBeLessThan(16);

      await moreButton(page).click();
      const sheetDialog = sheet(page, "Button");
      await expect(
        sheetDialog.getByRole("textbox", { exact: true, name: "Link" })
      ).toBeVisible();
      await expect(
        sheetDialog.getByLabel("Background color", { exact: true })
      ).toBeVisible();
    });
  }

  test("chooses a Video's play button inline in More", async ({ page }) => {
    await openFullWidth(page);
    await selectionBar(page)
      .getByRole("button", { exact: true, name: "Add" })
      .click();
    await sheet(page, "Add").getByRole("button", { name: /Video/u }).click();
    await moreButton(page).click();

    const more = sheet(page, "Video");
    // Its own radio control, which draws the play button on the picture, rather
    // than a plain list that would only save the choice.
    await expect(
      more.getByRole("combobox", { name: "Play button" })
    ).toHaveCount(0);
    await more.getByRole("radio", { name: /None/u }).check();
    await expect(more.getByRole("radio", { name: /None/u })).toBeChecked();
  });

  test("marks a refused switch in More invalid, as its field would be", async ({
    context,
    page,
  }) => {
    // Served, as an image that fails to load is taken off the Canvas, which
    // could happen while openBlocks waits for it to load.
    await serveImages(context);
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    await moreButton(page).click();
    const more = sheet(page, "Image");
    await change(
      more.getByRole("textbox", { exact: true, name: "Alt text" }),
      "A red bicycle"
    );
    const decorative = more.getByRole("switch", { name: "Decorative" });

    await decorative.click();

    await expect(decorative).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toContainText("its alt text first");

    await decorative.focus();
    await page.keyboard.press("Escape");
    await expect(more).toBeVisible();
    await expect(decorative).not.toBeChecked();
    await expect(decorative).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("fits a Row's dock, with its layouts inline in the Inspector sheet", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 320 });
    await openFullWidth(page);
    await textBlock(page).first().click();
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    await moreButton(page).click();
    await sheet(page, "Text")
      .getByRole("navigation", { name: "Select" })
      .getByRole("button", { exact: true, name: "Row 1" })
      .click();
    await expect(morePanel(page)).toBeHidden();

    await expectBarFits(page);
    await moreButton(page).click();
    const rowSheet = sheet(page, "Row 1");
    await expect(rowSheet).toBeVisible();
    const oneCol = rowSheet.getByRole("button", { name: "100 layout" });
    await expect(oneCol).toHaveAttribute("aria-pressed", "true");
    await oneCol.focus();
    await page.keyboard.press("Tab");
    const twoCols = rowSheet.getByRole("button", { name: "50/50 layout" });
    await expect(twoCols).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(twoCols).toHaveAttribute("aria-pressed", "true");
    await expect(textBlock(page).first()).toBeVisible();
  });

  test("fits a Column's dock, with its padding, alignment and border inline in More", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 320 });
    await openFullWidth(page);
    await textBlock(page).first().click();
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    const pill = moreButton(page);
    await expect(pill).toHaveAttribute("aria-haspopup", "dialog");
    await pill.click();
    await sheet(page, "Text")
      .getByRole("navigation", { name: "Select" })
      .getByRole("button", { exact: true, name: "Column 1" })
      .click();

    const more = sheet(page, "Column 1");
    await expect(more).toBeVisible();
    await expect(more.getByTestId("inline-padding")).toBeVisible();
    await expect(more.getByRole("group", { name: "Align" })).toBeVisible();
    await expect(more.getByTestId("inline-border")).toBeVisible();
    await more.getByRole("button", { exact: true, name: "Done" }).click();
    await expectBarFits(page);
  });

  test("with nothing selected, opens the email's settings from its Email pill", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    const pill = moreButton(page);
    await expect(pill).toContainText("Email");

    await pill.click();
    const settings = sheet(page, "Email");
    await expect(
      canvas(page).getByRole("textbox", { exact: true, name: "Preheader" })
    ).toBeVisible();
    await settings.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(settings).toBeHidden();
    await expect(pill).toBeFocused();
  });

  test("with nothing selected, shows Email in the dock and adds from a sheet", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");
    await expect(moreButton(page)).toContainText("Email");

    await selectionBar(page)
      .getByRole("button", { exact: true, name: "Add" })
      .click();
    const add = sheet(page, "Add");
    await expect(add).toBeVisible();
    await add.getByRole("button", { name: /Divider/u }).click();

    await expect(add).toBeHidden();
    await expect(
      canvas(page).getByRole("group", { name: /^Divider Block/u })
    ).toBeVisible();
  });

  test("opens More as a sheet that keeps focus, and Escape closes it back to More", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectBlock(page, "A");
    await moreButton(page).focus();
    await page.keyboard.press("Enter");
    const more = sheet(page, "Text");
    await expect(more).toBeVisible();
    await expect.poll(() => holdsFocus(more)).toBe(true);
    // Focus lands inside the sheet body, not on Done in the header.
    await expect(more.locator('[data-action="crumb-email"]')).toBeFocused();

    for (const key of ["Tab", "Shift+Tab"]) {
      let atPage = false;
      for (let step = 0; step < 30; step += 1) {
        await page.keyboard.press(key);
        await expect(more).toBeVisible();
        const inSheet = await holdsFocus(more);
        if (inSheet) {
          atPage = false;
        } else {
          expect(atPage).toBe(false);
          expect(await heldOrAtPage(page, more)).toBe(true);
          atPage = true;
        }
      }
      if (atPage) {
        await page.keyboard.press(key);
      }
      await expect.poll(() => holdsFocus(more)).toBe(true);
    }

    // Escape from Done closes the sheet, and focus goes back to More.
    await more.getByRole("button", { exact: true, name: "Done" }).focus();
    await page.keyboard.press("Escape");
    await expect(more).toBeHidden();
    await expect(moreButton(page)).toBeFocused();
  });

  test("closes More with Done, back to More, and a press on the dimmed email", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectBlock(page, "A");
    await moreButton(page).click();
    const more = sheet(page, "Text");
    await more.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(more).toBeHidden();
    await expect(moreButton(page)).toBeFocused();

    await moreButton(page).click();
    await expect(more).toBeVisible();
    const moreBox = await boxOf(more);
    await page.mouse.click(moreBox.x + 10, moreBox.y - 20);
    await expect(more).toBeHidden();
  });

  test("edits padding and border inline inside More without nested popovers", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectBlock(page, "A");
    await moreButton(page).click();
    const more = sheet(page, "Text");
    await expect(more.getByTestId("inline-padding")).toBeVisible();
    await more.locator('[data-action="add-border"]').click();
    await expect(
      more.getByRole("spinbutton", { name: "Border width (px)" })
    ).toBeFocused();
    await expect(canvas(page).getByRole("dialog")).toHaveCount(1);
  });

  test("moves a Row in the Rows sheet from the top bar's menu", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await topMenuButton(page).click();
    const menu = sheet(page, "More");
    await menu.getByRole("button", { name: /^Rows/u }).click();
    const rows = sheet(page, "Rows");
    // Focus goes into the sheet that takes the menu's place.
    await expect.poll(() => holdsFocus(rows)).toBe(true);

    await rows
      .getByRole("button", { exact: true, name: "Move Row 1 of 2 down" })
      .click();

    await expect(structure(page)).resolves.toEqual([[["B"]], [["A"]]]);
    // Focus stays with the Row, which can't go further down.
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 2 of 2 up" })
    ).toBeFocused();

    await rows.getByRole("button", { exact: true, name: "Back" }).click();
    await expect(menu.getByRole("button", { name: /^Rows/u })).toBeFocused();

    // Done, Escape and clicking the dimmed backdrop all return to the menu with focus on Rows.
    await menu.getByRole("button", { name: /^Rows/u }).click();
    await expect.poll(() => holdsFocus(rows)).toBe(true);
    await rows.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(menu.getByRole("button", { name: /^Rows/u })).toBeFocused();

    await menu.getByRole("button", { name: /^Rows/u }).click();
    await expect.poll(() => holdsFocus(rows)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu.getByRole("button", { name: /^Rows/u })).toBeFocused();

    await menu.getByRole("button", { name: /^Rows/u }).click();
    await expect.poll(() => holdsFocus(rows)).toBe(true);
    const box = await boxOf(rows);
    await page.mouse.click(box.x + 10, box.y - 20);
    await expect(menu.getByRole("button", { name: /^Rows/u })).toBeFocused();

    await menu.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(topMenuButton(page)).toBeFocused();
  });

  test("closing the phone Add sheet with Done or Escape with a Row selected returns to its opener", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await pickFromCrumbs(page, "A", "Row 1");
    await expect(selectionBar(page)).toHaveAccessibleName("Row 1 settings");
    await moreButton(page).focus();

    await page.keyboard.press("/");
    const add = sheet(page, "Add");
    await expect(add).toBeVisible();
    await add.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(add).toBeHidden();
    await expect(moreButton(page)).toBeFocused();

    await moreButton(page).focus();
    await page.keyboard.press("/");
    await expect(add).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(add).toBeHidden();
    await expect(moreButton(page)).toBeFocused();
  });

  test("exhausting Redo in the top bar's menu keeps focus inside the menu sheet", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await textOf(page, "A").click();
    await page.keyboard.type("B");
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    await undoButton(page).click();

    await topMenuButton(page).click();
    const menu = sheet(page, "More");
    const redo = menu.getByRole("button", { exact: true, name: "Redo" });
    await expect(redo).toBeEnabled();
    await redo.focus();
    await page.keyboard.press("Enter");

    await expect(redo).toBeDisabled();
    await expect(menu).toBeVisible();
    await expect.poll(() => holdsFocus(menu)).toBe(true);
  });

  test("undoing a focused Row in the Rows sheet keeps focus inside the sheet", async ({
    page,
  }) => {
    await page.goto("/");
    await setValue(page, emailWith([]));
    await canvas(page)
      .getByRole("button", { exact: true, name: "Add 100 Row" })
      .click();
    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /^Rows/u }).click();
    await sheet(page, "Rows")
      .getByRole("button", { exact: true, name: "Add a Row" })
      .click();
    await sheet(page, "Add")
      .getByRole("button", { exact: true, name: "Add 100 Row" })
      .click();
    await expect(structure(page)).resolves.toEqual([[[]], [[]]]);

    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /^Rows/u }).click();
    const rows = sheet(page, "Rows");
    const row2 = rows.getByRole("button", {
      exact: true,
      name: "Row 2 of 2: Empty Row",
    });
    await row2.focus();
    await page.keyboard.press("ControlOrMeta+z");

    await expect(rows).toBeVisible();
    await expect(
      rows.getByRole("button", {
        exact: true,
        name: "Row 1 of 1: Empty Row",
      })
    ).toBeFocused();

    // Undoing the only Row left keeps focus on Add a Row inside the sheet.
    await page.keyboard.press("ControlOrMeta+z");
    await expect(rows).toBeVisible();
    await expect(
      rows.getByRole("button", { exact: true, name: "Add a Row" })
    ).toBeFocused();
  });

  test("names Empty Row and every Move Row button by Row in the phone Rows sheet, and passes accessibility checks", async ({
    page,
  }) => {
    await page.goto("/");
    const base = emailWith([[[]], [["Middle"]], [["Last"]]]);
    await setValue(page, {
      ...base,
      rows: base.rows.map((row, index) =>
        index === 0 ? { ...row, props: { showOn: "desktop" } } : row
      ),
    });

    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /^Rows/u }).click();
    const rows = sheet(page, "Rows");

    // Empty Row includes its visible "Empty Row" label in its accessible name.
    await expect(
      rows.getByRole("button", {
        exact: true,
        name: "Row 1 of 3: Empty Row. Desktop only",
      })
    ).toBeVisible();

    // Every Row's move buttons have distinct Row-identifying names and boundary states.
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 1 of 3 up" })
    ).toBeDisabled();
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 1 of 3 down" })
    ).toBeEnabled();
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 2 of 3 up" })
    ).toBeEnabled();
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 2 of 3 down" })
    ).toBeEnabled();
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 3 of 3 up" })
    ).toBeEnabled();
    await expect(
      rows.getByRole("button", { exact: true, name: "Move Row 3 of 3 down" })
    ).toBeDisabled();

    expect(await violations(page)).toStrictEqual([]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).theme = "dark";
    });
    expect(await violations(page)).toStrictEqual([]);
  });

  test("switches the view from the top bar's menu, the Phone view first", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await topMenuButton(page).click();
    const menu = sheet(page, "More");
    const desktop = menu.getByRole("button", { exact: true, name: "Desktop" });
    await expect(
      menu.getByRole("button", { exact: true, name: "Phone" })
    ).toHaveAttribute("aria-pressed", "true");

    await desktop.click();

    await expect(desktop).toHaveAttribute("aria-pressed", "true");
  });

  test("shows Style at the bottom, and its Done goes back to Edit", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    const style = canvas(page).getByTestId("style-panel");
    await expect(style).toBeInViewport();
    const topBar = await boxOf(canvas(page).locator('[part="top-bar"]'));
    const styleBox = await boxOf(style);
    expect(styleBox.y).toBeGreaterThanOrEqual(topBar.y + topBar.height);
    expect(styleBox.y + styleBox.height).toBeGreaterThanOrEqual(
      PHONE_VIEWPORT.height - 24
    );

    await style.getByRole("button", { exact: true, name: "Done" }).click();

    await expect(
      canvas(page).getByRole("tab", { exact: true, name: "Edit" })
    ).toHaveAttribute("aria-selected", "true");
    await expect(textBlock(page)).toBeVisible();
  });

  test("shows Style's sections one at a time, in a sheet that keeps its height", async ({
    page,
  }) => {
    await openFullWidth(page);
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    const panel = canvas(page).getByTestId("style-panel");
    const sections = panel.getByRole("group", { name: "Style settings" });
    const colors = sections.getByRole("button", {
      exact: true,
      name: "Colors",
    });
    const type = sections.getByRole("button", { exact: true, name: "Text" });
    await expect(colors).toHaveAttribute("aria-pressed", "true");
    await expect(styleSetting(page, "Page")).toBeVisible();
    await expect(styleSetting(page, "Headings")).toBeHidden();
    const { height } = await boxOf(panel);

    await type.click();
    await expect(type).toHaveAttribute("aria-pressed", "true");
    await expect(styleSetting(page, "Headings")).toBeVisible();
    await expect(styleSetting(page, "Page")).toBeHidden();
    const after = await boxOf(panel);
    expect(after.height).toBe(height);

    await sections
      .getByRole("button", { exact: true, name: "Button corners" })
      .click();
    await panel.getByRole("radio", { name: "Pill" }).check();
    // Its section's name isn't shown again, but the way back to the default is.
    await panel.getByRole("button", { name: /^Use the default/u }).click();
    await expect(panel.getByRole("radio", { name: "Pill" })).not.toBeChecked();
  });

  test("goes to the section of the setting a callout's button changes", async ({
    page,
  }) => {
    const email = emailWith([[["A"]]]);
    const block = email.rows[0]?.columns[0]?.blocks[0];
    if (block) {
      Object.assign(block.props, { fontSize: 20 });
    }
    await page.goto("/");
    await setValue(page, email);
    await selectBlock(page, "A");
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    const panel = canvas(page).getByTestId("style-panel");
    await expect(
      panel.getByRole("button", { exact: true, name: "Colors" })
    ).toHaveAttribute("aria-pressed", "true");

    await panel
      .getByRole("button", { name: "Make all body text 20px" })
      .click();
    await expect(
      panel.getByRole("button", { exact: true, name: "Text" })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(styleSetting(page, "Body text")).toBeFocused();

    // Opening a Size sheet on phone shows the title once (in the sheet head, not duplicated).
    await styleSetting(page, "Body text").click();
    const sizeSheet = canvas(page).locator('dialog[data-place="stylePopover"]');
    await expect(sizeSheet).toBeVisible();
    await expect(sizeSheet.getByText("Body text size")).toHaveCount(1);
  });

  for (const width of [390, 320]) {
    test(`shows a custom Button corners tile in one row without overflowing at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ height: 800, width });
      const email = emailWith([[[]]]);
      email.rows[0]?.columns[0]?.blocks.push({
        id: "button-1",
        props: { label: "Shop" },
        type: "button",
      });
      email.settings.style = { buttonBorderRadius: 12 };
      await openFullWidth(page);
      await page.locator("mailquilt-shell").evaluate((element, value) => {
        (element as MailquiltShell).value = value;
      }, email);
      await canvas(page)
        .getByRole("tab", { exact: true, name: "Style" })
        .click();
      const panel = canvas(page).getByTestId("style-panel");
      await panel
        .getByRole("button", { exact: true, name: "Button corners" })
        .click();

      const custom = panel.getByRole("radio", { name: "12px" });
      await expect(panel.getByRole("radio")).toHaveCount(4);
      await expect(custom).toBeChecked();
      await expect(custom).toBeVisible();
      expect(
        await panel
          .getByRole("radiogroup")
          .evaluate(
            ({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth
          )
      ).toBe(true);
      for (const theme of ["light", "dark"]) {
        await page.locator("mailquilt-shell").evaluate((element, chosen) => {
          element.setAttribute("theme", chosen);
        }, theme);
        expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
      }
    });
  }

  test("keeps the font the arrow keys are on in sight, in the font sheet", async ({
    page,
  }) => {
    // Enough of the Host app's fonts that the list scrolls.
    await page.route("https://fonts.example.com/**", (route) =>
      route.fulfill({ body: "", contentType: "text/css" })
    );
    await openEmail(page, [[["A"]]]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).fonts = Array.from(
        { length: 30 },
        (_, index) => ({
          fallback: "serif",
          name: `Font ${index}`,
          url: `https://fonts.example.com/${index}.css`,
        })
      );
    });
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    // On a phone, the fonts are in the Text section.
    await canvas(page)
      .getByRole("button", { exact: true, name: "Text" })
      .click();
    await styleSetting(page, "Headings").focus();
    await page.keyboard.press("Enter");
    const search = canvas(page).getByRole("combobox", { name: "Search fonts" });
    await expect(search).toBeFocused();

    for (let step = 0; step < 30; step += 1) {
      await page.keyboard.press("ArrowDown");
    }
    const active = canvas(page).locator('[role="option"][data-active]');
    await expect(active).toBeInViewport({ ratio: 1 });
    // The list scrolls under the search field, which stays in sight.
    await expect(search).toBeInViewport({ ratio: 1 });
  });

  test("keeps Tab in a Style sheet, at its first and last stops", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    // On a phone, the fonts are in the Text section.
    await canvas(page)
      .getByRole("button", { exact: true, name: "Text" })
      .click();
    await styleSetting(page, "Headings").focus();
    await page.keyboard.press("Enter");
    const fonts = sheet(page, "Headings");
    await expect(fonts).toBeVisible();

    // Round past both ends, which the Style panel's own Tab used to leave by.
    // Chromium and WebKit stop once at the page itself on the way round, for
    // the browser's own controls, but never at the Style panel behind.
    await fonts.getByRole("button", { exact: true, name: "Back" }).focus();
    for (const key of ["Shift+Tab", "Tab"]) {
      let atPage = false;
      for (let step = 0; step < 5; step += 1) {
        await page.keyboard.press(key);
        await expect(fonts).toBeVisible();
        const inSheet = await holdsFocus(fonts);
        if (inSheet) {
          atPage = false;
        } else {
          expect(atPage).toBe(false);
          expect(await heldOrAtPage(page, fonts)).toBe(true);
          atPage = true;
        }
      }
      if (atPage) {
        await page.keyboard.press(key);
      }
      await expect.poll(() => holdsFocus(fonts)).toBe(true);
    }
  });

  test("checks the email, with its Problems at the bottom", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await checkTab(page).click();

    await expect(checkPanel(page)).toContainText("No preheader");
    await expect(checkPanel(page)).toBeInViewport();
    const topBar = await boxOf(canvas(page).locator('[part="top-bar"]'));
    const checkBox = await boxOf(checkPanel(page));
    expect(checkBox.y).toBeGreaterThan(topBar.y + topBar.height);
    expect(checkBox.y + checkBox.height).toBeGreaterThanOrEqual(
      PHONE_VIEWPORT.height - 24
    );
  });

  test("shows the link a Button field will save inside the phone Inspector sheet", async ({
    page,
  }) => {
    const email = emailWith([[[]]]);
    email.rows[0]?.columns[0]?.blocks.push({
      id: "button-1",
      props: { label: "Shop" },
      type: "button",
    });
    await openFullWidth(page);
    await setValue(page, email);
    await canvas(page).getByRole("group", { name: "Button Block" }).click();
    await moreButton(page).click();

    const more = sheet(page, "Button");
    await more
      .getByRole("textbox", { exact: true, name: "Link" })
      .fill("example.com");

    await expect(more.getByText("Links to https://example.com")).toBeInViewport(
      { ratio: 1 }
    );
  });

  test("fixes a Problem with the email's own field in More", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await checkTab(page).click();

    await checkPanel(page)
      .getByRole("button", { exact: true, name: "Add a preheader" })
      .click();

    const more = sheet(page, "Email");
    await expect(more).toBeVisible();
    await expect(
      canvas(page).getByRole("textbox", { exact: true, name: "Preheader" })
    ).toBeFocused();
    const note = more.locator('[data-place="fixNote"]');
    await expect(note).toBeVisible();
    await expect(note).toBeInViewport();
    await expect(note).toContainText("No preheader");
    expect(await violations(page, "mailquilt-editor")).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(more).toBeHidden();
    await expect(canvas(page).locator('[data-place="fixNote"]')).toHaveCount(0);
  });

  test("shows Check's fix note inside the phone Inspector sheet for a Menu link", async ({
    page,
  }) => {
    const email = emailWith([[[]]]);
    email.rows[0]?.columns[0]?.blocks.push({
      id: "menu-1",
      props: {
        links: [{ label: "Click here", url: "https://northbound.co/go" }],
      },
      type: "menu",
    });
    await page.goto("/");
    await setValue(page, email);
    await checkTab(page).click();

    await checkPanel(page)
      .getByRole("button", { exact: true, name: "Change the text" })
      .click();

    const menuSheet = sheet(page, "Menu");
    await expect(menuSheet).toBeVisible();
    await expect(
      menuSheet.getByRole("textbox", { exact: true, name: "Click here Label" })
    ).toBeFocused();
    const note = menuSheet.locator('[data-place="fixNote"]');
    await expect(note).toBeVisible();
    await expect(note).toBeInViewport();
    await expect(note).toContainText("Click here");
  });

  test("shows Check's Problems over the inbox, and only their head over the text", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await checkTab(page).click();
    const fix = checkPanel(page).getByRole("button", {
      exact: true,
      name: "Add a preheader",
    });
    await expect(fix).toBeVisible();

    await canvas(page)
      .getByRole("tab", { exact: true, name: "Plain text" })
      .click();
    await expect(fix).toBeHidden();

    await canvas(page)
      .getByRole("button", { exact: true, name: "Show what Check found" })
      .click();
    await expect(fix).toBeVisible();
  });

  test("shows Check's failed Copy text notice inline inside the phone code card at 390px without colliding with Problems", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 390 });
    await openFullWidth(page);
    await checkTab(page).click();
    await canvas(page)
      .getByRole("tab", { exact: true, name: "Plain text" })
      .click();
    await page.evaluate(() => {
      document.execCommand = () => false;
    });

    await canvas(page).getByRole("button", { name: "Copy text" }).click();

    const codeCard = canvas(page).getByTestId("check-code");
    const notice = codeCard.getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "Couldn't copy. Select the text and copy it instead."
    );
    expect(
      await codeCard.evaluate(
        ({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth
      )
    ).toBe(true);
    const noticeBox = await boxOf(notice);
    const dockBox = await boxOf(canvas(page).getByTestId("check-dock"));
    expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(dockBox.y);
    // Opening the phone top menu closes it on first Escape while leaving Check's notice intact.
    await topMenuButton(page).click();
    const topMenu = sheet(page, /^Email/u);
    await expect(topMenu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(topMenu).toBeHidden();
    await expect(notice).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.locator("mailquilt-shell").evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page, "mailquilt-shell")).toStrictEqual([]);
    }
  });

  test("closes a sheet dragged down by its grab, but not a drag that starts in it", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await topMenuButton(page).click();
    const menu = sheet(page, "More");
    // Once it has slid into place.
    await expect(menu).toHaveCSS("opacity", "1");
    const title = await boxOf(menu.getByRole("heading", { name: "More" }));

    // From the sheet's title to the dimmed page above it.
    await page.mouse.move(title.x + 4, title.y + 4);
    await page.mouse.down();
    await page.mouse.move(title.x + 4, title.y - 120);
    await page.mouse.up();
    await expect(menu).toBeVisible();

    const grab = await boxOf(menu.getByTestId("sheet-grab"));
    await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(grab.x + grab.width / 2, grab.y + 150, { steps: 5 });
    await expect(menu).toHaveCSS("translate", "none");
    await page.mouse.up({ button: "right" });
    await expect(menu).toBeVisible();

    await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
    await page.mouse.down();
    await page.mouse.move(grab.x + grab.width / 2, grab.y + 150, { steps: 5 });
    await page.mouse.up();
    await expect(menu).toBeHidden();
  });

  test("cancels the link sheet with Escape from its Apply button", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await textOf(page, "A").click();
    await canvas(page)
      .getByRole("button", { exact: true, name: "Link" })
      .click();
    const link = sheet(page, "Link");
    await expect(linkUrlField(page)).toBeFocused();

    await link.getByRole("button", { exact: true, name: "Apply" }).focus();
    await page.keyboard.press("Escape");

    await expect(link).toBeHidden();
  });

  test("leaves the page usable when More, left open in Edit, is behind Check", async ({
    page,
  }) => {
    // Narrow desktop where Inspector floats behind the top-right toggle pill.
    await page.setViewportSize({ height: 800, width: 900 });
    await openEmail(page, [[["A"]]]);
    await blockWith(page, "A").focus();
    await moreButton(page).click();
    await checkTab(page).click();

    await page.setViewportSize(PHONE_VIEWPORT);

    await expect(checkPanel(page)).toBeVisible();
    // No sheet is open where it can't be seen, which would make the page
    // inert, and the press would land on nothing.
    await expect
      .poll(() =>
        canvas(page).evaluate(
          (element) =>
            element.shadowRoot?.querySelectorAll("dialog[open]").length
        )
      )
      .toBe(0);
    await page
      .getByRole("button", { exact: true, name: "Host button" })
      .click({ timeout: 3000 });
  });

  test("passes the accessibility checks with a sheet open", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    expect(await violations(page)).toEqual([]);

    await selectBlock(page, "A");
    await moreButton(page).click();
    await expect(sheet(page, "Text")).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test("gives the desktop layout back, with the same email, once there's room", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await topMenuButton(page).click();

    await page.setViewportSize({ height: 800, width: 1280 });

    await expect(sheet(page, "More")).toHaveCount(0);
    await expect(textOf(page, "A")).toBeVisible();
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Redo" })
    ).toBeVisible();
  });

  test("lays out in a host sized to fit its content", async ({ page }) => {
    await page.goto("/");
    // Reported only to the page's error listeners, not as an uncaught error or
    // a console message.
    const reported = await hostEvents(page, "error", ["message"]);
    // As a flex item that isn't stretched takes the width of what's inside, up
    // to the width there is.
    await page.addStyleTag({
      content:
        "mailquilt-editor { align-self: flex-start !important; max-width: 100% !important }",
    });
    await expect(textBlock(page)).toHaveText("Hello");
    const { width: narrowWidth } = await boxOf(canvas(page));
    expect(narrowWidth).toBeLessThan(PHONE_VIEWPORT.width);

    await page.setViewportSize({ height: 800, width: 1280 });
    await expect
      .poll(async () => {
        const box = await boxOf(canvas(page));
        return box.width;
      })
      .toBeGreaterThanOrEqual(PHONE_VIEWPORT.width);
    await settle(page);
    await expect(textBlock(page)).toHaveText("Hello");
    expect(await reported()).toStrictEqual([]);
  });

  test("lets keyboard users navigate the phone dock and move between Done and target breadcrumbs in More", async ({
    page,
  }) => {
    await openEmail(page, [[["Text"]]]);
    await selectBlock(page, "Text");

    const add = selectionBar(page).getByRole("button", {
      exact: true,
      name: "Add",
    });
    const pill = moreButton(page);
    await add.focus();
    await page.keyboard.press("ArrowRight");
    await expect(pill).toBeFocused();
    await page.keyboard.press("Enter");

    const more = sheet(page, "Text");
    await expect(more).toBeVisible();
    const emailCrumb = more.locator('[data-action="crumb-email"]');
    const rowCrumb = more.locator('[data-action="crumb-row"]');
    const colCrumb = more.locator('[data-action="crumb-column"]');
    const done = more.getByRole("button", { exact: true, name: "Done" });

    await expect(emailCrumb).toBeFocused();

    // Done precedes the breadcrumbs in DOM order, so Shift+Tab reaches Done and Tab walks the breadcrumbs.
    await page.keyboard.press("Shift+Tab");
    await expect(done).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(emailCrumb).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(rowCrumb).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(colCrumb).toBeFocused();
  });

  test("announces row reorder, block move, and link list edits inside the active phone modal sheet", async ({
    page,
  }) => {
    await page.goto("/");
    const doc = emailWith([[["First", "Second"]], [["Third"]]]);
    doc.rows[0]?.columns[0]?.blocks.push({
      id: "menu-1",
      props: {
        links: [{ label: "Home", url: "https://example.com" }],
      },
      type: "menu",
    });
    await setValue(page, doc);
    await expect(textBlock(page).first()).toBeVisible();

    // Capture the main editor status node before opening any phone sheet so we
    // can verify the exact same DOM node stays mounted across sheet closure.
    const mainStatusHandle = await canvas(page).evaluateHandle((el) =>
      el.shadowRoot?.querySelector('[role="status"]:not([data-sheet-status])')
    );

    // Rows sheet: moving Row 1 down announces inside dialog.rows-sheet.
    await topMenuButton(page).click();
    await canvas(page).getByRole("button", { name: /^Rows/u }).click();
    const rowsSheet = sheet(page, /^Rows/u);
    await expect(rowsSheet).toBeVisible();
    await rowsSheet.locator('[data-move="down"]').first().click();
    await expect(rowsSheet.getByRole("status")).toHaveText(
      "Row moved to position 2 of 2."
    );
    expect(
      await canvas(page)
        .locator('[role="status"]')
        .evaluateAll((els) => els.filter((el) => el.textContent?.trim()).length)
    ).toBe(1);
    await rowsSheet.getByRole("button", { exact: true, name: "Done" }).click();
    await sheet(page, "More")
      .getByRole("button", { exact: true, name: "Done" })
      .click();

    // More sheet: moving a Block announces inside More's dialog.
    await selectBlock(page, "First");
    await moreButton(page).click();
    const more = morePanel(page);
    await expect(more).toBeVisible();
    await more.getByRole("button", { exact: true, name: "Move down" }).click();
    await expect(more.getByRole("status")).toContainText("Moved to Row");
    await more.getByRole("button", { exact: true, name: "Done" }).click();

    // Menu Inspector sheet: adding a link announces inside the modal dialog.
    await canvas(page).locator('[data-block-id="menu-1"]').click();
    await moreButton(page).click();
    const menuSheet = sheet(page, "Menu");
    await expect(menuSheet).toBeVisible();
    await menuSheet
      .getByRole("button", { exact: true, name: "Add link" })
      .click();
    await expect(menuSheet.getByRole("status")).toHaveText(
      "Link 2 added, position 2 of 2."
    );
    await menuSheet.getByRole("button", { exact: true, name: "Done" }).click();
    await expect(menuSheet).toBeHidden();

    // After closing all sheets, the main status region keeps the exact same
    // DOM node reference and announces subsequent non-sheet edits in place.
    await canvas(page).locator('[data-block-id="menu-1"]').click();
    await page.keyboard.press("Delete");
    await expect
      .poll(() =>
        canvas(page).evaluate((el, saved) => {
          const current = el.shadowRoot?.querySelector(
            '[role="status"]:not([data-sheet-status])'
          );
          return {
            sameNode: current !== null && current === saved,
            text: current?.textContent?.trim() ?? "",
          };
        }, mainStatusHandle)
      )
      .toStrictEqual({
        sameNode: true,
        text: "Block deleted.",
      });
    await mainStatusHandle.dispose();
  });

  test("opens the Add sheet immediately from Start screen via Top bar menu -> Rows -> Add a row", async ({
    page,
  }) => {
    await page.goto("/");
    const starter = emailWith([[["Starter"]]]);
    const empty = { ...emailWith([]), rows: [] };
    await canvas(page).evaluate(
      (el, { emptyDoc, starterDoc }) => {
        const editor = el as MailquiltEditor;
        editor.starterEmails = [
          {
            description: "Simple newsletter",
            email: starterDoc,
            name: "Newsletter",
          },
        ];
        editor.value = emptyDoc;
      },
      { emptyDoc: empty, starterDoc: starter }
    );

    await expect(
      canvas(page).getByRole("button", { name: /^Blank/u })
    ).toBeVisible();
    await topMenuButton(page).click();
    await canvas(page).getByRole("button", { name: /^Rows/u }).click();
    const rowsSheet = sheet(page, /^Rows/u);
    await rowsSheet
      .getByRole("button", { exact: true, name: "Add a Row" })
      .click();

    await expect(sheet(page, "Add")).toBeVisible();
    await expect(
      canvas(page).getByRole("button", { name: /^Blank/u })
    ).toHaveCount(0);
  });

  test("shows Phone-value clear controls and failed image-upload errors visibly inside the phone Inspector sheet", async ({
    page,
  }) => {
    await page.goto("/");
    const doc = emailWith([[["Sized"]]]);
    const text = doc.rows[0]?.columns[0]?.blocks[0];
    if (text?.type === "text") {
      text.props.fontSize = 16;
      text.props.phone = { fontSize: 18 };
    }
    doc.rows[0]?.columns[0]?.blocks.push({
      id: "img-1",
      props: { alt: "Photo" },
      type: "image",
    });
    await setValue(page, doc);
    await expect(textBlock(page).first()).toBeVisible();

    // Text fontSize Phone value clear button is visible inside the Inspector sheet.
    await selectBlock(page, "Sized");
    await moreButton(page).click();
    const textSheet = sheet(page, "Text");
    await expect(textSheet).toBeVisible();
    const clearPhone = textSheet.getByRole("button", {
      name: "Use the desktop value (16px)",
    });
    await expect(clearPhone).toBeVisible();
    await expect(clearPhone).toBeInViewport({ ratio: 1 });
    await textSheet.getByRole("button", { exact: true, name: "Done" }).click();

    // Failed image upload error is visible inside the Image Inspector sheet.
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).uploadImage = () =>
        Promise.reject(new Error("Upload failed"));
    });
    await canvas(page).locator('[data-block-id="img-1"]').click();
    await moreButton(page).click();
    const imageSheet = sheet(page, "Image");
    await expect(imageSheet).toBeVisible();
    const fileInput = imageSheet.locator('input[type="file"]');
    await fileInput.setInputFiles({
      buffer: Buffer.from("fake"),
      mimeType: "image/png",
      name: "photo.png",
    });
    const uploadError = imageSheet.getByTestId("upload-error");
    await expect(uploadError).toBeVisible();
    await expect(uploadError).toBeInViewport({ ratio: 1 });
  });

  test("keeps Check code cards within the phone viewport, avoids Done/title overlap in back-button sheets, and keeps wheel focus inside phone More", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await editorOf(page, 390);

    // S21A-01: Check Plain text & HTML cards stay inside check-stage on phone.
    await checkTab(page).click();
    await canvas(page)
      .getByRole("tab", { exact: true, name: "Plain text" })
      .click();
    const stage = canvas(page).getByTestId("check-stage");
    const plainCard = canvas(page).getByTestId("check-code");
    await expect(plainCard).toBeVisible();
    const stageBox = await boxOf(stage);
    const plainBox = await boxOf(plainCard);
    expect(plainBox.x + plainBox.width).toBeLessThanOrEqual(
      stageBox.x + stageBox.width
    );
    const stageMetrics = await stage.evaluate(
      ({ clientWidth, scrollWidth }) => ({ clientWidth, scrollWidth })
    );
    expect(stageMetrics.scrollWidth).toBeLessThanOrEqual(
      stageMetrics.clientWidth
    );

    // S28A-04: Top bar menu hides View switcher in Check mode.
    await topMenuButton(page).click();
    const checkMenu = sheet(page, "More");
    await expect(checkMenu).toBeVisible();
    await expect(checkMenu.locator('[data-action="view-desktop"]')).toHaveCount(
      0
    );
    await checkMenu.getByRole("button", { exact: true, name: "Done" }).click();

    // S26A-2 & S25A-4 & L-7: Back-button sheet header, wheel focus in More, and aria-haspopup="dialog".
    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();
    await expect(barButton(page, "Add")).toHaveAttribute(
      "aria-haspopup",
      "dialog"
    );

    await textOf(page, "Hello").click();
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Link" })
    ).toHaveAttribute("aria-haspopup", "dialog");
    await canvas(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();

    await expect(moreButton(page)).toHaveAttribute("aria-haspopup", "dialog");
    await moreButton(page).click();
    const more = morePanel(page);
    await expect(more).toBeVisible();

    // S25A-4: Wheel on focused number input in More blurs into the dialog sheet without stepping.
    const lineHeight = more.getByRole("spinbutton").first();
    await lineHeight.focus();
    await expect(lineHeight).toBeFocused();
    const beforeVal = await lineHeight.inputValue();
    await lineHeight.dispatchEvent("wheel", { deltaY: 100 });
    await expect(lineHeight).not.toBeFocused();
    await expect.poll(() => holdsFocus(more)).toBe(true);
    expect(await lineHeight.inputValue()).toBe(beforeVal);

    // S26A-3: pointercancel past CLOSE_DRAG_PX snaps back instead of closing.
    const grab = more.getByTestId("sheet-grab");
    const grabBox = await boxOf(grab);
    const startX = grabBox.x + grabBox.width / 2;
    const startY = grabBox.y + grabBox.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, startY + 120);
    await expect
      .poll(() => more.evaluate((el) => el.style.translate))
      .toBe("0px 120px");
    await grab.dispatchEvent("pointercancel");
    await page.mouse.up();
    await expect(more).toBeVisible();
    expect(await more.evaluate((el) => el.style.translate)).toBe("");
    await more.getByRole("button", { exact: true, name: "Done" }).click();

    // S26A-2: Back-button sheet (Rows from Top bar menu) does not overlap Done with title.
    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /^Rows/u }).click();
    const rowsSheet = sheet(page, "Rows");
    await expect(rowsSheet).toBeVisible();
    const titleBox = await boxOf(
      rowsSheet.getByRole("heading", { name: "Rows" })
    );
    const doneBox = await boxOf(
      rowsSheet.getByRole("button", { exact: true, name: "Done" })
    );
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(doneBox.x);
    await rowsSheet.getByRole("button", { exact: true, name: "Done" }).click();
  });

  test("does not dock More or keep Add open on a phone editing a narrow email, and handles missing email in Top bar menu", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 844, width: 610 });
    await page.goto("/");
    const narrow = emailWith([[["Narrow"]]]);
    narrow.settings.width = 150;
    await setValue(page, narrow);
    await expect(textBlock(page).first()).toBeVisible();

    // S24A-2: Opening More on a phone with a 150px email does not render the docked panel.
    await selectBlock(page, "Narrow");
    await moreButton(page).click();
    await expect(morePanel(page)).toBeVisible();
    await expect(morePanel(page)).toHaveRole("dialog");
    await expect(canvas(page).getByTestId("more-dock")).toHaveCount(0);
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Done" })
      .click();

    // P5-3: Adding a Block from the phone Add sheet closes the sheet even for a 150px email.
    await moreButton(page).click();
    await sheet(page, "Text")
      .getByRole("navigation", { name: "Select" })
      .getByRole("button", { exact: true, name: "Email" })
      .click();
    await sheet(page, "Email")
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    await barButton(page, "Add").click();
    const addSheet = sheet(page, "Add");
    await expect(addSheet).toBeVisible();
    await addSheet.getByRole("button", { name: /Divider/u }).click();
    await expect(addSheet).toBeHidden();

    // S25A-3 & S25B-03: Clearing value while Rows sheet is open normalizes to top menu with Rows disabled.
    await topMenuButton(page).click();
    await canvas(page).getByRole("button", { name: /^Rows/u }).click();
    await expect(sheet(page, /^Rows/u)).toBeVisible();
    await setValue(page, undefined);
    await setValue(page, emailWith([[["Back"]]]));
    await expect(sheet(page, /^Rows/u)).toHaveCount(0);
  });

  test("closes the phone Color picker sheet on Escape from the shade slider without auto-focusing Hex on tap", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await editorOf(page, 390);
    await selectBlock(page, "Hello");
    await moreButton(page).click();
    const more = morePanel(page);
    await expect(more).toBeVisible();

    const pickerBtn = more.getByRole("button", {
      exact: true,
      name: "Color picker",
    });
    await pickerBtn.click();
    const colorSheet = canvas(page).getByTestId("color-picker-sheet");
    await expect(colorSheet).toBeVisible();
    await expect(
      colorSheet.getByRole("textbox", { exact: true, name: "Hex" })
    ).not.toBeFocused();

    const shade = colorSheet.getByRole("slider", { name: /shade/iu });
    await shade.focus();
    await expect(shade).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(colorSheet).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(colorSheet).toHaveCount(0);
    await expect(pickerBtn).toBeFocused();
  });
});

test.describe("the Shell on a phone", () => {
  test.use({ viewport: PHONE_VIEWPORT });

  test("puts its name, Not on this device, Export and Import in the top bar's menu", async ({
    page,
  }) => {
    await page.goto("/shell.html?narrow");
    await expect(textBlock(page)).toBeVisible();
    await topMenuButton(page).click();
    await expect(sheet(page, /^Email/u)).toBeVisible();
    // The Shell's are slotted into the sheet, so they're the editor's children.
    const menu = canvas(page);

    await expect(
      menu.getByRole("group", { name: "Not on this device" })
    ).toBeVisible();
    await expect(
      menu.getByRole("button", { exact: true, name: "Export HTML file" })
    ).toBeVisible();
    await expect(
      menu.getByRole("button", { exact: true, name: "Import JSON…" })
    ).toBeVisible();
    const fade = menu.getByRole("button", { exact: true, name: "Fade" });
    await fade.click();
    await expect(fade).toHaveAttribute("aria-pressed", "true");
  });

  test("marks empty-email Export actions disabled with a programmatic reason in the phone menu", async ({
    page,
  }) => {
    let downloads = 0;
    page.on("download", () => {
      downloads += 1;
    });
    await page.goto("/shell.html?narrow&refused-first");
    await expect(
      page.locator("mailquilt-shell").getByRole("alert")
    ).toContainText("newer");

    await topMenuButton(page).click();
    const menu = canvas(page);
    for (const label of ["Export HTML file", "Export JSON file"]) {
      const item = menu.getByRole("button", { exact: true, name: label });
      await expect(item).toHaveAttribute("aria-disabled", "true");
      await expect(item).toHaveAccessibleDescription(
        "Add something to the email first"
      );
    }
    await menu
      .getByRole("button", { exact: true, name: "Export HTML file" })
      .click({ force: true });
    await settle(page);
    expect(downloads).toBe(0);

    await page.locator("mailquilt-shell").evaluate(
      (element, email) => {
        (element as MailquiltShell).value = email;
      },
      emailWith([[["Filled"]]])
    );
    for (const label of ["Export HTML file", "Export JSON file"]) {
      const item = menu.getByRole("button", { exact: true, name: label });
      await expect(item).not.toHaveAttribute("aria-disabled");
      await expect(item).toHaveAccessibleDescription("");
    }
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      menu
        .getByRole("button", { exact: true, name: "Export JSON file" })
        .click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.json$/u);
  });

  test("keeps a host heading's language from the page, and marks its fallback and save status with the editor's language", async ({
    page,
  }) => {
    await page.goto("/shell.html?narrow&save-key=test:phone-lang");
    await expect(textBlock(page)).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.setAttribute("lang", "de");
    });
    await page.locator("mailquilt-shell").evaluate((element) => {
      element.setAttribute("heading", "בריכה");
    });

    await topMenuButton(page).click();
    const menu = canvas(page);
    const title = menu.getByTestId("phone-menu-title");
    await expect(title).not.toHaveAttribute("lang");
    const hebrewHeading = title.getByText("בריכה", { exact: true });
    await expect(hebrewHeading).toBeVisible();
    await expect(hebrewHeading).not.toHaveAttribute("lang");
    await expect(hebrewHeading).toHaveAttribute("dir", "auto");
    await expect(hebrewHeading).toHaveCSS("direction", "rtl");

    await page.locator("mailquilt-shell").evaluate((element) => {
      element.setAttribute("heading", "Welcome email");
    });
    const englishHeading = title.getByText("Welcome email", { exact: true });
    await expect(englishHeading).toBeVisible();
    await expect(englishHeading).not.toHaveAttribute("lang");
    await expect(englishHeading).toHaveCSS("direction", "ltr");

    await menu.getByRole("button", { exact: true, name: "Done" }).click();
    await page.locator("mailquilt-shell").evaluate((element) => {
      element.removeAttribute("heading");
    });
    await focusStartOfTextBlock(page);
    await page.keyboard.type("Saved ");
    await menu.getByRole("button", { exact: true, name: "Done" }).click();
    await topMenuButton(page).click();

    await expect(title).not.toHaveAttribute("lang");
    const fallback = title.getByText("Email", { exact: true });
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute("lang", "en");
    const status = title.getByText("Saved", { exact: true });
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute("lang", "en");
  });

  test("prevents Alt+Left and Alt+Right browser navigation from Shell controls in the phone menu, and passes accessibility checks", async ({
    page,
  }) => {
    await pretendPlatform(page, "Win32");
    await page.goto("/");
    await page.goto("/shell.html?narrow");
    await expect(textBlock(page)).toBeVisible();
    await page.goto("/shell.html?narrow&next");
    await page.goBack();
    await expect(textBlock(page)).toBeVisible();
    const stayedAt = page.url();

    await topMenuButton(page).click();
    const menuSheet = sheet(page, /^Email/u);
    await expect(menuSheet).toBeVisible();
    expect(await violations(page, "mailquilt-shell")).toEqual([]);

    const menu = canvas(page);
    for (const name of ["Fade", "Export HTML file", "Import JSON…"]) {
      const control = menu.getByRole("button", { exact: true, name });
      await control.focus();
      await expect(control).toBeFocused();
      const leftPrevented = await watchPrevented(page, "ArrowLeft");
      const rightPrevented = await watchPrevented(page, "ArrowRight");
      await page.keyboard.press("Alt+ArrowLeft");
      expect(await leftPrevented()).toBe(true);
      await page.keyboard.press("Alt+ArrowRight");
      expect(await rightPrevented()).toBe(true);
      await expect(control).toBeFocused();
      await expect(menuSheet).toBeVisible();
      expect(page.url()).toBe(stayedAt);
    }
  });

  test("says in the Shell's menu why a file couldn't be imported", async ({
    page,
  }) => {
    page.on("filechooser", () => null);
    await page.goto("/shell.html?narrow");
    await expect(textBlock(page)).toBeVisible();
    await topMenuButton(page).click();
    const choosing = page.waitForEvent("filechooser");
    await canvas(page)
      .getByRole("button", { exact: true, name: "Import JSON…" })
      .click();
    const chooser = await choosing;
    await chooser.setFiles({
      buffer: Buffer.from("{not json"),
      mimeType: "application/json",
      name: "email.json",
    });
    // In the open sheet, as the page behind it is inert. The Shell slots it
    // in, so it's in the sheet's accessibility tree, not under it in the DOM.
    await expect(sheet(page, /^Email/u)).toMatchAriaSnapshot(
      "- alert: /couldn't be imported/"
    );
  });
});
