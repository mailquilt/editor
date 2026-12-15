import * as v from "valibot";

import {
  MAX_MENU_GAP,
  MENU_LOOK,
  SOCIAL_LOOK,
  SOCIAL_NETWORKS,
} from "./block-geometry.js";
import {
  alignField,
  alignSchema,
  ALT_TEXT_FIELD,
  fontSizeField,
  hasAltText,
  lineHeightFor,
  LINK_FIELD,
  TEXT_LOOK,
} from "./block-look.js";
import type { BlockDefinition } from "./block-look.js";
import type { BlockBoxProps, PaddingProps } from "./box-settings.js";
import { blockBoxEntries } from "./box-settings.js";
import { columnPropsSchema } from "./column-settings.js";
import { BUILTIN_CUSTOM_BLOCKS, countdownBlock } from "./countdown-block.js";
import {
  CUSTOM_BLOCK_TYPE_PATTERN,
  resolveCustomBlockMap,
} from "./custom-blocks.js";
import type { CustomBlockDefinition } from "./custom-blocks.js";
import type { ShowOn } from "./device-settings.js";
import { deviceEntries } from "./device-settings.js";
import type { Block, EmailStyle } from "./document.js";
import type { RichTextDocument, RichTextHeadingDocument } from "./rich-text.js";
import {
  headingTextSchema,
  imageSrcSchema,
  linkHrefSchema,
  richTextSchema,
} from "./rich-text.js";
import { rowPropsSchema } from "./row-settings.js";
import { colorField, pixelField } from "./settings-fields.js";
import type { SettingsField } from "./settings-fields.js";
import type { TableBlockProps } from "./table-block.js";
import { tableBlock } from "./table-block.js";
import { omitFromJsonSchema, parseProps } from "./validation.js";
import {
  colorSchema,
  fontSizeSchema,
  plainObject,
  pixelSchema,
  solidColorSchema,
  wholePixelsSchema,
} from "./value-schemas.js";
import type { VideoBlockProps } from "./video-block.js";
import { videoBlock } from "./video-block.js";

/** Horizontal alignment of a Block or its text content. */
export type Align = "left" | "center" | "right";

/** Heading outline level (`1` = H1, `2` = H2, `3` = H3). */
export type HeadingLevel = 1 | 2 | 3;

/** Supported Social Block network identifiers. */
export type SocialNetwork = keyof typeof SOCIAL_NETWORKS;

/** Visual style for Social Block icons. */
export type SocialIconStyle = "color" | "white";

/** Supported Social Block icon sizes in pixels. */
export type SocialIconSize = 32 | 40 | 48;

/** A single network link inside a Social Block. */
export interface SocialLink {
  /** Social network identifier (each network may appear at most once per Block). */
  network: SocialNetwork;
  /** Destination URL (`http:`, `https:`, `mailto:`, `tel:`, or Merge Tag). */
  url?: string;
}

/** A single navigation item inside a Menu Block. */
export interface MenuLink {
  /** Visible link text (must contain at least one non-whitespace character when set). */
  label?: string;
  /** Destination URL (`http:`, `https:`, `mailto:`, `tel:`, or Merge Tag). */
  url?: string;
}

/** Properties of a Text Block (`type: "text"`). */
export interface TextBlockProps extends BlockBoxProps {
  /** Horizontal text alignment. Defaults to `"left"`. */
  align?: Align;
  /** Text color (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  color?: string;
  /** Rich-text content (paragraphs, lists, marks, and Merge Tags). */
  content: RichTextDocument;
  /** Font size in pixels (`1`–`200`). */
  fontSize?: number;
  /** Optional Phone-only overrides (`padding*`, `align`, `fontSize`). */
  phone?: PaddingProps & { align?: Align; fontSize?: number };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const textBlockSchema: v.GenericSchema<unknown, TextBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({
      align: v.optional(alignSchema),
      fontSize: v.optional(fontSizeSchema),
    }),
    align: v.optional(alignSchema),
    color: v.optional(colorSchema),
    content: richTextSchema,
    fontSize: v.optional(fontSizeSchema),
  });

