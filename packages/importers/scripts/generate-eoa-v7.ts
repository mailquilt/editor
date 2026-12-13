// Generates the Email on Acid #3 test emails for Mail Quilt 0.10.0 (Format v7).
// Run with: pnpm --filter @mailquilt/importers exec node --experimental-strip-types scripts/generate-eoa-v7.ts

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { loadDocument } from "@mailquilt/core";
import type {
  BlocksDocument,
  HtmlDocument,
  RichTextHeadingDocument,
  Row,
  TestPersona,
} from "@mailquilt/core";
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

import {
  importBeefree,
  importHtml,
  importMjml,
  importUnlayer,
} from "../dist/index.js";

const HERO_IMAGE = "https://editor.mailquilt.com/img/northbound-coffee.jpg";
const OUTPUT_DIR = path.resolve(
  import.meta.dirname,
  "../../../docs/qa/email-on-acid/0.10.0"
);

const PERSONA: TestPersona = {
  id: "eoa-v7-reader",
  label: "Maya Lin",
  values: {
    first_name: "Maya",
    plan: "Pro",
  },
};

const headingDoc = (text: string): RichTextHeadingDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const sectionBanner = (id: string, title: string): Row => ({
  columns: [
    {
      blocks: [
        {
          id: `${id}-heading`,
          props: {
            align: "left",
            color: "#ffffff",
            content: headingDoc(title),
            fontSize: 16,
            level: 2,
          },
          type: "heading",
        },
      ],
      id: `${id}-col`,
      props: {},
      width: 100,
    },
  ],
  id,
  props: {
    backgroundColor: "#18181b",
    paddingBottom: 10,
    paddingLeft: 20,
    paddingRight: 20,
    paddingTop: 10,
  },
});

const prefixRowIds = (rows: readonly Row[], prefix: string): Row[] =>
  rows.map((row, rowIndex) => ({
    ...row,
    columns: row.columns.map((column, colIndex) => ({
      ...column,
      blocks: column.blocks.map((block, blockIndex) => ({
        ...block,
        id: `${prefix}-r${rowIndex}-c${colIndex}-b${blockIndex}`,
      })),
      id: `${prefix}-r${rowIndex}-c${colIndex}`,
    })),
    id: `${prefix}-r${rowIndex}`,
  }));

// 1. Unlayer source JSON (hero + 2-column product spotlight + social/menu)
const UNLAYER_SOURCE = {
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
                  color: "#111827",
                  fontSize: "26px",
                  headingType: "h1",
                  text: "Autumn Roast Dispatch, {{first_name}}",
                  textAlign: "left",
                },
              },
              {
                type: "text",
                values: {
                  color: "#374151",
                  fontSize: "15px",
                  text: '<p>Imported from <strong>Unlayer JSON</strong> with rich marks, links, and a list. Explore the <a href="https://editor.mailquilt.com/docs/importers">importers guide</a>.</p><ul><li>Single-origin washed Ethiopia</li><li>Roasted every Tuesday morning</li></ul>',
                },
              },
            ],
            values: { padding: "8px" },
          },
        ],
        values: { backgroundColor: "#ffffff", padding: "16px 20px" },
      },
      {
        cells: [1, 1],
        columns: [
          {
            contents: [
              {
                type: "image",
                values: {
                  action: {
                    values: { href: "https://editor.mailquilt.com/examples" },
                  },
                  altText: "Freshly roasted Northbound Coffee bags",
                  src: { url: HERO_IMAGE, width: 260 },
                  textAlign: "center",
                },
              },
            ],
            values: { padding: "6px" },
          },
          {
            contents: [
              {
                type: "text",
                values: {
                  color: "#1f2937",
                  fontSize: "14px",
                  text: "<p>Two-column Unlayer row with a high-contrast button, social icons, and navigation menu.</p>",
                },
              },
              {
                type: "button",
                values: {
                  borderRadius: "6px",
                  buttonColors: {
                    backgroundColor: "#1d4ed8",
                    color: "#ffffff",
                  },
                  href: {
                    values: { href: "https://editor.mailquilt.com/examples" },
                  },
                  text: "<span>Shop Unlayer Roast</span>",
                  textAlign: "left",
                },
              },
              {
                type: "social",
                values: {
                  align: "left",
                  icons: {
                    icons: [
                      { name: "twitter", url: "https://x.com/mailquilt" },
                      {
                        name: "linkedin",
                        url: "https://linkedin.com/company/mailquilt",
                      },
                    ],
                  },
                },
              },
              {
                type: "menu",
                values: {
                  align: "left",
                  menu: {
                    items: [
                      {
                        link: {
                          values: {
                            href: "https://editor.mailquilt.com/docs",
                          },
                        },
                        text: "Docs",
                      },
                      {
                        link: {
                          values: {
                            href: "https://editor.mailquilt.com/examples",
                          },
                        },
                        text: "Examples",
                      },
                    ],
                  },
                },
              },
            ],
            values: { padding: "6px" },
          },
        ],
        values: { backgroundColor: "#f8fafc", padding: "12px 20px" },
      },
    ],
    values: {
      backgroundColor: "#f4f4f5",
      contentWidth: "600px",
      linkStyle: { linkColor: "#1d4ed8" },
      preheaderText:
        "Format v7 round-trip test across Unlayer, Beefree, MJML, and HTML importers",
      textColor: "#111827",
    },
  },
  counters: { u_row: 2 },
};

