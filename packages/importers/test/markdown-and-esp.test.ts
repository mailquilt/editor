import { loadDocument } from "@mailquilt/core";
import { isMergeTagName } from "@mailquilt/core/internal";
import { renderEmail } from "@mailquilt/renderer";
import { describe, expect, it } from "vitest";

import {
  detectImportFormat,
  importBeefree,
  importEmail,
  ImportError,
  importHtml,
  importMarkdown,
  importMjml,
  importUnlayer,
  safeImportEmail,
} from "../src/index.js";
import { ImportError as MarkdownImportError } from "../src/markdown.js";

const SAMPLE_MARKDOWN = `# Welcome {{first_name}}

## Spring release

#### Clamped heading ####

Hello **bold**, *italic*, and _also italic_ with first_name untouched.
Visit [our docs](https://example.com/docs) or [bad](javascript:alert(1)).

- First bullet
- Second bullet

1. Step one
2. Step two

![Hero banner](https://example.com/hero.png "Banner title")

[![Linked graphic](https://example.com/linked.png)](https://example.com/target)

[![](https://example.com/no-alt.png)](https://example.com/dropped)

[[Get Started]](https://example.com/start)

---

| Plan | Price | Seats |
| :--- | :---: | ---: |
| Starter | $19 | 3 |
| Pro | $49 | 10 |

***

___
`;

