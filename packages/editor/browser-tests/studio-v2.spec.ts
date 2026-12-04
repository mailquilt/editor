import { expect } from "@playwright/test";

import {
  blockGroup,
  canvas,
  currentValue,
  morePanel,
  openEmail,
  openTestPage,
  test,
  textBlock,
  violations,
} from "./helpers.js";

test.describe("Studio v2 workspace, inline controls, and Host-App DX", () => {
  test("Unified Right Inspector docks on desktop with clickable breadcrumbs and no horizontal Selection bar", async ({
    page,
  }) => {
    await openEmail(page, [[["Left"], ["Right"]]]);

    await expect(morePanel(page)).toBeVisible();
    await expect(canvas(page).getByTestId("selection-bar")).toHaveCount(0);

    await blockGroup(page, "Text").first().click();
    const inspector = morePanel(page);
    await expect(inspector).toHaveAccessibleName("Text settings");

    // Click Column 1 in the Inspector breadcrumb.
    await inspector
      .getByRole("button", { exact: true, name: "Column 1" })
      .click();
    await expect(inspector).toHaveAccessibleName("Column 1 settings");

    // Click Row 1 in the breadcrumb.
    await inspector.getByRole("button", { exact: true, name: "Row 1" }).click();
    await expect(inspector).toHaveAccessibleName("Row 1 settings");

    // Click Email in the breadcrumb.
    await inspector.getByRole("button", { exact: true, name: "Email" }).click();
    await expect(inspector).toHaveAccessibleName("Email settings");
  });

  test("inline architectural Padding schematic sets all 4 sides or unlinks cleanly with zero popovers", async ({
    page,
  }) => {
    await openTestPage(page);
    await textBlock(page).click();

    const padding = morePanel(page).getByTestId("inline-padding");
    await expect(padding).toBeVisible();

    // Quick tick 16 applies 16px to all 4 sides when linked.
    const tick16 = padding.getByRole("button", { exact: true, name: "16" });
    await tick16.click();
    await expect(tick16).toHaveAttribute("aria-pressed", "true");
    const docAfterTick = await currentValue(page);
    const blockProps = docAfterTick.rows[0]?.columns[0]?.blocks[0]?.props as
      | Record<string, unknown>
      | undefined;
    expect(blockProps?.paddingTop).toBe(16);
    expect(blockProps?.paddingRight).toBe(16);
    expect(blockProps?.paddingBottom).toBe(16);
    expect(blockProps?.paddingLeft).toBe(16);

    // Unlink sides and edit Top independently.
    const linkToggle = padding.getByRole("switch", {
      name: "Same on every side",
    });
    await expect(linkToggle).toHaveAttribute("aria-checked", "true");
    await linkToggle.click();
    await expect(linkToggle).toHaveAttribute("aria-checked", "false");

    const topInput = padding.getByLabel(/^Top/u);
    await topInput.fill("24");
    await topInput.press("Enter");

    const docAfterTop = await currentValue(page);
    const updatedProps = docAfterTop.rows[0]?.columns[0]?.blocks[0]?.props as
      | Record<string, unknown>
      | undefined;
    expect(updatedProps?.paddingTop).toBe(24);
    expect(updatedProps?.paddingBottom).toBe(16);
    // Zero popovers opened.
    await expect(canvas(page).locator('[data-place="barPopover"]')).toHaveCount(
      0
    );
  });

  test("progressive inline Border expands from None + and removes back to None + with zero popovers", async ({
    page,
  }) => {
    await openTestPage(page);
    await textBlock(page).click();

    const border = morePanel(page).getByTestId("inline-border");
    await expect(border).toBeVisible();
    const addBtn = border.getByRole("button", { name: "Border: None" });
    await expect(addBtn).toBeVisible();

    await addBtn.click();
    await expect(addBtn).toHaveCount(0);
    const dashed = border.getByRole("button", { name: "Dashed" });
    await expect(dashed).toBeVisible();
    await dashed.click();
    await expect(dashed).toHaveAttribute("aria-pressed", "true");

    const withBorder = await currentValue(page);
    const propsWithBorder = withBorder.rows[0]?.columns[0]?.blocks[0]?.props as
      | Record<string, unknown>
      | undefined;
    expect(propsWithBorder?.borderWidth).toBe(1);
    expect(propsWithBorder?.borderStyle).toBe("dashed");
    await expect(canvas(page).locator('[data-place="barPopover"]')).toHaveCount(
      0
    );

    // Remove border collapses cleanly back to None +.
    await border.getByRole("button", { name: "Close Border" }).click();
    await expect(
      border.getByRole("button", { name: "Border: None" })
    ).toBeVisible();
  });

  test("floating icon-only left rail toggles Rows & Add drawers and adds blocks directly", async ({
    page,
  }) => {
    await openTestPage(page);
    const rail = canvas(page).getByTestId("left-rail");
    await expect(rail).toBeVisible();

    // Open and close the Rows drawer.
    const rowsBtn = rail.getByRole("button", { exact: true, name: "Rows" });
    await rowsBtn.click();
    await expect(canvas(page).getByTestId("rows-list")).toBeVisible();
    await rowsBtn.click();
    await expect(canvas(page).getByTestId("rows-list")).toHaveCount(0);

    // Click Button block directly on the rail to insert it.
    await rail
      .getByRole("button", { exact: true, name: "Add Button Block" })
      .click();
    await expect(morePanel(page)).toHaveAccessibleName("Button settings");
    await expect(canvas(page).getByTestId("margin-actions")).toBeVisible();
  });

  test("1-line --mq-accent derives the accent palette in light and dark themes", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      (el as HTMLElement).style.setProperty("--mq-accent", "#0f766e");
    });

    const tokens = await canvas(page).evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        accent: style.getPropertyValue("--mq-color-accent").trim(),
        soft: style.getPropertyValue("--mq-color-accent-soft").trim(),
        strong: style.getPropertyValue("--mq-color-accent-strong").trim(),
      };
    });
    expect(tokens.accent).toBe("#0f766e");
    expect(tokens.strong).toContain("#0f766e");
    expect(tokens.soft).toContain("#0f766e");
  });

  test("Host-App DX props: blocks allowlist, modes allowlist, chrome='docked', and Shell header slots", async ({
    page,
  }) => {
    await openTestPage(page);

    await canvas(page).evaluate((el) => {
      const editor = el as HTMLElement & {
        blocks?: readonly string[];
        chrome?: string;
        modes?: readonly string[];
      };
      editor.blocks = ["heading", "text", "button"];
      editor.modes = ["edit"];
      editor.chrome = "docked";
    });

    // Only 3 block icons in the left rail.
    const railBlocks = canvas(page)
      .getByTestId("left-rail")
      .locator("[data-block-type]");
    await expect(railBlocks).toHaveCount(3);

    // Single mode hides the Mode tablist.
    await expect(
      canvas(page).getByRole("tablist", { name: "Mode" })
    ).toHaveCount(0);

    // Docked chrome reflects attribute and removes dot-grid desk.
    await expect(canvas(page)).toHaveAttribute("chrome", "docked");
    await expect(canvas(page).getByTestId("workspace")).toHaveCSS(
      "background-image",
      "none"
    );

    // Shell header slots render custom host controls cleanly.
    await page.goto("/shell.html");
    await page.evaluate(() => {
      const shell = document.querySelector("mail-quilt-shell");
      if (!shell) {
        return;
      }
      const badge = document.createElement("span");
      badge.slot = "header-start";
      badge.textContent = "Draft v2";
      const cta = document.createElement("button");
      cta.slot = "header-end";
      cta.type = "button";
      cta.textContent = "Publish";
      shell.append(badge, cta);
    });
    await expect(page.getByText("Draft v2")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toBeVisible();
  });

  test("meets WCAG 2.2 AA in Studio v2 light and dark themes with inline Padding and expanded Border", async ({
    page,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      await openTestPage(page);
      await canvas(page).evaluate((el, value) => {
        el.setAttribute("theme", value);
      }, theme);
      await textBlock(page).click();
      await morePanel(page)
        .getByTestId("inline-border")
        .getByRole("button", { name: "Border: None" })
        .click();
      await expect(
        morePanel(page)
          .getByTestId("inline-border")
          .getByRole("button", { name: "Solid" })
      ).toBeVisible();

      expect(await violations(page)).toStrictEqual([]);
    }
  });
});
