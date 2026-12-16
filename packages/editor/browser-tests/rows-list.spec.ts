import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  announcement,
  boxOf,
  canvas,
  changesSince,
  deleteRow,
  editorOf,
  emailWith,
  expectPictureMatchesCanvas,
  hoverRow,
  letGo,
  moveCursorToLineEnd,
  moveTo,
  openEmail,
  openRowsDrawer,
  PHONE_VIEWPORT,
  pickUp,
  readCanvasRowStyles,
  readPictureRowStyles,
  rowFrame,
  rowTag,
  rowTools,
  selectRow,
  setValue,
  settle,
  sheet,
  structure,
  styledParityEmail,
  test,
  textOf,
  tooltip,
  topMenuButton,
  undoByKey,
  violations,
} from "./helpers.js";

/** Wide enough for the Rows list to start expanded, beside the email and More. */
const WIDE = 1400;

test.use({ viewport: { height: 1600, width: WIDE + 40 } });

const rowsList = (page: Page) => canvas(page).getByTestId("rows-list");

/** A Row in the Rows list, by its name, such as "Row 2 of 3: Text". */
const listRow = (page: Page, name: string) =>
  rowsList(page).getByRole("button", { exact: true, name });

const listRows = (page: Page) => rowsList(page).getByTestId("rows-item");

const railRows = (page: Page) =>
  canvas(page).locator('[data-action="rail-rows"]');

const closeDrawer = (page: Page) =>
  rowsList(page).getByRole("button", { name: "Collapse the Rows list" });

const open = async (page: Page, rows: string[][][], width = WIDE) => {
  await openEmail(page, rows);
  await editorOf(page, width);
  // The layout takes its shape a frame after the editor's width changes.
  await settle(page);
  await openRowsDrawer(page);
  await expect(listRows(page).first()).toBeVisible();
  await settle(page);
};

