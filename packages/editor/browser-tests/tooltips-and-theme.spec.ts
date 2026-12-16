import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addPanel,
  barButton,
  openAddPanel,
  palette,
  blockGroup,
  blockWith,
  boxOf,
  canvas,
  centerOf,
  contrast,
  dropIndicator,
  handleOf,
  hoverRow,
  moveTo,
  openBlocks,
  openEmail,
  pickUp,
  settle,
  TALL_VIEWPORT,
  setting,
  test,
  textBlock,
  tooltip,
  topOf,
  undoButton,
} from "./helpers.js";

/** Every icon-only button: no text of its own, so its name comes from a label. */
const iconButtons = (page: Page) =>
  canvas(page).evaluate((host) =>
    [...(host.shadowRoot?.querySelectorAll("button") ?? [])]
      .filter((button) => !button.textContent?.trim())
      .map((button) => ({
        name: button.getAttribute("aria-label"),
        tooltip: button.dataset.tooltip,
      }))
  );

test.describe("a tooltip", () => {
  test("stays while the pointer moves over it", async ({ page }) => {
    await openBlocks(page, ["text"]);
    await undoButton(page).hover();
    await expect(tooltip(page)).toBeVisible();

    const { x, y } = await centerOf(tooltip(page));
    await page.mouse.move(x, y, { steps: 4 });

    await expect(tooltip(page)).toBeVisible();

    await page.mouse.move(5, 5);
    await expect(tooltip(page)).toBeHidden();
  });

  test(
    "stays by its button on a page that transforms the editor",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openBlocks(page, ["text"]);
      await page.clock.install();
      await canvas(page).evaluate((element) => {
        (element.parentElement as HTMLElement).style.transform =
          "translate(40px, 30px)";
      });

      await undoButton(page).hover();
      await page.clock.fastForward(400);

      await expect(tooltip(page)).toBeVisible();
      const button = await boxOf(undoButton(page));
      const shown = await boxOf(tooltip(page));
      expect(
        Math.abs(shown.x + shown.width / 2 - (button.x + button.width / 2))
      ).toBeLessThan(2);
      // Next to it, above or below.
      expect(
        Math.min(
          Math.abs(button.y - (shown.y + shown.height)),
          Math.abs(shown.y - (button.y + button.height))
        )
      ).toBeLessThan(10);
    }
  );

  test("closes with Escape while hovered with focus outside the editor or while editing text", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await page.clock.install();
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await undoButton(page).hover();
    await page.clock.fastForward(400);
    await expect(tooltip(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(tooltip(page)).toBeHidden();

    await textBlock(page).click();
    await undoButton(page).hover();
    await page.clock.fastForward(400);
    await expect(tooltip(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(tooltip(page)).toBeHidden();
    await expect(blockGroup(page, "Text")).toBeFocused();
  });

  test(
    "Escape on a Block tool only closes its tooltip, then goes back to the Block, in a host's dialog",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openBlocks(page, ["text"]);
      const hostDialog = page.getByRole("dialog", { name: "Host dialog" });
      await page.evaluate(() => {
        const dialog = document.createElement("dialog");
        dialog.ariaLabel = "Host dialog";
        // Wide enough for the desktop layout rather than the phone layout.
        dialog.style.width = "90vw";
        document.body.append(dialog);
        dialog.append(
          document.querySelector("mailquilt-editor") as HTMLElement
        );
        dialog.showModal();
      });
      await page.mouse.move(0, 0);
      await blockGroup(page, "Text").focus();
      const moveUp = barButton(page, "Move Block up");
      await moveUp.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      await expect(tooltip(page)).toHaveText(/Move Block up/u);

      await page.keyboard.press("Escape");
      await expect(hostDialog).toBeVisible();
      await expect(tooltip(page)).toBeHidden();
      await expect(moveUp).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(blockGroup(page, "Text")).toBeFocused();
      await expect(hostDialog).toBeVisible();

      // One the editor doesn't use is the host's, and closes its dialog.
      await page.keyboard.press("Escape");
      await expect(hostDialog).toBeHidden();
    }
  );

  test("wraps long localized tooltips inside 240px without horizontal overflow", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await page.clock.install();
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = {
        "topBar.modeKeys":
          "{mode} (← → zum Wechseln zwischen den Modi und noch ein längerer Text)",
      };
    });

    await canvas(page)
      .getByRole("tab", { name: /^Check/u })
      .hover();
    await page.clock.fastForward(400);

    const tip = tooltip(page);
    await expect(tip).toBeVisible();
    const box = await boxOf(tip);
    const fit = await tip.evaluate(({ clientWidth, scrollWidth }) => ({
      clientWidth,
      scrollWidth,
    }));
    expect(box.width).toBeLessThanOrEqual(240);
    expect(box.height).toBeGreaterThan(36);
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth);
  });

  test("keyboard focus overrides a resting hover tooltip, even after Escape dismissed it", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await page.clock.install();
    const edit = canvas(page).getByRole("tab", { exact: true, name: "Edit" });
    await page.mouse.move(0, 0);
    await undoButton(page).hover();
    await page.clock.fastForward(400);
    await expect(tooltip(page)).toHaveText(/Undo/u);

    await edit.focus();
    await page.keyboard.press("ArrowRight");
    await expect(tooltip(page)).toHaveText(/Check/u);

    await page.mouse.move(0, 0);
    await undoButton(page).hover();
    await page.clock.fastForward(400);
    await expect(tooltip(page)).toHaveText(/Undo/u);
    await page.keyboard.press("Escape");
    await expect(tooltip(page)).toBeHidden();

    await edit.focus();
    await page.keyboard.press("ArrowRight");
    await expect(tooltip(page)).toHaveText(/Check/u);
  });

  test("closes on a press, and doesn't open while the pointer is held", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await page.clock.install();
    await canvas(page).locator('[data-action="rail-rows"]').hover();
    await page.clock.fastForward(400);
    await expect(tooltip(page)).toHaveText("Rows");

    await page.mouse.down();
    await expect(tooltip(page)).toBeHidden();

    // Undo shows its tooltip on hover, as above, but not with a button held.
    const { x, y } = await centerOf(undoButton(page));
    await page.mouse.move(x, y, { steps: 4 });
    await page.clock.fastForward(400);
    await settle(page);
    await expect(tooltip(page)).toBeHidden();
    await page.mouse.up();
  });

  test("dismisses a keyboard-toggled info tooltip when tabbing away", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"]]]);
    await canvas(page).locator(".row-tag").first().click({ force: true });
    const infoBtn = canvas(page).locator("[data-tooltip-tap]").first();
    await expect(infoBtn).toBeVisible();

    await infoBtn.focus();
    await page.keyboard.press("Enter");
    await expect(tooltip(page)).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(infoBtn).not.toBeFocused();
    await expect(tooltip(page)).toBeHidden();
  });

  test("each icon button, with a Block selected and a Row hovered, has a name and a tooltip", async ({
    page,
  }) => {
    await openBlocks(page, ["text"], []);
    await textBlock(page).click();
    await hoverRow(page, 1);

    const buttons = await iconButtons(page);

    expect(buttons).not.toHaveLength(0);
    for (const { name, tooltip: text } of buttons) {
      // The tooltip can leave out where the button is, and add its shortcut.
      expect(name).toMatch(/\w/u);
      expect(text).toMatch(/\w/u);
      expect(name?.startsWith(text?.replace(/ \(.+\)$/u, "") ?? "-")).toBe(
        true
      );
    }
  });
});

