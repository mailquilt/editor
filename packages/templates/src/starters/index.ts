import type { TemplateStarterEmail } from "../types.js";
import {
  companyAnnouncement,
  founderLetter,
  newsletter,
  weeklyDigest,
} from "./editorial.js";
import {
  eventInvite,
  feedbackRequest,
  promoOffer,
  reengagement,
} from "./engagement.js";
import { onboardingTip, saasWelcome, trialEnding } from "./onboarding.js";
import { changelog, productLaunch, videoSpotlight } from "./product.js";
import { passwordReset, receipt } from "./transactional.js";

/** All 16 Starter emails in catalog order, ready for `<mailquilt-editor>`'s `starterEmails` property. */
export const STARTER_EMAILS: readonly TemplateStarterEmail[] = [
  founderLetter,
  saasWelcome,
  productLaunch,
  changelog,
  newsletter,
  receipt,
  passwordReset,
  onboardingTip,
  eventInvite,
  trialEnding,
  reengagement,
  promoOffer,
  feedbackRequest,
  weeklyDigest,
  videoSpotlight,
  companyAnnouncement,
];
