import { loadBlocksDocument, loadDocument, rowLayoutOf } from "@mailquilt/core";
import { checkEmail, createRenderer, renderText } from "@mailquilt/renderer";
import { describe, expect, it } from "vitest";

import {
  applyBrand,
  applyBrandToDocument,
  applyBrandToRow,
  contrastTextColor,
  feedbackSurvey,
  filterSavedRows,
  filterStarters,
  footerMarketing,
  footerTransactional,
  headerAnnouncement,
  headerWordmark,
  heroMinimal,
  mergeTagsForStream,
  oneTimeCode,
  planCard,
  SAVED_ROW_CATALOG,
  SAVED_ROW_CATEGORIES,
  SAVED_ROWS,
  shippingUpdate,
  STARTER_EMAIL_CATALOG,
  STARTER_EMAIL_CATEGORIES,
  STARTER_EMAILS,
  SUBSCRIPTION_MERGE_TAGS,
  TEMPLATE_MERGE_TAGS,
  TRANSACTIONAL_MERGE_TAGS,
  welcomeEmail,
} from "../src/index.js";
import type { TemplateDocument, TemplateSavedRow } from "../src/index.js";

/** Maximum compiled HTML byte budgets to stay well under Gmail's ~102 KB clipping limit. */
const MAX_TRANSACTIONAL_BYTES = 30 * 1024;
const MAX_MARKETING_BYTES = 80 * 1024;

const wrapSavedRow = (
  saved: TemplateSavedRow,
  includeFooter: boolean
): TemplateDocument => ({
  kind: "blocks",
  rows: includeFooter ? [saved.row, footerMarketing.row] : [saved.row],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader: `Preview of the ${saved.name} Saved Row.`,
    style: {
      buttonBackgroundColor: "#18181b",
      buttonBorderRadius: 6,
      emailBackgroundColor: "#ffffff",
      linkColor: "#18181b",
      textColor: "#18181b",
    },
    width: 600,
  },
  version: 7,
});

describe("catalog metadata and manifest parity", () => {
  it("exports 24 Starter emails and 20 Saved Rows matching the lightweight catalog manifests", () => {
    const starterCategoryIds = new Set(
      STARTER_EMAIL_CATEGORIES.map(({ id }) => id)
    );
    const rowCategoryIds = new Set(SAVED_ROW_CATEGORIES.map(({ id }) => id));

    const starterMetas = STARTER_EMAILS.map(
      ({ email: _email, ...meta }) => meta
    );
    const rowMetas = SAVED_ROWS.map(
      ({ row: _row, version: _version, ...meta }) => meta
    );

    expect({
      allRowsValid: SAVED_ROWS.every(
        (saved) => rowCategoryIds.has(saved.category) && saved.version === 7
      ),
      allStartersValid: STARTER_EMAILS.every(
        (starter) =>
          starterCategoryIds.has(starter.category) &&
          starter.email.version === 7 &&
          starter.subject.trim().length > 0 &&
          starter.useCase.trim().length > 0 &&
          starter.verticals.length > 0
      ),
      rowCount: SAVED_ROWS.length,
      starterCount: STARTER_EMAILS.length,
      uniqueRowIds: new Set(SAVED_ROWS.map(({ id }) => id)).size,
      uniqueRowNames: new Set(SAVED_ROWS.map(({ name }) => name)).size,
      uniqueStarterIds: new Set(STARTER_EMAILS.map(({ id }) => id)).size,
      uniqueStarterNames: new Set(STARTER_EMAILS.map(({ name }) => name)).size,
    }).toStrictEqual({
      allRowsValid: true,
      allStartersValid: true,
      rowCount: 20,
      starterCount: 24,
      uniqueRowIds: 20,
      uniqueRowNames: 20,
      uniqueStarterIds: 24,
      uniqueStarterNames: 24,
    });

    expect(STARTER_EMAIL_CATALOG).toStrictEqual(starterMetas);
    expect(SAVED_ROW_CATALOG).toStrictEqual(rowMetas);
  });

  it("separates transactional and subscription Merge Tags cleanly", () => {
    const names = TEMPLATE_MERGE_TAGS.map(({ name }) => name);
    expect({
      editorialTags: mergeTagsForStream("editorial") === TEMPLATE_MERGE_TAGS,
      lifecycleTags: mergeTagsForStream("lifecycle") === TEMPLATE_MERGE_TAGS,
      marketingTags: mergeTagsForStream("marketing") === TEMPLATE_MERGE_TAGS,
      marketingUnsubscribe: TEMPLATE_MERGE_TAGS.filter(
        (entry) => entry.unsubscribe === true
      ).map(({ name }) => name),
      transactionalTags:
        mergeTagsForStream("transactional") === TRANSACTIONAL_MERGE_TAGS,
      transactionalUnsubscribe: TRANSACTIONAL_MERGE_TAGS.filter(
        (entry) => entry.unsubscribe === true
      ),
      uniqueNames: new Set(names).size === names.length,
    }).toStrictEqual({
      editorialTags: true,
      lifecycleTags: true,
      marketingTags: true,
      marketingUnsubscribe: ["unsubscribe_url"],
      transactionalTags: true,
      transactionalUnsubscribe: [],
      uniqueNames: true,
    });
  });

  it("filters Starters and Saved Rows across facets and search queries", () => {
    const transactional = filterStarters(STARTER_EMAIL_CATALOG, {
      stream: "transactional",
    });
    const ecommerceWireframes = filterStarters(STARTER_EMAIL_CATALOG, {
      tier: "wireframe",
      vertical: "ecommerce",
    });
    const invoiceSearch = filterStarters(STARTER_EMAIL_CATALOG, {
      query: "invoice",
    });
    const inheritingRows = filterSavedRows(SAVED_ROW_CATALOG, {
      inheritsEmailStyle: true,
    });
    const dataTableRows = filterSavedRows(SAVED_ROW_CATALOG, {
      category: "data",
      query: "table",
    });

    expect({
      allTransactional: transactional.every(
        (s) => s.stream === "transactional"
      ),
      dataTableIds: dataTableRows.map((r) => r.id),
      ecommerceWireframeCount: ecommerceWireframes.length >= 3,
      hasInvoiceMatch: invoiceSearch.some((s) => s.id === "saas-invoice"),
      inheritingRowCount: inheritingRows.length >= 15,
      transactionalCount: transactional.length,
    }).toStrictEqual({
      allTransactional: true,
      dataTableIds: ["line-items-table", "metadata-table"],
      ecommerceWireframeCount: true,
      hasInvoiceMatch: true,
      inheritingRowCount: true,
      transactionalCount: 9,
    });
  });
});

