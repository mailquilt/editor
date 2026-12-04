// Writes mjml-browser-licenses.txt: the licenses of the packages mjml-browser
// bundles into its own file, which the CDN build passes on. The bundle doesn't
// say which those are, so they're found from MJML's build for the browser:
// every package `mjml` can reach, less those it leaves out, plus the webpack
// Node polyfills and mjml-browser's own dependencies. That can list a package
// it doesn't use, but never misses one. MJML's dependencies install afresh, so
// a version, and its license text, can be newer than the one bundled. Run it
// when mjml-browser changes version:
// node scripts/mjml-browser-licenses.ts
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { licenseOf } from "../licenses.ts";

// Webpack 4 Node polyfills bundled into mjml-browser alongside its own
// manifest dependencies (html-minifier-terser, buffer, path-browserify, process).
// Pin major/minor ranges matching webpack 4's node-libs-browser (specifically
// stream-browserify 2.x / readable-stream 2.x, which pulls in isarray and
// process-nextick-args).
const WEBPACK_POLYFILLS: Record<string, string> = {
  "core-util-is": "^1.0.2",
  events: "^3.0.0",
  inherits: "^2.0.3",
  isarray: "~1.0.0",
  "os-browserify": "^0.3.0",
  "process-nextick-args": "^2.0.0",
  "readable-stream": "^2.3.8",
  "safe-buffer": "^5.1.2",
  setimmediate: "^1.0.5",
  "stream-browserify": "^2.0.2",
  string_decoder: "~1.1.1",
  "timers-browserify": "^2.0.0",
  "util-deprecate": "^1.0.1",
};

const LEFT_OUT = new Set([
  "cheerio",
  "cosmiconfig",
  "cssnano-preset-lite",
  "htmlnano",
  "terser",
  "undici",
]);

interface DependencyManifest {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

/**
 * Dependency names a package may import, distinguishing required `dependencies`
 * from optional and peer dependencies.
 */
export const declaredDependenciesOf = (manifest: DependencyManifest) => {
  const required = new Set(Object.keys(manifest.dependencies ?? {}));
  const all = [
    ...new Set([
      ...required,
      ...Object.keys(manifest.optionalDependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
    ]),
  ];
  return { all, required };
};

const packageName = (specifier: string) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

const scriptsIn = (directory: string): string[] =>
  readdirSync(directory).flatMap((name) => {
    const file = path.join(directory, name);
    if (name === "node_modules") {
      return [];
    }
    if (statSync(file).isDirectory()) {
      return scriptsIn(file);
    }
    return /\.[cm]?js$/u.test(name) ? [file] : [];
  });

/** Packages named in its scripts that it depends on: what a bundler follows. */
export const importsOf = (root: string, dependencies: string[]) => {
  const wanted = new Set(dependencies);
  const found = new Set<string>();
  for (const file of scriptsIn(root)) {
    const source = readFileSync(file, "utf-8");
    for (const { groups } of source.matchAll(
      /(?:\b(?:require(?:\.resolve)?|import)\s*\(\s*|\b(?:from|import)\b\s*)["'](?<specifier>[^"'.][^"']*)["']/gu
    )) {
      const name = packageName(groups?.specifier ?? "");
      if (wanted.has(name)) {
        found.add(name);
      }
    }
  }
  return found;
};

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  // The renderer is what depends on it.
  const fromRenderer = createRequire(
    createRequire(import.meta.url).resolve("@mailquilt/renderer/package.json")
  );
  const mjmlBrowser = JSON.parse(
    readFileSync(fromRenderer.resolve("mjml-browser/package.json"), "utf-8")
  ) as { dependencies?: Record<string, string>; version: string };
  const { version } = mjmlBrowser;

  // From its webpack.config.js: what it starts from, the polyfills it adds, and
  // what it leaves out or replaces with an empty stand-in.
  const STARTS = [
    ...new Set([
      "mjml-core",
      "mjml-preset-core",
      "mjml-validator",
      ...Object.keys(mjmlBrowser.dependencies ?? {}),
      ...Object.keys(WEBPACK_POLYFILLS),
    ]),
  ];

  const workspace = mkdtempSync(path.join(tmpdir(), "mjml-browser-"));
  try {
    writeFileSync(
      path.join(workspace, "package.json"),
      JSON.stringify({
        dependencies: {
          ...WEBPACK_POLYFILLS,
          mjml: version,
          ...mjmlBrowser.dependencies,
        },
      })
    );
    execFileSync(
      process.platform === "win32" ? "npm.cmd" : "npm",
      ["install", "--ignore-scripts", "--no-audit", "--no-fund"],
      {
        cwd: workspace,
        shell: process.platform === "win32",
        stdio: "inherit",
      }
    );

    /** As Node finds it from `from`: in the nearest node_modules that has it. */
    const locate = (name: string, from: string) => {
      for (let directory = from; ; directory = path.dirname(directory)) {
        const root = path.join(directory, "node_modules", name);
        if (existsSync(root)) {
          return root;
        }
        if (directory === workspace) {
          return;
        }
      }
    };

    const reached = new Set<string>();
    const queue = STARTS.map((name) => ({
      from: workspace,
      name,
      required: true,
    }));
    for (let next = queue.shift(); next; next = queue.shift()) {
      if (LEFT_OUT.has(next.name)) {
        continue;
      }
      const root = locate(next.name, next.from);
      if (!root) {
        if (next.required) {
          throw new Error(
            `Missing required mjml-browser dependency: ${next.name} (from ${next.from})`
          );
        }
        continue;
      }
      if (!reached.has(root)) {
        reached.add(root);
        const manifest = JSON.parse(
          readFileSync(path.join(root, "package.json"), "utf-8")
        ) as DependencyManifest;
        const { all, required } = declaredDependenciesOf(manifest);
        for (const name of importsOf(root, all)) {
          queue.push({ from: root, name, required: required.has(name) });
        }
      }
    }

    // Copies of one version in two places are listed once.
    const licenses = [...new Set([...reached].map(licenseOf))].toSorted();
    writeFileSync(
      new URL("../mjml-browser-licenses.txt", import.meta.url),
      `Bundled in mjml-browser@${version}:\n\n${licenses.join(
        `\n\n${"-".repeat(72)}\n\n`
      )}\n`
    );
  } finally {
    rmSync(workspace, { force: true, recursive: true });
  }
}
