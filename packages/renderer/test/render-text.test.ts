import { createHtmlEmail } from "@mailquilt/core";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { htmlToPlainText, renderEmail, renderText } from "../src/index.js";
import { emailWith } from "./email-with.js";

const paragraph = (...content: Record<string, unknown>[]) => ({
  content,
  type: "paragraph",
});

const words = (text: string, marks?: Record<string, unknown>[]) => ({
  text,
  type: "text",
  ...(marks && { marks }),
});

const link = (href: string) => ({ attrs: { href }, type: "link" });

const text = (...content: Record<string, unknown>[]) => ({
  props: { content: { content, type: "doc" } },
  type: "text" as const,
});

const headingText = (word: string, language?: string) => {
  const email = emailWith({
    props: {
      content: { content: [paragraph(words(word))], type: "doc" },
      level: 1,
    },
    type: "heading",
  });
  if (language !== undefined) {
    email.settings.language = language;
  }
  return renderText(email);
};

describe("the plain text", () => {
  it("writes a Heading in capitals and a Text Block's paragraphs as lines, with Merge Tags as written", () => {
    expect(
      renderText(
        emailWith(
          {
            props: {
              content: {
                content: [paragraph(words("Hello {{first_name}}"))],
                type: "doc",
              },
              level: 1,
            },
            type: "heading",
          },
          text(
            paragraph(words("Your price holds until {{Day Name}}.")),
            paragraph(
              words("Line one"),
              { type: "hardBreak" },
              words("line two")
            )
          )
        )
      )
    ).toBe(
      "HELLO {{first_name}}\n\nYour price holds until {{Day Name}}.\nLine one\nline two"
    );
  });

  it("writes a link as its text and URL, once for a link across bold, and the URL alone where it's the text", () => {
    const shop = link("https://shop.example/{{id}}");
    expect(
      renderText(
        emailWith(
          {
            props: {
              content: {
                content: [
                  paragraph(
                    words("Our menu", [link("https://shop.example/menu")])
                  ),
                ],
                type: "doc",
              },
              level: 2,
            },
            type: "heading",
          },
          text(
            paragraph(
              words("See "),
              words("the ", [shop]),
              words("roast", [shop, { type: "bold" }]),
              words(" or "),
              words("https://shop.example", [link("https://shop.example")]),
              words(" or "),
              words("ana@shop.example", [link("mailto:ana@shop.example")])
            )
          )
        )
      )
    ).toBe(
      "OUR MENU (https://shop.example/menu)\n\nSee the roast (https://shop.example/{{id}}) or https://shop.example or ana@shop.example"
    );
  });

  it("keeps a Heading's URLs as written, linked or not, and its capitals in the email's language", () => {
    const email = emailWith(
      {
        props: {
          content: {
            content: [
              paragraph(
                words("https://shop.example/Sale", [
                  link("https://shop.example/Sale"),
                ]),
                words(" or www.shop.example/Spring")
              ),
            ],
            type: "doc",
          },
          level: 1,
        },
        type: "heading",
      },
      {
        props: {
          content: { content: [paragraph(words("indirim"))], type: "doc" },
          level: 2,
        },
        type: "heading",
      }
    );
    email.settings.language = "tr";
    expect(renderText(email)).toBe(
      "https://shop.example/Sale OR www.shop.example/Spring\n\nİNDİRİM"
    );
  });

  it("uppercases a Heading with braces across a line break rather than treating them as a Merge Tag", () => {
    const email = emailWith({
      props: {
        content: {
          content: [
            paragraph(
              words("hello {{"),
              { type: "hardBreak" },
              words("world}}")
            ),
          ],
          type: "doc",
        },
        level: 1,
      },
      type: "heading",
    });

    expect(renderText(email)).toBe("HELLO {{\nWORLD}}");
  });

  it("preserves explicit Merge Tag nodes with line breaks and URLs after a Merge Tag in Headings", () => {
    const email = emailWith({
      props: {
        content: {
          content: [
            paragraph(
              words("Hello "),
              { attrs: { name: "\nfirst_name\n" }, type: "mergeTag" },
              words(" visit "),
              { attrs: { name: "greeting" }, type: "mergeTag" },
              words("https://x.test/AbC and {{tag}}www.example.com/AbC")
            ),
          ],
          type: "doc",
        },
        level: 1,
      },
      type: "heading",
    });
    email.settings.language = "en";

    expect(renderText(email)).toBe(
      "HELLO {{\nfirst_name\n}} VISIT {{greeting}}https://x.test/AbC AND {{tag}}www.example.com/AbC"
    );
  });

  it("uppercases a Heading without throwing or using the host's locale when no valid language is set", () => {
    const original = String.prototype.toLocaleUpperCase;
    const spy = vi
      .spyOn(String.prototype, "toLocaleUpperCase")
      .mockImplementation(function upperCase(
        this: string,
        locale?: Intl.LocalesArgument
      ) {
        return original.call(this, locale ?? "tr");
      });
    onTestFinished(() => {
      spy.mockRestore();
    });

    expect(headingText("title")).toBe("TITLE");
    expect(headingText("title", "")).toBe("TITLE");
    expect(headingText("title", "{{language}}")).toBe("TITLE");
    expect(headingText("title https://x.test {{name}}", "not a locale")).toBe(
      "TITLE https://x.test {{name}}"
    );
    expect(headingText("indirim", "tr")).toBe("İNDİRİM");
  });

  it("writes a Button as its label and URL", () => {
    expect(
      renderText(
        emailWith(
          {
            props: {
              href: "https://shop.example/{{id}}",
              label: "Shop the roast",
            },
            type: "button",
          },
          { props: { label: "No link yet" }, type: "button" }
        )
      )
    ).toBe("Shop the roast: https://shop.example/{{id}}\n\nNo link yet");
  });

  it("writes an Image's alt text, and its link, and leaves out one with no image", () => {
    const src = "https://shop.example/beans.jpg";
    expect(
      renderText(
        emailWith(
          { props: { alt: "Roasted beans", src }, type: "image" },
          {
            props: { alt: "Our shop", href: "https://shop.example", src },
            type: "image",
          },
          { props: { src }, type: "image" },
          {
            props: { alt: "Not chosen yet", href: "https://shop.example/gone" },
            type: "image",
          },
          { props: {}, type: "divider" },
          { props: {}, type: "spacer" }
        )
      )
    ).toBe("[Roasted beans]\n\n[Our shop] (https://shop.example)");
  });

  it("writes a Social Block's links that have a URL, each with its network", () => {
    expect(
      renderText(
        emailWith({
          props: {
            links: [
              { network: "instagram", url: "https://instagram.com/shop" },
              { network: "facebook" },
              { network: "website", url: "{{site_url}}" },
            ],
          },
          type: "social",
        })
      )
    ).toBe("Instagram: https://instagram.com/shop\nWebsite: {{site_url}}");
  });

  it("writes a Menu's links that have a label and a URL, each as its label and URL", () => {
    expect(
      renderText(
        emailWith({
          props: {
            links: [
              { label: "Shop", url: "https://northbound.co/shop" },
              { label: "Journal" },
              { url: "https://northbound.co/about" },
              { label: "Plans", url: "{{plans_url}}" },
            ],
          },
          type: "menu",
        })
      )
    ).toBe("Shop: https://northbound.co/shop\nPlans: {{plans_url}}");
  });

  it("writes a Video as its alt text and link, its line's words where it shows one, and leaves out one with no thumbnail", () => {
    const linked = {
      thumbnail: "https://i.ytimg.com/vi/q8Ln2kXa/maxresdefault.jpg",
      url: "https://youtu.be/q8Ln2kXa",
    };
    expect(
      renderText(
        emailWith(
          { props: { ...linked, alt: "Roaster tipping beans" }, type: "video" },
          {
            props: { ...linked, alt: "Roaster tipping beans", play: "none" },
            type: "video",
          },
          { props: { ...linked, play: "none" }, type: "video" },
          { props: { url: linked.url }, type: "video" }
        )
      )
    ).toBe(
      "[Roaster tipping beans]\nWatch the video: https://youtu.be/q8Ln2kXa\n\n[Roaster tipping beans] (https://youtu.be/q8Ln2kXa)\n\nhttps://youtu.be/q8Ln2kXa"
    );
  });

  it("writes a bulleted List's items with a dash and a numbered List's from 1", () => {
    const list = (type: string, ...items: string[]) => ({
      content: items.map((item) => ({
        content: [paragraph(words(item))],
        type: "listItem",
      })),
      type,
    });
    expect(
      renderText(
        emailWith(
          text(
            paragraph(words("Pack:")),
            list("bulletList", "Beans", "Filters"),
            list("orderedList", "Grind", "Pour")
          )
        )
      )
    ).toBe("Pack:\n- Beans\n- Filters\n1. Grind\n2. Pour");
  });

  // A line break after a link is the link's last character, so the URL follows
  // the link's words, then the break, then the next line.
  it("writes a link's URL before the line break after it, not after", () => {
    expect(
      renderText(
        emailWith(
          text(
            paragraph(
              words("Visit site", [link("https://a.com")]),
              { type: "hardBreak" },
              words("Next line")
            )
          )
        )
      )
    ).toBe("Visit site (https://a.com)\nNext line");
  });

  it("keeps a line break inside a link, and a break before a link", () => {
    expect(
      renderText(
        emailWith(
          text(
            paragraph(
              words("Hello"),
              { type: "hardBreak" },
              words("Two", [link("https://a.com")]),
              { type: "hardBreak" },
              words("lines", [link("https://a.com")])
            )
          )
        )
      )
    ).toBe("Hello\nTwo\nlines (https://a.com)");
  });

  // The desktop version has the words, and Outlook on Windows never shows what's for phones.
  it("leaves out what only phones show, keeping desktop-only and shared Blocks", () => {
    const shownOn = (showOn: string, said: string) => ({
      ...text(paragraph({ text: said, type: "text" })),
      props: {
        ...text(paragraph({ text: said, type: "text" })).props,
        showOn,
      },
    });
    const email = emailWith(
      shownOn("desktop", "Desktop only"),
      shownOn("phone", "Phone only"),
      text(paragraph({ text: "For everyone", type: "text" }))
    );
    email.version = 4;
    const [row] = email.rows as [(typeof email.rows)[0]];
    email.rows = [
      row,
      {
        columns: [
          {
            blocks: [
              {
                id: "block-9",
                ...text(paragraph({ text: "Row for phones", type: "text" })),
              },
            ],
            id: "column-2",
            props: {},
            width: 100,
          },
        ],
        id: "row-2",
        props: { showOn: "phone" },
      },
    ] as typeof email.rows;

    expect(renderText(email)).toBe("Desktop only\n\nFor everyone");
  });

  it("substitutes sampleValues before fallback expansion and mergeTagSyntax rewriting without leaking Handlebars #if", () => {
    const email = emailWith(
      text(
        paragraph(
          words("Hello "),
          {
            attrs: { fallback: "friend", name: "first_name" },
            type: "mergeTag",
          },
          words(" from "),
          { attrs: { name: "company" }, type: "mergeTag" }
        )
      )
    );

    expect(
      renderText(email, {
        mergeTagSyntax: "mailchimp",
        sampleValues: { first_name: "Ada" },
      })
    ).toBe("Hello Ada from *|COMPANY|*");

    expect(
      renderText(email, {
        mergeTagSyntax: "handlebars",
        sampleValues: { first_name: "Ada" },
      })
    ).toBe("Hello Ada from {{company}}");
  });

  it("returns custom settings.plainText when set, and applies sampleValues when given", () => {
    const email = emailWith(text(paragraph(words("Ignored body"))));
    email.version = 5;
    email.settings.plainText =
      "Hi {{first_name}}, visit {{cta_url}} or {{other}}.";

    expect(renderText(email)).toBe(
      "Hi {{first_name}}, visit {{cta_url}} or {{other}}."
    );
    expect(
      renderText(email, {
        sampleValues: { cta_url: "https://example.com", first_name: "Ada" },
      })
    ).toBe("Hi Ada, visit https://example.com or {{other}}.");

    // Explicit empty string overrides auto-generated text.
    email.settings.plainText = "";
    expect(renderText(email)).toBe("");

    // Removing plainText falls back to auto-generated text and still applies sampleValues.
    delete email.settings.plainText;
    const auto = emailWith(text(paragraph(words("Hello {{first_name}}"))));
    expect(renderText(auto, { sampleValues: { first_name: "Ada" } })).toBe(
      "Hello Ada"
    );
  });

  it("preserves link URLs in renderText for HTML Blocks and HtmlDocuments while avoiding duplicates", () => {
    const htmlBlockDoc = emailWith({
      props: {
        html: '<p>Shop <a href="https://example.com/sale">Spring Sale</a> or visit <a href="https://example.com">https://example.com</a>. <a href="{{unsubscribe_url}}">Unsubscribe</a></p>',
      },
      type: "html",
    });
    expect(renderText(htmlBlockDoc)).toBe(
      "Shop Spring Sale (https://example.com/sale) or visit https://example.com. Unsubscribe ({{unsubscribe_url}})"
    );
  });

  it("skips data-mq-preheader divs and invisible padding when converting compiled HTML to plain text", async () => {
    const email = emailWith(text(paragraph(words("Visible body copy"))));
    email.settings.preheader = "Hidden inbox preview";
    const compiled = await renderEmail(email);

    expect(renderText(createHtmlEmail({ html: compiled }))).toBe(
      "Visible body copy"
    );
    expect(
      renderText(
        createHtmlEmail({
          html: "<div data-mq-preheader=\"false\">Keep me</div><div data-mq-preheader='true'>Skip me&#847;&zwnj;&nbsp;</div><p>Body</p>",
        })
      )
    ).toBe("Keep me\nBody");
  });

  it("handles quoted attribute values, self-closing tags, nested divs, and malformed preheader inputs in linear time", () => {
    expect(
      renderText(
        createHtmlEmail({
          html: '<div title=" data-mq-preheader=true ">Keep me</div><p>Body</p>',
        })
      )
    ).toBe("Keep me\nBody");
    expect(
      renderText(
        createHtmlEmail({
          html: '<div data-mq-preheader="true" /><div>Real body</div>',
        })
      )
    ).toBe("Real body");
    expect(
      renderText(
        createHtmlEmail({
          html: '<div data-mq-preheader="true">Hidden <div>inner</div> tail</div><p>Body</p>',
        })
      )
    ).toBe("Body");

    const started = performance.now();
    const malformed = `${"<div data-mq-preheader=true ".repeat(2000)}<p>Tail</p>`;
    const plain = renderText(createHtmlEmail({ html: malformed }));
    expect(performance.now() - started).toBeLessThan(250);
    expect(plain).toBeTypeOf("string");
  });

  it("throws with the reason for an email it can't accept", () => {
    expect(() => renderText({ kind: "blocks" })).toThrow(/version/u);
  });
});

