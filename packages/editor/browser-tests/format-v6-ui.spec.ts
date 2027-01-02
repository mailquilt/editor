import type { BlocksDocument, TestPersona } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/mailquilt-editor.js";
import type { MailquiltShell } from "../src/mailquilt-shell.js";
import {
  canvas,
  currentValue,
  morePanel,
  openBlank,
  openTestPage,
  settle,
  setValue,
  test,
  violations,
} from "./helpers.js";

const checkAxe = async (page: Page, contrastOnly = false) => {
  await settle(page);
  expect(await violations(page, undefined, { contrastOnly })).toStrictEqual([]);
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
  test("shows flush architectural selection tab, Condition/Repeat progressive disclosure, Protection, and Synced Row controls", async ({
    page,
  }) => {
    await openBlank(page);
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

    // Select locked + synced footer row, push updateSyncedRow with version, then detach copy
    await canvas(page).evaluate((el) => {
      const updates: unknown[] = [];
      (window as unknown as { __syncedUpdates: unknown[] }).__syncedUpdates =
        updates;
      (el as MailquiltEditor).updateSyncedRow = (detail) => {
        updates.push(detail);
      };
      (el as MailquiltEditor).select({ rowId: "r-footer" });
    });
    await expect(canvas(page).getByTestId("dyn-meta")).toContainText("Synced");
    await expect(
      morePanel(page).getByTestId("inspector-synced-row")
    ).toBeVisible();
    await morePanel(page).locator('[data-action="synced-update-all"]').click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                __syncedUpdates: {
                  row: { id: string };
                  syncedRowId: string;
                  version: number;
                }[];
              }
            ).__syncedUpdates
        )
      )
      .toMatchObject([
        {
          row: { id: "r-footer" },
          syncedRowId: "brand-footer",
          version: 7,
        },
      ]);
    await morePanel(page).locator('[data-action="synced-detach"]').click();
    const afterDetach = await currentValue(page);
    expect(afterDetach.rows[2]?.props.syncedRowId).toBeUndefined();

    // Accessibility check in light & dark themes
    await checkAxe(page);
    await setTheme(page, "dark");
    await checkAxe(page, true);
  });

  test("switches locales with RTL canvas direction, Style LTR|RTL toggle, and Check Studio Persona + Syntax", async ({
    page,
  }) => {
    await openBlank(page);
    await setValue(page, dynamicDocument());
    await canvas(page).evaluate((el, personas) => {
      const mq = el as MailquiltEditor;
      mq.personas = personas;
      mq.mergeTagSyntax = "liquid";
      mq.availableLocales = [{ code: "ar", direction: "rtl", label: "Arabic" }];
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
    await expect(canvas(page).getByTestId("email")).toContainText("مرحباً بكم!");
    const rtlAlign = await canvas(page)
      .locator('[data-block-id="b-hero"]')
      .evaluate((el) => getComputedStyle(el).textAlign);
    expect(rtlAlign).toBe("right");

    // Return to default locale
    await canvas(page).locator('[data-action="locale-back"]').click();
    await expect(canvas(page).getByTestId("locale-context-strip")).toHaveCount(
      0
    );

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
    await expect(canvas(page).getByTestId("check-syntax-select")).toBeVisible();
    await expect(canvas(page).getByTestId("check-code")).toContainText(
      "{% for item in order.items %}"
    );

    await checkAxe(page);
  });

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
      await openBlank(page);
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
      await openBlank(page);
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

  test("deduplicates default locale, isolates labels with <bdi>, scrolls 40 locales, and respects hideLocaleSwitcher", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 720, width: 1280 });
    await openBlank(page);
    await setValue(page, dynamicDocument());
    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      mq.availableLocales = [
        { code: "en", isDefault: true, label: "English" },
        { code: "fr", label: "Français" },
        { code: "ar", direction: "rtl", label: "العربية" },
      ];
    });

    // 1. Full list with isDefault shows 3 unique options with <bdi> isolation.
    await canvas(page).locator('[data-action="locale-switcher"]').click();
    const options = canvas(page).locator(".locale-menu .locale-option");
    await expect(options).toHaveCount(3);
    await expect(
      canvas(page).locator('.locale-option[data-locale="default"] bdi')
    ).toHaveAttribute("dir", "ltr");
    await expect(
      canvas(page).locator('.locale-option[data-locale="ar"] bdi')
    ).toHaveAttribute("dir", "rtl");

    // Select Arabic -> trigger and active locale context strip wrap labels in <bdi dir="rtl">.
    await canvas(page).locator('.locale-option[data-locale="ar"]').click();
    await expect(
      canvas(page).locator('[data-action="locale-switcher"] bdi')
    ).toHaveAttribute("dir", "rtl");
    const stripBdi = canvas(page)
      .getByTestId("locale-context-strip")
      .locator("bdi");
    await expect(stripBdi).toHaveCount(2);
    await expect(stripBdi.first()).toHaveAttribute("dir", "rtl");
    await expect(stripBdi.last()).toHaveAttribute("dir", "rtl");

    // Select English (default) -> edits base document and never writes translations.en.
    await canvas(page).locator('[data-action="locale-switcher"]').click();
    await canvas(page).locator('.locale-option[data-locale="default"]').click();
    await expect(canvas(page).getByTestId("locale-context-strip")).toHaveCount(
      0
    );
    const activeAfterDefault = await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).getLocale()
    );
    expect(activeAfterDefault).toBeUndefined();
    const heading = canvas(page).locator('[data-block-id="b-hero"]');
    await heading.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Updated");
    const afterBaseEdit = await currentValue(page);
    expect(afterBaseEdit.translations?.en).toBeUndefined();

    // 2. Phone menu wraps locale labels in <bdi>.
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).exitTextEditing();
    });
    await page.setViewportSize({ height: 844, width: 390 });
    await canvas(page).locator('[data-place="topMenuButton"]').click();
    await expect(
      canvas(page).locator(
        '[data-testid="phone-locale-switcher"] [data-locale="default"] bdi'
      )
    ).toHaveAttribute("dir", "ltr");
    await expect(
      canvas(page).locator(
        '[data-testid="phone-locale-switcher"] [data-locale="ar"] bdi'
      )
    ).toHaveAttribute("dir", "rtl");
    await page.keyboard.press("Escape");

    // 3. Scrollable .locale-menu with 40 locales stays bounded with no horizontal overflow.
    await page.setViewportSize({ height: 720, width: 1280 });
    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      mq.availableLocales = Array.from({ length: 40 }, (_, index) => ({
        code: `loc-${index + 1}`,
        direction: index % 5 === 0 ? "rtl" : "ltr",
        label: index % 5 === 0 ? `العربية ${index + 1}` : `Locale ${index + 1}`,
      }));
    });
    await canvas(page).locator('[data-action="locale-switcher"]').click();
    const menuMetrics = await canvas(page)
      .locator(".locale-menu")
      .evaluate((menu) => {
        const rect = menu.getBoundingClientRect();
        const style = getComputedStyle(menu);
        return {
          bottom: rect.bottom,
          clientHeight: menu.clientHeight,
          clientWidth: menu.clientWidth,
          height: rect.height,
          overflowY: style.overflowY,
          overscrollBehavior: style.overscrollBehavior,
          scrollHeight: menu.scrollHeight,
          scrollWidth: menu.scrollWidth,
          viewportHeight: window.innerHeight,
        };
      });
    expect(menuMetrics.overflowY).toBe("auto");
    expect(menuMetrics.overscrollBehavior).toBe("contain");
    expect(menuMetrics.height).toBeLessThanOrEqual(320);
    expect(menuMetrics.bottom).toBeLessThanOrEqual(menuMetrics.viewportHeight);
    expect(menuMetrics.scrollHeight).toBeGreaterThan(menuMetrics.clientHeight);
    expect(menuMetrics.scrollWidth).toBeLessThanOrEqual(
      menuMetrics.clientWidth
    );

    // 4. hideLocaleSwitcher (prop & attribute) hides desktop and phone switchers while keeping setLocale & strip.
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).hideLocaleSwitcher = true;
    });
    await expect(canvas(page)).toHaveAttribute("hide-locale-switcher", "");
    await expect(canvas(page).getByTestId("locale-switcher")).toHaveCount(0);
    await expect(canvas(page).locator(".locale-menu")).toHaveCount(0);

    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).setLocale("loc-1");
    });
    await expect(
      canvas(page).getByTestId("locale-context-strip")
    ).toBeVisible();
    await canvas(page).locator('[data-action="locale-back"]').click();
    await expect(canvas(page).getByTestId("locale-context-strip")).toHaveCount(
      0
    );

    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).hideLocaleSwitcher = false;
      el.setAttribute("hide-locale-switcher", "");
    });
    await expect(canvas(page).getByTestId("locale-switcher")).toHaveCount(0);
    await page.setViewportSize({ height: 844, width: 390 });
    await canvas(page).locator('[data-place="topMenuButton"]').click();
    await expect(canvas(page).getByTestId("phone-locale-switcher")).toHaveCount(
      0
    );
    await page.keyboard.press("Escape");

    // 5. Only the default entry hides the switcher cleanly when there are no translations.
    await page.setViewportSize({ height: 720, width: 1280 });
    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      el.removeAttribute("hide-locale-switcher");
      mq.availableLocales = [{ code: "en", isDefault: true, label: "English" }];
    });
    await setValue(page, { ...dynamicDocument(), translations: undefined });
    await expect(canvas(page).getByTestId("locale-switcher")).toHaveCount(0);

    // 6. <mailquilt-shell> forwards hideLocaleSwitcher / hide-locale-switcher while keeping setLocale and strip.
    await page.evaluate(async (doc) => {
      const shell = document.createElement("mailquilt-shell") as MailquiltShell;
      shell.availableLocales = [
        { code: "en", isDefault: true, label: "English" },
        { code: "ar", direction: "rtl", label: "العربية" },
      ];
      shell.setAttribute("hide-locale-switcher", "");
      shell.value = doc;
      document.body.append(shell);
      await shell.updateComplete;
      shell.setLocale("ar");
      await shell.updateComplete;
      (window as unknown as { __testShell: MailquiltShell }).__testShell =
        shell;
    }, dynamicDocument());
    const shellCounts = await page.evaluate(async () => {
      const shell = (window as unknown as { __testShell: MailquiltShell })
        .__testShell;
      const inner = shell.shadowRoot?.querySelector("mailquilt-editor");
      await inner?.updateComplete;
      const result = {
        activeLocale: shell.getLocale(),
        attr: shell.hasAttribute("hide-locale-switcher"),
        desktopSwitcher:
          inner?.shadowRoot?.querySelectorAll('[data-testid="locale-switcher"]')
            .length ?? -1,
        stripCount:
          inner?.shadowRoot?.querySelectorAll(
            '[data-testid="locale-context-strip"]'
          ).length ?? -1,
      };
      shell.remove();
      return result;
    });
    expect(shellCounts).toStrictEqual({
      activeLocale: "ar",
      attr: true,
      desktopSwitcher: 0,
      stripCount: 1,
    });
  });
});
