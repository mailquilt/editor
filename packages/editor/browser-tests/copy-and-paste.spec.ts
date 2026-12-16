import type { BlocksDocument } from "@mailquilt/core";
import { DOCUMENT_VERSION } from "@mailquilt/core/internal";
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  announcement,
  barButton,
  blockGroup,
  blockProps,
  blocks,
  blockTypes,
  blockWith,
  canvas,
  changesSince,
  currentValue,
  fireClipboard,
  hostEvents,
  morePanel,
  moveCursorToLineEnd,
  openBlocks,
  openEmail,
  pasteHtml,
  rowTools,
  selectRow,
  serveImages,
  settle,
  setValue,
  structure,
  TALL_VIEWPORT,
  test,
  textBlockAt,
  textOf,
  undoByKey,
  violations,
} from "./helpers.js";

test.use({ viewport: TALL_VIEWPORT });

test.beforeEach(({ context }) => serveImages(context));

/** The Button's settings, which only the copy's JSON carries, not its HTML. */
const BUTTON = {
  backgroundColor: "#ff0000",
  color: "#00ff00",
  href: "https://example.com/buy",
  label: "Buy",
};

const workspace = (page: Page) => canvas(page).getByTestId("workspace");

/** The first button of a selected Row's margin actions, where focus lands on Row selection. */
const rowAction = (page: Page, position: number) =>
  canvas(page)
    .getByRole("toolbar", { exact: true, name: `Row ${position} settings` })
    .getByRole("button", { exact: true, name: "Move Row up" });

/** Selects a Row, and returns its margin-actions button, where focus is then. */
const selectRowFocus = async (page: Page, position: number) => {
  await selectRow(page, position);
  return rowAction(page, position);
};

/** Focuses `source` and dispatches a synthetic `copy` event, returning the copied formats. */
const copyFrom = async (source: Locator) => {
  await source.focus();
  return await fireClipboard(source, "copy");
};

/** Focuses `target` and dispatches a synthetic `paste` event with `formats`. */
const pasteAt = async (target: Locator, formats: Record<string, string>) => {
  await target.focus();
  await fireClipboard(target, "paste", { formats });
};

/** The JSON in a copy's HTML, as a Mailquilt editor reads it. */
const copiedJson = (page: Page, html: string) =>
  page.evaluate((copied) => {
    const holder = document.createElement("template");
    holder.innerHTML = copied;
    return JSON.parse(
      holder.content.querySelector<HTMLElement>("[data-mailquilt]")?.dataset
        .mailquilt ?? "null"
    ) as unknown;
  }, html);

test.describe("through the system's clipboard", () => {
  // The one test that uses the system's clipboard, as tests running at the
  // same time could share it. Browsers clean pasted HTML differently, so this
  // checks that the copy's JSON survives in each.
  test("Ctrl/⌘+C and Ctrl/⌘+V copy a Block and a Row from one page to another, with every setting", async ({
    context,
    page,
  }) => {
    await openBlocks(page, ["button"]);
    await canvas(page).evaluate((element, props) => {
      const mailquilt = element as MailquiltEditor;
      const email = structuredClone(mailquilt.value);
      const block =
        email && email.kind !== "html"
          ? email.rows[0]?.columns[0]?.blocks[0]
          : undefined;
      if (email && block) {
        block.props = props;
        mailquilt.value = email;
      }
    }, BUTTON);
    const other = await context.newPage();
    await openEmail(other, [[["A"]]]);

    await blockGroup(page, "Button").focus();
    await page.keyboard.press("ControlOrMeta+c");
    await blockWith(other, "A").focus();
    await other.keyboard.press("ControlOrMeta+v");

    const [, pastedBlock] = await blocks(other);
    expect(pastedBlock).toMatchObject({ props: BUTTON, type: "button" });

    const row1 = await selectRowFocus(page, 1);
    await row1.focus();
    await page.keyboard.press("ControlOrMeta+c");
    const otherRow1 = await selectRowFocus(other, 1);
    await otherRow1.focus();
    await other.keyboard.press("ControlOrMeta+v");

    const { rows } = await currentValue(other);
    expect(rows).toHaveLength(2);
    expect(rows[1]?.columns[0]?.blocks[0]).toMatchObject({
      props: BUTTON,
      type: "button",
    });
  });
});

