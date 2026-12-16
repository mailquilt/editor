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
  tagLink,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Compliant marketing and editorial footer with parameterized social links and unsubscribe. */
export const footerMarketing: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "footers",
      description:
        "Marketing footer with social icons, physical address, preferences, and unsubscribe link.",
      exportName: "footerMarketing",
      id: "footer-marketing",
      inheritsEmailStyle: true,
      name: "Marketing footer",
    },
    () =>
      singleColRow(
        "sr-fm-row",
        "sr-fm-col",
        [
          socialBlock(
            "sr-fm-social",
            [
              { network: "website", url: "{{website_url}}" },
              { network: "linkedin", url: "{{social_linkedin_url}}" },
              { network: "x", url: "{{social_x_url}}" },
            ],
            {
              align: "center",
              iconSize: 32,
              iconStyle: "color",
              ...pad(0, 0, 12),
            }
          ),
          textBlock(
            "sr-fm-text",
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
          ...pad(22, 32, 28),
          phone: { ...padX(20) },
        }
      )
  );

/** Clean transactional footer with company address and support contact (no marketing unsubscribe). */
export const footerTransactional: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "footers",
      description:
        "Transactional footer with business address and support contact, omitting marketing opt-out.",
      exportName: "footerTransactional",
      id: "footer-transactional",
      inheritsEmailStyle: true,
      name: "Transactional footer",
    },
    () =>
      singleColRow(
        "sr-ft-row",
        "sr-ft-col",
        [
          dividerBlock("sr-ft-rule", {
            color: "#e4e4e7",
            ...pad(0, 0, 16),
            thickness: 1,
          }),
          textBlock(
            "sr-ft-text",
            doc(
              p(
                tag("company_name"),
                " — ",
                tag("company_address"),
                br(),
                "Questions? Contact ",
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
          ...pad(16, 32, 24),
          phone: { ...padX(20) },
        }
      )
  );

/** Personal sender sign-off for plain letters, check-ins, and onboarding notes. */
export const personalSignOff: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "footers",
      description: "Conversational closing line with sender name and role.",
      exportName: "personalSignOff",
      id: "personal-sign-off",
      inheritsEmailStyle: true,
      name: "Personal sign-off",
    },
    () =>
      singleColRow(
        "sr-ps-row",
        "sr-ps-col",
        [
          textBlock(
            "sr-ps-note",
            doc(p("Reply directly to this email if you have any questions.")),
            {
              fontSize: 15,
              ...pad(0, 0, 14),
            }
          ),
          textBlock(
            "sr-ps-text",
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
              fontSize: 15,
              ...pad(0),
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(12, 32, 24),
          phone: { ...pad(10, 20, 20) },
        }
      )
  );
