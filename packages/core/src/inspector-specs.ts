import { blockBoxFields, SOCIAL_NETWORKS } from "./block-geometry.js";
import {
  BUTTON_CORNERS,
  BUTTON_LOOK,
  HEADING_FONT_SIZES,
  TEXT_LOOK,
} from "./block-look.js";
import { blockSettingsFields, phoneValueKeys } from "./blocks.js";
import type { BlockProps, BlockType } from "./blocks.js";
import { MAX_CORNERS } from "./box-settings.js";
import { COLUMN_SETTINGS_FIELDS } from "./column-settings.js";
import type { EmailStyle, Row } from "./document.js";
import { EMAIL_SETTINGS_FIELDS } from "./email-settings.js";
import { rowSettingsFields } from "./row-settings.js";
import type { SettingsField } from "./settings-fields.js";
import { MAX_TABLE_CELL_PADDING, TABLE_LOOK } from "./table-block.js";
import { MAX_FONT_SIZE } from "./value-schemas.js";

/** Grouping section for a public Inspector field descriptor. */
export type FieldSpecSection = "content" | "box" | "layout" | "email";

/** One choice in a `"select"` or keyed `"list"` `FieldSpec`. */
export interface FieldSpecOption {
  readonly label: string;
  readonly value: number | string;
  readonly description?: string | undefined;
}

/** One sub-field inside each item of a `"list"` `FieldSpec`. */
export interface FieldSpecListItemField {
  readonly key: string;
  readonly label: string;
  readonly type: "text";
}

interface FieldSpecBase {
  /** Property name on the target (`Block.props`, `Row.props`, `Column.props`, `EmailSettings`, or `EmailStyle`). */
  readonly key: string;
  /** Plain English label for the control. */
  readonly label: string;
  /** Optional plain English help text explaining the control or why it is disabled. */
  readonly description?: string | undefined;
  /** Logical Inspector group (`"content"`, `"box"`, `"layout"`, or `"email"`). */
  readonly section: FieldSpecSection;
  /** Effective default value when the property is unset. */
  readonly default?: boolean | number | string | undefined;
  /** True when the control is currently unavailable given sibling properties (e.g. Image link without alt text). */
  readonly disabled?: boolean | undefined;
  /** True when this key supports per-phone overrides in `props.phone`. */
  readonly supportsPhone: boolean;
}

/**
 * Plain-English, label-ID-free Inspector field descriptor for built-in Blocks,
 * Rows, Columns, Email settings, and Email style tokens.
 */
export type FieldSpec = FieldSpecBase &
  (
    | { readonly type: "text" }
    | { readonly type: "color"; readonly solidOnly?: boolean | undefined }
    | {
        readonly type: "number";
        readonly min: number;
        readonly max?: number | undefined;
        readonly unit: "px";
      }
    | {
        readonly type: "select";
        readonly options: readonly FieldSpecOption[];
      }
    | { readonly type: "toggle" }
    | {
        readonly type: "list";
        readonly itemKey?: string | undefined;
        readonly itemFields: readonly FieldSpecListItemField[];
        readonly options?: readonly FieldSpecOption[] | undefined;
      }
  );

const LABELS: Readonly<Record<string, string>> = {
  "align.center": "Center",
  "align.left": "Left",
  "align.right": "Right",
  "borderStyle.dashed": "Dashed",
  "borderStyle.dotted": "Dotted",
  "borderStyle.solid": "Solid",
  "field.alignment": "Alignment",
  "field.altText": "Alt text",
  "field.backgroundColor": "Background color",
  "field.borderColor": "Border color",
  "field.borderRadius": "Corners",
  "field.borderStyle": "Border style",
  "field.borderWidth": "Border width",
  "field.boxBackgroundColor": "Background",
  "field.buttonLabel": "Label",
  "field.color": "Color",
  "field.decorative": "Decorative",
  "field.font": "Font",
  "field.fontSize": "Font size",
  "field.height": "Height",
  "field.iconSize": "Icon size",
  "field.iconStyle": "Icon style",
  "field.imageUrl": "Image URL",
  "field.language": "Language",
  "field.level": "Level",
  "field.lineColor": "Line color",
  "field.link": "Link",
  "field.menuGap": "Space between links",
  "field.menuLabel": "Label",
  "field.menuLinks": "Links",
  "field.paddingBottom": "Bottom padding",
  "field.paddingLeft": "Left padding",
  "field.paddingRight": "Right padding",
  "field.paddingTop": "Top padding",
  "field.play": "Play button",
  "field.preheader": "Preheader",
  "field.reverseOnPhone": "Reverse columns on phone",
  "field.socialLinks": "Links",
  "field.socialUrl": "URL",
  "field.stackOnPhone": "Stack Columns on phones",
  "field.textColor": "Text color",
  "field.thickness": "Thickness",
  "field.thumbnail": "Thumbnail URL",
  "field.verticalAlign": "Align",
  "field.videoLabel": "Line text",
  "field.videoUrl": "Video link",
  "field.width": "Width",
  "font.arial": "Arial",
  "font.courierNew": "Courier New",
  "font.georgia": "Georgia",
  "font.tahoma": "Tahoma",
  "font.timesNewRoman": "Times New Roman",
  "font.verdana": "Verdana",
  "iconSize.32": "32px",
  "iconSize.40": "40px",
  "iconSize.48": "48px",
  "iconStyle.color": "Color",
  "iconStyle.white": "White",
  "level.1": "Heading 1",
  "level.2": "Heading 2",
  "level.3": "Heading 3",
  "play.below": "Below the picture",
  "play.none": "None",
  "play.on": "On the picture",
  "verticalAlign.bottom": "Bottom",
  "verticalAlign.middle": "Middle",
  "verticalAlign.top": "Top",
};

