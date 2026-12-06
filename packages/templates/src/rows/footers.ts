import {
  br,
  defineSavedRow,
  dividerBlock,
  doc,
  linkText,
  p,
  singleColRow,
  socialBlock,
  tag,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Centered Social Block row for light email layouts. */
export const socialBar: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "footer", name: "Social links bar" }, () =>
    singleColRow(
      "sr-social-row",
      "sr-social-col",
      [
        socialBlock(
          "sr-social-links",
          [
            { network: "website", url: "{{website_url}}" },
            {
              network: "linkedin",
              url: "https://linkedin.com/company/northstar",
            },
            { network: "x", url: "https://x.com/northstar" },
            { network: "youtube", url: "https://youtube.com/@northstar" },
          ],
          {
            align: "center",
            iconSize: 32,
            iconStyle: "color",
            paddingBottom: 8,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 8,
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 16,
        paddingLeft: 24,
        paddingRight: 24,
        paddingTop: 16,
      }
    )
  );

/** Clean light footer with company address, preferences, and unsubscribe link. */
export const footerLight: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "footer", name: "Light footer" }, () =>
    singleColRow(
      "sr-footer-light-row",
      "sr-footer-light-col",
      [
        dividerBlock("sr-footer-light-rule", {
          color: "#d4d4d8",
          paddingBottom: 18,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
          thickness: 1,
        }),
        textBlock(
          "sr-footer-light-text",
          doc(
            p(
              tag("company_name"),
              " · ",
              tag("company_address"),
              br(),
              linkText("Manage email preferences", "{{preferences_url}}"),
              " · ",
              linkText("Unsubscribe", "{{unsubscribe_url}}")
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
        paddingBottom: 28,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 20,
        phone: { paddingLeft: 20, paddingRight: 20 },
      }
    )
  );

/** High-contrast dark footer with white social icons, address, and unsubscribe link. */
export const footerDark: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "footer", name: "Dark footer" }, () =>
    singleColRow(
      "sr-footer-dark-row",
      "sr-footer-dark-col",
      [
        socialBlock(
          "sr-footer-dark-social",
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
            iconStyle: "white",
            paddingBottom: 16,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
        dividerBlock("sr-footer-dark-rule", {
          color: "#3f3f46",
          paddingBottom: 16,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
          thickness: 1,
        }),
        textBlock(
          "sr-footer-dark-text",
          doc(
            p(
              tag("company_name"),
              " · ",
              tag("company_address"),
              br(),
              linkText("Manage email preferences", "{{preferences_url}}"),
              " · ",
              linkText("Unsubscribe", "{{unsubscribe_url}}")
            )
          ),
          {
            align: "center",
            color: "#d4d4d8",
            fontSize: 13,
            paddingBottom: 0,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
      ],
      {
        backgroundColor: "#18181b",
        paddingBottom: 32,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 28,
        phone: { paddingLeft: 20, paddingRight: 20 },
      }
    )
  );
