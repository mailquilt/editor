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
  linkText,
  menuBlock,
  p,
  row,
  singleColRow,
  socialBlock,
  tag,
  textBlock,
  ul,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Live workshop or webinar invitation with date band, agenda, and speaker cards. */
export const eventInvite: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "engagement",
      description: "Live session invite with date details and agenda",
      name: "Event invitation",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f1f5f9",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Join us live on {{event_date}} for a 45-minute workshop plus open Q&A.",
          style: {
            buttonBackgroundColor: "#0f766e",
            buttonBorderRadius: 100,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 30,
            heading2FontSize: 20,
            heading3FontSize: 16,
            headingFontFamily: FONT_SERIF,
            linkColor: "#0f766e",
            textColor: "#0f172a",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          singleColRow(
            "ei-hero-row",
            "ei-hero-col",
            [
              textBlock(
                "ei-eyebrow",
                doc(p(bold("LIVE WORKSHOP"), "  ·  ", tag("company_name"))),
                {
                  color: "#ccfbf1",
                  fontSize: 12,
                  paddingBottom: 10,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              headingBlock(
                "ei-title",
                1,
                headingDoc(
                  p("Designing emails that render reliably in every inbox")
                ),
                {
                  color: "#ffffff",
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "ei-date-line",
                doc(
                  p(
                    tag("event_date", [{ type: "bold" }]),
                    " · 45 min + live Q&A"
                  )
                ),
                {
                  color: "#f0fdfa",
                  fontSize: 15,
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#115e59",
              paddingBottom: 34,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 34,
              phone: {
                paddingBottom: 26,
                paddingLeft: 20,
                paddingRight: 20,
                paddingTop: 26,
              },
            }
          ),
          singleColRow(
            "ei-body-row",
            "ei-body-col",
            [
              textBlock(
                "ei-intro",
                doc(
                  p("Hi ", tag("first_name"), ","),
                  p(
                    "Join our engineering and design leads for a practical live walkthrough on structuring responsive campaigns, handling Outlook quirks cleanly, and automating pre-send checks. Everyone who registers receives the recording and starter files."
                  )
                ),
                {
                  paddingBottom: 18,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 8,
                }
              ),
              buttonBlock("ei-rsvp-btn", "Reserve your seat", "{{rsvp_url}}", {
                align: "left",
                paddingBottom: 22,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
              headingBlock(
                "ei-agenda-title",
                2,
                headingDoc(p("What we will cover")),
                {
                  paddingBottom: 10,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              textBlock(
                "ei-agenda-list",
                doc(
                  ul(
                    p(
                      bold("Responsive column patterns: "),
                      "When to stack columns on phones and when to keep metadata side by side."
                    ),
                    p(
                      bold("Accessible contrast in dark and light rows: "),
                      "Testing text, buttons, and links before hitting send."
                    ),
                    p(
                      bold("Live Q&A: "),
                      "Bring your toughest client rendering question for real-time troubleshooting."
                    )
                  )
                ),
                {
                  color: "#334155",
                  fontSize: 15,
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
              paddingTop: 20,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "ei-speakers-row",
            [
              col(
                "ei-speaker-1-col",
                50,
                [
                  textBlock(
                    "ei-speaker-1",
                    doc(
                      p(bold("Nadia Patel"), br(), "Principal Email Engineer")
                    ),
                    {
                      color: "#1e293b",
                      fontSize: 14,
                      paddingBottom: 14,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 14,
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
                "ei-speaker-2-col",
                50,
                [
                  textBlock(
                    "ei-speaker-2",
                    doc(p(bold("David Chen"), br(), "Head of Design Systems")),
                    {
                      color: "#1e293b",
                      fontSize: 14,
                      paddingBottom: 14,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 14,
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
            "ei-footer-row",
            "ei-footer-col",
            [
              socialBlock(
                "ei-social",
                [
                  { network: "website", url: "{{website_url}}" },
                  {
                    network: "linkedin",
                    url: "https://linkedin.com/company/northstar",
                  },
                  { network: "youtube", url: "https://youtube.com/@northstar" },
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
                "ei-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    " · ",
                    linkText(
                      "Unsubscribe from event invitations",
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
              paddingLeft: 28,
              paddingRight: 28,
              paddingTop: 18,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
        ]
      )
  );

/** Friendly win-back and check-in email with zero guilt and clear opt-out. */
export const reengagement: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "engagement",
      description: "Friendly low-pressure check-in with what's new",
      name: "Win-back check-in",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#fafaf9",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Three upgrades waiting in your workspace whenever you are ready to drop back in.",
          style: {
            buttonBackgroundColor: "#9a3412",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading3FontSize: 16,
            headingFontFamily: FONT_SERIF,
            linkColor: "#9a3412",
            textColor: "#1c1917",
            textFontSize: 16,
          },
          width: 560,
        },
        [
          singleColRow(
            "re-header-row",
            "re-header-col",
            [
              textBlock(
                "re-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  color: "#1c1917",
                  fontSize: 17,
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              dividerBlock("re-top-rule", {
                color: "#e7e5e4",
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
            "re-body-row",
            "re-body-col",
            [
              headingBlock(
                "re-title",
                1,
                headingDoc(p("It has been a while, ", tag("first_name"))),
                {
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 12,
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "re-intro",
                doc(
                  p(
                    "We noticed you have not opened your ",
                    tag("company_name"),
                    " workspace recently, so we wanted to share a brief update on what changed since your last visit."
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
                "re-updates-box",
                doc(
                  p(bold("Three upgrades waiting in your account")),
                  ul(
                    p(
                      bold("Saved row library: "),
                      "Reuse approved headers, metrics, and footers across every new email."
                    ),
                    p(
                      bold("Phone-specific spacing: "),
                      "Tune font sizes and padding for small screens without breaking desktop layout."
                    ),
                    p(
                      bold("One-click pre-send checks: "),
                      "Verify contrast, alt text, and unsubscribe links before exporting."
                    )
                  )
                ),
                {
                  borderColor: "#e7e5e4",
                  borderRadius: 8,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#f5f5f4",
                  color: "#1c1917",
                  fontSize: 15,
                  paddingBottom: 18,
                  paddingLeft: 20,
                  paddingRight: 20,
                  paddingTop: 18,
                }
              ),
              buttonBlock("re-cta", "Return to your workspace", "{{app_url}}", {
                align: "left",
                paddingBottom: 18,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 22,
              }),
              textBlock(
                "re-choice",
                doc(
                  p(
                    "If this is not the right time, no problem at all — you can ",
                    linkText("unsubscribe in one click", "{{unsubscribe_url}}"),
                    " and we will stop sending check-ins."
                  ),
                  p("— ", tag("sender_name", [{ type: "bold" }]))
                ),
                {
                  color: "#44403c",
                  fontSize: 15,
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
            "re-footer-row",
            "re-footer-col",
            [
              textBlock(
                "re-footer-text",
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
              backgroundColor: "#f5f5f4",
              paddingBottom: 24,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 20,
            }
          ),
        ]
      )
  );

/** Clean retail or seasonal offer without visual clutter. */
export const promoOffer: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "engagement",
      description: "Clean retail promotion with offer code box",
      name: "Seasonal offer",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f5f4",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Save 25% through {{offer_expires}} with code {{offer_code}} at checkout.",
          style: {
            buttonBackgroundColor: "#9f1239",
            buttonBorderRadius: 0,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 34,
            heading2FontSize: 22,
            heading3FontSize: 17,
            headingFontFamily: FONT_SERIF,
            linkColor: "#9f1239",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "po-header-row",
            "po-header-col",
            [
              textBlock(
                "po-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  align: "center",
                  color: "#18181b",
                  fontSize: 20,
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              menuBlock(
                "po-menu",
                [
                  { label: "New arrivals", url: "{{cta_url}}" },
                  { label: "Bestsellers", url: "{{website_url}}" },
                  { label: "Gift sets", url: "{{cta_url}}" },
                ],
                {
                  align: "center",
                  color: "#3f3f46",
                  fontSize: 13,
                  gap: 24,
                  paddingBottom: 4,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 16,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 20,
            }
          ),
          singleColRow(
            "po-hero-row",
            "po-hero-col",
            [
              textBlock("po-eyebrow", doc(p(bold("SEASONAL OFFER"))), {
                align: "center",
                color: "#fde68a",
                fontSize: 12,
                paddingBottom: 10,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
              headingBlock(
                "po-title",
                1,
                headingDoc(p("Save 25% on your spring refresh")),
                {
                  align: "center",
                  color: "#ffffff",
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                  phone: { fontSize: 26 },
                }
              ),
              textBlock(
                "po-sub",
                doc(
                  p(
                    "Thoughtfully crafted essentials for ",
                    tag("first_name"),
                    " — available through ",
                    tag("offer_expires"),
                    "."
                  )
                ),
                {
                  align: "center",
                  color: "#e4e4e7",
                  fontSize: 16,
                  paddingBottom: 24,
                  paddingLeft: 12,
                  paddingRight: 12,
                  paddingTop: 0,
                  phone: { paddingLeft: 0, paddingRight: 0 },
                }
              ),
              buttonBlock(
                "po-hero-btn",
                "Shop the seasonal collection",
                "{{cta_url}}",
                {
                  align: "center",
                  backgroundColor: "#ffffff",
                  borderRadius: 0,
                  color: "#18181b",
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#18181b",
              paddingBottom: 40,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 40,
              phone: {
                paddingBottom: 30,
                paddingLeft: 20,
                paddingRight: 20,
                paddingTop: 30,
              },
            }
          ),
          singleColRow(
            "po-code-row",
            "po-code-col",
            [
              textBlock(
                "po-code-box",
                doc(
                  p(
                    "Enter code ",
                    tag("offer_code", [{ type: "bold" }]),
                    " at checkout before ",
                    tag("offer_expires"),
                    "."
                  )
                ),
                {
                  align: "center",
                  borderColor: "#a8a29e",
                  borderStyle: "dashed",
                  borderWidth: 1,
                  boxBackgroundColor: "#fafaf9",
                  color: "#18181b",
                  fontSize: 15,
                  paddingBottom: 16,
                  paddingLeft: 20,
                  paddingRight: 20,
                  paddingTop: 16,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 12,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 24,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "po-picks-row",
            [
              col(
                "po-pick-1-col",
                50,
                [
                  headingBlock(
                    "po-pick-1-title",
                    3,
                    headingDoc(p("Everyday starter bundle")),
                    {
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 16,
                    }
                  ),
                  textBlock(
                    "po-pick-1-body",
                    doc(
                      p(
                        "Our three most-requested daily staples paired in one reusable travel case with free ground shipping."
                      ),
                      p(linkText("View the starter bundle", "{{cta_url}}"))
                    ),
                    {
                      color: "#3f3f46",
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
                "po-pick-2-col",
                50,
                [
                  headingBlock(
                    "po-pick-2-title",
                    3,
                    headingDoc(p("Flexible refill cadence")),
                    {
                      paddingBottom: 6,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 16,
                    }
                  ),
                  textBlock(
                    "po-pick-2-body",
                    doc(
                      p(
                        "Apply 25% off your first scheduled refill delivery and pause or adjust your schedule any time."
                      ),
                      p(linkText("Explore refill options", "{{website_url}}"))
                    ),
                    {
                      color: "#3f3f46",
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
              paddingBottom: 28,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 12,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "po-footer-row",
            "po-footer-col",
            [
              socialBlock(
                "po-social",
                [
                  {
                    network: "instagram",
                    url: "https://instagram.com/northstar",
                  },
                  {
                    network: "pinterest",
                    url: "https://pinterest.com/northstar",
                  },
                  { network: "website", url: "{{website_url}}" },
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
                "po-footer-text",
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
              backgroundColor: "#f5f5f4",
              paddingBottom: 24,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 18,
            }
          ),
        ]
      )
  );

/** Quick customer feedback and NPS check-in with one-click response buttons. */
export const feedbackRequest: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "engagement",
      description: "Quick customer check-in and 2-minute survey",
      name: "Feedback request",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f8fafc",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "One quick question about your experience with {{company_name}} — takes under two minutes.",
          style: {
            buttonBackgroundColor: "#4338ca",
            buttonBorderRadius: 8,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            linkColor: "#4338ca",
            textColor: "#0f172a",
            textFontSize: 16,
          },
          width: 560,
        },
        [
          singleColRow(
            "fr-header-row",
            "fr-header-col",
            [
              textBlock(
                "fr-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  color: "#0f172a",
                  fontSize: 17,
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              dividerBlock("fr-top-rule", {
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
            "fr-body-row",
            "fr-body-col",
            [
              headingBlock(
                "fr-title",
                1,
                headingDoc(
                  p(
                    "How is ",
                    tag("company_name"),
                    " working for you, ",
                    tag("first_name"),
                    "?"
                  )
                ),
                {
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 12,
                  phone: { fontSize: 23 },
                }
              ),
              textBlock(
                "fr-copy",
                doc(
                  p(
                    "Your honest feedback goes straight to our product and engineering team and guides what we improve next. Pick the option below that best reflects your experience so far:"
                  )
                ),
                {
                  color: "#334155",
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 4,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "fr-rating-row",
            [
              col("fr-rate-low-col", 33.33, [
                buttonBlock(
                  "fr-rate-low",
                  "Needs work",
                  "{{survey_url}}?score=low",
                  {
                    align: "center",
                    backgroundColor: "#e2e8f0",
                    borderRadius: 8,
                    color: "#0f172a",
                    paddingBottom: 8,
                    paddingLeft: 6,
                    paddingRight: 6,
                    paddingTop: 8,
                  }
                ),
              ]),
              col("fr-rate-mid-col", 33.33, [
                buttonBlock(
                  "fr-rate-mid",
                  "Working well",
                  "{{survey_url}}?score=mid",
                  {
                    align: "center",
                    backgroundColor: "#e0e7ff",
                    borderRadius: 8,
                    color: "#312e81",
                    paddingBottom: 8,
                    paddingLeft: 6,
                    paddingRight: 6,
                    paddingTop: 8,
                  }
                ),
              ]),
              col("fr-rate-high-col", 33.34, [
                buttonBlock(
                  "fr-rate-high",
                  "Love using it",
                  "{{survey_url}}?score=high",
                  {
                    align: "center",
                    backgroundColor: "#4338ca",
                    borderRadius: 8,
                    color: "#ffffff",
                    paddingBottom: 8,
                    paddingLeft: 6,
                    paddingRight: 6,
                    paddingTop: 8,
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 12,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: 8,
              phone: { paddingLeft: 16, paddingRight: 16 },
            }
          ),
          singleColRow(
            "fr-closing-row",
            "fr-closing-col",
            [
              textBlock(
                "fr-closing",
                doc(
                  p(
                    "Have specific suggestions? You can also ",
                    linkText(
                      "open the 3-question feedback form",
                      "{{survey_url}}"
                    ),
                    " or reply directly to this message."
                  ),
                  p(
                    "Thank you for taking a moment,",
                    br(),
                    tag("sender_name", [{ type: "bold" }]),
                    br(),
                    tag("sender_role")
                  )
                ),
                {
                  color: "#334155",
                  fontSize: 15,
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 8,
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
            "fr-footer-row",
            "fr-footer-col",
            [
              textBlock(
                "fr-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText("Manage preferences", "{{preferences_url}}"),
                    " · ",
                    linkText(
                      "Unsubscribe from feedback requests",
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
