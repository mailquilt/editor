// Checked by `tsc --noEmit -p test`: exported Starter emails, Saved Rows,
// documents, rows, brand helpers, catalog metadata, and Merge Tags assign
// directly to `@mailquilt/core`, `@mailquilt/editor`, and `@mailquilt/renderer`
// types with zero casts.
import type { BlocksDocument, Row } from "@mailquilt/core";
import type {
  HostAppProperties,
  SavedRow,
  StarterEmail,
} from "@mailquilt/editor";
import type { CheckEmailOptions } from "@mailquilt/renderer";

import {
  applyBrand as brandSubpathApply,
  contrastTextColor as brandSubpathContrast,
} from "../src/brand.js";
import type { BrandTokens as BrandSubpathTokens } from "../src/brand.js";
import {
  filterSavedRows as catalogFilterRows,
  filterStarters as catalogFilterStarters,
  SAVED_ROW_CATALOG as catalogRows,
  STARTER_EMAIL_CATALOG as catalogStarters,
} from "../src/catalog.js";
import {
  applyBrand,
  applyBrandToDocument,
  editorialNewsletter,
  filterSavedRows,
  filterStarters,
  footerMarketing,
  headerWordmark,
  mergeTagsForStream,
  SAVED_ROW_CATALOG,
  SAVED_ROW_CATEGORIES,
  SAVED_ROWS,
  saasInvoice,
  STARTER_EMAIL_CATALOG,
  STARTER_EMAIL_CATEGORIES,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
  TRANSACTIONAL_MERGE_TAGS,
  welcomeEmail,
} from "../src/index.js";
import type {
  BrandTokens,
  CategoryInfo,
  SavedRowCategory,
  SavedRowMeta,
  StarterEmailCategory,
  StarterEmailMeta,
} from "../src/index.js";
import {
  mergeTagsForStream as mergeTagsSubpathFn,
  TEMPLATE_MERGE_TAGS as mergeTagsSubpathAll,
} from "../src/merge-tags.js";
import { SAVED_ROWS as rowsSubpathList } from "../src/rows-entry.js";
import { STARTER_EMAILS as startersSubpathList } from "../src/starters-entry.js";

export const subpathStarters: readonly StarterEmail[] = startersSubpathList;
export const subpathRows: readonly SavedRow[] = rowsSubpathList;
export const subpathCheckOptions: CheckEmailOptions = {
  mergeTags: mergeTagsSubpathAll,
};
export const subpathStreamTags: CheckEmailOptions = {
  mergeTags: mergeTagsSubpathFn("transactional"),
};
export const subpathBrandTokens: BrandSubpathTokens = {
  accentColor: "#0f766e",
};
export const subpathBranded: StarterEmail = brandSubpathApply(
  welcomeEmail,
  subpathBrandTokens
);
export const subpathContrast: string = brandSubpathContrast("#facc15");
export const subpathFilteredStarters: StarterEmailMeta[] =
  catalogFilterStarters(catalogStarters, { tier: "wireframe" });
export const subpathFilteredRows: SavedRowMeta[] = catalogFilterRows(
  catalogRows,
  { category: "data" }
);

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

export const transactionalCheckOptions: CheckEmailOptions = {
  mergeTags: TRANSACTIONAL_MERGE_TAGS,
};

export const streamCheckOptions: CheckEmailOptions = {
  mergeTags: mergeTagsForStream(saasInvoice.stream),
};

export const singleStarter: StarterEmail = editorialNewsletter;
export const tableStarter: StarterEmail = saasInvoice;
export const starterDocument: BlocksDocument = editorialNewsletter.email;
export const brandedCoreDocument: BlocksDocument = applyBrandToDocument(
  starterDocument,
  { accentColor: undefined }
);

export const brandTokens: BrandTokens = {
  accentColor: "#0f766e",
  buttonBackgroundColor: "#111113",
  buttonBorderRadius: 8,
  linkColor: "#0f766e",
  values: { company_name: "Kestrel" },
};
export const brandedStarter: StarterEmail = applyBrand(
  welcomeEmail,
  brandTokens
);

export const singleSavedRow: SavedRow = headerWordmark;
export const marketingFooterRow: SavedRow = footerMarketing;
export const coreRow: Row = headerWordmark.row;

export const starterCatalog: readonly StarterEmailMeta[] =
  STARTER_EMAIL_CATALOG;
export const rowCatalog: readonly SavedRowMeta[] = SAVED_ROW_CATALOG;
export const filteredStarters: StarterEmailMeta[] = filterStarters(
  STARTER_EMAIL_CATALOG,
  { stream: "transactional" }
);
export const filteredRows: SavedRowMeta[] = filterSavedRows(SAVED_ROW_CATALOG, {
  category: "data",
});

export const starterCategories: readonly CategoryInfo<StarterEmailCategory>[] =
  STARTER_EMAIL_CATEGORIES;
export const rowCategories: readonly CategoryInfo<SavedRowCategory>[] =
  SAVED_ROW_CATEGORIES;

// Ensure exported types stay strict and never collapse to `any`.
// @ts-expect-error A Starter email document is not a number.
export const notANumberDoc: number = editorialNewsletter.email;

// @ts-expect-error A Saved Row's row is not a string.
export const notAStringRow: string = headerWordmark.row;

// @ts-expect-error Category union rejects unknown category names.
export const badCategory: StarterEmailCategory = "unknown";
