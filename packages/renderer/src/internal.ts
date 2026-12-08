// Helpers for Mail Quilt's own packages, as `@mailquilt/renderer/internal`.
// They're not documented, and not yet a promise to hosts, so they can change in
// any release.
export { checkableLinkUrls } from "./check-email.js";
export { prepareDynamicDocument } from "./dynamic-render.js";
export type { PersonaEvaluationSummary } from "./dynamic-render.js";
export { GMAIL_CLIP_BYTES, gmailKilobytes } from "./gmail-size.js";
export { socialIconUrl } from "./social-icons.js";
