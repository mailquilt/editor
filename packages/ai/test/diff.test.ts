import { createEditor, createEmail } from "@mailquilt/core";
import type { BlocksDocument, Command } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  applyAcceptedDiffs,
  computeDiffPlan,
  computeWordDiff,
} from "../src/diff.js";

const richParagraph = (
  ...parts: (string | { readonly mergeTag: string })[]
) => ({
  content: [
    {
      content: parts.map((part) =>
        typeof part === "string"
          ? { text: part, type: "text" as const }
          : { attrs: { name: part.mergeTag }, type: "mergeTag" as const }
      ),
      type: "paragraph" as const,
    },
  ],
  type: "doc" as const,
});

const createSampleEmail = (): {
  document: BlocksDocument;
  rowId: string;
  columnId: string;
  headingId: string;
  textId: string;
  buttonId: string;
} => {
  const base = createEmail();
  const rowId = base.rows[0]?.id as string;
  const columnId = base.rows[0]?.columns[0]?.id as string;
  const textId = base.rows[0]?.columns[0]?.blocks[0]?.id as string;

  const editor = createEditor({ document: base });
  editor.apply({
    blockId: textId,
    props: {
      content: richParagraph(
        "Hello ",
        { mergeTag: "first_name" },
        ", welcome to our quarterly update."
      ),
    },
    type: "updateBlockProps",
  });
  const headingRes = editor.apply({
    blockType: "heading",
    columnId,
    index: 0,
    props: {
      content: richParagraph("Spring Release Notes"),
      level: 1,
    },
    type: "insertBlock",
  });
  const buttonRes = editor.apply({
    blockType: "button",
    columnId,
    index: 2,
    props: {
      href: "{{cta_url}}",
      label: "Learn more",
    },
    type: "insertBlock",
  });

  if (!(headingRes.ok && buttonRes.ok)) {
    throw new Error("Expected sample email setup to succeed");
  }

  return {
    buttonId: buttonRes.createdId as string,
    columnId,
    document: editor.getDocument(),
    headingId: headingRes.createdId as string,
    rowId,
    textId,
  };
};

describe(computeWordDiff, () => {
  it("produces inline word-level segments and keeps Merge Tags atomic", () => {
    const segments = computeWordDiff(
      "Hello {{first_name}}, welcome to our quarterly update.",
      "Hi {{first_name}}, welcome to our monthly product update."
    );

    const reconstructedBefore = segments
      .filter((segment) => segment.kind !== "added")
      .map((segment) => segment.text)
      .join("");
    const reconstructedAfter = segments
      .filter((segment) => segment.kind !== "removed")
      .map((segment) => segment.text)
      .join("");

    expect([reconstructedBefore, reconstructedAfter]).toStrictEqual([
      "Hello {{first_name}}, welcome to our quarterly update.",
      "Hi {{first_name}}, welcome to our monthly product update.",
    ]);
    expect(
      segments.some(
        (segment) =>
          segment.kind === "equal" && segment.text.includes("{{first_name}}")
      )
    ).toBe(true);
    expect(
      segments.some(
        (segment) => segment.kind === "removed" && segment.text === "Hello"
      )
    ).toBe(true);
    expect(
      segments.some(
        (segment) => segment.kind === "added" && segment.text === "Hi"
      )
    ).toBe(true);
  });

  it("handles identical and empty strings cleanly", () => {
    expect(computeWordDiff("Same", "Same")).toStrictEqual([
      { kind: "equal", text: "Same" },
    ]);
    expect(computeWordDiff("", "Added")).toStrictEqual([
      { kind: "added", text: "Added" },
    ]);
    expect(computeWordDiff("Removed", "")).toStrictEqual([
      { kind: "removed", text: "Removed" },
    ]);
  });
});