describe(htmlToPlainText, () => {
  it("converts links according to includeLinks and skips hidden preheaders across attribute variants", () => {
    const html = [
      "<head><title>Ignored Title</title></head>",
      "<style>.hidden { color: red; }</style>",
      "<script>alert(1)</script>",
      '<div data-mq-preheader="true">Skip mq</div>',
      "<div data-mailquilt-preheader>Skip bool</div>",
      '<div data-mailquilt-preheader="true">Skip explicit</div>',
      '<div data-mailquilt-preheader="false">Keep false</div>',
      '<span style="color:#fff; display : none !important ; max-height:0">Skip span</span>',
      '<div style="display:none;font-size:1px">Skip div <div>nested</div></div>',
      '<div style="display:inline-block">Keep inline</div>',
      "<div style=\"font-family:'display:none'\">Keep font</div>",
      '<p>Read <a href="https://example.com/guide">our guide</a>.</p>',
    ].join("");

    expect(htmlToPlainText(html)).toBe(
      "Keep false\nKeep inline\nKeep font\nRead our guide (https://example.com/guide)."
    );
    expect(htmlToPlainText(html, { includeLinks: false })).toBe(
      "Keep false\nKeep inline\nKeep font\nRead our guide."
    );
  });

  it("handles deeply nested HTML and pathological repeated tags in linear time without stack overflow", () => {
    const deepVisible = `${"<div>".repeat(600)}<p>Deep visible copy</p>${"</div>".repeat(600)}`;
    const deepHidden = `<div style="display:none">${"<div>".repeat(600)}secret${"</div>".repeat(600)}</div><p>After</p>`;
    const unclosedStyles = `${"<style>".repeat(4000)}<p>Tail</p>`;
    const unclosedHidden = `${'<div data-mq-preheader="true">'.repeat(4000)}<p>Tail</p>`;

    const started = performance.now();
    expect({
      deepHidden: htmlToPlainText(deepHidden, { maxDepth: 10 }),
      deepVisible: htmlToPlainText(deepVisible),
      deepVisibleBounded: htmlToPlainText(deepVisible, { maxDepth: 10 }),
      unclosedHiddenType: typeof htmlToPlainText(unclosedHidden),
      unclosedStylesType: typeof htmlToPlainText(unclosedStyles),
    }).toStrictEqual({
      deepHidden: "",
      deepVisible: "Deep visible copy",
      deepVisibleBounded: "Deep visible copy",
      unclosedHiddenType: "string",
      unclosedStylesType: "string",
    });
    expect(performance.now() - started).toBeLessThan(250);
  });

  it("falls back to the default maxDepth when given non-positive or non-finite values", () => {
    const nested =
      '<div data-mailquilt-preheader="true"><div><div>hidden</div></div></div><p>Visible</p>';
    expect(htmlToPlainText(nested, { maxDepth: 0 })).toBe("Visible");
    expect(htmlToPlainText(nested, { maxDepth: -3 })).toBe("Visible");
    expect(htmlToPlainText(nested, { maxDepth: Number.NaN })).toBe("Visible");
  });

  it("preserves UTF-16 slice alignment when Turkish İ precedes style blocks, preheaders, and anchors", () => {
    const html = [
      "<p>İİİ İstanbul</p>",
      "<style>.secret { display: none; }</style>",
      '<div data-mq-preheader="true">Hidden preview</div>',
      '<div style="display:none">Hidden pixel</div>',
      '<p>Visit <a href="https://example.com/tr">İçerik</a> now.</p>',
    ].join("");

    expect(htmlToPlainText(html)).toBe(
      "İİİ İstanbul\nVisit İçerik (https://example.com/tr) now."
    );
  });

  it("handles thousands of unclosed anchor tags in linear time", () => {
    const unclosedAnchors = "<a>".repeat(10_000);
    const started = performance.now();
    const result = htmlToPlainText(unclosedAnchors);
    expect(performance.now() - started).toBeLessThan(200);
    expect(result).toBe("");
  });
});