test.describe("theme tokens", () => {
  test("a host overrides them on the element and restyles the frame through its part", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    const workspace = canvas(page).getByTestId("workspace");

    await canvas(page).evaluate((element) => {
      element.style.setProperty("--mq-color-workspace", "rgb(1, 2, 3)");
      element.style.setProperty("--mq-color-accent", "rgb(200, 0, 100)");
      element.style.setProperty("--mq-color-text-muted", "rgb(4, 5, 6)");
      element.style.setProperty("--mq-font-family", "Georgia, serif");
    });

    await expect(workspace).toHaveCSS("background-color", "rgb(1, 2, 3)");
    // The selected Block's outline.
    await textBlock(page).click();
    await expect(blockGroup(page, "Text")).toHaveCSS(
      "outline-color",
      "rgb(200, 0, 100)"
    );
    await expect(canvas(page).getByRole("tab", { name: "Edit" })).toHaveCSS(
      "font-family",
      "Georgia, serif"
    );
    // At rest, a Mode that isn't selected and an icon button are muted.
    await expect(canvas(page).getByRole("tab", { name: /^Check/u })).toHaveCSS(
      "color",
      "rgb(4, 5, 6)"
    );
    await expect(canvas(page).locator('[data-action="rail-rows"]')).toHaveCSS(
      "color",
      "rgb(4, 5, 6)"
    );

    const frame = canvas(page).locator('[part="frame"]');
    await page.addStyleTag({
      content:
        "mailquilt-editor::part(frame) { border-radius: 0; box-shadow: none; }",
    });
    await expect(frame).toHaveCSS("border-radius", "0px");
    await expect(frame).toHaveCSS("box-shadow", "none");
  });

  test("theme dark is the built-in dark theme, a host's token still wins over it, and dark color-scheme reaches native controls", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    const workspace = canvas(page).getByTestId("workspace");
    // The selected Block's outline.
    const selected = blockGroup(page, "Text");
    await textBlock(page).click();
    await expect(workspace).toHaveCSS("background-color", "rgb(236, 238, 241)");

    const alignment = canvas(page).getByLabel("Alignment");
    // A host page's own scheme stops at the editor's surfaces.
    await page.addStyleTag({ content: ":root { color-scheme: dark; }" });
    await expect(alignment).toHaveCSS("color-scheme", "light");

    await canvas(page).evaluate((element) => {
      element.style.setProperty("--mq-color-scheme", "dark");
    });
    await expect(alignment).toHaveCSS("color-scheme", "dark");

    await canvas(page).evaluate((element) => {
      element.style.removeProperty("--mq-color-scheme");
    });
    await expect(alignment).toHaveCSS("color-scheme", "light");

    // As a property, which the attribute follows, as the theme is drawn from it.
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).theme = "dark";
    });

    await expect(canvas(page)).toHaveAttribute("theme", "dark");
    await expect(workspace).toHaveCSS("background-color", "rgb(12, 13, 16)");
    await expect(selected).toHaveCSS("outline-color", "rgb(79, 104, 245)");

    await canvas(page).evaluate((element) => {
      element.style.setProperty("--mq-color-accent", "rgb(200, 0, 100)");
    });

    await expect(selected).toHaveCSS("outline-color", "rgb(200, 0, 100)");
    await expect(workspace).toHaveCSS("background-color", "rgb(12, 13, 16)");
    // What the browser draws itself, such as a dropdown's open list, is dark too.
    await textBlock(page).click();
    await expect(alignment).toHaveCSS("color-scheme", "dark");
  });

  test(
    "theme auto follows the system's color scheme",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      await openBlocks(page, ["text"]);
      const workspace = canvas(page).getByTestId("workspace");
      // With no theme, the editor stays light on a dark system.
      await expect(workspace).toHaveCSS(
        "background-color",
        "rgb(236, 238, 241)"
      );

      await canvas(page).evaluate((element) => {
        element.setAttribute("theme", "auto");
      });

      await expect(workspace).toHaveCSS("background-color", "rgb(12, 13, 16)");

      await page.emulateMedia({ colorScheme: "light" });

      await expect(workspace).toHaveCSS(
        "background-color",
        "rgb(236, 238, 241)"
      );
    }
  );

  test("don't reach the email card, and keep editor surfaces insulated on a dark host page", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await page.clock.install();
    await openAddPanel(page);
    await page.addStyleTag({
      content:
        "html, body, main { background: #000 !important; color: #fff !important; font-family: serif !important; }",
    });
    await undoButton(page).hover();
    await page.clock.fastForward(400);
    await expect(tooltip(page)).toBeVisible();

    const surfaces = await canvas(page).evaluate((host) => {
      const style = (selector: string) => {
        const element = host.shadowRoot?.querySelector(selector) as Element;
        const { backgroundColor, color, fontFamily } =
          getComputedStyle(element);
        return { backgroundColor, color, serif: fontFamily === "serif" };
      };
      return {
        panel: style('[data-testid="add-panel"]'),
        tooltip: style('[role="tooltip"]'),
      };
    });

    // None of the host's black, white or serif, and nothing see-through.
    for (const { backgroundColor, color, serif } of Object.values(surfaces)) {
      expect(["rgb(0, 0, 0)", "rgba(0, 0, 0, 0)"]).not.toContain(
        backgroundColor
      );
      expect(color).not.toBe("rgb(255, 255, 255)");
      expect(color).not.toBe(backgroundColor);
      expect(serif).toBe(false);
    }

    const card = canvas(page).getByTestId("email");
    const look = () =>
      card.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          backgroundColor: style.backgroundColor,
          color: style.color,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
        };
      });
    const before = await look();

    await canvas(page).evaluate((element) => {
      element.style.setProperty("--mq-font-family", "Georgia, serif");
      element.style.setProperty("--mq-font-size", "31px");
      element.style.setProperty("--mq-color-surface", "rgb(1, 2, 3)");
      element.style.setProperty("--mq-color-text", "rgb(4, 5, 6)");
    });

    // The surface around the card takes them, so they're set.
    const panel = addPanel(page);
    await expect(panel).toHaveCSS("background-color", "rgb(1, 2, 3)");
    await expect(panel).toHaveCSS("color", "rgb(4, 5, 6)");
    await expect(panel).toHaveCSS("font-size", "31px");
    await expect(panel).toHaveCSS("font-family", "Georgia, serif");
    // The color and size are inherited, so only the card's own reset stops them.
    expect(await look()).toStrictEqual(before);
  });
});

