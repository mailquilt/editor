import type { BlockProps } from "@mailquilt/core/internal";
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import {
  addBlock,
  announcement,
  blockGroup,
  blockProps,
  blocks,
  boxOf,
  canvas,
  change,
  emailWith,
  inboxEmail,
  openBlank,
  openCheck,
  openMore,
  selectionBar,
  setValue,
  test,
  violations,
} from "./helpers.js";

const SHOP = { label: "Shop", url: "https://northbound.co/shop" } as const;
const JOURNAL = {
  label: "Journal",
  url: "https://northbound.co/journal",
} as const;

/** An email of one Menu Block with these props. */
const openMenu = async (page: Page, props: BlockProps["menu"]) => {
  const email = emailWith([[[]]]);
  email.rows[0]?.columns[0]?.blocks.push({
    id: "menu-1",
    props,
    type: "menu",
  });
  await openBlank(page);
  await setValue(page, email);
};

const menu = (page: Page) => blockGroup(page, "Menu");

/** A field of a link in the Links popover, by its accessible name. */
const linkField = (page: Page, name: string) =>
  canvas(page).getByRole("textbox", { exact: true, name });

/** A button on a link's toolbar, or the popover's Add link. */
const button = (page: Page, name: string) =>
  canvas(page).getByRole("button", { exact: true, name });

/** Selects the Menu, showing its inline Links in the Inspector. */
const openLinks = async (page: Page) => {
  await menu(page).click();
  await openMore(page);
};

test("a new Menu says what goes in it, and the bar's Add link adds a link whose label takes focus", async ({
  page,
}) => {
  await page.goto("/");
  await addBlock(page, "Menu");
  await expect(menu(page)).toContainText("Add the links this menu shows");
  expect(await violations(page)).toStrictEqual([]);

  await selectionBar(page)
    .getByRole("button", { exact: true, name: "Add link" })
    .click();

  const all = await blocks(page);
  expect(all.find(({ type }) => type === "menu")?.props).toStrictEqual({
    links: [{}],
  });
  await expect(linkField(page, "Link 1 Label")).toBeFocused();
  await expect(announcement(page)).toHaveText("Link 1 added, position 1 of 1.");
  // Until it has a label and a URL, it shows its name, faded.
  await expect(menu(page).getByText("Link 1")).toHaveCSS("opacity", "0.35");
});

/** Where each link starts and ends, from the start of what holds it, in px. */
const edges = async (links: Locator, holder: Locator) => {
  const { x: start } = await boxOf(holder);
  const items = await links.all();
  const boxes = await Promise.all(items.map(boxOf));
  return boxes.map(({ width, x }) => [
    Math.round(x - start),
    Math.round(x + width - start),
  ]);
};

test("the space between links is set in the Selection bar, and the links and gap sit where the export puts them", async ({
  page,
}) => {
  await page.setViewportSize({ height: 800, width: 1340 });
  await openMenu(page, { align: "right", links: [SHOP, JOURNAL] });
  await menu(page).click();

  await change(
    selectionBar(page).getByRole("spinbutton", {
      name: "Space between links",
    }),
    "40"
  );
  expect(await blockProps(page)).toMatchObject({ gap: 40 });

  const drawn = await edges(menu(page).getByTestId("menu-link"), menu(page));

  await openCheck(page);
  const exported = inboxEmail(page).getByRole("link");
  await expect(exported).toHaveCount(2);

  // The Row's own table, the outermost around the links.
  expect(
    await edges(
      exported,
      exported.first().locator("xpath=ancestor::table[last()]")
    )
  ).toStrictEqual(drawn);
});

test.describe("the links in the Links popover", () => {
  test("a link's label and URL are typed in, and a refused URL shows its message and stays with its link as it moves", async ({
    page,
  }) => {
    await openMenu(page, { links: [SHOP, {}] });
    await openLinks(page);

    await change(linkField(page, "Link 2 Label"), "Journal");
    const url = linkField(page, "Journal Link");
    await change(url, "northbound journal");
    await expect(url).toHaveAccessibleDescription(/isn't a web address/u);

    await button(page, "Move Journal up").click();

    expect(await blockProps(page)).toStrictEqual({
      links: [{ label: "Journal" }, SHOP],
    });
    // The first link's field now, as an item's key is its position.
    await expect(linkField(page, "Journal Link")).toHaveValue(
      "northbound journal"
    );
    await expect(linkField(page, "Journal Link")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await expect(linkField(page, "Shop Link")).toHaveAttribute(
      "aria-invalid",
      "false"
    );
    expect(await violations(page)).toStrictEqual([]);
  });
});
