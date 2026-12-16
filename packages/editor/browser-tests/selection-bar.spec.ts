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
  sameOnEverySide,
  selectionBar,
  selectRow,
  serveImages,
  setEmail,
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

test.describe("the margin actions and Inspector fields", () => {
  test(
    "margin actions are one Tab stop, and the arrow keys, Home and End go along their buttons",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openBlocks(page, ["button"]);
      await blockGroup(page, "Button").focus();

      await page.keyboard.press("Tab");
      const up = barButton(page, "Move Block up");
      await expect(up).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(barButton(page, "Move Block down")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(up).toBeFocused();
      await page.keyboard.press("End");
      await expect(barButton(page, "Delete Block")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(up).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(barButton(page, "Delete Block")).toBeFocused();

      // Shift+Tab leaves from its one stop, rather than going back to it.
      await page.keyboard.press("Shift+Tab");
      await expect(up).not.toBeFocused();
      await expect(blockGroup(page, "Button")).toBeFocused();
    }
  );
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
  test("with Same on every side on, editing a side or picking a quick tick sets all four as one undo step", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await selectRow(page, 1);

    const inlinePadding = morePanel(page).getByTestId("inline-padding");
    await expect(inlinePadding).toBeVisible();
    await expect(sameOnEverySide(page)).toBeChecked();

    const top = field(page, "Top padding (px)");
    await top.fill("24");
    await top.press("Enter");
    expect(await rowPadding(page)).toEqual([24, 24, 24, 24]);
    await expect(field(page, "Left padding (px)")).toHaveValue("24");

    await undo(page);
    expect(await rowPadding(page)).toEqual([0, 0, 0, 0]);

    await inlinePadding
      .getByRole("button", { exact: true, name: "16" })
      .click();
    expect(await rowPadding(page)).toEqual([16, 16, 16, 16]);
    await undo(page);
    expect(await rowPadding(page)).toEqual([0, 0, 0, 0]);
  });

  test("turned off keeps each side independent, and turned on gives every side Top's, as one undo step", async ({
    page,
  }) => {
    await page.goto("/");
    const email = emailWith([[["A"]]]);
    Object.assign(email.rows[0] ?? {}, {
      props: { paddingLeft: 32, paddingTop: 12 },
    });
    await setValue(page, email);
    await selectRow(page, 1);
    const same = sameOnEverySide(page);
    await expect(same).not.toBeChecked();
    await expect(field(page, "Left padding (px)")).toHaveValue("32");

    await same.focus();
    await page.keyboard.press("Space");
    expect(await rowPadding(page)).toEqual([12, 12, 12, 12]);
    await expect(same).toBeChecked();
    await expect(same).toBeFocused();
    await expect(field(page, "Left padding (px)")).toHaveValue("12");

    await page.keyboard.press("Space");
    expect(await rowPadding(page)).toEqual([12, 12, 12, 12]);
    await expect(same).not.toBeChecked();
    await expect(field(page, "Left padding (px)")).toHaveValue("12");

    await undo(page);
    expect(await rowPadding(page)).toEqual([12, 0, 0, 32]);
    await expect(sameOnEverySide(page)).not.toBeChecked();
  });

  test("set side by side, stays side by side once the sides are the same", async ({
    page,
  }) => {
    await page.goto("/");
    const email = emailWith([[["A"]]]);
    Object.assign(email.rows[0] ?? {}, { props: { paddingRight: 12 } });
    await setValue(page, email);
    await selectRow(page, 1);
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
  test("is selected by focus on one of its Columns' buttons, so Tab reaches its margin actions and Inspector", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [[], []]]);
    await blockWith(page, "A").focus();

    // Past Block A's text and margin actions to Row 2, Column 1's placeholder.
    await page.keyboard.press("Tab");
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
    await expect(
      canvas(page)
        .getByRole("toolbar", { exact: true, name: "Row 2 settings" })
        .getByRole("button", { exact: true, name: "Move Row up" })
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      morePanel(page).getByRole("button", { exact: true, name: "Email" })
    ).toBeFocused();
  });
});

