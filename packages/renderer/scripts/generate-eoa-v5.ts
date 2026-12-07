// Generates the fixed Email on Acid #1 test emails for Mail Quilt 0.7.0 (Format v5).
// Run with: pnpm --filter @mailquilt/renderer exec node --experimental-strip-types scripts/generate-eoa-v5.ts

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { defineCustomBlock, loadDocument } from "@mailquilt/core";
import type { BlocksDocument, RichTextHeadingDocument } from "@mailquilt/core";
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

const HERO_IMAGE = "https://editor.mailquilt.com/img/northbound-coffee.jpg";
const OUTPUT_DIR = path.resolve(
  import.meta.dirname,
  "../../../docs/qa/email-on-acid/0.7.0"
);

const paragraph = (text: string): RichTextHeadingDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

interface ProductCardProps {
  title: string;
  price: string;
  badge?: string;
  imageUrl?: string;
  ctaLabel: string;
  ctaUrl: string;
  accentColor?: string;
}

const productCardBlock = defineCustomBlock<ProductCardProps>({
  category: "Commerce",
  defaults: {
    accentColor: "#b45309",
    badge: "Single origin",
    ctaLabel: "Shop roast",
    ctaUrl: "https://editor.mailquilt.com/examples",
    imageUrl: HERO_IMAGE,
    price: "$18 / 250g",
    title: "Ethiopia Yirgacheffe",
  },
  description: "Featured coffee roast card for Email on Acid #1.",
  fields: [
    { key: "title", label: "Title", required: true, type: "text" },
    { key: "price", label: "Price", type: "text" },
    { key: "badge", label: "Badge", type: "text" },
    { key: "imageUrl", label: "Image", type: "image" },
    { key: "ctaLabel", label: "Button label", required: true, type: "text" },
    { key: "ctaUrl", label: "Button link", required: true, type: "url" },
    {
      key: "accentColor",
      label: "Accent color",
      solidOnly: true,
      type: "color",
    },
  ],
  label: "Product card",
  renderHtml(props, ctx) {
    const font = ctx.settings.fontFamily;
    const textColor = ctx.style.textColor ?? "#14161a";
    const accent = props.accentColor ?? "#b45309";
    const imgRow = props.imageUrl
      ? `<tr><td style="padding-bottom:12px;"><img src="${escapeHtml(props.imageUrl)}" alt="${escapeHtml(props.title)}" width="536" style="display:block;border:0;width:100%;max-width:100%;height:auto;border-radius:6px;" /></td></tr>`
      : "";
    const badgeRow = props.badge
      ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${escapeHtml(accent)};margin-bottom:4px;">${escapeHtml(props.badge)}</div>`
      : "";
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e4e4e7;border-radius:8px;background-color:#ffffff;"><tbody><tr><td style="padding:16px;font-family:${escapeHtml(font)};color:${escapeHtml(textColor)};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tbody>${imgRow}<tr><td>${badgeRow}<div style="font-size:18px;font-weight:700;line-height:24px;">${escapeHtml(props.title)}</div><div style="font-size:14px;color:#52525b;margin:4px 0 12px 0;">${escapeHtml(props.price)}</div><a href="${escapeHtml(props.ctaUrl)}" style="display:inline-block;background-color:${escapeHtml(accent)};color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 16px;border-radius:6px;">${escapeHtml(props.ctaLabel)}</a></td></tr></tbody></table></td></tr></tbody></table>`;
  },
  renderText(props) {
    return `${props.title} (${props.price})\n${props.ctaLabel}: ${props.ctaUrl}`;
  },
  type: "product-card",
});

