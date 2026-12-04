import type { BlocksDocument } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import {
  blockProps,
  boxOf,
  canvas,
  change,
  contrast,
  currentValue,
  emailWith,
  EXPORT_VIEWPORT,
  openExport,
  openStyle,
  pickStyleColor,
  setting,
  setValue,
  styleSetting,
  stylePanel,
  TALL_VIEWPORT,
  test,
  undo,
  undoByKey,
  viewButton,
  violations,
} from "./helpers.js";

const paragraph = (text: string, marks?: unknown[]) => ({
  content: [{ content: [{ marks, text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

/**
 * Every kind of Block Email style reaches: a Heading, Text with a link and a
 * Button, in a Row of the email's color, and Text in a Row of its own color.
 */
const styledEmail = (): BlocksDocument =>
  ({
    kind: "blocks",
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "heading",
                props: { content: paragraph("Spring"), level: 2 },
                type: "heading",
              },
              {
                id: "text",
                props: {
                  content: paragraph("Read on", [
                    { attrs: { href: "https://shop.example" }, type: "link" },
                  ]),
                },
                type: "text",
              },
              {
                id: "button",
                props: { href: "https://shop.example", label: "Shop" },
                type: "button",
              },
            ],
            id: "column-a",
            props: {},
            width: 100,
          },
        ],
        id: "row-a",
        props: {},
      },
      {
        columns: [
          {
            blocks: [
              { id: "own", props: { content: paragraph("Own") }, type: "text" },
            ],
            id: "column-b",
            props: {},
            width: 100,
          },
        ],
        id: "row-b",
        props: { backgroundColor: "#00ff00" },
      },
    ],
    settings: {
      backgroundColor: "#eeeeee",
      fontFamily: "Arial, Helvetica, sans-serif",
      style: {
        buttonBackgroundColor: "#112233",
        buttonBorderRadius: 12,
        emailBackgroundColor: "#fbf7f1",
        heading2FontSize: 30,
        headingFontFamily: "Georgia, serif",
        linkColor: "#b5652b",
        textColor: "#2b1d14",
        textFontSize: 18,
      },
      width: 600,
    },
    version: 4,
  }) as BlocksDocument;

const read = (locator: Locator, names: readonly string[]) =>
  locator.evaluate(
    (element, properties) =>
      Object.fromEntries(
        properties.map((name) => [
          name,
          getComputedStyle(element).getPropertyValue(name),
        ])
      ),
    names
  );

/** What Email style changes, read from what's drawn. */
const lookOf = async (root: Locator | Page) => {
  // Where the Row's color shows: around its Blocks, inside its padding.
  const behind = (text: string) =>
    root.getByText(text, { exact: true }).evaluate((element) => {
      let at: Element | null = element;
      while (at) {
        const { backgroundColor } = getComputedStyle(at);
        if (backgroundColor !== "rgba(0, 0, 0, 0)") {
          return backgroundColor;
        }
        at = at.parentElement;
      }
      return "";
    });
  return {
    button: await read(root.getByText("Shop", { exact: true }), [
      "background-color",
      "border-top-left-radius",
      "font-size",
    ]),
    heading: await read(root.getByText("Spring", { exact: true }), [
      "color",
      "font-family",
      "font-size",
    ]),
    link: await read(root.getByRole("link", { name: "Read on" }), ["color"]),
    ownRow: await behind("Own"),
    row: await behind("Spring"),
    text: await read(root.getByText("Read on", { exact: true }).locator(".."), [
      "color",
      "font-size",
    ]),
  };
};

test("the Canvas draws each Email style field as the export does", async ({
  page,
}) => {
  await page.goto("/");
  await setValue(page, styledEmail());
  await expect(canvas(page).getByText("Spring")).toBeVisible();

  const onCanvas = await lookOf(canvas(page).getByTestId("email"));
  const { opened } = await openExport(page, EXPORT_VIEWPORT);
  const exported = await lookOf(opened);
  await opened.close();

  expect(onCanvas).toEqual(exported);
  // So the export did take each field.
  expect(exported).toEqual({
    button: {
      "background-color": "rgb(17, 34, 51)",
      "border-top-left-radius": "12px",
      "font-size": "18px",
    },
    heading: {
      color: "rgb(43, 29, 20)",
      "font-family": "Georgia, serif",
      "font-size": "30px",
    },
    link: { color: "rgb(181, 101, 43)" },
    ownRow: "rgb(0, 255, 0)",
    row: "rgb(251, 247, 241)",
    text: { color: "rgb(43, 29, 20)", "font-size": "18px" },
  });
});

/** The email's Email style, as saved. */
const styleOf = async (page: Page) => {
  const { settings } = await currentValue(page);
  return settings.style;
};

/** The Text color in the Email style, as saved. */
const textColorOf = async (page: Page) => {
  const style = await styleOf(page);
  return style?.textColor;
};

/** An email of a Heading 1 at 36px of its own, a Heading 1 and a Button. */
const emailWithOwnHeading = (): BlocksDocument =>
  ({
    ...emailWith([]),
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "own",
                props: { content: paragraph("Own"), fontSize: 36, level: 1 },
                type: "heading",
              },
              {
                id: "shared",
                props: { content: paragraph("Shared"), level: 1 },
                type: "heading",
              },
              { id: "button", props: { label: "Shop" }, type: "button" },
            ],
            id: "column",
            props: {},
            width: 100,
          },
        ],
        id: "row",
        props: {},
      },
    ],
  }) as BlocksDocument;

const openStyled = async (page: Page, email = emailWithOwnHeading()) => {
  await page.goto("/");
  await setValue(page, email);
  expect(await currentValue(page)).toStrictEqual(email);
  return await openStyle(page);
};

const fontSizeOf = (page: Page, text: string) =>
  canvas(page)
    .getByTestId("email")
    .getByText(text, { exact: true })
    .evaluate((element) => getComputedStyle(element).fontSize);

