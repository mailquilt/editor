// Browser- and Node-safe HTML to plain-text engine for /tools/html-to-text.
// Uses @mailquilt/renderer's renderText() with createHtmlEmail() when link URLs
// are included, and @mailquilt/core's sanitizeEmailHtml() with identical block
// formatting when link URLs are omitted.
import { createHtmlEmail, sanitizeEmailHtml } from "@mailquilt/core";
import { MERGE_TAG } from "@mailquilt/core/internal";
import { renderText } from "@mailquilt/renderer";

import { MAX_IMPORT_BYTES } from "./converter.ts";

export type HtmlToTextSampleKey = "newsletter" | "password-reset";

export interface HtmlToTextSuccess {
  readonly inputBytes: number;
  readonly inputLines: number;
  readonly inputMergeTags: number;
  readonly ok: true;
  readonly outputBytes: number;
  readonly outputLines: number;
  readonly outputMergeTags: number;
  readonly text: string;
}

export interface HtmlToTextFailure {
  readonly code: "empty" | "too-large";
  readonly detail: string;
  readonly ok: false;
  readonly title: string;
}

export type HtmlToTextOutcome = HtmlToTextFailure | HtmlToTextSuccess;

const BASIC_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

const decodePlainTextEntities = (text: string) =>
  text.replaceAll(
    /&(?:#(?<dec>\d+)|#[xX](?<hex>[\da-fA-F]+)|(?<named>amp|apos|gt|lt|nbsp|quot));/gu,
    (match, ...args) => {
      const groups = args.at(-1) as {
        dec?: string;
        hex?: string;
        named?: string;
      };
      if (groups.dec !== undefined) {
        const code = Math.trunc(Number(groups.dec));
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      if (groups.hex !== undefined) {
        const code = Number.parseInt(groups.hex, 16);
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      if (groups.named !== undefined) {
        return BASIC_HTML_ENTITIES[groups.named] ?? match;
      }
      return match;
    }
  );

const htmlToPlainTextWithoutLinks = (rawHtml: string): string => {
  const withoutHead = rawHtml
    .replaceAll(/<head\b[^>]*>[\s\S]*?<\/head>/giu, "")
    .replaceAll(/<style\b[^>]*>[\s\S]*?<\/style>/giu, "")
    .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/giu, "");
  const sanitized = sanitizeEmailHtml(withoutHead, {
    allowMsoConditionals: false,
  });
  if (sanitized.trim() === "") {
    return "";
  }
  const withBreaks = sanitized
    .replaceAll(/<br\s*\/?>/giu, "\n")
    .replaceAll(
      /<\/(?:p|div|li|tr|h[1-6]|blockquote|caption|figcaption)>/giu,
      "\n"
    )
    .replaceAll(/<hr\s*\/?>/giu, "\n")
    .replaceAll(/<\/(?:td|th)>/giu, " ")
    .replaceAll(/<[^>]+>/gu, "");
  return decodePlainTextEntities(withBreaks)
    .split("\n")
    .map((line) => line.replaceAll(/[ \t\f\r]+/gu, " ").trim())
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();
};

const utf8ByteLength = (text: string) => new TextEncoder().encode(text).length;

export const countMergeTags = (text: string): number => {
  const pattern = new RegExp(MERGE_TAG.source, "gu");
  return new Set(
    Array.from(text.matchAll(pattern), ([tag]) => tag.slice(2, -2).trim())
  ).size;
};

/**
 * Converts email HTML to sanitized plain text locally in the browser or Node,
 * preserving Merge Tags and optionally appending link URLs in parentheses.
 */
export const convertHtmlToPlainText = (
  rawHtml: string,
  options: { readonly includeLinks?: boolean } = {}
): HtmlToTextOutcome => {
  const includeLinks = options.includeLinks ?? true;
  if (
    rawHtml.length > MAX_IMPORT_BYTES ||
    utf8ByteLength(rawHtml) > MAX_IMPORT_BYTES
  ) {
    return {
      code: "too-large",
      detail:
        "Keep browser conversions under 2 MB. For larger files, use @mailquilt/renderer in Node 22+.",
      ok: false,
      title: "File exceeds the 2 MB browser limit",
    };
  }
  if (rawHtml.trim() === "") {
    return {
      code: "empty",
      detail: "Paste email HTML, upload an .html file, or load an example.",
      ok: false,
      title: "Nothing to convert yet",
    };
  }

  const text = includeLinks
    ? renderText(createHtmlEmail({ html: rawHtml }))
    : htmlToPlainTextWithoutLinks(rawHtml);

  return {
    inputBytes: utf8ByteLength(rawHtml),
    inputLines: rawHtml.split("\n").length,
    inputMergeTags: countMergeTags(rawHtml),
    ok: true,
    outputBytes: utf8ByteLength(text),
    outputLines: text === "" ? 0 : text.split("\n").length,
    outputMergeTags: countMergeTags(text),
    text,
  };
};

export const HTML_TO_TEXT_SAMPLES: Record<
  HtmlToTextSampleKey,
  { readonly filename: string; readonly html: string; readonly label: string }
> = {
  newsletter: {
    filename: "kestrel-newsletter.html",
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Field Notes — Issue 42</title>
</head>
<body style="margin:0;padding:24px;background-color:#f5f5f4;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="margin:0 auto;background-color:#ffffff;">
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 8px;font-size:13px;color:#52525b;"><strong>Kestrel Journal</strong> · Issue 42</p>
        <h1 style="margin:0 0 14px;font-size:26px;color:#111113;">The quiet cost of always-on notifications</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#27272a;">Good morning, {{first_name}}. Three product teams replaced real-time channel pings with a single 4:00 PM summary and cut review interruptions in half.</p>
        <p style="margin:0 0 20px;"><a href="https://example.com/essays/quiet-notifications" style="color:#111113;">Read the full essay</a></p>
        <hr style="border:0;border-top:1px solid #e7e5e4;margin:20px 0;">
        <p style="margin:0;font-size:13px;color:#52525b;">Sent to {{user_email}}. <a href="{{unsubscribe_url}}" style="color:#111113;">Unsubscribe</a></p>
      </td>
    </tr>
  </table>
</body>
</html>
`,
    label: "Newsletter",
  },
  "password-reset": {
    filename: "password-reset.html",
    html: `<!doctype html>
<html lang="en">
<body style="background:#f5f5f4;font-family:Arial,sans-serif;">
  <table role="presentation" width="520" align="center" bgcolor="#ffffff">
    <tr>
      <td style="padding:32px;">
        <p><strong>{{company_name}}</strong></p>
        <h1 style="font-size:25px;">Reset your password</h1>
        <p>We received a request to reset the password for <strong>{{user_email}}</strong>. Choose a new password using the button below.</p>
        <p><a href="{{reset_url}}">Choose a new password</a></p>
        <hr style="border-top:1px solid #e7e5e4;">
        <p style="font-size:14px;">This link expires in <strong>{{expiry_minutes}}</strong> minutes and works once. If you did not ask to reset your password, ignore this email and your current password will stay active.</p>
        <p style="font-size:14px;">For security help, contact {{support_email}}.</p>
        <p style="font-size:13px;">{{company_name}} — {{company_address}}</p>
      </td>
    </tr>
  </table>
</body>
</html>
`,
    label: "Password reset",
  },
};
