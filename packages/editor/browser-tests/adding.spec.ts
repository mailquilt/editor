import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addPanel,
  announcement,
  blockGroup,
  blockTypes,
  blockWith,
  boxOf,
  canvas,
  currentValue,
  editorOf,
  layoutTile,
  morePanel,
  openAddPanel,
  openBlocks,
  openEmail,
  palette,
  selectedBlock,
  selectionBar,
  selectNothing,
  settle,
  setValue,
  test,
  violations,
} from "./helpers.js";

const picker = (page: Page) => canvas(page).getByTestId("add-picker");

/**
 * Rests the mouse at the edge below a Block, by its type or else its text,
 * where its + shows, and presses it.
 */
const pressPlusBelow = async (page: Page, name: string, text?: string) => {
  const target =
    text === undefined ? blockGroup(page, name) : blockWith(page, text);
  await target.scrollIntoViewIfNeeded();
  const block = await boxOf(target);
  await page.mouse.move(block.x + 20, block.y + block.height - 2);
  const plus = canvas(page)
    .getByTestId("insert-button")
    .filter({ visible: true });
  await expect(plus).toHaveCount(1);
  await plus.click();
};

test.describe("the Add panel", () => {
  test("opens with / from a Block, adds after it, and Escape goes back to the new Block", async ({
    page,
  }) => {
    // Wide enough for the Add panel to dock beside the left rail, email and Inspector.
    await page.setViewportSize({ height: 900, width: 1600 });
    await openBlocks(page, ["heading", "button"]);
    await blockGroup(page, "Heading").focus();

    await page.keyboard.press("/");
    await expect(
      addPanel(page).getByRole("textbox", { name: "Search Blocks and Rows" })
    ).toBeFocused();

    // Down to the Blocks, then along them to Divider.
    await page.keyboard.press("ArrowDown");
    await expect(palette(page, "Text")).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(palette(page, "Divider")).toBeFocused();
    await page.keyboard.press("Enter");

    expect(await blockTypes(page)).toStrictEqual([
      "heading",
      "divider",
      "button",
    ]);
    await expect(selectedBlock(page)).toHaveAccessibleName(/^Divider Block/u);
    await expect(announcement(page)).toHaveText(
      "Divider Block added, Row 1, Column 1, position 2 of 3."
    );
    // It stays open, to add another.
    await expect(addPanel(page)).toBeVisible();

    await palette(page, "Divider").focus();
    await page.keyboard.press("Escape");
    await expect(addPanel(page)).toHaveCount(0);
    await expect(blockGroup(page, "Divider")).toBeFocused();
  });

  test("its search shows the Blocks that match, and Enter adds the first", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await selectNothing(page);
    await canvas(page)
      .getByTestId("left-rail")
      .getByRole("button", { exact: true, name: "Add" })
      .click();
    const search = addPanel(page).getByRole("textbox", {
      name: "Search Blocks and Rows",
    });
    await expect(search).toBeFocused();
    const liveRegion = addPanel(page).locator('[aria-live="polite"]');
    await expect(liveRegion).toBeAttached();
    await expect(liveRegion).toHaveText("");
    await liveRegion.evaluate((node) => {
      Reflect.set(window, "__addLiveRegion", node);
    });

    await search.fill("tabel");
    await expect(addPanel(page)).toContainText("Nothing called “tabel”");
    // In the same live region node that was there before, so a screen reader hears it.
    await expect(liveRegion).toHaveText(
      "Nothing called “tabel”. Try Text, Image or Button."
    );
    expect(
      await liveRegion.evaluate(
        (node) =>
          node.isConnected && node === Reflect.get(window, "__addLiveRegion")
      )
    ).toBe(true);
    await expect(
      addPanel(page).getByRole("button", { name: /^Add/u })
    ).toHaveCount(0);

    await search.fill("ima");
    await expect(
      addPanel(page).getByRole("button", { name: /^Add/u })
    ).toHaveText(["Image"]);
    await page.keyboard.press("Enter");

    // With nothing selected, at the end of the email.
    expect(await blockTypes(page)).toStrictEqual(["button", "image"]);
  });

  test("uses whole localized strings for no-match live-region announcements in the panel and picker", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = {
        "add.noBlock": "Partial noBlock",
        "add.noBlockSaid": "Localized picker empty: {query}!",
        "add.nothing": "Partial nothing",
        "add.nothingSaid": "Localized panel empty: {query}!",
        "add.try": "Partial try",
      };
    });
    await openAddPanel(page);
    const panelSearch = addPanel(page).getByRole("textbox");
    await panelSearch.fill("xyz");
    await expect(addPanel(page).locator('[aria-live="polite"]')).toHaveText(
      "Localized panel empty: xyz!"
    );

    await page.keyboard.press("Escape");
    await pressPlusBelow(page, "Text");
    const pickerSearch = picker(page).getByRole("textbox");
    await pickerSearch.fill("xyz");
    await expect(picker(page).locator('[aria-live="polite"]')).toHaveText(
      "Localized picker empty: xyz!"
    );
  });

  test("over the Canvas's start, closes once it adds, so the new Block is in sight", async ({
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await editorOf(page, 900);
    await openAddPanel(page);

    await palette(page, "Text").click();

    await expect(addPanel(page)).toHaveCount(0);
    await expect(selectedBlock(page).getByRole("textbox")).toBeFocused();
  });

  test("with a Row selected, Escape and Close return focus to where it was before opening the panel", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await openAddPanel(page);
    await layoutTile(page, "50/50").click();

    await expect(selectionBar(page)).toHaveAccessibleName("Row 2 settings");
    await expect(
      canvas(page)
        .getByTestId("margin-actions")
        .getByRole("button", { exact: true, name: "Move Row up" })
    ).toBeFocused();

    // Reopen from a control in the Row Inspector, then close via Escape and Close.
    const duplicate = morePanel(page).getByRole("button", {
      exact: true,
      name: "Duplicate Row",
    });
    await duplicate.focus();
    await openAddPanel(page);
    await expect(
      addPanel(page).getByRole("textbox", { name: "Search Blocks and Rows" })
    ).toBeFocused();
    await page.keyboard.press("Escape");

    await expect(addPanel(page)).toHaveCount(0);
    await expect(duplicate).toBeFocused();

    await duplicate.focus();
    await openAddPanel(page);
    await addPanel(page)
      .getByRole("button", { exact: true, name: "Close" })
      .click();

    await expect(addPanel(page)).toHaveCount(0);
    await expect(duplicate).toBeFocused();
  });

  test("comes before the email for Tab, as it's drawn before it", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await openAddPanel(page);
    await blockGroup(page, "Text").focus();

    await page.keyboard.press("Shift+Tab");

    await expect(layoutTile(page, "100")).toBeFocused();
  });
});

