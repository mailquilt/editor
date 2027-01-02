import type {
  Block,
  BlocksDocument,
  Command,
  CustomBlockDefinition,
  CustomBlockRenderContext,
  EmailSettings,
  EmailStyle,
  Row,
} from "@mailquilt/core";
import {
  fontFamilyNames,
  isFontFamily,
  isSolidColor,
  menuLinks,
  parseColor as parseCoreColor,
  sameColor,
  sameFontName,
  videoLabel,
  videoShown,
} from "@mailquilt/core/internal";
import type { Rgba } from "@mailquilt/core/internal";

import type { BrandFinding, CheckEmailFix, Problem } from "./check-email.js";
import { parseHttpUrl, stripNonRenderedHtmlElements } from "./check-links.js";
import { decodeHtmlAttributeEntities } from "./escape.js";
import {
  asciiLowerCase,
  htmlToPlainText,
  isHtmlWhitespace,
  isTagNameBoundary,
  skipHtmlWhitespace,
} from "./render-text.js";
import {
  isDefaultSocialIconsUrl,
  isMailquiltJsDelivrIconUrl,
} from "./social-icons.js";

/** An approved brand color: a CSS color string, or an object with a display name. */
export type BrandColor =
  | string
  | {
      readonly value: string;
      readonly name?: string | undefined;
    };

/** Host-defined Brand Check guardrails checked by `checkEmail()`. */
export interface BrandCheckOptions {
  /** Approved brand colors. Any authored color outside this list produces a `brand-color` Problem with a nearest-color 1-click fix. */
  readonly colors?: readonly BrandColor[] | undefined;
  /** Approved font families (full CSS stacks such as `"Inter, Arial, sans-serif"`, or primary family names such as `"Inter"`). */
  readonly fonts?: readonly string[] | undefined;
  /** Disallowed words or phrases (case-insensitive) checked across preheader and visible email text. */
  readonly disallowedWords?: readonly string[] | undefined;
  /** Allowed external link hostnames (e.g. `"acme.com"` allows `acme.com` and `*.acme.com`). */
  readonly allowedLinkDomains?: readonly string[] | undefined;
  /** Optional stricter maximum HTML size in kilobytes (defaults to Gmail's 102 KB limit). */
  readonly maxHtmlKilobytes?: number | undefined;
  /**
   * When `true`, emits a non-blocking `severity: "advisory"` finding
   * (`code: "custom-rule"`, `customCode: "brand-self-hosted-social-icons"`)
   * if the email loads Social Block icons from the default jsDelivr CDN
   * instead of a host-configured `socialIconsUrl`. Defaults to `false`.
   */
  readonly requireSelfHostedSocialIcons?: boolean | undefined;
}

interface NormalizedBrandColor {
  readonly name?: string | undefined;
  readonly rgba: Rgba;
  readonly solid: boolean;
  readonly value: string;
}

const normalizeColors = (
  colors: readonly BrandColor[] | undefined
): readonly NormalizedBrandColor[] => {
  if (!colors || colors.length === 0) {
    return [];
  }
  const normalized: NormalizedBrandColor[] = [];
  for (const entry of colors) {
    const rawValue = typeof entry === "string" ? entry : entry.value;
    const trimmed = rawValue.trim();
    const rgba = parseCoreColor(trimmed);
    if (!rgba) {
      continue;
    }
    const name =
      typeof entry === "string" ? undefined : entry.name?.trim() || undefined;
    normalized.push({
      ...(name === undefined ? {} : { name }),
      rgba,
      solid: isSolidColor(trimmed),
      value: trimmed,
    });
  }
  return normalized;
};

/** Weighted RGB perceptual distance (redmean) in 0..1 channel space. */
const colorDistance = (a: Rgba, b: Rgba): number => {
  const rMean = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  const da = a[3] - b[3];
  return Math.sqrt(
    (2 + rMean) * dr * dr + 4 * dg * dg + (3 - rMean) * db * db + 2 * da * da
  );
};

