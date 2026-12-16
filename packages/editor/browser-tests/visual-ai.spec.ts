import type { BlocksDocument, Command } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type {
  EditorAiClient,
  EditorAiDiffPlan,
  EditorAiProposeEditsResult,
  MailquiltEditor,
  MailquiltShell,
} from "../src/index.js";
import {
  boxOf,
  canvas,
  openCheck,
  openEmail,
  openTestPage,
  setValue,
  sheet,
  test,
  textBlock,
  undoButton,
  violations,
} from "./helpers.js";

test.use({ viewport: { height: 900, width: 1440 } });

const PHONE_390 = { height: 844, width: 390 };

const aiToggle = (page: Page) => canvas(page).getByTestId("ai-toggle");
const aiDrawer = (page: Page) => canvas(page).getByTestId("ai-drawer");
const aiRibbon = (page: Page) => canvas(page).getByTestId("ai-diff-ribbon");
const aiPrompt = (page: Page) => canvas(page).getByTestId("ai-prompt");
const aiRewriteBtn = (page: Page) =>
  canvas(page).getByTestId("format-ai-rewrite");
const aiRewritePop = (page: Page) =>
  canvas(page).getByTestId("ai-rewrite-popover");

const richDoc = (value: string) => ({
  content: [
    {
      content: value ? [{ text: value, type: "text" as const }] : undefined,
      type: "paragraph" as const,
    },
  ],
  type: "doc" as const,
});

const richDocWithMergeTag = (
  before: string,
  tagName: string,
  after: string
) => ({
  content: [
    {
      content: [
        ...(before ? [{ text: before, type: "text" as const }] : []),
        { attrs: { name: tagName }, type: "mergeTag" as const },
        ...(after ? [{ text: after, type: "text" as const }] : []),
      ],
      type: "paragraph" as const,
    },
  ],
  type: "doc" as const,
});

/** Builds a rich sample email for AI diff, rewrite, and Check auto-fix tests. */
const sampleEmail = (): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "b-head",
              props: {
                align: "left",
                color: "#111827",
                content: richDoc("Spring Launch Update"),
                fontSize: 28,
                level: 1,
              },
              type: "heading",
            },
            {
              id: "b-body",
              props: {
                align: "left",
                color: "#374151",
                content: richDocWithMergeTag(
                  "Hi ",
                  "first_name",
                  ", we wanted to share our new email studio with you today."
                ),
                fontSize: 16,
              },
              type: "text",
            },
            {
              id: "b-old",
              props: {
                align: "left",
                color: "#4b5563",
                content: richDoc("This temporary note will be removed."),
                fontSize: 14,
              },
              type: "text",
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
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader: "New tools for designing responsive emails.",
    width: 600,
  },
  version: 7,
});

const emailWithCheckProblems = (): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "b-img",
              props: {
                alt: "",
                decorative: false,
                src: "https://example.com/hero.png",
              },
              type: "image",
            },
            {
              id: "b-copy",
              props: {
                align: "left",
                color: "#111827",
                content: richDoc("Welcome to our spring showcase."),
                fontSize: 16,
              },
              type: "text",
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
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader: "",
    width: 600,
  },
  version: 7,
});

interface MockAiOptions {
  failOnce?: boolean;
  holdProposeEdits?: boolean;
}