const DESCRIPTIONS: Readonly<Record<string, string>> = {
  "field.altText.description":
    "What a screen reader says, and what shows if images are off.",
  "field.iconStyle.description":
    "White is for a dark background. Color icons show on light and dark backgrounds.",
  "field.imageUrl.description": "A URL, or a Merge Tag such as {{logo_url}}.",
  "field.imageWidth.description": "Leave empty to fill the Column.",
  "field.language.description":
    "A language code, such as en or pt-BR, or one Merge Tag.",
  "field.link.decorative": "A decorative image can't have a link.",
  "field.link.description": "A URL, or a Merge Tag such as {{cta_url}}.",
  "field.link.needsAltText":
    "Add alt text first, as a screen reader says it for the link.",
  "field.menuLinks.description":
    "In the order they show. Each URL can be a Merge Tag such as {{shop_url}}.",
  "field.preheader.description":
    "The short text inboxes show after the subject.",
  "field.reverseOnPhone.description":
    "Shows the last Column first when Columns stack on phones.",
  "field.socialLinks.description":
    "Each URL can be a Merge Tag such as {{facebook_url}}.",
  "field.stackOnPhone.description":
    "On screens under 480px wide. Off keeps the Columns side by side.",
  "field.thumbnail.description":
    "A URL, or a Merge Tag such as {{video_thumbnail}}.",
  "field.videoAlt.description":
    "What the thumbnail shows. A screen reader says it for the link to the video.",
  "field.videoUrl.description":
    "Where readers watch it, or a Merge Tag such as {{video_url}}.",
  "play.below.description":
    "A line under it, with a play mark and its words. Works in every email app.",
  "play.none.description":
    "Just the picture. Some readers won't know it's a video.",
  "play.on.description":
    "A play button drawn into a copy of the thumbnail, uploaded for you.",
};

const resolveLabel = (id: string): string => {
  if (id.startsWith("network.")) {
    const network = id.slice("network.".length) as keyof typeof SOCIAL_NETWORKS;
    return SOCIAL_NETWORKS[network] ?? id;
  }
  return LABELS[id] ?? id;
};

const resolveDescription = (id?: string): string | undefined =>
  id === undefined ? undefined : DESCRIPTIONS[id];

const toFieldSpec = (
  field: SettingsField,
  section: FieldSpecSection,
  phoneKeys: ReadonlySet<string>
): FieldSpec => {
  const description = resolveDescription(field.descriptionId);
  const base: FieldSpecBase = {
    ...(field.default === undefined ? {} : { default: field.default }),
    ...(description === undefined ? {} : { description }),
    ...(field.disabled === undefined ? {} : { disabled: field.disabled }),
    key: field.key,
    label: resolveLabel(field.labelId),
    section,
    supportsPhone: phoneKeys.has(field.key),
  };

  switch (field.type) {
    case "color": {
      return {
        ...base,
        ...(field.invalidMessageId === "invalid.solidColor"
          ? { solidOnly: true }
          : {}),
        type: "color",
      };
    }
    case "number": {
      return {
        ...base,
        ...(field.max === undefined ? {} : { max: field.max }),
        min: field.min,
        type: "number",
        unit: field.unit,
      };
    }
    case "select": {
      return {
        ...base,
        options: field.options.map((opt) => {
          const optDescription = resolveDescription(opt.descriptionId);
          return {
            ...(optDescription === undefined
              ? {}
              : { description: optDescription }),
            label: resolveLabel(opt.labelId),
            value: opt.value,
          };
        }),
        type: "select",
      };
    }
    case "list": {
      return {
        ...base,
        itemFields: field.itemFields.map((item) => ({
          key: item.key,
          label: resolveLabel(item.labelId),
          type: "text" as const,
        })),
        ...(field.itemKey === undefined
          ? {}
          : {
              itemKey: field.itemKey,
              options: field.options.map((opt) => ({
                label: resolveLabel(opt.labelId),
                value: opt.value,
              })),
            }),
        type: "list",
      };
    }
    case "toggle": {
      return { ...base, type: "toggle" };
    }
    default: {
      return { ...base, type: "text" };
    }
  }
};