// 2. Beefree source JSON (4/8 grid columns, reverseOnPhone, button + spacer + social)
const BEEFREE_SOURCE = {
  page: {
    body: {
      container: { style: { "background-color": "#f4f4f5" } },
      content: {
        computedStyle: { linkColor: "#0f766e", messageWidth: "600px" },
        style: {
          "background-color": "#ffffff",
          color: "#0f172a",
          "font-family": "Arial, Helvetica, sans-serif",
        },
      },
    },
    description: "Beefree digest",
    rows: [
      {
        columns: [
          {
            "grid-columns": 4,
            modules: [
              {
                descriptor: {
                  heading: {
                    style: {
                      color: "#0f172a",
                      "font-size": "20px",
                      "text-align": "left",
                    },
                    text: "Beefree 4/8 Grid",
                    title: "h2",
                  },
                },
                type: "mailup-bee-newsletter-modules-heading",
              },
              {
                descriptor: {
                  paragraph: {
                    html: "<p>Hello {{first_name}}, this 33% / 67% split came from <strong>Beefree JSON</strong>.</p>",
                    style: { "font-size": "14px" },
                  },
                },
                type: "mailup-bee-newsletter-modules-paragraph",
              },
            ],
            style: { "background-color": "#ffffff", "padding-right": "10px" },
          },
          {
            "grid-columns": 8,
            modules: [
              {
                descriptor: {
                  paragraph: {
                    html: "<p>Your <strong>{{plan}}</strong> workspace can import Beefree templates directly into editable Mail Quilt blocks.</p>",
                    style: { "font-size": "14px" },
                  },
                },
                type: "mailup-bee-newsletter-modules-paragraph",
              },
              {
                descriptor: {
                  button: {
                    href: "https://editor.mailquilt.com/docs/importers",
                    label: "Inspect Beefree Import",
                    style: {
                      "background-color": "#0f766e",
                      "border-radius": "6px",
                      color: "#ffffff",
                    },
                  },
                  style: { "text-align": "left" },
                },
                type: "mailup-bee-newsletter-modules-button",
              },
              {
                descriptor: {
                  spacer: { style: { height: "12px" } },
                },
                type: "mailup-bee-newsletter-modules-spacer",
              },
              {
                descriptor: {
                  iconsList: {
                    icons: [
                      {
                        image: {
                          alt: "Instagram",
                          href: "https://instagram.com/mailquilt",
                        },
                        name: "instagram",
                      },
                    ],
                  },
                },
                type: "mailup-bee-newsletter-modules-social",
              },
            ],
            style: {},
          },
        ],
        content: {
          computedStyle: {
            rowColStackOnMobile: true,
            rowReverseColStackOnMobile: false,
          },
          style: { "background-color": "#ffffff" },
        },
      },
    ],
  },
};

