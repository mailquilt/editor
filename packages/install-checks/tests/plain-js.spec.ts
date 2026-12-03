import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";
import { Ajv2020 } from "ajv/dist/2020.js";

import { freshProjectDir } from "../fresh-projects.ts";
import { freshProjects } from "../ports.ts";
import {
  checkLoadSaveExport,
  checkRefusedDocument,
  checkShell,
  focusStartOfTextBlock,
} from "./load-save-export.ts";

const url = `http://localhost:${freshProjects["plain-js"].port}/`;
const here = import.meta.dirname;

const readJson = (file: string): object =>
  JSON.parse(readFileSync(file, "utf-8"));

test("a plain JS project loads, saves and exports an email", async ({
  page,
}) => {
  await checkLoadSaveExport(page, url);
});

test("a refused document fires mq-error", async ({ page }) => {
  await checkRefusedDocument(page, url);
});

test("a plain JS project's Shell opens, saves and reopens", async ({
  page,
}) => {
  await checkShell(page, `${url}shell/`);
});

test("the published JSON Schema accepts version 4 emails and refuses a bad one", ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
  const dir = freshProjectDir("plain-js");
  const schema = readJson(
    createRequire(path.join(dir, "package.json")).resolve(
      "@mailquilt/core/schema.json"
    )
  );
  const validate = new Ajv2020({ allErrors: true }).compile(schema);
  const emails = {
    "core's version 4 fixture": readJson(
      path.join(here, "../../core/test/fixtures/version-4.json")
    ),
    "the docs' example email": readJson(
      path.join(
        here,
        "../../../apps/docs/docs/_document-format/example-email.json"
      )
    ),
  };

  for (const [name, email] of Object.entries(emails)) {
    expect(validate(email), `${name}: ${JSON.stringify(validate.errors)}`).toBe(
      true
    );
  }
  const button = {
    id: "button",
    // oxlint-disable-next-line no-script-url -- The link the schema must refuse.
    props: { href: "javascript:alert(1)", label: "Buy" },
    type: "button",
  };
  const bad = {
    ...emails["the docs' example email"],
    rows: [
      {
        columns: [{ blocks: [button], id: "c", props: {}, width: 100 }],
        id: "r",
        props: {},
      },
    ],
  };
  expect(validate(bad)).toBe(false);
  expect(validate.errors).toContainEqual(
    expect.objectContaining({ keyword: "pattern" })
  );

  const v4 = structuredClone(emails["core's version 4 fixture"]) as {
    settings: { fonts: { name: string; url: string }[] };
  };
  v4.settings.fonts[0] = {
    ...(v4.settings.fonts[0] as { name: string; url: string }),
    url: "https://a..b/a.css",
  };

  const schemaInvalid: [string, unknown, string][] = [
    [
      "a trailing comma in fontFamily",
      {
        ...emails["the docs' example email"],
        settings: {
          ...(emails["the docs' example email"] as { settings: object })
            .settings,
          fontFamily: "Arial,",
        },
      },
      "/settings/fontFamily",
    ],
    ["an empty host label in a web font URL", v4, "/settings/fonts/0/url"],
    [
      "a port above 65535 in a web font URL",
      {
        ...emails["the docs' example email"],
        settings: {
          ...(emails["the docs' example email"] as { settings: object })
            .settings,
          fonts: [
            { name: "Inter", url: "https://fonts.example.com:65536/a.css" },
          ],
        },
      },
      "/settings/fonts/0/url",
    ],
  ];
  for (const [name, email, instancePath] of schemaInvalid) {
    expect(validate(email), name).toBe(false);
    expect(validate.errors, name).toContainEqual(
      expect.objectContaining({ instancePath, keyword: "pattern" })
    );
  }
});

test("the docs' server code builds, renders and refuses an email in Node", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `const { email, refused } = await import("./server/build-an-email.js");
       const { htmlFor } = await import("./server/render.js");
       const refusal = await htmlFor({ kind: "blocks" }).catch(({ message }) => message);
       console.log("RESULT" + JSON.stringify({ email, html: await htmlFor(email), refusal, refused }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );
  const { email, html, refusal, refused } = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );

  const textParagraph =
    email.rows[1].columns[0].blocks[0].props.content.content[0].content;
  expect(textParagraph).toContainEqual({
    attrs: { name: "first_name" },
    type: "mergeTag",
  });
  expect(html).toContain("{{first_name}}");
  expect(refusal).toBe(
    'This email can\'t be sent: rows: Invalid key: Expected "rows" but received undefined; settings: Invalid key: Expected "settings" but received undefined; version: Invalid key: Expected "version" but received undefined'
  );
  expect(refused.ok).toBe(false);
  expect(refused.code).toBe("invalidProps");
  expect(
    refused.reason.replace(/Block "[^"]+"/u, 'Block "8f5b928cfc0fd74ae8"')
  ).toBe(
    'Invalid props for Block "8f5b928cfc0fd74ae8": color: Must be a color written as #rgb, #rrggbb, rgb(255, 0, 0) or rgba(255, 0, 0, 0.5), with at most one space after each comma'
  );
});

test("@mailquilt/editor/strings imports in Node without defining elements", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `const { STRINGS } = await import("@mailquilt/editor/strings");
       console.log("RESULT" + JSON.stringify({
         hasCustomElements: "customElements" in globalThis,
         language: STRINGS.language,
         undo: STRINGS["topBar.undo"],
       }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );
  const { hasCustomElements, language, undo } = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );

  expect(hasCustomElements).toBe(false);
  expect(language).toBe("en");
  expect(undo).toBe("Undo");
});

