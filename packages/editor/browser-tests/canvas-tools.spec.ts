import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addPanel,
  announcement,
  barButton,
  blockGroup,
  blockWith,
  boxOf,
  canvas,
  currentValue,
  drag,
  editorOf,
  emailWith,
  formatBar,
  hoverRow,
  linkUrlField,
  morePanel,
  moveCursorToLineEnd,
  openAddPanel,
  openBlocks,
  openEmail,
  openRowsDrawer,
  rowTag,
  rowTools,
  selectedBlock,
  selectionBar,
  selectNothing,
  serveImages,
  settle,
  setValue,
  TALL_VIEWPORT,
  test,
  textBlock,
  textOf,
  undoByKey,
} from "./helpers.js";

// These tests read an opacity that fades in or out. WebKit in CI has been seen
// to stop a fade partway until the page is next drawn, so with reduced motion,
// which turns the editor's fades off, they read where it ends.
test.use({ reducedMotion: "reduce" });

/** The language an element is in, from the nearest element that says. */
const langOf = (locator: Locator) =>
  locator
    .first()
    .evaluate((element) => element.closest("[lang]")?.getAttribute("lang"));

test.describe("a Block on the canvas", () => {
  test("the selected one keeps its drag handle, and the Selection bar has its tools", async ({
    page,
  }) => {
    await openBlocks(page, ["button", "divider"]);
    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");

    await blockGroup(page, "Button").focus();

    await expect(selectionBar(page)).toHaveAccessibleName("Button settings");
    await expect(
      blockGroup(page, "Button").getByTestId("drag-handle")
    ).toBeVisible();
  });

  test("Alt+↑ in the margin actions moves the Block", async ({ page }) => {
    await openBlocks(page, ["button", "divider"]);
    await blockGroup(page, "Divider").focus();
    await page.keyboard.press("Tab");
    await expect(barButton(page, "Move Block up")).toBeFocused();

    await page.keyboard.press("Alt+ArrowUp");

    const { rows } = await currentValue(page);
    expect(rows[0]?.columns[0]?.blocks.map(({ type }) => type)).toEqual([
      "divider",
      "button",
    ]);
  });
});

test.describe("a Row on the canvas", () => {
  test("its tag shows on hover, even while one of its Blocks is selected, and selects the Row", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await page.mouse.move(0, 0);
    await expect(rowTag(page, 2)).toHaveCSS("opacity", "0");

    await blockGroup(page, "Text").last().focus();
    await hoverRow(page, 2);

    const tag = rowTag(page, 2);
    await expect(tag).toHaveCSS("opacity", "1");
    await tag.click();
    await expect(rowTools(page, 2)).toBeVisible();
    await expect(blockWith(page, "B")).not.toHaveAttribute("aria-current");
  });

  test("from a selected Row, Tab passes its Blocks to the Inspector, and Escape goes back to its first Block", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    await blockWith(page, "A").focus();
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Row 1" })
      .press("Enter");
    await expect(rowTools(page, 1)).toBeVisible();
    const rowUp = canvas(page)
      .getByRole("toolbar", { exact: true, name: "Row 1 settings" })
      .getByRole("button", { exact: true, name: "Move Row up" });
    await expect(rowUp).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(
      morePanel(page).getByRole("button", { exact: true, name: "Email" })
    ).toBeFocused();
    await expect(rowTools(page, 1)).toBeVisible();

    await page.keyboard.press("Shift+Tab");
    await expect(rowUp).toBeFocused();
    // The first only closes Move Row up's tooltip.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(blockWith(page, "A")).toBeFocused();
    await expect(blockWith(page, "A")).toHaveAttribute("aria-current", "true");
  });

  test("Escape in a selected Row's margin actions with no Block in the Row leaves nothing selected", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [[]]]);
    await hoverRow(page, 2);
    await rowTag(page, 2).click();
    await expect(
      canvas(page)
        .getByRole("toolbar", { exact: true, name: "Row 2 settings" })
        .getByRole("button", { exact: true, name: "Move Row up" })
    ).toBeFocused();
    await page.keyboard.press("Escape");

    await expect(selectionBar(page)).toHaveAccessibleName("Email settings");
    await expect(blockWith(page, "A")).not.toHaveAttribute("aria-current");
    // Focus stays in the workspace so keyboard paste and undo keep working.
    await expect(canvas(page).getByTestId("workspace")).toBeFocused();
  });
});

