// Generates the Email on Acid #2 test emails for Mail Quilt 0.9.0 (Format v6).
// Run with: pnpm --filter @mailquilt/renderer exec node --experimental-strip-types scripts/generate-eoa-v6.ts

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { loadDocument } from "@mailquilt/core";
import type {
  BlocksDocument,
  RichTextDocument,
  RichTextHeadingDocument,
  TestPersona,
} from "@mailquilt/core";
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

const HERO_IMAGE = "https://editor.mailquilt.com/img/northbound-coffee.jpg";
const OUTPUT_DIR = path.resolve(
  import.meta.dirname,
  "../../../docs/qa/email-on-acid/0.9.0"
);

const headingDoc = (text: string): RichTextHeadingDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const textDoc = (text: string): RichTextDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

/**
 * Email 1: Arabic RTL Layout (single-column, 2-column 50/50, reverseOnPhone,
 * RTL bulleted/numbered lists, RTL Table, Button, Menu, and Locked Synced Footer).
 */
const arabicRtlDoc: BlocksDocument = {
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "ar-hero-title",
              props: {
                color: "#ffffff",
                content: headingDoc("مرحباً بكم في نشرة محمصة الشمال"),
                fontSize: 28,
                level: 1,
                phone: { fontSize: 22 },
              },
              type: "heading",
            },
            {
              id: "ar-hero-sub",
              props: {
                color: "#e4e4e7",
                content: {
                  content: [
                    {
                      content: [
                        { text: "أهلاً ", type: "text" },
                        {
                          attrs: { fallback: "بصديقنا", name: "first_name" },
                          type: "mergeTag",
                        },
                        {
                          text: "، وصلت دفعتنا الجديدة من القهوة المختصة المحمصة حديثاً.",
                          type: "text",
                        },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
                fontSize: 16,
              },
              type: "text",
            },
            {
              id: "ar-hero-cta",
              props: {
                align: "right",
                backgroundColor: "#b45309",
                borderRadius: 6,
                color: "#ffffff",
                href: "https://editor.mailquilt.com/examples",
                label: "تصفح المحاصيل الجديدة",
              },
              type: "button",
            },
          ],
          id: "col-ar-hero",
          props: {},
          width: 100,
        },
      ],
      id: "row-ar-hero",
      props: {
        backgroundColor: "#18181b",
        paddingBottom: 24,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 24,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "ar-list-heading",
              props: {
                content: headingDoc("مزايا التحميص الأسبوعي (قوائم RTL)"),
                fontSize: 20,
                level: 2,
              },
              type: "heading",
            },
            {
              id: "ar-lists",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        {
                          content: [
                            {
                              content: [
                                {
                                  text: "تحميص طازج كل يوم ثلاثاء مع شحن سريع.",
                                  type: "text",
                                },
                              ],
                              type: "paragraph",
                            },
                          ],
                          type: "listItem",
                        },
                        {
                          content: [
                            {
                              content: [
                                {
                                  text: "تغليف محكم يحافظ على النكهات العطرية.",
                                  type: "text",
                                },
                              ],
                              type: "paragraph",
                            },
                          ],
                          type: "listItem",
                        },
                      ],
                      type: "bulletList",
                    },
                    {
                      content: [
                        {
                          content: [
                            {
                              content: [
                                {
                                  text: "اختر درجة الطحن المناسبة لأداة التحضير.",
                                  type: "text",
                                },
                              ],
                              type: "paragraph",
                            },
                          ],
                          type: "listItem",
                        },
                        {
                          content: [
                            {
                              content: [
                                {
                                  text: "تتبع شحنتك مباشرة عبر البريد الإلكتروني.",
                                  type: "text",
                                },
                              ],
                              type: "paragraph",
                            },
                          ],
                          type: "listItem",
                        },
                      ],
                      type: "orderedList",
                    },
                  ],
                  type: "doc",
                },
                fontSize: 15,
                phone: { fontSize: 14 },
              },
              type: "text",
            },
          ],
          id: "col-ar-lists",
          props: {},
          width: 100,
        },
      ],
      id: "row-ar-lists",
      props: {
        backgroundColor: "#ffffff",
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 16,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "ar-col-heading",
              props: {
                content: headingDoc("محصول إثيوبيا يرغاتشيف"),
                fontSize: 18,
                level: 3,
              },
              type: "heading",
            },
            {
              id: "ar-col-body",
              props: {
                content: textDoc(
                  "صف من عمودين بترتيب من اليمين إلى اليسار (50/50). يظهر هذا النص على اليمين على سطح المكتب وفي الأعلى على الهاتف."
                ),
                fontSize: 14,
              },
              type: "text",
            },
          ],
          id: "col-ar-right",
          props: { verticalAlign: "middle" },
          width: 50,
        },
        {
          blocks: [
            {
              id: "ar-col-image",
              props: {
                alt: "حبوب قهوة محمصة حديثاً",
                borderRadius: 6,
                src: HERO_IMAGE,
              },
              type: "image",
            },
          ],
          id: "col-ar-left",
          props: { verticalAlign: "middle" },
          width: 50,
        },
      ],
      id: "row-ar-two-col",
      props: {
        backgroundColor: "#fafafa",
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 16,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "ar-table",
              props: {
                borderColor: "#e4e4e7",
                cellPadding: 10,
                headerBackgroundColor: "#f4f4f5",
                headerRow: true,
                headerTextColor: "#18181b",
                rows: [
                  [
                    { align: "right", text: "المحصول" },
                    { align: "center", text: "الوزن" },
                    { align: "left", text: "السعر" },
                  ],
                  [
                    { align: "right", text: "إثيوبيا يرغاتشيف" },
                    { align: "center", text: "250 جم" },
                    { align: "left", text: "$18" },
                  ],
                  [
                    { align: "right", text: "كولومبيا ويلا" },
                    { align: "center", text: "500 جم" },
                    { align: "left", text: "$32" },
                  ],
                ],
                striped: true,
              },
              type: "table",
            },
          ],
          id: "col-ar-table",
          props: {},
          width: 100,
        },
      ],
      id: "row-ar-table",
      props: {
        backgroundColor: "#ffffff",
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 16,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "ar-menu",
              props: {
                align: "center",
                color: "#52525b",
                fontSize: 13,
                gap: 20,
                links: [
                  {
                    label: "المتجر",
                    url: "https://editor.mailquilt.com/examples",
                  },
                  {
                    label: "طلباتي",
                    url: "https://editor.mailquilt.com/docs",
                  },
                  {
                    label: "إلغاء الاشتراك",
                    url: "https://editor.mailquilt.com/docs/governance",
                  },
                ],
              },
              type: "menu",
            },
            {
              id: "ar-footer-copy",
              props: {
                align: "center",
                color: "#52525b",
                content: textDoc(
                  "صف متزامن ومقفل — محمصة الشمال · جميع الحقوق محفوظة"
                ),
                fontSize: 12,
              },
              type: "text",
            },
          ],
          id: "col-ar-footer",
          props: {},
          width: 100,
        },
      ],
      id: "row-ar-footer",
      props: {
        backgroundColor: "#f4f4f5",
        lock: { content: true, design: true },
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 16,
        syncedRowId: "global-rtl-footer",
        syncedRowName: "Global RTL Footer",
      },
    },
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    direction: "rtl",
    fontFamily: "Tahoma, Arial, sans-serif",
    language: "ar",
    preheader: "دفعة القهوة المختصة الجديدة وصلت الآن — معاينة RTL",
    width: 600,
  },
  version: 6,
};

