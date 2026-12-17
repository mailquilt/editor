import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import {
  compareSemver,
  findLeftoverChangesets,
  findMajorChangesets,
  findPublishedBumps,
  verifyPackIntegrity,
} from "./release-checks.mjs";

const withTempDir = (run) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mailquilt-release-checks-"));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};

const writeJson = (filePath, data) => {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
};

const writeText = (filePath, text) => {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, text);
};

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf-8" });

const initGitRepo = (cwd) => {
  git(cwd, "init", "-b", "main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
};

const commitAll = (cwd, message) => {
  git(cwd, "add", "-A");
  git(cwd, "commit", "-m", message);
};

const CI_PLAYWRIGHT_SCRIPT = (() => {
  const ciYaml = readFileSync(
    path.join(import.meta.dirname, "..", "workflows", "ci.yml"),
    "utf-8"
  );
  const match =
    /- id: version\r?\n\s+run: \|\r?\n(?<body>(?:[ \t]+.*\r?\n)+?)\s+echo "version=\$version"/u.exec(
      ciYaml
    );
  if (!match?.groups?.body) {
    throw new Error("Could not locate playwright version step in ci.yml");
  }
  return match.groups.body.replaceAll(/^ {10}/gmu, "");
})();

const isExitOne = (err) =>
  Boolean(
    err && typeof err === "object" && "status" in err && err.status === 1
  );

const runPlaywrightVersionSnippet = (lockfileText) =>
  withTempDir((dir) => {
    writeText(path.join(dir, "pnpm-lock.yaml"), lockfileText);
    return execFileSync(
      "bash",
      [
        "-euo",
        "pipefail",
        "-c",
        `${CI_PLAYWRIGHT_SCRIPT}\nprintf '%s' "$version"`,
      ],
      { cwd: dir, encoding: "utf-8" }
    );
  });

describe("compareSemver", () => {
  it("orders numeric versions and prereleases", () => {
    assert.ok(compareSemver("0.4.0", "0.3.0") > 0);
    assert.ok(compareSemver("0.3.0", "0.4.0") < 0);
    assert.equal(compareSemver("0.3.0", "0.3.0"), 0);
    assert.ok(compareSemver("0.10.0", "0.9.0") > 0);
    assert.ok(compareSemver("1.0.0", "1.0.0-alpha.1") > 0);
    assert.ok(compareSemver("1.0.0-alpha.2", "1.0.0-alpha.1") > 0);
    assert.ok(compareSemver("1.0.0-10", "1.0.0-2") > 0);
    assert.ok(compareSemver("1.0.0-alpha", "1.0.0-1") > 0);
    assert.equal(compareSemver("1.0.0+build.1", "1.0.0+build.2"), 0);
  });
});

describe("findPublishedBumps", () => {
  it("detects published bumps and new packages while ignoring private, reverted, deleted, unchanged, and uncommitted edits", () => {
    withTempDir((dir) => {
      initGitRepo(dir);
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.3.0",
      });
      writeJson(path.join(dir, "packages/install-checks/package.json"), {
        name: "@repo/install-checks",
        private: true,
        version: "0.0.0",
      });
      writeJson(path.join(dir, "packages/reverted/package.json"), {
        name: "@mailquilt/reverted",
        version: "0.4.0",
      });
      writeJson(path.join(dir, "packages/editor/package.json"), {
        description: "before",
        name: "@mailquilt/editor",
        version: "0.3.0",
      });
      writeJson(path.join(dir, "packages/old/package.json"), {
        name: "@mailquilt/old",
        version: "0.3.0",
      });
      commitAll(dir, "initial");

      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.4.0",
      });
      writeJson(path.join(dir, "packages/install-checks/package.json"), {
        name: "@repo/install-checks",
        private: true,
        version: "0.1.0",
      });
      writeJson(path.join(dir, "packages/reverted/package.json"), {
        name: "@mailquilt/reverted",
        version: "0.3.0",
      });
      writeJson(path.join(dir, "packages/editor/package.json"), {
        description: "after",
        name: "@mailquilt/editor",
        version: "0.3.0",
      });
      rmSync(path.join(dir, "packages/old"), { force: true, recursive: true });
      writeJson(path.join(dir, "packages/new-pkg/package.json"), {
        name: "@mailquilt/new-pkg",
        version: "0.1.0",
      });
      commitAll(dir, "mixed package changes");

      // Uncommitted edits revert core and bump editor in the working tree.
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.3.0",
      });
      writeJson(path.join(dir, "packages/editor/package.json"), {
        description: "after",
        name: "@mailquilt/editor",
        version: "0.4.0",
      });

      assert.deepEqual(findPublishedBumps("HEAD^", dir), [
        "@mailquilt/core",
        "@mailquilt/new-pkg",
      ]);
    });
  });

  it("returns empty when only private, reverted, or non-version edits occur", () => {
    withTempDir((dir) => {
      initGitRepo(dir);
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.4.0",
      });
      writeJson(path.join(dir, "packages/install-checks/package.json"), {
        name: "@repo/install-checks",
        private: true,
        version: "0.0.0",
      });
      commitAll(dir, "initial");
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.3.0",
      });
      writeJson(path.join(dir, "packages/install-checks/package.json"), {
        name: "@repo/install-checks",
        private: true,
        version: "0.1.0",
      });
      commitAll(dir, "no published bumps");

      assert.deepEqual(findPublishedBumps("HEAD^", dir), []);
    });
  });
});

