import { isRtlLanguage } from "@mailquilt/core";
import type {
  ApplyResult,
  BlocksDocument,
  Command,
  EmailSettings,
  WebFont,
} from "@mailquilt/core";
import {
  blockSettingsFields,
  EMAIL_SETTINGS_FIELDS,
  hexColor,
  MAX_CORNERS,
  parseColor,
} from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import type { ColorPickerController } from "./color-picker.js";
import { closestPlace, findPlace, place } from "./editor-places.js";
import { builtInOf } from "./email-style.js";
import type { StyleKey } from "./email-style.js";
import { renderRefusalAlert } from "./field-controls.js";
import type { EditorFocus } from "./focus.js";
import { shadowRootsUpFrom, roomFor, scaleOf } from "./geometry.js";
import { ICONS } from "./icons.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";
import { fallbackOf, familyOf, webFontOf, withWebFont } from "./web-fonts.js";
import type { FontLoad, HostFont, WebFonts } from "./web-fonts.js";

// Email style sections inside the unified Email Inspector: Colors (delegating
// to the shared color picker), Typography (web-font combobox + compact 2x2
// inline type-size inputs), Button corners, and Direction.

/** How an Email style setting is edited. */
type Kind = "color" | "corners" | "font" | "size";

interface Setting {
  key: StyleKey;
  kind: Kind;
  label: StringId;
  /** What it shows unset, where it falls back to another setting. */
  unset?: StringId;
}

const COLORS: readonly Setting[] = [
  { key: "backgroundColor", kind: "color", label: "style.page" },
  {
    key: "emailBackgroundColor",
    kind: "color",
    label: "style.email",
    unset: "style.sameAsPage",
  },
  { key: "textColor", kind: "color", label: "style.text" },
  { key: "buttonBackgroundColor", kind: "color", label: "style.buttons" },
  {
    key: "linkColor",
    kind: "color",
    label: "style.links",
    unset: "style.sameAsText",
  },
];

const FONTS: readonly Setting[] = [
  {
    key: "headingFontFamily",
    kind: "font",
    label: "style.headings",
    unset: "style.sameAsBody",
  },
  { key: "fontFamily", kind: "font", label: "style.body" },
];

const SIZES: readonly Setting[] = [
  {
    key: "heading1FontSize",
    kind: "size",
    label: "style.heading1",
  },
  {
    key: "heading2FontSize",
    kind: "size",
    label: "style.heading2",
  },
  {
    key: "heading3FontSize",
    kind: "size",
    label: "style.heading3",
  },
  {
    key: "textFontSize",
    kind: "size",
    label: "style.bodyText",
  },
];

const CORNERS_SETTING: Setting = {
  key: "buttonBorderRadius",
  kind: "corners",
  label: "style.corners",
};

const SETTINGS: readonly Setting[] = [
  ...COLORS,
  ...FONTS,
  ...SIZES,
  CORNERS_SETTING,
];

/** Button corners: a pill is rounder than any Button is tall. */
const CORNERS = [
  { drawn: 0, label: "style.square", radius: 0 },
  { drawn: 4, label: "style.rounded", radius: 8 },
  { drawn: 8, label: "style.pill", radius: MAX_CORNERS },
] as const satisfies readonly {
  /** On its tile's 14px bar, so the three look apart. */
  drawn: number;
  label: StringId;
  radius: number;
}[];

type CornerChoice =
  | { custom?: false; drawn: number; label: StringId; radius: number }
  | { custom: true; drawn: number; label: undefined; radius: number };

/** Button corners, plus a 4th choice when the email stores any other radius. */
export const cornerChoices = (
  value: number | undefined
): readonly CornerChoice[] =>
  value === undefined || CORNERS.some(({ radius }) => radius === value)
    ? CORNERS
    : [
        ...CORNERS,
        {
          custom: true,
          drawn: Math.min(8, Math.max(0, Math.round(value / 2))),
          label: undefined,
          radius: value,
        },
      ];

/**
 * The control that takes a setting's focus: its button or input, or for Button
 * corners the one that's picked, or else the first, as a radio group has it.
 */
export const settingAction = (
  key: StyleKey,
  value: number | string | undefined
) => {
  if (key !== CORNERS_SETTING.key) {
    return `style-${key}`;
  }
  return typeof value === "number"
    ? `style-corner-${value}`
    : `style-corner-${CORNERS[0].radius}`;
};

const settingOf = (key: StyleKey) =>
  SETTINGS.find((setting) => setting.key === key);

/** A size typed in its field: empty clears it, and what isn't a number is refused. */
const typedSize = ({ validity, value }: HTMLInputElement) => {
  if (validity.badInput) {
    return Number.NaN;
  }
  return value.trim() === "" ? null : Number(value);
};

const fontOptionId = (index: number) => `style-font-${index}`;

/** Fixed viewport coordinates for the desktop font combobox popover. */
interface Placed {
  bottom?: number;
  left: number;
  maxHeight: number;
  origin: "bottom" | "left" | "right" | "top";
  top?: number;
  width: number;
}

const FONT_POPOVER_HEIGHT = 340;
const FONT_POPOVER_WIDTH = 232;
const FONT_POPOVER_GAP = 8;

/**
 * Places the desktop font combobox beside the Inspector (matching Color
 * popovers) so it never stacks on top of the Inspector card or doubles its
 * scrollbar, falling back to below/above the trigger when horizontal space is
 * tight.
 */
