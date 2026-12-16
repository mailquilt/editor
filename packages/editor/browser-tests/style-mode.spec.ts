import type { BlocksDocument } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import {
  boxOf,
  canvas,
  change,
  currentValue,
  emailWith,
  EXPORT_VIEWPORT,
  openExport,
  openStyle,
  pickStyleColor,
  setting,
  settle,
  setValue,
  stylePanel,
  styleSetting,
  test,
  undo,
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
    version: 7,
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

const rowBackgroundOf = (textInRow: Locator) =>
  textInRow.evaluate((node) => {
    let current: Element | null = node;
    while (current) {
      const bg = getComputedStyle(current).backgroundColor;
      if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
        return bg;
      }
      current = current.parentElement;
    }
    return "";
  });

const lookOf = async (root: Locator | Page) => {
  const heading = root.getByText("Spring", { exact: true });
  const link = root.getByText("Read on", { exact: true });
  const text = link.locator("xpath=ancestor::*[self::p or self::div][1]");
  const button = root.getByText("Shop", { exact: true });
  return {
    button: await read(button, [
      "background-color",
      "border-top-left-radius",
      "font-size",
    ]),
    heading: await read(heading, ["color", "font-family", "font-size"]),
    link: await read(link, ["color"]),
    ownRow: await rowBackgroundOf(root.getByText("Own", { exact: true })),
    row: await rowBackgroundOf(heading),
    text: await read(text, ["color", "font-size"]),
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

const styleOf = async (page: Page) => {
  const { settings } = await currentValue(page);
  return settings.style;
};

/** An email of a Heading 1 at 36px of its own, a shared Heading 1, and a Button. */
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

test.describe("unified Email Style in the Email Inspector", () => {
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

    await styleSetting(page, "Buttons").click();
    await canvas(page)
      .getByRole("button", { name: /^Use the default/u })
      .click();
    expect(await styleOf(page)).toBeUndefined();
    await expect(styleSetting(page, "Buttons")).toBeFocused();

    await undo(page);
    expect(await styleOf(page)).toStrictEqual({
      buttonBackgroundColor: "#112233",
    });
    await undo(page);
    expect(await styleOf(page)).toBeUndefined();
  });

  test("refuses an invalid Hex color and says why", async ({ page }) => {
    await openStyled(page);
    await styleSetting(page, "Buttons").click();
    const hex = canvas(page).getByLabel("Hex");
    await change(hex, "not-a-color");

    await expect(hex).toHaveAttribute("aria-invalid", "true");
    await expect(canvas(page).getByRole("alert")).toBeVisible();
    expect(await styleOf(page)).toBeUndefined();
    await page.keyboard.press("Escape");
    await expect(styleSetting(page, "Buttons")).toBeFocused();
  });

  test("sets an inline type size, clears it, and reverts invalid drafts on Escape while a Block's own size stays", async ({
    page,
  }) => {
    await openStyled(page);
    const h1 = stylePanel(page).getByLabel("Heading 1 (px)");

    await change(h1, "40");
    expect(await styleOf(page)).toStrictEqual({ heading1FontSize: 40 });
    expect(await fontSizeOf(page, "Shared")).toBe("40px");
    expect(await fontSizeOf(page, "Own")).toBe("36px");

    // Out-of-range size shows refusal alert and reverts on Escape.
    await change(h1, "999");
    await expect(h1).toHaveAttribute("aria-invalid", "true");
    await expect(stylePanel(page).getByRole("alert")).toBeVisible();
    await h1.press("Escape");
    await expect(h1).toHaveAttribute("aria-invalid", "false");
    await expect(h1).toHaveValue("40");

    // Clearing the field resets back to built-in default.
    await change(h1, "");
    expect(await styleOf(page)).toBeUndefined();
    expect(await fontSizeOf(page, "Shared")).toBe("32px");
  });

  test("picks a font from the keyboard, and the Headings' default is the body font", async ({
    page,
  }) => {
    await openStyled(page);
    await styleSetting(page, "Headings").focus();
    await page.keyboard.press("Enter");

    const search = canvas(page).getByRole("combobox", { name: "Search fonts" });
    await expect(search).toBeFocused();
    await search.fill("Geor");
    await page.keyboard.press("Enter");

    expect(await styleOf(page)).toStrictEqual({
      headingFontFamily: "Georgia, 'Times New Roman', serif",
    });
    await expect(styleSetting(page, "Headings")).toBeFocused();

    // Reset Headings back to Same as body.
    await page.keyboard.press("Enter");
    await canvas(page)
      .getByRole("option", { name: /^Same as body/u })
      .click();
    expect(await styleOf(page)).toBeUndefined();
  });

  test("pre-mounts the font search empty status region before filtering and closes with Escape", async ({
    page,
  }) => {
    await openStyled(page);
    await styleSetting(page, "Body").click();
    const search = canvas(page).getByRole("combobox", { name: "Search fonts" });
    const status = canvas(page).locator(
      '[data-place="stylePopover"] [role="status"]'
    );
    await expect(status).toHaveCount(1);
    await expect(status).toHaveText("");

    await search.fill("zzzz-no-font");
    await expect(status).toContainText("zzzz-no-font");

    await page.keyboard.press("Escape");
    await expect(search).toHaveCount(0);
    await expect(styleSetting(page, "Body")).toBeFocused();
  });

  test("sets Button corners, supports a saved custom corner tile, and clears back to default", async ({
    page,
  }) => {
    const email = emailWithOwnHeading();
    email.settings.style = { buttonBorderRadius: 12 };
    await openStyled(page, email);

    const custom = stylePanel(page).getByRole("radio", { name: "12px" });
    await expect(stylePanel(page).getByRole("radio")).toHaveCount(4);
    await expect(custom).toBeChecked();

    await stylePanel(page).getByRole("radio", { name: "Pill" }).check();
    expect(await styleOf(page)).toStrictEqual({ buttonBorderRadius: 100 });
    await expect(buttonFace(page)).toHaveCSS("border-top-left-radius", "100px");

    await stylePanel(page)
      .getByRole("button", { name: /^Use the default/u })
      .click();
    expect(await styleOf(page)).toBeUndefined();
    await expect(
      stylePanel(page).getByRole("radio", { name: "Square" })
    ).toBeFocused();
  });

  test("in Edit, a Block shows inherited Email style values while overridden Blocks keep their own", async ({
    page,
  }) => {
    await openStyled(page);
    await change(stylePanel(page).getByLabel("Heading 1 (px)"), "40");
    await pickStyleColor(page, "Text", "#112233");

    await canvas(page)
      .getByTestId("email")
      .getByText("Shared", { exact: true })
      .click();
    await expect(await setting(page, "Font size (px)")).toHaveValue("40");
    await expect(await setting(page, "Color")).toHaveValue("#112233");

    await canvas(page)
      .getByTestId("email")
      .getByText("Own", { exact: true })
      .click();
    await expect(await setting(page, "Font size (px)")).toHaveValue("36");
  });

  test("works on an empty email and respects hideEmailStyle when a host locks brand styling", async ({
    page,
  }) => {
    await page.goto("/");
    await setValue(page, emailWith([]));
    const panel = await openStyle(page);
    await expect(panel.getByRole("heading", { name: "Colors" })).toBeVisible();
    await expect(panel.getByLabel("Width (px)")).toBeVisible();

    await pickStyleColor(page, "Page", "#f4f0e8");
    const saved = await currentValue(page);
    expect(saved.settings.backgroundColor).toBe("#f4f0e8");

    // Host locks brand styling via hideEmailStyle: open style color picker closes and style sections hide.
    await styleSetting(page, "Page").click();
    await expect(canvas(page).getByLabel("Hex")).toBeVisible();
    await canvas(page).evaluate((el) => {
      (el as HTMLElement & { hideEmailStyle?: boolean }).hideEmailStyle = true;
    });
    await expect(canvas(page).getByLabel("Hex")).toHaveCount(0);
    await expect(panel.getByRole("heading", { name: "Colors" })).toHaveCount(0);
    await expect(panel.getByRole("heading", { name: "Text" })).toHaveCount(0);
    await expect(panel.getByRole("radio", { name: "Pill" })).toHaveCount(0);
    await expect(panel.getByLabel("Width (px)")).toBeVisible();
    await expect(canvas(page).getByTestId("style-direction")).toBeVisible();
  });

  test("desktop Font popover Tab/Shift+Tab stays inside the Inspector and size draft Undo keeps email history", async ({
    page,
  }) => {
    await openStyled(page);

    // Tab from desktop Font search closes popover and moves to the next Email style setting;
    // Shift+Tab returns focus to the trigger.
    await styleSetting(page, "Headings").click();
    await expect(canvas(page).getByLabel("Search fonts")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(canvas(page).getByRole("listbox")).toHaveCount(0);
    await expect(styleSetting(page, "Body")).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(canvas(page).getByLabel("Search fonts")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(canvas(page).getByRole("listbox")).toHaveCount(0);
    await expect(styleSetting(page, "Body")).toBeFocused();

    // Typing an unapplied draft in Heading 1 and pressing Mod+Z must NOT undo an earlier email edit.
    await pickStyleColor(page, "Page", "#f4f0e8");
    const h1 = stylePanel(page).getByLabel("Heading 1 (px)");
    await h1.click();
    await h1.fill("999");
    await page.keyboard.press("ControlOrMeta+z");
    const saved = await currentValue(page);
    expect(saved.settings.backgroundColor).toBe("#f4f0e8");
  });

  test("meets WCAG 2.2 AA in the unified Email Inspector and with color/font popovers open in both themes", async ({
    page,
  }) => {
    await openStyled(page);
    for (const theme of ["light", "dark"]) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page)).toStrictEqual([]);

      await styleSetting(page, "Buttons").click();
      expect(await violations(page)).toStrictEqual([]);
      await page.keyboard.press("Escape");

      await styleSetting(page, "Headings").click();
      expect(await violations(page)).toStrictEqual([]);
      await page.keyboard.press("Escape");
    }
  });

  test("in forced colors, checked Button corners and active Font options stay visible", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openStyled(page);
    const pill = stylePanel(page).getByRole("radio", { name: "Pill" });
    await pill.check();
    await expect(pill).toBeChecked();
    const cornerOutline = await pill
      .locator("xpath=ancestor::label[1]")
      .evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(cornerOutline).toBe("solid");

    await styleSetting(page, "Headings").click();
    const active = canvas(page).locator('[role="option"][data-active]');
    await expect(active).toBeVisible();
    const optionOutline = await active.evaluate(
      (el) => getComputedStyle(el).outlineStyle
    );
    expect(optionOutline).toBe("solid");
    await page.keyboard.press("Escape");
  });

  test("preserves malformed numeric input until Escape and disables controls in readOnly mode", async ({
    page,
  }) => {
    await openStyled(page);
    const h1 = stylePanel(page).getByLabel("Heading 1 (px)");
    await h1.click();
    await h1.pressSequentially("1e");
    await h1.press("Enter");
    await expect(h1).toHaveAttribute("aria-invalid", "true");
    await h1.press("Escape");
    await expect(h1).toHaveAttribute("aria-invalid", "false");

    await canvas(page).evaluate((el) => {
      (el as HTMLElement & { readOnly?: boolean }).readOnly = true;
    });
    await expect(styleSetting(page, "Page")).toBeDisabled();
    await expect(styleSetting(page, "Headings")).toBeDisabled();
    await expect(h1).toBeDisabled();
  });

  test("Email Inspector docks beside the email where both fit, and floats over the Canvas where they don't", async ({
    page,
  }) => {
    await openStyled(page);
    const email = canvas(page).getByTestId("email");
    const docked = await boxOf(stylePanel(page));
    const shown = await boxOf(email);
    expect(shown.x + shown.width).toBeLessThanOrEqual(docked.x);

    await page.setViewportSize({ height: 800, width: 960 });
    await expect(
      canvas(page).locator('[data-action="more"]').first()
    ).toBeVisible();
    await openStyle(page);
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
    await expect(email).toHaveCSS("width", "600px");
  });

  test("closes an open desktop Font popover when clicking outside the editor", async ({
    page,
  }) => {
    await openStyled(page);
    await styleSetting(page, "Headings").click();
    await expect(canvas(page).getByRole("listbox")).toBeVisible();

    await page.mouse.click(2, 2);
    await settle(page);
    await expect(canvas(page).getByRole("listbox")).toHaveCount(0);
  });
});
