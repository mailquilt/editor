import { BLOCK_TYPES, createEmail, ROW_LAYOUTS } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  buildGenerateEmailPrompt,
  buildProposeEditsPrompt,
  getCoreSchemaSummary,
} from "../src/prompts.js";

describe(getCoreSchemaSummary, () => {
  it("reads BLOCK_TYPES, ROW_LAYOUTS, and @mailquilt/core/schema.json live at runtime", () => {
    const summary = getCoreSchemaSummary();
    const buttonEntry = summary.blockTypes.find(
      (block) => block.type === "button"
    );

    expect({
      blockTypes: summary.blockTypes.map((block) => block.type),
      documentVersion: summary.documentVersion,
      rowLayouts: summary.rowLayouts,
    }).toStrictEqual({
      blockTypes: BLOCK_TYPES.map((block) => block.type),
      documentVersion: 4,
      rowLayouts: [...ROW_LAYOUTS],
    });
    expect(buttonEntry?.requiredProps).toContain("label");
    expect(buttonEntry?.propNames).toContain("href");
    expect(summary.emailStyleProps).toContain("buttonBackgroundColor");
  });
});

describe("prompt builders", () => {
  it("includes format v4 rules, Merge Tags, allowed URL schemes, and empty-src image rule", () => {
    const built = buildGenerateEmailPrompt({
      emailStyle: { buttonBackgroundColor: "#111827", buttonBorderRadius: 6 },
      mergeTags: [
        { name: "first_name", sample: "Ada" },
        { name: "unsubscribe_url", unsubscribe: true },
      ],
      prompt: "Create a product launch email.",
    });

    expect(built.schemaName).toBe("MailQuiltBlocksDocument");
    expect(built.systemPrompt).toMatch(
      /version: 4[\s\S]*mailto:[\s\S]*tel:[\s\S]*src: ""/u
    );
    expect(built.userPrompt).toContain("{{first_name}}");
    expect(built.userPrompt).toContain("{{unsubscribe_url}}");
    expect(built.userPrompt).toContain("#111827");
  });

  it("includes current document, selection, and Command specification in proposeEdits prompts", () => {
    const email = createEmail();
    const firstBlockId = email.rows[0]?.columns[0]?.blocks[0]?.id as string;

    const built = buildProposeEditsPrompt({
      document: email,
      prompt: "Make the text warmer.",
      selection: { blockId: firstBlockId },
    });

    expect(built.schemaName).toBe("MailQuiltProposedCommands");
    expect(built.systemPrompt).toContain("updateBlockProps");
    expect(built.systemPrompt).toContain("insertRow");
    expect(built.userPrompt).toContain(firstBlockId);
  });
});
