import type { BlocksDocument } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addPanel,
  canvas,
  checkPanel,
  currentValue,
  morePanel,
  openAddPanel,
  openBlank,
  openCheck,
  openTestPage,
  settle,
  setValue,
  test,
  undoButton,
  viewButton,
  violations,
} from "./helpers.js";

const DESKTOP_VIEWPORT = { height: 900, width: 1440 };
const PHONE_VIEWPORT_V5 = { height: 844, width: 390 };

const setTheme = async (page: Page, theme: "dark" | "light") => {
  await canvas(page).evaluate((el, next) => {
    (el as HTMLElement).setAttribute("theme", next);
  }, theme);
};

const baseDoc = (
  rows: BlocksDocument["rows"],
  settings?: Partial<BlocksDocument["settings"]>
): BlocksDocument => ({
  kind: "blocks",
  rows,
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    width: 600,
    ...settings,
  },
  version: 7,
});

const tableDoc = (): BlocksDocument =>
  baseDoc([
    {
      columns: [
        {
          blocks: [
            {
              id: "table-1",
              props: {
                borderColor: "#d4d4d8",
                cellPadding: 10,
                headerBackgroundColor: "#f4f4f5",
                headerRow: true,
                rows: [
                  [{ text: "Plan" }, { text: "Price" }],
                  [{ text: "Starter" }, { text: "$19/mo" }],
                  [{ text: "Studio" }, { text: "$49/mo" }],
                ],
                striped: true,
              },
              type: "table",
            },
          ],
          id: "col-1",
          props: {},
          width: 100,
        },
      ],
      id: "row-1",
      props: {},
    },
  ]);

const htmlDoc = (htmlStr: string): BlocksDocument =>
  baseDoc([
    {
      columns: [
        {
          blocks: [
            {
              id: "html-1",
              props: { html: htmlStr },
              type: "html",
            },
          ],
          id: "col-1",
          props: {},
          width: 100,
        },
      ],
      id: "row-1",
      props: {},
    },
  ]);

test.describe("Format v5 UI — Table Block (Direction A)", () => {
  test("adds Table from Add panel, edits cells inline with Tab/Enter/Escape and 1-step Undo, adds/removes rows & columns, and updates Inspector", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openTestPage(page);

    // 1. Add Table from Add panel
    await openAddPanel(page);
    await addPanel(page)
      .getByRole("button", { exact: true, name: "Add Table Block" })
      .click();
    await expect(canvas(page).getByTestId("table-block")).toBeVisible();

    // 2. Keyboard Enter on Table Block opens cell (0, 0), Tab moves to (0, 1), Escape returns focus to Table Block
    const tableBlockEl = canvas(page).locator('[data-block-id="table-1"]');
    await setValue(page, tableDoc());
    await tableBlockEl.focus();
    await page.keyboard.press("Enter");
    const kbInput0 = canvas(page).getByTestId("table-cell-input");
    await expect(kbInput0).toBeFocused();
    await expect(kbInput0).toHaveAttribute("data-cell-row", "0");
    await expect(kbInput0).toHaveAttribute("data-cell-col", "0");
    await kbInput0.fill("Tier");
    await page.keyboard.press("Tab");
    const kbInput1 = canvas(page).getByTestId("table-cell-input");
    await expect(kbInput1).toBeFocused();
    await expect(kbInput1).toHaveAttribute("data-cell-col", "1");
    await page.keyboard.press("Escape");
    await expect(canvas(page).getByTestId("table-cell-input")).toHaveCount(0);
    await expect(tableBlockEl).toBeFocused();

    // 3. Clicking middle row ("Starter"), opening overflow menu (blurring cell), and clicking Delete row 2 deletes "Starter" (not last row)
    await setValue(
      page,
      baseDoc([
        {
          columns: [
            {
              blocks: [
                {
                  id: "table-mid",
                  props: {
                    headerRow: true,
                    rows: [
                      [{ text: "Plan" }, { text: "Price" }],
                      [{ text: "Starter" }, { text: "$19/mo" }],
                      [{ text: "Agency" }, { text: "$99/mo" }],
                    ],
                  },
                  type: "table",
                },
              ],
              id: "col-1",
              props: {},
              width: 100,
            },
          ],
          id: "row-1",
          props: {},
        },
      ])
    );
    await canvas(page).locator('[data-cell="1-0"]').click();
    await expect(canvas(page).getByTestId("table-cell-input")).toBeFocused();
    const trigger = canvas(page).getByTestId("table-menu-trigger");
    await trigger.click();
    const midPopover = canvas(page).getByTestId("table-menu-popover");
    await expect(midPopover).toBeVisible();
    // Menu keyboard ergonomics: Escape closes and returns focus to trigger
    await page.keyboard.press("Escape");
    await expect(midPopover).toHaveCount(0);
    await expect(trigger).toBeFocused();
    // Re-open with ArrowDown, verify "Delete row 2", click it
    await page.keyboard.press("ArrowDown");
    await expect(midPopover).toBeVisible();
    const deleteRow2 = midPopover.getByRole("menuitem", {
      name: "Delete row 2",
    });
    await expect(deleteRow2).toBeVisible();
    await deleteRow2.click();
    const afterMidDelete = await currentValue(page);
    const midTable = afterMidDelete.rows[0]?.columns[0]?.blocks[0];
    expect(midTable?.type === "table" ? midTable.props.rows : []).toEqual([
      [{ text: "Plan" }, { text: "Price" }],
      [{ text: "Agency" }, { text: "$99/mo" }],
    ]);

    // 4. Add Table from Add panel and test click-editing, undo, edge pills & Inspector
    await setValue(page, tableDoc());
    await canvas(page).locator('[data-block-id="table-1"]').click();
    const firstCell = canvas(page).locator('[data-cell="0-0"]');
    await firstCell.click();
    const cellInput = canvas(page).getByTestId("table-cell-input");
    await expect(cellInput).toBeFocused();
    await cellInput.fill("Feature");
    await page.keyboard.press("Tab");

    const secondInput = canvas(page).getByTestId("table-cell-input");
    await expect(secondInput).toHaveAttribute("data-cell-col", "1");
    await secondInput.fill("Included");
    await page.keyboard.press("Escape");

    await expect(canvas(page).getByTestId("table-cell-input")).toHaveCount(0);
    await expect(canvas(page).locator('[data-cell="0-0"]')).toHaveText(
      "Feature"
    );
    await expect(canvas(page).locator('[data-cell="0-1"]')).toHaveText(
      "Included"
    );

    // 1 undo step restores previous cell value cleanly
    await undoButton(page).click();
    await expect(canvas(page).locator('[data-cell="0-1"]')).not.toHaveText(
      "Included"
    );

    // Desktop edge pills add a row and a column
    const initialRows = await canvas(page)
      .locator(".mq-email-table tr")
      .count();
    await canvas(page).getByTestId("table-add-row-pill").click();
    await expect(canvas(page).locator(".mq-email-table tr")).toHaveCount(
      initialRows + 1
    );

    const initialCols = await canvas(page)
      .locator(".mq-email-table tr")
      .first()
      .locator("th, td")
      .count();
    await canvas(page).getByTestId("table-add-col-pill").click();
    await expect(
      canvas(page).locator(".mq-email-table tr").first().locator("th, td")
    ).toHaveCount(initialCols + 1);

    // Overflow menu opens and removes a row
    await canvas(page).getByTestId("table-menu-trigger").click();
    const popover = canvas(page).getByTestId("table-menu-popover");
    await expect(popover).toBeVisible();
    await popover.getByRole("menuitem", { name: "Delete row" }).click();
    await expect(canvas(page).locator(".mq-email-table tr")).toHaveCount(
      initialRows
    );

    // 5. Inspector toggles & cell padding ticks work
    const inspector = morePanel(page);
    await expect(inspector.getByTestId("table-inspector")).toBeVisible();
    await inspector.locator('[data-action="table-pad-14"]').click();
    const docAfterPad = await currentValue(page);
    const tableBlock = docAfterPad.rows[0]?.columns[0]?.blocks.find(
      (b) => b.type === "table"
    );
    expect(
      tableBlock?.type === "table" ? tableBlock.props.cellPadding : 0
    ).toBe(14);

    // 6. Min 1x1 disables Remove row & Remove column with calm tooltip
    await settle(page);
    await setValue(
      page,
      baseDoc([
        {
          columns: [
            {
              blocks: [
                {
                  id: "table-min",
                  props: { rows: [[{ text: "Only cell" }]] },
                  type: "table",
                },
              ],
              id: "col-1",
              props: {},
              width: 100,
            },
          ],
          id: "row-1",
          props: {},
        },
      ])
    );
    await canvas(page).locator('[data-block-id="table-min"]').click();
    const removeRowBtn = inspector.locator(
      '[data-action="table-ins-remove-row"]'
    );
    await expect(removeRowBtn).toHaveAttribute("aria-disabled", "true");
    await expect(removeRowBtn).toHaveAttribute(
      "data-tooltip",
      "A table needs at least one cell."
    );
  });
});

