import { BLOCK_PADDING, BUTTON_CORNERS } from "./block-look.js";
import {
  BORDER_FIELDS,
  borderStyles,
  MAX_CORNERS,
  PADDING_SIDES,
  paddingCss,
  paddingFields,
  paddingStyles,
} from "./box-settings.js";
import type { PaddingSide } from "./box-settings.js";
import type { Block, EmailStyle } from "./document.js";
import { colorField, pixelField } from "./settings-fields.js";
import type { SettingsField } from "./settings-fields.js";

/**
 * The networks a Social Block has an icon for, in the order a person picks
 * from, each with its name. Each icon's file is named for its network, and its
 * name is its alt text.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const SOCIAL_NETWORKS = {
  bluesky: "Bluesky",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  threads: "Threads",
  tiktok: "TikTok",
  website: "Website",
  x: "X",
  youtube: "YouTube",
} as const;

/** What a Social Block looks like until a person changes it. */
export const SOCIAL_LOOK = {
  align: "left",
  iconSize: 32,
  iconStyle: "color",
} as const;

/** What a Menu looks like until a person changes it. */
export const MENU_LOOK = {
  align: "left",
  color: "#000000",
  fontSize: 16,
  gap: 24,
} as const;

export const MAX_MENU_GAP = 100;

/** What a Block's padding is on a side it doesn't set: none for a Spacer. */
const paddingFallback = (type: string) =>
  type === "spacer" ? 0 : BLOCK_PADDING;

type PaddedProps = Partial<Record<`padding${PaddingSide}`, number>>;

/** A Block's padding on each side, in px, its own or the built-in. */
const blockPadding = (props: PaddedProps, type: string) =>
  Object.fromEntries(
    PADDING_SIDES.map((side) => [
      side,
      props[`padding${side}`] ?? paddingFallback(type),
    ])
  ) as Record<PaddingSide, number>;

/**
 * A Social Block's icons, with each one's size and the gap between them, which
 * is half that size. Half the gap is on every side of each icon, so lines that
 * wrap have the gap between them and each line ends at the same place, whatever
 * the alignment. The Block's padding is that much less on every side, so the
 * icons are as far from its edges as a Block's content is. Each icon keeps
 * half the gap on every side, so a padding less than that leaves the icons
 * that far in, never further out.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const socialIcons = (
  props: PaddedProps & {
    iconSize?: number | undefined;
    iconStyle?: "color" | "white" | undefined;
  }
) => {
  const { iconSize = SOCIAL_LOOK.iconSize, iconStyle = SOCIAL_LOOK.iconStyle } =
    props;
  const gap = iconSize / 2;
  const padding = blockPadding(props, "social");
  return {
    blockPadding: paddingCss(
      PADDING_SIDES.map((side) => Math.max(padding[side] - gap / 2, 0))
    ),
    iconPadding: gap / 2,
    size: iconSize,
    style: iconStyle,
  };
};

/**
 * A Menu's links that the email shows, those with a label and a URL, with half
 * the gap between links on either side of each. Lines that wrap then end at
 * the same place, whatever the alignment. The Block's padding on its left and
 * right is that much less, so the links are as far from its edges as a
 * Block's content is, and never further out.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const menuLinks = (
  props: PaddedProps & {
    gap?: number | undefined;
    links: readonly { label?: string | undefined; url?: string | undefined }[];
  }
) => {
  const half = (props.gap ?? MENU_LOOK.gap) / 2;
  const padding = blockPadding(props, "menu");
  return {
    blockPadding: paddingCss(
      PADDING_SIDES.map((side) =>
        side === "Top" || side === "Bottom"
          ? padding[side]
          : Math.max(padding[side] - half, 0)
      )
    ),
    linkPadding: half,
    shown: props.links.filter(
      (link): link is { label: string; url: string } =>
        link.label !== undefined && link.url !== undefined
    ),
  };
};

/**
 * A Block's padding on every side as one CSS value, its own or the built-in,
 * for the canvas, which draws every side.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const blockPaddingCss = ({
  props,
  type,
}: Pick<Block, "props" | "type">) => {
  const padding = blockPadding(props as PaddedProps, type);
  return paddingCss(PADDING_SIDES.map((side) => padding[side]));
};

/**
 * The fields of a Block's Box: its padding, background, border and
 * corners. A Block's own fields are `blockSettingsFields`'.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const blockBoxFields = (
  type: string,
  style: EmailStyle = {}
): readonly SettingsField[] => [
  ...paddingFields(paddingFallback(type)),
  colorField({
    key: "boxBackgroundColor",
    labelId: "field.boxBackgroundColor",
  }),
  ...BORDER_FIELDS,
  pixelField("borderRadius", "field.borderRadius", {
    fallback:
      type === "button" ? (style.buttonBorderRadius ?? BUTTON_CORNERS) : 0,
    max: MAX_CORNERS,
    min: 0,
  }),
];

/**
 * A Block's Box as CSS, for both the canvas and the email output: the padding
 * of each side it sets, which is otherwise the built-in, and its background,
 * border and corners. A Button's corners are its own shape's, in
 * `blockStyles`, so they aren't the Box's.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const blockBoxStyles = ({
  props,
  type,
}: Pick<Block, "props" | "type">): Record<string, string> => {
  const box = props as PaddedProps & {
    borderColor?: string;
    borderRadius?: number;
    borderStyle?: "dashed" | "dotted" | "solid";
    borderWidth?: number;
    boxBackgroundColor?: string;
  };
  const { boxBackgroundColor, borderRadius } = box;
  return {
    ...paddingStyles(box),
    ...(boxBackgroundColor === undefined
      ? {}
      : { "background-color": boxBackgroundColor }),
    ...borderStyles(box),
    ...(borderRadius === undefined || type === "button"
      ? {}
      : { "border-radius": `${borderRadius}px` }),
  };
};