describe(computeDiffPlan, () => {
  it("computes added, modified, and removed entries with word diffs and Merge Tag tracking", () => {
    const sample = createSampleEmail();
    const commands: Command[] = [
      {
        blockId: sample.headingId,
        props: { content: richParagraph("Summer Release Notes") },
        type: "updateBlockProps",
      },
      {
        blockId: sample.textId,
        props: {
          content: richParagraph(
            "Hello ",
            { mergeTag: "first_name" },
            ", welcome to our big summer launch."
          ),
        },
        type: "updateBlockProps",
      },
      {
        blockType: "divider",
        columnId: sample.columnId,
        index: 3,
        type: "insertBlock",
      },
      {
        blockId: sample.buttonId,
        type: "removeBlock",
      },
      {
        settings: { preheader: "Everything new in our Summer Release" },
        type: "updateEmailSettings",
      },
    ];

    const result = computeDiffPlan(sample.document, commands);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const { plan } = result;
    const headingEntry = plan.entries.find(
      (entry) => entry.blockId === sample.headingId
    );
    const addedEntry = plan.entries.find((entry) => entry.kind === "added");
    const removedEntry = plan.entries.find(
      (entry) => entry.blockId === sample.buttonId
    );
    const emailEntry = plan.entries.find((entry) => entry.target === "email");

    expect({
      added: { blockType: addedEntry?.blockType, target: addedEntry?.target },
      emailKind: emailEntry?.kind,
      entryCount: plan.entries.length,
      heading: {
        blockType: headingEntry?.blockType,
        kind: headingEntry?.kind,
        target: headingEntry?.target,
      },
      removedKind: removedEntry?.kind,
    }).toStrictEqual({
      added: { blockType: "divider", target: "block" },
      emailKind: "modified",
      entryCount: 5,
      heading: { blockType: "heading", kind: "modified", target: "block" },
      removedKind: "removed",
    });

    expect(headingEntry?.textDiff).toStrictEqual([
      { kind: "removed", text: "Spring" },
      { kind: "added", text: "Summer" },
      { kind: "equal", text: " Release Notes" },
    ]);

    expect({
      droppedMergeTags: plan.droppedMergeTags,
      preheader: plan.previewDocument.settings.preheader,
      preservedMergeTags: plan.preservedMergeTags,
    }).toStrictEqual({
      droppedMergeTags: ["cta_url"],
      preheader: "Everything new in our Summer Release",
      preservedMergeTags: ["first_name"],
    });
  });

  it("returns invalid-commands with the refusedCommand when dry-run refuses a Command", () => {
    const sample = createSampleEmail();
    const badCommand: Command = {
      blockId: "nonexistent-block",
      props: { label: "Oops" },
      type: "updateBlockProps",
    };

    const result = computeDiffPlan(sample.document, [badCommand]);
    expect(result).toMatchObject({
      code: "invalid-commands",
      ok: false,
      reason: expect.stringMatching(/nonexistent-block/u),
      refusedCommand: badCommand,
      retryable: true,
    });
  });
});