test.describe("Format v5 UI — HTML Block (Direction A & Security Gate)", () => {
  test(
    "hides HTML block when allowHtmlBlock is false (default) and renders loaded HTML sanitized & read-only",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await page.setViewportSize(DESKTOP_VIEWPORT);
      await openTestPage(page);

      // Default allowHtmlBlock is false -> hidden in Add panel
      await openAddPanel(page);
      await expect(
        addPanel(page).getByRole("button", { name: "Add HTML Block" })
      ).toHaveCount(0);

      // Load document with script + onclick -> must never execute, shows read-only notice
      await setValue(
        page,
        htmlDoc(
          '<div data-testid="safe-snippet">Safe badge</div><script>window.__xss=1</script><img src="x" onerror="window.__xss=2">'
        )
      );
      const ranScript = await page.evaluate(() => Reflect.get(window, "__xss"));
      expect(ranScript).toBeUndefined();
      await expect(canvas(page).getByTestId("html-preview")).toContainText(
        "Safe badge"
      );

      // Clicking the block shows read-only notice in Inspector and no Code editor
      await canvas(page).locator('[data-block-id="html-1"]').click();
      await expect(canvas(page).getByTestId("html-disabled-notice")).toHaveText(
        /HTML editing is turned off by this app\./u
      );
      await expect(canvas(page).getByTestId("html-code-textarea")).toHaveCount(
        0
      );
    }
  );

  test(
    "isolates HTML and Custom Block canvas CSS/positioning and blocks link navigation while still selecting blocks",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await page.setViewportSize(DESKTOP_VIEWPORT);
      await openBlank(page);

      await canvas(page).evaluate((el) => {
        const editor = el as MailquiltEditor;
        editor.customBlocks = [
          {
            defaults: {},
            fields: [],
            label: "Link Widget",
            renderHtml: () =>
              '<div class="tooltip" style="position:fixed;top:0;left:0">Custom fake</div><div class="format-bar"><a href="https://example.com/custom-shop">Custom Shop</a></div>',
            type: "link-widget",
          },
          {
            defaults: {},
            fields: [],
            label: "Broken Widget",
            renderHtml: () => {
              throw new Error("boom");
            },
            type: "broken-widget",
          },
          {
            defaults: {},
            fields: [],
            label: "Empty Widget",
            renderHtml: () => "   ",
            type: "empty-widget",
          },
        ];
      });

      // allowHtmlBlock stays false (default) — untrusted HTML must still stay isolated
      await setValue(
        page,
        baseDoc([
          {
            columns: [
              {
                blocks: [
                  {
                    id: "html-iso-1",
                    props: {
                      html: '<div class="tooltip" style="position:fixed;top:0;left:0">Fake login</div><div class="format-bar"><a href="https://example.com/shop">Shop</a></div>',
                    },
                    type: "html",
                  },
                  {
                    id: "custom-iso-1",
                    props: { customType: "link-widget", data: {} },
                    type: "custom",
                  },
                  {
                    id: "custom-err-1",
                    props: { customType: "broken-widget", data: {} },
                    type: "custom",
                  },
                  {
                    id: "custom-empty-1",
                    props: { customType: "empty-widget", data: {} },
                    type: "custom",
                  },
                ],
                id: "col-1",
                props: {},
                width: 100,
              },
            ],
            id: "row-1",
            props: {},
          },
        ])
      );

      const htmlBlockEl = canvas(page).locator('[data-block-id="html-iso-1"]');
      const htmlBox = await htmlBlockEl.boundingBox();
      expect(htmlBox).not.toBeNull();
      const fakeLogin = htmlBlockEl.getByText("Fake login");
      const fakeLoginBox = await fakeLogin.boundingBox();
      expect(fakeLoginBox).not.toBeNull();
      expect(
        await fakeLogin.evaluate((el) => getComputedStyle(el).position)
      ).not.toBe("fixed");
      if (htmlBox && fakeLoginBox) {
        expect(fakeLoginBox.x).toBeGreaterThanOrEqual(htmlBox.x - 1);
        expect(fakeLoginBox.y).toBeGreaterThanOrEqual(htmlBox.y - 1);
        expect(fakeLoginBox.x + fakeLoginBox.width).toBeLessThanOrEqual(
          htmlBox.x + htmlBox.width + 1
        );
        expect(fakeLoginBox.y + fakeLoginBox.height).toBeLessThanOrEqual(
          htmlBox.y + htmlBox.height + 1
        );
      }

      const customBlockEl = canvas(page).locator(
        '[data-block-id="custom-iso-1"]'
      );
      const customBox = await customBlockEl.boundingBox();
      const customFake = customBlockEl.getByText("Custom fake");
      const customFakeBox = await customFake.boundingBox();
      expect(customBox).not.toBeNull();
      expect(customFakeBox).not.toBeNull();
      if (customBox && customFakeBox) {
        expect(customFakeBox.x).toBeGreaterThanOrEqual(customBox.x - 1);
        expect(customFakeBox.y).toBeGreaterThanOrEqual(customBox.y - 1);
        expect(customFakeBox.x + customFakeBox.width).toBeLessThanOrEqual(
          customBox.x + customBox.width + 1
        );
        expect(customFakeBox.y + customFakeBox.height).toBeLessThanOrEqual(
          customBox.y + customBox.height + 1
        );
      }

      // Clicking links inside HTML Block and Custom Block selects the Block without navigating
      const initialUrl = page.url();
      await htmlBlockEl.getByRole("link", { name: "Shop" }).click();
      expect(page.url()).toBe(initialUrl);
      await expect(htmlBlockEl).toHaveAttribute("aria-current", "true");

      await customBlockEl.getByRole("link", { name: "Custom Shop" }).click();
      expect(page.url()).toBe(initialUrl);
      await expect(customBlockEl).toHaveAttribute("aria-current", "true");

      // Registered custom block render error and empty preview show distinct messages
      await expect(canvas(page).getByTestId("custom-error-slot")).toContainText(
        "Couldn't preview this block."
      );
      await expect(canvas(page).getByTestId("custom-empty-slot")).toContainText(
        "Empty Widget — empty preview"
      );
    }
  );

  test("enables HTML block editing with Preview | Code toggle, sanitization pill, and Phone sheet when allowHtmlBlock is true", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).allowHtmlBlock = true;
    });

    // Add HTML block from Add panel -> starts as quiet empty slot
    await openAddPanel(page);
    await addPanel(page)
      .getByRole("button", { exact: true, name: "Add HTML Block" })
      .click();
    await expect(canvas(page).getByTestId("html-empty-slot")).toBeVisible();

    // Click "Edit HTML" -> switches inline to Code mode
    await canvas(page).locator('[data-action="html-edit"]').click();
    const textarea = canvas(page).getByTestId("html-code-textarea");
    await expect(textarea).toBeFocused();
    await textarea.fill(
      "<p>Hello <strong>{{first_name}}</strong></p><script>window.__evil=1</script>"
    );

    // Sanitization pill appears for stripped <script>
    await expect(
      canvas(page)
        .getByTestId("html-code-editor")
        .getByTestId("html-sanitized-pill")
    ).toBeVisible();

    // Switch to Preview -> shows sanitized HTML without executing script
    await canvas(page)
      .locator('[data-testid="html-block"] [data-action="html-mode-preview"]')
      .click();
    await expect(canvas(page).getByTestId("html-preview")).toContainText(
      "Hello {{first_name}}"
    );
    expect(
      await page.evaluate(() => Reflect.get(window, "__evil"))
    ).toBeUndefined();

    // Double-click Preview switches back to Code, and Escape returns focus to the HTML Block
    await canvas(page).getByTestId("html-preview").dblclick();
    const codeArea = canvas(page).getByTestId("html-code-textarea");
    await expect(codeArea).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(canvas(page).getByTestId("html-code-textarea")).toHaveCount(0);
    await expect(
      canvas(page).locator('[data-place="block"][aria-current="true"]')
    ).toBeFocused();

    // Phone viewport opens modal bottom sheet (<dialog>) for HTML editing
    await page.setViewportSize(PHONE_VIEWPORT_V5);
    await setValue(page, htmlDoc("<p>Mobile snippet</p>"));
    await canvas(page).locator('[data-block-id="html-1"]').click();
    await canvas(page).getByTestId("html-preview").dblclick();
    const dialog = canvas(page).getByTestId("html-code-sheet");
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("html-code-textarea").fill("<p>Updated phone</p>");
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(canvas(page).getByTestId("html-preview")).toContainText(
      "Updated phone"
    );
  });
});