test.describe("the picker", () => {
  test("opens from the + between two Blocks, and adds below the Block above", async ({
    page,
  }) => {
    await openBlocks(page, ["heading", "button"]);
    await pressPlusBelow(page, "Heading");

    await expect(
      picker(page).getByRole("textbox", { name: "Search Blocks" })
    ).toBeFocused();
    await expect(picker(page)).toContainText(
      "Adds below the Heading, in Row 1"
    );
    expect(await violations(page)).toStrictEqual([]);

    await picker(page)
      .getByRole("button", { exact: true, name: "Add Image Block" })
      .click();

    expect(await blockTypes(page)).toStrictEqual([
      "heading",
      "image",
      "button",
    ]);
    await expect(picker(page)).toHaveCount(0);
    await expect(selectedBlock(page)).toHaveAccessibleName(/^Image Block/u);
  });

  test("closes once an undo takes away the Block it adds below", async ({
    page,
  }) => {
    await openBlocks(page, ["heading"], []);
    await canvas(page).getByTestId("add-blocks").click();
    await picker(page)
      .getByRole("button", { exact: true, name: "Add Divider Block" })
      .click();
    await pressPlusBelow(page, "Divider");
    await expect(picker(page)).toBeVisible();

    // Its Column is empty again, which has no place below a Block.
    await page.keyboard.press("ControlOrMeta+z");

    expect(await blockTypes(page, 0, 1)).toStrictEqual([]);
    await expect(picker(page)).toHaveCount(0);
  });

  test("closes once the Host app's email no longer has the Block it adds below", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B", "C"]]]);
    await pressPlusBelow(page, "Text", "B");
    await expect(picker(page)).toBeVisible();

    const email = await currentValue(page);
    const column = email.rows[0]?.columns[0];
    if (column) {
      column.blocks = column.blocks.filter((_, index) => index !== 1);
    }
    await setValue(page, email);

    // Not moved below C, where it would add in the wrong place.
    await expect(picker(page)).toHaveCount(0);
  });

  test("follows its anchor Block when undo moves it to another Column, keeping search focus and caret", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"], []]]);
    await blockWith(page, "A").focus();
    await page.keyboard.press("Alt+ArrowRight");

    await pressPlusBelow(page, "Text", "A");
    const search = picker(page).getByRole("textbox", { name: "Search Blocks" });
    await search.fill("button");
    await search.evaluate((input) =>
      (input as HTMLInputElement).setSelectionRange(2, 4)
    );

    await page.keyboard.press("ControlOrMeta+z");

    await expect(picker(page)).toBeVisible();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("button");
    expect(
      await search.evaluate((input) => [
        (input as HTMLInputElement).selectionStart,
        (input as HTMLInputElement).selectionEnd,
      ])
    ).toStrictEqual([2, 4]);

    await picker(page)
      .getByRole("button", { exact: true, name: "Add Button Block" })
      .click();
    expect(await blockTypes(page, 0, 0)).toStrictEqual([
      "text",
      "button",
      "text",
    ]);
  });

  test("below the email's last Block, opens above its line, inside the Canvas", async ({
    page,
  }) => {
    // Tall enough that the email ends where the Canvas does.
    await openEmail(page, [[[..."ABCDEFGHI"]]]);
    await pressPlusBelow(page, "Text", "I");

    const box = await boxOf(picker(page));
    const line = await boxOf(
      canvas(page).locator('[data-testid="insert-point"][data-open]')
    );
    const workspace = await boxOf(canvas(page).getByTestId("workspace"));
    // Precondition: there isn't room below the + line inside the workspace.
    expect(line.y + box.height).toBeGreaterThan(workspace.y + workspace.height);
    expect(box.y + box.height).toBeLessThanOrEqual(line.y);
    expect(box.y).toBeGreaterThanOrEqual(workspace.y);
    expect(box.y + box.height).toBeLessThanOrEqual(
      workspace.y + workspace.height
    );
  });

  test("a press elsewhere closes it, adding nothing", async ({ page }) => {
    await openBlocks(page, ["heading", "button"]);
    await pressPlusBelow(page, "Heading");
    await expect(picker(page)).toBeVisible();

    const workspace = await boxOf(canvas(page).getByTestId("workspace"));
    const point = {
      x: workspace.x + workspace.width - 10,
      y: workspace.y + 80,
    };
    const hitInfo = await canvas(page).evaluate((host, pt) => {
      const hit = host.shadowRoot?.elementFromPoint(pt.x, pt.y);
      return {
        isWorkspace:
          hit instanceof HTMLElement && hit.dataset.testid === "workspace",
        tabIndex: hit instanceof HTMLElement ? hit.tabIndex : undefined,
      };
    }, point);
    expect(hitInfo).toStrictEqual({ isWorkspace: true, tabIndex: -1 });

    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await expect(picker(page)).toHaveCount(0);
    await expect(canvas(page).getByTestId("workspace")).toBeFocused();
    await page.mouse.up();

    expect(await blockTypes(page)).toStrictEqual(["heading", "button"]);
  });
});

test("the picker in a narrow first Column stays inside the Canvas", async ({
  page,
}) => {
  await openEmail(page, [[["A", "B"], ["C"], ["D"], ["E"]]]);
  await editorOf(page, 680);
  await pressPlusBelow(page, "Text", "A");

  const box = await boxOf(picker(page));
  const workspace = await boxOf(canvas(page).getByTestId("workspace"));
  expect(box.x).toBeGreaterThanOrEqual(workspace.x);
  expect(box.x + box.width).toBeLessThanOrEqual(workspace.x + workspace.width);
});

test.describe("an empty Column", () => {
  test("its button opens the picker with Enter, Escape goes back to it, and Enter adds the chosen Block", async ({
    page,
  }) => {
    await openBlocks(page, ["text"], []);
    const button = canvas(page).getByRole("button", {
      name: "Add a Block, or drop one here, in Row 1, Column 2",
    });
    await button.focus();

    await page.keyboard.press("Enter");
    const first = picker(page).getByRole("button", {
      exact: true,
      name: "Add Text Block",
    });
    await expect(first).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(picker(page)).toHaveCount(0);
    await expect(button).toBeFocused();

    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");

    expect(await blockTypes(page, 0, 1)).toStrictEqual(["heading"]);
    await expect(announcement(page)).toHaveText(
      "Heading Block added, Row 1, Column 2, position 1 of 1."
    );
  });
});

