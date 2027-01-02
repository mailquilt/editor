import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { once } from "node:events";
import { globSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";

import { GMAIL_CLIP_BYTES } from "@mailquilt/renderer";

import { starterEmail as fromJavaScript } from "../docs/_quick-start/starter-email.js";
import { starterEmail as fromTypeScript } from "../docs/_quick-start/starter-email.ts";
import {
  CONVERTER_SAMPLES,
  convertEmailInput,
  MAX_IMPORT_BYTES,
} from "../site/converter.ts";
import { buildPreviewSrcdoc, simulateDarkModeHtml } from "../site/dark-sim.ts";
import {
  checkEmailHtmlInput,
  EMAIL_CHECKER_SAMPLES,
} from "../site/email-checker.ts";
import {
  convertHtmlToPlainText,
  countMergeTags,
  HTML_TO_TEXT_SAMPLES,
} from "../site/html-to-text.ts";
import {
  buildIndexNowPayloads,
  DEFAULT_SITE_URL,
  extractSitemapUrls,
  INDEXNOW_WAIT_ATTEMPTS,
  INDEXNOW_WAIT_INTERVAL_MS,
  parseIndexNowKey,
} from "../site/indexnow.ts";
import { parseInline } from "../site/inline-markup.ts";
import { pageLastModified, pagePublished } from "../site/last-modified.ts";
import {
  formatDisplayHtml,
  paintHtml,
  paintJson,
  paintPrettyHtml,
} from "../site/paint.ts";
import {
  clearPlaygroundDocument,
  peekPlaygroundDocument,
  PLAYGROUND_HANDOFF_KEY,
  stagePlaygroundDocument,
} from "../site/playground-handoff.ts";
import { buildBlogRssXml, buildChangelogRssXml } from "../site/rss-feeds.ts";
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

  it("convertEmailInput converts every built-in sample cleanly and reports errors and warnings", async () => {
    const formats = ["unlayer", "beefree", "mjml", "html"] as const;
    const outcomes = await Promise.all(
      formats.map(async (format) => ({
        format,
        outcome: await convertEmailInput(CONVERTER_SAMPLES[format].source),
      }))
    );
    for (const { format, outcome } of outcomes) {
      assert.equal(outcome.ok, true, `${format} sample should convert`);
      if (outcome.ok) {
        assert.equal(outcome.format, format);
        assert.equal(outcome.blockingProblems.length, 0);
        assert.match(outcome.html, /^<!doctype html>/iu);
      }
    }

    const empty = await convertEmailInput("   ");
    assert.equal(empty.ok, false);
    if (!empty.ok) {
      assert.equal(empty.code, "empty");
    }

    const tooLarge = await convertEmailInput("a".repeat(MAX_IMPORT_BYTES + 1));
    assert.equal(tooLarge.ok, false);
    if (!tooLarge.ok) {
      assert.equal(tooLarge.code, "too-large");
      assert.equal(tooLarge.detail.includes("`"), false);
    }

    const tooLargeWhitespace = await convertEmailInput(
      " ".repeat(MAX_IMPORT_BYTES + 1)
    );
    assert.equal(tooLargeWhitespace.ok, false);
    if (!tooLargeWhitespace.ok) {
      assert.equal(tooLargeWhitespace.code, "too-large");
    }

    const handlebarsAuto = await convertEmailInput(
      "{{#if show}}<table><tr><td>Hi {{first_name}}</td></tr></table>{{/if}}"
    );
    assert.equal(handlebarsAuto.ok, false);
    if (!handlebarsAuto.ok) {
      assert.equal(handlebarsAuto.code, "unknown-format");
    }

    const handlebarsHtml = await convertEmailInput(
      "{{#if show}}<table><tr><td>Hi {{first_name}}</td></tr></table>{{/if}}",
      "html"
    );
    assert.equal(handlebarsHtml.ok, true);
    if (handlebarsHtml.ok) {
      assert.equal(handlebarsHtml.format, "html");
    }

    const badJson = await convertEmailInput('{"body": {"rows": [,]}}');
    assert.equal(badJson.ok, false);
    if (!badJson.ok) {
      assert.equal(badJson.code, "invalid-json");
      assert.match(badJson.detail, /\. Fix the JSON syntax error/u);
    }

    const unknown = await convertEmailInput("plain text without markup");
    assert.equal(unknown.ok, false);
    if (!unknown.ok) {
      assert.equal(unknown.code, "unknown-format");
    }

    const withUnsupported = await convertEmailInput(
      JSON.stringify({
        body: {
          rows: [
            {
              cells: [1],
              columns: [
                {
                  contents: [
                    { type: "text", values: { text: "<p>Hello</p>" } },
                    { type: "timer", values: {} },
                  ],
                },
              ],
            },
          ],
          values: {},
        },
      })
    );
    assert.equal(withUnsupported.ok, true);
    if (withUnsupported.ok) {
      assert.ok(withUnsupported.warnings.length > 0);
    }
  });

  it("playground handoff stages, validates, and consumes a BlocksDocument once", async () => {
    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      removeItem: (key: string) => {
        store.delete(key);
      },
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    const sample = await convertEmailInput(CONVERTER_SAMPLES.unlayer.source);
    assert.equal(sample.ok, true);
    if (!sample.ok) {
      return;
    }

    assert.equal(stagePlaygroundDocument(sample.document, memoryStorage), true);
    // Peek is idempotent (React StrictMode safe) until clearPlaygroundDocument runs.
    assert.deepEqual(peekPlaygroundDocument(memoryStorage), sample.document);
    assert.deepEqual(peekPlaygroundDocument(memoryStorage), sample.document);
    clearPlaygroundDocument(memoryStorage);
    assert.equal(peekPlaygroundDocument(memoryStorage), undefined);

    // Corrupt JSON and schema-invalid payloads are cleared automatically by peek.
    memoryStorage.setItem(PLAYGROUND_HANDOFF_KEY, "{not-valid-json");
    assert.equal(peekPlaygroundDocument(memoryStorage), undefined);
    assert.equal(store.has(PLAYGROUND_HANDOFF_KEY), false);

    memoryStorage.setItem(
      PLAYGROUND_HANDOFF_KEY,
      JSON.stringify({ kind: "blocks", version: 999 })
    );
    assert.equal(peekPlaygroundDocument(memoryStorage), undefined);
    assert.equal(store.has(PLAYGROUND_HANDOFF_KEY), false);

    // Throwing storage is handled safely without crashing.
    const throwingStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    assert.equal(
      stagePlaygroundDocument(sample.document, throwingStorage),
      false
    );
    assert.equal(peekPlaygroundDocument(throwingStorage), undefined);
    clearPlaygroundDocument(throwingStorage);
  });

  it("formatDisplayHtml indents email HTML safely, preserves inline spaces and bare <, and caps nesting depth", () => {
    const formatted = formatDisplayHtml(
      "<!doctype html><html><body><table><tr><td>Hi <strong>{{first_name}}</strong> 2 < 3</td></tr></table></body></html>"
    );
    const lines = formatted.split("\n");
    assert.ok(lines.length >= 6);
    assert.ok(formatted.includes("Hi "));
    assert.ok(formatted.includes("2 < 3"));

    // Pathological unclosed tags cannot allocate unbounded indentation.
    const deeplyNested = formatDisplayHtml("<div>".repeat(2000));
    const maxLeadingSpaces = Math.max(
      ...deeplyNested
        .split("\n")
        .map((line) => line.length - line.trimStart().length)
    );
    assert.equal(maxLeadingSpaces, 64);

    const painted = paintPrettyHtml(
      "<table><tr><td>{{order_id}}</td></tr></table>"
    );
    assert.ok(painted.includes('<span class="t">{{order_id}}</span>'));
  });

  it("declares INDEXNOW_KEY in turbo.json docs#build env and validates/batches IndexNow payloads", () => {
    const turboConfig = JSON.parse(
      readFileSync(path.join(repoRoot, "turbo.json"), "utf-8")
    ) as { tasks?: Record<string, { env?: string[] }> };
    assert.ok(
      turboConfig.tasks?.["docs#build"]?.env?.includes("INDEXNOW_KEY"),
      "turbo.json tasks['docs#build'].env must include INDEXNOW_KEY"
    );

    const projectSource = readFileSync(
      path.join(repoRoot, "apps/docs/site/project.ts"),
      "utf-8"
    );
    assert.ok(
      projectSource.includes(`export const SITE_URL = "${DEFAULT_SITE_URL}";`),
      "DEFAULT_SITE_URL in site/indexnow.ts must match SITE_URL in site/project.ts"
    );
    assert.equal(parseIndexNowKey("test-key-1111"), "test-key-1111");
    assert.equal(parseIndexNowKey("  valid-key-0000  "), "valid-key-0000");
    assert.equal(parseIndexNowKey("short"), null);
    assert.equal(parseIndexNowKey("bad/key/path"), null);
    assert.equal(parseIndexNowKey(undefined), null);

    const urls = extractSitemapUrls(
      `<?xml version="1.0"?>
      <urlset>
        <url><loc>https://editor.mailquilt.com/</loc></url>
        <url><loc>https://editor.mailquilt.com/compare/unlayer?a=1&amp;b=2</loc></url>
        <url><loc>https://editor.mailquilt.com/compare/unlayer?a=1&amp;b=2</loc></url>
        <url><loc>https://other.example.com/ignored</loc></url>
      </urlset>`,
      "https://editor.mailquilt.com///"
    );
    assert.deepEqual(urls, [
      "https://editor.mailquilt.com/",
      "https://editor.mailquilt.com/compare/unlayer?a=1&b=2",
    ]);

    assert.equal(INDEXNOW_WAIT_ATTEMPTS, 24);
    assert.equal(INDEXNOW_WAIT_INTERVAL_MS, 20_000);

    const workflowSource = readFileSync(
      path.join(repoRoot, ".github/workflows/indexnow.yml"),
      "utf-8"
    );
    assert.ok(
      workflowSource.includes("timeout-minutes: 20"),
      "indexnow.yml must allow 20 minutes for 60s wait + 24x20s polling + request timeouts"
    );
    assert.ok(
      workflowSource.includes(
        "::error::INDEXNOW_KEY secret is not configured (--strict on workflow_dispatch)."
      ),
      "indexnow.yml must fail workflow_dispatch when INDEXNOW_KEY secret is missing"
    );
    assert.ok(
      workflowSource.includes("submit-indexnow.ts --wait --strict"),
      "indexnow.yml must run --wait --strict on workflow_dispatch"
    );

    const batches = buildIndexNowPayloads({
      key: "test-key-1111",
      siteUrl: "https://editor.mailquilt.com///",
      urls: [...urls, "https://other.example.com/drop", "not-a-url"],
    });
    assert.deepEqual(batches, [
      {
        host: "editor.mailquilt.com",
        key: "test-key-1111",
        keyLocation: "https://editor.mailquilt.com/test-key-1111.txt",
        urlList: urls,
      },
    ]);
  });

  it("submit-indexnow.ts warns on 404 by default and exits non-zero under --strict without leaking the key", async () => {
    const execFileAsync = promisify(execFile);
    const scriptPath = path.join(
      repoRoot,
      "apps/docs/scripts/submit-indexnow.ts"
    );
    const secretKey = "unit-test-secret-key-9999";

    const server = createServer((_req, res) => {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not found");
    });

    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    try {
      const { port } = server.address() as AddressInfo;
      const env = {
        ...process.env,
        INDEXNOW_KEY: secretKey,
        INDEXNOW_SITE_URL: `http://127.0.0.1:${port}`,
      };

      const soft = await execFileAsync(process.execPath, [scriptPath], { env });
      assert.match(soft.stdout, /^::warning::IndexNow submission skipped:/mu);
      assert.ok(soft.stdout.includes("<INDEXNOW_KEY>.txt"));
      assert.equal(soft.stdout.includes(secretKey), false);
      assert.equal(soft.stderr.includes(secretKey), false);

      await assert.rejects(
        execFileAsync(process.execPath, [scriptPath, "--strict"], { env }),
        (error: unknown) => {
          const err = error as {
            code?: number;
            stderr?: string;
            stdout?: string;
          };
          assert.notEqual(err.code, 0);
          assert.match(
            err.stderr ?? "",
            /IndexNow submission failed \(--strict\):/u
          );
          assert.ok((err.stderr ?? "").includes("<INDEXNOW_KEY>.txt"));
          assert.equal((err.stdout ?? "").includes(secretKey), false);
          assert.equal((err.stderr ?? "").includes(secretKey), false);
          return true;
        }
      );
    } finally {
      await promisify(server.close.bind(server))();
    }
  });

  it("checkEmailHtmlInput runs real checkEmail() on clean, clipped >102 KB, and outlook samples plus guards >2 MB", async () => {
    const clean = await checkEmailHtmlInput(EMAIL_CHECKER_SAMPLES.clean.html);
    assert.equal(clean.ok, true);
    if (clean.ok) {
      assert.equal(clean.gmailState, "ok");
      assert.equal(clean.blocking.length, 0);
      assert.equal(clean.clientNotes.length, 0);
      assert.ok(clean.document !== null);
    }

    const clipped = await checkEmailHtmlInput(
      EMAIL_CHECKER_SAMPLES.clipped.html
    );
    assert.equal(clipped.ok, true);
    if (clipped.ok) {
      assert.equal(clipped.gmailState, "over");
      assert.ok(clipped.bytes > GMAIL_CLIP_BYTES);
      const blockingCodes = new Set(clipped.blocking.map((f) => f.code));
      assert.ok(blockingCodes.has("html-too-large"));
      assert.ok(blockingCodes.has("image-without-alt"));
      assert.ok(blockingCodes.has("low-text-contrast"));
      const advisoryFeatures = new Set(
        clipped.clientNotes.map((f) => f.feature)
      );
      assert.ok(advisoryFeatures.has("rgba-background"));
      assert.ok(advisoryFeatures.has("border-radius"));
      assert.ok(advisoryFeatures.has("image-format"));
      assert.ok(advisoryFeatures.has("dark-mode-contrast"));
    }

    const outlook = await checkEmailHtmlInput(
      EMAIL_CHECKER_SAMPLES.outlook.html
    );
    assert.equal(outlook.ok, true);
    if (outlook.ok) {
      assert.ok(outlook.blocking.length > 0);
      assert.ok(outlook.clientNotes.length >= 3);
    }

    const tooLarge = await checkEmailHtmlInput(
      "a".repeat(MAX_IMPORT_BYTES + 1)
    );
    assert.equal(tooLarge.ok, false);
    if (!tooLarge.ok) {
      assert.equal(tooLarge.code, "too-large");
    }
  });

  it("convertHtmlToPlainText toggles link URLs, strips scripts, and preserves Merge Tags", () => {
    const withLinks = convertHtmlToPlainText(
      HTML_TO_TEXT_SAMPLES["password-reset"].html,
      { includeLinks: true }
    );
    assert.equal(withLinks.ok, true);
    if (withLinks.ok) {
      assert.ok(withLinks.text.includes("({{reset_url}})"));
      assert.ok(withLinks.text.includes("{{user_email}}"));
      assert.equal(withLinks.inputMergeTags, 6);
      assert.equal(withLinks.outputMergeTags, 6);
    }

    const withoutLinks = convertHtmlToPlainText(
      HTML_TO_TEXT_SAMPLES["password-reset"].html,
      { includeLinks: false }
    );
    assert.equal(withoutLinks.ok, true);
    if (withoutLinks.ok) {
      assert.equal(withoutLinks.text.includes("({{reset_url}})"), false);
      assert.ok(withoutLinks.text.includes("Choose a new password"));
      assert.ok(withoutLinks.text.includes("{{user_email}}"));
    }

    const stripped = convertHtmlToPlainText(
      "<script>alert(1)</script><p>Hello {{first_name}}</p>"
    );
    assert.equal(stripped.ok, true);
    if (stripped.ok) {
      assert.equal(stripped.text, "Hello {{first_name}}");
    }

    assert.equal(
      countMergeTags("Hi {{ first_name }} and {{first_name}} and {{plan}}"),
      2
    );
  });

  it("simulateDarkModeHtml and buildPreviewSrcdoc harden preview head tags without mutating light mode", () => {
    const html =
      '<!doctype html><html><head></head><body style="background-color:#ffffff;color:#111113;"><p>Hi</p></body></html>';
    assert.equal(simulateDarkModeHtml(html, "light"), html);
    const darkened = simulateDarkModeHtml(html, "darken");
    assert.ok(darkened.includes('data-mq-dark-sim="darken"'));
    assert.equal(darkened.includes("background-color:#ffffff"), false);
    const inverted = simulateDarkModeHtml(html, "invert");
    assert.ok(inverted.includes('data-mq-dark-sim="invert"'));

    const untrusted =
      '<!doctype html><html><head><meta http-equiv="refresh" content="0;url=https://evil.example"><meta name="referrer" content="unsafe-url"><base href="https://evil.example/"></head><body><p>Safe</p></body></html>';
    const preview = buildPreviewSrcdoc(untrusted, "light");
    assert.equal(/http-equiv\s*=\s*["']?refresh/iu.test(preview), false);
    assert.equal(/unsafe-url/iu.test(preview), false);
    assert.equal(/<base\b/iu.test(preview), false);
    assert.ok(
      preview.includes('<meta name="referrer" content="no-referrer"></head>')
    );
  });

  it("buildBlogRssXml, buildChangelogRssXml, and parseInline emit valid feeds and inline tokens", () => {
    const blogXml = buildBlogRssXml();
    assert.ok(
      blogXml.includes('href="https://editor.mailquilt.com/blog/rss.xml"')
    );
    assert.equal(blogXml.match(/<item>/gu)?.length, 4);

    const changelogXml = buildChangelogRssXml();
    assert.ok(
      changelogXml.includes(
        'href="https://editor.mailquilt.com/changelog/rss.xml"'
      )
    );
    assert.equal(changelogXml.match(/<item>/gu)?.length, 14);
    assert.ok(changelogXml.includes("changelog#editor-cli-1-0-0"));
    assert.ok(changelogXml.includes("changelog#v0-1-0"));

    const segments = parseInline(
      "Use `renderEmail()`, **No `rgba()` backgrounds**, and [Docs](/docs)."
    );
    assert.deepEqual(segments, [
      { text: "Use ", type: "text" },
      { text: "renderEmail()", type: "code" },
      { text: ", ", type: "text" },
      {
        children: [
          { text: "No ", type: "text" },
          { text: "rgba()", type: "code" },
          { text: " backgrounds", type: "text" },
        ],
        type: "strong",
      },
      { text: ", and ", type: "text" },
      { external: false, href: "/docs", text: "Docs", type: "link" },
      { text: ".", type: "text" },
    ]);
  });
});
