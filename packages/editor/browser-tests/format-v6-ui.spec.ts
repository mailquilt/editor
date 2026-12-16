import type { BlocksDocument, TestPersona } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/mailquilt-editor.js";
import {
  canvas,
  currentValue,
  morePanel,
  openTestPage,
  settle,
  setValue,
  test,
  violations,
} from "./helpers.js";

const checkAxe = async (page: Page) => {
  await settle(page);
  expect(await violations(page)).toStrictEqual([]);
};

const setTheme = async (page: Page, theme: "dark" | "light") => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await canvas(page).evaluate((el, next) => {
    (el as MailquiltEditor).theme = next;
  }, theme);
  await settle(page);
};

const dynamicDocument = (): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "b-hero",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { text: "Hello ", type: "text" },
                        {
                          attrs: { fallback: "there", name: "first_name" },
                          type: "mergeTag",
                        },
                        { text: "!", type: "text" },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
                level: 1,
              },
              type: "heading",
            },
            {
              id: "b-vip",
              props: {
                condition: {
                  match: "all",
                  rules: [{ field: "plan", operator: "equals", value: "pro" }],
                },
                content: {
                  content: [
                    {
                      content: [
                        {
                          text: "Pro VIP exclusive discount applied.",
                          type: "text",
                        },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "c-hero",
          props: {},
          width: 100,
        },
      ],
      id: "r-hero",
      props: {},
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "b-item",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { attrs: { name: "item.title" }, type: "mergeTag" },
                        { text: " — ", type: "text" },
                        { attrs: { name: "item.price" }, type: "mergeTag" },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "c-items",
          props: {},
          width: 100,
        },
      ],
      id: "r-items",
      props: {
        condition: {
          match: "all",
          rules: [{ field: "plan", operator: "equals", value: "pro" }],
        },
        loop: { collection: "order.items", itemAlias: "item" },
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "b-footer",
              props: {
                content: {
                  content: [
                    {
                      content: [{ text: "Legal footer copy.", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "c-footer",
          props: {},
          width: 100,
        },
      ],
      id: "r-footer",
      props: {
        lock: { content: true, design: true },
        syncedRowId: "brand-footer",
        syncedRowName: "Global Footer",
      },
    },
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader: "Your monthly digest",
    width: 600,
  },
  translations: {
    ar: {
      blocks: {
        "b-hero": {
          content: {
            content: [
              {
                content: [{ text: "مرحباً بكم!", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
      },
      direction: "rtl",
      preheader: "ملخصك الشهري",
    },
  },
  version: 7,
});

const PERSONAS: readonly TestPersona[] = [
  {
    id: "pro",
    name: "Pro VIP",
    values: {
      first_name: "Maya",
      order: {
        items: [
          { price: "$24", title: "Linen Scarf" },
          { price: "$48", title: "Wool Throw" },
        ],
      },
      plan: "pro",
    },
  },
  {
    id: "free",
    name: "Free User",
    values: { plan: "free" },
  },
];

test.describe("Format v6 UI — Dynamic Emails, Governance & Global", () => {
  test("renders zero extra v6 chrome when optional Host props are omitted", async ({
    page,
  }) => {
    await openTestPage(page);
    const simpleDoc: BlocksDocument = {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "b1",
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Plain email", type: "text" }],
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
          props: {},
        },
      ],
      settings: {
        backgroundColor: "#ffffff",
        fontFamily: "Arial, Helvetica, sans-serif",
        language: "en",
        preheader: "Plain preheader",
        width: 600,
      },
      version: 7,
    };
    await setValue(page, simpleDoc);
    await canvas(page).locator('[data-block-id="b1"]').click();
    await expect(canvas(page).getByTestId("locale-switcher")).toHaveCount(0);
    await expect(
      morePanel(page).getByTestId("inspector-condition")
    ).toHaveCount(0);
    await expect(morePanel(page).getByTestId("inspector-repeat")).toHaveCount(
      0
    );
    await expect(
      morePanel(page).getByTestId("inspector-protection")
    ).toHaveCount(0);
    await expect(
      morePanel(page).getByTestId("inspector-synced-row")
    ).toHaveCount(0);
  });

  test("shows flush architectural selection tab, Condition/Repeat progressive disclosure, Protection, and Synced Row controls", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, dynamicDocument());
    await canvas(page).evaluate((el, personas) => {
      const mq = el as MailquiltEditor;
      mq.personas = personas;
      mq.canLock = true;
      mq.canUnlock = true;
      mq.mergeTagSyntax = "liquid";
      mq.availableLocales = [{ code: "ar", direction: "rtl", label: "Arabic" }];
    }, PERSONAS);

    // Select the conditional + looping row — single flush tab, no competing Row tag
    await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).select({ rowId: "r-items" })
    );
    await expect(canvas(page).getByTestId("dyn-tab")).toHaveText(
      "plan = pro | order.items"
    );
    await expect(
      canvas(page).locator('[data-row-id="r-items"] > .row-tag')
    ).toBeHidden();
    await expect(
      morePanel(page).getByTestId("inspector-condition")
    ).toBeVisible();
    await expect(morePanel(page).getByTestId("inspector-repeat")).toBeVisible();
    await expect(
      morePanel(page).getByTestId("inspector-protection")
    ).toBeVisible();

    // Remove Repeat via minus toggle and verify document updates
    await morePanel(page).locator('[data-action="remove-repeat"]').click();
    const afterRemove = await currentValue(page);
    expect(afterRemove.rows[1]?.props.loop).toBeUndefined();

    // Select locked + synced footer row and detach copy
    await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).select({ rowId: "r-footer" })
    );
    await expect(canvas(page).getByTestId("dyn-meta")).toContainText("Synced");
    await expect(
      morePanel(page).getByTestId("inspector-synced-row")
    ).toBeVisible();
    await morePanel(page).locator('[data-action="synced-detach"]').click();
    const afterDetach = await currentValue(page);
    expect(afterDetach.rows[2]?.props.syncedRowId).toBeUndefined();

    // Accessibility check in light & dark themes
    await checkAxe(page);
    await setTheme(page, "dark");
    await checkAxe(page);
  });

  test(
    "switches locales with RTL canvas direction, Style LTR|RTL toggle, and Check Studio Persona + Syntax",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openTestPage(page);
      await setValue(page, dynamicDocument());
      await canvas(page).evaluate((el, personas) => {
        const mq = el as MailquiltEditor;
        mq.personas = personas;
        mq.mergeTagSyntax = "liquid";
        mq.availableLocales = [
          { code: "ar", direction: "rtl", label: "Arabic" },
        ];
      }, PERSONAS);

      // Switch to Arabic translation via topbar Locale switcher (also test Escape dismissal)
      await canvas(page).locator('[data-action="locale-switcher"]').click();
      await page.keyboard.press("Escape");
      await expect(canvas(page).locator(".locale-menu")).toHaveCount(0);
      await canvas(page).locator('[data-action="locale-switcher"]').click();
      await canvas(page).locator('[data-locale="ar"]').click();
      await expect(
        canvas(page).getByTestId("locale-context-strip")
      ).toBeVisible();
      await expect(canvas(page).getByTestId("email")).toHaveAttribute(
        "dir",
        "rtl"
      );
      await expect(canvas(page).getByTestId("email")).toContainText(
        "مرحباً بكم!"
      );
      const rtlAlign = await canvas(page)
        .locator('[data-block-id="b-hero"]')
        .evaluate((el) => getComputedStyle(el).textAlign);
      expect(rtlAlign).toBe("right");

      // Return to default locale
      await canvas(page).locator('[data-action="locale-back"]').click();
      await expect(
        canvas(page).getByTestId("locale-context-strip")
      ).toHaveCount(0);

      // Email Inspector LTR | RTL direction toggle
      const emailCrumb = canvas(page).locator('[data-action="crumb-email"]');
      if ((await emailCrumb.count()) > 0 && (await emailCrumb.isVisible())) {
        await emailCrumb.click();
      }
      await expect(canvas(page).getByTestId("style-direction")).toBeVisible();
      await canvas(page).locator('[data-action="style-direction-rtl"]').click();
      await expect(canvas(page).getByTestId("email")).toHaveAttribute(
        "dir",
        "rtl"
      );
      await canvas(page).locator('[data-action="style-direction-ltr"]').click();

      // Check Studio: Persona switcher + evaluation summary + ESP syntax selector
      await canvas(page).getByRole("tab", { name: "Check" }).click();
      await expect(
        canvas(page).getByTestId("check-persona-select")
      ).toBeVisible();
      await canvas(page).locator("#check-persona").selectOption("pro");
      await expect(
        canvas(page).getByTestId("persona-evaluation-summary")
      ).toContainText("Pro VIP");

      // HTML view ALWAYS exports clean ESP template syntax even while a Persona is active
      await canvas(page).getByRole("tab", { name: "HTML" }).click();
      await expect(
        canvas(page).getByTestId("check-syntax-select")
      ).toBeVisible();
      await expect(canvas(page).getByTestId("check-code")).toContainText(
        "{% for item in order.items %}"
      );

      await checkAxe(page);
    }
  );

  test("groups Merge Tag Picker options with group headings and preserves fallback", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).mergeTags = [
        {
          fallback: "there",
          group: "Subscriber",
          label: "First name",
          name: "first_name",
        },
        {
          group: "Order",
          label: "Order number",
          name: "order.number",
        },
      ];
    });
    const textBox = canvas(page).getByRole("textbox").first();
    await textBox.click();
    await textBox.pressSequentially("Hi {{");
    await expect(canvas(page).locator(".merge-tag-group")).toHaveCount(2);
    const fallbackInput = canvas(page).getByTestId("merge-tag-fallback-input");
    await expect(fallbackInput).toBeVisible();
    await fallbackInput.fill("friend");
    await fallbackInput.press("Enter");
    const doc = await currentValue(page);
    const firstBlock = doc.rows[0]?.columns[0]?.blocks[0];
    const json = JSON.stringify(firstBlock);
    expect(json).toContain('"name":"first_name"');
    expect(json).toContain('"fallback":"friend"');
  });

  test(
    "reverts ProseMirror text when editing a content-locked block without canUnlock",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openTestPage(page);
      await setValue(page, dynamicDocument());
      await canvas(page).evaluate((el) => {
        const mq = el as MailquiltEditor;
        mq.canLock = true;
        mq.canUnlock = false;
      });
      const footerBlock = canvas(page).locator('[data-block-id="b-footer"]');
      const footerTextbox = footerBlock.getByRole("textbox");
      await footerTextbox.click();
      await footerTextbox.pressSequentially(" TAMPERED");
      await expect(footerTextbox).not.toContainText("TAMPERED");
      await expect(footerTextbox).toContainText("Legal footer copy.");
    }
  );

  test(
    "renders phone Inspector bottom sheet with >= 16px inputs, RTL canvas, and zero WCAG violations",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.setViewportSize({ height: 844, width: 390 });
      await openTestPage(page);
      await setValue(page, dynamicDocument());
      await canvas(page).evaluate((el, personas) => {
        const mq = el as MailquiltEditor;
        mq.personas = personas;
        mq.canLock = true;
        mq.canUnlock = true;
        mq.mergeTagSyntax = "liquid";
        mq.availableLocales = [
          { code: "ar", direction: "rtl", label: "Arabic" },
        ];
      }, PERSONAS);
      await canvas(page).evaluate((el) =>
        (el as MailquiltEditor).select({ rowId: "r-items" })
      );
      await canvas(page).locator('[data-action="more"]').click();
      await expect(
        morePanel(page).getByTestId("inspector-condition")
      ).toBeVisible();
      const inputFontSize = await morePanel(page)
        .locator(".dyn-input")
        .first()
        .evaluate((el) => Number(getComputedStyle(el).fontSize.slice(0, -2)));
      expect(inputFontSize).toBeGreaterThanOrEqual(16);
      await checkAxe(page);
      // Close Inspector sheet and verify phone top-menu Locale Switcher reaches Arabic RTL
      await morePanel(page).getByRole("button", { name: "Done" }).click();
      await canvas(page).locator('[data-place="topMenuButton"]').click();
      await expect(
        canvas(page).getByTestId("phone-locale-switcher")
      ).toBeVisible();
      await canvas(page)
        .getByTestId("phone-locale-switcher")
        .locator('[data-locale="ar"]')
        .click();
      await expect(canvas(page).getByTestId("email")).toHaveAttribute(
        "dir",
        "rtl"
      );
    }
  );
});
