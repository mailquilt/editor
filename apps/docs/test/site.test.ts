import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { starterEmail as fromJavaScript } from "../docs/_quick-start/starter-email.js";
import { starterEmail as fromTypeScript } from "../docs/_quick-start/starter-email.ts";
import { pageLastModified, pagePublished } from "../site/last-modified.ts";
import { paintHtml, paintJson } from "../site/paint.ts";
import { syncStarterEmails } from "../site/starter-emails.ts";

const repoRoot = path.join(import.meta.dirname, "../../..");

describe("docs site Node checks", () => {
  it("paintJson and paintHtml do not match unclosed merge tags across syntax spans", () => {
    const paintedJson = paintJson({
      first: "hello {{open",
      second: "close}} world",
    });
    assert.equal(paintedJson.includes('<span class="t">'), false);

    const paintedHtml = paintHtml("<p>{{open</p><p>close}}</p>");
    assert.equal(paintedHtml.includes('<span class="t">'), false);
  });

  it("pageLastModified and pagePublished return undefined in a git repository with no commits", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "mailquilt-empty-repo-"));
    const previous = process.cwd();
    try {
      execFileSync("git", ["init"], { cwd: dir });
      await mkdir(path.join(dir, "apps", "docs", "pages"), { recursive: true });
      await writeFile(
        path.join(dir, "apps", "docs", "pages", "index.astro"),
        "---\n---\n"
      );
      process.chdir(dir);
      assert.equal(pageLastModified("/"), undefined);
      assert.equal(pagePublished("/"), undefined);
    } finally {
      process.chdir(previous);
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("syncStarterEmails keeps JS/TS starter emails in sync and recreates missing files", async () => {
    assert.deepEqual(syncStarterEmails({ check: true }), []);
    assert.deepEqual(fromTypeScript, fromJavaScript);

    const dir = await mkdtemp(path.join(os.tmpdir(), "mailquilt-starters-"));
    try {
      await writeFile(
        path.join(dir, "starter-email.js"),
        "export const starterEmail = { version: 4 };\n"
      );
      assert.deepEqual(syncStarterEmails({ check: true, quickStartDir: dir }), [
        "starter-email.ts",
      ]);
      assert.deepEqual(
        syncStarterEmails({ check: false, quickStartDir: dir }),
        []
      );
      assert.deepEqual(
        syncStarterEmails({ check: true, quickStartDir: dir }),
        []
      );
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("every CDN URL in the docs and READMEs names the editor's or renderer's version", () => {
    const versions = {
      editor: JSON.parse(
        readFileSync(
          path.join(repoRoot, "packages/editor/package.json"),
          "utf-8"
        )
      ).version as string,
      renderer: JSON.parse(
        readFileSync(
          path.join(repoRoot, "packages/renderer/package.json"),
          "utf-8"
        )
      ).version as string,
    };
    const files = globSync(
      [
        "PROJECT.md",
        "README.md",
        "apps/docs/docs/**/*",
        "packages/*/README.md",
        "skills/**/*",
      ],
      { cwd: repoRoot, withFileTypes: true }
    ).filter((each) => each.isFile());

    const urls = files.flatMap((each) => {
      const file = path.join(each.parentPath, each.name);
      return [
        ...readFileSync(file, "utf-8").matchAll(
          /\/@mailquilt\/(?<pkg>editor|renderer)@(?<named>\d[^/\s]*)\//gu
        ),
      ].map((match) => {
        const pkg = match.groups?.pkg as keyof typeof versions;
        return {
          expected: versions[pkg],
          file: path.relative(repoRoot, file),
          found: match.groups?.named,
          package: `@mailquilt/${pkg}`,
        };
      });
    });

    assert.ok(urls.some((url) => url.package === "@mailquilt/editor"));
    assert.ok(urls.some((url) => url.package === "@mailquilt/renderer"));
    assert.deepEqual(
      urls.filter((url) => url.found !== url.expected),
      []
    );
  });

  it("active docs pages avoid retired 0.3 promises and duplicate HostFont rows", () => {
    const mdxFiles = globSync("apps/docs/docs/**/*.mdx", {
      cwd: repoRoot,
      withFileTypes: true,
    }).filter((each) => each.isFile());

    const staleFraming: string[] = [];
    const retiredMainOrZeroThree =
      /(?:on `main`|Meets on `main`|Version 0\.3 of the editor|covers `<mailquilt-editor>` and `<mailquilt-shell>`, version 0\.3|doesn't meet in 0\.3)/iu;
    for (const each of mdxFiles) {
      const file = path.join(each.parentPath, each.name);
      const lines = readFileSync(file, "utf-8").split("\n");
      for (const [index, line] of lines.entries()) {
        if (retiredMainOrZeroThree.test(line)) {
          staleFraming.push(
            `${path.relative(repoRoot, file)}:${index + 1}: ${line.trim()}`
          );
        }
      }
    }
    assert.deepEqual(staleFraming, []);

    const apiPath = path.join(repoRoot, "apps/docs/docs/api.mdx");
    const hostFontRows = readFileSync(apiPath, "utf-8")
      .split("\n")
      .filter((line) => /^\|\s*`HostFont`\s*\|/u.test(line));
    assert.equal(hostFontRows.length, 1);
    assert.ok(hostFontRows[0]?.includes("@mailquilt/editor"));
  });
});
