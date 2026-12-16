import {
  br,
  buttonBlock,
  cell,
  defineStarterEmail,
  dividerBlock,
  doc,
  emailDoc,
  FONT_SANS,
  headingBlock,
  headingDoc,
  linkText,
  p,
  pad,
  padX,
  singleColRow,
  tableBlock,
  tag,
  tagLink,
  textBlock,
} from "../builders.js";
import type { TemplateStarterEmail } from "../types.js";

/** Transactional email address confirmation with expiry notice and zero clutter. */
export const verifyEmail: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "auth",
      description: "Focused email confirmation with expiry notice",
      exportName: "verifyEmail",
      id: "verify-email",
      name: "Verify email",
      stream: "transactional",
      subject: "Confirm your email address for {{company_name}}",
      tier: "designed",
      tone: "minimal",
      useCase:
        "Verify a new user's email address on signup with one clear action and expiry window.",
      verticals: ["general", "saas", "ecommerce", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f3f4f6",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Confirm your email address within {{expiry_minutes}} minutes to finish setting up your account.",
          style: {
            buttonBackgroundColor: "#111827",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 24,
            linkColor: "#111827",
            textColor: "#111827",
            textFontSize: 15,
          },
          width: 520,
        },
        [
          singleColRow(
            "ve-accent-row",
            "ve-accent-col",
            [
              dividerBlock("ve-top-bar", {
                color: "#111827",
                ...pad(0),
                thickness: 3,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0),
            }
          ),
          singleColRow(
            "ve-body-row",
            "ve-body-col",
            [
              textBlock(
                "ve-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 24),
                }
              ),
              headingBlock(
                "ve-title",
                1,
                headingDoc(p("Confirm your email address")),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 22 },
                }
              ),
              textBlock(
                "ve-copy",
                doc(
                  p(
                    "Hi ",
                    tag("first_name"),
                    ", confirm that ",
                    tag("user_email", [{ type: "bold" }]),
                    " belongs to you to activate your ",
                    tag("company_name"),
                    " account."
                  )
                ),
                {
                  color: "#374151",
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock("ve-cta", "Confirm email address", "{{verify_url}}", {
                align: "left",
                ...pad(0, 0, 24),
              }),
              textBlock(
                "ve-expiry",
                doc(
                  p(
                    "This confirmation link expires in ",
                    tag("expiry_minutes", [{ type: "bold" }]),
                    " minutes. If you did not create an account, you can safely ignore this message."
                  )
                ),
                {
                  color: "#4b5563",
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(28, 32, 32),
              phone: { ...pad(24, 20, 28) },
            }
          ),
          singleColRow(
            "ve-footer-row",
            "ve-footer-col",
            [
              textBlock(
                "ve-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    "Need help? Contact ",
                    tagLink("support_email", "mailto:{{support_email}}")
                  )
                ),
                {
                  color: "#4b5563",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f3f4f6",
              ...pad(20, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Compact transactional verification code email with large monospace code block. */
export const oneTimeCode: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "auth",
      description: "Compact utility card with high-legibility one-time code",
      exportName: "oneTimeCode",
      id: "one-time-code",
      name: "Verification code",
      stream: "transactional",
      subject: "{{otp_code}} is your {{company_name}} verification code",
      tier: "designed",
      tone: "minimal",
      useCase:
        "Deliver a 6-digit login or MFA verification code that is effortless to read and copy on phones.",
      verticals: ["general", "saas", "ecommerce", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Enter code {{otp_code}} within {{expiry_minutes}} minutes to finish signing in.",
          style: {
            buttonBackgroundColor: "#18181b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 22,
            linkColor: "#18181b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 480,
        },
        [
          singleColRow(
            "otp-body-row",
            "otp-body-col",
            [
              textBlock(
                "otp-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 15,
                  ...pad(0, 0, 20),
                }
              ),
              headingBlock("otp-title", 1, headingDoc(p("Your sign-in code")), {
                ...pad(0, 0, 10),
              }),
              textBlock(
                "otp-intro",
                doc(
                  p(
                    "Enter this code to sign in to ",
                    tag("company_name"),
                    " as ",
                    tag("user_email"),
                    ":"
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              textBlock(
                "otp-code",
                doc(p(tag("otp_code", [{ type: "bold" }]))),
                {
                  align: "center",
                  borderColor: "#d4d4d8",
                  borderRadius: 6,
                  borderStyle: "solid",
                  borderWidth: 1,
                  boxBackgroundColor: "#fafafa",
                  color: "#18181b",
                  fontSize: 30,
                  ...pad(18, 16),
                }
              ),
              textBlock(
                "otp-note-1",
                doc(
                  p(
                    "This code expires in ",
                    tag("expiry_minutes", [{ type: "bold" }]),
                    " minutes and can only be used once."
                  )
                ),
                {
                  color: "#52525b",
                  fontSize: 14,
                  ...pad(20, 0, 8),
                }
              ),
              textBlock(
                "otp-note-2",
                doc(
                  p(
                    "If you did not try to sign in, no action is needed and your account remains secure."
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
              ...pad(32, 32, 28),
              phone: { ...pad(24, 20, 24) },
            }
          ),
          singleColRow(
            "otp-footer-row",
            "otp-footer-col",
            [
              textBlock(
                "otp-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    "Questions? Write to ",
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
              ...pad(18, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** High-clarity password reset email without marketing clutter or unsubscribe links. */
export const passwordReset: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "auth",
      description: "Direct password reset link with expiry and safety guidance",
      exportName: "passwordReset",
      id: "password-reset",
      name: "Password reset",
      stream: "transactional",
      subject: "Reset your {{company_name}} password",
      tier: "designed",
      tone: "minimal",
      useCase:
        "Send a one-time password recovery link with clear expiration timing and safety instructions.",
      verticals: ["general", "saas", "ecommerce", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f5f5f4",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Use this one-time link within {{expiry_minutes}} minutes to choose a new password.",
          style: {
            buttonBackgroundColor: "#1c1917",
            buttonBorderRadius: 4,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 25,
            linkColor: "#1c1917",
            textColor: "#1c1917",
            textFontSize: 15,
          },
          width: 520,
        },
        [
          singleColRow(
            "pr-body-row",
            "pr-body-col",
            [
              textBlock(
                "pr-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 22),
                }
              ),
              headingBlock(
                "pr-title",
                1,
                headingDoc(p("Reset your password")),
                {
                  ...pad(0, 0, 12),
                  phone: { fontSize: 22 },
                }
              ),
              textBlock(
                "pr-copy",
                doc(
                  p(
                    "We received a request to reset the password for ",
                    tag("user_email", [{ type: "bold" }]),
                    ". Choose a new password using the button below."
                  )
                ),
                {
                  color: "#44403c",
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock("pr-cta", "Choose a new password", "{{reset_url}}", {
                align: "left",
                ...pad(0, 0, 24),
              }),
              dividerBlock("pr-rule", {
                color: "#e7e5e4",
                ...pad(0, 0, 18),
                thickness: 1,
              }),
              textBlock(
                "pr-safety-1",
                doc(
                  p(
                    "This link expires in ",
                    tag("expiry_minutes", [{ type: "bold" }]),
                    " minutes and works once. If you did not ask to reset your password, ignore this email and your current password will stay active."
                  )
                ),
                {
                  color: "#57534e",
                  fontSize: 14,
                  ...pad(0, 0, 10),
                }
              ),
              textBlock(
                "pr-safety-2",
                doc(
                  p(
                    "For security help, contact ",
                    tagLink("support_email", "mailto:{{support_email}}"),
                    "."
                  )
                ),
                {
                  color: "#57534e",
                  fontSize: 14,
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
            "pr-footer-row",
            "pr-footer-col",
            [
              textBlock(
                "pr-footer",
                doc(p(tag("company_name"), " — ", tag("company_address"))),
                {
                  color: "#57534e",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f5f5f4",
              ...pad(18, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Workspace or team collaboration invitation with structured role metadata table. */
export const teamInvite: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "auth",
      description: "Workspace invitation with inviter, team, and role details",
      exportName: "teamInvite",
      id: "team-invite",
      name: "Team invitation",
      stream: "transactional",
      subject: "{{inviter_name}} invited you to {{workspace_name}}",
      tier: "designed",
      tone: "tabular",
      useCase:
        "Invite a colleague or collaborator into a shared workspace with clear role and sender context.",
      verticals: ["saas", "b2b"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "{{inviter_name}} added you to {{workspace_name}} as {{member_role}}.",
          style: {
            buttonBackgroundColor: "#1e40af",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 26,
            linkColor: "#1e40af",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 540,
        },
        [
          singleColRow(
            "ti-body-row",
            "ti-body-col",
            [
              textBlock(
                "ti-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 16,
                  ...pad(0, 0, 22),
                }
              ),
              headingBlock(
                "ti-title",
                1,
                headingDoc(p("Join ", tag("workspace_name"))),
                {
                  ...pad(0, 0, 10),
                  phone: { fontSize: 23 },
                }
              ),
              textBlock(
                "ti-copy",
                doc(
                  p(
                    tag("inviter_name", [{ type: "bold" }]),
                    " invited you to collaborate in the ",
                    tag("workspace_name", [{ type: "bold" }]),
                    " workspace on ",
                    tag("company_name"),
                    "."
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              tableBlock(
                "ti-meta-table",
                [
                  [cell("Workspace"), cell("{{workspace_name}}", "right")],
                  [cell("Invited by"), cell("{{inviter_name}}", "right")],
                  [cell("Role"), cell("{{member_role}}", "right")],
                ],
                {
                  borderColor: "#e4e4e7",
                  cellPadding: 10,
                  color: "#18181b",
                  fontSize: 14,
                  headerRow: false,
                  ...pad(0, 0, 24),
                }
              ),
              buttonBlock("ti-cta", "Accept invitation", "{{invite_url}}", {
                align: "left",
                ...pad(0, 0, 20),
              }),
              textBlock(
                "ti-note",
                doc(
                  p(
                    "If you were not expecting an invitation from ",
                    tag("inviter_name"),
                    ", you can disregard this email or ",
                    linkText("contact support", "mailto:{{support_email}}"),
                    "."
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
              backgroundColor: "#ffffff",
              ...pad(32, 32, 30),
              phone: { ...pad(24, 20, 24) },
            }
          ),
          singleColRow(
            "ti-footer-row",
            "ti-footer-col",
            [
              textBlock(
                "ti-footer",
                doc(p(tag("company_name"), " — ", tag("company_address"))),
                {
                  color: "#52525b",
                  fontSize: 13,
                  ...pad(0),
                }
              ),
            ],
            {
              backgroundColor: "#f4f4f5",
              ...pad(18, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );

/** Account security notification with structured device, location, IP, and timestamp table. */
export const securityAlert: TemplateStarterEmail =
  /* #__PURE__ */
  defineStarterEmail(
    {
      category: "auth",
      description: "New sign-in alert with device, location, and IP table",
      exportName: "securityAlert",
      id: "security-alert",
      name: "New sign-in alert",
      stream: "transactional",
      subject: "New sign-in to your {{company_name}} account",
      tier: "designed",
      tone: "tabular",
      useCase:
        "Alert a user immediately when a new device or location accesses their account.",
      verticals: ["general", "saas", "b2b", "ecommerce"],
    },
    () =>
      emailDoc(
        {
          backgroundColor: "#f4f4f5",
          fontFamily: FONT_SANS,
          language: "en",
          preheader:
            "Sign-in detected from {{login_device}} in {{login_location}}.",
          style: {
            buttonBackgroundColor: "#991b1b",
            buttonBorderRadius: 6,
            emailBackgroundColor: "#ffffff",
            heading1FontSize: 24,
            linkColor: "#991b1b",
            textColor: "#18181b",
            textFontSize: 15,
          },
          width: 540,
        },
        [
          singleColRow(
            "sa-accent-row",
            "sa-accent-col",
            [
              dividerBlock("sa-top-bar", {
                color: "#991b1b",
                ...pad(0),
                thickness: 3,
              }),
            ],
            {
              backgroundColor: "#ffffff",
              ...pad(0),
            }
          ),
          singleColRow(
            "sa-body-row",
            "sa-body-col",
            [
              textBlock(
                "sa-brand",
                doc(p(tag("company_name", [{ type: "bold" }]))),
                {
                  fontSize: 15,
                  ...pad(0, 0, 20),
                }
              ),
              headingBlock(
                "sa-title",
                1,
                headingDoc(p("New sign-in detected")),
                {
                  ...pad(0, 0, 10),
                  phone: { fontSize: 22 },
                }
              ),
              textBlock(
                "sa-intro",
                doc(
                  p(
                    "Your ",
                    tag("company_name"),
                    " account (",
                    tag("user_email"),
                    ") was just signed in from a device we did not recognize:"
                  )
                ),
                {
                  color: "#3f3f46",
                  ...pad(0, 0, 20),
                }
              ),
              tableBlock(
                "sa-details-table",
                [
                  [cell("Time"), cell("{{login_time}}", "right")],
                  [cell("Device"), cell("{{login_device}}", "right")],
                  [cell("Location"), cell("{{login_location}}", "right")],
                  [cell("IP address"), cell("{{login_ip}}", "right")],
                ],
                {
                  borderColor: "#e4e4e7",
                  cellPadding: 10,
                  color: "#18181b",
                  fontSize: 14,
                  headerRow: false,
                  striped: true,
                  ...pad(0, 0, 22),
                }
              ),
              buttonBlock(
                "sa-cta",
                "Review account security",
                "{{security_url}}",
                {
                  align: "left",
                  ...pad(0, 0, 20),
                }
              ),
              textBlock(
                "sa-note",
                doc(
                  p(
                    "If this sign-in was you, you do not need to do anything. If you do not recognize this activity, review your active sessions and change your password right away."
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
              ...pad(28, 32, 32),
              phone: { ...pad(24, 20, 24) },
            }
          ),
          singleColRow(
            "sa-footer-row",
            "sa-footer-col",
            [
              textBlock(
                "sa-footer",
                doc(
                  p(
                    tag("company_name"),
                    " — ",
                    tag("company_address"),
                    br(),
                    "Security team: ",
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
              ...pad(18, 32, 24),
              phone: { ...padX(20) },
            }
          ),
        ]
      )
  );
