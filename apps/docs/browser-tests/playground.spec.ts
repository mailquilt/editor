import type { MailquiltShell } from "@mailquilt/editor";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { boxOf } from "./helpers";

const PLAYGROUND = "/playground";

const textBlock = (page: Page) =>
  page.getByRole("textbox", { name: "Text Block" }).first();

test("runs on the Shell below the title with multi-row starter and web fonts", async ({
  page,
}) => {
  await page.goto(PLAYGROUND);
  await expect(textBlock(page)).toBeVisible();
  const shell = page.locator("mailquilt-shell");
  await expect(page.getByTestId("row")).toHaveCount(5);
  await expect(
    page.getByRole("group", { name: /^Text Block, Row/u }).first()
  ).toHaveAccessibleName(/^Text Block, Row 3,/u);
  const fontCount = await shell.evaluate(
    (element) => (element as MailquiltShell).fonts?.length ?? 0
  );
  expect(fontCount).toBeGreaterThan(0);
  await expect(
    shell.getByRole("button", { exact: true, name: "Export" })
  ).toBeVisible();
  // The note that held its place has gone.
  await expect(page.getByText("The Playground is loading.")).toBeHidden();

  const title = await boxOf(page.getByRole("heading", { level: 1 }));
  const box = await boxOf(shell);
  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error("No viewport");
  }

  expect(box.y).toBeGreaterThan(title.y + title.height);
  // So the whole editor fits the window once scrolled to.
  expect(box.height).toBeLessThanOrEqual(viewport.height);
});

test("follows the site's light and dark theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(PLAYGROUND);
  const shell = page.locator("mailquilt-shell");
  await expect(textBlock(page)).toBeVisible();
  await expect(shell).toHaveAttribute("theme", "light");

  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect(shell).toHaveAttribute("theme", "dark");

  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });
  await expect(shell).toHaveAttribute("theme", "light");
});

test("the Shell scrolls the rich starter email inside its viewport frame", async ({
  page,
}) => {
  await page.setViewportSize({ height: 480, width: 1280 });
  await page.goto(PLAYGROUND);
  await expect(textBlock(page)).toBeVisible();

  // What the Shell scrolls the editor in.
  const { clientHeight, scrollHeight } = await page
    .locator("mailquilt-shell")
    .locator("mailquilt-editor")
    .evaluate((editor) => ({
      clientHeight: editor.parentElement?.clientHeight,
      scrollHeight: editor.parentElement?.scrollHeight,
    }));

  // So an editor with nothing around it can't pass.
  expect(clientHeight).toBeGreaterThan(0);
  expect(scrollHeight).toBeGreaterThan(clientHeight ?? 0);
});

test("on a phone, the Shell fits the window too, with the Selection bar at its bottom", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 420 });
  await page.goto(PLAYGROUND);
  const shell = page.locator("mailquilt-shell");
  const bar = shell.getByTestId("selection-bar");
  await expect(bar).toContainText("Email");
  await expect(bar).toContainText("Edit");

  const shellBox = await boxOf(shell);
  const barBox = await boxOf(bar);
  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error("No viewport");
  }
  const shellBottom = shellBox.y + shellBox.height;
  const barBottom = barBox.y + barBox.height;

  // So the whole editor fits the window once scrolled to, as on a laptop.
  expect(shellBox.height).toBeLessThanOrEqual(viewport.height);
  expect(barBottom).toBeLessThanOrEqual(shellBottom);
  expect(barBottom).toBeGreaterThan(shellBottom - 24);
});

test("a slash typed in the editor's fields stays there, and doesn't open search", async ({
  page,
}) => {
  await page.goto(PLAYGROUND);
  await page.getByRole("group", { name: /^Button Block/u }).click();
  const link = page.getByRole("textbox", { name: "Link" });

  await link.fill("");
  await link.click();
  await page.keyboard.type("https://example.com/offer");

  await expect(link).toHaveValue("https://example.com/offer");
  const search = page.getByRole("combobox", { name: "Search docs" });
  await expect(search).toBeHidden();
  // Outside a field, the slash still opens it.
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
});

test("says so when the editor's code doesn't load", async ({ page }) => {
  // The file that defines the Shell fails, as on a dropped connection.
  await page.route("**/_astro/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await (/customElements\.define\(.mailquilt-shell/u.test(body)
      ? route.abort()
      : route.fulfill({ body, response }));
  });
  await page.goto(PLAYGROUND);

  await expect(page.getByRole("alert")).toContainText(
    "The Playground couldn't start"
  );
  await expect(page.getByText("The Playground is loading.")).toBeHidden();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("says why the Playground hasn't appeared", async ({ page }) => {
    await page.goto(PLAYGROUND);

    await expect(page.getByText("it needs JavaScript")).toBeVisible();
  });
});
