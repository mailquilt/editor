import { createHtmlEmail } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { checkEmail, renderEmail, renderText } from "../src/index.js";
import { checkableLinkUrls } from "../src/internal.js";

describe("HtmlDocument rendering & checking", () => {
  it("renders HtmlDocument intact, supports persona substitution and ESP mergeTagSyntax", async () => {
    const doc = createHtmlEmail({
      html: '<html lang="en"><body><p>Hi {{first_name}}, visit <a href="https://example.com">our site</a>.</p></body></html>',
      settings: { language: "en", preheader: "Welcome" },
    });

    await expect(renderEmail(doc)).resolves.toBe(doc.html);
    await expect(
      renderEmail(doc, {
        persona: { id: "p1", name: "Ada", values: { first_name: "Ada" } },
      })
    ).resolves.toContain("Hi Ada,");
    await expect(
      renderEmail(doc, { mergeTagSyntax: "mailchimp" })
    ).resolves.toContain("*|FIRST_NAME|*");
  });

  it("extracts plain text from HtmlDocument (stripping style/head) or uses custom plainText", () => {
    const doc = createHtmlEmail({
      html: "<html><head><style>.a{color:red}</style></head><body><h1>Hello {{name}}</h1><p>Line two</p></body></html>",
      settings: { language: "en", preheader: "Hi" },
    });
    expect(renderText(doc)).toBe("Hello {{name}}\nLine two");
    expect(renderText(doc, { sampleValues: { name: "Grace" } })).toBe(
      "Hello Grace\nLine two"
    );

    const withCustom = createHtmlEmail({
      html: "<p>Ignored HTML</p>",
      settings: { plainText: "Custom plain {{name}}" },
    });
    expect(
      renderText(withCustom, {
        persona: { id: "p1", name: "Ada", values: { name: "Ada" } },
      })
    ).toBe("Custom plain Ada");
  });

  it("runs accessibility, Merge Tag, brand, compatibility, link, and custom checks on HtmlDocument", async () => {
    const doc = createHtmlEmail({
      html: `<html lang="ar"><body>
        <div style="display: flex; border-radius: 8px;">
          <img src="https://example.com/a.png" />
          <a href="https://other.com/bad">Click here</a>
          <p>Hi {{unknown_tag}} forbidden-word</p>
        </div>
      </body></html>`,
      settings: {},
    });

    expect(checkableLinkUrls(doc)).toStrictEqual(["https://other.com/bad"]);

    const problems = await checkEmail(doc, {
      brand: {
        allowedLinkDomains: ["example.com"],
        disallowedWords: ["forbidden-word"],
      },
      checkLinks: (urls) =>
        urls.map((url) => ({ ok: false, status: 404, url })),
      compatibility: true,
      mergeTags: [
        { name: "first_name" },
        { name: "unsubscribe_url", unsubscribe: true },
      ],
      rules: [
        ({ document, html }) =>
          document.kind === "html" && html.includes("Click here")
            ? [{ code: "custom-html-check", message: "Custom rule ran." }]
            : [],
      ],
    });

    const codes = problems.map((p) => p.code);
    expect(codes).toStrictEqual(
      expect.arrayContaining([
        "empty-preheader",
        "rtl-direction-mismatch",
        "image-without-alt",
        "vague-link-text",
        "unknown-merge-tag",
        "no-unsubscribe-link",
        "brand-word",
        "brand-link-domain",
        "client-compatibility",
        "broken-link",
        "custom-rule",
      ])
    );
    // `<html lang="ar">` satisfies language check even when settings.language is omitted
    expect(codes).not.toContain("no-language");
  });

  it("ignores HTML comments, accepts unquoted HTML5 attributes, and checks template tags under persona or Mailchimp syntax", async () => {
    const doc = createHtmlEmail({
      html: `<html lang="en"><body>
        <!-- <a href="{{unsubscribe_url}}">Commented unsubscribe</a> <img src=""> -->
        <img src=https://example.com/logo.png alt=Logo>
        <p>Hi {{typo_tag}}</p>
      </body></html>`,
      settings: { language: "en", preheader: "Welcome" },
    });

    const problems = await checkEmail(doc, {
      mergeTags: [
        { name: "first_name" },
        { name: "unsubscribe_url", unsubscribe: true },
      ],
      mergeTagSyntax: "mailchimp",
      persona: {
        id: "p1",
        name: "Ada",
        values: { typo_tag: "Ada" },
      },
    });
    const codes = problems.map((p) => p.code);
    expect(codes).toContain("no-unsubscribe-link");
    expect(codes).toContain("unknown-merge-tag");
    expect(codes).not.toContain("image-without-src");
    expect(codes).not.toContain("image-without-alt");
  });

  it("flags oversized or body <style>, unsupported HTML tags, missing img width, layout tables without role, and skipped headings on HtmlDocument", async () => {
    const bigCss = `.c { color: #111; }\n`.repeat(1000);
    const doc = createHtmlEmail({
      html: `<html lang="en">
        <head><style>${bigCss}</style></head>
        <body>
          <style>.inline-body { color: red; }</style>
          <h1>Welcome</h1>
          <h3>Skipped level</h3>
          <table><tr><td><img src="http://example.com/hero.webp" alt="Hero"><svg><circle r="5"/></svg></td></tr></table>
          <form action="https://example.com"><button>Send</button></form>
          <a href="http://127.0.0.1:8080/preview">Preview</a>
        </body>
      </html>`,
      settings: { language: "en", preheader: "Welcome" },
    });

    const problems = await checkEmail(doc, { compatibility: true });
    const codes = problems.map((p) => p.code);
    expect(codes).toStrictEqual(
      expect.arrayContaining(["style-too-large", "placeholder-link"])
    );
    expect(problems.filter((p) => p.code === "style-too-large")).toHaveLength(
      2
    );
    const compatFeatures = problems
      .filter((p) => p.code === "client-compatibility")
      .map((p) => p.compatibility?.feature);
    expect(compatFeatures).toStrictEqual(
      expect.arrayContaining([
        "image-format",
        "insecure-image",
        "html-tags",
        "heading-hierarchy",
      ])
    );
  });

  it("escapes persona HTML values and blocks unsafe URL schemes in HtmlDocument attributes", async () => {
    const doc = createHtmlEmail({
      html: '<html lang="en"><body><p>Hi {{name}}</p><a href="{{cta}}">Go</a><img src="{{pic}}" alt="x"></body></html>',
      settings: { language: "en", preheader: "Welcome" },
    });
    const personaHtml = await renderEmail(doc, {
      persona: {
        id: "p1",
        name: "Untrusted",
        values: {
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          cta: "javascript:alert(1)",
          name: "<script>alert(1)</script>",
          pic: "data:text/html,<svg onload=alert(1)>",
        },
      },
    });
    const sampleHtml = await renderEmail(doc, {
      sampleValues: {
        // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
        cta: "javascript:alert(2)",
        name: "<b>Safe</b>",
        pic: "https://cdn.example/ok.png",
      },
    });

    expect({
      personaEscaped: personaHtml.includes("&lt;script&gt;"),
      personaKeptTag: personaHtml.includes('href="{{cta}}"'),
      // oxlint-disable-next-line no-script-url -- Adversarial XSS assertion.
      personaNoJs: !personaHtml.includes("javascript:"),
      sampleKeptTag: sampleHtml.includes('href="{{cta}}"'),
      sampleSafeImg: sampleHtml.includes('src="https://cdn.example/ok.png"'),
    }).toStrictEqual({
      personaEscaped: true,
      personaKeptTag: true,
      personaNoJs: true,
      sampleKeptTag: true,
      sampleSafeImg: true,
    });
  });

  it("decodes HTML entities in checkable links, forwards persona to checkableLinkUrls, and checks HTML body brand words even with custom plainText", async () => {
    const doc = createHtmlEmail({
      html: '<html lang="en"><body><p>Secret forbidden-html-word</p><a href="https://example.com/p?a=1&amp;b=2">Link</a><a href="{{dynamic_url}}">Dyn</a></body></html>',
      settings: {
        language: "en",
        plainText: "Clean custom plain text",
        preheader: "Hi",
      },
    });
    const urls = checkableLinkUrls(doc, {
      persona: {
        id: "p1",
        name: "P",
        values: { dynamic_url: "https://example.com/dyn?x=1&y=2" },
      },
    });
    const problems = await checkEmail(doc, {
      brand: { disallowedWords: ["forbidden-html-word"] },
    });

    expect(urls).toStrictEqual([
      "https://example.com/p?a=1&b=2",
      "https://example.com/dyn?x=1&y=2",
    ]);
    expect(problems.some((p) => p.code === "brand-word")).toBe(true);
  });

  it("prevents unquoted-attr XSS, > inside quoted attrs, unsafe URL attrs, and &amp; double-escaping in substituteHtmlTemplate", async () => {
    const doc = createHtmlEmail({
      html: [
        '<html lang="en"><body>',
        "<a href={{unquoted_cta}}>Go</a>",
        "<div title={{unquoted_title}}>Hi</div>",
        '<a title="Orders > $50" href="{{gt_cta}}">Deal</a>',
        '<form action="{{form_action}}"><button formaction="{{btn_action}}">Go</button></form>',
        '<svg><a xlink:href="{{svg_href}}">X</a></svg>',
        '<video poster="{{vid_poster}}"></video>',
        '<a href="https://example.com/track?utm=1&amp;id={{user_id}}">Track</a>',
        '<a href="&#106;avascript:{{js_part}}">Encoded</a>',
        "</body></html>",
      ].join(""),
      settings: { language: "en", preheader: "Test" },
    });

    const html = await renderEmail(doc, {
      persona: {
        id: "sec",
        name: "Sec",
        values: {
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          btn_action: "javascript:alert(2)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          form_action: "javascript:alert(1)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          gt_cta: "javascript:alert(3)",
          js_part: "alert(6)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          svg_href: "javascript:alert(4)",
          unquoted_cta: "https://example.com/ onmouseover=alert(1)",
          unquoted_title: "x autofocus onfocus=alert(1)",
          user_id: "42&v=2",
          vid_poster: "data:text/html,<svg onload=alert(5)>",
        },
      },
    });

    expect({
      noDoubleAmp: !html.includes("&amp;amp;"),
      // oxlint-disable-next-line no-script-url -- Adversarial XSS assertion.
      noJsUri: !html.includes("javascript:"),
      noPosterData: !html.includes("data:text/html"),
      preservedAmp: html.includes(
        'href="https://example.com/track?utm=1&amp;id=42&amp;v=2"'
      ),
      quotedCta: html.includes(
        'href="https://example.com/ onmouseover=alert(1)"'
      ),
      quotedTitle: html.includes('title="x autofocus onfocus=alert(1)"'),
      rejectedEncodedJs: html.includes('href="&#106;avascript:{{js_part}}"'),
    }).toStrictEqual({
      noDoubleAmp: true,
      noJsUri: true,
      noPosterData: true,
      preservedAmp: true,
      quotedCta: true,
      quotedTitle: true,
      rejectedEncodedJs: true,
    });
  });

  it("ignores links inside script, style, template, and noscript elements in checkableLinkUrls and checkEmail", async () => {
    const doc = createHtmlEmail({
      html: [
        '<html lang="en"><body>',
        '<script>const x = "<a href=\\"https://evil.example/a\\">x</a>";</script>',
        '<template><a href="https://evil.example/b">t</a></template>',
        '<noscript><a href="https://evil.example/c">n</a></noscript>',
        '<a href="https://allowed.example/ok">Real link</a>',
        "</body></html>",
      ].join(""),
      settings: { language: "en", preheader: "Hi" },
    });

    const urls = checkableLinkUrls(doc);
    const problems = await checkEmail(doc, {
      brand: { allowedLinkDomains: ["allowed.example"] },
    });

    expect(urls).toStrictEqual(["https://allowed.example/ok"]);
    expect(problems.some((p) => p.code === "brand-link-domain")).toBe(false);
  });

  it("blocks XSS inside MSO revealed comments, after apostrophes, and handles self-closing/spaced unquoted attrs in substituteHtmlTemplate", async () => {
    const doc = createHtmlEmail({
      html: [
        '<html lang="en"><body>',
        '<!--[if !mso]><!--><a href="{{mso_bad}}">MSO</a><!--<![endif]-->',
        "<!-- {{comment_tag}} -->",
        '<p title=don\'t>Hi</p><a href="{{after_apos}}">Apos</a>',
        '<p>Check <B\'s list</p><a href="{{after_text_apos}}">TextApos</a>',
        "<img src={{pic}}/>",
        "<a href={{ spaced_cta }}>Spaced</a>",
        "</body></html>",
      ].join(""),
      settings: { language: "en", preheader: "Test" },
    });

    const html = await renderEmail(doc, {
      persona: {
        id: "sec",
        name: "Sec",
        values: {
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          after_apos: "javascript:alert(2)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          after_text_apos: "javascript:alert(3)",
          comment_tag: "SHOULD_STAY_COMMENT",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          mso_bad: "javascript:alert(1)",
          pic: "https://cdn.example/a.png",
          spaced_cta: "https://example.com/go",
        },
      },
    });

    expect({
      commentUntouched: html.includes("<!-- {{comment_tag}} -->"),
      // oxlint-disable-next-line no-script-url -- Adversarial XSS assertion.
      noJsUri: !html.includes("javascript:"),
      selfClosingImg: html.includes('<img src="https://cdn.example/a.png"/>'),
      spacedCta: html.includes('<a href="https://example.com/go">'),
    }).toStrictEqual({
      commentUntouched: true,
      noJsUri: true,
      selfClosingImg: true,
      spacedCta: true,
    });
  });

  it("blocks HTML5 parser-differential XSS bypasses in substituteHtmlTemplate (unquoted quotes, leading =, --!>, NBSP, rawtext, hidden MSO)", async () => {
    const doc = createHtmlEmail({
      html: [
        '<html lang="en"><head>',
        "<style>/* <a title=' */</style>",
        "<title>Sale <a title=' {{title_tag}}</title>",
        "</head><body>",
        '<p title=prefix"{{attr_inject}}>Hi</p>',
        "<a =' href=\"{{eq_bad}}\">It's</a>",
        '<!-- c --!><a title="-->" href="{{bang_bad}}">Bang</a>',
        "<a title=\u00A0' href=\"{{nbsp_bad}}\">It's</a>",
        "<!--[if mso]><a title='<![endif]--><a href=\"{{mso_hidden_bad}}\">It's</a>",
        "</body></html>",
      ].join(""),
      settings: { language: "en", preheader: "Test" },
    });

    const html = await renderEmail(doc, {
      persona: {
        id: "sec2",
        name: "Sec2",
        values: {
          attr_inject: " onmouseover=alert(1) x=",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          bang_bad: "javascript:alert(2)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          eq_bad: "javascript:alert(1)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          mso_hidden_bad: "javascript:alert(4)",
          // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
          nbsp_bad: "javascript:alert(3)",
          title_tag: "Now",
        },
      },
    });

    expect({
      escapedUnquotedQuote: html.includes(
        'title="prefix&quot; onmouseover=alert(1) x="'
      ),
      // oxlint-disable-next-line no-script-url -- Adversarial XSS assertion.
      noJsUri: !html.includes("javascript:"),
      substitutedTitle: html.includes("<title>Sale <a title=' Now</title>"),
    }).toStrictEqual({
      escapedUnquotedQuote: true,
      noJsUri: true,
      substitutedTitle: true,
    });
  });

  it("does not flag Handlebars control tags or Liquid/Jinja filters as unknown-merge-tag on HtmlDocument", async () => {
    const doc = createHtmlEmail({
      html: [
        '<html lang="en"><body>',
        "<p>Hi {{#if first_name}}{{first_name}}{{else}}there{{/if}}</p>",
        '<p>{{ first_name | default: "there" }} and {{ typo_tag | default: "x" }}</p>',
        "{{#each items as |item|}}<p>{{item.name}}</p>{{/each}}",
        '<a href="{{unsubscribe_url}}">Unsubscribe</a>',
        "</body></html>",
      ].join(""),
      settings: { language: "en", preheader: "Welcome" },
    });

    const problems = await checkEmail(doc, {
      mergeTags: [
        { name: "first_name" },
        { name: "unsubscribe_url", unsubscribe: true },
      ],
    });
    const unknownTags = problems
      .filter((p) => p.code === "unknown-merge-tag")
      .map((p) => p.mergeTag);
    expect(unknownTags).toStrictEqual(["typo_tag"]);
  });
});