const placeFontPopover = (anchor: HTMLElement): Placed => {
  const box = anchor.getBoundingClientRect();
  const panelEl = closestPlace(anchor, "morePanel") as HTMLElement | null;
  const panelBox = panelEl?.getBoundingClientRect();
  const scaleY =
    panelEl && panelBox ? scaleOf(panelBox.height, panelEl.offsetHeight) : 1;
  const room = roomFor(anchor, scaleY);
  const margin = 12;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 800;
  const width = Math.min(FONT_POPOVER_WIDTH, Math.max(220, vw - 2 * margin));
  const minTop = Math.max(margin, room.top + margin);
  const maxBottom = Math.min(vh - margin, room.bottom - margin);
  const isRtl =
    typeof getComputedStyle === "function" &&
    getComputedStyle(anchor).direction === "rtl";

  if (panelBox) {
    const besideLeft = isRtl
      ? panelBox.right + FONT_POPOVER_GAP
      : panelBox.left - FONT_POPOVER_GAP - width;
    const fitsBeside = isRtl
      ? besideLeft + width <= vw - margin
      : besideLeft >= margin;
    if (fitsBeside) {
      const available = Math.max(160, (maxBottom - minTop) / scaleY);
      const maxHeight = Math.min(FONT_POPOVER_HEIGHT, available);
      const top = Math.max(
        minTop,
        Math.min(box.top - 12 * scaleY, maxBottom - maxHeight * scaleY)
      );
      return {
        left: besideLeft,
        maxHeight,
        origin: isRtl ? "left" : "right",
        top,
        width,
      };
    }
  }

  const preferredLeft = panelBox
    ? panelBox.left + (panelBox.width - width) / 2
    : box.left;
  const left = Math.max(margin, Math.min(preferredLeft, vw - width - margin));
  const below = Math.max(0, (maxBottom - box.bottom) / scaleY - 4);
  const above = Math.max(0, (box.top - minTop) / scaleY - 4);
  if (below >= FONT_POPOVER_HEIGHT || below >= above) {
    return {
      left,
      maxHeight: Math.min(FONT_POPOVER_HEIGHT, below),
      origin: "top",
      top: box.bottom + 4,
      width,
    };
  }
  return {
    bottom: Math.max(margin, vh - box.top + 4),
    left,
    maxHeight: Math.min(FONT_POPOVER_HEIGHT, above),
    origin: "bottom",
    width,
  };
};

/** The email's own settings, which always have a value, rather than Email style's. */
const isEmailSetting = (
  key: StyleKey
): key is "backgroundColor" | "fontFamily" =>
  key === "backgroundColor" || key === "fontFamily";

const valueOf = (key: StyleKey, settings: EmailSettings) =>
  isEmailSetting(key) ? settings[key] : settings.style?.[key];

/** Sets a value, or with `null`, clears it back to the built-in look. */
const setCommand = (key: StyleKey, value: number | string | null): Command =>
  isEmailSetting(key)
    ? { settings: { [key]: value }, type: "updateEmailSettings" }
    : { style: { [key]: value }, type: "updateEmailStyle" };

interface Font {
  label: string;
  value: string | null;
  web?: WebFont | undefined;
  fallback?: string | undefined;
}

const SPINNER = html`<span aria-hidden="true" class="spinner"></span>`;

const LOAD_MARKS: Record<FontLoad, unknown> = {
  failed: ICONS.alert,
  loaded: nothing,
  loading: SPINNER,
};

/** The system fonts, as the email's font has always offered them. */
const SYSTEM_FONTS = (() => {
  const field = EMAIL_SETTINGS_FIELDS.find(({ key }) => key === "fontFamily");
  return field?.type === "select"
    ? field.options.map(({ labelId, value }) => ({
        label: labelId as StringId,
        value: String(value),
      }))
    : [];
})();

/** The limits of a font size, as core checks them for a Text Block's. */
const FONT_SIZE_LIMITS = (() => {
  const field = blockSettingsFields({
    props: { content: { content: [{ type: "paragraph" }], type: "doc" } },
    type: "text",
  }).find(({ key }) => key === "fontSize");
  return field?.type === "number"
    ? { max: field.max, min: field.min }
    : { max: undefined, min: 1 };
})();

