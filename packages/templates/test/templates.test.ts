import {
  createEditor,
  loadBlocksDocument,
  loadDocument,
} from "@mailquilt/core";
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";
import { describe, expect, it } from "vitest";

import {
  footerDark,
  footerLight,
  SAVED_ROW_CATEGORIES,
  SAVED_ROWS,
  STARTER_EMAIL_CATEGORIES,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "../src/index.js";
import type { TemplateDocument, TemplateSavedRow } from "../src/index.js";

/** Wraps a Saved Row inside a valid Format v7 email for full render and check verification. */
const wrapSavedRow = (
  saved: TemplateSavedRow,
  includeFooter: boolean
): TemplateDocument => ({
  kind: "blocks",
  rows: includeFooter ? [saved.row, footerLight.row] : [saved.row],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader: `Preview of the ${saved.name} Saved Row.`,
    style: {
      buttonBackgroundColor: "#1d4ed8",
      buttonBorderRadius: 6,
      emailBackgroundColor: "#ffffff",
      linkColor: "#1d4ed8",
      textColor: "#0f172a",
    },
    width: 600,
  },
  version: 7,
});

describe("catalog metadata", () => {
  it("exports 16 Starter emails and 16 Saved Rows with unique names and valid categories", () => {
    expect(STARTER_EMAILS).toHaveLength(16);
    expect(SAVED_ROWS).toHaveLength(16);

    expect(new Set(STARTER_EMAILS.map(({ name }) => name)).size).toBe(16);
    expect(new Set(SAVED_ROWS.map(({ name }) => name)).size).toBe(16);

    const starterCategoryIds = new Set(
      STARTER_EMAIL_CATEGORIES.map(({ id }) => id)
    );
    const rowCategoryIds = new Set(SAVED_ROW_CATEGORIES.map(({ id }) => id));

    for (const starter of STARTER_EMAILS) {
      expect(starterCategoryIds.has(starter.category)).toBe(true);
      expect(starter.description.trim().length).toBeGreaterThan(0);
      expect(starter.email.version).toBe(7);
    }

    for (const saved of SAVED_ROWS) {
      expect(rowCategoryIds.has(saved.category)).toBe(true);
      expect(saved.version).toBe(7);
    }
  });

  it("defines unique shared Merge Tags with unsubscribe_url marked as unsubscribe", () => {
    const names = TEMPLATE_MERGE_TAGS.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);

    const unsubscribeTags = TEMPLATE_MERGE_TAGS.filter(
      (entry) => entry.unsubscribe === true
    );
    expect(unsubscribeTags.map(({ name }) => name)).toStrictEqual([
      "unsubscribe_url",
    ]);
  });
});

describe("Starter emails", () => {
  it.each(STARTER_EMAILS.map((starter) => [starter.name, starter] as const))(
    "%s loads, renders to HTML and plain text, and passes checkEmail with 0 Problems",
    async (_name, starter) => {
      const loaded = loadBlocksDocument(starter.email);
      expect(loaded.ok).toBe(true);
      if (!loaded.ok) {
        return;
      }

      const editor = createEditor({ document: loaded.document });
      const html = await renderEmail(starter.email);
      const text = renderText(starter.email);
      const problems = await checkEmail(starter.email, {
        html,
        mergeTags: TEMPLATE_MERGE_TAGS,
      });

      expect({
        hasHtml: html.includes("<!doctype html>"),
        hasRows: editor.getDocument().rows.length > 0,
        hasUnsubscribe: text.includes("{{unsubscribe_url}}"),
        textLengthOk: text.trim().length > 40,
        version: loaded.document.version,
      }).toStrictEqual({
        hasHtml: true,
        hasRows: true,
        hasUnsubscribe: true,
        textLengthOk: true,
        version: 7,
      });
      expect(problems).toStrictEqual([]);
    }
  );
});

describe("Saved Rows", () => {
  const standaloneFooters = new Set([footerLight.name, footerDark.name]);

  it.each(SAVED_ROWS.map((saved) => [saved.name, saved] as const))(
    "%s loads inside a Format v7 email, renders cleanly, and passes checkEmail with 0 Problems",
    async (_name, saved) => {
      const isFooter = standaloneFooters.has(saved.name);
      const email = wrapSavedRow(saved, !isFooter);

      const loaded = loadDocument(email);
      expect(loaded.ok).toBe(true);

      const html = await renderEmail(email);
      expect(html).toContain("<!doctype html>");

      const problems = await checkEmail(email, {
        html,
        mergeTags: TEMPLATE_MERGE_TAGS,
      });
      expect(problems).toStrictEqual([]);
    }
  );
});