describe("findMajorChangesets", () => {
  it("allows minor, patch, empty frontmatter, and prose mentioning major on 0.x", () => {
    withTempDir((dir) => {
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.3.0",
      });
      writeText(
        path.join(dir, ".changeset/minor-and-prose.md"),
        '---\n"@mailquilt/core": minor\n  # "@mailquilt/core": major\n---   \n\nWait until a major version.\n'
      );
      writeText(
        path.join(dir, ".changeset/patch.md"),
        '---\n"@mailquilt/core": patch\n---\n\nFix bug.\n'
      );
      writeText(
        path.join(dir, ".changeset/flow-minor.md"),
        '---\n{"@mailquilt/core":"minor"}\n---\n\nFlow minor.\n'
      );
      writeText(path.join(dir, ".changeset/empty.md"), "---\n---\n");
      writeText(
        path.join(dir, ".changeset/README.md"),
        '---\n"@mailquilt/core": major\n---\n'
      );

      assert.deepEqual(findMajorChangesets(dir), []);
    });
  });

  it("rejects major bumps in changeset frontmatter while any published package is on 0.x", () => {
    withTempDir((dir) => {
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "0.3.0",
      });
      writeText(
        path.join(dir, ".changeset/breaking.md"),
        '---\n"@mailquilt/core": major\n---\n\nBreaking change.\n'
      );
      writeText(
        path.join(dir, ".changeset/flow-breaking.md"),
        '---\n{"@mailquilt/core":"major"}\n---\n\nFlow breaking change.\n'
      );

      assert.deepEqual(findMajorChangesets(dir), [
        ".changeset/breaking.md",
        ".changeset/flow-breaking.md",
      ]);
    });
  });

  it("allows major bumps once all published packages are 1.0.0 or higher", () => {
    withTempDir((dir) => {
      writeJson(path.join(dir, "packages/core/package.json"), {
        name: "@mailquilt/core",
        version: "1.0.0",
      });
      writeText(
        path.join(dir, ".changeset/next-major.md"),
        '---\n"@mailquilt/core": major\n---\n\nNext major.\n'
      );

      assert.deepEqual(findMajorChangesets(dir), []);
    });
  });
});

describe("findLeftoverChangesets", () => {
  it("reports tracked changeset markdown files while ignoring README.md", () => {
    withTempDir((dir) => {
      initGitRepo(dir);
      writeText(path.join(dir, ".changeset/README.md"), "# Changesets\n");
      writeText(
        path.join(dir, ".changeset/leftover.md"),
        '---\n"@mailquilt/core": patch\n---\n\nLeftover.\n'
      );
      commitAll(dir, "add changeset");

      assert.deepEqual(findLeftoverChangesets(dir), [".changeset/leftover.md"]);

      rmSync(path.join(dir, ".changeset/leftover.md"));
      commitAll(dir, "consume changeset");

      assert.deepEqual(findLeftoverChangesets(dir), []);
    });
  });
});

const sha256Integrity = (content) =>
  `sha256-${createHash("sha256").update(content).digest("base64")}`;

