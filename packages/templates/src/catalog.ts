import { deepFreeze } from "./freeze.js";
import type {
  SavedRowFilterCriteria,
  SavedRowMeta,
  StarterEmailMeta,
  StarterFilterCriteria,
} from "./types.js";

export {
  SAVED_ROW_CATEGORIES,
  STARTER_EMAIL_CATEGORIES,
} from "./categories.js";
export type {
  CategoryInfo,
  SavedRowCategory,
  SavedRowFilterCriteria,
  SavedRowMeta,
  StarterEmailCategory,
  StarterEmailMeta,
  StarterFilterCriteria,
  TemplateStream,
  TemplateTier,
  TemplateTone,
  TemplateVertical,
} from "./types.js";

/**
 * Lightweight metadata-only index of all 24 Starter emails.
 * Import from `@mailquilt/templates/catalog` to render pickers or search UIs
 * without bundling document payloads.
 */
export const STARTER_EMAIL_CATALOG: readonly StarterEmailMeta[] = deepFreeze([
  {
    category: "wireframes",
    description: "Narrow left-aligned letter with signature and plain footer",
    exportName: "wireframePlainLetter",
    id: "wireframe-plain-letter",
    name: "Plain letter",
    stream: "lifecycle",
    subject: "Quick update from {{company_name}}",
    tier: "wireframe",
    tone: "plain-letter",
    useCase:
      "Send a personal founder note, account check-in, or customer reply without visual chrome.",
    verticals: ["general", "saas", "b2b", "creator"],
  },
  {
    category: "wireframes",
    description: "Focused single-column hierarchy with one primary action",
    exportName: "wireframeSingleColumn",
    id: "wireframe-single-column",
    name: "Single-column layout",
    stream: "marketing",
    subject: "{{company_name}} announcement",
    tier: "wireframe",
    tone: "minimal",
    useCase:
      "Start from a clean, single-column structural wireframe ready to style in the Email Inspector.",
    verticals: ["general", "saas", "ecommerce", "b2b"],
  },
  {
    category: "wireframes",
    description: "Opening headline above two guttered 50/50 content columns",
    exportName: "wireframeFeatureSplit",
    id: "wireframe-feature-split",
    name: "Two-column split",
    stream: "marketing",
    subject: "Two highlights from {{company_name}}",
    tier: "wireframe",
    tone: "minimal",
    useCase:
      "Pair a lead message with two side-by-side feature, product, or article blocks.",
    verticals: ["general", "saas", "ecommerce"],
  },
  {
    category: "wireframes",
    description: "Lead feature above a balanced three-column row",
    exportName: "wireframeDigestGrid",
    id: "wireframe-digest-grid",
    name: "Three-column grid",
    stream: "editorial",
    subject: "This week at {{company_name}}",
    tier: "wireframe",
    tone: "minimal",
    useCase:
      "Structure a roundup, product trio, or digest with a lead item above three equal columns.",
    verticals: ["general", "ecommerce", "creator"],
  },
  {
    category: "auth",
    description: "Focused email confirmation with expiry notice",
    exportName: "verifyEmail",
    id: "verify-email",
    name: "Verify email",
    stream: "transactional",
    subject: "Confirm your email address for {{company_name}}",
    tier: "designed",
    tone: "minimal",
    useCase:
      "Verify a new user's email address on signup with one clear action and expiry window.",
    verticals: ["general", "saas", "ecommerce", "b2b"],
  },
  {
    category: "auth",
    description: "Compact utility card with high-legibility one-time code",
    exportName: "oneTimeCode",
    id: "one-time-code",
    name: "Verification code",
    stream: "transactional",
    subject: "{{otp_code}} is your {{company_name}} verification code",
    tier: "designed",
    tone: "minimal",
    useCase:
      "Deliver a 6-digit login or MFA verification code that is effortless to read and copy on phones.",
    verticals: ["general", "saas", "ecommerce", "b2b"],
  },
  {
    category: "auth",
    description: "Direct password reset link with expiry and safety guidance",
    exportName: "passwordReset",
    id: "password-reset",
    name: "Password reset",
    stream: "transactional",
    subject: "Reset your {{company_name}} password",
    tier: "designed",
    tone: "minimal",
    useCase:
      "Send a one-time password recovery link with clear expiration timing and safety instructions.",
    verticals: ["general", "saas", "ecommerce", "b2b"],
  },
  {
    category: "auth",
    description: "Workspace invitation with inviter, team, and role details",
    exportName: "teamInvite",
    id: "team-invite",
    name: "Team invitation",
    stream: "transactional",
    subject: "{{inviter_name}} invited you to {{workspace_name}}",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Invite a colleague or collaborator into a shared workspace with clear role and sender context.",
    verticals: ["saas", "b2b"],
  },
  {
    category: "auth",
    description: "New sign-in alert with device, location, and IP table",
    exportName: "securityAlert",
    id: "security-alert",
    name: "New sign-in alert",
    stream: "transactional",
    subject: "New sign-in to your {{company_name}} account",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Alert a user immediately when a new device or location accesses their account.",
    verticals: ["general", "saas", "b2b", "ecommerce"],
  },
  {
    category: "billing",
    description: "Clean subscription receipt with itemized table and PDF link",
    exportName: "saasInvoice",
    id: "saas-invoice",
    name: "Subscription receipt",
    stream: "transactional",
    subject: "Receipt from {{company_name}} ({{invoice_number}})",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Send a clear monthly or annual SaaS billing receipt with line items and an invoice download link.",
    verticals: ["saas", "b2b"],
  },
  {
    category: "billing",
    description: "Factual dunning notice with retry date and card update CTA",
    exportName: "paymentFailed",
    id: "payment-failed",
    name: "Payment failed",
    stream: "transactional",
    subject: "Action needed: payment for {{company_name}} did not go through",
    tier: "designed",
    tone: "plain-letter",
    useCase:
      "Recover involuntary subscription churn with a calm notice, retry date, and one-click billing update.",
    verticals: ["saas", "b2b"],
  },
  {
    category: "billing",
    description: "Itemized order receipt with shipping and payment summary",
    exportName: "orderConfirmation",
    id: "order-confirmation",
    name: "Order confirmation",
    stream: "transactional",
    subject: "Order {{order_number}} confirmed",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Confirm an e-commerce purchase with line items, shipping destination, and order tracking link.",
    verticals: ["ecommerce"],
  },
  {
    category: "billing",
    description: "Dispatch notice with tracking number and delivery estimate",
    exportName: "shippingUpdate",
    id: "shipping-update",
    name: "Shipment dispatched",
    stream: "transactional",
    subject: "Order {{order_number}} has shipped",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Notify buyers when their package ships with carrier, tracking code, and estimated arrival.",
    verticals: ["ecommerce"],
  },
  {
    category: "lifecycle",
    description: "Focused onboarding welcome with three clean setup steps",
    exportName: "welcomeEmail",
    id: "welcome-email",
    name: "Welcome",
    stream: "lifecycle",
    subject: "Welcome to {{company_name}}, {{first_name}}",
    tier: "designed",
    tone: "minimal",
    useCase:
      "Greet new accounts with one obvious first action and three scannable setup milestones.",
    verticals: ["saas", "b2b", "general"],
  },
  {
    category: "lifecycle",
    description: "Usage-backed trial reminder with calm upgrade action",
    exportName: "trialEnding",
    id: "trial-ending",
    name: "Trial ending",
    stream: "lifecycle",
    subject: "Your {{plan_name}} trial ends in {{trial_days_left}} days",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Remind trial users of what their team built and give them a clear path to upgrade or extend.",
    verticals: ["saas", "b2b"],
  },
  {
    category: "lifecycle",
    description: "Saved cart reminder with itemized table and checkout link",
    exportName: "abandonedCart",
    id: "abandoned-cart",
    name: "Saved cart reminder",
    stream: "lifecycle",
    subject: "Your cart at {{company_name}} is saved",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Recover incomplete checkouts with an itemized cart recap and straightforward return policy.",
    verticals: ["ecommerce"],
  },
  {
    category: "lifecycle",
    description: "Personal low-pressure check-in with recent improvements",
    exportName: "winbackCheckIn",
    id: "winback-check-in",
    name: "Account check-in",
    stream: "lifecycle",
    subject: "Quick update from {{company_name}}",
    tier: "designed",
    tone: "plain-letter",
    useCase:
      "Re-engage dormant users respectfully with concrete product improvements and a one-click opt-out.",
    verticals: ["saas", "b2b", "creator"],
  },
  {
    category: "editorial",
    description:
      "Print-inspired masthead, lead essay, two-column picks, and quote",
    exportName: "editorialNewsletter",
    id: "editorial-newsletter",
    name: "Editorial newsletter",
    stream: "editorial",
    subject: "Issue 19: The quiet cost of always-on notifications",
    tier: "designed",
    tone: "editorial",
    useCase:
      "Publish a recurring creator essay, company dispatch, or curated B2B reading list.",
    verticals: ["creator", "b2b", "general"],
  },
  {
    category: "editorial",
    description:
      "Scannable monthly release notes for product and engineering updates",
    exportName: "releaseNotes",
    id: "release-notes",
    name: "Monthly changelog",
    stream: "editorial",
    subject: "{{company_name}} changelog — {{report_period}}",
    tier: "designed",
    tone: "minimal",
    useCase:
      "Share shipped features, improvements, and fixes in a crisp, scannable monthly digest.",
    verticals: ["saas", "b2b"],
  },
  {
    category: "editorial",
    description: "Periodic KPI report with stat strip and breakdown table",
    exportName: "activityDigest",
    id: "activity-digest",
    name: "Activity summary",
    stream: "editorial",
    subject: "Your {{report_period}} summary for {{workspace_name}}",
    tier: "designed",
    tone: "tabular",
    useCase:
      "Reinforce retention by sending automated weekly or monthly usage and performance summaries.",
    verticals: ["saas", "b2b", "creator"],
  },
  {
    category: "campaigns",
    description:
      "Bold dark-hero launch announcement with two-column highlights",
    exportName: "productLaunch",
    id: "product-launch",
    name: "Product launch",
    stream: "marketing",
    subject: "Introducing Offline Sync in {{company_name}}",
    tier: "designed",
    tone: "bold",
    useCase:
      "Announce a flagship release or major product milestone with a high-contrast opening band.",
    verticals: ["saas", "b2b", "general"],
  },
  {
    category: "campaigns",
    description: "Restrained retail offer with hero band and promo code box",
    exportName: "seasonalSale",
    id: "seasonal-sale",
    name: "Promotional offer",
    stream: "marketing",
    subject: "20% off the spring archive through {{offer_expires}}",
    tier: "designed",
    tone: "bold",
    useCase:
      "Run a timed discount or seasonal archive sale with a clear code box and zero visual clutter.",
    verticals: ["ecommerce", "general"],
  },
  {
    category: "campaigns",
    description: "Live session invitation with schedule table and speakers",
    exportName: "eventInvite",
    id: "event-invite",
    name: "Event invitation",
    stream: "marketing",
    subject: "Live session on {{event_date}}: Building resilient APIs",
    tier: "designed",
    tone: "editorial",
    useCase:
      "Invite attendees to a workshop, webinar, or community talk with explicit date/time and agenda.",
    verticals: ["events", "saas", "b2b"],
  },
  {
    category: "campaigns",
    description:
      "One-question customer pulse check with 1-click rating buttons",
    exportName: "feedbackSurvey",
    id: "feedback-survey",
    name: "Feedback check-in",
    stream: "lifecycle",
    subject: "One quick question about {{company_name}}",
    tier: "designed",
    tone: "minimal",
    useCase:
      "Collect fast post-onboarding or post-purchase sentiment with a single click inside the email.",
    verticals: ["general", "saas", "ecommerce", "b2b"],
  },
]);