/** Attaches a deterministic in-page `EditorAiClient` stub onto `<mailquilt-editor>`. */
const attachMockAi = async (page: Page, options: MockAiOptions = {}) => {
  await canvas(page).evaluate((element, opts) => {
    const mailquilt = element as MailquiltEditor;
    let shouldFailOnce = Boolean(opts.failOnce);
    let abortedCalls = 0;

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Serialized inside page.evaluate().
    const makeRich = (text: string) => ({
      content: [
        {
          content: text ? [{ text, type: "text" as const }] : undefined,
          type: "paragraph" as const,
        },
      ],
      type: "doc" as const,
    });

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Serialized inside page.evaluate().
    const makeRichTag = (before: string, tag: string, after: string) => ({
      content: [
        {
          content: [
            ...(before ? [{ text: before, type: "text" as const }] : []),
            { attrs: { name: tag }, type: "mergeTag" as const },
            ...(after ? [{ text: after, type: "text" as const }] : []),
          ],
          type: "paragraph" as const,
        },
      ],
      type: "doc" as const,
    });

    const buildDiffProposal = (
      document: BlocksDocument
    ): EditorAiProposeEditsResult => {
      const [firstRow] = document.rows;
      const firstCol = firstRow?.columns[0];
      const rowId = firstRow?.id ?? "row-1";
      const colId = firstCol?.id ?? "col-1";
      const bodyBlock =
        firstCol?.blocks.find((b) => b.id === "b-body") ?? firstCol?.blocks[0];
      const oldBlock = firstCol?.blocks.find((b) => b.id === "b-old");
      const bodyId = bodyBlock?.id ?? "b-body";

      const modCmd: Command = {
        blockId: bodyId,
        props: {
          content: makeRichTag(
            "Hey ",
            "first_name",
            ", try our faster studio today!"
          ),
        },
        type: "updateBlockProps",
      };
      const btnProps = {
        align: "left" as const,
        backgroundColor: "#18181b",
        borderRadius: 8,
        color: "#ffffff",
        href: "https://mailquilt.dev",
        label: "Try Studio now",
      };
      const addCmd: Command = {
        blockType: "button",
        columnId: colId,
        index: firstCol ? firstCol.blocks.length : 1,
        props: btnProps,
        type: "insertBlock",
      };
      const removeCmd: Command | undefined = oldBlock
        ? { blockId: oldBlock.id, type: "removeBlock" }
        : undefined;

      const previewDoc: BlocksDocument = structuredClone(document);
      const addedPreviewId = "preview-btn-1";
      previewDoc.rows[0]?.columns[0]?.blocks.push({
        id: addedPreviewId,
        props: btnProps,
        type: "button",
      });

      const entries: EditorAiDiffPlan["entries"] = [
        {
          blockId: bodyId,
          blockType: "text",
          commands: [modCmd],
          id: "entry-mod",
          kind: "modified",
          rowId,
          summary: "Tighten body copy",
          target: "block",
          textDiff: [
            { kind: "removed", text: "Hi " },
            { kind: "added", text: "Hey " },
            { kind: "equal", text: "{{first_name}}, " },
            {
              kind: "removed",
              text: "we wanted to share our new email studio with you today.",
            },
            { kind: "added", text: "try our faster studio today!" },
          ],
        },
        ...(removeCmd && oldBlock
          ? [
              {
                blockId: oldBlock.id,
                blockType: "text" as const,
                commands: [removeCmd],
                id: "entry-rem",
                kind: "removed" as const,
                rowId,
                summary: "Remove temporary note",
                target: "block" as const,
              },
            ]
          : []),
        {
          blockId: addedPreviewId,
          blockType: "button",
          commands: [addCmd],
          id: "entry-add",
          kind: "added",
          rowId,
          summary: "Add Try Studio now button",
          target: "block",
        },
      ];

      return {
        attempts: 1,
        commands: [modCmd, ...(removeCmd ? [removeCmd] : []), addCmd],
        diffPlan: {
          droppedMergeTags: [],
          entries,
          preservedMergeTags: ["first_name"],
          previewDocument: previewDoc,
        },
        ok: true,
        summary: "Tightened the intro, removed the note, and added a CTA.",
      };
    };

    const client: EditorAiClient = {
      extractEmailStyle: async () =>
        await Promise.resolve({
          attempts: 1,
          command: {
            style: {
              buttonBackgroundColor: "#2563eb",
              buttonBorderRadius: 8,
              emailBackgroundColor: "#ffffff",
              headingFontFamily: "Georgia, serif",
              linkColor: "#2563eb",
              textColor: "#111827",
            },
            type: "updateEmailStyle" as const,
          },
          ok: true as const,
          settingsCommand: {
            settings: {
              backgroundColor: "#eef2ff",
              fontFamily: "Arial, Helvetica, sans-serif",
            },
            type: "updateEmailSettings" as const,
          },
          style: {
            buttonBackgroundColor: "#2563eb",
            buttonBorderRadius: 8,
            emailBackgroundColor: "#ffffff",
            headingFontFamily: "Georgia, serif",
            linkColor: "#2563eb",
            textColor: "#111827",
          },
          summary:
            "Extracted brand indigo buttons, crisp slate text, and 8px radius.",
        }),

      fixProblem: async ({ document, problem }) => {
        if (problem.code === "image-without-alt" && problem.blockId) {
          const cmd: Command = {
            blockId: problem.blockId,
            props: { alt: "Hero banner showcasing Mailquilt spring launch" },
            type: "updateBlockProps",
          };
          return await Promise.resolve({
            attempts: 1,
            commands: [cmd],
            diffPlan: {
              droppedMergeTags: [],
              entries: [
                {
                  blockId: problem.blockId,
                  commands: [cmd],
                  id: "fix-alt",
                  kind: "modified",
                  rowId: problem.rowId,
                  summary: "Add descriptive image alt text",
                  target: "block",
                },
              ],
              preservedMergeTags: [],
              previewDocument: document,
            },
            ok: true as const,
            proposedValue: "Hero banner showcasing Mailquilt spring launch",
            summary: "Add descriptive alt text to hero image",
          });
        }
        const preheaderCmd: Command = {
          settings: {
            preheader: "Explore our spring showcase highlights inside.",
          },
          type: "updateEmailSettings",
        };
        return await Promise.resolve({
          attempts: 1,
          commands: [preheaderCmd],
          diffPlan: {
            droppedMergeTags: [],
            entries: [
              {
                commands: [preheaderCmd],
                id: "fix-preheader",
                kind: "modified",
                summary: "Add inbox preheader",
                target: "email",
              },
            ],
            preservedMergeTags: [],
            previewDocument: document,
          },
          ok: true as const,
          proposedValue: "Explore our spring showcase highlights inside.",
          summary: "Add concise preheader for inbox preview",
        });
      },

      generateEmail: async () =>
        await Promise.resolve({
          attempts: 1,
          document: {
            kind: "blocks",
            rows: [
              {
                columns: [
                  {
                    blocks: [
                      {
                        id: "gen-h1",
                        props: {
                          align: "left",
                          color: "#111827",
                          content: makeRich("Introducing Mailquilt 0.6"),
                          fontSize: 28,
                          level: 1,
                        },
                        type: "heading",
                      },
                      {
                        id: "gen-t1",
                        props: {
                          align: "left",
                          color: "#374151",
                          content: makeRich(
                            "Draft, refine, and review AI edits directly on the canvas."
                          ),
                          fontSize: 16,
                        },
                        type: "text",
                      },
                    ],
                    id: "gen-col-1",
                    props: {},
                    width: 100,
                  },
                ],
                id: "gen-row-1",
                props: {},
              },
            ],
            settings: {
              backgroundColor: "#f4f4f5",
              fontFamily: "Arial, Helvetica, sans-serif",
              language: "en",
              preheader: "Visual AI diffs for responsive emails.",
              width: 600,
            },
            version: 7,
          },
          ok: true as const,
        }),

      proposeEdits: async ({ document, signal }) => {
        if (opts.holdProposeEdits) {
          // oxlint-disable-next-line promise/avoid-new -- Holds request open until AbortSignal fires.
          return await new Promise<EditorAiProposeEditsResult>((resolve) => {
            signal?.addEventListener("abort", () => {
              abortedCalls += 1;
              (window as unknown as { __aiAborted: number }).__aiAborted =
                abortedCalls;
              resolve({
                code: "aborted",
                message: "Aborted",
                ok: false,
                retryable: true,
              });
            });
          });
        }
        if (shouldFailOnce) {
          shouldFailOnce = false;
          return await Promise.resolve({
            code: "adapter-error" as const,
            message: "AI gateway temporarily unavailable",
            ok: false as const,
            retryable: true,
          });
        }
        return await Promise.resolve(buildDiffProposal(document));
      },

      rewriteText: async ({ action, instruction, text: original }) => {
        const suggested =
          action === "custom" && instruction
            ? `${instruction.trim()} — {{first_name}}`
            : "Meet our faster email studio, {{first_name}}.";
        return await Promise.resolve({
          attempts: 1,
          ok: true as const,
          original,
          suggested,
          wordDiff: [
            { kind: "removed", text: original },
            { kind: "added", text: suggested },
          ],
        });
      },
    };

    mailquilt.ai = client;
  }, options);
};

test.describe("Visual AI Command Diffs & Assistant (0.6.0 Track B)", () => {
  test("1. renders zero AI UI when ai is unset across Studio, Simple, Check, and Phone", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello world"]]]);
    await expect(aiToggle(page)).toHaveCount(0);
    await expect(aiDrawer(page)).toHaveCount(0);
    await expect(aiRibbon(page)).toHaveCount(0);

    // Format bar has zero Rewrite button
    await textBlock(page).click();
    await expect(aiRewriteBtn(page)).toHaveCount(0);

    // Simple mode has zero AI UI
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).preset = "simple";
    });
    await expect(aiToggle(page)).toHaveCount(0);

    // Check mode has zero Fix with AI buttons
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).preset = "studio";
    });
    await setValue(page, emailWithCheckProblems());
    await openCheck(page);
    await expect(canvas(page).getByTestId("ai-fix-problem")).toHaveCount(0);

    // Phone viewport has zero AI UI
    await page.setViewportSize(PHONE_390);
    await canvas(page).getByRole("tab", { name: "Edit" }).click();
    await expect(aiToggle(page)).toHaveCount(0);
  });

  test("2. opens floating AI command bar via Ask AI & Ctrl/Cmd+J without shifting canvas or displacing Inspector, closes on Escape and restores focus", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await attachMockAi(page);

    await expect(aiToggle(page)).toBeVisible();
    const emailPaper = canvas(page).getByTestId("email");
    const beforeBox = await boxOf(emailPaper);

    // Click Ask AI -> opens floating bottom command bar without shifting canvas
    await aiToggle(page).click();
    await expect(aiDrawer(page)).toBeVisible();
    const afterOpenBox = await boxOf(emailPaper);
    expect(Math.abs(afterOpenBox.x - beforeBox.x)).toBeLessThanOrEqual(1);
    const panelBox = await boxOf(aiDrawer(page));
    expect(panelBox.width).toBeGreaterThanOrEqual(320);
    expect(panelBox.width).toBeLessThanOrEqual(520);

    // Escape closes drawer and restores focus to Ask AI
    await expect(aiPrompt(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(aiDrawer(page)).toHaveCount(0);
    await expect(aiToggle(page)).toBeFocused();

    // Ctrl/Meta+J reopens and toggles closed
    const mod = process.platform === "darwin" ? "Meta+j" : "Control+j";
    await page.keyboard.press(mod);
    await expect(aiDrawer(page)).toBeVisible();
    await expect(aiPrompt(page)).toBeFocused();

    // Close button closes drawer and restores focus
    await aiDrawer(page)
      .getByRole("button", { name: "Close AI assistant" })
      .click();
    await expect(aiDrawer(page)).toHaveCount(0);
  });

  test("3. drafts an empty email from starter chip, reviews on canvas, accepts all, and reverts in 1 undo step", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, { ...sampleEmail(), rows: [] });
    await attachMockAi(page);

    await aiToggle(page).click();
    await expect(aiDrawer(page)).toBeVisible();
    await aiDrawer(page)
      .getByRole("button", { name: "Product launch" })
      .click();

    await expect(aiRibbon(page)).toBeVisible();
    await expect(canvas(page).getByTestId("ai-diff-added-row")).toHaveCount(1);
    // Document is still untouched until Accept
    const rowsBeforeAccept = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      return val && val.kind !== "html" ? val.rows.length : 0;
    });
    expect(rowsBeforeAccept).toBe(0);

    await canvas(page).getByTestId("ai-accept-all").click();
    await expect(aiRibbon(page)).toHaveCount(0);
    const rowsAfterAccept = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      return val && val.kind !== "html" ? val.rows.length : 0;
    });
    expect(rowsAfterAccept).toBe(1);

    // 1 undo step reverts back to empty email
    await undoButton(page).click();
    const rowsAfterUndo = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      return val && val.kind !== "html" ? val.rows.length : 0;
    });
    expect(rowsAfterUndo).toBe(0);
  });

  test("4. previews Added, Modified (word diff + Merge Tag), and Removed blocks, supports per-block Reject + Accept all, and undoes batch in 1 step", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).mergeTags = [
        { label: "First name", name: "first_name" },
      ];
    });
    await attachMockAi(page);

    await aiToggle(page).click();
    await aiPrompt(page).fill("Tighten intro, drop note, and add CTA");
    await canvas(page).getByTestId("ai-send").click();

    await expect(aiRibbon(page)).toBeVisible();
    await expect(aiRibbon(page)).toContainText("3 changes");
    await expect(canvas(page).getByTestId("ai-diff-added-block")).toHaveCount(
      1
    );
    await expect(canvas(page).locator('[data-ai-diff="modified"]')).toHaveCount(
      1
    );
    await expect(canvas(page).locator('[data-ai-diff="removed"]')).toHaveCount(
      1
    );
    // Preserved Merge Tag pill rendered inside word diff
    await expect(
      canvas(page).getByTestId("ai-word-diff").locator(".ai-inline-tag")
    ).toContainText("{{first_name}}");

    // Reject the Removed block entry individually -> 2 entries remain
    await canvas(page)
      .locator('[data-entry-id="entry-rem"][data-action="ai-reject-entry"]')
      .click();
    await expect(aiRibbon(page)).toContainText("2 changes");

    // Accept all remaining (Modified + Added) in 1 atomic batch
    await canvas(page).getByTestId("ai-accept-all").click();
    await expect(aiRibbon(page)).toHaveCount(0);

    const afterBatchCount = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      return val && val.kind !== "html"
        ? (val.rows[0]?.columns[0]?.blocks.length ?? 0)
        : 0;
    });
    // heading + modified body + kept old note + added button
    expect(afterBatchCount).toBe(4);

    // Single Undo reverts BOTH modified text and added button!
    await undoButton(page).click();
    const afterUndo = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      const blocks =
        val && val.kind !== "html"
          ? (val.rows[0]?.columns[0]?.blocks ?? [])
          : [];
      return {
        count: blocks.length,
        hasButton: blocks.some((b) => b.type === "button"),
      };
    });
    expect(afterUndo).toStrictEqual({ count: 3, hasButton: false });
  });

  test("5. Reject all discards pending diff with zero document mutation", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await attachMockAi(page);

    const beforeDoc = await canvas(page).evaluate((el) =>
      structuredClone((el as MailquiltEditor).value)
    );
    await aiToggle(page).click();
    await aiPrompt(page).fill("Add button");
    await canvas(page).getByTestId("ai-send").click();
    await expect(aiRibbon(page)).toBeVisible();

    await canvas(page).getByTestId("ai-reject-all").click();
    await expect(aiRibbon(page)).toHaveCount(0);

    const afterDoc = await canvas(page).evaluate((el) =>
      structuredClone((el as MailquiltEditor).value)
    );
    expect(afterDoc).toStrictEqual(beforeDoc);
    await expect(undoButton(page)).toBeDisabled();
  });

  test("6. Extract Email style previews color swatches and applies in 1 undo step", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await attachMockAi(page);

    await aiToggle(page).click();
    await canvas(page).getByTestId("ai-mode-style").click();
    await canvas(page)
      .getByTestId("ai-style-source")
      .fill(":root { --brand: #2563eb; }");
    await canvas(page).getByTestId("ai-extract-submit").click();

    const preview = canvas(page).getByTestId("ai-style-preview");
    await expect(preview).toBeVisible();
    await expect(preview).toContainText("indigo buttons");

    await preview.getByRole("button", { name: "Apply Email style" }).click();
    const appliedStyle = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      if (!val || val.kind === "html") {
        return { bg: undefined, btnBg: undefined };
      }
      return {
        bg: val.settings.backgroundColor,
        btnBg: val.settings.style?.buttonBackgroundColor,
      };
    });
    expect(appliedStyle).toStrictEqual({ bg: "#eef2ff", btnBg: "#2563eb" });

    // Single Undo reverts both settings and Email style
    await undoButton(page).click();
    const revertedStyle = await canvas(page).evaluate((el) => {
      const val = (el as MailquiltEditor).value;
      if (!val || val.kind === "html") {
        return { bg: undefined, btnBg: undefined };
      }
      return {
        bg: val.settings.backgroundColor,
        btnBg: val.settings.style?.buttonBackgroundColor,
      };
    });
    expect(revertedStyle).toStrictEqual({ bg: "#f4f4f5", btnBg: undefined });
  });

  test("7. supports Stop cancellation (AbortSignal) and error + Try again recovery", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await attachMockAi(page, { holdProposeEdits: true });

    await aiToggle(page).click();
    await aiPrompt(page).fill("Long running rewrite");
    await canvas(page).getByTestId("ai-send").click();

    const stopBtn = aiDrawer(page).getByRole("button", { name: "Stop" });
    await expect(stopBtn).toBeVisible();
    await stopBtn.click();

    await expect(stopBtn).toHaveCount(0);
    const aborted = await page.evaluate(
      () => (window as unknown as { __aiAborted: number }).__aiAborted
    );
    expect(aborted).toBe(1);

    // Re-attach with failOnce to verify error + Try again
    await attachMockAi(page, { failOnce: true });
    await aiPrompt(page).fill("Retry me");
    await canvas(page).getByTestId("ai-send").click();

    const errorAlert = aiDrawer(page).getByRole("alert");
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText("temporarily unavailable");
    await expect(aiPrompt(page)).toHaveValue("Retry me");

    await errorAlert.getByRole("button", { name: "Try again" }).click();
    await expect(errorAlert).toHaveCount(0);
    await expect(aiRibbon(page)).toBeVisible();
  });

  test("8. Inline Text Rewrite popover runs preset & custom prompt, previews diff, replaces in 1 undo step, and restores on Undo", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await attachMockAi(page);

    const bodyTextbox = canvas(page).locator(
      '[data-block-id="b-body"] [role="textbox"]'
    );
    await bodyTextbox.click();
    await expect(aiRewriteBtn(page)).toBeVisible();

    await aiRewriteBtn(page).click();
    await expect(aiRewritePop(page)).toBeVisible();

    // Run Shorten preset
    await aiRewritePop(page).getByRole("button", { name: "Shorten" }).click();
    await expect(canvas(page).getByTestId("ai-rewrite-preview")).toBeVisible();
    await expect(canvas(page).getByTestId("ai-rewrite-preview")).toContainText(
      "Meet our faster email studio"
    );

    // Try a custom instruction too
    await canvas(page).getByTestId("ai-rewrite-input").fill("Make it bold");
    await aiRewritePop(page).getByRole("button", { name: "Go" }).click();
    await expect(canvas(page).getByTestId("ai-rewrite-preview")).toContainText(
      "Make it bold"
    );

    // Replace commits in 1 undo step
    await canvas(page).getByTestId("ai-rewrite-replace").click();
    await expect(aiRewritePop(page)).toHaveCount(0);
    await expect(bodyTextbox).toContainText("Make it bold");

    // 1 Undo restores original text
    await undoButton(page).click();
    await expect(bodyTextbox).toContainText("new email studio");
  });

  test("9. Check mode 1-click Fix with AI previews and applies fixes on image-without-alt and empty-preheader", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, emailWithCheckProblems());
    await attachMockAi(page);

    await openCheck(page);
    const fixButtons = canvas(page).getByTestId("ai-fix-problem");
    await expect(fixButtons).toHaveCount(2);

    // Fix the first fixable problem (missing alt or empty preheader)
    await fixButtons.first().click();
    const fixBox = canvas(page).getByTestId("ai-check-fix-preview");
    await expect(fixBox).toBeVisible();
    await canvas(page).getByTestId("ai-check-fix-apply").click();

    // Remaining fixable problems drop from 2 to 1
    await expect(fixButtons).toHaveCount(1);

    // Fix the second problem too
    await fixButtons.first().click();
    await expect(fixBox).toBeVisible();
    await canvas(page).getByTestId("ai-check-fix-apply").click();
    await expect(fixButtons).toHaveCount(0);

    // Verify document has both alt text and preheader populated
    const fixed = await canvas(page).evaluate((el) => {
      const doc = (el as MailquiltEditor).value;
      const img =
        doc && doc.kind !== "html"
          ? doc.rows[0]?.columns[0]?.blocks[0]
          : undefined;
      return {
        alt: img?.type === "image" ? img.props.alt : "",
        preheader: doc?.settings.preheader ?? "",
      };
    });
    expect(fixed.alt).toContain("Hero banner");
    expect(fixed.preheader).toContain("spring showcase");
  });

  test("10. <mailquilt-shell> forwards ai property to inner <mailquilt-editor>", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    await expect(textBlock(page)).toHaveText("Hello");

    const shellEl = page.locator("mailquilt-shell");
    await expect(
      shellEl.locator("mailquilt-editor").getByTestId("ai-toggle")
    ).toHaveCount(0);

    await shellEl.evaluate((element) => {
      const shell = element as MailquiltShell;
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Serialized inside page.evaluate().
      const noopFail = async () =>
        await Promise.resolve({
          code: "adapter-error" as const,
          message: "stub",
          ok: false as const,
          retryable: true,
        });
      shell.ai = {
        extractEmailStyle: noopFail,
        fixProblem: noopFail,
        generateEmail: noopFail,
        proposeEdits: noopFail,
        rewriteText: noopFail,
      };
    });

    await expect(
      shellEl.locator("mailquilt-editor").getByTestId("ai-toggle")
    ).toBeVisible();
  });

  test("11. Phone viewport (390x844): AI bottom sheet, >=16px inputs, >=44px targets, rewrite sheet, diff ribbon, zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE_390);
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await attachMockAi(page);

    // Phone AI toggle button is >= 44px
    const toggleBox = await boxOf(aiToggle(page));
    expect(toggleBox.height).toBeGreaterThanOrEqual(44);
    expect(toggleBox.width).toBeGreaterThanOrEqual(44);

    // Open phone AI bottom sheet
    await aiToggle(page).click();
    const aiDialog = sheet(page, "Ask AI");
    await expect(aiDialog).toBeVisible();

    const promptFontSize = await aiPrompt(page).evaluate((el) =>
      Number(getComputedStyle(el).fontSize.replace("px", ""))
    );
    expect(promptFontSize).toBeGreaterThanOrEqual(16);

    // Submit prompt -> closes sheet automatically so the review bar is immediately visible
    await aiPrompt(page).fill("Improve copy");
    await canvas(page).getByTestId("ai-send").click();
    await expect(aiDialog).toHaveCount(0);

    // Mobile diff review ribbon visible with zero horizontal overflow inside the editor
    await expect(aiRibbon(page)).toBeVisible();
    const overflow = await canvas(page).evaluate(
      (el) => el.scrollWidth - el.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Dismiss diff and test phone Inline Rewrite bottom sheet
    await canvas(page).getByTestId("ai-reject-all").click();
    await canvas(page)
      .locator('[data-block-id="b-body"] [role="textbox"]')
      .click();
    await expect(aiRewriteBtn(page)).toBeVisible();
    await aiRewriteBtn(page).click();
    await expect(sheet(page, "Rewrite")).toBeVisible();
    await sheet(page, "Rewrite").getByRole("button", { name: "Done" }).click();
    await expect(sheet(page, "Rewrite")).toHaveCount(0);
  });

  test("12. Zero axe-core WCAG 2.2 AA violations across Light & Dark themes on Desktop and Phone", async ({
    page,
  }) => {
    await openTestPage(page);
    await setValue(page, sampleEmail());
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).mergeTags = [
        { label: "First name", name: "first_name" },
      ];
    });
    await attachMockAi(page);

    // Desktop Light — AI Drawer + Active Diff
    await aiToggle(page).click();
    await aiPrompt(page).fill("Tighten intro and add CTA");
    await canvas(page).getByTestId("ai-send").click();
    await expect(aiRibbon(page)).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);

    // Desktop Dark — AI Drawer + Active Diff
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).theme = "dark";
    });
    expect(await violations(page)).toStrictEqual([]);

    // Desktop Dark — Rewrite Popover
    await canvas(page).getByTestId("ai-reject-all").click();
    await aiDrawer(page)
      .getByRole("button", { name: "Close AI assistant" })
      .click();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await canvas(page)
      .locator('[data-block-id="b-body"] [role="textbox"]')
      .click();
    await aiRewriteBtn(page).click();
    await aiRewritePop(page).getByRole("button", { name: "Shorten" }).click();
    await expect(canvas(page).getByTestId("ai-rewrite-preview")).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);

    // Desktop Light — Check Mode Auto-Fix
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).theme = "light";
    });
    await setValue(page, emailWithCheckProblems());
    await openCheck(page);
    await canvas(page).getByTestId("ai-fix-problem").first().click();
    await expect(
      canvas(page).getByTestId("ai-check-fix-preview")
    ).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);

    // Phone Dark — AI Bottom Sheet
    await page.setViewportSize(PHONE_390);
    await canvas(page).getByRole("tab", { name: "Edit" }).click();
    await setValue(page, sampleEmail());
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).theme = "dark";
    });
    await aiToggle(page).click();
    await expect(sheet(page, "Ask AI")).toBeVisible();
    expect(await violations(page)).toStrictEqual([]);
  });

  test("13. keyboard/phone Rewrite does not self-abort, preserves partial link isolation, keeps Link & Rewrite mutually exclusive, and restores diff focus", async ({
    page,
  }) => {
    await openTestPage(page);
    const emailWithLink = sampleEmail();
    const bodyBlock = emailWithLink.rows[0]?.columns[0]?.blocks[1];
    if (bodyBlock?.type === "text") {
      bodyBlock.props.content = {
        content: [
          {
            content: [
              { text: "Check out ", type: "text" },
              {
                marks: [
                  { attrs: { href: "https://example.com" }, type: "link" },
                ],
                text: "our docs",
                type: "text",
              },
              { text: " for details.", type: "text" },
            ],
            type: "paragraph",
          },
        ],
        type: "doc",
      };
    }
    await setValue(page, emailWithLink);
    await attachMockAi(page);

    const bodyTextbox = canvas(page).locator(
      '[data-block-id="b-body"] [role="textbox"]'
    );
    await bodyTextbox.click();
    await aiRewriteBtn(page).click();
    await expect(aiRewritePop(page)).toBeVisible();

    // Opening Link closes Rewrite cleanly (mutually exclusive)
    await canvas(page).getByRole("button", { name: "Link" }).click();
    await expect(aiRewritePop(page)).toHaveCount(0);
    await aiRewriteBtn(page).click();
    await expect(aiRewritePop(page)).toBeVisible();

    // Keyboard activation of Shorten must NOT self-abort when loading
    const shortenChip = aiRewritePop(page).getByRole("button", {
      name: "Shorten",
    });
    await shortenChip.focus();
    await page.keyboard.press("Enter");
    await expect(canvas(page).getByTestId("ai-rewrite-preview")).toBeVisible();

    // Preview warns that partial inline links/formatting will be cleared, and Replace does NOT promote the partial link mark onto the whole paragraph
    await expect(
      canvas(page).getByTestId("ai-rewrite-marks-note")
    ).toBeVisible();
    await canvas(page).getByTestId("ai-rewrite-replace").click();
    await expect(aiRewritePop(page)).toHaveCount(0);
    const linkCountAfterRewrite = await bodyTextbox.locator("a").count();
    expect(linkCountAfterRewrite).toBe(0);

    // Keyboard per-entry Reject moves focus to the next remaining diff entry; Accept all returns focus to prompt
    await aiToggle(page).click();
    await aiPrompt(page).fill("Tighten and add CTA");
    await canvas(page).getByTestId("ai-send").click();
    await expect(aiRibbon(page)).toBeVisible();
    const firstReject = canvas(page)
      .locator('[data-action="ai-reject-entry"]')
      .first();
    await firstReject.focus();
    await page.keyboard.press("Enter");
    await expect(
      canvas(page).locator('[data-action="ai-reject-entry"]')
    ).toHaveCount(2);
    const activeActionAfterReject = await canvas(page).evaluate(
      (el) =>
        (el.shadowRoot?.activeElement as HTMLElement | null)?.dataset.action ??
        ""
    );
    expect(activeActionAfterReject).toBe("ai-accept-entry");

    await canvas(page).getByTestId("ai-accept-all").focus();
    await page.keyboard.press("Enter");
    await expect(aiRibbon(page)).toHaveCount(0);
    const activeActionAfterAcceptAll = await canvas(page).evaluate(
      (el) =>
        (el.shadowRoot?.activeElement as HTMLElement | null)?.dataset.action ??
        ""
    );
    expect(activeActionAfterAcceptAll).toBe("ai-prompt");

    // In Check mode, Ctrl/Meta+J must not open the AI drawer or preventDefault
    await openCheck(page);
    const mod = process.platform === "darwin" ? "Meta" : "Control";
    const prevented = await page.evaluate((keyMod) => {
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ctrlKey: keyMod === "Control",
        key: "j",
        metaKey: keyMod === "Meta",
      });
      document.querySelector("mailquilt-editor")?.dispatchEvent(event);
      return event.defaultPrevented;
    }, mod);
    expect(prevented).toBe(false);
    await expect(aiDrawer(page)).toHaveCount(0);

    // Phone Inline Rewrite tap on Shorten must not self-abort
    await page.setViewportSize(PHONE_390);
    await canvas(page).getByRole("tab", { name: "Edit" }).click();
    await setValue(page, sampleEmail());
    await canvas(page)
      .locator('[data-block-id="b-body"] [role="textbox"]')
      .click();
    await aiRewriteBtn(page).click();
    const rewriteDialog = sheet(page, "Rewrite");
    await expect(rewriteDialog).toBeVisible();
    await rewriteDialog.getByRole("button", { name: "Shorten" }).click();
    await expect(rewriteDialog.getByTestId("ai-rewrite-preview")).toBeVisible();
  });
});
