import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  addPanel,
  openAddPanel,
  announcement,
  barButton,
  blockGroup,
  blockProps,
  blockWith,
  boxOf,
  canvas,
  contrast,
  currentValue,
  editorOf,
  emailWith,
  field,
  fireClipboard,
  morePanel,
  moreAction,
  moreButton,
  openBlocks,
  openEmail,
  openMore,
  sameOnEverySide,
  selectionBar,
  selectRow,
  serveImages,
  settle,
  setValue,
  structure,
  test,
  textOf,
  tooltip,
  undo,
  violations,
} from "./helpers.js";

/** Wide enough for More to dock beside the email and the Add panel. */
const WIDE = 1400;

/**
 * Keeps what the editor puts on the clipboard when More's Copy and Cut run the
 * browser's real `execCommand("copy")` (which fires `copy`, prevented by the
 * editor so the system's clipboard isn't touched).
 */
const keepCopies = (page: Page) =>
  page.evaluate(() => {
    const copied: Record<string, string> = {};
    let copyEvents = 0;
    Object.assign(window, { copied, copyEvents: () => copyEvents });
    const { setData: original } = DataTransfer.prototype;
    DataTransfer.prototype.setData = function setData(format, data) {
      copied[format] = data;
      original.call(this, format, data);
    };
    document.addEventListener(
      "copy",
      () => {
        copyEvents += 1;
      },
      { capture: true }
    );
  });

const copyEventCount = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { copyEvents: () => number }).copyEvents()
  );

const copied = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { copied: Record<string, string> }).copied
  );

/** Gives the clipboard `html`, as the browser would once a person allows it. */
const clipboardHolds = (page: Page, html: string | undefined) =>
  page.evaluate((held) => {
    Object.defineProperty(navigator.clipboard, "read", {
      configurable: true,
      value: () =>
        held === undefined
          ? Promise.reject(new DOMException("Denied", "NotAllowedError"))
          : Promise.resolve([
              {
                getType: (type: string) =>
                  Promise.resolve(
                    new Blob([type === "text/html" ? held : "x"], { type })
                  ),
                types: ["text/html", "text/plain"],
              },
            ]),
    });
  }, html);

test.describe("the Selection bar", () => {
  test("is one Tab stop, and the arrow keys, Home and End go along its controls", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await blockGroup(page, "Button").focus();

    await page.keyboard.press("Tab");
    const chip = barButton(page, "Row 1 / Button");
    await expect(chip).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(
      canvas(page).getByLabel("Link", { exact: true })
    ).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(chip).toBeFocused();
    await page.keyboard.press("End");
    await expect(moreButton(page)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(chip).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(moreButton(page)).toBeFocused();

    // Shift+Tab leaves from its one stop, rather than going back to it.
    await page.keyboard.press("Shift+Tab");
    await expect(chip).not.toBeFocused();
    await expect(blockGroup(page, "Button")).toBeFocused();
  });

  test("in a field, ← and → move the cursor, and go on from either end of its text", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await blockGroup(page, "Button").focus();
    const link = canvas(page).getByLabel("Link", { exact: true });
    await link.fill("{{u}}");
    await link.press("Enter");

    // From the chip, the cursor starts at the text's start, and goes along
    // its five characters before the next press goes on.
    await barButton(page, "Row 1 / Button").focus();
    await page.keyboard.press("ArrowRight");
    for (let step = 0; step < 5; step += 1) {
      await expect(link).toBeFocused();
      await page.keyboard.press("ArrowRight");
    }
    await expect(link).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(
      selectionBar(page).getByRole("button", { name: /^Fill:/u })
    ).toBeFocused();
    // Back in from the other side, at its end.
    await page.keyboard.press("ArrowLeft");
    for (let step = 0; step < 5; step += 1) {
      await expect(link).toBeFocused();
      await page.keyboard.press("ArrowLeft");
    }
    await page.keyboard.press("ArrowLeft");
    await expect(barButton(page, "Row 1 / Button")).toBeFocused();
  });

  test("from one field into the next, the cursor is at the start, and a number is selected to type over", async ({
    page,
  }) => {
    // With nothing selected, the bar has the email's settings.
    await openEmail(page, [[["A"]]]);
    const preheader = field(page, "Preheader");
    const language = field(page, "Language");
    await language.fill("en");
    await language.press("Enter");

    await preheader.focus();
    await page.keyboard.press("ArrowRight");
    await expect(language).toBeFocused();
    await page.keyboard.type("x");
    await expect(language).toHaveValue("xen");

    // With nothing typed, as the arrow keys only move the cursor otherwise.
    await page.keyboard.press("Escape");
    await expect(language).toHaveValue("en");
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("7");
    await expect(field(page, "Width (px)")).toHaveValue("7");
  });

  test("in a Row's popover field, Delete and Backspace edit its text, and don't delete the Row", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await selectRow(page, 1);
    await barButton(page, "Padding").click();
    const padding = field(page, "Every side (px)");
    await expect(padding).toBeFocused();

    await padding.fill("12");
    await page.keyboard.press("Backspace");
    await expect(padding).toHaveValue("1");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Delete");
    await expect(padding).toHaveValue("");

    expect(await structure(page)).toEqual([[["A"]], [["B"]]]);
    await expect(padding).toBeFocused();
  });
});

