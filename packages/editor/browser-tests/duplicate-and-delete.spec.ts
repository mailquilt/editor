import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  announcement,
  barButton,
  blockWith,
  canvas,
  emailWith,
  openEmail,
  rowTools,
  selectedBlock,
  selectedText,
  selectionBar,
  selectRow,
  setValue,
  structure,
  test,
  TALL_VIEWPORT,
  textBlockAt,
  textOf,
  undoByKey,
  viewButton,
} from "./helpers.js";

test.use({ viewport: TALL_VIEWPORT });

/** The first button of a selected Row's margin actions, where focus lands on Row selection. */
const rowFocus = (page: Page, position: number) =>
  canvas(page)
    .getByRole("toolbar", { exact: true, name: `Row ${position} settings` })
    .getByRole("button", { exact: true, name: "Move Row up" });

test.describe("duplicating a Block", () => {
  test("Ctrl/⌘+D puts a copy right after it, with focus, as one undo step, and says where", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();
    // Kept on its way in, as the press stops in the editor, and read once the
    // editor has heard it.
    await page.evaluate(() => {
      window.addEventListener(
        "keydown",
        (event) => {
          Object.assign(window, { press: event });
        },
        { capture: true }
      );
    });

    await page.keyboard.press("ControlOrMeta+d");

    expect(await structure(page)).toStrictEqual([[["A", "A", "B"]]]);
    await expect(
      textBlockAt(page, "Row 1, Column 1, position 2 of 3")
    ).toBeFocused();
    await expect(selectedBlock(page)).toHaveAttribute(
      "aria-label",
      "Text Block, Row 1, Column 1, position 2 of 3"
    );
    await expect(announcement(page)).toHaveText(
      "Block duplicated, Row 1, Column 1, position 2 of 3."
    );
    // The browser doesn't bookmark the page.
    await expect(
      page.evaluate(
        () => (Reflect.get(window, "press") as Event).defaultPrevented
      )
    ).resolves.toBe(true);

    await undoByKey(page);
    expect(await structure(page)).toStrictEqual([[["A", "B"]]]);
  });

  test("the Selection bar's Duplicate button selects the copy, ready to type in", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await textOf(page, "A").click();

    await barButton(page, "Duplicate Block").click();

    expect(await structure(page)).toStrictEqual([[["A", "A", "B"]]]);
    await expect(selectedBlock(page)).toHaveAttribute(
      "aria-label",
      "Text Block, Row 1, Column 1, position 2 of 3"
    );
    await expect(selectedText(page)).toBeFocused();
  });
});

test.describe("duplicating a Row", () => {
  test("Ctrl/⌘+D on a selected Row puts a copy with its Blocks right after it, which the Inspector then shows", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"]], [["C"]]]);
    await selectRow(page, 1);
    await expect(rowFocus(page, 1)).toBeFocused();

    await page.keyboard.press("ControlOrMeta+d");

    expect(await structure(page)).toStrictEqual([
      [["A"], ["B"]],
      [["A"], ["B"]],
      [["C"]],
    ]);
    await expect(rowFocus(page, 2)).toBeFocused();
    await expect(rowTools(page, 2)).toBeVisible();
    await expect(announcement(page)).toHaveText(
      "Row duplicated, position 2 of 3."
    );
  });
});

test.describe("Delete and Backspace", () => {
  test("on a Block delete it, leaving the workspace focused when none are left", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B", "C"]]]);
    await blockWith(page, "B").focus();

    await page.keyboard.press("Delete");
    expect(await structure(page)).toStrictEqual([[["A", "C"]]]);
    await expect(announcement(page)).toHaveText("Block deleted.");

    await page.keyboard.press("Backspace");
    expect(await structure(page)).toStrictEqual([[["A"]]]);

    // With no Block left, focus stays in the editor, where the key does nothing more.
    await page.keyboard.press("Delete");
    expect(await structure(page)).toStrictEqual([[[]]]);
    await expect(canvas(page).getByTestId("workspace")).toBeFocused();
    await page.keyboard.press("Delete");
    expect(await structure(page)).toStrictEqual([[[]]]);
  });

  test("with a Row selected delete the Row, keeping focus in the next Row's margin actions", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]], [["C"]]]);
    await selectRow(page, 2);

    await page.keyboard.press("Backspace");

    expect(await structure(page)).toStrictEqual([[["A"]], [["C"]]]);
    await expect(rowFocus(page, 2)).toBeFocused();

    await page.keyboard.press("Delete");
    expect(await structure(page)).toStrictEqual([[["A"]]]);
    await expect(rowFocus(page, 1)).toBeFocused();
  });

  test("held down, delete one Block, not the Blocks focus moves on to", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B", "C"]]]);
    await blockWith(page, "A").focus();

    await page.keyboard.down("Delete");
    await page.keyboard.down("Delete");
    await page.keyboard.down("Delete");
    await page.keyboard.up("Delete");

    expect(await structure(page)).toStrictEqual([[["B", "C"]]]);
    await expect(blockWith(page, "B")).toBeFocused();
  });

  test("in Phone hide mode, deleting a Row skips an intervening hidden Row when selecting the next Row", async ({
    page,
  }) => {
    const email = emailWith([[["A"]], [["Hidden"]], [["B"]]]);
    const [, hiddenRow] = email.rows;
    if (hiddenRow) {
      hiddenRow.props = { ...hiddenRow.props, showOn: "desktop" };
    }
    await page.goto("/");
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).notOnDevice = "hide";
    });
    await setValue(page, email);
    await viewButton(page, "Phone").click();

    await selectRow(page, 1);
    await page.keyboard.press("Delete");

    expect(await structure(page)).toStrictEqual([[["Hidden"]], [["B"]]]);
    await expect(selectionBar(page)).toHaveAccessibleName("Row 2 settings");
    await expect(rowFocus(page, 2)).toBeFocused();
  });
});
