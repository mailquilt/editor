import type { checkEmail as CheckEmailFn } from "./check-email.js";

export { MailquiltError } from "@mailquilt/core";
export type { LoadErrorCode } from "@mailquilt/core";

/**
 * Checks an email for problems before sending. Loads the checker rules lazily
 * so callers that only render HTML or plain text do not load the checker.
 */
export const checkEmail: typeof CheckEmailFn = async (...args) => {
  const { checkEmail: run } = await import("./check-email.js");
  return run(...args);
};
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
export { createRenderer, renderEmail, renderPreview } from "./render-email.js";
export type { SyncRenderer } from "./render-email.js";
export { renderText } from "./render-text.js";
export type { RenderTextOptions } from "./render-text.js";
export type {
  RenderEmailOptions,
  RenderPreviewOptions,
} from "./compile-html.js";
export { socialIconUrl } from "./social-icons.js";
export { headingToHtml, richTextToHtml } from "./text-to-html.js";
export type {
  HeadingHtmlOptions,
  RichTextHtmlOptions,
} from "./text-to-html.js";
