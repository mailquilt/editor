import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addPanel,
  announcement,
  blockGroup,
  blockTypes,
  boxOf,
  canvas,
  currentValue,
  emailWith,
  morePanel,
  openBlocks,
  openTestPage,
  PHONE_VIEWPORT,
  redoByKey,
  settle,
  setValue,
  sheet,
  test,
  textBlock,
  topMenuButton,
  undoByKey,
  violations,
} from "./helpers.js";

const setPreset = (page: Page, preset: "simple" | "studio" | undefined) =>
  canvas(page).evaluate((element, value) => {
    (element as MailquiltEditor).preset = value;
  }, preset);

const setTheme = (page: Page, theme: "dark" | "light") =>
  canvas(page).evaluate((element, value) => {
    element.setAttribute("theme", value);
  }, theme);

const presetButton = (page: Page, name: "Simple" | "Studio") =>
  canvas(page)
    .getByTestId("preset-switch")
    .getByRole("button", { exact: true, name });

const inspectorToggle = (page: Page) =>
  canvas(page).getByTestId("inspector-toggle");

const slashMenu = (page: Page) => canvas(page).getByTestId("slash-menu");

const slashOption = (page: Page, name: RegExp | string) =>
  slashMenu(page).getByRole("option", { name });

const quickBar = (page: Page) => canvas(page).getByTestId("simple-quick-bar");

const emptyTextEmail = () => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "block-0-0-0",
              props: {
                content: {
                  content: [{ type: "paragraph" }],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "column-0-0",
          props: {},
          width: 100,
        },
      ],
      id: "row-0",
      props: {},
    },
  ],
  settings: {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, Helvetica, sans-serif",
    width: 600,
  },
  version: 7,
});

const openSimpleEmail = async (
  page: Page,
  doc: unknown = emailWith([[["Hello"]]])
) => {
  await openTestPage(page);
  await setValue(page, doc);
  await setPreset(page, "simple");
  await expect(inspectorToggle(page)).toBeVisible();
};

test.describe("Simple writing mode (Quiet Sheet) — Desktop", () => {
  test("hides left rail, Rows list, docked Inspector, and outer-margin chrome, and passes axe-core in light and dark", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1440 });
    await openSimpleEmail(page, emptyTextEmail());

    await expect(presetButton(page, "Simple")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(presetButton(page, "Studio")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(canvas(page).getByTestId("left-rail")).toHaveCount(0);
    await expect(canvas(page).getByTestId("rows-list")).toHaveCount(0);
    await expect(morePanel(page)).toHaveCount(0);
    await expect(canvas(page).getByTestId("inspector-fab")).toHaveCount(0);
    await expect(canvas(page).getByTestId("margin-actions")).toHaveCount(0);

    // Quiet placeholder hint appears on the sole empty Text Block and clears immediately on typing.
    const placeholder = await textBlock(page)
      .locator("p")
      .first()
      .getAttribute("data-slash-placeholder");
    expect(placeholder).toBe("Write your email, or type / to insert a block…");

    await textBlock(page).click();
    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.type("Hi");
    await expect(textBlock(page).locator("p").first()).not.toHaveAttribute(
      "data-slash-placeholder"
    );

    // Light and dark themes pass WCAG 2.2 AA with zero violations.
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page)).toEqual([]);
  });

  test("fits cleanly in one top-bar row at 768px compact desktop without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 960 });
    await openSimpleEmail(page, emailWith([[["Compact check"]]]));
    await canvas(page).evaluate((element) => {
      (element as HTMLElement).style.width = "768px";
    });
    await settle(page);

    const bar = await boxOf(canvas(page).locator('[part="top-bar"]'));
    const toggle = await boxOf(inspectorToggle(page));
    const sw = await boxOf(canvas(page).getByTestId("preset-switch"));
    expect(Math.round(bar.width)).toBeLessThanOrEqual(768);
    expect(toggle.y).toBeGreaterThanOrEqual(bar.y);
    expect(toggle.y + toggle.height).toBeLessThanOrEqual(
      bar.y + bar.height + 1
    );
    expect(toggle.x + toggle.width).toBeLessThanOrEqual(bar.x + bar.width + 1);
    expect(sw.x + sw.width).toBeLessThanOrEqual(toggle.x + 1);
    expect(toggle.width).toBeGreaterThanOrEqual(24);
    expect(toggle.height).toBeGreaterThanOrEqual(24);
  });

  test("on-demand Inspector drawer opens from top bar, stays dismissible with Escape and toggle", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await openSimpleEmail(page, emailWith([[["Hello"]]]));

    await expect(inspectorToggle(page)).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    await inspectorToggle(page).click();
    await expect(morePanel(page)).toBeVisible();
    await expect(inspectorToggle(page)).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    // Focus toggle and press Escape to close drawer cleanly.
    await inspectorToggle(page).focus();
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toHaveCount(0);
    await expect(inspectorToggle(page)).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    // Reopen via keyboard Enter, then close via Escape from inside Inspector.
    await page.keyboard.press("Enter");
    await expect(morePanel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toHaveCount(0);
    await expect(inspectorToggle(page)).toBeFocused();
  });

  test("Simple <-> Studio switching preserves document, selection, and undo history, and host preset changes win", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1440 });
    await openSimpleEmail(page, emailWith([[["Draft"]]]));

    await textBlock(page).click();
    await page.keyboard.type(" updated");
    await expect(textBlock(page)).toHaveText("Draft updated");

    // Switch to Studio: same text, selection kept, left rail + docked Inspector appear.
    await presetButton(page, "Studio").click();
    await expect(canvas(page).getByTestId("left-rail")).toBeVisible();
    await expect(morePanel(page)).toBeVisible();
    await expect(textBlock(page)).toHaveText("Draft updated");

    // Undo still works across the switch.
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Draft");
    await redoByKey(page);
    await expect(textBlock(page)).toHaveText("Draft updated");

    // Switch back to Simple locally, then host changes preset to "studio" which overrides local choice.
    await presetButton(page, "Simple").click();
    await expect(canvas(page).getByTestId("left-rail")).toHaveCount(0);
    await setPreset(page, "studio");
    await expect(canvas(page).getByTestId("left-rail")).toBeVisible();
  });
});