test.describe("Format v5 UI — Custom Blocks & Built-in Countdown", () => {
  test.describe("live-ticking Countdown", () => {
    // `<mq-countdown-preview>` pauses its 1s tick under `prefers-reduced-motion: reduce`.
    test.use({ reducedMotion: "no-preference" });

    test("renders built-in Countdown in Add panel, ticks live, switches styles, and handles host customBlocks (10 field types) and unregistered blocks", async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP_VIEWPORT);
      await openTestPage(page);

      // Register a host Custom Block exercising all 10 field types + validation
      await canvas(page).evaluate((el) => {
        const editor = el as MailquiltEditor;
        editor.customBlocks = [
          {
            defaults: {
              accent: "#2563eb",
              active: true,
              badge: "VIP Deal",
              ctaUrl: "https://example.com/deal",
              heroImage: "https://example.com/hero.png",
              items: [{ name: "First item", price: 10 }],
              layout: "card",
              notes: "Limited stock",
              qty: 2,
              startsAt: "2030-08-01T12:00:00Z",
            },
            description: "Rich custom showcase",
            fields: [
              { key: "badge", label: "Badge", type: "text" },
              { key: "notes", label: "Notes", type: "textarea" },
              {
                key: "qty",
                label: "Quantity",
                max: 10,
                min: 1,
                type: "number",
                unit: "pcs",
              },
              { key: "accent", label: "Accent", type: "color" },
              {
                key: "layout",
                label: "Layout",
                options: [
                  { label: "Card", value: "card" },
                  { label: "Banner", value: "banner" },
                ],
                type: "select",
              },
              { key: "active", label: "Active", type: "toggle" },
              { key: "ctaUrl", label: "CTA URL", type: "url" },
              { key: "heroImage", label: "Hero image", type: "image" },
              { key: "startsAt", label: "Starts at", type: "datetime" },
              {
                itemFields: [
                  { key: "name", label: "Name", type: "text" },
                  { key: "price", label: "Price", type: "number" },
                ],
                itemLabel: "Item",
                key: "items",
                label: "Items",
                type: "list",
              },
            ],
            icon: "star",
            label: "Promo Card",
            renderHtml: (data: Record<string, unknown>) =>
              `<div data-testid="promo-render"><strong>${String(data.badge ?? "")}</strong> (${String(data.layout ?? "")})</div>`,
            type: "promo-card",
            validate: (data) =>
              String(data.badge ?? "").trim() === "FORBIDDEN"
                ? { ok: false, reason: "Badge cannot be FORBIDDEN." }
                : { ok: true, value: data },
          },
        ];
        editor.pickImage = () =>
          Promise.resolve({ url: "https://cdn.example/picked-custom.jpg" });
      });

      // 1. Add panel shows Countdown in Built-in Blocks AND Promo Card in Custom group
      await openAddPanel(page);
      await expect(
        addPanel(page).getByRole("button", {
          exact: true,
          name: "Add Countdown Block",
        })
      ).toBeVisible();
      await expect(addPanel(page).getByTestId("add-custom-heading")).toHaveText(
        "Custom"
      );
      await addPanel(page)
        .getByRole("button", { exact: true, name: "Add Countdown Block" })
        .click();

      await expect(canvas(page).getByTestId("countdown-block")).toBeVisible();
      // Switch Countdown visual style to Pill and Minimal
      const ins = morePanel(page);
      await ins.locator('[data-action="custom-style-pill"]').click();
      await expect(
        canvas(page).locator(
          '[data-testid="countdown-block"] [data-style="pill"]'
        )
      ).toBeVisible();
      await ins.locator('[data-action="custom-style-minimal"]').click();
      await expect(
        canvas(page).locator(
          '[data-testid="countdown-block"] [data-style="minimal"]'
        )
      ).toBeVisible();

      // 2. Add host Promo Card custom block and exercise fields + pickImage + validation
      await openAddPanel(page);
      await addPanel(page)
        .getByRole("button", { exact: true, name: "Add Promo Card Block" })
        .click();
      await expect(
        canvas(page).getByTestId("custom-block-canvas")
      ).toContainText("VIP Deal");

      const badgeInput = ins.getByLabel("Badge", { exact: true });
      await badgeInput.fill("FORBIDDEN");
      await badgeInput.blur();
      await expect(ins.getByRole("alert")).toContainText(
        "Badge cannot be FORBIDDEN."
      );

      await badgeInput.fill("Flash Sale");
      await badgeInput.blur();
      await expect(
        canvas(page).getByTestId("custom-block-canvas")
      ).toContainText("Flash Sale");

      await ins.locator('[data-action="custom-layout-banner"]').click();
      await expect(
        canvas(page).getByTestId("custom-block-canvas")
      ).toContainText("(banner)");

      // pickImage works on Custom Block `image` field
      await ins.locator('[data-action="custom-pick-image-heroImage"]').click();
      await expect(ins.getByLabel("Hero image", { exact: true })).toHaveValue(
        "https://cdn.example/picked-custom.jpg"
      );

      // Async upload preserves concurrent edits to another field (no stale closure clobber)
      await canvas(page).evaluate((el) => {
        const editor = el as MailquiltEditor;
        editor.uploadImage = () =>
          // oxlint-disable-next-line promise/avoid-new -- The test settles the upload after a concurrent edit.
          new Promise<{ url: string }>((resolve) => {
            Reflect.set(window, "__resolveCustomUpload", resolve);
          });
      });
      const uploadInput = ins
        .locator('[data-action="custom-upload-image-heroImage"]')
        .locator("+ input[type='file']");
      await uploadInput.setInputFiles({
        buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        mimeType: "image/png",
        name: "hero.png",
      });
      await badgeInput.fill("Edited Mid Upload");
      await badgeInput.blur();
      await page.evaluate(() => {
        const resolver = Reflect.get(window, "__resolveCustomUpload") as
          | ((val: { url: string }) => void)
          | undefined;
        resolver?.({ url: "https://cdn.example/uploaded-mid-edit.png" });
      });
      await expect(ins.getByLabel("Hero image", { exact: true })).toHaveValue(
        "https://cdn.example/uploaded-mid-edit.png"
      );
      const afterConcurrentUpload = await currentValue(page);
      const promoBlock = afterConcurrentUpload.rows
        .flatMap((r) => r.columns)
        .flatMap((c) => c.blocks)
        .find(
          (b) => b.type === "custom" && b.props.customType === "promo-card"
        );
      expect(
        promoBlock?.type === "custom" ? promoBlock.props.data : undefined
      ).toMatchObject({
        badge: "Edited Mid Upload",
        heroImage: "https://cdn.example/uploaded-mid-edit.png",
      });

      // List field adds a new item
      await ins.locator('[data-action="custom-list-add-items"]').click();
      await expect(ins.locator(".list-item")).toHaveCount(2);

      // 3. Unregistered Custom Block renders dashed slot & preserves data on save
      await setValue(
        page,
        baseDoc([
          {
            columns: [
              {
                blocks: [
                  {
                    id: "unknown-1",
                    props: {
                      customType: "legacy-widget",
                      data: { keepMe: 42 },
                    },
                    type: "custom",
                  },
                ],
                id: "col-1",
                props: {},
                width: 100,
              },
            ],
            id: "row-1",
            props: {},
          },
        ])
      );
      await expect(
        canvas(page).getByTestId("custom-unregistered-slot")
      ).toContainText("legacy-widget");
      await canvas(page).locator('[data-block-id="unknown-1"]').click();
      await expect(
        morePanel(page).getByTestId("custom-unregistered-inspector")
      ).toContainText("legacy-widget");
      const saved = await currentValue(page);
      const preserved = saved.rows[0]?.columns[0]?.blocks[0];
      expect(
        preserved?.type === "custom" ? preserved.props.data : undefined
      ).toEqual({ keepMe: 42 });
    });
  });
});