test.describe("inline Inspector controls", () => {
  test("inline color and progressive Border expand with focus in width and collapse back on Remove Border", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await blockGroup(page, "Button").focus();

    const fill = field(page, "Background color");
    await fill.fill("#ff0000");
    await fill.press("Enter");
    expect(await blockProps(page)).toMatchObject({
      backgroundColor: "#ff0000",
    });

    const addBorder = morePanel(page).getByRole("button", {
      exact: true,
      name: "Border: None",
    });
    await addBorder.focus();
    await page.keyboard.press("Enter");
    const width = field(page, "Border width (px)");
    await expect(width).toBeFocused();
    await expect(width).toHaveValue("1");
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Dashed" })
      .click();
    await field(page, "Border color").fill("#112233");
    await page.keyboard.press("Enter");
    expect(await blockProps(page)).toMatchObject({
      borderColor: "#112233",
      borderStyle: "dashed",
      borderWidth: 1,
    });

    const removeBorder = morePanel(page).getByRole("button", {
      exact: true,
      name: "Remove Border",
    });
    await removeBorder.focus();
    await page.keyboard.press("Enter");
    const afterRemove = await blockProps(page);
    expect(afterRemove).not.toHaveProperty("borderWidth");
    expect(afterRemove).not.toHaveProperty("borderStyle");
    expect(afterRemove).not.toHaveProperty("borderColor");
    await expect(addBorder).toBeFocused();

    // Undoing an expanded inline Border collapses it back to None without stale controls.
    await addBorder.click();
    await expect(width).toBeVisible();
    await expect(width).toHaveValue("1");
    await undo(page);
    await expect(width).toHaveCount(0);
    await expect(addBorder).toBeVisible();
  });

  test("an Image without alt text disables its inline Link field and explains why until alt text is added", async ({
    context,
    page,
  }) => {
    await serveImages(context);
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();

    const link = field(page, "Link");
    await expect(link).toBeDisabled();
    await expect(link).toHaveAccessibleDescription(/Add alt text first/u);

    const alt = field(page, "Alt text");
    await alt.fill("Product photo");
    await alt.press("Enter");
    await expect(link).toBeEnabled();
  });
});

test.describe("the Inspector breadcrumbs", () => {
  test("select the Block's Row, or Email for the email's settings", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await blockWith(page, "B").focus();
    const crumbs = morePanel(page).getByRole("navigation", { name: "Select" });

    await crumbs
      .getByRole("button", { exact: true, name: "Row 2" })
      .press("Enter");
    await expect(selectionBar(page)).toHaveAccessibleName("Row 2 settings");
    await expect(
      canvas(page)
        .getByRole("toolbar", { exact: true, name: "Row 2 settings" })
        .getByRole("button", { exact: true, name: "Move Row up" })
    ).toBeFocused();

    await crumbs
      .getByRole("button", { exact: true, name: "Email" })
      .press("Enter");
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");
    await expect(field(page, "Preheader")).toBeFocused();
  });
});

