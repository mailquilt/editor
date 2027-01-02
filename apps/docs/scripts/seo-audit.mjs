// Verifies built docs SEO invariants via `blume audit --json` plus targeted
// checks on `_headers` and JSON-LD schema for interactive pages.
import { spawnSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";

const docsDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(docsDir, "dist");
const blumeBin = path.join(
  docsDir,
  "node_modules/.bin",
  process.platform === "win32" ? "blume.cmd" : "blume"
);

const result = spawnSync(blumeBin, ["audit", "--json"], {
  cwd: docsDir,
  encoding: "utf-8",
  maxBuffer: 20 * 1024 * 1024,
});

if (result.error) {
  console.error(`Failed to spawn blume audit: ${result.error.message}`);
  process.exit(1);
}
if (result.signal) {
  console.error(`blume audit terminated by signal ${result.signal}`);
  process.exit(1);
}

const raw = result.stdout ?? "";
const jsonStart = raw.indexOf("{");
if (jsonStart === -1) {
  console.error("blume audit did not emit JSON output.");
  if (result.stderr) {
    console.error(result.stderr);
  }
  process.exit(1);
}

let report;
try {
  report = JSON.parse(raw.slice(jsonStart));
} catch (error) {
  console.error(
    `Failed to parse blume audit JSON output: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
}

if (!Array.isArray(report?.diagnostics)) {
  console.error(
    "blume audit JSON output is missing the expected diagnostics array."
  );
  process.exit(1);
}

const failures = [];

for (const diagnostic of report.diagnostics) {
  const location = String(
    diagnostic.url ?? diagnostic.site ?? diagnostic.file ?? ""
  );
  if (location.includes("/template-assets/")) {
    continue;
  }
  if (diagnostic.severity === "error" || diagnostic.severity === "warning") {
    failures.push(
      `[${diagnostic.severity}] ${diagnostic.code} (${location || "site"}): ${diagnostic.message}`
    );
  }
}

/** Parse Cloudflare `_headers` into route -> header lines (ignoring comments). */
const parseHeadersFile = (text) => {
  const routes = new Map();
  let currentRoute = null;
  for (const rawLine of text.replaceAll("\r\n", "\n").split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    if (/^[ \t]/u.test(rawLine)) {
      if (currentRoute) {
        routes.get(currentRoute).push(trimmed);
      }
    } else {
      currentRoute = trimmed;
      if (!routes.has(currentRoute)) {
        routes.set(currentRoute, []);
      }
    }
  }
  return routes;
};

const headerRoutes = parseHeadersFile(
  readFileSync(path.join(distDir, "_headers"), "utf-8")
);
const templateAssetsRules = headerRoutes.get("/template-assets/*") ?? [];
if (
  !templateAssetsRules.some((rule) =>
    /^X-Robots-Tag:\s*noindex,\s*nofollow$/iu.test(rule)
  )
) {
  failures.push(
    "[error] TEMPLATE_ASSETS_INDEXABLE (dist/_headers): /template-assets/* must set X-Robots-Tag: noindex, nofollow."
  );
}

const rootRules = headerRoutes.get("/*") ?? [];
if (rootRules.some((rule) => /^X-Robots-Tag:.*noindex/iu.test(rule))) {
  failures.push(
    "[error] GLOBAL_NOINDEX (dist/_headers): /* must never set X-Robots-Tag: noindex."
  );
}

const previewHtmlFiles = globSync("template-assets/**/*.preview.html", {
  cwd: distDir,
});
if (previewHtmlFiles.length > 0) {
  failures.push(
    `[error] PREVIEW_HTML_EMITTED (dist/template-assets): Expected .preview.txt instead of .preview.html (found ${previewHtmlFiles.length} file(s)).`
  );
}

const notFoundHtml = readFileSync(path.join(distDir, "404.html"), "utf-8");
if (
  !/<meta\s+(?:content=["'][^"']*noindex[^"']*["']\s+name=["']robots["']|name=["']robots["']\s+content=["'][^"']*noindex[^"']*["'])/iu.test(
    notFoundHtml
  )
) {
  failures.push(
    "[error] NOT_FOUND_INDEXABLE (dist/404.html): 404.html must include <meta name='robots' content='noindex'>."
  );
}

const hasType = (node, expected) => {
  const rawType = node?.["@type"];
  return Array.isArray(rawType)
    ? rawType.includes(expected)
    : rawType === expected;
};

for (const route of [
  "convert",
  "convert/beefree-to-html",
  "convert/mjml-to-html",
  "convert/unlayer-to-html",
  "playground",
  "tools/email-checker",
  "tools/html-to-text",
]) {
  const html = readFileSync(path.join(distDir, route, "index.html"), "utf-8");
  const scripts = [
    ...html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>(?<json>[\s\S]*?)<\/script>/giu
    ),
  ];
  const webApps = [];
  for (const match of scripts) {
    const body = match.groups?.json?.trim();
    if (!body) {
      failures.push(
        `[error] EMPTY_JSONLD (/${route}): Empty application/ld+json script tag.`
      );
      continue;
    }
    try {
      const parsed = JSON.parse(body);
      const nodes = Array.isArray(parsed["@graph"])
        ? parsed["@graph"]
        : [parsed];
      webApps.push(...nodes.filter((node) => hasType(node, "WebApplication")));
    } catch (error) {
      failures.push(
        `[error] INVALID_JSONLD (/${route}): ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  if (webApps.length === 0) {
    failures.push(
      `[error] MISSING_WEBAPP_SCHEMA (/${route}): Expected a WebApplication JSON-LD node.`
    );
  } else if (webApps.some((node) => !node.offers)) {
    failures.push(
      `[error] WEBAPP_MISSING_OFFERS (/${route}): WebApplication JSON-LD must include offers.`
    );
  }
}

if (failures.length > 0) {
  console.error(`Docs SEO audit failed with ${failures.length} issue(s):`);
  for (const failure of failures) {
    console.error(`  ${failure}`);
  }
  process.exit(1);
}

console.log(
  "Docs SEO audit passed (0 errors/warnings across site pages, _headers and WebApplication schema verified)."
);