test.describe("Format v5 UI — Row & Column Background Images", () => {
  test("sets Row background image via picker and inline URL, updates size/focal point/repeat, and removes cleanly", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openTestPage(page);

    // Select Row 1 via rows/selection API
    await canvas(page).evaluate((el) => {
      const editor = el as MailquiltEditor;
      const val = editor.value;
      const rowId = val && val.kind !== "html" ? val.rows[0]?.id : undefined;
      if (rowId) {
        editor.select({ rowId });
      }
    });

    const ins = morePanel(page);
    await expect(ins.getByTestId("bg-image-control")).toBeVisible();

    // Inline URL fallback when no media/pickImage is configured
    await ins.locator('[data-action="bg-image-choose"]').click();
    const urlInput = ins.getByTestId("bg-image-url-input");
    await expect(urlInput).toBeVisible();
    await urlInput.fill("https://cdn.example/hero-bg.jpg");
    await urlInput.press("Enter");

    // Compact 38x38 thumbnail strip + Outlook VML hint appear
    await expect(ins.getByTestId("bg-image-strip")).toContainText(
      "hero-bg.jpg"
    );
    await expect(ins.getByTestId("bg-image-strip")).toContainText(
      "Outlook VML included"
    );

    // Size segmented control (Contain)
    await ins.locator('[data-action="bg-size-contain"]').click();
    // 3x3 focal point grid (Home -> top left, End -> bottom right, ArrowLeft -> bottom center; coalesces into 1 undo step)
    const focalGrid = ins.getByTestId("bg-image-focal-grid");
    const bottomRight = focalGrid.locator('[data-pos="bottom right"]');
    await bottomRight.click();
    await expect(bottomRight).toHaveAttribute("aria-checked", "true");
    await bottomRight.press("Home");
    await expect(focalGrid.locator('[data-pos="top left"]')).toHaveAttribute(
      "aria-checked",
      "true"
    );
    await focalGrid.locator('[data-pos="top left"]').press("End");
    await expect(bottomRight).toHaveAttribute("aria-checked", "true");
    await bottomRight.press("ArrowLeft");
    await expect(
      focalGrid.locator('[data-pos="bottom center"]')
    ).toHaveAttribute("aria-checked", "true");

    // 1 undo reverses the coalesced keyboard focal moves back to "bottom right"
    await undoButton(page).click();
    await expect(bottomRight).toHaveAttribute("aria-checked", "true");
    await bottomRight.press("ArrowLeft");
    await expect(
      focalGrid.locator('[data-pos="bottom center"]')
    ).toHaveAttribute("aria-checked", "true");

    // Repeat dropdown
    await ins.getByTestId("bg-image-repeat").selectOption("repeat-x");

    const updated = await currentValue(page);
    expect(updated.rows[0]?.props.backgroundImage).toEqual({
      position: "bottom center",
      repeat: "repeat-x",
      size: "contain",
      url: "https://cdn.example/hero-bg.jpg",
    });

    // Live canvas reflects background-image CSS
    await expect(
      canvas(page).locator('[data-place="row"] .row').first()
    ).toHaveCSS("background-repeat", "repeat-x");

    // Remove clears backgroundImage cleanly and restores focus to "Choose image"
    await ins.locator('[data-action="bg-image-remove"]').click();
    const cleared = await currentValue(page);
    expect(cleared.rows[0]?.props.backgroundImage).toBeUndefined();
    await expect(ins.locator('[data-action="bg-image-choose"]')).toBeFocused();
  });
});