const backgroundsAndResponsiveDoc: BlocksDocument = {
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "hero-heading",
              props: {
                align: "center",
                color: "#ffffff",
                content: paragraph("Row Background Image (VML + CSS)"),
                fontSize: 28,
                level: 1,
                phone: { align: "left", fontSize: 22 },
              },
              type: "heading",
            },
            {
              id: "hero-body",
              props: {
                align: "center",
                color: "#f4f4f5",
                content: paragraph(
                  "Full-width Row with cover background image, centered focal point, and solid #14161a fallback. Phone overrides align left."
                ),
                fontSize: 16,
                phone: { align: "left", fontSize: 15 },
              },
              type: "text",
            },
            {
              id: "hero-cta",
              props: {
                align: "center",
                backgroundColor: "#b45309",
                color: "#ffffff",
                href: "https://editor.mailquilt.com/docs/document-format",
                label: "Inspect format v5",
                phone: { align: "left", fontSize: 15 },
              },
              type: "button",
            },
          ],
          id: "hero-col",
          props: {
            paddingBottom: 24,
            paddingLeft: 24,
            paddingRight: 24,
            paddingTop: 24,
          },
          width: 100,
        },
      ],
      id: "row-hero-bg",
      props: {
        backgroundColor: "#14161a",
        backgroundImage: {
          position: "center",
          repeat: "no-repeat",
          size: "cover",
          url: HERO_IMAGE,
        },
        paddingBottom: 16,
        paddingTop: 16,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "col-left-heading",
              props: {
                content: paragraph("Solid Column"),
                level: 2,
              },
              type: "heading",
            },
            {
              id: "col-left-text",
              props: {
                content: paragraph(
                  "Left Column has a plain #f8fafc background beside a Column with a VML + CSS background image."
                ),
              },
              type: "text",
            },
          ],
          id: "col-bg-left",
          props: {
            backgroundColor: "#f8fafc",
            paddingBottom: 16,
            paddingLeft: 16,
            paddingRight: 16,
            paddingTop: 16,
          },
          width: 50,
        },
        {
          blocks: [
            {
              id: "col-right-heading",
              props: {
                color: "#ffffff",
                content: paragraph("Column Background"),
                level: 2,
              },
              type: "heading",
            },
            {
              id: "col-right-text",
              props: {
                color: "#f4f4f5",
                content: paragraph(
                  "Right Column uses backgroundImage (cover, top center) with solid #1c1917 fallback."
                ),
              },
              type: "text",
            },
          ],
          id: "col-bg-right",
          props: {
            backgroundColor: "#1c1917",
            backgroundImage: {
              position: "top center",
              repeat: "no-repeat",
              size: "cover",
              url: HERO_IMAGE,
            },
            paddingBottom: 16,
            paddingLeft: 16,
            paddingRight: 16,
            paddingTop: 16,
          },
          width: 50,
        },
      ],
      id: "row-col-bg",
      props: { backgroundColor: "#ffffff" },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "rev-heading",
              props: {
                content: paragraph(
                  "Reversed on phone (Text left, Image right)"
                ),
                level: 3,
              },
              type: "heading",
            },
            {
              id: "rev-text",
              props: {
                content: paragraph(
                  "On desktop this text is on the left. On screens under 480px, reverseOnPhone places the photo above this copy."
                ),
              },
              type: "text",
            },
          ],
          id: "rev-col-1",
          props: { verticalAlign: "middle" },
          width: 50,
        },
        {
          blocks: [
            {
              id: "rev-image",
              props: {
                align: "right",
                alt: "Freshly roasted coffee beans",
                phone: { align: "center", width: 220 },
                src: HERO_IMAGE,
                width: 240,
              },
              type: "image",
            },
          ],
          id: "rev-col-2",
          props: { verticalAlign: "middle" },
          width: 50,
        },
      ],
      id: "row-reverse-phone",
      props: {
        backgroundColor: "#ffffff",
        paddingBottom: 12,
        paddingTop: 12,
        reverseOnPhone: true,
        stackOnPhone: true,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "spacer-phone",
              props: { height: 48, phone: { height: 16 } },
              type: "spacer",
            },
            {
              id: "video-phone",
              props: {
                alt: "Northbound Coffee roasting batch",
                label: "Watch the roast (13px on phone)",
                phone: { fontSize: 13 },
                thumbnail: HERO_IMAGE,
                url: "https://editor.mailquilt.com/examples",
              },
              type: "video",
            },
          ],
          id: "col-phone-values",
          props: {},
          width: 100,
        },
      ],
      id: "row-phone-values",
      props: { backgroundColor: "#ffffff" },
    },
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader:
      "Mail Quilt 0.7.0 EoA #1: Row & Column VML background images, reverseOnPhone, and Phone values.",
    style: {
      buttonBorderRadius: 6,
      linkColor: "#1d4ed8",
      textColor: "#14161a",
    },
    width: 600,
  },
  version: 5,
};