const PADDING_SIDES = [
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
] as const;

/** The first Row's padding, each side in order, 0 where it isn't set. */
const rowPadding = async (page: Page) => {
  const { rows } = await currentValue(page);
  const props = (rows[0]?.props ?? {}) as Record<string, unknown>;
  return PADDING_SIDES.map((side) => props[side] ?? 0);
};

test.describe("a Row's padding", () => {
  test("with every side the same, is one field that sets all four, as one undo step", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectRow(page, 1);

    await barButton(page, "Padding").click();
    const everySide = field(page, "Every side (px)");
    await expect(everySide).toBeFocused();
    await expect(sameOnEverySide(page)).toBeChecked();
    await expect(field(page, "Top padding (px)")).toHaveCount(0);
    // Above the fields, so it stays put as they change, and before them for
    // Tab, as it's drawn.
    const switchBox = await boxOf(sameOnEverySide(page));
    const fieldBox = await boxOf(everySide);
    expect(switchBox.y).toBeLessThan(fieldBox.y);
    await page.keyboard.press("Shift+Tab");
    await expect(sameOnEverySide(page)).toBeFocused();
    await page.keyboard.press("Tab");

    await page.keyboard.type("24");
    await page.keyboard.press("Enter");
    expect(await rowPadding(page)).toEqual([24, 24, 24, 24]);

    await undo(page);
    expect(await rowPadding(page)).toEqual([0, 0, 0, 0]);
  });

  test("turned off shows each side and changes nothing, and turned on gives every side Top's, as one undo step", async ({
    page,
  }) => {
    await page.goto("/");
    const email = emailWith([[["A"]]]);
    Object.assign(email.rows[0] ?? {}, {
      props: { paddingLeft: 32, paddingTop: 12 },
    });
    await setValue(page, email);
    await selectRow(page, 1);
    await barButton(page, "Padding").click();
    const same = sameOnEverySide(page);
    await expect(same).not.toBeChecked();
    await expect(field(page, "Left padding (px)")).toHaveValue("32");

    await same.focus();
    await page.keyboard.press("Space");
    expect(await rowPadding(page)).toEqual([12, 12, 12, 12]);
    await expect(same).toBeChecked();
    await expect(same).toBeFocused();
    await expect(field(page, "Every side (px)")).toHaveValue("12");

    await page.keyboard.press("Space");
    expect(await rowPadding(page)).toEqual([12, 12, 12, 12]);
    await expect(same).not.toBeChecked();
    await expect(field(page, "Left padding (px)")).toHaveValue("12");

    await undo(page);
    expect(await rowPadding(page)).toEqual([12, 0, 0, 32]);
    await barButton(page, "Padding").click();
    await expect(sameOnEverySide(page)).not.toBeChecked();
  });

  test("a value refused in a field it hides isn't shown again", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectRow(page, 1);
    await barButton(page, "Padding").click();
    await sameOnEverySide(page).click();
    const top = field(page, "Top padding (px)");
    await top.fill("999");
    await top.press("Enter");
    await expect(top).toHaveAttribute("aria-invalid", "true");

    await sameOnEverySide(page).click();
    await expect(field(page, "Every side (px)")).toHaveValue("0");
    await sameOnEverySide(page).click();

    await expect(top).toHaveValue("0");
    await expect(top).toHaveAttribute("aria-invalid", "false");
  });

  test("set side by side, stays side by side once the sides are the same", async ({
    page,
  }) => {
    await page.goto("/");
    const email = emailWith([[["A"]]]);
    Object.assign(email.rows[0] ?? {}, { props: { paddingRight: 12 } });
    await setValue(page, email);
    await selectRow(page, 1);
    await barButton(page, "Padding").click();
    const top = field(page, "Top padding (px)");
    await top.fill("999");
    await top.press("Enter");
    await expect(top).toHaveAttribute("aria-invalid", "true");

    const right = field(page, "Right padding (px)");
    await right.fill("0");
    await right.press("Enter");

    expect(await rowPadding(page)).toEqual([0, 0, 0, 0]);
    await expect(right).toBeFocused();
    await expect(sameOnEverySide(page)).not.toBeChecked();
    await expect(top).toHaveValue("999");

    // Turned on and off again, what was refused is gone.
    await sameOnEverySide(page).click();
    await sameOnEverySide(page).click();
    await expect(top).toHaveValue("0");
    await expect(top).toHaveAttribute("aria-invalid", "false");
  });
});

