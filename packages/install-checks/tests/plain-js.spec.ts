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
      `const { email } = await import("./server/build-an-email.js");
       const { htmlFor } = await import("./server/render.js");
       const refusal = await htmlFor({ kind: "blocks" }).catch(({ message }) => message);
       console.log("RESULT" + JSON.stringify({ html: await htmlFor(email), refusal }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );
  const { html, refusal } = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );

  expect(html).toContain("{{first_name}}");
  expect(refusal).toMatch(/^This email can't be sent/u);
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

test("the docs' Merge Tag code fills and escapes each value, in text and in a link, with spaces inside its braces, and refuses a tag with no value", async ({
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
       const { email } = await import("./server/build-an-email.js");
       const { htmlFor } = await import("./server/render.js");
       const { fillMergeTags } = await import("./server/fill-merge-tags.js");
       const editor = createEditor({ document: email });
       const button = editor.apply({ blockType: "button", rowIndex: 0, type: "insertBlockInNewRow" });
       editor.apply({ blockId: button.createdId, props: { href: "{{ cta_url }}" }, type: "updateBlockProps" });
       const text = editor.apply({ blockType: "text", rowIndex: 0, type: "insertBlockInNewRow" });
       const paragraph = { content: [{ text: "Signed up as {{ customer.preferred_name }}.", type: "text" }], type: "paragraph" };
       editor.apply({ blockId: text.createdId, props: { content: { content: [paragraph], type: "doc" } }, type: "updateBlockProps" });
       const html = await htmlFor(editor.getDocument());
       const filled = fillMergeTags(html, {
         cta_url: "https://example.com/track?id=1&to=2",
         "customer.preferred_name": "Ada",
         first_name: "Ada <b>&</b> \\"Lovelace\\" O'Brien",
       });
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
       console.log("RESULT" + JSON.stringify({ empty, filled, missing }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );
  const { empty, filled, missing } = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );

  expect(filled).toContain(
    "Hi Ada &lt;b&gt;&amp;&lt;/b&gt; &quot;Lovelace&quot; O&#39;Brien, your order has shipped."
  );
  expect(filled).toContain('href="https://example.com/track?id=1&amp;to=2"');
  expect(filled).toContain("Signed up as Ada.");
  expect(filled).not.toMatch(/\{\{[^{}]+\}\}/u);
  expect(missing).toBe("No value for {{ cta_url }}");
  // Not the word "undefined" in the reader's email.
  expect(empty).toBe("No value for {{first_name}}");
});