// 3. MJML source (mj-section, mj-table, mj-button, mj-divider)
const MJML_SOURCE = `
<mjml lang="en" dir="ltr">
  <mj-head>
    <mj-attributes>
      <mj-all font-family="Arial, Helvetica, sans-serif" color="#1f2937" />
      <mj-button background-color="#9a3412" border-radius="6px" />
    </mj-attributes>
  </mj-head>
  <mj-body background-color="#f4f4f5" width="600px">
    <mj-section background-color="#ffffff" padding="16px 20px">
      <mj-column width="50%">
        <mj-text font-size="18px"><h3>MJML Plan Comparison</h3></mj-text>
        <mj-table>
          <tr><th>Tier</th><th>Monthly</th></tr>
          <tr><td>Starter</td><td>$0</td></tr>
          <tr><td>Pro</td><td>$29</td></tr>
        </mj-table>
      </mj-column>
      <mj-column width="50%">
        <mj-text font-size="14px"><p>Imported from <strong>MJML</strong> with attributes, tables, buttons, and dividers mapped cleanly.</p></mj-text>
        <mj-button href="https://editor.mailquilt.com/docs/importers" color="#ffffff">View MJML Guide</mj-button>
        <mj-divider border-color="#d4d4d8" border-width="1px" />
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

// 4. Raw HTML email source (table-based marketing HTML -> BlocksDocument)
const HTML_SOURCE = `<!doctype html>
<html lang="en" dir="ltr">
  <head><title>HTML Import</title></head>
  <body bgcolor="#f4f4f5" style="font-family: Arial, Helvetica, sans-serif; color: #111827;">
    <table width="600" bgcolor="#ffffff" align="center" cellpadding="0" cellspacing="0">
      <tr>
        <td style="padding: 16px 20px;">
          <h2 style="color: #111827;">Legacy HTML Table Imported</h2>
          <p>This section was parsed from table-based <strong>raw HTML</strong> into native Mail Quilt rows, headings, text, buttons, and a footer divider.</p>
          <table role="presentation" cellpadding="0" cellspacing="0">
            <tr>
              <td bgcolor="#111827" style="border-radius: 6px;">
                <a href="https://editor.mailquilt.com/docs/html-mode" style="color: #ffffff; padding: 10px 18px; display: inline-block;">Read HTML Mode Docs</a>
              </td>
            </tr>
          </table>
          <hr style="border-top: 1px solid #d4d4d8;" />
          <p style="font-size: 12px; color: #52525b;">Mail Quilt QA · <a href="https://editor.mailquilt.com/examples">Unsubscribe</a></p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

// Run all four importers and assert each produces a valid v7 BlocksDocument
const unlayerImported = importUnlayer(UNLAYER_SOURCE);
const beefreeImported = importBeefree(BEEFREE_SOURCE);
const mjmlImported = importMjml(MJML_SOURCE);
const htmlImported = importHtml(HTML_SOURCE);

const individualImports = [
  { label: "Unlayer JSON", prefix: "unlayer", result: unlayerImported },
  { label: "Beefree JSON", prefix: "beefree", result: beefreeImported },
  { label: "MJML", prefix: "mjml", result: mjmlImported },
  { label: "Raw HTML", prefix: "html", result: htmlImported },
] as const;

for (const item of individualImports) {
  const checked = loadDocument(item.result.document);
  if (!checked.ok) {
    throw new Error(
      `Importer "${item.label}" produced invalid v7 document: ${checked.reason}`
    );
  }
}

const combinedImportedDoc: BlocksDocument = {
  kind: "blocks",
  rows: [
    sectionBanner("banner-unlayer", "1. Imported from Unlayer JSON"),
    ...prefixRowIds(unlayerImported.document.rows, "unlayer"),
    sectionBanner("banner-beefree", "2. Imported from Beefree JSON"),
    ...prefixRowIds(beefreeImported.document.rows, "beefree"),
    sectionBanner("banner-mjml", "3. Imported from MJML"),
    ...prefixRowIds(mjmlImported.document.rows, "mjml"),
    sectionBanner("banner-html", "4. Imported from Raw HTML"),
    ...prefixRowIds(htmlImported.document.rows, "html"),
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader:
      "Email on Acid #3: Unlayer, Beefree, MJML, and HTML importer round-trip",
    width: 600,
  },
  version: 7,
};

