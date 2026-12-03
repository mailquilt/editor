import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const SEMVER_PATTERN =
  /^(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?<patch>0|[1-9]\d*)(?:-(?<pre>[0-9A-Za-z.-]+))?(?:\+.*)?$/u;
const DIRECT_PACKAGE_MANIFEST = /^packages\/[^/]+\/package\.json$/u;
const NUMERIC_PART = /^\d+$/u;

const parseSemver = (version) => {
  const match = SEMVER_PATTERN.exec(version);
  if (!match?.groups) {
    throw new Error(`Invalid semver version: ${version}`);
  }
  const { major, minor, patch, pre } = match.groups;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: pre ? pre.split(".") : [],
  };
};

const compareIdentifiers = (left, right) => {
  if (left === right) {
    return 0;
  }
  const leftNumeric = NUMERIC_PART.test(left);
  const rightNumeric = NUMERIC_PART.test(right);
  if (leftNumeric && rightNumeric) {
    return Number(left) - Number(right);
  }
  if (leftNumeric !== rightNumeric) {
    // Numeric prerelease identifiers have lower precedence than non-numeric.
    return leftNumeric ? -1 : 1;
  }
  return left < right ? -1 : 1;
};

const comparePrerelease = (left, right) => {
  if (left.length === 0 && right.length === 0) {
    return 0;
  }
  if (left.length === 0 || right.length === 0) {
    return left.length === 0 ? 1 : -1;
  }
  const count = Math.max(left.length, right.length);
  for (let index = 0; index < count; index += 1) {
    const aPart = left[index];
    const bPart = right[index];
    if (aPart === undefined) {
      return -1;
    }
    if (bPart === undefined) {
      return 1;
    }
    const diff = compareIdentifiers(aPart, bPart);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
};

/**
 * Compares two semver version strings, returning > 0 when `a > b`, < 0 when
 * `a < b`, and 0 when equal (ignoring build metadata).
 */
export const compareSemver = (a, b) => {
  const parsedA = parseSemver(a);
  const parsedB = parseSemver(b);
  if (parsedA.major !== parsedB.major) {
    return parsedA.major - parsedB.major;
  }
  if (parsedA.minor !== parsedB.minor) {
    return parsedA.minor - parsedB.minor;
  }
  if (parsedA.patch !== parsedB.patch) {
    return parsedA.patch - parsedB.patch;
  }
  return comparePrerelease(parsedA.prerelease, parsedB.prerelease);
};

const readJson = (filePath) => JSON.parse(readFileSync(filePath, "utf-8"));

const readWorkspacePackages = (cwd) => {
  const packagesDir = path.join(cwd, "packages");
  if (!existsSync(packagesDir)) {
    return [];
  }
  return readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(packagesDir, entry.name, "package.json"))
    .filter((manifestPath) => existsSync(manifestPath))
    .map((manifestPath) => readJson(manifestPath));
};