test.describe("More", () => {
  test(
    "docks beside the email where it fits, and floats over the Canvas where it doesn't",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openBlocks(page, ["text"]);
      await editorOf(page, WIDE);
      await openAddPanel(page);
      await blockGroup(page, "Text").focus();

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
      await expect(moreButton(page)).toBeVisible();
      await moreButton(page).click();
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
    }
  );

  test(
    "over the email, closes when a Block takes focus from the keyboard, so it never hides it",
    { tag: "@cross-browser" },
    async ({ page }) => {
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
    }
  );

  test(
    "from the keyboard takes focus to its first control, omits non-executing shortcuts, and Escape goes back to the narrow Inspector pill",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openBlocks(page, ["button"]);
      await editorOf(page, 900);
      await blockGroup(page, "Button").focus();
      await moreButton(page).focus();

      await page.keyboard.press("Enter");

      const more = morePanel(page);
      await expect(more.getByLabel("Label", { exact: true })).toBeFocused();
      await expect(more.locator("[aria-keyshortcuts]")).toHaveCount(0);
      await expect(more.locator("kbd")).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(more).toHaveCount(0);
      await expect(moreButton(page)).toBeFocused();
    }
  );

  test(
    "Copy and Cut put the Block on the clipboard, as Ctrl/⌘+C and X do",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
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
    }
  );

  test(
    "Paste below pastes what's on the clipboard after the Block, or says why it can't",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openBlocks(page, ["button", "text"]);
      await keepCopies(page);
      await blockGroup(page, "Button").focus();
      const copyButton = await moreAction(page, "Copy");
      await copyButton.click();
      const copiedButton = await copied(page);
      const copiedButtonHtml = copiedButton["text/html"] ?? "";
      expect(copiedButtonHtml).toContain("data-mailquilt");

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
    }
  );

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

    await setEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();
    const cutBlockKey = await moreAction(page, "Cut");
    await cutBlockKey.focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(blockWith(page, "B")).toBeFocused();

    await setEmail(page, [[["A"]], [["B"]]]);
    await selectRow(page, 1);
    const cutRowMouse = await moreAction(page, "Cut");
    await cutRowMouse.click();
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");

    await setEmail(page, [[["A"]], [["B"]]]);
    await selectRow(page, 1);
    const cutRowKey = await moreAction(page, "Cut");
    await cutRowKey.focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toEqual([[["B"]]]);
    await expect(selectionBar(page)).toHaveAccessibleName("Row 1 settings");
    await expect(cutRowKey).toBeFocused();
  });

  test(
    "mouse Paste below of a Row omits the keyboard focus ring, while keyboard Paste below keeps it",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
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
          if (
            this.closest('[data-place="marginRowActions"]') &&
            this.dataset.action === "move-up"
          ) {
            focusCalls.push(options?.focusVisible);
          }
          return originalFocus.call(this, options);
        };
      });
      const paste = await moreAction(page, "Paste below");
      await paste.click();
      await expect.poll(() => structure(page)).toEqual([[["A"]], [["A"]]]);
      const row2Action = canvas(page)
        .getByRole("toolbar", { exact: true, name: "Row 2 settings" })
        .getByRole("button", { exact: true, name: "Move Row up" });
      await expect(row2Action).toBeFocused();
      expect(
        await row2Action.evaluate((el) => el.matches(":focus-visible"))
      ).toBe(false);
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
      const row3Action = canvas(page)
        .getByRole("toolbar", { exact: true, name: "Row 3 settings" })
        .getByRole("button", { exact: true, name: "Move Row up" });
      await expect(row3Action).toBeFocused();
      expect(
        await row3Action.evaluate((el) => el.matches(":focus-visible"))
      ).toBe(true);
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
    }
  );

  test("Paste below shows its refusal inline inside a floating More panel, clears on Escape, and passes checks", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await editorOf(page, 768);
    await expect(moreButton(page)).toBeVisible();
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
    // First Escape closes the focused Left align button's tooltip; second closes floating More.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toBeHidden();

    // Narrowing from wide docked Add to floating Add prunes the Canvas card instead of burying it.
    await editorOf(page, WIDE);
    await openAddPanel(page);
    await blockWith(page, "A").focus();
    await refusePasteOnBlock();
    await expect(notice).toBeVisible();
    await editorOf(page, 768);
    await expect(addPanel(page)).toBeVisible();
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
});

test.describe("automated accessibility checks of the Inspector", () => {
  // So the checks read what's opened as it ends, not as it fades in.
  test.use({ reducedMotion: "reduce" });

  test("Row Inspector does not nest Show on groups and keeps disabled Move Row explanations on margin actions", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await editorOf(page, WIDE);
    await blockWith(page, "A").focus();
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Row 1" })
      .click();
    await expect(morePanel(page)).toHaveAccessibleName("Row 1 settings");

    // Disabled reason lives on the margin-action button, not duplicated in the Inspector.
    await expect(morePanel(page).getByText("It's the first Row")).toHaveCount(
      0
    );
    await expect(
      canvas(page)
        .getByRole("toolbar", { exact: true, name: "Row 1 settings" })
        .getByRole("button", { exact: true, name: "Move Row up" })
    ).toHaveAccessibleDescription("It's the first Row");

    // Show on fieldset does not wrap its buttons in a duplicate role="group".
    const showOn = morePanel(page).getByRole("group", {
      exact: true,
      name: "Show on",
    });
    await expect(showOn).toBeVisible();
    await expect(showOn.getByRole("group")).toHaveCount(0);
  });
});

test(
  "resizing from phone to desktop closes the phone Email settings sheet and shows Email settings in the docked Inspector",
  { tag: "@cross-browser" },
  async ({ page }) => {
    await openBlocks(page, ["text"]);
    await editorOf(page, 400);
    await moreButton(page).click();
    await expect(canvas(page).locator("dialog.sheet[open]")).toHaveCount(1);

    await editorOf(page, WIDE);
    await settle(page);

    await expect(canvas(page).locator("dialog.sheet[open]")).toHaveCount(0);
    await expect(morePanel(page)).toHaveAccessibleName("Email settings");
    await expect(field(page, "Preheader")).toBeVisible();
  }
);
