import {
  bold,
  br,
  col,
  defineSavedRow,
  dividerBlock,
  doc,
  headingBlock,
  headingDoc,
  italic,
  linkText,
  ol,
  p,
  pad,
  row,
  singleColRow,
  textBlock,
} from "../builders.js";
import type { TemplateSavedRow } from "../types.js";

/** Two equal columns separated by a clean 28px gutter and crisp top hairline rules. */
export const twoColumnCards: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "content",
      description:
        "Two guttered 50/50 columns with top rules that stack cleanly on phones.",
      exportName: "twoColumnCards",
      id: "two-column-cards",
      inheritsEmailStyle: true,
      name: "Two-column highlights",
    },
    () =>
      row(
        "sr-2c-row",
        [
          col(
            "sr-2c-left",
            50,
            [
              dividerBlock("sr-2c-l-rule", {
                color: "#d4d4d8",
                ...pad(0, 0, 14),
                thickness: 1,
              }),
              headingBlock(
                "sr-2c-l-title",
                3,
                headingDoc(p("First highlight")),
                {
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "sr-2c-l-body",
                doc(
                  p(
                    "Describe a key capability, article, or product in two concise sentences."
                  )
                ),
                {
                  fontSize: 14,
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "sr-2c-l-link",
                doc(p(linkText("Learn more about this", "{{cta_url}}"))),
                {
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              paddingRight: 14,
              phone: { paddingBottom: 22, paddingRight: 0 },
            }
          ),
          col(
            "sr-2c-right",
            50,
            [
              dividerBlock("sr-2c-r-rule", {
                color: "#d4d4d8",
                ...pad(0, 0, 14),
                thickness: 1,
              }),
              headingBlock(
                "sr-2c-r-title",
                3,
                headingDoc(p("Second highlight")),
                {
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "sr-2c-r-body",
                doc(
                  p(
                    "Keep both columns balanced in line count so the row aligns cleanly on desktop."
                  )
                ),
                {
                  fontSize: 14,
                  ...pad(0, 0, 8),
                }
              ),
              textBlock(
                "sr-2c-r-link",
                doc(p(linkText("View related documentation", "{{help_url}}"))),
                {
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              paddingLeft: 14,
              phone: { paddingLeft: 0 },
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(24, 32),
          phone: { ...pad(20, 20) },
        }
      )
  );

/** Three equal columns with proper horizontal gutters and phone stacking. */
export const threeColumnRow: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "content",
      description:
        "Three equal columns with clean spacing for summaries or catalog items.",
      exportName: "threeColumnRow",
      id: "three-column-row",
      inheritsEmailStyle: true,
      name: "Three-column grid",
    },
    () =>
      row(
        "sr-3c-row",
        [
          col(
            "sr-3c-1",
            33.33,
            [
              dividerBlock("sr-3c-1-rule", {
                color: "#d4d4d8",
                ...pad(0, 0, 12),
                thickness: 1,
              }),
              headingBlock("sr-3c-1-title", 3, headingDoc(p("Fast search")), {
                ...pad(0, 0, 6),
              }),
              textBlock(
                "sr-3c-1-body",
                doc(
                  p("Filter archived projects and comments in milliseconds.")
                ),
                {
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              paddingRight: 10,
              phone: { paddingBottom: 20, paddingRight: 0 },
            }
          ),
          col(
            "sr-3c-2",
            33.33,
            [
              dividerBlock("sr-3c-2-rule", {
                color: "#d4d4d8",
                ...pad(0, 0, 12),
                thickness: 1,
              }),
              headingBlock("sr-3c-2-title", 3, headingDoc(p("Offline sync")), {
                ...pad(0, 0, 6),
              }),
              textBlock(
                "sr-3c-2-body",
                doc(
                  p("Edit on flights or weak networks and merge cleanly later.")
                ),
                {
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              paddingLeft: 5,
              paddingRight: 5,
              phone: { paddingBottom: 20, paddingLeft: 0, paddingRight: 0 },
            }
          ),
          col(
            "sr-3c-3",
            33.34,
            [
              dividerBlock("sr-3c-3-rule", {
                color: "#d4d4d8",
                ...pad(0, 0, 12),
                thickness: 1,
              }),
              headingBlock("sr-3c-3-title", 3, headingDoc(p("Audit exports")), {
                ...pad(0, 0, 6),
              }),
              textBlock(
                "sr-3c-3-body",
                doc(p("Download signed CSV and JSON logs on demand.")),
                {
                  fontSize: 14,
                  ...pad(0),
                }
              ),
            ],
            {
              paddingLeft: 10,
              phone: { paddingLeft: 0 },
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(24, 32),
          phone: { ...pad(20, 20) },
        }
      )
  );

/** Framed editorial pull quote or customer testimonial with attribution. */
export const pullQuote: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "content",
      description:
        "Framed pull quote or customer endorsement with attribution.",
      exportName: "pullQuote",
      id: "pull-quote",
      inheritsEmailStyle: true,
      name: "Pull quote",
    },
    () =>
      singleColRow(
        "sr-pq-row",
        "sr-pq-col",
        [
          textBlock(
            "sr-pq-box",
            doc(
              p(
                italic(
                  "“Moving status check-ins out of real-time chat gave our engineers back two uninterrupted mornings every week.”"
                ),
                br(),
                br(),
                bold("Martin Lindholm"),
                ", Engineering Director at Arbour"
              )
            ),
            {
              borderColor: "#d4d4d8",
              borderStyle: "solid",
              borderWidth: 1,
              boxBackgroundColor: "#fafafa",
              fontSize: 15,
              ...pad(20, 22),
            }
          ),
        ],
        {
          backgroundColor: "#ffffff",
          ...pad(20, 32),
          phone: { ...pad(18, 20) },
        }
      )
  );

/** Clean ordered three-step checklist row for onboarding or instructions. */
export const numberedSteps: TemplateSavedRow =
  /* #__PURE__ */
  defineSavedRow(
    {
      category: "content",
      description: "Ordered three-step onboarding or setup checklist.",
      exportName: "numberedSteps",
      id: "numbered-steps",
      inheritsEmailStyle: true,
      name: "Three-step checklist",
    },
    () =>
      singleColRow(
        "sr-ns-row",
        "sr-ns-col",
        [
          headingBlock(
            "sr-ns-title",
            2,
            headingDoc(p("Three steps to get started")),
            {
              ...pad(0, 0, 12),
            }
          ),
          textBlock(
            "sr-ns-list",
            doc(
              ol(
                p(
                  bold("Connect your data source: "),
                  "Import existing records or link your primary repository."
                ),
                p(
                  bold("Invite your team: "),
                  "Assign view or edit roles so everyone works from one timeline."
                ),
                p(
                  bold("Set your notification schedule: "),
                  "Batch routine updates into a single daily or weekly summary."
                )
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
          ...pad(24, 32),
          phone: { ...pad(20, 20) },
        }
      )
  );
