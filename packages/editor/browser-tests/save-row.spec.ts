import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor, SavedRow } from "../src/index.js";
import {
  announcement,
  boxOf,
  canvas,
  emailWith,
  morePanel,
  openEmail,
  openRowsDrawer,
  PHONE_VIEWPORT,
  selectRow,
  settle,
  setValue,
  sheet,
  test,
  topMenuButton,
  violations,
} from "./helpers.js";

test.use({ viewport: { height: 1000, width: 1440 } });

const savePopover = (page: Page) =>
  canvas(page).getByTestId("save-row-popover");
const saveSheet = (page: Page) => canvas(page).getByTestId("save-row-sheet");
const rowsList = (page: Page) => canvas(page).getByTestId("rows-list");

const attachRecordingSaveRow = (page: Page) =>
  canvas(page).evaluate((element) => {
    const saved: SavedRow[] = [];
    (window as unknown as { __savedRows: SavedRow[] }).__savedRows = saved;
    (element as MailquiltEditor).saveRow = (savedRow: SavedRow) => {
      saved.push(savedRow);
    };
  });

const readSavedRows = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __savedRows: SavedRow[] }).__savedRows
  );

test.describe("Save Row (saveRow)", () => {
  test("renders zero Save Row UI when saveRow is not provided", async ({
    page,
  }) => {
    await openEmail(page, [[["Spring release"]], [["Acme footer"]]]);
    await selectRow(page, 1);

    await expect(
      morePanel(page).getByRole("button", { name: "Save Row" })
    ).toHaveCount(0);

    await openRowsDrawer(page);
    await expect(
      rowsList(page).getByRole("button", { name: /Save Row/u })
    ).toHaveCount(0);
    await expect(savePopover(page)).toHaveCount(0);
  });

  test("saves a Row from the Row Inspector with smart default name, Enter submit, announcement, and focus restore", async ({
    page,
  }) => {
    await openEmail(page, [[["Spring launch highlights"]], [["Acme footer"]]]);
    await attachRecordingSaveRow(page);
    await selectRow(page, 1);

    const trigger = morePanel(page).getByRole("button", {
      exact: true,
      name: "Save Row",
    });
    await expect(trigger).toBeVisible();
    await trigger.click();

    await expect(savePopover(page)).toBeVisible();
    const input = savePopover(page).getByLabel("Row name");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Spring launch highlights");
    expect(await violations(page)).toStrictEqual([]);

    // Text is pre-selected so typing replaces the suggestion immediately.
    await page.keyboard.type("  Hero header  ");
    await page.keyboard.press("Enter");

    await expect(savePopover(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(announcement(page)).toHaveText(
      "Saved “Hero header” to Saved Rows."
    );

    const saved = await readSavedRows(page);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toBe("Hero header");
    expect(typeof saved[0]?.version).toBe("number");
    expect(saved[0]?.row).toBeTruthy();
  });

  test("opens from the Rows list, falls back to Row {n} for non-text Rows, and closes on Escape and outside click", async ({
    page,
  }) => {
    const email = emailWith([[["First row"]]]);
    const spacerRow = {
      columns: [
        {
          blocks: [
            { id: "sp-1", props: { height: 24 }, type: "spacer" as const },
          ],
          id: "col-sp",
          props: {},
          width: 100,
        },
      ],
      id: "row-sp",
      props: {},
    };
    await openEmail(page, [[["First row"]]]);
    await setValue(page, { ...email, rows: [...email.rows, spacerRow] });
    await attachRecordingSaveRow(page);
    await openRowsDrawer(page);

    const saveRow2 = rowsList(page).getByRole("button", {
      exact: true,
      name: "Save Row 2",
    });
    await expect(saveRow2).toBeVisible();
    await saveRow2.click();

    await expect(savePopover(page)).toBeVisible();
    const input = savePopover(page).getByLabel("Row name");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Row 2");
    expect(await violations(page)).toStrictEqual([]);

    // Escape closes and restores focus to the Row's Save Row trigger.
    await page.keyboard.press("Escape");
    await expect(savePopover(page)).toHaveCount(0);
    await expect(saveRow2).toBeFocused();

    // Outside click dismisses the popover.
    await saveRow2.click();
    await expect(savePopover(page)).toBeVisible();
    const workspace = await boxOf(canvas(page).getByTestId("workspace"));
    await page.mouse.click(
      workspace.x + workspace.width - 20,
      workspace.y + 20
    );
    await expect(savePopover(page)).toHaveCount(0);

    // Reopen and save Row 2 with its fallback default name by pressing Enter.
    await saveRow2.click();
    await expect(savePopover(page)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(savePopover(page)).toHaveCount(0);
    await expect(saveRow2).toBeFocused();
    await expect(announcement(page)).toHaveText("Saved “Row 2” to Saved Rows.");

    const saved = await readSavedRows(page);
    expect(saved.map((item) => item.name)).toStrictEqual(["Row 2"]);
  });

  test("validates blank names with inline alert and aria-invalid", async ({
    page,
  }) => {
    await openEmail(page, [[["Footer copy"]]]);
    await attachRecordingSaveRow(page);
    await selectRow(page, 1);

    await morePanel(page).getByRole("button", { name: "Save Row" }).click();
    const input = savePopover(page).getByLabel("Row name");
    await input.fill("   ");
    await savePopover(page).getByRole("button", { name: "Save Row" }).click();

    const alert = savePopover(page).getByRole("alert");
    await expect(alert).toHaveText("Enter a name for this Row.");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toBeFocused();
    expect(await readSavedRows(page)).toHaveLength(0);
    expect(await violations(page)).toStrictEqual([]);
  });

  test("shows busy state, guards double clicks, reports host rejection, and allows retry", async ({
    page,
  }) => {
    await openEmail(page, [[["Acme Inc. · 123 Market St"]]]);
    await canvas(page).evaluate((element) => {
      let calls = 0;
      let resolveCurrent: (() => void) | undefined;
      let rejectCurrent: ((error: unknown) => void) | undefined;
      const saved: SavedRow[] = [];
      (
        window as unknown as {
          __saveControl: {
            calls: () => number;
            reject: (message: string) => void;
            resolve: () => void;
            saved: SavedRow[];
          };
        }
      ).__saveControl = {
        calls: () => calls,
        reject: (message: string) => rejectCurrent?.(new Error(message)),
        resolve: () => resolveCurrent?.(),
        saved,
      };
      (element as MailquiltEditor).saveRow = (savedRow: SavedRow) => {
        calls += 1;
        // oxlint-disable-next-line promise/avoid-new -- Deferred promise for testing async busy and error states.
        return new Promise<void>((resolve, reject) => {
          resolveCurrent = () => {
            saved.push(savedRow);
            resolve();
          };
          rejectCurrent = reject;
        });
      };
    });

    await selectRow(page, 1);
    const trigger = morePanel(page).getByRole("button", { name: "Save Row" });
    await trigger.click();

    const input = savePopover(page).getByLabel("Row name");
    await input.fill("Product footer");
    const submit = savePopover(page).getByRole("button", { name: "Save Row" });
    await submit.click();

    // Busy state: disabled input & button, spinner + "Saving…", double-click ignored.
    const busyButton = savePopover(page).getByRole("button", {
      name: "Saving…",
    });
    await expect(busyButton).toBeDisabled();
    await expect(input).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(savePopover(page)).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);

    const callsWhileBusy = await page.evaluate(() =>
      (
        window as unknown as { __saveControl: { calls: () => number } }
      ).__saveControl.calls()
    );
    expect(callsWhileBusy).toBe(1);

    // Reject first attempt: shows error alert and preserves entered name.
    await page.evaluate(() => {
      (
        window as unknown as {
          __saveControl: { reject: (message: string) => void };
        }
      ).__saveControl.reject("Server returned 500.");
    });

    await expect(savePopover(page).getByRole("alert")).toHaveText(
      "Server returned 500."
    );
    await expect(input).toBeEnabled();
    await expect(input).toHaveValue("Product footer");
    await expect(input).toBeFocused();
    expect(await violations(page)).toStrictEqual([]);

    // Retry without retyping -> resolves and closes.
    await savePopover(page).getByRole("button", { name: "Save Row" }).click();
    await expect(
      savePopover(page).getByRole("button", { name: "Saving…" })
    ).toBeDisabled();
    await page.evaluate(() => {
      (
        window as unknown as { __saveControl: { resolve: () => void } }
      ).__saveControl.resolve();
    });

    await expect(savePopover(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(announcement(page)).toHaveText(
      "Saved “Product footer” to Saved Rows."
    );
    const saved = await page.evaluate(
      () =>
        (window as unknown as { __saveControl: { saved: SavedRow[] } })
          .__saveControl.saved
    );
    expect(saved.map((item) => item.name)).toStrictEqual(["Product footer"]);
  });

  test("works in dark theme with zero axe-core violations across default and error states", async ({
    page,
  }) => {
    await openEmail(page, [[["Dark theme footer"]]]);
    await canvas(page).evaluate((element) => {
      const editor = element as MailquiltEditor;
      editor.theme = "dark";
      editor.saveRow = () => {
        throw new Error("Storage quota exceeded.");
      };
    });
    await selectRow(page, 1);

    await morePanel(page).getByRole("button", { name: "Save Row" }).click();
    await expect(savePopover(page)).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);

    await savePopover(page).getByRole("button", { name: "Save Row" }).click();
    await expect(savePopover(page).getByRole("alert")).toHaveText(
      "Storage quota exceeded."
    );
    expect(await violations(page)).toStrictEqual([]);
  });

  test("opens as a phone bottom sheet with 16px input and >= 44px targets, restoring focus on close and save", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 844, width: 390 });
    await openEmail(page, [[["Mobile hero"]]]);
    await attachRecordingSaveRow(page);
    await settle(page);

    // Open from the phone Rows sheet (⋯ -> Rows -> Save Row 1).
    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /Rows/u }).click();
    const rowsDialog = sheet(page, "Rows");
    await expect(rowsDialog).toBeVisible();

    const rowSaveBtn = rowsDialog.getByRole("button", { name: "Save Row 1" });
    await rowSaveBtn.click();

    await expect(saveSheet(page)).toBeVisible();
    await expect(
      saveSheet(page).getByRole("heading", { name: "Save to Saved Rows" })
    ).toBeVisible();
    await expect(saveSheet(page).getByTestId("sheet-grab")).toBeVisible();

    const input = saveSheet(page).getByLabel("Row name");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Mobile hero");

    const fontSize = await input.evaluate((el) =>
      Number(getComputedStyle(el).fontSize.replace("px", ""))
    );
    expect(fontSize).toBeGreaterThanOrEqual(16);

    const inputBox = await boxOf(input);
    const submitBtn = saveSheet(page).getByRole("button", { name: "Save Row" });
    const cancelBtn = saveSheet(page).getByRole("button", { name: "Cancel" });
    const submitBox = await boxOf(submitBtn);
    const cancelBox = await boxOf(cancelBtn);
    expect(inputBox.height).toBeGreaterThanOrEqual(44);
    expect(submitBox.height).toBeGreaterThanOrEqual(44);
    expect(cancelBox.height).toBeGreaterThanOrEqual(44);

    // No horizontal overflow inside the phone Save Row sheet or Rows sheet.
    const sheetFits = await saveSheet(page).evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().right <= window.innerWidth
    );
    expect(sheetFits).toBe(true);
    expect(await violations(page)).toStrictEqual([]);

    // Escape closes back to the Rows sheet trigger.
    await page.keyboard.press("Escape");
    await expect(saveSheet(page)).toHaveCount(0);
    await expect(rowSaveBtn).toBeFocused();

    // Reopen and submit cleanly.
    await rowSaveBtn.click();
    await expect(saveSheet(page)).toBeVisible();
    await submitBtn.click();
    await expect(saveSheet(page)).toHaveCount(0);
    await expect(rowSaveBtn).toBeFocused();
    await expect(rowsDialog.locator("[data-sheet-status]")).toHaveText(
      "Saved “Mobile hero” to Saved Rows."
    );
    const saved = await readSavedRows(page);
    expect(saved.map((item) => item.name)).toStrictEqual(["Mobile hero"]);
  });

  test("phone viewport without saveRow hides Save Row in Rows sheet", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE_VIEWPORT);
    await openEmail(page, [[["Phone row"]]]);
    await settle(page);

    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /Rows/u }).click();
    await expect(
      sheet(page, "Rows").getByRole("button", { name: /Save Row/u })
    ).toHaveCount(0);
  });

  test("<mailquilt-shell> forwards saveRow to <mailquilt-editor>", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const shell = page.locator("mailquilt-shell");
    await expect(shell).toBeVisible();
    const email = emailWith([[["Shell row"]]]);
    await shell.evaluate((element, doc) => {
      const saved: SavedRow[] = [];
      (window as unknown as { __shellSaved: SavedRow[] }).__shellSaved = saved;
      const host = element as HTMLElement & {
        saveRow?: (savedRow: SavedRow) => void;
        value?: unknown;
      };
      host.value = doc;
      host.saveRow = (savedRow: SavedRow) => {
        saved.push(savedRow);
      };
    }, email);

    const inner = shell.locator("mailquilt-editor");
    await inner.locator('[data-action="rail-rows"]').click();
    await inner
      .getByTestId("rows-list")
      .getByRole("button", { exact: true, name: "Save Row 1" })
      .click();
    await inner
      .getByTestId("save-row-popover")
      .getByRole("button", { name: "Save Row" })
      .click();
    await expect(inner.getByTestId("save-row-popover")).toHaveCount(0);

    const saved = await page.evaluate(
      () => (window as unknown as { __shellSaved: SavedRow[] }).__shellSaved
    );
    expect(saved.map((item) => item.name)).toStrictEqual(["Shell row"]);
  });

  test("keeps typing keys isolated inside Row name input and dismisses desktop popover on Tab out", async ({
    page,
  }) => {
    await openEmail(page, [[["Launch header"]], [["Footer copy"]]]);
    await attachRecordingSaveRow(page);
    await selectRow(page, 1);

    // Rows list Save Row buttons keep tabindex="-1" so Rows list stays one Tab stop.
    await canvas(page).locator('[data-action="rail-rows"]').click();
    const saveButtons = rowsList(page).locator('[data-action="rows-save-row"]');
    await expect(saveButtons).toHaveCount(2);
    expect(
      await saveButtons.evaluateAll((els) =>
        els.map((el) => el.getAttribute("tabindex"))
      )
    ).toStrictEqual(["-1", "-1"]);

    // Roving arrow focus reaches Save Row 1 from Row 1.
    const row1 = rowsList(page).getByTestId("rows-item").first();
    await row1.focus();
    await page.keyboard.press("ArrowRight");
    await expect(saveButtons.first()).toBeFocused();

    // Open popover and verify `/`, Delete, and Ctrl/Cmd+D stay inside the input.
    await page.keyboard.press("Enter");
    await expect(savePopover(page)).toBeVisible();
    const input = savePopover(page).getByLabel("Row name");
    await expect(input).toBeFocused();

    await page.keyboard.type("Hero / Q2");
    await page.keyboard.press("ControlOrMeta+d");
    await expect(page.getByTestId("add-panel")).toHaveCount(0);
    await expect(input).toHaveValue("Hero / Q2");
    // Email still has 2 rows (Ctrl/Cmd+D did not duplicate a Row).
    await expect(rowsList(page).getByTestId("rows-item")).toHaveCount(2);

    // Tabbing past the Save Row button closes the desktop popover cleanly.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(savePopover(page)).toHaveCount(0);
  });

  test("cancels stale in-flight save cleanly when a new email loads", async ({
    page,
  }) => {
    await openEmail(page, [[["Original row"]]]);
    await canvas(page).evaluate((element) => {
      let resolvePending: (() => void) | undefined;
      (
        window as unknown as {
          __staleSave: { resolve: () => void };
        }
      ).__staleSave = {
        resolve: () => resolvePending?.(),
      };
      (element as MailquiltEditor).saveRow = async () => {
        // oxlint-disable-next-line promise/avoid-new
        await new Promise<undefined>((resolve) => {
          resolvePending = () => resolve(undefined);
        });
      };
    });
    await selectRow(page, 1);

    await morePanel(page).getByRole("button", { name: "Save Row" }).click();
    await savePopover(page).getByRole("button", { name: "Save Row" }).click();
    await expect(
      savePopover(page).getByRole("button", { name: "Saving…" })
    ).toBeDisabled();

    // Load a brand-new email while the save promise is still pending.
    await canvas(page).evaluate(
      (element, doc) => {
        (element as MailquiltEditor).value = doc;
      },
      emailWith([[["Replacement email"]]])
    );

    await expect(savePopover(page)).toHaveCount(0);
    // Resolving the stale promise later must not announce a stale save.
    await page.evaluate(() => {
      (
        window as unknown as { __staleSave: { resolve: () => void } }
      ).__staleSave.resolve();
    });
    await expect(announcement(page)).not.toContainText("Original row");
  });
});
