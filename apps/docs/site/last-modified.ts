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
  "/compare": [
    "components/choose-mail-quilt.astro",
    "components/compare-table.astro",
    "site/package-facts.ts",
    "site/project.ts",
  ],
  "/examples": [
    "components/example-email.astro",
    "components/playground-note.astro",
    "site/example-art.ts",
    "site/examples.ts",
    "site/rendered-examples.ts",
  ],
  "/index": [
    "components/finale.astro",
    "components/home",
    "docs/_quick-start/cdn/index.html",
    "docs/_quick-start/nextjs/app/editor.tsx",
    "docs/_quick-start/plain-js/main.js",
    "public/editor-small.webp",
    "public/editor.webp",
    "site/core-facts.ts",
    "site/home-email.ts",
    "site/package-facts.ts",
    "site/project.ts",
  ],
  "/playground": ["components/playground.tsx", "site/editor-facts.ts"],
  "/roadmap": [
    "site/core-facts.ts",
    "site/package-facts.ts",
    "site/project.ts",
  ],
  "/why": ["site/package-facts.ts", "site/project.ts"],
};

const dependenciesFor = (name: string): readonly string[] => {
  if (name.startsWith("/compare/")) {
    return [
      "components/choose-mail-quilt.astro",
      "components/compare-table.astro",
      "components/versus.astro",
      "site/package-facts.ts",
      "site/project.ts",
    ];
  }
  if (name.startsWith("/examples/")) {
    return [
      "components/example-email.astro",
      "components/example-page.astro",
      "components/playground-note.astro",
      "site/example-art.ts",
      "site/examples.ts",
      "site/rendered-examples.ts",
    ];
  }
  return PAGE_DEPENDENCIES[name] ?? [];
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
  const file = path.join(SITE_IN_REPO, "pages", `${name}.astro`);
  let root: string;
  try {
    root = git(["rev-parse", "--show-toplevel"], process.cwd());
  } catch {
    return;
  }
  if (!existsSync(path.join(root, file))) {
    return;
  }
  // A shallow clone has one commit, which `git log` gives for every file.
  if (git(["rev-parse", "--is-shallow-repository"], root) === "true") {
    return;
  }
  const paths = [
    file,
    ...dependenciesFor(name).map((dependency) =>
      path.join(SITE_IN_REPO, dependency)
    ),
  ];
  return git(["log", "-1", "--format=%cI", "--", ...paths], root) || undefined;
};
