import { globSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Response } from "@playwright/test";

import { freshProjectDir } from "../fresh-projects.ts";
import { cdnPort, freshProjects } from "../ports.ts";
import {
  checkLoadSaveExport,
  checkRefusedDocument,
} from "./load-save-export.ts";

const pageUrl = `http://localhost:${freshProjects.cdn.port}/`;
const cdnBuildUrl = `http://localhost:${cdnPort}/dist/cdn/`;
const repoRoot = path.join(import.meta.dirname, "../../..");

/** Only the lazy email HTML compiler chunk contains this Outlook XML header. */
const compilerOnly = "o:OfficeDocumentSettings";

const urlsWithCompiler = async (responses: Response[]) => {
  const checked = await Promise.all(
    responses.map(async (each) => {
      const body = await each.text();
      return { hasCompiler: body.includes(compilerOnly), url: each.url() };
    })
  );
  return checked.filter(({ hasCompiler }) => hasCompiler).map(({ url }) => url);
};

test("a page with no bundler loads, saves and exports an email", async ({
  page,
}) => {
  await checkLoadSaveExport(page, pageUrl);
});

test("a refused document fires mq-error", async ({ page }) => {
  await checkRefusedDocument(page, pageUrl);
});

test("the CDN build registers the Shell too", async ({ page }) => {
  await page.goto(pageUrl);

  await expect
    .poll(() =>
      page.evaluate(() => customElements.get("mailquilt-shell") !== undefined)
    )
    .toBe(true);
});

test("the HTML compiler loads from beside the CDN build, only for export", async ({
  page,
}) => {
  const fetched: Response[] = [];
  page.on("response", (response) => fetched.push(response));
  await page.goto(pageUrl);
  await expect(page.getByRole("textbox", { name: "Text Block" })).toHaveText(
    "Hello"
  );
  const fetchedBeforehand = [...fetched];
  expect(await urlsWithCompiler(fetchedBeforehand)).toStrictEqual([]);

  await page.getByRole("button", { name: "Export HTML" }).click();
  await expect(page.getByTestId("exported-html")).toContainText("Hello");

  const compiler = await urlsWithCompiler(
    fetched.slice(fetchedBeforehand.length)
  );
  expect(compiler).toHaveLength(1);
  expect(compiler[0]).toContain(cdnBuildUrl);
});

test("the CDN build lists the license of each package it bundles", async ({
  browserName,
  request,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
  const cdnEntry = await request.get(`${cdnBuildUrl}index.js`);
  expect(cdnEntry.ok()).toBe(true);
  const code = await cdnEntry.text();
  const [banner] = code.split("\n", 1);
  expect(banner).toContain("THIRD-PARTY-LICENSES.txt");
  const response = await request.get(`${cdnBuildUrl}THIRD-PARTY-LICENSES.txt`);
  expect(response.ok()).toBe(true);
  const licenses = await response.text();

  for (const name of [
    "lit",
    "prosemirror-model",
    "prosemirror-state",
    "prosemirror-view",
    "valibot",
  ]) {
    expect(licenses).toMatch(new RegExp(`^${name}@`, "mu"));
  }
  expect(licenses).not.toMatch(
    /^(?:mjml-browser|cheerio|@codemirror\/view|@lezer\/html)@/mu
  );
  // Each entry is its package's name, then its license. A copyright line
  // alone isn't the license.
  const withoutText = licenses
    .split(`\n${"-".repeat(72)}\n`)
    .map((entry) => entry.trim().split("\n"))
    .filter(([, ...text]) =>
      text.every((line) => line.trim() === "" || /^copyright/iu.test(line))
    )
    .map(([header]) => header);
  expect(withoutText).toStrictEqual([]);
});

test("every CDN URL in the docs and READMEs names the editor's or renderer's version", ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
  const versions = {
    editor: JSON.parse(
      readFileSync(
        path.join(
          freshProjectDir("cdn"),
          "node_modules/@mailquilt/editor/package.json"
        ),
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
  // The places a host copies a URL from. The skill's `<version>` isn't one.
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

  expect(
    urls.filter((url) => url.package === "@mailquilt/editor").length
  ).toBeGreaterThan(0);
  expect(
    urls.filter((url) => url.package === "@mailquilt/renderer").length
  ).toBeGreaterThan(0);
  expect(urls.filter((url) => url.found !== url.expected)).toStrictEqual([]);
});

test("active docs pages avoid retired 0.3 promises and duplicate HostFont rows", ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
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
  expect(staleFraming).toStrictEqual([]);

  const apiPath = path.join(repoRoot, "apps/docs/docs/api.mdx");
  const hostFontRows = readFileSync(apiPath, "utf-8")
    .split("\n")
    .filter((line) => /^\|\s*`HostFont`\s*\|/u.test(line));
  expect(hostFontRows).toHaveLength(1);
  expect(hostFontRows[0]).toContain("@mailquilt/editor");
});