test.describe("a Row of empty Columns", () => {
  test("is selected by focus on one of its Columns' buttons, so Tab reaches its settings", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [[], []]]);
    await blockWith(page, "A").focus();

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(
      canvas(page).getByRole("button", {
        name: "Add a Block, or drop one here, in Row 2, Column 1",
      })
    ).toBeFocused();
    await expect(selectionBar(page)).toHaveAccessibleName("Row 2 settings");

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(barButton(page, "Row 2")).toBeFocused();
  });
});

test.describe("a popover from the Selection bar", () => {
  test("opens with focus in its field, and Escape closes it back on its button", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await blockGroup(page, "Button").focus();
    const fill = selectionBar(page).getByRole("button", {
      name: /^Fill:/u,
    });
    await fill.focus();

    await page.keyboard.press("Enter");

    const popover = canvas(page).getByRole("dialog", {
      name: "Background color",
    });
    await expect(fill).toHaveAttribute("aria-expanded", "true");
    const hex = popover.getByLabel("Background color", { exact: true });
    await expect(hex).toBeFocused();
    await hex.fill("#ff0000");
    await hex.press("Enter");
    expect(await blockProps(page)).toMatchObject({
      backgroundColor: "#ff0000",
    });

    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(fill).toBeFocused();
  });

  test("closes with a press outside it, when focus leaves, and when the selection changes", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();
    const openColor = () =>
      selectionBar(page)
        .getByRole("button", { name: /^Color:/u })
        .click();

    // Pointerdown outside without moving focus or selection.
    await openColor();
    await expect(canvas(page).getByRole("dialog")).toBeVisible();
    await canvas(page)
      .locator('[part="top-bar"]')
      .click({ position: { x: 4, y: 4 } });
    await expect(canvas(page).getByRole("dialog")).toHaveCount(0);

    // Focusout to another bar control without pointerdown or selection change.
    await openColor();
    await expect(canvas(page).getByRole("dialog")).toBeVisible();
    await barButton(page, "Move Block up").focus();
    await expect(canvas(page).getByRole("dialog")).toHaveCount(0);

    // Selection change without pointerdown or focusout.
    await openColor();
    await expect(canvas(page).getByRole("dialog")).toBeVisible();
    await setValue(page, emailWith([[["B"]]]));
    await expect(canvas(page).getByRole("dialog")).toHaveCount(0);
  });

  test("moves focus into a Link popover whose text field is disabled rather than leaving focus on the button", async ({
    context,
    page,
  }) => {
    await serveImages(context);
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    const link = barButton(page, "Link");
    await link.focus();

    await page.keyboard.press("Enter");

    const popover = canvas(page).getByRole("dialog", { name: "Link" });
    await expect(popover).toBeVisible();
    await expect(popover).toBeFocused();
    await expect(popover).toHaveAccessibleDescription(/Add alt text first/u);

    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(link).toBeFocused();
  });
});

test.describe("the Selection bar's chip", () => {
  test("has a menu that selects the Block's Row, or nothing, for the email's settings", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await blockWith(page, "B").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const chip = barButton(page, "Row 2 / Text");
    await expect(chip).toBeFocused();

    await page.keyboard.press("Enter");
    const menu = canvas(page).getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Row 2" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(chip).toBeFocused();

    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(selectionBar(page)).toHaveAccessibleName("Row 2 settings");
    await expect(barButton(page, "Row 2")).toBeFocused();

    await page.keyboard.press("Enter");
    await canvas(page).getByRole("menuitem", { name: "Email" }).press("Enter");
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");
    await expect(
      canvas(page).getByLabel("Preheader", { exact: true })
    ).toBeFocused();
  });
});