describe(importMarkdown, () => {
  it("parses headings, inline text, and lists into a valid v7 document", async () => {
    const result = importMarkdown(SAMPLE_MARKDOWN);
    const blocks = result.document.rows[0]?.columns[0]?.blocks ?? [];
    const [h1, h2, h4, para, bulletList, orderedList] = blocks;
    const html = await renderEmail(result.document);
    const h1Nodes =
      h1?.type === "heading"
        ? (h1.props.content.content[0]?.content ?? [])
        : [];
    const headingLevels = [h1, h2, h4].map((b) =>
      b?.type === "heading" ? b.props.level : undefined
    );
    const listTypes = [bulletList, orderedList].map((b) =>
      b?.type === "text" ? b.props.content.content[0]?.type : undefined
    );

    expect({
      blockTypes: blocks.map((b) => b.type),
      format: result.format,
      h1Nodes,
      headingLevels,
      listTypes,
      loadOk: loadDocument(result.document).ok,
      paraPresent: para?.type === "text",
      renderedButton: html.includes("Get Started"),
      renderedCell: html.includes("Starter"),
    }).toStrictEqual({
      blockTypes: [
        "heading",
        "heading",
        "heading",
        "text",
        "text",
        "text",
        "image",
        "image",
        "image",
        "button",
        "divider",
        "table",
        "divider",
        "divider",
      ],
      format: "markdown",
      h1Nodes: [
        { text: "Welcome ", type: "text" },
        { attrs: { name: "first_name" }, type: "mergeTag" },
      ],
      headingLevels: [1, 2, 3],
      listTypes: ["bulletList", "orderedList"],
      loadOk: true,
      paraPresent: true,
      renderedButton: true,
      renderedCell: true,
    });
  });

  it("parses inline bold, italic, links, hardBreaks, and preserves snake_case", () => {
    const result = importMarkdown(SAMPLE_MARKDOWN);
    const para = result.document.rows[0]?.columns[0]?.blocks[3];
    const paraNodes =
      para?.type === "text"
        ? (para.props.content.content[0]?.content ?? [])
        : [];

    expect({
      hasBadLink: paraNodes.some(
        (n) =>
          n.type === "text" &&
          n.text === "bad" &&
          n.marks?.some((m) => m.type === "link")
      ),
      hasDocsLink: paraNodes.some(
        (n) =>
          n.type === "text" &&
          n.text === "our docs" &&
          n.marks?.some(
            (m) =>
              m.type === "link" && m.attrs.href === "https://example.com/docs"
          )
      ),
      hasHardBreak: paraNodes.some((n) => n.type === "hardBreak"),
      hasSnakeCase: paraNodes.some(
        (n) => n.type === "text" && n.text.includes("first_name") && !n.marks
      ),
    }).toStrictEqual({
      hasBadLink: false,
      hasDocsLink: true,
      hasHardBreak: true,
      hasSnakeCase: true,
    });
  });

  it("maps standalone/linked images, buttons, dividers, and aligned GFM pipe tables", () => {
    const result = importMarkdown(SAMPLE_MARKDOWN);
    const blocks = result.document.rows[0]?.columns[0]?.blocks ?? [];
    const [plainImg, linkedImg, noAltImg, button, , table] = blocks.slice(6);

    expect({
      button: button?.type === "button" ? button.props : undefined,
      droppedWarnings: result.warnings.filter(
        (w) => w.code === "dropped-attribute"
      ).length,
      linkedImg: linkedImg?.type === "image" ? linkedImg.props : undefined,
      noAltHref: noAltImg?.type === "image" ? noAltImg.props.href : "present",
      plainImg: plainImg?.type === "image" ? plainImg.props : undefined,
      tableRows: table?.type === "table" ? table.props.rows : undefined,
    }).toStrictEqual({
      button: {
        href: "https://example.com/start",
        label: "Get Started",
      },
      droppedWarnings: 2,
      linkedImg: {
        alt: "Linked graphic",
        href: "https://example.com/target",
        src: "https://example.com/linked.png",
      },
      noAltHref: undefined,
      plainImg: {
        alt: "Hero banner",
        src: "https://example.com/hero.png",
      },
      tableRows: [
        [
          { align: "left", text: "Plan" },
          { align: "center", text: "Price" },
          { align: "right", text: "Seats" },
        ],
        [
          { align: "left", text: "Starter" },
          { align: "center", text: "$19" },
          { align: "right", text: "3" },
        ],
        [
          { align: "left", text: "Pro" },
          { align: "center", text: "$49" },
          { align: "right", text: "10" },
        ],
      ],
    });
  });

  it("clamps oversized GFM pipe tables to core limits with lossy-layout warnings", () => {
    const header = `| ${Array.from({ length: 10 }, (_, idx) => `C${idx}`).join(" | ")} |`;
    const delim = `| ${Array.from({ length: 10 }, () => "---").join(" | ")} |`;
    const body = Array.from(
      { length: 55 },
      (_, row) =>
        `| ${Array.from({ length: 10 }, (__, col) => `R${row}C${col}`).join(" | ")} |`
    ).join("\n");

    const result = importMarkdown(`${header}\n${delim}\n${body}`);
    const [table] = result.document.rows[0]?.columns[0]?.blocks ?? [];
    expect({
      colCount: table?.type === "table" ? table.props.rows[0]?.length : 0,
      loadOk: loadDocument(result.document).ok,
      lossyWarnings: result.warnings.filter((w) => w.code === "lossy-layout")
        .length,
      rowCount: table?.type === "table" ? table.props.rows.length : 0,
    }).toStrictEqual({
      colCount: 8,
      loadOk: true,
      lossyWarnings: 2,
      rowCount: 50,
    });
  });

  it("rejects empty or whitespace-only input with ImportError and shares the class across subpaths", () => {
    expect(MarkdownImportError).toBe(ImportError);
    expect(() => importMarkdown("   \n\t  ")).toThrow(ImportError);
    expect(safeImportEmail("", { from: "markdown" })).toMatchObject({
      code: "invalid-input",
      format: "markdown",
      ok: false,
    });
  });

  it("auto-detects Markdown syntax without misclassifying HTML, MJML, JSON, or plain text", () => {
    expect({
      button: detectImportFormat("[[Shop Now]](https://example.com)"),
      consecutiveOrdered: detectImportFormat("2. Second\n3. Third"),
      explicitFormat: importEmail("Plain body line.", { from: "markdown" })
        .format,
      htmlBreak: detectImportFormat("Line one<br/>Line two"),
      htmlStrong: detectImportFormat("<strong>Hi</strong>"),
      htmlTableCell: detectImportFormat("<tr><td>Cell</td></tr>"),
      htmlWithHash: detectImportFormat(
        "<html><body><p># heading</p></body></html>"
      ),
      image: detectImportFormat("![Logo](https://example.com/logo.png)"),
      json: detectImportFormat('{"foo":"bar"}'),
      mjmlWithBold: detectImportFormat(
        "<mjml><mj-body><mj-text>**bold**</mj-text></mj-body></mjml>"
      ),
      nonString: safeImportEmail(123, { from: "markdown" }),
      orderedStartingAtOne: detectImportFormat("1. First item"),
      plainText: detectImportFormat("just plain text without tags"),
      table: detectImportFormat("A | B\n--- | ---\n1 | 2"),
      yearProse: detectImportFormat("1999. That was good"),
    }).toStrictEqual({
      button: "markdown",
      consecutiveOrdered: "markdown",
      explicitFormat: "markdown",
      htmlBreak: "html",
      htmlStrong: "html",
      htmlTableCell: "html",
      htmlWithHash: "html",
      image: "markdown",
      json: null,
      mjmlWithBold: "mjml",
      nonString: expect.objectContaining({
        code: "invalid-input",
        format: "markdown",
        ok: false,
      }),
      orderedStartingAtOne: "markdown",
      plainText: null,
      table: "markdown",
      yearProse: null,
    });
  });

  it("handles pathological inputs in linear time across format detection and Markdown parsing", () => {
    const t0 = performance.now();
    const unclosedBrackets = detectImportFormat("[a".repeat(30_000));
    const manyPipes = detectImportFormat("|".repeat(10_000));
    const detectMs = performance.now() - t0;

    const t1 = performance.now();
    importMarkdown(" _a".repeat(30_000));
    const underMs = performance.now() - t1;

    const t2 = performance.now();
    importMarkdown("[a](".repeat(30_000));
    const linkOpenMs = performance.now() - t2;

    const t3 = performance.now();
    importMarkdown("[a".repeat(30_000));
    const bracketMs = performance.now() - t3;

    const t4 = performance.now();
    importMarkdown("{{".repeat(30_000));
    const mergeMs = performance.now() - t4;

    const t5 = performance.now();
    importMarkdown(`${"# a"}${" ".repeat(40_000)}x`);
    const headingMs = performance.now() - t5;

    const t6 = performance.now();
    importMarkdown(`${"[a](".repeat(30_000)})`);
    const linkNestedMs = performance.now() - t6;

    expect({
      bracketFast: bracketMs < 250,
      detectFast: detectMs < 100,
      headingFast: headingMs < 100,
      linkNestedFast: linkNestedMs < 250,
      linkOpenFast: linkOpenMs < 250,
      manyPipes,
      mergeFast: mergeMs < 250,
      unclosedBrackets,
      underFast: underMs < 250,
    }).toStrictEqual({
      bracketFast: true,
      detectFast: true,
      headingFast: true,
      linkNestedFast: true,
      linkOpenFast: true,
      manyPipes: null,
      mergeFast: true,
      unclosedBrackets: null,
      underFast: true,
    });
  });

  it("parses double-underscore bold and inline code spans literally", () => {
    const md = [
      "__bold__ and _italic_ with foo__bar__baz.",
      "",
      "Use `*not italic*`, `_not_`, `[not](https://x.com)`, `*|FNAME|*`, and **bold `code`**.",
    ].join("\n");

    const result = importMarkdown(md);
    const [emphasisPara, codePara] =
      result.document.rows[0]?.columns[0]?.blocks ?? [];

    expect({
      codeNodes:
        codePara?.type === "text"
          ? (codePara.props.content.content[0]?.content ?? [])
          : [],
      emphasisNodes:
        emphasisPara?.type === "text"
          ? (emphasisPara.props.content.content[0]?.content ?? [])
          : [],
    }).toStrictEqual({
      codeNodes: [
        {
          text: "Use *not italic*, _not_, [not](https://x.com), *|FNAME|*, and ",
          type: "text",
        },
        { marks: [{ type: "bold" }], text: "bold code", type: "text" },
        { text: ".", type: "text" },
      ],
      emphasisNodes: [
        { marks: [{ type: "bold" }], text: "bold", type: "text" },
        { text: " and ", type: "text" },
        { marks: [{ type: "italic" }], text: "italic", type: "text" },
        { text: " with foo__bar__baz.", type: "text" },
      ],
    });
  });

  it("parses inline link/button titles and buttons with balanced parentheses in URLs", () => {
    const md = [
      '[link](https://a.com "title")',
      "[[Open Wiki]](https://en.wikipedia.org/wiki/Email_(disambiguation))",
      "",
      "[[CTA]](https://b.com 'button title')",
    ].join("\n");

    const result = importMarkdown(md);
    const [linkPara, wikiBtn, titledBtn] =
      result.document.rows[0]?.columns[0]?.blocks ?? [];

    const firstLinkNode =
      linkPara?.type === "text" &&
      linkPara.props.content.content[0]?.type === "paragraph"
        ? linkPara.props.content.content[0].content?.[0]
        : undefined;

    expect({
      linkHref:
        firstLinkNode?.type === "text" ? firstLinkNode.marks?.[0] : undefined,
      titledBtn: titledBtn?.type === "button" ? titledBtn.props : undefined,
      wikiBtn: wikiBtn?.type === "button" ? wikiBtn.props : undefined,
    }).toStrictEqual({
      linkHref: { attrs: { href: "https://a.com" }, type: "link" },
      titledBtn: { href: "https://b.com", label: "CTA" },
      wikiBtn: {
        href: "https://en.wikipedia.org/wiki/Email_(disambiguation)",
        label: "Open Wiki",
      },
    });
  });

  it("does not duplicate text when an italic span ends with |* under normalizeMergeTags", () => {
    const result = importMarkdown("Hi *foo|* end", {
      normalizeMergeTags: true,
    });
    const [para] = result.document.rows[0]?.columns[0]?.blocks ?? [];
    const nodes =
      para?.type === "text"
        ? (para.props.content.content[0]?.content ?? [])
        : [];
    expect(nodes).toStrictEqual([
      { text: "Hi ", type: "text" },
      { marks: [{ type: "italic" }], text: "foo|", type: "text" },
      { text: " end", type: "text" },
    ]);
  });
});

