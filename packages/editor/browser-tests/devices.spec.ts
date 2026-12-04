import { expect } from "@playwright/test";
import type { Browser, Locator, Page } from "@playwright/test";

import type { MailQuilt } from "../src/index.js";
import { PHONE_WIDTH } from "../src/top-bar.js";
import {
  addBlock,
  announcement,
  barButton,
  blockGroup,
  blockProps,
  blockTypes,
  blockWith,
  bottomOf,
  boxOf,
  canvas,
  change,
  currentValue,
  drag,
  emailWith,
  exportHtml,
  field,
  handleOf,
  hoverRow,
  letGo,
  linkUrlField,
  moveTo,
  openEmail,
  openMore,
  openPopover,
  pickUp,
  rowFrame,
  rowTag,
  selectNothing,
  selectionBar,
  selectRow,
  serveImages,
  settle,
  setValue,
  structure,
  TALL_VIEWPORT,
  test,
  textOf,
  topOf,
  viewButton,
  violations,
  watchPrevented,
} from "./helpers.js";

// Showing a Block or Row on one device, and Phone values: what the Phone view
// shows and changes, and that the Canvas draws what the export shows at each
// width.

const firstRowProps = async (page: Page) => {
  const { rows } = await currentValue(page);
  return rows[0]?.props;
};

const effectiveOpacity = (locator: Locator) =>
  locator.evaluate((element) => {
    let opacity = 1;
    let at: Element | null = element;
    while (
      at &&
      (!(at instanceof HTMLElement) || at.dataset.place !== "email")
    ) {
      opacity *= Number(getComputedStyle(at).opacity);
      at = at.parentElement;
    }
    return Number(opacity.toFixed(2));
  });

const fontSizeOf = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).fontSize);

/**
 * Reads the export in a page `width` px wide, as an email client that keeps the
 * email's styles draws it. The page closes even when the read fails.
 */
const readExport = async <Read>(
  browser: Browser,
  html: string,
  width: number,
  read: (page: Page) => Promise<Read>
) => {
  const page = await browser.newPage({ viewport: { height: 800, width } });
  try {
    await page.setContent(html);
    return await read(page);
  } finally {
    await page.close();
  }
};

/** A Text Block's font size in the export, at this width. */
const exportedFontSize = (
  browser: Browser,
  html: string,
  width: number,
  text: string
) =>
  readExport(browser, html, width, (page) =>
    fontSizeOf(page.locator("p", { hasText: text }))
  );

/** Whether the export shows `text` at this width. */
const exportShows = (
  browser: Browser,
  html: string,
  width: number,
  text: string
) =>
  readExport(browser, html, width, (page) =>
    page.locator("p", { hasText: text }).isVisible()
  );

test.describe("Phone values", () => {
  test("a font size changed in the Phone view is a Phone value, marked, and drawn as the export draws it at both widths", async ({
    browser,
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await textOf(page, "Hello").click();
    await viewButton(page, "Phone").click();
    const size = field(page, "Font size (px)");

    await change(size, "28");

    const props = await blockProps(page);
    expect(props).toMatchObject({ phone: { fontSize: 28 } });
    expect(props).not.toHaveProperty("fontSize");
    await expect(size).toHaveAccessibleDescription(
      "28px on phones, 16px on desktop."
    );
    await expect(
      selectionBar(page).getByText("Font size on phones")
    ).toBeVisible();
    await expect(
      selectionBar(page).getByRole("button", {
        name: "Use the desktop value (16px)",
      })
    ).toBeVisible();
    const html = await exportHtml(page);
    expect(await fontSizeOf(textOf(page, "Hello"))).toBe("28px");
    expect(await exportedFontSize(browser, html, PHONE_WIDTH, "Hello")).toBe(
      "28px"
    );

    await viewButton(page, "Desktop").click();
    await expect(size).toHaveValue("16");
    expect(await fontSizeOf(textOf(page, "Hello"))).toBe("16px");
    expect(await exportedFontSize(browser, html, 600, "Hello")).toBe("16px");
  });

  test("the card under a marked field goes back to the desktop value, from the keyboard", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await textOf(page, "Hello").click();
    await viewButton(page, "Phone").click();
    const size = field(page, "Font size (px)");
    await change(size, "28");
    await size.focus();
    const back = selectionBar(page).getByRole("button", {
      name: "Use the desktop value (16px)",
    });
    await expect(back).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);

    await page.keyboard.press("ArrowRight");
    await expect(back).toBeFocused();
    await page.keyboard.press("Enter");

    expect(await blockProps(page)).not.toHaveProperty("phone");
    await expect(size).toHaveValue("16");
  });

  test("a Row's padding in the Phone view is a Phone value, cleared by its ✕", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await selectRow(page, 1);
    await viewButton(page, "Phone").click();
    const dialog = await openPopover(page, /^Padding/u);

    await change(dialog.getByLabel("Every side (px)", { exact: true }), "8");

    expect(await firstRowProps(page)).toStrictEqual({
      phone: {
        paddingBottom: 8,
        paddingLeft: 8,
        paddingRight: 8,
        paddingTop: 8,
      },
    });
    await expect(canvas(page).getByTestId("row")).toHaveCSS(
      "padding-left",
      "8px"
    );
    await dialog
      .getByRole("button", { name: "Use the desktop value (0px)" })
      .click();
    expect(await firstRowProps(page)).toStrictEqual({});
  });
});

