// When each page under pages/ last changed, including shared components and
// data files it composes.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const git = (args: string[], cwd: string) =>
  execFileSync("git", args, { cwd, encoding: "utf-8" }).trim();

/** The site's folder in the repo, wherever the build runs from inside it. */
const SITE_IN_REPO = "apps/docs";

const PAGE_DEPENDENCIES: Record<string, readonly string[]> = {
  "/404": ["components/finale.astro"],
  "/blog": [
    "components/inline-text.astro",
    "site/blog-data.ts",
    "site/editor-size.ts",
    "site/inline-markup.ts",
    "site/measure.ts",
    "site/project.ts",
  ],
  "/changelog": [
    "components/inline-text.astro",
    "site/changelog-data.ts",
    "site/inline-markup.ts",
    "site/project.ts",
  ],
  "/compare": [
    "components/choose-mailquilt.astro",
    "components/compare-table.astro",
    "site/core-facts.ts",
    "site/package-facts.ts",
    "site/project.ts",
  ],
  "/convert": [
    "components/convert-workbench.astro",
    "site/convert-bench.ts",
    "site/converter.ts",
    "site/copy-button.ts",
    "site/measure.ts",
    "site/paint.ts",
    "site/playground-handoff.ts",
  ],
  "/tools": ["site/copy-button.ts", "site/project.ts"],
  "/tools/email-checker": [
    "site/copy-button.ts",
    "site/dark-sim.ts",
    "site/email-checker-page.ts",
    "site/email-checker.ts",
    "site/playground-handoff.ts",
  ],
  "/tools/html-to-text": [
    "site/copy-button.ts",
    "site/email-checker.ts",
    "site/html-to-text-page.ts",
    "site/html-to-text.ts",
  ],
  "/index": [
    "components/finale.astro",
    "components/home",
    "docs/_quick-start/cdn/index.html",
    "docs/_quick-start/react-vite/src/editor.tsx",
    "docs/_quick-start/plain-js/main.js",
    "public/editor-small.webp",
    "public/editor.webp",
    "site/copy-button.ts",
    "site/core-facts.ts",
    "site/editor-facts.ts",
    "site/editor-size.ts",
    "site/home-email.ts",
    "site/home-page.ts",
    "site/measure.ts",
    "site/package-facts.ts",
    "site/paint.ts",
    "site/palette.ts",
    "site/project.ts",
    "site/site-theme.ts",
    "styles/home.css",
  ],
  "/playground": [
    "components/playground.tsx",
    "site/editor-facts.ts",
    "site/playground-handoff.ts",
    "site/rich-text.ts",
    "site/site-theme.ts",
  ],
  "/templates": [
    "components/playground-note.astro",
    "site/copy-button.ts",
    "site/measure.ts",
    "site/rendered-templates.ts",
    "site/templates-bench.ts",
  ],
  "/why": ["site/core-facts.ts", "site/package-facts.ts", "site/project.ts"],
};

const dependenciesFor = (name: string): readonly string[] => {
  if (name.startsWith("/blog/")) {
    return [
      "components/blog-post-page.astro",
      "components/inline-text.astro",
      "site/blog-data.ts",
      "site/editor-size.ts",
      "site/inline-markup.ts",
      "site/measure.ts",
      "site/project.ts",
    ];
  }
  if (name.startsWith("/compare/")) {
    return [
      "components/choose-mailquilt.astro",
      "components/compare-table.astro",
      "components/versus.astro",
      "site/core-facts.ts",
      "site/editor-size.ts",
      "site/measure.ts",
      "site/package-facts.ts",
      "site/project.ts",
    ];
  }
  if (name.startsWith("/templates/")) {
    return [
      "site/copy-button.ts",
      "site/measure.ts",
      "site/playground-handoff.ts",
      "site/project.ts",
      "site/rendered-templates.ts",
      "site/template-detail.ts",
    ];
  }
  if (name.startsWith("/solutions/")) {
    return [
      "components/finale.astro",
      "components/solution-page.astro",
      "site/copy-button.ts",
      "site/project.ts",
    ];
  }
  if (name.startsWith("/convert/")) {
    return PAGE_DEPENDENCIES["/convert"] ?? [];
  }
  return PAGE_DEPENDENCIES[name] ?? [];
};

const resolvePageFile = (root: string, name: string): string | undefined => {
  if (name.startsWith("/templates/")) {
    const templateSlug = path.join(
      SITE_IN_REPO,
      "pages",
      "templates",
      "[slug].astro"
    );
    return existsSync(path.join(root, templateSlug)) ? templateSlug : undefined;
  }
  const direct = path.join(SITE_IN_REPO, "pages", `${name}.astro`);
  if (existsSync(path.join(root, direct))) {
    return direct;
  }
  const nestedIndex = path.join(SITE_IN_REPO, "pages", name, "index.astro");
  if (existsSync(path.join(root, nestedIndex))) {
    return nestedIndex;
  }
  return undefined;
};

/**
 * The date of the last commit that changed the page served at `route`, such as
 * `/compare/unlayer`, or any of the components and data it composes. Undefined
 * outside a git checkout, in a shallow one, for a file not yet committed, and
 * for an address with no file of its own, as the not-found page has in
 * `blume dev`.
 */
export const pageLastModified = (route: string) => {
  const name = route.replace(/\/$/u, "") || "/index";
  let root: string;
  try {
    root = git(["rev-parse", "--show-toplevel"], process.cwd());
  } catch {
    return;
  }
  const file = resolvePageFile(root, name);
  if (!file) {
    return;
  }
  // A shallow clone has one commit, which `git log` gives for every file.
  try {
    if (git(["rev-parse", "--is-shallow-repository"], root) === "true") {
      return;
    }
    const paths = [
      file,
      ...dependenciesFor(name).map((dependency) =>
        path.join(SITE_IN_REPO, dependency)
      ),
    ];
    return (
      git(["log", "-1", "--format=%cI", "--", ...paths], root) || undefined
    );
  } catch {
    // Missing commits or git errors leave the page undated.
  }
};

/**
 * The date of the git commit that first added the page served at `route`,
 * following renames. Undefined outside a git checkout, in a shallow one, or
 * for an uncommitted file.
 */
export const pagePublished = (route: string) => {
  const name = route.replace(/\/$/u, "") || "/index";
  let root: string;
  try {
    root = git(["rev-parse", "--show-toplevel"], process.cwd());
  } catch {
    return;
  }
  const file = resolvePageFile(root, name);
  if (!file) {
    return;
  }
  try {
    if (git(["rev-parse", "--is-shallow-repository"], root) === "true") {
      return;
    }
    const output = git(
      ["log", "--diff-filter=A", "--follow", "--format=%cI", "--", file],
      root
    );
    const lines = output.split("\n").filter(Boolean);
    return lines.at(-1) || undefined;
  } catch {
    // Missing commits or git errors leave the page undated.
  }
};
