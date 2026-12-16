import type { BackgroundImage } from "./background-image.js";
import { MENU_LOOK, SOCIAL_LOOK } from "./block-geometry.js";
import {
  BLOCK_PADDING,
  BUTTON_CORNERS,
  BUTTON_LOOK,
  DEFAULT_SPACER_HEIGHT,
  DIVIDER_LOOK,
  HEADING_FONT_SIZES,
  HEADING_LOOK,
  lineHeightPixels,
  linkColor,
  TEXT_LOOK,
  VIDEO_LOOK,
} from "./block-look.js";
import type {
  Align,
  BlockProps,
  BlockType,
  SocialIconSize,
  SocialIconStyle,
} from "./blocks.js";
import type { BorderProps, BorderStyle, PaddingProps } from "./box-settings.js";
import type { VerticalAlign } from "./column-settings.js";
import { isHiddenOn, onPhone } from "./device-settings.js";
import type { ShowOn } from "./device-settings.js";
import type {
  Block,
  BlockOf,
  Column,
  EmailSettings,
  EmailStyle,
  Row,
} from "./document.js";
import { TABLE_LOOK } from "./table-block.js";

/** Effective four-sided padding in pixels. */
export interface ResolvedPadding {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Effective border specification (present only when `borderWidth` is set). */
export interface ResolvedBorder {
  readonly width: number;
  readonly style: BorderStyle;
  readonly color: string;
}

/** Options controlling device and Email-level style cascade resolution. */
export interface ResolveStyleOptions {
  /** Target device. When `"phone"`, Phone overrides (`props.phone`) are applied first. Defaults to `"desktop"`. */
  readonly device?: ShowOn | undefined;
  /** Optional Email settings (`fontFamily`, `backgroundColor`, `style`) providing inherited values. */
  readonly settings?:
    | Pick<EmailSettings, "backgroundColor" | "fontFamily" | "style">
    | Partial<Pick<EmailSettings, "backgroundColor" | "fontFamily" | "style">>
    | undefined;
}

/** Fully cascaded, strongly typed visual properties for a Block. */
export interface ResolvedBlockStyle {
  readonly padding: ResolvedPadding;
  readonly boxBackgroundColor?: string | undefined;
  readonly border?: ResolvedBorder | undefined;
  readonly borderRadius: number;
  readonly hidden: boolean;
  readonly align?: Align | undefined;
  readonly color?: string | undefined;
  readonly linkColor?: string | undefined;
  readonly backgroundColor?: string | undefined;
  readonly fontFamily?: string | undefined;
  readonly fontSize?: number | undefined;
  readonly lineHeight?: number | undefined;
  readonly fontWeight?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly thickness?: number | undefined;
  readonly iconSize?: SocialIconSize | undefined;
  readonly iconStyle?: SocialIconStyle | undefined;
  readonly gap?: number | undefined;
  readonly cellPadding?: number | undefined;
  readonly tableBorderColor?: string | undefined;
  readonly headerBackgroundColor?: string | undefined;
  readonly headerTextColor?: string | undefined;
  readonly headerRow?: boolean | undefined;
  readonly striped?: boolean | undefined;
}

/** Fully cascaded, strongly typed visual properties for a Row. */
export interface ResolvedRowStyle {
  readonly backgroundColor?: string | undefined;
  readonly backgroundImage?: BackgroundImage | undefined;
  readonly padding: ResolvedPadding;
  readonly stackOnPhone: boolean;
  readonly reverseOnPhone: boolean;
  readonly hidden: boolean;
}

/** Fully cascaded, strongly typed visual properties for a Column. */
export interface ResolvedColumnStyle {
  readonly backgroundColor?: string | undefined;
  readonly backgroundImage?: BackgroundImage | undefined;
  readonly padding: ResolvedPadding;
  readonly border?: ResolvedBorder | undefined;
  readonly verticalAlign: VerticalAlign;
}

const resolvePadding = (
  props: PaddingProps,
  fallback: number
): ResolvedPadding => ({
  bottom: props.paddingBottom ?? fallback,
  left: props.paddingLeft ?? fallback,
  right: props.paddingRight ?? fallback,
  top: props.paddingTop ?? fallback,
});

const resolveBorder = (props: BorderProps): ResolvedBorder | undefined =>
  props.borderWidth === undefined
    ? undefined
    : {
        color: props.borderColor ?? "#000000",
        style: props.borderStyle ?? "solid",
        width: props.borderWidth,
      };

const fontEntry = (fontFamily: string | undefined) =>
  fontFamily === undefined ? {} : { fontFamily };

const resolveTextStyle = (
  block: BlockOf<"text">,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => {
  const color = block.props.color ?? style.textColor ?? TEXT_LOOK.color;
  const fontSize =
    block.props.fontSize ?? style.textFontSize ?? TEXT_LOOK.fontSize;
  return {
    align: block.props.align ?? TEXT_LOOK.align,
    color,
    ...fontEntry(fontFamily),
    fontSize,
    lineHeight: lineHeightPixels(fontSize),
    linkColor: linkColor(block.props, style, color),
  };
};

const resolveHeadingStyle = (
  block: BlockOf<"heading">,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => {
  const { level } = block.props;
  const color = block.props.color ?? style.textColor ?? HEADING_LOOK.color;
  const fontSize =
    block.props.fontSize ??
    style[`heading${level}FontSize`] ??
    HEADING_FONT_SIZES[level];
  return {
    align: block.props.align ?? HEADING_LOOK.align,
    color,
    ...fontEntry(style.headingFontFamily ?? fontFamily),
    fontSize,
    fontWeight: 700,
    lineHeight: lineHeightPixels(fontSize),
    linkColor: linkColor(block.props, style, color),
  };
};

const resolveButtonStyle = (
  block: BlockOf<"button">,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => ({
  align: block.props.align ?? BUTTON_LOOK.align,
  backgroundColor:
    block.props.backgroundColor ??
    style.buttonBackgroundColor ??
    BUTTON_LOOK.backgroundColor,
  color: block.props.color ?? BUTTON_LOOK.color,
  ...fontEntry(fontFamily),
  fontSize:
    (block.props as { fontSize?: number }).fontSize ??
    style.textFontSize ??
    TEXT_LOOK.fontSize,
});

const resolveMenuStyle = (
  block: BlockOf<"menu">,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => {
  const color = block.props.color ?? style.textColor ?? MENU_LOOK.color;
  const fontSize =
    block.props.fontSize ?? style.textFontSize ?? MENU_LOOK.fontSize;
  return {
    align: block.props.align ?? MENU_LOOK.align,
    color,
    ...fontEntry(fontFamily),
    fontSize,
    gap: block.props.gap ?? MENU_LOOK.gap,
    lineHeight: lineHeightPixels(fontSize),
  };
};

const resolveVideoStyle = (
  block: BlockOf<"video">,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => {
  const fontSize =
    (block.props as { fontSize?: number }).fontSize ??
    style.textFontSize ??
    TEXT_LOOK.fontSize;
  const color = linkColor(
    block.props,
    style,
    block.props.color ?? style.textColor ?? VIDEO_LOOK.color
  );
  return {
    color,
    ...fontEntry(fontFamily),
    fontSize,
    lineHeight: lineHeightPixels(fontSize),
    linkColor: color,
  };
};

const resolveTableStyle = (
  block: BlockOf<"table">,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => {
  const color = block.props.color ?? style.textColor ?? TABLE_LOOK.color;
  const fontSize =
    block.props.fontSize ?? style.textFontSize ?? TABLE_LOOK.fontSize;
  return {
    cellPadding: block.props.cellPadding ?? TABLE_LOOK.cellPadding,
    color,
    ...fontEntry(fontFamily),
    fontSize,
    headerBackgroundColor:
      block.props.headerBackgroundColor ?? TABLE_LOOK.headerBackgroundColor,
    headerRow: block.props.headerRow ?? TABLE_LOOK.headerRow,
    headerTextColor: block.props.headerTextColor ?? TABLE_LOOK.headerTextColor,
    lineHeight: lineHeightPixels(fontSize),
    striped: block.props.striped ?? TABLE_LOOK.striped,
    tableBorderColor: block.props.borderColor ?? TABLE_LOOK.borderColor,
  };
};

const resolveImageStyle = (
  block: BlockOf<"image">
): Partial<ResolvedBlockStyle> => ({
  ...(block.props.align === undefined ? {} : { align: block.props.align }),
  ...(block.props.width === undefined ? {} : { width: block.props.width }),
});

const resolveSocialStyle = (
  block: BlockOf<"social">
): Partial<ResolvedBlockStyle> => ({
  align: block.props.align ?? SOCIAL_LOOK.align,
  iconSize: block.props.iconSize ?? SOCIAL_LOOK.iconSize,
  iconStyle: block.props.iconStyle ?? SOCIAL_LOOK.iconStyle,
});

const resolveDividerStyle = (
  block: BlockOf<"divider">
): Partial<ResolvedBlockStyle> => ({
  color: block.props.color ?? DIVIDER_LOOK.color,
  thickness: block.props.thickness ?? DIVIDER_LOOK.thickness,
});

const resolveBlockSpecificStyle = (
  block: Block,
  style: EmailStyle,
  fontFamily: string | undefined
): Partial<ResolvedBlockStyle> => {
  switch (block.type) {
    case "text": {
      return resolveTextStyle(block, style, fontFamily);
    }
    case "heading": {
      return resolveHeadingStyle(block, style, fontFamily);
    }
    case "button": {
      return resolveButtonStyle(block, style, fontFamily);
    }
    case "image": {
      return resolveImageStyle(block);
    }
    case "divider": {
      return resolveDividerStyle(block);
    }
    case "spacer": {
      return { height: block.props.height ?? DEFAULT_SPACER_HEIGHT };
    }
    case "social": {
      return resolveSocialStyle(block);
    }
    case "menu": {
      return resolveMenuStyle(block, style, fontFamily);
    }
    case "video": {
      return resolveVideoStyle(block, style, fontFamily);
    }
    case "table": {
      return resolveTableStyle(block, style, fontFamily);
    }
    default: {
      return {};
    }
  }
};

type BlockStyleInput = {
  [Type in BlockType]: {
    readonly props: BlockProps[Type];
    readonly type: Type;
  };
}[BlockType];

/**
 * Resolves a Block's effective visual properties by cascading Phone overrides
 * (when `device === "phone"`), the Block's own props, `settings.style`, and
 * Mailquilt's built-in defaults.
 */
export const resolveBlockStyle = (
  rawBlock: BlockStyleInput,
  options: ResolveStyleOptions = {}
): ResolvedBlockStyle => {
  const device = options.device ?? "desktop";
  const { settings } = options;
  const style = settings?.style ?? {};
  const block = (device === "phone" ? onPhone(rawBlock) : rawBlock) as Block;
  const paddingFallback = block.type === "spacer" ? 0 : BLOCK_PADDING;
  const border = resolveBorder(block.props);
  const borderRadius =
    block.type === "button"
      ? (block.props.borderRadius ?? style.buttonBorderRadius ?? BUTTON_CORNERS)
      : (block.props.borderRadius ?? 0);
  return {
    ...(border === undefined ? {} : { border }),
    borderRadius,
    ...(block.props.boxBackgroundColor === undefined
      ? {}
      : { boxBackgroundColor: block.props.boxBackgroundColor }),
    hidden: isHiddenOn(rawBlock, device),
    padding: resolvePadding(block.props, paddingFallback),
    ...resolveBlockSpecificStyle(block, style, settings?.fontFamily),
  };
};

/**
 * Resolves a Row's effective visual properties, cascading Phone padding
 * overrides and `settings.style.emailBackgroundColor`.
 */
export const resolveRowStyle = (
  rawRow: Pick<Row, "props">,
  options: ResolveStyleOptions = {}
): ResolvedRowStyle => {
  const device = options.device ?? "desktop";
  const style = options.settings?.style ?? {};
  const row = device === "phone" ? onPhone(rawRow) : rawRow;
  const backgroundColor =
    row.props.backgroundColor ?? style.emailBackgroundColor;
  return {
    ...(backgroundColor === undefined ? {} : { backgroundColor }),
    ...(row.props.backgroundImage === undefined
      ? {}
      : { backgroundImage: row.props.backgroundImage }),
    hidden: isHiddenOn(rawRow, device),
    padding: resolvePadding(row.props, 0),
    reverseOnPhone: row.props.reverseOnPhone ?? false,
    stackOnPhone: row.props.stackOnPhone ?? true,
  };
};

/**
 * Resolves a Column's effective visual properties, cascading Phone padding
 * overrides, border defaults, and vertical alignment.
 */
export const resolveColumnStyle = (
  rawColumn: Pick<Column, "props">,
  options: Pick<ResolveStyleOptions, "device"> = {}
): ResolvedColumnStyle => {
  const device = options.device ?? "desktop";
  const column = device === "phone" ? onPhone(rawColumn) : rawColumn;
  const border = resolveBorder(column.props);
  return {
    ...(column.props.backgroundColor === undefined
      ? {}
      : { backgroundColor: column.props.backgroundColor }),
    ...(column.props.backgroundImage === undefined
      ? {}
      : { backgroundImage: column.props.backgroundImage }),
    ...(border === undefined ? {} : { border }),
    padding: resolvePadding(column.props, 0),
    verticalAlign: column.props.verticalAlign ?? "top",
  };
};