const nearestBrandColor = (
  actual: string,
  palette: readonly NormalizedBrandColor[],
  solidOnly: boolean
): NormalizedBrandColor | undefined => {
  const target = parseCoreColor(actual);
  if (!target) {
    return undefined;
  }
  const candidates = solidOnly
    ? palette.filter((entry) => entry.solid)
    : palette;
  let best: NormalizedBrandColor | undefined;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const entry of candidates) {
    const dist = colorDistance(target, entry.rgba);
    if (dist < bestDist) {
      bestDist = dist;
      best = entry;
    }
  }
  return best;
};

interface ColorTarget {
  readonly blockId?: string | undefined;
  readonly columnId?: string | undefined;
  readonly field: string;
  readonly rowId?: string | undefined;
  readonly solidOnly?: boolean | undefined;
  readonly target: BrandFinding["target"];
  readonly value: string;
}

const buildColorFix = (
  item: ColorTarget,
  suggested: NormalizedBrandColor
): CheckEmailFix => {
  const label = suggested.name
    ? `Use ${suggested.name}`
    : `Use ${suggested.value.toUpperCase()}`;
  let command: Command;
  switch (item.target) {
    case "settings": {
      command = {
        settings: { [item.field]: suggested.value },
        type: "updateEmailSettings",
      };
      break;
    }
    case "style": {
      command = {
        style: { [item.field]: suggested.value },
        type: "updateEmailStyle",
      };
      break;
    }
    case "row": {
      command = {
        props: { [item.field]: suggested.value },
        rowId: item.rowId as string,
        type: "updateRowProps",
      };
      break;
    }
    case "column": {
      command = {
        columnId: item.columnId as string,
        props: { [item.field]: suggested.value },
        type: "updateColumnProps",
      };
      break;
    }
    default: {
      command = {
        blockId: item.blockId as string,
        props: { [item.field]: suggested.value },
        type: "updateBlockProps",
      };
      break;
    }
  }
  return { commands: [command], label };
};

const checkColorTarget = (
  item: ColorTarget,
  palette: readonly NormalizedBrandColor[]
): Problem | undefined => {
  if (palette.some((entry) => sameColor(entry.value, item.value))) {
    return undefined;
  }
  const nearest = nearestBrandColor(
    item.value,
    palette,
    item.solidOnly === true
  );
  const brand: BrandFinding = {
    actual: item.value,
    kind: "color",
    ...(nearest === undefined ? {} : { suggested: nearest.value }),
    ...(nearest?.name === undefined ? {} : { suggestedName: nearest.name }),
    target: item.target,
  };
  const suggestionText = nearest
    ? ` Closest approved color: ${nearest.name ? `${nearest.name} (${nearest.value})` : nearest.value}.`
    : "";
  return {
    ...(item.blockId === undefined ? {} : { blockId: item.blockId }),
    brand,
    code: "brand-color",
    ...(item.columnId === undefined ? {} : { columnId: item.columnId }),
    field: item.field,
    ...(nearest === undefined ? {} : { fix: buildColorFix(item, nearest) }),
    message: `Color ${item.value} isn't in your approved brand palette.${suggestionText}`,
    ...(item.rowId === undefined ? {} : { rowId: item.rowId }),
  };
};

const BLOCK_COLOR_FIELDS: readonly {
  readonly key: string;
  readonly solidOnly?: boolean;
}[] = [
  { key: "color" },
  { key: "backgroundColor", solidOnly: true },
  { key: "boxBackgroundColor" },
  { key: "borderColor" },
  { key: "headerBackgroundColor" },
  { key: "headerTextColor" },
];

