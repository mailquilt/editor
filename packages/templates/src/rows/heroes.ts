import {
  bold,
  buttonBlock,
  col,
  defineSavedRow,
  doc,
  headingBlock,
  headingDoc,
  imageBlock,
  p,
  pad,
  padX,
  row,
  singleColRow,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Centered eyebrow, headline, subhead, and primary Button. */
export const heroCentered: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "hero", name: "Centered hero" }, () =>
    singleColRow(
      "sr-hero-center-row",
      "sr-hero-center-col",
      [
        textBlock("sr-hero-center-eyebrow", doc(p(bold("FEATURED UPDATE"))), {
          align: "center",
          color: "#1d4ed8",
          fontSize: 12,
          ...pad(0, 0, 8),
        }),
        headingBlock(
          "sr-hero-center-title",
          1,
          headingDoc(p("Send clearer customer updates in half the time")),
          {
            align: "center",
            color: "#0f172a",
            fontSize: 32,
            ...pad(0, 0, 12),
            phone: { fontSize: 26 },
          }
        ),
        textBlock(
          "sr-hero-center-sub",
          doc(
            p(
              "Build structured emails from reusable rows, check readability before sending, and export reliable HTML for every inbox."
            )
          ),
          {
            align: "center",
            color: "#475569",
            fontSize: 16,
            ...pad(0, 12, 20),
            phone: { ...padX(0) },
          }
        ),
        buttonBlock(
          "sr-hero-center-cta",
          "Explore the new workflow",
          "{{cta_url}}",
          {
            align: "center",
            backgroundColor: "#1d4ed8",
            borderRadius: 8,
            color: "#ffffff",
            ...pad(4, 0, 0),
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        ...pad(40, 32),
        phone: {
          ...pad(28, 20),
        },
      }
    )
  );

/** Two-column hero pairing left-aligned copy and CTA with a visual slot. */
export const heroSplit: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "hero", name: "Split hero" }, () =>
    row(
      "sr-hero-split-row",
      [
        col(
          "sr-hero-split-copy-col",
          50,
          [
            headingBlock(
              "sr-hero-split-title",
              2,
              headingDoc(p("Ship every campaign with confidence")),
              {
                color: "#0f172a",
                fontSize: 24,
                ...pad(0, 12, 10, 0),
                phone: { paddingRight: 0 },
              }
            ),
            textBlock(
              "sr-hero-split-body",
              doc(
                p(
                  "Review desktop and phone previews side by side so your layout stays crisp before a single message goes out."
                )
              ),
              {
                color: "#475569",
                fontSize: 15,
                ...pad(0, 12, 18, 0),
                phone: { paddingRight: 0 },
              }
            ),
            buttonBlock(
              "sr-hero-split-cta",
              "Open your workspace",
              "{{app_url}}",
              {
                align: "left",
                backgroundColor: "#0f172a",
                borderRadius: 6,
                color: "#ffffff",
                ...pad(0),
              }
            ),
          ],
          {
            paddingBottom: 8,
            paddingTop: 8,
            verticalAlign: "middle",
          }
        ),
        col(
          "sr-hero-split-media-col",
          50,
          [
            imageBlock("sr-hero-split-img", {
              alt: "Overview of the campaign workspace and live preview",
              borderRadius: 8,
              ...pad(0, 0, 0, 8),
              phone: { paddingLeft: 0, paddingTop: 16 },
              src: "{{hero_image_url}}",
            }),
          ],
          { verticalAlign: "middle" }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        ...pad(32, 28),
        phone: {
          ...pad(24, 20),
        },
      }
    )
  );
