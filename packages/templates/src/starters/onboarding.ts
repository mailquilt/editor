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
  FONT_TAHOMA,
  headingBlock,
  headingDoc,
  linkText,
  menuBlock,
  ol,
  p,
  pad,
  padX,
  row,
  singleColRow,
  socialBlock,
  tag,
  tagLink,
  textBlock,
  ul,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** SaaS welcome email with clear 3-step setup checklist and resources. */
export const saasWelcome: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "onboarding",
      description: "Warm greeting with 3-step setup checklist",
      name: "SaaS welcome",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f8fafc",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Welcome to {{company_name}} — three quick steps to get your workspace ready.",
          style: {
            buttonBackgroundColor: "#4338ca",
            buttonBorderRadius: 8,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 30,
            heading2FontSize: 20,
            heading3FontSize: 16,
            linkColor: "#4338ca",
            textColor: "#0f172a",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          row(
            "sw-header-row",
            [
              col(
                "sw-header-brand-col",
                33,
                [
                  textBlock(
                    "sw-brand",
                    doc(
                      p(
                        tagLink("company_name", "{{website_url}}", [
                          { type: "bold" },
                        ])
                      )
                    ),
                    {
                      color: "#0f172a",
                      fontSize: 18,
                      ...pad(8, 8, 8, 0),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
              col(
                "sw-header-nav-col",
                67,
                [
                  menuBlock(
                    "sw-nav",
                    [
                      { label: "Workspace", url: "{{app_url}}" },
                      { label: "Help center", url: "{{help_url}}" },
                      { label: "Updates", url: "{{changelog_url}}" },
                    ],
                    {
                      align: "right",
                      color: "#334155",
                      fontSize: 14,
                      gap: 18,
                      ...pad(8, 0, 8, 8),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(20, 28, 12),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "sw-hero-row",
            "sw-hero-col",
            [
              textBlock("sw-eyebrow", doc(p(bold("WELCOME ABOARD"))), {
                color: "#3730a3",
                fontSize: 12,
                ...pad(0, 0, 8),
              }),
              headingBlock(
                "sw-title",
                1,
                headingDoc(
                  p("Welcome to ", tag("company_name"), ", ", tag("first_name"))
                ),
                {
                  color: "#1e1b4b",
                  ...pad(0, 0, 12),
                  phone: { fontSize: 25 },
                }
              ),
              textBlock(
                "sw-hero-copy",
                doc(
                  p(
                    "Your workspace is ready. Whether you are sending weekly updates or onboarding flows, everything is set up so you can ship your first message today."
                  )
                ),
                {
                  color: "#312e81",
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock("sw-hero-btn", "Open your workspace", "{{app_url}}", {
                align: "left",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#eef2ff",
              ...pad(32),
              phone: {
                ...pad(24, 20),
              },
            }
          ),
          singleColRow(
            "sw-checklist-row",
            "sw-checklist-col",
            [
              headingBlock(
                "sw-checklist-title",
                2,
                headingDoc(p("Three steps to get live in five minutes")),
                {
                  ...pad(4, 0, 12),
                }
              ),
              textBlock(
                "sw-checklist-list",
                doc(
                  ol(
                    p(
                      bold("Set your shared defaults: "),
                      "Pick your brand colors, heading font, and button corners once in Style mode."
                    ),
                    p(
                      bold("Save your recurring footer: "),
                      "Store your company address and unsubscribe links as a reusable row."
                    ),
                    p(
                      bold("Send a live test: "),
                      "Run pre-send checks and inspect desktop and phone previews before exporting."
                    )
                  )
                ),
                {
                  ...pad(0, 0, 8),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 16),
              phone: { ...padX(20) },
            }
          ),
          row(
            "sw-resources-row",
            [
              col(
                "sw-res-1-col",
                50,
                [
                  headingBlock(
                    "sw-res-1-title",
                    3,
                    headingDoc(p("Setup guide")),
                    {
                      ...pad(16, 16, 6),
                    }
                  ),
                  textBlock(
                    "sw-res-1-body",
                    doc(
                      p(
                        "Step-by-step walkthroughs for merge tags, image hosting, and HTML exports."
                      ),
                      p(linkText("Explore the setup guide", "{{help_url}}"))
                    ),
                    {
                      color: "#334155",
                      fontSize: 14,
                      ...pad(0, 16, 16),
                    }
                  ),
                ],
                {
                  backgroundColor: "#f8fafc",
                  borderColor: "#e2e8f0",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
              col(
                "sw-res-2-col",
                50,
                [
                  headingBlock(
                    "sw-res-2-title",
                    3,
                    headingDoc(p("Live office hours")),
                    {
                      ...pad(16, 16, 6),
                    }
                  ),
                  textBlock(
                    "sw-res-2-body",
                    doc(
                      p(
                        "Drop into a short Q&A session with our product team every Tuesday and Thursday."
                      ),
                      p(linkText("Reserve an office-hours slot", "{{cta_url}}"))
                    ),
                    {
                      color: "#334155",
                      fontSize: 14,
                      ...pad(0, 16, 16),
                    }
                  ),
                ],
                {
                  backgroundColor: "#f8fafc",
                  borderColor: "#e2e8f0",
                  borderStyle: "solid",
                  borderWidth: 1,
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
            "sw-footer-row",
            "sw-footer-col",
            [
              socialBlock(
                "sw-social",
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
                  iconStyle: "color",
                  ...pad(4, 0, 12),
                }
              ),
              textBlock(
                "sw-footer-text",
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
              ...pad(18, 28, 28),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Day-3 product activation tip with a practical 60-second workflow box. */
export const onboardingTip: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "onboarding",
      description: "Day-3 activation tip with 60-second setup box",
      name: "Onboarding tip",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_TAHOMA,
          language: "en",
          preheader:
            "A 60-second workflow trick that saves teams two hours every week.",
          style: {
            buttonBackgroundColor: "#0f766e",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 20,
            heading3FontSize: 16,
            linkColor: "#0f766e",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 580,
        },
        [
          singleColRow(
            "ot-header-row",
            "ot-header-col",
            [
              textBlock(
                "ot-header-eyebrow",
                doc(p(bold("DAY 3 · QUICK TIP"), "  ·  ", tag("company_name"))),
                {
                  color: "#0f766e",
                  fontSize: 12,
                  ...pad(4, 0, 12),
                }
              ),
              dividerBlock("ot-top-rule", {
                color: "#e4e4e7",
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
            "ot-body-row",
            "ot-body-col",
            [
              headingBlock(
                "ot-title",
                1,
                headingDoc(p("Save two hours a week with reusable saved rows")),
                {
                  ...pad(12, 0, 14),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "ot-intro",
                doc(
                  p("Hi ", tag("first_name"), ","),
                  p(
                    "Teams that ship consistent updates rarely rebuild headers, callouts, or legal footers from scratch. Saving your favorite sections once means anyone on your team can assemble a polished campaign in minutes."
                  )
                ),
                {
                  ...pad(0, 0, 16),
                }
              ),
              textBlock(
                "ot-tip-box",
                doc(
                  p(bold("Try this 60-second setup")),
                  ul(
                    p(
                      "Open any existing campaign and pick your cleanest header or CTA row."
                    ),
                    p(
                      "Keep links and addresses parameterized with merge tags so they stay accurate automatically."
                    ),
                    p(
                      "Drop that row into your next draft from the Add panel whenever you need it."
                    )
                  )
                ),
                {
                  borderColor: "#99f6e4",
                  borderRadius: 8,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#f0fdfa",
                  color: "#134e4a",
                  fontSize: 15,
                  ...pad(18, 20),
                }
              ),
              buttonBlock(
                "ot-cta",
                "Create your first saved row",
                "{{app_url}}",
                {
                  align: "left",
                  ...pad(22, 0, 18),
                }
              ),
              textBlock(
                "ot-closing",
                doc(
                  p(
                    "Want more practical shortcuts? ",
                    linkText("Browse our workflow guides", "{{help_url}}"),
                    " or reply with what you are working on this week."
                  ),
                  p(
                    "— ",
                    tag("sender_name", [{ type: "bold" }]),
                    ", ",
                    tag("sender_role")
                  )
                ),
                {
                  ...pad(0, 0, 8),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(4, 32, 24),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "ot-footer-row",
            "ot-footer-col",
            [
              textBlock(
                "ot-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    " · ",
                    linkText(
                      "Unsubscribe from onboarding tips",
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

/** Trial expiration reminder with plan summary card and calm upgrade CTA. */
export const trialEnding: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "onboarding",
      description: "Clear upgrade reminder with plan summary",
      name: "Trial ending",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f3f4f6",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Your {{plan_name}} trial ends in {{trial_days_left}} days — upgrade anytime to keep your team running.",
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
            "te-notice-row",
            "te-notice-col",
            [
              textBlock(
                "te-notice-text",
                doc(
                  p(
                    bold("Trial reminder: "),
                    "Your ",
                    tag("plan_name"),
                    " trial ends in ",
                    tag("trial_days_left", [{ type: "bold" }]),
                    " days."
                  )
                ),
                {
                  align: "center",
                  color: "#92400e",
                  fontSize: 14,
                  ...pad(10, 12),
                }
              ),
            ],
            {
              backgroundColor: "#fffbeb",
              ...pad(4, 16),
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
                  color: "#0f172a",
                  fontSize: 16,
                  ...pad(8, 0, 14),
                }
              ),
              headingBlock(
                "te-title",
                1,
                headingDoc(
                  p("Keep your workspace running without interruption")
                ),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "te-copy",
                doc(
                  p("Hi ", tag("first_name"), ","),
                  p(
                    "Your ",
                    tag("plan_name"),
                    " trial wraps up in ",
                    tag("trial_days_left"),
                    " days. Everything you created stays saved, and upgrading takes less than a minute so your team never loses momentum."
                  )
                ),
                {
                  ...pad(0, 0, 18),
                }
              ),
              textBlock(
                "te-plan-card",
                doc(
                  p(
                    bold("What stays unlocked on "),
                    tag("plan_name", [{ type: "bold" }])
                  ),
                  ul(
                    p("Unlimited team seats and shared saved rows"),
                    p("Automated pre-send accessibility and contrast checks"),
                    p("Full HTML and plain-text export history"),
                    p("Priority support directly from our product engineers")
                  )
                ),
                {
                  borderColor: "#cbd5e1",
                  borderRadius: 8,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#f8fafc",
                  color: "#1e293b",
                  fontSize: 15,
                  ...pad(18, 20),
                }
              ),
              buttonBlock(
                "te-cta",
                "Upgrade to {{plan_name}}",
                "{{upgrade_url}}",
                {
                  align: "center",
                  ...pad(22, 0, 16),
                }
              ),
              textBlock(
                "te-help",
                doc(
                  p(
                    "Need a few extra days to finish your evaluation? Reply directly to this email or write to ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    " and we will gladly extend your trial."
                  )
                ),
                {
                  align: "center",
                  color: "#475569",
                  fontSize: 14,
                  ...pad(0, 0, 4),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(20, 32, 28),
              phone: { ...padX(20) },
            }
          ),
          singleColRow(
            "te-footer-row",
            "te-footer-col",
            [
              textBlock(
                "te-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText(
                      "Manage notification preferences",
                      "{{preferences_url}}"
                    ),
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
              backgroundColor: "#f3f4f6",
              ...pad(20, 24, 24),
            }
          ),
        ]
      )
  );