/**
 * Lightweight metadata-only index of all 20 Saved Rows.
 * Import from `@mailquilt/templates/catalog` to render row pickers without
 * bundling row payloads.
 */
export const SAVED_ROW_CATALOG: readonly SavedRowMeta[] = deepFreeze([
  {
    category: "headers",
    description: "Single-row brand wordmark with a crisp bottom divider.",
    exportName: "headerWordmark",
    id: "header-wordmark",
    inheritsEmailStyle: true,
    name: "Brand wordmark",
  },
  {
    category: "headers",
    description:
      "Brand wordmark paired with three right-aligned navigation links.",
    exportName: "headerNavigation",
    id: "header-navigation",
    inheritsEmailStyle: true,
    name: "Header with navigation",
  },
  {
    category: "headers",
    description: "Compact high-contrast top announcement strip with link.",
    exportName: "headerAnnouncement",
    id: "header-announcement",
    inheritsEmailStyle: false,
    name: "Announcement strip",
  },
  {
    category: "heroes",
    description: "Left-aligned headline, lead paragraph, and primary button.",
    exportName: "heroMinimal",
    id: "hero-minimal",
    inheritsEmailStyle: true,
    name: "Left-aligned hero",
  },
  {
    category: "heroes",
    description: "Centered headline, supporting copy, and primary button.",
    exportName: "heroCentered",
    id: "hero-centered",
    inheritsEmailStyle: true,
    name: "Centered hero",
  },
  {
    category: "heroes",
    description:
      "High-contrast dark band with inverted button for major launches.",
    exportName: "heroDarkBand",
    id: "hero-dark-band",
    inheritsEmailStyle: false,
    name: "Dark hero band",
  },
  {
    category: "content",
    description:
      "Two guttered 50/50 columns with top rules that stack cleanly on phones.",
    exportName: "twoColumnCards",
    id: "two-column-cards",
    inheritsEmailStyle: true,
    name: "Two-column highlights",
  },
  {
    category: "content",
    description:
      "Three equal columns with clean spacing for summaries or catalog items.",
    exportName: "threeColumnRow",
    id: "three-column-row",
    inheritsEmailStyle: true,
    name: "Three-column grid",
  },
  {
    category: "content",
    description: "Framed pull quote or customer endorsement with attribution.",
    exportName: "pullQuote",
    id: "pull-quote",
    inheritsEmailStyle: true,
    name: "Pull quote",
  },
  {
    category: "content",
    description: "Ordered three-step onboarding or setup checklist.",
    exportName: "numberedSteps",
    id: "numbered-steps",
    inheritsEmailStyle: true,
    name: "Three-step checklist",
  },
  {
    category: "data",
    description:
      "Itemized Table Block with header row and right-aligned prices.",
    exportName: "lineItemsTable",
    id: "line-items-table",
    inheritsEmailStyle: true,
    name: "Line-items table",
  },
  {
    category: "data",
    description:
      "Key-value summary table for order, billing, or security details.",
    exportName: "metadataTable",
    id: "metadata-table",
    inheritsEmailStyle: true,
    name: "Key-value details table",
  },
  {
    category: "data",
    description:
      "High-legibility bordered box for verification or discount codes.",
    exportName: "codeBox",
    id: "code-box",
    inheritsEmailStyle: false,
    name: "Verification / promo code box",
  },
  {
    category: "data",
    description:
      "Three-column metrics row for activity summaries and highlights.",
    exportName: "metricsStrip",
    id: "metrics-strip",
    inheritsEmailStyle: true,
    name: "Key metrics strip",
  },
  {
    category: "conversion",
    description: "Framed callout card with headline, copy, and primary button.",
    exportName: "ctaCard",
    id: "cta-card",
    inheritsEmailStyle: true,
    name: "Action card",
  },
  {
    category: "conversion",
    description:
      "High-contrast dark band with centered headline and inverted button.",
    exportName: "ctaBandDark",
    id: "cta-band-dark",
    inheritsEmailStyle: false,
    name: "Dark CTA band",
  },
  {
    category: "conversion",
    description:
      "Plan highlight card with price, included items, and upgrade CTA.",
    exportName: "planCard",
    id: "plan-card",
    inheritsEmailStyle: true,
    name: "Plan highlight card",
  },
  {
    category: "footers",
    description:
      "Marketing footer with social icons, physical address, preferences, and unsubscribe link.",
    exportName: "footerMarketing",
    id: "footer-marketing",
    inheritsEmailStyle: true,
    name: "Marketing footer",
  },
  {
    category: "footers",
    description:
      "Transactional footer with business address and support contact, omitting marketing opt-out.",
    exportName: "footerTransactional",
    id: "footer-transactional",
    inheritsEmailStyle: true,
    name: "Transactional footer",
  },
  {
    category: "footers",
    description: "Conversational closing line with sender name and role.",
    exportName: "personalSignOff",
    id: "personal-sign-off",
    inheritsEmailStyle: true,
    name: "Personal sign-off",
  },
]);

