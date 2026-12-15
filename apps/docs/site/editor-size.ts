import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { gzipSync } from "node:zlib";

/** The CDN build, which sits beside the build the package's name resolves to. */
const findCdnBuild = () =>
  path.join(
    path.dirname(createRequire(import.meta.url).resolve("@mailquilt/editor")),
    "cdn"
  );

const gzipped = (file: string) => gzipSync(readFileSync(file)).byteLength;

const STATIC_IMPORT_RE =
  /(?:import|export)[^"'`]*?from\s*["'`](?<from>\.[^"'`]+)["'`]|import\s*["'`](?<side>\.[^"'`]+)["'`]/gu;

/** Collects every file reachable by static ESM imports from `entry`. */
const collectEagerFiles = (directory: string, entry: string): Set<string> => {
  const visited = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (visited.has(file)) {
      continue;
    }
    visited.add(file);
    const full = path.join(directory, file);
    const code = readFileSync(full, "utf-8");
    for (const match of code.matchAll(STATIC_IMPORT_RE)) {
      const specifier = match.groups?.from ?? match.groups?.side;
      if (!specifier) {
        continue;
      }
      const next = path.relative(
        directory,
        path.resolve(path.dirname(full), specifier)
      );
      if (!next.startsWith("..") && !visited.has(next)) {
        queue.push(next);
      }
    }
  }
  return visited;
};

/**
 * What a page downloads for the editor, gzipped, measured from this build so the
 * site never quotes an old number. `editor` is everything the editor downloads
 * eagerly on load; `renderer` is the lazy email HTML compiler fetched on Check
 * or export; `htmlMode` is the lazy Full HTML mode bundle fetched only when
 * entering Full HTML mode.
 */
export const editorSize = () => {
  const directory = findCdnBuild();
  const jsFiles = readdirSync(directory).filter((file) => file.endsWith(".js"));
  const sizes = new Map(
    jsFiles.map((file) => [file, gzipped(path.join(directory, file))])
  );
  const rendererFile = jsFiles.find((file) => file.startsWith("compile-html-"));
  const htmlModeFile = jsFiles.find((file) => file.startsWith("html-mode-"));
  const htmlCodeFile = jsFiles.find((file) =>
    file.startsWith("html-code-editor-")
  );
  if (
    rendererFile === undefined ||
    htmlModeFile === undefined ||
    htmlCodeFile === undefined
  ) {
    throw new Error(
      `Expected compile-html, html-mode, and html-code-editor chunks in ${directory}. Has the build changed?`
    );
  }
  const eagerFiles = collectEagerFiles(directory, "index.js");
  let editor = 0;
  for (const file of eagerFiles) {
    editor += sizes.get(file) ?? 0;
  }
  const extraLazyBytes = (entries: readonly string[]) => {
    const extra = new Set<string>();
    for (const entry of entries) {
      for (const file of collectEagerFiles(directory, entry)) {
        if (!eagerFiles.has(file)) {
          extra.add(file);
        }
      }
    }
    let total = 0;
    for (const file of extra) {
      total += sizes.get(file) ?? 0;
    }
    return total;
  };
  return {
    editor,
    htmlMode: extraLazyBytes([htmlModeFile, htmlCodeFile]),
    renderer: extraLazyBytes([rendererFile]),
  };
};
