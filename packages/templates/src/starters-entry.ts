export { STARTER_EMAIL_CATEGORIES } from "./categories.js";
export {
  oneTimeCode,
  passwordReset,
  securityAlert,
  teamInvite,
  verifyEmail,
} from "./starters/auth.js";
export {
  orderConfirmation,
  paymentFailed,
  saasInvoice,
  shippingUpdate,
} from "./starters/billing.js";
export {
  eventInvite,
  feedbackSurvey,
  productLaunch,
  seasonalSale,
} from "./starters/campaigns.js";
export {
  activityDigest,
  editorialNewsletter,
  releaseNotes,
} from "./starters/editorial.js";
export { STARTER_EMAILS } from "./starters/index.js";
export {
  abandonedCart,
  trialEnding,
  welcomeEmail,
  winbackCheckIn,
} from "./starters/lifecycle.js";
export {
  wireframeDigestGrid,
  wireframeFeatureSplit,
  wireframePlainLetter,
  wireframeSingleColumn,
} from "./starters/wireframes.js";
export type {
  CategoryInfo,
  StarterEmailCategory,
  StarterEmailMeta,
  TemplateDocument,
  TemplateStarterEmail,
  TemplateStream,
  TemplateTier,
  TemplateTone,
  TemplateVertical,
} from "./types.js";
