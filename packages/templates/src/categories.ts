import type {
  CategoryInfo,
  SavedRowCategory,
  StarterEmailCategory,
} from "./types.js";

/** Category metadata for Starter emails, in display order. */
export const STARTER_EMAIL_CATEGORIES: readonly CategoryInfo<StarterEmailCategory>[] =
  [
    {
      description:
        "Welcome flows, day-three product tips, and trial-ending reminders.",
      id: "onboarding",
      label: "Onboarding",
    },
    {
      description:
        "Feature launches, monthly release notes, and video walkthroughs.",
      id: "product",
      label: "Product",
    },
    {
      description:
        "Founder letters, newsletters, weekly digests, and company updates.",
      id: "editorial",
      label: "Editorial",
    },
    {
      description: "High-clarity receipts and account security messages.",
      id: "transactional",
      label: "Transactional",
    },
    {
      description:
        "Event invitations, win-back notes, seasonal offers, and surveys.",
      id: "engagement",
      label: "Engagement",
    },
  ];

/** Category metadata for Saved Rows, in display order. */
export const SAVED_ROW_CATEGORIES: readonly CategoryInfo<SavedRowCategory>[] = [
  {
    description: "Minimal brand wordmarks and navigation bars.",
    id: "header",
    label: "Headers",
  },
  {
    description: "Centered and split-column opening sections.",
    id: "hero",
    label: "Heroes",
  },
  {
    description:
      "Feature grids, metrics, quotes, pricing cards, video, and sign-offs.",
    id: "content",
    label: "Content",
  },
  {
    description: "High-contrast dark bands and subtle tinted action cards.",
    id: "cta",
    label: "Calls to action",
  },
  {
    description: "Social icon bars and light or dark legal footers.",
    id: "footer",
    label: "Footers & social",
  },
];