test.describe("copying", () => {
  test("a Row writes its text, and simple HTML holding the Row as JSON, and says where it is", async ({
    page,
  }) => {
    await page.goto("/");
    const row: BlocksDocument["rows"][number] = {
      columns: [
        {
          blocks: [
            {
              id: "text",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { marks: [{ type: "bold" }], text: "Hi", type: "text" },
                        { text: " ", type: "text" },
                        { attrs: { name: "first_name" }, type: "mergeTag" },
                      ],
                      type: "paragraph",
                    },
                    {
                      content: [
                        {
                          content: [
                            {
                              content: [{ text: "One", type: "text" }],
                              type: "paragraph",
                            },
                          ],
                          type: "listItem",
                        },
                      ],
                      type: "bulletList",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "column-0",
          props: {},
          width: 50,
        },
        {
          blocks: [
            {
              id: "image",
              props: {
                alt: "Logo",
                href: "https://example.com",
                src: "https://cdn.example/photo.png",
              },
              type: "image",
            },
            { id: "button", props: BUTTON, type: "button" },
            {
              id: "social",
              props: {
                links: [
                  { network: "facebook", url: "https://facebook.com/shop" },
                  { network: "x" },
                ],
              },
              type: "social",
            },
            {
              id: "menu",
              props: {
                links: [
                  { label: "Shop", url: "https://example.com/shop" },
                  { label: "Journal" },
                ],
              },
              type: "menu",
            },
          ],
          id: "column-1",
          props: {},
          width: 50,
        },
      ],
      id: "row-0",
      props: {},
    };
    await setValue(page, {
      kind: "blocks",
      rows: [row],
      settings: {
        backgroundColor: "#ffffff",
        fontFamily: "Arial, Helvetica, sans-serif",
        width: 600,
      },
      version: DOCUMENT_VERSION,
    });

    const copied = await copyFrom(await selectRowFocus(page, 1));

    expect(copied["text/plain"]).toBe(
      "Hi {{first_name}}\n\nOne\n\nLogo\n\nBuy\n\nFacebook: https://facebook.com/shop\n\nShop: https://example.com/shop"
    );
    const html = copied["text/html"];
    expect(html).toContain("<strong>Hi</strong>");
    expect(html).toContain("<ul><li><p>One</p></li></ul>");
    expect(html).toContain(
      '<a href="https://example.com"><img src="https://cdn.example/photo.png" alt="Logo"></a>'
    );
    expect(html).toContain('<a href="https://example.com/buy">Buy</a>');
    expect(html).toContain(
      '<p><a href="https://facebook.com/shop">Facebook</a></p>'
    );
    expect(html).toContain(
      '<p><a href="https://example.com/shop">Shop</a></p>'
    );
    expect(await copiedJson(page, html)).toStrictEqual({
      row,
      version: DOCUMENT_VERSION,
    });
    await expect(announcement(page)).toHaveText("Row copied, position 1 of 1.");
  });

  test("an Image's URL isn't loaded by the copy, as a Merge Tag in it would be read as a path on the host page", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await canvas(page).evaluate((element) => {
      const mailquilt = element as MailquiltEditor;
      const email = structuredClone(mailquilt.value);
      const block =
        email && email.kind !== "html"
          ? email.rows[0]?.columns[0]?.blocks[0]
          : undefined;
      if (email && block) {
        block.props = { alt: "Logo", src: "{{logo_url}}" };
        mailquilt.value = email;
      }
    });
    await settle(page);
    const requested: string[] = [];
    await page.route("**/*logo_url*", async (route) => {
      requested.push(route.request().url());
      await route.abort();
    });
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("logo_url") || url.includes("%7B%7Blogo_url%7D%7D")) {
        requested.push(url);
      }
    });

    const copied = await copyFrom(blockGroup(page, "Image"));

    expect(copied["text/html"]).toContain(
      '<img src="{{logo_url}}" alt="Logo">'
    );
    await settle(page);
    expect(requested).toStrictEqual([]);
  });

  test("a Block pasted into text gives its text, as any pasted HTML does", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    const copied = await copyFrom(blockWith(page, "A"));
    await textOf(page, "B").click();
    await moveCursorToLineEnd(page);

    await pasteHtml(textOf(page, "B"), copied["text/html"]);

    expect(await structure(page)).toStrictEqual([[["A", "BA"]]]);
  });
});

test.describe("pasting a copied Block", () => {
  test("puts it after the selected Block, with new IDs, focus on it, and as one undo step, and says where", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    const copied = await copyFrom(blockWith(page, "A"));

    await pasteAt(blockWith(page, "A").first(), copied);

    expect(await structure(page)).toStrictEqual([[["A", "A", "B"]]]);
    const pastedIn = await blocks(page);
    const ids = pastedIn.map(({ id }) => id);
    expect(new Set(ids).size).toBe(3);
    await expect(
      textBlockAt(page, "Row 1, Column 1, position 2 of 3")
    ).toBeFocused();
    await expect(announcement(page)).toHaveText(
      "Block pasted, Row 1, Column 1, position 2 of 3."
    );

    await undoByKey(page);
    expect(await structure(page)).toStrictEqual([[["A", "B"]]]);
  });

  test("in the margin actions with a Block selected, puts it after the Block too", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    const copied = await copyFrom(blockWith(page, "A"));
    await blockWith(page, "B").focus();

    await pasteAt(barButton(page, "Move Block up"), copied);

    expect(await structure(page)).toStrictEqual([[["A", "B", "A"]]]);
  });

  test("puts it in a new Row after the selected Row, or in a new Row at the end with nothing selected", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    const copied = await copyFrom(blockWith(page, "A"));

    await pasteAt(await selectRowFocus(page, 1), copied);
    expect(await structure(page)).toStrictEqual([[["A"]], [["A"]], [["B"]]]);

    await openEmail(page, [[["B"]], [["C"]]]);
    await pasteAt(workspace(page), copied);
    expect(await structure(page)).toStrictEqual([[["B"]], [["C"]], [["A"]]]);
  });

  test("with a Column selected, Ctrl/⌘+V pastes nothing, shows no refusal, and fires no mq-change or mq-error", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"]], [["C"]]]);
    const copiedBlock = await copyFrom(blockWith(page, "C"));
    const copiedRow = await copyFrom(await selectRowFocus(page, 2));

    await blockWith(page, "A").focus();
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Column 1" })
      .click();

    const checkChanges = await changesSince(page);
    const errors = await hostEvents(page, "mq-error", ["detail"]);

    await pasteAt(workspace(page), copiedBlock);
    await pasteAt(workspace(page), copiedRow);
    await pasteAt(workspace(page), { "text/plain": "  " });

    expect(await structure(page)).toStrictEqual([[["A"], ["B"]], [["C"]]]);
    await expect(canvas(page).getByTestId("refusal-notice")).toHaveCount(0);
    await checkChanges(0);
    expect(await errors()).toStrictEqual([]);
  });
});

test.describe("pasting a copied Row", () => {
  test("puts it after the selected Block's Row, or the selected Row, or else at the end, with its Columns' widths", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B"]], [["C"]], [["D"]]]);
    const copied = await copyFrom(await selectRowFocus(page, 1));

    await pasteAt(blockWith(page, "C"), copied);
    expect(await structure(page)).toStrictEqual([
      [["A"], ["B"]],
      [["C"]],
      [["A"], ["B"]],
      [["D"]],
    ]);

    await pasteAt(await selectRowFocus(page, 1), copied);
    expect(await structure(page)).toStrictEqual([
      [["A"], ["B"]],
      [["A"], ["B"]],
      [["C"]],
      [["A"], ["B"]],
      [["D"]],
    ]);
    await expect(rowTools(page, 2)).toBeVisible();
    await expect(rowAction(page, 2)).toBeFocused();
    await expect(announcement(page)).toHaveText("Row pasted, position 2 of 5.");
    const { rows } = await currentValue(page);
    expect(rows[1]?.columns.map(({ width }) => width)).toStrictEqual([50, 50]);

    await openEmail(page, [[["D"]]]);
    await pasteAt(workspace(page), copied);
    expect(await structure(page)).toStrictEqual([[["D"]], [["A"], ["B"]]]);
  });
});

