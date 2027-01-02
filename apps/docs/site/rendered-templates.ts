// Build-time renderer and static asset emitter for @mailquilt/templates.
// Emits static .json, .html, and .preview.txt files under public/template-assets/
// so /templates stays lightweight (~25 KB HTML), never hits Cloudflare's HTML
// redirect/script-injection pipeline for iframe previews, and scales cleanly as
// more Starter emails and Saved Rows are added.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";

import { createEmail, loadBlocksDocument } from "@mailquilt/core";
import type { BlocksDocument, Row } from "@mailquilt/core";
import { MERGE_TAG } from "@mailquilt/core/internal";
import { renderEmail } from "@mailquilt/renderer";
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
import { pageLastModified } from "./last-modified";
import { emailShape, htmlSize } from "./measure";
import { SITE_URL } from "./project";

const slugFromExport = (name: string) =>
  name
    .replaceAll(/(?<left>[a-z0-9])(?<right>[A-Z])/gu, "$<left>-$<right>")
    .replaceAll(/[^a-zA-Z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "")
    .toLowerCase();

/** Sample values from TEMPLATE_MERGE_TAGS for realistic gallery previews. */
const TEMPLATE_SAMPLES: Record<string, string> = Object.fromEntries(
  TEMPLATE_MERGE_TAGS.map(({ name, sample }) => [name, sample ?? name])
);

const starterCategoryLabel = new Map(
  STARTER_EMAIL_CATEGORIES.map(({ id, label }) => [id, label])
);

const savedRowCategoryLabel = new Map(
  SAVED_ROW_CATEGORIES.map(({ id, label }) => [id, label])
);

export interface TemplateTagSample {
  readonly sample: string;
  readonly tag: string;
}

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
  readonly pageUrl?: string;
  readonly previewUrl: string;
  readonly rowWidths: readonly (readonly number[])[];
  readonly shape: string;
  readonly size: string;
  readonly slug: string;
  readonly tags: readonly string[];
  readonly tagSamples: readonly TemplateTagSample[];
}

interface RenderedAssetBundle {
  readonly html: string;
  readonly item: TemplateGalleryItem;
  readonly json: string;
  readonly preview: string;
}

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
        buttonBackgroundColor: "#18181b",
        buttonBorderRadius: 6,
        emailBackgroundColor: "#ffffff",
        linkColor: "#18181b",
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
  const tagSamples: TemplateTagSample[] = tags.map((tag) => {
    const key = tag.slice(2, -2).trim();
    return {
      sample: TEMPLATE_SAMPLES[key] ?? key,
      tag,
    };
  });
  // Preview payloads are emitted as .preview.txt and injected into /templates
  // sandboxed iframes via srcdoc (never fetched as .html URLs).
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
      pageUrl: kind === "starter" ? `/templates/${slug}` : undefined,
      previewUrl: `/template-assets/${folder}/${slug}.preview.txt`,
      rowWidths: normalized.rows.map((r) => r.columns.map((c) => c.width)),
      shape: emailShape(normalized),
      size: htmlSize(html),
      slug,
      tags,
      tagSamples,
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
        STARTER_EMAILS.map((item: TemplateStarterEmail) =>
          renderBundle({
            category: item.category,
            categoryLabel:
              starterCategoryLabel.get(item.category) ?? item.category,
            description: item.description,
            document: item.email as unknown as BlocksDocument,
            exportName: item.exportName,
            kind: "starter",
            name: item.name,
          })
        )
      ),
      Promise.all(
        SAVED_ROWS.map((item: TemplateSavedRow) =>
          renderBundle({
            category: item.category,
            categoryLabel:
              savedRowCategoryLabel.get(item.category) ?? item.category,
            description: item.description,
            document: wrapSavedRowDocument(item),
            exportName: item.exportName,
            kind: "row",
            name: item.name,
          })
        )
      ),
    ]).then(([starters, rows]) => ({ rows, starters }));
  }
  return cachedBundles;
};

/** Writes all static JSON, HTML, and `.preview.txt` assets into `public/template-assets/`. */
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
  const previewHtmlById: ReadonlyMap<string, string> = new Map(
    [...starters, ...rows].map(({ item, preview }) => [
      `${item.kind}-${item.slug}`,
      preview,
    ])
  );
  return {
    previewHtmlById,
    rowCategories: SAVED_ROW_CATEGORIES,
    rows: rows.map((entry) => entry.item),
    starterCategories: STARTER_EMAIL_CATEGORIES,
    starters: starters.map((entry) => entry.item),
  };
};

const formatSitemapLastmod = (iso: string | undefined): string => {
  if (!iso) {
    return "";
  }
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime())
    ? ""
    : `<lastmod>${parsed.toISOString().slice(0, 10)}</lastmod>`;
};

/**
 * Adds the dynamically generated `/templates/<slug>` Starter email routes to
 * Blume's emitted `sitemap.xml` (Blume's static custom-page scanner skips
 * `[param]` routes). Preserves existing entries and alphabetical URL ordering.
 */
export const appendStarterPagesToSitemap = async (distDir: URL) => {
  const sitemapPath = new URL("sitemap.xml", distDir);
  let xml: string;
  try {
    xml = await readFile(sitemapPath, "utf-8");
  } catch {
    return;
  }
  if (!xml.includes("</urlset>")) {
    return;
  }

  const { starters } = await getRenderedBundles();
  const existingBlocks = xml.match(/ {2}<url>[\s\S]*?<\/url>/gu) ?? [];
  const seenLocs = new Set(
    existingBlocks
      .map((block) => /<loc>(?<loc>[^<]+)<\/loc>/u.exec(block)?.groups?.loc)
      .filter((loc): loc is string => Boolean(loc))
  );

  const nextBlocks = [...existingBlocks];
  const lastmod = formatSitemapLastmod(pageLastModified("/templates/_"));
  for (const { item } of starters) {
    const route = `/templates/${item.slug}`;
    const loc = `${SITE_URL}${route}`;
    if (seenLocs.has(loc)) {
      continue;
    }
    seenLocs.add(loc);
    nextBlocks.push(`  <url><loc>${loc}</loc>${lastmod}</url>`);
  }

  nextBlocks.sort();
  const openMatch = /^[\s\S]*?<urlset\b[^>]*>/u.exec(xml);
  if (!openMatch) {
    return;
  }
  const updated = `${openMatch[0]}\n${nextBlocks.join("\n")}\n</urlset>\n`;
  await writeFile(sitemapPath, updated, "utf-8");
};
