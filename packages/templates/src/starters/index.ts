import type { TemplateStarterEmail } from "../types.js";
import {
  oneTimeCode,
  passwordReset,
  securityAlert,
  teamInvite,
  verifyEmail,
} from "./auth.js";
import {
  orderConfirmation,
  paymentFailed,
  saasInvoice,
  shippingUpdate,
} from "./billing.js";
import {
  eventInvite,
  feedbackSurvey,
  productLaunch,
  seasonalSale,
} from "./campaigns.js";
import {
  activityDigest,
  editorialNewsletter,
  releaseNotes,
} from "./editorial.js";
import {
  abandonedCart,
  trialEnding,
  welcomeEmail,
  winbackCheckIn,
} from "./lifecycle.js";
import {
  wireframeDigestGrid,
  wireframeFeatureSplit,
  wireframePlainLetter,
  wireframeSingleColumn,
} from "./wireframes.js";

/** All 24 Starter emails in catalog order, ready for `<mailquilt-editor>`'s `starterEmails` property. */
export const STARTER_EMAILS: readonly TemplateStarterEmail[] = Object.freeze([
  // Wireframes (4)
  wireframePlainLetter,
  wireframeSingleColumn,
  wireframeFeatureSplit,
  wireframeDigestGrid,
  // Auth & security (5)
  verifyEmail,
  oneTimeCode,
  passwordReset,
  teamInvite,
  securityAlert,
  // Billing & orders (4)
  saasInvoice,
  paymentFailed,
  orderConfirmation,
  shippingUpdate,
  // Onboarding & lifecycle (4)
  welcomeEmail,
  trialEnding,
  abandonedCart,
  winbackCheckIn,
  // Editorial & updates (3)
  editorialNewsletter,
  releaseNotes,
  activityDigest,
  // Launches & events (4)
  productLaunch,
  seasonalSale,
  eventInvite,
  feedbackSurvey,
]);