test.describe("Format v5 UI — Expanded Phone Values & reverseOnPhone", () => {
  test("supports Image align, Phone overrides on Align/Spacer height/Table fontSize, and Row reverseOnPhone stacking", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openBlank(page);

    await setValue(
      page,
      baseDoc([
        {
          columns: [
            {
              blocks: [
                {
                  id: "img-1",
                  props: {
                    alt: "Hero",
                    src: "https://cdn.example/hero.png",
                  },
                  type: "image",
                },
                {
                  id: "spacer-1",
                  props: { height: 32 },
                  type: "spacer",
                },
              ],
              id: "col-left",
              props: {},
              width: 50,
            },
            {
              blocks: [
                {
                  id: "table-1",
                  props: {
                    rows: [
                      [{ text: "A" }, { text: "B" }],
                      [{ text: "1" }, { text: "2" }],
                    ],
                  },
                  type: "table",
                },
              ],
              id: "col-right",
              props: {},
              width: 50,
            },
          ],
          id: "row-two-col",
          props: { stackOnPhone: true },
        },
      ])
    );

    // 1. Select two-column row and toggle Reverse columns on phone
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).select({ rowId: "row-two-col" });
    });
    const ins = morePanel(page);
    const reverseSwitch = ins.getByRole("switch", {
      name: "Reverse columns on phone",
    });
    await expect(reverseSwitch).toBeVisible();
    await reverseSwitch.click();

    // Switch to Phone view -> row stacks with column-reverse
    await viewButton(page, "Phone").click();
    const rowEl = canvas(page).locator('[data-row-id="row-two-col"] .row');
    await expect(rowEl).toHaveAttribute("data-reversed", "");
    await expect(rowEl).toHaveCSS("flex-direction", "column-reverse");

    // Turning off stackOnPhone hides Reverse columns on phone
    await ins.getByRole("switch", { name: "Stack Columns on phones" }).click();
    await expect(reverseSwitch).toHaveCount(0);

    // 2. Image Align in Phone view writes phone.align and shows reset button
    await canvas(page).locator('[data-block-id="img-1"]').click();
    await ins.getByRole("button", { exact: true, name: "Right" }).click();
    const afterImg = await currentValue(page);
    const imgBlock = afterImg.rows[0]?.columns[0]?.blocks[0];
    expect(
      imgBlock?.type === "image" ? imgBlock.props.phone?.align : undefined
    ).toBe("right");

    // 3. Spacer Height in Phone view writes phone.height
    await canvas(page).locator('[data-block-id="spacer-1"]').click();
    const heightInput = ins.getByRole("spinbutton", { name: /Height/u });
    await heightInput.fill("16");
    await heightInput.press("Enter");
    const afterSpacer = await currentValue(page);
    const spacerBlock = afterSpacer.rows[0]?.columns[0]?.blocks[1];
    expect(
      spacerBlock?.type === "spacer"
        ? spacerBlock.props.phone?.height
        : undefined
    ).toBe(16);

    // 4. Table Font size in Phone view writes phone.fontSize
    await canvas(page).locator('[data-block-id="table-1"]').click();
    const fontInput = ins.getByRole("spinbutton", { name: /Font size/u });
    await fontInput.fill("13");
    await fontInput.press("Enter");
    const afterTable = await currentValue(page);
    const tblBlock = afterTable.rows[0]?.columns[1]?.blocks[0];
    expect(
      tblBlock?.type === "table" ? tblBlock.props.phone?.fontSize : undefined
    ).toBe(13);
  });
});