const sharedRenderer = createRenderer();
const renderWithSharedRenderer = async (email: TemplateDocument) => {
  const renderer = await sharedRenderer;
  return renderer.renderEmail(email);
};

describe("Starter emails", () => {
  it.each(STARTER_EMAILS.map((starter) => [starter.name, starter] as const))(
    "%s loads, renders cleanly within byte budget, and passes stream-aware checkEmail with 0 Problems",
    async (_name, starter) => {
      const loaded = loadBlocksDocument(starter.email);
      expect(loaded.ok).toBe(true);
      if (!loaded.ok) {
        return;
      }

      const html = await renderWithSharedRenderer(starter.email);
      const text = renderText(starter.email);
      const bytes = Buffer.byteLength(html, "utf-8");
      const maxBytes =
        starter.stream === "transactional"
          ? MAX_TRANSACTIONAL_BYTES
          : MAX_MARKETING_BYTES;

      const problems = await checkEmail(starter.email, {
        html,
        mergeTags: mergeTagsForStream(starter.stream),
        subject: starter.subject,
      });

      const hasUnsubscribe = text.includes("{{unsubscribe_url}}");
      const expectsUnsubscribe = starter.stream !== "transactional";
      const allRowLayoutsValid = loaded.document.rows.every(
        (r) => rowLayoutOf(r) !== undefined
      );

      expect({
        allRowLayoutsValid,
        hasDataImageUri: html.includes("data:image/"),
        hasHtml: html.includes("<!doctype html>"),
        hasRows: loaded.document.rows.length > 0,
        hasSvgImage: /\.svg["']/iu.test(html),
        hasUnsubscribe,
        textLengthOk: text.trim().length > 40,
        underBudget: bytes <= maxBytes,
        version: loaded.document.version,
      }).toStrictEqual({
        allRowLayoutsValid: true,
        hasDataImageUri: false,
        hasHtml: true,
        hasRows: true,
        hasSvgImage: false,
        hasUnsubscribe: expectsUnsubscribe,
        textLengthOk: true,
        underBudget: true,
        version: 7,
      });
      expect(problems).toStrictEqual([]);
    }
  );
});

describe("Saved Rows", () => {
  const standaloneFooters = new Set([
    footerMarketing.id,
    footerTransactional.id,
  ]);

  it.each(SAVED_ROWS.map((saved) => [saved.name, saved] as const))(
    "%s loads, renders cleanly, and passes checkEmail with 0 Problems",
    async (_name, saved) => {
      const isFooter = standaloneFooters.has(saved.id);
      const isTransactional = saved.id === footerTransactional.id;
      const email = wrapSavedRow(saved, !isFooter);

      const loaded = loadBlocksDocument(email);
      const html = await renderWithSharedRenderer(email);
      const problems = await checkEmail(email, {
        html,
        mergeTags: mergeTagsForStream(
          isTransactional ? "transactional" : "marketing"
        ),
      });

      expect({
        hasDataImageUri: html.includes("data:image/"),
        hasHtml: html.includes("<!doctype html>"),
        loadedOk: loaded.ok,
        rowLayoutValid:
          loaded.ok &&
          loaded.document.rows.every((r) => rowLayoutOf(r) !== undefined),
      }).toStrictEqual({
        hasDataImageUri: false,
        hasHtml: true,
        loadedOk: true,
        rowLayoutValid: true,
      });
      expect(problems).toStrictEqual([]);
    }
  );

  it("omits hardcoded button fills on Saved Rows marked inheritsEmailStyle so Email style applies cleanly", () => {
    const hardcodedButtons = SAVED_ROWS.filter(
      (saved) => saved.inheritsEmailStyle
    ).flatMap((saved) =>
      saved.row.columns.flatMap((column) =>
        column.blocks
          .filter((block) => block.type === "button")
          .filter(
            (block) =>
              block.props.backgroundColor !== undefined ||
              block.props.borderRadius !== undefined
          )
          .map((block) => `${saved.id}:${block.id}`)
      )
    );

    expect(hardcodedButtons).toStrictEqual([]);
  });
});

describe("brand hydration", () => {
  it("picks WCAG-readable foreground ink for light and dark accent colors", () => {
    expect({
      dark: contrastTextColor("#111113"),
      teal: contrastTextColor("#0f766e"),
      yellow: contrastTextColor("#facc15"),
    }).toStrictEqual({
      dark: "#ffffff",
      teal: "#ffffff",
      yellow: "#111113",
    });
  });

  it("applies brand tokens, clamps button corners, bakes optional values, and preserves immutability", async () => {
    const originalSnapshot = structuredClone(welcomeEmail);

    const branded = applyBrand(welcomeEmail, {
      accentColor: "#facc15",
      buttonBorderRadius: 999,
      canvasBackgroundColor: "#fefce8",
      headingFontFamily: "Georgia, 'Times New Roman', serif",
      textColor: "#1c1917",
      values: {
        company_name: "Loomis Labs",
        workspace_name: "Core Design",
      },
    });

    const html = await renderWithSharedRenderer(branded.email);
    const problems = await checkEmail(branded.email, {
      html,
      mergeTags: TEMPLATE_MERGE_TAGS,
    });

    expect(welcomeEmail).toStrictEqual(originalSnapshot);
    expect({
      buttonBg: branded.email.settings.style?.buttonBackgroundColor,
      buttonRadius: branded.email.settings.style?.buttonBorderRadius,
      canvasBg: branded.email.settings.backgroundColor,
      hasCompany: html.includes("Loomis Labs"),
      hasDarkButtonText: html.includes("color:#111113"),
      hasDynamicTag: html.includes("{{first_name}}"),
      hasWorkspace: html.includes("Core Design"),
      headingFont: branded.email.settings.style?.headingFontFamily,
      subject: branded.subject,
    }).toStrictEqual({
      buttonBg: "#facc15",
      buttonRadius: 100,
      canvasBg: "#fefce8",
      hasCompany: true,
      hasDarkButtonText: true,
      hasDynamicTag: true,
      hasWorkspace: true,
      headingFont: "Georgia, 'Times New Roman', serif",
      subject: "Welcome to Loomis Labs, {{first_name}}",
    });
    expect(problems).toStrictEqual([]);
  });

  it("hydrates standalone documents and Saved Rows cleanly across light accents and corners", async () => {
    const rowCopy = applyBrandToRow(heroMinimal, {
      accentColor: "#facc15",
      buttonBorderRadius: 24,
      values: { cta_url: "https://loomis.example/release" },
    });
    const cta = rowCopy.row.columns[0]?.blocks.find((b) => b.type === "button");
    const wrappedRow = wrapSavedRow(rowCopy, true);
    const rowProblems = await checkEmail(wrappedRow, {
      html: "",
      mergeTags: TEMPLATE_MERGE_TAGS,
    });

    const docCopy = applyBrandToDocument(welcomeEmail.email, {
      darkSurfaceColor: "#14332b",
      emailBackgroundColor: "#fffdf9",
    });

    expect({
      clonedRow: rowCopy.row !== heroMinimal.row,
      ctaBg: cta?.type === "button" ? cta.props.backgroundColor : "",
      ctaColor: cta?.type === "button" ? cta.props.color : "",
      ctaHref: cta?.type === "button" ? cta.props.href : "",
      ctaRadius: cta?.type === "button" ? cta.props.borderRadius : -1,
      emailBg: docCopy.settings.style?.emailBackgroundColor,
      inheritsStyle: rowCopy.inheritsEmailStyle,
      rowProblems,
    }).toStrictEqual({
      clonedRow: true,
      ctaBg: "#facc15",
      ctaColor: "#111113",
      ctaHref: "https://loomis.example/release",
      ctaRadius: 24,
      emailBg: "#fffdf9",
      inheritsStyle: false,
      rowProblems: [],
    });
  });

  it("handles empty values, NaN corners, light accents across all 24 Starters, dark paper, and unset style accents", async () => {
    const emptyVal = applyBrand(welcomeEmail, {
      values: { company_name: "", website_url: "" },
    });
    const nanRadius = applyBrand(welcomeEmail, {
      buttonBorderRadius: Number.NaN,
    });
    const darkPaper = applyBrand(welcomeEmail, {
      emailBackgroundColor: "#111113",
      textColor: "#f4f4f5",
    });
    const darkPaperProblems = await checkEmail(darkPaper.email, {
      html: "",
      mergeTags: TEMPLATE_MERGE_TAGS,
    });

    const strippedSurvey = structuredClone(feedbackSurvey.email);
    const {
      buttonBackgroundColor: _bg,
      linkColor: _link,
      ...restStyle
    } = strippedSurvey.settings.style ?? {};
    strippedSurvey.settings.style = restStyle;
    const brandedStripped = applyBrandToDocument(strippedSurvey, {
      accentColor: "#0f766e",
    });
    const surveyButtonFills = brandedStripped.rows.flatMap((r) =>
      r.columns.flatMap((c) =>
        c.blocks
          .filter((b) => b.type === "button")
          .map((b) => b.props.backgroundColor)
      )
    );

    const lightAccentResults = await Promise.all(
      STARTER_EMAILS.map(async (starter) => {
        const branded = applyBrand(starter, {
          accentColor: "#facc15",
          headingFontFamily: "Georgia, 'Times New Roman', serif",
        });
        const loaded = loadBlocksDocument(branded.email);
        const problems = await checkEmail(branded.email, {
          html: "",
          mergeTags: mergeTagsForStream(starter.stream),
        });
        if (!loaded.ok) {
          return `${starter.id}:${loaded.code}`;
        }
        if (problems.length > 0) {
          return `${starter.id}:${problems.map((p) => p.code).join(",")}`;
        }
        return null;
      })
    );
    const lightAccentFailures = lightAccentResults.filter(
      (entry): entry is string => entry !== null
    );

    const otpHasH1Title = oneTimeCode.email.rows.some((r) =>
      r.columns.some((c) =>
        c.blocks.some(
          (b) =>
            b.type === "heading" && b.id === "otp-title" && b.props.level === 1
        )
      )
    );
    const shippingHasH1Title = shippingUpdate.email.rows.some((r) =>
      r.columns.some((c) =>
        c.blocks.some(
          (b) =>
            b.type === "heading" && b.id === "su-title" && b.props.level === 1
        )
      )
    );

    expect({
      darkPaperProblems,
      emptyValOk: loadDocument(emptyVal.email).ok,
      lightAccentFailures,
      nanRadiusOk: loadBlocksDocument(nanRadius.email).ok,
      otpHasH1Title,
      shippingHasH1Title,
      surveyButtonFills,
    }).toStrictEqual({
      darkPaperProblems: [],
      emptyValOk: true,
      lightAccentFailures: [],
      nanRadiusOk: true,
      otpHasH1Title: true,
      shippingHasH1Title: true,
      surveyButtonFills: ["#e4e4e7", "#52525b", undefined],
    });
  });

  it("hardens dark-paper inheritance, color/URL/label validation, and rgb contrast", () => {
    const inheritedRowDoc = {
      kind: "blocks" as const,
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "t-dark",
                  props: {
                    color: "#111113",
                    content: {
                      content: [
                        {
                          content: [{ text: "Body", type: "text" as const }],
                          type: "paragraph" as const,
                        },
                      ],
                      type: "doc" as const,
                    },
                  },
                  type: "text" as const,
                },
                {
                  id: "v-1",
                  props: {
                    label: "{{video_label}}",
                    thumbnail: "{{thumb_url}}",
                    url: "{{video_url}}",
                  },
                  type: "video" as const,
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
        {
          columns: [
            {
              blocks: [
                {
                  id: "t-fff",
                  props: {
                    color: "#111113",
                    content: {
                      content: [
                        {
                          content: [{ text: "Short", type: "text" as const }],
                          type: "paragraph" as const,
                        },
                      ],
                      type: "doc" as const,
                    },
                  },
                  type: "text" as const,
                },
              ],
              id: "c2",
              props: {},
              width: 100,
            },
          ],
          id: "r2",
          props: { backgroundColor: "#fff" },
        },
      ],
      settings: {
        backgroundColor: "#f4f4f5",
        fontFamily: "Arial, Helvetica, sans-serif",
        width: 600,
      },
      version: 7 as const,
    };

    const unsafeJsUrl = `${"javascript"}:alert(1)`;
    const brandedDark = applyBrandToDocument(inheritedRowDoc, {
      emailBackgroundColor: "#111113",
      textColor: "#f4f4f5",
      values: {
        thumb_url: unsafeJsUrl,
        video_label: "   ",
        video_url: unsafeJsUrl,
      },
    });
    const invalidTokens = applyBrand(welcomeEmail, {
      accentColor: "rgba(0, 0, 0, 0.5)",
      canvasBackgroundColor: "not-a-color",
      darkSurfaceColor: "invalid",
      emailBackgroundColor: "bad",
      fontFamily: "Arial; color: red",
      headingFontFamily: "Georgia; bad",
      textColor: "not-a-color",
      values: { cta_url: unsafeJsUrl, logo_url: unsafeJsUrl },
    });
    const hashAnchorResult = applyBrand(welcomeEmail, {
      values: { cta_url: "#pricing" },
    });

    const tDark = brandedDark.rows[0]?.columns[0]?.blocks[0];
    const v1 = brandedDark.rows[0]?.columns[0]?.blocks[1];
    const tFff = brandedDark.rows[1]?.columns[0]?.blocks[0];

    expect({
      brandedDarkOk: loadBlocksDocument(brandedDark).ok,
      clonedVerticals: invalidTokens.verticals !== welcomeEmail.verticals,
      hashAnchorOk: loadBlocksDocument(hashAnchorResult.email).ok,
      invalidTokensOk: loadBlocksDocument(invalidTokens.email).ok,
      rgbDark: contrastTextColor("rgb(17, 17, 19)"),
      rgbLight: contrastTextColor("rgb(250, 204, 21)"),
      tDarkColor: tDark?.type === "text" ? tDark.props.color : undefined,
      tFffColor: tFff?.type === "text" ? tFff.props.color : undefined,
      videoKeptSafe:
        v1?.type === "video" &&
        v1.props.label === "{{video_label}}" &&
        v1.props.url === "{{video_url}}" &&
        v1.props.thumbnail === "{{thumb_url}}",
    }).toStrictEqual({
      brandedDarkOk: true,
      clonedVerticals: true,
      hashAnchorOk: true,
      invalidTokensOk: true,
      rgbDark: "#ffffff",
      rgbLight: "#111113",
      tDarkColor: "#f4f4f5",
      tFffColor: "#f4f4f5",
      videoKeptSafe: true,
    });
  });

  it("deep-freezes catalog exports and uses an atomic mergeTag in headerAnnouncement", () => {
    const firstBlock = headerAnnouncement.row.columns[0]?.blocks[0];
    const paragraph =
      firstBlock?.type === "text" ? firstBlock.props.content.content[0] : null;
    const hasAtomicOfferExpires =
      paragraph?.type === "paragraph" &&
      Boolean(
        paragraph.content?.some(
          (node) =>
            node.type === "mergeTag" && node.attrs.name === "offer_expires"
        )
      );

    expect({
      frozenCatalogs:
        Object.isFrozen(STARTER_EMAIL_CATALOG) &&
        Object.isFrozen(STARTER_EMAIL_CATALOG[0]) &&
        Object.isFrozen(STARTER_EMAIL_CATALOG[0]?.verticals) &&
        Object.isFrozen(SAVED_ROW_CATALOG) &&
        Object.isFrozen(SAVED_ROW_CATALOG[0]),
      frozenCategories:
        Object.isFrozen(STARTER_EMAIL_CATEGORIES) &&
        Object.isFrozen(STARTER_EMAIL_CATEGORIES[0]) &&
        Object.isFrozen(SAVED_ROW_CATEGORIES) &&
        Object.isFrozen(SAVED_ROW_CATEGORIES[0]),
      frozenList:
        Object.isFrozen(STARTER_EMAILS) && Object.isFrozen(SAVED_ROWS),
      frozenMergeTags:
        Object.isFrozen(TRANSACTIONAL_MERGE_TAGS) &&
        Object.isFrozen(TRANSACTIONAL_MERGE_TAGS[0]) &&
        Object.isFrozen(SUBSCRIPTION_MERGE_TAGS) &&
        Object.isFrozen(TEMPLATE_MERGE_TAGS),
      frozenNested:
        Object.isFrozen(welcomeEmail.email.settings) &&
        Object.isFrozen(headerWordmark.row),
      hasAtomicOfferExpires,
    }).toStrictEqual({
      frozenCatalogs: true,
      frozenCategories: true,
      frozenList: true,
      frozenMergeTags: true,
      frozenNested: true,
      hasAtomicOfferExpires: true,
    });
  });

  it("maintains WCAG AA text contrast on dark paper (hex and rgba, with or without textColor) across all Starters and tinted columns", async () => {
    const brands = [
      ["dark-only", { emailBackgroundColor: "#111113" }],
      ["dark+text", { emailBackgroundColor: "#111113", textColor: "#f4f4f5" }],
      [
        "dark-rgba",
        { emailBackgroundColor: "rgba(17, 17, 19, 1)", textColor: "#f4f4f5" },
      ],
    ] as const;

    const checked = await Promise.all(
      STARTER_EMAILS.flatMap((starter) =>
        brands.map(async ([label, brand]) => {
          const branded = applyBrand(starter, brand);
          const problems = await checkEmail(branded.email, {
            mergeTags: TEMPLATE_MERGE_TAGS,
          });
          return problems
            .filter((p) => p.code === "low-text-contrast")
            .map((p) => `${label}:${starter.id}:${p.blockId ?? ""}`);
        })
      )
    );
    const failures = checked.flat();

    const darkPlan = applyBrandToRow(planCard, {
      emailBackgroundColor: "#111113",
      textColor: "#f4f4f5",
    });
    const planWrapped = applyBrandToDocument(wrapSavedRow(darkPlan, false), {
      emailBackgroundColor: "#111113",
      textColor: "#f4f4f5",
    });
    const planProblems = await checkEmail(planWrapped, {
      mergeTags: TEMPLATE_MERGE_TAGS,
    });
    const planContrastProblems = planProblems.filter(
      (p) => p.code === "low-text-contrast"
    );

    expect({
      planContrastFailures: planContrastProblems.length,
      starterContrastFailures: failures,
    }).toStrictEqual({
      planContrastFailures: 0,
      starterContrastFailures: [],
    });
  });

  it("handles default Table headers, light-column Table headers, and translucent rgba surfaces on dark paper", async () => {
    const doc = {
      kind: "blocks" as const,
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "tbl-default",
                  props: {
                    headerRow: true,
                    rows: [
                      [{ text: "Plan" }, { text: "Price" }],
                      [{ text: "Pro" }, { text: "$29" }],
                    ],
                  },
                  type: "table" as const,
                },
              ],
              id: "c-default",
              props: {},
              width: 100,
            },
          ],
          id: "r-default",
          props: {},
        },
        {
          columns: [
            {
              blocks: [
                {
                  id: "tbl-light-col",
                  props: {
                    headerBackgroundColor: "#f4f4f5",
                    headerRow: true,
                    rows: [
                      [{ text: "Item" }, { text: "Qty" }],
                      [{ text: "Seat" }, { text: "3" }],
                    ],
                  },
                  type: "table" as const,
                },
              ],
              id: "c-light",
              props: { backgroundColor: "#ffffff" },
              width: 100,
            },
          ],
          id: "r-light-col",
          props: {},
        },
        {
          columns: [
            {
              blocks: [
                {
                  id: "txt-translucent",
                  props: {
                    content: {
                      content: [
                        {
                          content: [
                            { text: "Translucent tint", type: "text" as const },
                          ],
                          type: "paragraph" as const,
                        },
                      ],
                      type: "doc" as const,
                    },
                  },
                  type: "text" as const,
                },
              ],
              id: "c-tint",
              props: { backgroundColor: "rgba(255, 255, 255, 0.1)" },
              width: 100,
            },
          ],
          id: "r-tint",
          props: {},
        },
      ],
      settings: {
        backgroundColor: "#f4f4f5",
        fontFamily: "Arial, sans-serif",
        language: "en",
        preheader: "Contrast edge cases",
        width: 600,
      },
      version: 7 as const,
    };

    const [darkOnlyProblems, darkWithTextProblems] = await Promise.all([
      checkEmail(
        applyBrandToDocument(doc, { emailBackgroundColor: "#111113" })
      ),
      checkEmail(
        applyBrandToDocument(doc, {
          emailBackgroundColor: "#111113",
          textColor: "#f4f4f5",
        })
      ),
    ]);

    expect({
      darkOnlyContrast: darkOnlyProblems
        .filter((p) => p.code === "low-text-contrast")
        .map((p) => `${p.blockId}:${p.field}`),
      darkWithTextContrast: darkWithTextProblems
        .filter((p) => p.code === "low-text-contrast")
        .map((p) => `${p.blockId}:${p.field}`),
    }).toStrictEqual({
      darkOnlyContrast: [],
      darkWithTextContrast: [],
    });
  });

  const dualBrandDoc = {
    kind: "blocks" as const,
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "btn-cta",
                props: {
                  backgroundColor: "#18181b",
                  href: "https://example.com",
                  label: "Continue",
                },
                type: "button" as const,
              },
              {
                id: "div-accent",
                props: { color: "#18181b" },
                type: "divider" as const,
              },
              {
                id: "txt-accent",
                props: {
                  color: "#18181b",
                  content: {
                    content: [
                      {
                        content: [
                          { text: "Accent text", type: "text" as const },
                        ],
                        type: "paragraph" as const,
                      },
                    ],
                    type: "doc" as const,
                  },
                },
                type: "text" as const,
              },
              {
                id: "vid-accent",
                props: {
                  color: "#18181b",
                  label: "Watch",
                  url: "https://example.com/video",
                },
                type: "video" as const,
              },
            ],
            id: "c-main",
            props: {},
            width: 100,
          },
        ],
        id: "r-main",
        props: {},
      },
    ],
    settings: {
      backgroundColor: "#f4f4f5",
      fontFamily: "Arial, sans-serif",
      style: {
        buttonBackgroundColor: "#18181b",
        linkColor: "#18181b",
        textColor: "#3f3f46",
      },
      width: 600,
    },
    version: 7 as const,
  };

  it("applies separate buttonBackgroundColor and linkColor across starters, documents, and rows", () => {
    const dualDoc = applyBrandToDocument(dualBrandDoc, {
      buttonBackgroundColor: "#facc15",
      linkColor: "#0f766e",
    });
    const dualStarter = applyBrand(welcomeEmail, {
      buttonBackgroundColor: "#facc15",
      linkColor: "#0f766e",
    });
    const dualRow = applyBrandToRow(heroMinimal, {
      buttonBackgroundColor: "#facc15",
      linkColor: "#0f766e",
    });
    const linkOnlyRow = applyBrandToRow(heroMinimal, {
      linkColor: "#0f766e",
    });

    const [btn, div, txt, vid] = dualDoc.rows[0]?.columns[0]?.blocks ?? [];
    const dualRowCta = dualRow.row.columns[0]?.blocks.find(
      (b) => b.type === "button"
    );

    expect({
      btn: btn?.type === "button" ? btn.props : undefined,
      divColor: div?.type === "divider" ? div.props.color : undefined,
      docStyle: dualDoc.settings.style,
      dualRowCta:
        dualRowCta?.type === "button"
          ? {
              bg: dualRowCta.props.backgroundColor,
              color: dualRowCta.props.color,
            }
          : undefined,
      dualRowInherits: dualRow.inheritsEmailStyle,
      dualStarterStyle: dualStarter.email.settings.style,
      linkOnlyRowInherits: linkOnlyRow.inheritsEmailStyle,
      txtColor: txt?.type === "text" ? txt.props.color : undefined,
      vidColor: vid?.type === "video" ? vid.props.color : undefined,
    }).toMatchObject({
      btn: { backgroundColor: "#facc15", color: "#111113" },
      divColor: "#0f766e",
      docStyle: { buttonBackgroundColor: "#facc15", linkColor: "#0f766e" },
      dualRowCta: { bg: "#facc15", color: "#111113" },
      dualRowInherits: false,
      dualStarterStyle: {
        buttonBackgroundColor: "#facc15",
        linkColor: "#0f766e",
      },
      linkOnlyRowInherits: heroMinimal.inheritsEmailStyle,
      txtColor: "#0f766e",
      vidColor: "#0f766e",
    });
  });

  it("falls back to accentColor per token and enforces color validation and contrast safety", () => {
    const buttonOverrideOnly = applyBrand(welcomeEmail, {
      accentColor: "#0f766e",
      buttonBackgroundColor: "#facc15",
    });
    const linkOverrideOnly = applyBrand(welcomeEmail, {
      accentColor: "#facc15",
      linkColor: "#0f766e",
    });
    const buttonWithoutAccent = applyBrand(welcomeEmail, {
      buttonBackgroundColor: "#facc15",
    });
    const linkWithoutAccent = applyBrand(welcomeEmail, {
      linkColor: "#0f766e",
    });
    const rgbaDual = applyBrandToDocument(dualBrandDoc, {
      accentColor: "#1d4ed8",
      buttonBackgroundColor: "rgba(250, 204, 21, 0.5)",
      linkColor: "rgba(15, 118, 110, 0.95)",
    });
    const lowContrastLightLink = applyBrandToDocument(dualBrandDoc, {
      buttonBackgroundColor: "#facc15",
      linkColor: "#fef08a",
    });
    const lowContrastDarkRgbaLink = applyBrandToDocument(dualBrandDoc, {
      emailBackgroundColor: "#111113",
      linkColor: "rgba(255, 255, 255, 0.2)",
      textColor: "#f4f4f5",
    });

    expect({
      buttonOverride: buttonOverrideOnly.email.settings.style,
      buttonWithoutAccent: buttonWithoutAccent.email.settings.style,
      linkOverride: linkOverrideOnly.email.settings.style,
      linkWithoutAccent: linkWithoutAccent.email.settings.style,
      lowContrastDarkRgbaLink:
        lowContrastDarkRgbaLink.settings.style?.linkColor,
      lowContrastLightLink: lowContrastLightLink.settings.style?.linkColor,
      rgbaDual: rgbaDual.settings.style,
    }).toMatchObject({
      buttonOverride: {
        buttonBackgroundColor: "#facc15",
        linkColor: "#0f766e",
      },
      buttonWithoutAccent: {
        buttonBackgroundColor: "#facc15",
        linkColor: welcomeEmail.email.settings.style?.linkColor,
      },
      linkOverride: {
        buttonBackgroundColor: "#facc15",
        linkColor: "#0f766e",
      },
      linkWithoutAccent: {
        buttonBackgroundColor:
          welcomeEmail.email.settings.style?.buttonBackgroundColor,
        linkColor: "#0f766e",
      },
      lowContrastDarkRgbaLink: "#f4f4f5",
      lowContrastLightLink: "#3f3f46",
      rgbaDual: {
        buttonBackgroundColor: "#1d4ed8",
        linkColor: "rgba(15, 118, 110, 0.95)",
      },
    });
  });

  it("re-brands dual-color documents cleanly without leaving stale linkColor blocks", () => {
    const firstPass = applyBrandToDocument(dualBrandDoc, {
      buttonBackgroundColor: "#111113",
      linkColor: "#0f766e",
    });
    const secondDualPass = applyBrandToDocument(firstPass, {
      buttonBackgroundColor: "#1e40af",
      linkColor: "#b45309",
    });
    const secondSinglePass = applyBrandToDocument(firstPass, {
      accentColor: "#6d28d9",
    });

    const getColors = (doc: typeof dualBrandDoc) => {
      const blocks = doc.rows[0]?.columns[0]?.blocks ?? [];
      return {
        btn: (blocks[0]?.props as { backgroundColor?: string } | undefined)
          ?.backgroundColor,
        div: (blocks[1]?.props as { color?: string } | undefined)?.color,
        style: doc.settings.style,
        txt: (blocks[2]?.props as { color?: string } | undefined)?.color,
        vid: (blocks[3]?.props as { color?: string } | undefined)?.color,
      };
    };

    expect({
      dualLoaded: loadBlocksDocument(secondDualPass).ok,
      secondDual: getColors(secondDualPass),
      secondSingle: getColors(secondSinglePass),
      singleLoaded: loadBlocksDocument(secondSinglePass).ok,
    }).toMatchObject({
      dualLoaded: true,
      secondDual: {
        btn: "#1e40af",
        div: "#b45309",
        style: {
          buttonBackgroundColor: "#1e40af",
          linkColor: "#b45309",
        },
        txt: "#b45309",
        vid: "#b45309",
      },
      secondSingle: {
        btn: "#6d28d9",
        div: "#6d28d9",
        style: {
          buttonBackgroundColor: "#6d28d9",
          linkColor: "#6d28d9",
        },
        txt: "#6d28d9",
        vid: "#6d28d9",
      },
      singleLoaded: true,
    });
  });

  it("matches legacy accentColor output when explicit dual tokens equal accentColor", () => {
    const mismatches = STARTER_EMAILS.flatMap((starter) =>
      (["#0f766e", "#facc15"] as const).flatMap((accent) => {
        const legacy = applyBrand(starter, { accentColor: accent });
        const explicit = applyBrand(starter, {
          accentColor: accent,
          buttonBackgroundColor: accent,
          linkColor: accent,
        });
        return JSON.stringify(legacy) === JSON.stringify(explicit)
          ? []
          : [`${starter.id}:${accent}`];
      })
    );
    expect(mismatches).toStrictEqual([]);
  });
});