const readGitJson = (cwd, revSpec) => {
  try {
    const content = execFileSync("git", ["show", revSpec], {
      cwd,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return JSON.parse(content);
  } catch {
    return null;
  }
};

const isBumpedPublishedManifest = (baseRef, relPath, cwd) => {
  const fullPath = path.join(cwd, relPath);
  if (!existsSync(fullPath)) {
    return;
  }
  const headPkg = readJson(fullPath);
  if (headPkg.private === true || typeof headPkg.version !== "string") {
    return;
  }
  const basePkg = readGitJson(cwd, `${baseRef}:${relPath}`);
  if (!basePkg || basePkg.private === true) {
    return headPkg.name;
  }
  if (
    typeof basePkg.version === "string" &&
    compareSemver(headPkg.version, basePkg.version) > 0
  ) {
    return headPkg.name;
  }
};

/**
 * Returns the names of non-private packages under `packages/*` whose version
 * rose between `baseRef` and `HEAD`.
 */
export const findPublishedBumps = (baseRef, cwd = process.cwd()) => {
  const diffOutput = execFileSync(
    "git",
    ["diff", "--name-only", baseRef, "HEAD", "--", "packages/*/package.json"],
    { cwd, encoding: "utf-8" }
  );
  const changedFiles = diffOutput
    .split("\n")
    .map((line) => line.trim())
    .filter((relPath) => DIRECT_PACKAGE_MANIFEST.test(relPath));

  const bumped = [];
  for (const relPath of changedFiles) {
    const pkgName = isBumpedPublishedManifest(baseRef, relPath, cwd);
    if (pkgName) {
      bumped.push(pkgName);
    }
  }
  return bumped;
};

const loadChangesetParser = () => {
  const rootRequire = createRequire(import.meta.url);
  const cliPkg = rootRequire.resolve("@changesets/cli/package.json");
  const cliRequire = createRequire(cliPkg);
  const mod = cliRequire("@changesets/parse");
  return mod.default ?? mod;
};

/**
 * Returns `.changeset/*.md` paths (excluding README.md) whose parsed
 * releases specify a `major` bump while any published package is still on `0.x`.
 */
export const findMajorChangesets = (cwd = process.cwd()) => {
  const published = readWorkspacePackages(cwd).filter(
    (pkg) => pkg.private !== true && typeof pkg.version === "string"
  );
  const onZeroX = published.some((pkg) => parseSemver(pkg.version).major === 0);
  if (!onZeroX) {
    return [];
  }

  const changesetDir = path.join(cwd, ".changeset");
  if (!existsSync(changesetDir)) {
    return [];
  }
  const files = readdirSync(changesetDir)
    .filter((name) => name.endsWith(".md") && name !== "README.md")
    .toSorted();
  if (files.length === 0) {
    return [];
  }

  const parseChangeset = loadChangesetParser();
  const offending = [];
  for (const fileName of files) {
    const content = readFileSync(path.join(changesetDir, fileName), "utf-8");
    const { releases } = parseChangeset(content);
    if (releases.some((release) => release.type === "major")) {
      offending.push(`.changeset/${fileName}`);
    }
  }
  return offending;
};

/**
 * Returns tracked `.changeset/*.md` files (excluding README.md) that remain
 * committed in the repository.
 */
export const findLeftoverChangesets = (cwd = process.cwd()) => {
  const output = execFileSync(
    "git",
    ["ls-files", "--", ".changeset/*.md", ":!.changeset/README.md"],
    { cwd, encoding: "utf-8" }
  );
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
};

/**
 * Exercises `pnpm changeset pack --from-publish-plan` into a temporary directory
 * for every non-private workspace package and validates the generated tarballs.
 */
export const verifyPack = (cwd = process.cwd()) => {
  const published = readWorkspacePackages(cwd).filter(
    (pkg) => pkg.private !== true && typeof pkg.version === "string"
  );
  if (published.length === 0) {
    throw new Error("Expected at least one non-private package to pack.");
  }

  const planEntries = published.map((pkg) => ({
    access: pkg.publishConfig?.access ?? "public",
    kind: "publish",
    name: pkg.name,
    tag: "latest",
    version: pkg.version,
  }));

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "mailquilt-pack-"));
  try {
    const planFile = path.join(tempDir, "plan.json");
    const outDir = path.join(tempDir, "out");
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      planFile,
      `${JSON.stringify({ plan: [planEntries], version: 1 }, null, 2)}\n`
    );

    execFileSync(
      "pnpm",
      [
        "changeset",
        "pack",
        "--from-publish-plan",
        planFile,
        "--out-dir",
        outDir,
      ],
      { cwd, stdio: "inherit" }
    );

    const packedManifest = readJson(path.join(outDir, "publish-plan.json"));
    if (packedManifest.version !== 1 || !Array.isArray(packedManifest.plan)) {
      throw new Error("Invalid publish-plan.json produced by changeset pack.");
    }
    const packedReleases = packedManifest.plan
      .flat()
      .filter((entry) => entry.kind === "publish");
    const byName = new Map(packedReleases.map((entry) => [entry.name, entry]));

    for (const expected of planEntries) {
      const actual = byName.get(expected.name);
      const tarballPath = actual?.tarball?.path;
      const integrity = actual?.tarball?.integrity;
      if (
        !tarballPath ||
        typeof integrity !== "string" ||
        !integrity.startsWith("sha256-")
      ) {
        throw new Error(
          `Packed release missing tarball metadata for ${expected.name}`
        );
      }
      const fullTarball = path.join(outDir, tarballPath);
      if (statSync(fullTarball).size === 0) {
        throw new Error(`Packed tarball is empty for ${expected.name}`);
      }
    }
  } finally {
    rmSync(tempDir, { force: true, recursive: true });
  }
};

const runCli = (args) => {
  const [command, argument] = args;
  if (command === "bumped") {
    if (!argument) {
      throw new Error("Usage: release-checks.mjs bumped <base-ref>");
    }
    const bumped = findPublishedBumps(argument);
    if (bumped.length > 0) {
      process.stdout.write(`${bumped.join("\n")}\n`);
    }
    return;
  }
  if (command === "check-no-major") {
    const offending = findMajorChangesets();
    for (const file of offending) {
      console.error(
        `::error::${file}: major changesets are not allowed while packages are on 0.x (use minor for breaking changes; see PROJECT.md §14)`
      );
    }
    if (offending.length > 0) {
      process.exitCode = 1;
    }
    return;
  }
  if (command === "leftover") {
    const leftover = findLeftoverChangesets();
    if (leftover.length > 0) {
      process.stdout.write(`${leftover.join("\n")}\n`);
    }
    return;
  }
  if (command === "verify-pack") {
    verifyPack();
    return;
  }
  console.error(
    "Usage: release-checks.mjs <bumped <base-ref> | check-no-major | leftover | verify-pack>"
  );
  process.exitCode = 1;
};

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  runCli(process.argv.slice(2));
}
