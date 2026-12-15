import type { TemplateSavedRow } from "../types.js";
import {
  featureGridThreeCol,
  featureGridTwoCol,
  founderSignOff,
  pricingHighlight,
  statStrip,
  testimonialQuote,
  videoCard,
} from "./content.js";
import { ctaBannerDark, ctaBannerSoft } from "./cta.js";
import { footerDark, footerLight, socialBar } from "./footers.js";
import { headerMinimal, headerWithNav } from "./headers.js";
import { heroCentered, heroSplit } from "./heroes.js";

/** All 16 Saved Rows in catalog order, ready for `<mailquilt-editor>`'s `savedRows` property. */
export const SAVED_ROWS: readonly TemplateSavedRow[] = [
  headerMinimal,
  headerWithNav,
  heroCentered,
  heroSplit,
  featureGridTwoCol,
  featureGridThreeCol,
  statStrip,
  testimonialQuote,
  ctaBannerDark,
  ctaBannerSoft,
  pricingHighlight,
  videoCard,
  founderSignOff,
  socialBar,
  footerLight,
  footerDark,
];
