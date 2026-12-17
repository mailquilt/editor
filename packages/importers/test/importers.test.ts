import { loadDocument } from "@mailquilt/core";
import { renderEmail } from "@mailquilt/renderer";
import { describe, expect, it } from "vitest";

import { ImportError as BeefreeImportError } from "../src/beefree.js";
import { ImportError as HtmlImportError } from "../src/html.js";
import {
  detectImportFormat,
  htmlToRichText,
  importBeefree,
  importEmail,
  ImportError,
  importHtml,
  importMjml,
  importUnlayer,
  safeImportEmail,
} from "../src/index.js";
import { ImportError as MjmlImportError } from "../src/mjml.js";
import { ImportError as UnlayerImportError } from "../src/unlayer.js";

const SAMPLE_UNLAYER = {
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
                  fontSize: "28px",
                  headingType: "h1",
                  text: "Welcome {{first_name}}!",
                  textAlign: "center",
                },
              },
              {
                type: "text",
                values: {
                  color: "#374151",
                  fontSize: "16px",
                  text: '<p>Read our <strong>getting started</strong> <a href="https://example.com/docs">guide</a>.</p><ul><li>Step one</li><li>Step two</li></ul>',
                },
              },
            ],
            values: { padding: "12px" },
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
                  action: { values: { href: "https://example.com/hero" } },
                  altText: "Product screenshot",
                  src: { url: "https://example.com/hero.png", width: 260 },
                  textAlign: "center",
                },
              },
              {
                type: "button",
                values: {
                  borderRadius: "6px",
                  buttonColors: {
                    backgroundColor: "#2563eb",
                    color: "#ffffff",
                  },
                  href: { values: { href: "https://example.com/start" } },
                  text: "<span>Get Started</span>",
                  textAlign: "left",
                },
              },
            ],
            values: {},
          },
          {
            contents: [
              {
                type: "divider",
                values: {
                  border: {
                    borderTopColor: "#e5e7eb",
                    borderTopStyle: "solid",
                    borderTopWidth: "2px",
                  },
                },
              },
              {
                type: "social",
                values: {
                  align: "center",
                  icons: {
                    icons: [
                      { name: "twitter", url: "https://x.com/mailquilt" },
                      {
                        name: "linkedin",
                        url: "https://linkedin.com/company/mailquilt",
                      },
                      { name: "myspace", url: "https://myspace.com/old" },
                    ],
                  },
                },
              },
              {
                type: "menu",
                values: {
                  align: "center",
                  menu: {
                    items: [
                      {
                        link: {
                          values: { href: "https://example.com/pricing" },
                        },
                        text: "Pricing",
                      },
                      {
                        link: { values: { href: `${"javascript"}:alert(1)` } },
                        text: "Unsafe",
                      },
                    ],
                  },
                },
              },
              {
                type: "video",
                values: {
                  video: {
                    thumbnail: "https://example.com/thumb.jpg",
                    url: "https://example.com/watch",
                  },
                },
              },
              {
                type: "html",
                values: {
                  html: '<div class="badge"><script>alert(1)</script><p>Custom badge</p></div>',
                },
              },
              {
                type: "timer",
                values: {},
              },
            ],
            values: {},
          },
        ],
        values: { noStackMobile: true },
      },
    ],
    values: {
      backgroundColor: "#f3f4f6",
      contentWidth: "640px",
      fontFamily: {
        label: "Inter",
        url: "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap",
        value: "'Inter', Arial, sans-serif",
      },
      linkStyle: { linkColor: "#2563eb" },
      preheaderText: "Your account is ready",
      textColor: "#111827",
    },
  },
  counters: { u_row: 2 },
};

