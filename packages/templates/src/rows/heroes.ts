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
          paddingBottom: 8,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
        }),
        headingBlock(
          "sr-hero-center-title",
          1,
          headingDoc(p("Send clearer customer updates in half the time")),
          {
            align: "center",
            color: "#0f172a",
            fontSize: 32,
            paddingBottom: 12,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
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
            paddingBottom: 20,
            paddingLeft: 12,
            paddingRight: 12,
            paddingTop: 0,
            phone: { paddingLeft: 0, paddingRight: 0 },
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
            paddingBottom: 0,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 4,
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 40,
        paddingLeft: 32,
        paddingRight: 32,
        paddingTop: 40,
        phone: {
          paddingBottom: 28,
          paddingLeft: 20,
          paddingRight: 20,
          paddingTop: 28,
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
                paddingBottom: 10,
                paddingLeft: 0,
                paddingRight: 12,
                paddingTop: 0,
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
                paddingBottom: 18,
                paddingLeft: 0,
                paddingRight: 12,
                paddingTop: 0,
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
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                paddingTop: 0,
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
              paddingBottom: 0,
              paddingLeft: 8,
              paddingRight: 0,
              paddingTop: 0,
              phone: { paddingLeft: 0, paddingTop: 16 },
              src: "{{hero_image_url}}",
            }),
          ],
          { verticalAlign: "middle" }
        ),
      ],
      {
        backgroundColor: "#ffffff",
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
