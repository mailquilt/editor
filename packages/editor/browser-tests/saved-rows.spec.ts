import type { Row } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailQuilt, SavedRow } from "../src/index.js";
import {
  addPanel,
  announcement,
  barButton,
  boxOf,
  canvas,
  consoleErrors,
  dropIndicator,
  emailWith,
  hostEvents,
  openAddPanel,
  openEmail,
  rowTools,
  selectRow,
  settle,
  structure,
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
    (element as MailQuilt).savedRows = given as SavedRow[];
  }, savedRows);

const rowsAdd = (page: Page) => canvas(page).getByTestId("rows-add");

const openRowsAdd = async (page: Page) => {
  await canvas(page)
    .getByTestId("rows-list")
    .getByRole("button", { name: "Add a Row" })
    .press("Enter");
  await expect(rowsAdd(page)).toBeVisible();
};

test("a Saved Row from the Rows list's + is added below the current Row in one undo step, selected and announced, with focus on its chip", async ({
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
  const changes = await hostEvents(page, "mq-change", ["type"]);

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
  expect(await changes()).toHaveLength(1);
  await expect(rowsAdd(page)).toBeHidden();
  await expect(rowTools(page, 2)).toBeVisible();
  await expect(announcement(page)).toHaveText("Footer added, position 2 of 3.");
  await expect(barButton(page, "Row 2")).toBeFocused();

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
  const from = await boxOf(card);
  const second = await boxOf(canvas(page).getByTestId("row").nth(1));

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 20, { steps: 3 });
  await page.mouse.move(second.x + 100, second.y + 4, { steps: 8 });
  await settle(page);
  await expect(dropIndicator(page)).toBeVisible();
  await page.mouse.up();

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
  await openEmail(page, [[["A"]], [["B"]]]);
  await giveSavedRows(page, [FOOTER, { ...FOOTER, name: "Second" }]);
  await openAddPanel(page);
  const card = addPanel(page).getByRole("button", { name: "Footer" });
  const from = await boxOf(card);
  const second = await boxOf(canvas(page).getByTestId("row").nth(1));

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 20, { steps: 3 });

  // Host changes savedRows while Footer is already being dragged.
  await giveSavedRows(page, [
    {
      name: "Other",
      row: {
        columns: [
          {
            blocks: [
              {
                id: "other-b",
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "Other", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
            ],
            id: "other-c",
            props: {},
            width: 100,
          },
        ],
        id: "other-r",
        props: {},
      },
      version: 4,
    },
  ]);

  await page.mouse.move(second.x + 100, second.y + 4, { steps: 8 });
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
  const styledRow: Row = {
    columns: [
      {
        blocks: [
          {
            id: "sr-text",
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
          { id: "sr-spacer", props: { height: 24 }, type: "spacer" },
        ],
        id: "sr-c1",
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
            id: "sr-short",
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
        id: "sr-c2",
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
    id: "sr-r1",
    props: {},
  };
  await openEmail(page, [[["Base"]]]);
  await giveSavedRows(page, [
    { name: "Styled", row: styledRow, version: FOOTER.version },
  ]);

  const readCard = async (container: ReturnType<typeof rowsAdd>) => {
    const card = container.getByRole("button", { name: "Styled" });
    await expect(card).toBeVisible();
    await settle(page);
    return card.evaluate((button) => {
      const readStyles = (el: Element | null | undefined) => {
        if (!(button && el)) {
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
      const cols = button.querySelectorAll('[data-testid="picture-column"]');
      const boxes = button.querySelectorAll(
        '[data-testid="picture-column-box"]'
      );
      const blocks = button.querySelectorAll('[data-testid="picture-block"]');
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
  };

  await openRowsAdd(page);
  const inRowsAdd = await readCard(rowsAdd(page));

  await openAddPanel(page);
  const inAddPanel = await readCard(addPanel(page));
  await addPanel(page).getByRole("button", { name: "Styled" }).click();
  await settle(page);

  const onCanvas = await canvas(page).evaluate((element) => {
    const root = element.shadowRoot;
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
    const row = root?.querySelectorAll('[data-testid="row"]')[1];
    const cols = row?.querySelectorAll('[data-testid="column"]');
    const boxes = row?.querySelectorAll('[data-testid="column-box"]');
    const blocks = row?.querySelectorAll('[data-place="block"]');
    return {
      col1Box: readStyles(boxes?.[0]),
      col2: readStyles(cols?.[1]),
      spacerPad: readStyles(
        blocks?.[1]?.querySelector('[data-testid="spacer-pad"]')
      ),
      textBlock: readStyles(blocks?.[0]),
      textProse: readStyles(blocks?.[0]?.querySelector('[role="textbox"]')),
    };
  });

  for (const card of [inRowsAdd, inAddPanel]) {
    expect(card).not.toBeNull();
    expect(card?.col1Box).toStrictEqual(onCanvas.col1Box);
    expect(card?.col2?.justifyContent).toBe(onCanvas.col2?.justifyContent);
    expect(card?.col2ShiftedDown).toBeTruthy();
    expect(card?.col2BottomGap).toBeLessThan(1);
    expect(card?.textBlock).toStrictEqual(onCanvas.textBlock);
    expect(card?.textProse).toStrictEqual(onCanvas.textProse);
    expect(card?.spacerPad?.paddingTop).toBe("0px");
    expect(card?.spacerPad).toStrictEqual(onCanvas.spacerPad);
  }
});

test("a non-iterable savedRows value logs a console error without breaking, and recovers with an array", async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await openEmail(page, [[["A"]]]);
  await canvas(page).evaluate((element, single) => {
    (element as MailQuilt).savedRows = single as never;
  }, FOOTER);

  await openRowsAdd(page);
  await expect(rowsAdd(page).getByText("Saved Rows")).toHaveCount(0);
  expect(errors).toStrictEqual([expect.stringContaining("left out savedRows")]);

  await giveSavedRows(page, [FOOTER]);
  await expect(
    rowsAdd(page).getByRole("button", { name: "Footer" })
  ).toBeVisible();
});