export const textBlock = {
  defaults: {
    content: { content: [{ type: "paragraph" }], type: "doc" },
  } satisfies TextBlockProps,
  fields: (_props, style): readonly SettingsField[] => [
    alignField(TEXT_LOOK.align),
    colorField({ fallback: style.textColor ?? TEXT_LOOK.color }),
    fontSizeField(style.textFontSize ?? TEXT_LOOK.fontSize),
  ],
  label: "Text",
  schema: textBlockSchema,
  styles: (props, { textColor, textFontSize }) => {
    const {
      align = TEXT_LOOK.align,
      color = textColor ?? TEXT_LOOK.color,
      fontSize = textFontSize ?? TEXT_LOOK.fontSize,
    } = props;
    return {
      color,
      "font-size": `${fontSize}px`,
      "line-height": lineHeightFor(fontSize),
      "text-align": align,
    };
  },
} satisfies BlockDefinition<TextBlockProps>;

/** What a Heading looks like until a person changes it. */
const HEADING_LOOK = { align: "left", color: "#000000" } as const;

const HEADING_FONT_SIZES = { 1: 32, 2: 24, 3: 20 } as const;

/** The level dropdown, whose values are all the schema accepts. */
const LEVEL_OPTIONS = [
  { labelId: "level.1", value: 1 },
  { labelId: "level.2", value: 2 },
  { labelId: "level.3", value: 3 },
] as const;

/** Properties of a Heading Block (`type: "heading"`). */
export interface HeadingBlockProps extends BlockBoxProps {
  /** Horizontal heading alignment. Defaults to `"left"`. */
  align?: Align;
  /** Heading text color. */
  color?: string;
  /** Rich-text heading content (paragraphs only, no lists). */
  content: RichTextHeadingDocument;
  /** Font size in pixels (`1`–`200`). */
  fontSize?: number;
  /** Heading outline level (`1`, `2`, or `3`). */
  level: HeadingLevel;
  /** Optional Phone-only overrides (`padding*`, `align`, `fontSize`). */
  phone?: PaddingProps & { align?: Align; fontSize?: number };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const headingBlockSchema: v.GenericSchema<unknown, HeadingBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({
      align: v.optional(alignSchema),
      fontSize: v.optional(fontSizeSchema),
    }),
    align: v.optional(alignSchema),
    color: v.optional(colorSchema),
    content: headingTextSchema,
    fontSize: v.optional(fontSizeSchema),
    level: v.picklist(LEVEL_OPTIONS.map(({ value }) => value)),
  });

const headingBlock = {
  defaults: {
    content: { content: [{ type: "paragraph" }], type: "doc" },
    level: 1,
  } satisfies HeadingBlockProps,
  fields: ({ level }, style): readonly SettingsField[] => [
    {
      invalidMessageId: "invalid.level",
      key: "level",
      labelId: "field.level",
      options: LEVEL_OPTIONS,
      type: "select",
    },
    alignField(HEADING_LOOK.align),
    colorField({ fallback: style.textColor ?? HEADING_LOOK.color }),
    fontSizeField(
      style[`heading${level}FontSize`] ?? HEADING_FONT_SIZES[level]
    ),
  ],
  label: "Heading",
  schema: headingBlockSchema,
  styles: (props, style) => {
    const {
      align = HEADING_LOOK.align,
      color = style.textColor ?? HEADING_LOOK.color,
      level,
    } = props;
    const fontSize =
      props.fontSize ??
      style[`heading${level}FontSize`] ??
      HEADING_FONT_SIZES[level];
    return {
      color,
      "font-size": `${fontSize}px`,
      "font-weight": "700",
      "line-height": lineHeightFor(fontSize),
      "text-align": align,
    };
  },
} satisfies BlockDefinition<HeadingBlockProps>;

/** What a Button looks like until a person changes it. */
const BUTTON_LOOK = {
  align: "left",
  backgroundColor: "#2563eb",
  color: "#ffffff",
} as const;

/** Properties of a Button Block (`type: "button"`). */
export interface ButtonBlockProps extends BlockBoxProps {
  /** Horizontal alignment of the button inside its Column. */
  align?: Align;
  /** Solid button fill color (`#rgb`, `#rrggbb`, or `rgb()` — no `rgba()`). */
  backgroundColor?: string;
  /** Button label text color. */
  color?: string;
  /** Destination link URL (`http:`, `https:`, `mailto:`, `tel:`, or Merge Tag). */
  href?: string;
  /** Plain-text button label (must contain at least one non-whitespace character). */
  label: string;
  /** Optional Phone-only overrides (`padding*`, `align`, `fontSize`). */
  phone?: PaddingProps & { align?: Align; fontSize?: number };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const buttonBlockSchema: v.GenericSchema<unknown, ButtonBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({
      align: v.optional(alignSchema),
      fontSize: v.optional(fontSizeSchema),
    }),
    align: v.optional(alignSchema),
    backgroundColor: v.optional(solidColorSchema),
    color: v.optional(colorSchema),
    href: v.optional(linkHrefSchema),
    // Plain text, because the whole Button is the link.
    // Not blank: \s is the white space trim() removes.
    label: v.pipe(v.string(), v.regex(/\S/u, "A Button needs a label")),
  });

const BUTTON_LABEL_FIELD: SettingsField = {
  invalidMessageId: "invalid.buttonLabel",
  key: "label",
  labelId: "field.buttonLabel",
  type: "text",
};

const BUTTON_TEXT_COLOR_FIELD = colorField({
  fallback: BUTTON_LOOK.color,
  labelId: "field.textColor",
});

const BUTTON_ALIGN_FIELD = alignField(BUTTON_LOOK.align);

const buttonBlock = {
  defaults: { label: "Button" } satisfies ButtonBlockProps,
  fields: (_props, style): readonly SettingsField[] => [
    BUTTON_LABEL_FIELD,
    LINK_FIELD,
    colorField({
      fallback: style.buttonBackgroundColor ?? BUTTON_LOOK.backgroundColor,
      invalidMessageId: "invalid.solidColor",
      key: "backgroundColor",
      labelId: "field.backgroundColor",
    }),
    BUTTON_TEXT_COLOR_FIELD,
    BUTTON_ALIGN_FIELD,
  ],
  label: "Button",
  schema: buttonBlockSchema,
  styles: (props, style) => {
    const {
      align = BUTTON_LOOK.align,
      backgroundColor = style.buttonBackgroundColor ??
        BUTTON_LOOK.backgroundColor,
      color = BUTTON_LOOK.color,
    } = props;
    // Only a Phone value gives a Button a font size of its own.
    const textFontSize =
      (props as { fontSize?: number }).fontSize ?? style.textFontSize;
    // Corners in its Box shape the Button itself, over Email style's.
    const buttonBorderRadius = props.borderRadius ?? style.buttonBorderRadius;
    return {
      "background-color": backgroundColor,
      color,
      "text-align": align,
      // Only when set, as without them a Button has MJML's corners and the
      // size every Block shares.
      ...(buttonBorderRadius === undefined
        ? {}
        : { "border-radius": `${buttonBorderRadius}px` }),
      ...(textFontSize === undefined
        ? {}
        : { "font-size": `${textFontSize}px` }),
    };
  },
} satisfies BlockDefinition<ButtonBlockProps>;

/** Properties of an Image Block (`type: "image"`). */
export interface ImageBlockProps extends BlockBoxProps {
  /** Horizontal alignment of the image inside its Column. */
  align?: Align;
  /** Alternative text for screen readers and blocked images (required when `href` is set). */
  alt?: string;
  /** Marks the image as purely decorative (`alt=""`, cannot have `alt` or `href`). */
  decorative?: boolean;
  /** Destination link URL (requires non-blank `alt` and `decorative !== true`). */
  href?: string;
  /** Optional Phone-only overrides (`padding*`, `align`, `width`). */
  phone?: PaddingProps & { align?: Align; width?: number };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
  /** Image URL (`http:`, `https:`, or Merge Tag). */
  src?: string;
  /** Displayed width in whole pixels (`>= 1`). */
  width?: number;
}

const imageBlockSchema: v.GenericSchema<unknown, ImageBlockProps> = v.pipe(
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({
      align: v.optional(alignSchema),
      width: v.optional(wholePixelsSchema),
    }),
    align: v.optional(alignSchema),
    alt: v.optional(v.string()),
    /** Adds nothing to what the email says, so a screen reader skips it. */
    decorative: v.optional(v.boolean()),
    href: v.optional(linkHrefSchema),
    // Optional, because a new Image has no URL until a person gives it one.
    src: v.optional(imageSrcSchema),
    // No maximum, as MJML and the canvas both stop at the Column's width.
    width: v.optional(wholePixelsSchema),
  }),
  // Alt text is all that can name a link around an image. A decorative Image
  // has none, so a link on one is the next check's to refuse.
  omitFromJsonSchema(
    v.check(
      ({ alt, decorative, href }) =>
        decorative || href === undefined || hasAltText(alt),
      "A linked Image needs alt text"
    )
  ),
  // Exported with empty alt text, so nothing would name a link around it.
  omitFromJsonSchema(
    v.check(
      ({ alt, decorative, href }) =>
        !decorative || (alt === undefined && href === undefined),
      "A decorative Image can't have alt text or a link"
    )
  )
);

/** A decorative Image has no alt text field, as it can't have any. */
const imageFields = (
  link: SettingsField,
  { decorative = false } = {}
): readonly SettingsField[] => [
  {
    descriptionId: "field.imageUrl.description",
    invalidMessageId: "invalid.imageUrl",
    key: "src",
    labelId: "field.imageUrl",
    type: "text",
  },
  {
    default: false,
    invalidMessageId: "invalid.decorative",
    key: "decorative",
    labelId: "field.decorative",
    type: "toggle",
  },
  ...(decorative ? [] : [ALT_TEXT_FIELD]),
  {
    ...pixelField("width", "field.width"),
    descriptionId: "field.imageWidth.description",
  },
  link,
];

const IMAGE_FIELDS = imageFields(LINK_FIELD);

const IMAGE_FIELDS_WITHOUT_ALT = imageFields({
  ...LINK_FIELD,
  descriptionId: "field.link.needsAltText",
  disabled: true,
});

const DECORATIVE_IMAGE_FIELDS = imageFields(
  { ...LINK_FIELD, descriptionId: "field.link.decorative", disabled: true },
  { decorative: true }
);

const imageBlock = {
  defaults: {} satisfies ImageBlockProps,
  fields: ({ alt, decorative }) => {
    if (decorative) {
      return DECORATIVE_IMAGE_FIELDS;
    }
    return hasAltText(alt) ? IMAGE_FIELDS : IMAGE_FIELDS_WITHOUT_ALT;
  },
  label: "Image",
  schema: imageBlockSchema,
  styles: ({ align, width }): Record<string, string> => ({
    ...(align === undefined ? {} : { "text-align": align }),
    ...(width === undefined ? {} : { width: `${width}px` }),
  }),
} satisfies BlockDefinition<ImageBlockProps>;

/** What a Divider looks like until a person changes it. */
const DIVIDER_LOOK = { color: "#d4d4d8", thickness: 1 } as const;

const MAX_DIVIDER_THICKNESS = 100;

/** Properties of a Divider Block (`type: "divider"`). */
export interface DividerBlockProps extends BlockBoxProps {
  /** Line color (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  color?: string;
  /** Optional Phone-only padding overrides. */
  phone?: PaddingProps;
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
  /** Line thickness in pixels (`1`–`100`). Defaults to `1`. */
  thickness?: number;
}

const dividerBlockSchema: v.GenericSchema<unknown, DividerBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries(),
    color: v.optional(colorSchema),
    thickness: v.optional(pixelSchema(MAX_DIVIDER_THICKNESS)),
  });

const DIVIDER_FIELDS: readonly SettingsField[] = [
  colorField({ fallback: DIVIDER_LOOK.color }),
  pixelField("thickness", "field.thickness", {
    fallback: DIVIDER_LOOK.thickness,
    max: MAX_DIVIDER_THICKNESS,
  }),
];

const dividerBlock = {
  defaults: {} satisfies DividerBlockProps,
  fields: () => DIVIDER_FIELDS,
  label: "Divider",
  schema: dividerBlockSchema,
  styles: ({
    color = DIVIDER_LOOK.color,
    thickness = DIVIDER_LOOK.thickness,
  }) => ({
    "border-color": color,
    "border-width": `${thickness}px`,
  }),
} satisfies BlockDefinition<DividerBlockProps>;

const DEFAULT_SPACER_HEIGHT = 24;

const MAX_SPACER_HEIGHT = 1000;

/** Properties of a Spacer Block (`type: "spacer"`). */
export interface SpacerBlockProps extends BlockBoxProps {
  /** Vertical gap height in pixels (`1`–`1000`). Defaults to `24`. */
  height?: number;
  /** Optional Phone-only overrides (`padding*` and `height`). */
  phone?: PaddingProps & { height?: number };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const spacerBlockSchema: v.GenericSchema<unknown, SpacerBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({ height: v.optional(pixelSchema(MAX_SPACER_HEIGHT)) }),
    height: v.optional(pixelSchema(MAX_SPACER_HEIGHT)),
  });

const SPACER_FIELDS: readonly SettingsField[] = [
  pixelField("height", "field.height", {
    fallback: DEFAULT_SPACER_HEIGHT,
    max: MAX_SPACER_HEIGHT,
  }),
];

const spacerBlock = {
  defaults: {} satisfies SpacerBlockProps,
  fields: () => SPACER_FIELDS,
  label: "Spacer",
  schema: spacerBlockSchema,
  styles: ({ height = DEFAULT_SPACER_HEIGHT }) => ({ height: `${height}px` }),
} satisfies BlockDefinition<SpacerBlockProps>;

const ICON_STYLE_OPTIONS = [
  { labelId: "iconStyle.color", value: "color" },
  { labelId: "iconStyle.white", value: "white" },
] as const;

/** At least 29px, Instagram's minimum. */
const ICON_SIZE_OPTIONS = [
  { labelId: "iconSize.32", value: 32 },
  { labelId: "iconSize.40", value: 40 },
  { labelId: "iconSize.48", value: 48 },
] as const;

/** Properties of a Social Block (`type: "social"`). */
export interface SocialBlockProps extends BlockBoxProps {
  /** Horizontal alignment of the icon row. Defaults to `"left"`. */
  align?: Align;
  /** Icon width and height in pixels (`32`, `40`, or `48`). */
  iconSize?: SocialIconSize;
  /** Icon color style (`"color"` or `"white"`). */
  iconStyle?: SocialIconStyle;
  /** Ordered list of linked social networks (each network at most once). */
  links: SocialLink[];
  /** Optional Phone-only overrides (`padding*` and `align`). */
  phone?: PaddingProps & { align?: Align };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const socialBlockSchema: v.GenericSchema<unknown, SocialBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({ align: v.optional(alignSchema) }),
    align: v.optional(alignSchema),
    iconSize: v.optional(
      v.picklist(ICON_SIZE_OPTIONS.map(({ value }) => value))
    ),
    iconStyle: v.optional(
      v.picklist(ICON_STYLE_OPTIONS.map(({ value }) => value))
    ),
    // In the person's order. A link without a URL is kept, and left out of the email.
    links: v.pipe(
      v.array(
        v.strictObject({
          network: v.picklist(
            Object.keys(SOCIAL_NETWORKS) as (keyof typeof SOCIAL_NETWORKS)[]
          ),
          url: v.optional(linkHrefSchema),
        })
      ),
      omitFromJsonSchema(
        v.check(
          (links) =>
            new Set(links.map(({ network }) => network)).size === links.length,
          "A Social Block can link each network only once"
        )
      )
    ),
  });

const SOCIAL_FIELDS: readonly SettingsField[] = [
  {
    allAddedId: "field.socialLinks.allAdded",
    chooseLabelId: "field.socialLinks.choose",
    descriptionId: "field.socialLinks.description",
    invalidMessageId: "invalid.socialLinks",
    itemFields: [
      {
        invalidMessageId: "invalid.link",
        key: "url",
        labelId: "field.socialUrl",
        type: "text",
      },
    ],
    itemKey: "network",
    key: "links",
    labelId: "field.socialLinks",
    options: Object.keys(SOCIAL_NETWORKS).map((value) => ({
      labelId: `network.${value}`,
      value,
    })),
    type: "list",
  },
  {
    default: SOCIAL_LOOK.iconStyle,
    descriptionId: "field.iconStyle.description",
    invalidMessageId: "invalid.iconStyle",
    key: "iconStyle",
    labelId: "field.iconStyle",
    options: ICON_STYLE_OPTIONS,
    type: "select",
  },
  {
    default: SOCIAL_LOOK.iconSize,
    invalidMessageId: "invalid.iconSize",
    key: "iconSize",
    labelId: "field.iconSize",
    options: ICON_SIZE_OPTIONS,
    type: "select",
  },
  alignField(SOCIAL_LOOK.align),
];

const socialBlock = {
  defaults: { links: [] } satisfies SocialBlockProps,
  fields: () => SOCIAL_FIELDS,
  label: "Social",
  schema: socialBlockSchema,
  styles: ({ align = SOCIAL_LOOK.align }) => ({ "text-align": align }),
} satisfies BlockDefinition<SocialBlockProps>;

/** Properties of a Menu Block (`type: "menu"`). */
export interface MenuBlockProps extends BlockBoxProps {
  /** Horizontal alignment of the menu links. Defaults to `"left"`. */
  align?: Align;
  /** Link text color. */
  color?: string;
  /** Link font size in pixels (`1`–`200`). */
  fontSize?: number;
  /** Horizontal spacing between menu links in pixels (`1`–`100`). */
  gap?: number;
  /** Ordered list of navigation links. */
  links: MenuLink[];
  /** Optional Phone-only overrides (`padding*`, `align`, `fontSize`). */
  phone?: PaddingProps & { align?: Align; fontSize?: number };
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const menuBlockSchema: v.GenericSchema<unknown, MenuBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({
      align: v.optional(alignSchema),
      fontSize: v.optional(fontSizeSchema),
    }),
    align: v.optional(alignSchema),
    color: v.optional(colorSchema),
    fontSize: v.optional(fontSizeSchema),
    gap: v.optional(pixelSchema(MAX_MENU_GAP)),
    // In the person's order. A link without a label or a URL is kept, and left
    // out of the email.
    links: v.array(
      v.pipe(
        v.unknown(),
        plainObject,
        v.strictObject({
          // Plain text, as the whole label is the link. Not blank.
          label: v.optional(
            v.pipe(
              v.string(),
              v.regex(/\S/u, "A Menu link's label can't be blank")
            )
          ),
          url: v.optional(linkHrefSchema),
        })
      )
    ),
  });

const MENU_LINKS_FIELD: SettingsField = {
  addLabelId: "field.menuLinks.add",
  descriptionId: "field.menuLinks.description",
  invalidMessageId: "invalid.menuLinks",
  itemFields: [
    {
      invalidMessageId: "invalid.menuLabel",
      key: "label",
      labelId: "field.menuLabel",
      type: "text",
    },
    {
      invalidMessageId: "invalid.link",
      key: "url",
      labelId: "field.link",
      type: "text",
    },
  ],
  itemNameId: "field.menuLinks.item",
  key: "links",
  labelId: "field.menuLinks",
  type: "list",
};

const MENU_ALIGN_FIELD = alignField(MENU_LOOK.align);

const MENU_GAP_FIELD = pixelField("gap", "field.menuGap", {
  fallback: MENU_LOOK.gap,
  max: MAX_MENU_GAP,
});

const menuBlock = {
  defaults: { links: [] } satisfies MenuBlockProps,
  fields: (_props, style): readonly SettingsField[] => [
    MENU_LINKS_FIELD,
    MENU_ALIGN_FIELD,
    colorField({
      fallback: style.textColor ?? MENU_LOOK.color,
      labelId: "field.textColor",
    }),
    fontSizeField(style.textFontSize ?? MENU_LOOK.fontSize),
    MENU_GAP_FIELD,
  ],
  label: "Menu",
  schema: menuBlockSchema,
  styles: (props, { textColor, textFontSize }) => {
    const {
      align = MENU_LOOK.align,
      color = textColor ?? MENU_LOOK.color,
      fontSize = textFontSize ?? MENU_LOOK.fontSize,
    } = props;
    return {
      color,
      "font-size": `${fontSize}px`,
      "line-height": lineHeightFor(fontSize),
      "text-align": align,
    };
  },
} satisfies BlockDefinition<MenuBlockProps>;

/** Properties of an HTML Block (`type: "html"`). */
export interface HtmlBlockProps extends BlockBoxProps {
  /** Custom HTML fragment (sanitized via `sanitizeEmailHtml()` on canvas and export). */
  html: string;
  /** Optional Phone-only padding overrides. */
  phone?: PaddingProps;
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const htmlBlockSchema: v.GenericSchema<unknown, HtmlBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries(),
    html: v.string(),
  });

const htmlBlock = {
  defaults: { html: "" } satisfies HtmlBlockProps,
  fields: () => [],
  label: "HTML",
  schema: htmlBlockSchema,
  styles: () => ({}),
} satisfies BlockDefinition<HtmlBlockProps>;

/** Properties of a Custom Block (`type: "custom"`). */
export interface CustomBlockProps extends BlockBoxProps {
  /** Identifier matching `CustomBlockDefinition.type` (for example `"countdown"`). */
  customType: string;
  /** Custom Block payload validated by the matching `CustomBlockDefinition`. */
  data: Record<string, unknown>;
  /** Optional Phone-only padding overrides. */
  phone?: PaddingProps;
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
}

const customBlockSchema: v.GenericSchema<unknown, CustomBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries(),
    customType: v.pipe(
      v.string(),
      v.regex(
        CUSTOM_BLOCK_TYPE_PATTERN,
        "A Custom Block's type must start with a lowercase letter and use only lowercase letters, digits, colons, underscores or hyphens"
      )
    ),
    data: v.pipe(v.unknown(), plainObject, v.looseObject({})),
  });

const customBlock = {
  defaults: {
    customType: countdownBlock.type,
    data: { ...countdownBlock.defaults },
  } satisfies CustomBlockProps,
  fields: () => [],
  label: "Custom",
  schema: customBlockSchema,
  styles: () => ({}),
} satisfies BlockDefinition<CustomBlockProps>;

/** Each type of Block, in the order the palette shows them. */
const BLOCKS = [
  ["text", textBlock],
  ["heading", headingBlock],
  ["image", imageBlock],
  ["button", buttonBlock],
  ["divider", dividerBlock],
  ["spacer", spacerBlock],
  ["social", socialBlock],
  ["menu", menuBlock],
  ["video", videoBlock],
  ["html", htmlBlock],
  ["table", tableBlock],
  ["custom", customBlock],
] as const;

/**
 * Each type's definition, found by its type. Each one takes only its own type's
 * props, which is safe as they're checked against its schema before they're
 * used, as a loaded email's and a Command's are.
 */
export const blockDefinitions = new Map(
  BLOCKS as unknown as readonly (readonly [string, BlockDefinition])[]
);

/** Map from every built-in `BlockType` to its strongly typed `props` interface. */
export interface BlockProps {
  text: TextBlockProps;
  heading: HeadingBlockProps;
  image: ImageBlockProps;
  button: ButtonBlockProps;
  divider: DividerBlockProps;
  spacer: SpacerBlockProps;
  social: SocialBlockProps;
  menu: MenuBlockProps;
  video: VideoBlockProps;
  html: HtmlBlockProps;
  table: TableBlockProps;
  custom: CustomBlockProps;
}

/** Each type of Block, from the one list of them. */
export type BlockType = keyof BlockProps;

/** The types of Block a person can add, in the order the palette shows them. */
export const BLOCK_TYPES: readonly {
  readonly label: string;
  readonly type: BlockType;
}[] = BLOCKS.map(([type, { label }]) => ({ label, type }));

/** An object schema's entries, inside the checks of a pipe if it's in one. */
const entriesOf = (schema: v.GenericSchema): v.ObjectEntries => {
  const object =
    "pipe" in schema
      ? (schema.pipe as object[]).find((step) => "entries" in step)
      : schema;
  return (object as { entries: v.ObjectEntries }).entries;
};

/**
 * What `phoneValueKeys` asks for Phone-only settings of.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export type PhoneValueTarget =
  | { kind: "row" }
  | { kind: "column" }
  | { kind: "block"; type: BlockType };

const targetSchema = (target: PhoneValueTarget) => {
  switch (target.kind) {
    case "row": {
      return rowPropsSchema;
    }
    case "column": {
      return columnPropsSchema;
    }
    case "block": {
      return blockDefinitions.get(target.type)?.schema;
    }
    default: {
      throw new Error("Unknown Phone target");
    }
  }
};

/**
 * The settings of a Row, Column, or Block type that can have a Phone value,
 * from its schema.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const phoneValueKeys = (target: PhoneValueTarget): readonly string[] => {
  const schema = targetSchema(target);
  const phone = schema && entriesOf(schema).phone;
  return phone && "wrapped" in phone
    ? Object.keys(entriesOf(phone.wrapped as v.GenericSchema))
    : [];
};

/**
 * What a change to a Block's props sets, with the props that follow it, such
 * as a Video's drawn copy, which a new thumbnail drops.
 */
export const blockChanges = (
  { props, type }: Pick<Block, "props" | "type">,
  changes: Record<string, unknown>
) => blockDefinitions.get(type)?.changes?.(props, changes) ?? changes;

const definitionOf = (type: BlockType) => {
  const definition = blockDefinitions.get(type);
  if (!definition) {
    throw new Error(`Unknown Block type "${type}"`);
  }
  return definition;
};

export const validateProps = (
  block: Pick<Block, "id" | "type">,
  props: unknown
) =>
  parseProps(
    // Safe: `block.type` selects that Block type's own props schema.
    definitionOf(block.type).schema as v.GenericSchema<unknown, Block["props"]>,
    props,
    `Block "${block.id}"`
  );

/**
 * A Block's CSS, for both the canvas and the email output, from its own props,
 * then the email's Email style, then the built-in look. Its props must be
 * valid, as in a loaded document, because they're not checked again here.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const blockStyles = (
  { props, type }: Pick<Block, "props" | "type">,
  style: EmailStyle = {}
) => blockDefinitions.get(type)?.styles(props, style) ?? {};

/**
 * The settings panel's fields for a Block, with defaults reflecting `style`
 * when given.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const blockSettingsFields = (
  { props, type }: Pick<Block, "props" | "type">,
  style: EmailStyle = {}
) => blockDefinitions.get(type)?.fields(props, style) ?? [];

/**
 * Returns a fresh cloned copy of the default `props` for any built-in Block
 * type, or for a specific Custom Block when `type === "custom"` and
 * `options.customType` is provided.
 */
export const getBlockDefaults = <Type extends BlockType>(
  type: Type,
  options?: {
    readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
    readonly customType?: string | undefined;
  }
): BlockProps[Type] => {
  if (type === "custom" && options?.customType !== undefined) {
    const map = resolveCustomBlockMap(
      options.customBlocks,
      BUILTIN_CUSTOM_BLOCKS
    );
    const def = map.get(options.customType);
    return {
      customType: options.customType,
      data: def ? structuredClone(def.defaults) : {},
    } as BlockProps[Type];
  }
  return structuredClone(definitionOf(type).defaults) as BlockProps[Type];
};