const tableContentFieldSpecs = (
  style: EmailStyle,
  phoneKeys: ReadonlySet<string>
): readonly FieldSpec[] => [
  {
    default: TABLE_LOOK.headerRow,
    key: "headerRow",
    label: "Header row",
    section: "content",
    supportsPhone: false,
    type: "toggle",
  },
  {
    default: TABLE_LOOK.striped,
    key: "striped",
    label: "Striped rows",
    section: "content",
    supportsPhone: false,
    type: "toggle",
  },
  {
    default: TABLE_LOOK.cellPadding,
    key: "cellPadding",
    label: "Cell padding",
    max: MAX_TABLE_CELL_PADDING,
    min: 0,
    section: "content",
    supportsPhone: false,
    type: "number",
    unit: "px",
  },
  {
    default: style.textColor ?? TABLE_LOOK.color,
    key: "color",
    label: "Text color",
    section: "content",
    supportsPhone: false,
    type: "color",
  },
  {
    default: style.textFontSize ?? TABLE_LOOK.fontSize,
    key: "fontSize",
    label: "Font size",
    max: MAX_FONT_SIZE,
    min: 1,
    section: "content",
    supportsPhone: phoneKeys.has("fontSize"),
    type: "number",
    unit: "px",
  },
  {
    default: TABLE_LOOK.borderColor,
    key: "borderColor",
    label: "Border color",
    section: "content",
    supportsPhone: false,
    type: "color",
  },
  {
    default: TABLE_LOOK.headerBackgroundColor,
    key: "headerBackgroundColor",
    label: "Header background",
    section: "content",
    supportsPhone: false,
    type: "color",
  },
  {
    default: TABLE_LOOK.headerTextColor,
    key: "headerTextColor",
    label: "Header text color",
    section: "content",
    supportsPhone: false,
    type: "color",
  },
];

const EMPTY_PHONE_KEYS = new Set<string>();

