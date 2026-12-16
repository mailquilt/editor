import { sanitizeEmailHtml } from "@mailquilt/core";
import type { Block, BlocksDocument } from "@mailquilt/core";
import {
  blockStyles,
  contrastRatio,
  isHiddenOn,
  isSolidColor,
  onPhone,
  parseColor as parseCoreColor,
  relativeLuminance,
} from "@mailquilt/core/internal";

import type { ExtractedLinkLocation } from "./check-brand.js";
import type { Problem } from "./check-email.js";
import { parseHttpUrl, stripHtmlComments } from "./check-links.js";
import { GMAIL_CLIP_BYTES, utf8Bytes } from "./gmail-size.js";

/** Email-client HTML/CSS compatibility feature identifiers (Can I email). */
export type CompatibilityFeature =
  | "background-image-fallback"
  | "border-radius"
  | "dark-mode-contrast"
  | "email-too-wide"
  | "gmail-size-warning"
  | "heading-hierarchy"
  | "html-css"
  | "html-tags"
  | "image-format"
  | "insecure-image"
  | "phone-only"
  | "rgba-background"
  | "small-font-size"
  | "url-shortener"
  | "web-font-fallback";

/** Structured client-compatibility detail attached to `client-compatibility` advisories. */
export interface CompatibilityDetail {
  readonly feature: CompatibilityFeature;
  readonly unsupportedClients: readonly string[];
  readonly partialClients?: readonly string[] | undefined;
  readonly note: string;
}

/** Options controlling offline Can I email HTML/CSS compatibility checks. */
export interface CompatibilityCheckOptions {
  /** Optional list of client names (case-insensitive substring match, e.g. `"Classic Outlook"`, `"Gmail"`) to filter advisories to. */
  readonly clients?: readonly string[] | undefined;
  /** Optional subset of compatibility features to check. Defaults to all features. */
  readonly features?: readonly CompatibilityFeature[] | undefined;
}

const CLASSIC_OUTLOOK = "Classic Outlook for Windows";

const WEB_FONT_FALLBACK_CLIENTS = [
  "Gmail (web, Android, iOS)",
  "Outlook.com",
  "New Outlook for Windows",
  "Outlook (iOS, Android)",
  "Yahoo Mail",
  "AOL",
  CLASSIC_OUTLOOK,
] as const;

const PHONE_ONLY_UNSUPPORTED = [
  CLASSIC_OUTLOOK,
  "Gmail app (non-Google accounts)",
] as const;

const HTML_CSS_RULES: readonly {
  readonly clients: readonly string[];
  readonly label: string;
  readonly pattern: RegExp;
}[] = [
  {
    clients: [CLASSIC_OUTLOOK, "Gmail", "Yahoo Mail"],
    label: "display: flex / grid",
    pattern: /\bdisplay\s*:\s*(?:inline-)?(?:flex|grid)\b/iu,
  },
  {
    clients: [CLASSIC_OUTLOOK, "Gmail", "Outlook.com", "Yahoo Mail"],
    label: "position: fixed / sticky / absolute",
    pattern: /\bposition\s*:\s*(?:fixed|sticky|absolute)\b/iu,
  },
  {
    clients: [CLASSIC_OUTLOOK, "Gmail"],
    label: "box-shadow",
    pattern: /\bbox-shadow\s*:/iu,
  },
  {
    clients: [CLASSIC_OUTLOOK, "Gmail", "Outlook.com", "Yahoo Mail"],
    label: "CSS custom properties (var(--…))",
    pattern: /\bvar\(\s*--/iu,
  },
  {
    clients: [CLASSIC_OUTLOOK, "Gmail"],
    label: "CSS transform",
    pattern: /\btransform\s*:/iu,
  },
  {
    clients: [CLASSIC_OUTLOOK, "Gmail", "Yahoo Mail"],
    label: "CSS gap",
    pattern: /(?:^|[;\s])gap\s*:/iu,
  },
];

const isTransparentRgba = (color: string | undefined): boolean => {
  if (color === undefined || isSolidColor(color)) {
    return false;
  }
  const parsed = parseCoreColor(color);
  return parsed !== undefined && parsed[3] < 1;
};

const matchesClients = (
  detail: CompatibilityDetail,
  filter: readonly string[] | undefined
): boolean => {
  if (!filter || filter.length === 0) {
    return true;
  }
  const needles = filter
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (needles.length === 0) {
    return true;
  }
  const haystack = [
    ...detail.unsupportedClients,
    ...(detail.partialClients ?? []),
  ].map((client) => client.toLowerCase());
  return needles.some((needle) =>
    haystack.some((client) => client.includes(needle))
  );
};

type PushAdvisory = (
  detail: CompatibilityDetail,
  location: Pick<Problem, "blockId" | "columnId" | "field" | "rowId">,
  message: string
) => void;

const RGBA_DETAIL: CompatibilityDetail = {
  feature: "rgba-background",
  note: "Classic Outlook for Windows doesn't support rgba() backgrounds and may show no fill.",
  unsupportedClients: [CLASSIC_OUTLOOK],
};

const BG_FALLBACK_DETAIL: CompatibilityDetail = {
  feature: "background-image-fallback",
  note: "Set a solid background color alongside a background image so text stays readable when images are blocked or in dark mode.",
  partialClients: [CLASSIC_OUTLOOK, "AOL", "Gmail"],
  unsupportedClients: [],
};

const BORDER_RADIUS_DETAIL: CompatibilityDetail = {
  feature: "border-radius",
  note: "Classic Outlook for Windows doesn't support border-radius and draws corners square.",
  unsupportedClients: [CLASSIC_OUTLOOK],
};

const PHONE_ONLY_DETAIL: CompatibilityDetail = {
  feature: "phone-only",
  note: "Phones-only content relies on media queries, so Classic Outlook for Windows and clients that strip <style> leave it hidden.",
  unsupportedClients: PHONE_ONLY_UNSUPPORTED,
};

/** Advisory buffer (~85 KB) before Gmail's 102 KB cut-off so ESP click-tracking rewrites don't cause clipping. */
const GMAIL_WARNING_BYTES = 85 * 1024;
const MAX_SAFE_EMAIL_WIDTH_PX = 680;
const MIN_READABLE_FONT_PX = 13;

const URL_SHORTENER_HOSTS = new Set([
  "bit.ly",
  "buff.ly",
  "cutt.ly",
  "goo.gl",
  "is.gd",
  "ow.ly",
  "rb.gy",
  "shorturl.at",
  "t.co",
  "tiny.cc",
  "tinyurl.com",
]);

const DARK_MODE_CONTRAST_CLIENTS = [
  "Outlook.com",
  "New Outlook for Windows",
  "Gmail app (Android)",
  "Yahoo Mail",
] as const;

const UNSUPPORTED_HTML_TAGS: readonly {
  readonly label: string;
  readonly pattern: RegExp;
}[] = [
  { label: "<script>", pattern: /<script\b/iu },
  { label: "<iframe>", pattern: /<iframe\b/iu },
  { label: "<form>", pattern: /<form\b/iu },
  { label: "<video>", pattern: /<video\b/iu },
];

const imageExtensionOf = (url: string): string | undefined => {
  const parsed = parseHttpUrl(url);
  if (!parsed) {
    return;
  }
  const withoutQuery = url.trim().split(/[?#]/u, 1)[0] ?? "";
  const slashIndex = withoutQuery.indexOf("/", parsed.protocol.length + 2);
  if (slashIndex === -1) {
    return;
  }
  const pathname = withoutQuery.slice(slashIndex);
  const match = /\.(?<ext>[a-z0-9]+)$/iu.exec(pathname);
  return match?.groups?.ext?.toLowerCase();
};

const checkImageUrlCompatibility = (
  url: string | undefined,
  location: Pick<Problem, "blockId" | "columnId" | "field" | "rowId">,
  pushAdvisory: PushAdvisory
) => {
  if (!url) {
    return;
  }
  const trimmed = url.trim();
  if (/^data:/iu.test(trimmed)) {
    pushAdvisory(
      {
        feature: "image-format",
        note: "Base64 data: images are blocked by Gmail and Classic Outlook and inflate HTML size toward Gmail's 102 KB clipping limit.",
        unsupportedClients: ["Gmail", CLASSIC_OUTLOOK, "Outlook.com"],
      },
      location,
      "Image uses an inline data: URI, which Gmail and Outlook block."
    );
    return;
  }
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) {
    return;
  }
  if (parsed.protocol === "http:") {
    pushAdvisory(
      {
        feature: "insecure-image",
        note: "Webmail clients block or warn on non-HTTPS (http://) image URLs as mixed content.",
        unsupportedClients: ["Gmail", "Outlook.com", "Yahoo Mail"],
      },
      location,
      `Image URL uses insecure http:// (${trimmed}); switch to https://.`
    );
  }
  const ext = imageExtensionOf(trimmed);
  if (ext === "svg") {
    pushAdvisory(
      {
        feature: "image-format",
        note: "SVG images are dropped by Classic Outlook and Gmail; export as PNG or JPEG instead.",
        unsupportedClients: [CLASSIC_OUTLOOK, "Gmail", "Outlook.com"],
      },
      location,
      "Image uses .svg format, which Classic Outlook and Gmail drop."
    );
  } else if (ext === "avif") {
    pushAdvisory(
      {
        feature: "image-format",
        note: "AVIF images aren't supported across Classic Outlook and several major email clients; use PNG or JPEG.",
        unsupportedClients: [CLASSIC_OUTLOOK, "Yahoo Mail", "AOL"],
      },
      location,
      "Image uses .avif format, which has limited email client support."
    );
  } else if (ext === "webp") {
    pushAdvisory(
      {
        feature: "image-format",
        note: "Classic Outlook for Windows doesn't render WebP images, and Gmail transcodes animated WebP to static frames.",
        partialClients: ["Gmail"],
        unsupportedClients: [CLASSIC_OUTLOOK],
      },
      location,
      "Image uses .webp format, which Classic Outlook for Windows cannot render."
    );
  }
};

const simulateDarkenLuminance = (
  color: string,
  role: "background" | "text"
): number | undefined => {
  const parsed = parseCoreColor(color);
  if (!parsed) {
    return undefined;
  }
  const [r, g, b] = parsed;
  const lum = relativeLuminance(r, g, b);
  if (role === "background") {
    if (lum <= 0.45) {
      return lum;
    }
    const factor = 0.04 + (1 - lum) * 0.05;
    const nr = (18 + r * 255 * factor) / 255;
    const ng = (20 + g * 255 * factor) / 255;
    const nb = (25 + b * 255 * factor) / 255;
    return relativeLuminance(nr, ng, nb);
  }
  if (lum >= 0.35) {
    return lum;
  }
  const lift = 0.88 - lum * 0.25;
  const nr = (255 * lift - (1 - r) * 18) / 255;
  const ng = (255 * lift - (1 - g) * 16) / 255;
  const nb = (255 * lift - (1 - b) * 10) / 255;
  return relativeLuminance(nr, ng, nb);
};

const checkButtonDarkModeContrast = (
  block: Extract<Block, { type: "button" }>,
  style: NonNullable<BlocksDocument["settings"]["style"]>,
  location: Pick<Problem, "blockId" | "columnId" | "rowId">,
  pushAdvisory: PushAdvisory
) => {
  const css = blockStyles(block, style);
  const fg = css.color;
  const bg = css["background-color"];
  if (!fg || !bg) {
    return;
  }
  const parsedFg = parseCoreColor(fg);
  const parsedBg = parseCoreColor(bg);
  if (!parsedFg || !parsedBg) {
    return;
  }
  const lightRatio = contrastRatio(
    relativeLuminance(parsedFg[0], parsedFg[1], parsedFg[2]),
    relativeLuminance(parsedBg[0], parsedBg[1], parsedBg[2])
  );
  // Only flag buttons that pass light mode but collapse under partial dark-mode darkening.
  if (lightRatio < 3) {
    return;
  }
  const darkFgLum = simulateDarkenLuminance(fg, "text");
  const darkBgLum = simulateDarkenLuminance(bg, "background");
  if (darkFgLum === undefined || darkBgLum === undefined) {
    return;
  }
  const darkRatio = contrastRatio(darkFgLum, darkBgLum);
  if (darkRatio < 3) {
    pushAdvisory(
      {
        feature: "dark-mode-contrast",
        note: "Mid-tone button backgrounds stay unchanged in partial dark-mode clients while dark label text lifts to off-white, reducing contrast.",
        partialClients: DARK_MODE_CONTRAST_CLIENTS,
        unsupportedClients: [],
      },
      { ...location, field: "backgroundColor" },
      `Button colors (${fg} on ${bg}) drop to ${darkRatio.toFixed(1)}:1 contrast in partial dark-mode clients.`
    );
  }
};

const checkSmallFontSize = (
  block: Block,
  style: NonNullable<BlocksDocument["settings"]["style"]>,
  location: Pick<Problem, "blockId" | "columnId" | "rowId">,
  rowHiddenOnDesktop: boolean,
  rowHiddenOnPhone: boolean,
  pushAdvisory: PushAdvisory
) => {
  if (
    block.type !== "text" &&
    block.type !== "menu" &&
    block.type !== "table"
  ) {
    return;
  }
  const checkSize = (candidate: Block) => {
    const raw = blockStyles(candidate, style)["font-size"];
    if (!raw?.endsWith("px")) {
      return;
    }
    const px = Number(raw.slice(0, -2));
    return Number.isFinite(px) && px < MIN_READABLE_FONT_PX ? px : undefined;
  };
  const desktopPx =
    rowHiddenOnDesktop || isHiddenOn(block, "desktop")
      ? undefined
      : checkSize(block);
  const phonePx =
    rowHiddenOnPhone || isHiddenOn(block, "phone")
      ? undefined
      : checkSize(onPhone(block));
  const smallest = desktopPx ?? phonePx;
  if (smallest !== undefined) {
    pushAdvisory(
      {
        feature: "small-font-size",
        note: "Text smaller than 13px is hard to read on phones and triggers auto-zoom in iOS Mail when text-size-adjust is absent.",
        partialClients: ["iOS Mail", "Gmail app (iOS)", "Gmail app (Android)"],
        unsupportedClients: [],
      },
      { ...location, field: "fontSize" },
      `Font size (${smallest}px) is below 13px and may be hard to read on phones.`
    );
  }
};

const checkShortenerLinks = (
  links: readonly ExtractedLinkLocation[],
  pushAdvisory: PushAdvisory
) => {
  const seen = new Set<string>();
  for (const entry of links) {
    const parsed = parseHttpUrl(entry.url);
    if (!parsed) {
      continue;
    }
    const host = parsed.hostname.replace(/^www\./u, "");
    if (!URL_SHORTENER_HOSTS.has(host)) {
      continue;
    }
    const dedupe = `${entry.blockId ?? ""}:${entry.field}:${host}`;
    if (seen.has(dedupe)) {
      continue;
    }
    seen.add(dedupe);
    pushAdvisory(
      {
        feature: "url-shortener",
        note: "Public URL shorteners obscure destinations and frequently trigger spam filters and enterprise link blockers.",
        partialClients: ["Gmail", "Outlook.com", "Yahoo Mail"],
        unsupportedClients: [],
      },
      {
        ...(entry.blockId === undefined ? {} : { blockId: entry.blockId }),
        ...(entry.columnId === undefined ? {} : { columnId: entry.columnId }),
        field: entry.field,
        ...(entry.rowId === undefined ? {} : { rowId: entry.rowId }),
      },
      `Link uses URL shortener “${host}”, which spam filters frequently flag.`
    );
  }
};

const checkGmailSizeWarning = (
  renderedHtml: string | undefined,
  pushAdvisory: PushAdvisory
) => {
  if (renderedHtml === undefined) {
    return;
  }
  const bytes = utf8Bytes(renderedHtml);
  if (bytes >= GMAIL_WARNING_BYTES && bytes <= GMAIL_CLIP_BYTES) {
    const kb = Math.round((bytes / 1024) * 10) / 10;
    pushAdvisory(
      {
        feature: "gmail-size-warning",
        note: "Gmail clips emails over 102 KB, and sending services add tracking links and headers on top of exported HTML.",
        partialClients: ["Gmail"],
        unsupportedClients: [],
      },
      {},
      `HTML is ${kb} KB — close to Gmail's 102 KB clipping limit once tracking links are added.`
    );
  }
};

const checkHtmlBlockCompatibility = (
  rawHtml: string,
  location: Pick<Problem, "blockId" | "columnId" | "rowId">,
  state: { reportedBorderRadius: boolean },
  pushAdvisory: PushAdvisory
) => {
  const sanitized = sanitizeEmailHtml(rawHtml);
  const matchedLabels: string[] = [];
  const affectedClients = new Set<string>();
  // Inspect authored HTML (not just sanitized) so stripped CSS rules like
  // position/box-shadow/transform/gap and <style> blocks are reported instead
  // of being silently discarded before checking.
  if (/<style\b/iu.test(rawHtml)) {
    matchedLabels.push("<style> block");
    affectedClients.add(CLASSIC_OUTLOOK);
    affectedClients.add("Gmail");
  }
  for (const rule of HTML_CSS_RULES) {
    if (rule.pattern.test(rawHtml)) {
      matchedLabels.push(rule.label);
      for (const client of rule.clients) {
        affectedClients.add(client);
      }
    }
  }
  if (matchedLabels.length > 0) {
    const list = matchedLabels.join(", ");
    pushAdvisory(
      {
        feature: "html-css",
        note: `Custom HTML uses ${list}, which isn't reliably supported in major email clients.`,
        unsupportedClients: [...affectedClients],
      },
      { ...location, field: "html" },
      `HTML Block uses CSS with limited email support (${list}).`
    );
  }
  if (
    !state.reportedBorderRadius &&
    /\bborder-radius\s*:\s*[1-9]/iu.test(sanitized)
  ) {
    state.reportedBorderRadius = true;
    pushAdvisory(
      BORDER_RADIUS_DETAIL,
      { ...location, field: "html" },
      "HTML Block uses rounded corners (border-radius), which draw square in Classic Outlook for Windows."
    );
  }
  if (/\brgba\s*\(/iu.test(sanitized)) {
    pushAdvisory(
      RGBA_DETAIL,
      { ...location, field: "html" },
      "HTML Block uses rgba() transparency, which Classic Outlook for Windows ignores."
    );
  }
};

const checkBlockCompatibility = (
  block: BlocksDocument["rows"][number]["columns"][number]["blocks"][number],
  location: Pick<Problem, "blockId" | "columnId" | "rowId">,
  state: { reportedBorderRadius: boolean },
  style: NonNullable<BlocksDocument["settings"]["style"]>,
  rowHiddenOnDesktop: boolean,
  rowHiddenOnPhone: boolean,
  pushAdvisory: PushAdvisory
) => {
  const props = block.props as {
    borderRadius?: number;
    boxBackgroundColor?: string;
    headerBackgroundColor?: string;
    showOn?: string;
  };
  if (isTransparentRgba(props.boxBackgroundColor)) {
    pushAdvisory(
      RGBA_DETAIL,
      { ...location, field: "boxBackgroundColor" },
      "Block box uses a transparent rgba() background, which Classic Outlook for Windows ignores."
    );
  }
  if (
    block.type === "table" &&
    isTransparentRgba(props.headerBackgroundColor)
  ) {
    pushAdvisory(
      RGBA_DETAIL,
      { ...location, field: "headerBackgroundColor" },
      "Table header uses a transparent rgba() background, which Classic Outlook for Windows ignores."
    );
  }
  if (
    !state.reportedBorderRadius &&
    props.borderRadius !== undefined &&
    props.borderRadius > 0
  ) {
    state.reportedBorderRadius = true;
    pushAdvisory(
      BORDER_RADIUS_DETAIL,
      { ...location, field: "borderRadius" },
      "Rounded corners draw square in Classic Outlook for Windows."
    );
  }
  if (props.showOn === "phone") {
    pushAdvisory(
      PHONE_ONLY_DETAIL,
      { ...location, field: "showOn" },
      "Block is shown on phones only, so Classic Outlook for Windows and clients without media-query support won't show it."
    );
  }
  if (block.type === "image") {
    checkImageUrlCompatibility(
      block.props.src,
      { ...location, field: "src" },
      pushAdvisory
    );
  } else if (block.type === "video") {
    checkImageUrlCompatibility(
      block.props.thumbnail,
      { ...location, field: "thumbnail" },
      pushAdvisory
    );
  } else if (
    block.type === "custom" &&
    block.props.customType === "countdown" &&
    typeof block.props.data.imageUrl === "string"
  ) {
    checkImageUrlCompatibility(
      block.props.data.imageUrl,
      { ...location, field: "imageUrl" },
      pushAdvisory
    );
  } else if (block.type === "button") {
    checkButtonDarkModeContrast(block, style, location, pushAdvisory);
  } else if (block.type === "html") {
    checkHtmlBlockCompatibility(
      block.props.html,
      location,
      state,
      pushAdvisory
    );
  }
  checkSmallFontSize(
    block,
    style,
    location,
    rowHiddenOnDesktop,
    rowHiddenOnPhone,
    pushAdvisory
  );
};

const checkRowCompatibility = (
  row: BlocksDocument["rows"][number],
  state: { reportedBorderRadius: boolean },
  style: NonNullable<BlocksDocument["settings"]["style"]>,
  pushAdvisory: PushAdvisory
) => {
  const rowHiddenOnDesktop = isHiddenOn(row, "desktop");
  const rowHiddenOnPhone = isHiddenOn(row, "phone");
  if (isTransparentRgba(row.props.backgroundColor)) {
    pushAdvisory(
      RGBA_DETAIL,
      { field: "backgroundColor", rowId: row.id },
      "Row background uses a transparent rgba() color, which Classic Outlook for Windows ignores."
    );
  }
  if (row.props.backgroundImage !== undefined) {
    checkImageUrlCompatibility(
      row.props.backgroundImage.url,
      { field: "backgroundImage", rowId: row.id },
      pushAdvisory
    );
  }
  if (
    row.props.backgroundImage !== undefined &&
    (row.props.backgroundColor === undefined ||
      isTransparentRgba(row.props.backgroundColor))
  ) {
    pushAdvisory(
      BG_FALLBACK_DETAIL,
      { field: "backgroundColor", rowId: row.id },
      "Row has a background image without a solid fallback background color."
    );
  }
  if (row.props.showOn === "phone") {
    pushAdvisory(
      PHONE_ONLY_DETAIL,
      { field: "showOn", rowId: row.id },
      "Row is shown on phones only, so Classic Outlook for Windows and clients without media-query support won't show it."
    );
  }
  for (const column of row.columns) {
    if (isTransparentRgba(column.props.backgroundColor)) {
      pushAdvisory(
        RGBA_DETAIL,
        { columnId: column.id, field: "backgroundColor", rowId: row.id },
        "Column background uses a transparent rgba() color, which Classic Outlook for Windows ignores."
      );
    }
    if (column.props.backgroundImage !== undefined) {
      checkImageUrlCompatibility(
        column.props.backgroundImage.url,
        { columnId: column.id, field: "backgroundImage", rowId: row.id },
        pushAdvisory
      );
    }
    if (
      column.props.backgroundImage !== undefined &&
      (column.props.backgroundColor === undefined ||
        isTransparentRgba(column.props.backgroundColor))
    ) {
      pushAdvisory(
        BG_FALLBACK_DETAIL,
        { columnId: column.id, field: "backgroundColor", rowId: row.id },
        "Column has a background image without a solid fallback background color."
      );
    }
    for (const block of column.blocks) {
      checkBlockCompatibility(
        block,
        { blockId: block.id, columnId: column.id, rowId: row.id },
        state,
        style,
        rowHiddenOnDesktop,
        rowHiddenOnPhone,
        pushAdvisory
      );
    }
  }
};

/**
 * Collects offline Can I email HTML/CSS compatibility advisories for a loaded
 * document. Every returned Problem has `severity: "advisory"`.
 */
export const collectCompatibilityProblems = (
  document: BlocksDocument,
  options: CompatibilityCheckOptions = {},
  context: {
    readonly links?: readonly ExtractedLinkLocation[] | undefined;
    readonly renderedHtml?: string | undefined;
  } = {}
): Problem[] => {
  const allowedFeatures = options.features
    ? new Set<CompatibilityFeature>(options.features)
    : undefined;
  const problems: Problem[] = [];

  const pushAdvisory: PushAdvisory = (detail, location, message) => {
    if (allowedFeatures && !allowedFeatures.has(detail.feature)) {
      return;
    }
    if (!matchesClients(detail, options.clients)) {
      return;
    }
    problems.push({
      ...location,
      code: "client-compatibility",
      compatibility: detail,
      message,
      severity: "advisory",
    });
  };

  const { rows, settings } = document;
  const style = settings.style ?? {};

  if (settings.width > MAX_SAFE_EMAIL_WIDTH_PX) {
    pushAdvisory(
      {
        feature: "email-too-wide",
        note: "Emails wider than 680px can require horizontal scrolling inside desktop inbox reading panes.",
        partialClients: [CLASSIC_OUTLOOK, "Outlook.com", "Gmail"],
        unsupportedClients: [],
      },
      { field: "width" },
      `Email width (${settings.width}px) exceeds 680px and may scroll sideways in desktop inboxes.`
    );
  }
  if (settings.fonts && settings.fonts.length > 0) {
    const names = settings.fonts.map((font) => font.name).join(", ");
    pushAdvisory(
      {
        feature: "web-font-fallback",
        note: `Web fonts (${names}) load in Apple Mail, iOS Mail, and Outlook for Mac; other clients show the fallback font.`,
        unsupportedClients: WEB_FONT_FALLBACK_CLIENTS,
      },
      { field: "fontFamily" },
      `Web font ${names} falls back to a system font in Gmail, Outlook.com, New Outlook, Classic Outlook, and Yahoo.`
    );
  }
  if (isTransparentRgba(settings.backgroundColor)) {
    pushAdvisory(
      RGBA_DETAIL,
      { field: "backgroundColor" },
      "Page background uses a transparent rgba() color, which Classic Outlook for Windows ignores."
    );
  }
  if (isTransparentRgba(style.emailBackgroundColor)) {
    pushAdvisory(
      RGBA_DETAIL,
      { field: "emailBackgroundColor" },
      "Email background uses a transparent rgba() color, which Classic Outlook for Windows ignores."
    );
  }
  const state = {
    reportedBorderRadius:
      style.buttonBorderRadius !== undefined && style.buttonBorderRadius > 0,
  };
  if (state.reportedBorderRadius) {
    pushAdvisory(
      BORDER_RADIUS_DETAIL,
      { field: "buttonBorderRadius" },
      "Rounded button corners draw square in Classic Outlook for Windows."
    );
  }
  for (const row of rows) {
    checkRowCompatibility(row, state, style, pushAdvisory);
  }
  checkHeadingHierarchy(document, pushAdvisory);
  if (context.links) {
    checkShortenerLinks(context.links, pushAdvisory);
  }
  checkGmailSizeWarning(context.renderedHtml, pushAdvisory);
  return problems;
};

const checkHeadingHierarchy = (
  document: BlocksDocument,
  pushAdvisory: PushAdvisory
) => {
  let highestSeen = 0;
  for (const row of document.rows) {
    if (isHiddenOn(row, "desktop") && isHiddenOn(row, "phone")) {
      continue;
    }
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (
          block.type !== "heading" ||
          (isHiddenOn(block, "desktop") && isHiddenOn(block, "phone"))
        ) {
          continue;
        }
        const { level } = block.props;
        if (highestSeen > 0 && level > highestSeen + 1) {
          pushAdvisory(
            {
              feature: "heading-hierarchy",
              note: `Heading jumps from H${highestSeen} to H${level}, skipping H${highestSeen + 1} in the outline for screen readers.`,
              partialClients: ["Screen readers (VoiceOver, NVDA, JAWS)"],
              unsupportedClients: [],
            },
            {
              blockId: block.id,
              columnId: column.id,
              field: "level",
              rowId: row.id,
            },
            `Heading jumps from H${highestSeen} to H${level}, skipping H${highestSeen + 1} in the outline.`
          );
        }
        if (level > highestSeen) {
          highestSeen = level;
        }
      }
    }
  }
};

const checkHtmlHeadingHierarchy = (
  cleanedHtml: string,
  pushAdvisory: PushAdvisory
) => {
  let highestSeen = 0;
  for (const match of cleanedHtml.matchAll(/<h(?<level>[1-6])\b/giu)) {
    const level = Number(match.groups?.level);
    if (highestSeen > 0 && level > highestSeen + 1) {
      pushAdvisory(
        {
          feature: "heading-hierarchy",
          note: `Heading jumps from H${highestSeen} to H${level}, skipping H${highestSeen + 1} in the outline for screen readers.`,
          partialClients: ["Screen readers (VoiceOver, NVDA, JAWS)"],
          unsupportedClients: [],
        },
        { field: "html" },
        `Heading jumps from H${highestSeen} to H${level}, skipping H${highestSeen + 1} in the outline.`
      );
      return;
    }
    if (level > highestSeen) {
      highestSeen = level;
    }
  }
};

const checkHtmlDocumentAssetsAndTags = (
  cleanedHtml: string,
  pushAdvisory: PushAdvisory
) => {
  if (/<svg\b/iu.test(cleanedHtml)) {
    pushAdvisory(
      {
        feature: "image-format",
        note: "Inline <svg> elements are stripped by Gmail and Classic Outlook; use hosted PNG or JPEG images instead.",
        unsupportedClients: [CLASSIC_OUTLOOK, "Gmail", "Outlook.com"],
      },
      { field: "html" },
      "HTML contains an inline <svg>, which Gmail and Classic Outlook strip."
    );
  }
  let reportedMissingWidth = false;
  for (const match of cleanedHtml.matchAll(/<img\b(?<attrs>[^>]*)>/giu)) {
    const attrs = match.groups?.attrs ?? "";
    const srcMatch =
      /\bsrc\s*=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)'|(?<uq>[^\s"'=<>\u0060]+))/iu.exec(
        attrs
      );
    const src = (
      srcMatch?.groups?.dq ??
      srcMatch?.groups?.sq ??
      srcMatch?.groups?.uq ??
      ""
    ).trim();
    if (src !== "") {
      checkImageUrlCompatibility(src, { field: "html" }, pushAdvisory);
    }
    if (!reportedMissingWidth && !/\bwidth\s*=/iu.test(attrs)) {
      reportedMissingWidth = true;
      pushAdvisory(
        {
          feature: "html-tags",
          note: "Classic Outlook for Windows ignores CSS max-width on <img> tags without an HTML width attribute and may render retina images oversized.",
          unsupportedClients: [CLASSIC_OUTLOOK],
        },
        { field: "html" },
        "An <img> tag is missing an explicit HTML width attribute, which can break Classic Outlook layouts."
      );
    }
  }
  const unsupportedTags = UNSUPPORTED_HTML_TAGS.filter((rule) =>
    rule.pattern.test(cleanedHtml)
  ).map((rule) => rule.label);
  if (unsupportedTags.length > 0) {
    const list = unsupportedTags.join(", ");
    pushAdvisory(
      {
        feature: "html-tags",
        note: `Email clients strip or break ${list} elements.`,
        unsupportedClients: [CLASSIC_OUTLOOK, "Gmail", "Outlook.com"],
      },
      { field: "html" },
      `HTML contains unsupported email elements (${list}).`
    );
  }
  const hasLayoutTableWithoutRole = [
    ...cleanedHtml.matchAll(/<table\b(?<attrs>[^>]*)>/giu),
  ].some((match) => {
    const attrs = match.groups?.attrs ?? "";
    return !/\brole\s*=/iu.test(attrs);
  });
  if (hasLayoutTableWithoutRole && !/<th\b/iu.test(cleanedHtml)) {
    pushAdvisory(
      {
        feature: "html-tags",
        note: 'Add role="presentation" to layout tables so screen readers do not announce them as data tables.',
        partialClients: ["Screen readers (VoiceOver, NVDA, JAWS)"],
        unsupportedClients: [],
      },
      { field: "html" },
      'Layout <table> is missing role="presentation" for screen readers.'
    );
  }
};

/** Evaluates Can I email HTML/CSS compatibility advisories for a Full HTML document. */
export const collectHtmlCompatibilityProblems = (
  rawHtml: string,
  options: CompatibilityCheckOptions = {},
  links?: readonly ExtractedLinkLocation[]
): Problem[] => {
  const allowedFeatures = options.features
    ? new Set<CompatibilityFeature>(options.features)
    : undefined;
  const problems: Problem[] = [];

  const pushAdvisory: PushAdvisory = (detail, location, message) => {
    if (allowedFeatures && !allowedFeatures.has(detail.feature)) {
      return;
    }
    if (!matchesClients(detail, options.clients)) {
      return;
    }
    problems.push({
      ...location,
      code: "client-compatibility",
      compatibility: detail,
      message,
      severity: "advisory",
    });
  };

  const cleaned = stripHtmlComments(rawHtml);
  for (const rule of HTML_CSS_RULES) {
    if (rule.pattern.test(cleaned)) {
      pushAdvisory(
        {
          feature: "html-css",
          note: `HTML uses ${rule.label}, which is unsupported or stripped in ${rule.clients.join(", ")}.`,
          unsupportedClients: rule.clients,
        },
        { field: "html" },
        `HTML uses ${rule.label}, which is unsupported in ${rule.clients.join(", ")}.`
      );
    }
  }
  if (/\bborder-radius\s*:\s*[1-9]/iu.test(cleaned)) {
    pushAdvisory(
      BORDER_RADIUS_DETAIL,
      { field: "html" },
      "Rounded corners (border-radius) draw square in Classic Outlook for Windows."
    );
  }
  if (/\brgba\s*\(/iu.test(cleaned)) {
    pushAdvisory(
      RGBA_DETAIL,
      { field: "html" },
      "HTML uses rgba() transparency, which Classic Outlook for Windows ignores."
    );
  }
  checkHtmlDocumentAssetsAndTags(cleaned, pushAdvisory);
  checkHtmlHeadingHierarchy(cleaned, pushAdvisory);
  if (links) {
    checkShortenerLinks(links, pushAdvisory);
  }
  checkGmailSizeWarning(rawHtml, pushAdvisory);
  return problems;
};
