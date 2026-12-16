import { execFile, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import {
  freshProjectDir,
  freshProjectsDir,
  projectNames,
} from "./fresh-projects.ts";
import type { ProjectName } from "./fresh-projects.ts";

const execFileAsync = promisify(execFile);

const packages = ["core", "renderer", "editor", "importers"];
const here = import.meta.dirname;
/** The code the quick start shows, which each fresh project is built from. */
const quickStart = path.join(
  here,
  "..",
  "..",
  "apps",
  "docs",
  "docs",
  "_quick-start"
);
/** The Shell's examples, each copied into a fresh project as a page of its own. */
const shellExamples = path.join(quickStart, "..", "_shell");
const shellPages = {
  "plain-js": "shell",
  "react-vite": "src",
} as const;
/**
 * The starter email the setup pages show, and each folder whose samples import
 * it from beside them.
 */
const starterEmails = {
  angular: { dirs: ["src/app"], file: "starter-email.ts" },
  cdn: { dirs: ["."], file: "starter-email.js" },
  "plain-js": { dirs: [".", "save", "shell"], file: "starter-email.js" },
  "react-vite": { dirs: ["src"], file: "starter-email.ts" },
  svelte: { dirs: ["src"], file: "starter-email.ts" },
  vue: { dirs: ["src"], file: "starter-email.ts" },
} as const;
/** Read by each project with TypeScript, which its build type-checks. */
const publishedTypes = {
  file: path.join(here, "published-types.ts"),
  into: { "react-vite": "src" },
} as const;
/** The docs' server-side examples, run in Node against the packed packages. */
const serverCode = path.join(quickStart, "..", "_code");
const tarballs = path.join(freshProjectsDir, "tarballs");

const pnpmAsync = async (cwd: string, ...args: string[]) => {
  const { stderr, stdout } = await execFileAsync("pnpm", args, {
    cwd,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (stdout) {
    process.stdout.write(stdout);
  }
  if (stderr) {
    process.stderr.write(stderr);
  }
};

const { devDependencies } = JSON.parse(
  readFileSync(path.join(here, "..", "..", "package.json"), "utf-8")
);
const ownTypeScript = new Set<ProjectName>(["angular", "svelte", "vue"]);
const editorOnlyProjects = new Set<ProjectName>(["angular", "svelte", "vue"]);
const transitiveEditorDeps = [
  "@mailquilt/core",
  "@mailquilt/renderer",
] as const;
/**
 * Angular's build tools have install scripts it builds without, and pnpm 11
 * won't install a package whose scripts are neither allowed nor declined.
 */
const declinedBuilds = [
  "@parcel/watcher",
  "esbuild",
  "lmdb",
  "msgpackr-extract",
];

export const workspaceFor = (
  project: ProjectName,
  packedTarballs: Record<string, string>,
  typescriptVersion = devDependencies.typescript as string
) => {
  const overrides: Record<string, string> = Object.fromEntries(
    Object.entries(packedTarballs).map(([name, file]) => [name, `file:${file}`])
  );
  if (!ownTypeScript.has(project)) {
    overrides.typescript = typescriptVersion;
  }
  return [
    "overrides:",
    ...Object.entries(overrides).map(
      ([name, version]) =>
        `  ${JSON.stringify(name)}: ${JSON.stringify(version)}`
    ),
    ...(project === "angular"
      ? [
          "allowBuilds:",
          ...declinedBuilds.map((name) => `  ${JSON.stringify(name)}: false`),
        ]
      : []),
    "",
  ].join("\n");
};

export interface Listed {
  dependencies?: Record<string, Listed>;
  devDependencies?: Record<string, Listed>;
  resolved?: string;
}

/**
 * Throws unless every package of ours the project installed is the tarball
 * packed here, and for editor-only framework fixtures, that `@mailquilt/core`
 * and `@mailquilt/renderer` are resolved transitively under `@mailquilt/editor`
 * rather than listed directly at the fixture root.
 */
export const verifyInstalledPackages = (
  listed: Listed[],
  dir: string,
  project: ProjectName,
  packedTarballs: Record<string, string>
) => {
  const [root] = listed;
  if (!root) {
    throw new Error(`${dir} produced an empty pnpm dependency list`);
  }

  if (editorOnlyProjects.has(project)) {
    const rootDeps = { ...root.dependencies, ...root.devDependencies };
    const editorDeps = root.dependencies?.["@mailquilt/editor"]?.dependencies;
    for (const dep of transitiveEditorDeps) {
      if (dep in rootDeps) {
        throw new Error(`${dir} must not list ${dep} directly`);
      }
      if (!editorDeps || !(dep in editorDeps)) {
        throw new Error(
          `${dir} did not resolve ${dep} transitively under @mailquilt/editor`
        );
      }
    }
  }

  let verifiedCount = 0;
  const pending = [...listed];
  for (const each of pending) {
    for (const [name, dependency] of Object.entries({
      ...each.dependencies,
      ...each.devDependencies,
    })) {
      const tarball = packedTarballs[name];
      const from = dependency.resolved?.replace(/^file:/u, "");
      if (tarball) {
        if (!from || path.resolve(dir, from) !== tarball) {
          throw new Error(
            `${dir} installed ${name} from ${dependency.resolved}, not ${tarball}`
          );
        }
        verifiedCount += 1;
      }
      pending.push(dependency);
    }
  }

  if (verifiedCount === 0) {
    throw new Error(`${dir} installed no @mailquilt/* packages`);
  }
};

const checkInstalledFromTarballs = async (
  dir: string,
  project: ProjectName,
  packedTarballs: Record<string, string>
) => {
  const { stdout } = await execFileAsync(
    "pnpm",
    ["list", "--json", "--depth", "2"],
    {
      cwd: dir,
      encoding: "utf-8",
      maxBuffer: 16 * 1024 * 1024,
    }
  );
  const listed: Listed[] = JSON.parse(stdout);
  verifyInstalledPackages(listed, dir, project, packedTarballs);
};

const prepareAll = async () => {
  mkdirSync(tarballs, { recursive: true });

  // Packed packages name each other by version, so each is pointed at its
  // tarball, or the install would fetch that version from npm instead.
  const packedEntries = await Promise.all(
    packages.map(async (name) => {
      const { stdout } = await execFileAsync(
        "pnpm",
        ["pack", "--json", "--pack-destination", tarballs],
        {
          cwd: path.join(here, "..", name),
          encoding: "utf-8",
        }
      );
      const { filename } = JSON.parse(stdout) as { filename: string };
      return [`@mailquilt/${name}`, filename] as const;
    })
  );
  const packed: Record<string, string> = Object.fromEntries(packedEntries);

  for (const project of projectNames) {
    const dir = freshProjectDir(project);
    cpSync(path.join(here, "projects", project), dir, { recursive: true });
    cpSync(path.join(quickStart, project), dir, { recursive: true });
    if (project === "plain-js") {
      cpSync(serverCode, path.join(dir, "server"), { recursive: true });
    }
    if (project in shellPages) {
      cpSync(
        path.join(shellExamples, project),
        path.join(dir, shellPages[project as keyof typeof shellPages]),
        { recursive: true }
      );
    }
    if (project in publishedTypes.into) {
      cpSync(
        publishedTypes.file,
        path.join(
          dir,
          publishedTypes.into[project as keyof typeof publishedTypes.into],
          "published-types.ts"
        )
      );
    }
    const { dirs, file } = starterEmails[project];
    for (const each of dirs) {
      cpSync(
        path.join(quickStart, file),
        path.join(dir, each, path.basename(file))
      );
    }
    writeFileSync(
      path.join(dir, "pnpm-workspace.yaml"),
      workspaceFor(project, packed)
    );
    // Keep installs sequential to avoid pnpm global-store lock contention.
    execFileSync("pnpm", ["install", "--prefer-offline"], {
      cwd: dir,
      stdio: "inherit",
    });
  }

  // Verify resolved tarballs and run independent framework builds in parallel.
  await Promise.all(
    projectNames.map(async (project) => {
      const dir = freshProjectDir(project);
      await checkInstalledFromTarballs(dir, project, packed);
      // A page with no bundler has no build step.
      if (project !== "cdn") {
        await pnpmAsync(dir, "run", "build");
      }
    })
  );
};

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  await prepareAll();
}