test("in forced colors, a selected Mode, pressed button, Add tile and dropdown arrow stay visible", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openBlocks(page, ["text", "social"]);
  await openAddPanel(page);

  await expect(canvas(page).getByRole("tab", { name: "Edit" })).toHaveCSS(
    "outline-style",
    "solid"
  );
  // Its edge is otherwise a shadow, which forced colors drop.
  await expect(palette(page, "Text")).toHaveCSS("outline-style", "solid");

  await textBlock(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+b");
  const bold = canvas(page).getByRole("button", { exact: true, name: "Bold" });
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await expect(bold).toHaveCSS("outline-style", "solid");

  await blockGroup(page, "Social").focus();
  const networks = await setting(page, "Choose a network");
  const [arrow, field] = await networks.evaluate((select) => [
    // The arrow's icon draws in its text color.
    getComputedStyle(select.parentElement?.querySelector("svg") as Element)
      .color,
    getComputedStyle(select).backgroundColor,
  ]);
  // The contrast WCAG asks of a control's parts.
  expect(contrast(arrow, field)).toBeGreaterThanOrEqual(3);
});

test("a Block with keyboard focus has an outline at 3:1 against a white email in light and dark themes", async ({
  page,
}) => {
  await openEmail(page, [[["A"]]]);
  const block = blockWith(page, "A");
  for (const theme of ["light", "dark"] as const) {
    await canvas(page).evaluate((element, chosen) => {
      element.setAttribute("theme", chosen);
    }, theme);
    await block.focus();
    await expect(block).toHaveCSS("outline-style", "solid");

    const [outline = "", email = ""] = await block.evaluate((element) => [
      getComputedStyle(element).outlineColor,
      getComputedStyle(element.closest('[data-testid="email"]') as Element)
        .backgroundColor,
    ]);

    expect(email).toBe("rgb(255, 255, 255)");
    expect(contrast(outline, email)).toBeGreaterThanOrEqual(3);
  }
});