const collectColorTargets = (
  settings: EmailSettings,
  style: EmailStyle,
  rows: readonly Row[]
): ColorTarget[] => {
  const targets: ColorTarget[] = [
    {
      field: "backgroundColor",
      target: "settings",
      value: settings.backgroundColor,
    },
  ];
  const styleColors: readonly { key: keyof EmailStyle; solidOnly?: boolean }[] =
    [
      { key: "emailBackgroundColor" },
      { key: "textColor" },
      { key: "linkColor" },
      { key: "buttonBackgroundColor", solidOnly: true },
    ];
  for (const { key, solidOnly } of styleColors) {
    const value = style[key];
    if (typeof value === "string") {
      targets.push({
        field: key,
        ...(solidOnly ? { solidOnly: true } : {}),
        target: "style",
        value,
      });
    }
  }
  for (const row of rows) {
    if (row.props.backgroundColor !== undefined) {
      targets.push({
        field: "backgroundColor",
        rowId: row.id,
        target: "row",
        value: row.props.backgroundColor,
      });
    }
    for (const column of row.columns) {
      if (column.props.backgroundColor !== undefined) {
        targets.push({
          columnId: column.id,
          field: "backgroundColor",
          rowId: row.id,
          target: "column",
          value: column.props.backgroundColor,
        });
      }
      if (column.props.borderColor !== undefined) {
        targets.push({
          columnId: column.id,
          field: "borderColor",
          rowId: row.id,
          target: "column",
          value: column.props.borderColor,
        });
      }
      for (const block of column.blocks) {
        const props = block.props as Record<string, unknown>;
        for (const { key, solidOnly } of BLOCK_COLOR_FIELDS) {
          const value = props[key];
          if (typeof value === "string") {
            targets.push({
              blockId: block.id,
              columnId: column.id,
              field: key,
              rowId: row.id,
              ...(solidOnly && block.type === "button"
                ? { solidOnly: true }
                : {}),
              target: "block",
              value,
            });
          }
        }
      }
    }
  }
  return targets;
};

interface ApprovedFont {
  readonly primary: string;
  readonly stack: string;
  readonly validStack: boolean;
}

const normalizeFonts = (
  fonts: readonly string[] | undefined
): readonly ApprovedFont[] => {
  if (!fonts || fonts.length === 0) {
    return [];
  }
  const list: ApprovedFont[] = [];
  for (const raw of fonts) {
    const trimmed = raw.trim();
    if (trimmed === "") {
      continue;
    }
    const primary = fontFamilyNames(trimmed)[0] ?? trimmed;
    list.push({
      primary,
      stack: trimmed,
      validStack: isFontFamily(trimmed),
    });
  }
  return list;
};

const checkFont = (
  actual: string,
  field: "fontFamily" | "headingFontFamily",
  target: "settings" | "style",
  approved: readonly ApprovedFont[]
): Problem | undefined => {
  if (approved.length === 0) {
    return undefined;
  }
  const actualPrimary = fontFamilyNames(actual)[0] ?? actual.trim();
  const allowed = approved.some(
    (entry) =>
      sameFontName(entry.primary, actualPrimary) ||
      sameFontName(entry.stack, actual.trim())
  );
  if (allowed) {
    return undefined;
  }
  const suggested = approved.find((entry) => entry.validStack) ?? approved[0];
  const brand: BrandFinding = {
    actual: actualPrimary,
    kind: "font",
    ...(suggested === undefined
      ? {}
      : { suggested: suggested.stack, suggestedName: suggested.primary }),
    target,
  };
  const fix: CheckEmailFix | undefined =
    suggested?.validStack === true
      ? {
          commands: [
            target === "settings"
              ? {
                  settings: { fontFamily: suggested.stack },
                  type: "updateEmailSettings",
                }
              : {
                  style: { headingFontFamily: suggested.stack },
                  type: "updateEmailStyle",
                },
          ],
          label: `Switch to ${suggested.primary}`,
        }
      : undefined;
  return {
    brand,
    code: "brand-font",
    field,
    ...(fix === undefined ? {} : { fix }),
    message: `Font “${actualPrimary}” isn't in your approved brand fonts.${
      suggested ? ` Suggested: ${suggested.primary}.` : ""
    }`,
  };
};

