// Browser- and Node-safe conversion pipeline for /convert.
// Runs @mailquilt/importers + @mailquilt/renderer completely locally with zero
// server uploads, returning validated Format v7 JSON, email-client HTML,
// preview HTML, import diagnostics, and Check findings.
import type { BlocksDocument } from "@mailquilt/core";
import { safeImportEmail } from "@mailquilt/importers";
import type {
  ImportErrorCode,
  ImportFormat,
  ImportWarning,
} from "@mailquilt/importers";
import { checkEmail, GMAIL_CLIP_BYTES, renderEmail } from "@mailquilt/renderer";
import type { Problem } from "@mailquilt/renderer";

import { emailShape, htmlSize } from "./measure.ts";

export type ConverterFormatChoice = "auto" | ImportFormat;

export type ConverterErrorCode = ImportErrorCode | "empty" | "too-large";

/** Guard against freezing the browser tab on multi-megabyte pastes/uploads. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export const FORMAT_LABELS: Record<ImportFormat, string> = {
  beefree: "Beefree JSON",
  html: "HTML",
  markdown: "Markdown",
  mjml: "MJML",
  unlayer: "Unlayer JSON",
};

export interface ConvertSuccess {
  readonly blockingProblems: readonly Problem[];
  readonly document: BlocksDocument;
  readonly format: ImportFormat;
  readonly html: string;
  readonly htmlBytes: number;
  readonly json: string;
  readonly ok: true;
  readonly overGmailLimit: boolean;
  readonly shape: string;
  readonly size: string;
  readonly warnings: readonly ImportWarning[];
}

export interface ConvertFailure {
  readonly code: ConverterErrorCode;
  readonly detail: string;
  readonly format?: ImportFormat;
  readonly ok: false;
  readonly title: string;
}

export type ConvertOutcome = ConvertFailure | ConvertSuccess;

const errorHeadline = (
  code: ConverterErrorCode,
  format?: ImportFormat
): string => {
  const formatName = format ? FORMAT_LABELS[format] : undefined;
  switch (code) {
    case "empty": {
      return "Nothing to convert yet";
    }
    case "too-large": {
      return "File exceeds the 2 MB browser limit";
    }
    case "invalid-json": {
      return "Couldn't parse JSON (invalid-json)";
    }
    case "unknown-format": {
      return "Couldn't detect the email format (unknown-format)";
    }
    case "invalid-structure": {
      return formatName
        ? `Missing expected ${formatName} structure (invalid-structure)`
        : "Missing expected document structure (invalid-structure)";
    }
    case "validation-failed": {
      return "Converted document failed validation (validation-failed)";
    }
    case "unsupported-format": {
      return "Unsupported email format (unsupported-format)";
    }
    default: {
      return "Couldn't import this input (invalid-input)";
    }
  }
};

const withPeriod = (message: string): string => {
  const trimmed = message.trim();
  if (trimmed === "") {
    return "";
  }
  return /[.!?]$/u.test(trimmed) ? trimmed : `${trimmed}.`;
};

const errorActionHint = (
  code: ConverterErrorCode,
  rawMessage: string
): string => {
  const sentence = withPeriod(rawMessage);
  switch (code) {
    case "invalid-json": {
      return `${sentence} Fix the JSON syntax error, or switch Format to MJML or HTML.`;
    }
    case "unknown-format": {
      return "Expected Unlayer JSON (body.rows), Beefree JSON (page.rows), MJML (<mjml>), or HTML markup. Pick a format explicitly or load an example.";
    }
    case "invalid-structure": {
      return `${sentence} Check that you pasted the full template export, or switch Format to Auto.`;
    }
    default: {
      return sentence;
    }
  }
};

const utf8ByteLength = (text: string) => new TextEncoder().encode(text).length;

/**
 * Converts pasted or uploaded Unlayer JSON, Beefree JSON, MJML, or HTML into
 * Format v7 JSON, rendered email HTML, and pre-flight Check findings.
 */
export const convertEmailInput = async (
  raw: string,
  from: ConverterFormatChoice = "auto"
): Promise<ConvertOutcome> => {
  // Fast length check before allocating trimmed or UTF-8 encoded copies.
  if (raw.length > MAX_IMPORT_BYTES || utf8ByteLength(raw) > MAX_IMPORT_BYTES) {
    return {
      code: "too-large",
      detail:
        "Keep browser conversions under 2 MB. For larger files or batch migrations, run npx @mailquilt/editor-cli import locally.",
      ok: false,
      title: errorHeadline("too-large"),
    };
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return {
      code: "empty",
      detail:
        "Paste Unlayer JSON, Beefree JSON, MJML or HTML, upload a file, or load an example.",
      ok: false,
      title: errorHeadline("empty"),
    };
  }

  // Catch syntax-broken JSON explicitly (skip `{{...}}` template syntax in Auto mode).
  if (
    ((from === "unlayer" || from === "beefree") && trimmed.startsWith("{")) ||
    (from === "auto" && trimmed.startsWith("{") && !trimmed.startsWith("{{"))
  ) {
    try {
      JSON.parse(trimmed);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Invalid JSON syntax.";
      return {
        code: "invalid-json",
        detail: errorActionHint("invalid-json", reason),
        ...(from === "auto" ? {} : { format: from }),
        ok: false,
        title: errorHeadline("invalid-json"),
      };
    }
  }

  const imported = safeImportEmail(trimmed, {
    allowHtmlFallback: true,
    defaultLanguage: "en",
    from,
  });

  if (!imported.ok) {
    return {
      code: imported.code,
      detail: errorActionHint(imported.code, imported.message),
      ...(imported.format === undefined ? {} : { format: imported.format }),
      ok: false,
      title: errorHeadline(imported.code, imported.format),
    };
  }

  let html: string;
  let findings: readonly Problem[];
  try {
    html = await renderEmail(imported.document);
    findings = await checkEmail(imported.document, { html });
  } catch (error) {
    return {
      code: "invalid-input",
      detail: withPeriod(
        error instanceof Error ? error.message : String(error)
      ),
      format: imported.format,
      ok: false,
      title: "Couldn't render converted email",
    };
  }

  const blockingProblems = findings.filter(
    (problem) => problem.severity !== "advisory"
  );
  const htmlBytes = utf8ByteLength(html);

  return {
    blockingProblems,
    document: imported.document,
    format: imported.format,
    html,
    htmlBytes,
    json: `${JSON.stringify(imported.document, null, 2)}\n`,
    ok: true,
    overGmailLimit: htmlBytes > GMAIL_CLIP_BYTES,
    shape: emailShape(imported.document),
    size: htmlSize(html),
    warnings: imported.warnings,
  };
};

/** Realistic example inputs for visitors testing the converter without a file handy. */
export const CONVERTER_SAMPLES: Record<
  Exclude<ImportFormat, "markdown">,
  { readonly filename: string; readonly source: string }
> = {
  beefree: {
    filename: "beefree-launch.json",
    source: `${JSON.stringify(
      {
        page: {
          body: {
            container: {
              style: { "background-color": "#f4f4f5" },
            },
            content: {
              computedStyle: { linkColor: "#111113" },
              style: {
                color: "#18181b",
                "font-family": "Arial, Helvetica, sans-serif",
              },
            },
            webFonts: [],
          },
          description:
            "Faster exports, dark-mode inbox previews, and built-in server HTML rendering.",
          rows: [
            {
              columns: [
                {
                  "grid-columns": 12,
                  modules: [
                    {
                      descriptor: {
                        heading: {
                          style: {
                            color: "#09090b",
                            "font-size": "24px",
                          },
                          text: "Spring release notes are live",
                          title: "h1",
                        },
                      },
                      type: "mailup-bee-newsletter-modules-heading",
                    },
                    {
                      descriptor: {
                        paragraph: {
                          html: "<p>Hi {{first_name}}, we shipped faster exports, dark-mode inbox previews, and built-in server HTML rendering.</p>",
                          style: {
                            color: "#3f3f46",
                            "font-size": "15px",
                          },
                        },
                      },
                      type: "mailup-bee-newsletter-modules-paragraph",
                    },
                    {
                      descriptor: {
                        button: {
                          href: "https://example.com/changelog",
                          label: "Read the changelog",
                          style: {
                            "background-color": "#111113",
                            "border-radius": "6px",
                            color: "#ffffff",
                          },
                        },
                      },
                      type: "mailup-bee-newsletter-modules-button",
                    },
                  ],
                  style: {
                    "background-color": "#ffffff",
                    "padding-bottom": "24px",
                    "padding-left": "28px",
                    "padding-right": "28px",
                    "padding-top": "28px",
                  },
                },
              ],
              container: { style: { "background-color": "#f4f4f5" } },
              content: { style: { "background-color": "#ffffff" } },
            },
          ],
          title: "Spring release notes",
        },
      },
      null,
      2
    )}\n`,
  },
  html: {
    filename: "security-alert.html",
    source: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>New sign-in detected</title>
</head>
<body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;">New sign-in detected from Chrome on macOS in Bengaluru.</div>
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="margin:0 auto;background-color:#ffffff;">
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:22px;color:#09090b;">New sign-in to your workspace</h1>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#3f3f46;">
          Hi {{first_name}}, we noticed a sign-in from Chrome on macOS in Bengaluru. If this was you, no action is needed.
        </p>
        <p style="margin:0 0 18px;">
          <a href="https://example.com/security" style="display:inline-block;padding:10px 18px;background-color:#111113;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Review account activity</a>
        </p>
        <hr style="border:0;border-top:1px solid #e4e4e7;margin:20px 0;">
        <p style="margin:0;font-size:13px;color:#71717a;">Sent by Northbound Security</p>
      </td>
    </tr>
  </table>
</body>
</html>
`,
  },
  mjml: {
    filename: "welcome.mjml",
    source: `<mjml>
  <mj-head>
    <mj-title>Welcome aboard</mj-title>
    <mj-preview>Your workspace is ready — invite your team or ship your first template.</mj-preview>
  </mj-head>
  <mj-body background-color="#f4f4f5">
    <mj-section background-color="#ffffff" padding="28px">
      <mj-column>
        <mj-text font-size="24px" font-weight="700" color="#09090b">
          Welcome to Northbound, {{first_name}}
        </mj-text>
        <mj-text font-size="15px" line-height="1.6" color="#3f3f46">
          Your workspace is live. Confirm your email address to start sending transactional and lifecycle emails.
        </mj-text>
        <mj-button align="left" background-color="#111113" color="#ffffff" border-radius="6px" href="https://example.com/confirm">
          Confirm your address
        </mj-button>
      </mj-column>
    </mj-section>
    <mj-section background-color="#fafafa" padding="16px 28px">
      <mj-column>
        <mj-text font-size="13px" color="#52525b">
          Need help migrating templates? Reply directly to this email.
        </mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`,
  },
  unlayer: {
    filename: "unlayer-receipt.json",
    source: `${JSON.stringify(
      {
        body: {
          rows: [
            {
              cells: [1],
              columns: [
                {
                  contents: [
                    {
                      type: "heading",
                      values: {
                        color: "#09090b",
                        fontSize: "24px",
                        headingType: "h1",
                        text: "Receipt for Order #{{order_id}}",
                      },
                    },
                    {
                      type: "text",
                      values: {
                        color: "#3f3f46",
                        fontSize: "15px",
                        text: "<p>Thanks {{first_name}} — your Pro plan payment succeeded and your invoice is ready.</p>",
                      },
                    },
                    {
                      type: "divider",
                      values: {
                        border: {
                          borderTopColor: "#e4e4e7",
                          borderTopStyle: "solid",
                          borderTopWidth: "1px",
                        },
                      },
                    },
                    {
                      type: "button",
                      values: {
                        buttonColors: {
                          backgroundColor: "#111113",
                          color: "#ffffff",
                        },
                        href: {
                          values: { href: "https://example.com/invoices" },
                        },
                        text: "View invoice PDF",
                      },
                    },
                  ],
                  values: {
                    backgroundColor: "#ffffff",
                    padding: "28px",
                  },
                },
              ],
              values: {
                backgroundColor: "#f4f4f5",
                columnsBackgroundColor: "#ffffff",
              },
            },
            {
              cells: [1, 1],
              columns: [
                {
                  contents: [
                    {
                      type: "text",
                      values: {
                        color: "#52525b",
                        fontSize: "13px",
                        text: "<p><strong>Plan</strong><br>Pro Workspace (Monthly)</p>",
                      },
                    },
                  ],
                  values: { padding: "16px 28px" },
                },
                {
                  contents: [
                    {
                      type: "text",
                      values: {
                        color: "#52525b",
                        fontSize: "13px",
                        text: "<p><strong>Total paid</strong><br>$49.00 USD</p>",
                      },
                    },
                  ],
                  values: { padding: "16px 28px" },
                },
              ],
              values: {
                backgroundColor: "#f4f4f5",
                columnsBackgroundColor: "#fafafa",
              },
            },
          ],
          values: {
            backgroundColor: "#f4f4f5",
            contentWidth: "600px",
            fontFamily: { value: "Arial, Helvetica, sans-serif" },
            preheaderText:
              "Your Pro plan invoice for Order #{{order_id}} is ready.",
          },
        },
        counters: {
          u_column: 3,
          u_content_button: 1,
          u_content_divider: 1,
          u_content_heading: 1,
          u_content_text: 3,
          u_row: 2,
        },
      },
      null,
      2
    )}\n`,
  },
};