test.describe("More", () => {
  test("docks beside the email where it fits, and floats over the Canvas where it doesn't", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await editorOf(page, WIDE);
    await openAddPanel(page);
    await blockGroup(page, "Text").focus();

    await moreButton(page).click();

    // After the email, and the Add panel before it, once the editor has laid
    // itself out at its new width. A poll that throws stops, so a box not
    // there yet, as More moves, is a "not yet".
    await expect
      .poll(async () => {
        const email = await canvas(page).getByTestId("email").boundingBox();
        const docked = await morePanel(page).boundingBox();
        const add = await addPanel(page).boundingBox();
        return Boolean(
          email &&
          docked &&
          add &&
          docked.x >= email.x + email.width &&
          add.x + add.width <= email.x
        );
      })
      .toBe(true);

    await editorOf(page, 900);
    // Both read in the poll, as the page scrolls once the editor narrows.
    await expect
      .poll(async () => {
        const email = await canvas(page).getByTestId("email").boundingBox();
        const floating = await morePanel(page).boundingBox();
        const workspace = await canvas(page)
          .getByTestId("workspace")
          .boundingBox();
        return Boolean(
          email &&
          floating &&
          workspace &&
          floating.x >= workspace.x &&
          floating.x + floating.width <= workspace.x + workspace.width &&
          floating.x < email.x + email.width &&
          floating.x + floating.width > email.x
        );
      })
      .toBe(true);
  });

  test("over the email, closes when a Block takes focus from the keyboard, so it never hides it", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"], ["C"], ["D"]]]);
    await editorOf(page, 900);
    await blockWith(page, "A").focus();
    await moreButton(page).click();
    await expect(morePanel(page)).toBeVisible();

    // A click keeps it open, as the person sees where it went.
    await textOf(page, "B").click();
    await expect(morePanel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");

    await expect(blockWith(page, "D")).toBeFocused();
    await expect(morePanel(page)).toHaveCount(0);
  });

  test("from the keyboard takes focus to its first control, and Escape goes back to More", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await blockGroup(page, "Button").focus();
    await moreButton(page).focus();

    await page.keyboard.press("Enter");

    await expect(
      morePanel(page).getByLabel("Label", { exact: true })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toHaveCount(0);
    await expect(moreButton(page)).toBeFocused();
  });

  test("shows whatever is selected while it's open, including a Column, and closes with nothing selected", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await blockGroup(page, "Button").focus();
    await moreButton(page).click();
    await expect(morePanel(page).getByLabel("Label")).toBeVisible();

    await barButton(page, "Row 1 / Button").click();
    await canvas(page).getByRole("menuitem", { name: "Column 1" }).click();

    await expect(morePanel(page)).toBeVisible();
    await expect(
      morePanel(page).getByRole("heading", { name: "Column 1" })
    ).toBeVisible();

    await barButton(page, "Row 1 / Column 1").click();
    await canvas(page).getByRole("menuitem", { name: "Row 1" }).click();

    await expect(morePanel(page)).toBeVisible();
    await expect(
      morePanel(page).getByRole("heading", { name: "Row 1" })
    ).toBeVisible();

    await barButton(page, "Row 1").click();
    await canvas(page).getByRole("menuitem", { name: "Email" }).click();

    // The email's settings all fit its bar, which has no More.
    await expect(morePanel(page)).toBeHidden();
    await expect(moreButton(page)).toHaveCount(0);
  });

  test("Copy and Cut put the Block on the clipboard, as Ctrl/⌘+C and X do", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await keepCopies(page);
    await blockWith(page, "A").focus();

    const copy = await moreAction(page, "Copy");
    await copy.click();
    expect(await copyEventCount(page)).toBe(1);
    const copiedFirst = await copied(page);
    expect(copiedFirst["text/plain"]).toBe("A");
    await expect(announcement(page)).toHaveText(
      "Block copied, Row 1, Column 1, position 1 of 2."
    );

    await blockWith(page, "B").focus();
    const cut = await moreAction(page, "Cut");
    await cut.click();
    expect(await copyEventCount(page)).toBe(2);
    const copiedSecond = await copied(page);
    expect(copiedSecond["text/plain"]).toBe("B");
    expect(await structure(page)).toEqual([[["A"]]]);
    await expect(announcement(page)).toHaveText(
      "Block cut, Row 1, Column 1, position 2 of 2."
    );
  });

  test("Paste below pastes what's on the clipboard after the Block, or says why it can't", async ({
    page,
  }) => {
    await openBlocks(page, ["button", "text"]);
    await keepCopies(page);
    await blockGroup(page, "Button").focus();
    const copyButton = await moreAction(page, "Copy");
    await copyButton.click();
    const copiedButton = await copied(page);
    const copiedButtonHtml = copiedButton["text/html"] ?? "";
    expect(copiedButtonHtml).toContain("data-mail-quilt");

    await blockGroup(page, "Text").focus();
    await clipboardHolds(page, copiedButtonHtml);
    const paste = await moreAction(page, "Paste below");
    await paste.click();
    await expect(blockGroup(page, "Button")).toHaveCount(2);
    expect(await blockProps(page, -1)).toMatchObject({ label: "Buy" });

    await clipboardHolds(page, undefined);
    await paste.click();
    await expect(announcement(page)).toHaveText(
      "Can't paste. The browser didn't let the editor read the clipboard. Paste with the keyboard or the browser's Edit menu instead."
    );
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "Can't paste. The browser didn't let the editor read the clipboard. Paste with the keyboard or the browser's Edit menu instead."
    );

    await clipboardHolds(page, "<p>Recovered</p>");
    await paste.click();
    await expect(notice).toHaveCount(0);
    await expect(blockWith(page, "Recovered")).toBeVisible();
  });

  test("More buttons omit shortcuts that do not execute inside More", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"]]]);
    await editorOf(page, 650);
    await blockWith(page, "A").focus();

    const more = await openMore(page);
    await expect(more).toBeVisible();
    await expect(more.locator("[aria-keyshortcuts]")).toHaveCount(0);
    await expect(more.locator("kbd")).toHaveCount(0);
  });

  test("mouse Cut doesn't move focus or selection to the next Block or Row, while keyboard Cut does", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();

    const cutBlockMouse = await moreAction(page, "Cut");
    await cutBlockMouse.click();
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(blockWith(page, "B")).not.toBeFocused();
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");

    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();
    const cutBlockKey = await moreAction(page, "Cut");
    await cutBlockKey.focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(blockWith(page, "B")).toBeFocused();

    await openEmail(page, [[["A"]], [["B"]]]);
    await selectRow(page, 1);
    const cutRowMouse = await moreAction(page, "Cut");
    await cutRowMouse.click();
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");

    await openEmail(page, [[["A"]], [["B"]]]);
    await selectRow(page, 1);
    const cutRowKey = await moreAction(page, "Cut");
    await cutRowKey.focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(selectionBar(page)).toHaveAccessibleName("Row 1 settings");
    await expect(cutRowKey).toBeFocused();
  });

  test("mouse Paste below of a Row omits the keyboard focus ring, while keyboard Paste below keeps it", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await keepCopies(page);
    await selectRow(page, 1);
    const copy = await moreAction(page, "Copy");
    await copy.click();
    const copiedData = await copied(page);
    const rowHtml = copiedData["text/html"] ?? "";

    await clipboardHolds(page, rowHtml);
    await page.evaluate(() => {
      const focusCalls: (boolean | undefined)[] = [];
      const originalFocus = HTMLElement.prototype.focus;
      Object.assign(window, { focusCalls, originalFocus });
      HTMLElement.prototype.focus = function focus(options) {
        if (this.dataset.action === "chip") {
          focusCalls.push(options?.focusVisible);
        }
        return originalFocus.call(this, options);
      };
    });
    const paste = await moreAction(page, "Paste below");
    await paste.click();
    await expect.poll(() => structure(page)).toEqual([[["A"]], [["A"]]]);
    const chip2 = barButton(page, "Row 2");
    await expect(chip2).toBeFocused();
    expect(await chip2.evaluate((el) => el.matches(":focus-visible"))).toBe(
      false
    );
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { focusCalls: (boolean | undefined)[] })
            .focusCalls
      )
    ).toStrictEqual([false]);

    const pasteKey = await moreAction(page, "Paste below");
    await pasteKey.focus();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => structure(page))
      .toEqual([[["A"]], [["A"]], [["A"]]]);
    const chip3 = barButton(page, "Row 3");
    await expect(chip3).toBeFocused();
    expect(await chip3.evaluate((el) => el.matches(":focus-visible"))).toBe(
      true
    );
    expect(
      await page.evaluate(() => {
        const win = window as unknown as {
          focusCalls: (boolean | undefined)[];
          originalFocus: typeof HTMLElement.prototype.focus;
        };
        HTMLElement.prototype.focus = win.originalFocus;
        return win.focusCalls;
      })
    ).toStrictEqual([false, true]);
  });

  test("Paste below shows its refusal inline inside a floating More panel, clears on Escape, and passes checks", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await editorOf(page, 768);
    await blockWith(page, "A").focus();

    await clipboardHolds(page, undefined);
    const paste = await moreAction(page, "Paste below");
    await paste.click();

    const panel = morePanel(page);
    const notice = panel.getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "Can't paste. The browser didn't let the editor read the clipboard."
    );
    await expect(canvas(page).getByTestId("refusal-notice")).toHaveCount(1);

    for (const theme of ["light", "dark"]) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page)).toStrictEqual([]);
    }
    await canvas(page).evaluate((element) => {
      element.setAttribute("theme", "light");
    });

    const close = notice.getByRole("button", { exact: true, name: "Close" });
    await panel
      .getByRole("button", { exact: true, name: "Close" })
      .first()
      .focus();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(notice).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notice).toHaveCount(0);
    await expect(panel).toBeVisible();
    await expect(paste).toBeFocused();
  });

  test("Paste below drops what it read when the host gave another email meanwhile", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await blockWith(page, "A").focus();
    // The clipboard is read once the test lets it be, as a person allows it.
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "read", {
        configurable: true,
        value: () =>
          // oxlint-disable-next-line promise/avoid-new -- The test settles the read.
          new Promise((resolve) => {
            Object.assign(window, {
              allowRead: () =>
                resolve([
                  {
                    // Says when the editor has read it, after which the
                    // paste goes on without waiting for anything.
                    getType: () =>
                      Promise.resolve({
                        text: () => {
                          Object.assign(window, { readDone: true });
                          return Promise.resolve("<p>Pasted</p>");
                        },
                      }),
                    types: ["text/html"],
                  },
                ]),
            });
          }),
      });
    });
    const paste = await moreAction(page, "Paste below");
    await paste.click();

    await setValue(page, emailWith([[["Other"]]]));
    await page.evaluate(() =>
      (window as unknown as { allowRead: () => void }).allowRead()
    );
    await page.waitForFunction(
      () => (window as unknown as { readDone?: boolean }).readDone === true
    );
    // Once what's left of the paste has run.
    await page.evaluate(
      () =>
        // oxlint-disable-next-line promise/avoid-new -- A task after the paste's.
        new Promise((resolve) => {
          setTimeout(resolve, 0);
        })
    );

    await expect(blockWith(page, "Other")).toBeVisible();
    expect(await structure(page)).toEqual([[["Other"]]]);
  });

  test("Paste below keeps the Block it started on when selection changes meanwhile, and drops if that Block is deleted", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "read", {
        configurable: true,
        value: () =>
          // oxlint-disable-next-line promise/avoid-new -- The test settles the read.
          new Promise((resolve) => {
            Object.assign(window, {
              allowRead: () =>
                resolve([
                  {
                    getType: () =>
                      Promise.resolve({
                        text: () => {
                          Object.assign(window, { readDone: true });
                          return Promise.resolve("<p>Pasted</p>");
                        },
                      }),
                    types: ["text/html"],
                  },
                ]),
            });
          }),
      });
    });

    const paste = await moreAction(page, "Paste below");
    await paste.click();

    // Selection moves to Block B while waiting for clipboard permission.
    await blockWith(page, "B").focus();
    await page.evaluate(() =>
      (window as unknown as { allowRead: () => void }).allowRead()
    );
    await page.waitForFunction(
      () => (window as unknown as { readDone?: boolean }).readDone === true
    );
    await expect.poll(() => structure(page)).toEqual([[["A", "Pasted", "B"]]]);

    // Starting Paste below on "Pasted", then deleting "Pasted" before read finishes, drops it.
    await page.evaluate(() => {
      Object.assign(window, { readDone: false });
    });
    const paste2 = await moreAction(page, "Paste below");
    await paste2.click();
    await page.keyboard.press("Escape");
    await canvas(page)
      .getByRole("button", { exact: true, name: "Delete Block" })
      .click();
    await page.evaluate(() =>
      (window as unknown as { allowRead: () => void }).allowRead()
    );
    await page.waitForFunction(
      () => (window as unknown as { readDone?: boolean }).readDone === true
    );
    await page.evaluate(
      () =>
        // oxlint-disable-next-line promise/avoid-new -- A task after the paste's.
        new Promise((resolve) => {
          setTimeout(resolve, 0);
        })
    );
    expect(await structure(page)).toEqual([[["A", "B"]]]);
  });

  test("Paste below ignores a clipboard result or denial once the user switches out of Edit", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await blockWith(page, "A").focus();

    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "read", {
        configurable: true,
        value: () =>
          // oxlint-disable-next-line promise/avoid-new -- The test settles the read.
          new Promise((resolve, reject) => {
            Object.assign(window, {
              denyRead: () =>
                reject(new DOMException("Denied", "NotAllowedError")),
              allowRead: () =>
                resolve([
                  {
                    getType: () =>
                      Promise.resolve({
                        text: () => {
                          Object.assign(window, { readDone: true });
                          return Promise.resolve("<p>Pasted</p>");
                        },
                      }),
                    types: ["text/html"],
                  },
                ]),
            });
          }),
      });
    });

    const paste = await moreAction(page, "Paste below");
    await paste.click();
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    await page.evaluate(() =>
      (window as unknown as { denyRead: () => void }).denyRead()
    );
    await page.evaluate(
      () =>
        // oxlint-disable-next-line promise/avoid-new -- Let the rejected promise settle.
        new Promise((resolve) => {
          setTimeout(resolve, 0);
        })
    );
    await expect(announcement(page)).toHaveText("");
    await expect(canvas(page).getByTestId("refusal-notice")).toHaveCount(0);
    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();
    await expect(canvas(page).getByTestId("refusal-notice")).toHaveCount(0);

    await blockWith(page, "A").focus();
    const pasteAgain = await moreAction(page, "Paste below");
    await pasteAgain.click();
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    await page.evaluate(() =>
      (window as unknown as { allowRead: () => void }).allowRead()
    );
    await page.waitForFunction(
      () => (window as unknown as { readDone?: boolean }).readDone === true
    );
    await settle(page);
    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();
    expect(await structure(page)).toEqual([[["A"]]]);
  });

  test("Paste below ignores a second click while a clipboard read is pending and allows a later paste after settling", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await blockWith(page, "A").focus();

    await page.evaluate(() => {
      let readCount = 0;
      const resolvers: (() => void)[] = [];
      Object.assign(window, {
        getReadCount: () => readCount,
        resolveNextRead: () => resolvers.shift()?.(),
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          read: () => {
            readCount += 1;
            const n = readCount;
            // oxlint-disable-next-line promise/avoid-new -- Deferred clipboard read controlled by the test.
            return new Promise((resolve) => {
              resolvers.push(() =>
                resolve([
                  {
                    getType: () =>
                      Promise.resolve(
                        new Blob([`Pasted ${n}`], { type: "text/plain" })
                      ),
                    types: ["text/plain"],
                  },
                ])
              );
            });
          },
        },
      });
    });

    const paste = await moreAction(page, "Paste below");
    await paste.click();
    await paste.click();

    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as unknown as { getReadCount: () => number }).getReadCount()
        )
      )
      .toBe(1);

    await page.evaluate(() =>
      (window as unknown as { resolveNextRead: () => void }).resolveNextRead()
    );
    await expect.poll(() => structure(page)).toEqual([[["A", "Pasted 1"]]]);
    expect(
      await page.evaluate(() =>
        (window as unknown as { getReadCount: () => number }).getReadCount()
      )
    ).toBe(1);

    // Once settled, a later Paste below can start again.
    await paste.click();
    await page.evaluate(() =>
      (window as unknown as { resolveNextRead: () => void }).resolveNextRead()
    );
    await expect
      .poll(() => structure(page))
      .toEqual([[["A", "Pasted 1", "Pasted 2"]]]);
  });

  test("Paste below reads only supported MIME types and ignores unrelated clipboard formats", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await blockWith(page, "A").focus();

    await page.evaluate(() => {
      const requested: string[] = [];
      Object.assign(window, { requestedTypes: () => requested });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          read: () =>
            Promise.resolve([
              {
                getType: (type: string) => {
                  requested.push(type);
                  if (type === "text/plain") {
                    return Promise.resolve(
                      new Blob(["Clean text"], { type: "text/plain" })
                    );
                  }
                  return Promise.reject(new DOMException("Unsupported type"));
                },
                types: ["text/plain", "text/rtf", "web application/custom"],
              },
            ]),
        },
      });
    });

    const paste = await moreAction(page, "Paste below");
    await paste.click();

    await expect.poll(() => structure(page)).toEqual([[["A", "Clean text"]]]);
    expect(
      await page.evaluate(() =>
        (
          window as unknown as { requestedTypes: () => string[] }
        ).requestedTypes()
      )
    ).toStrictEqual(["text/plain"]);
  });

  test("clears an occluded Canvas refusal card when floating Add or More opens or a docked panel narrows", async ({
    page,
  }) => {
    const refusePasteOnBlock = () =>
      fireClipboard(blockWith(page, "A"), "paste", {
        formats: { "text/plain": "   " },
      });

    await openEmail(page, [[["A"]]]);
    await editorOf(page, 768);
    await blockWith(page, "A").focus();
    await clipboardHolds(page, undefined);
    // Open Add after a Canvas paste refusal on a Block.
    await refusePasteOnBlock();
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await openAddPanel(page);
    await expect(addPanel(page)).toBeVisible();
    await expect(notice).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(addPanel(page)).toBeHidden();

    // Open floating More over a Canvas refusal card clears it too.
    await blockWith(page, "A").focus();
    await refusePasteOnBlock();
    await expect(notice).toBeVisible();
    await moreButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(morePanel(page)).toBeVisible();
    await expect(notice).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toBeHidden();

    // Narrowing from wide docked More to floating More prunes the Canvas card instead of burying it.
    await editorOf(page, WIDE);
    await blockWith(page, "A").focus();
    const paste = await moreAction(page, "Paste below");
    await paste.click();
    await expect(notice).toBeVisible();
    await editorOf(page, 768);
    await expect(morePanel(page)).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  test("moves the Block into the next Column, and says why it can't in the only one", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"], []]]);
    await blockWith(page, "A").focus();

    const right = await moreAction(page, "Move to the next Column");
    await expect(right).toHaveAttribute("aria-disabled", "true");
    await expect(right).toHaveAccessibleDescription("It's in the only Column");
    await right.hover();
    await expect(tooltip(page)).toHaveText("It's in the only Column");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const theme of ["light", "dark"] as const) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      await right.focus();
      await expect(right).toHaveCSS("opacity", "1");
      await expect(right).toHaveCSS("outline-style", "solid");
      const [outline, panel] = await right.evaluate((button) => [
        getComputedStyle(button).outlineColor,
        getComputedStyle(
          button.closest('[data-testid="more-panel"]') as Element
        ).backgroundColor,
      ]);
      expect(contrast(outline, panel)).toBeGreaterThanOrEqual(3);
    }
    // Off, though still reachable, so a press does nothing.
    await right.click({ force: true });
    await settle(page);
    expect(await structure(page)).toEqual([[["A"]], [["B"], []]]);

    await blockWith(page, "B").focus();
    await right.click();
    expect(await structure(page)).toEqual([[["A"]], [[], ["B"]]]);
  });

  test("has the bar's own actions where the bar is short of room, and only there", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"]], [["C"]]]);
    // Room for the bar beside a docked More.
    await editorOf(page, 1800);
    await selectRow(page, 1);
    await expect(barButton(page, "Move Row down")).toBeVisible();
    const more = await openMore(page);
    await expect(
      more.getByRole("button", { name: "Move Row down" })
    ).toBeHidden();

    // A Row of two Columns has the widest bar, too wide at the least width
    // the editor works at. With focus on one of its actions, focus goes to
    // More's button.
    await barButton(page, "Duplicate Row").focus();
    await editorOf(page, 645);

    await expect(barButton(page, "Move Row down")).toBeHidden();
    await expect(barButton(page, "Duplicate Row")).toBeHidden();
    await expect(moreButton(page)).toBeFocused();
    const down = await moreAction(page, "Move Row down");
    await down.click();
    expect(await structure(page)).toEqual([[["C"]], [["A"], ["B"]]]);

    // At the end, it stays where focus is, off, and says why.
    await down.focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toEqual([[["C"]], [["A"], ["B"]]]);
    await expect(down).toBeFocused();
    await expect(down).toHaveAttribute("aria-disabled", "true");
    // From elsewhere, as the pointer is still where the click left it.
    await page.mouse.move(0, 0);
    await down.hover();
    await expect(tooltip(page)).toHaveText("It's the last Row");
  });
});