const escapeRegex = (value: string) =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

const compileWordMatcher = (phrase: string): RegExp | undefined => {
  const trimmed = phrase.trim();
  if (trimmed === "") {
    return undefined;
  }
  const parts = trimmed.split(/\s+/u).map(escapeRegex);
  const body = parts.join(String.raw`\s+`);
  // Enforce non-word boundaries on edges that start/end with a letter or digit
  // so "free" doesn't match "freedom", while symbols like "$$$" or "$100" still match.
  const startBoundary = /^[\p{L}\p{N}]/u.test(trimmed)
    ? String.raw`(?<![\p{L}\p{N}])`
    : "";
  const endBoundary = /[\p{L}\p{N}]$/u.test(trimmed)
    ? String.raw`(?![\p{L}\p{N}])`
    : "";
  return new RegExp(`${startBoundary}${body}${endBoundary}`, "iu");
};

const visibleBlockTexts = (
  block: Block,
  extractTexts: (value: unknown) => string[],
  customBlocks?: ReadonlyMap<string, CustomBlockDefinition>,
  renderContext?: CustomBlockRenderContext
): { field: string; texts: string[] }[] => {
  switch (block.type) {
    case "text":
    case "heading": {
      return [{ field: "content", texts: extractTexts(block.props.content) }];
    }
    case "button": {
      return [{ field: "label", texts: [block.props.label] }];
    }
    case "menu": {
      return [
        {
          field: "links",
          texts: menuLinks(block.props).shown.map(({ label }) => label),
        },
      ];
    }
    case "video": {
      const shown = videoShown(block.props);
      return shown?.line
        ? [{ field: "label", texts: [videoLabel(block.props)] }]
        : [];
    }
    case "table": {
      return [
        {
          field: "rows",
          texts: block.props.rows.flatMap((row) =>
            row.map((cell) => cell.text)
          ),
        },
      ];
    }
    case "html": {
      const text = htmlToPlainText(block.props.html, { includeLinks: false });
      return text === "" ? [] : [{ field: "html", texts: [text] }];
    }
    case "custom": {
      const definition = customBlocks?.get(block.props.customType);
      if (!definition || !renderContext) {
        return [];
      }
      const text = definition.renderText
        ? definition.renderText(block.props.data, renderContext)
        : htmlToPlainText(
            definition.renderHtml(block.props.data, renderContext),
            { includeLinks: false }
          );
      return text.trim() === "" ? [] : [{ field: "data", texts: [text] }];
    }
    default: {
      return [];
    }
  }
};

const normalizeDomain = (raw: string): string | undefined => {
  let cleaned = raw.trim().toLowerCase();
  if (cleaned === "") {
    return undefined;
  }
  if (/^https?:\/\//u.test(cleaned)) {
    const parsed = parseHttpUrl(cleaned);
    if (!parsed) {
      return undefined;
    }
    cleaned = parsed.hostname;
  }
  cleaned = cleaned
    .replace(/^\*\./u, "")
    .replace(/\/.*$/u, "")
    .replace(/\.$/u, "");
  return cleaned === "" ? undefined : cleaned;
};

