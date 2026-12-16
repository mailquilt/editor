import { isRtlLanguage } from "@mailquilt/core";
import type {
  ApplyResult,
  Block,
  BlocksDocument,
  Command,
  EmailSettings,
  WebFont,
} from "@mailquilt/core";
import {
  blockSettingsFields,
  EMAIL_SETTINGS_FIELDS,
  hexColor,
  isSolidColor,
  MAX_CORNERS,
  parseColor,
  sameColor,
} from "@mailquilt/core/internal";
import type { ShowOn } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { live } from "lit/directives/live.js";

import { closestPlace, findPlace, place } from "./editor-places.js";
import {
  builtInOf,
  hexOfHsv,
  hsvOf,
  ownValuesOf,
  reachOf,
  sameValue,
} from "./email-style.js";
import type { Hsv, OwnValue, StyleKey } from "./email-style.js";
import { renderRefusalAlert } from "./field-controls.js";
import type { EditorFocus } from "./focus.js";
import { roomFor, scaleOf } from "./geometry.js";
import { ICONS } from "./icons.js";
import type { Direction } from "./positions.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";
import { fallbackOf, familyOf, webFontOf, withWebFont } from "./web-fonts.js";
import type { FontLoad, HostFont, WebFonts } from "./web-fonts.js";

// The Style Mode's panel: the email's Email style, its page color and body
// font, and the values a selected Block keeps as its own. Hovering or focusing
// a setting marks on the Canvas what it changes, through `marks`.

/** How a setting is picked. */
type Kind = "color" | "corners" | "font" | "size";

/** A setting kind that opens a popover or sheet (corners are inline radios). */
type PopoverKind = Exclude<Kind, "corners">;

interface Setting {
  key: StyleKey;
  kind: Kind;
  label: StringId;
  /** What it shows unset, where it falls back to another setting. */
  unset?: StringId;
}

type PhoneSection = "colors" | "corners" | "type";

/** Which of the panel's sections a setting is in. */
const sectionOf = (key: string): PhoneSection => {
  if (COLORS.some((setting) => setting.key === key)) {
    return "colors";
  }
  return key === CORNERS_SETTING.key ? "corners" : "type";
};

/** The panel's sections, which a phone shows one at a time. */
const PHONE_SECTIONS: readonly { id: PhoneSection; label: StringId }[] = [
  { id: "colors", label: "style.colors" },
  { id: "type", label: "style.type" },
  { id: "corners", label: "style.corners" },
];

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

