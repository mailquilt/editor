import { deepFreeze } from "./freeze.js";
import type { TemplateMergeTag, TemplateStream } from "./types.js";

export type { TemplateMergeTag, TemplateStream } from "./types.js";

/**
 * Shared transactional and identity Merge Tags used across Starter emails and
 * Saved Rows (without an `unsubscribe` flag, suitable for transactional
 * `checkEmail()` runs).
 */
export const TRANSACTIONAL_MERGE_TAGS: readonly TemplateMergeTag[] = deepFreeze(
  [
    { label: "First name", name: "first_name", sample: "Hannah" },
    {
      label: "Recipient email",
      name: "user_email",
      sample: "hannah@fieldwork.co",
    },
    { label: "Company name", name: "company_name", sample: "Kestrel" },
    {
      label: "Company address",
      name: "company_address",
      sample: "214 NW Flanders St, Portland, OR 97209",
    },
    { label: "Sender name", name: "sender_name", sample: "Daniel Okafor" },
    {
      label: "Sender role",
      name: "sender_role",
      sample: "Product Lead, Kestrel",
    },
    {
      label: "Website URL",
      name: "website_url",
      sample: "https://kestrel.example",
    },
    {
      label: "App URL",
      name: "app_url",
      sample: "https://app.kestrel.example",
    },
    {
      label: "Help center URL",
      name: "help_url",
      sample: "https://kestrel.example/help",
    },
    {
      label: "Support email",
      name: "support_email",
      sample: "support@kestrel.example",
    },
    {
      label: "Primary CTA URL",
      name: "cta_url",
      sample: "https://kestrel.example/explore",
    },
    {
      label: "Verification URL",
      name: "verify_url",
      sample: "https://app.kestrel.example/auth/verify",
    },
    { label: "One-time code", name: "otp_code", sample: "482 910" },
    {
      label: "Password reset URL",
      name: "reset_url",
      sample: "https://app.kestrel.example/auth/reset",
    },
    { label: "Link expiry (minutes)", name: "expiry_minutes", sample: "20" },
    { label: "Inviter name", name: "inviter_name", sample: "Claire Bennett" },
    {
      label: "Workspace name",
      name: "workspace_name",
      sample: "Fieldwork Studio",
    },
    { label: "Member role", name: "member_role", sample: "Editor" },
    {
      label: "Invitation URL",
      name: "invite_url",
      sample: "https://app.kestrel.example/invites/accept",
    },
    { label: "Login device", name: "login_device", sample: "Chrome on macOS" },
    { label: "Login location", name: "login_location", sample: "Seattle, WA" },
    { label: "Login IP", name: "login_ip", sample: "198.51.100.42" },
    {
      label: "Login time",
      name: "login_time",
      sample: "May 14, 2026 at 09:42 UTC",
    },
    {
      label: "Security settings URL",
      name: "security_url",
      sample: "https://app.kestrel.example/settings/security",
    },
    { label: "Plan name", name: "plan_name", sample: "Team" },
    {
      label: "Invoice number",
      name: "invoice_number",
      sample: "INV-2026-0842",
    },
    { label: "Invoice date", name: "invoice_date", sample: "May 1, 2026" },
    {
      label: "Billing period",
      name: "billing_period",
      sample: "May 1 – May 31, 2026",
    },
    { label: "Amount paid", name: "amount_paid", sample: "$48.00" },
    {
      label: "Payment method",
      name: "payment_method",
      sample: "Visa ending in 4242",
    },
    {
      label: "Invoice URL",
      name: "invoice_url",
      sample: "https://app.kestrel.example/billing/invoices/INV-2026-0842",
    },
    { label: "Retry date", name: "retry_date", sample: "May 18, 2026" },
    {
      label: "Update billing URL",
      name: "billing_url",
      sample: "https://app.kestrel.example/billing/payment-method",
    },
    { label: "Order number", name: "order_number", sample: "ORD-10492" },
    { label: "Order date", name: "order_date", sample: "May 12, 2026" },
    { label: "Order total", name: "order_total", sample: "$134.00" },
    {
      label: "Shipping address",
      name: "shipping_address",
      sample: "Hannah Park, 812 Pine St Apt 4B, Seattle, WA 98101",
    },
    {
      label: "Order status URL",
      name: "order_url",
      sample: "https://kestrel.example/orders/ORD-10492",
    },
    { label: "Carrier name", name: "carrier_name", sample: "UPS Ground" },
    {
      label: "Tracking number",
      name: "tracking_number",
      sample: "1Z999AA10123456784",
    },
    {
      label: "Estimated delivery",
      name: "delivery_eta",
      sample: "Thursday, May 16",
    },
    {
      label: "Tracking URL",
      name: "tracking_url",
      sample: "https://kestrel.example/track/1Z999AA10123456784",
    },
    { label: "Trial days remaining", name: "trial_days_left", sample: "3" },
    {
      label: "Upgrade URL",
      name: "upgrade_url",
      sample: "https://app.kestrel.example/billing/upgrade",
    },
    {
      label: "Checkout URL",
      name: "checkout_url",
      sample: "https://kestrel.example/checkout/resume",
    },
    {
      label: "Release notes URL",
      name: "changelog_url",
      sample: "https://kestrel.example/changelog",
    },
    { label: "Reporting period", name: "report_period", sample: "April 2026" },
    { label: "Offer code", name: "offer_code", sample: "ARCHIVE20" },
    { label: "Offer end date", name: "offer_expires", sample: "May 31, 2026" },
    {
      label: "Event date",
      name: "event_date",
      sample: "Thursday, June 4 at 10:00 AM PT",
    },
    {
      label: "Registration URL",
      name: "rsvp_url",
      sample: "https://kestrel.example/events/register",
    },
    {
      label: "Survey URL",
      name: "survey_url",
      sample: "https://kestrel.example/feedback",
    },
    {
      label: "LinkedIn URL",
      name: "social_linkedin_url",
      sample: "https://linkedin.com/company/kestrel-example",
    },
    {
      label: "X URL",
      name: "social_x_url",
      sample: "https://x.com/kestrel_example",
    },
    {
      label: "Instagram URL",
      name: "social_instagram_url",
      sample: "https://instagram.com/kestrel.example",
    },
  ]
);