test.describe("the email's language", () => {
  test("is on each Block's content, not on the Block or its tools", async ({
    page,
  }) => {
    // So the image loads rather than showing its stand-in.
    await serveImages(page.context());
    await page.goto("/");
    const email = emailWith([[["A"]], [[]], [[]]]);
    email.settings.language = "de";
    const text = email.rows[0]?.columns[0]?.blocks[0]?.props as {
      content: { content: unknown[] };
    };
    text.content.content.push({
      content: [
        {
          content: [
            { content: [{ text: "B", type: "text" }], type: "paragraph" },
          ],
          type: "listItem",
        },
      ],
      type: "bulletList",
    });
    email.rows[2]?.columns[0]?.blocks.push(
      { id: "button", props: { label: "Los" }, type: "button" },
      {
        id: "image",
        props: { alt: "Logo", src: "https://cdn.example/logo.png" },
        type: "image",
      }
    );
    await setValue(page, email);
    await openAddPanel(page);
    await textBlock(page).click();

    const elements = {
      addPanel: addPanel(page),
      block: blockGroup(page, "Text"),
      selectionBar: selectionBar(page),
      button: canvas(page).getByTestId("button-face"),
      formatBar: formatBar(page),
      imageAlt: blockGroup(page, "Image").getByRole("img"),
      listItem: textBlock(page).locator("li p"),
      placeholder: canvas(page).getByTestId("placeholder"),
      status: announcement(page),
      text: textBlock(page).locator("p").first(),
      textBox: textBlock(page),
    };
    const langs = Object.fromEntries(
      await Promise.all(
        Object.entries(elements).map(
          async ([name, locator]) => [name, await langOf(locator)] as const
        )
      )
    );

    expect(langs).toEqual({
      addPanel: "en",
      block: "en",
      button: "de",
      formatBar: "en",
      imageAlt: "de",
      listItem: "de",
      placeholder: "en",
      selectionBar: "en",
      status: "en",
      text: "de",
      textBox: "en",
    });
  });

  test("is unknown on the content of an email that has none", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);

    const lang = await textBlock(page)
      .locator("p")
      .evaluate((text) => text.closest("[lang]")?.getAttribute("lang"));

    expect(lang).toBe("");
  });
});

test.describe("an empty Column on a touch screen", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { height: 900, width: 1280 },
  });

  test("has its add button, and no + between Blocks, which needs a hover", async ({
    page,
  }) => {
    await openBlocks(page, ["button", "divider"], []);
    const column = canvas(page).getByTestId("column").nth(1);
    expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(
      true
    );

    await expect(column.getByTestId("add-blocks")).toBeVisible();
    const insertPoint = canvas(page).getByTestId("insert-point").first();
    await expect(insertPoint).toBeAttached();
    await expect(insertPoint).toBeHidden();
    // With no hover to show them, a Block's drag handle always shows, and a
    // Row's tag, which selects the Row, for the Selection bar.
    await expect(
      blockGroup(page, "Button").getByTestId("drag-handle")
    ).toHaveCSS("opacity", "1");
    const tag = canvas(page).getByTestId("row-tag");
    await expect(tag).toHaveCSS("opacity", "1");
    await tag.tap();
    await expect(rowTools(page, 1)).toBeVisible();
  });
});