describe(applyAcceptedDiffs, () => {
  it("applies a partial per-Block subset and reverts the entire batch in one undo step", () => {
    const sample = createSampleEmail();
    const editor = createEditor({ document: sample.document });

    const commands: Command[] = [
      {
        blockId: sample.headingId,
        props: { content: richParagraph("New Heading") },
        type: "updateBlockProps",
      },
      {
        blockId: sample.buttonId,
        props: { label: "Start free trial" },
        type: "updateBlockProps",
      },
      {
        blockType: "spacer",
        columnId: sample.columnId,
        index: 3,
        props: { height: 32 },
        type: "insertBlock",
      },
      {
        blockType: "divider",
        columnId: sample.columnId,
        index: 4,
        type: "insertBlock",
      },
    ];

    const diffResult = computeDiffPlan(sample.document, commands);
    if (!diffResult.ok) {
      throw new Error(diffResult.message);
    }

    // Accept the heading change and the second inserted Block (divider, which
    // originally had index 4 after spacer), while rejecting the button change
    // and the spacer insertion.
    const headingEntry = diffResult.plan.entries.find(
      (entry) => entry.blockId === sample.headingId
    );
    const dividerEntry = diffResult.plan.entries.find(
      (entry) => entry.blockType === "divider"
    );
    if (!(headingEntry && dividerEntry)) {
      throw new Error("Expected heading and divider diff entries");
    }

    const applyResult = applyAcceptedDiffs(editor, diffResult.plan, [
      headingEntry.id,
      dividerEntry.id,
    ]);
    expect(applyResult).toStrictEqual({ ok: true });

    const after = editor.getDocument();
    const blocks = after.rows[0]?.columns[0]?.blocks ?? [];
    expect({
      blockCount: blocks.length,
      buttonProps: blocks[2]?.props,
      fourthBlockType: blocks[3]?.type,
      headingProps: blocks[0]?.props,
    }).toMatchObject({
      blockCount: 4,
      buttonProps: { label: "Learn more" },
      fourthBlockType: "divider",
      headingProps: { content: richParagraph("New Heading") },
    });

    // One undo reverts BOTH accepted entries at once.
    expect([editor.canUndo(), editor.undo(), editor.canUndo()]).toStrictEqual([
      true,
      true,
      false,
    ]);
    expect(editor.getDocument()).toStrictEqual(sample.document);

    // One redo restores BOTH accepted entries at once.
    expect([editor.redo(), editor.getDocument()]).toStrictEqual([true, after]);
  });

  it("leaves the editor untouched if an accepted Command is refused", () => {
    const sample = createSampleEmail();
    const editor = createEditor({ document: sample.document });

    const diffResult = computeDiffPlan(sample.document, [
      {
        blockId: sample.headingId,
        props: { content: richParagraph("Updated") },
        type: "updateBlockProps",
      },
      {
        blockId: sample.buttonId,
        props: { label: "Updated CTA" },
        type: "updateBlockProps",
      },
    ]);
    if (!diffResult.ok) {
      throw new Error(diffResult.message);
    }

    // Simulate document changing externally so buttonId no longer exists.
    editor.apply({ blockId: sample.buttonId, type: "removeBlock" });
    const snapshot = editor.getDocument();

    const applyResult = applyAcceptedDiffs(
      editor,
      diffResult.plan,
      new Set(diffResult.plan.entries.map((entry) => entry.id))
    );
    expect(applyResult.ok).toBe(false);
    expect(editor.getDocument()).toStrictEqual(snapshot);
  });

  it("captures translations in email-level before/after snapshots for setTranslation", () => {
    const sample = createSampleEmail();
    const diffRes = computeDiffPlan(sample.document, [
      {
        locale: "fr",
        type: "setTranslation",
        variant: { direction: "ltr", preheader: "Bonjour" },
      },
      {
        locale: "es",
        type: "setTranslation",
        variant: { direction: "ltr", preheader: "Hola" },
      },
    ]);
    expect(diffRes.ok).toBe(true);
    if (!diffRes.ok) {
      return;
    }
    const emailEntry = diffRes.plan.entries.find((e) => e.target === "email");
    expect({
      afterFr: (
        emailEntry?.after as { translations?: { fr?: { preheader?: string } } }
      )?.translations?.fr?.preheader,
      beforeHasTranslations: Boolean(
        (emailEntry?.before as { translations?: unknown })?.translations
      ),
      summary: emailEntry?.summary,
    }).toStrictEqual({
      afterFr: "Bonjour",
      beforeHasTranslations: false,
      summary: "Update email translations",
    });
  });

  it("preserves original command order when a merged entry is removed after an intervening insert", () => {
    const sample = createSampleEmail();
    const diffRes = computeDiffPlan(sample.document, [
      {
        props: { backgroundColor: "#f8fafc" },
        rowId: sample.rowId,
        type: "updateRowProps",
      },
      {
        blockType: "divider",
        columnId: sample.columnId,
        index: 0,
        type: "insertBlock",
      },
      {
        rowId: sample.rowId,
        type: "removeRow",
      },
    ]);
    expect(diffRes.ok).toBe(true);
    if (!diffRes.ok) {
      return;
    }

    const editor = createEditor({ document: sample.document });
    const applied = applyAcceptedDiffs(
      editor,
      diffRes.plan,
      new Set(diffRes.plan.entries.map((entry) => entry.id))
    );
    expect({
      appliedOk: applied.ok,
      rowCount: editor.getDocument().rows.length,
    }).toStrictEqual({
      appliedOk: true,
      rowCount: 0,
    });
  });
});
