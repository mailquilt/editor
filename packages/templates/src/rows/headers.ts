import {
  col,
  defineSavedRow,
  dividerBlock,
  doc,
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
import type { TemplateSavedRow } from "../types.js";

/** Brand wordmark header with a subtle bottom hairline rule. */
export const headerWordmark: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "headers",
      description: "Single-row brand wordmark with a crisp bottom divider.",
      exportName: "headerWordmark",
      id: "header-wordmark",
      inheritsEmailStyle: true,
      name: "Brand wordmark",
    },
    () =>
      singleColRow(
        "sr-hw-row",
        "sr-hw-col",
        [
          textBlock(
            "sr-hw-brand",
            doc(p(tag("company_name", [{ type: "bold" }]))),
            {
              fontSize: 17,
              ...pad(0, 0, 14),
            }
          ),
          dividerBlock("sr-hw-rule", {
            color: "#e4e4e7",
            ...pad(0),
            thickness: 1,
          }),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(24, 32, 8),
          phone: { ...pad(20, 20, 8) },
        }
      )
  );

/** Two-column header pairing a linked brand wordmark with a right-aligned Menu Block. */
export const headerNavigation: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "headers",
      description:
        "Brand wordmark paired with three right-aligned navigation links.",
      exportName: "headerNavigation",
      id: "header-navigation",
      inheritsEmailStyle: true,
      name: "Header with navigation",
    },
    () =>
      row(
        "sr-hn-row",
        [
          col(
            "sr-hn-brand-col",
            33,
            [
              textBlock(
                "sr-hn-brand",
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
            "sr-hn-menu-col",
            67,
            [
              menuBlock(
                "sr-hn-menu",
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
          ...pad(22, 32, 16),
          phone: { ...pad(18, 20, 14) },
        }
      )
  );

/** Compact dark top announcement strip for notices, deadlines, or status banners. */
export const headerAnnouncement: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "headers",
      description: "Compact high-contrast top announcement strip with link.",
      exportName: "headerAnnouncement",
      id: "header-announcement",
      inheritsEmailStyle: false,
      name: "Announcement strip",
    },
    () =>
      singleColRow(
        "sr-ha-row",
        "sr-ha-col",
        [
          textBlock(
            "sr-ha-text",
            doc(
              p(
                "Spring archive closes ",
                linkText("on {{offer_expires}}", "{{cta_url}}"),
                " — free ground shipping on orders over $75."
              )
            ),
            {
              align: "center",
              color: "#f4f4f5",
              fontSize: 13,
              ...pad(10, 16),
            }
          ),
        ],
        {
          backgroundColor: "#18181b",
          ...pad(0),
          phone: { ...padX(12) },
        }
      )
  );
