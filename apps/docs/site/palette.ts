// Reads concrete hex colors from theme.css at build time so code themes,
// example artwork, and SSR templates stay aligned with the site's CSS tokens.
// Server-only: uses node:fs.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const findThemeCss = () => {
  let dir = import.meta.dirname;
  while (true) {
    for (const candidate of [
      path.join(dir, "theme.css"),
      path.join(dir, "apps", "docs", "theme.css"),
    ]) {
      if (existsSync(candidate)) {
        return readFileSync(candidate, "utf-8");
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error("Could not locate apps/docs/theme.css");
    }
    dir = parent;
  }
};

const THEME_CSS = findThemeCss();

const LIGHT_TOKENS = [
  "--blume-background",
  "--blume-border",
  "--blume-foreground",
  "--blume-muted",
  "--site-accent",
  "--site-accent-hover",
  "--site-body",
  "--site-dash",
  "--site-surface",
] as const;

const DARK_TOKENS = [
  "--blume-foreground",
  "--blume-muted-foreground",
  "--site-accent-text",
  "--site-body",
  "--site-surface",
] as const;

const stripComments = (css: string) => css.replaceAll(/\/\*[\s\S]*?\*\//gu, "");

const readBlock = (css: string, pattern: RegExp, label: string) => {
  const match = pattern.exec(css);
  const body = match?.groups?.body;
  if (!body) {
    throw new Error(`Could not locate ${label} block in theme.css`);
  }
  const tokens = new Map<string, string>();
  for (const entry of body.matchAll(
    /(?<name>--[\w-]+)\s*:\s*(?<value>#[0-9a-fA-F]{3,8})\s*;/gu
  )) {
    const { name, value } = entry.groups ?? {};
    if (name && value) {
      tokens.set(name, value.toLowerCase());
    }
  }
  return tokens;
};

const pickRequired = <Token extends string>(
  tokens: Map<string, string>,
  required: readonly Token[],
  label: string
) => {
  const result = {} as Record<Token, string>;
  for (const name of required) {
    const value = tokens.get(name);
    if (!value) {
      throw new Error(
        `Missing concrete hex value for ${name} in ${label} block of theme.css`
      );
    }
    result[name] = value;
  }
  return result;
};

const cleanCss = stripComments(THEME_CSS);

export const sitePalette = {
  dark: pickRequired(
    readBlock(
      cleanCss,
      /:root\[data-theme="dark"\]\s*\{(?<body>[^}]*)\}/u,
      "dark"
    ),
    DARK_TOKENS,
    "dark"
  ),
  light: pickRequired(
    readBlock(cleanCss, /:root\s*\{(?<body>[^}]*)\}/u, "light"),
    LIGHT_TOKENS,
    "light"
  ),
};
