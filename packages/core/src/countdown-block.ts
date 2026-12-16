import * as v from "valibot";

import { contrastRatio, parseColor, relativeLuminance } from "./color.js";
import { defineCustomBlock } from "./custom-blocks.js";
import type {
  CustomBlockCheckProblem,
  CustomBlockDefinition,
  PublicSettingsField,
} from "./custom-blocks.js";
import { imageSrcSchema, isAllowedImageSrc, MERGE_TAG } from "./rich-text.js";
import { describeIssues } from "./validation.js";
import { colorSchema } from "./value-schemas.js";

/** Visual style of a Countdown Block. */
export type CountdownStyle = "boxed" | "minimal" | "pill";

/** Data props stored inside a Countdown Custom Block (`customType: "countdown"`). */
export interface CountdownBlockProps {
  targetDate: string;
  label?: string | undefined;
  expiredMessage?: string | undefined;
  imageUrl?: string | undefined;
  style?: CountdownStyle | undefined;
  backgroundColor?: string | undefined;
  digitColor?: string | undefined;
  labelColor?: string | undefined;
}

const ISO_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/u;

const EXACT_MERGE_TAG = new RegExp(`^${MERGE_TAG.source}$`, "u");

const isValidTargetDate = (value: string): boolean => {
  const trimmed = value.trim();
  if (EXACT_MERGE_TAG.test(trimmed)) {
    return true;
  }
  return (
    ISO_DATETIME_PATTERN.test(trimmed) && !Number.isNaN(Date.parse(trimmed))
  );
};

const countdownPropsSchema = v.strictObject({
  backgroundColor: v.optional(colorSchema),
  digitColor: v.optional(colorSchema),
  expiredMessage: v.optional(v.string()),
  imageUrl: v.optional(imageSrcSchema),
  label: v.optional(v.string()),
  labelColor: v.optional(colorSchema),
  style: v.optional(v.picklist(["boxed", "minimal", "pill"])),
  targetDate: v.pipe(
    v.string(),
    v.check(
      isValidTargetDate,
      "Target date must be a valid ISO 8601 date/time or a Merge Tag"
    )
  ),
});

const COUNTDOWN_DEFAULTS = {
  backgroundColor: "#14161a",
  digitColor: "#ffffff",
  expiredMessage: "Offer ended",
  label: "Offer ends in",
  labelColor: "#52525b",
  style: "boxed" as const,
  targetDate: "2026-12-31T23:59:59Z",
};

const COUNTDOWN_FIELDS: readonly PublicSettingsField[] = [
  {
    description: "ISO 8601 date and time (UTC or with timezone offset).",
    key: "targetDate",
    label: "Target date",
    required: true,
    type: "datetime",
  },
  {
    default: COUNTDOWN_DEFAULTS.label,
    key: "label",
    label: "Label",
    placeholder: "Offer ends in",
    type: "text",
  },
  {
    default: COUNTDOWN_DEFAULTS.expiredMessage,
    key: "expiredMessage",
    label: "Expired message",
    placeholder: "Offer ended",
    type: "text",
  },
  {
    description:
      "Optional dynamic countdown GIF endpoint URL. Overrides static tiles.",
    key: "imageUrl",
    label: "Dynamic image URL",
    type: "image",
  },
  {
    default: COUNTDOWN_DEFAULTS.style,
    key: "style",
    label: "Style",
    options: [
      { label: "Boxed", value: "boxed" },
      { label: "Minimal", value: "minimal" },
      { label: "Pill", value: "pill" },
    ],
    type: "select",
  },
  {
    default: COUNTDOWN_DEFAULTS.backgroundColor,
    key: "backgroundColor",
    label: "Tile background",
    type: "color",
  },
  {
    default: COUNTDOWN_DEFAULTS.digitColor,
    key: "digitColor",
    label: "Digit color",
    type: "color",
  },
  {
    default: COUNTDOWN_DEFAULTS.labelColor,
    key: "labelColor",
    label: "Label color",
    type: "color",
  },
];

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const pad2 = (value: number) =>
  String(Math.max(0, Math.floor(value))).padStart(2, "0");

