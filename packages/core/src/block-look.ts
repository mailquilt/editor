import * as v from "valibot";

import type { EmailStyle } from "./document.js";
import { pixelField } from "./settings-fields.js";
import type { SettingsField } from "./settings-fields.js";
import { MAX_FONT_SIZE } from "./value-schemas.js";

/** The alignment dropdown, whose values are all the schema accepts. */
const ALIGN_OPTIONS = [
  { labelId: "align.left", value: "left" },
  { labelId: "align.center", value: "center" },
  { labelId: "align.right", value: "right" },
] as const;

export const alignSchema = v.picklist(ALIGN_OPTIONS.map(({ value }) => value));

export const alignField = (fallback: string): SettingsField => ({
  default: fallback,
  invalidMessageId: "invalid.alignment",
  key: "align",
  labelId: "field.alignment",
  options: ALIGN_OPTIONS,
  type: "select",
});

export const fontSizeField = (fallback: number) =>
  pixelField("fontSize", "field.fontSize", { fallback, max: MAX_FONT_SIZE });

export const LINK_FIELD: SettingsField = {
  descriptionId: "field.link.description",
  invalidMessageId: "invalid.link",
  key: "href",
  labelId: "field.link",
  type: "text",
};

export const ALT_TEXT_FIELD: SettingsField = {
  descriptionId: "field.altText.description",
  invalidMessageId: "invalid.altText",
  key: "alt",
  labelId: "field.altText",
  type: "text",
};

export const hasAltText = (alt: unknown) =>
  typeof alt === "string" && alt.trim() !== "";

/** One type of Block's part of the definition that lives in `core`. */
export interface BlockDefinition<Props extends object = object> {
  label: string;
  defaults: Props;
  schema: v.GenericSchema<unknown, Props>;
  /**
   * The settings panel's fields, whose defaults can depend on the properties
   * and Email style.
   */
  fields: (props: Props, style: EmailStyle) => readonly SettingsField[];
  /**
   * The Block's CSS, for both the canvas and the email output, from its own
   * props, then the Email style, then the built-in look.
   */
  styles: (props: Props, style: EmailStyle) => Record<string, string>;
  /**
   * What a change to its props sets, where one prop follows another, before
   * it's checked. Without it, the change as it's given.
   */
  changes?: (
    props: Props,
    changes: Record<string, unknown>
  ) => Record<string, unknown>;
}

/** Text's line height, as a multiple of its font size. */
const LINE_HEIGHT = 1.5;

/**
 * A text's line height in whole pixels, rounded up. Classic Outlook draws a
 * thin line under text whose line height is 1.5, and squeezes its lines (#95).
 */
export const lineHeightPixels = (fontSize: number) =>
  Math.ceil(fontSize * LINE_HEIGHT);

/**
 * A text's line height in pixels as a CSS length.
 */
export const lineHeightFor = (fontSize: number) =>
  `${lineHeightPixels(fontSize)}px`;

/** What a Text Block looks like until a person changes it. */
export const TEXT_LOOK = {
  align: "left",
  color: "#000000",
  fontSize: 16,
} as const;

/** What a Heading looks like until a person changes it. */
export const HEADING_LOOK = { align: "left", color: "#000000" } as const;

/** Default Heading font sizes in px per outline level. */
export const HEADING_FONT_SIZES = { 1: 32, 2: 24, 3: 20 } as const;

/** What a Button looks like until a person changes it. */
export const BUTTON_LOOK = {
  align: "left",
  backgroundColor: "#2563eb",
  color: "#ffffff",
} as const;

/** What a Divider looks like until a person changes it. */
export const DIVIDER_LOOK = { color: "#d4d4d8", thickness: 1 } as const;

/** Default Spacer height in px. */
export const DEFAULT_SPACER_HEIGHT = 24;

/** What a Video's line under its picture looks like until a person changes it. */
export const VIDEO_LOOK = {
  color: "#000000",
  label: "Watch the video",
} as const;

/** The space around a Block's content, in px, on each side it doesn't set. */
export const BLOCK_PADDING = 16;

/** MJML's corners on a Button, which the Canvas draws too, in px. */
export const BUTTON_CORNERS = 3;

/**
 * What every Block shares, on the canvas and in the email output: the space
 * around its content, and the color, size and height of its text unless it sets
 * its own.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const EMAIL_LOOK = {
  blockPadding: `${BLOCK_PADDING}px`,
  color: TEXT_LOOK.color,
  fontSize: `${TEXT_LOOK.fontSize}px`,
  lineHeight: String(LINE_HEIGHT),
} as const;

/**
 * The color of the links in a Text Block or Heading whose text is `textColor`,
 * and of a Video's line. A Block that sets its own text color keeps its links
 * in it, as that color was chosen for the Block's own background. Otherwise
 * links are in the Email style's link color, or else the text's.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const linkColor = (
  { color }: { color?: string | undefined },
  { linkColor: emailLinkColor }: EmailStyle,
  textColor: string
) => (color === undefined ? (emailLinkColor ?? textColor) : textColor);
