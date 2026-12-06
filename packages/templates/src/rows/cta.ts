import {
  buttonBlock,
  defineSavedRow,
  doc,
  headingBlock,
  headingDoc,
  p,
  singleColRow,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** High-contrast dark slate CTA band with light button. */
export const ctaBannerDark: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "cta", name: "Dark CTA banner" }, () =>
    singleColRow(
      "sr-cta-dark-row",
      "sr-cta-dark-col",
      [
        headingBlock(
          "sr-cta-dark-title",
          2,
          headingDoc(p("Ready to streamline your next release?")),
          {
            align: "center",
            color: "#ffffff",
            fontSize: 24,
            paddingBottom: 10,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
            phone: { fontSize: 22 },
          }
        ),
        textBlock(
          "sr-cta-dark-body",
          doc(
            p(
              "Invite your team, set shared email styles once, and publish accessible campaigns in minutes."
            )
          ),
          {
            align: "center",
            color: "#cbd5e1",
            fontSize: 15,
            paddingBottom: 20,
            paddingLeft: 12,
            paddingRight: 12,
            paddingTop: 0,
            phone: { paddingLeft: 0, paddingRight: 0 },
          }
        ),
        buttonBlock(
          "sr-cta-dark-btn",
          "Get started in minutes",
          "{{cta_url}}",
          {
            align: "center",
            backgroundColor: "#ffffff",
            borderRadius: 8,
            color: "#0f172a",
            paddingBottom: 0,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
      ],
      {
        backgroundColor: "#0f172a",
        paddingBottom: 36,
        paddingLeft: 32,
        paddingRight: 32,
        paddingTop: 36,
        phone: {
          paddingBottom: 28,
          paddingLeft: 20,
          paddingRight: 20,
          paddingTop: 28,
        },
      }
    )
  );

/** Subtle tinted indigo CTA card with crisp WCAG AA contrast. */
export const ctaBannerSoft: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "cta", name: "Soft CTA card" }, () =>
    singleColRow(
      "sr-cta-soft-row",
      "sr-cta-soft-col",
      [
        headingBlock(
          "sr-cta-soft-title",
          2,
          headingDoc(p("See how teams save hours every week")),
          {
            align: "center",
            color: "#1e1b4b",
            fontSize: 22,
            paddingBottom: 8,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
        textBlock(
          "sr-cta-soft-body",
          doc(
            p(
              "Try your saved layouts inside the workspace with live desktop and phone inbox previews."
            )
          ),
          {
            align: "center",
            color: "#312e81",
            fontSize: 15,
            paddingBottom: 18,
            paddingLeft: 12,
            paddingRight: 12,
            paddingTop: 0,
            phone: { paddingLeft: 0, paddingRight: 0 },
          }
        ),
        buttonBlock("sr-cta-soft-btn", "Open your workspace", "{{app_url}}", {
          align: "center",
          backgroundColor: "#4338ca",
          borderRadius: 8,
          color: "#ffffff",
          paddingBottom: 0,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
        }),
      ],
      {
        backgroundColor: "#eef2ff",
        paddingBottom: 32,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 32,
        phone: {
          paddingBottom: 24,
          paddingLeft: 20,
          paddingRight: 20,
          paddingTop: 24,
        },
      }
    )
  );