describe("verifyPackIntegrity", () => {
  it("accepts tarballs whose SHA-256 matches publish-plan.json", () => {
    withTempDir((dir) => {
      const bytes = Buffer.from("fake-tarball-content");
      writeFileSync(path.join(dir, "core-0.4.0.tgz"), bytes);
      writeJson(path.join(dir, "publish-plan.json"), {
        plan: [
          [
            {
              kind: "publish",
              name: "@mailquilt/core",
              tarball: {
                integrity: sha256Integrity(bytes),
                path: "core-0.4.0.tgz",
              },
              version: "0.4.0",
            },
          ],
        ],
        version: 1,
      });

      assert.doesNotThrow(() => verifyPackIntegrity(dir));
    });
  });

  it("rejects a tampered tarball whose SHA-256 does not match", () => {
    withTempDir((dir) => {
      const original = Buffer.from("original-tarball");
      const tampered = Buffer.from("tampered-tarball");
      writeFileSync(path.join(dir, "core-0.4.0.tgz"), tampered);
      writeJson(path.join(dir, "publish-plan.json"), {
        plan: [
          [
            {
              kind: "publish",
              name: "@mailquilt/core",
              tarball: {
                integrity: sha256Integrity(original),
                path: "core-0.4.0.tgz",
              },
              version: "0.4.0",
            },
          ],
        ],
        version: 1,
      });

      assert.throws(() => verifyPackIntegrity(dir), /integrity mismatch/iu);
    });
  });

  it("rejects missing tarballs, invalid integrity strings, and path traversal", () => {
    withTempDir((dir) => {
      writeJson(path.join(dir, "publish-plan.json"), {
        plan: [
          [
            {
              kind: "publish",
              name: "@mailquilt/core",
              tarball: {
                integrity: "sha256-abc",
                path: "missing.tgz",
              },
              version: "0.4.0",
            },
          ],
        ],
        version: 1,
      });
      assert.throws(() => verifyPackIntegrity(dir), /missing|ENOENT/iu);
    });

    withTempDir((dir) => {
      const bytes = Buffer.from("content");
      writeFileSync(path.join(dir, "core-0.4.0.tgz"), bytes);
      writeJson(path.join(dir, "publish-plan.json"), {
        plan: [
          [
            {
              kind: "publish",
              name: "@mailquilt/core",
              tarball: {
                integrity: "md5-invalid",
                path: "core-0.4.0.tgz",
              },
              version: "0.4.0",
            },
          ],
        ],
        version: 1,
      });
      assert.throws(
        () => verifyPackIntegrity(dir),
        /missing tarball metadata/iu
      );
    });

    withTempDir((dir) => {
      const packDir = path.join(dir, "pack");
      const outside = path.join(dir, "outside.tgz");
      const bytes = Buffer.from("outside-content");
      mkdirSync(packDir, { recursive: true });
      writeFileSync(outside, bytes);
      writeJson(path.join(packDir, "publish-plan.json"), {
        plan: [
          [
            {
              kind: "publish",
              name: "@mailquilt/core",
              tarball: {
                integrity: sha256Integrity(bytes),
                path: "../outside.tgz",
              },
              version: "0.4.0",
            },
          ],
        ],
        version: 1,
      });
      assert.throws(
        () => verifyPackIntegrity(packDir),
        /escapes pack directory/iu
      );
    });
  });
});

describe("playwright version extraction", () => {
  it("extracts plain, peer-suffixed, and prerelease semver versions", () => {
    assert.equal(
      runPlaywrightVersionSnippet("  '@playwright/test@1.65.1':\n"),
      "1.65.1"
    );
    assert.equal(
      runPlaywrightVersionSnippet("  '@playwright/test@1.65.1(foo@1.0.0)':\n"),
      "1.65.1"
    );
    assert.equal(
      runPlaywrightVersionSnippet(
        "  '@playwright/test@1.65.1-beta.1(foo@1.0.0)':\n"
      ),
      "1.65.1-beta.1"
    );
  });

  it("rejects missing, multiple, and non-semver versions", () => {
    assert.throws(
      () => runPlaywrightVersionSnippet("  'vitest@4.0.0':\n"),
      isExitOne
    );
    assert.throws(
      () =>
        runPlaywrightVersionSnippet(
          "  '@playwright/test@1.65.1':\n  '@playwright/test@1.66.0':\n"
        ),
      isExitOne
    );
    assert.throws(
      () => runPlaywrightVersionSnippet("  '@playwright/test@not-a-semver':\n"),
      isExitOne
    );
  });
});

describe("release-pack workflow dependencies", () => {
  it("depends directly on every main-push CI job and excludes skipped PR-only ancestors", () => {
    const ciYaml = readFileSync(
      path.join(import.meta.dirname, "..", "workflows", "ci.yml"),
      "utf-8"
    );
    const match =
      /\n {2}release-pack:\r?\n[\s\S]*?\n {4}needs:\s*(?<needs>\[[\s\S]*?\])/u.exec(
        ciYaml
      );
    assert.ok(match?.groups?.needs, "Could not locate release-pack needs");
    const needs = new Set(
      match.groups.needs
        .replaceAll(/[[\]\s]/gu, "")
        .split(",")
        .filter(Boolean)
    );

    assert.equal(needs.has("ci"), false);
    assert.equal(needs.has("browsers-pr-smoke"), false);
    for (const requiredJob of [
      "prepare",
      "check",
      "node-22",
      "docs",
      "install-checks",
      "browsers-chromium",
      "browsers-full",
    ]) {
      assert.ok(
        needs.has(requiredJob),
        `Expected release-pack.needs to include ${requiredJob}`
      );
    }
  });
});
