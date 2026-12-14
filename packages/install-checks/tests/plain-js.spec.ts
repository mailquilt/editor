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

test("the published JSON Schema accepts version 7 emails and refuses a bad one", ({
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
    "core's version 7 blocks fixture": readJson(
      path.join(here, "../../core/test/fixtures/version-7.json")
    ),
    "core's version 7 HTML fixture": readJson(
      path.join(here, "../../core/test/fixtures/version-7-html.json")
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

  const v7 = structuredClone(emails["core's version 7 blocks fixture"]) as {
    settings: { fonts: { name: string; url: string }[] };
  };
  v7.settings.fonts[0] = {
    ...(v7.settings.fonts[0] as { name: string; url: string }),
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
    ["an empty host label in a web font URL", v7, "/settings/fonts/0/url"],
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
       let missingText;
       try {
         fillTextMergeTags(plain, { "customer.preferred_name": "Ada", first_name: "Ada" });
       } catch ({ message }) {
         missingText = message;
       }
       let emptyText;
       try {
         fillTextMergeTags(plain, { cta_url: "https://example.com", "customer.preferred_name": "Ada", first_name: undefined });
       } catch ({ message }) {
         emptyText = message;
       }
       console.log("RESULT" + JSON.stringify({ boundaries, empty, emptyText, filled, filledText, missing, missingText, untouchedHtml, untouchedText }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );
  const {
    boundaries,
    empty,
    emptyText,
    filled,
    filledText,
    missing,
    missingText,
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
  expect(missingText).toBe("No value for {{ cta_url }}");
  expect(emptyText).toBe("No value for {{first_name}}");
});

test("sending-service examples send filled subject, escaped HTML and plain text offline", async ({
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
      `import nock from "nock";
       import nodemailer from "nodemailer";
       import { email } from "./server/build-an-email.js";

       nock.disableNetConnect();

       process.env.RESEND_API_KEY = "re_test_key";
       process.env.AWS_REGION = "us-east-1";
       process.env.AWS_ACCESS_KEY_ID = "AKIAIOSFODNN7EXAMPLE";
       process.env.AWS_SECRET_ACCESS_KEY = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
       process.env.POSTMARK_SERVER_TOKEN = "postmark_test_token";
       process.env.SENDGRID_API_KEY = "SG.test_key";
       process.env.MAILGUN_API_KEY = "mg_test_key";
       process.env.MAILGUN_DOMAIN = "example.com";
       process.env.SMTP_HOST = "smtp.example.com";
       process.env.SMTP_PORT = "587";
       process.env.SMTP_USER = "user";
       process.env.SMTP_PASS = "pass";

       const params = {
         email,
         from: "orders@example.com",
         subject: "Shipped for {{first_name}}",
         to: "ada@example.com",
         values: { first_name: "Ada <b>&</b> \\"Lovelace\\" O'Brien" },
       };

       const captured = {};

       // Resend and Postmark use global fetch.
       globalThis.fetch = async (url, init) => {
         const href = String(url);
         const body = JSON.parse(String(init?.body ?? "{}"));
         if (href.includes("resend.com")) {
           captured.resend = {
             from: body.from,
             html: body.html,
             subject: body.subject,
             text: body.text,
             to: Array.isArray(body.to) ? body.to[0] : body.to,
           };
           return new Response(JSON.stringify({ id: "re_123" }), {
             headers: { "content-type": "application/json" },
             status: 200,
           });
         }
         if (href.includes("postmarkapp.com")) {
           captured.postmark = {
             from: body.From,
             html: body.HtmlBody,
             subject: body.Subject,
             text: body.TextBody,
             to: body.To,
           };
           return new Response(
             JSON.stringify({ ErrorCode: 0, Message: "OK", MessageID: "pm_123" }),
             { headers: { "content-type": "application/json" }, status: 200 }
           );
         }
         throw new Error("Unexpected fetch: " + href);
       };

       const parseJsonBody = (body) => {
         if (Buffer.isBuffer(body)) return JSON.parse(body.toString("utf8"));
         if (body instanceof Uint8Array) return JSON.parse(Buffer.from(body).toString("utf8"));
         if (typeof body === "string") return JSON.parse(body);
         return body;
       };

       // Amazon SES uses Node https via AWS SDK v3.
       nock("https://email.us-east-1.amazonaws.com")
         .post("/v2/email/outbound-emails", (body) => {
           const payload = parseJsonBody(body);
           captured.ses = {
             from: payload.FromEmailAddress,
             html: payload.Content.Simple.Body.Html.Data,
             subject: payload.Content.Simple.Subject.Data,
             text: payload.Content.Simple.Body.Text.Data,
             to: payload.Destination.ToAddresses[0],
           };
           return true;
         })
         .reply(200, { MessageId: "ses_123" });

       // SendGrid uses axios over Node https.
       nock("https://api.sendgrid.com")
         .post("/v3/mail/send", (body) => {
           const payload = parseJsonBody(body);
           const byType = Object.fromEntries(
             payload.content.map((part) => [part.type, part.value])
           );
           captured.sendgrid = {
             from: payload.from.email,
             html: byType["text/html"],
             subject: payload.subject,
             text: byType["text/plain"],
             to: payload.personalizations[0].to[0].email,
           };
           return true;
         })
         .reply(202, "");

       // Mailgun uses axios with multipart/form-data.
       const parseMultipart = (raw) => {
         const firstLineEnd = raw.indexOf("\\r\\n");
         if (firstLineEnd === -1) throw new Error("Not multipart: " + raw.slice(0, 200));
         const delimiter = raw.slice(0, firstLineEnd);
         const fields = {};
         for (const part of raw.split(delimiter)) {
           const nameMatch = /name="([^"]+)"/u.exec(part);
           if (!nameMatch) continue;
           const splitAt = part.indexOf("\\r\\n\\r\\n");
           if (splitAt === -1) continue;
           fields[nameMatch[1]] = part.slice(splitAt + 4).replace(/\\r\\n$/u, "");
         }
         return fields;
       };

       nock("https://api.mailgun.net")
         .post("/v3/example.com/messages", (body) => {
           const raw = Buffer.isBuffer(body)
             ? body.toString("utf8")
             : typeof body === "string"
               ? body
               : "";
           const fields = parseMultipart(raw);
           captured.mailgun = {
             from: fields.from,
             html: fields.html,
             subject: fields.subject,
             text: fields.text,
             to: fields.to,
           };
           return true;
         })
         .reply(200, { id: "mg_123", message: "Queued." });

       // Nodemailer: intercept createTransport to return a real jsonTransport.
       const realCreateTransport = nodemailer.createTransport.bind(nodemailer);
       nodemailer.createTransport = () =>
         realCreateTransport({ jsonTransport: true });

       const { sendWithResend } = await import("./server/send-resend.js");
       const { sendWithSes } = await import("./server/send-ses.js");
       const { sendWithPostmark } = await import("./server/send-postmark.js");
       const { sendWithSendGrid } = await import("./server/send-sendgrid.js");
       const { sendWithMailgun } = await import("./server/send-mailgun.js");
       const { sendWithNodemailer } = await import("./server/send-nodemailer.js");

       await sendWithResend(params);
       await sendWithSes(params);
       await sendWithPostmark(params);
       await sendWithSendGrid(params);
       await sendWithMailgun(params);
       const nmInfo = await sendWithNodemailer(params);
       const nmMsg = JSON.parse(nmInfo.message);
       captured.nodemailer = {
         from: nmMsg.from.address,
         html: nmMsg.html,
         subject: nmMsg.subject,
         text: nmMsg.text,
         to: nmMsg.to[0].address,
       };

       if (!nock.isDone()) {
         throw new Error("Unused nock interceptors: " + nock.pendingMocks().join(", "));
       }
       console.log("RESULT" + JSON.stringify(captured));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );

  const captured = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  ) as Record<
    string,
    { from: string; html: string; subject: string; text: string; to: string }
  >;

  for (const service of [
    "resend",
    "ses",
    "postmark",
    "sendgrid",
    "mailgun",
    "nodemailer",
  ]) {
    const req = captured[service];
    expect(req, `${service} captured request`).toBeDefined();
    if (!req) {
      throw new Error(`${service} did not capture a request`);
    }
    expect(req.from, `${service} from`).toBe("orders@example.com");
    expect(req.to, `${service} to`).toBe("ada@example.com");
    expect(req.subject, `${service} subject`).toBe(
      'Shipped for Ada <b>&</b> "Lovelace" O\'Brien'
    );
    expect(req.html, `${service} escaped HTML`).toContain(
      "Hi Ada &lt;b&gt;&amp;&lt;/b&gt; &quot;Lovelace&quot; O&#39;Brien, your order has shipped."
    );
    expect(req.text, `${service} plain text`).toContain(
      'Hi Ada <b>&</b> "Lovelace" O\'Brien, your order has shipped.'
    );
  }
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

test("Format v5 APIs (defineCustomBlock, countdown, table, html, backgroundImage, reverseOnPhone, plainText) work in Node from packed tarballs", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Runs in Node without a browser page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `const {
         BUILTIN_CUSTOM_BLOCKS,
         countdownBlock,
         createEditor,
         createEmail,
         defineCustomBlock,
         sanitizeEmailHtml,
       } = await import("@mailquilt/core");
       const { checkEmail, renderEmail, renderText } = await import("@mailquilt/renderer");

       const badgeBlock = defineCustomBlock({
         type: "promo-badge",
         label: "Promo badge",
         defaults: { label: "New", href: "https://example.com/new" },
         fields: [
           { key: "label", label: "Label", type: "text", required: true },
           { key: "href", label: "Link", type: "url", required: true },
         ],
         renderHtml(props) {
           return '<a href="' + props.href + '">' + props.label + '</a><script>alert(1)</script>';
         },
         renderText(props) {
           return props.label + " -> " + props.href;
         },
         check(props) {
           return props.label.trim() ? [] : [{ code: "empty-badge", field: "label", message: "Badge needs text" }];
         },
       });

       const editor = createEditor({
         document: createEmail(),
         customBlocks: [badgeBlock],
       });
       const doc = editor.getDocument();
       const rowId = doc.rows[0].id;
       const colId = doc.rows[0].columns[0].id;

       editor.apply({
         type: "updateRowProps",
         rowId,
         props: {
           backgroundColor: "#14161a",
           backgroundImage: {
             url: "https://example.com/hero.jpg",
             size: "cover",
             position: "center",
             repeat: "no-repeat",
           },
           reverseOnPhone: true,
         },
       });
       editor.apply({
         type: "insertBlock",
         columnId: colId,
         index: 1,
         blockType: "table",
         props: {
           headerRow: true,
           rows: [
             [{ text: "Item" }, { text: "Price", align: "right" }],
             [{ text: "Coffee" }, { text: "$18", align: "right" }],
           ],
         },
       });
       editor.apply({
         type: "insertBlock",
         columnId: colId,
         index: 2,
         blockType: "html",
         props: { html: '<p>Safe <strong>HTML</strong></p><script>bad()</script>' },
       });
       editor.apply({
         type: "insertBlock",
         columnId: colId,
         index: 3,
         blockType: "custom",
         props: {
           customType: "countdown",
           data: {
             targetDate: "2030-01-01T00:00:00Z",
             label: "Ends in",
             style: "boxed",
           },
         },
       });
       editor.apply({
         type: "insertBlock",
         columnId: colId,
         index: 4,
         blockType: "custom",
         props: {
           customType: "promo-badge",
           data: { label: "Early access", href: "https://example.com/early" },
         },
       });
       editor.apply({
         type: "updateEmailSettings",
         settings: { plainText: "Custom plain text for {{first_name}}" },
       });

       const finalDoc = editor.getDocument();
       const html = await renderEmail(finalDoc, { customBlocks: [badgeBlock] });
       const customText = renderText(finalDoc, {
         customBlocks: [badgeBlock],
         sampleValues: { first_name: "Ada" },
       });
       editor.apply({
         type: "updateEmailSettings",
         settings: { plainText: null },
       });
       const autoText = renderText(editor.getDocument(), { customBlocks: [badgeBlock] });
       const problems = await checkEmail(finalDoc, { customBlocks: [badgeBlock] });

       console.log("RESULT" + JSON.stringify({
         autoText,
         builtinCount: BUILTIN_CUSTOM_BLOCKS.length,
         countdownType: countdownBlock.type,
         customText,
         hasEarlyAccess: html.includes("Early access"),
         hasHeroBg: html.includes("https://example.com/hero.jpg"),
         hasScript: html.includes("<script"),
         hasTable: html.includes("Coffee") && html.includes("$18"),
         hasVml: html.includes("v:rect"),
         problemCodes: problems.map((p) => p.code),
         sanitized: sanitizeEmailHtml('<p onclick="x()">Ok</p><script>no()</script>'),
         version: finalDoc.version,
       }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );

  const result = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );
  expect(result.version).toBe(7);
  expect(result.builtinCount).toBeGreaterThanOrEqual(1);
  expect(result.countdownType).toBe("countdown");
  expect(result.hasHeroBg).toBe(true);
  expect(result.hasVml).toBe(true);
  expect(result.hasTable).toBe(true);
  expect(result.hasEarlyAccess).toBe(true);
  expect(result.hasScript).toBe(false);
  expect(result.customText).toBe("Custom plain text for Ada");
  expect(result.autoText).toContain(
    "Early access -> https://example.com/early"
  );
  expect(result.sanitized).toBe("<p>Ok</p>");
  expect(Array.isArray(result.problemCodes)).toBe(true);
});

test("0.8.0 packed tarballs support @mailquilt/editor/locales in Node and Check Studio engine options", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Runs in Node without a browser page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `import { createEditor, createEmail } from "@mailquilt/core";
       import { checkEmail } from "@mailquilt/renderer";
       import { getLocale, LOCALE_CODES } from "@mailquilt/editor/locales";
       import { ar } from "@mailquilt/editor/locales/ar";
       import { fr } from "@mailquilt/editor/locales/fr";
       import { he } from "@mailquilt/editor/locales/he";

       const editor = createEditor({ document: createEmail() });
       const doc = editor.getDocument();
       const colId = doc.rows[0].columns[0].id;
       editor.apply({
         type: "insertBlock",
         columnId: colId,
         index: 1,
         blockType: "button",
         props: {
           label: "Visit site",
           href: "https://acme.example/broken",
           backgroundColor: "#1d4ed8",
           color: "#ffffff",
           borderRadius: 8,
         },
       });
       const updated = editor.getDocument();
       const problems = await checkEmail(updated, {
         brand: {
           colors: [{ name: "Brand Blue", value: "#2f54eb" }, "#ffffff"],
           fonts: ["Georgia, serif"],
         },
         compatibility: true,
         checkLinks: async (urls) =>
           urls.map((url) => ({ url, ok: false, status: 404, reason: "Not Found" })),
         rules: [
           () => [
             {
               code: "custom-check",
               severity: "problem",
               title: "Custom check",
               message: "Check custom rule",
             },
           ],
         ],
       });

       console.log("RESULT" + JSON.stringify({
         arLang: ar.language,
         codes: problems.map((p) => p.code),
         frUndo: fr["topBar.undo"],
         hasAdvisory: problems.some((p) => p.severity === "advisory"),
         hasBrandFix: problems.some((p) => p.code === "brand-color" && (p.fix?.commands.length ?? 0) > 0),
         heLang: he.language,
         localeCount: LOCALE_CODES.length,
         ptBrResolved: getLocale("pt").language,
       }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );

  const result = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );
  expect(result.localeCount).toBe(8);
  expect(result.arLang).toBe("ar");
  expect(result.heLang).toBe("he");
  expect(result.frUndo).toBe("Annuler");
  expect(result.ptBrResolved).toBe("pt-BR");
  expect(result.hasAdvisory).toBe(true);
  expect(result.hasBrandFix).toBe(true);
  expect(result.codes).toContain("brand-color");
  expect(result.codes).toContain("broken-link");
  expect(result.codes).toContain("client-compatibility");
  expect(result.codes).toContain("custom-rule");
});

test("0.9.0 packed tarballs support Format v6 dynamic rendering, Personas, Locks, and RTL translations in Node", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Runs in Node without a browser page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `import { createEditor, createEmail } from "@mailquilt/core";
       import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

       const editor = createEditor({ document: createEmail() });
       const doc = editor.getDocument();
       const rowId = doc.rows[0].id;
       const blockId = doc.rows[0].columns[0].blocks[0].id;
       editor.apply({
         type: "updateBlockProps",
         blockId,
         props: {
           content: {
             type: "doc",
             content: [
               {
                 type: "paragraph",
                 content: [
                   { type: "text", text: "Hello " },
                   { type: "mergeTag", attrs: { name: "first_name", fallback: "there" } },
                 ],
               },
             ],
           },
         },
       });
       editor.apply({
         type: "updateRowProps",
         rowId,
         props: {
           condition: { match: "all", rules: [{ field: "plan", operator: "equals", value: "pro" }] },
           lock: { content: true, design: true },
         },
       });
       const refused = editor.apply({
         type: "updateBlockProps",
         blockId,
         props: { color: "#ff0000" },
       });
       editor.apply(
         {
           type: "setTranslation",
           locale: "ar",
           variant: {
             direction: "rtl",
             preheader: "ملخصك",
             blocks: {
               [blockId]: {
                 content: {
                   type: "doc",
                   content: [{ type: "paragraph", content: [{ type: "text", text: "مرحباً بكم" }] }],
                 },
               },
             },
           },
         },
         { bypassLocks: true }
       );

       const finalDoc = editor.getDocument();
       const liquidHtml = await renderEmail(finalDoc, { mergeTagSyntax: "liquid" });
       const personaText = renderText(finalDoc, {
         persona: { id: "pro", name: "Pro", values: { plan: "pro" } },
       });
       const rtlHtml = await renderEmail(finalDoc, {
         locale: "ar",
         persona: { id: "pro", name: "Pro", values: { plan: "pro" } },
       });
       const problems = await checkEmail(finalDoc, { requireMergeTagFallbacks: true });

       console.log("RESULT" + JSON.stringify({
         hasLiquidCondition: liquidHtml.includes('{% if plan == "pro" %}'),
         hasLiquidFallback: liquidHtml.includes('first_name | default: "there"'),
         hasRtlDir: rtlHtml.includes('dir="rtl"') && rtlHtml.includes("مرحباً بكم"),
         personaFallbackUsed: personaText.includes("Hello there"),
         refusedCode: refused.ok ? null : refused.code,
         version: finalDoc.version,
         missingFallbackCount: problems.filter((p) => p.code === "missing-merge-tag-fallback").length,
       }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );

  const result = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );
  expect(result.version).toBe(7);
  expect(result.refusedCode).toBe("locked");
  expect(result.hasLiquidCondition).toBe(true);
  expect(result.hasLiquidFallback).toBe(true);
  expect(result.personaFallbackUsed).toBe(true);
  expect(result.hasRtlDir).toBe(true);
  expect(result.missingFallbackCount).toBe(0);
});

test("0.10.0 packed tarballs support Format v7 HtmlDocument and @mailquilt/importers across all 4 formats in Node", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Runs in Node without a browser page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `import {
         createEmail,
         createHtmlEditor,
         createHtmlEmail,
         isHtmlDocument,
         loadBlocksDocument,
         loadDocument,
         toBlocksDocument,
         toHtmlDocument,
       } from "@mailquilt/core";
       import {
         detectImportFormat,
         importBeefree,
         importEmail,
         importHtml,
         importMjml,
         importUnlayer,
       } from "@mailquilt/importers";
       import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

       const htmlDoc = createHtmlEmail({
         html: "<!doctype html><html><body><h1>Hello {{first_name}}</h1><p>Raw HTML email.</p></body></html>",
         settings: { direction: "ltr", language: "en", preheader: "Fresh update" },
       });
       const htmlEditor = createHtmlEditor({ document: htmlDoc });
       htmlEditor.apply({
         type: "setHtml",
         html: "<!doctype html><html><body><h1>Updated {{first_name}}</h1></body></html>",
       });
       htmlEditor.undo();
       const loadedHtml = loadDocument(htmlEditor.getDocument());
       const renderedHtml = await renderEmail(htmlDoc, { mergeTagSyntax: "liquid" });
       const renderedText = renderText(htmlDoc);
       const htmlProblems = await checkEmail(htmlDoc);

       const switched = toHtmlDocument(createEmail(), renderedHtml, { keepPreviousBlocks: true });
       const restored = toBlocksDocument(switched);

       const mjmlRes = importEmail(
         '<mjml><mj-body><mj-section><mj-column><mj-carousel><mj-carousel-image src="https://example.com/a.jpg"/></mj-carousel><mj-text>From MJML</mj-text></mj-column></mj-section></mj-body></mjml>'
       );
       const htmlRes = importHtml(
         '<table><tr><td><h1>From HTML</h1><p>Body</p><script>alert(1)</script></td></tr></table>'
       );
       const unlayerRes = importUnlayer({
         body: {
           rows: [{
             cells: [1],
             columns: [{ contents: [{ type: "text", values: { text: "<p>From Unlayer</p>" } }] }],
             values: {},
           }],
           values: { backgroundColor: "#ffffff", contentWidth: "600px" },
         },
       });
       const beefreeRes = importBeefree({
         page: {
           body: { container: { style: { "background-color": "#ffffff" } } },
           rows: [{
             columns: [{
               "grid-columns": 12,
               modules: [{ descriptor: { text: { html: "<p>From Beefree</p>" } }, type: "mailup-bee-newsletter-modules-paragraph" }],
             }],
           }],
         },
       });

       const mjmlRendered = await renderEmail(mjmlRes.document);

       console.log("RESULT" + JSON.stringify({
         beefreeValid: loadBlocksDocument(beefreeRes.document).ok,
         detectedMjml: detectImportFormat("<mjml><mj-body></mj-body></mjml>"),
         htmlDocValid: loadedHtml.ok && isHtmlDocument(loadedHtml.document),
         htmlSyntaxRewritten: renderedHtml.includes("{{ first_name }}"),
         htmlRenderedText: renderedText.includes("Hello {{first_name}}"),
         htmlProblemsArray: Array.isArray(htmlProblems),
         htmlScriptStripped: htmlRes.warnings.some((w) => w.code === "stripped-script"),
         htmlValid: loadBlocksDocument(htmlRes.document).ok,
         mjmlFormat: mjmlRes.format,
         mjmlRendered: mjmlRendered.includes("From MJML"),
         mjmlValid: loadBlocksDocument(mjmlRes.document).ok,
         mjmlWarnings: mjmlRes.warnings.length,
         restoredValid: Boolean(restored?.ok && restored.document.kind === "blocks"),
         unlayerValid: loadBlocksDocument(unlayerRes.document).ok,
       }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );

  const result = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );
  expect(result).toEqual({
    beefreeValid: true,
    detectedMjml: "mjml",
    htmlDocValid: true,
    htmlSyntaxRewritten: true,
    htmlProblemsArray: true,
    htmlRenderedText: true,
    htmlScriptStripped: true,
    htmlValid: true,
    mjmlFormat: "mjml",
    mjmlRendered: true,
    mjmlValid: true,
    mjmlWarnings: expect.any(Number),
    restoredValid: true,
    unlayerValid: true,
  });
  expect(result.mjmlWarnings).toBeGreaterThan(0);
});

test("0.11.0 packed tarballs support validated remote Operations, ChangeMeta origins, and resilient undo in Node", async ({
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Runs in Node without a browser page, so Chromium alone runs it."
  );
  const { stdout } = await promisify(execFile)(
    "node",
    [
      "--input-type=module",
      "--eval",
      `import {
         createEditor,
         createEmail,
         createHtmlEditor,
         createHtmlEmail,
         loadHtmlOperations,
         loadOperations,
         validateOperation,
       } from "@mailquilt/core";

       const seed = createEmail();
       const peerA = createEditor({ document: structuredClone(seed) });
       const peerB = createEditor({ document: structuredClone(seed) });

       const originsA = [];
       const originsB = [];
       peerA.subscribe((ops, meta) => {
         originsA.push(meta.origin);
         if (meta.origin !== "remote") {
           const loaded = loadOperations(ops);
           if (!loaded.ok) throw new Error(loaded.reason);
           const res = peerB.applyRemote(loaded.operations);
           if (!res.ok) throw new Error(res.reason);
         }
       });
       peerB.subscribe((_ops, meta) => {
         originsB.push(meta.origin);
       });

       const colId = peerA.getDocument().rows[0].columns[0].id;
       const ins = peerA.apply({
         blockType: "button",
         columnId: colId,
         index: 1,
         props: { href: "https://example.com/start", label: "Start" },
         type: "insertBlock",
       });
       peerA.undo();
       peerA.redo();

       // Untrusted remote op with disallowed link scheme is refused standalone (insert) and by applyRemote (setProps).
       const badInsert = validateOperation({
         at: { columnId: colId, index: 0 },
         block: {
           id: "bad-btn",
           props: { href: "javascript:alert(1)", label: "Bad" },
           type: "button",
         },
         type: "insert",
       });
       const badRemote = peerB.applyRemote([
         {
           blockId: ins.createdId,
           previousProps: { href: "https://example.com/start", label: "Start" },
           props: { href: "javascript:alert(1)", label: "Start" },
           type: "setProps",
         },
       ]);

       // HtmlEditor remote sync.
       const htmlSeed = createHtmlEmail({ html: "<html><body><p>One</p></body></html>" });
       const htmlA = createHtmlEditor({ document: structuredClone(htmlSeed) });
       const htmlB = createHtmlEditor({ document: structuredClone(htmlSeed) });
       let htmlRemoteOk = false;
       htmlA.subscribe((ops, meta) => {
         if (meta.origin !== "remote") {
           const loaded = loadHtmlOperations(ops);
           if (loaded.ok) {
             htmlRemoteOk = htmlB.applyRemote(loaded.operations).ok;
           }
         }
       });
       htmlA.apply({ html: "<html><body><p>Two</p></body></html>", type: "setHtml" });

       console.log("RESULT" + JSON.stringify({
         badInsertOk: badInsert.ok,
         badRemoteOk: badRemote.ok,
         htmlBContent: htmlB.getDocument().html,
         htmlRemoteOk,
         originsA,
         originsB,
         peerBCanUndo: peerB.canUndo(),
         peerBBlockCount: peerB.getDocument().rows[0].columns[0].blocks.length,
       }));`,
    ],
    { cwd: freshProjectDir("plain-js") }
  );

  const result = JSON.parse(
    stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
  );
  expect(result).toEqual({
    badInsertOk: false,
    badRemoteOk: false,
    htmlBContent: "<html><body><p>Two</p></body></html>",
    htmlRemoteOk: true,
    originsA: ["local", "undo", "redo"],
    originsB: ["remote", "remote", "remote"],
    peerBBlockCount: 2,
    peerBCanUndo: false,
  });
});

test("0.11.0 packed <mail-quilt> supports applyRemote, setPresence, mq-presence, and comments in the browser", async ({
  browserName,
  page,
}) => {
  test.skip(
    browserName !== "chromium",
    "Browser-specific rendering is covered across all 3 engines in packages/editor/browser-tests/collaboration.spec.ts."
  );
  await page.goto(url);
  await expect(page.locator("mail-quilt")).toBeVisible();

  const summary = await page.evaluate(async () => {
    const editor = document.querySelector("mail-quilt") as HTMLElement & {
      apply: (cmd: unknown) => { ok: boolean; createdId?: string };
      applyRemote: (ops: readonly unknown[]) => {
        ok: boolean;
        appliedCount?: number;
      };
      clearPresence: () => void;
      comments: unknown;
      currentUser: unknown;
      presence: unknown;
      select: (target: unknown) => void;
      setPresence: (userId: string, state: unknown) => void;
      subscribeOperations: (
        fn: (ops: readonly unknown[], meta: { origin: string }) => void
      ) => () => void;
      value: {
        rows: {
          id: string;
          columns: { id: string; blocks: { id: string }[] }[];
        }[];
        settings: Record<string, unknown>;
      };
    };

    const presenceEvents: unknown[] = [];
    editor.addEventListener("mq-presence", (event) => {
      presenceEvents.push((event as CustomEvent).detail);
    });

    const origins: string[] = [];
    const stop = editor.subscribeOperations((_ops, meta) => {
      origins.push(meta.origin);
    });

    const firstBlockId = editor.value.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    editor.currentUser = { color: "#2563eb", id: "me", name: "Ada" };
    editor.setPresence("peer-1", {
      color: "#059669",
      editing: false,
      mode: "edit",
      name: "Maya Lin",
      target: { blockId: firstBlockId, type: "block" },
    });
    editor.comments = [
      {
        id: "t1",
        messages: [
          {
            author: { id: "peer-1", name: "Maya Lin" },
            body: "Looks good",
            createdAt: "2026-12-14T10:00:00Z",
            id: "m1",
          },
        ],
        resolved: false,
        target: { blockId: firstBlockId, type: "block" },
      },
    ];
    editor.select({ blockId: firstBlockId });

    const currentSettings = editor.value.settings;
    const remoteRes = editor.applyRemote([
      {
        emailSettings: true,
        previousProps: currentSettings,
        props: { ...currentSettings, width: 640 },
        type: "setProps",
      },
    ]);
    await (editor as unknown as { updateComplete: Promise<boolean> })
      .updateComplete;

    const shadowText = editor.shadowRoot?.textContent ?? "";
    editor.clearPresence();
    stop();

    return {
      hasCommentsButton: shadowText.includes("1"),
      hasPeerPill: shadowText.includes("Maya Lin"),
      origins,
      presenceEventsCount: presenceEvents.length,
      remoteRes,
    };
  });

  expect(summary.remoteRes).toEqual({ appliedCount: 1, ok: true });
  expect(summary.origins).toEqual(["remote"]);
  expect(summary.presenceEventsCount).toBeGreaterThan(0);
  expect(summary.hasPeerPill).toBe(true);
  expect(summary.hasCommentsButton).toBe(true);
});