const tablesHtmlCountdownCustomDoc: BlocksDocument = {
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "suite2-title",
              props: {
                content: paragraph("Mail Quilt 0.7.0 — Blocks & Custom Blocks"),
                level: 1,
              },
              type: "heading",
            },
            {
              id: "table-striped",
              props: {
                borderColor: "#d4d4d8",
                cellPadding: 10,
                color: "#14161a",
                fontSize: 14,
                headerBackgroundColor: "#14161a",
                headerRow: true,
                headerTextColor: "#ffffff",
                phone: { fontSize: 12 },
                rows: [
                  [
                    { text: "Item" },
                    { align: "center", text: "Qty" },
                    { align: "right", text: "Amount" },
                  ],
                  [
                    { text: "Ethiopia Yirgacheffe (250g)" },
                    { align: "center", text: "2" },
                    { align: "right", text: "$36.00" },
                  ],
                  [
                    { text: "Paper Filters (100 pack)" },
                    { align: "center", text: "1" },
                    { align: "right", text: "$8.00" },
                  ],
                  [
                    { text: "Total" },
                    { align: "center", text: "3" },
                    { align: "right", text: "$44.00" },
                  ],
                ],
                striped: true,
              },
              type: "table",
            },
            {
              id: "table-plain",
              props: {
                borderColor: "#e4e4e7",
                cellPadding: 8,
                fontSize: 13,
                headerRow: false,
                rows: [
                  [
                    { text: "Order number" },
                    { align: "right", text: "#MQ-7042" },
                  ],
                  [
                    { text: "Carrier" },
                    { align: "right", text: "Priority Post" },
                  ],
                ],
                striped: false,
              },
              type: "table",
            },
            {
              id: "html-badge",
              props: {
                html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;"><tbody><tr><td style="padding:12px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#065f46;"><strong>HTML Block (sanitized):</strong> Dispatched today. <a href="https://editor.mailquilt.com/docs/document-format" style="color:#047857;font-weight:600;">View delivery notes</a>.</td></tr></tbody></table>`,
              },
              type: "html",
            },
            {
              id: "countdown-boxed",
              props: {
                customType: "countdown",
                data: {
                  backgroundColor: "#14161a",
                  digitColor: "#ffffff",
                  expiredMessage: "Offer ended",
                  label: "Boxed countdown ends in",
                  labelColor: "#52525b",
                  style: "boxed",
                  targetDate: "2027-12-31T23:59:59Z",
                },
              },
              type: "custom",
            },
            {
              id: "countdown-minimal",
              props: {
                customType: "countdown",
                data: {
                  digitColor: "#14161a",
                  expiredMessage: "Offer ended",
                  label: "Minimal countdown",
                  labelColor: "#52525b",
                  style: "minimal",
                  targetDate: "2027-12-31T23:59:59Z",
                },
              },
              type: "custom",
            },
            {
              id: "countdown-pill",
              props: {
                customType: "countdown",
                data: {
                  backgroundColor: "#1d4ed8",
                  digitColor: "#ffffff",
                  expiredMessage: "Offer ended",
                  label: "Pill countdown",
                  labelColor: "#52525b",
                  style: "pill",
                  targetDate: "2027-12-31T23:59:59Z",
                },
              },
              type: "custom",
            },
            {
              id: "countdown-expired",
              props: {
                customType: "countdown",
                data: {
                  backgroundColor: "#14161a",
                  digitColor: "#ffffff",
                  expiredMessage: "Early-bird offer ended",
                  label: "Expired state check",
                  labelColor: "#52525b",
                  style: "boxed",
                  targetDate: "2020-01-01T00:00:00Z",
                },
              },
              type: "custom",
            },
            {
              id: "custom-product-card",
              props: {
                customType: "product-card",
                data: {
                  accentColor: "#b45309",
                  badge: "Custom Block",
                  ctaLabel: "Shop Ethiopia Yirgacheffe",
                  ctaUrl: "https://editor.mailquilt.com/docs/custom-blocks",
                  imageUrl: HERO_IMAGE,
                  price: "$18 / 250g",
                  title: "Ethiopia Yirgacheffe",
                },
              },
              type: "custom",
            },
          ],
          id: "suite2-col",
          props: {},
          width: 100,
        },
      ],
      id: "suite2-row",
      props: { backgroundColor: "#ffffff" },
    },
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    plainText:
      "Mail Quilt 0.7.0 EoA #1 custom plain text.\nOrder #MQ-7042 — Total $44.00.\nhttps://editor.mailquilt.com/docs/custom-blocks",
    preheader:
      "Mail Quilt 0.7.0 EoA #1: Table, HTML, Countdown (boxed/minimal/pill/expired), and Host Custom Block.",
    style: {
      buttonBorderRadius: 6,
      linkColor: "#1d4ed8",
      textColor: "#14161a",
    },
    width: 600,
  },
  version: 5,
};