// Email 2: Standalone Full HTML Mode document (kind: "html") with responsive CSS,
// dark-mode rules, Outlook MSO ghost tables, and {{merge_tag}} persona substitution.
const RAW_HTML_MODE_MARKUP = `<!doctype html>
<html lang="en" dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>Mail Quilt Full HTML Mode — Email on Acid #3</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:AllowPNG/>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; display: block; }
    body { margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: #f4f4f5; }
    @media only screen and (max-width: 620px) {
      .mq-container { width: 100% !important; max-width: 100% !important; }
      .mq-stack { display: block !important; width: 100% !important; max-width: 100% !important; }
      .mq-pad { padding: 20px 16px !important; }
    }
    @media (prefers-color-scheme: dark) {
      body, .mq-outer { background-color: #111113 !important; }
      .mq-card { background-color: #1c1c20 !important; }
      .mq-heading { color: #fafafa !important; }
      .mq-copy { color: #d4d4d8 !important; }
      .mq-muted { color: #a1a1aa !important; }
    }
  </style>
</head>
<body class="mq-outer" style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">Full HTML Mode Format v7 passthrough test with MSO ghost tables and dark mode&#847;&#8204;&nbsp;&#847;&#8204;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mq-outer" style="background-color:#f4f4f5;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]>
        <table role="presentation" align="center" border="0" cellspacing="0" cellpadding="0" width="600">
        <tr>
        <td align="center" valign="top" width="600">
        <![endif]-->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mq-container mq-card" style="max-width:600px;background-color:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td class="mq-pad" style="background-color:#18181b;padding:28px 32px;text-align:left;">
              <p style="margin:0 0 8px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#d4d4d8;">Full HTML Mode · Format v7</p>
              <h1 style="margin:0 0 12px 0;font-size:26px;line-height:1.25;color:#ffffff;font-weight:700;">Hi {{first_name}}, your raw HTML stays intact</h1>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#e4e4e7;">On the <strong>{{plan}}</strong> workspace, Mail Quilt renders <code>kind: "html"</code> documents without running MJML or stripping MSO conditional comments.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="#b45309" style="border-radius:6px;">
                    <a href="https://editor.mailquilt.com/docs/html-mode" target="_blank" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:6px;mso-padding-alt:12px 22px;">Open HTML Mode Guide</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="mq-pad" style="padding:24px 32px;">
              <!--[if mso]>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
              <td width="256" valign="top">
              <![endif]-->
              <div class="mq-stack" style="display:inline-block;width:100%;max-width:256px;vertical-align:top;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:0 8px 16px 0;">
                      <img src="${HERO_IMAGE}" alt="Northbound Coffee bags on a counter" width="248" style="width:100%;max-width:248px;height:auto;border-radius:6px;" />
                    </td>
                  </tr>
                </table>
              </div>
              <!--[if mso]>
              </td>
              <td width="280" valign="top">
              <![endif]-->
              <div class="mq-stack" style="display:inline-block;width:100%;max-width:280px;vertical-align:top;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:0 0 16px 8px;">
                      <h2 class="mq-heading" style="margin:0 0 8px 0;font-size:18px;line-height:1.3;color:#111827;">MSO Ghost Table + Fluid Hybrid</h2>
                      <p class="mq-copy" style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#374151;">This two-column block relies on <code>&lt;!--[if mso]&gt;</code> ghost tables that classic Outlook needs and modern clients ignore.</p>
                      <p class="mq-copy" style="margin:0;font-size:14px;line-height:1.6;color:#374151;"><a href="https://editor.mailquilt.com/docs/importers" style="color:#1d4ed8;text-decoration:underline;">Read the importers reference</a></p>
                    </td>
                  </tr>
                </table>
              </div>
              <!--[if mso]>
              </td>
              </tr>
              </table>
              <![endif]-->
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #e4e4e7;padding:18px 32px;text-align:center;">
              <p class="mq-muted" style="margin:0;font-size:12px;line-height:1.5;color:#52525b;">Mail Quilt 0.10.0 Email on Acid #3 · <a href="https://editor.mailquilt.com/examples" style="color:#52525b;text-decoration:underline;">Unsubscribe</a></p>
            </td>
          </tr>
        </table>
        <!--[if mso]>
        </td>
        </tr>
        </table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;

const htmlModeDoc: HtmlDocument = {
  html: RAW_HTML_MODE_MARKUP,
  kind: "html",
  settings: {
    language: "en",
    preheader:
      "Full HTML Mode Format v7 passthrough test with MSO ghost tables and dark mode",
  },
  version: 7,
};

await mkdir(OUTPUT_DIR, { recursive: true });

const SUITE = [
  {
    covers:
      "All 4 `@mailquilt/importers` formats (`importUnlayer`, `importBeefree`, `importMjml`, `importHtml`) imported to `v7` `BlocksDocument` and rendered via `renderEmail` with persona substitution",
    doc: combinedImportedDoc,
    name: "01-imported-roundtrip-all-formats",
    persona: PERSONA,
  },
  {
    covers:
      'Full HTML Mode `HtmlDocument` (`kind: "html"`) rendered verbatim via `renderEmail` with MSO ghost tables, dark-mode CSS, responsive media queries, and persona substitution',
    doc: htmlModeDoc,
    name: "02-html-mode-export",
    persona: PERSONA,
  },
] as const;

const summaryLines = [
  "# Email on Acid #3 — Mail Quilt 0.10.0 (Format v7)",
  "",
  'Fixed test emails generated by `packages/importers/scripts/generate-eoa-v7.ts` covering Format `v7` multi-format imports (`@mailquilt/importers`: Unlayer, Beefree, MJML, raw HTML) round-tripped through `BlocksDocument` -> `renderEmail`, plus a standalone Full HTML Mode `HtmlDocument` (`kind: "html"`) passthrough export.',
  "",
  "| Email | What it covers | HTML size | Check problems |",
  "| --- | --- | ---: | ---: |",
];

const rows = await Promise.all(
  SUITE.map(async ({ covers, doc, name, persona }) => {
    const loaded = loadDocument(doc);
    if (!loaded.ok) {
      throw new Error(`Invalid EoA document "${name}": ${loaded.reason}`);
    }
    const opts = { persona };
    const html = await renderEmail(loaded.document, opts);
    const text = renderText(loaded.document, opts);
    const problems = await checkEmail(loaded.document, {
      ...opts,
      html,
    });
    const bytes = new TextEncoder().encode(html).length;
    if (bytes >= 102 * 1024) {
      throw new Error(
        `EoA email "${name}" exceeds 102 KB Gmail clip limit (${bytes} bytes)`
      );
    }
    await Promise.all([
      writeFile(
        path.join(OUTPUT_DIR, `${name}.json`),
        `${JSON.stringify(loaded.document, null, 2)}\n`
      ),
      writeFile(path.join(OUTPUT_DIR, `${name}.html`), html),
      writeFile(path.join(OUTPUT_DIR, `${name}.txt`), `${text}\n`),
    ]);
    const kb = (bytes / 1024).toFixed(1);
    console.log(
      `${name}: ${kb} KB, ${problems.length} check problems`,
      problems.map((p) => p.code)
    );
    return `| \`${name}.html\` | ${covers} | ${kb} KB | ${problems.length} |`;
  })
);