test.describe("the format bar", () => {
  test("shows only while a Text or Heading Block's text is edited", async ({
    page,
  }) => {
    await openBlocks(page, ["text", "heading", "button"]);
    await expect(formatBar(page)).toHaveCount(0);

    await blockGroup(page, "Text").focus();
    await expect(formatBar(page)).toBeHidden();

    await textBlock(page).click();
    await expect(formatBar(page)).toBeVisible();

    await blockGroup(page, "Button").focus();
    await expect(formatBar(page)).toHaveCount(0);

    await canvas(page).getByRole("textbox", { name: "Heading Block" }).click();
    await expect(formatBar(page)).toBeVisible();
  });

  test("Alt+F10 reaches it from the text, and Escape goes back", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await textBlock(page).click();
    await page.keyboard.press("ControlOrMeta+a");

    await page.keyboard.press("Alt+F10");
    const bold = formatBar(page).getByRole("button", { name: "Bold" });
    await expect(bold).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(
      formatBar(page).getByRole("button", { name: "Italic" })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(textBlock(page)).toBeFocused();
    await expect(textBlock(page).locator("em")).toHaveText("Words");

    await page.keyboard.press("Alt+F10");
    await expect(bold).toBeFocused();
    // The first only closes Bold's tooltip.
    await page.keyboard.press("Escape");
    await expect(bold).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(textBlock(page)).toBeFocused();
    await expect(formatBar(page)).toBeVisible();
  });
});

/**
 * What a pointer can't press of the selected Block's text and controls on the
 * Canvas, by name, once each is scrolled to: its middle and the middle of each
 * edge must be on top. The editor clips what reaches past it, and the
 * Selection bar sticks over the Canvas's top. The format bar shows a moment
 * after the text takes focus, and is fitted into the canvas after that, so
 * this waits for it before it reads.
 */
const unpressable = async (page: Page) => {
  await expect(formatBar(page)).toBeVisible();
  await settle(page);
  const controls = [
    selectedBlock(page).getByRole("textbox", {
      exact: true,
      name: "Text Block",
    }),
    ...(await formatBar(page).getByRole("button").all()),
    ...(await formatBar(page).getByRole("textbox").all()),
    selectedBlock(page).getByTestId("drag-handle"),
  ];
  const missed: string[] = [];
  for (const control of controls) {
    await control.scrollIntoViewIfNeeded();
    const name = await control.evaluate((element) => {
      const root = element.getRootNode() as ShadowRoot;
      const { bottom, left, right, top } = element.getBoundingClientRect();
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      const points = [
        [x, y],
        [left + 2, y],
        [right - 2, y],
        [x, top + 2],
        [x, bottom - 2],
      ] as const;
      const reached = points.every(([px, py]) =>
        element.contains(root.elementFromPoint(px, py))
      );
      // The link field is named by the label around it, and the drag handle
      // by its test id.
      const named =
        element instanceof HTMLInputElement ? element.labels?.[0] : element;
      return reached
        ? undefined
        : element.getAttribute("aria-label") ||
            named?.textContent?.trim() ||
            element.dataset.testid ||
            element.localName;
    });
    if (name !== undefined) {
      missed.push(name);
    }
  }
  return missed;
};

/** A Row of four one-line Columns. */
const FOUR_COLUMNS = [["W"], ["X"], ["Y"], ["Z"]];

/** How far apart two elements are, up and down. */
const verticalGap = async (a: Locator, b: Locator) => {
  const [first, second] = [await boxOf(a), await boxOf(b)];
  return Math.max(
    first.y - (second.y + second.height),
    second.y - (first.y + first.height)
  );
};