const domainAllowed = (
  hostname: string,
  allowedDomains: readonly string[]
): boolean => {
  const normalized = hostname.toLowerCase().replace(/\.$/u, "");
  return allowedDomains.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`)
  );
};

export interface ExtractedLinkLocation {
  readonly blockId?: string | undefined;
  readonly columnId?: string | undefined;
  readonly field: string;
  readonly rowId?: string | undefined;
  readonly url: string;
}

const collectDisallowedWordProblems = (
  document: BlocksDocument,
  disallowedWords: readonly string[] | undefined,
  extractTexts: (value: unknown) => string[],
  subject?: string,
  customBlocks?: ReadonlyMap<string, CustomBlockDefinition>
): Problem[] => {
  const wordMatchers = (disallowedWords ?? [])
    .map((phrase) => ({
      matcher: compileWordMatcher(phrase),
      phrase: phrase.trim(),
    }))
    .filter(
      (entry): entry is { readonly matcher: RegExp; readonly phrase: string } =>
        entry.matcher !== undefined
    );
  if (wordMatchers.length === 0) {
    return [];
  }
  const problems: Problem[] = [];
  if (subject && subject.trim() !== "") {
    for (const { matcher, phrase } of wordMatchers) {
      if (matcher.test(subject)) {
        problems.push({
          brand: { actual: phrase, kind: "word", target: "settings" },
          code: "brand-word",
          field: "subject",
          message: `Subject contains restricted phrase “${phrase}”.`,
        });
      }
    }
  }
  const preheader = document.settings.preheader ?? "";
  if (preheader.trim() !== "") {
    for (const { matcher, phrase } of wordMatchers) {
      if (matcher.test(preheader)) {
        problems.push({
          brand: { actual: phrase, kind: "word", target: "settings" },
          code: "brand-word",
          field: "preheader",
          message: `Preheader contains restricted phrase “${phrase}”.`,
        });
      }
    }
  }
  const renderContext: CustomBlockRenderContext = {
    device: "desktop",
    settings: document.settings,
    style: document.settings.style ?? {},
  };
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        for (const { field, texts } of visibleBlockTexts(
          block,
          extractTexts,
          customBlocks,
          renderContext
        )) {
          const combined = texts.join("\n");
          for (const { matcher, phrase } of wordMatchers) {
            if (matcher.test(combined)) {
              problems.push({
                blockId: block.id,
                brand: { actual: phrase, kind: "word", target: "block" },
                code: "brand-word",
                columnId: column.id,
                field,
                message: `Contains restricted phrase “${phrase}”.`,
                rowId: row.id,
              });
            }
          }
        }
      }
    }
  }
  return problems;
};

const collectAllowedDomainProblems = (
  links: readonly ExtractedLinkLocation[],
  rawAllowedDomains: readonly string[] | undefined
): Problem[] => {
  const allowedDomains = (rawAllowedDomains ?? [])
    .map(normalizeDomain)
    .filter((entry): entry is string => entry !== undefined);
  if (allowedDomains.length === 0) {
    return [];
  }
  const problems: Problem[] = [];
  const seen = new Set<string>();
  for (const entry of links) {
    const parsed = parseHttpUrl(entry.url);
    if (!parsed) {
      continue;
    }
    const host = parsed.hostname;
    if (domainAllowed(host, allowedDomains)) {
      continue;
    }
    const dedupeKey = `${entry.blockId ?? ""}:${entry.field}:${host}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    problems.push({
      ...(entry.blockId === undefined ? {} : { blockId: entry.blockId }),
      brand: {
        actual: host,
        kind: "link-domain",
        ...(allowedDomains[0] === undefined
          ? {}
          : { suggested: allowedDomains[0] }),
        target: entry.blockId === undefined ? "settings" : "block",
      },
      code: "brand-link-domain",
      ...(entry.columnId === undefined ? {} : { columnId: entry.columnId }),
      field: entry.field,
      message: `Link domain “${host}” isn't in your allowed brand domains.`,
      ...(entry.rowId === undefined ? {} : { rowId: entry.rowId }),
    });
  }
  return problems;
};

const collectBrandColorProblems = (
  settings: EmailSettings,
  style: EmailStyle,
  rows: readonly Row[],
  colors: readonly BrandColor[] | undefined
): Problem[] => {
  const palette = normalizeColors(colors);
  if (palette.length === 0) {
    return [];
  }
  const problems: Problem[] = [];
  for (const target of collectColorTargets(settings, style, rows)) {
    const problem = checkColorTarget(target, palette);
    if (problem) {
      problems.push(problem);
    }
  }
  return problems;
};

