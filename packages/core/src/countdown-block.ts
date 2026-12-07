import * as v from "valibot";

import { contrastRatio, parseColor, relativeLuminance } from "./color.js";
import { defineCustomBlock } from "./custom-blocks.js";
import type {
  CustomBlockCheckProblem,
  CustomBlockDefinition,
  PublicSettingsField,
} from "./custom-blocks.js";
import { imageSrcSchema, MERGE_TAG } from "./rich-text.js";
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

/**
 * Built-in Countdown Block dogfooding `defineCustomBlock()`.
 * Renders either a dynamic countdown GIF (`imageUrl`) or an email-client-safe
 * static countdown table (`boxed`, `minimal`, or `pill`).
 */
export const countdownBlock: CustomBlockDefinition<CountdownBlockProps> =
  defineCustomBlock<CountdownBlockProps>({
    category: "Engagement",
    check(props) {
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
      const visualStyle = props.style ?? COUNTDOWN_DEFAULTS.style;
      if (visualStyle !== "minimal" && props.imageUrl === undefined) {
        const bg = parseColor(
          props.backgroundColor ?? COUNTDOWN_DEFAULTS.backgroundColor
        );
        const fg = parseColor(
          props.digitColor ?? COUNTDOWN_DEFAULTS.digitColor
        );
        if (bg && fg) {
          const ratio = contrastRatio(
            relativeLuminance(fg[0], fg[1], fg[2]),
            relativeLuminance(bg[0], bg[1], bg[2])
          );
          if (ratio < 3) {
            problems.push({
              code: "low-countdown-contrast",
              field: "digitColor",
              message: `Countdown digits have low contrast (${ratio.toFixed(2)}:1) against their tile background.`,
            });
          }
        }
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
      const visualStyle = props.style ?? COUNTDOWN_DEFAULTS.style;
      const bg = props.backgroundColor ?? COUNTDOWN_DEFAULTS.backgroundColor;
      const labelColor = props.labelColor ?? COUNTDOWN_DEFAULTS.labelColor;
      const digitColor =
        props.digitColor ??
        (visualStyle === "minimal"
          ? (ctx.style.textColor ?? "#14161a")
          : COUNTDOWN_DEFAULTS.digitColor);

      if (props.imageUrl !== undefined && props.imageUrl.trim() !== "") {
        return renderImageCountdown(
          props.imageUrl,
          props.label,
          props.targetDate,
          labelColor,
          fontFamily
        );
      }

      const { expired, parts } = computeRemaining(props.targetDate, Date.now());
      if (expired) {
        const expiredText =
          props.expiredMessage ?? COUNTDOWN_DEFAULTS.expiredMessage;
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

      const trimmedLabel = props.label?.trim() ?? "";
      const headingRow = trimmedLabel
        ? `<tr><td align="center" style="padding:0 0 10px 0;font-family:${escapeHtml(fontFamily)};font-size:13px;font-weight:600;line-height:18px;color:${escapeHtml(labelColor)};">${escapeHtml(trimmedLabel)}</td></tr>`
        : "";
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tbody>${headingRow}<tr><td align="center">${inner}</td></tr></tbody></table>`;
    },
    renderText(props) {
      const targetMs = Date.parse(props.targetDate);
      if (!Number.isNaN(targetMs) && targetMs <= Date.now()) {
        return props.expiredMessage ?? COUNTDOWN_DEFAULTS.expiredMessage;
      }
      const trimmedLabel = props.label?.trim() ?? "";
      return trimmedLabel
        ? `${trimmedLabel}: Ends ${props.targetDate}`
        : `Ends ${props.targetDate}`;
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