const SAMPLE_BEEFREE = {
  page: {
    body: {
      container: { style: { "background-color": "#f8fafc" } },
      content: {
        computedStyle: { linkColor: "#0ea5e9", messageWidth: "600px" },
        style: {
          "background-color": "#ffffff",
          color: "#0f172a",
          "font-family": "Georgia, serif",
        },
      },
    },
    description: "Monthly product digest",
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
                      "font-size": "24px",
                      "text-align": "left",
                    },
                    text: "April Updates",
                    title: "h2",
                  },
                  style: { "padding-bottom": "8px", "padding-top": "12px" },
                },
                type: "mailup-bee-newsletter-modules-heading",
              },
              {
                descriptor: {
                  paragraph: {
                    html: "<p>Hello {{first_name}}, see what shipped.</p>",
                    style: { "font-size": "15px" },
                  },
                },
                type: "mailup-bee-newsletter-modules-paragraph",
              },
            ],
            style: { "background-color": "#ffffff", "padding-left": "10px" },
          },
          {
            "grid-columns": 8,
            modules: [
              {
                descriptor: {
                  button: {
                    href: "https://example.com/changelog",
                    label: "View Changelog",
                    style: {
                      "background-color": "#0ea5e9",
                      "border-radius": "8px",
                      color: "#ffffff",
                    },
                  },
                  style: { "text-align": "right" },
                },
                type: "mailup-bee-newsletter-modules-button",
              },
              {
                descriptor: {
                  spacer: { style: { height: "20px" } },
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
            rowReverseColStackOnMobile: true,
          },
          style: { "background-color": "#ffffff" },
        },
      },
    ],
  },
};

const SAMPLE_MJML = `
<mjml lang="en" dir="ltr">
  <mj-head>
    <mj-preview>Spring sale preview</mj-preview>
    <mj-font name="Lora" href="https://fonts.googleapis.com/css2?family=Lora&display=swap" />
    <mj-attributes>
      <mj-all font-family="'Lora', Georgia, serif" color="#1f2937" />
      <mj-button background-color="#16a34a" border-radius="4px" />
    </mj-attributes>
    <mj-style>.custom { color: red; }</mj-style>
  </mj-head>
  <mj-body background-color="#f4f4f5" width="600px">
    <mj-wrapper>
      <mj-section background-color="#ffffff" padding="20px">
        <mj-column width="100%">
          <mj-text align="center"><h1>Spring Release</h1></mj-text>
          <mj-text font-size="16px"><p>Save <strong>25%</strong> today, {{name}}.</p></mj-text>
          <mj-image src="https://example.com/banner.jpg" alt="Spring banner" href="https://example.com/sale" width="560px" />
          <mj-button href="https://example.com/shop" color="#ffffff">Shop Now</mj-button>
          <mj-divider border-color="#d4d4d8" border-width="1px" />
          <mj-spacer height="16px" />
        </mj-column>
      </mj-section>
      <mj-section>
        <mj-group>
          <mj-column width="50%">
            <mj-table>
              <tr><th>Plan</th><th>Price</th></tr>
              <tr><td>Pro</td><td>$29</td></tr>
            </mj-table>
          </mj-column>
          <mj-column width="50%">
            <mj-navbar align="center">
              <mj-navbar-link href="https://example.com/blog" color="#111827">Blog</mj-navbar-link>
              <mj-navbar-link href="https://example.com/help">Help</mj-navbar-link>
            </mj-navbar>
            <mj-social align="center">
              <mj-social-element name="youtube" href="https://youtube.com/@mailquilt" />
            </mj-social>
            <mj-raw><p>Raw footer note</p></mj-raw>
          </mj-column>
        </mj-group>
      </mj-section>
    </mj-wrapper>
  </mj-body>
</mjml>
`;

const SAMPLE_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><title>Newsletter</title><script>console.log("bad")</script></head>
  <body bgcolor="#f5f5f5" style="font-family: Arial, sans-serif; color: #111111;">
    <div style="display:none;max-height:0px;">Hidden preheader line</div>
    <table width="600" bgcolor="#ffffff" align="center">
      <tr>
        <td style="padding: 20px;">
          <h1 style="text-align: right; color: #0f172a;">مرحباً {{first_name}}</h1>
          <p>Check out our <a href="https://example.com/news"><em>latest</em> update</a>.</p>
          <ul><li>Fast builds</li><li>Clean HTML</li></ul>
          <a href="https://example.com/cover"><img src="https://example.com/cover.png" alt="Cover photo" width="560" /></a>
          <a href="https://example.com/bad-img"><img src="https://example.com/no-alt.png" /></a>
          <table role="presentation">
            <tr>
              <td bgcolor="#2563eb" style="border-radius: 6px;">
                <a href="https://example.com/cta" style="color: #ffffff; padding: 12px 20px; display: inline-block;">Open App</a>
              </td>
            </tr>
          </table>
          <hr style="border-top: 2px solid #cbd5e1;" />
        </td>
      </tr>
      <tr>
        <td width="50%" valign="top"><p>Left column</p></td>
        <td width="50%" valign="middle"><p>Right column</p></td>
      </tr>
      <tr>
        <td>
          <table>
            <thead><tr><th>Item</th><th>Qty</th></tr></thead>
            <tbody><tr><td>Seat</td><td>3</td></tr></tbody>
          </table>
          <svg width="24" height="24"><circle cx="12" cy="12" r="10" /></svg>
          <details><summary>FAQ</summary><p>Expanded answer</p></details>
        </td>
      </tr>
    </table>
  </body>
</html>`;

describe(detectImportFormat, () => {
  it("identifies Unlayer, Beefree, MJML, HTML, and returns null for unknown input", () => {
    expect({
      beefreeObj: detectImportFormat(SAMPLE_BEEFREE),
      beefreeStr: detectImportFormat(JSON.stringify(SAMPLE_BEEFREE)),
      html: detectImportFormat(SAMPLE_HTML),
      mjml: detectImportFormat(SAMPLE_MJML),
      unknown: detectImportFormat("just plain text without tags"),
      unlayerObj: detectImportFormat(SAMPLE_UNLAYER),
      unlayerStr: detectImportFormat(JSON.stringify(SAMPLE_UNLAYER)),
    }).toStrictEqual({
      beefreeObj: "beefree",
      beefreeStr: "beefree",
      html: "html",
      mjml: "mjml",
      unknown: null,
      unlayerObj: "unlayer",
      unlayerStr: "unlayer",
    });
  });
});

describe(importUnlayer, () => {
  it("maps Unlayer design JSON to a valid v7 BlocksDocument that renders cleanly", async () => {
    const result = importUnlayer(SAMPLE_UNLAYER);
    expect(result.format).toBe("unlayer");
    expect(loadDocument(result.document)).toMatchObject({ ok: true });
    expect(result.document.settings).toMatchObject({
      backgroundColor: "#f3f4f6",
      preheader: "Your account is ready",
      width: 640,
    });
    expect(result.warnings.map((w) => w.code)).toStrictEqual(
      expect.arrayContaining([
        "dropped-element",
        "dropped-attribute",
        "html-fallback",
        "unknown-block",
      ])
    );

    const rendered = await renderEmail(result.document);
    expect(rendered).toContain("Get Started");
  });

  it("downgrades HTML blocks when allowHtmlFallback is false and clamps >4 columns", () => {
    const fiveCol = {
      body: {
        rows: [
          {
            cells: [1, 1, 1, 1, 1],
            columns: [0, 1, 2, 3, 4].map((index) => ({
              contents: [
                { type: "html", values: { html: `<p>Col ${index}</p>` } },
              ],
              values: {},
            })),
            values: {},
          },
        ],
        values: {},
      },
    };
    const result = importUnlayer(fiveCol, { allowHtmlFallback: false });
    expect(result.document.rows[0]?.columns).toHaveLength(4);
    expect(result.document.rows[0]?.columns[3]?.blocks).toHaveLength(2);
    expect(result.document.rows[0]?.columns[0]?.blocks[0]?.type).toBe("text");
    expect(result.warnings.some((w) => w.code === "lossy-layout")).toBe(true);
  });
});

describe(importBeefree, () => {
  it("maps Beefree template JSON to a valid v7 BlocksDocument with column weights and mobile stacking", async () => {
    const result = importBeefree(SAMPLE_BEEFREE);
    expect(result.format).toBe("beefree");
    expect(loadDocument(result.document)).toMatchObject({ ok: true });
    expect(result.document.rows[0]?.columns.map((c) => c.width)).toStrictEqual([
      33.33, 66.67,
    ]);
    expect(result.document.rows[0]?.props.reverseOnPhone).toBe(true);

    const rendered = await renderEmail(result.document);
    expect(rendered).toContain("View Changelog");
  });
});

describe(importMjml, () => {
  it("maps MJML sections, groups, attributes, fonts, tables, navbars, social, and raw markup", async () => {
    const result = importMjml(SAMPLE_MJML);
    expect(result.format).toBe("mjml");
    expect(loadDocument(result.document)).toMatchObject({ ok: true });
    expect(result.document.settings).toMatchObject({
      backgroundColor: "#f4f4f5",
      language: "en",
      preheader: "Spring sale preview",
      width: 600,
    });
    expect(
      result.document.rows[0]?.columns[0]?.blocks.map((b) => b.type)
    ).toStrictEqual([
      "heading",
      "text",
      "image",
      "button",
      "divider",
      "spacer",
    ]);

    const rendered = await renderEmail(result.document);
    expect(rendered).toContain("Spring Release");
  });
});

describe("importHtml & importEmail", () => {
  it("extracts HTML settings, preheader, layout rows, buttons, tables, strips scripts, and validates", async () => {
    const result = importEmail(SAMPLE_HTML);
    expect(result.format).toBe("html");
    expect(loadDocument(result.document)).toMatchObject({ ok: true });
    expect(result.document.settings).toMatchObject({
      backgroundColor: "#f5f5f5",
      direction: "rtl",
      language: "ar",
      preheader: "Hidden preheader line",
      width: 600,
    });
    expect(result.warnings.map((w) => w.code)).toStrictEqual(
      expect.arrayContaining([
        "stripped-script",
        "dropped-attribute",
        "dropped-element",
        "html-fallback",
      ])
    );

    const rendered = await renderEmail(result.document);
    expect(rendered).toContain("Open App");
  });

  it("throws typed ImportError and supports non-throwing safeImportEmail and expanded format detection", () => {
    expect(() => importEmail("not an email")).toThrow(/Could not detect/u);
    expect(() => importHtml("")).toThrow(/non-empty string/u);

    expect(safeImportEmail("not an email")).toMatchObject({
      code: "unknown-format",
      ok: false,
    });
    expect([
      detectImportFormat("<section><p>Hi</p></section>"),
      detectImportFormat(
        "<mj-wrapper><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-wrapper>"
      ),
      safeImportEmail("<section><p>Hello</p></section>").ok,
    ]).toStrictEqual(["html", "mjml", true]);

    const withScript = importMjml(
      "<mjml><mj-body><mj-section><mj-column><mj-raw><script>alert(1)</script><p>Hi</p></mj-raw></mj-column></mj-section></mj-body></mjml>"
    );
    expect(withScript.warnings.map((w) => w.code)).toContain("stripped-script");
  });

  it("normalizes skewed column widths to sum to 100 and ignores prototype-key lookups", () => {
    const skewed = importUnlayer({
      body: {
        rows: [
          {
            cells: [1000, 1, 1],
            columns: [
              { contents: [{ type: "text", values: { text: "<p>A</p>" } }] },
              { contents: [{ type: "text", values: { text: "<p>B</p>" } }] },
              { contents: [{ type: "text", values: { text: "<p>C</p>" } }] },
            ],
          },
        ],
        values: { backgroundColor: "constructor" },
      },
    });
    const widths = skewed.document.rows[0]?.columns.map((c) => c.width) ?? [];
    const beefreeProto = importBeefree({
      page: {
        rows: [
          {
            columns: [
              {
                modules: [
                  { descriptor: {}, type: "constructor" },
                  {
                    descriptor: {
                      iconsList: {
                        icons: [
                          {
                            image: {
                              href: "https://example.com",
                              title: "toString",
                            },
                            name: "toString",
                          },
                        ],
                      },
                    },
                    type: "social",
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    expect({
      beefreeOk: loadDocument(beefreeProto.document).ok,
      beefreeWarned: beefreeProto.warnings.some(
        (w) => w.code === "unknown-block"
      ),
      minWidth: Math.min(...widths),
      skewedOk: loadDocument(skewed.document).ok,
      sum: Math.round(widths.reduce((acc, w) => acc + w, 0) * 100) / 100,
    }).toStrictEqual({
      beefreeOk: true,
      beefreeWarned: true,
      minWidth: 1,
      skewedOk: true,
      sum: 100,
    });
  });

  it("unwraps nested wrapper divs/centers, strips comments in format detection, filters/prunes web fonts, and caps nesting depth", () => {
    const nested = importHtml(
      "<div><center><table><tr><td>Left</td><td>Right</td></tr></table></center></div>"
    );
    const commentedHtml =
      "<!-- exported from <mjml> --><html><body><p>Hello</p></body></html>";
    const fontMjml = importMjml(`
      <mjml>
        <mj-head>
          <mj-font name="Lora" href="javascript:alert(1)" />
          <mj-font name="Lora" href="https://fonts.googleapis.com/css2?family=Lora&display=swap" />
          <mj-font name="UnusedFont" href="https://fonts.googleapis.com/css2?family=Inter&display=swap" />
          <mj-attributes>
            <mj-all font-family="'Lora', Georgia, serif" />
          </mj-attributes>
        </mj-head>
        <mj-body><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body>
      </mjml>
    `);
    const deepHtml = `${"<div>".repeat(400)}<p>Deep</p>${"</div>".repeat(400)}`;
    const deepMjml = `<mjml><mj-body>${"<mj-wrapper>".repeat(400)}<mj-section><mj-column><mj-text>Deep</mj-text></mj-column></mj-section>${"</mj-wrapper>".repeat(400)}</mj-body></mjml>`;
    const deepRich = htmlToRichText(
      `${"<span>".repeat(400)}Hi${"</span>".repeat(400)}`
    );

    expect({
      deepHtmlRes: safeImportEmail(deepHtml, { from: "html" }),
      deepMjmlRes: safeImportEmail(deepMjml, { from: "mjml" }),
      deepRichOk: deepRich.content.length > 0,
      detectedCommented: detectImportFormat(commentedHtml),
      fontNames: fontMjml.document.settings.fonts?.map((f) => f.name),
      nestedCols: nested.document.rows[0]?.columns.length,
    }).toStrictEqual({
      deepHtmlRes: expect.objectContaining({
        code: "invalid-structure",
        ok: false,
      }),
      deepMjmlRes: expect.objectContaining({
        code: "invalid-structure",
        ok: false,
      }),
      deepRichOk: true,
      detectedCommented: "html",
      fontNames: ["Lora"],
      nestedCols: 2,
    });
  });

  it("preserves styles on unwrapped anchors/paragraphs and emits stripped-script warnings for rich-text scripts", () => {
    const centeredImg = importHtml(
      '<html><body><p style="text-align:center"><img src="https://cdn.example/pic.png" alt="Logo"></p></body></html>'
    );
    const styledAnchor = importHtml(
      '<html><body><a href="https://example.com" style="color:#112233;font-size:18px;text-align:right">Read more</a></body></html>'
    );
    const scriptInMjml = importMjml(
      "<mjml><mj-body><mj-section><mj-column><mj-text><p>Hi<script>alert(1)</script></p></mj-text></mj-column></mj-section></mj-body></mjml>"
    );

    const imgBlock = centeredImg.document.rows[0]?.columns[0]?.blocks[0];
    const anchorBlock = styledAnchor.document.rows[0]?.columns[0]?.blocks[0];
    expect({
      anchorAlign:
        anchorBlock?.type === "text" ? anchorBlock.props.align : undefined,
      anchorColor:
        anchorBlock?.type === "text" ? anchorBlock.props.color : undefined,
      anchorFontSize:
        anchorBlock?.type === "text" ? anchorBlock.props.fontSize : undefined,
      imgAlign: imgBlock?.type === "image" ? imgBlock.props.align : undefined,
      mjmlStrippedScript: scriptInMjml.warnings.some(
        (w) => w.code === "stripped-script"
      ),
    }).toStrictEqual({
      anchorAlign: "right",
      anchorColor: "#112233",
      anchorFontSize: 18,
      imgAlign: "center",
      mjmlStrippedScript: true,
    });
  });

  it("avoids O(N^2) comment ReDoS and avoids white/transparent button false positives", () => {
    const startMs = performance.now();
    const unclosedComment = detectImportFormat(
      `${"<!--".repeat(40_000)}<p>hi</p>`
    );
    const elapsedMs = performance.now() - startMs;

    const whiteCellLink = importHtml(
      '<html><body><table><tr><td bgcolor="#ffffff"><a href="https://example.com/view">View online</a></td></tr></table></body></html>'
    );
    const transparentCellLink = importHtml(
      '<html><body><table><tr><td style="background-color: transparent"><a href="https://example.com/unsub">Unsubscribe</a></td></tr></table></body></html>'
    );

    expect({
      fastCommentScan: elapsedMs < 200,
      transparentCellType:
        transparentCellLink.document.rows[0]?.columns[0]?.blocks[0]?.type,
      unclosedComment,
      whiteCellType:
        whiteCellLink.document.rows[0]?.columns[0]?.blocks[0]?.type,
    }).toStrictEqual({
      fastCommentScan: true,
      transparentCellType: "text",
      unclosedComment: null,
      whiteCellType: "text",
    });
  });

  it("preserves inline-wrapped images and styled buttons", () => {
    const spanWrappedImg = importHtml(
      '<html><body><span><img src="https://example.com/logo.png" alt="Logo" /></span></body></html>'
    );
    const cellSpanWrappedImg = importHtml(
      '<html><body><table><tr><td><p>Intro</p><span><img src="https://example.com/cell-logo.png" alt="Cell Logo" /></span></td></tr></table></body></html>'
    );
    const paraSpanWrappedImg = importHtml(
      '<html><body><p style="text-align:center"><span><img src="https://example.com/p-logo.png" alt="Para Logo" /></span></p></body></html>'
    );
    const spanWrappedBtn = importHtml(
      '<html><body><span><a href="https://example.com/buy" style="background-color:#2563eb;color:#ffffff;padding:10px 20px;display:inline-block">Buy now</a></span></body></html>'
    );
    const cellBlocks =
      cellSpanWrappedImg.document.rows[0]?.columns[0]?.blocks ?? [];
    const paraBlock =
      paraSpanWrappedImg.document.rows[0]?.columns[0]?.blocks[0];

    expect({
      cellSpanTypes: cellBlocks.map((b) => b.type),
      paraSpanAlign:
        paraBlock?.type === "image" ? paraBlock.props.align : undefined,
      paraSpanType: paraBlock?.type,
      spanBtnType: spanWrappedBtn.document.rows[0]?.columns[0]?.blocks[0]?.type,
      spanImgType: spanWrappedImg.document.rows[0]?.columns[0]?.blocks[0]?.type,
    }).toStrictEqual({
      cellSpanTypes: ["text", "image"],
      paraSpanAlign: "center",
      paraSpanType: "image",
      spanBtnType: "button",
      spanImgType: "image",
    });
  });

  it("separates multi-paragraph and nested list items with hardBreak and exports ImportError from subpaths", () => {
    const listDoc = htmlToRichText(
      "<ul><li><p>First</p><p>Second</p></li><li>Parent<ul><li>Child</li></ul></li><li>\n  <p>Indented</p>Tail</li></ul>"
    );
    const [listNode] = listDoc.content;
    const item0Nodes =
      listNode?.type === "bulletList"
        ? (listNode.content[0]?.content[0]?.content ?? [])
        : [];
    const item1Nodes =
      listNode?.type === "bulletList"
        ? (listNode.content[1]?.content[0]?.content ?? [])
        : [];
    const item2Nodes =
      listNode?.type === "bulletList"
        ? (listNode.content[2]?.content[0]?.content ?? [])
        : [];

    expect({
      item0Types: item0Nodes.map((n) => (n.type === "text" ? n.text : n.type)),
      item1Types: item1Nodes.map((n) => (n.type === "text" ? n.text : n.type)),
      item2Types: item2Nodes.map((n) => (n.type === "text" ? n.text : n.type)),
      subpathErrorsSame:
        HtmlImportError === ImportError &&
        MjmlImportError === ImportError &&
        UnlayerImportError === ImportError &&
        BeefreeImportError === ImportError,
    }).toStrictEqual({
      item0Types: ["First", "hardBreak", "Second"],
      item1Types: ["Parent", "hardBreak", "Child"],
      item2Types: ["Indented", "hardBreak", "Tail"],
      subpathErrorsSame: true,
    });
  });
});