const collectBrandFontProblems = (
  settings: EmailSettings,
  style: EmailStyle,
  fonts: readonly string[] | undefined
): Problem[] => {
  const approvedFonts = normalizeFonts(fonts);
  if (approvedFonts.length === 0) {
    return [];
  }
  const problems: Problem[] = [];
  const bodyFontProblem = checkFont(
    settings.fontFamily,
    "fontFamily",
    "settings",
    approvedFonts
  );
  if (bodyFontProblem) {
    problems.push(bodyFontProblem);
  }
  if (style.headingFontFamily !== undefined) {
    const headingFontProblem = checkFont(
      style.headingFontFamily,
      "headingFontFamily",
      "style",
      approvedFonts
    );
    if (headingFontProblem) {
      problems.push(headingFontProblem);
    }
  }
  return problems;
};

const SELF_HOSTED_SOCIAL_ICONS_CODE = "brand-self-hosted-social-icons";
const SELF_HOSTED_SOCIAL_ICONS_TITLE = "Default jsDelivr social icon CDN";

const readImgAttrNameEnd = (lower: string, start: number): number => {
  let index = start;
  while (
    index < lower.length &&
    !isHtmlWhitespace(lower[index]) &&
    lower[index] !== "=" &&
    lower[index] !== ">" &&
    lower[index] !== "/"
  ) {
    index += 1;
  }
  return index;
};

const readImgAttrValue = (
  source: string,
  start: number
): { readonly nextIndex: number; readonly value: string } | null => {
  const quote = source[start];
  if (quote === '"' || quote === "'") {
    const closeIndex = source.indexOf(quote, start + 1);
    if (closeIndex === -1) {
      return null;
    }
    return {
      nextIndex: closeIndex + 1,
      value: source.slice(start + 1, closeIndex),
    };
  }
  let index = start;
  while (
    index < source.length &&
    !isHtmlWhitespace(source[index]) &&
    source[index] !== ">"
  ) {
    index += 1;
  }
  let value = source.slice(start, index);
  if (source[index] === ">" && value.endsWith("/")) {
    value = value.slice(0, -1);
  }
  return { nextIndex: index, value };
};

const scanImgTagSrc = (
  source: string,
  lower: string,
  start: number
): {
  readonly closed: boolean;
  readonly nextIndex: number;
  readonly src?: string;
} => {
  let index = start;
  let src: string | undefined;

  while (index < lower.length) {
    index = skipHtmlWhitespace(lower, index);
    if (index >= lower.length) {
      return { closed: false, nextIndex: lower.length };
    }
    if (lower[index] === ">") {
      return {
        closed: true,
        nextIndex: index + 1,
        ...(src === undefined ? {} : { src }),
      };
    }
    if (lower[index] === "/") {
      index += 1;
      continue;
    }
    const nameEnd = readImgAttrNameEnd(lower, index);
    if (nameEnd === index) {
      index += 1;
      continue;
    }
    const attrName = lower.slice(index, nameEnd);
    index = skipHtmlWhitespace(lower, nameEnd);
    if (lower[index] !== "=") {
      continue;
    }
    const parsed = readImgAttrValue(
      source,
      skipHtmlWhitespace(lower, index + 1)
    );
    if (!parsed) {
      return { closed: false, nextIndex: lower.length };
    }
    if (attrName === "src" && src === undefined) {
      src = parsed.value;
    }
    index = parsed.nextIndex;
  }

  return { closed: false, nextIndex: lower.length };
};

const countDefaultSocialIconImgs = (rawHtml: string | undefined): number => {
  if (rawHtml === undefined || rawHtml === "") {
    return 0;
  }
  const cleaned = stripNonRenderedHtmlElements(rawHtml);
  const lower = asciiLowerCase(cleaned);
  let count = 0;
  let cursor = 0;

  while (cursor < lower.length) {
    const tagStart = lower.indexOf("<img", cursor);
    if (tagStart === -1) {
      break;
    }
    if (!isTagNameBoundary(lower[tagStart + 4])) {
      cursor = tagStart + 4;
      continue;
    }
    const scanned = scanImgTagSrc(cleaned, lower, tagStart + 4);
    cursor = scanned.nextIndex;
    if (scanned.closed && scanned.src !== undefined) {
      const decoded = decodeHtmlAttributeEntities(scanned.src).trim();
      if (isMailquiltJsDelivrIconUrl(decoded)) {
        count += 1;
      }
    }
  }
  return count;
};

