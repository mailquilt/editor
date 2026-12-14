// Build-time renderer and static asset emitter for @mailquilt/templates.
// Emits static .json, .html, and .preview.html files under public/template-assets/
// so /templates stays lightweight (~25 KB HTML) and scales cleanly as more
// Starter emails and Saved Rows are added.
import { mkdir, rm, writeFile } from "node:fs/promises";

import { createEmail, loadBlocksDocument } from "@mailquilt/core";
import type { BlocksDocument, Row } from "@mailquilt/core";
import { MERGE_TAG } from "@mailquilt/core/internal";
import { renderEmail } from "@mailquilt/renderer";
import * as templatesPkg from "@mailquilt/templates";
import {
  SAVED_ROW_CATEGORIES,
  SAVED_ROWS,
  STARTER_EMAIL_CATEGORIES,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";
import type {
  TemplateSavedRow,
  TemplateStarterEmail,
} from "@mailquilt/templates";

import { fillMergeTags } from "../docs/_code/fill-merge-tags.js";
import { art } from "./example-art";
import { emailShape, htmlSize } from "./measure";

const slugFromExport = (name: string) =>
  name
    .replaceAll(/(?<left>[a-z0-9])(?<right>[A-Z])/gu, "$<left>-$<right>")
    .replaceAll(/[^a-zA-Z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "")
    .toLowerCase();

const camelFromName = (name: string) =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+(?<next>.)/gu, (...args) => {
      const groups = args.at(-1) as { next?: string } | undefined;
      return (groups?.next ?? "").toUpperCase();
    })
    .replaceAll(/[^a-zA-Z0-9]/gu, "");

/** Reverse lookup from exported template object -> exact named export identifier. */
const EXPORT_NAMES = new Map<unknown, string>();
for (const [key, value] of Object.entries(templatesPkg)) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    key !== "default"
  ) {
    EXPORT_NAMES.set(value, key);
  }
}

/** Sample values from TEMPLATE_MERGE_TAGS, with offline SVG data URIs for media tags. */
const TEMPLATE_SAMPLES: Record<string, string> = {
  ...Object.fromEntries(
    TEMPLATE_MERGE_TAGS.map(({ name, sample }) => [name, sample ?? name])
  ),
  hero_image_url: art.workspace,
  video_thumbnail_url: art.folders,
};

const starterCategoryLabel = new Map(
  STARTER_EMAIL_CATEGORIES.map(({ id, label }) => [id, label])
);

const savedRowCategoryLabel = new Map(
  SAVED_ROW_CATEGORIES.map(({ id, label }) => [id, label])
);

export interface TemplateGalleryItem {
  readonly category: string;
  readonly categoryLabel: string;
  readonly description: string;
  readonly exportName: string;
  readonly htmlUrl: string;
  readonly importCode: string;
  readonly jsonUrl: string;
  readonly kind: "row" | "starter";
  readonly name: string;
  readonly previewUrl: string;
  readonly rowWidths: readonly (readonly number[])[];
  readonly shape: string;
  readonly size: string;
  readonly slug: string;
  readonly tags: readonly string[];
}

interface RenderedAssetBundle {
  readonly html: string;
  readonly item: TemplateGalleryItem;
  readonly json: string;
  readonly preview: string;
}

const SAVED_ROW_DESCRIPTIONS: Record<string, string> = {
  ctaBannerDark:
    "High-contrast dark band with headline, copy, and primary button.",
  ctaBannerSoft:
    "Light tinted callout card for secondary promotions or prompts.",
  featureGridThreeCol:
    "Three equal columns that stack cleanly on phone screens.",
  featureGridTwoCol:
    "Two balanced feature columns with icons, headings, and copy.",
  footerDark: "Dark legal footer with unsubscribe link and company address.",
  footerLight: "Light legal footer with unsubscribe link and company address.",
  founderSignOff: "Personal closing note with sender name and role.",
  headerMinimal: "Single-row brand wordmark for clean transactional emails.",
  headerWithNav: "Brand wordmark paired with right-aligned navigation links.",
  heroCentered: "Centered headline, lead copy, and primary action button.",
  heroSplit:
    "Two-column opening with copy on the left and visual on the right.",
  pricingHighlight:
    "Focused plan card with price callout, feature list, and CTA.",
  socialBar: "Centered row of social profile links with email-safe icons.",
  statStrip: "Three-column metrics row for key numbers and short labels.",
  testimonialQuote: "Customer quote block with attribution and subtle framing.",
  videoCard: "Linked video thumbnail with play button and supporting caption.",
};

const wrapSavedRowDocument = (row: TemplateSavedRow): BlocksDocument => {
  const base = createEmail();
  return {
    ...base,
    rows: [row.row as unknown as Row],
    settings: {
      ...base.settings,
      backgroundColor: "#f4f4f5",
      language: "en",
      preheader: `${row.name} Saved Row preview`,
      style: {
        buttonBackgroundColor: "#111113",
        buttonBorderRadius: 6,
        emailBackgroundColor: "#ffffff",
        textColor: "#18181b",
      },
    },
  };
};

const renderBundle = async ({
  category,
  categoryLabel,
  description,
  document,
  exportName,
  kind,
  name,
}: {
  category: string;
  categoryLabel: string;
  description: string;
  document: BlocksDocument;
  exportName: string;
  kind: "row" | "starter";
  name: string;
}): Promise<RenderedAssetBundle> => {
  const loaded = loadBlocksDocument(document);
  if (!loaded.ok) {
    throw new Error(
      `Template "${exportName}" failed validation: ${loaded.reason}`
    );
  }
  const normalized = loaded.document;
  const slug = slugFromExport(exportName);
  const folder = kind === "starter" ? "starters" : "rows";
  const json = `${JSON.stringify(normalized, null, 2)}\n`;
  const html = await renderEmail(normalized);
  const tags = [...new Set(html.match(new RegExp(MERGE_TAG.source, "gu")))];
  const preview = fillMergeTags(html, TEMPLATE_SAMPLES);

  return {
    html,
    item: {
      category,
      categoryLabel,
      description,
      exportName,
      htmlUrl: `/template-assets/${folder}/${slug}.html`,
      importCode: `import { ${exportName} } from "@mailquilt/templates";`,
      jsonUrl: `/template-assets/${folder}/${slug}.json`,
      kind,
      name,
      previewUrl: `/template-assets/${folder}/${slug}.preview.html`,
      rowWidths: normalized.rows.map((r) => r.columns.map((c) => c.width)),
      shape: emailShape(normalized),
      size: htmlSize(html),
      slug,
      tags,
    },
    json,
    preview,
  };
};

let cachedBundles: Promise<{
  readonly rows: readonly RenderedAssetBundle[];
  readonly starters: readonly RenderedAssetBundle[];
}> | null = null;

const getRenderedBundles = () => {
  if (!cachedBundles) {
    cachedBundles = Promise.all([
      Promise.all(
        STARTER_EMAILS.map((item: TemplateStarterEmail) => {
          const exportName = EXPORT_NAMES.get(item) ?? camelFromName(item.name);
          return renderBundle({
            category: item.category,
            categoryLabel:
              starterCategoryLabel.get(item.category) ?? item.category,
            description: item.description,
            document: item.email as unknown as BlocksDocument,
            exportName,
            kind: "starter",
            name: item.name,
          });
        })
      ),
      Promise.all(
        SAVED_ROWS.map((item: TemplateSavedRow) => {
          const exportName = EXPORT_NAMES.get(item) ?? camelFromName(item.name);
          const label =
            savedRowCategoryLabel.get(item.category) ?? item.category;
          return renderBundle({
            category: item.category,
            categoryLabel: label,
            description:
              SAVED_ROW_DESCRIPTIONS[exportName] ??
              "Reusable email row ready to drop into any template.",
            document: wrapSavedRowDocument(item),
            exportName,
            kind: "row",
            name: item.name,
          });
        })
      ),
    ]).then(([starters, rows]) => ({ rows, starters }));
  }
  return cachedBundles;
};

/** Writes all static JSON, HTML, and preview HTML assets into `public/template-assets/`. */
export const writeTemplateAssets = async (publicDir: URL) => {
  const { rows, starters } = await getRenderedBundles();
  const rootDir = new URL("template-assets/", publicDir);
  await rm(rootDir, { force: true, recursive: true });
  await mkdir(new URL("starters/", rootDir), { recursive: true });
  await mkdir(new URL("rows/", rootDir), { recursive: true });

  const all = [...starters, ...rows];
  await Promise.all(
    all.flatMap(({ html, item, json, preview }) => [
      writeFile(new URL(`.${item.jsonUrl}`, publicDir), json),
      writeFile(new URL(`.${item.htmlUrl}`, publicDir), html),
      writeFile(new URL(`.${item.previewUrl}`, publicDir), preview),
    ])
  );
};

export const getTemplateGalleryData = async () => {
  const { rows, starters } = await getRenderedBundles();
  return {
    rowCategories: SAVED_ROW_CATEGORIES,
    rows: rows.map((entry) => entry.item),
    starterCategories: STARTER_EMAIL_CATEGORIES,
    starters: starters.map((entry) => entry.item),
  };
};
