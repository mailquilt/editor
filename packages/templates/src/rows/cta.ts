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
            ...pad(0, 0, 10),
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
            ...pad(0, 12, 20),
            phone: { ...padX(0) },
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
            ...pad(0),
          }
        ),
      ],
      {
        backgroundColor: "#0f172a",
        ...pad(36, 32),
        phone: {
          ...pad(28, 20),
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
            ...pad(0, 0, 8),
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
            ...pad(0, 12, 18),
            phone: { ...padX(0) },
          }
        ),
        buttonBlock("sr-cta-soft-btn", "Open your workspace", "{{app_url}}", {
          align: "center",
          backgroundColor: "#4338ca",
          borderRadius: 8,
          color: "#ffffff",
          ...pad(0),
        }),
      ],
      {
        backgroundColor: "#eef2ff",
        ...pad(32, 28),
        phone: {
          ...pad(24, 20),
        },
      }
    )
  );
