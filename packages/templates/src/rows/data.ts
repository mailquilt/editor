import {
  bold,
  cell,
  col,
  defineSavedRow,
  doc,
  p,
  pad,
  row,
  singleColRow,
  tableBlock,
  tag,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Semantic line-items Table Block for invoices, order confirmations, and carts. */
export const lineItemsTable: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "data",
      description:
        "Itemized Table Block with header row and right-aligned prices.",
      exportName: "lineItemsTable",
      id: "line-items-table",
      inheritsEmailStyle: true,
      name: "Line-items table",
    },
    () =>
      singleColRow(
        "sr-li-row",
        "sr-li-col",
        [
          tableBlock(
            "sr-li-table",
            [
              [cell("Description"), cell("Amount", "right")],
              [
                cell("{{plan_name}} plan ({{billing_period}})"),
                cell("{{amount_paid}}", "right"),
              ],
              [cell("Total"), cell("{{amount_paid}}", "right")],
            ],
            {
              borderColor: "#e4e4e7",
              cellPadding: 10,
              fontSize: 14,
              headerBackgroundColor: "#f4f4f5",
              headerRow: true,
              ...pad(0),
              phone: { fontSize: 13 },
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(20, 32),
          phone: { ...pad(16, 20) },
        }
      )
  );

/** Compact two-column key-value Table Block for receipts, shipments, and security alerts. */
export const metadataTable: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "data",
      description:
        "Key-value summary table for order, billing, or security details.",
      exportName: "metadataTable",
      id: "metadata-table",
      inheritsEmailStyle: true,
      name: "Key-value details table",
    },
    () =>
      singleColRow(
        "sr-mt-row",
        "sr-mt-col",
        [
          tableBlock(
            "sr-mt-table",
            [
              [cell("Invoice number"), cell("{{invoice_number}}", "right")],
              [cell("Date paid"), cell("{{invoice_date}}", "right")],
              [cell("Payment method"), cell("{{payment_method}}", "right")],
            ],
            {
              borderColor: "#e4e4e7",
              cellPadding: 10,
              fontSize: 14,
              headerRow: false,
              striped: true,
              ...pad(0),
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(20, 32),
          phone: { ...pad(16, 20) },
        }
      )
  );

/** Centered bordered box for one-time verification codes, tracking IDs, or promo codes. */
export const codeBox: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "data",
      description:
        "High-legibility bordered box for verification or discount codes.",
      exportName: "codeBox",
      id: "code-box",
      inheritsEmailStyle: false,
      name: "Verification / promo code box",
    },
    () =>
      singleColRow(
        "sr-cb-row",
        "sr-cb-col",
        [
          textBlock("sr-cb-code", doc(p(tag("otp_code", [{ type: "bold" }]))), {
            align: "center",
            borderColor: "#d4d4d8",
            borderRadius: 6,
            borderStyle: "solid",
            borderWidth: 1,
            boxBackgroundColor: "#fafafa",
            color: "#18181b",
            fontSize: 28,
            ...pad(16, 20),
          }),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(16, 32),
          phone: { ...pad(14, 20) },
        }
      )
  );

/** Three-column KPI and stats strip on a soft neutral surface. */
export const metricsStrip: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "data",
      description:
        "Three-column metrics row for activity summaries and highlights.",
      exportName: "metricsStrip",
      id: "metrics-strip",
      inheritsEmailStyle: true,
      name: "Key metrics strip",
    },
    () =>
      row(
        "sr-ms-row",
        [
          col("sr-ms-1", 33.33, [
            textBlock("sr-ms-v1", doc(p(bold("42"))), {
              align: "center",
              fontSize: 26,
              ...pad(8, 8, 2),
            }),
            textBlock("sr-ms-l1", doc(p("Milestones shipped")), {
              align: "center",
              color: "#52525b",
              fontSize: 13,
              ...pad(0, 8, 8),
            }),
          ]),
          col("sr-ms-2", 33.33, [
            textBlock("sr-ms-v2", doc(p(bold("94%"))), {
              align: "center",
              fontSize: 26,
              ...pad(8, 8, 2),
            }),
            textBlock("sr-ms-l2", doc(p("On-time delivery")), {
              align: "center",
              color: "#52525b",
              fontSize: 13,
              ...pad(0, 8, 8),
            }),
          ]),
          col("sr-ms-3", 33.34, [
            textBlock("sr-ms-v3", doc(p(bold("11.4 hrs"))), {
              align: "center",
              fontSize: 26,
              ...pad(8, 8, 2),
            }),
            textBlock("sr-ms-l3", doc(p("Median cycle time")), {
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
      )
  );