describe("normalizeMergeTags option", () => {
  it("leaves ESP merge tokens untouched by default", () => {
    const html = `<p>Hi *|FNAME|*, {{ person.first_name }} and {{ contact.firstname }}.</p>`;
    const result = importHtml(html);
    const [block] = result.document.rows[0]?.columns[0]?.blocks ?? [];
    const nodes =
      block?.type === "text"
        ? (block.props.content.content[0]?.content ?? [])
        : [];
    expect(nodes).toStrictEqual([
      { text: "Hi *|FNAME|*, ", type: "text" },
      { attrs: { name: " person.first_name " }, type: "mergeTag" },
      { text: " and ", type: "text" },
      { attrs: { name: " contact.firstname " }, type: "mergeTag" },
      { text: ".", type: "text" },
    ]);
  });

  it("normalizes Mailchimp, Klaviyo, and HubSpot tokens across text, headings, buttons, images, and links", () => {
    const html = `
      <h1>Hi *|FNAME|* *|LNAME|*</h1>
      <p>Email: *|EMAIL|* | Co: *|COMPANY|* | {{ person|lookup:'First Name' }} | {{ contact.firstname }} | {{ custom_tag }} | <a href="{% unsubscribe_link %}">Unsub</a></p>
      <a href="*|UNSUB|*"><img src="https://example.com/pic.png" alt="Banner" /></a>
      <table><tr><td bgcolor="#2563eb"><a href="{{ unsubscribe_link }}" style="color:#fff;padding:10px;display:inline-block">Manage *|FNAME|*</a></td></tr></table>
    `;
    const result = importHtml(html, { normalizeMergeTags: true });
    const blocks = result.document.rows.flatMap((r) =>
      r.columns.flatMap((c) => c.blocks)
    );
    const heading = blocks.find((b) => b.type === "heading");
    const para = blocks.find((b) => b.type === "text");
    const img = blocks.find((b) => b.type === "image");
    const btn = blocks.find((b) => b.type === "button");
    const paraNodes =
      para?.type === "text"
        ? (para.props.content.content[0]?.content ?? [])
        : [];
    const mergeNames = paraNodes
      .filter((n) => n.type === "mergeTag")
      .map((n) => n.attrs.name);

    expect({
      allValidNames: mergeNames.every((name) => isMergeTagName(name)),
      btn:
        btn?.type === "button"
          ? { href: btn.props.href, label: btn.props.label }
          : undefined,
      headingNodes:
        heading?.type === "heading"
          ? (heading.props.content.content[0]?.content ?? [])
          : [],
      imgHref: img?.type === "image" ? img.props.href : undefined,
      loadOk: loadDocument(result.document).ok,
      mergeNames,
      unsubLinkNormalized: paraNodes.some(
        (n) =>
          n.type === "text" &&
          n.text === "Unsub" &&
          n.marks?.some(
            (m) => m.type === "link" && m.attrs.href === "{{unsubscribe_url}}"
          )
      ),
    }).toStrictEqual({
      allValidNames: true,
      btn: {
        href: "{{unsubscribe_url}}",
        label: "Manage {{first_name}}",
      },
      headingNodes: [
        { text: "Hi ", type: "text" },
        { attrs: { name: "first_name" }, type: "mergeTag" },
        { text: " ", type: "text" },
        { attrs: { name: "last_name" }, type: "mergeTag" },
      ],
      imgHref: "{{unsubscribe_url}}",
      loadOk: true,
      mergeNames: [
        "email",
        "company",
        "first_name",
        "first_name",
        " custom_tag ",
      ],
      unsubLinkNormalized: true,
    });
  });

  it("normalizes ESP tokens in table cells, menu labels, image src/alt, preheaders, and Markdown table cells", () => {
    const mdTable = [
      "| Name | Email |",
      "| --- | --- |",
      "| *|FNAME|* | *|EMAIL|* |",
    ].join("\n");
    const mdRes = importMarkdown(mdTable, { normalizeMergeTags: true });
    const [table] = mdRes.document.rows[0]?.columns[0]?.blocks ?? [];

    const htmlRes = importHtml(
      '<div style="display:none">Hi *|FNAME|*</div><img src="*|HERO_URL|*" alt="Hello *|FNAME|*" />',
      { normalizeMergeTags: true }
    );
    const [img] = htmlRes.document.rows[0]?.columns[0]?.blocks ?? [];

    const mjmlRes = importMjml(
      '<mjml><mj-body><mj-section><mj-column><mj-navbar><mj-navbar-link href="*|UNSUB|*">Bye *|FNAME|*</mj-navbar-link></mj-navbar></mj-column></mj-section></mj-body></mjml>',
      { normalizeMergeTags: true }
    );
    const [menu] = mjmlRes.document.rows[0]?.columns[0]?.blocks ?? [];

    expect({
      imgProps:
        img?.type === "image"
          ? { alt: img.props.alt, src: img.props.src }
          : undefined,
      menuLinks: menu?.type === "menu" ? menu.props.links : undefined,
      preheader: htmlRes.document.settings.preheader,
      tableRows: table?.type === "table" ? table.props.rows : undefined,
    }).toStrictEqual({
      imgProps: { alt: "Hello {{first_name}}", src: "{{hero_url}}" },
      menuLinks: [{ label: "Bye {{first_name}}", url: "{{unsubscribe_url}}" }],
      preheader: "Hi {{first_name}}",
      tableRows: [
        [{ text: "Name" }, { text: "Email" }],
        [{ text: "{{first_name}}" }, { text: "{{email}}" }],
      ],
    });
  });

  it("normalizes ESP tokens in Markdown without eating *|FNAME|* as italic and preserves link-scheme security", () => {
    const md = [
      "Hi *|FNAME|*, welcome {{ person.first_name }}.",
      "",
      "[[Unsubscribe *|FNAME|*]](*|UNSUB|*)",
      "",
      "[Bypass](*|UNSUB|*javascript:alert(1))",
    ].join("\n");
    const result = importMarkdown(md, { normalizeMergeTags: true });
    const [para, btn] = result.document.rows[0]?.columns[0]?.blocks ?? [];
    const paraNodes =
      para?.type === "text"
        ? (para.props.content.content[0]?.content ?? [])
        : [];

    expect({
      btn:
        btn?.type === "button"
          ? { href: btn.props.href, label: btn.props.label }
          : undefined,
      droppedBypass: result.warnings.some(
        (w) => w.code === "dropped-attribute"
      ),
      paraNodes,
    }).toStrictEqual({
      btn: {
        href: "{{unsubscribe_url}}",
        label: "Unsubscribe {{first_name}}",
      },
      droppedBypass: true,
      paraNodes: [
        { text: "Hi ", type: "text" },
        { attrs: { name: "first_name" }, type: "mergeTag" },
        { text: ", welcome ", type: "text" },
        { attrs: { name: "first_name" }, type: "mergeTag" },
        { text: ".", type: "text" },
      ],
    });
  });

  it("normalizes tokens across Unlayer, Beefree, and MJML importers", () => {
    const unlayer = importUnlayer(
      {
        body: {
          rows: [
            {
              cells: [1],
              columns: [
                {
                  contents: [
                    {
                      type: "button",
                      values: {
                        href: "{% unsubscribe_link %}",
                        text: "Bye *|FNAME|*",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      { normalizeMergeTags: true }
    );
    const beefree = importBeefree(
      {
        page: {
          rows: [
            {
              columns: [
                {
                  modules: [
                    {
                      descriptor: {
                        heading: { text: "Hello {{ contact.firstname }}" },
                      },
                      type: "heading",
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      { normalizeMergeTags: true }
    );
    const mjml = importMjml(
      '<mjml><mj-body><mj-section><mj-column><mj-button href="*|UNSUB|*">Opt out</mj-button></mj-column></mj-section></mj-body></mjml>',
      { normalizeMergeTags: true }
    );

    const [uBtn] = unlayer.document.rows[0]?.columns[0]?.blocks ?? [];
    const [bHeading] = beefree.document.rows[0]?.columns[0]?.blocks ?? [];
    const [mBtn] = mjml.document.rows[0]?.columns[0]?.blocks ?? [];
    expect({
      beefreeTag:
        bHeading?.type === "heading"
          ? bHeading.props.content.content[0]?.content?.[1]
          : undefined,
      mjmlHref: mBtn?.type === "button" ? mBtn.props.href : undefined,
      unlayerBtn:
        uBtn?.type === "button"
          ? { href: uBtn.props.href, label: uBtn.props.label }
          : undefined,
    }).toStrictEqual({
      beefreeTag: { attrs: { name: "first_name" }, type: "mergeTag" },
      mjmlHref: "{{unsubscribe_url}}",
      unlayerBtn: { href: "{{unsubscribe_url}}", label: "Bye {{first_name}}" },
    });
  });
});

describe("flagExternalEspAssets option", () => {
  it("emits no external-esp-asset warnings by default", () => {
    const result = importMarkdown(
      "![MC](https://mcusercontent.com/abc/hero.png)"
    );
    expect(result.warnings.some((w) => w.code === "external-esp-asset")).toBe(
      false
    );
  });

  it("flags Mailchimp, Klaviyo, and HubSpot CDN asset URLs while ignoring unrelated or spoofed hosts", () => {
    const espUrls = [
      "https://mcusercontent.com/123/a.png",
      "https://dim.mcusercontent.com/123/b.png",
      "https://cdn-images.mailchimp.com/template_images/c.png",
      "https://gallery.mailchimp.com/123/d.png",
      "https://images.klaviyo.com/e.png",
      "https://static.klaviyo.com/f.png",
      "https://d3k81ch9hvuctc.cloudfront.net/g.png",
      "https://hs-fs.hubspotusercontent-na1.net/hubfs/h.png",
      "https://12345.fs1.hubspotusercontent-eu1.net/hubfs/i.png",
      "https://hubspotusercontent30.net/hubfs/j.png",
    ];
    const safeUrls = [
      "https://cdn.example.com/hero.png",
      "https://evil.com/mcusercontent.com/fake.png",
      "https://evil-hubspotusercontent.net/fake.png",
    ];
    const md = [...espUrls, ...safeUrls]
      .map((url, idx) => `![img${idx}](${url})`)
      .join("\n\n");

    const result = importMarkdown(md, { flagExternalEspAssets: true });
    const espWarnings = result.warnings.filter(
      (w) => w.code === "external-esp-asset"
    );
    expect(espWarnings).toHaveLength(espUrls.length);
  });

  it("flags background and thumbnail ESP CDN URLs across HTML, MJML, Unlayer, and Beefree", () => {
    const htmlRes = importHtml(
      "<table style=\"background-image:url('https://mcusercontent.com/bg.png')\"><tr><td><p>Hi</p></td></tr></table>",
      { flagExternalEspAssets: true }
    );
    const mjmlRes = importMjml(
      '<mjml><mj-body><mj-section background-url="https://images.klaviyo.com/bg.png"><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body></mjml>',
      { flagExternalEspAssets: true }
    );
    const unlayerRes = importUnlayer(
      {
        body: {
          rows: [
            {
              cells: [1],
              columns: [
                {
                  contents: [
                    {
                      type: "video",
                      values: {
                        video: {
                          thumbnail:
                            "https://d3k81ch9hvuctc.cloudfront.net/thumb.png",
                          url: "https://example.com/video",
                        },
                      },
                    },
                  ],
                },
              ],
              values: {
                backgroundImage: {
                  url: "https://cdn-images.mailchimp.com/row-bg.png",
                },
              },
            },
          ],
        },
      },
      { flagExternalEspAssets: true }
    );
    const beefreeRes = importBeefree(
      {
        page: {
          rows: [
            {
              columns: [],
              content: {
                style: {
                  "background-image":
                    "url(https://hs-fs.hubspotusercontent-na1.net/bg.png)",
                },
              },
            },
          ],
        },
      },
      { flagExternalEspAssets: true }
    );

    expect({
      beefree: beefreeRes.warnings.filter(
        (w) => w.code === "external-esp-asset"
      ).length,
      html: htmlRes.warnings.filter((w) => w.code === "external-esp-asset")
        .length,
      mjml: mjmlRes.warnings.filter((w) => w.code === "external-esp-asset")
        .length,
      unlayer: unlayerRes.warnings.filter(
        (w) => w.code === "external-esp-asset"
      ).length,
    }).toStrictEqual({
      beefree: 1,
      html: 1,
      mjml: 1,
      unlayer: 2,
    });
  });

  it("deduplicates external-esp-asset warnings per normalized URL within an import pass", () => {
    const html = [
      '<table style="background-image:url(https://mcusercontent.com/spacer.gif)"><tr><td>',
      '<img src="https://MCUSERCONTENT.COM/spacer.gif#v1" alt="Spacer 1" />',
      '<img src="https://mcusercontent.com/spacer.gif" alt="Spacer 2" />',
      '<iframe src="https://example.com" data-bg="1"></iframe>',
      '<img src="https://mcusercontent.com/other.png" alt="Hero" />',
      "</td></tr></table>",
    ].join("");
    const result = importHtml(html, { flagExternalEspAssets: true });
    const espWarnings = result.warnings.filter(
      (w) => w.code === "external-esp-asset"
    );
    expect(espWarnings).toHaveLength(2);
  });
});

describe("preheader invisible padding round-trip", () => {
  it("strips invisible preview-padding characters and ignores pure-padding hidden divs", async () => {
    const padded = importHtml(
      '<div data-mq-preheader="true" style="display:none">Welcome aboard&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div><p>Body</p>'
    );
    const purePadding = importHtml(
      '<div data-mq-preheader="true" style="display:none">&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div><p>Body</p>'
    );
    const fallbackSecond = importHtml(
      '<div><div style="display:none">&#847;&zwnj;&nbsp;</div><p>Body</p><div style="display:none">Real preview&#847;&zwnj;</div></div>'
    );
    const rendered = await renderEmail({
      ...padded.document,
      settings: {
        ...padded.document.settings,
        preheader: "Clean preview text",
      },
    });
    const roundTripped = importHtml(rendered);

    expect({
      fallbackSecond: fallbackSecond.document.settings.preheader,
      padded: padded.document.settings.preheader,
      purePadding: purePadding.document.settings.preheader,
      roundTripped: roundTripped.document.settings.preheader,
    }).toStrictEqual({
      fallbackSecond: "Real preview",
      padded: "Welcome aboard",
      purePadding: undefined,
      roundTripped: "Clean preview text",
    });
  });

  it("handles trailing-closer inline stress inputs, table pipes, titled link detection, and video alt normalization", () => {
    const start = performance.now();
    importMarkdown(`${"{{".repeat(30_000)}}} `);
    importMarkdown(`${"[a".repeat(30_000)}](foo`);
    importMarkdown(`| a | b |\n| --- | --- |\n| ${"*|x".repeat(20_000)} |`, {
      normalizeMergeTags: true,
    });
    const elapsedMs = performance.now() - start;

    const klaviyoTable = importMarkdown(
      "| Name | Email |\n| --- | --- |\n| {{ person|lookup:'first_name' }} | a@b.com |",
      { normalizeMergeTags: true }
    );
    const tableBlock = klaviyoTable.document.rows[0]?.columns[0]?.blocks[0];
    const tableCells =
      tableBlock?.type === "table"
        ? tableBlock.props.rows.map((row) => row.map((cell) => cell.text))
        : [];

    const beefreeVideo = importBeefree(
      {
        page: {
          rows: [
            {
              columns: [
                {
                  "grid-columns": 12,
                  modules: [
                    {
                      descriptor: {
                        video: {
                          href: "https://youtube.com/watch?v=123",
                          src: "*|THUMB_URL|*",
                          title: "Watch *|FNAME|*",
                        },
                      },
                      type: "mailup-bee-newsletter-modules-video",
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      { normalizeMergeTags: true }
    );
    const videoBlock = beefreeVideo.document.rows[0]?.columns[0]?.blocks[0];

    expect({
      detectedTitledLink: detectImportFormat('[link](https://a.com "title")'),
      elapsedOk: elapsedMs < 500,
      tableCells,
      videoAlt: videoBlock?.type === "video" ? videoBlock.props.alt : undefined,
      videoThumb:
        videoBlock?.type === "video" ? videoBlock.props.thumbnail : undefined,
    }).toStrictEqual({
      detectedTitledLink: "markdown",
      elapsedOk: true,
      tableCells: [
        ["Name", "Email"],
        ["{{first_name}}", "a@b.com"],
      ],
      videoAlt: "Watch {{first_name}}",
      videoThumb: "{{thumb_url}}",
    });
  });
});
