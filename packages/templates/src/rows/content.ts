import {
  bold,
  br,
  buttonBlock,
  col,
  defineSavedRow,
  doc,
  headingBlock,
  headingDoc,
  italic,
  linkText,
  p,
  row,
  singleColRow,
  tag,
  textBlock,
  ul,
  videoBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Two-column feature highlights in subtle bordered cards. */
export const featureGridTwoCol: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Two-column features" }, () =>
    row(
      "sr-feat2-row",
      [
        col(
          "sr-feat2-left",
          50,
          [
            headingBlock(
              "sr-feat2-left-title",
              3,
              headingDoc(p("Shared building blocks")),
              {
                color: "#0f172a",
                fontSize: 18,
                paddingBottom: 6,
                paddingLeft: 16,
                paddingRight: 16,
                paddingTop: 18,
              }
            ),
            textBlock(
              "sr-feat2-left-body",
              doc(
                p(
                  "Drop approved headers, callouts, and footers into any campaign without rebuilding layouts from scratch."
                ),
                p(linkText("Browse saved patterns", "{{cta_url}}"))
              ),
              {
                color: "#334155",
                fontSize: 14,
                paddingBottom: 18,
                paddingLeft: 16,
                paddingRight: 16,
                paddingTop: 0,
              }
            ),
          ],
          {
            backgroundColor: "#f8fafc",
            borderColor: "#e2e8f0",
            borderStyle: "solid",
            borderWidth: 1,
          }
        ),
        col(
          "sr-feat2-right",
          50,
          [
            headingBlock(
              "sr-feat2-right-title",
              3,
              headingDoc(p("Automatic pre-send checks")),
              {
                color: "#0f172a",
                fontSize: 18,
                paddingBottom: 6,
                paddingLeft: 16,
                paddingRight: 16,
                paddingTop: 18,
              }
            ),
            textBlock(
              "sr-feat2-right-body",
              doc(
                p(
                  "Catch missing alt text, low contrast ratios, and broken merge tags before your email reaches a single reader."
                ),
                p(linkText("Review pre-send checks", "{{help_url}}"))
              ),
              {
                color: "#334155",
                fontSize: 14,
                paddingBottom: 18,
                paddingLeft: 16,
                paddingRight: 16,
                paddingTop: 0,
              }
            ),
          ],
          {
            backgroundColor: "#f8fafc",
            borderColor: "#e2e8f0",
            borderStyle: "solid",
            borderWidth: 1,
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 24,
        paddingLeft: 24,
        paddingRight: 24,
        paddingTop: 24,
        phone: { paddingLeft: 16, paddingRight: 16 },
      }
    )
  );

/** Three-column benefits strip with numbered eyebrows. */
export const featureGridThreeCol: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Three-column benefits" }, () =>
    row(
      "sr-feat3-row",
      [
        col("sr-feat3-col-1", 33.33, [
          textBlock("sr-feat3-num-1", doc(p(bold("01"))), {
            color: "#1d4ed8",
            fontSize: 12,
            paddingBottom: 4,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 8,
          }),
          headingBlock("sr-feat3-head-1", 3, headingDoc(p("Fast setup")), {
            color: "#0f172a",
            fontSize: 16,
            paddingBottom: 6,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 0,
          }),
          textBlock(
            "sr-feat3-text-1",
            doc(
              p(
                "Start from a structured layout and tailor colors and fonts in seconds."
              )
            ),
            {
              color: "#475569",
              fontSize: 14,
              paddingBottom: 8,
              paddingLeft: 10,
              paddingRight: 10,
              paddingTop: 0,
            }
          ),
        ]),
        col("sr-feat3-col-2", 33.33, [
          textBlock("sr-feat3-num-2", doc(p(bold("02"))), {
            color: "#1d4ed8",
            fontSize: 12,
            paddingBottom: 4,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 8,
          }),
          headingBlock("sr-feat3-head-2", 3, headingDoc(p("Clean HTML")), {
            color: "#0f172a",
            fontSize: 16,
            paddingBottom: 6,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 0,
          }),
          textBlock(
            "sr-feat3-text-2",
            doc(
              p(
                "Tested across Gmail, Apple Mail, and Outlook without bloated markup."
              )
            ),
            {
              color: "#475569",
              fontSize: 14,
              paddingBottom: 8,
              paddingLeft: 10,
              paddingRight: 10,
              paddingTop: 0,
            }
          ),
        ]),
        col("sr-feat3-col-3", 33.34, [
          textBlock("sr-feat3-num-3", doc(p(bold("03"))), {
            color: "#1d4ed8",
            fontSize: 12,
            paddingBottom: 4,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 8,
          }),
          headingBlock("sr-feat3-head-3", 3, headingDoc(p("Full ownership")), {
            color: "#0f172a",
            fontSize: 16,
            paddingBottom: 6,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 0,
          }),
          textBlock(
            "sr-feat3-text-3",
            doc(
              p(
                "Store plain JSON documents in your own database and render on demand."
              )
            ),
            {
              color: "#475569",
              fontSize: 14,
              paddingBottom: 8,
              paddingLeft: 10,
              paddingRight: 10,
              paddingTop: 0,
            }
          ),
        ]),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 24,
        paddingLeft: 18,
        paddingRight: 18,
        paddingTop: 24,
        phone: { paddingLeft: 12, paddingRight: 12 },
      }
    )
  );

/** Three-column key metrics strip on a soft slate surface. */
export const statStrip: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Key metrics strip" }, () =>
    row(
      "sr-stats-row",
      [
        col("sr-stats-col-1", 33.33, [
          textBlock("sr-stats-val-1", doc(p(bold("99.98%"))), {
            align: "center",
            color: "#0f172a",
            fontSize: 26,
            paddingBottom: 2,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 8,
          }),
          textBlock("sr-stats-lbl-1", doc(p("Delivery uptime")), {
            align: "center",
            color: "#475569",
            fontSize: 13,
            paddingBottom: 8,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 0,
          }),
        ]),
        col("sr-stats-col-2", 33.33, [
          textBlock("sr-stats-val-2", doc(p(bold("42 ms"))), {
            align: "center",
            color: "#0f172a",
            fontSize: 26,
            paddingBottom: 2,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 8,
          }),
          textBlock("sr-stats-lbl-2", doc(p("Median render time")), {
            align: "center",
            color: "#475569",
            fontSize: 13,
            paddingBottom: 8,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 0,
          }),
        ]),
        col("sr-stats-col-3", 33.34, [
          textBlock("sr-stats-val-3", doc(p(bold("4.9 / 5"))), {
            align: "center",
            color: "#0f172a",
            fontSize: 26,
            paddingBottom: 2,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 8,
          }),
          textBlock("sr-stats-lbl-3", doc(p("Customer rating")), {
            align: "center",
            color: "#475569",
            fontSize: 13,
            paddingBottom: 8,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 0,
          }),
        ]),
      ],
      {
        backgroundColor: "#f8fafc",
        paddingBottom: 20,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 20,
      }
    )
  );

