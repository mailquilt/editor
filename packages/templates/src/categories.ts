import { deepFreeze } from "./freeze.js";
import type {
  CategoryInfo,
  SavedRowCategory,
  StarterEmailCategory,
} from "./types.js";

/** Category metadata for Starter emails, in display order. */
export const STARTER_EMAIL_CATEGORIES: readonly CategoryInfo<StarterEmailCategory>[] =
  deepFreeze([
    {
      description:
        "Monochrome structural skeletons with verified mobile stacking, ready for any brand.",
      id: "wireframes",
      label: "Wireframes",
    },
    {
      description:
        "Email verification, one-time codes, password resets, workspace invites, and sign-in alerts.",
      id: "auth",
      label: "Auth & security",
    },
    {
      description:
        "Subscription receipts, failed-payment notices, order confirmations, and shipping updates.",
      id: "billing",
      label: "Billing & orders",
    },
    {
      description:
        "Welcome messages, trial reminders, saved cart recovery, and low-pressure check-ins.",
      id: "lifecycle",
      label: "Onboarding & lifecycle",
    },
    {
      description:
        "Long-form newsletters, monthly changelogs, and periodic activity summaries.",
      id: "editorial",
      label: "Editorial & updates",
    },
    {
      description:
        "Product launches, timed offers, event invitations, and customer feedback check-ins.",
      id: "campaigns",
      label: "Launches & events",
    },
  ]);

/** Category metadata for Saved Rows, in display order. */
export const SAVED_ROW_CATEGORIES: readonly CategoryInfo<SavedRowCategory>[] =
  deepFreeze([
    {
      description:
        "Brand wordmarks, navigation bars, and top announcement strips.",
      id: "headers",
      label: "Headers",
    },
    {
      description: "Left-aligned, centered, and dark-band opening rows.",
      id: "heroes",
      label: "Heroes",
    },
    {
      description:
        "Multi-column layouts with proper gutters, pull quotes, and ordered steps.",
      id: "content",
      label: "Content",
    },
    {
      description:
        "Line-item tables, metadata tables, code boxes, and key metrics strips.",
      id: "data",
      label: "Data & commerce",
    },
    {
      description: "Action cards, dark CTA bands, and plan highlight cards.",
      id: "conversion",
      label: "Conversion",
    },
    {
      description:
        "Stream-appropriate marketing and transactional footers plus personal sign-offs.",
      id: "footers",
      label: "Footers",
    },
  ]);