test.describe("the Rows list", () => {
  test("names each Row with its Position and what it holds, and marks the selected one", async ({
    page,
  }) => {
    await open(page, [[["A"]], [["B"], ["C"]]]);
    const email = emailWith([[["A"]], [["B"], ["C"]]]);
    await setValue(page, {
      ...email,
      rows: email.rows.map((row, index) =>
        index === 1 ? { ...row, props: { showOn: "desktop" } } : row
      ),
    });

    await expect(listRows(page)).toHaveCount(2);
    await expect(listRow(page, "Row 1 of 2: Text")).toBeVisible();
    await expect(
      listRow(page, "Row 2 of 2: Text, Text. Desktop only")
    ).toBeVisible();

    await selectRow(page, 2);
    await expect(
      listRow(page, "Row 2 of 2: Text, Text. Desktop only")
    ).toHaveAttribute("aria-current", "true");
    // A Block's Row is the current one too.
    await textOf(page, "A").click();
    await expect(listRow(page, "Row 1 of 2: Text")).toHaveAttribute(
      "aria-current",
      "true"
    );
  });

  test("selecting a Row selects it on the Canvas, scrolls there and shows its settings, and focus stays in the list", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 1100, width: WIDE + 40 });
    const rows = Array.from({ length: 12 }, (_, index) => [[`Row${index}`]]);
    await open(page, rows);
    await expect(rowFrame(page, 12)).not.toBeInViewport();

    await listRow(page, "Row 12 of 12: Text").click();

    await expect(rowTools(page, 12)).toBeVisible();
    await expect(rowFrame(page, 12)).toBeInViewport();
    await expect(listRow(page, "Row 12 of 12: Text")).toBeFocused();

    // From the keyboard: the arrow keys go along the Rows, and Enter selects.
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowDown");
    await expect(listRow(page, "Row 2 of 12: Text")).toBeFocused();
    await expect(rowTools(page, 12)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(rowTools(page, 2)).toBeVisible();
    await expect(listRow(page, "Row 2 of 12: Text")).toBeFocused();
  });

  test(
    "Alt+↓ and Alt+↑ move the Row with focus, as one undo step each, and say where, with focus on it still",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await open(page, [[["A"]], [["B"]], [["C"]]]);
      const expectChanges = await changesSince(page);
      await listRow(page, "Row 1 of 3: Text").focus();
      // Move with the keyboard first so Firefox leaves pointer modality after open().
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");

      await page.keyboard.press("Alt+ArrowDown");

      await expect(structure(page)).resolves.toEqual([
        [["B"]],
        [["A"]],
        [["C"]],
      ]);
      await expectChanges(1);
      await expect(announcement(page)).toHaveText(
        "Row moved to position 2 of 3."
      );
      await expect(listRow(page, "Row 2 of 3: Text")).toBeFocused();
      // Selected, so the Selection bar shows what moved.
      await expect(rowTools(page, 2)).toBeVisible();
      // Shown, with the keys that move it.
      await expect(tooltip(page)).toHaveText(/^Row 2 of 3 \(.+ to move\)$/u);

      await page.keyboard.press("Alt+ArrowUp");
      await expect(structure(page)).resolves.toEqual([
        [["A"]],
        [["B"]],
        [["C"]],
      ]);

      await undoByKey(page);
      await expect(structure(page)).resolves.toEqual([
        [["B"]],
        [["A"]],
        [["C"]],
      ]);

      // / opens the Add panel, and Escape returns focus to the Row in the list.
      await listRow(page, "Row 2 of 3: Text").focus();
      await page.keyboard.press("/");
      await expect(canvas(page).getByTestId("add-panel")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(canvas(page).getByTestId("add-panel")).toBeHidden();
      await expect(listRow(page, "Row 2 of 3: Text")).toBeFocused();
    }
  );

  test(
    "dragging a Row moves it, as one undo step, and says where",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await open(page, [[["A"]], [["B"]], [["C"]]]);
      const expectChanges = await changesSince(page);

      await pickUp(page, listRow(page, "Row 1 of 3: Text"));
      const last = await boxOf(listRow(page, "Row 3 of 3: Text"));
      await moveTo(page, {
        x: last.x + last.width / 2,
        y: last.y + last.height,
      });
      await expect(rowsList(page).getByTestId("rows-drop")).toBeVisible();
      await letGo(page);

      await expect(structure(page)).resolves.toEqual([
        [["B"]],
        [["C"]],
        [["A"]],
      ]);
      await expectChanges(1);
      await expect(announcement(page)).toHaveText(
        "Row moved to position 3 of 3."
      );
      await expect(rowsList(page).getByTestId("rows-drop")).toBeHidden();

      await undoByKey(page);
      await expect(structure(page)).resolves.toEqual([
        [["A"]],
        [["B"]],
        [["C"]],
      ]);

      // A Row dragged by its tag on the email lands in the list too.
      await hoverRow(page, 3);
      await pickUp(page, rowTag(page, 3));
      const first = await boxOf(listRow(page, "Row 1 of 3: Text"));
      await moveTo(page, { x: first.x + first.width / 2, y: first.y + 2 });
      await letGo(page);
      await expect(structure(page)).resolves.toEqual([
        [["C"]],
        [["A"]],
        [["B"]],
      ]);
    }
  );

  test("starts closed behind the left rail, opens and closes, and keeps its state or floats as width changes", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await editorOf(page, WIDE);
    await settle(page);
    await expect(rowsList(page)).toHaveCount(0);
    await expect(railRows(page)).toHaveAttribute("aria-expanded", "false");

    await railRows(page).click();
    await expect(rowsList(page)).toBeVisible();
    await expect(railRows(page)).toHaveAttribute("aria-expanded", "true");
    await expect(closeDrawer(page)).toBeFocused();

    await closeDrawer(page).click();
    await expect(rowsList(page)).toHaveCount(0);
    await expect(railRows(page)).toBeFocused();
    await expect(railRows(page)).toHaveAttribute("aria-expanded", "false");

    await editorOf(page, 1500);
    await settle(page);
    await expect(rowsList(page)).toHaveCount(0);
    await expect(railRows(page)).toHaveAttribute("aria-expanded", "false");

    await railRows(page).click();
    await expect(rowsList(page)).toBeVisible();
    await expect(railRows(page)).toHaveAttribute("aria-expanded", "true");
    await expect(closeDrawer(page)).toBeFocused();

    await editorOf(page, 1000);
    await settle(page);
    await expect(closeDrawer(page)).toBeVisible();
    await expect(canvas(page).getByTestId("email")).toHaveCSS("width", "600px");
    const narrowed = await boxOf(rowsList(page));
    expect(narrowed.width).toBeGreaterThan(100);
  });

  test(
    "a Row's picture is as tall as its Row, scaled, on a page that scales the editor too",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await open(page, [[["A"]]]);
      await canvas(page).evaluate((element) => {
        element.style.transform = "scale(0.5)";
        element.style.transformOrigin = "0 0";
      });
      // Drawn while the page scales it.
      await setValue(page, emailWith([[["B", "C", "D"]]]));
      await settle(page);

      const [card, expected] = await listRows(page)
        .first()
        .evaluate((button) => {
          const picture = button.querySelector<HTMLElement>(
            '[data-testid="rows-picture"]'
          );
          const scale = Number(getComputedStyle(picture as Element).scale);
          return [
            (button as HTMLElement).offsetHeight,
            (picture?.offsetHeight ?? 0) * scale,
          ];
        });
      expect(card).toBeGreaterThan(20);
      expect(Math.abs(card - expected)).toBeLessThan(1);
    }
  );

  test(
    "a drag near the end of a long list scrolls it",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.setViewportSize({ height: 700, width: WIDE + 40 });
      const rows = Array.from({ length: 30 }, (_, index) => [[`Row${index}`]]);
      await open(page, rows);
      await canvas(page).evaluate((element) => element.scrollIntoView());
      await settle(page);
      const scroller = rowsList(page).getByTestId("rows-items").locator("..");
      const box = await boxOf(scroller);
      const visibleBottom = Math.min(box.y + box.height, 700);

      await pickUp(page, listRow(page, "Row 1 of 30: Text"));
      await moveTo(page, { x: box.x + box.width / 2, y: visibleBottom - 4 });

      await expect
        .poll(() => scroller.evaluate((element) => element.scrollTop))
        .toBeGreaterThan(0);
      await page.keyboard.press("Escape");
      await letGo(page);
    }
  );

  test("a Row's picture shows what's typed in its text", async ({ page }) => {
    await open(page, [[["A"]]]);
    await textOf(page, "A").click();
    await moveCursorToLineEnd(page);

    await page.keyboard.type(" and more");

    await expect(listRows(page).first()).toContainText("A and more");
  });

  test("a Row's picture matches Canvas Column, Box, alignment, and 0px Spacer styles", async ({
    page,
  }) => {
    await page.goto("/");
    await editorOf(page, WIDE);
    await setValue(page, styledParityEmail("rows-list"));
    await settle(page);
    await openRowsDrawer(page);
    await expect(listRows(page).first()).toBeVisible();
    await settle(page);

    const onCanvas = await readCanvasRowStyles(page);
    const picture = await readPictureRowStyles(
      canvas(page).getByTestId("rows-picture").first()
    );

    expectPictureMatchesCanvas(picture, onCanvas);
  });

  test("prunes deleted text Block pictures even while collapsed, and retains live ones", async ({
    page,
  }) => {
    await open(page, [[["Alpha"]], [["Beta"]]]);
    await canvas(page).evaluate((element) => {
      const texts = element.shadowRoot?.querySelectorAll(
        '[data-testid="rows-picture"] [data-testid="picture-text"]'
      );
      Reflect.set(window, "__alphaNode", texts?.[0]);
      Reflect.set(window, "__betaNode", texts?.[1]);
    });

    await closeDrawer(page).click();
    await deleteRow(page, 1);
    await openRowsDrawer(page);
    await expect(listRows(page)).toHaveCount(1);

    const betaKept = await canvas(page).evaluate((element) => {
      const node = element.shadowRoot?.querySelector(
        '[data-testid="rows-picture"] [data-testid="picture-text"]'
      );
      return node === Reflect.get(window, "__betaNode");
    });
    expect(betaKept).toBeTruthy();

    // Undo restores Row 1, which draws a fresh text picture node because its
    // deleted entry was pruned rather than kept detached in the cache.
    await closeDrawer(page).focus();
    await undoByKey(page);
    await expect(listRows(page)).toHaveCount(2);
    await expect(listRows(page).first()).toContainText("Alpha");
    const alphaFresh = await canvas(page).evaluate((element) => {
      const node = element.shadowRoot?.querySelector(
        '[data-testid="rows-picture"] [data-testid="picture-text"]'
      );
      return node !== Reflect.get(window, "__alphaNode");
    });
    expect(alphaFresh).toBeTruthy();
  });

  test(
    "scrolls the current Row into view in a scaled short host",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.setViewportSize({ height: 500, width: WIDE + 40 });
      const rows = Array.from({ length: 20 }, (_, index) => [[`Row${index}`]]);
      await open(page, rows);
      await canvas(page).evaluate((element) => {
        element.style.transform = "scale(0.8, 0.5)";
        element.style.transformOrigin = "0 0";
      });
      await settle(page);

      await selectRow(page, 20);
      await settle(page);
      const bottomVisible = await canvas(page).evaluate((element) => {
        const root = element.shadowRoot;
        const items = root?.querySelector('[data-testid="rows-items"]');
        const scroller = items?.parentElement?.getBoundingClientRect();
        const current = items
          ?.querySelector('[aria-current="true"]')
          ?.getBoundingClientRect();
        return Boolean(
          scroller &&
          current &&
          current.top >= scroller.top - 1 &&
          current.bottom <= scroller.bottom + 1
        );
      });
      expect(bottomVisible).toBeTruthy();

      await selectRow(page, 1);
      await settle(page);
      const topVisible = await canvas(page).evaluate((element) => {
        const root = element.shadowRoot;
        const items = root?.querySelector('[data-testid="rows-items"]');
        const scroller = items?.parentElement?.getBoundingClientRect();
        const current = items
          ?.querySelector('[aria-current="true"]')
          ?.getBoundingClientRect();
        return Boolean(
          scroller &&
          current &&
          current.top >= scroller.top - 1 &&
          current.bottom <= scroller.bottom + 1
        );
      });
      expect(topVisible).toBeTruthy();
    }
  );
});