/**
 * Email 2: Hebrew RTL + Evaluated Format v6 Conditions, Repeating Loops,
 * Merge Tag Fallbacks, and Multi-language Translation Variant (`he`).
 */
const hebrewDynamicDoc: BlocksDocument = {
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "he-title",
              props: {
                color: "#18181b",
                content: {
                  content: [
                    {
                      content: [
                        { text: "Order #4821 Confirmed for ", type: "text" },
                        {
                          attrs: {
                            fallback: "Valued Member",
                            name: "nickname",
                          },
                          type: "mergeTag",
                        },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
                fontSize: 26,
                level: 1,
                phone: { fontSize: 22 },
              },
              type: "heading",
            },
            {
              id: "he-vip-banner",
              props: {
                boxBackgroundColor: "#eff6ff",
                borderColor: "#bfdbfe",
                borderRadius: 6,
                borderStyle: "solid",
                borderWidth: 1,
                color: "#1e3a8a",
                condition: {
                  match: "all",
                  rules: [{ field: "plan", operator: "equals", value: "pro" }],
                },
                content: textDoc("Pro VIP perks active."),
                fontSize: 15,
              },
              type: "text",
            },
            {
              id: "he-hidden-enterprise",
              props: {
                condition: {
                  match: "all",
                  rules: [
                    { field: "plan", operator: "equals", value: "enterprise" },
                  ],
                },
                content: textDoc(
                  "HIDDEN BLOCK: Must not appear when evaluated for Pro persona."
                ),
              },
              type: "text",
            },
          ],
          id: "col-he-intro",
          props: {},
          width: 100,
        },
      ],
      id: "row-he-intro",
      props: {
        backgroundColor: "#ffffff",
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 20,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "he-loop-item-name",
              props: {
                color: "#18181b",
                content: {
                  content: [
                    {
                      content: [
                        {
                          attrs: { name: "item.title" },
                          marks: [{ type: "bold" }],
                          type: "mergeTag",
                        },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
                fontSize: 15,
              },
              type: "text",
            },
          ],
          id: "col-he-loop-title",
          props: {},
          width: 67,
        },
        {
          blocks: [
            {
              id: "he-loop-item-price",
              props: {
                align: "left",
                color: "#3f3f46",
                content: {
                  content: [
                    {
                      content: [
                        { attrs: { name: "item.price" }, type: "mergeTag" },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
                fontSize: 15,
              },
              type: "text",
            },
          ],
          id: "col-he-loop-price",
          props: {},
          width: 33,
        },
      ],
      id: "row-he-loop",
      props: {
        backgroundColor: "#fafafa",
        condition: {
          match: "all",
          rules: [{ field: "plan", operator: "equals", value: "pro" }],
        },
        loop: { collection: "order.items", itemAlias: "item" },
        paddingBottom: 4,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 4,
      },
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "he-cta",
              props: {
                align: "right",
                backgroundColor: "#1d4ed8",
                borderRadius: 6,
                color: "#ffffff",
                href: "https://editor.mailquilt.com/docs/dynamic-emails",
                label: "Track shipment",
              },
              type: "button",
            },
            {
              id: "he-footer",
              props: {
                align: "center",
                color: "#52525b",
                content: textDoc("Synced Footer — Mail Quilt Studio"),
                fontSize: 12,
              },
              type: "text",
            },
          ],
          id: "col-he-footer",
          props: {},
          width: 100,
        },
      ],
      id: "row-he-footer",
      props: {
        backgroundColor: "#ffffff",
        lock: { content: true, design: true },
        paddingBottom: 20,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 16,
        syncedRowId: "global-he-footer",
        syncedRowName: "Global Footer",
      },
    },
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    mergeTagSyntax: "liquid",
    preheader: "Your Pro VIP order summary",
    width: 600,
  },
  translations: {
    he: {
      blocks: {
        "he-cta": { label: "מעקב אחר המשלוח" },
        "he-footer": {
          content: textDoc("שורה מסונכרנת ונעולה — סטודיו Mail Quilt"),
        },
        "he-title": {
          content: {
            content: [
              {
                content: [
                  { text: "הזמנה #4821 אושרה עבור ", type: "text" },
                  {
                    attrs: { fallback: "חבר יקר", name: "nickname" },
                    type: "mergeTag",
                  },
                ],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        "he-vip-banner": {
          content: textDoc(
            "בלוק מותנה (Pro VIP): משלוח מהיר חינם הופעל עבור ההזמנה שלך."
          ),
        },
      },
      direction: "rtl",
      preheader: "סיכום הזמנת Pro VIP שלך — פריטים חוזרים ותנאים",
    },
  },
  version: 6,
};

const AR_PERSONA: TestPersona = {
  id: "ar-member",
  name: "Arabic Member",
  values: { first_name: "سارة" },
};

const HE_PRO_PERSONA: TestPersona = {
  id: "he-pro",
  name: "Hebrew Pro VIP",
  values: {
    // `nickname` intentionally omitted to verify Hebrew fallback ("חבר יקר")
    order: {
      items: [
        { price: "₪95", title: "קפה אתיופיה ירגצ׳ף — 250 גרם" },
        { price: "₪140", title: "קומקום מזיגה צוואר ברבור" },
        { price: "₪45", title: "פילטרים מנייר טבעי (100 יח׳)" },
      ],
    },
    plan: "pro",
  },
};

await mkdir(OUTPUT_DIR, { recursive: true });

const SUITE = [
  {
    covers:
      "Arabic (`ar`) RTL single-column hero, RTL bulleted & numbered lists, RTL 2-column 50/50 row, RTL Table, Button, Menu, and locked Synced Footer",
    doc: arabicRtlDoc,
    locale: undefined,
    name: "01-rtl-arabic-layout",
    persona: AR_PERSONA,
  },
  {
    covers:
      'Hebrew (`he`) multi-language translation variant (`dir="rtl"`), evaluated Display Conditions (visible Pro VIP banner + omitted Enterprise block), evaluated Repeating Row Loop (3 line items), Merge Tag fallback (`חבר יקר`), and locked Synced Footer',
    doc: hebrewDynamicDoc,
    locale: "he",
    name: "02-rtl-hebrew-and-dynamic-evaluated",
    persona: HE_PRO_PERSONA,
  },
] as const;

const summaryLines = [
  "# Email on Acid #2 — Mail Quilt 0.9.0 (Format v6)",
  "",
  "Fixed test emails generated by `packages/renderer/scripts/generate-eoa-v6.ts` covering Format `v6` RTL layout (Arabic & Hebrew), multi-column RTL rows, RTL lists, multi-language translation resolution, evaluated Display Conditions, Repeating Row Loops, Merge Tag fallbacks, and Locked Synced Rows.",
  "",
  "| Email | What it covers | HTML size | Check problems |",
  "| --- | --- | ---: | ---: |",
];

const rows = await Promise.all(
  SUITE.map(async ({ covers, doc, locale, name, persona }) => {
    const loaded = loadDocument(doc);
    if (!loaded.ok) {
      throw new Error(`Invalid EoA document "${name}": ${loaded.reason}`);
    }
    const opts = {
      ...(locale ? { locale } : {}),
      persona,
    };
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
    console.log(`${name}: ${kb} KB, ${problems.length} check problems`);
    return `| \`${name}.html\` | ${covers} | ${kb} KB | ${problems.length} |`;
  })
);

// Also write the un-evaluated Liquid ESP template of Email 2 for template syntax reference
const liquidHtml = await renderEmail(hebrewDynamicDoc, {
  mergeTagSyntax: "liquid",
});
await writeFile(
  path.join(OUTPUT_DIR, "02-dynamic-liquid-template.html"),
  liquidHtml
);

summaryLines.push(
  ...rows,
  "",
  "Also generated `02-dynamic-liquid-template.html` (un-evaluated Liquid ESP template syntax reference; upload `01-rtl-arabic-layout.html` and `02-rtl-hebrew-and-dynamic-evaluated.html` to Email on Acid).",
  "",
  "## Inspection Checklist",
  "",
  '- **Classic Outlook (2016–2024, Microsoft 365):** Arabic & Hebrew text renders right-aligned (`dir="rtl"`), 2-column RTL row places text column on the right and image on the left, RTL lists indent from the right margin, Table borders and column alignments hold, repeated loop rows render cleanly with no broken table tags.',
  '- **Gmail (Web, Android, iOS) & Yahoo / AOL:** `dir="rtl"` respected across headings, paragraphs, lists, and buttons; 50/50 RTL columns stack cleanly on phones with text first; Pro VIP conditional callout shows while Enterprise block is absent; 3 Hebrew loop rows render in order with fallback text (`חבר יקר`).',
  "- **Apple Mail, iOS Mail, Outlook.com, New Outlook, Outlook for Mac, European webmail (GMX, Web.de, T-Online, Libero, Free.fr):** Light and dark mode legibility on dark Arabic hero, light blue Pro VIP callout, striped RTL Table, and locked Synced Footers.",
  "- **After passing Email on Acid #2:** Update `apps/docs/docs/email-clients.mdx` with the run date, screenshot count, and any RTL/dynamic client notes found before cutting `0.9.0`.",
  ""
);

await writeFile(path.join(OUTPUT_DIR, "README.md"), summaryLines.join("\n"));