const SIZES: readonly (Setting & { heading: boolean })[] = [
  {
    heading: true,
    key: "heading1FontSize",
    kind: "size",
    label: "style.heading1",
  },
  {
    heading: true,
    key: "heading2FontSize",
    kind: "size",
    label: "style.heading2",
  },
  {
    heading: true,
    key: "heading3FontSize",
    kind: "size",
    label: "style.heading3",
  },
  {
    heading: false,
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

/** Button corners, as `s12` draws them: a pill is rounder than any Button is tall. */
const CORNERS = [
  { drawn: 0, label: "style.square", radius: 0 },
  { drawn: 4, label: "style.rounded", radius: 8 },
  { drawn: 8, label: "style.pill", radius: MAX_CORNERS },
] as const satisfies readonly {
  /** On its tile's 16px bar, so the three look apart. */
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
 * The control that takes a setting's focus: its button, or for Button corners
 * the one that's picked, or else the first, as a radio group has it.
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

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Where a press in the shade is: saturation across, brightness up. */
const shadeAt = (element: HTMLElement, { clientX, clientY }: PointerEvent) => {
  const box = element.getBoundingClientRect();
  return {
    s: clamp((clientX - box.left) / box.width),
    v: 1 - clamp((clientY - box.top) / box.height),
  };
};

/** A size typed in its field: empty clears it, and what isn't a number is refused. */
const typedSize = ({ validity, value }: HTMLInputElement) => {
  if (validity.badInput) {
    return Number.NaN;
  }
  return value.trim() === "" ? null : Number(value);
};

const fontOptionId = (index: number) => `style-font-${index}`;

/** Where a popover is, from its panel, and how tall it can be. */
interface Placed {
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/** About how tall each popover is with all it holds. */
const POPOVER_HEIGHTS: Record<PopoverKind, number> = {
  color: 360,
  font: 420,
  size: 150,
};

/**
 * A color's popover is beside the panel, level with its setting, and moves up
 * as far as it needs to fit. The others open under their setting, or above
 * it where there's less room below than they need and more above. Each
 * scrolls in what room it has.
 */
const placeBy = (kind: PopoverKind, anchor: HTMLElement): Placed => {
  const panelEl = closestPlace(anchor, "stylePanel") as HTMLElement | null;
  const panel = panelEl?.getBoundingClientRect();
  const scaleY =
    panelEl && panel ? scaleOf(panel.height, panelEl.offsetHeight) : 1;
  const panelTop = panel?.top ?? 0;
  const panelBottom = panel?.bottom ?? 0;
  const box = anchor.getBoundingClientRect();
  const room = roomFor(anchor, scaleY);
  const gap = 12;
  const needs = POPOVER_HEIGHTS[kind];
  if (kind === "color") {
    const maxHeight = Math.max(
      0,
      Math.min(needs, (room.bottom - room.top) / scaleY - 2 * gap)
    );
    const top = Math.max(
      room.top + gap * scaleY,
      Math.min(box.top, room.bottom - (gap + maxHeight) * scaleY)
    );
    return { maxHeight, top: (top - panelTop) / scaleY };
  }
  const below = Math.max(0, (room.bottom - box.bottom) / scaleY - 4 - gap);
  const above = Math.max(0, (box.top - room.top) / scaleY - 4 - gap);
  if (below >= needs || below >= above) {
    return { maxHeight: below, top: (box.bottom - panelTop) / scaleY + 4 };
  }
  return { bottom: (panelBottom - box.top) / scaleY + 4, maxHeight: above };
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

/**
 * A font in a list: what it's called, the family it sets, or `null` for "Same
 * as body", and for a web font, the font and the first of its fallbacks.
 */
interface Font {
  label: string;
  value: string | null;
  web?: WebFont | undefined;
  fallback?: string | undefined;
}

/** Something under way, such as a web font loading. */
const SPINNER = html`<span aria-hidden="true" class="spinner"></span>`;

/** What a setting shows before its web font's name, as it loads. */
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

/** A value as the panel writes it. */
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

/** Each color the email uses, once, preserving RGBA alpha. */
const colorsIn = (email: BlocksDocument) => {
  const found: string[] = [];
  const add = (color: unknown) => {
    if (typeof color !== "string") {
      return;
    }
    const parsed = parseColor(color);
    if (!parsed) {
      return;
    }
    const canonical = parsed[3] < 1 ? color.trim() : (hexColor(color) ?? color);
    if (!found.some((existing) => sameColor(existing, canonical))) {
      found.push(canonical);
    }
  };
  add(email.settings.backgroundColor);
  for (const value of Object.values(email.settings.style ?? {})) {
    add(value);
  }
  for (const row of email.rows) {
    const rowProps = row.props as Record<string, unknown>;
    add(rowProps.backgroundColor);
    add(rowProps.borderColor);
    for (const column of row.columns) {
      const colProps = column.props as Record<string, unknown>;
      add(colProps.backgroundColor);
      add(colProps.borderColor);
      for (const block of column.blocks) {
        const props = block.props as Record<string, unknown>;
        add(props.color);
        add(props.backgroundColor);
        add(props.boxBackgroundColor);
        add(props.borderColor);
      }
    }
  }
  return found;
};

/** Whether a Block's own value, by its prop, is a size, corners or a color. */
const OWN_KINDS: Partial<Record<string, Kind>> = {
  borderRadius: "corners",
  fontSize: "size",
};

const ownKind = (prop: string): Kind => OWN_KINDS[prop] ?? "color";

/** The title of a Block's own color, by its type, where it isn't Text's. */
const COLOR_TITLES: Partial<Record<Block["type"], StringId>> = {
  heading: "style.own.headingColor",
  menu: "style.own.menuColor",
};

/** The copy of a callout for a Block's own value, by the Block's type and prop. */
const calloutCopy = (
  block: Block,
  { key, own, prop, shared }: OwnValue,
  text: Text
): { title: string; why: string; match: string; share: string } => {
  const kind = ownKind(prop);
  const values = {
    level: "level" in block.props ? String(block.props.level) : "",
    own: shown(kind, own, text),
    shared: shown(kind, shared, text),
  };
  const match = text("style.own.makeIt", values);
  if (prop === "borderRadius") {
    return {
      // "Make it 3px" would read as the Button's size.
      match: text("style.own.buttonCornersMatch", values),
      share: text("style.own.buttonCornersShare", values),
      title: text("style.own.buttonCorners", values),
      why: text("style.own.buttonCornersWhy", values),
    };
  }
  if (block.type === "video") {
    return key === "linkColor"
      ? {
          match,
          share: text("style.own.linkColorShare", values),
          title: text("style.own.videoColor", values),
          why: text("style.own.linkColorWhy", values),
        }
      : {
          match,
          share: text("style.own.colorShare", values),
          title: text("style.own.videoColor", values),
          why: text("style.own.colorWhy", values),
        };
  }
  if (key === "linkColor") {
    return {
      match: text("style.own.linkColorMatch", values),
      share: text("style.own.linkColorShare", values),
      title: text(
        block.type === "heading"
          ? "style.own.headingLinkColor"
          : "style.own.textLinkColor",
        values
      ),
      why: text("style.own.linkColorWhy", values),
    };
  }
  if (block.type === "button" && prop === "fontSize") {
    return {
      match,
      share: text("style.own.textSizeShare", values),
      title: text("style.own.buttonSize", values),
      why: text("style.own.textSizeWhy", values),
    };
  }
  if (block.type === "button") {
    return {
      match,
      share: text("style.own.buttonShare", values),
      title: text("style.own.button", values),
      why: text("style.own.buttonWhy", values),
    };
  }
  if (prop === "fontSize" && block.type === "menu") {
    return {
      match,
      share: text("style.own.textSizeShare", values),
      title: text("style.own.menuSize", values),
      why: text("style.own.textSizeWhy", values),
    };
  }
  if (prop === "fontSize") {
    return block.type === "heading"
      ? {
          match,
          share: text("style.own.headingSizeShare", values),
          title: text("style.own.headingSize", values),
          why: text("style.own.headingSizeWhy", values),
        }
      : {
          match,
          share: text("style.own.textSizeShare", values),
          title: text("style.own.textSize", values),
          why: text("style.own.textSizeWhy", values),
        };
  }
  return {
    match,
    share: text("style.own.colorShare", values),
    title: text(COLOR_TITLES[block.type] ?? "style.own.textColor", values),
    why: text("style.own.colorWhy", values),
  };
};

export const stylePanelStyles = css`
  /* Studio v2 Floating Style Inspector card (or flush rail in chrome="docked"). */
  .style-dock {
    flex: 0 0 var(--_mq-panel-width);
    min-width: 0;
    padding-block: var(--_mq-float-gap);
    padding-inline: 0 var(--_mq-float-gap);
  }

  .style-float {
    inset-block: 0;
    inset-inline-end: var(--_mq-float-gap);
    pointer-events: none;
    position: absolute;
    width: calc(var(--_mq-panel-width) - var(--_mq-float-gap));
    z-index: var(--_mq-layer-selection-bar);
  }

  .style-panel {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    pointer-events: auto;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
  }

  :host([chrome="docked"]) .style-dock {
    background: var(--_mq-surface-card);
    border-inline-start: 1px solid var(--mq-color-border);
    flex: 0 0 calc(var(--_mq-panel-width) - var(--_mq-float-gap));
    padding: 0;
  }

  :host([chrome="docked"]) .style-panel:not(.floating, .phone) {
    border-radius: 0;
    box-shadow: none;
    max-height: var(--_mq-panel-height);
    top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
  }

  :host([chrome="docked"]) .style-panel:not(.floating, .phone) .style-head {
    border-radius: 0;
  }

  /*
   * On a phone, at the bottom of the screen with the email above it, as
   * frame q03b draws it, half the screen tall.
   */
  .app[data-phone] .editor.styling {
    flex-direction: column;
  }

  .app[data-phone] .editor.styling > .canvas-area {
    flex: 1 0 auto;
  }

  .style-panel.phone {
    border-block-start: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-large) var(--mq-radius-large) 0 0;
    bottom: 0;
    box-shadow: var(--mq-shadow);
    flex: none;
    /* One height, so switching its sections doesn't move the email. */
    height: min(396px, 48dvh);
    padding-block-start: var(--mq-space-3);
    top: auto;
    z-index: var(--_mq-layer-selection-bar);
  }

  /* Its popovers are sheets, over the room and place a popover has. */
  dialog.sheet.style-popover:is(.color, .font, .size) {
    inset: auto 0 var(--_mq-keyboard-inset, 0px);
    max-height: var(--_mq-panel-height);
    padding: var(--mq-space-2) 0 env(safe-area-inset-bottom);
    width: 100%;
  }

  dialog.sheet.style-popover.color > .sheet-body {
    padding-block-start: var(--mq-space-2);
  }

  dialog.sheet.style-popover.color .shade {
    height: 172px;
  }

  dialog.sheet.style-popover input:not([type="range"]) {
    height: 44px;
  }

  dialog.sheet.style-popover .hex-field .hex-label {
    font-size: var(--mq-font-size);
    inset-inline-start: 10px;
  }

  dialog.sheet.style-popover .hex-field input {
    font-size: 16px;
    padding-inline-start: 48px;
  }

  dialog.sheet.style-popover .font-search input {
    padding-inline-start: 34px;
  }

  dialog.sheet.style-popover.color input[type="range"].hue {
    height: 14px;
    margin: var(--mq-space-4) 0;
  }

  dialog.sheet.style-popover.color .hue::-webkit-slider-thumb {
    height: 22px;
    width: 22px;
  }

  dialog.sheet.style-popover.color .hue::-moz-range-thumb {
    height: 22px;
    width: 22px;
  }

  dialog.sheet.style-popover .swatches {
    gap: 8px;
    padding: 4px;
  }

  dialog.sheet.style-popover .swatches button {
    height: 36px;
    width: 36px;
  }

  dialog.sheet.style-popover .use-default {
    margin-block-start: var(--mq-space-3);
    min-height: 44px;
    padding: var(--mq-space-2) 12px;
  }

  /*
   * The section's button names it, so its heading isn't shown again, but for
   * Button corners', which holds its way back to the default.
   */
  .style-panel.phone .style-section > h3:not(:has(#style-corners)) {
    display: none;
  }

  .style-panel.phone .style-section > h3:has(#style-corners) {
    justify-content: flex-end;
  }

  .style-panel.phone .style-section > h3:has(#style-corners) .style-link {
    margin-inline-end: -4px;
  }

  .style-panel.phone .style-section > h3 > #style-corners {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  .style-panel.phone .style-sections {
    flex: none;
    margin: 0 var(--mq-space-4) var(--mq-space-2);
  }

  /* Keep "Button corners" on one line beside Colors and Text on phones. */
  .style-panel.phone .style-sections > .segment {
    flex: 1 0 auto;
    font-size: var(--mq-font-size-small);
    padding-inline: var(--mq-space-2);
    white-space: nowrap;
  }

  .style-panel.phone .style-body {
    padding-block-end: env(safe-area-inset-bottom);
  }

  .style-panel.floating {
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    margin-block-start: var(--_mq-float-gap);
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
    width: 100%;
  }

  .style-head {
    background: var(--_mq-surface-card-head);
    border-block-end: 1px solid var(--_mq-hairline);
    border-radius: var(--mq-radius-large) var(--mq-radius-large) 0 0;
    min-height: 44px;
    padding: 10px 14px 10px 16px;
  }

  .style-head-row {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
  }

  .style-head h2 {
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0;
  }

  .style-head p {
    color: var(--mq-color-text-muted);
    margin: 2px 0 0;
  }

  .style-body {
    overflow-y: auto;
  }

  .style-section {
    border-block-end: 1px solid var(--mq-color-border);
    padding: 10px 16px;
  }

  .style-section:last-child {
    border-block-end: 0;
  }

  .style-section h3 {
    align-items: center;
    display: flex;
    font-size: var(--mq-font-size);
    font-weight: 600;
    justify-content: space-between;
    margin: 0 0 var(--mq-space-2);
    min-height: 24px;
  }

  /* A setting: its name, then its value, which opens what picks it. */
  .style-setting {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: grid;
    font-variant-numeric: tabular-nums;
    gap: var(--mq-space-3);
    grid-template-columns: minmax(0, 1fr) auto;
    margin-inline: calc(-1 * var(--mq-space-2));
    min-height: 30px;
    padding: 2px var(--mq-space-2);
    text-align: start;
    transition: background-color 140ms ease;
    width: calc(100% + 2 * var(--mq-space-2));
  }

  .style-setting[aria-expanded="true"],
  .style-setting[data-marked] {
    background: var(--mq-color-accent-soft);
  }

  @media (hover: hover) and (pointer: fine) {
    .style-setting:hover {
      background: var(--mq-color-accent-soft);
    }
  }

  .style-value {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-variant-numeric: tabular-nums;
    gap: var(--mq-space-2);
    min-width: 0;
  }

  .style-value .words {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .style-default {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
  }

  .style-swatch {
    border-radius: 50%;
    box-shadow: var(--_mq-swatch-edge);
    flex: none;
    height: 18px;
    width: 18px;
  }

  /* A font's value is a recessed well that opens its list. */
  .style-font {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    height: 30px;
    max-width: 170px;
    padding-block: 0;
    padding-inline: 10px 6px;
  }

  .style-font[data-failed] {
    border-color: var(--mq-color-danger);
  }

  /* The alert before its name, not the chevron after it. */
  .style-font[data-failed] > .icon:first-child {
    color: var(--mq-color-danger);
  }

  /* What's said under a font setting: its web font loading, or not loaded. */
  .style-note {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin: 2px 0 var(--mq-space-1);
  }

  .style-note.failed {
    color: var(--mq-color-danger);
  }

  /* A size reads as what it sizes, in the email's own font. */
  .style-sample {
    color: var(--mq-color-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .style-setting.size {
    min-height: 34px;
  }

  .style-direction {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
    padding: 4px 0 2px;
  }

  .style-direction-label {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size);
    font-weight: 400;
  }

  .style-direction-segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
  }

  .style-direction-segments > .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    flex: none;
    font-size: var(--mq-font-size-small);
    height: 26px;
    padding: 0 11px;
  }

  .app[data-phone] .style-direction-segments > .segment {
    min-height: 36px;
  }

  .style-corners {
    border: 0;
    display: grid;
    gap: 6px;
    grid-template-columns: repeat(3, 1fr);
    margin: 0;
    padding: 0;
  }

  .style-corners.four {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .style-corner {
    cursor: pointer;
    display: grid;
    gap: var(--mq-space-1);
    justify-items: center;
    min-width: 0;
    position: relative;
  }

  .style-corner input {
    cursor: pointer;
    inset: 0;
    margin: 0;
    opacity: 0;
    position: absolute;
    z-index: 1;
  }

  .style-corner .tile {
    align-items: center;
    background: var(--_mq-surface-well);
    border-radius: var(--mq-radius);
    box-shadow:
      inset 0 0 0 1px var(--_mq-ctrl-border),
      var(--_mq-ctrl-shadow);
    display: flex;
    height: 44px;
    justify-content: center;
    min-width: 0;
    overflow: hidden;
    pointer-events: none;
    transition:
      background-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .style-corner:hover .tile {
      background: var(--mq-color-surface-hover);
    }
  }

  .style-corner:active .tile {
    transform: scale(var(--_mq-press-scale));
  }

  .style-corner .tile i {
    background: var(--mq-color-text);
    height: 16px;
    max-width: 100%;
    width: 52px;
  }

  .style-corners.four .tile i {
    width: min(44px, calc(100% - 14px));
  }

  .style-corner input:checked + .tile {
    box-shadow: inset 0 0 0 2px var(--mq-color-accent);
  }

  .style-corner input:focus-visible + .tile {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  .style-corner .name {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
    max-width: 100%;
    text-align: center;
  }

  .style-corner input:checked ~ .name {
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .style-link {
    background: none;
    border: 0;
    border-radius: 4px;
    color: var(--mq-color-accent-strong);
    cursor: pointer;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    padding: 2px 4px;
    transition: color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .style-link:hover {
      text-decoration: underline;
    }
  }

  .style-muted {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 400;
  }

  /* What a selected Block keeps as its own, each with a way to match or share it. */
  .style-callouts {
    display: flex;
    flex-direction: column;
    gap: var(--mq-space-2);
    padding: var(--mq-space-3) var(--mq-space-4) 0;
  }

  .style-callout {
    background: var(--mq-color-accent-soft);
    border-radius: var(--mq-radius);
    padding: var(--mq-space-3);
  }

  .style-callout p {
    margin: 0;
  }

  .style-callout .title {
    font-weight: 600;
  }

  .style-callout .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-block-start: var(--mq-space-2);
  }

  /* Where they don't fit side by side, each fills its line, so they line up. */
  .style-callout .actions button {
    flex: 1 1 auto;
  }

  /* A popover from a setting: beside the panel for a color, under it otherwise. */
  .style-popover {
    background: var(--_mq-surface-raised);
    overflow-y: auto;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    inset-inline-end: var(--mq-space-3);
    padding: var(--mq-space-3);
    position: absolute;
    transform-origin: top var(--_mq-origin-end, right);
    width: 264px;
    z-index: 1;
  }

  .style-popover[data-above] {
    transform-origin: bottom var(--_mq-origin-end, right);
  }

  /* Short of room, it scrolls, rather than squeeze what's in it. */
  .style-popover > * {
    flex-shrink: 0;
  }

  .style-popover.color {
    border-radius: 10px;
    inset-inline-end: calc(100% + var(--mq-space-2));
    padding: 10px;
    transform-origin: var(--_mq-origin-end, right) center;
    width: 224px;
  }

  .style-popover.font {
    display: flex;
    flex-direction: column;
    inset-inline: 8px;
    padding: 6px;
    width: auto;
  }

  .style-popover.size {
    inset-inline: 8px;
    width: auto;
  }

  .style-popover .popover-title {
    font-weight: 600;
    margin: 0 0 var(--mq-space-2);
  }

  .style-popover .size-row {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
  }

  .style-popover .size-row .unit-field {
    flex: 0 0 96px;
  }

  .style-popover .use-default {
    align-items: center;
    background: var(--_mq-surface-well);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    font: inherit;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 6px;
    justify-content: center;
    margin-block-start: 8px;
    min-height: 28px;
    padding: 4px 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 100%;
  }

  .style-popover .use-default .icon {
    flex: none;
    height: 13px;
    width: 13px;
  }

  .style-popover .use-default:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .style-popover .use-default:hover {
      background: var(--mq-color-surface-hover);
      border-color: var(--_mq-ctrl-border-hover);
      color: var(--mq-color-text);
    }
  }

  .style-popover .error {
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    margin: var(--mq-space-1) 0 0;
  }

  /* The shade: white to the hue across, and black down. */
  .shade {
    background:
      linear-gradient(to top, #000000, transparent),
      linear-gradient(to right, #ffffff, hsl(var(--_mq-hue) 100% 50%));
    border-radius: 6px;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 10%);
    cursor: crosshair;
    direction: ltr;
    height: 118px;
    position: relative;
    touch-action: none;
  }

  .shade:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  .shade-thumb {
    border-radius: 50%;
    box-shadow:
      0 0 0 1.5px #ffffff,
      0 0 0 2.5px rgb(0 0 0 / 35%);
    height: 12px;
    margin: -6px;
    pointer-events: none;
    position: absolute;
    width: 12px;
  }

  /* Over the settings' own field styles, which an input in a popover takes. */
  .settings input[type="range"].hue {
    appearance: none;
    background: linear-gradient(
      to right,
      #ff0000,
      #ffff00,
      #00ff00,
      #00ffff,
      #0000ff,
      #ff00ff,
      #ff0000
    );
    border: 0;
    border-radius: var(--_mq-radius-pill);
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
    cursor: pointer;
    direction: ltr;
    display: block;
    height: 10px;
    margin: 8px 0;
    padding: 0;
    width: 100%;
  }

  .settings input[type="range"].hue:focus {
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
    outline-offset: 2px;
  }

  .hue::-webkit-slider-thumb {
    appearance: none;
    background: #ffffff;
    border-radius: 50%;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 25%),
      0 1px 3px rgb(0 0 0 / 25%);
    height: 14px;
    width: 14px;
  }

  .hue::-moz-range-thumb {
    background: #ffffff;
    border: 0;
    border-radius: 50%;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 25%),
      0 1px 3px rgb(0 0 0 / 25%);
    height: 14px;
    width: 14px;
  }

  .hex-field {
    position: relative;
  }

  .hex-field .hex-label {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    inset-block: 0;
    inset-inline-start: 9px;
    pointer-events: none;
    position: absolute;
  }

  .settings .hex-field input {
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
    height: 28px;
    padding-inline-start: 40px;
  }

  .swatch-label {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    margin: 8px 0 4px;
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    padding: 2px;
  }

  .swatches button {
    border: 0;
    border-radius: 50%;
    box-shadow: var(--_mq-swatch-edge);
    cursor: pointer;
    height: 24px;
    padding: 0;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  .swatches button[aria-pressed="true"] {
    box-shadow:
      var(--_mq-swatch-edge),
      0 0 0 2px var(--_mq-surface-raised),
      0 0 0 3.5px var(--mq-color-accent);
  }

  @media (forced-colors: active) {
    .swatches button[aria-pressed="true"] {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }
  }

  .swatches button:active {
    transform: scale(var(--_mq-press-scale));
  }

  .font-search {
    position: relative;
  }

  .font-search .icon {
    color: var(--mq-color-text-muted);
    inset-block: 0;
    inset-inline-start: 10px;
    margin-block: auto;
    pointer-events: none;
    position: absolute;
  }

  .settings .font-search input {
    padding-inline-start: 32px;
  }

  /*
   * In a sheet on a phone, the list scrolls under the search field, rather
   * than the sheet's body, so the font the arrow keys are on stays in sight.
   */
  dialog.sheet.style-popover.font > .sheet-body {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  /* Positioned, as the options' offsets that keep one in sight are from it. */
  .style-popover > .font-list,
  dialog.sheet.style-popover.font > .sheet-body > .font-list {
    flex-shrink: 1;
    margin-block-start: var(--mq-space-1);
    mask-image: linear-gradient(to bottom, #000 calc(100% - 14px), transparent);
    overflow-y: auto;
    padding-block-end: 14px;
    position: relative;
  }

  .font-group {
    background: var(--_mq-surface-raised);
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    padding: var(--mq-space-2) 10px var(--mq-space-1);
    position: sticky;
    top: 0;
    z-index: 1;
  }

  .font-option {
    align-items: center;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, 1fr) auto;
    min-height: 40px;
    padding: var(--mq-space-1) 10px;
    transition: background-color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .font-option:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .font-option[aria-selected="true"] {
    background: var(--mq-color-accent-soft);
    color: var(--mq-color-accent-strong);
  }

  .font-option[data-active] {
    background: var(--mq-color-surface-hover);
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--mq-color-accent) 60%, transparent);
  }

  .font-option[aria-selected="true"][data-active] {
    background: var(--mq-color-accent-soft);
  }

  .font-option .name {
    color: var(--mq-color-text);
    font-size: 15px;
  }

  .font-option small {
    color: var(--mq-color-text-muted);
    display: block;
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size-small);
  }

  .font-none {
    color: var(--mq-color-text-muted);
    margin: 0;
    padding: var(--mq-space-3) 10px;
  }

  .style-popover:not(dialog) {
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
  }

  .style-panel.floating {
    transition: opacity var(--_mq-dur-pop) var(--_mq-ease-out);
  }

  @starting-style {
    .style-popover:not(dialog) {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }

    .style-panel.floating {
      opacity: 0;
    }
  }

  /* Forced colors drop the shadows and backgrounds that mark choices. */
  @media (forced-colors: active) {
    .style-corner .tile {
      border: 1px solid ButtonBorder;
    }

    .style-corner input:checked + .tile {
      border: 2px solid Highlight;
    }

    .style-corner .tile i {
      background: CanvasText;
      forced-color-adjust: none;
    }

    .font-option {
      border: 1px solid transparent;
    }

    .font-option[aria-selected="true"] {
      border-color: Highlight;
    }

    .font-option[data-active] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

/** A popover that's open, and what's in it that isn't the email's yet. */
interface Open {
  key: StyleKey;
  kind: PopoverKind;
  /** Where it is from the panel's top or bottom, and how tall it can be. */
  placed: Placed;
  /** The color being picked, which keeps its hue where a gray has none. */
  hsv?: Hsv;
  /** What's typed that isn't applied, and how many times it was refused. */
  typed?: string;
  refusals: number;
  /** The font search, and the font the arrow keys are on. */
  query: string;
  active: number;
}

/** A mark on the Canvas: what a hovered setting changes, or what keeps its own. */
export interface StyleMark {
  kind: "changes" | "keeps";
  tag?: string;
}

interface StylePanelHost {
  /** Applies a change; with the same `mergeKey`, it's one step with the last. */
  apply: (command: Command, mergeKey?: string) => ApplyResult | undefined;
  focus: Pick<EditorFocus, "focusWhenRendered">;
  /** The Host app's web fonts, which the font lists offer. */
  fonts: () => readonly HostFont[];
  requestUpdate: () => void;
  text: Text;
  webFonts: WebFonts;
}

/** What the panel shows, besides its own state. */
interface StylePanelView {
  device: ShowOn;
  email: BlocksDocument;
  /** The Block selected on the Canvas, whose own values the panel says. */
  selected: Block | undefined;
  floating: boolean;
  /** Closes the floating panel on narrow desktop so the full email can be viewed. */
  onClose?: (fromKeyboard: boolean) => void;
  /**
   * On a phone, the panel is at the bottom, as frame p03 draws it, with
   * Done, which goes back to Edit, and its popovers are sheets.
   */
  phone: { done: () => void } | undefined;
}

export const createStylePanel = ({
  apply,
  focus,
  fonts: hostFonts,
  requestUpdate,
  text,
  webFonts,
}: StylePanelHost) => {
  let open: Open | undefined;
  let focusoutTimer: ReturnType<typeof setTimeout> | undefined;
  /** The setting the pointer or focus is on, which the Canvas marks. */
  let hovered: StyleKey | undefined;
  let focused: StyleKey | undefined;
  /** Refused typed values kept per setting after leaving its popover, until fixed or discarded. */
  const refused = new Map<
    StyleKey,
    { message: string; refusals: number; typed: string }
  >();
  /** What the pointer is on, or else what focus is on, which the Canvas marks. */
  const marked = () => hovered ?? focused;
  /** Changes in one go, such as a drag of the shade, are one undo step. */
  let session = 0;
  /** The last email shown, for what keys do with no update between. */
  let email: BlocksDocument | undefined;
  /** The settings the selected Block sets its own value over, which are tinted. */
  let overridden = new Set<StyleKey>();
  /** Whether the panel was last drawn for a phone, where popovers are sheets. */
  let phone = false;
  /** On a phone, the one section shown, as frame q03b draws it. */
  let phoneSection: PhoneSection = "colors";

  const close = (returnFocus: boolean, discard = false) => {
    if (!open) {
      return;
    }
    clearTimeout(focusoutTimer);
    focusoutTimer = undefined;
    const { key } = open;
    if (discard) {
      refused.delete(key);
    }
    open = undefined;
    session += 1;
    if (returnFocus) {
      focus.focusWhenRendered({ action: `style-${key}`, on: "style" });
    }
    requestUpdate();
  };

  const set = (key: StyleKey, value: number | string | null, merging = false) =>
    apply(
      setCommand(key, value),
      merging ? `style:${key}:${session}` : undefined
    );

  const toggle = (
    setting: Setting & { kind: PopoverKind },
    anchor: HTMLElement
  ) => {
    // What's typed in the open popover is set first, as focus leaving it
    // would set it, since a press on a setting keeps focus where it is.
    const typing = (anchor.getRootNode() as ShadowRoot).activeElement;
    if (
      typing instanceof HTMLInputElement &&
      closestPlace(typing, "stylePopover")
    ) {
      typing.blur();
    }
    if (open?.key === setting.key) {
      close(true);
      return;
    }
    const saved = refused.get(setting.key);
    session += 1;
    open = {
      active: -1,
      key: setting.key,
      kind: setting.kind,
      query: "",
      refusals: saved?.refusals ?? 0,
      typed: saved?.typed,
      placed: placeBy(setting.kind, anchor),
    };
    focus.focusWhenRendered({ on: "style" });
    requestUpdate();
  };

  // ---------- Colors ----------

  /** The color in the popover, from the email unless it's being picked. */
  const hsvNow = (key: StyleKey, settings: EmailSettings): Hsv => {
    const color = swatchOf(key, settings);
    const from = hsvOf(color) ?? { h: 0, s: 0, v: 1 };
    if (open?.hsv && hexOfHsv(open.hsv) === hexColor(color)) {
      return open.hsv;
    }
    // A gray has no hue of its own, so the one being picked stays.
    return from.s === 0 && open?.hsv ? { ...from, h: open.hsv.h } : from;
  };

  const pickColor = (hsv: Hsv) => {
    if (!(open && email)) {
      return;
    }
    open.hsv = hsv;
    open.typed = undefined;
    open.refusals = 0;
    refused.delete(open.key);
    set(open.key, hexOfHsv(hsv), true);
    requestUpdate();
  };

  const renderColor = (
    current: Open,
    shownEmail: BlocksDocument,
    label: string
  ) => {
    const { settings } = shownEmail;
    const { key } = current;
    const hsv = hsvNow(key, settings);
    const builtIn = builtInOf(key);
    const errorId = "style-hex-error";
    const solid = key === "buttonBackgroundColor";
    const rawValue = valueOf(key, settings);
    const swatches = colorsIn(shownEmail).filter(
      (color) => !solid || isSolidColor(color)
    );
    const hexShown =
      current.typed ??
      (typeof rawValue === "string" && !current.hsv && !isSolidColor(rawValue)
        ? formatColor(rawValue)
        : hexOfHsv(hsv).toUpperCase());
    return html`
      <div
        class="shade"
        data-place=${place("colorArea")}
        aria-label=${text("style.shade", { label })}
        aria-valuemax="100"
        aria-valuemin="0"
        aria-valuenow=${Math.round(hsv.s * 100)}
        aria-valuetext=${text("style.shadeValue", {
          brightness: String(Math.round(hsv.v * 100)),
          saturation: String(Math.round(hsv.s * 100)),
        })}
        role="slider"
        style=${styleProperties({ "--_mq-hue": String(hsv.h) })}
        tabindex="0"
        @blur=${() => {
          session += 1;
        }}
        @pointerdown=${(event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) {
            return;
          }
          // A drag is a step of its own, apart from keys pressed before it.
          session += 1;
          const element = event.currentTarget as HTMLElement;
          element.setPointerCapture(event.pointerId);
          element.focus({ focusVisible: false });
          pickColor({ ...(open?.hsv ?? hsv), ...shadeAt(element, event) });
        }}
        @pointermove=${(event: PointerEvent) => {
          const element = event.currentTarget as HTMLElement;
          if (element.hasPointerCapture(event.pointerId)) {
            pickColor({ ...(open?.hsv ?? hsv), ...shadeAt(element, event) });
          }
        }}
        @pointercancel=${() => {
          session += 1;
        }}
        @pointerup=${() => {
          session += 1;
        }}
      >
        <span
          class="shade-thumb"
          style=${styleProperties({
            "background-color": hexOfHsv(hsv),
            left: `calc(7px + ${hsv.s} * (100% - 14px))`,
            top: `calc(7px + ${1 - hsv.v} * (100% - 14px))`,
          })}
        ></span>
      </div>
      <input
        aria-label=${text("style.hue")}
        class="hue"
        max="359"
        min="0"
        step="1"
        type="range"
        .value=${live(String(Math.round(hsv.h)))}
        @blur=${() => {
          session += 1;
        }}
        @input=${({ currentTarget }: Event) =>
          pickColor({
            ...(open?.hsv ?? hsv),
            h: Number((currentTarget as HTMLInputElement).value),
          })}
        @pointerdown=${() => {
          session += 1;
        }}
        @pointerup=${() => {
          session += 1;
        }}
      />
      <div class="hex-field">
        <span aria-hidden="true" class="hex-label">${text("style.hex")}</span>
        <input
          aria-describedby=${current.refusals > 0 ? errorId : nothing}
          aria-invalid=${current.refusals > 0 ? "true" : "false"}
          aria-label=${text("style.hex")}
          autocomplete="off"
          data-place=${place("styleField")}
          data-start
          dir="ltr"
          spellcheck="false"
          .value=${live(hexShown)}
          @change=${({ currentTarget }: Event) => {
            const typed = (currentTarget as HTMLInputElement).value.trim();
            if (!typed) {
              current.typed = undefined;
              current.refusals = 0;
              refused.delete(key);
              requestUpdate();
              return;
            }
            session += 1;
            const result = set(key, typed);
            if (result?.ok || result?.code === "unchanged") {
              current.typed = undefined;
              current.refusals = 0;
              current.hsv = undefined;
              refused.delete(key);
            } else {
              current.typed = typed;
              current.refusals += 1;
              refused.set(key, {
                message: text(solid ? "invalid.solidColor" : "invalid.color"),
                refusals: current.refusals,
                typed,
              });
            }
            requestUpdate();
          }}
          @input=${({ currentTarget }: Event) => {
            current.typed = (currentTarget as HTMLInputElement).value;
          }}
        />
      </div>
      ${renderRefusalAlert(
        errorId,
        current.refusals,
        text(solid ? "invalid.solidColor" : "invalid.color"),
        "error"
      )}
      ${
        swatches.length > 0
          ? html`
              <p class="swatch-label" id="style-swatches">
                ${text("style.inThisEmail")}
              </p>
              <div
                aria-labelledby="style-swatches"
                class="swatches"
                role="group"
              >
                ${swatches.map(
                  (color) => html`
                    <button
                      aria-label=${formatColor(color)}
                      aria-pressed=${
                        sameColor(color, swatchOf(key, settings))
                          ? "true"
                          : "false"
                      }
                      style=${styleProperties({ "background-color": color })}
                      type="button"
                      @click=${() => {
                        session += 1;
                        const result = set(key, color);
                        // What was typed in Hex, and refused, gives way to the swatch.
                        if (result?.ok || result?.code === "unchanged") {
                          current.hsv = undefined;
                          current.typed = undefined;
                          current.refusals = 0;
                          refused.delete(key);
                          requestUpdate();
                        }
                      }}
                    ></button>
                  `
                )}
              </div>
            `
          : nothing
      }
      ${
        isEmailSetting(key) || valueOf(key, settings) === undefined
          ? nothing
          : html`
              <button
                class="use-default"
                type="button"
                @click=${() => {
                  refused.delete(key);
                  set(key, null);
                  close(true);
                }}
              >
                ${ICONS.close}${text("style.useDefault", {
                  value:
                    builtIn === undefined
                      ? text(settingOf(key)?.unset ?? "style.default")
                      : shown("color", builtIn, text),
                })}
              </button>
            `
      }
    `;
  };

  // ---------- Sizes ----------

  const renderSize = (
    current: Open,
    { settings }: BlocksDocument,
    label: string
  ) => {
    const { key } = current;
    const builtIn = shown("size", builtInOf(key) ?? "", text);
    const value = valueOf(key, settings);
    const errorId = "style-size-error";
    return html`
      ${phone ? nothing : html`<p class="popover-title">${label}</p>`}
      <div class="size-row">
        <div class="unit-field">
          <input
            aria-describedby=${current.refusals > 0 ? errorId : nothing}
            aria-invalid=${current.refusals > 0 ? "true" : "false"}
            aria-label=${text("style.sizeField", { size: label, unit: text("unit.px") })}
            data-place=${place("styleField")}
            data-start
            max=${FONT_SIZE_LIMITS.max ?? nothing}
            min=${FONT_SIZE_LIMITS.min}
            placeholder=${String(builtInOf(key) ?? "")}
            step="1"
            type="number"
            .value=${live(current.typed ?? (value === undefined ? "" : String(value)))}
            @change=${({ currentTarget }: Event) => {
              const input = currentTarget as HTMLInputElement;
              const typed = input.value.trim();
              const result = set(key, typedSize(input));
              if (result?.ok || result?.code === "unchanged") {
                current.typed = undefined;
                current.refusals = 0;
                refused.delete(key);
              } else if (input.validity.badInput) {
                // Malformed text in <input type="number"> reads as "" and cannot be restored on reopen.
                current.typed = undefined;
                current.refusals += 1;
                refused.delete(key);
              } else {
                current.typed = typed;
                current.refusals += 1;
                refused.set(key, {
                  message: text("invalid.pixelsBetween", {
                    max: String(FONT_SIZE_LIMITS.max),
                    min: String(FONT_SIZE_LIMITS.min),
                  }),
                  refusals: current.refusals,
                  typed,
                });
              }
              requestUpdate();
            }}
            @input=${({ currentTarget }: Event) => {
              const input = currentTarget as HTMLInputElement;
              current.typed = input.validity.badInput ? undefined : input.value;
            }}
          />
          <span aria-hidden="true" class="unit">${text("unit.px")}</span>
        </div>
        <span class="style-muted"
          >${text("style.defaultIs", { value: builtIn })}</span
        >
      </div>
      ${renderRefusalAlert(
        errorId,
        current.refusals,
        text("invalid.pixelsBetween", {
          max: String(FONT_SIZE_LIMITS.max),
          min: String(FONT_SIZE_LIMITS.min),
        }),
        "error"
      )}
      ${
        value === undefined
          ? nothing
          : html`
              <button
                class="use-default"
                type="button"
                @click=${() => {
                  refused.delete(key);
                  set(key, null);
                  close(true);
                }}
              >
                ${ICONS.close}${text("style.useDefault", { value: builtIn })}
              </button>
            `
      }
    `;
  };

  // ---------- Fonts ----------

  /** The fonts the open list offers, matching what's typed in its search. */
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
    // A saved email can have a font the list doesn't, a web font among yours.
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
    const query = open?.query.trim().toLowerCase() ?? "";
    const matches = ({ label }: Font) => label.toLowerCase().includes(query);
    const same: Font[] = [{ label: text("style.sameAsBody"), value: null }];
    return [
      ...(key === "headingFontFamily" ? same : []),
      ...yours,
      ...system,
    ].filter(matches);
  };

  const pickFont = ({ value, web }: Font) => {
    if (!(open && email)) {
      return;
    }
    if (web && value !== null) {
      // Picked again after it failed, its server may be back.
      webFonts.retry(web);
      const { settings } = email;
      const fonts = withWebFont(settings.fonts, web);
      // With its URL, as one undo step.
      apply({
        settings:
          open.key === "headingFontFamily"
            ? { fonts, style: { ...settings.style, headingFontFamily: value } }
            : { fontFamily: value, fonts },
        type: "updateEmailSettings",
      });
    } else {
      set(open.key, value);
    }
    close(true);
  };

  /** Index of the active font option (or the chosen font when none was arrowed yet). */
  const activeFontIndex = (
    current: Open,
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

  const renderFont = (
    current: Open,
    { settings }: BlocksDocument,
    label: string
  ) => {
    const { key } = current;
    const fonts = fontsFor(key, settings);
    const value = valueOf(key, settings) ?? null;
    const active = activeFontIndex(current, fonts, settings);
    const listId = "style-font-list";
    /** What's under a font's name: the body font, or a web font's fallback. */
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
    /** After it: the tick if it's chosen, or else a spinner while it loads. */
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
    // Each group of fonts is named, as a web font and a system font can have
    // the same name. Its heading only shows the name, which the group has.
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

  // ---------- The panel ----------

  /**
   * The pointer and focus each mark their setting, and a mark goes only once
   * neither is on it. Keyboard focus clears any resting hover mark so Tab
   * moves the Canvas tag to the focused setting.
   */
  const markEvents = (key: StyleKey) => {
    const leaving = (current: StyleKey | undefined) =>
      current === key ? undefined : current;
    const by = (input: "focus" | "pointer", on: boolean) => () => {
      const before = marked();
      if (input === "pointer") {
        hovered = on ? key : leaving(hovered);
      } else {
        if (on) {
          hovered = undefined;
        }
        focused = on ? key : leaving(focused);
      }
      if (marked() !== before) {
        requestUpdate();
      }
    };
    return {
      blur: by("focus", false),
      enter: by("pointer", true),
      focus: by("focus", true),
      leave: by("pointer", false),
    };
  };

  const renderSetting = (
    setting: Setting & { kind: PopoverKind },
    settings: EmailSettings,
    /** Its name and value, with "Default" before the value while it's unset. */
    body: (
      words: TemplateResult,
      unset: TemplateResult | typeof nothing
    ) => TemplateResult,
    /** The ID of what's said about it under it. */
    describedBy?: string
  ) => {
    const { isDefault, words } = shownSetting(setting, settings, text);
    const events = markEvents(setting.key);
    return html`
      <button
        aria-expanded=${open?.key === setting.key ? "true" : "false"}
        aria-describedby=${describedBy ?? nothing}
        aria-haspopup="dialog"
        class=${`style-setting ${setting.kind}`}
        data-action=${`style-${setting.key}`}
        ?data-marked=${marked() === setting.key || overridden.has(setting.key)}
        type="button"
        @blur=${events.blur}
        @click=${({ currentTarget }: MouseEvent) =>
          toggle(setting, currentTarget as HTMLElement)}
        @focus=${events.focus}
        @mousedown=${(event: MouseEvent) => {
          // Focus stays in an open popover, so the press toggles it.
          if (open) {
            event.preventDefault();
          }
        }}
        @pointerenter=${events.enter}
        @pointerleave=${events.leave}
      >
        ${body(
          html`<span
            class="words"
            dir=${
              words.startsWith("#") || words.startsWith("rgb") ? "ltr" : "auto"
            }
            >${words}</span
          >`,
          isDefault
            ? html`<span class="style-default">${text("style.default")}</span>`
            : nothing
        )}
      </button>
    `;
  };

  /** Persisted refusal alert under a setting trigger while its popover is closed. */
  const settingRefusal = (key: StyleKey) => {
    const entry = open?.key === key ? undefined : refused.get(key);
    const id = `style-refusal-${key}`;
    return {
      alert: entry
        ? renderRefusalAlert(
            id,
            entry.refusals,
            entry.message,
            "style-note failed"
          )
        : nothing,
      describedBy: entry ? id : undefined,
    };
  };

  const renderColorSetting = (setting: Setting, settings: EmailSettings) => {
    const refusal = settingRefusal(setting.key);
    return html`
      ${renderSetting(
        setting as Setting & { kind: PopoverKind },
        settings,
        (words, unset) => html`
          <span>${text(setting.label)}</span>
          <span class="style-value">
            ${unset}${words}
            <span
              class="style-swatch"
              style=${styleProperties({
                "background-color": swatchOf(setting.key, settings),
              })}
            ></span>
          </span>
        `,
        refusal.describedBy
      )}
      ${refusal.alert}
    `;
  };

  /** What's said under a setting whose web font is loading, or didn't load. */
  const loadNote = (load: FontLoad, font: string, fallback?: string) => {
    if (load === "loading") {
      return text("style.fontLoading", { font });
    }
    return load === "failed" && fallback
      ? text("style.fontFailed", { fallback, font })
      : undefined;
  };

  /**
   * A font setting, and while its own value is a web font that's loading or
   * didn't load, a line under it that says so.
   */
  const renderFontSetting = (setting: Setting, settings: EmailSettings) => {
    const value = valueOf(setting.key, settings);
    const web =
      typeof value === "string" ? webFontOf(value, settings.fonts) : undefined;
    const load = web && webFonts.load(web);
    const noteId = `style-note-${setting.key}`;
    // A font that failed shows so only with the sentence that says why.
    const note =
      web && load && loadNote(load, web.name, fallbackOf(String(value)));
    let noteClass = "visually-hidden";
    if (note) {
      noteClass = load === "failed" ? "style-note failed" : "style-note";
    }
    return html`
      ${renderSetting(
        setting as Setting & { kind: PopoverKind },
        settings,
        (words, unset) => html`
          <span>${text(setting.label)}</span>
          <span class="style-value">
            ${unset}<span
              class="style-value style-font"
              ?data-failed=${load === "failed" && Boolean(note)}
              >${note && load ? LOAD_MARKS[load] : nothing}${words}${ICONS.chevronDown}</span
            >
          </span>
        `,
        note ? noteId : undefined
      )}
      <p class=${noteClass} id=${noteId} role="status">${note ?? ""}</p>
    `;
  };

  const renderSizeSetting = (
    setting: Setting & { heading: boolean },
    settings: EmailSettings
  ) => {
    const value = valueOf(setting.key, settings) ?? builtInOf(setting.key);
    const font = setting.heading
      ? (settings.style?.headingFontFamily ?? settings.fontFamily)
      : settings.fontFamily;
    const refusal = settingRefusal(setting.key);
    return html`
      ${renderSetting(
        setting as Setting & { kind: PopoverKind },
        settings,
        (words, unset) => html`
          <span
            class="style-sample"
            style=${styleProperties({
              "font-family": font,
              // The email's sizes, drawn smaller, as the panel is narrow.
              "font-size": `${Math.min(26, Math.max(14, Number(value) * 0.75))}px`,
              "font-weight": setting.heading ? "700" : "400",
            })}
            >${text(setting.label)}</span
          >
          <span class="style-value">${unset}${words}</span>
        `,
        refusal.describedBy
      )}
      ${refusal.alert}
    `;
  };

  /**
   * On a phone, which of the panel's three sections shows, so each fits the
   * sheet without scrolling and the email stays in sight above it.
   */
  const renderPhoneSections = () => html`
    <div
      aria-label=${text("style.sections")}
      class="segments sheet-choices style-sections"
      role="group"
    >
      ${PHONE_SECTIONS.map(
        ({ id, label }) => html`
          <button
            aria-pressed=${phoneSection === id ? "true" : "false"}
            class="segment"
            data-action=${`style-section-${id}`}
            type="button"
            @click=${() => {
              close(false);
              phoneSection = id;
              requestUpdate();
            }}
          >
            ${text(label)}
          </button>
        `
      )}
    </div>
  `;

  const renderCorners = (settings: EmailSettings) => {
    const value = settings.style?.buttonBorderRadius;
    const key: StyleKey = "buttonBorderRadius";
    const events = markEvents(key);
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
                  type="button"
                  @click=${() => {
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
          @focusin=${events.focus}
          @focusout=${events.blur}
          @pointerenter=${events.enter}
          @pointerleave=${events.leave}
        >
          ${choices.map(
            ({ custom, drawn, label, radius }) => html`
              <label class="style-corner">
                <input
                  data-action=${`style-corner-${radius}`}
                  name="style-corners"
                  type="radio"
                  .checked=${live(value === radius)}
                  @change=${() => set(key, radius)}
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

  const renderDirection = (settings: EmailSettings) => {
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
                type="button"
                @click=${() =>
                  apply({
                    settings: { direction: value },
                    type: "updateEmailSettings",
                  })}
              >
                ${text(label)}
              </button>
            `
          )}
        </div>
      </div>
    `;
  };

  const renderCallouts = (
    block: Block | undefined,
    settings: EmailSettings,
    device: ShowOn
  ) => {
    const own = block ? ownValuesOf(block, settings.style ?? {}, device) : [];
    if (!(block && own.length > 0)) {
      return nothing;
    }
    return html`
      <div class="style-callouts">
        ${own.map((value) => {
          const copy = calloutCopy(block, value, text);
          const clearOwn = (desired: number | string): Command => {
            if (!value.phone) {
              return {
                blockId: block.id,
                props: { [value.prop]: null },
                type: "updateBlockProps",
              };
            }
            const existing = (
              block.props as { phone?: Record<string, unknown> }
            ).phone;
            const entries = Object.entries(existing ?? {}).filter(
              ([key]) => key !== value.prop
            );
            // Without the Phone value, the Block shows its desktop one, or
            // else the shared one, which may not be the value asked for.
            const desktop = (block.props as Record<string, unknown>)[
              value.prop
            ];
            const fallback =
              typeof desktop === "number" || typeof desktop === "string"
                ? desktop
                : desired;
            const others =
              entries.length > 0 ? Object.fromEntries(entries) : null;
            const nextPhone = sameValue(fallback, desired)
              ? others
              : { ...others, [value.prop]: desired };
            return {
              blockId: block.id,
              props: { phone: nextPhone },
              type: "updateBlockProps",
            };
          };
          /**
           * `now` is the setting's value after the change, which picks the
           * corner that takes focus.
           */
          const done = (now: number | string | undefined) => {
            // On a phone, in the section that has it, which may not show.
            phoneSection = sectionOf(value.key);
            requestUpdate();
            focus.focusWhenRendered({
              action: settingAction(value.key, now),
              on: "style",
            });
          };
          return html`
            <div class="style-callout">
              <p class="title">${copy.title}</p>
              <p>${copy.why}</p>
              <div class="actions">
                <button
                  class="text-button"
                  type="button"
                  @click=${() => {
                    apply(clearOwn(value.shared));
                    done(valueOf(value.key, settings));
                  }}
                >
                  ${copy.match}
                </button>
                <button
                  class="text-button"
                  type="button"
                  @click=${() => {
                    // One undo step: the shared value, and the Block's own gone.
                    session += 1;
                    const mergeKey = `style:share:${session}`;
                    const applied = Boolean(
                      apply(setCommand(value.key, value.own), mergeKey)?.ok
                    );
                    if (applied) {
                      refused.delete(value.key);
                      apply(clearOwn(value.own), mergeKey);
                    }
                    session += 1;
                    done(applied ? value.own : valueOf(value.key, settings));
                  }}
                >
                  ${copy.share}
                </button>
              </div>
            </div>
          `;
        })}
      </div>
    `;
  };

  const renderPopover = (shownEmail: BlocksDocument) => {
    if (!open) {
      return nothing;
    }
    const setting = settingOf(open.key);
    if (!setting) {
      return nothing;
    }
    const label =
      open.kind === "size"
        ? text("style.size", { label: text(setting.label) })
        : text(setting.label);
    const renderers = {
      color: renderColor,
      font: renderFont,
      size: renderSize,
    };
    const content = renderers[open.kind](open, shownEmail, label);
    if (phone) {
      const back = () => close(true);
      return renderSheet({
        body: content,
        className: `settings style-popover ${open.kind}`,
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
        class=${`ui settings style-popover ${open.kind}`}
        ?data-above=${open.placed.bottom !== undefined}
        data-place=${place("stylePopover")}
        role="dialog"
        style=${styleProperties({
          bottom:
            open.placed.bottom === undefined
              ? undefined
              : `${open.placed.bottom}px`,
          "max-height": `${open.placed.maxHeight}px`,
          top:
            open.placed.top === undefined ? undefined : `${open.placed.top}px`,
        })}
        tabindex="-1"
        @focusout=${({ currentTarget }: FocusEvent) => {
          // Once focus has landed, as it leaves a field the popover takes
          // away, such as when another setting's popover takes its place.
          const wasOpen = open;
          const popover = currentTarget as Element;
          clearTimeout(focusoutTimer);
          focusoutTimer = setTimeout(() => {
            focusoutTimer = undefined;
            const landed = (popover.getRootNode() as ShadowRoot).activeElement;
            if (open === wasOpen && !(landed && popover.contains(landed))) {
              close(false);
            }
          }, 0);
        }}
      >
        ${content}
      </div>
    `;
  };

  /** Keeps an open desktop popover anchored to its setting, or closes if scrolled out of view. */
  const reposition = (body: Element, defer = false) => {
    if (!open || phone) {
      return;
    }
    const anchor = body.querySelector<HTMLElement>(
      `[data-action="style-${open.key}"]`
    );
    const dismiss = () => {
      if (defer) {
        const closing = open;
        queueMicrotask(() => {
          if (open === closing) {
            close(false);
          }
        });
      } else {
        close(false);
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
    const next = placeBy(open.kind, anchor);
    if (
      Math.abs((next.top ?? 0) - (open.placed.top ?? 0)) > 0.5 ||
      Math.abs((next.bottom ?? 0) - (open.placed.bottom ?? 0)) > 0.5 ||
      Math.abs(next.maxHeight - open.placed.maxHeight) > 0.5 ||
      (next.top === undefined) !== (open.placed.top === undefined)
    ) {
      open.placed = next;
      if (defer) {
        queueMicrotask(requestUpdate);
      } else {
        requestUpdate();
      }
    }
  };

  return {
    /** Clears stored refusal notices and open popover drafts (for example after undo or redo). */
    clearRefused() {
      let changed = refused.size > 0;
      refused.clear();
      if (
        open &&
        (open.typed !== undefined ||
          open.refusals > 0 ||
          open.hsv !== undefined)
      ) {
        open.typed = undefined;
        open.refusals = 0;
        open.hsv = undefined;
        changed = true;
      }
      if (changed) {
        requestUpdate();
      }
    },

    closePopover: (returnFocus: boolean, discard = true) =>
      close(returnFocus, discard),

    /** Closes an open desktop Style popover when a pointer press lands outside it and its anchor. */
    onPointerdown({ target }: PointerEvent) {
      if (!open || phone || !(target instanceof Element)) {
        return;
      }
      const action =
        target.closest<HTMLElement>("[data-action]")?.dataset.action;
      if (
        closestPlace(target, "stylePopover") !== null ||
        action === `style-${open.key}` ||
        action?.startsWith("style-")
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
      close(false);
    },

    /** Whether a Style setting popover (or phone sheet) is currently open. */
    get popoverOpen() {
      return open !== undefined;
    },

    /** Forgets what's open, as when the email is replaced or Style is left. */
    forget() {
      clearTimeout(focusoutTimer);
      focusoutTimer = undefined;
      open = undefined;
      hovered = undefined;
      focused = undefined;
      refused.clear();
    },

    /**
     * What the setting the pointer or focus is on, or whose popover is open,
     * marks on the Canvas, by Row or Block ID.
     */
    marks(
      shownEmail: BlocksDocument,
      device: ShowOn = "desktop"
    ): ReadonlyMap<string, StyleMark> {
      const key = open?.key ?? marked();
      const setting = key && settingOf(key);
      const marks = new Map<string, StyleMark>();
      if (!(key && setting)) {
        return marks;
      }
      const reach = reachOf(key, shownEmail, device);
      const label = text(setting.label);
      const value = shownSetting(setting, shownEmail.settings, text).words;
      for (const [index, id] of reach.changes.entries()) {
        marks.set(id, {
          kind: "changes",
          tag:
            index === 0 ? text("style.reaches", { label, value }) : undefined,
        });
      }
      for (const { id, value: own } of reach.keeps) {
        marks.set(id, {
          kind: "keeps",
          tag: text("style.keepsOwn", {
            value: shown(setting.kind, own, text),
          }),
        });
      }
      return marks;
    },

    /** From the key map, in the open font list. */
    moveFont(step: -1 | 1) {
      if (!(open?.kind === "font" && email)) {
        return;
      }
      const fonts = fontsFor(open.key, email.settings);
      if (fonts.length === 0) {
        return;
      }
      const from = activeFontIndex(open, fonts, email.settings);
      open.active = Math.min(fonts.length - 1, Math.max(0, from + step));
      requestUpdate();
    },

    /** From the key map, in the shade: across for saturation, up and down for brightness. */
    nudgeColor(direction: Direction, far: boolean) {
      if (!(open?.kind === "color" && email)) {
        return;
      }
      const hsv = open.hsv ?? hsvNow(open.key, email.settings);
      const step = far ? 0.1 : 0.01;
      const change = {
        down: { v: clamp(hsv.v - step) },
        left: { s: clamp(hsv.s - step) },
        right: { s: clamp(hsv.s + step) },
        up: { v: clamp(hsv.v + step) },
      }[direction];
      pickColor({ ...hsv, ...change });
    },

    /** Switches phone section if needed and focuses the named Style setting. */
    showSetting(key: string) {
      phoneSection = sectionOf(key);
      let action = `style-${key}`;
      if (key === CORNERS_SETTING.key) {
        const radius =
          email?.settings.style?.buttonBorderRadius ?? CORNERS[0].radius;
        action = `style-corner-${radius}`;
      } else if (key === "direction") {
        const dir =
          email?.settings.direction ??
          (isRtlLanguage(email?.settings.language) ? "rtl" : "ltr");
        action = `style-direction-${dir}`;
      }
      focus.focusWhenRendered({
        action,
        on: "style",
      });
      requestUpdate();
    },

    /**
     * From the key map: Tab from a popover's last control, or Shift+Tab from
     * its first, closes it, and focus goes on to the setting after its own,
     * or back to its own. Anywhere else in it, Tab is the browser's.
     */
    tabOut(event: KeyboardEvent) {
      // A sheet on a phone is modal, so the browser keeps Tab in it.
      if (phone) {
        return;
      }
      const from = event.target as Element;
      const popover = closestPlace(from, "stylePopover");
      const panel = closestPlace(from, "stylePanel");
      if (!(open && popover && panel)) {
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
      if (from instanceof HTMLInputElement) {
        from.blur();
      }
      if (!open) {
        return;
      }
      const own = `style-${open.key}`;
      const controls = [...panel.querySelectorAll<HTMLElement>("[data-action]")]
        .filter((control) => !popover.contains(control))
        .map((control) =>
          // The corners are one stop, at the one that's chosen.
          control instanceof HTMLInputElement &&
          control.type === "radio" &&
          !control.checked &&
          panel.querySelector("input[type='radio']:checked")
            ? (panel.querySelector<HTMLElement>(
                "input[type='radio']:checked"
              ) ?? control)
            : control
        );
      const after =
        controls[
          controls.findIndex(({ dataset }) => dataset.action === own) + 1
        ];
      const action = event.shiftKey ? own : (after?.dataset.action ?? own);
      open = undefined;
      session += 1;
      focus.focusWhenRendered({ action, on: "style" });
      requestUpdate();
    },

    /** From the key map: picks the font the arrow keys are on. */
    pickFont() {
      if (!(open?.kind === "font" && email)) {
        return;
      }
      const fonts = fontsFor(open.key, email.settings);
      const index = activeFontIndex(open, fonts, email.settings);
      const font = fonts[index];
      if (font) {
        pickFont(font);
      }
    },

    render({
      device,
      email: shownEmail,
      floating,
      onClose,
      phone: onPhone,
      selected,
    }: StylePanelView) {
      email = shownEmail;
      phone = onPhone !== undefined;
      const { settings } = shownEmail;
      overridden = new Set(
        selected
          ? ownValuesOf(selected, settings.style ?? {}, device).map(
              ({ key }) => key
            )
          : []
      );
      return html`
        <section
          aria-labelledby="style-title"
          class=${[
            "ui style-panel",
            onPhone ? "phone" : "",
            floating && !onPhone ? "floating" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          data-place=${place("stylePanel")}
          data-testid="style-panel"
          part="style-panel"
          @keydown=${(event: KeyboardEvent) => {
            if (
              !event.defaultPrevented &&
              floating &&
              !onPhone &&
              onClose &&
              !open &&
              event.key === "Escape"
            ) {
              event.preventDefault();
              event.stopPropagation();
              onClose(true);
            }
          }}
        >
          ${
            onPhone
              ? html`${renderSheetHead(
                  {
                    done: onPhone.done,
                    title: text("style.title"),
                    titleId: "style-title",
                  },
                  text
                )}
                ${renderPhoneSections()}`
              : html`<div class="style-head">
                  <div class="style-head-row">
                    <h2 id="style-title">${text("style.title")}</h2>
                    ${
                      floating && onClose
                        ? html`<button
                            aria-label=${text("bar.close")}
                            class="icon-button"
                            data-action="close-style"
                            data-tooltip=${text("bar.close")}
                            type="button"
                            @click=${({ detail }: MouseEvent) =>
                              onClose(detail === 0)}
                          >
                            ${ICONS.close}
                          </button>`
                        : nothing
                    }
                  </div>
                  <p>${text("style.lead")}</p>
                </div>`
          }
          <div
            class="style-body thin-scrollbar"
            data-place=${place("styleBody")}
            @scroll=${({ currentTarget }: Event) => {
              reposition(currentTarget as Element);
            }}
          >
            ${renderCallouts(selected, settings, device)}
            ${
              !onPhone || phoneSection === "colors"
                ? html`<section class="style-section">
                    <h3>${text("style.colors")}</h3>
                    ${COLORS.map((setting) =>
                      renderColorSetting(setting, settings)
                    )}
                  </section>`
                : nothing
            }
            ${
              !onPhone || phoneSection === "type"
                ? html`<section class="style-section">
                    <h3>${text("style.type")}</h3>
                    ${FONTS.map((setting) => renderFontSetting(setting, settings))}
                    ${SIZES.map((setting) => renderSizeSetting(setting, settings))}
                    ${renderDirection(settings)}
                  </section>`
                : nothing
            }
            ${
              !onPhone || phoneSection === "corners"
                ? renderCorners(settings)
                : nothing
            }
          </div>
          ${renderPopover(shownEmail)}
        </section>
      `;
    },

    /** After an update: the font the arrow keys are on and the desktop popover stay aligned. */
    sync(root: ParentNode) {
      if (open && !phone) {
        const body = findPlace(root, "styleBody");
        if (body) {
          reposition(body, true);
        }
      }
      const option = findPlace(
        root,
        "stylePopover"
      )?.querySelector<HTMLElement>("[data-active]");
      // Past its group, which doesn't scroll. Its offsets are from the list.
      const list = option?.closest<HTMLElement>('[role="listbox"]');
      // Only the list scrolls, never the page around the editor.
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