const htmlUsesDefaultSocialIcons = (
  renderedHtml: string | undefined
): boolean => countDefaultSocialIconImgs(renderedHtml) > 0;

export interface SelfHostedSocialIconsContext {
  readonly hasSuppliedHtml?: boolean | undefined;
  readonly renderedHtml?: string | undefined;
  readonly socialIconsUrl?: string | undefined;
}

const socialBlocksUseDefaultCdn = (
  context: SelfHostedSocialIconsContext | undefined,
  htmlBlockJsDelivrImgs: number
): boolean => {
  const configuredUrl = context?.socialIconsUrl;
  const hasExplicitUrl =
    configuredUrl !== undefined && configuredUrl.trim() !== "";
  if (hasExplicitUrl && isMailquiltJsDelivrIconUrl(configuredUrl)) {
    return true;
  }
  const renderedHtml = context?.renderedHtml;
  const hasNonEmptySuppliedHtml =
    context?.hasSuppliedHtml === true &&
    renderedHtml !== undefined &&
    renderedHtml.trim() !== "";
  if (!hasExplicitUrl && !hasNonEmptySuppliedHtml) {
    return isDefaultSocialIconsUrl(configuredUrl);
  }
  return countDefaultSocialIconImgs(renderedHtml) > htmlBlockJsDelivrImgs;
};

/**
 * Evaluates opt-in `brand.requireSelfHostedSocialIcons` advisories against a
 * `BlocksDocument` (both Social Blocks and raw `html` blocks).
 */
export const collectSelfHostedSocialIconAdvisories = (
  document: BlocksDocument,
  brand: BrandCheckOptions,
  socialIconsContext?: SelfHostedSocialIconsContext
): Problem[] => {
  if (brand.requireSelfHostedSocialIcons !== true) {
    return [];
  }
  const problems: Problem[] = [];
  const linkedSocialBlocks: {
    readonly blockId: string;
    readonly columnId: string;
    readonly rowId: string;
  }[] = [];
  let htmlBlockJsDelivrImgs = 0;

  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (block.type === "html") {
          const hits = countDefaultSocialIconImgs(block.props.html);
          if (hits > 0) {
            htmlBlockJsDelivrImgs += hits;
            problems.push({
              blockId: block.id,
              code: "custom-rule",
              columnId: column.id,
              customCode: SELF_HOSTED_SOCIAL_ICONS_CODE,
              field: "html",
              message:
                "HTML block loads Social Block icons from jsDelivr by default. Copy the PNGs with `mailquilt-editor copy-icons <dir>` and host them yourself.",
              rowId: row.id,
              severity: "advisory",
              title: SELF_HOSTED_SOCIAL_ICONS_TITLE,
            });
          }
        } else if (
          block.type === "social" &&
          block.props.links.some((link) => link.url !== undefined)
        ) {
          linkedSocialBlocks.push({
            blockId: block.id,
            columnId: column.id,
            rowId: row.id,
          });
        }
      }
    }
  }

  if (
    linkedSocialBlocks.length > 0 &&
    socialBlocksUseDefaultCdn(socialIconsContext, htmlBlockJsDelivrImgs)
  ) {
    for (const target of linkedSocialBlocks) {
      problems.push({
        blockId: target.blockId,
        code: "custom-rule",
        columnId: target.columnId,
        customCode: SELF_HOSTED_SOCIAL_ICONS_CODE,
        field: "links",
        message:
          "Social Block icons load from jsDelivr by default. Copy the PNGs with `mailquilt-editor copy-icons <dir>` and pass `socialIconsUrl` to self-host them.",
        rowId: target.rowId,
        severity: "advisory",
        title: SELF_HOSTED_SOCIAL_ICONS_TITLE,
      });
    }
  }

  return problems;
};

