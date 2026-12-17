import { AxeBuilder } from "@axe-core/playwright";
import { createHtmlEmail, richText } from "@mailquilt/core";
import { expect } from "@playwright/test";

import type {
  MailquiltEditor,
  MailquiltSelectionChangeEvent,
  MailquiltShell,
  MailquiltViewChangeEvent,
} from "../src/index.js";
import {
  addBlock,
  canvas,
  checkPanel,
  currentValue,
  morePanel,
  openBlank,
  openCheck,
  openRowsDrawer,
  openTestPage,
  PHONE_VIEWPORT,
  selectRow,
  settle,
  setValue,
  sheet,
  test,
  textBlock,
  topMenuButton,
} from "./helpers.js";

test.describe("1.0.0 extensibility, imperative controls, readOnly, hideTopBar, slots & Custom Blocks v2", () => {
  test("renders zero optional-feature UI and loads zero HTML code editor chunks when optional Host props are omitted", async ({
    page,
  }) => {
    const requestedUrls: string[] = [];
    page.on("request", (req) => {
      requestedUrls.push(req.url());
    });

    await page.setViewportSize({ height: 1000, width: 1440 });
    await openTestPage(page);
    await settle(page);

    // Full HTML Mode (allowHtmlMode omitted): zero controls and zero lazy editor chunk.
    await expect(canvas(page).getByTestId("switch-to-html")).toHaveCount(0);
    await expect(canvas(page).getByTestId("html-mode-workspace")).toHaveCount(
      0
    );
    expect(requestedUrls.some((url) => url.includes("html-code-editor"))).toBe(
      false
    );

    // Collaboration & comments (presence/comments/createComment omitted): zero chrome.
    await expect(canvas(page).getByTestId("presence-stack")).toHaveCount(0);
    await expect(canvas(page).getByTestId("comments-toggle")).toHaveCount(0);
    await expect(canvas(page).getByTestId("comment-pin")).toHaveCount(0);
    await expect(canvas(page).getByTestId("peer-pill")).toHaveCount(0);
    await expect(canvas(page).getByTestId("comments-panel")).toHaveCount(0);

    // Visual AI (ai omitted): zero Studio chrome or inline Rewrite button.
    await expect(canvas(page).getByTestId("ai-toggle")).toHaveCount(0);
    await expect(canvas(page).getByTestId("ai-drawer")).toHaveCount(0);
    await expect(canvas(page).getByTestId("ai-diff-ribbon")).toHaveCount(0);

    await textBlock(page).click();
    await expect(canvas(page).getByTestId("format-ai-rewrite")).toHaveCount(0);

    // Format v6 dynamic/governance chrome (availableLocales/personas/canLock omitted).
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

    // Close text format bar before hovering Row 1, then verify Save Row UI is omitted on desktop.
    await page.keyboard.press("Escape");
    await selectRow(page, 1);
    await expect(
      morePanel(page).getByRole("button", { name: "Save Row" })
    ).toHaveCount(0);
    await expect(canvas(page).getByTestId("save-row-popover")).toHaveCount(0);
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

    await openRowsDrawer(page);
    await expect(
      canvas(page)
        .getByTestId("rows-list")
        .getByRole("button", { name: /Save Row/u })
    ).toHaveCount(0);

    // Media Library & pickImage omitted: Image block renders zero library/picker triggers.
    await addBlock(page, "Image");
    await expect(
      canvas(page).getByRole("group", { name: /Image Block/u })
    ).toBeVisible();
    await expect(
      canvas(page).getByRole("button", { name: "Choose from library" })
    ).toHaveCount(0);
    await expect(
      canvas(page).getByRole("button", { name: "Choose image" })
    ).toHaveCount(0);
    await expect(canvas(page).getByTestId("canvas-choose-image")).toHaveCount(
      0
    );

    // Simple mode and Check mode render zero AI controls.
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.preset = "simple";
      await editor.updateComplete;
    });
    await expect(canvas(page).getByTestId("ai-toggle")).toHaveCount(0);

    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.preset = "studio";
      await editor.updateComplete;
    });
    await openCheck(page);
    await expect(canvas(page).getByTestId("ai-fix-problem")).toHaveCount(0);

    // Phone viewport renders zero AI or Save Row controls.
    await page.setViewportSize(PHONE_VIEWPORT);
    await canvas(page).getByRole("tab", { name: "Edit" }).click();
    await settle(page);
    await expect(canvas(page).getByTestId("ai-toggle")).toHaveCount(0);
    await expect(topMenuButton(page)).toBeVisible();
    await topMenuButton(page).click();
    await sheet(page, "More").getByRole("button", { name: /Rows/u }).click();
    await expect(sheet(page, "Rows")).toBeVisible();
    await expect(
      sheet(page, "Rows").getByRole("button", { name: /Save Row/u })
    ).toHaveCount(0);

    expect(requestedUrls.some((url) => url.includes("html-code-editor"))).toBe(
      false
    );
  });

  test("imperative undo/redo/applyAll/mode/device + mq-selection-change & mq-view-change work on <mailquilt-editor>", async ({
    page,
  }) => {
    await openTestPage(page);

    const events = await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      const selections: unknown[] = [];
      const views: unknown[] = [];
      editor.addEventListener("mq-selection-change", (e) => {
        selections.push((e as MailquiltSelectionChangeEvent).detail.selection);
      });
      editor.addEventListener("mq-view-change", (e) => {
        views.push((e as MailquiltViewChangeEvent).detail);
      });

      const doc = editor.value;
      if (!doc || doc.kind !== "blocks") {
        throw new Error("Expected blocks doc");
      }
      const colId = doc.rows[0]?.columns[0]?.id ?? "";
      const firstId = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

      // applyAll collapses two Commands into one undo step
      const batch = editor.applyAll([
        {
          blockId: firstId,
          props: { color: "#112233" },
          type: "updateBlockProps",
        },
        {
          blockType: "divider",
          columnId: colId,
          index: 1,
          type: "insertBlock",
        },
      ]);
      await editor.updateComplete;

      const afterBatchUndo = editor.canUndo;
      editor.select({ blockId: firstId });
      await editor.updateComplete;

      editor.setDevice("phone");
      await editor.updateComplete;
      const device = editor.getDevice();

      editor.setMode("check");
      await editor.updateComplete;
      const mode = editor.getMode();

      editor.setMode("edit");
      await editor.updateComplete;

      const didUndo = editor.undo();
      await editor.updateComplete;
      const canRedoAfterUndo = editor.canRedo;
      const didRedo = editor.redo();
      await editor.updateComplete;

      return {
        afterBatchUndo,
        batchOk: batch.ok,
        canRedoAfterUndo,
        device,
        didRedo,
        didUndo,
        mode,
        selections,
        views,
      };
    });

    expect(events.batchOk).toBe(true);
    expect(events.afterBatchUndo).toBe(true);
    expect(events.device).toBe("phone");
    expect(events.mode).toBe("check");
    expect(events.didUndo).toBe(true);
    expect(events.canRedoAfterUndo).toBe(true);
    expect(events.didRedo).toBe(true);
    expect(events.selections.length).toBeGreaterThanOrEqual(1);
    expect(events.views.length).toBeGreaterThanOrEqual(2);
  });

  test("applyHtml() and subscribeHtmlOperations() stream Full HTML Mode edits", async ({
    page,
  }) => {
    await openBlank(page);
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).allowHtmlMode = true;
    });
    await setValue(page, createHtmlEmail({ html: "<p>Initial</p>" }));

    const result = await canvas(page).evaluate((el) => {
      const editor = el as MailquiltEditor;
      const streamed: number[] = [];
      const stop = editor.subscribeHtmlOperations((ops) => {
        streamed.push(ops.length);
      });
      const res = editor.applyHtml({ html: "<p>Updated</p>", type: "setHtml" });
      const undone = editor.undo();
      stop();
      return {
        html: editor.value?.kind === "html" ? editor.value.html : "",
        ok: res.ok,
        streamed,
        undone,
      };
    });

    expect(result.ok).toBe(true);
    expect(result.undone).toBe(true);
    expect(result.html).toBe("<p>Initial</p>");
    expect(result.streamed).toEqual([1, 1]);
  });

  test("presets locks preset switcher, hideTopBar hides top bar cleanly with zero axe violations, and readOnly gates UI edits while allowing apply()", async ({
    page,
  }) => {
    await openTestPage(page);

    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.presets = ["simple"];
      editor.preset = "simple";
      await editor.updateComplete;
    });
    await expect(page.getByTestId("preset-switch")).toHaveCount(0);

    // Enable hideTopBar and check WCAG / no dangling aria-labelledby
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.hideTopBar = true;
      await editor.updateComplete;
    });
    await expect(canvas(page).locator('[part="top-bar"]')).toHaveCount(0);
    const axe = await new AxeBuilder({ page })
      .include("mailquilt-editor")
      .analyze();
    expect(axe.violations).toEqual([]);

    // Enable readOnly: ProseMirror is non-editable, left rail is hidden, programmatic apply() still works
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.hideTopBar = false;
      editor.presets = ["studio", "simple"];
      editor.preset = "studio";
      editor.readOnly = true;
      await editor.updateComplete;
    });
    await expect(page.getByTestId("left-rail")).toBeHidden();
    const editable = await textBlock(page)
      .first()
      .evaluate((el) => el.getAttribute("contenteditable"));
    expect(editable).toBe("false");

    const doc = await currentValue(page);
    const firstId = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    const nextContent = richText("Updated programmatically");
    const applied = await canvas(page).evaluate(
      (el, { content, id }) =>
        (el as MailquiltEditor).apply({
          blockId: id,
          props: { content },
          type: "updateBlockProps",
        }),
      { content: nextContent, id: firstId }
    );
    expect(applied.ok).toBe(true);
    await expect(textBlock(page).first()).toHaveText(
      "Updated programmatically"
    );
  });

  test("Custom Blocks v2 supports group, when, async actions, and custom:<type> in left rail", async ({
    page,
  }) => {
    await openTestPage(page);

    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.customBlocks = [
        {
          actions: [
            {
              id: "pick-catalog",
              label: "Pick from catalog",
              run: () =>
                Promise.resolve({
                  badge: "Bestseller",
                  showBadge: true,
                  title: "Kenya AA",
                }),
            },
          ],
          defaults: { badge: "", showBadge: false, title: "Default Roast" },
          fields: [
            { group: "Content", key: "title", label: "Title", type: "text" },
            {
              group: "Badge",
              key: "showBadge",
              label: "Show badge",
              type: "toggle",
            },
            {
              group: "Badge",
              key: "badge",
              label: "Badge text",
              type: "text",
              when: (props: Record<string, unknown>) =>
                Boolean(props.showBadge),
            },
          ],
          label: "Product card",
          renderHtml: (props: Record<string, unknown>) =>
            `<div><strong>${String(props.title ?? "")}</strong>${props.showBadge ? `<span>${String(props.badge ?? "")}</span>` : ""}</div>`,
          type: "product-card",
        },
      ];
      editor.blocks = ["text", "custom:product-card"];
      await editor.updateComplete;
    });

    // Custom block appears directly in left rail
    const railButton = page.locator('[data-custom-type="product-card"]');
    await expect(railButton).toBeVisible();
    await railButton.click();

    // Group headings render; conditional "Badge text" is hidden while showBadge is false
    const inspector = page.getByTestId("custom-block-inspector");
    await expect(inspector).toBeVisible();
    await expect(inspector.getByText("Content")).toBeVisible();
    await expect(inspector.getByLabel("Badge text")).toHaveCount(0);

    // Running the async action updates props atomically in 1 undo step and reveals "Badge text"
    await inspector.getByRole("button", { name: "Pick from catalog" }).click();
    await expect(inspector.getByLabel("Badge text")).toHaveValue("Bestseller");
    await expect(inspector.getByLabel("Title")).toHaveValue("Kenya AA");

    const undone = await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).undo()
    );
    expect(undone).toBe(true);
    await expect(inspector.getByLabel("Title")).toHaveValue("Default Roast");
    await expect(inspector.getByLabel("Badge text")).toHaveCount(0);
  });

  test("inspector-start, inspector-end, left-rail-end, and canvas-empty slots render cleanly and <mailquilt-shell> forwards parts and slots", async ({
    page,
  }) => {
    await openTestPage(page);
    await canvas(page).evaluate(async (el) => {
      const start = document.createElement("div");
      start.slot = "inspector-start";
      start.textContent = "Host Inspector Start";
      const end = document.createElement("div");
      end.slot = "inspector-end";
      end.textContent = "Host Inspector End";
      el.append(start, end);
      await (el as MailquiltEditor).updateComplete;
    });

    await expect(page.getByText("Host Inspector Start")).toBeVisible();
    await expect(page.getByText("Host Inspector End")).toBeVisible();

    // Check parts exist on editor
    for (const part of ["workspace", "canvas", "left-rail", "inspector"]) {
      await expect(canvas(page).locator(`[part="${part}"]`)).toBeVisible();
    }

    // Check <mailquilt-shell> forwards undo/redo/parts and preserves default empty-canvas fallback
    await page.setContent(`
      <div style="height: 700px">
        <mailquilt-shell id="sh"></mailquilt-shell>
      </div>
    `);
    await page.evaluate(async () => {
      const sh = document.querySelector("#sh") as MailquiltShell;
      sh.value = {
        kind: "blocks",
        rows: [],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, sans-serif",
          width: 600,
        },
        version: 7,
      };
      await sh.updateComplete;
    });
    await expect(page.getByTestId("start-row")).toBeVisible();
    const exportParts = await page.evaluate(() => {
      const sh = document.querySelector("#sh") as MailquiltShell;
      return sh.shadowRoot
        ?.querySelector("mailquilt-editor")
        ?.getAttribute("exportparts");
    });
    expect(exportParts).toContain("inspector");
    expect(exportParts).not.toContain("frame");
  });

  test("imperative panel methods (openAddPanel/closeAddPanel/openComments/closeComments/openHtmlSwitch) and stable richTextPlugins work cleanly", async ({
    page,
  }) => {
    await openTestPage(page);

    // openAddPanel / closeAddPanel
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.openAddPanel();
      await editor.updateComplete;
    });
    await expect(page.getByTestId("add-panel")).toBeVisible();
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.closeAddPanel();
      await editor.updateComplete;
    });
    await expect(page.getByTestId("add-panel")).toHaveCount(0);

    // openComments / closeComments
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.createComment = () => {};
      editor.openComments();
      await editor.updateComplete;
    });
    await expect(page.getByTestId("comments-panel")).toBeVisible();
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.closeComments();
      await editor.updateComplete;
    });
    await expect(page.getByTestId("comments-panel")).toHaveCount(0);

    // openHtmlSwitch opens the HTML mode confirmation dialog when allowHtmlMode is true
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.allowHtmlMode = true;
      editor.openHtmlSwitch();
      await editor.updateComplete;
    });
    await expect(page.getByTestId("html-switch-dialog")).toBeVisible();
    await page.keyboard.press("Escape");

    // Inline richTextPlugins function replacement does not destroy/remount ProseMirror views
    const mountCount = await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      let mounts = 0;
      editor.richTextPlugins = () => {
        mounts += 1;
        return [];
      };
      await editor.updateComplete;
      // Passing a fresh inline function reference should NOT remount existing views
      editor.richTextPlugins = () => {
        mounts += 1;
        return [];
      };
      await editor.updateComplete;
      return mounts;
    });
    expect(mountCount).toBe(1);
  });

  test("readOnly disables Inspector inputs and closes mutating overlays; hideEmailStyle hides AI Match brand and style Check fixes while keeping direction fixable", async ({
    page,
  }) => {
    await openTestPage(page);

    // Open Add panel, then toggle readOnly -> Add panel closes & Inspector inputs become disabled
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.openAddPanel();
      await editor.updateComplete;
    });
    await expect(page.getByTestId("add-panel")).toBeVisible();

    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.readOnly = true;
      await editor.updateComplete;
    });
    await expect(page.getByTestId("add-panel")).toHaveCount(0);
    // Pressing `/` in readOnly must not reopen the Add panel
    await page.keyboard.press("/");
    await expect(page.getByTestId("add-panel")).toHaveCount(0);
    const disabledFieldsets = await canvas(page)
      .getByTestId("more-panel")
      .locator("fieldset[disabled]")
      .count();
    expect(disabledFieldsets).toBeGreaterThan(0);

    // Full HTML Mode in readOnly renders preview-only without editable code card or switch button
    const lockedHtml = createHtmlEmail({ html: "<p>Locked HTML</p>" });
    await canvas(page).evaluate(async (el, doc) => {
      const editor = el as MailquiltEditor;
      editor.allowHtmlMode = true;
      editor.value = doc;
      await editor.updateComplete;
    }, lockedHtml);
    await expect(
      canvas(page).locator('[data-action="switch-to-blocks"]')
    ).toHaveCount(0);
    await expect(canvas(page).locator(".html-cm-host")).toHaveCount(0);

    // Toggle back to editable + hideEmailStyle: AI hides Match brand tab, Check hides brand style fixes, keeps RTL direction fix
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.readOnly = false;
      editor.hideEmailStyle = true;
      editor.ai = {
        editEmail: () => Promise.resolve({ commands: [], ok: true }),
        extractEmailStyle: () =>
          Promise.resolve({
            ok: true,
            rationale: "Stub",
            style: {},
          }),
        generateEmail: () => Promise.resolve({ ok: false, reason: "stub" }),
        insertRow: () => Promise.resolve({ ok: false, reason: "stub" }),
        rewriteText: () => Promise.resolve({ ok: false, reason: "stub" }),
      } as unknown as MailquiltEditor["ai"];
      editor.brand = {
        colors: [{ name: "Brand", value: "#112233" }],
        fonts: ["Georgia"],
      };
      editor.value = {
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "ar-text",
                    props: {
                      content: {
                        content: [
                          {
                            content: [{ text: "مرحبا", type: "text" }],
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
          direction: "ltr",
          fontFamily: "Arial, Helvetica, sans-serif",
          language: "ar",
          preheader: "تحديث",
          width: 600,
        },
        version: 7,
      };
      await editor.updateComplete;
      editor.openAi();
      await editor.updateComplete;
    });
    await expect(canvas(page).getByTestId("ai-prompt")).toBeVisible();
    await expect(canvas(page).getByTestId("ai-mode-style")).toHaveCount(0);

    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.setMode("check");
      await editor.updateComplete;
    });
    const panel = checkPanel(page);
    await expect(
      panel.locator('[data-problem-code="rtl-direction-mismatch"]')
    ).toBeVisible();
    await expect(
      panel.locator(
        '[data-problem-code="rtl-direction-mismatch"] [data-action="apply-check-fix"]'
      )
    ).toBeVisible();
    await expect(
      panel.locator('[data-problem-code="brand-font"] button')
    ).toHaveCount(0);
    await expect(
      panel.locator('[data-problem-code="brand-color"] button')
    ).toHaveCount(0);
  });

  test("preserves translations on slash insert and remote primary edits, keeps Check preview links in-frame, scopes Custom Block draft Escape, keeps UI synced on subscriber error, clears events on value=null, and keeps phone readOnly dock tabbable", async ({
    page,
  }) => {
    await openTestPage(page);

    // 1. Remote primary edit while viewing a translation keeps the translated TextBlockView intact,
    // and Simple-mode `/` slash insert updates only the active translation.
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.availableLocales = [
        { code: "en", label: "English" },
        { code: "fr", label: "Français" },
      ];
      editor.preset = "simple";
      editor.value = {
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "t1",
                    props: {
                      content: {
                        content: [
                          {
                            content: [{ text: "Hello English", type: "text" }],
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
          width: 600,
        },
        translations: {
          fr: {
            blocks: {
              t1: {
                content: {
                  content: [
                    {
                      content: [{ text: "Bonjour", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
            },
          },
        },
        version: 7,
      };
      await editor.updateComplete;
      editor.setLocale("fr");
      await editor.updateComplete;
      const remoteResult = editor.applyRemote([
        {
          blockId: "t1",
          previousProps: {
            content: {
              content: [
                {
                  content: [{ text: "Hello English", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Updated English", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "setProps",
        },
      ]);
      if (!remoteResult.ok) {
        throw new Error(remoteResult.reason);
      }
      await editor.updateComplete;
    });
    await expect(textBlock(page).first()).toHaveText("Bonjour");

    // Type `/button` + Enter inside the French view -> primary English stays "Updated English"
    await textBlock(page).first().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" /button");
    await expect(canvas(page).getByTestId("slash-menu")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("latest-document")).toContainText('"button"');
    const afterSlash = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value as {
        rows: {
          columns: {
            blocks: {
              props: {
                content?: { content: { content?: { text?: string }[] }[] };
              };
              type: string;
            }[];
          }[];
        }[];
        translations?: {
          fr?: {
            blocks?: Record<
              string,
              { content?: { content: { content?: { text?: string }[] }[] } }
            >;
          };
        };
      };
      return {
        blockTypes: val.rows[0]?.columns[0]?.blocks.map((b) => b.type),
        enText:
          val.rows[0]?.columns[0]?.blocks[0]?.props.content?.content[0]
            ?.content?.[0]?.text,
        frText:
          val.translations?.fr?.blocks?.t1?.content?.content[0]?.content?.[0]
            ?.text,
      };
    });
    expect(afterSlash).toStrictEqual({
      blockTypes: ["text", "button"],
      enText: "Updated English",
      frText: "Bonjour",
    });

    // 2. Check Mode inbox preview iframe keeps href intact and prevents in-frame navigation on click.
    await setValue(page, {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "h1",
                  props: {
                    html: '<p><a href="https://example.com/check-link">Check Link</a></p>',
                  },
                  type: "html",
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
        preheader: "Preview",
        width: 600,
      },
      version: 7,
    });
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.preset = "studio";
      editor.setLocale(undefined);
      editor.allowHtmlBlock = true;
      editor.setMode("check");
      await editor.updateComplete;
    });
    const inboxLink = canvas(page)
      .locator("iframe.inbox-email")
      .first()
      .contentFrame()
      .getByRole("link", { name: "Check Link" });
    await expect(inboxLink).toHaveAttribute(
      "href",
      "https://example.com/check-link"
    );
    await inboxLink.click();
    await expect(inboxLink).toBeVisible();

    // 3. Subscriber exception in applyRemote() still emits mq-change, and value = null emits cleared events.
    const eventCheck = await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.setMode("edit");
      await editor.updateComplete;
      editor.select({ blockId: "h1" });
      await editor.updateComplete;

      let changeCount = 0;
      let clearedSelection: unknown = "unset";
      let clearedPresence: unknown = "unset";
      editor.addEventListener("mq-change", () => {
        changeCount += 1;
      });
      editor.addEventListener("mq-selection-change", (event) => {
        clearedSelection = (event as CustomEvent).detail.selection;
      });
      editor.addEventListener("mq-presence", (event) => {
        clearedPresence = (event as CustomEvent).detail.target;
      });
      const unsub = editor.subscribeOperations(() => {
        throw new Error("subscriber boom");
      });
      let threw = false;
      try {
        editor.applyRemote([
          {
            blockId: "h1",
            previousProps: {
              html: '<p><a href="https://example.com/check-link">Check Link</a></p>',
            },
            props: { html: "<p>Remote updated</p>" },
            type: "setProps",
          },
        ]);
      } catch {
        threw = true;
      }
      unsub();
      editor.value = null;
      await editor.updateComplete;
      return { changeCount, clearedPresence, clearedSelection, threw };
    });
    expect(eventCheck).toStrictEqual({
      changeCount: 1,
      clearedPresence: { type: "email" },
      clearedSelection: null,
      threw: true,
    });

    // 4. Phone readOnly Selection Dock keeps the pill keyboard-tabbable.
    await page.setViewportSize({ height: 800, width: 390 });
    await setValue(page, {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "ro-t1",
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Read only", type: "text" }],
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
        width: 600,
      },
      version: 7,
    });
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.readOnly = true;
      await editor.updateComplete;
    });
    await expect(canvas(page).locator(".phone-dock-add")).toHaveCount(0);
    await expect(canvas(page).locator(".phone-dock-pill")).toHaveAttribute(
      "tabindex",
      "0"
    );

    // 5. Custom Block Inspector input omits data-place="settingsDraft" while clean, sets it on draft, and reverts on Escape.
    await page.setViewportSize({ height: 800, width: 1280 });
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.readOnly = false;
      editor.customBlocks = [
        {
          defaults: { heading: "Initial title" },
          fields: [{ key: "heading", label: "Card heading", type: "text" }],
          label: "Promo Card",
          renderHtml: (data: Record<string, unknown>) =>
            `<p>${String(data.heading ?? "")}</p>`,
          type: "promo-card",
        },
      ];
      await editor.updateComplete;
    });
    await setValue(page, {
      kind: "blocks",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "cb-1",
                  props: {
                    customType: "promo-card",
                    data: { heading: "Initial title" },
                  },
                  type: "custom",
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
        width: 600,
      },
      version: 7,
    });
    await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.select({ blockId: "cb-1" });
      await editor.updateComplete;
    });
    const customInput = canvas(page).getByLabel("Card heading");
    await expect(customInput).not.toHaveAttribute(
      "data-place",
      "settingsDraft"
    );
    await customInput.focus();
    await page.keyboard.type(" draft");
    await expect(customInput).toHaveAttribute("data-place", "settingsDraft");
    await page.keyboard.press("Escape");
    await expect(customInput).toHaveValue("Initial title");
    await expect(customInput).not.toHaveAttribute(
      "data-place",
      "settingsDraft"
    );
  });
});
