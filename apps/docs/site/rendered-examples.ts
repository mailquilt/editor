// The example emails, rendered when the site is built by the same renderer a
// server would use, and filled with sample values for their previews. Static
// JSON and HTML files are emitted under public/example-assets/ so the Examples
// pages and Markdown mirrors stay lightweight instead of embedding data: URIs.
import { mkdir, rm, writeFile } from "node:fs/promises";

import { loadDocument } from "@mailquilt/core";
import { MERGE_TAG } from "@mailquilt/core/internal";
import { renderEmail } from "@mailquilt/renderer";

// The one the sending page teaches, which escapes each value as it fills it.
import { fillMergeTags } from "../docs/_code/fill-merge-tags.js";
import { examples } from "./examples";

interface RenderedExampleBundle {
  readonly html: string;
  readonly json: string;
  readonly slug: string;
}

const renderedBundles = await Promise.all(
  examples.map(async ({ document, sample, ...example }) => {
    const loaded = loadDocument(document);
    if (!loaded.ok) {
      throw new Error(
        `The ${example.name} example doesn't load: ${loaded.reason}`
      );
    }
    const json = `${JSON.stringify(document, null, 2)}\n`;
    const html = await renderEmail(document);
    // From the export, where every tag is written as {{name}}, and filled.
    const tags = [...new Set(html.match(new RegExp(MERGE_TAG.source, "gu")))];
    let preview: string;
    try {
      preview = fillMergeTags(html, sample);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `The ${example.name} example can't be previewed: ${reason}`,
        { cause: error }
      );
    }
    return {
      bundle: {
        html,
        json,
        slug: example.slug,
      } satisfies RenderedExampleBundle,
      item: {
        ...example,
        document,
        download: `/example-assets/${example.slug}.json`,
        html,
        htmlDownload: `/example-assets/${example.slug}.html`,
        preview,
        tags,
      },
    };
  })
);

export const renderedExamples = renderedBundles.map(({ item }) => item);

export type RenderedExample = (typeof renderedExamples)[number];

/** Writes static JSON and HTML files for every example email into `public/example-assets/`. */
export const writeExampleAssets = async (publicDir: URL): Promise<void> => {
  const assetsDir = new URL("example-assets/", publicDir);
  await rm(assetsDir, { force: true, recursive: true });
  await mkdir(assetsDir, { recursive: true });
  await Promise.all(
    renderedBundles.flatMap(({ bundle }) => [
      writeFile(new URL(`${bundle.slug}.json`, assetsDir), bundle.json),
      writeFile(new URL(`${bundle.slug}.html`, assetsDir), bundle.html),
    ])
  );
};
