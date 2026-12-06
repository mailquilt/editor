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
                  paddingBottom: 10,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              headingBlock(
                "pl-hero-title",
                1,
                headingDoc(p("Meet Scheduled Workflows 2.0")),
                {
                  color: "#ffffff",
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 22,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#0f172a",
              paddingBottom: 38,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 38,
              phone: {
                paddingBottom: 28,
                paddingLeft: 20,
                paddingRight: 20,
                paddingTop: 28,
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
                  paddingBottom: 4,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 8,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 8,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 24,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                    paddingBottom: 6,
                    paddingLeft: 0,
                    paddingRight: 12,
                    paddingTop: 8,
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
                    paddingBottom: 8,
                    paddingLeft: 0,
                    paddingRight: 12,
                    paddingTop: 0,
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
                    paddingBottom: 6,
                    paddingLeft: 12,
                    paddingRight: 0,
                    paddingTop: 8,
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
                    paddingBottom: 8,
                    paddingLeft: 12,
                    paddingRight: 0,
                    paddingTop: 0,
                    phone: { paddingLeft: 0 },
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 24,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 2,
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 8,
                }),
                textBlock("pl-stat-1-lbl", doc(p("Faster batch runs")), {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  paddingBottom: 8,
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 0,
                }),
              ]),
              col("pl-stat-2-col", 33.33, [
                textBlock("pl-stat-2-val", doc(p(bold("99.98%"))), {
                  align: "center",
                  color: "#0f172a",
                  fontSize: 26,
                  paddingBottom: 2,
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 8,
                }),
                textBlock("pl-stat-2-lbl", doc(p("Delivery uptime")), {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  paddingBottom: 8,
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 0,
                }),
              ]),
              col("pl-stat-3-col", 33.34, [
                textBlock("pl-stat-3-val", doc(p(bold("0"))), {
                  align: "center",
                  color: "#0f172a",
                  fontSize: 26,
                  paddingBottom: 2,
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 8,
                }),
                textBlock("pl-stat-3-lbl", doc(p("Migration steps")), {
                  align: "center",
                  color: "#475569",
                  fontSize: 13,
                  paddingBottom: 8,
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 0,
                }),
              ]),
            ],
            {
              backgroundColor: "#f8fafc",
              paddingBottom: 16,
              paddingLeft: 20,
              paddingRight: 20,
              paddingTop: 16,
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
                  paddingBottom: 4,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 24,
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
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#0f172a",
              paddingBottom: 32,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 28,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                      paddingBottom: 8,
                      paddingLeft: 0,
                      paddingRight: 8,
                      paddingTop: 8,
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
                    paddingBottom: 8,
                    paddingLeft: 8,
                    paddingRight: 0,
                    paddingTop: 8,
                  }),
                ],
                { verticalAlign: "middle" }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 8,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 24,
              phone: { paddingLeft: 20, paddingRight: 20 },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "cl-body-row",
            "cl-body-col",
            [
              dividerBlock("cl-top-rule", {
                color: "#e4e4e7",
                paddingBottom: 20,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
              headingBlock(
                "cl-title",
                1,
                headingDoc(p("What shipped in April")),
                {
                  paddingBottom: 10,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 20,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              textBlock("cl-f1-tag", doc(p(bold("NEW"))), {
                color: "#4338ca",
                fontSize: 11,
                paddingBottom: 4,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 4,
              }),
              headingBlock(
                "cl-f1-title",
                2,
                headingDoc(p("Real-time webhook replay")),
                {
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              dividerBlock("cl-mid-rule", {
                color: "#e4e4e7",
                paddingBottom: 18,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
              textBlock("cl-f2-tag", doc(p(bold("IMPROVED"))), {
                color: "#047857",
                fontSize: 11,
                paddingBottom: 4,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
              headingBlock(
                "cl-f2-title",
                2,
                headingDoc(p("Faster keyboard navigation across tables")),
                {
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 20,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 18,
                  paddingLeft: 20,
                  paddingRight: 20,
                  paddingTop: 18,
                }
              ),
              buttonBlock(
                "cl-cta",
                "Read the full April release notes",
                "{{changelog_url}}",
                {
                  align: "left",
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 22,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 24,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 0,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#f4f4f5",
              paddingBottom: 24,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 20,
            }
          ),
        ]
      )
  );

/** Video demo and walkthrough spotlight built around a format v4 Video Block. */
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
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              dividerBlock("vs-top-rule", {
                color: "#e2e8f0",
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 8,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 24,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 10,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 12,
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
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              videoBlock("vs-video", {
                alt: "Three-minute walkthrough showing email layout assembly and desktop-to-phone previews",
                color: "#1d4ed8",
                label: "Watch the 3-minute walkthrough",
                paddingBottom: 16,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                play: "below",
                thumbnail: "{{video_thumbnail_url}}",
                url: "{{video_url}}",
              }),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 12,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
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
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              buttonBlock(
                "vs-cta",
                "Open your workspace to try it",
                "{{app_url}}",
                {
                  align: "left",
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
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
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#f8fafc",
              paddingBottom: 24,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 18,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
        ]
      )
  );