test.describe("the Add panel's layout", () => {
  test("floats over the Canvas's edge rather than squeeze the email", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await editorOf(page, 900);
    await settle(page);
    await openAddPanel(page);
    const onCanvas = canvas(page).getByTestId("email");
    await expect(onCanvas).toHaveCSS("width", "600px");
    const emailBox = await boxOf(onCanvas);
    const panelBox = await boxOf(addPanel(page));
    const railBox = await boxOf(canvas(page).getByTestId("left-rail"));
    expect(panelBox.x).toBeCloseTo(railBox.x + railBox.width + 8, 0);
    expect(panelBox.x + panelBox.width).toBeGreaterThan(emailBox.x);
  });

  test("docks at the Canvas's start when the email fits beside it", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1500 });
    await openBlocks(page, ["text"]);
    await editorOf(page, 1400);
    await settle(page);
    await openAddPanel(page);

    const emailBox = await boxOf(canvas(page).getByTestId("email"));
    const panelBox = await boxOf(addPanel(page));
    const railBox = await boxOf(canvas(page).getByTestId("left-rail"));
    const topBar = await boxOf(canvas(page).locator('[part="top-bar"]'));
    expect(panelBox.y).toBeCloseTo(topBar.y + topBar.height + 12, 0);
    expect(panelBox.x).toBeCloseTo(railBox.x + railBox.width + 8, 0);
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(emailBox.x);
  });
});

test("in forced colors, the Add panel search field renders a focus outline", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openBlocks(page, ["text"]);
  await openAddPanel(page);

  const search = addPanel(page).getByRole("textbox", {
    name: "Search Blocks and Rows",
  });
  await expect(search).toBeFocused();

  const styles = await search.evaluate((input) => {
    const wrapper = input.closest('[data-testid="add-search"]') as Element;
    const { borderTopStyle, outlineStyle, outlineWidth } =
      getComputedStyle(wrapper);
    return {
      borderTopStyle,
      outlineStyle,
      outlineWidth: Number(outlineWidth.replace("px", "")),
    };
  });
  expect(styles.borderTopStyle).not.toBe("none");
  expect(styles.outlineStyle).not.toBe("none");
  expect(styles.outlineWidth).toBeGreaterThanOrEqual(2);
});

test("clicking or focusing into the host page outside the editor closes the Add picker", async ({
  page,
}) => {
  await openEmail(page, [[["First"], ["Second"]]]);
  await pressPlusBelow(page, "Text", "First");
  await expect(picker(page)).toBeVisible();

  await page.evaluate(() => {
    const hostButton = document.createElement("button");
    hostButton.id = "host-outside-picker";
    hostButton.type = "button";
    hostButton.textContent = "Outside";
    document.body.prepend(hostButton);
  });

  // Focus leaving the shadow root into the host page closes the picker.
  await page.locator("#host-outside-picker").focus();
  await expect(picker(page)).toHaveCount(0);

  // Clicking a non-focusable area of the host page also closes the picker.
  await pressPlusBelow(page, "Text", "First");
  await expect(picker(page)).toBeVisible();
  await page.evaluate(() => {
    const area = document.createElement("div");
    area.id = "host-nonfocusable";
    area.textContent = "Non-focusable host area";
    document.body.prepend(area);
  });
  await page.locator("#host-nonfocusable").click();
  await expect(picker(page)).toHaveCount(0);
});
