import { richTextToPlainText } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { htmlToHeadingText, htmlToRichText } from "../src/index.js";

describe("htmlToRichText and htmlToHeadingText", () => {
  it("converts rich HTML with formatting, links, lists, and merge tags into validated Format v7 rich text", () => {
    const doc = htmlToRichText(
      '<p>Hello <strong>{{first_name}}</strong>, visit <a href="https://example.com">our site</a>.</p><ul><li>One</li><li>Two</li></ul>'
    );
    expect(doc.type).toBe("doc");
    expect(doc.content).toHaveLength(2);
    expect(doc.content[1]?.type).toBe("bulletList");
    expect(richTextToPlainText(doc)).toContain("Hello {{first_name}}");
    expect(richTextToPlainText(doc)).toContain("One\nTwo");
  });

  it("flattens lists into paragraphs for htmlToHeadingText", () => {
    const heading = htmlToHeadingText("<h1>Big <em>Launch</em></h1>");
    expect(heading.type).toBe("doc");
    expect(heading.content[0]?.type).toBe("paragraph");
    expect(richTextToPlainText(heading)).toBe("Big Launch");
  });
});