test("pressed buttons, settings fields, --mq-color-border-strong, and dark Block tags meet contrast minimums", async ({
  page,
}) => {
  await openBlocks(page, ["text", "button"]);

  // Settings field edge at rest and focused, plus --mq-color-border-strong.
  const preheader = canvas(page).getByLabel("Preheader", { exact: true });
  await expect(preheader).toHaveValue("");
  const [emailEdge, emailWell, strongBorder, surface, surfaceMuted] =
    await preheader.evaluate((field) => {
      const style = getComputedStyle(field);
      const probe = document.createElement("span");
      probe.style.display = "none";
      probe.style.color = "var(--mq-color-border-strong)";
      probe.style.backgroundColor = "var(--mq-color-surface)";
      probe.style.borderTopColor = "var(--mq-color-surface-muted)";
      field.parentElement?.append(probe);
      const probeStyle = getComputedStyle(probe);
      const resolved = [
        style.borderTopColor,
        style.backgroundColor,
        probeStyle.color,
        probeStyle.backgroundColor,
        probeStyle.borderTopColor,
      ] as const;
      probe.remove();
      return resolved;
    });
  expect(contrast(emailEdge, emailWell)).toBeGreaterThanOrEqual(1.5);
  expect(contrast(strongBorder, surface)).toBeGreaterThanOrEqual(3);
  expect(contrast(strongBorder, surfaceMuted)).toBeGreaterThanOrEqual(3);

  await preheader.focus();
  const [emailFocus, emailFocusedBg] = await preheader.evaluate((field) => [
    getComputedStyle(field).outlineColor,
    getComputedStyle(field).backgroundColor,
  ]);
  expect(contrast(emailFocus, emailFocusedBg)).toBeGreaterThanOrEqual(3);

  await blockGroup(page, "Button").focus();
  const label = await setting(page, "Label");
  const [edge, well] = await label.evaluate((field) => [
    getComputedStyle(field).borderTopColor,
    getComputedStyle(field).backgroundColor,
  ]);
  expect(contrast(edge, well)).toBeGreaterThanOrEqual(1.5);

  await label.focus();
  const [focusEdge, focusedBg] = await label.evaluate((field) => [
    getComputedStyle(field).outlineColor,
    getComputedStyle(field).backgroundColor,
  ]);
  expect(contrast(focusEdge, focusedBg)).toBeGreaterThanOrEqual(3);

  // Pressed format-bar button has a 3:1 inset edge.
  await textBlock(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+b");
  const bold = canvas(page).getByRole("button", { exact: true, name: "Bold" });
  await expect(bold).toHaveAttribute("aria-pressed", "true");

  const [shadow, buttonBg, bar] = await bold.evaluate((button) => [
    getComputedStyle(button).boxShadow,
    getComputedStyle(button).backgroundColor,
    getComputedStyle(button.closest('[role="toolbar"]') as Element)
      .backgroundColor,
  ]);
  expect(shadow).toContain("inset");
  const pressedEdge = shadow.match(/rgba?\([^)]*\)|color\([^)]*\)/u)?.[0];
  if (!pressedEdge) {
    throw new Error(`Expected inset box-shadow color, got "${shadow}"`);
  }
  expect(contrast(pressedEdge, buttonBg, bar)).toBeGreaterThanOrEqual(3);

  // Selected Block's tag stays readable with dark theme tokens.
  await page.addStyleTag({
    content:
      "mailquilt-editor { --mq-color-surface: #16181d; --mq-color-text: #f7f7f8; }",
  });
  await blockGroup(page, "Text").focus();
  const { backgroundColor, color } = await blockGroup(page, "Text").evaluate(
    (block) => {
      const { backgroundColor: bg, color: fg } = getComputedStyle(
        block,
        "::after"
      );
      return { backgroundColor: bg, color: fg };
    }
  );
  expect(contrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
});

test("in forced colors, the drop line stands out from the email", async ({
  page,
}) => {
  await page.setViewportSize(TALL_VIEWPORT);
  await page.emulateMedia({ forcedColors: "active" });
  await openEmail(page, [[["One", "Two"]]]);

  await pickUp(page, handleOf(page, "Two"));
  await moveTo(page, await topOf(blockWith(page, "One")));
  const line = dropIndicator(page);
  await expect(line).toBeVisible();

  const [drawn, email] = await line.evaluate((element) => [
    getComputedStyle(element).backgroundColor,
    getComputedStyle(element.closest('[data-testid="email"]') as Element)
      .backgroundColor,
  ]);

  expect(contrast(drawn, email)).toBeGreaterThanOrEqual(3);
});
