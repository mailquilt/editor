import {
  bold,
  br,
  buttonBlock,
  col,
  defineStarterEmail,
  dividerBlock,
  doc,
  emailDoc,
  FONT_SANS,
  headingBlock,
  headingDoc,
  linkText,
  p,
  pad,
  padX,
  row,
  singleColRow,
  socialBlock,
  tag,
  textBlock,
  ul,
  videoBlock,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Flagship feature or product launch announcement with dark hero, feature grid, and stat strip. */
export const productLaunch: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "product",
      description: "Dark hero announcement with feature grid",
      name: "Product launch",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f1f5f9",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Scheduled Workflows 2.0 is live: dry-run previews, per-timezone delivery, and 3x faster runs.",
          style: {
            buttonBackgroundColor: "#1d4ed8",
            buttonBorderRadius: 8,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 34,
            heading2FontSize: 22,
            heading3FontSize: 17,
            linkColor: "#1d4ed8",
            textColor: "#0f172a",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          singleColRow(
            "pl-hero-row",
            "pl-hero-col",
            [
              textBlock(
                "pl-hero-eyebrow",
                doc(p(bold("NEW RELEASE"), "  ·  ", tag("company_name"))),
                {
                  color: "#93c5fd",
                  fontSize: 12,
                  ...pad(0, 0, 10),
                }
              ),
              headingBlock(
                "pl-hero-title",
                1,
                headingDoc(p("Meet Scheduled Workflows 2.0")),
                {
                  color: "#ffffff",
                  ...pad(0, 0, 12),
                  phone: { fontSize: 26 },
                }
              ),
              textBlock(
                "pl-hero-sub",
                doc(
                  p(
                    "Plan multi-step campaigns with live dry-run checks, recipient-timezone windows, and instant rollback — now live in every workspace."
                  )
                ),
                {
                  color: "#e2e8f0",
                  fontSize: 16,
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock(
                "pl-hero-btn",
                "Try Scheduled Workflows now",
                "{{app_url}}",
                {
                  align: "left",
                  backgroundColor: "#ffffff",
                  borderRadius: 8,
                  color: "#0f172a",
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#0f172a",
              ...pad(38, 32),
              phone: {
                ...pad(28, 20),
              },
            }
          ),
          singleColRow(
            "pl-intro-row",
            "pl-intro-col",
            [
              textBlock(
                "pl-intro-text",
                doc(
                  p("Hi ", tag("first_name"), ","),
                  p(
                    "We rebuilt our scheduling engine from the ground up based on how operations and product teams actually ship launches. Every existing workflow runs faster today with zero manual migration."
                  )
                ),
                {
                  ...pad(8, 0, 4),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(24, 32, 8),
              phone: { ...padX(20) },
            }
          ),
          row(
            "pl-features-row",
            [
              col("pl-feat-1-col", 50, [
                headingBlock(
                  "pl-feat-1-title",
                  3,
                  headingDoc(p("Instant dry-run previews")),
                  {
                    ...pad(8, 12, 6, 0),
                    phone: { paddingRight: 0 },
                  }
                ),
                textBlock(
                  "pl-feat-1-body",
                  doc(
                    p(
                      "Inspect rendered messages with real sample values before activating a schedule, catching missing merge tags early."
                    )
                  ),
                  {
                    color: "#475569",
                    fontSize: 14,
                    ...pad(0, 12, 8, 0),
                    phone: { paddingRight: 0 },
                  }
                ),
              ]),
              col("pl-feat-2-col", 50, [
                headingBlock(
                  "pl-feat-2-title",
                  3,
                  headingDoc(p("Per-timezone delivery windows")),
                  {
                    ...pad(8, 0, 6, 12),
                    phone: { paddingLeft: 0 },
                  }
                ),
                textBlock(
                  "pl-feat-2-body",
                  doc(
                    p(
                      "Hold sends until morning in each recipient's local time zone, with automatic quiet-hour safeguards built in."
                    )
                  ),
                  {
                    color: "#475569",
                    fontSize: 14,
                    ...pad(0, 0, 8, 12),
                    phone: { paddingLeft: 0 },
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(8, 32, 24),
              phone: { ...padX(20) },
            }
          ),
          row(
            "pl-stats-row",
            [
              col("pl-stat-1-col", 33.33, [
                textBlock("pl-stat-1-val", doc(p(bold("3x"))), {
                  align: "center",
                  color: "#0f172a",
                  fontSize: 26,
                  ...pad(8, 8, 2),
                }),
                textBlock("pl-stat-1-lbl", doc(p("Faster batch runs")), {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
              col("pl-stat-2-col", 33.33, [
                textBlock("pl-stat-2-val", doc(p(bold("99.98%"))), {
                  align: "center",
                  color: "#0f172a",
                  fontSize: 26,
                  ...pad(8, 8, 2),
                }),
                textBlock("pl-stat-2-lbl", doc(p("Delivery uptime")), {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
              col("pl-stat-3-col", 33.34, [
                textBlock("pl-stat-3-val", doc(p(bold("0"))), {
                  align: "center",
                  color: "#0f172a",
                  fontSize: 26,
                  ...pad(8, 8, 2),
                }),
                textBlock("pl-stat-3-lbl", doc(p("Migration steps")), {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
            ],
            {
              backgroundColor: "#f8fafc",
              ...pad(16, 20),
            }
          ),
          singleColRow(
            "pl-cta-row",
            "pl-cta-col",
            [
              buttonBlock(
                "pl-bottom-cta",
                "Explore the full launch guide",
                "{{cta_url}}",
                {
                  align: "center",
                  ...pad(4, 0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(24, 32, 28),
            }
          ),
          singleColRow(
            "pl-footer-row",
            "pl-footer-col",
            [
              socialBlock(
                "pl-social",
                [
                  { network: "website", url: "{{website_url}}" },
                  {
                    network: "linkedin",
                    url: "https://linkedin.com/company/northstar",
                  },
                  { network: "x", url: "https://x.com/northstar" },
                ],
                {
                  align: "center",
                  iconSize: 32,
                  iconStyle: "white",
                  ...pad(0, 0, 14),
                }
              ),
              textBlock(
                "pl-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    " · ",
                    linkText("Unsubscribe", "{{unsubscribe_url}}")
                  )
                ),
                {
                  align: "center",
                  color: "#cbd5e1",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#0f172a",
              ...pad(28, 28, 32),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Monthly release notes and structured product changelog. */
export const changelog: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "product",
      description: "Structured release notes for product updates",
      name: "Monthly changelog",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "April release notes: real-time webhook replay, faster keyboard navigation, and 4 fixes.",
          style: {
            buttonBackgroundColor: "#4338ca",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 30,
            heading2FontSize: 20,
            heading3FontSize: 16,
            linkColor: "#4338ca",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          row(
            "cl-header-row",
            [
              col(
                "cl-header-left",
                67,
                [
                  textBlock(
                    "cl-brand",
                    doc(
                      p(
                        tag("company_name", [{ type: "bold" }]),
                        bold(" Changelog")
                      )
                    ),
                    {
                      color: "#18181b",
                      fontSize: 17,
                      ...pad(8, 8, 8, 0),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
              col(
                "cl-header-right",
                33,
                [
                  textBlock("cl-date", doc(p("April 2026")), {
                    align: "right",
                    color: "#52525b",
                    fontSize: 13,
                    ...pad(8, 0, 8, 8),
                  }),
                ],
                { verticalAlign: "middle" }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(24, 32, 8),
              phone: { ...padX(20) },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "cl-body-row",
            "cl-body-col",
            [
              dividerBlock("cl-top-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 20),
                thickness: 1,
              }),
              headingBlock(
                "cl-title",
                1,
                headingDoc(p("What shipped in April")),
                {
                  ...pad(0, 0, 10),
                  phone: { fontSize: 25 },
                }
              ),
              textBlock(
                "cl-intro",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    " — here is a quick summary of the new capabilities and polish improvements that landed in ",
                    tag("company_name"),
                    " this month."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              textBlock("cl-f1-tag", doc(p(bold("NEW"))), {
                color: "#4338ca",
                fontSize: 11,
                ...pad(4, 0),
              }),
              headingBlock(
                "cl-f1-title",
                2,
                headingDoc(p("Real-time webhook replay")),
                {
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "cl-f1-body",
                doc(
                  p(
                    "Inspect failed delivery payloads and replay individual events from your workspace log without writing a single script. ",
                    linkText(
                      "Read the webhook replay docs",
                      "{{changelog_url}}"
                    )
                  )
                ),
                {
                  ...pad(0, 0, 18),
                }
              ),
              dividerBlock("cl-mid-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 18),
                thickness: 1,
              }),
              textBlock("cl-f2-tag", doc(p(bold("IMPROVED"))), {
                color: "#047857",
                fontSize: 11,
                ...pad(0, 0, 4),
              }),
              headingBlock(
                "cl-f2-title",
                2,
                headingDoc(p("Faster keyboard navigation across tables")),
                {
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "cl-f2-body",
                doc(
                  p(
                    "Move between rows, open filters, and copy document IDs with single-key shortcuts. Focus rings now stay visible across both light and dark themes."
                  )
                ),
                {
                  ...pad(0, 0, 20),
                }
              ),
              textBlock(
                "cl-fixes-box",
                doc(
                  p(bold("Also shipped this month")),
                  ul(
                    p(
                      "Reduced cold HTML export latency by 34% on large digests."
                    ),
                    p(
                      "Added automatic phone-padding scaling for three-column rows."
                    ),
                    p("Fixed duplicate focus announcements in nested menus."),
                    p(
                      "Improved CSV export formatting for custom timestamp columns."
                    )
                  )
                ),
                {
                  borderColor: "#e4e4e7",
                  borderRadius: 6,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#f4f4f5",
                  color: "#18181b",
                  fontSize: 14,
                  ...pad(18, 20),
                }
              ),
              buttonBlock(
                "cl-cta",
                "Read the full April release notes",
                "{{changelog_url}}",
                {
                  align: "left",
                  ...pad(22, 0, 8),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 32, 24),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "cl-footer-row",
            "cl-footer-col",
            [
              textBlock(
                "cl-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    " · ",
                    linkText(
                      "Unsubscribe from release notes",
                      "{{unsubscribe_url}}"
                    )
                  )
                ),
                {
                  align: "center",
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f4f4f5",
              ...pad(20, 24, 24),
            }
          ),
        ]
      )
  );

/** Video demo and walkthrough spotlight built around a Video Block. */
export const videoSpotlight: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "product",
      description: "Walkthrough highlight built around a Video Block",
      name: "Video spotlight",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f1f5f9",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Watch our 3-minute walkthrough on building reusable rows and checking mobile layout.",
          style: {
            buttonBackgroundColor: "#1d4ed8",
            buttonBorderRadius: 8,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 20,
            heading3FontSize: 16,
            linkColor: "#1d4ed8",
            textColor: "#0f172a",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          singleColRow(
            "vs-header-row",
            "vs-header-col",
            [
              textBlock(
                "vs-brand",
                doc(
                  p(
                    tag("company_name", [{ type: "bold" }]),
                    " · Product Walkthrough"
                  )
                ),
                {
                  color: "#475569",
                  fontSize: 13,
                  ...pad(4, 0, 12),
                }
              ),
              dividerBlock("vs-top-rule", {
                color: "#e2e8f0",
                ...pad(0),
                thickness: 1,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(24, 32, 8),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "vs-video-row",
            "vs-video-col",
            [
              headingBlock(
                "vs-title",
                1,
                headingDoc(p("Build a complete launch email in three minutes")),
                {
                  ...pad(12, 0, 10),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "vs-intro",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    " — we recorded a short, unscripted walkthrough showing how teams compose reusable layouts, adjust phone spacing, and pass every pre-send check."
                  )
                ),
                {
                  color: "#334155",
                  ...pad(0, 0, 18),
                }
              ),
              videoBlock("vs-video", {
                alt: "Three-minute walkthrough showing email layout assembly and desktop-to-phone previews",
                color: "#1d4ed8",
                label: "Watch the 3-minute walkthrough",
                ...pad(0, 0, 16),
                play: "below",
                thumbnail: "{{video_thumbnail_url}}",
                url: "{{video_url}}",
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(4, 32, 12),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "vs-chapters-row",
            "vs-chapters-col",
            [
              headingBlock(
                "vs-chapters-title",
                2,
                headingDoc(p("Inside this walkthrough")),
                {
                  ...pad(4, 0, 8),
                }
              ),
              textBlock(
                "vs-chapters-list",
                doc(
                  ul(
                    p(
                      bold("0:00 — Shared styles: "),
                      "Setting fonts, link colors, and button corners once."
                    ),
                    p(
                      bold("1:12 — Saved rows: "),
                      "Dropping pre-approved headers, feature grids, and footers."
                    ),
                    p(
                      bold("2:25 — Check mode: "),
                      "Verifying contrast ratios, merge tags, and plain-text output."
                    )
                  )
                ),
                {
                  color: "#334155",
                  fontSize: 15,
                  ...pad(0, 0, 18),
                }
              ),
              buttonBlock(
                "vs-cta",
                "Open your workspace to try it",
                "{{app_url}}",
                {
                  align: "left",
                  ...pad(4, 0, 8),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(8, 32, 28),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "vs-footer-row",
            "vs-footer-col",
            [
              socialBlock(
                "vs-social",
                [
                  { network: "youtube", url: "https://youtube.com/@northstar" },
                  { network: "website", url: "{{website_url}}" },
                  {
                    network: "linkedin",
                    url: "https://linkedin.com/company/northstar",
                  },
                ],
                {
                  align: "center",
                  iconSize: 32,
                  iconStyle: "color",
                  ...pad(4, 0, 12),
                }
              ),
              textBlock(
                "vs-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    " · ",
                    linkText("Unsubscribe", "{{unsubscribe_url}}")
                  )
                ),
                {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f8fafc",
              ...pad(18, 28, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );
