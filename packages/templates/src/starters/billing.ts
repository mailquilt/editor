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
  p,
  pad,
  padX,
  row,
  singleColRow,
  tableBlock,
  tag,
  tagLink,
  textBlock,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Stripe-inspired SaaS subscription invoice receipt using a real semantic Table Block. */
export const saasInvoice: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "billing",
      description:
        "Clean subscription receipt with itemized table and PDF link",
      exportName: "saasInvoice",
      id: "saas-invoice",
      name: "Subscription receipt",
      stream: "transactional",
      subject: "Receipt from {{company_name}} ({{invoice_number}})",
      tier: "designed",
      tone: "tabular",
      useCase:
        "Send a clear monthly or annual SaaS billing receipt with line items and an invoice download link.",
      verticals: ["saas", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f6f7f9",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Payment of {{amount_paid}} received for {{plan_name}} ({{invoice_number}}).",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 560,
        },
        [
          row(
            "si-header-row",
            [
              col(
                "si-brand-col",
                50,
                [
                  textBlock(
                    "si-brand",
                    doc(p(tag("company_name", [{ type: "bold" }]))),
                    {
                      fontSize: 16,
                      ...pad(0),
                    }
                  ),
                ],
                { verticalAlign: "middle" }
              ),
              col(
                "si-num-col",
                50,
                [
                  textBlock(
                    "si-inv-num",
                    doc(p("Receipt ", tag("invoice_number"))),
                    {
                      align: "right",
                      color: "#52525b",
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
              ...pad(28, 32, 16),
              phone: { ...pad(24, 20, 12) },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "si-summary-row",
            "si-summary-col",
            [
              dividerBlock("si-top-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 22),
                thickness: 1,
              }),
              headingBlock(
                "si-amount",
                1,
                headingDoc(p(tag("amount_paid"), " paid")),
                {
                  ...pad(0, 0, 6),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "si-date-line",
                doc(
                  p(
                    "Paid on ",
                    tag("invoice_date"),
                    " with ",
                    tag("payment_method"),
                    "."
                  )
                ),
                {
                  color: "#52525b",
                  fontSize: 14,
                  ...pad(0, 0, 22),
                }
              ),
              tableBlock(
                "si-items-table",
                [
                  [cell("Description"), cell("Total", "right")],
                  [
                    cell("{{plan_name}} plan ({{billing_period}})"),
                    cell("{{amount_paid}}", "right"),
                  ],
                  [cell("Total paid"), cell("{{amount_paid}}", "right")],
                ],
                {
                  borderColor: "#e4e4e7",
                  cellPadding: 10,
                  color: "#18181b",
                  fontSize: 14,
                  headerBackgroundColor: "#f4f4f5",
                  headerRow: true,
                  headerTextColor: "#18181b",
                  ...pad(0, 0, 24),
                  phone: { fontSize: 13 },
                }
              ),
              buttonBlock("si-cta", "Download PDF invoice", "{{invoice_url}}", {
                align: "left",
                ...pad(0, 0, 20),
              }),
              textBlock(
                "si-help",
                doc(
                  p(
                    "Need a VAT number or billing address updated on future invoices? Write to ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  )
                ),
                {
                  color: "#52525b",
                  fontSize: 14,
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
            "si-footer-row",
            "si-footer-col",
            [
              textBlock(
                "si-footer",
                doc(p(tag("company_name"), " — ", tag("company_address"))),
                {
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f6f7f9",
              ...pad(20, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Calm, factual failed-payment dunning notice designed for high recovery rates. */
export const paymentFailed: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "billing",
      description: "Factual dunning notice with retry date and card update CTA",
      exportName: "paymentFailed",
      id: "payment-failed",
      name: "Payment failed",
      stream: "transactional",
      subject: "Action needed: payment for {{company_name}} did not go through",
      tier: "designed",
      tone: "plain-letter",
      useCase:
        "Recover involuntary subscription churn with a calm notice, retry date, and one-click billing update.",
      verticals: ["saas", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#ffffff",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "We could not process {{amount_paid}} on {{payment_method}}. Next retry is {{retry_date}}.",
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
            "pf-accent-row",
            "pf-accent-col",
            [
              dividerBlock("pf-top-rule", {
                color: "#b45309",
                ...pad(0),
                thickness: 3,
              }),
            ],
            {
              ...pad(24, 24, 0),
              phone: { ...pad(16, 20, 0) },
            }
          ),
          singleColRow(
            "pf-body-row",
            "pf-body-col",
            [
              textBlock(
                "pf-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 15,
                  ...pad(20, 0, 18),
                }
              ),
              headingBlock(
                "pf-title",
                1,
                headingDoc(p("We could not process your recent payment")),
                {
                  ...pad(0, 0, 14),
                  phone: { fontSize: 22 },
                }
              ),
              textBlock("pf-greeting", doc(p("Hi ", tag("first_name"), ",")), {
                color: "#3f3f46",
                ...pad(0, 0, 10),
              }),
              textBlock(
                "pf-copy-1",
                doc(
                  p(
                    "Our attempt to charge ",
                    tag("amount_paid", [{ type: "bold" }]),
                    " for your ",
                    tag("plan_name"),
                    " plan on ",
                    tag("payment_method"),
                    " was declined. Your workspace is still active, and we will automatically retry the charge on ",
                    tag("retry_date", [{ type: "bold" }]),
                    "."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 12),
                }
              ),
              textBlock(
                "pf-copy-2",
                doc(
                  p(
                    "To avoid any interruption, update your card or switch payment methods before then:"
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              buttonBlock(
                "pf-cta",
                "Update payment method",
                "{{billing_url}}",
                {
                  align: "left",
                  ...pad(0, 0, 24),
                }
              ),
              textBlock(
                "pf-closing",
                doc(
                  p(
                    "If you already updated your card or have a question about invoice ",
                    tag("invoice_number"),
                    ", reply to this email or contact ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  )
                ),
                {
                  color: "#52525b",
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              ...pad(0, 24, 24),
              phone: { ...pad(0, 20, 20) },
            }
          ),
          singleColRow(
            "pf-footer-row",
            "pf-footer-col",
            [
              dividerBlock("pf-bottom-rule", {
                color: "#e4e4e7",
                ...pad(0, 0, 16),
                thickness: 1,
              }),
              textBlock(
                "pf-footer",
                doc(p(tag("company_name"), " — ", tag("company_address"))),
                {
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              ...pad(4, 24, 32),
              phone: { ...pad(4, 20, 24) },
            }
          ),
        ]
      )
  );

/** Refined commerce order confirmation with itemized Table Block and guttered address columns. */
export const orderConfirmation: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "billing",
      description: "Itemized order receipt with shipping and payment summary",
      exportName: "orderConfirmation",
      id: "order-confirmation",
      name: "Order confirmation",
      stream: "transactional",
      subject: "Order {{order_number}} confirmed",
      tier: "designed",
      tone: "tabular",
      useCase:
        "Confirm an e-commerce purchase with line items, shipping destination, and order tracking link.",
      verticals: ["ecommerce"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f3ef",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Order {{order_number}} ({{order_total}}) is confirmed and being prepared.",
          style: {
            buttonBackgroundColor: "#1c1917",
            buttonBorderRadius: 0,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 28,
            heading3FontSize: 14,
            headingFontFamily: FONT_SERIF,
            linkColor: "#1c1917",
            textColor: "#1c1917",
            textFontSize: 15,
          },
          width: 600,
        },
        [
          row(
            "oc-header-row",
            [
              col("oc-brand-col", 50, [
                textBlock(
                  "oc-brand",
                  doc(p(tag("company_name", [{ type: "bold" }]))),
                  {
                    fontSize: 17,
                    ...pad(0),
                  }
                ),
              ]),
              col("oc-order-col", 50, [
                textBlock(
                  "oc-order-num",
                  doc(p("Order ", tag("order_number"))),
                  {
                    align: "right",
                    color: "#57534e",
                    fontSize: 13,
                    ...pad(2, 0, 0),
                  }
                ),
              ]),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 16),
              phone: { ...pad(22, 20, 12) },
              stackOnPhone: false,
            }
          ),
          singleColRow(
            "oc-body-row",
            "oc-body-col",
            [
              dividerBlock("oc-top-rule", {
                color: "#1c1917",
                ...pad(0, 0, 24),
                thickness: 2,
              }),
              headingBlock(
                "oc-title",
                1,
                headingDoc(p("Thank you for your order, ", tag("first_name"))),
                {
                  ...pad(0, 0, 10),
                  phone: { fontSize: 24 },
                }
              ),
              textBlock(
                "oc-intro",
                doc(
                  p(
                    "We received order ",
                    tag("order_number", [{ type: "bold" }]),
                    " on ",
                    tag("order_date"),
                    " and are preparing it for dispatch. We will send tracking details as soon as it leaves our studio."
                  )
                ),
                {
                  color: "#44403c",
                  ...pad(0, 0, 22),
                }
              ),
              tableBlock(
                "oc-table",
                [
                  [cell("Item"), cell("Price", "right")],
                  [
                    cell("Pour-Over Carafe (Sand) × 1"),
                    cell("$68.00", "right"),
                  ],
                  [
                    cell("Heavyweight Linen Work Apron × 1"),
                    cell("$58.00", "right"),
                  ],
                  [cell("Shipping"), cell("$8.00", "right")],
                  [cell("Total"), cell("{{order_total}}", "right")],
                ],
                {
                  borderColor: "#e7e5e4",
                  cellPadding: 10,
                  color: "#1c1917",
                  fontSize: 14,
                  headerBackgroundColor: "#f5f3ef",
                  headerRow: true,
                  headerTextColor: "#1c1917",
                  ...pad(0, 0, 24),
                  phone: { fontSize: 13 },
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 32, 8),
              phone: { ...pad(0, 20, 8) },
            }
          ),
          row(
            "oc-meta-row",
            [
              col(
                "oc-ship-col",
                50,
                [
                  textBlock("oc-ship-label", doc(p(bold("Shipping address"))), {
                    fontSize: 13,
                    ...pad(0, 0, 6),
                  }),
                  textBlock("oc-ship-val", doc(p(tag("shipping_address"))), {
                    color: "#44403c",
                    fontSize: 14,
                    ...pad(0),
                  }),
                ],
                {
                  paddingRight: 12,
                  phone: { paddingBottom: 18, paddingRight: 0 },
                }
              ),
              col(
                "oc-pay-col",
                50,
                [
                  textBlock("oc-pay-label", doc(p(bold("Payment method"))), {
                    fontSize: 13,
                    ...pad(0, 0, 6),
                  }),
                  textBlock("oc-pay-val", doc(p(tag("payment_method"))), {
                    color: "#44403c",
                    fontSize: 14,
                    ...pad(0),
                  }),
                ],
                {
                  paddingLeft: 12,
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
            "oc-cta-row",
            "oc-cta-col",
            [
              buttonBlock("oc-cta", "View order status", "{{order_url}}", {
                align: "left",
                ...pad(0),
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0, 32, 32),
              phone: { ...pad(0, 20, 28) },
            }
          ),
          singleColRow(
            "oc-footer-row",
            "oc-footer-col",
            [
              textBlock(
                "oc-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    "Questions about your order? Contact ",
                    tagLink("support_email", "mailto:{{support_email}}")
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
              ...pad(22, 32, 26),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Logistics shipping notification with crisp monospace tracking code and parcel summary. */
export const shippingUpdate: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "billing",
      description: "Dispatch notice with tracking number and delivery estimate",
      exportName: "shippingUpdate",
      id: "shipping-update",
      name: "Shipment dispatched",
      stream: "transactional",
      subject: "Order {{order_number}} has shipped",
      tier: "designed",
      tone: "tabular",
      useCase:
        "Notify buyers when their package ships with carrier, tracking code, and estimated arrival.",
      verticals: ["ecommerce"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Order {{order_number}} is on the way via {{carrier_name}}. Estimated delivery: {{delivery_eta}}.",
          style: {
            buttonBackgroundColor: "#0f5132",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            linkColor: "#0f5132",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 560,
        },
        [
          singleColRow(
            "su-body-row",
            "su-body-col",
            [
              textBlock(
                "su-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 20),
                }
              ),
              headingBlock(
                "su-title",
                1,
                headingDoc(p("Your order is on the way")),
                {
                  ...pad(0, 0, 10),
                  phone: { fontSize: 22 },
                }
              ),
              textBlock(
                "su-copy",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    ", order ",
                    tag("order_number", [{ type: "bold" }]),
                    " has been handed to ",
                    tag("carrier_name"),
                    ". Estimated arrival is ",
                    tag("delivery_eta", [{ type: "bold" }]),
                    "."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              textBlock(
                "su-tracking",
                doc(p(tag("tracking_number", [{ type: "bold" }]))),
                {
                  align: "center",
                  borderColor: "#d4d4d8",
                  borderRadius: 4,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#fafafa",
                  color: "#18181b",
                  fontSize: 17,
                  ...pad(14, 16),
                }
              ),
              buttonBlock("su-cta", "Track package", "{{tracking_url}}", {
                align: "left",
                ...pad(20, 0, 24),
              }),
              tableBlock(
                "su-meta-table",
                [
                  [cell("Carrier"), cell("{{carrier_name}}", "right")],
                  [
                    cell("Estimated delivery"),
                    cell("{{delivery_eta}}", "right"),
                  ],
                  [cell("Shipping to"), cell("{{shipping_address}}", "right")],
                ],
                {
                  borderColor: "#e4e4e7",
                  cellPadding: 10,
                  color: "#18181b",
                  fontSize: 14,
                  headerRow: false,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(32, 32, 32),
              phone: { ...pad(24, 20, 24) },
            }
          ),
          singleColRow(
            "su-footer-row",
            "su-footer-col",
            [
              textBlock(
                "su-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    "Delivery issue? Contact ",
                    tagLink("support_email", "mailto:{{support_email}}")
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
              backgroundColor: "#f4f4f5",
              ...pad(20, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );
