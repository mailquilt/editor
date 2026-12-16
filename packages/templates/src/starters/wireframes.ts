import {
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
  pad,
  padX,
  row,
  singleColRow,
  tag,
  textBlock,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Narrow single-column monochrome letter skeleton for personal updates and outreach. */
export const wireframePlainLetter: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "wireframes",
      description: "Narrow left-aligned letter with signature and plain footer",
      exportName: "wireframePlainLetter",
      id: "wireframe-plain-letter",
      name: "Plain letter",
      stream: "lifecycle",
      subject: "Quick update from {{company_name}}",
      tier: "wireframe",
      tone: "plain-letter",
      useCase:
        "Send a personal founder note, account check-in, or customer reply without visual chrome.",
      verticals: ["general", "saas", "b2b", "creator"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#ffffff",
          fontFamily: FONT_SERIF,
          language: "en",
          preheader:
            "A short personal note from {{sender_name}} at {{company_name}}.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            heading2FontSize: 20,
            headingFontFamily: FONT_SERIF,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 16,
          },
          width: 540,
        },
        [
          singleColRow(
            "wpl-body-row",
            "wpl-body-col",
            [
              textBlock(
                "wpl-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 15,
                  ...pad(0, 0, 20),
                }
              ),
              headingBlock(
                "wpl-title",
                1,
                headingDoc(p("A short, clear subject line")),
                {
                  ...pad(0, 0, 16),
                  phone: { fontSize: 23 },
                }
              ),
              textBlock("wpl-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                ...pad(0, 0, 12),
              }),
              textBlock(
                "wpl-p1",
                doc(
                  p(
                    "Open with the single point this message needs to make. Plain letters work best when they read like one person writing to another rather than a campaign."
                  )
                ),
                {
                  ...pad(0, 0, 14),
                }
              ),
              textBlock(
                "wpl-p2",
                doc(
                  p(
                    "Add one supporting paragraph with any link or context the reader needs, such as ",
                    linkText("viewing the full details", "{{cta_url}}"),
                    ", and invite them to reply directly if they have questions."
                  )
                ),
                {
                  ...pad(0, 0, 18),
                }
              ),
              textBlock(
                "wpl-signoff",
                doc(
                  p(
                    "Best,",
                    br(),
                    tag("sender_name", [{ type: "bold" }]),
                    br(),
                    tag("sender_role")
                  )
                ),
                {
                  ...pad(0, 0, 12),
                }
              ),
            ],
            {
              ...pad(32, 24, 16),
              phone: { ...pad(24, 20, 12) },
            }
          ),
          singleColRow(
            "wpl-footer-row",
            "wpl-footer-col",
            [
              dividerBlock("wpl-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 16),
                thickness: 1,
              }),
              textBlock(
                "wpl-footer",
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
                  color: "#52525b",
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

/** Monochrome single-column wireframe with header, hero, body copy, and one CTA. */
export const wireframeSingleColumn: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "wireframes",
      description: "Focused single-column hierarchy with one primary action",
      exportName: "wireframeSingleColumn",
      id: "wireframe-single-column",
      name: "Single-column layout",
      stream: "marketing",
      subject: "{{company_name}} announcement",
      tier: "wireframe",
      tone: "minimal",
      useCase:
        "Start from a clean, single-column structural wireframe ready to style in the Email Inspector.",
      verticals: ["general", "saas", "ecommerce", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader: "Summary sentence that complements the subject line.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 30,
            heading2FontSize: 20,
            heading3FontSize: 16,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 16,
          },
          width: 600,
        },
        [
          row(
            "wsc-header-row",
            [
              col(
                "wsc-brand-col",
                33,
                [
                  textBlock(
                    "wsc-brand",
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
                "wsc-nav-col",
                67,
                [
                  menuBlock(
                    "wsc-nav",
                    [
                      { label: "Overview", url: "{{website_url}}" },
                      { label: "Updates", url: "{{changelog_url}}" },
                      { label: "Help", url: "{{help_url}}" },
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
            "wsc-hero-row",
            "wsc-hero-col",
            [
              dividerBlock("wsc-top-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 28),
                thickness: 1,
              }),
              headingBlock(
                "wsc-title",
                1,
                headingDoc(p("State your main headline clearly")),
                {
                  ...pad(0, 0, 14),
                  phone: { fontSize: 25 },
                }
              ),
              textBlock("wsc-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                color: "#3f3f46",
                ...pad(0, 0, 10),
              }),
              textBlock(
                "wsc-lead",
                doc(
                  p(
                    "Use this opening paragraph to explain what changed, why it matters to the reader, and what they will find if they click through."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock("wsc-cta", "Primary action", "{{cta_url}}", {
                align: "left",
                ...pad(0, 0, 28),
              }),
              dividerBlock("wsc-mid-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 24),
                thickness: 1,
              }),
              headingBlock(
                "wsc-subhead",
                2,
                headingDoc(p("Supporting details")),
                {
                  ...pad(0, 0, 10),
                }
              ),
              textBlock(
                "wsc-body",
                doc(
                  p(
                    "Keep secondary information short and scannable. If a detail needs its own page, link out to ",
                    linkText(
                      "your documentation or landing page",
                      "{{help_url}}"
                    ),
                    " instead of lengthening the email."
                  )
                ),
                {
                  color: "#3f3f46",
                  fontSize: 15,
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
            "wsc-footer-row",
            "wsc-footer-col",
            [
              textBlock(
                "wsc-footer",
                doc(
                  p(
                    tag("company_name"),
                    br(),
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
              ...pad(24, 32),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Monochrome wireframe combining a single-column opener with a guttered 50/50 split. */
export const wireframeFeatureSplit: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "wireframes",
      description: "Opening headline above two guttered 50/50 content columns",
      exportName: "wireframeFeatureSplit",
      id: "wireframe-feature-split",
      name: "Two-column split",
      stream: "marketing",
      subject: "Two highlights from {{company_name}}",
      tier: "wireframe",
      tone: "minimal",
      useCase:
        "Pair a lead message with two side-by-side feature, product, or article blocks.",
      verticals: ["general", "saas", "ecommerce"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader: "Lead summary followed by two side-by-side highlights.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 20,
            heading3FontSize: 17,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "wfs-hero-row",
            "wfs-hero-col",
            [
              textBlock(
                "wfs-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 20),
                }
              ),
              headingBlock(
                "wfs-title",
                1,
                headingDoc(p("Lead headline for your primary story")),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "wfs-intro",
                doc(
                  p(
                    "Introduce the theme of this send in two or three lines before splitting into two focused items below."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock("wfs-cta", "View full announcement", "{{cta_url}}", {
                align: "left",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(32, 32, 24),
              phone: { ...pad(24, 20, 20) },
            }
          ),
          row(
            "wfs-split-row",
            [
              col(
                "wfs-left-col",
                50,
                [
                  dividerBlock("wfs-left-rule", {
                    color: "#18181b",
                    ...pad(0, 0, 14),
                    thickness: 2,
                  }),
                  headingBlock(
                    "wfs-left-title",
                    3,
                    headingDoc(p("First highlight")),
                    {
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wfs-left-body",
                    doc(
                      p(
                        "Concise summary of the first feature, product, or link. Keep both columns roughly equal in length."
                      )
                    ),
                    {
                      color: "#3f3f46",
                      fontSize: 14,
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wfs-left-link",
                    doc(p(linkText("Explore first item", "{{cta_url}}"))),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingRight: 12,
                  phone: { paddingBottom: 24, paddingRight: 0 },
                }
              ),
              col(
                "wfs-right-col",
                50,
                [
                  dividerBlock("wfs-right-rule", {
                    color: "#18181b",
                    ...pad(0, 0, 14),
                    thickness: 2,
                  }),
                  headingBlock(
                    "wfs-right-title",
                    3,
                    headingDoc(p("Second highlight")),
                    {
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wfs-right-body",
                    doc(
                      p(
                        "Concise summary of the second feature, product, or link. Columns stack automatically on phones."
                      )
                    ),
                    {
                      color: "#3f3f46",
                      fontSize: 14,
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wfs-right-link",
                    doc(p(linkText("Explore second item", "{{help_url}}"))),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingLeft: 12,
                  phone: { paddingLeft: 0 },
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(12, 32, 32),
              phone: { ...pad(8, 20, 24) },
            }
          ),
          singleColRow(
            "wfs-footer-row",
            "wfs-footer-col",
            [
              textBlock(
                "wfs-footer",
                doc(
                  p(
                    tag("company_name"),
                    br(),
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
              ...pad(24, 32),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Monochrome 1:3 wireframe for catalog showcases, summaries, or multi-link digests. */
export const wireframeDigestGrid: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "wireframes",
      description: "Lead feature above a balanced three-column row",
      exportName: "wireframeDigestGrid",
      id: "wireframe-digest-grid",
      name: "Three-column grid",
      stream: "editorial",
      subject: "This week at {{company_name}}",
      tier: "wireframe",
      tone: "minimal",
      useCase:
        "Structure a roundup, product trio, or digest with a lead item above three equal columns.",
      verticals: ["general", "ecommerce", "creator"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader: "One lead story and three quick items worth reading.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading2FontSize: 20,
            heading3FontSize: 16,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          row(
            "wdg-mast-row",
            [
              col("wdg-mast-left", 67, [
                textBlock(
                  "wdg-brand",
                  doc(p(tag("company_name", [{ type: "bold" }]))),
                  {
                    fontSize: 17,
                    ...pad(0),
                  }
                ),
              ]),
              col("wdg-mast-right", 33, [
                textBlock("wdg-date", doc(p(tag("report_period"))), {
                  align: "right",
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(2, 0, 0),
                }),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(24, 32, 16),
              phone: { ...pad(20, 20, 12) },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "wdg-lead-row",
            "wdg-lead-col",
            [
              dividerBlock("wdg-rule", {
                color: "#18181b",
                ...pad(0, 0, 24),
                thickness: 2,
              }),
              headingBlock(
                "wdg-title",
                1,
                headingDoc(p("Lead story or featured release")),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "wdg-lead-copy",
                doc(
                  p(
                    "Summarize the main announcement or essay here in two crisp sentences, then link directly to the full piece."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock(
                "wdg-lead-cta",
                "Read the full story",
                "{{cta_url}}",
                {
                  align: "left",
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 32, 28),
              phone: { ...pad(0, 20, 24) },
            }
          ),
          row(
            "wdg-grid-row",
            [
              col(
                "wdg-col-1",
                33.33,
                [
                  dividerBlock("wdg-c1-rule", {
                    color: "#d4d4d8",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  headingBlock("wdg-c1-title", 3, headingDoc(p("Item one")), {
                    ...pad(0, 0, 6),
                  }),
                  textBlock(
                    "wdg-c1-copy",
                    doc(p("Short description for the first column item.")),
                    {
                      color: "#3f3f46",
                      fontSize: 14,
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wdg-c1-link",
                    doc(p(linkText("View item one", "{{cta_url}}"))),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingRight: 10,
                  phone: { paddingBottom: 20, paddingRight: 0 },
                }
              ),
              col(
                "wdg-col-2",
                33.33,
                [
                  dividerBlock("wdg-c2-rule", {
                    color: "#d4d4d8",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  headingBlock("wdg-c2-title", 3, headingDoc(p("Item two")), {
                    ...pad(0, 0, 6),
                  }),
                  textBlock(
                    "wdg-c2-copy",
                    doc(p("Short description for the second column item.")),
                    {
                      color: "#3f3f46",
                      fontSize: 14,
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wdg-c2-link",
                    doc(p(linkText("View item two", "{{website_url}}"))),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  ...padX(5),
                  phone: { paddingBottom: 20, ...padX(0) },
                }
              ),
              col(
                "wdg-col-3",
                33.34,
                [
                  dividerBlock("wdg-c3-rule", {
                    color: "#d4d4d8",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  headingBlock("wdg-c3-title", 3, headingDoc(p("Item three")), {
                    ...pad(0, 0, 6),
                  }),
                  textBlock(
                    "wdg-c3-copy",
                    doc(p("Short description for the third column item.")),
                    {
                      color: "#3f3f46",
                      fontSize: 14,
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "wdg-c3-link",
                    doc(p(linkText("View item three", "{{help_url}}"))),
                    {
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingLeft: 10,
                  phone: { paddingLeft: 0 },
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
            "wdg-footer-row",
            "wdg-footer-col",
            [
              textBlock(
                "wdg-footer",
                doc(
                  p(
                    tag("company_name", [{ type: "bold" }]),
                    br(),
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
              ...pad(24, 32),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );
