// Browser- and Node-safe email checking engine for /tools/email-checker.
// Runs @mailquilt/importers + @mailquilt/renderer checkEmail() directly on real
// pasted or dropped HTML with zero server uploads and zero hardcoded findings.
import { createHtmlEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { importHtml } from "@mailquilt/importers";
import {
  checkEmail,
  GMAIL_CLIP_BYTES,
  gmailKilobytes,
} from "@mailquilt/renderer";
import type {
  CompatibilityFeature,
  Problem,
  ProblemCode,
} from "@mailquilt/renderer";

import { MAX_IMPORT_BYTES } from "./converter.ts";

export type EmailCheckerSampleKey = "clean" | "clipped" | "outlook";

export const EMAIL_CHECKER_HANDOFF_KEY = "mailquilt:tools:checker-html";

export interface CheckerFinding {
  readonly category: string;
  readonly code: ProblemCode;
  readonly detail: string;
  readonly feature?: CompatibilityFeature;
  readonly title: string;
}

export interface EmailCheckSuccess {
  readonly blocking: readonly CheckerFinding[];
  readonly bytes: number;
  readonly clientNotes: readonly CheckerFinding[];
  readonly document: BlocksDocument | null;
  readonly gmailKb: number;
  readonly gmailState: "ok" | "over" | "warn";
  readonly html: string;
  readonly lines: number;
  readonly ok: true;
}

export interface EmailCheckFailure {
  readonly code: "empty" | "invalid-input" | "too-large";
  readonly detail: string;
  readonly ok: false;
  readonly title: string;
}

export type EmailCheckOutcome = EmailCheckFailure | EmailCheckSuccess;

/** Warning threshold (~85 KB) matching packages/renderer/src/check-compatibility.ts. */
export const GMAIL_WARN_BYTES = 85 * 1024;

const utf8ByteLength = (text: string) => new TextEncoder().encode(text).length;

const BLOCK_ONLY_CODES: ReadonlySet<ProblemCode> = new Set<ProblemCode>([
  "button-without-link",
  "low-button-contrast",
  "low-link-contrast",
  "low-text-contrast",
]);

const BLOCK_ONLY_COMPAT_FEATURES: ReadonlySet<CompatibilityFeature> =
  new Set<CompatibilityFeature>([
    "background-image-fallback",
    "dark-mode-contrast",
    "email-too-wide",
    "phone-only",
    "small-font-size",
    "web-font-fallback",
  ]);

const shortenClientName = (name: string): string => {
  if (name.startsWith("Classic Outlook")) {
    return "Classic Outlook";
  }
  if (name.startsWith("Gmail app (Android)")) {
    return "Gmail Android";
  }
  if (name.startsWith("Gmail app (iOS)")) {
    return "Gmail iOS";
  }
  if (name.startsWith("Gmail")) {
    return "Gmail";
  }
  if (name.startsWith("Screen readers")) {
    return "Screen readers";
  }
  if (name.startsWith("New Outlook")) {
    return "New Outlook";
  }
  return name;
};

const formatClients = (problem: Problem): string => {
  const compat = problem.compatibility;
  if (!compat) {
    return "Email clients";
  }
  const list = [...compat.unsupportedClients, ...(compat.partialClients ?? [])];
  if (list.length === 0) {
    return "Email clients";
  }
  const unique = [...new Set(list.map(shortenClientName))];
  return unique.slice(0, 3).join(", ");
};

const describeBlocking = (problem: Problem): CheckerFinding => {
  switch (problem.code) {
    case "html-too-large": {
      return {
        category: "Deliverability",
        code: problem.code,
        detail: problem.message,
        title: "HTML exceeds Gmail 102 KB limit",
      };
    }
    case "style-too-large": {
      return {
        category: "Deliverability",
        code: problem.code,
        detail: problem.message,
        title: "Stylesheet exceeds Gmail 8 KB limit",
      };
    }
    case "image-without-alt": {
      return {
        category: "Accessibility",
        code: problem.code,
        detail: problem.message,
        title: "Image missing alt text",
      };
    }
    case "image-without-src": {
      return {
        category: "Content",
        code: problem.code,
        detail: problem.message,
        title: "Image missing source URL",
      };
    }
    case "low-text-contrast": {
      const c = problem.contrast;
      return {
        category: "Accessibility",
        code: problem.code,
        detail: c
          ? `Text (${c.color} on ${c.background}) measures ${Math.floor(c.ratio * 10) / 10}:1; WCAG AA requires ${c.required}:1.`
          : problem.message,
        title: "Low text contrast",
      };
    }
    case "low-button-contrast": {
      const c = problem.contrast;
      return {
        category: "Accessibility",
        code: problem.code,
        detail: c
          ? `Button label (${c.color} on ${c.background}) measures ${Math.floor(c.ratio * 10) / 10}:1; WCAG AA requires ${c.required}:1.`
          : problem.message,
        title: "Low button contrast",
      };
    }
    case "low-link-contrast": {
      const c = problem.contrast;
      return {
        category: "Accessibility",
        code: problem.code,
        detail: c
          ? `Link text (${c.color} on ${c.background}) measures ${Math.floor(c.ratio * 10) / 10}:1; WCAG AA requires ${c.required}:1.`
          : problem.message,
        title: "Low link contrast",
      };
    }
    case "no-language": {
      return {
        category: "Accessibility",
        code: problem.code,
        detail: problem.message,
        title: "Missing HTML lang attribute",
      };
    }
    case "empty-preheader": {
      return {
        category: "Inbox preview",
        code: problem.code,
        detail: problem.message,
        title: "Missing preheader text",
      };
    }
    case "vague-link-text": {
      return {
        category: "Accessibility",
        code: problem.code,
        detail: problem.linkText
          ? `Link text "${problem.linkText}" does not describe its destination on its own.`
          : problem.message,
        title: "Vague link text",
      };
    }
    case "placeholder-link": {
      return {
        category: "Links",
        code: problem.code,
        detail: problem.message,
        title: "Placeholder link URL",
      };
    }
    case "button-without-link": {
      return {
        category: "Links",
        code: problem.code,
        detail: problem.message,
        title: "Button missing link URL",
      };
    }
    case "malformed-merge-tag": {
      return {
        category: "Merge Tags",
        code: problem.code,
        detail: problem.message,
        title: "Malformed Merge Tag",
      };
    }
    case "rtl-direction-mismatch": {
      return {
        category: "Accessibility",
        code: problem.code,
        detail: problem.message,
        title: "RTL language without dir=rtl",
      };
    }
    default: {
      return {
        category: "Check",
        code: problem.code,
        detail: problem.message,
        title: problem.title ?? problem.code.replaceAll("-", " "),
      };
    }
  }
};

const describeAdvisory = (problem: Problem): CheckerFinding => {
  const feature = problem.compatibility?.feature;
  const clients = formatClients(problem);
  const detail = problem.compatibility?.note ?? problem.message;
  switch (feature) {
    case "rgba-background": {
      return {
        category: clients,
        code: problem.code,
        detail,
        feature,
        title: "rgba() background",
      };
    }
    case "border-radius": {
      return {
        category: clients,
        code: problem.code,
        detail,
        feature,
        title: "border-radius corners",
      };
    }
    case "image-format": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Unsupported image format",
      };
    }
    case "dark-mode-contrast": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Dark-mode button contrast",
      };
    }
    case "html-css": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Limited CSS support",
      };
    }
    case "html-tags": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "HTML attribute or element note",
      };
    }
    case "insecure-image": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Non-HTTPS image URL",
      };
    }
    case "gmail-size-warning": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Approaching Gmail 102 KB limit",
      };
    }
    case "small-font-size": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Small font size (< 13px)",
      };
    }
    case "email-too-wide": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Wide email layout (> 680px)",
      };
    }
    case "heading-hierarchy": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "Skipped heading level",
      };
    }
    case "url-shortener": {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        feature,
        title: "URL shortener link",
      };
    }
    default: {
      return {
        category: clients,
        code: problem.code,
        detail: problem.message,
        ...(feature === undefined ? {} : { feature }),
        title: problem.title ?? "Client compatibility note",
      };
    }
  }
};

const problemKey = (problem: Problem): string =>
  `${problem.code}:${problem.compatibility?.feature ?? ""}:${problem.message}`;

const mergeBlockFindings = (
  htmlFindings: readonly Problem[],
  blockFindings: readonly Problem[]
): Problem[] => {
  const merged: Problem[] = [...htmlFindings];
  const seenKeys = new Set(merged.map(problemKey));
  for (const problem of blockFindings) {
    const isBlockOnlyProblem =
      problem.severity !== "advisory" && BLOCK_ONLY_CODES.has(problem.code);
    const isBlockOnlyAdvisory =
      problem.severity === "advisory" &&
      problem.compatibility?.feature !== undefined &&
      BLOCK_ONLY_COMPAT_FEATURES.has(problem.compatibility.feature);
    if (!isBlockOnlyProblem && !isBlockOnlyAdvisory) {
      continue;
    }
    const key = problemKey(problem);
    if (seenKeys.has(key)) {
      continue;
    }
    seenKeys.add(key);
    merged.push(problem);
  }
  return merged;
};

const gmailStateForBytes = (bytes: number): "ok" | "over" | "warn" => {
  if (bytes > GMAIL_CLIP_BYTES) {
    return "over";
  }
  if (bytes >= GMAIL_WARN_BYTES) {
    return "warn";
  }
  return "ok";
};

const tryImportBlocks = (raw: string): BlocksDocument | null => {
  try {
    return importHtml(raw, { allowHtmlFallback: true, defaultLanguage: "en" })
      .document;
  } catch {
    return null;
  }
};

/**
 * Runs Mailquilt's real `checkEmail()` rules on raw email HTML locally in the
 * browser or Node. Combines raw-HTML checks (`HtmlDocument`) with imported
 * Block checks (`BlocksDocument`) for WCAG AA contrast and dark-mode button
 * contrast without fabricating any findings.
 */
export const checkEmailHtmlInput = async (
  raw: string
): Promise<EmailCheckOutcome> => {
  if (raw.length > MAX_IMPORT_BYTES || utf8ByteLength(raw) > MAX_IMPORT_BYTES) {
    return {
      code: "too-large",
      detail:
        "Keep browser checks under 2 MB. For larger files or batch CI checks, run npx @mailquilt/editor-cli check locally.",
      ok: false,
      title: "File exceeds the 2 MB browser limit",
    };
  }

  if (raw.trim() === "") {
    return {
      code: "empty",
      detail: "Paste email HTML, upload an .html file, or load an example.",
      ok: false,
      title: "Nothing to check yet",
    };
  }

  const importedDocument = tryImportBlocks(raw);
  const preheader = importedDocument?.settings.preheader;
  const htmlDoc = createHtmlEmail({
    html: raw,
    ...(preheader ? { settings: { preheader } } : {}),
  });

  let htmlFindings: Problem[];
  try {
    htmlFindings = await checkEmail(htmlDoc, {
      compatibility: true,
      html: raw,
    });
  } catch (error) {
    return {
      code: "invalid-input",
      detail: error instanceof Error ? error.message : String(error),
      ok: false,
      title: "Couldn't check this HTML",
    };
  }

  let blockFindings: Problem[] = [];
  if (importedDocument) {
    try {
      blockFindings = await checkEmail(importedDocument, {
        compatibility: true,
        html: raw,
      });
    } catch {
      blockFindings = [];
    }
  }

  const merged = mergeBlockFindings(htmlFindings, blockFindings);
  const blocking = merged
    .filter((p) => p.severity !== "advisory")
    .map(describeBlocking);
  const clientNotes = merged
    .filter((p) => p.severity === "advisory")
    .map(describeAdvisory);

  const bytes = utf8ByteLength(raw);
  return {
    blocking,
    bytes,
    clientNotes,
    document: importedDocument,
    gmailKb: gmailKilobytes(bytes),
    gmailState: gmailStateForBytes(bytes),
    html: raw,
    lines: raw.split("\n").length,
    ok: true,
  };
};

const CLEAN_SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Field Notes — Issue 42</title>
</head>
<body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#111113;">
  <div style="display:none;max-height:0;overflow:hidden;">Why four product teams replaced always-on channel alerts with a single 4:00 PM summary.</div>
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="margin:0 auto;width:100%;max-width:600px;background-color:#ffffff;">
    <tr>
      <td style="padding:28px 32px 16px;border-bottom:1px solid #e4e4e7;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#111113;">Kestrel Journal</td>
            <td align="right" style="font-size:13px;color:#52525b;">Issue 42</td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 32px 24px;">
        <h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.18;color:#111113;">The quiet cost of always-on notifications</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#27272a;">Good morning, {{first_name}}.</p>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#27272a;">Most teams treat response speed as a proxy for commitment. Yet every ping that interrupts a design review or debugging session carries a recovery tax that never shows up in chat metrics.</p>
        <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#27272a;">Last quarter, three product groups replaced real-time channel alerts with a single 4:00 PM summary. Cycle times fell, documentation got sharper, and nobody missed an urgent escalation.</p>
        <p style="margin:0 0 24px;">
          <a href="https://example.com/field-notes/42" style="display:inline-block;padding:11px 20px;background-color:#111113;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Read the full essay</a>
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 32px;background-color:#fafafa;border-top:1px solid #e4e4e7;">
        <p style="margin:0;font-size:13px;line-height:1.5;color:#52525b;">Sent by Kestrel Journal · <a href="https://example.com/preferences" style="color:#111113;">Manage preferences</a></p>
      </td>
    </tr>
  </table>
