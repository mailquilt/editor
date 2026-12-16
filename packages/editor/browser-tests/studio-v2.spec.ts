import { expect } from "@playwright/test";

import {
  blockGroup,
  boxOf,
  canvas,
  checkPanel,
  currentValue,
  emailWith,
  morePanel,
  openCheck,
  openEmail,
  openTestPage,
  setValue,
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
    const docAfterTick = await currentValue(page);
    const blockProps = docAfterTick.rows[0]?.columns[0]?.blocks[0]?.props as
      | Record<string, unknown>
      | undefined;
    expect(blockProps?.paddingTop).toBe(16);
    expect(blockProps?.paddingRight).toBe(16);
    expect(blockProps?.paddingBottom).toBe(16);
    expect(blockProps?.paddingLeft).toBe(16);
    await expect(tick16).toHaveAttribute("aria-pressed", "true");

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
    const withBorder = await currentValue(page);
    const propsWithBorder = withBorder.rows[0]?.columns[0]?.blocks[0]?.props as
      | Record<string, unknown>
      | undefined;
    expect(propsWithBorder?.borderWidth).toBe(1);
    expect(propsWithBorder?.borderStyle).toBe("dashed");
    await expect(dashed).toHaveAttribute("aria-pressed", "true");
    await expect(canvas(page).locator('[data-place="barPopover"]')).toHaveCount(
      0
    );

    // Remove border collapses cleanly back to None + and restores focus.
    await border.getByRole("button", { name: "Remove Border" }).click();
    await expect(
      border.getByRole("button", { name: "Border: None" })
    ).toBeVisible();
  });

  test("floating icon-only left rail toggles Rows and Add drawers and adds blocks directly", async ({
    page,
  }) => {
    await openTestPage(page);
    const rail = canvas(page).getByTestId("left-rail");
    await expect(rail).toBeVisible();

    // Open Rows drawer (without duplicate nested + popover), then close it.
    const rowsBtn = rail.getByRole("button", { exact: true, name: "Rows" });
    await rowsBtn.click();
    const rowsList = canvas(page).getByTestId("rows-list");
    await expect(rowsList).toBeVisible();
    await expect(
      rowsList.getByRole("button", { name: "Add a Row" })
    ).toHaveCount(0);
    await rowsBtn.click();
    await expect(canvas(page).getByTestId("rows-list")).toHaveCount(0);

    // Unified "+" Add drawer on the left rail exposes Empty Rows.
    const addBtn = rail.getByRole("button", { exact: true, name: "Add" });
    await addBtn.click();
    await expect(
      canvas(page)
        .getByTestId("add-panel")
        .getByRole("button", { name: "Add 100 Row" })
    ).toBeVisible();
    await addBtn.click();

    // Click Button block directly on the rail to insert it.
    await rail
      .getByRole("button", { exact: true, name: "Add Button Block" })
      .click();
    await expect(morePanel(page)).toHaveAccessibleName("Button settings");
    await expect(canvas(page).getByTestId("margin-actions")).toBeVisible();
  });

  test("1-line --mq-accent derives the accent palette in both light and dark themes", async ({
    page,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      await openTestPage(page);
      await canvas(page).evaluate((el, mode) => {
        el.setAttribute("theme", mode);
        (el as HTMLElement).style.setProperty("--mq-accent", "#0f766e");
      }, theme);

      const tokens = await canvas(page).evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          accent: style.getPropertyValue("--mq-color-accent").trim(),
          hover: style.getPropertyValue("--mq-color-outline-hover").trim(),
          soft: style.getPropertyValue("--mq-color-accent-soft").trim(),
          strong: style.getPropertyValue("--mq-color-accent-strong").trim(),
        };
      });
      expect(tokens.accent).toBe("#0f766e");
      expect(tokens.strong).toContain("#0f766e");
      expect(tokens.soft).toContain("#0f766e");
      expect(tokens.hover).toContain("#0f766e");
    }
  });

  test("Host-App DX props: blocks allowlist, modes=['style'|'check'|'edit'], chrome='docked', and Shell header slots (desktop + phone)", async ({
    page,
  }) => {
    await openTestPage(page);

    await canvas(page).evaluate((el) => {
      const editor = el as HTMLElement & {
        blocks?: readonly string[];
        chrome?: string;
        modes?: readonly string[];
      };
      editor.blocks = ["heading", "text", "button", "text"];
      editor.modes = ["style"];
      editor.chrome = "docked";
    });

    // Deduplicated to 3 block icons in the left rail (once back in Edit).
    await expect(canvas(page).getByTestId("style-panel")).toBeVisible();
    await expect(
      canvas(page).getByRole("tablist", { name: "Mode" })
    ).toHaveCount(0);

    await canvas(page).evaluate((el) => {
      (el as HTMLElement & { modes?: readonly string[] }).modes = ["check"];
    });
    await expect(
      canvas(page).getByRole("heading", { name: "Before you export" })
    ).toBeVisible();

    await canvas(page).evaluate((el) => {
      (el as HTMLElement & { modes?: readonly string[] }).modes = ["edit"];
    });
    const railBlocks = canvas(page)
      .getByTestId("left-rail")
      .locator("[data-block-type]");
    await expect(railBlocks).toHaveCount(3);

    // Docked chrome reflects attribute and removes dot-grid desk.
    await expect(canvas(page)).toHaveAttribute("chrome", "docked");
    await expect(canvas(page).getByTestId("workspace")).toHaveCSS(
      "background-image",
      "none"
    );

    // Shell header slots render custom host controls on desktop and inside phone menu.
    await page.goto("/shell.html");
    await page.evaluate(() => {
      const shell = document.querySelector("mailquilt-shell");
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

    await page.setViewportSize({ height: 800, width: 390 });
    await page
      .locator("mailquilt-shell")
      .getByRole("button", { name: "Menu" })
      .click();
    await expect(page.getByRole("button", { name: "Publish" })).toBeVisible();
  });

  test("toolbar roving tabindex prevents Tab traps on left rail, margin actions, and phone dock", async ({
    page,
  }) => {
    await openTestPage(page);
    const railBlocks = canvas(page)
      .getByTestId("left-rail")
      .locator('[data-place="leftRailBlocks"] > button');
    await railBlocks.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(railBlocks.nth(1)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(railBlocks.nth(1)).not.toBeFocused();

    // Margin actions toolbar leaves cleanly on Tab from button #2.
    await textBlock(page).click();
    const marginBtns = canvas(page).locator(
      '[data-testid="margin-actions"] > button'
    );
    await marginBtns.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(marginBtns.nth(1)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(marginBtns.nth(1)).not.toBeFocused();

    // Phone dock leaves cleanly on Tab from button #2.
    await page.setViewportSize({ height: 800, width: 390 });
    const dockBtns = canvas(page).locator(
      '[data-testid="selection-bar"] > button'
    );
    await dockBtns.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(dockBtns.nth(1)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dockBtns.nth(1)).not.toBeFocused();
  });

  test("Video Play button options work inline on desktop with zero popovers", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page)
      .getByTestId("left-rail")
      .getByRole("button", { exact: true, name: "Add Video Block" })
      .click();
    const playGroup = morePanel(page).getByTestId("inline-play");
    await expect(playGroup).toBeVisible();
    const noneRadio = playGroup.getByRole("radio", { name: /^None/u });
    const radioBox = await noneRadio.boundingBox();
    expect(radioBox?.width ?? 0).toBeLessThanOrEqual(20);
    await noneRadio.check();
    const docAfterPlay = await currentValue(page);
    expect(
      (
        docAfterPlay.rows[0]?.columns[0]?.blocks[1]?.props as
          | { play?: string }
          | undefined
      )?.play
    ).toBe("none");
    await expect(noneRadio).toBeChecked();
    await expect(canvas(page).locator('[data-place="barPopover"]')).toHaveCount(
      0
    );
  });

  test("empty blocks allowlist offers no Block types in left rail or Add panel", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      Object.assign(el, { blocks: [] });
    });
    const rail = canvas(page).getByTestId("left-rail");
    await expect(
      rail.getByRole("button", { name: /^Add .+ Block$/u })
    ).toHaveCount(0);
    await rail.getByRole("button", { exact: true, name: "Add" }).click();
    await expect(
      canvas(page).getByTestId("add-panel").locator("[data-block-type]")
    ).toHaveCount(0);
  });

  test("Check-only modes hides Fix controls that would jump to Edit", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      Object.assign(el, {
        mergeTags: [{ name: "unsubscribe_url", unsubscribe: true }],
        modes: ["check"],
      });
    });
    const panel = checkPanel(page);
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("No preheader");
    await expect(
      panel.getByRole("button", { name: "Add a preheader" })
    ).toHaveCount(0);
  });

  test("phone Email breadcrumb moves focus to Preheader inside the modal sheet", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 390 });
    await openTestPage(page);
    await textBlock(page).click();
    await canvas(page).locator('[data-action="more"]').click();
    const sheet = morePanel(page);
    await expect(sheet).toBeVisible();
    await sheet
      .getByRole("navigation", { name: "Select" })
      .getByRole("button", { exact: true, name: "Email" })
      .click();
    await expect(
      sheet.getByRole("textbox", { name: "Preheader" })
    ).toBeFocused();
  });

  test("Merge Tag chip shows a tinted fill and subtle blended hairline against email background", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      Object.assign(el, {
        mergeTags: [{ label: "First name", name: "first_name" }],
        value: {
          kind: "blocks",
          rows: [
            {
              columns: [
                {
                  blocks: [
                    {
                      id: "text-tag",
                      props: {
                        color: "#666666",
                        content: {
                          content: [
                            {
                              content: [
                                {
                                  attrs: { name: "first_name" },
                                  type: "mergeTag",
                                },
                              ],
                              type: "paragraph",
                            },
                          ],
                          type: "doc",
                        },
                      },
                      type: "text",
                    },
                  ],
                  id: "col-tag",
                  props: {},
                  width: 100,
                },
              ],
              id: "row-tag",
              props: {},
            },
          ],
          settings: {
            backgroundColor: "#ffffff",
            fontFamily: "Arial, Helvetica, sans-serif",
            width: 600,
          },
          version: 7,
        },
      });
    });
    const style = await canvas(page)
      .locator("[data-merge-tag]")
      .evaluate((el) => {
        const computed = getComputedStyle(el);
        return {
          backgroundColor: computed.backgroundColor,
          boxShadow: computed.boxShadow,
        };
      });
    expect(style.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(style.boxShadow).toContain("inset");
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

  test("outer gaps are symmetric, Edit/Style/Check right panels share width, and Edit↔Style keeps email center locked", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1440 });
    await openTestPage(page);

    const frame = await boxOf(canvas(page).getByTestId("editor"));
    const railCapsule = await boxOf(
      canvas(page).getByTestId("left-rail").locator("div > div").first()
    );
    const editPanel = await boxOf(morePanel(page));
    const editEmail = await boxOf(canvas(page).getByTestId("email"));

    // Symmetric 12px outer left & right margins.
    const leftGap = railCapsule.x - frame.x;
    const rightGap = frame.x + frame.width - (editPanel.x + editPanel.width);
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(1);

    // Switch to Style: right card keeps exact width and email keeps exact X & Y.
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();
    const stylePanel = await boxOf(canvas(page).getByTestId("style-panel"));
    const styleEmail = await boxOf(canvas(page).getByTestId("email"));
    expect(Math.abs(stylePanel.width - editPanel.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(styleEmail.x - editEmail.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(styleEmail.y - editEmail.y)).toBeLessThanOrEqual(1);

    // Switch to Check: right card keeps exact width as Edit & Style.
    await openCheck(page);
    const checkBox = await boxOf(checkPanel(page));
    expect(Math.abs(checkBox.width - editPanel.width)).toBeLessThanOrEqual(1);
  });

  test("Check tabs have distinct active background and narrow desktop switches Desktop/Phone without vertical stacking", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 1024 });
    await openTestPage(page);
    await openCheck(page);

    const tablist = canvas(page).getByRole("tablist", {
      name: "Show the email as",
    });
    const inboxTab = tablist.getByRole("tab", { name: "Inbox" });
    const [trackBg, activeBg] = await Promise.all([
      tablist.evaluate((el) => getComputedStyle(el).backgroundColor),
      inboxTab.evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(activeBg).not.toBe(trackBg);

    // Narrow desktop shows Desktop/Phone switcher instead of stacking both previews.
    const deviceToggle = canvas(page).getByTestId("check-device");
    await expect(deviceToggle).toBeVisible();
    await expect(
      canvas(page).getByTitle("The email on a desktop")
    ).toBeVisible();
    await expect(canvas(page).getByTitle("The email on a phone")).toHaveCount(
      0
    );

    await deviceToggle.getByRole("button", { name: "Phone" }).click();
    await expect(canvas(page).getByTitle("The email on a phone")).toBeVisible();
    await expect(canvas(page).getByTitle("The email on a desktop")).toHaveCount(
      0
    );
  });

  test("Show on buttons never overflow horizontally, Column chips clear section edge, and empty-column picker floats without stretching Row height", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1440 });
    await openTestPage(page);
    await setValue(page, emailWith([[[], [], [], []]]));

    // Open empty-column picker in a 4-column Row: Row height must stay unchanged.
    const rowFrame = canvas(page).getByTestId("row-frame").first();
    const beforeBox = await boxOf(rowFrame);
    const firstPlaceholder = canvas(page).getByTestId("add-blocks").first();
    await firstPlaceholder.click();
    const picker = canvas(page).getByTestId("add-picker");
    await expect(picker).toBeVisible();
    const afterBox = await boxOf(rowFrame);
    expect(Math.abs(afterBox.height - beforeBox.height)).toBeLessThanOrEqual(1);
    // Clicking the open trigger again toggles the floating picker closed.
    await firstPlaceholder.click();
    await expect(picker).toHaveCount(0);
    await firstPlaceholder.click();
    await expect(picker).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);

    // Select Row 1: Show on has zero horizontal overflow and Column 1 chip clears the top.
    await canvas(page).getByTestId("row-tag").first().click();
    const inspector = morePanel(page);
    const hasOverflow = await inspector.evaluate((el) => {
      const body = el.querySelector(".more-body");
      return body ? body.scrollWidth > body.clientWidth + 1 : true;
    });
    expect(hasOverflow).toBe(false);

    const layoutBtn = inspector.getByRole("button", {
      name: "25/25/25/25 layout",
    });
    const col1Btn = inspector.getByRole("button", {
      exact: true,
      name: "Column 1",
    });
    const layoutBox = await boxOf(layoutBtn);
    const col1Box = await boxOf(col1Btn);
    expect(col1Box.y - (layoutBox.y + layoutBox.height)).toBeGreaterThanOrEqual(
      8
    );

    // Disabled Move Row up/down descriptions stay visually hidden inside margin-actions.
    const marginBox = await boxOf(canvas(page).getByTestId("margin-actions"));
    expect(marginBox.width).toBeLessThanOrEqual(40);
  });

  test("floating Style panel on narrow desktop can be closed and reopened with keyboard focus restoration", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 900 });
    await openTestPage(page);
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();

    const stylePanel = canvas(page).getByTestId("style-panel");
    await expect(stylePanel).toBeVisible();
    const closeBtn = stylePanel.getByRole("button", {
      exact: true,
      name: "Close",
    });
    await closeBtn.focus();
    await page.keyboard.press("Enter");
    await expect(stylePanel).toHaveCount(0);

    const reopen = canvas(page).getByTestId("style-fab");
    await expect(reopen).toBeVisible();
    await expect(reopen).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(stylePanel).toBeVisible();
    await expect(
      stylePanel
        .locator('[data-action]:not([data-action="close-style"])')
        .first()
    ).toBeFocused();

    // Escape inside the floating Style panel closes it and returns focus to the reopen pill.
    await page.keyboard.press("Escape");
    await expect(stylePanel).toHaveCount(0);
    await expect(reopen).toBeFocused();
  });

  test("Inspector keeps single-line breadcrumbs, visible active padding/border ticks, flex radio cards, scroll reset, and stationary Check tabs", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1440 });
    await openTestPage(page);
    await setValue(page, {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "btn-audit",
                  props: {
                    href: "https://example.com",
                    label: "Confirm",
                    paddingBottom: 16,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  },
                  type: "button",
                },
                {
                  id: "vid-audit",
                  props: {
                    alt: "Walkthrough",
                    thumbnail: "https://example.com/thumb.jpg",
                    url: "https://example.com/video",
                  },
                  type: "video",
                },
              ],
              id: "col-audit",
              props: {},
              width: 100,
            },
          ],
          id: "row-audit",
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

    // Select Button: ancestor breadcrumb stays on one line above the bold title, no dangling slash.
    await blockGroup(page, "Button").click();
    const inspector = morePanel(page);
    const crumbMetrics = await inspector.evaluate((el) => {
      const crumbs = el.querySelector(".ins-crumbs");
      const title = el.querySelector(".ins-head-title");
      const ticks = el.querySelector(".ins-ticks");
      const activeTick = el.querySelector('.ins-tick[aria-pressed="true"]');
      return {
        activeBg: activeTick
          ? getComputedStyle(activeTick).backgroundColor
          : "",
        crumbsHeight: crumbs ? crumbs.getBoundingClientRect().height : 0,
        crumbsText: crumbs?.textContent?.trim() ?? "",
        ticksBg: ticks ? getComputedStyle(ticks).backgroundColor : "",
        titleText: title?.textContent?.trim() ?? "",
      };
    });
    expect(crumbMetrics.crumbsHeight).toBeGreaterThanOrEqual(24);
    expect(crumbMetrics.crumbsHeight).toBeLessThanOrEqual(28);
    expect(crumbMetrics.crumbsText.endsWith("/")).toBe(false);
    expect(crumbMetrics.titleText).toBe("Button");
    expect(crumbMetrics.ticksBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(crumbMetrics.ticksBg).not.toBe(crumbMetrics.activeBg);

    // Scroll Button inspector down, then switch to Video: scroll resets and Play radio cards stay flex.
    await inspector.locator(".more-body").evaluate((el) => {
      el.scrollTop = 240;
    });
    await blockGroup(page, "Video").click();
    const videoMetrics = await inspector.evaluate((el) => {
      const body = el.querySelector(".more-body");
      const choice = el.querySelector(".ins-play-choice");
      return {
        choiceDisplay: choice ? getComputedStyle(choice).display : "",
        scrollTop: body ? body.scrollTop : -1,
      };
    });
    expect(videoMetrics.scrollTop).toBe(0);
    expect(videoMetrics.choiceDisplay).toBe("flex");

    // Check mode tab strip stays at the same X coordinate across Inbox, Plain text, and HTML.
    await canvas(page)
      .getByRole("tab", { name: /^Check/u })
      .click();
    const views = canvas(page).locator(".check-views");
    await expect(views).toBeVisible();
    const inboxBox = await boxOf(views);
    await canvas(page).getByRole("tab", { name: "Plain text" }).click();
    const plainBox = await boxOf(views);
    await canvas(page).getByRole("tab", { name: "HTML" }).click();
    const htmlBox = await boxOf(views);
    expect(Math.abs(plainBox.x - inboxBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(htmlBox.x - inboxBox.x)).toBeLessThanOrEqual(1);
  });
});