test.describe("Inline `/` slash command menu", () => {
  test("opens anchored below caret, filters, navigates via arrows with ARIA, and inserts Button as one undo step", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await openSimpleEmail(page, emptyTextEmail());

    await textBlock(page).click();
    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.type("/");

    await expect(slashMenu(page)).toBeVisible();
    const listId = await slashMenu(page)
      .getByRole("listbox")
      .getAttribute("id");
    if (!listId) {
      throw new Error("Expected slash menu listbox to have an id");
    }
    await expect(textBlock(page)).toHaveAttribute("aria-controls", listId);

    // Zero animation on open and anchored below the caret, within canvas bounds.
    const textBox = await boxOf(textBlock(page));
    const menuBox = await boxOf(slashMenu(page));
    const workspaceBox = await boxOf(canvas(page).getByTestId("workspace"));
    expect(menuBox.y).toBeGreaterThanOrEqual(textBox.y);
    expect(menuBox.x).toBeGreaterThanOrEqual(workspaceBox.x);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(
      workspaceBox.x + workspaceBox.width + 1
    );

    // ArrowDown updates aria-activedescendant and aria-selected.
    await page.keyboard.press("ArrowDown");
    const activeId = await textBlock(page).getAttribute(
      "aria-activedescendant"
    );
    if (!activeId) {
      throw new Error(
        "Expected aria-activedescendant to name highlighted option"
      );
    }
    await expect(slashMenu(page).locator(`#${activeId}`)).toHaveAttribute(
      "aria-selected",
      "true"
    );

    // axe-core passes while slash menu is open in both light and dark themes.
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "light");

    // Filter to Button and press Enter: replaces the empty Text Block in one undo step.
    await page.keyboard.type("but");
    await expect(slashMenu(page).getByRole("option")).toHaveCount(1);
    await expect(slashOption(page, /^Button/u)).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await page.keyboard.press("Enter");
    await expect(slashMenu(page)).toHaveCount(0);
    expect(await blockTypes(page)).toEqual(["button"]);
    await expect(blockGroup(page, "Button")).toBeFocused();
    await expect(quickBar(page)).toBeVisible();
    await expect(announcement(page)).toContainText("Button Block added");

    // Single Undo reverses the entire slash insert atomically.
    await undoByKey(page);
    expect(await blockTypes(page)).toEqual(["text"]);
    await expect(textBlock(page)).toHaveText("/but");
  });

  test("splits multi-paragraph Text Block cleanly and restores on one Undo", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await openSimpleEmail(page, emailWith([[["Intro"]]]));

    await textBlock(page).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/head");
    await expect(slashOption(page, /^Heading/u)).toBeVisible();
    await page.keyboard.press("Enter");

    expect(await blockTypes(page)).toEqual(["text", "heading"]);
    await expect(textBlock(page)).toHaveText("Intro");
    const heading = canvas(page).getByRole("textbox", {
      name: "Heading Block",
    });
    await expect(heading).toBeFocused();

    await page.keyboard.type("Release Notes");
    await expect(heading).toHaveText("Release Notes");

    // Undo typing, then one Undo reverses the slash split/insert back to one Text Block.
    await undoByKey(page);
    await undoByKey(page);
    expect(await blockTypes(page)).toEqual(["text"]);
  });

  test("supports Bulleted list, Escape leaves `/` intact, Backspace past `/` closes, and blocks allowlist is respected", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await openSimpleEmail(page, emptyTextEmail());

    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).blocks = ["heading", "text", "button"];
    });

    await textBlock(page).click();
    await page.keyboard.type("/");
    await expect(slashMenu(page)).toBeVisible();
    // Only allowed Blocks + Lists (no Image/Divider/Video).
    await expect(slashOption(page, /^Heading/u)).toBeVisible();
    await expect(slashOption(page, /^Bulleted list/u)).toBeVisible();
    await expect(slashOption(page, /^Numbered list/u)).toBeVisible();
    await expect(slashOption(page, /^Button/u)).toBeVisible();
    await expect(slashOption(page, /^Image/u)).toHaveCount(0);

    // Escape closes leaving "/" intact.
    await page.keyboard.press("Escape");
    await expect(slashMenu(page)).toHaveCount(0);
    await expect(textBlock(page)).toHaveText("/");

    // Backspace past "/" removes it; typing "/bul" and Enter turns it into a Bulleted list.
    await page.keyboard.press("Backspace");
    await page.keyboard.type("/bul");
    await expect(slashOption(page, /^Bulleted list/u)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(slashMenu(page)).toHaveCount(0);
    await expect(announcement(page)).toHaveText("Bulleted list added.");
    await expect(textBlock(page).locator("ul li")).toHaveCount(1);
    await page.keyboard.type("First point");
    await expect(textBlock(page).locator("ul li")).toHaveText("First point");
  });

  test("does not trigger during IME composition", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium", "CDP IME API is Chromium-only");
    await page.setViewportSize({ height: 900, width: 1280 });
    await openSimpleEmail(page, emptyTextEmail());

    await textBlock(page).click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", {
      selectionEnd: 1,
      selectionStart: 1,
      text: "/",
    });
    await settle(page);
    await expect(slashMenu(page)).toHaveCount(0);

    await cdp.send("Input.insertText", { text: "/" });
    await settle(page);
    await expect(slashMenu(page)).toHaveCount(0);
  });
});