/** A font's name, as its list names it, or else its first family. */
const fontName = (value: string, text: Text) => {
  const known = SYSTEM_FONTS.find((font) => font.value === value);
  return known
    ? text(known.label)
    : (value.split(",")[0] ?? value).trim().replaceAll(/^["']|["']$/gu, "");
};

/** Formats a color for display, keeping non-opaque RGBA alpha intact. */
const formatColor = (value: string) => {
  const parsed = parseColor(value);
  if (parsed && parsed[3] < 1) {
    return value.trim();
  }
  return (hexColor(value) ?? value).toUpperCase();
};

/** A value as the Inspector writes it. */
const shown = (kind: Kind, value: number | string, text: Text) => {
  switch (kind) {
    case "color": {
      return formatColor(String(value));
    }
    case "size": {
      return text("style.pixels", { value: String(value) });
    }
    case "corners": {
      const corner = CORNERS.find(({ radius }) => radius === value);
      return corner
        ? text(corner.label)
        : text("style.pixels", { value: String(value) });
    }
    default: {
      return fontName(String(value), text);
    }
  }
};

/** What a setting shows: its value, or "Default" and what it is until set. */
const shownSetting = (
  setting: Setting,
  settings: EmailSettings,
  text: Text
) => {
  const value = valueOf(setting.key, settings);
  if (value !== undefined) {
    return { isDefault: false, words: shown(setting.kind, value, text) };
  }
  const builtIn = builtInOf(setting.key);
  return {
    isDefault: true,
    words: setting.unset
      ? text(setting.unset)
      : shown(setting.kind, builtIn ?? "", text),
  };
};

/** The color a swatch shows: the value, or what the email shows without one. */
const swatchOf = (key: StyleKey, settings: EmailSettings): string => {
  const value = valueOf(key, settings);
  if (value !== undefined) {
    return String(value);
  }
  if (key === "emailBackgroundColor") {
    return settings.backgroundColor;
  }
  if (key === "linkColor") {
    return swatchOf("textColor", settings);
  }
  return String(builtInOf(key) ?? "");
};

export const stylePanelStyles = css`
  .style-section {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 14px 14px;
  }

  .style-section h3 {
    align-items: baseline;
    color: var(--mq-color-text);
    display: flex;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    gap: var(--mq-space-2);
    justify-content: space-between;
    margin: 0 0 6px;
  }

  .style-muted {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 400;
  }

  .style-link {
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-accent-strong);
    cursor: pointer;
    font: inherit;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    margin: -4px -6px;
    min-height: 24px;
    padding: 4px 6px;
    transition:
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .style-link:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .style-link:hover {
      background: var(--mq-color-accent-soft);
    }
  }

  .style-link:disabled {
    cursor: default;
    opacity: 0.5;
  }

  .style-setting {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font: inherit;
    font-size: var(--mq-font-size);
    gap: var(--mq-space-2);
    justify-content: space-between;
    margin-inline: -6px;
    min-height: 32px;
    padding: 4px 6px;
    text-align: start;
    transition: background-color 120ms ease;
    width: calc(100% + 12px);
  }

  .app[data-phone] .style-setting {
    min-height: 44px;
    padding: 6px 8px;
  }

  .style-setting:disabled {
    cursor: default;
    opacity: 0.55;
  }

  @media (hover: hover) and (pointer: fine) {
    .style-setting:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
    }
  }

  .style-setting[aria-expanded="true"],
  .style-setting[data-marked] {
    background: var(--mq-color-accent-soft);
  }

  .style-setting[aria-expanded="true"] {
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--mq-color-accent) 45%, transparent);
  }

  .style-value {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    min-width: 0;
  }

  .style-value .words {
    color: var(--mq-color-text);
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .style-default {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 400;
  }

  .style-swatch {
    border-radius: 5px;
    box-shadow: var(--_mq-swatch-edge);
    flex: none;
    height: 18px;
    width: 18px;
  }

  .app[data-phone] .style-swatch {
    height: 22px;
    width: 22px;
  }

  .style-font {
    max-width: 170px;
  }

  .style-font .icon {
    color: var(--mq-color-text-muted);
    flex: none;
    height: 14px;
    width: 14px;
  }

  .style-setting[data-failed] {
    box-shadow: inset 0 0 0 1px var(--mq-color-danger);
  }

  .style-font[data-failed] > .icon:first-child {
    color: var(--mq-color-danger);
  }

  .style-note {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    line-height: 1.35;
    margin: 2px 0 6px;
  }

  .style-note.failed {
    color: var(--mq-color-danger);
  }

  .style-note .icon {
    flex: none;
    height: 14px;
    width: 14px;
  }

  /* Compact 2x2 inline type scale (H1, H2, H3, Body) */
  .style-size-grid {
    display: grid;
    gap: 8px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-block-start: 8px;
  }

  .style-size-cell {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .style-size-cell label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .style-size-cell .unit-field {
    direction: ltr;
    position: relative;
  }

  .style-size-cell input {
    -moz-appearance: textfield;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font: inherit;
    font-size: var(--mq-font-size);
    font-variant-numeric: tabular-nums;
    height: var(--_mq-ctrl-h-input);
    padding: 0 28px 0 8px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  .style-size-cell input::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  @media (hover: hover) and (pointer: fine) {
    .style-size-cell input:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .app[data-phone] .style-size-cell input {
    font-size: 16px;
    height: 40px;
  }

  .style-size-cell input::-webkit-inner-spin-button,
  .style-size-cell input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .style-size-cell input:focus {
    background-color: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .style-size-cell input[aria-invalid="true"] {
    border-color: var(--mq-color-danger);
  }

  .style-size-cell input:disabled {
    background: var(--mq-color-surface-muted);
    color: var(--mq-color-text-muted);
    cursor: not-allowed;
  }

  .style-size-cell .unit {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    inset-block: 0;
    inset-inline-end: 8px;
    line-height: var(--_mq-ctrl-h-input);
    pointer-events: none;
    position: absolute;
  }

  .app[data-phone] .style-size-cell .unit {
    line-height: 40px;
  }

  /* Inline Button corners radio tiles */
  .style-corners {
    display: grid;
    gap: 6px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .style-corners.four {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .style-corner {
    align-items: center;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    font-size: var(--mq-font-size-small);
    gap: 5px;
    min-height: 48px;
    padding: 8px 6px 6px;
    position: relative;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .style-corner input {
    inset: 0;
    margin: 0;
    opacity: 0;
    position: absolute;
  }

  .style-corner:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .style-corner:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .style-corner:has(input:checked) {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-accent-strong);
    font-weight: 600;
  }

  .style-corner:has(input:focus-visible) {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .style-corner:has(input:disabled) {
    cursor: default;
    opacity: 0.55;
  }

  .style-corner .tile {
    display: flex;
    height: 14px;
    justify-content: center;
    width: 34px;
  }

  .style-corner .tile i {
    background: currentColor;
    display: block;
    height: 100%;
    opacity: 0.85;
    width: 100%;
  }

  /* Direction segmented control inside Layout & Inbox */
  .style-direction {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .style-direction-label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .style-direction-segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
    width: 100%;
  }

  .style-direction-segments .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    flex: 1 1 0;
    height: calc(var(--_mq-ctrl-h-input, 30px) - 4px);
    justify-content: center;
  }

  .app[data-phone] .style-direction-segments .segment {
    height: auto;
    min-height: 36px;
  }

  /* Font combobox popover (fixed on desktop, modal sheet on phone) */
  .style-popover.font:not(dialog) {
    background: var(--_mq-surface-raised);
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 8px;
    position: fixed;
    transform-origin: top center;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    z-index: var(--_mq-layer-popover);

    @starting-style {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .style-popover.font:not(dialog)[data-origin="bottom"] {
    transform-origin: bottom center;
  }

  .style-popover.font:not(dialog)[data-origin="left"] {
    transform-origin: top left;
  }

  .style-popover.font:not(dialog)[data-origin="right"] {
    transform-origin: top right;
  }

  .style-popover.font:not(dialog)[data-instant] {
    transition-duration: 0ms;
  }

  dialog.sheet.style-popover.font .sheet-body {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .style-popover .font-search {
    align-items: center;
    display: flex;
    flex: none;
    margin-block-end: 6px;
    position: relative;
  }

  .style-popover .font-search .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    inset-inline-start: 8px;
    pointer-events: none;
    position: absolute;
    width: 14px;
  }

  .style-popover .font-search input {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    font: inherit;
    height: var(--_mq-ctrl-h-input);
    padding-inline: 28px 8px;
    width: 100%;
  }

  dialog.sheet.style-popover .font-search input {
    font-size: 16px;
    height: 40px;
  }

  .style-popover .font-search input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .style-popover .font-list {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 1px;
    min-height: 0;
    overflow-y: auto;
    padding: 1px 2px 1px 0;
    /* Positioned so option.offsetTop in sync() is measured from this scroll container. */
    position: relative;
  }

  .style-popover .font-group {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-weight: 600;
    padding: 6px 8px 2px;
  }

  .style-popover .font-option {
    align-items: center;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    gap: 6px;
    justify-content: space-between;
    min-height: var(--_mq-ctrl-h-sm);
    padding: 4px 8px;
  }

  dialog.sheet.style-popover .font-option {
    min-height: 44px;
    padding: 8px 10px;
  }

  .style-popover .font-option[data-active] {
    background: var(--mq-color-surface-hover);
  }

  @media (hover: hover) and (pointer: fine) {
    .style-popover .font-option:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .style-popover .font-option[aria-selected="true"] {
    background: var(--mq-color-accent-soft);
    color: var(--mq-color-accent-strong);
  }

  .style-popover .font-option .name {
    display: block;
    font-size: var(--mq-font-size);
    font-weight: 500;
    line-height: 1.3;
  }

  .style-popover .font-option small {
    color: var(--mq-color-text-muted);
    display: block;
    font-size: var(--_mq-font-size-tag);
    font-weight: 400;
    line-height: 1.3;
    margin-top: 1px;
  }

  .style-popover .font-option .icon {
    color: var(--mq-color-accent-strong);
    flex: none;
    height: 14px;
    width: 14px;
  }

  .style-popover .font-none {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin: 12px 8px;
    text-align: center;
  }

  @media (forced-colors: active) {
    .style-corner:has(input:checked) {
      border-color: Highlight;
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    .style-corner .tile i {
      background: CanvasText;
      forced-color-adjust: none;
    }

    .style-popover .font-option[aria-selected="true"],
    .style-popover .font-option[data-active] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

/** State of the open Font combobox popover. */
interface OpenFont {
  active: number;
  instant: boolean;
  key: "fontFamily" | "headingFontFamily";
  placed: Placed;
  query: string;
}

export interface StylePanelHost {
  apply: (command: Command, mergeKey?: string) => ApplyResult | undefined;
  colorPicker?: () => ColorPickerController;
  email?: () => BlocksDocument | undefined;
  focus: Pick<EditorFocus, "focusWhenRendered">;
  fonts: () => readonly HostFont[];
  requestUpdate: () => void;
  text: Text;
  webFonts: Pick<WebFonts, "load" | "retry">;
}

export interface StyleSectionsView {
  email: BlocksDocument;
  phone: boolean;
  readOnly?: boolean | undefined;
}

export const createStylePanel = ({
  apply,
  colorPicker,
  email: getEmail,
  focus,
  fonts: hostFonts,
  requestUpdate,
  text,
  webFonts,
}: StylePanelHost) => {
  let openFont: OpenFont | undefined;
  let activeColorKey: StyleKey | undefined;
  let focusoutTimer: ReturnType<typeof setTimeout> | undefined;
  let positionCleanup: (() => void) | undefined;
  const sizeDrafts = new Map<
    StyleKey,
    { badInput: boolean; refusals: number; typed: string }
  >();
  let email: BlocksDocument | undefined;
  let phone = false;

  const currentEmail = () => getEmail?.() ?? email;

  const stopPositionTracking = () => {
    positionCleanup?.();
    positionCleanup = undefined;
  };

  const closeFont = (returnFocus: boolean) => {
    stopPositionTracking();
    if (!openFont) {
      return;
    }
    clearTimeout(focusoutTimer);
    focusoutTimer = undefined;
    const { key } = openFont;
    openFont = undefined;
    if (returnFocus) {
      focus.focusWhenRendered({ action: `style-${key}`, on: "style" });
    }
    requestUpdate();
  };

  const startPositionTracking = (anchor: HTMLElement) => {
    stopPositionTracking();
    if (
      phone ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return;
    }
    const root = anchor.getRootNode?.();
    const shadowRoot =
      typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot
        ? root
        : undefined;
    const queryRoot =
      shadowRoot ??
      (typeof Document !== "undefined" && root instanceof Document
        ? root
        : undefined);
    const syncPosition = () => {
      if (!openFont || phone) {
        stopPositionTracking();
        return;
      }
      const body = queryRoot ? findPlace(queryRoot, "styleBody") : null;
      if (!body) {
        closeFont(false);
        return;
      }
      reposition(body);
    };
    const scrollRoots: EventTarget[] = [
      window,
      ...(shadowRoot ? shadowRootsUpFrom(shadowRoot) : []),
    ];
    for (const target of scrollRoots) {
      target.addEventListener("scroll", syncPosition, {
        capture: true,
        passive: true,
      });
    }
    window.addEventListener("resize", syncPosition, { passive: true });
    positionCleanup = () => {
      for (const target of scrollRoots) {
        target.removeEventListener("scroll", syncPosition, { capture: true });
      }
      window.removeEventListener("resize", syncPosition);
    };
  };

  const set = (
    key: StyleKey,
    value: number | string | null,
    mergeKey?: string
  ) => apply(setCommand(key, value), mergeKey);

  const toggleFont = (
    key: "fontFamily" | "headingFontFamily",
    anchor: HTMLElement,
    fromKeyboard: boolean
  ) => {
    colorPicker?.().close(false);
    if (openFont?.key === key) {
      closeFont(true);
      return;
    }
    openFont = {
      active: -1,
      instant: fromKeyboard,
      key,
      placed: placeFontPopover(anchor),
      query: "",
    };
    startPositionTracking(anchor);
    focus.focusWhenRendered({ on: "style" });
    requestUpdate();
  };

  const openColor = (
    setting: Setting,
    settings: EmailSettings,
    anchor: HTMLElement,
    fromKeyboard: boolean
  ) => {
    const picker = colorPicker?.();
    if (!picker) {
      return;
    }
    closeFont(false);
    const { key } = setting;
    const pickerId = `style-color:${key}`;
    if (picker.isOpenFor(pickerId)) {
      picker.close(fromKeyboard);
      return;
    }
    const rawValue = valueOf(key, settings);
    const builtIn = builtInOf(key);
    const clearLabel = isEmailSetting(key)
      ? undefined
      : text("style.useDefault", {
          value:
            builtIn === undefined
              ? text(setting.unset ?? "style.default")
              : shown("color", builtIn, text),
        });
    activeColorKey = key;
    picker.open({
      allowEmpty: !isEmailSetting(key),
      clearLabel,
      fromKeyboard,
      id: pickerId,
      label: text(setting.label),
      onClose: () => {
        if (activeColorKey === key) {
          activeColorKey = undefined;
          requestUpdate();
        }
      },
      onCommit: (nextColor, mergeKey) => {
        set(key, nextColor === "" ? null : nextColor, mergeKey);
      },
      opener: anchor,
      showBackOnPhone: true,
      solid: key === "buttonBackgroundColor",
      unsetColor: swatchOf(key, settings),
      value: typeof rawValue === "string" ? rawValue : "",
    });
    requestUpdate();
  };

  // ---------- Fonts ----------

  const fontsFor = (key: StyleKey, settings: EmailSettings) => {
    const current = valueOf(key, settings);
    const yours: Font[] = hostFonts().map((font) => ({
      fallback: fallbackOf(familyOf(font)),
      label: font.name,
      value: familyOf(font),
      web: font,
    }));
    const system: Font[] = SYSTEM_FONTS.map(({ label, value }) => ({
      label: text(label),
      value,
    }));
    if (
      typeof current === "string" &&
      ![...yours, ...system].some(({ value }) => value === current)
    ) {
      const web = webFontOf(current, settings.fonts);
      (web ? yours : system).push({
        fallback: fallbackOf(current),
        label: fontName(current, text),
        value: current,
        web,
      });
    }
    const query = openFont?.query.trim().toLowerCase() ?? "";
    const matches = ({ label }: Font) => label.toLowerCase().includes(query);
    const same: Font[] = [{ label: text("style.sameAsBody"), value: null }];
    return [
      ...(key === "headingFontFamily" ? same : []),
      ...yours,
      ...system,
    ].filter(matches);
  };

  const pickFont = ({ value, web }: Font) => {
    const liveEmail = currentEmail();
    if (!(openFont && liveEmail)) {
      return;
    }
    if (web && value !== null) {
      webFonts.retry(web);
      const { settings } = liveEmail;
      const fonts = withWebFont(settings.fonts, web);
      apply({
        settings:
          openFont.key === "headingFontFamily"
            ? { fonts, style: { ...settings.style, headingFontFamily: value } }
            : { fontFamily: value, fonts },
        type: "updateEmailSettings",
      });
    } else {
      set(openFont.key, value);
    }
    closeFont(true);
  };

  const activeFontIndex = (
    current: OpenFont,
    fonts: readonly Font[],
    settings: EmailSettings
  ) => {
    if (current.active >= 0) {
      return Math.min(
        Math.max(0, current.active),
        Math.max(0, fonts.length - 1)
      );
    }
    const value = valueOf(current.key, settings) ?? null;
    return Math.max(
      0,
      fonts.findIndex((font) => font.value === value)
    );
  };

  const renderFontContent = (
    current: OpenFont,
    { settings }: BlocksDocument,
    label: string
  ) => {
    const { key } = current;
    const fonts = fontsFor(key, settings);
    const value = valueOf(key, settings) ?? null;
    const active = activeFontIndex(current, fonts, settings);
    const listId = "style-font-list";
    const under = (font: Font) => {
      if (font.value === null) {
        return text("style.bodyFont", {
          font: fontName(settings.fontFamily, text),
        });
      }
      return font.web && font.fallback
        ? text("style.fallsBackTo", { font: font.fallback })
        : undefined;
    };
    const after = (font: Font) => {
      if (font.value === value) {
        return ICONS.check;
      }
      return font.web && webFonts.load(font.web) === "loading"
        ? SPINNER
        : nothing;
    };
    const option = (font: Font, index: number) => html`
      <div
        aria-selected=${font.value === value ? "true" : "false"}
        class="font-option"
        ?data-active=${index === active}
        id=${fontOptionId(index)}
        role="option"
        @click=${() => pickFont(font)}
        @pointerdown=${(event: PointerEvent) => event.preventDefault()}
      >
        <span>
          <span
            class="name"
            style=${styleProperties({
              "font-family": font.value ?? settings.fontFamily,
            })}
            >${font.label}</span
          >${under(font) === undefined ? nothing : html`<small>${under(font)}</small>`}
        </span>
        ${after(font)}
      </div>
    `;
    const group = (web: boolean, name: string) => {
      const options = fonts.flatMap((font, index) =>
        font.value !== null && Boolean(font.web) === web
          ? [option(font, index)]
          : []
      );
      return options.length > 0
        ? html`<div aria-label=${name} role="group">
            <div aria-hidden="true" class="font-group">${name}</div>
            ${options}
          </div>`
        : nothing;
    };
    return html`
      <div class="font-search">
        ${ICONS.search}
        <input
          aria-activedescendant=${fonts.length > 0 ? fontOptionId(active) : nothing}
          aria-autocomplete="list"
          aria-controls=${listId}
          aria-expanded="true"
          aria-label=${text("style.searchFonts")}
          autocomplete="off"
          data-place=${place("fontSearch")}
          data-start
          placeholder=${text("style.searchFonts")}
          role="combobox"
          spellcheck="false"
          .value=${live(current.query)}
          @input=${({ currentTarget }: Event) => {
            current.query = (currentTarget as HTMLInputElement).value;
            current.active = 0;
            requestUpdate();
          }}
        />
      </div>
      <div
        aria-label=${label}
        class="font-list thin-scrollbar"
        id=${listId}
        role="listbox"
      >
        ${fonts.map((font, index) =>
          font.value === null ? option(font, index) : nothing
        )}
        ${group(true, text("style.yourFonts"))}
        ${group(false, text("style.systemFonts"))}
      </div>
      <p
        class=${fonts.length === 0 ? "font-none" : "visually-hidden"}
        role="status"
      >
        ${
          fonts.length === 0
            ? text("style.noFont", { query: current.query.trim() })
            : ""
        }
      </p>
    `;
  };

  const renderColorSetting = (
    setting: Setting,
    settings: EmailSettings,
    readOnly: boolean
  ) => {
    const { isDefault, words } = shownSetting(setting, settings, text);
    const expanded = activeColorKey === setting.key;
    return html`
      <button
        aria-expanded=${expanded ? "true" : "false"}
        aria-haspopup="dialog"
        class="style-setting color"
        data-action=${`style-${setting.key}`}
        ?data-marked=${expanded}
        ?disabled=${readOnly}
        type="button"
        @click=${(event: MouseEvent) => {
          if (!readOnly) {
            openColor(
              setting,
              settings,
              event.currentTarget as HTMLElement,
              event.detail === 0
            );
          }
        }}
      >
        <span>${text(setting.label)}</span>
        <span class="style-value">
          ${isDefault ? html`<span class="style-default">${text("style.default")}</span>` : nothing}
          <span
            class="words"
            dir=${words.startsWith("#") || words.startsWith("rgb") ? "ltr" : "auto"}
            >${words}</span
          >
          <span
            class="style-swatch"
            style=${styleProperties({
              "background-color": swatchOf(setting.key, settings),
            })}
          ></span>
        </span>
      </button>
    `;
  };

  const loadNote = (load: FontLoad, font: string, fallback?: string) => {
    if (load === "loading") {
      return text("style.fontLoading", { font });
    }
    return load === "failed" && fallback
      ? text("style.fontFailed", { fallback, font })
      : undefined;
  };

  const renderFontSetting = (
    setting: Setting,
    settings: EmailSettings,
    readOnly: boolean
  ) => {
    const key = setting.key as "fontFamily" | "headingFontFamily";
    const value = valueOf(key, settings);
    const { isDefault, words } = shownSetting(setting, settings, text);
    const web =
      typeof value === "string" ? webFontOf(value, settings.fonts) : undefined;
    const load = web && webFonts.load(web);
    const noteId = `style-note-${key}`;
    const note =
      web && load && loadNote(load, web.name, fallbackOf(String(value)));
    let noteClass = "visually-hidden";
    if (note) {
      noteClass = load === "failed" ? "style-note failed" : "style-note";
    }
    const expanded = openFont?.key === key;
    return html`
      <button
        aria-describedby=${note ? noteId : nothing}
        aria-expanded=${expanded ? "true" : "false"}
        aria-haspopup="dialog"
        class="style-setting font"
        data-action=${`style-${key}`}
        ?data-failed=${load === "failed" && Boolean(note)}
        ?data-marked=${expanded}
        ?disabled=${readOnly}
        type="button"
        @click=${({ currentTarget, detail }: MouseEvent) => {
          if (!readOnly) {
            toggleFont(key, currentTarget as HTMLElement, detail === 0);
          }
        }}
        @mousedown=${(event: MouseEvent) => {
          if (openFont) {
            event.preventDefault();
          }
        }}
      >
        <span>${text(setting.label)}</span>
        <span class="style-value">
          ${isDefault ? html`<span class="style-default">${text("style.default")}</span>` : nothing}
          <span
            class="style-value style-font"
            ?data-failed=${load === "failed" && Boolean(note)}
          >
            ${note && load ? LOAD_MARKS[load] : nothing}
            <span class="words">${words}</span>
            ${ICONS.chevronDown}
          </span>
        </span>
      </button>
      <p class=${noteClass} id=${noteId} role="status">${note ?? ""}</p>
    `;
  };

  const renderSizeInput = (
    setting: Setting,
    settings: EmailSettings,
    readOnly: boolean
  ) => {
    const { key } = setting;
    const value = valueOf(key, settings);
    const builtIn = builtInOf(key);
    const draft = sizeDrafts.get(key);
    const id = `style-size-${key}`;
    const errorId = `${id}-error`;
    const labelText = text(setting.label);
    const refusals = draft?.refusals ?? 0;
    const commitSize = (input: HTMLInputElement) => {
      if (readOnly) {
        return;
      }
      const typed = input.value.trim();
      const result = set(key, typedSize(input));
      if (result?.ok || result?.code === "unchanged") {
        sizeDrafts.delete(key);
      } else {
        const nextRefusals = (sizeDrafts.get(key)?.refusals ?? 0) + 1;
        sizeDrafts.set(key, {
          badInput: input.validity.badInput,
          refusals: nextRefusals,
          typed: input.validity.badInput ? "" : typed,
        });
      }
      requestUpdate();
    };
    return html`
      <div class="style-size-cell">
        <label for=${id}>
          ${labelText}<span class="visually-hidden">
            ${text("settings.unit", { unit: text("unit.px") })}</span
          >
        </label>
        <div class="unit-field">
          <input
            aria-describedby=${refusals > 0 ? errorId : nothing}
            aria-invalid=${refusals > 0 ? "true" : "false"}
            data-action=${`style-${key}`}
            data-place=${draft ? place("styleField") : nothing}
            ?disabled=${readOnly}
            id=${id}
            max=${FONT_SIZE_LIMITS.max ?? nothing}
            min=${FONT_SIZE_LIMITS.min}
            placeholder=${String(builtIn ?? "")}
            step="1"
            type="number"
            .value=${draft?.badInput ? nothing : live(draft?.typed ?? (value === undefined ? "" : String(value)))}
            @blur=${({ currentTarget }: FocusEvent) => {
              const input = currentTarget as HTMLInputElement;
              if (
                input.validity.badInput &&
                (sizeDrafts.get(key)?.refusals ?? 0) === 0
              ) {
                commitSize(input);
              }
            }}
            @change=${({ currentTarget }: Event) => {
              commitSize(currentTarget as HTMLInputElement);
            }}
            @input=${({ currentTarget }: Event) => {
              const input = currentTarget as HTMLInputElement;
              const existing = sizeDrafts.get(key);
              sizeDrafts.set(key, {
                badInput: input.validity.badInput,
                refusals: existing?.refusals ?? 0,
                typed: input.validity.badInput ? "" : input.value,
              });
              if (!existing) {
                requestUpdate();
              }
            }}
            @keydown=${(event: KeyboardEvent) => {
              if (event.isComposing || event.keyCode === 229) {
                return;
              }
              const input = event.currentTarget as HTMLInputElement;
              if (event.key === "Enter" && input.validity.badInput) {
                event.preventDefault();
                commitSize(input);
                return;
              }
              if (event.key === "Escape" && sizeDrafts.has(key)) {
                event.preventDefault();
                event.stopPropagation();
                sizeDrafts.delete(key);
                input.value = value === undefined ? "" : String(value);
                requestUpdate();
              }
            }}
          />
          <span aria-hidden="true" class="unit">${text("unit.px")}</span>
        </div>
        ${renderRefusalAlert(
          errorId,
          refusals,
          text("invalid.pixelsBetween", {
            max: String(FONT_SIZE_LIMITS.max),
            min: String(FONT_SIZE_LIMITS.min),
          }),
          "style-note failed"
        )}
      </div>
    `;
  };

  const renderCorners = (settings: EmailSettings, readOnly: boolean) => {
    const value = settings.style?.buttonBorderRadius;
    const key: StyleKey = "buttonBorderRadius";
    const builtIn = shown("size", builtInOf(key) ?? "", text);
    const choices = cornerChoices(value);
    return html`
      <section class="style-section">
        <h3>
          <span id="style-corners">${text("style.corners")}</span>
          ${
            value === undefined
              ? html`<span class="style-muted">
                  <span class="style-default">${text("style.default")}</span>
                  ${builtIn}
                </span>`
              : html`<button
                  class="style-link"
                  data-action="style-corners-default"
                  ?disabled=${readOnly}
                  type="button"
                  @click=${() => {
                    if (readOnly) {
                      return;
                    }
                    set(key, null);
                    focus.focusWhenRendered({
                      action: `style-corner-${CORNERS[0].radius}`,
                      on: "style",
                    });
                  }}
                >
                  ${text("style.useDefault", { value: builtIn })}
                </button>`
          }
        </h3>
        <div
          aria-labelledby="style-corners"
          class=${choices.length > CORNERS.length ? "style-corners four" : "style-corners"}
          role="radiogroup"
        >
          ${choices.map(
            ({ custom, drawn, label, radius }) => html`
              <label class="style-corner">
                <input
                  data-action=${`style-corner-${radius}`}
                  ?disabled=${readOnly}
                  name="style-corners"
                  type="radio"
                  .checked=${live(value === radius)}
                  @change=${() => {
                    if (!readOnly) {
                      set(key, radius);
                    }
                  }}
                />
                <span aria-hidden="true" class="tile">
                  <i
                    style=${styleProperties({ "border-radius": `${drawn}px` })}
                  ></i>
                </span>
                <span class="name">
                  ${
                    custom
                      ? text("style.pixels", { value: String(radius) })
                      : text(label)
                  }
                </span>
              </label>
            `
          )}
        </div>
      </section>
    `;
  };

  const renderDirection = (shownEmail: BlocksDocument, readOnly = false) => {
    email = shownEmail;
    const { settings } = shownEmail;
    const dir =
      settings.direction ?? (isRtlLanguage(settings.language) ? "rtl" : "ltr");
    return html`
      <div class="style-direction" data-testid="style-direction">
        <span class="style-direction-label">${text("style.direction")}</span>
        <div
          aria-label=${text("style.direction")}
          class="segments style-direction-segments"
          role="group"
        >
          ${(
            [
              { label: "style.ltr", value: "ltr" },
              { label: "style.rtl", value: "rtl" },
            ] as const
          ).map(
            ({ label, value }) => html`
              <button
                aria-pressed=${dir === value ? "true" : "false"}
                class="segment"
                data-action=${`style-direction-${value}`}
                ?disabled=${readOnly}
                type="button"
                @click=${() => {
                  if (!readOnly) {
                    apply({
                      settings: { direction: value },
                      type: "updateEmailSettings",
                    });
                  }
                }}
              >
                ${text(label)}
              </button>
            `
          )}
        </div>
      </div>
    `;
  };

  const renderFontPopover = (shownEmail: BlocksDocument, onPhone = phone) => {
    phone = onPhone;
    if (!openFont) {
      return nothing;
    }
    const setting = settingOf(openFont.key);
    if (!setting) {
      return nothing;
    }
    const label = text(setting.label);
    const content = renderFontContent(openFont, shownEmail, label);
    if (phone) {
      const back = () => closeFont(true);
      return renderSheet({
        body: content,
        className: "settings style-popover font",
        head: renderSheetHead(
          { back, done: back, title: label, titleId: "style-popover-title" },
          text
        ),
        labelledBy: "style-popover-title",
        onClose: back,
        sheetPlace: "stylePopover",
      });
    }
    return html`
      <div
        aria-label=${label}
        class="ui settings style-popover font"
        ?data-instant=${openFont.instant}
        data-origin=${openFont.placed.origin}
        data-place=${place("stylePopover")}
        role="dialog"
        style=${styleProperties({
          bottom:
            openFont.placed.bottom === undefined
              ? undefined
              : `${openFont.placed.bottom}px`,
          left: `${openFont.placed.left}px`,
          "max-height": `${openFont.placed.maxHeight}px`,
          top:
            openFont.placed.top === undefined
              ? undefined
              : `${openFont.placed.top}px`,
          width: `${openFont.placed.width}px`,
        })}
        tabindex="-1"
        @focusout=${({ currentTarget }: FocusEvent) => {
          const wasOpen = openFont;
          const popover = currentTarget as Element;
          clearTimeout(focusoutTimer);
          focusoutTimer = setTimeout(() => {
            focusoutTimer = undefined;
            const landed = (popover.getRootNode() as ShadowRoot).activeElement;
            if (openFont === wasOpen && !(landed && popover.contains(landed))) {
              closeFont(false);
            }
          }, 0);
        }}
      >
        ${content}
      </div>
    `;
  };

  const reposition = (body: Element, defer = false) => {
    if (!openFont || phone) {
      return;
    }
    const anchor = body.querySelector<HTMLElement>(
      `[data-action="style-${openFont.key}"]`
    );
    const dismiss = () => {
      if (defer) {
        const closing = openFont;
        queueMicrotask(() => {
          if (openFont === closing) {
            closeFont(false);
          }
        });
      } else {
        closeFont(false);
      }
    };
    if (!anchor) {
      dismiss();
      return;
    }
    const bodyBox = body.getBoundingClientRect();
    const box = anchor.getBoundingClientRect();
    if (box.bottom <= bodyBox.top || box.top >= bodyBox.bottom) {
      dismiss();
      return;
    }
    const next = placeFontPopover(anchor);
    if (
      Math.abs((next.top ?? 0) - (openFont.placed.top ?? 0)) > 0.5 ||
      Math.abs((next.bottom ?? 0) - (openFont.placed.bottom ?? 0)) > 0.5 ||
      Math.abs(next.left - openFont.placed.left) > 0.5 ||
      Math.abs(next.maxHeight - openFont.placed.maxHeight) > 0.5 ||
      (next.top === undefined) !== (openFont.placed.top === undefined)
    ) {
      openFont.placed = next;
      if (defer) {
        queueMicrotask(requestUpdate);
      } else {
        requestUpdate();
      }
    }
  };

  return {
    /** Clears stored size drafts/refusals (for example after undo or redo). */
    clearRefused() {
      if (sizeDrafts.size > 0) {
        sizeDrafts.clear();
        requestUpdate();
      }
    },

    closePopover: (returnFocus: boolean) => closeFont(returnFocus),

    /** Closes an open desktop font popover when a pointer press lands outside it and its anchor. */
    onPointerdown({ target }: PointerEvent) {
      if (!openFont || phone || !(target instanceof Element)) {
        return;
      }
      const action =
        target.closest<HTMLElement>("[data-action]")?.dataset.action;
      if (
        closestPlace(target, "stylePopover") !== null ||
        action === `style-${openFont.key}`
      ) {
        return;
      }
      const typing = (target.getRootNode() as ShadowRoot).activeElement;
      if (
        typing instanceof HTMLInputElement &&
        closestPlace(typing, "stylePopover")
      ) {
        typing.blur();
      }
      closeFont(false);
    },

    /** Reposition open font popover while the Inspector body scrolls. */
    onScroll(body: Element) {
      reposition(body);
    },

    get popoverOpen() {
      return openFont !== undefined;
    },

    /** Forgets open popovers and drafts (e.g. when leaving Email). */
    forget() {
      stopPositionTracking();
      clearTimeout(focusoutTimer);
      focusoutTimer = undefined;
      openFont = undefined;
      activeColorKey = undefined;
      sizeDrafts.clear();
    },

    /** From the key map, in the open font list. */
    moveFont(step: -1 | 1) {
      const liveEmail = currentEmail();
      if (!(openFont && liveEmail)) {
        return;
      }
      const fonts = fontsFor(openFont.key, liveEmail.settings);
      if (fonts.length === 0) {
        return;
      }
      const from = activeFontIndex(openFont, fonts, liveEmail.settings);
      openFont.active = Math.min(fonts.length - 1, Math.max(0, from + step));
      requestUpdate();
    },

    /** Focuses the named Email style or Direction setting inside the Inspector. */
    showSetting(key: string) {
      const liveEmail = currentEmail();
      let action = `style-${key}`;
      if (key === CORNERS_SETTING.key) {
        const radius =
          liveEmail?.settings.style?.buttonBorderRadius ?? CORNERS[0].radius;
        action = `style-corner-${radius}`;
      } else if (key === "direction") {
        const dir =
          liveEmail?.settings.direction ??
          (isRtlLanguage(liveEmail?.settings.language) ? "rtl" : "ltr");
        action = `style-direction-${dir}`;
      }
      focus.focusWhenRendered(
        {
          action,
          on: "style",
        },
        { focusVisible: true }
      );
      requestUpdate();
    },

    /**
     * From the key map: Tab from the font popover's last control, or Shift+Tab
     * from its first, closes it and moves focus to the next/trigger control.
     */
    tabOut(event: KeyboardEvent) {
      if (phone) {
        return;
      }
      const from = event.target as Element;
      const popover = closestPlace(from, "stylePopover");
      const panel = findPlace(from.getRootNode() as ParentNode, "morePanel");
      if (!(openFont && popover && panel)) {
        return;
      }
      const stops = [
        ...popover.querySelectorAll<HTMLElement>(
          "input, button, [tabindex='0']"
        ),
      ].filter((stop) => stop.getClientRects().length > 0);
      const edge = event.shiftKey ? stops[0] : stops.at(-1);
      if (from !== edge) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      stopPositionTracking();
      clearTimeout(focusoutTimer);
      focusoutTimer = undefined;
      if (from instanceof HTMLInputElement) {
        from.blur();
      }
      if (!openFont) {
        return;
      }
      const own = `style-${openFont.key}`;
      const controls = [
        ...panel.querySelectorAll<HTMLElement>("[data-action]"),
      ].filter((control) => !popover.contains(control));
      const ownIndex = controls.findIndex(
        ({ dataset }) => dataset.action === own
      );
      const after = ownIndex === -1 ? undefined : controls[ownIndex + 1];
      const action = event.shiftKey ? own : (after?.dataset.action ?? own);
      openFont = undefined;
      focus.focusWhenRendered({ action, on: "style" });
      requestUpdate();
    },

    /** From the key map: picks the font the arrow keys are on. */
    pickFont() {
      const liveEmail = currentEmail();
      if (!(openFont && liveEmail)) {
        return;
      }
      const fonts = fontsFor(openFont.key, liveEmail.settings);
      const index = activeFontIndex(openFont, fonts, liveEmail.settings);
      const font = fonts[index];
      if (font) {
        pickFont(font);
      }
    },

    renderDirection,

    renderPopover: renderFontPopover,

    /** Renders Colors, Typography (fonts + 2x2 sizes), and Button corners inside the Email Inspector. */
    renderSections({
      email: shownEmail,
      phone: onPhone,
      readOnly = false,
    }: StyleSectionsView) {
      email = shownEmail;
      phone = onPhone;
      const { settings } = shownEmail;
      return html`
        <section class="style-section">
          <h3>${text("style.colors")}</h3>
          ${COLORS.map((setting) =>
            renderColorSetting(setting, settings, readOnly)
          )}
        </section>
        <section class="style-section">
          <h3>${text("style.type")}</h3>
          ${FONTS.map((setting) =>
            renderFontSetting(setting, settings, readOnly)
          )}
          <div class="style-size-grid">
            ${SIZES.map((setting) =>
              renderSizeInput(setting, settings, readOnly)
            )}
          </div>
        </section>
        ${renderCorners(settings, readOnly)}
      `;
    },

    /** After an update: keeps the active font option in view and the desktop popover anchored. */
    sync(root: ParentNode) {
      if (openFont && !phone) {
        const body = findPlace(root, "styleBody");
        if (body) {
          reposition(body, true);
        } else {
          const closing = openFont;
          queueMicrotask(() => {
            if (openFont === closing) {
              closeFont(false);
            }
          });
        }
      }
      const option = findPlace(
        root,
        "stylePopover"
      )?.querySelector<HTMLElement>("[data-active]");
      const list = option?.closest<HTMLElement>('[role="listbox"]');
      if (!(option && list)) {
        return;
      }
      if (option.offsetTop < list.scrollTop) {
        list.scrollTop = option.offsetTop;
      } else if (
        option.offsetTop + option.offsetHeight + 18 >
        list.scrollTop + list.clientHeight
      ) {
        list.scrollTop =
          option.offsetTop + option.offsetHeight + 18 - list.clientHeight;
      }
    },
  };
};

export type StylePanelController = ReturnType<typeof createStylePanel>;