test.describe("Format v5 UI — Check Mode Editable Plain Text", () => {
  test("switches Auto | Custom, edits plainText, updates char count, respects sample-values guard, resets in 1 undo step, and fixes plainText merge tags", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).mergeTags = [
        { label: "First name", name: "first_name", sample: "Ana" },
      ];
    });

    await openCheck(page);
    await canvas(page).getByRole("tab", { name: "Plain text" }).click();

    // Starts in Auto mode
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Auto" })
    ).toHaveAttribute("aria-pressed", "true");

    // Switch to Custom while Show sample values is on (default when mergeTags have samples)
    // -> stays read-only with a calm note so authors never save expanded samples
    await canvas(page)
      .getByRole("button", { exact: true, name: "Custom" })
      .click();
    await expect(canvas(page).getByTestId("plain-text-textarea")).toHaveCount(
      0
    );
    await expect(canvas(page).getByTestId("check-code")).toContainText(
      "Turn off sample values to edit custom plain text."
    );

    // Turn off Show sample values -> unlocks editable textarea seeded from auto plain text
    await canvas(page)
      .getByRole("switch", { name: "Show sample values" })
      .click();
    const textarea = canvas(page).getByTestId("plain-text-textarea");
    await expect(textarea).toBeVisible();
    await expect(textarea).toHaveValue(/Hello/u);

    // Custom mode subtitle shows "Your custom plain text" (not "Made from the email")
    await expect(canvas(page).getByTestId("check-code")).toContainText(
      "Your custom plain text."
    );
    await expect(canvas(page).getByTestId("check-code")).not.toContainText(
      "Made from the email"
    );

    // Edit custom plain text with an unknown merge tag -> updates value & Check catches it
    await textarea.fill("Custom greeting for {{unknown_tag}}!");
    await expect(canvas(page).getByTestId("plain-text-foot")).toContainText(
      "36 characters"
    );
    // Blur advances the undo session so subsequent edits undo independently
    await textarea.blur();
    await textarea.fill("X");
    await expect(canvas(page).getByTestId("plain-text-foot")).toContainText(
      "1 character"
    );
    await undoButton(page).click();
    const afterBlurUndo = await currentValue(page);
    expect(afterBlurUndo.settings.plainText).toBe(
      "Custom greeting for {{unknown_tag}}!"
    );

    // Fix button for unknown merge tag in plainText focuses Custom textarea
    await canvas(page).getByRole("tab", { name: "Inbox" }).click();
    const fixBtn = checkPanel(page)
      .locator("li", { hasText: "unknown_tag" })
      .getByRole("button", { name: "Fix" });
    await expect(fixBtn).toBeVisible();
    await fixBtn.click();
    await expect(canvas(page).getByTestId("plain-text-textarea")).toBeFocused();

    // Reset to auto clears plainText in 1 undo step
    await canvas(page).getByRole("button", { name: "Reset to auto" }).click();
    const afterReset = await currentValue(page);
    expect(afterReset.settings.plainText).toBeUndefined();
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Auto" })
    ).toHaveAttribute("aria-pressed", "true");

    // One undo restores custom plainText
    await undoButton(page).click();
    const afterUndo = await currentValue(page);
    expect(afterUndo.settings.plainText).toBe(
      "Custom greeting for {{unknown_tag}}!"
    );
  });
});