/**
 * Evaluates opt-in `brand.requireSelfHostedSocialIcons` advisories against an
 * `HtmlDocument`.
 */
export const collectHtmlSelfHostedSocialIconAdvisories = (
  brand: BrandCheckOptions,
  renderedHtml: string | undefined
): Problem[] => {
  if (
    brand.requireSelfHostedSocialIcons !== true ||
    !htmlUsesDefaultSocialIcons(renderedHtml)
  ) {
    return [];
  }
  return [
    {
      code: "custom-rule",
      customCode: SELF_HOSTED_SOCIAL_ICONS_CODE,
      field: "html",
      message:
        "Email HTML loads Social Block icons from jsDelivr by default. Copy the PNGs with `mailquilt-editor copy-icons <dir>` and pass `socialIconsUrl` to self-host them.",
      severity: "advisory",
      title: SELF_HOSTED_SOCIAL_ICONS_TITLE,
    },
  ];
};

/**
 * Evaluates all host-configured Brand Check guardrails against a loaded document.
 */
export const collectBrandProblems = (
  document: BlocksDocument,
  brand: BrandCheckOptions,
  links: readonly ExtractedLinkLocation[],
  extractTexts: (value: unknown) => string[],
  subject?: string,
  customBlocks?: ReadonlyMap<string, CustomBlockDefinition>
): Problem[] => {
  const { rows, settings } = document;
  const style = settings.style ?? {};
  return [
    ...collectBrandColorProblems(settings, style, rows, brand.colors),
    ...collectBrandFontProblems(settings, style, brand.fonts),
    ...collectDisallowedWordProblems(
      document,
      brand.disallowedWords,
      extractTexts,
      subject,
      customBlocks
    ),
    ...collectAllowedDomainProblems(links, brand.allowedLinkDomains),
  ];
};

/** Evaluates Brand Check disallowed words and allowed link domains against an `HtmlDocument`. */
export const collectHtmlBrandProblems = (
  preheader: string | undefined,
  renderedText: string,
  brand: BrandCheckOptions,
  links: readonly ExtractedLinkLocation[],
  subject?: string
): Problem[] => {
  const problems: Problem[] = [];
  const wordMatchers = (brand.disallowedWords ?? [])
    .map((phrase) => ({
      matcher: compileWordMatcher(phrase),
      phrase: phrase.trim(),
    }))
    .filter(
      (entry): entry is { readonly matcher: RegExp; readonly phrase: string } =>
        entry.matcher !== undefined
    );
  if (subject && subject.trim() !== "") {
    for (const { matcher, phrase } of wordMatchers) {
      if (matcher.test(subject)) {
        problems.push({
          brand: { actual: phrase, kind: "word", target: "settings" },
          code: "brand-word",
          field: "subject",
          message: `Subject contains restricted phrase “${phrase}”.`,
        });
      }
    }
  }
  if (preheader && preheader.trim() !== "") {
    for (const { matcher, phrase } of wordMatchers) {
      if (matcher.test(preheader)) {
        problems.push({
          brand: { actual: phrase, kind: "word", target: "settings" },
          code: "brand-word",
          field: "preheader",
          message: `Preheader contains restricted phrase “${phrase}”.`,
        });
      }
    }
  }
  for (const { matcher, phrase } of wordMatchers) {
    if (matcher.test(renderedText)) {
      problems.push({
        brand: { actual: phrase, kind: "word", target: "settings" },
        code: "brand-word",
        field: "html",
        message: `Contains restricted phrase “${phrase}”.`,
      });
    }
  }
  problems.push(
    ...collectAllowedDomainProblems(links, brand.allowedLinkDomains)
  );
  return problems;
};