const FONT_OPTIONS: readonly FieldSpecOption[] = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
  { label: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { label: "Tahoma", value: "Tahoma, Verdana, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
];

type BlockFieldSpecInput = {
  [Type in BlockType]: {
    readonly props: BlockProps[Type];
    readonly type: Type;
  };
}[BlockType];

/**
 * Returns plain-English Inspector field descriptors for a Block's content
 * settings (`section: "content"`) and Box settings (`section: "box"`), with
 * resolved defaults from `style` and per-field `supportsPhone` metadata.
 */
export const getBlockFieldSpecs = (
  block: BlockFieldSpecInput,
  style: EmailStyle = {}
): readonly FieldSpec[] => {
  const phoneKeys = new Set(
    phoneValueKeys({ kind: "block", type: block.type })
  );
  const baseContentFields =
    block.type === "table"
      ? tableContentFieldSpecs(style, phoneKeys)
      : blockSettingsFields(block, style).map((field) =>
          toFieldSpec(field, "content", phoneKeys)
        );
  const contentFields: readonly FieldSpec[] =
    block.type === "image"
      ? [
          ...baseContentFields,
          {
            default: "center",
            key: "align",
            label: "Alignment",
            options: [
              { label: "Left", value: "left" },
              { label: "Center", value: "center" },
              { label: "Right", value: "right" },
            ],
            section: "content",
            supportsPhone: phoneKeys.has("align"),
            type: "select",
          },
        ]
      : baseContentFields;
  const contentKeys = new Set(contentFields.map((field) => field.key));
  const boxFields = blockBoxFields(block.type, style)
    .filter((field) => !contentKeys.has(field.key))
    .map((field) => toFieldSpec(field, "box", phoneKeys));
  return [...contentFields, ...boxFields];
};

/**
 * Returns plain-English Inspector field descriptors for a Row, including
 * multi-Column responsive toggles (`stackOnPhone`, `reverseOnPhone`) when the
 * Row has more than one Column.
 */
export const getRowFieldSpecs = (
  row: Pick<Row, "columns">
): readonly FieldSpec[] => {
  const phoneKeys = new Set(phoneValueKeys({ kind: "row" }));
  const fields = rowSettingsFields(row).map((field) =>
    toFieldSpec(field, "layout", phoneKeys)
  );
  if (row.columns.length > 1) {
    fields.push({
      default: false,
      description: DESCRIPTIONS["field.reverseOnPhone.description"],
      key: "reverseOnPhone",
      label: "Reverse columns on phone",
      section: "layout",
      supportsPhone: false,
      type: "toggle",
    });
  }
  return fields;
};

/** Returns plain-English Inspector field descriptors for a Column. */
export const getColumnFieldSpecs = (): readonly FieldSpec[] => {
  const phoneKeys = new Set(phoneValueKeys({ kind: "column" }));
  return COLUMN_SETTINGS_FIELDS.map((field) =>
    toFieldSpec(field, "layout", phoneKeys)
  );
};

/** Returns plain-English Inspector field descriptors for Email settings (`document.settings`). */
export const getEmailFieldSpecs = (): readonly FieldSpec[] => [
  ...EMAIL_SETTINGS_FIELDS.map((field) =>
    toFieldSpec(field, "email", EMPTY_PHONE_KEYS)
  ),
  {
    default: "ltr",
    key: "direction",
    label: "Text direction",
    options: [
      { label: "Left to right", value: "ltr" },
      { label: "Right to left", value: "rtl" },
    ],
    section: "email",
    supportsPhone: false,
    type: "select",
  },
  {
    default: "handlebars",
    key: "mergeTagSyntax",
    label: "Merge tag syntax",
    options: [
      { label: "Handlebars", value: "handlebars" },
      { label: "Liquid", value: "liquid" },
      { label: "Jinja", value: "jinja" },
      { label: "Mailchimp", value: "mailchimp" },
    ],
    section: "email",
    supportsPhone: false,
    type: "select",
  },
  {
    key: "plainText",
    label: "Custom plain text",
    section: "email",
    supportsPhone: false,
    type: "text",
  },
];

/** Returns plain-English Inspector field descriptors for Email style tokens (`document.settings.style`). */
export const getEmailStyleFieldSpecs = (): readonly FieldSpec[] => [
  {
    key: "emailBackgroundColor",
    label: "Email background color",
    section: "email",
    supportsPhone: false,
    type: "color",
  },
  {
    default: TEXT_LOOK.color,
    key: "textColor",
    label: "Text color",
    section: "email",
    supportsPhone: false,
    type: "color",
  },
  {
    default: TEXT_LOOK.fontSize,
    key: "textFontSize",
    label: "Text font size",
    max: MAX_FONT_SIZE,
    min: 1,
    section: "email",
    supportsPhone: false,
    type: "number",
    unit: "px",
  },
  {
    key: "linkColor",
    label: "Link color",
    section: "email",
    supportsPhone: false,
    type: "color",
  },
  {
    key: "headingFontFamily",
    label: "Heading font",
    options: FONT_OPTIONS,
    section: "email",
    supportsPhone: false,
    type: "select",
  },
  {
    default: HEADING_FONT_SIZES[1],
    key: "heading1FontSize",
    label: "Heading 1 size",
    max: MAX_FONT_SIZE,
    min: 1,
    section: "email",
    supportsPhone: false,
    type: "number",
    unit: "px",
  },
  {
    default: HEADING_FONT_SIZES[2],
    key: "heading2FontSize",
    label: "Heading 2 size",
    max: MAX_FONT_SIZE,
    min: 1,
    section: "email",
    supportsPhone: false,
    type: "number",
    unit: "px",
  },
  {
    default: HEADING_FONT_SIZES[3],
    key: "heading3FontSize",
    label: "Heading 3 size",
    max: MAX_FONT_SIZE,
    min: 1,
    section: "email",
    supportsPhone: false,
    type: "number",
    unit: "px",
  },
  {
    default: BUTTON_LOOK.backgroundColor,
    key: "buttonBackgroundColor",
    label: "Button color",
    section: "email",
    solidOnly: true,
    supportsPhone: false,
    type: "color",
  },
  {
    default: BUTTON_CORNERS,
    key: "buttonBorderRadius",
    label: "Button corners",
    max: MAX_CORNERS,
    min: 0,
    section: "email",
    supportsPhone: false,
    type: "number",
    unit: "px",
  },
];