test.describe("Format v5 UI — WCAG 2.2 AA & Responsive Checks", () => {
  test("passes axe-core in Light & Dark themes on Desktop 1440px and Phone 390px with >= 16px mobile inputs and zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openBlank(page);
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).allowHtmlBlock = true;
    });
    await setValue(page, tableDoc());
    await canvas(page).locator('[data-block-id="table-1"]').click();

    // Desktop Light & Dark axe-core on Table
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page, undefined, { contrastOnly: true })).toEqual(
      []
    );
    await setTheme(page, "light");

    // Desktop Light & Dark axe-core on HTML Code mode
    await setValue(page, htmlDoc("<p>Hello world</p>"));
    await canvas(page).locator('[data-block-id="html-1"]').click();
    await canvas(page).getByTestId("html-preview").dblclick();
    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page, undefined, { contrastOnly: true })).toEqual(
      []
    );
    await setTheme(page, "light");

    // Phone 390px: zero horizontal overflow + >= 16px input font size + axe-core pass
    await page.setViewportSize(PHONE_VIEWPORT_V5);
    await canvas(page)
      .locator('[data-place="block"][data-block-id="html-1"]')
      .click();
    const dialog = canvas(page).getByTestId("html-code-sheet");
    if ((await dialog.count()) === 0) {
      await canvas(page).getByTestId("html-preview").dblclick();
    }
    await expect(dialog).toBeVisible();

    const fontSizePx = await dialog
      .getByTestId("html-code-textarea")
      .evaluate((el) =>
        Number(getComputedStyle(el).fontSize.replace("px", ""))
      );
    expect(fontSizePx).toBeGreaterThanOrEqual(16);

    const overflow = await canvas(page).evaluate((el) => {
      const frame = el.shadowRoot?.querySelector<HTMLElement>(".editor");
      return frame ? frame.scrollWidth - frame.clientWidth : 0;
    });
    expect(overflow).toBeLessThanOrEqual(1);

    expect(await violations(page)).toEqual([]);
    await setTheme(page, "dark");
    expect(await violations(page, undefined, { contrastOnly: true })).toEqual(
      []
    );
  });
});