/** Highlighted customer quote box with attribution. */
export const testimonialQuote: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Customer testimonial" }, () =>
    singleColRow(
      "sr-quote-row",
      "sr-quote-col",
      [
        textBlock(
          "sr-quote-box",
          doc(
            p(
              italic(
                "“Switching our product updates to reusable rows cut campaign prep from an entire afternoon to twenty minutes, and our support team finally stopped fielding Outlook layout tickets.”"
              )
            ),
            p(bold("Priya Nair"), " · Head of Lifecycle, Brightline")
          ),
          {
            borderColor: "#cbd5e1",
            borderRadius: 8,
            borderStyle: "solid",
            borderWidth: 1,
            boxBackgroundColor: "#f8fafc",
            color: "#1e293b",
            fontSize: 15,
            paddingBottom: 22,
            paddingLeft: 24,
            paddingRight: 24,
            paddingTop: 22,
            phone: { paddingLeft: 18, paddingRight: 18 },
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 24,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 24,
        phone: { paddingLeft: 16, paddingRight: 16 },
      }
    )
  );

/** Clean single-plan highlight card with included capabilities and upgrade CTA. */
export const pricingHighlight: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Pricing highlight" }, () =>
    singleColRow(
      "sr-price-row",
      "sr-price-col",
      [
        textBlock(
          "sr-price-plan",
          doc(p(tag("plan_name", [{ type: "bold" }]))),
          {
            color: "#1d4ed8",
            fontSize: 13,
            paddingBottom: 4,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
        headingBlock("sr-price-amount", 2, headingDoc(p("$49 per month")), {
          color: "#0f172a",
          fontSize: 28,
          paddingBottom: 8,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
        }),
        textBlock(
          "sr-price-desc",
          doc(
            p(
              "Everything growing teams need to collaborate, review, and publish customer communications."
            ),
            ul(
              p("Unlimited shared workspaces and saved rows"),
              p("Automated accessibility and inbox-readiness checks"),
              p("Priority email support with same-day response")
            )
          ),
          {
            color: "#334155",
            fontSize: 15,
            paddingBottom: 18,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
        buttonBlock(
          "sr-price-cta",
          "Upgrade to {{plan_name}}",
          "{{upgrade_url}}",
          {
            align: "left",
            backgroundColor: "#1d4ed8",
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
        backgroundColor: "#ffffff",
        paddingBottom: 24,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 24,
        phone: { paddingLeft: 16, paddingRight: 16 },
      },
      {
        backgroundColor: "#f8fafc",
        borderColor: "#cbd5e1",
        borderStyle: "solid",
        borderWidth: 1,
        paddingBottom: 24,
        paddingLeft: 24,
        paddingRight: 24,
        paddingTop: 24,
        phone: { paddingLeft: 18, paddingRight: 18 },
      }
    )
  );

/** Video Block spotlight row with headline, intro, and descriptive play line. */
export const videoCard: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Video spotlight" }, () =>
    singleColRow(
      "sr-video-row",
      "sr-video-col",
      [
        headingBlock(
          "sr-video-title",
          2,
          headingDoc(p("Watch the 3-minute product walkthrough")),
          {
            color: "#0f172a",
            fontSize: 22,
            paddingBottom: 8,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
        textBlock(
          "sr-video-intro",
          doc(
            p(
              "See how teams build a complete release email from reusable rows and verify mobile layout in under three minutes."
            )
          ),
          {
            color: "#475569",
            fontSize: 15,
            paddingBottom: 16,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 0,
          }
        ),
        videoBlock("sr-video-block", {
          alt: "Three-minute walkthrough of building a release email and checking mobile previews",
          color: "#1d4ed8",
          label: "Watch the 3-minute walkthrough",
          paddingBottom: 0,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
          play: "below",
          thumbnail: "{{video_thumbnail_url}}",
          url: "{{video_url}}",
        }),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 28,
        paddingLeft: 28,
        paddingRight: 28,
        paddingTop: 28,
        phone: { paddingLeft: 20, paddingRight: 20 },
      }
    )
  );

/** Warm signature block for plain-style letters and personal updates. */
export const founderSignOff: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow({ category: "content", name: "Founder sign-off" }, () =>
    singleColRow(
      "sr-signoff-row",
      "sr-signoff-col",
      [
        textBlock(
          "sr-signoff-note",
          doc(
            p(
              "Thanks for reading — hit reply any time if you have questions, feedback, or ideas you want us to prioritize next."
            ),
            p(
              "Warmly,",
              br(),
              tag("sender_name", [{ type: "bold" }]),
              br(),
              tag("sender_role")
            )
          ),
          {
            color: "#27272a",
            fontSize: 15,
            paddingBottom: 8,
            paddingLeft: 0,
            paddingRight: 0,
            paddingTop: 8,
          }
        ),
      ],
      {
        backgroundColor: "#ffffff",
        paddingBottom: 24,
        paddingLeft: 32,
        paddingRight: 32,
        paddingTop: 12,
        phone: { paddingLeft: 20, paddingRight: 20 },
      }
    )
  );
