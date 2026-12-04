import type { BlocksDocument } from "@mailquilt/core";
import { DOCUMENT_VERSION } from "@mailquilt/core/internal";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailQuilt, SavedRow } from "../src/index.js";
import {
  announcement,
  barButton,
  blockWith,
  boxOf,
  canvas,
  changesSince,
  deleteRow,
  editorOf,
  emailWith,
  hoverRow,
  letGo,
  moveCursorToLineEnd,
  moveTo,
  openEmail,
  PHONE_VIEWPORT,
  pickUp,
  rowFrame,
  rowTag,
  rowTools,
  selectRow,
  setValue,
  settle,
  sheet,
  structure,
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

const toggle = (page: Page, name: "Collapse" | "Expand") =>
  rowsList(page).getByRole("button", { name: `${name} the Rows list` });

const open = async (page: Page, rows: string[][][], width = WIDE) => {
  await openEmail(page, rows);
  await editorOf(page, width);
  // The list takes its shape a frame after the editor's width changes.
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

  test("Alt+↓ and Alt+↑ move the Row with focus, as one undo step each, and say where, with focus on it still", async ({
    page,
  }) => {
    await open(page, [[["A"]], [["B"]], [["C"]]]);
    const expectChanges = await changesSince(page);
    await listRow(page, "Row 1 of 3: Text").focus();

    await page.keyboard.press("Alt+ArrowDown");

    await expect(structure(page)).resolves.toEqual([[["B"]], [["A"]], [["C"]]]);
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
    await expect(structure(page)).resolves.toEqual([[["A"]], [["B"]], [["C"]]]);

    await undoByKey(page);
    await expect(structure(page)).resolves.toEqual([[["B"]], [["A"]], [["C"]]]);

    // / opens the Add panel, and Escape returns focus to the Row in the list.
    await listRow(page, "Row 2 of 3: Text").focus();
    await page.keyboard.press("/");
    await expect(canvas(page).getByTestId("add-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(canvas(page).getByTestId("add-panel")).toBeHidden();
    await expect(listRow(page, "Row 2 of 3: Text")).toBeFocused();
  });

  test("dragging a Row moves it, as one undo step, and says where", async ({
    page,
  }) => {
    await open(page, [[["A"]], [["B"]], [["C"]]]);
    const expectChanges = await changesSince(page);

    await pickUp(page, listRow(page, "Row 1 of 3: Text"));
    const last = await boxOf(listRow(page, "Row 3 of 3: Text"));
    await moveTo(page, { x: last.x + last.width / 2, y: last.y + last.height });
    await expect(rowsList(page).getByTestId("rows-drop")).toBeVisible();
    await letGo(page);

    await expect(structure(page)).resolves.toEqual([[["B"]], [["C"]], [["A"]]]);
    await expectChanges(1);
    await expect(announcement(page)).toHaveText(
      "Row moved to position 3 of 3."
    );
    await expect(rowsList(page).getByTestId("rows-drop")).toBeHidden();

    await undoByKey(page);
    await expect(structure(page)).resolves.toEqual([[["A"]], [["B"]], [["C"]]]);

    // A Row dragged by its tag on the email lands in the list too.
    await hoverRow(page, 3);
    await pickUp(page, rowTag(page, 3));
    const first = await boxOf(listRow(page, "Row 1 of 3: Text"));
    await moveTo(page, { x: first.x + first.width / 2, y: first.y + 2 });
    await letGo(page);
    await expect(structure(page)).resolves.toEqual([[["C"]], [["A"]], [["B"]]]);
  });

  test("its + adds an empty Row below the current one, which is selected, and Escape closes it, back on the +", async ({
    page,
  }) => {
    await open(page, [[["A"]], [["B"]]]);
    const add = rowsList(page).getByRole("button", { name: "Add a Row" });
    const layouts = canvas(page).getByTestId("rows-add");

    await add.focus();
    await page.keyboard.press("Enter");
    await expect(layouts).toContainText("Adds at the end");
    await expect(
      layouts.getByRole("button", { name: "Add 100 Row" })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(layouts).toBeHidden();
    await expect(add).toBeFocused();

    await selectRow(page, 1);
    await add.click();
    await expect(layouts).toContainText("Adds below Row 1");
    await layouts.getByRole("button", { name: "Add 50/50 Row" }).click();
    const columns = await canvas(page).evaluate(
      (element) => (element as MailQuilt).value?.rows[1]?.columns.length
    );

    expect(columns).toBe(2);
    await expect(layouts).toBeHidden();
    await expect(rowTools(page, 2)).toBeVisible();
    await expect(listRows(page)).toHaveCount(3);
  });

  test("collapses and expands, and keeps that as the editor's width changes", async ({
    page,
  }) => {
    await open(page, [[["A"]], [["B"]]]);

    await toggle(page, "Collapse").click();
    await expect(toggle(page, "Expand")).toBeFocused();
    // Each Row is its number.
    const collapsed = await boxOf(rowsList(page));
    expect(collapsed.width).toBeLessThan(60);
    await editorOf(page, 1500);
    await settle(page);
    await expect(toggle(page, "Expand")).toBeVisible();
    const widened = await boxOf(rowsList(page));
    expect(widened.width).toBeLessThan(60);

    // Collapsed, a Row's number selects it.
    await listRow(page, "Row 2 of 2: Text").click();
    await expect(rowTools(page, 2)).toBeVisible();

    await toggle(page, "Expand").click();
    await editorOf(page, 1000);
    await settle(page);
    await expect(toggle(page, "Collapse")).toBeVisible();
    const narrowed = await boxOf(rowsList(page));
    expect(narrowed.width).toBeGreaterThan(100);
  });

  test("starts collapsed where it doesn't fit beside the email with More docked", async ({
    page,
  }) => {
    await open(page, [[["A"]]], 1100);
    await expect(toggle(page, "Expand")).toBeVisible();
    const startBox = await boxOf(rowsList(page));
    expect(startBox.width).toBeLessThan(60);
  });

  test("a Row's picture is as tall as its Row, scaled, on a page that scales the editor too", async ({
    page,
  }) => {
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
  });

  test("a drag near the end of a long list scrolls it", async ({ page }) => {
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
  });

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
    const base = emailWith([[["Tall"], ["Short"]]]);
    const styled: BlocksDocument = {
      ...base,
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "b-text",
                  props: {
                    borderColor: "#1d4ed8",
                    borderRadius: 10,
                    borderStyle: "solid",
                    borderWidth: 2,
                    boxBackgroundColor: "#dbeafe",
                    content: {
                      content: [
                        {
                          content: [{ text: "Tall", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                    paddingBottom: 12,
                    paddingLeft: 20,
                    paddingRight: 8,
                    paddingTop: 4,
                  },
                  type: "text",
                },
                {
                  id: "b-spacer",
                  props: { height: 24 },
                  type: "spacer",
                },
              ],
              id: "c-left",
              props: {
                backgroundColor: "#fde68a",
                borderColor: "#b45309",
                borderStyle: "dashed",
                borderWidth: 3,
                paddingBottom: 14,
                paddingLeft: 18,
                paddingRight: 10,
                paddingTop: 6,
              },
              width: 50,
            },
            {
              blocks: [
                {
                  id: "b-short",
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Short", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                  },
                  type: "text",
                },
              ],
              id: "c-right",
              props: {
                backgroundColor: "#dcfce7",
                borderColor: "#15803d",
                borderStyle: "dotted",
                borderWidth: 2,
                paddingBottom: 12,
                paddingLeft: 16,
                paddingRight: 16,
                paddingTop: 12,
                verticalAlign: "bottom",
              },
              width: 50,
            },
          ],
          id: "r-styled",
          props: {},
        },
      ],
    };
    await page.goto("/");
    await editorOf(page, WIDE);
    await setValue(page, styled);
    await expect(listRows(page).first()).toBeVisible();
    await settle(page);

    const onCanvas = await canvas(page).evaluate((element) => {
      const root = element.shadowRoot;
      if (!root) {
        return null;
      }
      const readStyles = (el: Element | null | undefined) => {
        if (!(root && el)) {
          return null;
        }
        const s = getComputedStyle(el);
        return {
          backgroundColor: s.backgroundColor,
          borderTopColor: s.borderTopColor,
          borderTopLeftRadius: s.borderTopLeftRadius,
          borderTopStyle: s.borderTopStyle,
          borderTopWidth: s.borderTopWidth,
          justifyContent: s.justifyContent,
          paddingBottom: s.paddingBottom,
          paddingLeft: s.paddingLeft,
          paddingRight: s.paddingRight,
          paddingTop: s.paddingTop,
        };
      };
      const cols = root.querySelectorAll('[data-testid="column"]');
      const boxes = root.querySelectorAll('[data-testid="column-box"]');
      const blocks = root.querySelectorAll('[data-place="block"]');
      return {
        col1Box: readStyles(boxes[0]),
        col2: readStyles(cols[1]),
        spacerPad: readStyles(
          blocks[1]?.querySelector('[data-testid="spacer-pad"]')
        ),
        textBlock: readStyles(blocks[0]),
        textProse: readStyles(blocks[0]?.querySelector('[role="textbox"]')),
      };
    });

    const picture = await canvas(page).evaluate((element) => {
      const pic = element.shadowRoot?.querySelector(
        '[data-testid="rows-picture"]'
      );
      if (!pic) {
        return null;
      }
      const readStyles = (el: Element | null | undefined) => {
        if (!(pic && el)) {
          return null;
        }
        const s = getComputedStyle(el);
        return {
          backgroundColor: s.backgroundColor,
          borderTopColor: s.borderTopColor,
          borderTopLeftRadius: s.borderTopLeftRadius,
          borderTopStyle: s.borderTopStyle,
          borderTopWidth: s.borderTopWidth,
          justifyContent: s.justifyContent,
          paddingBottom: s.paddingBottom,
          paddingLeft: s.paddingLeft,
          paddingRight: s.paddingRight,
          paddingTop: s.paddingTop,
        };
      };
      const cols = pic.querySelectorAll('[data-testid="picture-column"]');
      const boxes = pic.querySelectorAll('[data-testid="picture-column-box"]');
      const blocks = pic.querySelectorAll('[data-testid="picture-block"]');
      const col2Rect = cols[1]?.getBoundingClientRect();
      const box2Rect = boxes[1]?.getBoundingClientRect();
      if (!(col2Rect && box2Rect)) {
        return null;
      }
      return {
        col1Box: readStyles(boxes[0]),
        col2: readStyles(cols[1]),
        col2BottomGap: Math.abs(col2Rect.bottom - box2Rect.bottom),
        col2ShiftedDown: box2Rect.top > col2Rect.top,
        spacerPad: readStyles(
          blocks[1]?.querySelector('[data-testid="spacer-pad"]')
        ),
        textBlock: readStyles(blocks[0]),
        textProse: readStyles(
          blocks[0]?.querySelector('[data-testid="picture-text"]')
        ),
      };
    });

    expect(onCanvas).not.toBeNull();
    expect(picture).not.toBeNull();
    expect(picture?.col1Box).toStrictEqual(onCanvas?.col1Box);
    expect(picture?.col2?.justifyContent).toBe(onCanvas?.col2?.justifyContent);
    expect(picture?.col2ShiftedDown).toBeTruthy();
    expect(picture?.col2BottomGap).toBeLessThan(1);
    expect(picture?.textBlock).toStrictEqual(onCanvas?.textBlock);
    expect(picture?.textProse).toStrictEqual(onCanvas?.textProse);
    expect(picture?.spacerPad?.paddingTop).toBe("0px");
    expect(picture?.spacerPad).toStrictEqual(onCanvas?.spacerPad);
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

    await toggle(page, "Collapse").click();
    await deleteRow(page, 1);
    await toggle(page, "Expand").click();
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
    await toggle(page, "Collapse").focus();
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

  test("names the selected Column or Block's Row in the + footer and inserts below it", async ({
    page,
  }) => {
    await open(page, [[["A"], ["B"]], [["C"]]]);
    await blockWith(page, "B").focus();
    await barButton(page, "Row 1 / Text").click();
    await canvas(page).getByRole("menuitem", { name: "Column 2" }).click();

    await rowsList(page).getByRole("button", { name: "Add a Row" }).click();
    const layouts = canvas(page).getByTestId("rows-add");
    await expect(layouts).toContainText("Adds below Row 1");
    await layouts.getByRole("button", { name: "Add 100 Row" }).click();

    expect(await structure(page)).toStrictEqual([
      [["A"], ["B"]],
      [[]],
      [["C"]],
    ]);

    await blockWith(page, "A").focus();
    await rowsList(page).getByRole("button", { name: "Add a Row" }).click();
    await expect(layouts).toContainText("Adds below Row 1");
  });

  test("scrolls the current Row into view and fits + inside a scaled short host", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 500, width: WIDE + 40 });
    const rows = Array.from({ length: 20 }, (_, index) => [[`Row${index}`]]);
    await open(page, rows);
    const savedRows: SavedRow[] = Array.from({ length: 6 }, (_, index) => ({
      name: `Saved ${index + 1}`,
      row: emailWith([[["Saved"]]]).rows[0],
      version: DOCUMENT_VERSION,
    }));
    await canvas(page).evaluate((element, given) => {
      (element as MailQuilt).savedRows = given;
      element.style.transform = "scale(0.8, 0.5)";
      element.style.transformOrigin = "0 0";
    }, savedRows);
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

    // Collapsed places + at the bottom of the list, where scaling without
    // layout conversion previously clipped it off-screen.
    await toggle(page, "Collapse").click();
    await rowsList(page).getByRole("button", { name: "Add a Row" }).click();
    await expect(canvas(page).getByTestId("rows-add")).toBeVisible();
    await settle(page);

    const [hostBox, topBar, popover] = await Promise.all([
      boxOf(canvas(page)),
      boxOf(canvas(page).locator('[part="top-bar"]')),
      boxOf(canvas(page).getByTestId("rows-add")),
    ]);
    const roomTop = Math.max(topBar.y + topBar.height, 0);
    const roomBottom = Math.min(hostBox.y + hostBox.height, 500);
    expect(popover.height).toBeGreaterThan(20);
    expect(popover.y).toBeGreaterThanOrEqual(roomTop - 1);
    expect(popover.y + popover.height).toBeLessThanOrEqual(roomBottom + 1);
  });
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

  for (const theme of ["light", "dark"] as const) {
    test(`pass expanded, with its + open, and collapsed, in the ${theme} theme`, async ({
      page,
    }) => {
      await open(page, [[["A"]], [["B"], ["C"]]]);
      await canvas(page).evaluate((element, chosen) => {
        (element as MailQuilt).theme = chosen;
      }, theme);
      await selectRow(page, 2);
      expect(await violations(page)).toEqual([]);

      await rowsList(page).getByRole("button", { name: "Add a Row" }).click();
      await expect(canvas(page).getByTestId("rows-add")).toBeVisible();
      expect(await violations(page)).toEqual([]);

      await toggle(page, "Collapse").click();
      expect(await violations(page)).toEqual([]);
    });
  }
});

