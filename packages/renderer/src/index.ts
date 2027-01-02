import type { checkEmail as CheckEmailFn } from "./check-email.js";

export { MailquiltError } from "@mailquilt/core";
export type { LoadErrorCode } from "@mailquilt/core";

/**
 * Checks an email for problems before sending. Loads the checker rules lazily
 * so callers that only render HTML or plain text do not load the checker.
 *
 * Pass a pre-rendered `html` string to avoid compiling the email twice. When
 * `compatibility` is enabled, client advisories carry `severity: "advisory"`;
 * filter on `p.severity !== "advisory"` when gating a send or CI check.
 *
 * @param document - Mailquilt email document (`BlocksDocument`, `HtmlDocument`, or older `v1`–`v6` JSON).
 * @param options - Optional pre-rendered `html`, `mergeTags`, `brand`, `compatibility`, `checkLinks`, `rules`, `signal`, and rendering options.
 * @returns Array of structured `Problem` findings.
 * @throws {MailquiltError} Rejects with a typed `MailquiltError` if `document` fails `loadDocument()`.
 * @example
 * ```ts
 * const html = await renderEmail(savedEmail);
 * const findings = await checkEmail(savedEmail, { html, compatibility: true });
 * const blocking = findings.filter((p) => p.severity !== "advisory");
 * ```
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
  CheckTrackingOverhead,
  CompatibilityCheckOptions,
  CompatibilityDetail,
  CompatibilityFeature,
  Contrast,
  CustomRuleFinding,
  DeliverabilityCheckOptions,
  LinkChecker,
  LinkCheckResult,
  Problem,
  ProblemCode,
  ProblemSeverity,
} from "./check-email.js";
export { GMAIL_CLIP_BYTES, gmailKilobytes } from "./gmail-size.js";
export { createRenderer, renderEmail, renderPreview } from "./render-email.js";
export type { SyncRenderer } from "./render-email.js";
export { htmlToPlainText, renderText } from "./render-text.js";
export type {
  HtmlToPlainTextOptions,
  RenderTextOptions,
} from "./render-text.js";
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
