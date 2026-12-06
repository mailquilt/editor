// Checked by `tsc --noEmit -p test`: exported Starter emails, Saved Rows,
// documents, rows, and Merge Tags assign directly to `@mailquilt/core`,
// `@mailquilt/editor`, and `@mailquilt/renderer` types with zero casts.
import type { BlocksDocument, Row } from "@mailquilt/core";
import type {
  HostAppProperties,
  SavedRow,
  StarterEmail,
} from "@mailquilt/editor";
import type { CheckEmailOptions } from "@mailquilt/renderer";

import {
  footerDark,
  founderLetter,
  headerMinimal,
  SAVED_ROW_CATEGORIES,
  SAVED_ROWS,
  STARTER_EMAIL_CATEGORIES,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
  videoSpotlight,
} from "../src/index.js";
import type {
  CategoryInfo,
  SavedRowCategory,
  StarterEmailCategory,
} from "../src/index.js";

export const starterList: readonly StarterEmail[] = STARTER_EMAILS;
export const savedRowList: readonly SavedRow[] = SAVED_ROWS;

export const hostProps: HostAppProperties = {
  mergeTags: TEMPLATE_MERGE_TAGS,
  savedRows: SAVED_ROWS,
  starterEmails: STARTER_EMAILS,
};

export const checkOptions: CheckEmailOptions = {
  mergeTags: TEMPLATE_MERGE_TAGS,
};

export const singleStarter: StarterEmail = founderLetter;
export const videoStarter: StarterEmail = videoSpotlight;
export const starterDocument: BlocksDocument = founderLetter.email;

export const singleSavedRow: SavedRow = headerMinimal;
export const darkFooterRow: SavedRow = footerDark;
export const coreRow: Row = headerMinimal.row;

export const starterCategories: readonly CategoryInfo<StarterEmailCategory>[] =
  STARTER_EMAIL_CATEGORIES;
export const rowCategories: readonly CategoryInfo<SavedRowCategory>[] =
  SAVED_ROW_CATEGORIES;

// Ensure exported types stay strict and never collapse to `any`.
// @ts-expect-error A Starter email document is not a number.
export const notANumberDoc: number = founderLetter.email;

// @ts-expect-error A Saved Row's row is not a string.
export const notAStringRow: string = headerMinimal.row;

// @ts-expect-error Category union rejects unknown category names.
export const badCategory: StarterEmailCategory = "unknown";