test.describe("Phone values in a popover", () => {
  test("a Row's padding stays a field for each side while only some sides have a Phone value", async ({
    page,
  }) => {
    const email = emailWith([[["Hello"]]]);
    await page.goto("/");
    await setValue(page, {
      ...email,
      rows: email.rows.map((row) => ({
        ...row,
        props: {
          paddingBottom: 16,
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 8,
          phone: { paddingBottom: 8, paddingLeft: 8, paddingRight: 8 },
        },
      })),
    });
    await selectRow(page, 1);
    await viewButton(page, "Phone").click();

    const dialog = await openPopover(page, /^Padding/u);

    await expect(
      dialog.getByRole("switch", { name: "Same on every side" })
    ).not.toBeChecked();
    await expect(
      dialog.getByRole("button", { name: "Use the desktop value (16px)" })
    ).toHaveCount(3);
  });

  test("an Image's Phone width says that without it, the Image fills its Column", async ({
    context,
    page,
  }) => {
    await serveImages(context);
    const email = emailWith([[[]]]);
    await page.goto("/");
    await setValue(page, {
      ...email,
      rows: email.rows.map((row) => ({
        ...row,
        columns: row.columns.map((column) => ({
          ...column,
          blocks: [
            {
              id: "image",
              props: {
                alt: "Beans",
                phone: { width: 120 },
                src: "https://cdn.example/beans.png",
              },
              type: "image",
            },
          ],
        })),
      })),
    });
    await canvas(page)
      .getByRole("group", { name: /^Image Block/u })
      .click();
    await viewButton(page, "Phone").click();

    const dialog = await openPopover(page, /^Width/u);

    await expect(
      dialog.getByRole("button", {
        name: "Use the desktop value (filling the Column)",
      })
    ).toBeVisible();
  });
});