</body>
</html>
`;

const buildClippedSampleHtml = (): string => {
  const archiveRows = Array.from({ length: 165 }, (_, index) => {
    const issue = 200 - index;
    return `    <tr>
      <td style="padding:14px 32px;border-top:1px solid #e4e4e7;background-color:#ffffff;">
        <p style="margin:0 0 4px;font-size:15px;font-weight:700;color:#111113;">Issue ${issue}: Practical notes on email rendering, typography, and delivery</p>
        <p style="margin:0;font-size:14px;line-height:1.55;color:#3f3f46;">A breakdown of how table widths, inline spacing, fallback fonts, and dark-mode color transforms behave across Apple Mail, Gmail, and Outlook desktop clients. Includes measured payload sizes and production regression notes for engineering teams shipping transactional templates.</p>
      </td>
    </tr>`;
  }).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Kestrel Journal — Issue 42 (Archive Edition)</title>
</head>
<body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#111113;">
  <div style="display:none;max-height:0;overflow:hidden;">Why four product teams replaced always-on channel alerts with a single 4:00 PM summary, plus the full archive index.</div>
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="margin:0 auto;width:100%;max-width:600px;background-color:#ffffff;">
    <tr>
      <td style="padding:28px 32px 16px;border-bottom:1px solid #e4e4e7;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#111113;">Kestrel Journal</td>
            <td align="right" style="font-size:13px;color:#52525b;">Issue 42</td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 32px 0;">
        <img src="https://editor.mailquilt.com/editor-small.webp" width="536" style="display:block;width:100%;height:auto;border:0;">
      </td>
    </tr>
    <tr>
      <td style="padding:24px 32px;background-color:rgba(250, 250, 250, 0.92);">
        <h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.18;color:#111113;">The quiet cost of always-on notifications</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#27272a;">Good morning, Hannah.</p>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#27272a;">Most teams treat response speed as a proxy for commitment. Yet every ping that interrupts a design review or debugging session carries a recovery tax that never shows up in chat metrics.</p>
        <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#27272a;">Last quarter, three product groups replaced real-time channel alerts with a single 4:00 PM summary. Cycle times fell, documentation got sharper, and nobody missed an urgent escalation.</p>
        <p style="margin:0 0 24px;">
          <a href="https://example.com/field-notes/42" style="display:inline-block;padding:11px 20px;background-color:#9a6b54;color:#111113;border-radius:8px;font-size:14px;font-weight:600;text-decoration:none;">Read the full essay</a>
        </p>
      </td>
    </tr>
${archiveRows}
    <tr>
      <td style="padding:20px 32px;background-color:#f5f5f4;border-top:1px solid #e4e4e7;">
        <p style="margin:0;font-size:13px;line-height:1.5;color:#a8a29e;">Kestrel Journal · 440 Market St, Suite 400 · Manage preferences</p>
      </td>
    </tr>
  </table>
</body>
</html>
`;
};

const OUTLOOK_SAMPLE_HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Quarterly Product Update</title>
</head>
<body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#111113;">
  <table width="600" cellspacing="0" cellpadding="0" style="margin:0 auto;width:100%;max-width:600px;background-color:#ffffff;box-shadow:0 8px 24px rgba(0,0,0,0.08);border-radius:12px;">
    <tr>
      <td style="padding:28px 32px;background-color:rgba(244, 244, 245, 0.85);">
        <div style="display:flex;gap:12px;align-items:center;margin-bottom:16px;">
          <img src="https://editor.mailquilt.com/editor-small.webp" alt="Release summary banner" style="max-width:100%;height:auto;">
        </div>
        <h1 style="margin:0 0 12px;font-size:24px;color:#111113;">Spring release highlights</h1>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#27272a;">We shipped automated pre-flight checks, faster template exports, and a unified dark-mode simulator for your inbox previews.</p>
        <p style="margin:0 0 18px;">
          <a href="https://example.com/changelog" style="display:inline-block;padding:10px 18px;background-color:#111113;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600;">click here</a>
        </p>
        <p style="margin:0;font-size:13px;color:#52525b;">Questions? Reply directly to this email.</p>
      </td>
    </tr>
  </table>
</body>
</html>
`;

export const EMAIL_CHECKER_SAMPLES: Record<
  EmailCheckerSampleKey,
  { readonly filename: string; readonly html: string; readonly label: string }
> = {
  clean: {
    filename: "kestrel-clean.html",
    html: CLEAN_SAMPLE_HTML,
    label: "Clean email",
  },
  clipped: {
    filename: "kestrel-clipped.html",
    html: buildClippedSampleHtml(),
    label: "Clipped >102 KB",
  },
  outlook: {
    filename: "outlook-issues.html",
    html: OUTLOOK_SAMPLE_HTML,
    label: "Outlook issues",
  },
};