const computeRemaining = (targetDate: string, nowMs: number) => {
  const targetMs = Date.parse(targetDate);
  if (Number.isNaN(targetMs)) {
    return {
      expired: false,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return {
      expired: true,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { expired: false, parts: { days, hours, minutes, seconds } };
};

const renderImageCountdown = (
  imageUrl: string,
  label: string | undefined,
  targetDate: string,
  labelColor: string,
  fontFamily: string
) => {
  const trimmedLabel = label?.trim() ?? "";
  const alt = trimmedLabel
    ? `${trimmedLabel} (${targetDate})`
    : `Countdown ending ${targetDate}`;
  const captionRow = trimmedLabel
    ? `<tr><td align="center" style="padding:0 0 8px 0;font-family:${escapeHtml(fontFamily)};font-size:13px;line-height:18px;color:${escapeHtml(labelColor)};">${escapeHtml(trimmedLabel)}</td></tr>`
    : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tbody>${captionRow}<tr><td align="center"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(alt)}" style="display:block;max-width:100%;height:auto;border:0;margin:0 auto;" /></td></tr></tbody></table>`;
};

const renderBoxedTiles = (
  units: readonly { label: string; value: string }[],
  bg: string,
  digitColor: string,
  labelColor: string,
  fontFamily: string
) => {
  const cells = units
    .map(
      ({ label, value }) =>
        `<td align="center" valign="top" style="padding:0 6px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tbody><tr><td align="center" style="background-color:${escapeHtml(bg)};color:${escapeHtml(digitColor)};border-radius:6px;padding:10px 14px;font-family:${escapeHtml(fontFamily)};font-size:24px;font-weight:700;line-height:28px;min-width:44px;">${escapeHtml(value)}</td></tr><tr><td align="center" style="padding:6px 0 0 0;font-family:${escapeHtml(fontFamily)};font-size:11px;line-height:14px;letter-spacing:0.06em;text-transform:uppercase;color:${escapeHtml(labelColor)};">${escapeHtml(label)}</td></tr></tbody></table></td>`
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tbody><tr>${cells}</tr></tbody></table>`;
};

const renderMinimalTiles = (
  units: readonly { label: string; value: string }[],
  digitColor: string,
  labelColor: string,
  fontFamily: string
) => {
  const cells = units
    .flatMap(({ label, value }, index) => {
      const unitCell = `<td align="center" valign="top" style="padding:0 6px;"><div style="font-family:${escapeHtml(fontFamily)};font-size:24px;font-weight:700;line-height:28px;color:${escapeHtml(digitColor)};">${escapeHtml(value)}</div><div style="padding-top:4px;font-family:${escapeHtml(fontFamily)};font-size:11px;line-height:14px;letter-spacing:0.06em;text-transform:uppercase;color:${escapeHtml(labelColor)};">${escapeHtml(label)}</div></td>`;
      const colonCell = `<td align="center" valign="top" style="padding:0 2px;font-family:${escapeHtml(fontFamily)};font-size:22px;font-weight:700;line-height:28px;color:${escapeHtml(labelColor)};">:</td>`;
      return index === 0 ? [unitCell] : [colonCell, unitCell];
    })
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tbody><tr>${cells}</tr></tbody></table>`;
};

const renderPillCountdown = (
  units: readonly { label: string; value: string }[],
  bg: string,
  digitColor: string,
  fontFamily: string
) => {
  const summary = units
    .map(({ label, value }) => `${value}${label.charAt(0).toLowerCase()}`)
    .join(" : ");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tbody><tr><td align="center" style="background-color:${escapeHtml(bg)};color:${escapeHtml(digitColor)};border-radius:999px;padding:10px 20px;font-family:${escapeHtml(fontFamily)};font-size:18px;font-weight:700;line-height:24px;letter-spacing:0.04em;">${escapeHtml(summary)}</td></tr></tbody></table>`;
};

const asString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const safeStyle = (value: unknown): CountdownStyle =>
  value === "boxed" || value === "minimal" || value === "pill"
    ? value
    : COUNTDOWN_DEFAULTS.style;

const safeColor = (value: unknown, fallback: string): string =>
  typeof value === "string" && v.is(colorSchema, value) ? value : fallback;

const checkCountdownDigits = (
  props: CountdownBlockProps,
  visualStyle: CountdownStyle,
  surfaceBg: readonly [number, number, number, number],
  defaultTextColor: string
): CustomBlockCheckProblem | undefined => {
  const imageUrl = asString(props.imageUrl)?.trim();
  if (imageUrl) {
    return undefined;
  }
  const bg =
    visualStyle === "minimal"
      ? surfaceBg
      : parseColor(
          asString(props.backgroundColor) ?? COUNTDOWN_DEFAULTS.backgroundColor
        );
  const fg = parseColor(
    asString(props.digitColor) ??
      (visualStyle === "minimal"
        ? defaultTextColor
        : COUNTDOWN_DEFAULTS.digitColor)
  );
  if (!bg || !fg) {
    return undefined;
  }
  // Pill renders 18px bold (< 18.67px / 14pt WCAG large-bold threshold), so it needs 4.5:1.
  const required = visualStyle === "pill" ? 4.5 : 3;
  const ratio = contrastRatio(
    relativeLuminance(fg[0], fg[1], fg[2]),
    relativeLuminance(bg[0], bg[1], bg[2])
  );
  if (ratio >= required) {
    return undefined;
  }
  return {
    code: "low-countdown-contrast",
    field: "digitColor",
    message: `Countdown digits have low contrast (${ratio.toFixed(2)}:1; needs ${required}:1) against their background.`,
  };
};

const checkCountdownLabel = (
  props: CountdownBlockProps,
  surfaceBg: readonly [number, number, number, number]
): CustomBlockCheckProblem | undefined => {
  const label =
    asString(props.label) ??
    (props.label === undefined ? COUNTDOWN_DEFAULTS.label : "");
  if (label.trim() === "") {
    return undefined;
  }
  const labelFg = parseColor(
    asString(props.labelColor) ?? COUNTDOWN_DEFAULTS.labelColor
  );
  if (!labelFg) {
    return undefined;
  }
  const ratio = contrastRatio(
    relativeLuminance(labelFg[0], labelFg[1], labelFg[2]),
    relativeLuminance(surfaceBg[0], surfaceBg[1], surfaceBg[2])
  );
  if (ratio >= 4.5) {
    return undefined;
  }
  return {
    code: "low-countdown-contrast",
    field: "labelColor",
    message: `Countdown label has low contrast (${ratio.toFixed(2)}:1; needs 4.5:1) against the email background.`,
  };
};

/**
 * Built-in Countdown Block dogfooding `defineCustomBlock()`.
 * Renders either a dynamic countdown GIF (`imageUrl`) or an email-client-safe
 * static countdown table (`boxed`, `minimal`, or `pill`).
 */
export const countdownBlock: CustomBlockDefinition<CountdownBlockProps> =
  defineCustomBlock<CountdownBlockProps>({
    category: "Engagement",
    check(props, ctx) {
      const problems: CustomBlockCheckProblem[] = [];
      if (
        typeof props.targetDate !== "string" ||
        !isValidTargetDate(props.targetDate)
      ) {
        problems.push({
          code: "invalid-target-date",
          field: "targetDate",
          message:
            "Countdown targetDate must be a valid ISO 8601 date/time string or Merge Tag.",
        });
      }
      const visualStyle = safeStyle(props.style);
      const surfaceBg =
        parseColor(
          ctx.style.emailBackgroundColor ?? ctx.settings.backgroundColor
        ) ?? ([1, 1, 1, 1] as const);
      const digitProblem = checkCountdownDigits(
        props,
        visualStyle,
        surfaceBg,
        ctx.style.textColor ?? "#14161a"
      );
      if (digitProblem) {
        problems.push(digitProblem);
      }
      const labelProblem = checkCountdownLabel(props, surfaceBg);
      if (labelProblem) {
        problems.push(labelProblem);
      }
      return problems;
    },
    defaults: {
      expiredMessage: COUNTDOWN_DEFAULTS.expiredMessage,
      label: COUNTDOWN_DEFAULTS.label,
      style: COUNTDOWN_DEFAULTS.style,
      targetDate: COUNTDOWN_DEFAULTS.targetDate,
    },
    description:
      "Counts down to a launch, sale, or event deadline using email-safe tiles or a dynamic countdown image.",
    fields: COUNTDOWN_FIELDS,
    icon: "clock",
    label: "Countdown",
    renderHtml(props, ctx) {
      const { fontFamily } = ctx.settings;
      const visualStyle = safeStyle(props.style);
      const bg = safeColor(
        props.backgroundColor,
        COUNTDOWN_DEFAULTS.backgroundColor
      );
      const labelColor = safeColor(
        props.labelColor,
        COUNTDOWN_DEFAULTS.labelColor
      );
      const digitColor = safeColor(
        props.digitColor,
        visualStyle === "minimal"
          ? (ctx.style.textColor ?? "#14161a")
          : COUNTDOWN_DEFAULTS.digitColor
      );
      const label = asString(props.label);
      const targetDate = asString(props.targetDate) ?? "";
      const imageUrl = asString(props.imageUrl)?.trim();

      if (imageUrl && isAllowedImageSrc(imageUrl)) {
        return renderImageCountdown(
          imageUrl,
          label,
          targetDate,
          labelColor,
          fontFamily
        );
      }

      const { expired, parts } = computeRemaining(targetDate, Date.now());
      if (expired) {
        const expiredText =
          asString(props.expiredMessage) ?? COUNTDOWN_DEFAULTS.expiredMessage;
        return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tbody><tr><td align="center" style="font-family:${escapeHtml(fontFamily)};font-size:16px;font-weight:600;line-height:24px;color:${escapeHtml(labelColor)};">${escapeHtml(expiredText)}</td></tr></tbody></table>`;
      }

      const units = [
        { label: "Days", value: pad2(parts.days) },
        { label: "Hours", value: pad2(parts.hours) },
        { label: "Min", value: pad2(parts.minutes) },
        { label: "Sec", value: pad2(parts.seconds) },
      ];

      let inner: string;
      if (visualStyle === "minimal") {
        inner = renderMinimalTiles(units, digitColor, labelColor, fontFamily);
      } else if (visualStyle === "pill") {
        inner = renderPillCountdown(units, bg, digitColor, fontFamily);
      } else {
        inner = renderBoxedTiles(units, bg, digitColor, labelColor, fontFamily);
      }

      const trimmedLabel = label?.trim() ?? "";
      const headingRow = trimmedLabel
        ? `<tr><td align="center" style="padding:0 0 10px 0;font-family:${escapeHtml(fontFamily)};font-size:13px;font-weight:600;line-height:18px;color:${escapeHtml(labelColor)};">${escapeHtml(trimmedLabel)}</td></tr>`
        : "";
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tbody>${headingRow}<tr><td align="center">${inner}</td></tr></tbody></table>`;
    },
    renderText(props) {
      const targetDate = asString(props.targetDate) ?? "";
      const targetMs = Date.parse(targetDate);
      if (!Number.isNaN(targetMs) && targetMs <= Date.now()) {
        return (
          asString(props.expiredMessage) ?? COUNTDOWN_DEFAULTS.expiredMessage
        );
      }
      const trimmedLabel = asString(props.label)?.trim() ?? "";
      return trimmedLabel
        ? `${trimmedLabel}: Ends ${targetDate}`
        : `Ends ${targetDate}`;
    },
    type: "countdown",
    validate(raw) {
      const parsed = v.safeParse(countdownPropsSchema, raw);
      if (!parsed.success) {
        return { ok: false, reason: describeIssues(parsed.issues) };
      }
      return { ok: true, value: parsed.output };
    },
  });

/** Built-in Custom Blocks registered automatically unless overridden by the caller. */
export const BUILTIN_CUSTOM_BLOCKS = [countdownBlock] as const;
