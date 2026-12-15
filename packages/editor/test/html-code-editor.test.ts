import { describe, expect, it } from "vitest";

import {
  computeAutoClose,
  highlightEmailHtmlLines,
} from "../src/html-code-editor.js";

describe(highlightEmailHtmlLines, () => {
  it("highlights HTML tags, attributes, strings, comments, doctype, and merge tags", () => {
    const lines = highlightEmailHtmlLines(
      `<!doctype html>\n<!-- greet -->\n<a href="{{cta_url}}" class="btn">Hi *|FNAME|*</a>`
    );

    expect({
      count: lines.length,
      hasAttr: lines[2]?.includes('<span class="mq-hl-a">href</span>'),
      hasHbs: lines[2]?.includes('<span class="mq-hl-m">{{cta_url}}</span>'),
      hasMc: lines[2]?.includes('<span class="mq-hl-m">*|FNAME|*</span>'),
      hasStr: lines[2]?.includes('<span class="mq-hl-s">"btn"</span>'),
      hasTag: lines[2]?.includes('<span class="mq-hl-t">a</span>'),
      line0: lines[0],
      line1: lines[1],
    }).toStrictEqual({
      count: 3,
      hasAttr: true,
      hasHbs: true,
      hasMc: true,
      hasStr: true,
      hasTag: true,
      line0: '<span class="mq-hl-c">&lt;!doctype html&gt;</span>',
      line1: '<span class="mq-hl-c">&lt;!-- greet --&gt;</span>',
    });
  });

  it("highlights embedded <style> CSS and splits multi-line comments cleanly across lines", () => {
    const lines = highlightEmailHtmlLines(
      `<style>\n/* card\n   style */\n.btn { color: #ffffff; padding: 12px; }\n</style>`
    );

    expect({
      closeStyle: lines[4]?.includes('<span class="mq-hl-t">style</span>'),
      count: lines.length,
      hasHex: lines[3]?.includes('<span class="mq-hl-s">#ffffff</span>'),
      hasProp: lines[3]?.includes('<span class="mq-hl-a">color</span>'),
      hasPx: lines[3]?.includes('<span class="mq-hl-s">12px</span>'),
      hasSel: lines[3]?.includes('<span class="mq-hl-t">.btn</span>'),
      line1: lines[1],
      line2: lines[2],
    }).toStrictEqual({
      closeStyle: true,
      count: 5,
      hasHex: true,
      hasProp: true,
      hasPx: true,
      hasSel: true,
      line1: '<span class="mq-hl-c">/* card</span>',
      line2: '<span class="mq-hl-c">   style */</span>',
    });
  });

  it("escapes raw HTML entities so highlighted markup is safe", () => {
    const [line] = highlightEmailHtmlLines(`<p>1 < 2 & 3 > 0</p>`);
    expect(line).toContain("1 &lt; 2 &amp; 3 &gt; 0");
  });
});

describe(computeAutoClose, () => {
  it("auto-closes non-void opening tags on '>'", () => {
    const src = `<div class="hero"`;
    expect(computeAutoClose(src, src.length, ">")).toStrictEqual({
      cursorOffset: 1,
      insert: "></div>",
      replaceTo: src.length,
    });
  });

  it("skips void tags, self-closing tags, closing tags, and HTML comments on '>'", () => {
    const skipped = [
      computeAutoClose("<br", 3, ">"),
      computeAutoClose("<img src='a'", 12, ">"),
      computeAutoClose("<div/", 5, ">"),
      computeAutoClose("<!--step2--", 11, ">"),
      computeAutoClose("<!doctype html", 14, ">"),
      computeAutoClose("</div", 5, ">"),
      computeAutoClose('<a title="1 ', 12, ">"),
      computeAutoClose("<a title='1 ", 12, ">"),
    ];
    expect(skipped).toStrictEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("completes the nearest unclosed tag when typing '/' after '<'", () => {
    const src = "<div><p>hello<";
    const nested = "<div><img src='x'><p>ok</p><";
    expect([
      computeAutoClose(src, src.length, "/"),
      computeAutoClose(nested, nested.length, "/"),
    ]).toStrictEqual([
      { cursorOffset: 3, insert: "/p>", replaceTo: src.length },
      { cursorOffset: 5, insert: "/div>", replaceTo: nested.length },
    ]);
  });
});