test.describe("an email with no Rows", () => {
  test("says so in the Rows list, and the email's layouts add a Row, which is selected", async ({
    page,
  }) => {
    await open(page, [[["A"]]]);
    await setValue(page, { ...emailWith([]), rows: [] });

    await expect(rowsList(page)).toContainText("No Rows yet");
    const layouts = canvas(page).getByTestId("start-row");
    // One stop for Tab, where / opens the Add panel, and Escape closes it.
    await layouts.getByRole("button", { name: "Add 100 Row" }).focus();
    await page.keyboard.press("/");
    await expect(canvas(page).getByTestId("add-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(canvas(page).getByTestId("add-panel")).toBeHidden();

    await layouts.getByRole("button", { name: "Add 33/67 Row" }).click();

    await expect(rowTools(page, 1)).toBeVisible();
    await expect(listRows(page)).toHaveCount(1);
  });
});

test.describe("automated accessibility checks of the Rows list", () => {
  test.use({ reducedMotion: "reduce" });

  test("pass open and closed, in the light and dark themes", async ({
    page,
  }) => {
    await open(page, [[["A"]], [["B"], ["C"]]]);
    await selectRow(page, 2);
    for (const theme of ["light", "dark"] as const) {
      await canvas(page).evaluate((element, chosen) => {
        (element as MailquiltEditor).theme = chosen;
      }, theme);
      expect(await violations(page)).toEqual([]);
    }

    await closeDrawer(page).click();
    for (const theme of ["dark", "light"] as const) {
      await canvas(page).evaluate((element, chosen) => {
        (element as MailquiltEditor).theme = chosen;
      }, theme);
      expect(await violations(page)).toEqual([]);
    }
  });
});

test.describe("in forced colors, the current Row stays visible", () => {
  test("in the desktop Rows drawer and phone Rows sheet", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await open(page, [[["A"]], [["B"]]]);
    await selectRow(page, 2);

    const expandedItem = listRow(page, "Row 2 of 2: Text");
    await page.keyboard.press("Tab");
    await expandedItem.focus();
    const expandedStyles = await expandedItem.evaluate((item) => {
      const card = item.querySelector('[data-testid="rows-card"]') as Element;
      const { borderTopStyle, borderTopWidth, outlineStyle } =
        getComputedStyle(card);
      return {
        borderTopStyle,
        borderWidth: Number(borderTopWidth.replace("px", "")),
        outlineStyle,
      };
    });
    expect(expandedStyles.borderTopStyle).not.toBe("none");
    expect(expandedStyles.borderWidth).toBeGreaterThanOrEqual(2);
    expect(expandedStyles.outlineStyle).not.toBe("none");

    await page.setViewportSize(PHONE_VIEWPORT);
    await editorOf(page, PHONE_VIEWPORT.width);
    await settle(page);
    await topMenuButton(page).click();
    await sheet(page, "More")
      .getByRole("button", { name: /^Rows\b/u })
      .click();

    const rowsSheet = sheet(page, "Rows");
    const current = rowsSheet.getByRole("button", { name: /^Row 2 of 2/u });
    await expect(current).toHaveAttribute("aria-current", "true");
    const styles = await current.evaluate((button) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(
        button.parentElement as Element
      );
      return {
        outlineStyle,
        outlineWidth: Number(outlineWidth.replace("px", "")),
      };
    });
    expect(styles.outlineStyle).not.toBe("none");
    expect(styles.outlineWidth).toBeGreaterThanOrEqual(2);
  });
});