test.describe("Contextual Quick Bar for non-text Blocks", () => {
  test("shows above selected Button, updates align, opens Inspector focused on link, and duplicates/deletes", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await openBlocks(page, ["text", "button", "divider", "spacer"]);
    await setPreset(page, "simple");

    await blockGroup(page, "Button").click();
    await expect(quickBar(page)).toBeVisible();

    // Quick bar sits cleanly above the Button and inside workspace bounds.
    const buttonBox = await boxOf(blockGroup(page, "Button"));
    const barBox = await boxOf(quickBar(page));
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(buttonBox.y + 1);

    // Alignment control inside quick bar updates the document.
    await quickBar(page)
      .getByRole("button", { exact: true, name: "Left" })
      .click();
    const afterAlign = await currentValue(page);
    expect(
      (
        afterAlign.rows[0]?.columns[0]?.blocks[1]?.props as
          | { align?: string }
          | undefined
      )?.align
    ).toBe("left");

    // Duplicate works from quick bar.
    await quickBar(page)
      .getByRole("button", { exact: true, name: "Duplicate Block" })
      .click();
    expect(await blockTypes(page)).toEqual([
      "text",
      "button",
      "button",
      "divider",
      "spacer",
    ]);

    // Delete works from quick bar.
    await quickBar(page)
      .getByRole("button", { exact: true, name: "Delete Block" })
      .click();
    expect(await blockTypes(page)).toEqual([
      "text",
      "button",
      "divider",
      "spacer",
    ]);

    // Link pill opens Right Inspector drawer focused on the Link URL field, and hides quick bar.
    await blockGroup(page, "Button").click();
    await expect(quickBar(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "light");

    await quickBar(page).locator('[data-action="quick-link"]').click();
    await expect(morePanel(page)).toBeVisible();
    await expect(quickBar(page)).toHaveCount(0);
    await expect(
      morePanel(page).getByRole("textbox", { exact: true, name: "Link" })
    ).toBeFocused();

    // Closing Inspector via Escape works even after mouse-clicking Inspector inside the quick bar.
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toHaveCount(0);
    await blockGroup(page, "Button").click();
    await quickBar(page).locator('[data-action="open-inspector"]').click();
    await expect(morePanel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(morePanel(page)).toHaveCount(0);

    // Quick bar number input (Spacer height) renders a role="alert" refusal on invalid input.
    await blockGroup(page, "Spacer").click();
    await expect(quickBar(page)).toBeVisible();
    const heightInput = quickBar(page).getByRole("spinbutton", {
      name: /Height/u,
    });
    await heightInput.fill("0");
    await heightInput.press("Enter");
    await expect(quickBar(page).getByRole("alert")).toBeVisible();
    await expect(heightInput).toHaveAttribute("aria-invalid", "true");
    await heightInput.press("Escape");
    await expect(quickBar(page).getByRole("alert")).toHaveCount(0);
  });

  test("flips below a top-most non-text Block so it never clips under the top bar", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await openBlocks(page, ["spacer", "text"]);
    await setPreset(page, "simple");

    await blockGroup(page, "Spacer").click();
    await expect(quickBar(page)).toBeVisible();

    const barBox = await boxOf(quickBar(page));
    const topBarBox = await boxOf(canvas(page).locator('[part="top-bar"]'));
    expect(barBox.y).toBeGreaterThanOrEqual(topBarBox.y + topBarBox.height - 1);
  });
});

