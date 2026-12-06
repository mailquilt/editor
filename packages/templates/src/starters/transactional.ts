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
  tag,
  tagLink,
  textBlock,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Transactional payment receipt with structured invoice metadata and total. */
export const receipt: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "transactional",
      description: "Clean invoice summary and billing details",
      name: "Payment receipt",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Payment received: {{amount_paid}} for {{plan_name}} (Invoice {{invoice_number}}).",
          style: {
            buttonBackgroundColor: "#111827",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            heading2FontSize: 18,
            linkColor: "#1d4ed8",
            textColor: "#111827",
            textFontSize: 15,
          },
          width: 560,
        },
        [
          row(
            "rc-header-row",
            [
              col(
                "rc-header-left",
                50,
                [
                  textBlock(
                    "rc-brand",
                    doc(p(tag("company_name", [{ type: "bold" }]))),
                    {
                      color: "#111827",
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
                "rc-header-right",
                50,
                [
                  textBlock("rc-status", doc(p(bold("PAID RECEIPT"))), {
                    align: "right",
                    color: "#047857",
                    fontSize: 12,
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
            "rc-summary-row",
            "rc-summary-col",
            [
              dividerBlock("rc-top-rule", {
                color: "#e5e7eb",
                paddingBottom: 20,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
              headingBlock(
                "rc-title",
                1,
                headingDoc(p("Receipt for ", tag("amount_paid"))),
                {
                  paddingBottom: 8,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              textBlock(
                "rc-intro",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    ", thank you for your payment. Keep this receipt for your accounting records."
                  )
                ),
                {
                  color: "#4b5563",
                  paddingBottom: 16,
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
              paddingTop: 0,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "rc-meta-row",
            [
              col(
                "rc-meta-left",
                50,
                [
                  textBlock(
                    "rc-meta-1",
                    doc(
                      p(bold("Invoice number"), br(), tag("invoice_number")),
                      p(bold("Date paid"), br(), tag("invoice_date"))
                    ),
                    {
                      color: "#111827",
                      fontSize: 14,
                      paddingBottom: 14,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 14,
                    }
                  ),
                ],
                {
                  backgroundColor: "#f9fafb",
                  borderColor: "#e5e7eb",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
              col(
                "rc-meta-right",
                50,
                [
                  textBlock(
                    "rc-meta-2",
                    doc(
                      p(bold("Plan"), br(), tag("plan_name")),
                      p(bold("Payment method"), br(), tag("payment_method"))
                    ),
                    {
                      color: "#111827",
                      fontSize: 14,
                      paddingBottom: 14,
                      paddingLeft: 16,
                      paddingRight: 16,
                      paddingTop: 14,
                    }
                  ),
                ],
                {
                  backgroundColor: "#f9fafb",
                  borderColor: "#e5e7eb",
                  borderStyle: "solid",
                  borderWidth: 1,
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 18,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          row(
            "rc-line-item-row",
            [
              col("rc-item-desc-col", 67, [
                textBlock(
                  "rc-item-desc",
                  doc(p(tag("plan_name"), " — Monthly subscription")),
                  {
                    color: "#374151",
                    fontSize: 14,
                    paddingBottom: 10,
                    paddingLeft: 0,
                    paddingRight: 8,
                    paddingTop: 8,
                  }
                ),
              ]),
              col("rc-item-price-col", 33, [
                textBlock(
                  "rc-item-price",
                  doc(p(tag("amount_paid", [{ type: "bold" }]))),
                  {
                    align: "right",
                    color: "#111827",
                    fontSize: 14,
                    paddingBottom: 10,
                    paddingLeft: 8,
                    paddingRight: 0,
                    paddingTop: 8,
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 4,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "rc-total-divider-row",
            "rc-total-divider-col",
            [
              dividerBlock("rc-total-rule", {
                color: "#d1d5db",
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
                thickness: 1,
              }),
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
            "rc-total-row",
            [
              col("rc-total-label-col", 67, [
                textBlock("rc-total-label", doc(p(bold("Total paid"))), {
                  color: "#111827",
                  fontSize: 15,
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 8,
                  paddingTop: 8,
                }),
              ]),
              col("rc-total-val-col", 33, [
                textBlock(
                  "rc-total-val",
                  doc(p(tag("amount_paid", [{ type: "bold" }]))),
                  {
                    align: "right",
                    color: "#111827",
                    fontSize: 15,
                    paddingBottom: 12,
                    paddingLeft: 8,
                    paddingRight: 0,
                    paddingTop: 8,
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              paddingBottom: 8,
              paddingLeft: 32,
              paddingRight: 32,
              paddingTop: 0,
              phone: { paddingLeft: 20, paddingRight: 20 },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "rc-action-row",
            "rc-action-col",
            [
              buttonBlock(
                "rc-pdf-btn",
                "Download PDF invoice",
                "{{invoice_url}}",
                {
                  align: "left",
                  paddingBottom: 16,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 8,
                }
              ),
              textBlock(
                "rc-support",
                doc(
                  p(
                    "Questions about this charge or need a billing address update? Contact ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  )
                ),
                {
                  color: "#4b5563",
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
              paddingTop: 4,
              phone: { paddingLeft: 20, paddingRight: 20 },
            }
          ),
          singleColRow(
            "rc-footer-row",
            "rc-footer-col",
            [
              textBlock(
                "rc-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText(
                      "Manage billing email preferences",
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

/** High-clarity password reset and account security notice. */
export const passwordReset: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "transactional",
      description: "High-clarity security link with expiry notice",
      name: "Password reset",
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Use this one-time link within {{expiry_minutes}} minutes to reset your password.",
          style: {
            buttonBackgroundColor: "#0f172a",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            linkColor: "#1d4ed8",
            textColor: "#111827",
            textFontSize: 16,
          },
          width: 540,
        },
        [
          singleColRow(
            "pr-header-row",
            "pr-header-col",
            [
              textBlock(
                "pr-brand",
                doc(
                  p(
                    tag("company_name", [{ type: "bold" }]),
                    " · Account Security"
                  )
                ),
                {
                  color: "#475569",
                  fontSize: 13,
                  paddingBottom: 14,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 4,
                }
              ),
              dividerBlock("pr-top-rule", {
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
            "pr-body-row",
            "pr-body-col",
            [
              headingBlock(
                "pr-title",
                1,
                headingDoc(p("Reset your password")),
                {
                  paddingBottom: 12,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 12,
                }
              ),
              textBlock(
                "pr-copy",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    ", we received a request to reset the password for your ",
                    tag("company_name"),
                    " account. Use the button below to choose a new password."
                  )
                ),
                {
                  paddingBottom: 20,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 0,
                }
              ),
              buttonBlock("pr-cta", "Choose a new password", "{{reset_url}}", {
                align: "left",
                paddingBottom: 22,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
              }),
              textBlock(
                "pr-notice-box",
                doc(
                  p(
                    bold("Security details: "),
                    "This link expires in ",
                    tag("expiry_minutes", [{ type: "bold" }]),
                    " minutes and can only be used once. If you did not request a password reset, you can safely ignore this email — your password has not changed."
                  )
                ),
                {
                  borderColor: "#cbd5e1",
                  borderRadius: 6,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#f8fafc",
                  color: "#1e293b",
                  fontSize: 14,
                  paddingBottom: 16,
                  paddingLeft: 18,
                  paddingRight: 18,
                  paddingTop: 16,
                }
              ),
              textBlock(
                "pr-help",
                doc(
                  p(
                    "Need help securing your account? ",
                    linkText("Visit the security help center", "{{help_url}}"),
                    " or contact ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  )
                ),
                {
                  color: "#475569",
                  fontSize: 14,
                  paddingBottom: 4,
                  paddingLeft: 0,
                  paddingRight: 0,
                  paddingTop: 18,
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
            "pr-footer-row",
            "pr-footer-col",
            [
              textBlock(
                "pr-footer-text",
                doc(
                  p(
                    tag("company_name"),
                    " · ",
                    tag("company_address"),
                    br(),
                    linkText(
                      "Manage security notification preferences",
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
