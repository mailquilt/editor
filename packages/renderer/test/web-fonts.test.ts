import { load } from "cheerio";
import { describe, expect, it } from "vitest";

import { renderEmail } from "../src/index.js";
import { emailWith, readable } from "./email-with.js";

const text = (words: string) => ({
  content: {
    content: [{ content: [{ text: words, type: "text" }], type: "paragraph" }],
    type: "doc",
  },
});

const FRAUNCES = {
  name: "Fraunces",
  url: "https://fonts.googleapis.com/css2?family=Fraunces:wght@400;700&display=swap",
};
const INTER = {
  name: "Inter",
  url: "https://fonts.googleapis.com/css2?family=Inter&display=swap",
};

const withFonts = (...blocks: Parameters<typeof emailWith>) => {
  const email = emailWith(...blocks);
  email.version = 4;
  email.settings.fontFamily = "'Inter', Arial, Helvetica, sans-serif";
  email.settings.style = {
    headingFontFamily: "'Fraunces', Georgia, 'Times New Roman', serif",
  };
  email.settings.fonts = [FRAUNCES, INTER];
  return email;
};

describe("an email with web fonts", () => {
  it("matches the saved HTML, loading each font it uses, named with its fallbacks", async () => {
    const email = withFonts(
      { props: { ...text("The spring roast"), level: 1 }, type: "heading" },
      { props: text("Our first harvest of the year."), type: "text" },
      { props: { label: "Shop the roast" }, type: "button" }
    );

    await expect(
      renderEmail(email).then(readable)
    ).resolves.toMatchFileSnapshot("expected/web-fonts.html");
  });

  // An email saved by hand can hold a font nothing names, and the heading
  // font names one even when there's no Heading.
  it("doesn't load a font that nothing in it is drawn in", async () => {
    const email = withFonts({ props: text("Hello"), type: "text" });
    email.settings.fontFamily = "'inter', Arial, Helvetica, sans-serif";
    email.settings.fonts = [
      FRAUNCES,
      INTER,
      { name: "Brand Sans", url: "https://cdn.example.com/brand.css" },
    ];

    const html = await renderEmail(email);

    expect(html).toContain(INTER.url);
    expect(html).not.toContain(FRAUNCES.url);
    expect(html).not.toContain("brand.css");
  });

  it("matches web font names case-insensitively across body and heading fonts", async () => {
    const email = withFonts(
      { props: { ...text("Heading"), level: 1 }, type: "heading" },
      { props: text("Body"), type: "text" }
    );
    email.settings.fontFamily = "'inter', Arial, sans-serif";
    email.settings.style = {
      headingFontFamily: "'FRAUNCES', Georgia, serif",
    };

    const html = await renderEmail(email);

    expect(html).toContain(INTER.url);
    expect(html).toContain(FRAUNCES.url);
  });

  // MJML would find Inter in a font-family naming Inter Tight.
  it("doesn't load a heading font in an email with no Heading, though its name is part of the body font's", async () => {
    const email = withFonts({ props: text("Hello"), type: "text" });
    const tight = {
      name: "Inter Tight",
      url: "https://fonts.googleapis.com/css2?family=Inter+Tight",
    };
    email.settings.fontFamily = "'Inter Tight', Arial, sans-serif";
    email.settings.style = { headingFontFamily: "'Inter', Arial, sans-serif" };
    email.settings.fonts = [INTER, tight];

    const html = await renderEmail(email);

    expect(html).toContain(tight.url);
    expect(html).not.toContain(INTER.url);
  });

  it("loads a shared web font stylesheet once and escapes & in its link href", async () => {
    const sharedUrl =
      "https://fonts.example.com/css?family=Inter&copy=1&family=Fraunces";
    const email = withFonts(
      { props: { ...text("Heading"), level: 1 }, type: "heading" },
      { props: text("Body"), type: "text" }
    );
    email.settings.fonts = [
      { name: "Fraunces", url: sharedUrl },
      { name: "Inter", url: sharedUrl },
    ];

    const html = await renderEmail(email);
    const links = load(html)('link[rel="stylesheet"]');

    expect(links).toHaveLength(1);
    expect(links.attr("href")).toBe(sharedUrl);
    expect(html).toContain(
      '<link href="https://fonts.example.com/css?family=Inter&amp;copy=1&amp;family=Fraunces" rel="stylesheet" type="text/css">'
    );
    expect(html.match(/@import url\([^)]+\);/gu)).toStrictEqual([
      `@import url(${sharedUrl});`,
    ]);
  });

  it("emits no empty MSO conditional comment or style block when settings.fonts has no drawn matches", async () => {
    const base = emailWith({ props: text("Hello"), type: "text" });
    base.version = 4;
    base.settings.fontFamily = "Arial, Helvetica, sans-serif";

    const withUnmatched = structuredClone(base);
    withUnmatched.settings.fonts = [FRAUNCES, INTER];

    const [htmlWithoutFonts, htmlWithUnmatched] = await Promise.all([
      renderEmail(base),
      renderEmail(withUnmatched),
    ]);

    expect(htmlWithUnmatched).toBe(htmlWithoutFonts);
    expect(htmlWithUnmatched).not.toContain('rel="stylesheet"');
    expect(htmlWithUnmatched).not.toContain("@import");
    expect(htmlWithUnmatched.match(/<!--\[if !mso\]><!-->/gu)).toHaveLength(1);
  });
});