test.describe("automated accessibility checks of the Selection bar", () => {
  // So the checks read what's opened as it ends, not as it fades in.
  test.use({ reducedMotion: "reduce" });

  test("pass with a popover, the chip's menu and More open", async ({
    page,
  }) => {
    await openBlocks(page, ["button", "social"]);
    await editorOf(page, WIDE);
    await blockGroup(page, "Button").focus();
    await selectionBar(page)
      .getByRole("button", { name: /^Fill:/u })
      .click();
    expect(await violations(page)).toEqual([]);

    await barButton(page, "Row 1 / Button").click();
    await expect(canvas(page).getByRole("menu")).toBeVisible();
    expect(await violations(page)).toEqual([]);

    await page.keyboard.press("Escape");
    await moreButton(page).click();
    await expect(morePanel(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);

    // Floating, over the Canvas.
    await editorOf(page, 900);
    await expect
      .poll(async () => {
        const email = await canvas(page).getByTestId("email").boundingBox();
        const floating = await morePanel(page).boundingBox();
        const workspace = await canvas(page)
          .getByTestId("workspace")
          .boundingBox();
        return Boolean(
          email &&
          floating &&
          workspace &&
          floating.x >= workspace.x &&
          floating.x + floating.width <= workspace.x + workspace.width &&
          floating.x < email.x + email.width &&
          floating.x + floating.width > email.x
        );
      })
      .toBe(true);
    await settle(page);
    expect(await violations(page)).toEqual([]);
  });

  test("wide More hides narrow-only disabled explanations and does not nest Show on groups", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await editorOf(page, WIDE);
    await blockWith(page, "A").focus();
    await barButton(page, "Row 1 / Text").click();
    await canvas(page).getByRole("menuitem", { name: "Row 1" }).click();
    await moreButton(page).click();
    await expect(morePanel(page)).toBeVisible();

    // Narrow-only disabled reason for Move Row up is hidden on wide screens.
    const hiddenWhy = morePanel(page).getByText("It's the first Row");
    await expect(hiddenWhy).toHaveCount(1);
    await expect(hiddenWhy).toBeHidden();

    // Show on fieldset does not wrap its buttons in a duplicate role="group".
    const showOn = morePanel(page).getByRole("group", {
      exact: true,
      name: "Show on",
    });
    await expect(showOn).toBeVisible();
    await expect(showOn.getByRole("group")).toHaveCount(0);
  });
});