test.describe("Simple writing mode — Phone (< 640px)", () => {
  test("renders clean bottom dock, opens Inspector sheet and Add sheet, switches preset in ⋯ menu, and passes axe-core", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE_VIEWPORT);
    await openBlocks(page, ["text", "button"]);
    await setPreset(page, "simple");

    const dock = canvas(page).getByTestId("selection-bar");
    await expect(dock).toBeVisible();
    await expect(dock).toContainText("Type / or tap + to insert");

    // Selecting Button updates dock pill to "Button · Edit" and opens Inspector sheet.
    await blockGroup(page, "Button").click();
    await expect(dock).toContainText("Button");
    await expect(dock).toContainText("Edit");

    // Light + dark axe-core on phone.
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "light");

    await dock.locator('[data-action="more"]').click();
    await expect(sheet(page, /Button/u)).toBeVisible();
    await sheet(page, /Button/u)
      .getByRole("button", { exact: true, name: "Done" })
      .click();
    await expect(sheet(page, /Button/u)).toHaveCount(0);

    // Bottom dock `+` opens Add sheet cleanly.
    await dock.locator('[data-action="add"]').click();
    await expect(addPanel(page)).toBeVisible();
    await sheet(page, /Add/u)
      .getByRole("button", { exact: true, name: "Done" })
      .click();

    // Phone `⋯` menu switches Simple -> Studio without losing document.
    await topMenuButton(page).click();
    const menu = sheet(page, "More");
    await expect(menu).toBeVisible();
    const phoneSwitch = menu.getByTestId("phone-preset-switch");
    await expect(
      phoneSwitch.getByRole("button", { exact: true, name: "Simple" })
    ).toHaveAttribute("aria-pressed", "true");
    await phoneSwitch
      .getByRole("button", { exact: true, name: "Studio" })
      .click();
    await expect(
      phoneSwitch.getByRole("button", { exact: true, name: "Studio" })
    ).toHaveAttribute("aria-pressed", "true");
    await menu.getByRole("button", { exact: true, name: "Done" }).click();

    expect(await blockTypes(page)).toEqual(["text", "button"]);
  });
});