const buttonFace = (page: Page) =>
  canvas(page).getByTestId("email").getByText("Shop", { exact: true });

test.describe("the Style Mode", () => {
  test("sets a color and clears it back to the built-in look, each as one undo step, with the Canvas following", async ({
    page,
  }) => {
    await openStyled(page);

    await pickStyleColor(page, "Buttons", "#112233");

    expect(await styleOf(page)).toStrictEqual({
      buttonBackgroundColor: "#112233",
    });
    await expect(buttonFace(page)).toHaveCSS(
      "background-color",
      "rgb(17, 34, 51)"
    );
    // Escape put focus back on the setting, which now says its value.
    await expect(styleSetting(page, "Buttons")).toBeFocused();
    await expect(styleSetting(page, "Buttons")).toHaveAccessibleName(
      "Buttons #112233"
    );

    await styleSetting(page, "Buttons").click();
    await stylePanel(page)
      .getByRole("button", { name: "Use the default (#2563EB)" })
      .click();

    expect(await styleOf(page)).toBeUndefined();
    await expect(buttonFace(page)).toHaveCSS(
      "background-color",
      "rgb(37, 99, 235)"
    );
    await expect(styleSetting(page, "Buttons")).toHaveAccessibleName(
      "Buttons Default #2563EB"
    );
    await undo(page);
    expect(await styleOf(page)).toStrictEqual({
      buttonBackgroundColor: "#112233",
    });
    await undo(page);
    expect(await styleOf(page)).toBeUndefined();
  });

  test("a color dragged across the shade is one undo step, and the arrow keys change it", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openStyled(page);
    await styleSetting(page, "Text").click();
    const shade = stylePanel(page).getByRole("slider", { name: "Text shade" });
    const box = await boxOf(shade);

    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 5,
    });
    await page.mouse.up();

    const dragged = await textColorOf(page);
    expect(dragged).toMatch(/^#[\da-f]{6}$/u);
    await expect(shade).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowUp");
    expect(await textColorOf(page)).not.toBe(dragged);
    // The keys after the drag are a step of their own.
    await stylePanel(page).getByLabel("Hex").focus();
    await undoByKey(page);
    expect(await textColorOf(page)).toBe(dragged);
    await undoByKey(page);
    expect(await styleOf(page)).toBeUndefined();
  });

  test("the arrow keys along the hue are one undo step", async ({ page }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openStyled(page);
    await styleSetting(page, "Text").click();
    const hex = stylePanel(page).getByLabel("Hex");
    await change(hex, "#3366cc");

    await stylePanel(page).getByLabel("Hue").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await textColorOf(page)).not.toBe("#3366cc");
    await hex.focus();
    await undoByKey(page);

    expect(await textColorOf(page)).toBe("#3366cc");
  });

  test("refuses a color it can't take, and says why", async ({ page }) => {
    await openStyled(page);
    await styleSetting(page, "Buttons").click();
    const hex = stylePanel(page).getByLabel("Hex");

    await change(hex, "rgba(0, 0, 0, 0.5)");

    await expect(stylePanel(page).getByRole("alert")).toHaveText(
      "Use a solid color such as #ff0000, or rgb(255, 0, 0)."
    );
    await expect(hex).toHaveAttribute("aria-invalid", "true");
    expect(await styleOf(page)).toBeUndefined();
  });

  test("sets a size and clears it, and a Block's own size stays", async ({
    page,
  }) => {
    await openStyled(page);

    await styleSetting(page, "Heading 1").click();
    const size = stylePanel(page).getByLabel("Heading 1 size (px)");
    await expect(size).toBeFocused();
    await change(size, "40");

    expect(await styleOf(page)).toStrictEqual({ heading1FontSize: 40 });
    expect(await fontSizeOf(page, "Shared")).toBe("40px");
    expect(await fontSizeOf(page, "Own")).toBe("36px");

    await stylePanel(page)
      .getByRole("button", { name: "Use the default (32px)" })
      .click();
    expect(await styleOf(page)).toBeUndefined();
    expect(await fontSizeOf(page, "Shared")).toBe("32px");
    await expect(styleSetting(page, "Heading 1")).toBeFocused();
  });

  test("typing a hex color or size and clicking Undo commits the value before undoing", async ({
    page,
  }) => {
    await openStyled(page);

    await styleSetting(page, "Text").click();
    const hex = stylePanel(page).getByLabel("Hex");
    await change(hex, "#112233");
    await hex.fill("#445566");
    await undo(page);
    expect(await textColorOf(page)).toBe("#112233");

    await styleSetting(page, "Heading 1").click();
    const size = stylePanel(page).getByLabel("Heading 1 size (px)");
    await change(size, "36");
    await size.fill("44");
    await undo(page);
    expect(await fontSizeOf(page, "Shared")).toBe("36px");
  });

  test("picks a font from the keyboard, and the Headings' default is the body font", async ({
    page,
  }) => {
    await openStyled(page);
    await styleSetting(page, "Headings").focus();
    await page.keyboard.press("Enter");
    const search = stylePanel(page).getByRole("combobox", {
      name: "Search fonts",
    });
    await expect(search).toBeFocused();

    await search.fill("geo");
    await page.keyboard.press("Enter");

    expect(await styleOf(page)).toStrictEqual({
      headingFontFamily: "Georgia, 'Times New Roman', serif",
    });
    await expect(styleSetting(page, "Headings")).toBeFocused();
    await expect(
      canvas(page).getByTestId("email").getByText("Shared", { exact: true })
    ).toHaveCSS("font-family", /^Georgia/u);

    await page.keyboard.press("Enter");
    await stylePanel(page)
      .getByRole("option", { name: /^Same as body/u })
      .click();
    expect(await styleOf(page)).toBeUndefined();
    await expect(
      canvas(page).getByTestId("email").getByText("Shared", { exact: true })
    ).toHaveCSS("font-family", /^Arial/u);
  });

  test("opens with a field's text selected to type over, and Tab past a popover's ends goes on to the settings around it", async ({
    page,
  }) => {
    await openStyled(page);
    await styleSetting(page, "Text").focus();
    await page.keyboard.press("Enter");
    await page.keyboard.type("#112233");
    await page.keyboard.press("Enter");
    expect(await styleOf(page)).toStrictEqual({ textColor: "#112233" });

    // The Hex field, its swatches, then "Use the default", the last.
    await stylePanel(page)
      .getByRole("button", { name: "Use the default (#000000)" })
      .focus();
    await page.keyboard.press("Tab");
    await expect(stylePanel(page).getByRole("dialog")).toHaveCount(0);
    await expect(styleSetting(page, "Buttons")).toBeFocused();

    await page.keyboard.press("Enter");
    await stylePanel(page)
      .getByRole("slider", { name: "Buttons shade" })
      .focus();
    await page.keyboard.press("Shift+Tab");
    await expect(stylePanel(page).getByRole("dialog")).toHaveCount(0);
    await expect(styleSetting(page, "Buttons")).toBeFocused();
  });

  test("offers a saved font that isn't on the list, and closes a list with Escape", async ({
    page,
  }) => {
    const value = emailWithOwnHeading();
    value.settings.fontFamily = "Papyrus, fantasy";
    await openStyled(page, value);
    await expect(styleSetting(page, "Body")).toHaveAccessibleName(
      "Body Papyrus"
    );

    await styleSetting(page, "Body").click();
    await expect(
      stylePanel(page).getByRole("option", { selected: true })
    ).toHaveAccessibleName("Papyrus");
    await page.keyboard.press("Escape");

    await expect(stylePanel(page).getByRole("listbox")).toHaveCount(0);
    await expect(styleSetting(page, "Body")).toBeFocused();
  });

  test("sets Button corners, and clears them", async ({ page }) => {
    await openStyled(page);

    await stylePanel(page).getByRole("radio", { name: "Rounded" }).check();

    expect(await styleOf(page)).toStrictEqual({ buttonBorderRadius: 8 });
    await expect(buttonFace(page)).toHaveCSS("border-top-left-radius", "8px");
    await stylePanel(page)
      .getByRole("button", { name: "Use the default (3px)" })
      .click();
    expect(await styleOf(page)).toBeUndefined();
    await expect(buttonFace(page)).toHaveCSS("border-top-left-radius", "3px");
  });

  test("a Button's own corners stay as Button corners change, and it says so", async ({
    page,
  }) => {
    const email = emailWithOwnHeading();
    email.rows[0]?.columns[0]?.blocks.splice(
      0,
      2,
      {
        id: "own",
        props: { borderRadius: 12, label: "Own" },
        type: "button",
      },
      {
        id: "other",
        props: { label: "Other" },
        type: "button",
      }
    );
    await openStyled(page, email);

    await stylePanel(page).getByRole("radio", { name: "Rounded" }).check();
    const ownText = canvas(page)
      .getByTestId("email")
      .getByText("Own", { exact: true });
    await expect(ownText).toHaveCSS("border-top-left-radius", "12px");
    await expect(
      canvas(page).getByTestId("email").getByText("Other", { exact: true })
    ).toHaveCSS("border-top-left-radius", "8px");

    await ownText.evaluate((element) => {
      element.scrollIntoView({ block: "center" });
    });
    const own = await boxOf(ownText);
    await page.mouse.click(own.x + 5, own.y + 5);
    await expect(
      stylePanel(page).getByText("This Button has 12px corners")
    ).toBeVisible();
    await expect(
      stylePanel(page).getByText("Other Buttons have Rounded corners.")
    ).toBeVisible();
    await expect(
      stylePanel(page).getByRole("button", { name: "Give it Rounded corners" })
    ).toBeVisible();

    await stylePanel(page).getByRole("radiogroup").hover();
    await expect(canvas(page).getByTestId("style-tag")).toHaveText([
      "Keeps its own · 12px",
      "Button corners · Rounded",
    ]);

    // 12px isn't one of the three presets, so a 4th custom tile is shown,
    // checked, and focused.
    await stylePanel(page)
      .getByRole("button", { name: "Give every Button 12px corners" })
      .click();
    expect(await styleOf(page)).toStrictEqual({ buttonBorderRadius: 12 });
    expect(await blockProps(page)).not.toHaveProperty("borderRadius");
    await expect(buttonFace(page)).toHaveCSS("border-top-left-radius", "12px");
    await expect(stylePanel(page).getByRole("radio")).toHaveCount(4);
    const custom = stylePanel(page).getByRole("radio", { name: "12px" });
    await expect(custom).toBeChecked();
    await expect(custom).toBeFocused();
  });

  test("shows a saved custom Button corners tile checked, navigates with arrow keys, undoes back, and passes checks", async ({
    browserName,
    page,
  }) => {
    const email = emailWithOwnHeading();
    email.settings.style = { buttonBorderRadius: 12 };
    await openStyled(page, email);

    const radios = stylePanel(page).getByRole("radio");
    const custom = stylePanel(page).getByRole("radio", { name: "12px" });
    await expect(radios).toHaveCount(4);
    await expect(custom).toBeChecked();
    await expect(buttonFace(page)).toHaveCSS("border-top-left-radius", "12px");

    // Host strings can format the pixel label.
    await canvas(page).evaluate((element) => {
      (element as { strings?: Record<string, string> }).strings = {
        "style.pixels": "{value} px",
      };
    });
    await expect(
      stylePanel(page).getByRole("radio", { name: "12 px" })
    ).toBeVisible();
    await canvas(page).evaluate((element) => {
      (element as { strings?: Record<string, string> }).strings = undefined;
    });

    // Passes WCAG 2.2 AA in light and dark themes, and stays visible in forced colors.
    for (const theme of ["light", "dark"]) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page)).toStrictEqual([]);
    }

    await custom.focus();
    await page.keyboard.press("ArrowLeft");
    const pill = stylePanel(page).getByRole("radio", { name: "Pill" });
    await expect(pill).toBeChecked();
    await expect(pill).toBeFocused();
    await expect(radios).toHaveCount(3);
    expect(await styleOf(page)).toStrictEqual({ buttonBorderRadius: 100 });

    await undo(page);
    await expect(radios).toHaveCount(4);
    await expect(custom).toBeChecked();
    expect(await styleOf(page)).toStrictEqual({ buttonBorderRadius: 12 });

    const square = stylePanel(page).getByRole("radio", { name: "Square" });
    await custom.focus();
    await expect(custom).toBeFocused();
    if (browserName === "webkit") {
      // Safari/WebKit clamps arrow-key navigation at the ends of a native radio group,
      // so ArrowRight from the 4th tile stays on it; check Square with Space (one undo step from 12px).
      await page.keyboard.press("ArrowRight");
      await expect(custom).toBeChecked();
      await square.focus();
      await page.keyboard.press(" ");
    } else {
      // ArrowRight wraps from the custom 4th radio back to Square.
      await page.keyboard.press("ArrowRight");
    }
    await expect(square).toBeChecked();
    await expect(square).toBeFocused();
    await expect(radios).toHaveCount(3);

    await undo(page);
    await expect(radios).toHaveCount(4);
    await stylePanel(page)
      .getByRole("button", { name: "Use the default (3px)" })
      .click();
    await expect(radios).toHaveCount(3);
    await expect(
      stylePanel(page).getByRole("radio", { checked: true })
    ).toHaveCount(0);
    await expect(square).toBeFocused();
    expect(await styleOf(page)).toBeUndefined();

    // Forced colors keeps the custom checked radio visible.
    await undo(page);
    await page.emulateMedia({ forcedColors: "active" });
    await expect(custom).toBeChecked();
    const forced = await custom.evaluate((input) => {
      const tile = input.nextElementSibling as Element;
      const preview = tile.querySelector("i") as Element;
      const {
        backgroundColor: tileBg,
        borderTopStyle,
        borderTopWidth,
      } = getComputedStyle(tile);
      const { backgroundColor: previewBg, forcedColorAdjust } =
        getComputedStyle(preview);
      return {
        borderTopStyle,
        borderWidth: Number(borderTopWidth.replace("px", "")),
        forcedColorAdjust,
        previewBg,
        tileBg,
      };
    });
    expect(forced.borderTopStyle).not.toBe("none");
    expect(forced.borderWidth).toBeGreaterThanOrEqual(2);
    expect(contrast(forced.previewBg, forced.tileBg)).toBeGreaterThanOrEqual(3);
    if (browserName !== "webkit") {
      expect(forced.forcedColorAdjust).toBe("none");
    }
  });

  test("in Edit, a Block's settings show the Email style's value where it sets none, as the Canvas draws it", async ({
    page,
  }) => {
    await openStyled(page);
    await styleSetting(page, "Heading 1").click();
    await change(stylePanel(page).getByLabel("Heading 1 size (px)"), "40");
    await pickStyleColor(page, "Text", "#112233");

    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();
    await canvas(page)
      .getByTestId("email")
      .getByText("Shared", { exact: true })
      .click();

    await expect(await setting(page, "Font size (px)")).toHaveValue("40");
    await expect(await setting(page, "Color")).toHaveValue("#112233");
  });

  test("marks on the Canvas what a hovered setting changes, and what keeps its own", async ({
    page,
  }) => {
    await openStyled(page);

    await styleSetting(page, "Heading 1").hover();

    const tags = canvas(page).getByTestId("style-tag");
    await expect(tags).toHaveText(["Keeps its own · 36px", "Heading 1 · 32px"]);
    await page.mouse.move(0, 0);
    await expect(tags).toHaveCount(0);
  });

  test("shows the email only to look at: a press selects a Block, which says what it keeps as its own", async ({
    page,
  }) => {
    await openStyled(page);

    // The email takes no presses, so this one is the workspace's, as a
    // person's is.
    const own = await boxOf(
      canvas(page).getByTestId("email").getByText("Own", { exact: true })
    );
    await page.mouse.click(own.x + 5, own.y + 5);
    await page.keyboard.type("typed");

    // Only to look at, the email isn't offered to assistive technology, so
    // what's selected is found by how it's marked.
    await expect(
      canvas(page).getByTestId("email").locator('[aria-current="true"]')
    ).toContainText("Own");
    await expect(
      canvas(page).getByTestId("email").getByText("Own", { exact: true })
    ).toBeVisible();
    expect(await blockProps(page)).toMatchObject({
      content: paragraph("Own"),
    });
    await expect(
      stylePanel(page).getByText("This Heading is 36px")
    ).toBeVisible();
    await expect(
      stylePanel(page).getByText("Every other Heading 1 is 32px.")
    ).toBeVisible();

    await stylePanel(page)
      .getByRole("button", { name: "Make every Heading 1 36px" })
      .click();
    expect(await styleOf(page)).toStrictEqual({ heading1FontSize: 36 });
    expect(await blockProps(page)).not.toHaveProperty("fontSize");
    await expect(styleSetting(page, "Heading 1")).toBeFocused();

    // Both changes are one step.
    await undo(page);
    expect(await styleOf(page)).toBeUndefined();
    expect(await blockProps(page)).toHaveProperty("fontSize", 36);

    await canvas(page)
      .getByTestId("workspace")
      .click({ position: { x: 5, y: 5 } });
    await expect(
      stylePanel(page).getByText("This Heading is 36px")
    ).toHaveCount(0);
  });

  test("docks beside the email where both fit, and floats over the Canvas where they don't", async ({
    page,
  }) => {
    await openStyled(page);
    const email = canvas(page).getByTestId("email");
    const docked = await boxOf(stylePanel(page));
    const shown = await boxOf(email);
    expect(shown.x + shown.width).toBeLessThanOrEqual(docked.x);

    await page.setViewportSize({ height: 800, width: 960 });
    await expect
      .poll(async () => {
        const panel = await stylePanel(page).boundingBox();
        const shownEmail = await email.boundingBox();
        const workspace = await canvas(page)
          .getByTestId("workspace")
          .boundingBox();
        return Boolean(
          panel &&
          shownEmail &&
          workspace &&
          panel.x < shownEmail.x + shownEmail.width &&
          panel.x + panel.width <= workspace.x + workspace.width
        );
      })
      .toBe(true);
    // The email keeps its width, rather than squeezed beside the panel.
    await expect(email).toHaveCSS("width", "600px");
  });

  test("meets WCAG 2.2 AA with each kind of popover open, in both themes", async ({
    page,
  }) => {
    await openStyled(page);
    for (const theme of ["light", "dark"]) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      for (const name of ["Buttons", "Heading 1", "Headings"]) {
        await styleSetting(page, name).click();
        expect(await violations(page)).toStrictEqual([]);
        await page.keyboard.press("Escape");
      }
    }
  });

  test("moving keyboard focus with Tab overrides a hovered Style setting tag", async ({
    page,
  }) => {
    const base = emailWithOwnHeading();
    const [firstRow] = base.rows;
    const [firstColumn] = firstRow?.columns ?? [];
    await openStyled(page, {
      ...base,
      rows:
        firstRow && firstColumn
          ? [
              {
                ...firstRow,
                columns: [
                  {
                    ...firstColumn,
                    blocks: [
                      ...firstColumn.blocks,
                      {
                        id: "h2",
                        props: { content: paragraph("Sub"), level: 2 },
                        type: "heading",
                      },
                    ],
                  },
                ],
              },
            ]
          : base.rows,
    } as BlocksDocument);

    await styleSetting(page, "Heading 1").hover();
    await expect(canvas(page).getByTestId("style-tag")).toHaveText([
      "Keeps its own · 36px",
      "Heading 1 · 32px",
    ]);

    await styleSetting(page, "Heading 1").focus();
    await page.keyboard.press("Tab");

    await expect(styleSetting(page, "Heading 2")).toBeFocused();
    await expect(canvas(page).getByTestId("style-tag")).toHaveText([
      "Heading 2 · 24px",
    ]);
  });

  test("in forced colors, checked Button corners and active Font options stay visible", async ({
    browserName,
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openStyled(page);

    const rounded = stylePanel(page).getByRole("radio", { name: "Rounded" });
    await rounded.check();
    const cornerStyles = await rounded.evaluate((input) => {
      const tile = input.nextElementSibling as Element;
      const preview = tile.querySelector("i") as Element;
      const {
        backgroundColor: tileBg,
        borderTopStyle,
        borderTopWidth,
      } = getComputedStyle(tile);
      const { backgroundColor: previewBg, forcedColorAdjust } =
        getComputedStyle(preview);
      return {
        borderTopStyle,
        borderWidth: Number(borderTopWidth.replace("px", "")),
        forcedColorAdjust,
        previewBg,
        tileBg,
      };
    });
    expect(cornerStyles.borderTopStyle).not.toBe("none");
    expect(cornerStyles.borderWidth).toBeGreaterThanOrEqual(2);
    expect(
      contrast(cornerStyles.previewBg, cornerStyles.tileBg)
    ).toBeGreaterThanOrEqual(3);
    if (browserName !== "webkit") {
      expect(cornerStyles.forcedColorAdjust).toBe("none");
    }

    await styleSetting(page, "Headings").focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    const activeOption = stylePanel(page)
      .getByRole("option")
      .and(stylePanel(page).locator("[data-active]"));
    const optionStyles = await activeOption.evaluate((option) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(option);
      return {
        outlineStyle,
        outlineWidth: Number(outlineWidth.replace("px", "")),
      };
    });
    expect(optionStyles.outlineStyle).not.toBe("none");
    expect(optionStyles.outlineWidth).toBeGreaterThanOrEqual(2);
  });

  test("In this email swatches gather Column/Box/border colors, keep RGBA alpha, and skip non-solid colors for Buttons", async ({
    page,
  }) => {
    const doc: BlocksDocument = {
      ...emailWith([]),
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "t1",
                  props: {
                    borderColor: "#7c2d12",
                    borderStyle: "solid",
                    borderWidth: 1,
                    boxBackgroundColor: "#fef3c7",
                    color: "rgba(37, 99, 235, 0.5)",
                    content: paragraph("Semi"),
                  },
                  type: "text",
                },
                { id: "b1", props: { label: "Act" }, type: "button" },
              ],
              id: "c1",
              props: { backgroundColor: "#e0f2fe" },
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
    } as BlocksDocument;
    await openStyled(page, doc);

    await styleSetting(page, "Text").click();
    const textSwatches = stylePanel(page).getByRole("group", {
      name: "In this email",
    });
    await expect(
      textSwatches.getByRole("button", { name: "#E0F2FE" })
    ).toBeVisible();
    await expect(
      textSwatches.getByRole("button", { name: "#FEF3C7" })
    ).toBeVisible();
    await expect(
      textSwatches.getByRole("button", { name: "#7C2D12" })
    ).toBeVisible();
    const rgbaSwatch = textSwatches.getByRole("button", {
      name: "rgba(37, 99, 235, 0.5)",
    });
    await expect(rgbaSwatch).toBeVisible();

    await rgbaSwatch.click();
    expect(await textColorOf(page)).toBe("rgba(37, 99, 235, 0.5)");
    await expect(styleSetting(page, "Text")).toContainText(
      "rgba(37, 99, 235, 0.5)"
    );

    await styleSetting(page, "Buttons").click();
    const buttonSwatches = stylePanel(page).getByRole("group", {
      name: "In this email",
    });
    await expect(
      buttonSwatches.getByRole("button", { name: "#E0F2FE" })
    ).toBeVisible();
    await expect(
      buttonSwatches.getByRole("button", { name: "rgba(37, 99, 235, 0.5)" })
    ).toHaveCount(0);
  });

  test("right-clicking the shade slider does not change the email color", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openStyled(page);
    await styleSetting(page, "Text").click();
    const before = await textColorOf(page);

    const shade = stylePanel(page).getByRole("slider", { name: "Text shade" });
    await shade.click({ button: "right", position: { x: 20, y: 20 } });

    expect(await textColorOf(page)).toBe(before);
  });

  test("persists a refused Style value cleanly in light and dark themes, restores on reopen, and clears on Escape", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openStyled(page);

    await styleSetting(page, "Heading 1").click();
    await stylePanel(page).getByLabel("Heading 1 size (px)").fill("300");
    await page.keyboard.press("Tab");

    await expect(stylePanel(page).getByRole("alert")).toHaveText(
      "Use a whole number from 1 to 200."
    );
    for (const theme of ["light", "dark"]) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page)).toStrictEqual([]);
    }

    await styleSetting(page, "Heading 1").click();
    await expect(
      stylePanel(page).getByLabel("Heading 1 size (px)")
    ).toHaveValue("300");
    await expect(stylePanel(page).getByRole("alert")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(stylePanel(page).getByRole("alert")).toHaveCount(0);

    await styleSetting(page, "Text").click();
    await stylePanel(page).getByLabel("Hex").fill("#12");
    await styleSetting(page, "Buttons").click();
    await expect(stylePanel(page).getByRole("alert")).toHaveText(
      "Use a color such as #ff0000, rgb(255, 0, 0) or rgba(255, 0, 0, 0.5)."
    );
    await styleSetting(page, "Text").click();
    await page.keyboard.press("Escape");
    await expect(stylePanel(page).getByRole("alert")).toHaveCount(0);
  });

  test("keeps a Style popover open when committing removes the callout and shrinks the panel body", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 640, width: 1280 });
    const base = emailWithOwnHeading();
    const [firstRow] = base.rows;
    const [firstColumn] = firstRow?.columns ?? [];
    const doc = {
      ...base,
      rows: [
        {
          ...firstRow,
          columns: [
            {
              ...firstColumn,
              blocks: [
                {
                  id: "ownColor",
                  props: {
                    color: "#b5652b",
                    content: paragraph("Own color"),
                    fontSize: 36,
                    level: 1,
                  },
                  type: "heading",
                },
                ...(firstColumn?.blocks.slice(1) ?? []),
              ],
            },
          ],
        },
      ],
    } as BlocksDocument;
    await openStyled(page, doc);

    const ownColorBox = await boxOf(
      canvas(page).getByTestId("email").getByText("Own color", { exact: true })
    );
    await page.mouse.click(ownColorBox.x + 5, ownColorBox.y + 5);
    await expect(
      stylePanel(page).getByText("This Heading's text is #B5652B")
    ).toBeVisible();

    await styleSetting(page, "Text").evaluate((el) => {
      let at = el.parentElement;
      while (at && at.scrollHeight <= at.clientHeight) {
        at = at.parentElement;
      }
      if (at) {
        at.scrollTop = at.scrollHeight;
      }
    });

    await styleSetting(page, "Text").click();
    const hex = stylePanel(page).getByLabel("Hex");
    await hex.fill("#b5652b");
    await hex.press("Enter");

    await expect(
      stylePanel(page).getByText("This Heading's text is #B5652B")
    ).toHaveCount(0);
    await expect(
      stylePanel(page).getByRole("dialog", { name: "Text" })
    ).toBeVisible();
  });

  test("places Style popovers accurately when the host scales the editor", async ({
    page,
  }) => {
    await page.setViewportSize(TALL_VIEWPORT);
    await openStyled(page);
    await canvas(page).evaluate((el) => {
      el.style.transform = "scale(0.5)";
      el.style.transformOrigin = "top left";
    });

    await styleSetting(page, "Heading 1").click();
    const anchorBox = await boxOf(styleSetting(page, "Heading 1"));
    const popoverBox = await boxOf(
      stylePanel(page).getByRole("dialog", { name: "Heading 1 size" })
    );
    expect(
      Math.abs(popoverBox.y - (anchorBox.y + anchorBox.height))
    ).toBeLessThan(8);
  });

  test("offers Style callouts for Video links, mixed-link Headings, and Button Phone sizes", async ({
    page,
  }) => {
    const doc: BlocksDocument = {
      ...emailWith([]),
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "videoOwn",
                  props: {
                    color: "#9a4a1c",
                    label: "Watch the film",
                    url: "https://video.example",
                  },
                  type: "video",
                },
                {
                  id: "mixedHeading",
                  props: {
                    color: "#2b1d14",
                    content: {
                      content: [
                        {
                          content: [
                            { text: "See ", type: "text" },
                            {
                              marks: [
                                {
                                  attrs: { href: "https://shop.example" },
                                  type: "link",
                                },
                              ],
                              text: "Details",
                              type: "text",
                            },
                          ],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                    level: 2,
                  },
                  type: "heading",
                },
                {
                  id: "buttonPhone",
                  props: { label: "Tap", phone: { fontSize: 18 } },
                  type: "button",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
      settings: {
        ...emailWith([]).settings,
        style: { linkColor: "#b5652b", textColor: "#2b1d14" },
      },
    } as BlocksDocument;
    await openStyled(page, doc);

    const videoBox = await boxOf(
      canvas(page).getByTestId("email").getByText("Watch the film")
    );
    await page.mouse.click(videoBox.x + 5, videoBox.y + 5);
    await expect(
      stylePanel(page).getByText("This Video's link is #9A4A1C")
    ).toBeVisible();
    await expect(
      stylePanel(page).getByRole("button", { name: "Make it #B5652B" })
    ).toBeVisible();

    const headingBox = await boxOf(
      canvas(page).getByTestId("email").getByText("Details")
    );
    await page.mouse.click(headingBox.x + 5, headingBox.y + 5);
    await expect(
      stylePanel(page).getByText("This Heading's links are #2B1D14")
    ).toBeVisible();

    await viewButton(page, "Phone").click();
    const tapBox = await boxOf(
      canvas(page).getByTestId("email").getByText("Tap")
    );
    await page.mouse.click(tapBox.x + 5, tapBox.y + 5);
    await expect(
      stylePanel(page).getByText("This Button's text is 18px")
    ).toBeVisible();
    await stylePanel(page)
      .getByRole("button", { name: "Make it 16px" })
      .click();
    const saved = await currentValue(page);
    expect(saved.rows[0]?.columns[0]?.blocks[2]?.props).not.toHaveProperty(
      "phone"
    );
  });

  test("keeps a Heading's Phone size when removing it would show the desktop one", async ({
    page,
  }) => {
    const doc: BlocksDocument = {
      ...emailWith([]),
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "headingPhone",
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Big", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                    fontSize: 24,
                    level: 1,
                    phone: { fontSize: 18 },
                  },
                  type: "heading",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
      settings: {
        ...emailWith([]).settings,
        style: { heading1FontSize: 16 },
      },
    } as BlocksDocument;
    await openStyled(page, doc);

    await viewButton(page, "Phone").click();
    const bigBox = await boxOf(
      canvas(page).getByTestId("email").getByText("Big")
    );
    await page.mouse.click(bigBox.x + 5, bigBox.y + 5);
    await expect(
      stylePanel(page).getByText("This Heading is 18px")
    ).toBeVisible();

    await stylePanel(page)
      .getByRole("button", { name: "Make it 16px" })
      .click();

    const saved = await currentValue(page);
    expect(saved.rows[0]?.columns[0]?.blocks[0]?.props).toMatchObject({
      fontSize: 24,
      phone: { fontSize: 16 },
    });
  });

  test("dragging the Hue slider on an achromatic color updates the shade hue and preserves it when picking a shade", async ({
    page,
  }) => {
    await openStyled(page, emailWith([[["Hello"]]]));
    await styleSetting(page, "Page").click();

    const popover = canvas(page).locator('[data-place="stylePopover"]');
    const shade = popover.locator('[data-place="colorArea"]');
    const hue = popover.getByRole("slider", { name: "Hue" });

    await hue.evaluate((element) => {
      const input = element as HTMLInputElement;
      input.value = "200";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(shade).toHaveCSS("--_mq-hue", "200");

    const box = await boxOf(shade);
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.2);

    const saved = await currentValue(page);
    const hex = saved.settings.backgroundColor;
    const red = Number.parseInt(hex.slice(1, 3), 16);
    const blue = Number.parseInt(hex.slice(5, 7), 16);
    expect(blue).toBeGreaterThan(red + 40);

    // Nudging saturation at 0 brightness (#000000) updates the shade slider immediately.
    const hexInput = popover.getByRole("textbox", { name: "Hex" });
    await hexInput.fill("#000000");
    await hexInput.press("Enter");
    await shade.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(shade).toHaveAttribute("aria-valuenow", "10");
  });

  test("pre-mounts the font search empty status region before filtering", async ({
    page,
  }) => {
    await openStyled(page, emailWith([[["Hello"]]]));
    await styleSetting(page, "Body").click();

    const popover = canvas(page).locator('[data-place="stylePopover"]');
    const status = popover.getByRole("status");
    await expect(status).toHaveCount(1);
    await expect(status).toHaveText("");

    await popover
      .getByRole("combobox", { name: "Search fonts" })
      .fill("NoFontXYZ");
    await expect(status).toHaveText("No font called “NoFontXYZ”");
  });

  test("resets open Color and Size popover drafts and refusals on Undo", async ({
    page,
  }) => {
    await openStyled(page, emailWith([[["Hello"]]]));
    await styleSetting(page, "Page").click();

    const popover = canvas(page).locator('[data-place="stylePopover"]');
    const hex = popover.getByRole("textbox", { name: "Hex" });
    await hex.fill("#112233");
    await hex.press("Enter");
    const afterSet = await currentValue(page);
    expect(afterSet.settings.backgroundColor).toBe("#112233");

    await hex.fill("not-a-color");
    await hex.press("Enter");
    await expect(hex).toHaveAttribute("aria-invalid", "true");

    await page.keyboard.press("ControlOrMeta+z");
    await expect(hex).toHaveValue("#FFFFFF");
    await expect(hex).toHaveAttribute("aria-invalid", "false");

    await styleSetting(page, "Body text").click();
    const size = popover.getByRole("spinbutton", { name: /Body text/u });
    await size.fill("20");
    await size.press("Enter");
    await size.fill("999");
    await size.press("Enter");
    await expect(size).toHaveAttribute("aria-invalid", "true");

    await page.keyboard.press("ControlOrMeta+z");
    await expect(size).toHaveValue("");
    await expect(size).toHaveAttribute("aria-invalid", "false");
  });

  test("closes an open desktop Style popover when clicking a keepsFocus top-bar control", async ({
    page,
  }) => {
    await openStyled(page, emailWith([[["Hello"]]]));
    const popover = canvas(page).locator('[data-place="stylePopover"]');

    await styleSetting(page, "Page").click();
    await expect(popover).toBeVisible();
    await popover.locator('[data-place="colorArea"]').focus();

    await viewButton(page, "Phone").click();
    await expect(popover).toBeHidden();

    // Font popover with focus in fontSearch also closes on keepsFocus top-bar click.
    await styleSetting(page, "Body").click();
    await expect(popover).toBeVisible();
    await viewButton(page, "Desktop").click();
    await expect(popover).toBeHidden();

    // Clicking the anchor setting button toggles closed rather than closing and reopening.
    await styleSetting(page, "Page").click();
    await expect(popover).toBeVisible();
    await styleSetting(page, "Page").click();
    await expect(popover).toBeHidden();
  });

  test("places the reach label on the first visible affected Block when earlier items are hidden on the active device", async ({
    page,
  }) => {
    const doc: BlocksDocument = {
      ...emailWith([]),
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "hiddenOnPhone",
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Desktop only", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                  },
                  type: "text",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: { showOn: "desktop" },
        },
        {
          columns: [
            {
              blocks: [
                {
                  id: "visibleOnPhone",
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Visible on both", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                  },
                  type: "text",
                },
              ],
              id: "c2",
              props: {},
              width: 100,
            },
          ],
          id: "r2",
          props: {},
        },
      ],
    } as BlocksDocument;

    await openStyled(page, doc);
    await viewButton(page, "Phone").click();
    await styleSetting(page, "Text").hover();

    const visibleBlock = canvas(page).locator(
      '[data-block-id="visibleOnPhone"]'
    );
    await expect(visibleBlock).toContainText("Text · #000000");
  });

  test("preserves every step of rapid arrow keys in the shade slider before Lit re-renders", async ({
    page,
  }) => {
    const doc = emailWith([[["Hello"]]]);
    doc.settings.backgroundColor = "#804040";
    await openStyled(page, doc);
    await styleSetting(page, "Page").click();

    const shade = canvas(page).locator('[data-place="colorArea"]');
    await shade.focus();
    await shade.evaluate((element) => {
      for (let i = 0; i < 2; i += 1) {
        element.dispatchEvent(
          new KeyboardEvent("keydown", {
            bubbles: true,
            cancelable: true,
            composed: true,
            key: "ArrowRight",
            shiftKey: true,
          })
        );
      }
    });

    await expect(shade).toHaveAttribute("aria-valuenow", "70");
  });

  test("hides the In this email swatch group when no solid swatches exist for Button background", async ({
    page,
  }) => {
    const doc: BlocksDocument = {
      ...emailWith([[["Hello"]]]),
      settings: {
        ...emailWith([]).settings,
        backgroundColor: "rgba(255, 255, 255, 0.5)",
      },
    };
    await openStyled(page, doc);
    await styleSetting(page, "Buttons").click();

    const popover = canvas(page).locator('[data-place="stylePopover"]');
    await expect(popover.getByText("In this email")).toHaveCount(0);
    await expect(popover.getByRole("group")).toHaveCount(0);
  });

  test("handles malformed numeric input in a Size popover without persisting a blank refusal", async ({
    page,
  }) => {
    await openStyled(page, emailWith([[["Hello"]]]));
    await styleSetting(page, "Body text").click();

    const popover = canvas(page).locator('[data-place="stylePopover"]');
    const size = popover.getByRole("spinbutton", { name: /Body text/u });
    await size.fill("20");
    await size.press("Enter");
    await size.selectText();
    await page.keyboard.type("1e");
    await size.press("Enter");
    await expect(size).toHaveAttribute("aria-invalid", "true");

    // Close via outside click and reopen: no stuck empty aria-invalid input.
    await viewButton(page, "Desktop").click();
    await expect(popover).toBeHidden();
    await styleSetting(page, "Body text").click();
    await expect(size).toHaveAttribute("aria-invalid", "false");
    await expect(size).toHaveValue("20");
  });

  test("clears a persisted Style refusal when a Block callout shares its value", async ({
    page,
  }) => {
    const doc = emailWith([[["Hello"]]]);
    const block = doc.rows[0]?.columns[0]?.blocks[0];
    if (block) {
      Object.assign(block.props, { color: "#112233" });
    }
    await openStyled(page, doc);

    // Create a persisted refusal on Text color.
    await styleSetting(page, "Text").click();
    const popover = canvas(page).locator('[data-place="stylePopover"]');
    const hex = popover.getByRole("textbox", { name: "Hex" });
    await hex.fill("not-a-color");
    await hex.press("Enter");
    await viewButton(page, "Desktop").click();
    await expect(styleSetting(page, "Text")).toHaveAccessibleDescription(
      /hex|color/iu
    );

    // Click the Block callout's share button.
    const box = await boxOf(
      canvas(page).getByTestId("email").getByText("Hello")
    );
    await page.mouse.click(box.x + 5, box.y + 5);
    await stylePanel(page)
      .getByRole("button", { name: "Make all text #112233" })
      .click();

    await expect(styleSetting(page, "Text")).not.toHaveAccessibleDescription(
      /./u
    );
    await styleSetting(page, "Text").click();
    await expect(hex).toHaveValue("#112233");
    await expect(hex).toHaveAttribute("aria-invalid", "false");
  });

  test("commits a typed Hex value and closes an open desktop Style popover when clicking outside the editor", async ({
    page,
  }) => {
    await openStyled(page, emailWith([[["Hello"]]]));
    await page.evaluate(() => {
      const area = document.createElement("div");
      area.id = "host-outside-style";
      area.textContent = "Outside the editor";
      area.addEventListener("mousedown", (event) => {
        event.preventDefault();
      });
      document.body.prepend(area);
    });

    await styleSetting(page, "Page").click();
    const popover = canvas(page).locator('[data-place="stylePopover"]');
    const hex = popover.getByRole("textbox", { name: "Hex" });
    await hex.fill("#123456");

    await page.locator("#host-outside-style").click();
    await expect(popover).toBeHidden();
    const saved = await currentValue(page);
    expect(saved.settings.backgroundColor).toBe("#123456");
    await expect(styleSetting(page, "Page")).toContainText("#123456");
  });
});