test.describe("the selected Block's tools", () => {
  // In the last Column, the format bar can't sit at its text's end.
  for (const [column, text, where, rows, nextToText] of [
    ["first", "W", "at the email's start", [FOUR_COLUMNS], true],
    ["last", "Z", "at the email's start", [FOUR_COLUMNS], false],
    // Taller than the canvas's least height, so the email ends with the canvas.
    [
      "first",
      "W",
      "at the email's end",
      [[[..."ABCDEFGHI"]], FOUR_COLUMNS],
      true,
    ],
    [
      "last",
      "Z",
      "at the email's end",
      [[[..."ABCDEFGHI"]], FOUR_COLUMNS],
      false,
    ],
  ] as const) {
    test(`in the ${column} of four Columns ${where}, the text, its drag handle, the format bar and the link field take the pointer`, async ({
      page,
    }) => {
      await openEmail(
        page,
        rows.map((row) => row.map((texts) => [...texts]))
      );
      await textOf(page, text).click();
      expect(await unpressable(page)).toEqual([]);

      await page.keyboard.press("ControlOrMeta+k");
      await expect(linkUrlField(page)).toBeFocused();
      expect(await unpressable(page)).toEqual([]);
      if (nextToText) {
        // No further than the gap the editor leaves between them.
        expect(
          await verticalGap(formatBar(page), selectedBlock(page))
        ).toBeLessThanOrEqual(6);
      }
    });
  }

  test("on a page that scales the editor, the link field in the first of four Columns takes the pointer, next to its text", async ({
    page,
  }) => {
    await openEmail(page, [FOUR_COLUMNS]);
    await canvas(page).evaluate((element) => {
      element.style.transform = "scale(0.5)";
      element.style.transformOrigin = "0 0";
    });
    await textOf(page, "W").click();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(linkUrlField(page)).toBeFocused();

    expect(await unpressable(page)).toEqual([]);
    // Half the gap unscaled, at half the size.
    expect(
      await verticalGap(formatBar(page), selectedBlock(page))
    ).toBeLessThanOrEqual(3);
  });

  test("the format bar stays in reach as its text gets more lines", async ({
    page,
  }) => {
    // Little room beside a narrow email, so the format bar is above the Block.
    await page.setViewportSize({ height: 900, width: 930 });
    await page.goto("/");
    const email = emailWith([[["A", "B", "C", "D", "E"], ["X"], ["Y"], ["Z"]]]);
    email.settings.width = 300;
    await setValue(page, email);
    await textOf(page, "Z").click();
    await moveCursorToLineEnd(page);

    // The first Column is taller, so only the Block grows.
    for (const _ of [1, 2, 3]) {
      await page.keyboard.press("Enter");
    }

    await expect.poll(() => unpressable(page)).toEqual([]);
  });

  test("the tools stay in reach when the host gets narrower", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 720, width: 1600 });
    await openEmail(page, [FOUR_COLUMNS]);
    await openRowsDrawer(page);
    await expect(canvas(page).getByTestId("rows-dock")).not.toHaveAttribute(
      "data-floating"
    );
    await textOf(page, "Z").click();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(linkUrlField(page)).toBeFocused();
    const before = await boxOf(linkUrlField(page));

    // The Rows drawer switches from docked to floating, and the email and its tools move.
    await page.setViewportSize({ height: 720, width: 1200 });
    await expect(canvas(page).getByTestId("rows-dock")).toHaveAttribute(
      "data-floating"
    );
    await expect
      .poll(async () => {
        const box = await boxOf(linkUrlField(page));
        return box.x;
      })
      .not.toBe(before.x);

    await expect.poll(() => unpressable(page)).toEqual([]);
  });

  test("a tooltip that shows for a tool moves with it", async ({ page }) => {
    await page.setViewportSize({ height: 720, width: 1600 });
    await openEmail(page, [FOUR_COLUMNS]);
    await openRowsDrawer(page);
    await expect(canvas(page).getByTestId("rows-dock")).not.toHaveAttribute(
      "data-floating"
    );
    await textOf(page, "Z").click();
    // From focus, as content moving under the pointer can hover another control.
    await page.mouse.move(0, 0);
    await page.keyboard.press("Alt+F10");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    const bold = formatBar(page).getByRole("button", { name: "Bold" });
    await expect(bold).toBeFocused();
    const tooltip = canvas(page).getByRole("tooltip");
    await expect(tooltip).toBeVisible();
    const before = await boxOf(bold);

    // The Rows drawer switches from docked to floating, and the email and its tools move.
    await page.setViewportSize({ height: 720, width: 1200 });
    await expect(canvas(page).getByTestId("rows-dock")).toHaveAttribute(
      "data-floating"
    );
    await expect
      .poll(async () => {
        const box = await boxOf(bold);
        return box.x;
      })
      .not.toBe(before.x);

    await expect
      .poll(async () => {
        const [tip, button] = [await boxOf(tooltip), await boxOf(bold)];
        return Math.abs(tip.x + tip.width / 2 - (button.x + button.width / 2));
      })
      .toBeLessThan(2);
  });

  test("in the last of four Columns at the email's end, the Merge Tag picker goes above its line, and every tag takes the pointer", async ({
    page,
  }) => {
    await openEmail(page, [[[..."ABCDEFGHI"]], FOUR_COLUMNS]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).mergeTags = [
        { label: "First name", name: "first_name" },
        { label: "Last name", name: "last_name" },
        { label: "Company", name: "company" },
      ];
    });
    await textOf(page, "Z").click();
    await moveCursorToLineEnd(page);
    await page.keyboard.type("{{");
    const picker = canvas(page).getByRole("listbox", { name: "Merge Tags" });
    await expect(picker.getByRole("option")).toHaveCount(3);
    await settle(page);

    // No room below the email, so above the line, clear of it.
    const [list, line] = [
      await boxOf(picker),
      await boxOf(textOf(page, "Z{{").locator("p")),
    ];
    expect(list.y + list.height).toBeLessThanOrEqual(line.y);
    const missed = await picker.evaluate((element) => {
      const root = element.getRootNode() as ShadowRoot;
      return [...element.querySelectorAll("[role=option]")]
        .filter((option) => {
          const { bottom, left, right, top } = option.getBoundingClientRect();
          const [x, y] = [(left + right) / 2, (top + bottom) / 2];
          // The middle of each edge, as a rounded corner isn't pressable.
          const points = [
            [left + 2, y],
            [right - 2, y],
            [x, top + 2],
            [x, bottom - 2],
          ] as const;
          return !points.every(([px, py]) =>
            option.contains(root.elementFromPoint(px, py))
          );
        })
        .map((option) => option.textContent?.trim());
    });
    expect(missed).toEqual([]);
  });

  test("margin actions hide while the link field is open so they don't cover it", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 400, width: 720 });
    await openEmail(page, [FOUR_COLUMNS]);
    await editorOf(page, 680);
    await settle(page);
    await textOf(page, "W").click();
    await expect(canvas(page).getByTestId("margin-actions")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(linkUrlField(page)).toBeFocused();
    await expect(canvas(page).getByTestId("margin-actions")).toBeHidden();

    expect(await unpressable(page)).toEqual([]);
  });
});

