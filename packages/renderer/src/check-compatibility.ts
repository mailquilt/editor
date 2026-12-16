import { sanitizeEmailHtml } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import {
  isSolidColor,
  parseColor as parseCoreColor,
} from "@mailquilt/core/internal";

import type { Problem } from "./check-email.js";

/** Email-client HTML/CSS compatibility feature identifiers (Can I email). */
export type CompatibilityFeature =
  | "background-image-fallback"
  | "border-radius"
  | "html-css"
  | "phone-only"
  | "rgba-background"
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
  if (block.type === "html") {
    checkHtmlBlockCompatibility(
      block.props.html,
      location,
      state,
      pushAdvisory
    );
  }
};

const checkRowCompatibility = (
  row: BlocksDocument["rows"][number],
  state: { reportedBorderRadius: boolean },
  pushAdvisory: PushAdvisory
) => {
  if (isTransparentRgba(row.props.backgroundColor)) {
    pushAdvisory(
      RGBA_DETAIL,
      { field: "backgroundColor", rowId: row.id },
      "Row background uses a transparent rgba() color, which Classic Outlook for Windows ignores."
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
  options: CompatibilityCheckOptions = {}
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
    checkRowCompatibility(row, state, pushAdvisory);
  }
  return problems;
};

/** Evaluates Can I email HTML/CSS compatibility advisories for a Full HTML document. */
export const collectHtmlCompatibilityProblems = (
  rawHtml: string,
  options: CompatibilityCheckOptions = {}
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

  for (const rule of HTML_CSS_RULES) {
    if (rule.pattern.test(rawHtml)) {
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
  if (/\bborder-radius\s*:\s*[1-9]/iu.test(rawHtml)) {
    pushAdvisory(
      BORDER_RADIUS_DETAIL,
      { field: "html" },
      "Rounded corners (border-radius) draw square in Classic Outlook for Windows."
    );
  }
  if (/\brgba\s*\(/iu.test(rawHtml)) {
    pushAdvisory(
      RGBA_DETAIL,
      { field: "html" },
      "HTML uses rgba() transparency, which Classic Outlook for Windows ignores."
    );
  }
  return problems;
};
