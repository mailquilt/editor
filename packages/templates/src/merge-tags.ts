import type { TemplateMergeTag } from "./types.js";

export type { TemplateMergeTag } from "./types.js";

/**
 * Shared Merge Tags used across the Starter emails and Saved Rows in
 * `@mailquilt/templates`. Pass directly to `<mailquilt-editor>`'s `mergeTags`
 * property or `@mailquilt/renderer`'s `checkEmail()`.
 */
export const TEMPLATE_MERGE_TAGS: readonly TemplateMergeTag[] = [
  { label: "First name", name: "first_name", sample: "Maya" },
  { label: "Company name", name: "company_name", sample: "Northstar" },
  {
    label: "Company address",
    name: "company_address",
    sample: "548 Market Street, San Francisco, CA 94104",
  },
  { label: "Sender name", name: "sender_name", sample: "Elena Rostova" },
  {
    label: "Sender role",
    name: "sender_role",
    sample: "Co-founder, Northstar",
  },
  {
    label: "Website URL",
    name: "website_url",
    sample: "https://northstar.example",
  },
  {
    label: "App URL",
    name: "app_url",
    sample: "https://app.northstar.example",
  },
  {
    label: "Primary CTA URL",
    name: "cta_url",
    sample: "https://northstar.example/explore",
  },
  {
    label: "Help center URL",
    name: "help_url",
    sample: "https://northstar.example/help",
  },
  {
    label: "Support email",
    name: "support_email",
    sample: "support@northstar.example",
  },
  {
    label: "Preferences URL",
    name: "preferences_url",
    sample: "https://northstar.example/preferences",
  },
  {
    label: "Unsubscribe URL",
    name: "unsubscribe_url",
    sample: "https://northstar.example/unsubscribe",
    unsubscribe: true,
  },
  {
    label: "Release notes URL",
    name: "changelog_url",
    sample: "https://northstar.example/changelog",
  },
  {
    label: "Status page URL",
    name: "status_url",
    sample: "https://status.northstar.example",
  },
  { label: "Plan name", name: "plan_name", sample: "Team Pro" },
  { label: "Invoice number", name: "invoice_number", sample: "INV-2026-0418" },
  { label: "Invoice date", name: "invoice_date", sample: "April 12, 2026" },
  { label: "Amount paid", name: "amount_paid", sample: "$49.00" },
  {
    label: "Payment method",
    name: "payment_method",
    sample: "Visa ending in 4242",
  },
  {
    label: "Invoice URL",
    name: "invoice_url",
    sample: "https://app.northstar.example/billing/invoices/INV-2026-0418",
  },
  {
    label: "Password reset URL",
    name: "reset_url",
    sample: "https://app.northstar.example/auth/reset",
  },
  { label: "Link expiry (minutes)", name: "expiry_minutes", sample: "30" },
  { label: "Trial days remaining", name: "trial_days_left", sample: "3" },
  {
    label: "Upgrade URL",
    name: "upgrade_url",
    sample: "https://app.northstar.example/billing/upgrade",
  },
  {
    label: "Event date",
    name: "event_date",
    sample: "Thursday, May 14 at 11:00 AM PT",
  },
  {
    label: "Registration URL",
    name: "rsvp_url",
    sample: "https://northstar.example/events/register",
  },
  { label: "Offer code", name: "offer_code", sample: "SPRING25" },
  { label: "Offer end date", name: "offer_expires", sample: "May 31, 2026" },
  {
    label: "Survey URL",
    name: "survey_url",
    sample: "https://northstar.example/feedback",
  },
  {
    label: "Video URL",
    name: "video_url",
    sample: "https://northstar.example/watch/workspace-walkthrough",
  },
  {
    label: "Video thumbnail URL",
    name: "video_thumbnail_url",
    sample: "https://northstar.example/media/walkthrough-thumb.jpg",
  },
  {
    label: "Hero image URL",
    name: "hero_image_url",
    sample: "https://northstar.example/media/hero-workspace.jpg",
  },
];