test("the docs' Merge Tag code fills and escapes HTML, keeps plain text raw, leaves split literals untouched, and refuses a tag with no value", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Opens no page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `const { createEditor } = await import("@mailquilt/core");
       const { renderText } = await import("@mailquilt/renderer");
       const { email } = await import("./server/build-an-email.js");
       const { htmlFor } = await import("./server/render.js");
       const { fillMergeTags, fillTextMergeTags } = await import("./server/fill-merge-tags.js");
       const editor = createEditor({ document: email });
       const button = editor.apply({ blockType: "button", rowIndex: 0, type: "insertBlockInNewRow" });
       editor.apply({ blockId: button.createdId, props: { href: "{{ cta_url }}" }, type: "updateBlockProps" });
       const text = editor.apply({ blockType: "text", rowIndex: 0, type: "insertBlockInNewRow" });
       const doc = {
         content: [
           { content: [{ text: "Signed up as {{ customer.preferred_name }}.", type: "text" }], type: "paragraph" },
           { content: [{ text: "Literal {{open", type: "text" }, { type: "hardBreak" }, { text: "close}} and {{p1", type: "text" }], type: "paragraph" },
           { content: [{ text: "p2}}", type: "text" }], type: "paragraph" },
         ],
         type: "doc",
       };
       editor.apply({ blockId: text.createdId, props: { content: doc }, type: "updateBlockProps" });
       const docNow = editor.getDocument();
       const html = await htmlFor(docNow);
       const plain = renderText(docNow);
       const values = {
         cta_url: "https://example.com/track?id=1&to=2",
         "customer.preferred_name": "Ada",
         first_name: "Ada <b>&</b> \\"Lovelace\\" O'Brien",
       };
       const filled = fillMergeTags(html, values);
       const filledText = fillTextMergeTags(plain, values);
       const boundaries = ["{{a\\nb}}", "{{a\\rb}}", "{{a\\u2028b}}", "{{a\\u2029b}}", "{{a<b>c}}"];
       const untouchedHtml = boundaries.map((sample) => fillMergeTags(sample, values));
       const untouchedText = boundaries.map((sample) => fillTextMergeTags(sample, values));
       let missing;
       try {
         fillMergeTags(html, { "customer.preferred_name": "Ada", first_name: "Ada" });
       } catch ({ message }) {
         missing = message;
       }
       let empty;
       try {
         fillMergeTags(html, { cta_url: "https://example.com", "customer.preferred_name": "Ada", first_name: undefined });
       } catch ({ message }) {
         empty = message;
       }
       console.log("RESULT" + JSON.stringify({ boundaries, empty, filled, filledText, missing, untouchedHtml, untouchedText }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );
  const {
    boundaries,
    empty,
    filled,
    filledText,
    missing,
    untouchedHtml,
    untouchedText,
  } = JSON.parse(stdout.slice(stdout.indexOf("RESULT") + "RESULT".length));

  expect(filled).toContain(
    "Hi Ada &lt;b&gt;&amp;&lt;/b&gt; &quot;Lovelace&quot; O&#39;Brien, your order has shipped."
  );
  expect(filled).toContain('href="https://example.com/track?id=1&amp;to=2"');
  expect(filled).toContain("Signed up as Ada.");
  expect(filled).toContain("Literal {{open<br />close}}");
  expect(filled).toContain("and {{p1</p>");
  expect(filled).toContain("p2}}");
  expect(filledText).toContain(
    'Hi Ada <b>&</b> "Lovelace" O\'Brien, your order has shipped.'
  );
  expect(filledText).toContain("https://example.com/track?id=1&to=2");
  expect(filledText).toContain("Literal {{open\nclose}} and {{p1\np2}}");
  expect(untouchedHtml).toStrictEqual(boundaries);
  expect(untouchedText).toStrictEqual(boundaries);
  expect(missing).toBe("No value for {{ cta_url }}");
  // Not the word "undefined" in the reader's email.
  expect(empty).toBe("No value for {{first_name}}");
});

test("editing and exporting still work when localStorage.setItem throws", async ({
  browserName,
  page,
}) => {
  test.skip(
    browserName !== "chromium",
    "Checks the quick-start try/catch guard, which is identical across browsers."
  );
  const pageErrors: string[] = [];
  page.on("pageerror", ({ message }) => pageErrors.push(message));
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage quota exceeded", "QuotaExceededError");
    };
  });

  await page.goto(url);
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Still works ");

  const immediateValue = await page
    .locator("mail-quilt")
    .evaluate((element) =>
      JSON.stringify((element as { value?: unknown }).value)
    );
  expect(immediateValue).toContain("Still works Hello");
  await expect(page.getByRole("textbox", { name: "Text Block" })).toHaveText(
    "Still works Hello"
  );
  await page.getByRole("button", { name: "Export HTML" }).click();
  await expect(page.getByTestId("exported-html")).toContainText(
    "Still works Hello"
  );
  expect(pageErrors).toStrictEqual([]);
});
