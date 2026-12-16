import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";

import { freshProjectDir } from "../fresh-projects.ts";
import { freshProjects } from "../ports.ts";
import { focusStartOfTextBlock } from "./load-save-export.ts";

const url = `http://localhost:${freshProjects["plain-js"].port}/`;

test("sending-service examples send filled subject, escaped HTML and plain text offline", async () => {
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

       globalThis.fetch = async (target, init) => {
         const href = String(target);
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
  page,
}) => {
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
    .locator("mailquilt-editor")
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
