import {
  bold,
  br,
  buttonBlock,
  cell,
  col,
  defineStarterEmail,
  dividerBlock,
  doc,
  emailDoc,
  FONT_SANS,
  FONT_SERIF,
  headingBlock,
  headingDoc,
  italic,
  linkText,
  menuBlock,
  p,
  pad,
  padX,
  row,
  singleColRow,
  socialBlock,
  tableBlock,
  tag,
  textBlock,
  ul,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Print-inspired editorial newsletter with strong masthead, essay, guttered picks, and quote. */
export const editorialNewsletter: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#f6f4ef",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Why batching status updates doubled deep-work hours across three distributed teams.",
          style: {
            buttonBackgroundColor: "#1c1917",
            buttonBorderRadius: 0,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 32,
            heading2FontSize: 21,
            heading3FontSize: 17,
            headingFontFamily: FONT_SERIF,
            linkColor: "#9a3412",
            textColor: "#1c1917",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          row(
            "en-mast-row",
            [
              col(
                "en-mast-left",
                67,
                [
                  headingBlock(
                    "en-brand",
                    2,
                    headingDoc(p(tag("company_name"), " Journal")),
                    {
                      fontSize: 21,
                      ...pad(0),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
              col(
                "en-mast-right",
                33,
                [
                  textBlock(
                    "en-issue",
                    doc(p("Issue 19, ", tag("report_period"))),
                    {
                      align: "right",
                      color: "#57534e",
                      fontSize: 13,
                      ...pad(0),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 12),
              phone: { ...pad(22, 20, 10) },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "en-nav-row",
            "en-nav-col",
            [
              dividerBlock("en-nav-top", {
                color: "#e7e5e4",
                ...pad(0, 0, 10),
                thickness: 1,
              }),
              menuBlock(
                "en-nav",
                [
                  { label: "Archive", url: "{{website_url}}" },
                  { label: "Notes", url: "{{changelog_url}}" },
                  { label: "About", url: "{{help_url}}" },
                ],
                {
                  align: "center",
                  color: "#44403c",
                  fontSize: 13,
                  gap: 24,
                  ...pad(0, 0, 10),
                }
              ),
              dividerBlock("en-nav-bottom", {
                color: "#1c1917",
                ...pad(0),
                thickness: 2,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 32, 8),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "en-essay-row",
            "en-essay-col",
            [
              headingBlock(
                "en-title",
                1,
                headingDoc(p("The quiet cost of always-on notifications")),
                {
                  ...pad(16, 0, 14),
                  phone: { fontSize: 26 },
                }
              ),
              textBlock(
                "en-greeting",
                doc(p("Good morning, ", tag("first_name"), ".")),
                {
                  color: "#292524",
                  ...pad(0, 0, 12),
                }
              ),
              textBlock(
                "en-essay-1",
                doc(
                  p(
                    "Most teams treat response speed as a proxy for commitment. Yet every ping that interrupts a design review or debugging session carries a recovery tax that never shows up in chat metrics."
                  )
                ),
                {
                  color: "#292524",
                  ...pad(0, 0, 14),
                }
              ),
              textBlock(
                "en-essay-2",
                doc(
                  p(
                    "Last quarter, three product groups replaced real-time channel alerts with a single 4:00 PM summary. Cycle times fell, documentation got sharper, and nobody missed an urgent escalation."
                  )
                ),
                {
                  color: "#292524",
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock("en-cta", "Read the full essay", "{{cta_url}}", {
                align: "left",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(8, 32, 24),
              phone: { ...pad(4, 20, 20) },
            }
          ),
          row(
            "en-picks-row",
            [
              col(
                "en-pick-1",
                50,
                [
                  dividerBlock("en-p1-rule", {
                    color: "#d6d3d1",
                    ...pad(0, 0, 14),
                    thickness: 1,
                  }),
                  headingBlock(
                    "en-p1-title",
                    3,
                    headingDoc(p("Designing legible tables for dense data")),
                    {
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "en-p1-body",
                    doc(
                      p(
                        "Why right-aligned numbers, quiet borders, and consistent row padding beat decorative charts for financial summaries."
                      )
                    ),
                    {
                      color: "#44403c",
                      fontSize: 14,
                      ...pad(0, 0, 10),
                    }
                  ),
                  textBlock(
                    "en-p1-link",
                    doc(
                      p(linkText("Read the typography notes", "{{help_url}}"))
                    ),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingRight: 14,
                  phone: { paddingBottom: 22, paddingRight: 0 },
                }
              ),
              col(
                "en-pick-2",
                50,
                [
                  dividerBlock("en-p2-rule", {
                    color: "#d6d3d1",
                    ...pad(0, 0, 14),
                    thickness: 1,
                  }),
                  headingBlock(
                    "en-p2-title",
                    3,
                    headingDoc(p("Small teams and boring infrastructure")),
                    {
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "en-p2-body",
                    doc(
                      p(
                        "An interview with two engineers running a 40,000-customer billing pipeline on Postgres and scheduled jobs."
                      )
                    ),
                    {
                      color: "#44403c",
                      fontSize: 14,
                      ...pad(0, 0, 10),
                    }
                  ),
                  textBlock(
                    "en-p2-link",
                    doc(p(linkText("Read the interview", "{{cta_url}}"))),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingLeft: 14,
                  phone: { paddingLeft: 0 },
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(4, 32, 24),
              phone: { ...pad(4, 20, 20) },
            }
          ),
          singleColRow(
            "en-quote-row",
            "en-quote-col",
            [
              textBlock(
                "en-quote",
                doc(
                  p(
                    italic(
                      "“Moving status check-ins out of chat gave our engineers back two uninterrupted mornings every week.”"
                    ),
                    br(),
                    br(),
                    bold("Martin Lindholm"),
                    ", Engineering Director at Arbour"
                  )
                ),
                {
                  borderColor: "#d6d3d1",
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#faf9f6",
                  color: "#292524",
                  fontSize: 15,
                  ...pad(20, 22),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(4, 32, 32),
              phone: { ...pad(4, 20, 24) },
            }
          ),
          singleColRow(
            "en-footer-row",
            "en-footer-col",
            [
              socialBlock(
                "en-social",
                [
                  { network: "website", url: "{{website_url}}" },
                  { network: "linkedin", url: "{{social_linkedin_url}}" },
                  { network: "x", url: "{{social_x_url}}" },
                ],
                {
                  align: "center",
                  iconSize: 32,
                  iconStyle: "color",
                  ...pad(0, 0, 12),
                }
              ),
              textBlock(
                "en-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    "  |  ",
                    linkText("Unsubscribe", "{{unsubscribe_url}}")
                  )
                ),
                {
                  align: "center",
                  color: "#57534e",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f6f4ef",
              ...pad(22, 32, 28),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Scannable developer/product monthly changelog with understated category labels. */
export const releaseNotes: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Webhook event replay, audit-log CSV exports, and faster search indexing.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 19,
            linkColor: "#1d4ed8",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 580,
        },
        [
          row(
            "rn-head-row",
            [
              col("rn-head-left", 67, [
                textBlock(
                  "rn-brand",
                  doc(p(tag("company_name", [{ type: "bold" }]), " Changelog")),
                  {
                    fontSize: 16,
                    ...pad(0),
                  }
                ),
              ]),
              col("rn-head-right", 33, [
                textBlock("rn-date", doc(p(tag("report_period"))), {
                  align: "right",
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(2, 0, 0),
                }),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(26, 32, 16),
              phone: { ...pad(22, 20, 12) },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "rn-body-row",
            "rn-body-col",
            [
              dividerBlock("rn-top-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 24),
                thickness: 1,
              }),
              headingBlock(
                "rn-title",
                1,
                headingDoc(p("What shipped in ", tag("report_period"))),
                {
                  ...pad(0, 0, 10),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "rn-intro",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    ", here are the key updates now live across every ",
                    tag("company_name"),
                    " workspace."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 24),
                }
              ),
              textBlock("rn-f1-tag", doc(p(bold("New"))), {
                color: "#1d4ed8",
                fontSize: 12,
                ...pad(0, 0, 4),
              }),
              headingBlock(
                "rn-f1-title",
                2,
                headingDoc(p("Webhook event replay")),
                {
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "rn-f1-copy",
                doc(
                  p(
                    "Inspect failed delivery payloads and replay individual events directly from your delivery log without writing retry scripts. ",
                    linkText(
                      "Read the webhook replay docs",
                      "{{changelog_url}}"
                    )
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 22),
                }
              ),
              dividerBlock("rn-mid-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 22),
                thickness: 1,
              }),
              textBlock("rn-f2-tag", doc(p(bold("Improved"))), {
                color: "#047857",
                fontSize: 12,
                ...pad(0, 0, 4),
              }),
              headingBlock(
                "rn-f2-title",
                2,
                headingDoc(p("Audit-log CSV and JSON exports")),
                {
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "rn-f2-copy",
                doc(
                  p(
                    "Filter workspace activity by actor, event type, or date window and download signed exports in a single click."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 22),
                }
              ),
              dividerBlock("rn-fix-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 20),
                thickness: 1,
              }),
              textBlock(
                "rn-fixes-label",
                doc(p(bold("Fixes and performance"))),
                {
                  color: "#18181b",
                  fontSize: 14,
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "rn-fixes",
                doc(
                  ul(
                    p(
                      "Cut cold search query latency by 38% on large archives."
                    ),
                    p(
                      "Preserved column sort order when switching saved views."
                    ),
                    p(
                      "Resolved timezone offset drift on recurring Monday schedules."
                    )
                  )
                ),
                {
                  color: "#3f3f46",
                  fontSize: 14,
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock(
                "rn-cta",
                "Read full release notes",
                "{{changelog_url}}",
                {
                  align: "left",
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 32, 32),
              phone: { ...pad(0, 20, 24) },
            }
          ),
          singleColRow(
            "rn-footer-row",
            "rn-footer-col",
            [
              textBlock(
                "rn-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    "  |  ",
                    linkText("Unsubscribe", "{{unsubscribe_url}}")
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
              ...pad(22, 32, 26),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Automated monthly or weekly metrics summary with KPI strip and breakdown table. */
export const activityDigest: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#f3f4f6",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "42 tasks completed, 94% on-time rate, and weekly highlights for {{workspace_name}}.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            heading2FontSize: 18,
            linkColor: "#1d4ed8",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "ad-head-row",
            "ad-head-col",
            [
              textBlock(
                "ad-period",
                doc(p(tag("company_name"), " — ", tag("report_period"))),
                {
                  color: "#d4d4d8",
                  fontSize: 13,
                  ...pad(0, 0, 8),
                }
              ),
              headingBlock(
                "ad-title",
                1,
                headingDoc(p(tag("workspace_name"), " activity summary")),
                {
                  color: "#ffffff",
                  ...pad(0),
                  phone: { fontSize: 23 },
                }
              ),
            ],
            {
              backgroundColor: "#18181b",
              ...pad(30, 32),
              phone: { ...pad(24, 20) },
            }
          ),
          row(
            "ad-kpi-row",
            [
              col("ad-kpi-1", 33.33, [
                textBlock("ad-k1-val", doc(p(bold("42"))), {
                  align: "center",
                  fontSize: 28,
                  ...pad(8, 8, 2),
                }),
                textBlock("ad-k1-lbl", doc(p("Milestones shipped")), {
                  align: "center",
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
              col("ad-kpi-2", 33.33, [
                textBlock("ad-k2-val", doc(p(bold("94%"))), {
                  align: "center",
                  fontSize: 28,
                  ...pad(8, 8, 2),
                }),
                textBlock("ad-k2-lbl", doc(p("On-time delivery")), {
                  align: "center",
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
              col("ad-kpi-3", 33.34, [
                textBlock("ad-k3-val", doc(p(bold("11.4 hrs"))), {
                  align: "center",
                  fontSize: 28,
                  ...pad(8, 8, 2),
                }),
                textBlock("ad-k3-lbl", doc(p("Median cycle time")), {
                  align: "center",
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
            ],
            {
              backgroundColor: "#fafafa",
              ...pad(18, 20),
            }
          ),
          singleColRow(
            "ad-table-row",
            "ad-table-col",
            [
              headingBlock(
                "ad-breakdown-title",
                2,
                headingDoc(p("Breakdown by project")),
                {
                  ...pad(0, 0, 12),
                }
              ),
              tableBlock(
                "ad-table",
                [
                  [
                    cell("Project"),
                    cell("Completed", "center"),
                    cell("Change", "right"),
                  ],
                  [
                    cell("Core API"),
                    cell("18", "center"),
                    cell("+12%", "right"),
                  ],
                  [
                    cell("Web Client"),
                    cell("15", "center"),
                    cell("+8%", "right"),
                  ],
                  [
                    cell("Mobile Sync"),
                    cell("9", "center"),
                    cell("+24%", "right"),
                  ],
                ],
                {
                  borderColor: "#e4e4e7",
                  cellPadding: 9,
                  color: "#18181b",
                  fontSize: 14,
                  headerBackgroundColor: "#f4f4f5",
                  headerRow: true,
                  headerTextColor: "#18181b",
                  ...pad(0, 0, 24),
                  phone: { fontSize: 13 },
                }
              ),
              buttonBlock("ad-cta", "Open full dashboard", "{{app_url}}", {
                align: "left",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(26, 32, 32),
              phone: { ...pad(22, 20, 24) },
            }
          ),
          singleColRow(
            "ad-footer-row",
            "ad-footer-col",
            [
              textBlock(
                "ad-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    linkText("Change digest schedule", "{{preferences_url}}"),
                    "  |  ",
                    linkText("Unsubscribe", "{{unsubscribe_url}}")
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
              backgroundColor: "#f3f4f6",
              ...pad(20, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );
