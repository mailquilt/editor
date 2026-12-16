import type { TemplateSavedRow } from "../types.js";
import {
  numberedSteps,
  pullQuote,
  threeColumnRow,
  twoColumnCards,
} from "./content.js";
import { ctaBandDark, ctaCard, planCard } from "./conversion.js";
import {
  codeBox,
  lineItemsTable,
  metadataTable,
  metricsStrip,
} from "./data.js";
import {
  footerMarketing,
  footerTransactional,
  personalSignOff,
} from "./footers.js";
import {
  headerAnnouncement,
  headerNavigation,
  headerWordmark,
} from "./headers.js";
import { heroCentered, heroDarkBand, heroMinimal } from "./heroes.js";

/** All 20 Saved Rows in catalog order, ready for `<mailquilt-editor>`'s `savedRows` property. */
export const SAVED_ROWS: readonly TemplateSavedRow[] = Object.freeze([
  // Headers (3)
  headerWordmark,
  headerNavigation,
  headerAnnouncement,
  // Heroes (3)
  heroMinimal,
  heroCentered,
  heroDarkBand,
  // Content (4)
  twoColumnCards,
  threeColumnRow,
  pullQuote,
  numberedSteps,
  // Data & commerce (4)
  lineItemsTable,
  metadataTable,
  codeBox,
  metricsStrip,
  // Conversion (3)
  ctaCard,
  ctaBandDark,
  planCard,
  // Footers (3)
  footerMarketing,
  footerTransactional,
  personalSignOff,
]);
