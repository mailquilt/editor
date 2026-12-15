import {
  br,
  defineSavedRow,
  dividerBlock,
  doc,
  linkText,
  p,
  pad,
  padX,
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
            ...pad(8, 0),
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        ...pad(16, 24),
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
          ...pad(0, 0, 18),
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
            ...pad(0),
          }
        ),
      ],
      {
        backgroundColor: "#f4f4f5",
        ...pad(20, 28, 28),
        phone: { ...padX(20) },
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
            ...pad(0, 0, 16),
          }
        ),
        dividerBlock("sr-footer-dark-rule", {
          color: "#3f3f46",
          ...pad(0, 0, 16),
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
            ...pad(0),
          }
        ),
      ],
      {
        backgroundColor: "#18181b",
        ...pad(28, 28, 32),
        phone: { ...padX(20) },
      }
    )
  );
