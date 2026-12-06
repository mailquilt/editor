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
  FONT_SERIF,
  headingBlock,
  headingDoc,
  italic,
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

/** Simple personal founder update with plain-letter pacing and signature. */
export const founderLetter: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "editorial",
      description: "Plain personal note with signature",
      name: "Founder letter",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#ffffff",
          fontFamily: FONT_SERIF,
          language: "en",
          preheader:
            "A brief note on what our team is focusing on this quarter and why.",
          style: {
            buttonBackgroundColor: "#9a3412",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 21,
            headingFontFamily: FONT_SERIF,
            linkColor: "#9a3412",
            textColor: "#1c1917",
            textFontSize: 16,
          },
          width: 560,
        },
        [
          singleColRow(
            "fl-header-row",
            "fl-header-col",
            [
              textBlock(
                "fl-brand",
                doc(
                  p(
                    tagLink("company_name", "{{website_url}}", [
                      { type: "bold" },
                    ])
                  )
                ),
                {
                  color: "#1c1917",
                  fontSize: 16,
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              dividerBlock("fl-top-rule", {
                color: "#e7e5e4",
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
            ],
            {
              paddingBottom: 8,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 28,
              phone: { paddingLeft: 20, paddingRight: 20, paddingTop: 20 },
            }
          ),
          singleColRow(
            "fl-body-row",
            "fl-body-col",
            [
              headingBlock(
                "fl-title",
                1,
                headingDoc(p("A quick note on what we're building next")),
                {
                  paddingBottom: 16,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 12,
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "fl-letter",
                doc(
                  p("Hi ", tag("first_name"), ","),
                  p(
                    "Over the past six weeks I spoke with forty teams using ",
                    tag("company_name"),
                    " every day. One theme came up in almost every conversation: you don't want more settings panels — you want faster ways to publish work you trust."
                  ),
                  p(
                    "That feedback shaped our roadmap for the next ninety days. Rather than launching sprawling add-ons, we are concentrating on three areas:"
                  ),
                  ul(
                    p(
                      bold("Faster drafting: "),
                      "Fewer clicks from opening a blank message to sending a final test."
                    ),
                    p(
                      bold("Stronger team defaults: "),
                      "Define typography, spacing, and approved footers once so every contributor starts on-brand."
                    ),
                    p(
                      bold("Transparent release notes: "),
                      "Clear monthly write-ups of what changed, with zero surprise migrations."
                    )
                  ),
                  p(
                    "You can follow our progress on the ",
                    linkText("public release log", "{{changelog_url}}"),
                    ", or simply reply to this email — I read every message that comes in."
                  ),
                  p(
                    "Thank you for building with us.",
                    br(),
                    br(),
                    tag("sender_name", [{ type: "bold" }]),
                    br(),
                    tag("sender_role")
                  )
                ),
                {
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              paddingBottom: 16,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "fl-footer-row",
            "fl-footer-col",
            [
              dividerBlock("fl-bottom-rule", {
                color: "#e7e5e4",
                paddingBottom: 18,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
              textBlock(
                "fl-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText(
                      "Unsubscribe from founder updates",
                      "{{unsubscribe_url}}"
                    )
                  )
                ),
                {
                  color: "#57534e",
                  fontSize: 13,
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              paddingBottom: 32,
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
        ]
      )
  );

/** Editorial multi-section newsletter with lead essay, curated picks, and reader quote. */
export const newsletter: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "editorial",
      description: "Lead essay, curated picks, and reader quote",
      name: "Editorial newsletter",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f5f4",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Issue 42: Why calm interfaces convert better, plus two curated picks for your team.",
          style: {
            buttonBackgroundColor: "#065f46",
            buttonBorderRadius: 0,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 32,
            heading2FontSize: 22,
            heading3FontSize: 18,
            headingFontFamily: FONT_SERIF,
            linkColor: "#065f46",
            textColor: "#1c1917",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          row(
            "nl-masthead-row",
            [
              col(
                "nl-masthead-left",
                50,
                [
                  textBlock(
                    "nl-brand",
                    doc(
                      p(
                        tag("company_name", [{ type: "bold" }]),
                        bold(" Dispatch")
                      )
                    ),
                    {
                      color: "#1c1917",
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
                "nl-masthead-right",
                50,
                [
                  textBlock("nl-issue", doc(p("Issue 42 · Spring Edition")), {
                    align: "right",
                    color: "#57534e",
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
            "nl-nav-row",
            "nl-nav-col",
            [
              dividerBlock("nl-nav-rule", {
                color: "#e7e5e4",
                paddingBottom: 10,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
              menuBlock(
                "nl-nav-menu",
                [
                  { label: "Essays", url: "{{website_url}}" },
                  { label: "Release notes", url: "{{changelog_url}}" },
                  { label: "Guides", url: "{{help_url}}" },
                ],
                {
                  align: "left",
                  color: "#44403c",
                  fontSize: 13,
                  gap: 20,
                  paddingBottom: 10,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              dividerBlock("nl-nav-rule-bottom", {
                color: "#1c1917",
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 2,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 8,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 0,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "nl-lead-row",
            "nl-lead-col",
            [
              textBlock("nl-lead-eyebrow", doc(p(bold("LEAD ESSAY"))), {
                color: "#065f46",
                fontSize: 12,
                paddingBottom: 8,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 16,
              }),
              headingBlock(
                "nl-lead-title",
                1,
                headingDoc(
                  p("Why calm interfaces convert better than loud ones")
                ),
                {
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                  phone: { fontSize: 26 },
                }
              ),
              textBlock(
                "nl-lead-copy",
                doc(
                  p("Good morning, ", tag("first_name"), "."),
                  p(
                    "When every announcement competes with flashing banners and competing buttons, readers tune out. Teams that strip an email back to one clear argument, generous whitespace, and a single obvious action consistently earn higher replies and steadier clicks."
                  ),
                  p(
                    "In this issue, we break down real campaign before-and-afters from four product teams that simplified their weekly dispatches."
                  )
                ),
                {
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              buttonBlock("nl-lead-cta", "Read the full essay", "{{cta_url}}", {
                align: "left",
                paddingBottom: 8,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 20,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "nl-picks-row",
            [
              col(
                "nl-pick-1-col",
                50,
                [
                  textBlock("nl-pick-1-kicker", doc(p(bold("TYPOGRAPHY"))), {
                    color: "#065f46",
                    fontSize: 11,
                    paddingBottom: 4,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  }),
                  headingBlock(
                    "nl-pick-1-title",
                    3,
                    headingDoc(
                      p("Pairing serif headings with clean sans copy")
                    ),
                    {
                      paddingBottom: 8,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                  textBlock(
                    "nl-pick-1-body",
                    doc(
                      p(
                        "How system font stacks hold their proportions across Apple Mail, Gmail, and Outlook without extra downloads."
                      ),
                      p(linkText("Open the typography notes", "{{help_url}}"))
                    ),
                    {
                      fontSize: 14,
                      paddingBottom: 16,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                ],
                {
                  backgroundColor: "#fafaf9",
                  borderColor: "#e7e5e4",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
              col(
                "nl-pick-2-col",
                50,
                [
                  textBlock("nl-pick-2-kicker", doc(p(bold("MEASUREMENT"))), {
                    color: "#065f46",
                    fontSize: 11,
                    paddingBottom: 4,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  }),
                  headingBlock(
                    "nl-pick-2-title",
                    3,
                    headingDoc(p("Looking past open rates to real engagement")),
                    {
                      paddingBottom: 8,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                  textBlock(
                    "nl-pick-2-body",
                    doc(
                      p(
                        "Why reply rate, link-click depth, and unsubscribes per thousand tell a far truer story about reader trust."
                      ),
                      p(linkText("See the metrics guide", "{{cta_url}}"))
                    ),
                    {
                      fontSize: 14,
                      paddingBottom: 16,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                ],
                {
                  backgroundColor: "#fafaf9",
                  borderColor: "#e7e5e4",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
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
          singleColRow(
            "nl-quote-row",
            "nl-quote-col",
            [
              textBlock(
                "nl-quote-box",
                doc(
                  p(
                    italic(
                      "“Once we cut our newsletter down to one lead idea and two short links, readers started forwarding issues to their teammates every week.”"
                    )
                  ),
                  p(bold("Hannah Morales"), " · Editorial Lead, Harborline")
                ),
                {
                  borderColor: "#a7f3d0",
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#ecfdf5",
                  color: "#064e3b",
                  fontSize: 15,
                  paddingBottom: 20,
                  paddingLeft: 22,
                  paddingRight: 22,
                  paddingTop: 20,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "nl-footer-row",
            "nl-footer-col",
            [
              socialBlock(
                "nl-social",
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
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              textBlock(
                "nl-footer-text",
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
                  color: "#57534e",
                  fontSize: 13,
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#fafaf9",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 20,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
        ]
      )
  );

/** Curated 2-column weekly digest designed for fast Monday scanning. */
export const weeklyDigest: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "editorial",
      description: "Curated 2-column roundup for busy teams",
      name: "Weekly digest",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f1f5f9",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Four practical stories from engineering, design, and operations in under three minutes.",
          style: {
            buttonBackgroundColor: "#1d4ed8",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 20,
            heading3FontSize: 17,
            linkColor: "#1d4ed8",
            textColor: "#0f172a",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "wd-banner-row",
            "wd-banner-col",
            [
              textBlock("wd-banner-eyebrow", doc(p(bold("MONDAY BRIEFING"))), {
                color: "#93c5fd",
                fontSize: 11,
                paddingBottom: 6,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
              headingBlock(
                "wd-banner-title",
                1,
                headingDoc(p(tag("company_name"), " Weekly Digest")),
                {
                  color: "#ffffff",
                  fontSize: 28,
                  paddingBottom: 6,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "wd-banner-sub",
                doc(
                  p(
                    "Four stories curated for ",
                    tag("first_name"),
                    " — distilled so you can scan in two minutes."
                  )
                ),
                {
                  color: "#cbd5e1",
                  fontSize: 15,
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#0f172a",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 28,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "wd-grid-top-row",
            [
              col(
                "wd-card-1-col",
                50,
                [
                  textBlock("wd-card-1-cat", doc(p(bold("DESIGN SYSTEMS"))), {
                    color: "#1d4ed8",
                    fontSize: 11,
                    paddingBottom: 4,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  }),
                  headingBlock(
                    "wd-card-1-title",
                    3,
                    headingDoc(p("Cutting review cycles with shared tokens")),
                    {
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                  textBlock(
                    "wd-card-1-body",
                    doc(
                      p(
                        "One small set of semantic color and spacing rules keeps multi-brand products consistent without slowing designers down."
                      ),
                      p(linkText("Read the design breakdown", "{{cta_url}}"))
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
                  backgroundColor: "#ffffff",
                  borderColor: "#e2e8f0",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
              col(
                "wd-card-2-col",
                50,
                [
                  textBlock("wd-card-2-cat", doc(p(bold("ENGINEERING"))), {
                    color: "#1d4ed8",
                    fontSize: 11,
                    paddingBottom: 4,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  }),
                  headingBlock(
                    "wd-card-2-title",
                    3,
                    headingDoc(p("Zero-downtime schema upgrades")),
                    {
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                  textBlock(
                    "wd-card-2-body",
                    doc(
                      p(
                        "How expand-and-contract migrations let distributed teams ship document format versions safely without blocking active sessions."
                      ),
                      p(
                        linkText(
                          "View the migration checklist",
                          "{{changelog_url}}"
                        )
                      )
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
                  backgroundColor: "#ffffff",
                  borderColor: "#e2e8f0",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 12,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 24,
              phone: { paddingLeft: 16, paddingRight: 16 },
            }
          ),
          row(
            "wd-grid-bot-row",
            [
              col(
                "wd-card-3-col",
                50,
                [
                  textBlock("wd-card-3-cat", doc(p(bold("CUSTOMER CRAFT"))), {
                    color: "#1d4ed8",
                    fontSize: 11,
                    paddingBottom: 4,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  }),
                  headingBlock(
                    "wd-card-3-title",
                    3,
                    headingDoc(p("Turning support tickets into roadmap wins")),
                    {
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                  textBlock(
                    "wd-card-3-body",
                    doc(
                      p(
                        "Tagging recurring customer friction in five minutes a week reveals which small fixes unlock the biggest retention gains."
                      ),
                      p(
                        linkText(
                          "Explore the workflow template",
                          "{{help_url}}"
                        )
                      )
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
                  backgroundColor: "#ffffff",
                  borderColor: "#e2e8f0",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
              col(
                "wd-card-4-col",
                50,
                [
                  textBlock("wd-card-4-cat", doc(p(bold("OPERATIONS"))), {
                    color: "#1d4ed8",
                    fontSize: 11,
                    paddingBottom: 4,
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 16,
                  }),
                  headingBlock(
                    "wd-card-4-title",
                    3,
                    headingDoc(p("The 15-minute Monday metrics review")),
                    {
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 0,
                    }
                  ),
                  textBlock(
                    "wd-card-4-body",
                    doc(
                      p(
                        "A concise meeting format that tracks activation, delivery health, and customer response times without sprawling slide decks."
                      ),
                      p(linkText("Get the review agenda", "{{website_url}}"))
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
                  backgroundColor: "#ffffff",
                  borderColor: "#e2e8f0",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 20,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 0,
              phone: { paddingLeft: 16, paddingRight: 16 },
            }
          ),
          singleColRow(
            "wd-cta-row",
            "wd-cta-col",
            [
              buttonBlock(
                "wd-cta-btn",
                "Browse the full weekly archive",
                "{{cta_url}}",
                {
                  align: "center",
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
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 4,
            }
          ),
          singleColRow(
            "wd-footer-row",
            "wd-footer-col",
            [
              textBlock(
                "wd-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText(
                      "Manage digest preferences",
                      "{{preferences_url}}"
                    ),
                    " · ",
                    linkText(
                      "Unsubscribe from weekly digests",
                      "{{unsubscribe_url}}"
                    )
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
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 20,
            }
          ),
        ]
      )
  );

/** Minimal executive or operational status announcement with clear timeline. */
export const companyAnnouncement: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "editorial",
      description: "Minimal executive update and timeline",
      name: "Company announcement",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Important update on our European infrastructure expansion and reliability milestones.",
          style: {
            buttonBackgroundColor: "#1e3a8a",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 20,
            heading3FontSize: 16,
            headingFontFamily: FONT_SERIF,
            linkColor: "#1e3a8a",
            textColor: "#18181b",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          singleColRow(
            "ca-header-row",
            "ca-header-col",
            [
              dividerBlock("ca-top-accent", {
                color: "#1e3a8a",
                paddingBottom: 20,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 3,
              }),
              textBlock(
                "ca-header-label",
                doc(
                  p(
                    tag("company_name", [{ type: "bold" }]),
                    " · Company Announcement"
                  )
                ),
                {
                  color: "#52525b",
                  fontSize: 13,
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 0,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 0,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "ca-body-row",
            "ca-body-col",
            [
              headingBlock(
                "ca-title",
                1,
                headingDoc(
                  p(
                    "Expanding our European infrastructure and reliability commitments"
                  )
                ),
                {
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 8,
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "ca-intro",
                doc(
                  p("Hi ", tag("first_name"), ","),
                  p(
                    "Next month, we are opening our Frankfurt data region to serve European workspaces with lower latency and local data residency. Every existing workspace remains unaffected, and no downtime or configuration changes are required."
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
                "ca-timeline-box",
                doc(
                  p(bold("Rollout schedule")),
                  ol(
                    p(
                      bold("May 4: "),
                      "New workspaces can select the EU region during setup."
                    ),
                    p(
                      bold("May 18: "),
                      "Self-serve region migration opens for existing Team plans."
                    ),
                    p(
                      bold("June 1: "),
                      "Published 99.98% uptime commitments take effect across all regions."
                    )
                  )
                ),
                {
                  borderColor: "#d4d4d8",
                  borderRadius: 6,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#f4f4f5",
                  color: "#18181b",
                  fontSize: 15,
                  paddingBottom: 18,
                  paddingLeft: 20,
                  paddingRight: 20,
                  paddingTop: 18,
                }
              ),
              buttonBlock(
                "ca-status-btn",
                "View live status and migration FAQ",
                "{{status_url}}",
                {
                  align: "left",
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 20,
                }
              ),
              textBlock(
                "ca-signoff",
                doc(
                  p(
                    "If your security or compliance team needs our updated regional documentation, reach us any time at ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  ),
                  p(
                    tag("sender_name", [{ type: "bold" }]),
                    br(),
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
              paddingTop: 8,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "ca-footer-row",
            "ca-footer-col",
            [
              dividerBlock("ca-footer-rule", {
                color: "#e4e4e7",
                paddingBottom: 16,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
              textBlock(
                "ca-footer-text",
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
              backgroundColor: "#fafafa",
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 16,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
        ]
      )
  );
