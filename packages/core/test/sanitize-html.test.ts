import { describe, expect, it } from "vitest";

import { sanitizeEmailHtml } from "../src/index.js";

describe(sanitizeEmailHtml, () => {
  describe("strips dangerous elements and their contents", () => {
    it.each([
      [
        "script tag",
        '<p>Hi</p><script>alert("xss")</script><p>Bye</p>',
        "<p>Hi</p><p>Bye</p>",
      ],
      [
        "uppercase script",
        "<SCRIPT SRC=https://evil.test/x.js>evil()</SCRIPT><p>Ok</p>",
        "<p>Ok</p>",
      ],
      [
        "style tag",
        "<style>body { display: none; }</style><p>Keep</p>",
        "<p>Keep</p>",
      ],
      [
        "iframe",
        '<iframe src="https://evil.test">fallback</iframe><p>Safe</p>',
        "<p>Safe</p>",
      ],
      [
        "object and embed",
        '<object data="x.swf"><param name="a" value="b"></object><embed src="x.swf"><p>Safe</p>',
        "<p>Safe</p>",
      ],
      [
        "applet",
        "<applet code=Evil.class>nope</applet><p>Safe</p>",
        "<p>Safe</p>",
      ],
      [
        "form and controls",
        '<form action="https://evil.test"><input type="password"><button>Send</button><select><option>1</option></select><textarea>secret</textarea></form><p>Safe</p>',
        "<p>Safe</p>",
      ],
      [
        "nested form",
        "<form><form><input></form>still inside</form><p>Safe</p>",
        "<p>Safe</p>",
      ],
      [
        "meta, base, link, title",
        '<title>Phish</title><base href="https://evil.test/"><meta http-equiv="refresh" content="0;url=https://evil.test"><link rel="stylesheet" href="https://evil.test/x.css"><p>Safe</p>',
        "<p>Safe</p>",
      ],
      [
        "svg with nested svg and onload",
        '<svg onload="alert(1)"><svg><script>alert(2)</script></svg></svg><p>Safe</p>',
        "<p>Safe</p>",
      ],
      [
        "mathml",
        "<math><mtext><script>alert(1)</script></mtext></math><p>Safe</p>",
        "<p>Safe</p>",
      ],
      [
        "template",
        "<template><img src=x onerror=alert(1)></template><p>Safe</p>",
        "<p>Safe</p>",
      ],
      [
        "noscript",
        '<noscript><img src="https://evil.test/track.gif"></noscript><p>Safe</p>',
        "<p>Safe</p>",
      ],
    ])("removes %s", (_name, input, expected) => {
      expect(sanitizeEmailHtml(input)).toBe(expected);
    });

    it("neutralizes split/nested script bypasses and broken tags", () => {
      const split = sanitizeEmailHtml(
        "<scr<script>ipt>alert(1)</scr</script>ipt>"
      );
      expect(split).not.toMatch(/<script/iu);

      const doubleLt = sanitizeEmailHtml("<<script>alert(1)//<</script>");
      expect(doubleLt).not.toMatch(/<script/iu);

      const unclosed = sanitizeEmailHtml(
        "<img src=https://example.com/a.png onerror=alert(1)"
      );
      expect(unclosed).not.toContain("onerror");
      expect(unclosed).not.toContain("<img");
    });
  });

  describe("strips event handlers and unsafe attributes", () => {
    it("removes all on* handlers regardless of case, spacing, or null bytes", () => {
      const out = sanitizeEmailHtml(
        '<div onClick="alert(1)" ONMOUSEOVER="alert(2)" on\0error="alert(3)" style="color: #111111">Hello</div>'
      );
      expect(out).toBe('<div style="color: #111111">Hello</div>');
    });

    it("removes srcdoc, formaction, xlink:href, and xmlns", () => {
      const out = sanitizeEmailHtml(
        '<a href="https://example.com" srcdoc="<script>" formaction="https://evil.test" xlink:href="javascript:alert(1)" xmlns="http://www.w3.org/1999/xhtml">Link</a>'
      );
      expect(out).toBe('<a href="https://example.com">Link</a>');
    });
  });

  describe("validates URL attributes against scheme allowlists", () => {
    it.each([
      // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
      ["javascript:", '<a href="javascript:alert(1)">Click</a>'],
      ["mixed-case javascript:", '<a href="JaVaScRiPt:alert(1)">Click</a>'],
      [
        "whitespace and tab in javascript:",
        '<a href="  java\tscript:alert(1)">Click</a>',
      ],
      [
        "decimal entity javascript:",
        '<a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)">Click</a>',
      ],
      [
        "decimal entity without semicolons",
        '<a href="&#106&#97&#118&#97&#115&#99&#114&#105&#112&#116&#58alert(1)">Click</a>',
      ],
      [
        "hex entity javascript:",
        '<a href="&#x6A;&#x61;vascript:alert(1)">Click</a>',
      ],
      [
        "entity-encoded tab in scheme",
        '<a href="java&#x09;script:alert(1)">Click</a>',
      ],
      ["named entity colon", '<a href="javascript&colon;alert(1)">Click</a>'],
      ["vbscript:", '<a href="vbscript:msgbox(1)">Click</a>'],
      [
        "data: URI",
        '<a href="data:text/html,<script>alert(1)</script>">Click</a>',
      ],
      [
        "merge tag prefix smuggling javascript:",
        '<a href="{{x}}javascript:alert(1)">Click</a>',
      ],
    ])("strips unsafe href (%s)", (_name, input) => {
      expect(sanitizeEmailHtml(input)).toBe("<a>Click</a>");
    });

    it("strips unsafe img src schemes including data:, javascript:, mailto:, and tel:", () => {
      expect(
        sanitizeEmailHtml(
          '<img src="data:image/svg+xml,<svg onload=alert(1)>" alt="x">'
        )
      ).toBe('<img alt="x">');
      expect(sanitizeEmailHtml('<img src="javascript:alert(1)" alt="x">')).toBe(
        '<img alt="x">'
      );
      expect(sanitizeEmailHtml('<img src="mailto:a@b.com" alt="x">')).toBe(
        '<img alt="x">'
      );
      expect(sanitizeEmailHtml('<img src="tel:+15551234567" alt="x">')).toBe(
        '<img alt="x">'
      );
    });

    it("keeps safe link schemes and Merge Tags, and adds rel=noopener noreferrer for target=_blank", () => {
      expect(
        sanitizeEmailHtml(
          '<a href="https://example.com" target="_blank">Web</a>' +
            '<a href="http://example.com" target="_self">Http</a>' +
            '<a href="mailto:hi@example.com">Mail</a>' +
            '<a href="tel:+15551234567">Phone</a>' +
            '<a href="{{cta_url}}" target="_blank" rel="nofollow">Merge</a>'
        )
      ).toBe(
        '<a href="https://example.com" target="_blank" rel="noopener noreferrer">Web</a>' +
          '<a href="http://example.com" target="_self">Http</a>' +
          '<a href="mailto:hi@example.com">Mail</a>' +
          '<a href="tel:+15551234567">Phone</a>' +
          '<a href="{{cta_url}}" target="_blank" rel="nofollow noopener noreferrer">Merge</a>'
      );
    });

    it("strips disallowed targets", () => {
      expect(
        sanitizeEmailHtml('<a href="https://example.com" target="_top">Top</a>')
      ).toBe('<a href="https://example.com">Top</a>');
    });
  });

  describe("sanitizes inline CSS styles", () => {
    it("strips dangerous CSS constructs, obfuscation, comments, and layout-breaking properties", () => {
      const out = sanitizeEmailHtml(
        '<div style="' +
          "color: #111111; " +
          "width: expression(alert(1)); " +
          "background-image: url(javascript:alert(1)); " +
          "background: url('data:image/svg+xml,<svg/>'); " +
          "background-image: url(\\6a avascript:alert(1)); " +
          "background-image: /*comment*/url(java/*x*/script:alert(1)); " +
          "behavior: url(xss.htc); " +
          "-moz-binding: url(xss.xml#x); " +
          "position: fixed; " +
          "position: absolute; " +
          "position: sticky; " +
          "z-index: 99999; " +
          "display: fixed; " +
          'padding: 12px 16px; mso-line-height-rule: exactly">Text</div>'
      );
      expect(out).toBe(
        '<div style="color: #111111; padding: 12px 16px; mso-line-height-rule: exactly">Text</div>'
      );
    });

    it("keeps safe background-image URLs and Merge Tags", () => {
      expect(
        sanitizeEmailHtml(
          '<td style="background-image: url(https://cdn.example/bg.png); background-size: cover; background-position: center; background-repeat: no-repeat">Hi</td>'
        )
      ).toBe(
        `<td style="background-image: url('https://cdn.example/bg.png'); background-size: cover; background-position: center; background-repeat: no-repeat">Hi</td>`
      );

      expect(
        sanitizeEmailHtml(
          '<td style="background-image: url({{hero_bg}}); color: #ffffff">Hi</td>'
        )
      ).toBe(
        `<td style="background-image: url('{{hero_bg}}'); color: #ffffff">Hi</td>`
      );
    });
  });

  describe("handles HTML comments and Outlook MSO conditionals", () => {
    it("strips regular HTML comments", () => {
      expect(sanitizeEmailHtml("<p>A</p><!-- secret comment --><p>B</p>")).toBe(
        "<p>A</p><p>B</p>"
      );
    });

    it("preserves valid Outlook MSO conditionals while sanitizing their inner HTML", () => {
      const input =
        '<!--[if mso]><table role="presentation" cellpadding="0" cellspacing="0"><tr><td onclick="alert(1)"><script>evil()</script><p>Outlook</p></td></tr></table><![endif]-->' +
        '<!--[if !mso]><!--><div style="display: block; position: fixed"><a href="javascript:alert(1)">Bad</a><a href="https://example.com">Good</a></div><!--<![endif]-->';
      expect(sanitizeEmailHtml(input)).toBe(
        '<!--[if mso]><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><p>Outlook</p></td></tr></table><![endif]-->' +
          '<!--[if !mso]><!--><div style="display: block"><a>Bad</a><a href="https://example.com">Good</a></div><!--<![endif]-->'
      );
    });

    it("defeats MSO conditional comment breakout payloads", () => {
      const breakout = sanitizeEmailHtml(
        "<!--[if mso]>--><script>alert(1)</script><!--<![endif]-->"
      );
      expect(breakout).not.toContain("<script");
      expect(breakout).not.toContain("alert(1)");

      const bangBreakout = sanitizeEmailHtml(
        "<!--[if mso]>--!><img src=x onerror=alert(1)><![endif]-->"
      );
      expect(bangBreakout).not.toContain("onerror");
      expect(bangBreakout).not.toContain("alert(1)");
    });

    it("strips MSO conditionals when allowMsoConditionals is false", () => {
      expect(
        sanitizeEmailHtml("<!--[if mso]><p>MSO</p><![endif]--><p>All</p>", {
          allowMsoConditionals: false,
        })
      ).toBe("<p>All</p>");
    });
  });

  describe("preserves real email HTML", () => {
    it("keeps email tables, inline styles, entities, and Merge Tags intact", () => {
      const emailSnippet =
        '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center" bgcolor="#ffffff" style="border-collapse: collapse; max-width: 600px">' +
        "<tbody><tr>" +
        '<td valign="top" style="padding: 24px; font-family: Arial, sans-serif; font-size: 16px; line-height: 24px; color: #111827">' +
        '<h2 style="margin: 0 0 12px 0; font-weight: 700">Hello {{first_name}} &amp; team</h2>' +
        '<p style="margin: 0 0 16px 0">See our <strong>spring</strong> &mdash; <em>release</em>.</p>' +
        '<img src="https://cdn.example/banner.png" alt="{{company}} banner" width="552" style="display: block; max-width: 100%">' +
        "</td></tr></tbody></table>";

      expect(sanitizeEmailHtml(emailSnippet)).toBe(emailSnippet);
    });
  });

  describe("hardened edge cases", () => {
    it("does not resolve Object.prototype keys as named HTML entities", () => {
      const out = sanitizeEmailHtml(
        '<a href="https://example.com/?a=&constructor;&toString;&__proto__;">Link</a>'
      );
      expect(out).toBe(
        '<a href="https://example.com/?a=&amp;constructor;&amp;toString;&amp;__proto__;">Link</a>'
      );
    });

    it("drops CSS declarations using escaped newlines or unbalanced quotes to smuggle properties", () => {
      const escapedNewlineWithClose = sanitizeEmailHtml(
        `<div style="font-family: 'a\\a ; position: fixed'; color: #111111">Hi</div>`
      );
      expect(escapedNewlineWithClose).toBe("<div>Hi</div>");

      const escapedNewline = sanitizeEmailHtml(
        `<div style="font-family: 'a\\a ; position: fixed; color: #111111">Hi</div>`
      );
      expect(escapedNewline).toBe('<div style="color: #111111">Hi</div>');

      const unclosedQuote = sanitizeEmailHtml(
        `<div style="font-family: 'Arial; position: fixed">Hi</div>`
      );
      expect(unclosedQuote).toBe("<div>Hi</div>");
    });

    it("drops raw content inside self-closing raw-text tags like <style/>", () => {
      expect(
        sanitizeEmailHtml("<style/>body { display: none; }</style><p>Keep</p>")
      ).toBe("<p>Keep</p>");
    });

    it("rejects CSS url() values containing parentheses or disallowed schemes", () => {
      const payloads = [
        `<div style="background-image: url('/api/delete-account?x=()')">Hi</div>`,
        `<div style="background-image: url('file:///etc/passwd()')">Hi</div>`,
        `<div style="background-image: url('//evil.test/pixel()')">Hi</div>`,
        `<div style="background: url('https://cdn.example/ok.png'), url('/csrf?x=()')">Hi</div>`,
      ];
      for (const payload of payloads) {
        expect(sanitizeEmailHtml(payload)).toBe("<div>Hi</div>");
      }
    });

    it("handles thousands of comments and unclosed MSO conditionals in linear time", () => {
      const manyComments = `${"<!-- c -->".repeat(5000)}<p>Ok</p>`;
      const unclosedMso = `${"<!--[if mso]><!-->".repeat(2000)}<p>Ok</p>`;
      const start = performance.now();
      expect(sanitizeEmailHtml(manyComments)).toBe("<p>Ok</p>");
      expect(sanitizeEmailHtml(unclosedMso)).toBe("<p>Ok</p>");
      expect(performance.now() - start).toBeLessThan(1000);
    });
  });
});