const SUITE = [
  {
    doc: backgroundsAndResponsiveDoc,
    name: "01-backgrounds-and-responsive",
  },
  {
    doc: tablesHtmlCountdownCustomDoc,
    name: "02-tables-html-countdown-custom",
  },
] as const;

const customBlocks = [productCardBlock];

await mkdir(OUTPUT_DIR, { recursive: true });

const summaryLines: string[] = [
  "# Email on Acid #1 — Mail Quilt 0.7.0 (Format v5)",
  "",
  "Fixed test emails generated by `packages/renderer/scripts/generate-eoa-v5.ts` covering every Format `v5` rendering change.",
  "",
  "## Files",
  "",
  "| Email | Covers | HTML size | Check Problems |",
  "| --- | --- | --- | --- |",
];

const tableRows = await Promise.all(
  SUITE.map(async ({ doc, name }) => {
    const loaded = loadDocument(doc);
    if (!loaded.ok) {
      throw new Error(`Invalid EoA document "${name}": ${loaded.reason}`);
    }
    const html = await renderEmail(loaded.document, { customBlocks });
    const text = renderText(loaded.document, { customBlocks });
    const problems = await checkEmail(loaded.document, { customBlocks, html });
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
    const covers =
      name === "01-backgrounds-and-responsive"
        ? "Row & Column background images (CSS + Outlook VML), `reverseOnPhone`, expanded Phone values (`align`, Spacer `height`, Video `fontSize`)"
        : "Table Block (header/striped + compact + phone `fontSize`), HTML Block (sanitized), Countdown Block (`boxed`, `minimal`, `pill`, expired), Host `product-card` Custom Block, custom `settings.plainText`";
    console.log(`${name}: ${kb} KB, ${problems.length} check problems`);
    return `| \`${name}.html\` | ${covers} | ${kb} KB | ${problems.length} |`;
  })
);
summaryLines.push(
  ...tableRows,
  "",
  "## Inspection Checklist",
  "",
  "- **Classic Outlook (2016–2024, Microsoft 365):** Row and Column VML `v:rect` / `v:fill` background images render behind content with readable text; Table borders/padding/alignments hold; Countdown boxed/minimal/pill tables align without breaking; HTML & Custom Block tables stay within 600px.",
  "- **Gmail (Web, Android, iOS) & Yahoo / AOL:** Background images display cleanly with solid fallback color; `reverseOnPhone` places photo above text on mobile; expanded Phone overrides (`align`, Spacer `height`, Table/Video `fontSize`) apply cleanly.",
  "- **Apple Mail, iOS Mail, Outlook.com, New Outlook, Outlook for Mac, European webmail (GMX, Web.de, T-Online, Libero, Free.fr):** Light and dark mode legibility across striped Tables, Countdown tiles, HTML callout, and Product card Custom Block.",
  "- **After passing Email on Acid #1:** Update `apps/docs/docs/email-clients.mdx` with the run date, screenshot count, and any client limits found before cutting `0.7.0`.",
  ""
);

await writeFile(path.join(OUTPUT_DIR, "README.md"), summaryLines.join("\n"));
