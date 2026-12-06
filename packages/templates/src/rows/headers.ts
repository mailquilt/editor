import {
  col,
  defineSavedRow,
  dividerBlock,
  doc,
  menuBlock,
  p,
  row,
  singleColRow,
  tagLink,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Simple brand wordmark header with a subtle bottom rule. */
export const headerMinimal: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "header", name: "Minimal header" }, () =>
    singleColRow(
      "sr-header-min-row",
      "sr-header-min-col",
      [
        textBlock(
          "sr-header-min-brand",
          doc(
            p(tagLink("company_name", "{{website_url}}", [{ type: "bold" }]))
          ),
          {
            color: "#0f172a",
            fontSize: 18,
            paddingBottom: 14,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 4,
          }
        ),
        dividerBlock("sr-header-min-rule", {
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
        phone: { paddingLeft: 20, paddingRight: 20, paddingTop: 20 },
      }
    )
  );

/** Two-column header pairing a linked brand wordmark with a Menu Block. */
export const headerWithNav: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "header", name: "Header with navigation" }, () =>
    row(
      "sr-header-nav-row",
      [
        col(
          "sr-header-nav-brand-col",
          33,
          [
            textBlock(
              "sr-header-nav-brand",
              doc(
                p(
                  tagLink("company_name", "{{website_url}}", [{ type: "bold" }])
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
          "sr-header-nav-menu-col",
          67,
          [
            menuBlock(
              "sr-header-nav-menu",
              [
                { label: "Product", url: "{{website_url}}" },
                { label: "Updates", url: "{{changelog_url}}" },
                { label: "Help center", url: "{{help_url}}" },
              ],
              {
                align: "right",
                color: "#334155",
                fontSize: 14,
                gap: 20,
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
        paddingBottom: 16,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 20,
        phone: { paddingLeft: 20, paddingRight: 20 },
      }
    )
  );
