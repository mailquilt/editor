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
  socialBlock,
  tableBlock,
  tag,
  textBlock,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** High-contrast dark-hero product launch announcement with guttered 2-column highlights. */
export const productLaunch: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "campaigns",
      description:
        "Bold dark-hero launch announcement with two-column highlights",
      exportName: "productLaunch",
      id: "product-launch",
      name: "Product launch",
      stream: "marketing",
      subject: "Introducing Offline Sync in {{company_name}}",
      tier: "designed",
      tone: "bold",
      useCase:
        "Announce a flagship release or major product milestone with a high-contrast opening band.",
      verticals: ["saas", "b2b", "general"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Keep working without Wi-Fi — edits merge automatically the moment you reconnect.",
          style: {
            buttonBackgroundColor: "#111113",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 34,
            heading2FontSize: 20,
            heading3FontSize: 17,
            linkColor: "#111113",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "pl-hero-row",
            "pl-hero-col",
            [
              textBlock(
                "pl-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  color: "#a1a1aa",
                  fontSize: 14,
                  ...pad(0, 0, 22),
                }
              ),
              headingBlock(
                "pl-title",
                1,
                headingDoc(p("Work anywhere, even offline")),
                {
                  color: "#ffffff",
                  ...pad(0, 0, 14),
                  phone: { fontSize: 27 },
                }
              ),
              textBlock(
                "pl-sub",
                doc(
                  p(
                    "Open projects, edit notes, and review specs on trains or flights. Your changes reconcile cleanly the instant you are back online."
                  )
                ),
                {
                  color: "#d4d4d8",
                  fontSize: 16,
                  ...pad(0, 0, 26),
                }
              ),
              buttonBlock("pl-hero-cta", "Try Offline Sync", "{{app_url}}", {
                align: "left",
                backgroundColor: "#ffffff",
                borderRadius: 6,
                color: "#111113",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#111113",
              ...pad(42, 36),
              phone: { ...pad(32, 20) },
            }
          ),
          singleColRow(
            "pl-intro-row",
            "pl-intro-col",
            [
              textBlock("pl-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                color: "#3f3f46",
                ...pad(0, 0, 8),
              }),
              textBlock(
                "pl-intro",
                doc(
                  p(
                    "Offline Sync is enabled today across all ",
                    tag("company_name"),
                    " desktop and mobile apps with zero configuration required."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 36, 16),
              phone: { ...pad(24, 20, 12) },
            }
          ),
          row(
            "pl-grid-row",
            [
              col(
                "pl-col-1",
                50,
                [
                  dividerBlock("pl-c1-rule", {
                    color: "#111113",
                    ...pad(0, 0, 14),
                    thickness: 2,
                  }),
                  headingBlock(
                    "pl-c1-title",
                    3,
                    headingDoc(p("Conflict-free merging")),
                    {
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "pl-c1-copy",
                    doc(
                      p(
                        "Field-level sync keeps simultaneous edits from teammates intact instead of overwriting entire documents."
                      )
                    ),
                    {
                      color: "#3f3f46",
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
                "pl-col-2",
                50,
                [
                  dividerBlock("pl-c2-rule", {
                    color: "#111113",
                    ...pad(0, 0, 14),
                    thickness: 2,
                  }),
                  headingBlock(
                    "pl-c2-title",
                    3,
                    headingDoc(p("Local-first speed")),
                    {
                      ...pad(0, 0, 8),
                    }
                  ),
                  textBlock(
                    "pl-c2-copy",
                    doc(
                      p(
                        "Recently opened workspaces stay cached locally so switching views and searching feel immediate even on poor Wi-Fi."
                      )
                    ),
                    {
                      color: "#3f3f46",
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
              ...pad(8, 36, 28),
              phone: { ...pad(8, 20, 24) },
            }
          ),
          singleColRow(
            "pl-cta-row",
            "pl-cta-col",
            [
              buttonBlock(
                "pl-bottom-cta",
                "Read the launch post",
                "{{cta_url}}",
                {
                  align: "left",
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 36, 32),
              phone: { ...pad(0, 20, 28) },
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
                  { network: "linkedin", url: "{{social_linkedin_url}}" },
                  { network: "x", url: "{{social_x_url}}" },
                ],
                {
                  align: "center",
                  iconSize: 32,
                  iconStyle: "white",
                  ...pad(0, 0, 14),
                }
              ),
              textBlock(
                "pl-footer",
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
                  color: "#d4d4d8",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#111113",
              ...pad(26, 32, 30),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Gallery-style retail promotion with deep forest hero band and clean code box. */
export const seasonalSale: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "campaigns",
      description: "Restrained retail offer with hero band and promo code box",
      exportName: "seasonalSale",
      id: "seasonal-sale",
      name: "Promotional offer",
      stream: "marketing",
      subject: "20% off the spring archive through {{offer_expires}}",
      tier: "designed",
      tone: "bold",
      useCase:
        "Run a timed discount or seasonal archive sale with a clear code box and zero visual clutter.",
      verticals: ["ecommerce", "general"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f3ef",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Use code {{offer_code}} at checkout through {{offer_expires}} for 20% off.",
          style: {
            buttonBackgroundColor: "#14332b",
            buttonBorderRadius: 0,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 34,
            heading2FontSize: 20,
            heading3FontSize: 17,
            headingFontFamily: FONT_SERIF,
            linkColor: "#14332b",
            textColor: "#1c1917",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "ss-header-row",
            "ss-header-col",
            [
              textBlock(
                "ss-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  align: "center",
                  fontSize: 19,
                  ...pad(0, 0, 10),
                }
              ),
              menuBlock(
                "ss-nav",
                [
                  { label: "New arrivals", url: "{{cta_url}}" },
                  { label: "Archive", url: "{{website_url}}" },
                  { label: "Objects", url: "{{cta_url}}" },
                ],
                {
                  align: "center",
                  color: "#44403c",
                  fontSize: 13,
                  gap: 24,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(22, 24, 18),
            }
          ),
          singleColRow(
            "ss-hero-row",
            "ss-hero-col",
            [
              headingBlock(
                "ss-title",
                1,
                headingDoc(p("20% off the spring archive")),
                {
                  align: "center",
                  color: "#ffffff",
                  ...pad(0, 0, 14),
                  phone: { fontSize: 27 },
                }
              ),
              textBlock(
                "ss-sub",
                doc(
                  p(
                    "Small-batch ceramics, table linens, and studio goods, available through ",
                    tag("offer_expires"),
                    "."
                  )
                ),
                {
                  align: "center",
                  color: "#d1fae5",
                  fontSize: 16,
                  ...pad(0, 16, 26),
                  phone: { ...padX(0) },
                }
              ),
              buttonBlock("ss-cta", "Shop the archive", "{{cta_url}}", {
                align: "center",
                backgroundColor: "#faf8f5",
                borderRadius: 0,
                color: "#14332b",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#14332b",
              ...pad(44, 32),
              phone: { ...pad(32, 20) },
            }
          ),
          singleColRow(
            "ss-code-row",
            "ss-code-col",
            [
              textBlock(
                "ss-code-box",
                doc(
                  p(
                    "Enter code at checkout before ",
                    tag("offer_expires"),
                    br(),
                    br(),
                    tag("offer_code", [{ type: "bold" }])
                  )
                ),
                {
                  align: "center",
                  borderColor: "#a8a29e",
                  borderStyle: "dashed",
                  borderWidth: 1,
                  boxBackgroundColor: "#faf9f6",
                  color: "#1c1917",
                  fontSize: 16,
                  ...pad(16, 20),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 16),
              phone: { ...pad(24, 20, 12) },
            }
          ),
          row(
            "ss-picks-row",
            [
              col(
                "ss-col-1",
                50,
                [
                  dividerBlock("ss-c1-rule", {
                    color: "#d6d3d1",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  headingBlock(
                    "ss-c1-title",
                    3,
                    headingDoc(p("Tableware sets")),
                    {
                      ...pad(0, 0, 6),
                    }
                  ),
                  textBlock(
                    "ss-c1-body",
                    doc(
                      p(
                        "Wheel-thrown stoneware plates and bowls glazed in matte chalk and iron."
                      )
                    ),
                    {
                      color: "#44403c",
                      fontSize: 14,
                      ...pad(0, 0, 10),
                    }
                  ),
                  textBlock(
                    "ss-c1-link",
                    doc(p(linkText("Browse tableware", "{{cta_url}}"))),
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
                "ss-col-2",
                50,
                [
                  dividerBlock("ss-c2-rule", {
                    color: "#d6d3d1",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  headingBlock(
                    "ss-c2-title",
                    3,
                    headingDoc(p("Woven kitchen linens")),
                    {
                      ...pad(0, 0, 6),
                    }
                  ),
                  textBlock(
                    "ss-c2-body",
                    doc(
                      p(
                        "Heavyweight Belgian flax napkins and tea towels washed for everyday use."
                      )
                    ),
                    {
                      color: "#44403c",
                      fontSize: 14,
                      ...pad(0, 0, 10),
                    }
                  ),
                  textBlock(
                    "ss-c2-link",
                    doc(p(linkText("Browse linens", "{{website_url}}"))),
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
              ...pad(8, 32, 32),
              phone: { ...pad(8, 20, 24) },
            }
          ),
          singleColRow(
            "ss-footer-row",
            "ss-footer-col",
            [
              socialBlock(
                "ss-social",
                [
                  { network: "instagram", url: "{{social_instagram_url}}" },
                  { network: "website", url: "{{website_url}}" },
                ],
                {
                  align: "center",
                  iconSize: 32,
                  iconStyle: "color",
                  ...pad(0, 0, 12),
                }
              ),
              textBlock(
                "ss-footer",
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
              backgroundColor: "#f5f3ef",
              ...pad(22, 32, 28),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Live event or webinar invitation with structured agenda Table Block and speaker bios. */
export const eventInvite: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "campaigns",
      description: "Live session invitation with schedule table and speakers",
      exportName: "eventInvite",
      id: "event-invite",
      name: "Event invitation",
      stream: "marketing",
      subject: "Live session on {{event_date}}: Building resilient APIs",
      tier: "designed",
      tone: "editorial",
      useCase:
        "Invite attendees to a workshop, webinar, or community talk with explicit date/time and agenda.",
      verticals: ["events", "saas", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Join us live on {{event_date}} for a 45-minute technical session and open Q&A.",
          style: {
            buttonBackgroundColor: "#1e3a5f",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 30,
            heading2FontSize: 19,
            headingFontFamily: FONT_SERIF,
            linkColor: "#1e3a5f",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          singleColRow(
            "ei-hero-row",
            "ei-hero-col",
            [
              textBlock(
                "ei-kicker",
                doc(p(tag("company_name"), " Live Session")),
                {
                  color: "#bfdbfe",
                  fontSize: 13,
                  ...pad(0, 0, 10),
                }
              ),
              headingBlock(
                "ei-title",
                1,
                headingDoc(p("Designing resilient webhook pipelines")),
                {
                  color: "#ffffff",
                  ...pad(0, 0, 12),
                  phone: { fontSize: 25 },
                }
              ),
              textBlock(
                "ei-date",
                doc(
                  p(tag("event_date", [{ type: "bold" }]), " (45 min + Q&A)")
                ),
                {
                  color: "#e2e8f0",
                  fontSize: 15,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#1e3a5f",
              ...pad(36, 32),
              phone: { ...pad(28, 20) },
            }
          ),
          singleColRow(
            "ei-body-row",
            "ei-body-col",
            [
              textBlock("ei-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                color: "#3f3f46",
                ...pad(0, 0, 8),
              }),
              textBlock(
                "ei-intro",
                doc(
                  p(
                    "Join our systems team for a practical walkthrough of idempotency keys, exponential backoff, and dead-letter recovery. Everyone who registers receives the recording and sample code."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock("ei-cta", "Reserve your seat", "{{rsvp_url}}", {
                align: "left",
                ...pad(0, 0, 26),
              }),
              headingBlock("ei-agenda-title", 2, headingDoc(p("Agenda")), {
                ...pad(0, 0, 12),
              }),
              tableBlock(
                "ei-agenda-table",
                [
                  [cell("Time"), cell("Session")],
                  [
                    cell("00:00"),
                    cell("Idempotent event consumers and replay safety"),
                  ],
                  [
                    cell("00:15"),
                    cell("Backoff strategies and circuit breakers"),
                  ],
                  [cell("00:30"), cell("Live debugging and audience Q&A")],
                ],
                {
                  borderColor: "#e4e4e7",
                  cellPadding: 10,
                  color: "#18181b",
                  fontSize: 14,
                  headerBackgroundColor: "#f4f4f5",
                  headerRow: true,
                  headerTextColor: "#18181b",
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 20),
              phone: { ...pad(24, 20, 18) },
            }
          ),
          row(
            "ei-speakers-row",
            [
              col(
                "ei-sp-1",
                50,
                [
                  dividerBlock("ei-sp1-rule", {
                    color: "#d4d4d8",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  textBlock(
                    "ei-sp1-text",
                    doc(
                      p(bold("Miriam Solberg"), br(), "Staff Systems Engineer")
                    ),
                    {
                      color: "#3f3f46",
                      fontSize: 14,
                      ...pad(0),
                    }
                  ),
                ],
                {
                  paddingRight: 14,
                  phone: { paddingBottom: 18, paddingRight: 0 },
                }
              ),
              col(
                "ei-sp-2",
                50,
                [
                  dividerBlock("ei-sp2-rule", {
                    color: "#d4d4d8",
                    ...pad(0, 0, 12),
                    thickness: 1,
                  }),
                  textBlock(
                    "ei-sp2-text",
                    doc(p(bold("Kenji Takahashi"), br(), "API Platform Lead")),
                    {
                      color: "#3f3f46",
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
              ...pad(4, 32, 32),
              phone: { ...pad(4, 20, 24) },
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
                  { network: "linkedin", url: "{{social_linkedin_url}}" },
                ],
                {
                  align: "center",
                  iconSize: 32,
                  iconStyle: "color",
                  ...pad(0, 0, 12),
                }
              ),
              textBlock(
                "ei-footer",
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

/** Focused 1-click customer feedback check-in with cohesive monochrome-to-ink response buttons. */
export const feedbackSurvey: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "campaigns",
      description:
        "One-question customer pulse check with 1-click rating buttons",
      exportName: "feedbackSurvey",
      id: "feedback-survey",
      name: "Feedback check-in",
      stream: "lifecycle",
      subject: "One quick question about {{company_name}}",
      tier: "designed",
      tone: "minimal",
      useCase:
        "Collect fast post-onboarding or post-purchase sentiment with a single click inside the email.",
      verticals: ["general", "saas", "ecommerce", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f5f4",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "One click tells us how {{company_name}} is working for you.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 24,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 540,
        },
        [
          singleColRow(
            "fs-body-row",
            "fs-body-col",
            [
              textBlock(
                "fs-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 22),
                }
              ),
              headingBlock(
                "fs-title",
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
                  ...pad(0, 0, 12),
                  phone: { fontSize: 21 },
                }
              ),
              textBlock(
                "fs-intro",
                doc(
                  p(
                    "Your response goes straight to our product team and shapes what we fix next. Pick the option that fits best:"
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 14),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(32, 32, 4),
              phone: { ...pad(24, 20, 4) },
            }
          ),
          row(
            "fs-rating-row",
            [
              col("fs-low-col", 33.33, [
                buttonBlock(
                  "fs-low-btn",
                  "Needs work",
                  "{{survey_url}}?score=1",
                  {
                    align: "center",
                    backgroundColor: "#e4e4e7",
                    borderRadius: 6,
                    color: "#18181b",
                    ...pad(6, 4),
                  }
                ),
              ]),
              col("fs-mid-col", 33.33, [
                buttonBlock(
                  "fs-mid-btn",
                  "Working well",
                  "{{survey_url}}?score=2",
                  {
                    align: "center",
                    backgroundColor: "#52525b",
                    borderRadius: 6,
                    color: "#ffffff",
                    ...pad(6, 4),
                  }
                ),
              ]),
              col("fs-high-col", 33.34, [
                buttonBlock(
                  "fs-high-btn",
                  "Works great",
                  "{{survey_url}}?score=3",
                  {
                    align: "center",
                    ...pad(6, 4),
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(6, 28, 12),
              phone: { ...pad(6, 16, 12) },
            }
          ),
          singleColRow(
            "fs-closing-row",
            "fs-closing-col",
            [
              textBlock(
                "fs-closing-1",
                doc(
                  p(
                    "Want to leave detailed notes? Open the ",
                    linkText("two-minute feedback form", "{{survey_url}}"),
                    " or hit reply."
                  )
                ),
                {
                  color: "#3f3f46",
                  fontSize: 15,
                  ...pad(10, 0, 14),
                }
              ),
              textBlock(
                "fs-closing-2",
                doc(
                  p(
                    "Thanks for your time,",
                    br(),
                    tag("sender_name", [{ type: "bold" }]),
                    br(),
                    tag("sender_role")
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
              ...pad(4, 32, 32),
              phone: { ...pad(4, 20, 24) },
            }
          ),
          singleColRow(
            "fs-footer-row",
            "fs-footer-col",
            [
              textBlock(
                "fs-footer",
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