// Also write the un-evaluated Liquid ESP template of Email 2 for template syntax reference
const liquidHtml = await renderEmail(htmlModeDoc, {
  mergeTagSyntax: "liquid",
});
await writeFile(
  path.join(OUTPUT_DIR, "02-html-mode-liquid-template.html"),
  liquidHtml
);

const importSummary = individualImports.map(
  ({ label, result }) =>
    `- **${label}:** ${result.document.rows.length} row(s), ${result.warnings.length} warning(s)`
);

summaryLines.push(
  ...rows,
  "",
  "Also generated `02-html-mode-liquid-template.html` (un-evaluated Liquid ESP template syntax reference; upload `01-imported-roundtrip-all-formats.html` and `02-html-mode-export.html` to Email on Acid).",
  "",
  "## Importer Round-Trip Stats",
  "",
  ...importSummary,
  "",
  "## Inspection Checklist",
  "",
  "- **Classic Outlook (2016–2024, Microsoft 365):** All four imported sections (Unlayer 2-col with image/button/social/menu, Beefree 4/8 grid, MJML 2-col table + button, raw HTML table) stay within 600px with intact borders and spacing; in `02-html-mode-export.html`, MSO ghost tables hold the 2-column image+copy layout side by side and the button renders cleanly.",
  "- **Gmail (Web, Android, iOS) & Yahoo / AOL:** Persona substitution resolves `Maya` and `Pro` across both emails; imported Unlayer/Beefree/MJML/HTML columns stack cleanly on mobile; `02-html-mode-export.html` responsive media queries stack columns on phones without horizontal overflow.",
  "- **Apple Mail, iOS Mail, Outlook.com, New Outlook, Outlook for Mac, European webmail (GMX, Web.de, T-Online, Libero, Free.fr):** Light and dark mode legibility on dark section banners, blue/teal/rust/slate buttons, MJML table, and the Full HTML Mode dark-mode CSS (`@media (prefers-color-scheme: dark)`).",
  "- **After passing Email on Acid #3:** Update `apps/docs/docs/email-clients.mdx` with the run date, screenshot count, and any client notes found before cutting `0.10.0`.",
  ""
);

await writeFile(path.join(OUTPUT_DIR, "README.md"), summaryLines.join("\n"));
