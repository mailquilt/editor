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
                      paddingBottom: 8,
                      paddingLeft: 8,
                      paddingRight: 0,
                      paddingTop: 8,
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 12,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 20,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "sw-hero-row",
            "sw-hero-col",
            [
              textBlock("sw-eyebrow", doc(p(bold("WELCOME ABOARD"))), {
                color: "#3730a3",
                fontSize: 12,
                paddingBottom: 8,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
              headingBlock(
                "sw-title",
                1,
                headingDoc(
                  p("Welcome to ", tag("company_name"), ", ", tag("first_name"))
                ),
                {
                  color: "#1e1b4b",
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 20,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              buttonBlock("sw-hero-btn", "Open your workspace", "{{app_url}}", {
                align: "left",
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
            ],
            {
              backgroundColor: "#eef2ff",
              paddingBottom: 32,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 32,
              phone: {
                paddingBottom: 24,
                paddingLeft: 20,
                paddingRight: 20,
                paddingTop: 24,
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
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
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
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 16,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 28,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 16,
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
                      paddingBottom: 16,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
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
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 16,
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
                      paddingBottom: 16,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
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
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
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
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#f8fafc",
              paddingBottom: 28,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 18,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              dividerBlock("ot-top-rule", {
                color: "#e4e4e7",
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
            "ot-body-row",
            "ot-body-col",
            [
              headingBlock(
                "ot-title",
                1,
                headingDoc(p("Save two hours a week with reusable saved rows")),
                {
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 12,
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
                  paddingBottom: 16,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 18,
                  paddingLeft: 20,
                  paddingRight: 20,
                  paddingTop: 18,
                }
              ),
              buttonBlock(
                "ot-cta",
                "Create your first saved row",
                "{{app_url}}",
                {
                  align: "left",
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 22,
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
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 24,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 10,
                  paddingLeft: 12,
                  paddingRight: 12,
                  paddingTop: 10,
                }
              ),
            ],
            {
              backgroundColor: "#fffbeb",
              paddingBottom: 4,
              paddingLeft: 16,
              paddingRight: 16,
              paddingTop: 4,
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
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 8,
                }
              ),
              headingBlock(
                "te-title",
                1,
                headingDoc(
                  p("Keep your workspace running without interruption")
                ),
                {
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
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
                  paddingBottom: 18,
                  paddingLeft: 20,
                  paddingRight: 20,
                  paddingTop: 18,
                }
              ),
              buttonBlock(
                "te-cta",
                "Upgrade to {{plan_name}}",
                "{{upgrade_url}}",
                {
                  align: "center",
                  paddingBottom: 16,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 22,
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
                  paddingBottom: 4,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 20,
              phone: { paddingLeft: 20, paddingRight: 20 },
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
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#f3f4f6",
              paddingBottom: 24,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 20,
            }
          ),
        ]
      )
  );
