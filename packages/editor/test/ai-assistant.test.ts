import { createEmail, createEditor } from "@mailquilt/core";
import type { ApplyResult, BlocksDocument, Command } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import { createAiController } from "../src/ai-controller.js";
import type { AiRewriteTarget } from "../src/ai-controller.js";
import {
  aiProblemKey,
  buildGeneratedEmailDiffPlan,
  collectReconciledCommands,
  indexAiDiffPlan,
  isAiFixableProblem,
  splitMergeTagRuns,
} from "../src/ai-diff-plan.js";
import type {
  EditorAiClient,
  EditorAiDiffEntry,
  EditorAiDiffPlan,
  EditorAiProposeEditsResult,
} from "../src/ai-types.js";
import { createText } from "../src/text.js";

const text = createText(() => ({}));

const richText = (value: string) => ({
  content: [
    {
      content: value ? [{ text: value, type: "text" as const }] : undefined,
      type: "paragraph" as const,
    },
  ],
  type: "doc" as const,
});

const makeSampleEmail = (): BlocksDocument => {
  const base = createEmail();
  return {
    ...base,
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "b-head",
                props: {
                  align: "left",
                  color: "#111111",
                  content: richText("Spring Launch"),
                  fontSize: 28,
                  level: 1,
                },
                type: "heading",
              },
              {
                id: "b-body",
                props: {
                  align: "left",
                  color: "#333333",
                  content: richText("Hi {{first_name}}, welcome to Mailquilt."),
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
  };
};

const makeDeferred = <T>() => {
  let resolveDeferred!: (value: T) => void;
  let rejectDeferred!: (reason?: unknown) => void;
  // oxlint-disable-next-line promise/avoid-new -- Deferred promise for testing async cancellation.
  const promise = new Promise<T>((resolve, reject) => {
    resolveDeferred = resolve;
    rejectDeferred = reject;
  });
  return { promise, reject: rejectDeferred, resolve: resolveDeferred };
};

const makeStubClient = (
  overrides: Partial<EditorAiClient> = {}
): EditorAiClient => ({
  extractEmailStyle: vi.fn<EditorAiClient["extractEmailStyle"]>(
    async () =>
      await Promise.resolve({
        attempts: 1,
        command: {
          style: {
            buttonBackgroundColor: "#2563eb",
            buttonBorderRadius: 8,
            headingFontFamily: "Georgia, serif",
            linkColor: "#2563eb",
            textColor: "#111827",
          },
          type: "updateEmailStyle" as const,
        },
        ok: true as const,
        settingsCommand: {
          settings: {
            backgroundColor: "#f8fafc",
            fontFamily: "Arial, sans-serif",
          },
          type: "updateEmailSettings" as const,
        },
        style: {
          buttonBackgroundColor: "#2563eb",
          buttonBorderRadius: 8,
          headingFontFamily: "Georgia, serif",
          linkColor: "#2563eb",
          textColor: "#111827",
        },
        summary: "Applied Acme blue palette and 8px buttons",
      })
  ),
  fixProblem: vi.fn<EditorAiClient["fixProblem"]>(
    async ({ problem }) =>
      await Promise.resolve({
        attempts: 1,
        commands: [
          {
            settings: { preheader: "Everything new in our spring release." },
            type: "updateEmailSettings" as const,
          },
        ],
        diffPlan: {
          droppedMergeTags: [],
          entries: [
            {
              commands: [
                {
                  settings: {
                    preheader: "Everything new in our spring release.",
                  },
                  type: "updateEmailSettings" as const,
                },
              ],
              id: `fix-${problem.code}`,
              kind: "modified" as const,
              summary: "Add concise preheader",
              target: "email" as const,
            },
          ],
          preservedMergeTags: [],
          previewDocument: makeSampleEmail(),
        },
        ok: true as const,
        proposedValue: "Everything new in our spring release.",
        summary: "Add concise preheader",
      })
  ),
  generateEmail: vi.fn<EditorAiClient["generateEmail"]>(
    async () =>
      await Promise.resolve({
        attempts: 1,
        document: makeSampleEmail(),
        ok: true as const,
      })
  ),
  proposeEdits: vi.fn<EditorAiClient["proposeEdits"]>(async ({ document }) => {
    const updatedBlockCmd: Command = {
      blockId: "b-body",
      props: { content: richText("Hey {{first_name}}, glad you're here!") },
      type: "updateBlockProps",
    };
    const addButtonCmd: Command = {
      blockType: "button",
      columnId: "col-1",
      index: 2,
      props: { href: "https://example.com", label: "Explore now" },
      type: "insertBlock",
    };
    const previewEditor = createEditor({ document });
    previewEditor.apply(updatedBlockCmd);
    const added = previewEditor.apply(addButtonCmd);
    const addedId = added.ok ? added.createdId : "b-btn-preview";

    const diffPlan: EditorAiDiffPlan = {
      droppedMergeTags: [],
      entries: [
        {
          blockId: "b-body",
          blockType: "text",
          commands: [updatedBlockCmd],
          id: "entry-mod",
          kind: "modified",
          rowId: "row-1",
          summary: "Make greeting warmer",
          target: "block",
          textDiff: [
            { kind: "removed", text: "Hi " },
            { kind: "added", text: "Hey " },
            { kind: "equal", text: "{{first_name}}, " },
            { kind: "removed", text: "welcome to Mailquilt." },
            { kind: "added", text: "glad you're here!" },
          ],
        },
        {
          blockId: addedId,
          blockType: "button",
          commands: [addButtonCmd],
          id: "entry-add",
          kind: "added",
          rowId: "row-1",
          summary: "Add Explore now CTA button",
          target: "block",
        },
      ],
      preservedMergeTags: ["first_name"],
      previewDocument: previewEditor.getDocument(),
    };
    return await Promise.resolve({
      attempts: 1,
      commands: [updatedBlockCmd, addButtonCmd],
      diffPlan,
      ok: true as const,
      summary: "Updated greeting and added CTA",
    });
  }),
  rewriteText: vi.fn<EditorAiClient["rewriteText"]>(
    async ({ text: original }) =>
      await Promise.resolve({
        attempts: 1,
        ok: true as const,
        original,
        suggested: "Welcome to Mailquilt, {{first_name}}!",
        wordDiff: [
          { kind: "removed", text: original },
          { kind: "added", text: "Welcome to Mailquilt, {{first_name}}!" },
        ],
      })
  ),
  ...overrides,
});

const makeControllerHarness = ({
  client = makeStubClient(),
  initialEmail = makeSampleEmail(),
  rewriteTarget,
}: {
  client?: EditorAiClient | undefined;
  initialEmail?: BlocksDocument;
  rewriteTarget?: AiRewriteTarget;
} = {}) => {
  const editor = createEditor({ document: initialEmail });
  const batches: (readonly Command[])[] = [];
  const said: string[] = [];
  const focusCalls: unknown[] = [];
  const replacedRanges: unknown[] = [];
  let started = false;
  let updateCount = 0;

  const controller = createAiController({
    ai: () => client,
    announcements: { say: (words) => said.push(words) },
    applyBatch: (commands): ApplyResult => {
      batches.push(commands);
      let last: ApplyResult = { ok: true };
      for (const command of commands) {
        const result = editor.apply(command, {
          mergeKey: `batch-${batches.length}`,
        });
        if (!result.ok) {
          return result;
        }
        last = result;
      }
      return last;
    },
    email: () => editor.getDocument(),
    focus: {
      focus: (target, options) => {
        focusCalls.push({ kind: "sync", options, target });
        return true;
      },
      focusWhenRendered: (target, options) => {
        focusCalls.push({ kind: "rendered", options, target });
      },
    },
    mergeTags: () => [{ label: "First name", name: "first_name" }],
    onMarkStarted: () => {
      started = true;
    },
    replaceRewriteRange: (blockId, from, to, suggested, isWholeBlock) => {
      replacedRanges.push({ blockId, from, isWholeBlock, suggested, to });
      return true;
    },
    requestUpdate: () => {
      updateCount += 1;
    },
    rewriteTarget: () => rewriteTarget,
    selection: () => ({ blockId: "b-body" }),
    text,
  });

  return {
    batches,
    controller,
    editor,
    focusCalls,
    getStarted: () => started,
    getUpdateCount: () => updateCount,
    replacedRanges,
    said,
  };
};

describe("ai-diff-plan helpers", () => {
  it("splits text into plain and Merge Tag runs", () => {
    expect(
      splitMergeTagRuns("Hi {{first_name}} at {{company}}!")
    ).toStrictEqual([
      { isMergeTag: false, text: "Hi " },
      { isMergeTag: true, text: "{{first_name}}" },
      { isMergeTag: false, text: " at " },
      { isMergeTag: true, text: "{{company}}" },
      { isMergeTag: false, text: "!" },
    ]);
    expect(splitMergeTagRuns("Plain copy only")).toStrictEqual([
      { isMergeTag: false, text: "Plain copy only" },
    ]);
  });

  it("identifies fixable Check Problem codes and builds deterministic keys", () => {
    expect(isAiFixableProblem({ code: "image-without-alt" })).toBe(true);
    expect(isAiFixableProblem({ code: "empty-preheader" })).toBe(true);
    expect(isAiFixableProblem({ code: "low-contrast" })).toBe(true);
    expect(isAiFixableProblem({ code: "unknown-merge-tag" })).toBe(false);

    expect(
      aiProblemKey({
        blockId: "b1",
        code: "image-without-alt",
        field: "alt",
        message: "Missing alt",
      })
    ).toBe("image-without-alt|||b1|alt||");
  });

  it("builds a reviewable diff plan for a generated email", () => {
    const emptyEmail: BlocksDocument = { ...createEmail(), rows: [] };
    const generated = makeSampleEmail();
    const plan = buildGeneratedEmailDiffPlan(emptyEmail, generated);

    expect(plan.entries.length).toBeGreaterThanOrEqual(1);
    expect(
      plan.entries.some(
        (entry) => entry.target === "row" && entry.kind === "added"
      )
    ).toBe(true);
    expect(plan.previewDocument).toStrictEqual(generated);
  });

  it("clamps out-of-range insert indices when accepting a subset of entries", () => {
    const doc = makeSampleEmail();
    const entries: EditorAiDiffEntry[] = [
      {
        blockId: "b-new-2",
        commands: [
          {
            blockType: "divider",
            columnId: "col-1",
            index: 9,
            type: "insertBlock",
          },
        ],
        id: "e-2",
        kind: "added",
        rowId: "row-1",
        summary: "Add divider",
        target: "block",
      },
      {
        commands: [
          {
            index: 5,
            layout: "100",
            type: "insertRow",
          },
        ],
        id: "e-3",
        kind: "added",
        rowId: "row-new",
        summary: "Add footer row",
        target: "row",
      },
    ];

    const reconciled = collectReconciledCommands(doc, entries);
    expect(reconciled).toStrictEqual([
      {
        blockType: "divider",
        columnId: "col-1",
        index: 2,
        type: "insertBlock",
      },
      {
        index: 1,
        layout: "100",
        type: "insertRow",
      },
    ]);
  });

  it("indexes modified blocks, added blocks, and email entries cleanly", async () => {
    const doc = makeSampleEmail();
    const client = makeStubClient();
    const result = await client.proposeEdits({
      document: doc,
      prompt: "Improve greeting and add button",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const indexed = indexAiDiffPlan(doc, result.diffPlan);
    expect(indexed.blockEntries.get("b-body")?.kind).toBe("modified");
    expect(indexed.addedBlocksByColumn.get("col-1")?.length).toBe(1);
    expect(indexed.emailEntries).toHaveLength(0);
    expect(indexed.unplacedEntries).toHaveLength(0);
  });

  it("clamps moveRow, moveBlock, and moveBlockToNewRow indices during partial reconciliation", () => {
    const doc = makeSampleEmail();
    const entries: EditorAiDiffEntry[] = [
      {
        blockId: "b-body",
        commands: [
          {
            blockId: "b-body",
            columnId: "col-1",
            index: 9,
            type: "moveBlock",
          },
          {
            index: 7,
            rowId: "row-1",
            type: "moveRow",
          },
          {
            blockId: "b-head",
            rowIndex: 8,
            type: "moveBlockToNewRow",
          },
        ],
        id: "e-moves",
        kind: "modified",
        rowId: "row-1",
        summary: "Reorder blocks and rows",
        target: "block",
      },
    ];

    expect(collectReconciledCommands(doc, entries)).toStrictEqual([
      {
        blockId: "b-body",
        columnId: "col-1",
        index: 1,
        type: "moveBlock",
      },
      {
        index: 0,
        rowId: "row-1",
        type: "moveRow",
      },
      {
        blockId: "b-head",
        rowIndex: 1,
        type: "moveBlockToNewRow",
      },
    ]);
  });

  it("routes folded or hidden Blocks on the active device view into unplacedEntries", async () => {
    const doc = makeSampleEmail();
    const desktopOnlyDoc: BlocksDocument = {
      ...doc,
      rows: doc.rows.map((row) => ({
        ...row,
        columns: row.columns.map((column) => ({
          ...column,
          blocks: column.blocks.map((block) =>
            block.id === "b-body"
              ? { ...block, props: { ...block.props, showOn: "desktop" } }
              : block
          ),
        })),
      })) as BlocksDocument["rows"],
    };
    const client = makeStubClient();
    const result = await client.proposeEdits({
      document: desktopOnlyDoc,
      prompt: "Improve greeting",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const folded = indexAiDiffPlan(desktopOnlyDoc, result.diffPlan, {
      device: "phone",
      notOnDevice: "fold",
    });
    expect(folded.blockEntries.has("b-body")).toBe(false);
    expect(folded.unplacedEntries.map((entry) => entry.blockId)).toContain(
      "b-body"
    );

    const faded = indexAiDiffPlan(desktopOnlyDoc, result.diffPlan, {
      device: "phone",
      notOnDevice: "fade",
    });
    expect(faded.blockEntries.has("b-body")).toBe(true);
  });
});

describe(createAiController, () => {
  it("generates an email from an empty document and commits Accept all in one batch", async () => {
    const emptyEmail: BlocksDocument = { ...createEmail(), rows: [] };
    const harness = makeControllerHarness({ initialEmail: emptyEmail });

    harness.controller.openDrawer(true);
    await harness.controller.submitPrompt("Draft a launch email");
    expect({
      hasDiff: harness.controller.diff !== undefined,
      open: harness.controller.drawer.open,
      rowsBeforeAccept: harness.editor.getDocument().rows.length,
      started: harness.getStarted(),
    }).toStrictEqual({
      hasDiff: true,
      open: true,
      rowsBeforeAccept: 0,
      started: true,
    });

    harness.controller.acceptAllDiffs();
    expect({
      batches: harness.batches.length,
      diff: harness.controller.diff,
      rowsAfterAccept: harness.editor.getDocument().rows.length,
    }).toStrictEqual({
      batches: 1,
      diff: undefined,
      rowsAfterAccept: 1,
    });
  });

  it("supports per-entry Accept/Reject without mutating rejected entries", async () => {
    const harness = makeControllerHarness();
    const beforeDoc = structuredClone(harness.editor.getDocument());

    await harness.controller.submitPrompt("Warm up greeting and add button");
    expect(harness.controller.diff?.entries).toHaveLength(2);
    expect(harness.editor.getDocument()).toStrictEqual(beforeDoc);

    // Reject the added button entry — zero mutation
    harness.controller.rejectDiffEntry("entry-add");
    expect({
      batches: harness.batches.length,
      remaining: harness.controller.diff?.entries.length,
    }).toStrictEqual({ batches: 0, remaining: 1 });

    // Accept the remaining modified block entry
    harness.controller.acceptDiffEntry("entry-mod");
    const updatedBlock =
      harness.editor.getDocument().rows[0]?.columns[0]?.blocks[1];
    expect({
      batches: harness.batches.length,
      diff: harness.controller.diff,
      updatedType: updatedBlock?.type,
    }).toStrictEqual({
      batches: 1,
      diff: undefined,
      updatedType: "text",
    });
  });

  it("rejects all pending diffs with zero document mutation", async () => {
    const harness = makeControllerHarness();
    await harness.controller.submitPrompt("Another edit");
    expect(harness.controller.diff?.entries).toHaveLength(2);

    harness.controller.rejectAllDiffs();
    expect({
      batches: harness.batches.length,
      diff: harness.controller.diff,
    }).toStrictEqual({ batches: 0, diff: undefined });
  });

  it("aborts in-flight drawer requests on Stop and discards stale responses", async () => {
    const deferred = makeDeferred<EditorAiProposeEditsResult>();
    let capturedSignal: AbortSignal | undefined;
    const client = makeStubClient({
      proposeEdits: vi.fn<EditorAiClient["proposeEdits"]>(
        async ({ signal }) => {
          capturedSignal = signal;
          return await deferred.promise;
        }
      ),
    });
    const harness = makeControllerHarness({ client });

    const pending = harness.controller.submitPrompt("Rewrite everything");
    expect({
      aborted: capturedSignal?.aborted,
      status: harness.controller.drawer.status,
    }).toStrictEqual({ aborted: false, status: "loading" });

    harness.controller.stopDrawerRequest();
    expect({
      aborted: capturedSignal?.aborted,
      status: harness.controller.drawer.status,
    }).toStrictEqual({ aborted: true, status: "idle" });

    // Resolve the stale promise after stopping — must be ignored
    deferred.resolve({
      attempts: 1,
      commands: [],
      diffPlan: {
        droppedMergeTags: [],
        entries: [],
        preservedMergeTags: [],
        previewDocument: harness.editor.getDocument(),
      },
      ok: true,
    });
    await pending;
    expect(harness.controller.diff).toBeUndefined();
  });

  it("preserves prompt on error and retries cleanly", async () => {
    let fail = true;
    const baseClient = makeStubClient();
    const client = makeStubClient({
      proposeEdits: vi.fn<EditorAiClient["proposeEdits"]>(async (input) => {
        if (fail) {
          fail = false;
          return {
            code: "adapter-error" as const,
            message: "Rate limit exceeded",
            ok: false as const,
            retryable: true,
          };
        }
        return await baseClient.proposeEdits(input);
      }),
    });
    const harness = makeControllerHarness({ client });

    await harness.controller.submitPrompt("Make it punchier");
    expect(harness.controller.drawer.status).toBe("error");
    expect(harness.controller.drawer.error?.message).toBe(
      "Rate limit exceeded"
    );
    expect(harness.controller.drawer.prompt).toBe("Make it punchier");

    harness.controller.drawer.error?.retry();
    await vi.waitFor(
      () => {
        expect(harness.controller.drawer.status).toBe("idle");
        expect(harness.controller.diff?.entries).toHaveLength(2);
      },
      { interval: 1 }
    );
  });

  it("extracts Email style and applies style + settings in one batch", async () => {
    const harness = makeControllerHarness();
    harness.controller.setDrawerMode("extractStyle");
    harness.controller.setExtractSource("--brand: #2563eb;");

    await harness.controller.runExtractEmailStyle();
    expect(harness.controller.drawer.extractResult?.summary).toContain(
      "Acme blue"
    );

    harness.controller.applyExtractedStyle();
    expect(harness.batches).toHaveLength(1);
    expect(harness.batches[0]).toHaveLength(2);
    expect(
      harness.editor.getDocument().settings.style?.buttonBackgroundColor
    ).toBe("#2563eb");
    expect(harness.editor.getDocument().settings.backgroundColor).toBe(
      "#f8fafc"
    );
  });

  it("runs Inline Text Rewrite and replaces the range on Replace", async () => {
    const harness = makeControllerHarness({
      rewriteTarget: {
        blockId: "b-body",
        from: 1,
        isWholeBlock: true,
        text: "Hi {{first_name}}, welcome to Mailquilt.",
        to: 35,
      },
    });

    harness.controller.openRewrite();
    expect(harness.controller.rewrite?.status).toBe("idle");

    await harness.controller.runRewrite("shorten");
    expect(harness.controller.rewrite?.status).toBe("preview");
    expect(harness.controller.rewrite?.result?.suggested).toContain(
      "{{first_name}}"
    );

    harness.controller.applyRewrite();
    expect(harness.replacedRanges).toStrictEqual([
      {
        blockId: "b-body",
        from: 1,
        isWholeBlock: true,
        suggested: "Welcome to Mailquilt, {{first_name}}!",
        to: 35,
      },
    ]);
    expect(harness.controller.rewrite).toBeUndefined();
  });

  it("previews and applies 1-click Check Auto-Fix in one batch", async () => {
    const harness = makeControllerHarness();
    const problem = {
      code: "empty-preheader",
      field: "preheader",
      message: "Email has no preheader.",
    };

    await harness.controller.startCheckFix(problem);
    const fixState = harness.controller.checkFixOf(problem);
    expect(fixState?.status).toBe("preview");
    expect(fixState?.result?.proposedValue).toBe(
      "Everything new in our spring release."
    );

    harness.controller.applyCheckFix(problem);
    expect(harness.batches).toHaveLength(1);
    expect(harness.editor.getDocument().settings.preheader).toBe(
      "Everything new in our spring release."
    );
    expect(harness.controller.checkFixOf(problem)).toBeUndefined();
  });

  it("clears stale active diffs when the document is mutated externally", async () => {
    const harness = makeControllerHarness();
    await harness.controller.submitPrompt("Edit copy");
    expect(harness.controller.diff).toBeDefined();

    harness.controller.onDocumentMutated();
    expect(harness.controller.diff).toBeUndefined();
  });

  it("aborts and drops an in-flight edit proposal when the document is mutated during loading", async () => {
    const deferred = makeDeferred<EditorAiProposeEditsResult>();
    let aborted = false;
    const client = makeStubClient({
      proposeEdits: vi.fn<EditorAiClient["proposeEdits"]>(
        async ({ signal }) => {
          signal?.addEventListener("abort", () => {
            aborted = true;
          });
          return await deferred.promise;
        }
      ),
    });
    const harness = makeControllerHarness({ client });
    const pending = harness.controller.submitPrompt("Edit copy");
    expect(harness.controller.drawer.status).toBe("loading");

    // User edits the email while the AI request is still in-flight
    harness.controller.onDocumentMutated();
    expect(aborted).toBe(true);
    expect(harness.controller.drawer.status).toBe("idle");

    deferred.resolve({
      attempts: 1,
      commands: [],
      diffPlan: {
        droppedMergeTags: [],
        entries: [
          {
            blockId: "b-body",
            commands: [],
            id: "stale-entry",
            kind: "modified",
            summary: "Stale edit",
            target: "block",
          },
        ],
        preservedMergeTags: [],
        previewDocument: harness.editor.getDocument(),
      },
      ok: true,
      summary: "Stale proposal",
    });
    await pending;
    expect(harness.controller.diff).toBeUndefined();
  });

  it("announces Rewrite and Check Auto-Fix previews when ready (WCAG 4.1.3)", async () => {
    const harness = makeControllerHarness({
      rewriteTarget: {
        blockId: "b-body",
        from: 1,
        hasPartialMarks: true,
        isWholeBlock: true,
        text: "Hi {{first_name}}, welcome to Mailquilt.",
        to: 35,
      },
    });

    harness.controller.openRewrite();
    expect(harness.controller.rewrite?.hasPartialMarks).toBe(true);
    await harness.controller.runRewrite("shorten");
    expect(harness.said).toContain("Rewrite suggestion ready.");

    const problem = {
      code: "empty-preheader",
      field: "preheader",
      message: "Email has no preheader.",
    };
    await harness.controller.startCheckFix(problem);
    expect(harness.said).toContain("Auto-fix suggestion ready.");
  });

  it("switches out of Style mode via ensureEditMode when a visual diff activates", async () => {
    const ensureEditMode = vi.fn<() => void>();
    const editor = createEditor({ document: makeSampleEmail() });
    const controller = createAiController({
      ai: () => makeStubClient(),
      announcements: { say: vi.fn<() => void>() },
      applyBatch: (commands) => {
        for (const cmd of commands) {
          const res = editor.apply(cmd);
          if (!res.ok) {
            return res;
          }
        }
        return { ok: true };
      },
      email: () => editor.getDocument(),
      ensureEditMode,
      focus: {
        focus: vi.fn<() => boolean>(() => true),
        focusWhenRendered: vi.fn<() => void>(),
      },
      mergeTags: () => {},
      replaceRewriteRange: () => true,
      requestUpdate: vi.fn<() => void>(),
      rewriteTarget: () => {},
      selection: () => {},
      text,
    });

    await controller.submitPrompt("Edit copy");
    expect(ensureEditMode).toHaveBeenCalledOnce();
    expect(controller.diff).toBeDefined();
  });

  it("maps consecutive added blocks in the same column to their original-column preview slot", () => {
    const doc = makeSampleEmail();
    const addedA = {
      id: "new-a",
      props: {
        align: "left" as const,
        color: "#111111",
        content: richText("Added A"),
        fontSize: 16,
      },
      type: "text" as const,
    };
    const addedB = {
      id: "new-b",
      props: {
        align: "left" as const,
        color: "#111111",
        content: richText("Added B"),
        fontSize: 16,
      },
      type: "text" as const,
    };
    const previewDoc = structuredClone(doc);
    previewDoc.rows[0]?.columns[0]?.blocks.splice(1, 0, addedA, addedB);

    const indexed = indexAiDiffPlan(doc, {
      droppedMergeTags: [],
      entries: [
        {
          after: addedA,
          blockId: "new-a",
          commands: [
            {
              blockType: "text",
              columnId: "col-1",
              index: 1,
              props: addedA.props,
              type: "insertBlock",
            },
          ],
          id: "add-a",
          kind: "added",
          summary: "Add A",
          target: "block",
        },
        {
          after: addedB,
          blockId: "new-b",
          commands: [
            {
              blockType: "text",
              columnId: "col-1",
              index: 2,
              props: addedB.props,
              type: "insertBlock",
            },
          ],
          id: "add-b",
          kind: "added",
          summary: "Add B",
          target: "block",
        },
      ],
      preservedMergeTags: [],
      previewDocument: previewDoc,
    });

    const previews = indexed.addedBlocksByColumn.get("col-1") ?? [];
    expect(previews.map((item) => [item.entry.id, item.index])).toStrictEqual([
      ["add-a", 1],
      ["add-b", 1],
    ]);
  });

  it("translates generated diff plan summaries and hides raw core apply reasons", async () => {
    const customText = createText(() => ({
      "ai.applyFailed": "Impossible d'appliquer ce changement.",
      "ai.generatedRowSummaryOne": "Ajouter ligne {row} (1 bloc)",
      "ai.generatedSettingsSummary": "Appliquer les réglages générés",
    }));
    const empty = { ...createEmail(), rows: [] };
    const generated = makeSampleEmail();
    generated.rows[0]?.columns[0]?.blocks.pop();
    generated.settings.preheader = "New preheader";
    const plan = buildGeneratedEmailDiffPlan(empty, generated, customText);
    expect(plan.entries[0]?.summary).toBe("Appliquer les réglages générés");
    expect(plan.entries[1]?.summary).toBe("Ajouter ligne 1 (1 bloc)");

    const editor = createEditor({ document: makeSampleEmail() });
    const controller = createAiController({
      ai: () => makeStubClient(),
      announcements: { say: vi.fn<() => void>() },
      applyBatch: (): ApplyResult => ({
        code: "invalidCommand",
        ok: false,
        reason: "Raw internal core reason",
      }),
      email: () => editor.getDocument(),
      focus: {
        focus: vi.fn<() => boolean>(() => true),
        focusWhenRendered: vi.fn<() => void>(),
      },
      mergeTags: () => {},
      replaceRewriteRange: () => true,
      requestUpdate: vi.fn<() => void>(),
      rewriteTarget: () => {},
      selection: () => {},
      text: customText,
    });

    await controller.submitPrompt("Edit copy");
    controller.acceptAllDiffs();
    expect(controller.diff?.applyError?.message).toBe(
      "Impossible d'appliquer ce changement."
    );
  });

  it("blocks extractStyle mode, extraction, and application when hideEmailStyle is true", async () => {
    const editor = createEditor({ document: makeSampleEmail() });
    const extractSpy = vi.fn<() => Promise<never>>();
    const client = {
      ...makeStubClient(),
      extractEmailStyle: extractSpy,
    };
    const controller = createAiController({
      ai: () => client,
      announcements: { say: vi.fn<() => void>() },
      applyBatch: () => ({ ok: true }),
      email: () => editor.getDocument(),
      focus: {
        focus: vi.fn<() => boolean>(() => true),
        focusWhenRendered: vi.fn<() => void>(),
      },
      hideEmailStyle: () => true,
      mergeTags: () => {},
      replaceRewriteRange: () => true,
      requestUpdate: vi.fn<() => void>(),
      rewriteTarget: () => {},
      selection: () => {},
      text: createText(() => {}),
    });

    controller.setDrawerMode("extractStyle");
    controller.setExtractSource("brand website");
    await controller.runExtractEmailStyle();

    const styleOnlyBlocked = createAiController({
      ai: () => client,
      announcements: { say: vi.fn<() => void>() },
      applyBatch: () => ({ ok: true }),
      canEditMode: () => false,
      email: () => editor.getDocument(),
      focus: {
        focus: vi.fn<() => boolean>(() => true),
        focusWhenRendered: vi.fn<() => void>(),
      },
      hideEmailStyle: () => true,
      mergeTags: () => {},
      replaceRewriteRange: () => true,
      requestUpdate: vi.fn<() => void>(),
      rewriteTarget: () => {},
      selection: () => {},
      text: createText(() => {}),
    });
    styleOnlyBlocked.openDrawer();

    expect({
      extractCalled: extractSpy.mock.calls.length,
      mode: controller.drawer.mode,
      styleOnlyDrawerOpen: styleOnlyBlocked.drawer.open,
    }).toStrictEqual({
      extractCalled: 0,
      mode: "chat",
      styleOnlyDrawerOpen: false,
    });
  });
});
