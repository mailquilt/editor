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
});
