import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailQuiltShellElement } from "../src/index.js";
import { afterAFrame, focusStartOfTextBlock, textBlock } from "./helpers.js";

const shell = (page: Page) => page.locator("mail-quilt-shell");

test("shows the email in value, with the heading, and ignores unchanged inline Host app props", async ({
  page,
}) => {
  await page.goto("/?shell");

  await expect(textBlock(page)).toHaveText("Hello");
  await expect(shell(page).locator("[part=heading]")).toHaveText("Campaign");
  await expect(
    shell(page).getByRole("button", { exact: true, name: "Export" })
  ).toBeVisible();

  await expect(page.getByTestId("ready")).toHaveText("yes");
  await afterAFrame(page);
  await shell(page).evaluate((element: MailQuiltShellElement) => {
    let updates = 0;
    const host = element as unknown as {
      __updates?: () => number;
      performUpdate: () => void;
    };
    const original = host.performUpdate.bind(element);
    host.performUpdate = () => {
      updates += 1;
      original();
    };
    host.__updates = () => updates;
  });

  await textBlock(page).click();
  await page.keyboard.press("Shift");
  await expect(page.getByTestId("key-count")).toHaveText("1");
  await afterAFrame(page);

  const updates = await shell(page).evaluate((element: MailQuiltShellElement) =>
    (element as unknown as { __updates?: () => number }).__updates?.()
  );
  expect(updates).toBe(0);
});

test("actions picks the Shell's exports, and an empty list shows none", async ({
  page,
}) => {
  for (const [query, menuItems, exportButtons] of [
    ["/?shell&only-html", [/HTML file/u], 1],
    ["/?shell&no-actions", [], 0],
  ] as const) {
    await page.goto(query);
    await expect(textBlock(page)).toHaveText("Hello");
    await expect(
      shell(page).getByRole("button", { exact: true, name: "Export" })
    ).toHaveCount(exportButtons);
    if (menuItems.length > 0) {
      await shell(page).getByRole("button", { name: "Export" }).click();
      await expect(shell(page).getByRole("menuitem")).toHaveText([
        ...menuItems,
      ]);
    }
  }
});

// Once the Shell is defined, React sets some props as properties and others,
// such as save-key, as attributes.
test("heading, actions and saveKey can change after the Shell has started", async ({
  page,
}) => {
  await page.goto("/?shell");
  await expect(page.getByTestId("ready")).toHaveText("yes");

  await page.getByRole("button", { name: "Change props" }).click();

  await expect(shell(page).locator("[part=heading]")).toHaveText("Renamed");
  await shell(page).getByRole("button", { name: "Export" }).click();
  await expect(shell(page).getByRole("menuitem")).toHaveText([/JSON file/u]);
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Saved ");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("react-test:other")))
    .toContain("Saved Hello");
});

test("blocks, modes, chrome and header-end slot children reach the mounted Shell", async ({
  page,
}) => {
  await page.goto("/?shell&studio-v2");
  await expect(textBlock(page)).toHaveText("Hello");
  await expect(shell(page)).toHaveAttribute("chrome", "docked");
  await expect(shell(page).locator("mail-quilt")).toHaveAttribute(
    "chrome",
    "docked"
  );
  await expect(
    shell(page).getByRole("tab", { exact: true, name: "Edit" })
  ).toBeVisible();
  await expect(
    shell(page).getByRole("tab", { exact: true, name: "Check" })
  ).toBeVisible();
  await expect(
    shell(page).getByRole("tab", { exact: true, name: "Style" })
  ).toHaveCount(0);
  await expect(
    shell(page).getByRole("button", { exact: true, name: "Add Heading Block" })
  ).toBeVisible();
  await expect(
    shell(page).getByRole("button", { exact: true, name: "Add Image Block" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { exact: true, name: "Publish" })
  ).toBeVisible();
});

test("Shell ref exposes apply(), select(), getSelection(), and subscribeOperations()", async ({
  page,
}) => {
  await page.goto("/?shell");
  await expect(textBlock(page)).toHaveText("Hello");
  await expect(page.getByTestId("ready")).toHaveText("yes");

  const result = await page.evaluate(() => {
    const host = (
      window as unknown as { __shellRef?: MailQuiltShellElement | null }
    ).__shellRef;
    if (!host) {
      throw new Error("Expected MailQuiltShell ref to be attached");
    }
    const batches: string[][] = [];
    const stop = host.subscribeOperations((operations) => {
      batches.push(operations.map((operation) => operation.type));
    });
    host.select({ rowId: "row-1" });
    const selection = host.getSelection();
    const applied = host.apply({
      blockId: "block-1",
      props: {
        content: {
          content: [
            {
              content: [{ text: "Via Shell ref", type: "text" }],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
      },
      type: "updateBlockProps",
    });
    stop();
    return { applied, batches, selection };
  });

  expect(result).toStrictEqual({
    applied: { ok: true },
    batches: [["setProps"]],
    selection: { rowId: "row-1" },
  });
  await expect(textBlock(page)).toHaveText("Via Shell ref");
});
