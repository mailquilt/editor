import { parseColor, relativeLuminance } from "@mailquilt/core/internal";

/**
 * Simulated inbox dark-mode behavior in Check Mode, matching the three real
 * client groups documented in `apps/docs/docs/email-clients.mdx`:
 * - `"light"`: Apple Mail, iOS Mail, Gmail web, AOL (email as designed)
 * - `"darken"`: Outlook.com, New Outlook, Outlook Mac, Gmail Android, Yahoo
 *   (light surfaces darkened, dark text lightened; dark surfaces kept dark)
 * - `"invert"`: Classic Outlook for Windows, Gmail iOS (every color inverted)
 */
export type DarkSimMode = "darken" | "invert" | "light";

const FULL_INVERT_STYLE = `<style data-mq-dark-sim="invert">html{background:#111214!important;filter:invert(1) hue-rotate(180deg)!important;color-scheme:dark!important}img,picture,video,svg{filter:invert(1) hue-rotate(180deg)!important}</style>`;

const DARKEN_BASE_STYLE = `<style data-mq-dark-sim="darken">html,body{background-color:#16181c!important;color:#e8eaef!important;color-scheme:dark!important}a:not([style*="color"]){color:#8ca4ff}</style>`;

const clampByte = (value: number) =>
  Math.max(0, Math.min(255, Math.round(value)));

const rgbHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((c) => clampByte(c).toString(16).padStart(2, "0")).join("")}`;

/**
 * Transforms a CSS color for `"darken"` simulation:
 * - Light backgrounds (`lum > 0.45`) are mapped to deep neutral dark surfaces.
 * - Dark text (`lum < 0.35`) is lifted to crisp off-white/light grey ink.
 * - Already-dark surfaces and rich mid-tone brand colors are preserved.
 */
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
    // Map light backgrounds (0.45..1.0) into deep neutral dark inbox surfaces
    // (#1a1c21..#1e2026) matching Outlook.com / Gmail Android, keeping a subtle tint.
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

  // Text role: lift dark text to light ink while keeping light text on dark headers intact.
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

/** Matches CSS `url(...)` calls (quoted or unquoted) or color tokens so `#hex` fragments inside URLs stay untouched. */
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

let cachedInput: string | undefined;
let cachedMode: DarkSimMode | undefined;
let cachedOutput: string | undefined;

/**
 * Produces a preview-only copy of rendered email HTML with simulated dark-mode
 * styling for Check Mode's sandboxed `srcdoc` iframes. Never mutates exported HTML.
 */
export const simulateDarkModeHtml = (
  emailHtml: string,
  mode: DarkSimMode
): string => {
  if (mode === "light") {
    return emailHtml;
  }
  if (emailHtml === cachedInput && mode === cachedMode && cachedOutput) {
    return cachedOutput;
  }
  let output: string;
  if (mode === "invert") {
    output = injectHeadStyle(emailHtml, FULL_INVERT_STYLE);
  } else {
    // Darken mode: rewrite light backgrounds & dark text in inline styles and bgcolor attributes.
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
    output = injectHeadStyle(rewritten, DARKEN_BASE_STYLE);
  }
  cachedInput = emailHtml;
  cachedMode = mode;
  cachedOutput = output;
  return output;
};