/** Filters any Starter email list (`STARTER_EMAILS` or `STARTER_EMAIL_CATALOG`) by facet and search query. */
export const filterStarters = <T extends StarterEmailMeta>(
  items: readonly T[],
  criteria: StarterFilterCriteria
): T[] => {
  const q = criteria.query?.trim().toLowerCase();
  return items.filter((item) => {
    if (criteria.category && item.category !== criteria.category) {
      return false;
    }
    if (criteria.stream && item.stream !== criteria.stream) {
      return false;
    }
    if (criteria.tier && item.tier !== criteria.tier) {
      return false;
    }
    if (criteria.tone && item.tone !== criteria.tone) {
      return false;
    }
    if (criteria.vertical && !item.verticals.includes(criteria.vertical)) {
      return false;
    }
    if (q) {
      const haystack =
        `${item.name} ${item.description} ${item.useCase} ${item.id} ${item.category} ${item.verticals.join(" ")}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
};

/** Filters any Saved Row list (`SAVED_ROWS` or `SAVED_ROW_CATALOG`) by category, style inheritance, or search query. */
export const filterSavedRows = <T extends SavedRowMeta>(
  items: readonly T[],
  criteria: SavedRowFilterCriteria
): T[] => {
  const q = criteria.query?.trim().toLowerCase();
  return items.filter((item) => {
    if (criteria.category && item.category !== criteria.category) {
      return false;
    }
    if (
      criteria.inheritsEmailStyle !== undefined &&
      item.inheritsEmailStyle !== criteria.inheritsEmailStyle
    ) {
      return false;
    }
    if (q) {
      const haystack =
        `${item.name} ${item.description} ${item.id} ${item.category}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
};
