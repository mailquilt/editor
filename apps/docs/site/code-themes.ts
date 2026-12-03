// The colors of code on the site: ink and greys, with the logo's orange for
// values, which are the strings and numbers. Shiki reads these as VS Code themes.

import { sitePalette } from "./palette";

interface Palette {
  background: string;
  comment: string;
  keyword: string;
  property: string;
  strong: string;
  text: string;
  value: string;
}

const codeTheme = (
  name: string,
  type: "dark" | "light",
  { background, comment, keyword, property, strong, text, value }: Palette
) => ({
  colors: { "editor.background": background, "editor.foreground": text },
  name,
  tokenColors: [
    { settings: { background, foreground: text } },
    {
      scope: ["comment", "punctuation.definition.comment", "string.comment"],
      settings: { foreground: comment },
    },
    {
      scope: [
        "string",
        "punctuation.definition.string",
        "constant.numeric",
        "constant.language",
        "constant.character",
        "constant.other.color",
        "constant.other.symbol",
        "support.constant",
        "keyword.other.unit",
        "markup.inline.raw",
      ],
      settings: { foreground: value },
    },
    {
      scope: [
        "keyword",
        "storage",
        "storage.type",
        "storage.modifier",
        "punctuation.definition.keyword",
      ],
      settings: { foreground: keyword },
    },
    {
      scope: [
        "entity.name.tag",
        "entity.name.function",
        "entity.name.type",
        "entity.name.class",
        "support.function",
        "support.class",
        "support.type",
        "meta.selector",
      ],
      settings: { foreground: strong },
    },
    {
      scope: [
        "entity.other.attribute-name",
        "support.type.property-name",
        "meta.object-literal.key",
        "meta.property-name",
        "variable.css",
      ],
      settings: { foreground: property },
    },
    {
      scope: ["punctuation", "meta.brace", "keyword.operator"],
      settings: { foreground: comment },
    },
    {
      scope: ["variable", "variable.other", "variable.parameter"],
      settings: { foreground: text },
    },
  ],
  type,
});

export const codeLight = codeTheme("mailquilt-light", "light", {
  background: sitePalette.light["--site-surface"],
  comment: "#6b6b75",
  keyword: "#71717a",
  property: "#52525b",
  strong: sitePalette.light["--blume-foreground"],
  text: "#27272a",
  value: sitePalette.light["--site-accent"],
});

export const codeDark = codeTheme("mailquilt-dark", "dark", {
  background: sitePalette.dark["--site-surface"],
  // 4.6:1 on the background, as the WCAG AA minimum for text is 4.5:1.
  comment: "#7e7e89",
  keyword: sitePalette.dark["--blume-muted-foreground"],
  property: sitePalette.dark["--site-body"],
  strong: sitePalette.dark["--blume-foreground"],
  text: "#e4e4e7",
  value: sitePalette.dark["--site-accent-text"],
});
