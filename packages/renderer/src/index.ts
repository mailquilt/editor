export { MailQuiltError } from "@mailquilt/core";
export type { LoadErrorCode } from "@mailquilt/core";
export { checkEmail } from "./check-email.js";
export type {
  BrandCheckOptions,
  BrandColor,
  BrandFinding,
  BrokenLinkDetail,
  CheckAbortSignal,
  CheckEmailFix,
  CheckEmailOptions,
  CheckMergeTag,
  CheckRule,
  CheckRuleContext,
  CompatibilityCheckOptions,
  CompatibilityDetail,
  CompatibilityFeature,
  Contrast,
  CustomRuleFinding,
  LinkChecker,
  LinkCheckResult,
  Problem,
  ProblemCode,
  ProblemSeverity,
} from "./check-email.js";
export type { PersonaEvaluationSummary } from "./dynamic-render.js";
export { GMAIL_CLIP_BYTES, gmailKilobytes } from "./gmail-size.js";
export { renderEmail } from "./render-email.js";
export { renderText } from "./render-text.js";
export type { RenderTextOptions } from "./render-text.js";
export type { RenderEmailOptions } from "./to-mjml.js";
