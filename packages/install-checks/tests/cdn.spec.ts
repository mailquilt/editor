import { expect, test } from "@playwright/test";
import type { Response } from "@playwright/test";

import { cdnPort, freshProjects } from "../ports.ts";
import {
  checkLoadSaveExport,
  checkRefusedDocument,
} from "./load-save-export.ts";

const pageUrl = `http://localhost:${freshProjects.cdn.port}/`;
const cdnBuildUrl = `http://localhost:${cdnPort}/dist/cdn/`;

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

test("a page with no bundler loads, saves, exports an email, and registers the Shell", async ({
  page,
}) => {
  await checkLoadSaveExport(page, pageUrl);
  const shellRegistered = await page.evaluate(
    () => customElements.get("mailquilt-shell") !== undefined
  );
  expect(shellRegistered).toBe(true);
});

test("a refused document fires mq-error", async ({ page }) => {
  await checkRefusedDocument(page, pageUrl);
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