test.describe("pasting from outside", () => {
  test("text or HTML becomes a Text Block after the selected Block, read through the text's schema", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);

    await pasteAt(blockWith(page, "A"), {
      "text/html": `<p><b style="color: red">Hi</b> {{name}}</p><script>alert(1)</script>`,
      "text/plain": "Hi {{name}}",
    });

    const [, pasted] = await blocks(page);
    expect(pasted).toMatchObject({
      props: {
        content: {
          content: [
            {
              content: [
                { marks: [{ type: "bold" }], text: "Hi", type: "text" },
                { text: " ", type: "text" },
                { attrs: { name: "name" }, type: "mergeTag" },
              ],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
      },
      type: "text",
    });
    await expect(announcement(page)).toHaveText(
      "Block pasted, Row 1, Column 1, position 2 of 2."
    );
  });

  test("HTML pasted outside text ignores a block's trailing <br> while keeping middle breaks", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);

    await pasteAt(blockWith(page, "A"), {
      "text/html": "<p>Hi<br></p><p>One<br>Two<br></p>",
      "text/plain": "Hi\nOne\nTwo",
    });

    const [, pasted] = await blocks(page);
    expect(pasted).toMatchObject({
      props: {
        content: {
          content: [
            {
              content: [{ text: "Hi", type: "text" }],
              type: "paragraph",
            },
            {
              content: [
                { text: "One", type: "text" },
                { type: "hardBreak" },
                { text: "Two", type: "text" },
              ],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
      },
      type: "text",
    });
  });

  test("an image file adds an Image Block after the selected Block, uploaded through uploadImage, and is refused without it", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).uploadImage = () =>
        Promise.resolve({ url: "https://cdn.example/uploaded.png" });
    });

    await blockWith(page, "A").focus();
    await fireClipboard(blockWith(page, "A"), "paste", {
      files: [{ name: "shot.png", type: "image/png" }],
    });

    expect(await blockTypes(page)).toStrictEqual(["text", "image"]);
    await expect
      .poll(() => blockProps(page, 1))
      .toStrictEqual({ src: "https://cdn.example/uploaded.png" });

    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).uploadImage = undefined;
    });
    await blockWith(page, "A").focus();
    await fireClipboard(blockWith(page, "A"), "paste", {
      files: [{ name: "shot.png", type: "image/png" }],
    });
    expect(await blockTypes(page)).toStrictEqual(["text", "image"]);
    await expect(announcement(page)).toHaveText(
      "Can't paste. This editor can't upload images."
    );
    await expect(canvas(page).getByTestId("refusal-notice")).toContainText(
      "Can't paste. This editor can't upload images."
    );
  });

  test("pasting a valid image alongside a refused file keeps the refusal in the live region", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await canvas(page).evaluate((element) => {
      // Keep the upload pending so completion does not overwrite the refusal announcement.
      (element as MailquiltEditor).uploadImage = () =>
        // oxlint-disable-next-line promise/avoid-new -- Intentionally pending upload.
        new Promise(() => {});
    });

    await blockWith(page, "A").focus();
    await fireClipboard(blockWith(page, "A"), "paste", {
      files: [
        { name: "photo.png", type: "image/png" },
        { name: "notes.pdf", type: "application/pdf" },
      ],
    });
    await settle(page);

    await expect(announcement(page)).toContainText(
      "notes.pdf: Use a PNG, JPEG or GIF image."
    );
    await expect(announcement(page)).not.toContainText("Block pasted");
    await expect(canvas(page).getByTestId("refusal-notice")).toContainText(
      "notes.pdf: Use a PNG, JPEG or GIF image."
    );
  });

  test("a clipboard with nothing to paste is refused, and says so", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    const checkChanges = await changesSince(page);
    const errors = await hostEvents(page, "mq-error", ["detail"]);

    await pasteAt(blockWith(page, "A"), { "text/plain": "  " });

    expect(await structure(page)).toStrictEqual([[["A"]]]);
    await expect(announcement(page)).toHaveText(
      "Can't paste. Nothing in what's copied can go in the email."
    );
    await expect(canvas(page).getByTestId("refusal-notice")).toContainText(
      "Can't paste. Nothing in what's copied can go in the email."
    );
    await checkChanges(0);
    expect(await errors()).toStrictEqual([]);
  });

  test("a copy from a newer version is refused, and says why", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    const checkChanges = await changesSince(page);
    const errors = await hostEvents(page, "mq-error", ["detail"]);
    const json = JSON.stringify({
      block: { id: "x", props: { label: "Buy" }, type: "button" },
      version: DOCUMENT_VERSION + 1,
    }).replaceAll('"', "&quot;");

    await pasteAt(blockWith(page, "A"), {
      "text/html": `<div data-mailquilt="${json}"><p>Buy</p></div>`,
      "text/plain": "Buy",
    });

    expect(await structure(page)).toStrictEqual([[["A"]]]);
    await expect(announcement(page)).toHaveText(
      "Can't paste. It was copied from a newer version of the editor."
    );
    await checkChanges(0);
    expect(await errors()).toStrictEqual([]);
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "Can't paste. It was copied from a newer version of the editor."
    );
    // Single live-region guarantee: announcements.ts owns the only status live region.
    await expect(canvas(page).getByRole("status")).toHaveCount(1);

    // Clicking Close dismisses the notice without taking focus from the selected Block.
    await notice.getByRole("button", { exact: true, name: "Close" }).click();
    await expect(notice).toHaveCount(0);
    await expect(blockWith(page, "A")).toBeFocused();
  });

  test("a refused paste card updates with strings, dismisses with Enter or Escape, clears on valid paste or mode switch, and passes checks", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    // Unparseable JSON gives `paste.notCopied`; valid JSON with invalid block props gives `paste.invalid`.
    await pasteAt(blockWith(page, "A"), {
      "text/html": '<div data-mailquilt="{bad"><p>Bad</p></div>',
      "text/plain": "Bad",
    });

    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toContainText(
      "Can't paste. What's copied isn't a Block or a Row."
    );

    const invalid = JSON.stringify({
      block: { id: "x", props: { label: 123 }, type: "button" },
      version: DOCUMENT_VERSION,
    }).replaceAll('"', "&quot;");
    await pasteAt(blockWith(page, "A"), {
      "text/html": `<div data-mailquilt="${invalid}"><p>Bad</p></div>`,
      "text/plain": "Bad",
    });
    await expect(notice).toContainText(
      "Can't paste. Something in what's copied isn't valid."
    );

    // Passes WCAG 2.2 AA in light and dark themes.
    for (const theme of ["light", "dark"]) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      expect(await violations(page)).toStrictEqual([]);
    }

    // Updates live when host strings changes.
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = {
        "paste.invalid": "Collage invalide.",
      };
    });
    await expect(notice).toContainText("Collage invalide.");
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = undefined;
    });

    // Forced colors keeps the card edge visible.
    await page.emulateMedia({ forcedColors: "active" });
    await expect(notice).not.toHaveCSS("border-top-style", "none");
    await page.emulateMedia({ forcedColors: "none" });

    // Escape directly on the triggering Block dismisses the notice and keeps focus on the Block.
    await pasteAt(blockWith(page, "A"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    await expect(blockWith(page, "A")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(notice).toHaveCount(0);
    await expect(blockWith(page, "A")).toBeFocused();

    // First Escape dismisses the focused button's tooltip; second dismisses the notice.
    await pasteAt(blockWith(page, "A"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    const close = notice.getByRole("button", { exact: true, name: "Close" });
    await close.focus();
    await page.keyboard.press("Escape");
    await expect(notice).toBeVisible();
    await expect(close).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(notice).toHaveCount(0);
    await expect(blockWith(page, "A")).toBeFocused();

    // Enter on the Close button also dismisses and returns focus.
    await pasteAt(blockWith(page, "A"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    await close.focus();
    await page.keyboard.press("Enter");
    await expect(notice).toHaveCount(0);
    await expect(blockWith(page, "A")).toBeFocused();

    // Valid paste, typing an edit, undo, and mode switch each clear an open notice.
    await pasteAt(blockWith(page, "A"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    await pasteAt(blockWith(page, "A"), { "text/plain": "B" });
    await expect(notice).toHaveCount(0);

    await pasteAt(blockWith(page, "B"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type("!");
    await expect(notice).toHaveCount(0);

    await page.keyboard.press("Escape");
    await pasteAt(blockWith(page, "!B"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    await undoByKey(page);
    await expect(notice).toHaveCount(0);

    await pasteAt(blockWith(page, "A"), { "text/plain": "  " });
    await expect(notice).toBeVisible();
    await canvas(page)
      .getByRole("tab", { name: /^Check/u })
      .click();
    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();
    await expect(notice).toHaveCount(0);
  });
});

test.describe("cutting", () => {
  test("a Block copies it, then deletes it, moving focus to the next Block, and says where it was", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();

    const cut = await fireClipboard(blockWith(page, "A"), "cut");

    expect(cut["text/plain"]).toBe("A");
    expect(await structure(page)).toStrictEqual([[["B"]]]);
    await expect(blockWith(page, "B")).toBeFocused();
    await expect(announcement(page)).toHaveText(
      "Block cut, Row 1, Column 1, position 1 of 2."
    );
  });

  test("with a Row selected copies the Row, then deletes it, selecting the next Row", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]], [["B"]]]);
    const row1 = await selectRowFocus(page, 1);

    const cut = await fireClipboard(row1, "cut");

    expect(cut["text/plain"]).toBe("A");
    expect(await structure(page)).toStrictEqual([[["B"]]]);
    await expect(rowTools(page, 1)).toBeVisible();
    await expect(rowAction(page, 1)).toBeFocused();
    await expect(announcement(page)).toHaveText("Row cut, position 1 of 2.");
  });
});
