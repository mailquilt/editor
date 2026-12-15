import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor, SavedRow } from "../src/index.js";
import {
  addPanel,
  announcement,
  boxOf,
  canvas,
  changesSince,
  consoleErrors,
  dropIndicator,
  emailWith,
  expectPictureMatchesCanvas,
  letGo,
  moveTo,
  openAddPanel,
  openEmail,
  openRowsDrawer,
  pickUp,
  readCanvasRowStyles,
  readPictureRowStyles,
  rowTools,
  selectRow,
  settle,
  structure,
  styledParityRow,
  test,
  undoByKey,
  violations,
} from "./helpers.js";

/** Wide enough for the Rows list to start expanded, beside the email and More. */
test.use({ viewport: { height: 1600, width: 1440 } });

const footerEmail = emailWith([[["Thanks"], ["Unsubscribe"]]]);

const FOOTER = {
  name: "Footer",
  row: footerEmail.rows[0],
  version: footerEmail.version,
} satisfies SavedRow;

const giveSavedRows = (page: Page, savedRows: unknown[] | undefined) =>
  canvas(page).evaluate((element, given) => {
    (element as MailquiltEditor).savedRows = given as SavedRow[];
  }, savedRows);

const rowsAdd = (page: Page) => canvas(page).getByTestId("rows-add");

const openRowsAdd = async (page: Page) => {
  await openRowsDrawer(page);
  await canvas(page)
    .getByTestId("rows-list")
    .getByRole("button", { name: "Add a Row" })
    .press("Enter");
  await expect(rowsAdd(page)).toBeVisible();
};

test("a Saved Row from the Rows list's + is added below the current Row in one undo step, selected and announced, with focus on its actions", async ({
  page,
}) => {
  await openEmail(page, [[["A"]], [["B"]]]);
  await giveSavedRows(page, [FOOTER]);
  await selectRow(page, 1);
  await openRowsAdd(page);
  await expect(
    rowsAdd(page).getByRole("heading", { name: "Saved Rows" })
  ).toBeVisible();
  expect(await violations(page)).toStrictEqual([]);
  const expectChanges = await changesSince(page);

  // Tab from the layouts reaches the Saved Rows.
  await page.keyboard.press("Tab");
  await expect(
    rowsAdd(page).getByRole("button", { name: "Footer" })
  ).toBeFocused();
  await page.keyboard.press("Enter");

  expect(await structure(page)).toStrictEqual([
    [["A"]],
    [["Thanks"], ["Unsubscribe"]],
    [["B"]],
  ]);
  await expectChanges(1);
  await expect(rowsAdd(page)).toBeHidden();
  await expect(rowTools(page, 2)).toBeVisible();
  await expect(announcement(page)).toHaveText("Footer added, position 2 of 3.");
  await expect(
    canvas(page)
      .getByTestId("margin-actions")
      .getByRole("button", { exact: true, name: "Move Row up" })
  ).toBeFocused();

  await undoByKey(page);

  expect(await structure(page)).toStrictEqual([[["A"]], [["B"]]]);
});

test("a Saved Row the checks refuse isn't offered, and the console says why", async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await openEmail(page, [[["A"]]]);
  await giveSavedRows(page, [{ ...FOOTER, name: "Broken", row: {} }]);
  await openRowsAdd(page);

  // With nothing to offer, there's no Saved Rows section, as frame l04 draws.
  await expect(rowsAdd(page).getByText("Saved Rows")).toHaveCount(0);
  expect(errors).toStrictEqual([
    expect.stringContaining('left out a Saved Row in savedRows, "Broken"'),
  ]);
});

test("the Add panel's search finds a Saved Row by its name, and a drag adds it between two Rows", async ({
  page,
}) => {
  await openEmail(page, [[["A"]], [["B"]]]);
  await giveSavedRows(page, [{ ...FOOTER, name: "Quote" }, FOOTER]);
  await openAddPanel(page);
  await page.keyboard.type("foot");
  const card = addPanel(page).getByRole("button", { name: "Footer" });
  await expect(addPanel(page).getByTestId("saved-row")).toHaveCount(1);
  const second = await boxOf(canvas(page).getByTestId("row").nth(1));

  await pickUp(page, card);
  await moveTo(page, { x: second.x + second.width / 2, y: second.y + 4 });
  await expect(dropIndicator(page)).toBeVisible();
  await letGo(page, { settle: false });

  // At once, as a Command's result is.
  expect(await structure(page)).toStrictEqual([
    [["A"]],
    [["Thanks"], ["Unsubscribe"]],
    [["B"]],
  ]);
  await expect(rowTools(page, 2)).toBeVisible();
});

test("changing savedRows mid-drag still drops the Saved Row that was picked up", async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await openEmail(page, [[["A"]], [["B"]]]);
  await giveSavedRows(page, [FOOTER, { ...FOOTER, name: "Second" }]);
  await openAddPanel(page);
  const card = addPanel(page).getByRole("button", { name: "Footer" });
  await card.scrollIntoViewIfNeeded();
  const from = await boxOf(card);
  const second = await boxOf(canvas(page).getByTestId("row").nth(1));

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 20, { steps: 3 });

  // Host changes savedRows while Footer is already being dragged.
  const otherEmail = emailWith([[["Other"]]]);
  await giveSavedRows(page, [
    {
      name: "Other",
      row: otherEmail.rows[0],
      version: FOOTER.version,
    },
  ]);
  await expect(
    addPanel(page).getByRole("button", { name: "Other" })
  ).toBeVisible();
  await settle(page);
  expect(errors).toStrictEqual([]);

  await page.mouse.move(second.x + second.width / 2, second.y + 4, {
    steps: 8,
  });
  await settle(page);
  await page.mouse.up();

  expect(await structure(page)).toStrictEqual([
    [["A"]],
    [["Thanks"], ["Unsubscribe"]],
    [["B"]],
  ]);
});

test("a Saved Row card renders Column, Box, alignment, and 0px Spacer styles in + and the Add panel", async ({
  page,
}) => {
  await openEmail(page, [[["Base"]]]);
  await giveSavedRows(page, [
    { name: "Styled", row: styledParityRow("sr"), version: FOOTER.version },
  ]);

  const readCard = async (container: ReturnType<typeof rowsAdd>) => {
    const card = container.getByRole("button", { name: "Styled" });
    await expect(card).toBeVisible();
    await settle(page);
    return readPictureRowStyles(card);
  };

  await openRowsAdd(page);
  const inRowsAdd = await readCard(rowsAdd(page));

  await openAddPanel(page);
  const inAddPanel = await readCard(addPanel(page));
  await addPanel(page).getByRole("button", { name: "Styled" }).click();
  await settle(page);

  const onCanvas = await readCanvasRowStyles(page, 1);

  for (const card of [inRowsAdd, inAddPanel]) {
    expectPictureMatchesCanvas(card, onCanvas);
  }
});

test("a non-iterable savedRows value logs a console error without breaking, and recovers with an array", async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await openEmail(page, [[["A"]]]);
  await canvas(page).evaluate((element, single) => {
    (element as MailquiltEditor).savedRows = single as never;
  }, FOOTER);

  await openRowsAdd(page);
  await expect(rowsAdd(page).getByText("Saved Rows")).toHaveCount(0);
  expect(errors).toStrictEqual([expect.stringContaining("left out savedRows")]);

  await giveSavedRows(page, [FOOTER]);
  await expect(
    rowsAdd(page).getByRole("button", { name: "Footer" })
  ).toBeVisible();
});