test.describe("in forced colors, the current Row stays visible", () => {
  test("in expanded and collapsed desktop lists", async ({ page }) => {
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

    await toggle(page, "Collapse").click();
    const collapsedItem = listRow(page, "Row 2 of 2: Text");
    const collapsedStyles = await collapsedItem.evaluate((button) => {
      const { borderTopStyle, borderTopWidth } = getComputedStyle(button);
      return {
        borderTopStyle,
        borderWidth: Number(borderTopWidth.replace("px", "")),
      };
    });
    expect(collapsedStyles.borderTopStyle).not.toBe("none");
    expect(collapsedStyles.borderWidth).toBeGreaterThanOrEqual(2);
  });

  test("in the phone Rows sheet", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openEmail(page, [[["A"]], [["B"]]]);
    await selectRow(page, 2);
    await page.setViewportSize(PHONE_VIEWPORT);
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

test("clicking or focusing into the host page outside the editor closes the Rows + layouts popover", async ({
  page,
}) => {
  await openEmail(page, [[["One"]]]);
  await editorOf(page, WIDE);
  const addRowButton = rowsList(page).getByRole("button", {
    name: "Add a Row",
  });
  await addRowButton.click();
  const popover = canvas(page).locator('[data-place="rowsAdd"]');
  await expect(popover).toBeVisible();

  await page.evaluate(() => {
    const hostButton = document.createElement("button");
    hostButton.id = "host-outside-rows";
    hostButton.type = "button";
    hostButton.textContent = "Outside";
    document.body.prepend(hostButton);
  });

  await page.locator("#host-outside-rows").focus();
  await expect(popover).toHaveCount(0);

  await addRowButton.click();
  await expect(popover).toBeVisible();
  await page.evaluate(() => {
    const area = document.createElement("div");
    area.id = "host-nonfocusable-rows";
    area.textContent = "Non-focusable host area";
    document.body.prepend(area);
  });
  await page.locator("#host-nonfocusable-rows").click();
  await expect(popover).toHaveCount(0);
});