/** Subscription preference and opt-out Merge Tags required on marketing and editorial mail. */
export const SUBSCRIPTION_MERGE_TAGS: readonly TemplateMergeTag[] = deepFreeze([
  {
    label: "Preferences URL",
    name: "preferences_url",
    sample: "https://kestrel.example/preferences",
  },
  {
    label: "Unsubscribe URL",
    name: "unsubscribe_url",
    sample: "https://kestrel.example/unsubscribe",
    unsubscribe: true,
  },
]);

/**
 * Full shared Merge Tag catalog used across `@mailquilt/templates` (includes
 * `unsubscribe_url` marked with `unsubscribe: true`). Pass directly to
 * `<mailquilt-editor>`'s `mergeTags` property or `@mailquilt/renderer`'s
 * `checkEmail()` for marketing, lifecycle, and editorial templates.
 */
export const TEMPLATE_MERGE_TAGS: readonly TemplateMergeTag[] = deepFreeze([
  ...TRANSACTIONAL_MERGE_TAGS,
  ...SUBSCRIPTION_MERGE_TAGS,
]);

/**
 * Returns the stream-appropriate Merge Tag list for `checkEmail()`:
 * transactional streams omit `unsubscribe: true` so receipts and auth emails
 * are not flagged for lacking a marketing unsubscribe link.
 */
export const mergeTagsForStream = (
  stream: TemplateStream
): readonly TemplateMergeTag[] =>
  stream === "transactional" ? TRANSACTIONAL_MERGE_TAGS : TEMPLATE_MERGE_TAGS;
