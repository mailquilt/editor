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
  linkText,
  menuBlock,
  p,
  pad,
  padX,
  row,
  singleColRow,
  tableBlock,
  tag,
  tagLink,
  textBlock,
  ul,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Crisp SaaS welcome email with one primary CTA and unboxed numbered next steps. */
export const welcomeEmail: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Your {{workspace_name}} workspace is ready — three quick steps to get your team started.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 18,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 580,
        },
        [
          row(
            "we-header-row",
            [
              col(
                "we-brand-col",
                33,
                [
                  textBlock(
                    "we-brand",
                    doc(p(tag("company_name", [{ type: "bold" }]))),
                    {
                      fontSize: 17,
                      ...pad(4, 8, 4, 0),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
              col(
                "we-nav-col",
                67,
                [
                  menuBlock(
                    "we-nav",
                    [
                      { label: "Workspace", url: "{{app_url}}" },
                      { label: "Guides", url: "{{help_url}}" },
                      { label: "Changelog", url: "{{changelog_url}}" },
                    ],
                    {
                      align: "right",
                      color: "#52525b",
                      fontSize: 14,
                      gap: 18,
                      ...pad(4, 0, 4, 8),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(24, 32, 16),
              phone: { ...pad(20, 20, 12) },
            }
          ),
          singleColRow(
            "we-body-row",
            "we-body-col",
            [
              dividerBlock("we-top-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 26),
                thickness: 1,
              }),
              headingBlock(
                "we-title",
                1,
                headingDoc(
                  p("Welcome to ", tag("company_name"), ", ", tag("first_name"))
                ),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "we-intro",
                doc(
                  p(
                    "Your ",
                    tag("workspace_name", [{ type: "bold" }]),
                    " workspace is live. Everything is ready for you to create your first project and bring your teammates in."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock("we-cta", "Open your workspace", "{{app_url}}", {
                align: "left",
                ...pad(0, 0, 28),
              }),
              headingBlock(
                "we-steps-head",
                2,
                headingDoc(p("Three good places to start")),
                {
                  ...pad(0, 0, 12),
                }
              ),
              dividerBlock("we-step-1-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 14),
                thickness: 1,
              }),
              textBlock(
                "we-step-1",
                doc(
                  p(
                    bold("1. Connect your primary source"),
                    br(),
                    "Import existing records or link your Git repository so your workspace reflects live work."
                  )
                ),
                {
                  color: "#3f3f46",
                  fontSize: 14,
                  ...pad(0, 0, 14),
                }
              ),
              dividerBlock("we-step-2-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 14),
                thickness: 1,
              }),
              textBlock(
                "we-step-2",
                doc(
                  p(
                    bold("2. Invite your teammates"),
                    br(),
                    "Set view or edit roles so everyone sees the same timeline from day one."
                  )
                ),
                {
                  color: "#3f3f46",
                  fontSize: 14,
                  ...pad(0, 0, 14),
                }
              ),
              dividerBlock("we-step-3-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 14),
                thickness: 1,
              }),
              textBlock(
                "we-step-3",
                doc(
                  p(
                    bold("3. Configure weekly digests"),
                    br(),
                    "Pick which milestones trigger alerts and keep routine status noise out of your inbox."
                  )
                ),
                {
                  color: "#3f3f46",
                  fontSize: 14,
                  ...pad(0, 0, 16),
                }
              ),
              textBlock(
                "we-help",
                doc(
                  p(
                    "Need a hand getting set up? Browse the ",
                    linkText("quick-start guide", "{{help_url}}"),
                    " or reply directly to this message."
                  )
                ),
                {
                  color: "#52525b",
                  fontSize: 14,
                  ...pad(4, 0, 0),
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
            "we-footer-row",
            "we-footer-col",
            [
              textBlock(
                "we-footer",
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

/** Trial ending reminder anchored on concrete workspace usage metrics and a calm CTA. */
export const trialEnding: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f5f4",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Your {{plan_name}} trial wraps up in {{trial_days_left}} days. Nothing you created will be deleted.",
          style: {
            buttonBackgroundColor: "#1d4ed8",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            linkColor: "#1d4ed8",
            textColor: "#1c1917",
            textFontSize: 15,
          },
          width: 560,
        },
        [
          singleColRow(
            "te-banner-row",
            "te-banner-col",
            [
              textBlock(
                "te-banner-text",
                doc(
                  p(
                    "Your ",
                    tag("plan_name", [{ type: "bold" }]),
                    " trial ends in ",
                    tag("trial_days_left", [{ type: "bold" }]),
                    " days."
                  )
                ),
                {
                  align: "center",
                  color: "#78350f",
                  fontSize: 14,
                  ...pad(10, 16),
                }
              ),
            ],
            {
              backgroundColor: "#fef3c7",
              ...pad(0),
            }
          ),
          singleColRow(
            "te-body-row",
            "te-body-col",
            [
              textBlock(
                "te-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 18),
                }
              ),
              headingBlock(
                "te-title",
                1,
                headingDoc(p("Keep ", tag("workspace_name"), " active")),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 23 },
                }
              ),
              textBlock("te-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                color: "#44403c",
                ...pad(0, 0, 8),
              }),
              textBlock(
                "te-intro",
                doc(
                  p(
                    "Here is a quick look at what your team has set up in ",
                    tag("workspace_name"),
                    " during your trial:"
                  )
                ),
                {
                  color: "#44403c",
                  ...pad(0, 0, 16),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 4),
              phone: { ...pad(24, 20, 4) },
            }
          ),
          row(
            "te-stats-row",
            [
              col("te-stat-1", 33.33, [
                textBlock("te-s1-val", doc(p(bold("14"))), {
                  align: "center",
                  fontSize: 24,
                  ...pad(8, 8, 2),
                }),
                textBlock("te-s1-lbl", doc(p("Active projects")), {
                  align: "center",
                  color: "#57534e",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
              col("te-stat-2", 33.33, [
                textBlock("te-s2-val", doc(p(bold("6"))), {
                  align: "center",
                  fontSize: 24,
                  ...pad(8, 8, 2),
                }),
                textBlock("te-s2-lbl", doc(p("Team members")), {
                  align: "center",
                  color: "#57534e",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
              col("te-stat-3", 33.34, [
                textBlock("te-s3-val", doc(p(bold("128"))), {
                  align: "center",
                  fontSize: 24,
                  ...pad(8, 8, 2),
                }),
                textBlock("te-s3-lbl", doc(p("Shared records")), {
                  align: "center",
                  color: "#57534e",
                  fontSize: 13,
                  ...pad(0, 8, 8),
                }),
              ]),
            ],
            {
              backgroundColor: "#fafaf9",
              ...pad(14, 20),
            }
          ),
          singleColRow(
            "te-action-row",
            "te-action-col",
            [
              textBlock(
                "te-reassure",
                doc(
                  p(
                    "Nothing you created will be deleted when the trial expires. Add a billing method any time to keep full editing access for everyone on your team."
                  )
                ),
                {
                  color: "#44403c",
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock("te-cta", "Choose a plan", "{{upgrade_url}}", {
                align: "left",
                ...pad(0, 0, 18),
              }),
              textBlock(
                "te-extend",
                doc(
                  p(
                    "Still wrapping up your evaluation? Reply to this email or write to ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    " and we will add another week."
                  )
                ),
                {
                  color: "#57534e",
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(22, 32, 32),
              phone: { ...pad(20, 20, 24) },
            }
          ),
          singleColRow(
            "te-footer-row",
            "te-footer-col",
            [
              textBlock(
                "te-footer",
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
              backgroundColor: "#f5f5f4",
              ...pad(20, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Restrained retail abandoned-cart reminder with itemized Table Block and clear CTA. */
export const abandonedCart: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#f7f5f0",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "We held the items in your bag so you can pick up right where you left off.",
          style: {
            buttonBackgroundColor: "#1c1917",
            buttonBorderRadius: 2,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            headingFontFamily: FONT_SERIF,
            linkColor: "#1c1917",
            textColor: "#1c1917",
            textFontSize: 15,
          },
          width: 580,
        },
        [
          singleColRow(
            "ac-body-row",
            "ac-body-col",
            [
              textBlock(
                "ac-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 17,
                  ...pad(0, 0, 22),
                }
              ),
              headingBlock(
                "ac-title",
                1,
                headingDoc(p("You left a few items behind")),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "ac-intro",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    ", we saved your bag so you do not have to start over. Everything below is currently in stock."
                  )
                ),
                {
                  color: "#44403c",
                  ...pad(0, 0, 22),
                }
              ),
              tableBlock(
                "ac-table",
                [
                  [cell("Item"), cell("Price", "right")],
                  [
                    cell("Canvas Weekender Tote (Olive) × 1"),
                    cell("$96.00", "right"),
                  ],
                  [
                    cell("Merino Watch Cap (Charcoal) × 1"),
                    cell("$38.00", "right"),
                  ],
                  [
                    cell("Estimated subtotal"),
                    cell("{{order_total}}", "right"),
                  ],
                ],
                {
                  borderColor: "#e7e5e4",
                  cellPadding: 10,
                  color: "#1c1917",
                  fontSize: 14,
                  headerBackgroundColor: "#f7f5f0",
                  headerRow: true,
                  headerTextColor: "#1c1917",
                  ...pad(0, 0, 24),
                  phone: { fontSize: 13 },
                }
              ),
              buttonBlock("ac-cta", "Return to checkout", "{{checkout_url}}", {
                align: "left",
                ...pad(0, 0, 22),
              }),
              dividerBlock("ac-rule", {
                color: "#e7e5e4",
                ...pad(0, 0, 16),
                thickness: 1,
              }),
              textBlock(
                "ac-reassure",
                doc(
                  p(
                    "Orders ship within two business days and include free 30-day returns. Questions about sizing or materials? Email ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  )
                ),
                {
                  color: "#57534e",
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(32, 32, 32),
              phone: { ...pad(24, 20, 28) },
            }
          ),
          singleColRow(
            "ac-footer-row",
            "ac-footer-col",
            [
              textBlock(
                "ac-footer",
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
              backgroundColor: "#f7f5f0",
              ...pad(22, 32, 26),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Low-pressure personal win-back letter with zero guilt and an explicit opt-out. */
export const winbackCheckIn: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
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
    () =>
      emailDoc(
        {
          backgroundColor: "#ffffff",
          fontFamily: FONT_SERIF,
          language: "en",
          preheader:
            "A few practical updates in {{company_name}} since you last stopped by.",
          style: {
            buttonBackgroundColor: "#1c1917",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 25,
            headingFontFamily: FONT_SERIF,
            linkColor: "#1c1917",
            textColor: "#1c1917",
            textFontSize: 16,
          },
          width: 540,
        },
        [
          singleColRow(
            "wb-body-row",
            "wb-body-col",
            [
              textBlock(
                "wb-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 15,
                  ...pad(0, 0, 22),
                }
              ),
              headingBlock(
                "wb-title",
                1,
                headingDoc(p("A few things we improved while you were away")),
                {
                  ...pad(0, 0, 14),
                  phone: { fontSize: 22 },
                }
              ),
              textBlock("wb-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                ...pad(0, 0, 12),
              }),
              textBlock(
                "wb-intro",
                doc(
                  p(
                    "It has been a while since you signed in to ",
                    tag("company_name"),
                    ". Rather than send a generic reminder, I wanted to share three real improvements we shipped recently:"
                  )
                ),
                {
                  ...pad(0, 0, 12),
                }
              ),
              textBlock(
                "wb-list",
                doc(
                  ul(
                    p(
                      bold("Instant full-text search: "),
                      "Find records, comments, and attachments across archived projects in milliseconds."
                    ),
                    p(
                      bold("Offline draft support: "),
                      "Keep editing on flights or flaky connections; changes sync automatically when you reconnect."
                    ),
                    p(
                      bold("Cleaner permission roles: "),
                      "Share single folders with outside collaborators without opening the whole workspace."
                    )
                  )
                ),
                {
                  ...pad(0, 0, 14),
                }
              ),
              textBlock(
                "wb-reassure",
                doc(
                  p(
                    "Your account and previous work are still right where you left them."
                  )
                ),
                {
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock("wb-cta", "Open your account", "{{app_url}}", {
                align: "left",
                ...pad(0, 0, 22),
              }),
              textBlock(
                "wb-optout",
                doc(
                  p(
                    "If ",
                    tag("company_name"),
                    " is no longer useful to you, you can ",
                    linkText(
                      "unsubscribe with one click",
                      "{{unsubscribe_url}}"
                    ),
                    " and we will stop checking in."
                  )
                ),
                {
                  color: "#44403c",
                  fontSize: 15,
                  ...pad(0, 0, 14),
                }
              ),
              textBlock(
                "wb-signoff",
                doc(
                  p(
                    tag("sender_name", [{ type: "bold" }]),
                    br(),
                    tag("sender_role")
                  )
                ),
                {
                  color: "#44403c",
                  fontSize: 15,
                  ...pad(0),
                }
              ),
            ],
            {
              ...pad(32, 24, 18),
              phone: { ...pad(24, 20, 14) },
            }
          ),
          singleColRow(
            "wb-footer-row",
            "wb-footer-col",
            [
              dividerBlock("wb-rule", {
                color: "#e7e5e4",
                ...pad(0, 0, 16),
                thickness: 1,
              }),
              textBlock(
                "wb-footer",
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
                  color: "#57534e",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              ...pad(8, 24, 32),
              phone: { ...pad(8, 20, 24) },
            }
          ),
        ]
      )
  );
