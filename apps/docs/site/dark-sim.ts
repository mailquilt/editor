// Preview-only inbox dark-mode simulator for browser tools, mirroring
// packages/editor/src/check-dark-sim.ts without mutating source email HTML.
import { parseColor, relativeLuminance } from "@mailquilt/core";

export type DarkSimMode = "darken" | "invert" | "light";

export const DARK_SIM_LEGENDS: Record<DarkSimMode, string> = {
  darken: "Darken — Outlook.com, Gmail Android, Yahoo (partial dark mode)",
  invert: "Invert — Classic Outlook for Windows, Gmail iOS (full inversion)",
  light: "Light — Apple Mail, iOS Mail, Gmail web",
};

const FULL_INVERT_STYLE = `<style data-mq-dark-sim="invert">html{background:#111214!important;filter:invert(1) hue-rotate(180deg)!important;color-scheme:dark!important}img,picture,video,svg{filter:invert(1) hue-rotate(180deg)!important}</style>`;

const DARKEN_BASE_STYLE = `<style data-mq-dark-sim="darken">html,body{background-color:#16181c!important;color:#e8eaef!important;color-scheme:dark!important}a:not([style*="color"]){color:#8ca4ff}</style>`;

const clampByte = (value: number) =>
  Math.max(0, Math.min(255, Math.round(value)));

const rgbHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((c) => clampByte(c).toString(16).padStart(2, "0")).join("")}`;

const transformColorForDarken = (
  raw: string,
  role: "background" | "border" | "text"
): string => {
  const parsed = parseColor(raw.trim());
  if (!parsed) {
    return raw;
  }
  const [r, g, b, alpha] = parsed;
  const lum = relativeLuminance(r, g, b);

  if (role === "background") {
    if (lum <= 0.45) {
      return raw;
    }
    const factor = 0.04 + (1 - lum) * 0.05;
    const nr = 18 + r * 255 * factor;
    const ng = 20 + g * 255 * factor;
    const nb = 25 + b * 255 * factor;
    return alpha < 1
      ? `rgba(${clampByte(nr)}, ${clampByte(ng)}, ${clampByte(nb)}, ${alpha})`
      : rgbHex(nr, ng, nb);
  }

  if (role === "border") {
    if (lum <= 0.5) {
      return raw;
    }
    return "rgba(255, 255, 255, 0.14)";
  }

  if (lum >= 0.35) {
    return raw;
  }
  const lift = 0.88 - lum * 0.25;
  const nr = 255 * lift - (1 - r) * 18;
  const ng = 255 * lift - (1 - g) * 16;
  const nb = 255 * lift - (1 - b) * 10;
  return alpha < 1
    ? `rgba(${clampByte(nr)}, ${clampByte(ng)}, ${clampByte(nb)}, ${alpha})`
    : rgbHex(nr, ng, nb);
};

const COLOR_TOKEN =
  /#(?:[0-9a-f]{3}|[0-9a-f]{6})\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\)/giu;

const URL_OR_COLOR_TOKEN = new RegExp(
  String.raw`url\(\s*(?:'[^']*'|"[^"]*"|[^)]*)\s*\)|${COLOR_TOKEN.source}`,
  "giu"
);

const transformStyleDeclaration = (declaration: string): string => {
  const colon = declaration.indexOf(":");
  if (colon === -1) {
    return declaration;
  }
  const prop = declaration.slice(0, colon).trim().toLowerCase();
  const value = declaration.slice(colon + 1);
  if (prop === "background-color" || prop === "background") {
    return `${declaration.slice(0, colon + 1)}${value.replaceAll(
      URL_OR_COLOR_TOKEN,
      (token) =>
        /^url\(/iu.test(token)
          ? token
          : transformColorForDarken(token, "background")
    )}`;
  }
  if (prop === "color") {
    return `${declaration.slice(0, colon + 1)}${value.replaceAll(
      COLOR_TOKEN,
      (token) => transformColorForDarken(token, "text")
    )}`;
  }
  if (prop.startsWith("border")) {
    return `${declaration.slice(0, colon + 1)}${value.replaceAll(
      COLOR_TOKEN,
      (token) => transformColorForDarken(token, "border")
    )}`;
  }
  return declaration;
};

const transformInlineStyle = (styleValue: string): string =>
  styleValue.split(";").map(transformStyleDeclaration).join(";");

const injectHeadStyle = (emailHtml: string, styleTag: string): string => {
  const headClose = emailHtml.search(/<\/head>/iu);
  if (headClose !== -1) {
    return `${emailHtml.slice(0, headClose)}${styleTag}${emailHtml.slice(headClose)}`;
  }
  return `${styleTag}${emailHtml}`;
};

const PREVIEW_UNSAFE_HEAD_TAGS =
  /<meta\b[^>]*\b(?:http-equiv\s*=\s*(?:"refresh"|'refresh'|refresh\b)|name\s*=\s*(?:"referrer"|'referrer'|referrer\b))[^>]*>|<base\b[^>]*>/giu;

const NO_REFERRER_META = '<meta name="referrer" content="no-referrer">';

/**
 * Produces a preview-only copy of email HTML with simulated dark-mode styling
 * for sandboxed `srcdoc` iframes. Never mutates source HTML.
 */
export const simulateDarkModeHtml = (
  emailHtml: string,
  mode: DarkSimMode
): string => {
  if (mode === "light") {
    return emailHtml;
  }
  if (mode === "invert") {
    return injectHeadStyle(emailHtml, FULL_INVERT_STYLE);
  }
  const rewritten = emailHtml
    .replaceAll(
      /\bstyle="(?<value>[^"]*)"/giu,
      (_match, value: string) => `style="${transformInlineStyle(value)}"`
    )
    .replaceAll(
      /\bbgcolor="(?<value>[^"]*)"/giu,
      (_match, value: string) =>
        `bgcolor="${transformColorForDarken(value, "background")}"`
    );
  return injectHeadStyle(rewritten, DARKEN_BASE_STYLE);
};

/**
 * Hardens preview-only HTML for sandboxed `srcdoc` iframes by stripping
 * `<meta http-equiv="refresh">`, author `<meta name="referrer">`, and `<base>`,
 * applying dark-mode simulation, and injecting `<meta name="referrer" content="no-referrer">`
 * right before `</head>` (or at the start if no `</head>` exists).
 */
export const buildPreviewSrcdoc = (
  emailHtml: string,
  mode: DarkSimMode
): string => {
  const hardened = emailHtml.replaceAll(PREVIEW_UNSAFE_HEAD_TAGS, "");
  const simulated = simulateDarkModeHtml(hardened, mode);
  return injectHeadStyle(simulated, NO_REFERRER_META);
};
