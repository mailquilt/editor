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

/** Left-aligned editorial hero that inherits the email's Email style typography and button colors. */
export const heroMinimal: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "heroes",
      description: "Left-aligned headline, lead paragraph, and primary button.",
      exportName: "heroMinimal",
      id: "hero-minimal",
      inheritsEmailStyle: true,
      name: "Left-aligned hero",
    },
    () =>
      singleColRow(
        "sr-hm-row",
        "sr-hm-col",
        [
          headingBlock(
            "sr-hm-title",
            1,
            headingDoc(p("State your primary announcement clearly")),
            {
              ...pad(0, 0, 12),
              phone: { fontSize: 25 },
            }
          ),
          textBlock(
            "sr-hm-body",
            doc(
              p(
                "Give readers one clear reason to read on and one direct next step, keeping the opening easy to scan on desktop and phone."
              )
            ),
            {
              ...pad(0, 0, 22),
            }
          ),
          buttonBlock("sr-hm-cta", "Read the full update", "{{cta_url}}", {
            align: "left",
            ...pad(0),
          }),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(32, 32, 28),
          phone: { ...pad(24, 20, 24) },
        }
      )
  );

/** Centered typographic hero inheriting Email style defaults. */
export const heroCentered: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "heroes",
      description: "Centered headline, supporting copy, and primary button.",
      exportName: "heroCentered",
      id: "hero-centered",
      inheritsEmailStyle: true,
      name: "Centered hero",
    },
    () =>
      singleColRow(
        "sr-hc-row",
        "sr-hc-col",
        [
          headingBlock(
            "sr-hc-title",
            1,
            headingDoc(p("A focused headline centered for launches")),
            {
              align: "center",
              ...pad(0, 0, 12),
              phone: { fontSize: 25 },
            }
          ),
          textBlock(
            "sr-hc-body",
            doc(
              p(
                "Keep supporting copy to two lines so the primary button stays immediately visible on phones."
              )
            ),
            {
              align: "center",
              ...pad(0, 16, 22),
              phone: { ...padX(0) },
            }
          ),
          buttonBlock("sr-hc-cta", "Explore the release", "{{cta_url}}", {
            align: "center",
            ...pad(0),
          }),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(36, 32),
          phone: { ...pad(28, 20) },
        }
      )
  );

/** High-contrast dark ink hero band with crisp white copy and inverted button. */
export const heroDarkBand: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "heroes",
      description:
        "High-contrast dark band with inverted button for major launches.",
      exportName: "heroDarkBand",
      id: "hero-dark-band",
      inheritsEmailStyle: false,
      name: "Dark hero band",
    },
    () =>
      singleColRow(
        "sr-hd-row",
        "sr-hd-col",
        [
          headingBlock(
            "sr-hd-title",
            1,
            headingDoc(p("Introducing Offline Sync")),
            {
              color: "#ffffff",
              ...pad(0, 0, 12),
              phone: { fontSize: 26 },
            }
          ),
          textBlock(
            "sr-hd-body",
            doc(
              p(
                "Keep working without Wi-Fi. Edits stay cached locally and reconcile cleanly the instant you reconnect."
              )
            ),
            {
              color: "#d4d4d8",
              fontSize: 16,
              ...pad(0, 0, 24),
            }
          ),
          buttonBlock("sr-hd-cta", "Try it now", "{{app_url}}", {
            align: "left",
            backgroundColor: "#ffffff",
            borderRadius: 6,
            color: "#111113",
            ...pad(0),
          }),
        ],
        {
          backgroundColor: "#111113",
          ...pad(40, 32),
          phone: { ...pad(30, 20) },
        }
      )
  );
