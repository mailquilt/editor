import {
  buttonBlock,
  defineSavedRow,
  doc,
  headingBlock,
  headingDoc,
  p,
  pad,
  padX,
  singleColRow,
  tag,
  textBlock,
  ul,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Framed light action card whose button inherits Email style defaults. */
export const ctaCard: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "conversion",
      description:
        "Framed callout card with headline, copy, and primary button.",
      exportName: "ctaCard",
      id: "cta-card",
      inheritsEmailStyle: true,
      name: "Action card",
    },
    () =>
      singleColRow(
        "sr-cc-row",
        "sr-cc-col",
        [
          headingBlock(
            "sr-cc-title",
            2,
            headingDoc(p("Ready to share this with your team?")),
            {
              ...pad(0, 0, 8),
            }
          ),
          textBlock(
            "sr-cc-body",
            doc(
              p(
                "Invite collaborators into your workspace and pick up right where you left off."
              )
            ),
            {
              fontSize: 15,
              ...pad(0, 0, 18),
            }
          ),
          buttonBlock("sr-cc-btn", "Open your workspace", "{{app_url}}", {
            align: "left",
            ...pad(0),
          }),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(24, 32),
          phone: { ...pad(20, 20) },
        },
        {
          backgroundColor: "#fafafa",
          borderColor: "#d4d4d8",
          borderStyle: "solid",
          borderWidth: 1,
          ...pad(24),
          phone: { ...pad(20) },
        }
      )
  );

/** High-contrast dark ink CTA band with inverted white button. */
export const ctaBandDark: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "conversion",
      description:
        "High-contrast dark band with centered headline and inverted button.",
      exportName: "ctaBandDark",
      id: "cta-band-dark",
      inheritsEmailStyle: false,
      name: "Dark CTA band",
    },
    () =>
      singleColRow(
        "sr-cd-row",
        "sr-cd-col",
        [
          headingBlock(
            "sr-cd-title",
            2,
            headingDoc(p("See the full release in action")),
            {
              align: "center",
              color: "#ffffff",
              fontSize: 24,
              ...pad(0, 0, 10),
              phone: { fontSize: 22 },
            }
          ),
          textBlock(
            "sr-cd-body",
            doc(
              p(
                "Every update is live in your account today with zero migration required."
              )
            ),
            {
              align: "center",
              color: "#d4d4d8",
              fontSize: 15,
              ...pad(0, 12, 22),
              phone: { ...padX(0) },
            }
          ),
          buttonBlock("sr-cd-btn", "Explore the release", "{{cta_url}}", {
            align: "center",
            backgroundColor: "#ffffff",
            borderRadius: 6,
            color: "#111113",
            ...pad(0),
          }),
        ],
        {
          backgroundColor: "#111113",
          ...pad(36, 32),
          phone: { ...pad(28, 20) },
        }
      )
  );

/** Focused plan or pricing highlight card inheriting Email style button colors. */
export const planCard: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "conversion",
      description:
        "Plan highlight card with price, included items, and upgrade CTA.",
      exportName: "planCard",
      id: "plan-card",
      inheritsEmailStyle: true,
      name: "Plan highlight card",
    },
    () =>
      singleColRow(
        "sr-pc-row",
        "sr-pc-col",
        [
          textBlock(
            "sr-pc-plan",
            doc(p(tag("plan_name", [{ type: "bold" }]))),
            {
              color: "#52525b",
              fontSize: 13,
              ...pad(0, 0, 4),
            }
          ),
          headingBlock("sr-pc-price", 2, headingDoc(p("$48 per month")), {
            fontSize: 28,
            ...pad(0, 0, 10),
          }),
          textBlock(
            "sr-pc-desc",
            doc(p("Built for product and operations teams shipping together.")),
            {
              fontSize: 15,
              ...pad(0, 0, 10),
            }
          ),
          textBlock(
            "sr-pc-features",
            doc(
              ul(
                p("Unlimited shared workspaces and archives"),
                p("Audit-log exports and granular member roles"),
                p("Priority support from our engineering team")
              )
            ),
            {
              fontSize: 15,
              ...pad(0, 0, 18),
            }
          ),
          buttonBlock(
            "sr-pc-cta",
            "Upgrade to {{plan_name}}",
            "{{upgrade_url}}",
            {
              align: "left",
              ...pad(0),
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(24, 32),
          phone: { ...pad(20, 20) },
        },
        {
          backgroundColor: "#fafafa",
          borderColor: "#d4d4d8",
          borderStyle: "solid",
          borderWidth: 1,
          ...pad(24),
          phone: { ...pad(20) },
        }
      )
  );