test.describe("the narrow-desktop Inspector pill", () => {
  test("sits at the top right of the canvas when the editor is too narrow to dock the Inspector", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openBlocks(page, ["text"]);
    await editorOf(page, 800);
    const pill = canvas(page).getByTestId("inspector-fab");
    await expect(pill).toBeVisible();

    const box = await boxOf(pill);
    const area = await boxOf(canvas(page).getByTestId("workspace"));
    // In the top-right corner of the workspace.
    expect(area.x + area.width - (box.x + box.width)).toBeGreaterThanOrEqual(0);
    expect(area.x + area.width - (box.x + box.width)).toBeLessThan(40);
    expect(box.y - area.y).toBeGreaterThanOrEqual(0);
    expect(box.y - area.y).toBeLessThan(80);
  });

  test("stays in view at the top of a long email", async ({ page }) => {
    await page.setViewportSize({ height: 500, width: 900 });
    await openEmail(page, [
      [["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]],
    ]);
    await editorOf(page, 800);
    const pill = canvas(page).getByTestId("inspector-fab");
    await expect(pill).toBeVisible();

    await textOf(page, "J").scrollIntoViewIfNeeded();
    await expect(pill).toBeInViewport();
    const box = await boxOf(pill);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(500);
  });

  test("stays above the email when the page scrolls it underneath", async ({
    page,
  }) => {
    await openBlocks(page, [
      "text",
      "spacer",
      "text",
      "spacer",
      "text",
      "spacer",
      "text",
      "spacer",
      "text",
      "spacer",
    ]);
    // Narrow enough that the email reaches under the Inspector pill.
    await page.setViewportSize({ height: 400, width: 720 });
    await editorOf(page, 680);
    await blockGroup(page, "Text").first().focus();
    await expect(canvas(page).getByTestId("inspector-fab")).toBeVisible();
    await settle(page);

    const onTop = await canvas(page).evaluate((host) => {
      const root = host.shadowRoot as ShadowRoot;
      const pill = root.querySelector(
        '[data-testid="inspector-fab"]'
      ) as Element;
      const email = root.querySelector('[data-testid="email"]') as Element;
      // Put the email's top at the window's top, so the email reaches under the pill.
      window.scrollBy(0, email.getBoundingClientRect().y);
      const { height, width, x, y } = pill.getBoundingClientRect();
      const under = email.getBoundingClientRect();
      const overlapLeft = Math.max(x, under.left);
      const overlapRight = Math.min(x + width, under.right);
      const overlapTop = Math.max(y, under.top);
      const overlapBottom = Math.min(y + height, under.bottom);
      const [px, py] = [
        (overlapLeft + overlapRight) / 2,
        (overlapTop + overlapBottom) / 2,
      ];
      const hit = root.elementFromPoint(px, py);
      return {
        emailUnder:
          overlapRight > overlapLeft &&
          overlapBottom > overlapTop &&
          under.left <= px &&
          px <= under.right &&
          under.top <= py &&
          py <= under.bottom,
        pill: pill.contains(hit),
      };
    });

    expect(onTop).toEqual({ emailUnder: true, pill: true });
  });
});

test.describe("a Block's link shortcut", () => {
  test.use({ viewport: TALL_VIEWPORT });

  test("Control or Command+K on a Block opens the link field in its text", async ({
    page,
  }) => {
    await openBlocks(page, ["text"]);
    await blockGroup(page, "Text").focus();

    await page.keyboard.press("ControlOrMeta+k");

    await expect(linkUrlField(page)).toBeFocused();
  });
});

test.describe("a click on the workspace, outside the email", () => {
  test("clears the selection, and undo still works from the keyboard", async ({
    page,
  }) => {
    await openBlocks(page, ["text", "button"]);
    await textBlock(page).click();
    await page.keyboard.type("!");
    await expect(selectionBar(page)).toHaveAccessibleName("Text settings");

    await selectNothing(page);

    await expect(canvas(page).locator('[aria-current="true"]')).toHaveCount(0);
    await expect(morePanel(page)).toHaveAccessibleName("Email settings");
    await expect(canvas(page).getByTestId("workspace")).toBeFocused();
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Words");
  });

  test("leaves the selection after a drag that ends there", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openEmail(page, [[["A", "B"]]]);
    await blockGroup(page, "Text").first().focus();
    const area = await boxOf(canvas(page).getByTestId("workspace"));

    await drag(page, selectedBlock(page).getByTestId("drag-handle"), {
      x: area.x + area.width - 10,
      y: area.y + 80,
    });

    await expect(
      canvas(page).getByTestId("email").locator('[aria-current="true"]')
    ).toHaveCount(1);
    await expect(blockWith(page, "A")).toHaveAttribute("aria-current", "true");
  });
});