test.describe("showing on a device", () => {
  test("a Block for phones only is a strip on the desktop, whole in the Phone view, and left out of the desktop export", async ({
    browser,
    page,
  }) => {
    await openEmail(page, [[["Shown"], ["Phones"]]]);
    await textOf(page, "Phones").click();
    const more = await openMore(page);

    await more
      .getByRole("group", { name: "Show on" })
      .getByRole("button", { name: "Phones only" })
      .click();

    const strip = canvas(page).getByTestId("away-strip");
    await expect(strip).toHaveText("Text · Phones only");
    await expect(selectionBar(page)).toHaveAccessibleDescription("Phones only");
    const html = await exportHtml(page);
    expect(await exportShows(browser, html, 600, "Phones")).toBe(false);
    expect(await exportShows(browser, html, PHONE_WIDTH, "Phones")).toBe(true);

    await viewButton(page, "Phone").click();
    await expect(strip).toHaveCount(0);
    await expect(textOf(page, "Phones")).toBeVisible();
  });

  test("a Row for desktop only is marked in the Rows list, and folds in the Phone view, where Columns stack", async ({
    page,
  }) => {
    const email = emailWith([[["Left"], ["Right"]], [["Desk"]]]);
    await page.goto("/");
    await setValue(page, {
      ...email,
      rows: email.rows.map((row, index) =>
        index === 1 ? { ...row, props: { showOn: "desktop" } } : row
      ),
    });
    await expect(
      canvas(page).getByRole("button", {
        name: "Row 2 of 2: Text. Desktop only",
      })
    ).toBeVisible();

    await viewButton(page, "Phone").click();

    await expect(canvas(page).getByTestId("away-strip")).toHaveText(
      "Row 2 · Desktop only"
    );
    const left = await boxOf(textOf(page, "Left"));
    const right = await boxOf(textOf(page, "Right"));
    expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
    expect(right.x).toBe(left.x);
    // Each as wide as the Row, as the export draws them on a phone.
    const widths = await canvas(page)
      .getByTestId("row")
      .first()
      .evaluate((row) =>
        [row, ...row.children].map((each) => each.getBoundingClientRect().width)
      );
    expect(new Set(widths).size).toBe(1);
    expect(await violations(page)).toStrictEqual([]);

    // A press on the strip selects its Row.
    await canvas(page).getByTestId("away-strip").click();
    await expect(selectionBar(page)).toHaveAccessibleName(/Row 2/u);
  });

  test("a selected Block in a Row that folds isn't the email's Tab stop, so Tab still reaches the Canvas", async ({
    page,
  }) => {
    const email = emailWith([[["Shown"]], [["Desk"]]]);
    await page.goto("/");
    await setValue(page, {
      ...email,
      rows: email.rows.map((row, index) =>
        index === 1 ? { ...row, props: { showOn: "desktop" } } : row
      ),
    });
    await textOf(page, "Desk").click();

    await viewButton(page, "Phone").click();

    await expect(blockWith(page, "Shown")).toHaveAttribute("tabindex", "0");
    await expect(
      canvas(page).getByTestId("email").locator('[tabindex="0"]')
    ).toHaveCount(1);
    await canvas(page)
      .getByTestId("rows-list")
      .locator('button:not([tabindex="-1"])')
      .last()
      .focus();
    await page.keyboard.press("Tab");
    await expect(blockWith(page, "Shown")).toBeFocused();
  });

  test("Escape from a Row whose first Block is hidden goes to the first Block drawn", async ({
    page,
  }) => {
    await openEmail(page, [[["Phones"], ["Shown"]]]);
    await textOf(page, "Phones").click();
    const more = await openMore(page);
    await more.getByRole("button", { name: "Phones only" }).click();
    await canvas(page).evaluate((element) => {
      (element as MailQuilt).notOnDevice = "hide";
    });
    await selectRow(page, 1);
    await selectionBar(page)
      .getByRole("button", { name: /^Row 1/u })
      .focus();

    await page.keyboard.press("Escape");

    await expect(blockWith(page, "Shown")).toBeFocused();
  });

  test("faded, it's drawn whole with a tag; hidden, it isn't drawn and the arrow keys pass it", async ({
    page,
  }) => {
    await openEmail(page, [[["One"], ["Two"], ["Three"]]]);
    await textOf(page, "Two").click();
    const more = await openMore(page);
    await more.getByRole("button", { name: "Phones only" }).click();

    await canvas(page).evaluate((element) => {
      (element as MailQuilt).notOnDevice = "fade";
    });
    await expect(textOf(page, "Two")).toBeVisible();
    await expect(canvas(page).getByTestId("away-tag")).toHaveText(
      "Phones only"
    );

    await canvas(page).evaluate((element) => {
      (element as MailQuilt).notOnDevice = "hide";
    });
    await expect(blockWith(page, "Two")).toHaveCount(0);
    await blockWith(page, "One").focus();
    await page.keyboard.press("ArrowDown");
    await expect(blockWith(page, "Three")).toBeFocused();
  });

  test("faded Blocks and Rows fade only content so nested toolbars stay opaque, and don't multiply opacities", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const email = emailWith([[["Phones"]], [[]]]);
    email.rows = email.rows.map((row) => ({
      ...row,
      props: { showOn: "phone" },
    }));
    const block = email.rows[0]?.columns[0]?.blocks[0];
    if (block) {
      block.props = { ...block.props, showOn: "phone" };
    }
    await page.goto("/");
    await canvas(page).evaluate((element) => {
      const editor = element as MailQuilt;
      editor.notOnDevice = "fade";
      editor.mergeTags = [{ name: "first_name" }];
    });
    await setValue(page, email);

    await textOf(page, "Phones").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" {{");

    await expect(
      canvas(page).getByRole("toolbar", { name: "Text formatting" })
    ).toBeVisible();
    expect(
      await effectiveOpacity(
        canvas(page).getByRole("toolbar", { name: "Text formatting" })
      )
    ).toBe(1);
    expect(
      await effectiveOpacity(
        canvas(page).getByRole("listbox", { name: "Merge Tags" })
      )
    ).toBe(1);
    expect(await effectiveOpacity(textOf(page, "Phones {{"))).toBe(0.38);

    await canvas(page).getByTestId("add-blocks").click();
    await expect(canvas(page).getByTestId("add-picker")).toBeVisible();
    expect(await effectiveOpacity(canvas(page).getByTestId("add-picker"))).toBe(
      1
    );
  });

  test("a folded Block with asymmetric padding keeps its inline strip margins", async ({
    page,
  }) => {
    const email = emailWith([[["Phones"]]]);
    const block = email.rows[0]?.columns[0]?.blocks[0];
    if (block) {
      block.props = { ...block.props, paddingTop: 4, showOn: "phone" };
    }
    await page.goto("/");
    await setValue(page, email);

    const strip = canvas(page).getByTestId("away-strip");
    await expect(strip).toHaveCSS("margin-left", "16px");
    await expect(strip).toHaveCSS("margin-right", "16px");
  });

  test("in hide mode, a Column with only hidden Blocks shows its placeholder, selects its empty Row on focus, and adds at index 0", async ({
    page,
  }) => {
    const email = emailWith([[["Phones"]]]);
    const block = email.rows[0]?.columns[0]?.blocks[0];
    if (block) {
      block.props = { ...block.props, showOn: "phone" };
    }
    await page.goto("/");
    await canvas(page).evaluate((element) => {
      (element as MailQuilt).notOnDevice = "hide";
    });
    await setValue(page, email);

    const placeholder = canvas(page).getByTestId("add-blocks");
    await expect(placeholder).toBeVisible();
    await placeholder.focus();
    await expect(selectionBar(page)).toHaveAccessibleName("Row 1 settings");

    await placeholder.click();
    const picker = canvas(page).getByTestId("add-picker");
    await expect(picker).toBeVisible();
    await picker
      .getByRole("button", { exact: true, name: "Add Spacer Block" })
      .click();

    expect(await blockTypes(page, 0, 0)).toStrictEqual(["spacer", "text"]);
  });

  test("in hide mode, dragging a visible Block past another moves past leading hidden Blocks", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    const email = emailWith([[["Hidden", "Visible1", "Visible2"]]]);
    const hidden = email.rows[0]?.columns[0]?.blocks[0];
    if (hidden) {
      hidden.props = { ...hidden.props, showOn: "phone" };
    }
    await page.goto("/");
    await canvas(page).evaluate((element) => {
      (element as MailQuilt).notOnDevice = "hide";
    });
    await setValue(page, email);

    await drag(
      page,
      handleOf(page, "Visible1"),
      await bottomOf(blockWith(page, "Visible2"))
    );

    expect(await structure(page)).toStrictEqual([
      [["Hidden", "Visible2", "Visible1"]],
    ]);
  });

  test("in hide mode, dropping a Block or Row in its own visible slot preserves intervening hidden order", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    const blockEmail = emailWith([[["A", "Hidden", "B"]]]);
    const hiddenBlock = blockEmail.rows[0]?.columns[0]?.blocks[1];
    if (hiddenBlock) {
      hiddenBlock.props = { ...hiddenBlock.props, showOn: "phone" };
    }
    await page.goto("/");
    await canvas(page).evaluate((element) => {
      (element as MailQuilt).notOnDevice = "hide";
    });
    await setValue(page, blockEmail);

    await drag(page, handleOf(page, "A"), await topOf(blockWith(page, "B")));
    expect(await structure(page)).toStrictEqual([[["A", "Hidden", "B"]]]);

    await drag(page, handleOf(page, "A"), await bottomOf(blockWith(page, "B")));
    expect(await structure(page)).toStrictEqual([[["Hidden", "B", "A"]]]);

    const rowEmail = emailWith([[["RowA"]], [["HiddenRow"]], [["RowB"]]]);
    const [, hiddenRow] = rowEmail.rows;
    if (hiddenRow) {
      hiddenRow.props = { ...hiddenRow.props, showOn: "phone" };
    }
    await setValue(page, rowEmail);

    await hoverRow(page, 1);
    await pickUp(page, rowTag(page, 1));
    await moveTo(page, await topOf(rowFrame(page, 2)));
    await letGo(page);
    expect(await structure(page)).toStrictEqual([
      [["RowA"]],
      [["HiddenRow"]],
      [["RowB"]],
    ]);

    await hoverRow(page, 1);
    await pickUp(page, rowTag(page, 1));
    await moveTo(page, await bottomOf(rowFrame(page, 2)));
    await letGo(page);
    expect(await structure(page)).toStrictEqual([
      [["HiddenRow"]],
      [["RowB"]],
      [["RowA"]],
    ]);
  });

  test("Enter and Ctrl/Cmd+K on a folded text Block or a Block in a folded Row never target detached ProseMirror text", async ({
    page,
  }) => {
    const email = emailWith([[["DeskBlock"]], [["RowDesk"]]]);
    const foldedBlock = email.rows[0]?.columns[0]?.blocks[0];
    if (foldedBlock) {
      foldedBlock.props = { ...foldedBlock.props, showOn: "desktop" };
    }
    const [, foldedRow] = email.rows;
    if (foldedRow) {
      foldedRow.props = { ...foldedRow.props, showOn: "desktop" };
    }
    await page.goto("/");
    await setValue(page, email);

    // Select the Block in Row 2 while still on Desktop so selection stays on it in Phone view.
    await textOf(page, "RowDesk").click();
    await viewButton(page, "Phone").click();

    await expect(selectionBar(page)).toHaveAccessibleName("Text settings");
    await expect(textOf(page, "RowDesk")).toHaveCount(0);
    await barButton(page, "More settings and actions").focus();
    const kFromFoldedRow = await watchPrevented(page, "k");
    await page.keyboard.press("ControlOrMeta+k");
    await expect.poll(kFromFoldedRow).toBe(false);
    await expect(linkUrlField(page)).toHaveCount(0);

    // Folded Block strip in a visible Row: Enter keeps focus on the strip and Ctrl/Cmd+K reaches the page.
    const stripBlock = blockGroup(page, "Text").first();
    await stripBlock.focus();
    await page.keyboard.press("Enter");
    await expect(stripBlock).toBeFocused();
    await expect(textOf(page, "DeskBlock")).toHaveCount(0);
    const kFromFoldedBlock = await watchPrevented(page, "k");
    await page.keyboard.press("ControlOrMeta+k");
    await expect.poll(kFromFoldedBlock).toBe(false);
    await expect(linkUrlField(page)).toHaveCount(0);
  });

  test("in Phone view with nothing selected, adding a Block goes to the last visible Row or a new Row, never inside an off-device Row", async ({
    page,
  }) => {
    for (const mode of ["fold", "hide"] as const) {
      const mixed = emailWith([[["Visible"]], [["DeskOnly"]]]);
      const [, deskRow] = mixed.rows;
      if (deskRow) {
        deskRow.props = { ...deskRow.props, showOn: "desktop" };
      }
      await page.goto("/");
      await canvas(page).evaluate((element, chosen) => {
        (element as MailQuilt).notOnDevice = chosen;
      }, mode);
      await setValue(page, mixed);
      await viewButton(page, "Phone").click();

      await selectNothing(page);
      await addBlock(page, "Button");

      const afterMixed = await currentValue(page);
      expect(
        afterMixed.rows.map((row) =>
          row.columns.map((column) => column.blocks.map(({ type }) => type))
        )
      ).toStrictEqual([[["text", "button"]], [["text"]]]);

      const allHidden = emailWith([[["DeskOnly"]]]);
      const [onlyRow] = allHidden.rows;
      if (onlyRow) {
        onlyRow.props = { ...onlyRow.props, showOn: "desktop" };
      }
      await settle(page);
      await setValue(page, allHidden);
      await selectNothing(page);
      await addBlock(page, "Button");

      const afterAllHidden = await currentValue(page);
      expect(
        afterAllHidden.rows.map((row) =>
          row.columns.map((column) => column.blocks.map(({ type }) => type))
        )
      ).toStrictEqual([[["text"]], [["button"]]]);
    }
  });

  test("in Phone view, Alt+Down/Up skips hidden Blocks and folded or hidden Rows, and stops at visible edges", async ({
    page,
  }) => {
    for (const mode of ["fold", "hide"] as const) {
      const email = emailWith([
        [["V1", "DeskInCol", "V2"]],
        [["DeskRow"]],
        [["V3"]],
      ]);
      const deskBlock = email.rows[0]?.columns[0]?.blocks[1];
      if (deskBlock) {
        deskBlock.props = { ...deskBlock.props, showOn: "desktop" };
      }
      const [, deskRow] = email.rows;
      if (deskRow) {
        deskRow.props = { ...deskRow.props, showOn: "desktop" };
      }
      await page.goto("/");
      await canvas(page).evaluate((element, chosen) => {
        (element as MailQuilt).notOnDevice = chosen;
      }, mode);
      await setValue(page, email);
      await viewButton(page, "Phone").click();

      await blockWith(page, "V1").focus();
      await page.keyboard.press("Alt+ArrowDown");
      if (mode === "fold") {
        // Move past the folded DeskInCol strip to the slot after it.
        await page.keyboard.press("Alt+ArrowDown");
      }
      expect(await structure(page)).toStrictEqual([
        [["DeskInCol", "V2", "V1"]],
        [["DeskRow"]],
        [["V3"]],
      ]);

      // Past end of Row 1 skips DeskRow into Row 3.
      await page.keyboard.press("Alt+ArrowDown");
      expect(await structure(page)).toStrictEqual([
        [["DeskInCol", "V2"]],
        [["DeskRow"]],
        [["V1", "V3"]],
      ]);

      // Up skips DeskRow back into Row 1.
      await page.keyboard.press("Alt+ArrowUp");
      expect(await structure(page)).toStrictEqual([
        [["DeskInCol", "V2", "V1"]],
        [["DeskRow"]],
        [["V3"]],
      ]);

      // Edge refusal: Solo in Row 1 followed by trailing DeskAfter stays put with no empty Row.
      const edgeEmail = emailWith([[["Solo"]], [["DeskAfter"]]]);
      const [, trailing] = edgeEmail.rows;
      if (trailing) {
        trailing.props = { ...trailing.props, showOn: "desktop" };
      }
      await settle(page);
      await setValue(page, edgeEmail);
      await selectNothing(page);
      await blockWith(page, "Solo").focus();
      await page.keyboard.press("Alt+ArrowDown");
      expect(await structure(page)).toStrictEqual([
        [["Solo"]],
        [["DeskAfter"]],
      ]);
      await expect(announcement(page)).toHaveText("The Block can't move down.");
    }
  });

  test("switching between Desktop and Phone clears refused settings drafts", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await blockGroup(page, "Text").focus();
    await viewButton(page, "Phone").click();

    const size = field(page, "Font size (px)");
    await size.fill("999");
    await size.press("Enter");
    await expect(size).toHaveAttribute("aria-invalid", "true");

    await viewButton(page, "Desktop").click();
    await expect(size).not.toHaveAttribute("aria-invalid", "true");
    await expect(size).toHaveValue("16");
  });
});