test("resizing from phone to desktop closes the phone Email settings sheet instead of leaving an empty desktop More panel", async ({
  page,
}) => {
  await openBlocks(page, ["text"]);
  await editorOf(page, 400);
  await selectionBar(page)
    .getByRole("button", { exact: true, name: "Email" })
    .click();
  await expect(canvas(page).locator("dialog.sheet[open]")).toHaveCount(1);

  await editorOf(page, WIDE);
  await settle(page);

  await expect(morePanel(page)).toHaveCount(0);
});

test("undoing the condition that enables an open popover closes it so re-enabling does not unexpectedly reopen it", async ({
  context,
  page,
}) => {
  await serveImages(context);
  await openBlocks(page, ["video"]);
  await editorOf(page, WIDE);
  await blockGroup(page, "Video").focus();

  const url = field(page, "Video link");
  await url.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await url.press("Enter");

  await selectionBar(page)
    .getByRole("button", { name: /^Thumbnail/u })
    .click();
  const popover = canvas(page).locator('[data-place="barPopover"]');
  await expect(popover).toBeVisible();

  await undo(page);
  await expect(popover).toHaveCount(0);

  // Re-enabling Thumbnail by setting a URL again must not reopen the stale popover.
  await url.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await url.press("Enter");
  await settle(page);
  await expect(popover).toHaveCount(0);
});
