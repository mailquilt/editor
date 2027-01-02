import { countTranslationProgress } from "@mailquilt/core";
import type { Block, BlocksDocument } from "@mailquilt/core";

import type { Problem } from "./check-email.js";

const translatableBlockField = (block: Block): string => {
  switch (block.type) {
    case "button":
    case "video": {
      return "label";
    }
    case "image": {
      return "alt";
    }
    case "table": {
      return "rows";
    }
    default: {
      return "content";
    }
  }
};

const findBlockLocation = (
  document: BlocksDocument,
  blockId: string
): { block: Block; columnId: string; rowId: string } | undefined => {
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (block.id === blockId) {
          return { block, columnId: column.id, rowId: row.id };
        }
      }
    }
  }
  return undefined;
};

/**
 * Reports incomplete translation locales (`missing-translation`) against the
 * base document, kept in a lightweight standalone module so importing it via
 * `@mailquilt/renderer/internal` does not pull `check-email.ts` into eager
 * editor bundles.
 */
export const collectMissingTranslationProblems = (
  document: BlocksDocument,
  locale?: string
): Problem[] => {
  if (!document.translations) {
    return [];
  }
  const problems: Problem[] = [];
  const localesToCheck = locale ? [locale] : Object.keys(document.translations);
  for (const code of localesToCheck) {
    if (!Object.hasOwn(document.translations, code)) {
      continue;
    }
    const progress = countTranslationProgress(document, code);
    const missingCount =
      progress.missingBlockIds.length + (progress.missingPreheader ? 1 : 0);
    if (missingCount > 0) {
      const [firstBlockId] = progress.missingBlockIds;
      const located =
        !progress.missingPreheader && firstBlockId !== undefined
          ? findBlockLocation(document, firstBlockId)
          : undefined;
      let field = "content";
      if (progress.missingPreheader) {
        field = "preheader";
      } else if (located) {
        field = translatableBlockField(located.block);
      }
      problems.push({
        ...(located === undefined
          ? {}
          : {
              blockId: located.block.id,
              columnId: located.columnId,
              rowId: located.rowId,
            }),
        code: "missing-translation",
        field,
        message: `Translation "${code}" is missing ${missingCount} ${missingCount === 1 ? "field" : "fields"} (${progress.translated}/${progress.total} translated).`,
      });
    }
  }
  return problems;
};
