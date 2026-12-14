import * as v from "valibot";

import type { BackgroundImage } from "./background-image.js";
import {
  backgroundImageSchema,
  backgroundImageStyles,
} from "./background-image.js";
import type { BorderProps, PaddingProps } from "./box-settings.js";
import {
  BORDER_FIELDS,
  borderEntries,
  borderStyles,
  paddingEntries,
  paddingFields,
  paddingStyles,
} from "./box-settings.js";
import { phoneEntry } from "./device-settings.js";
import type { Column } from "./document.js";
import { BACKGROUND_COLOR_FIELD } from "./settings-fields.js";
import type { SettingsField } from "./settings-fields.js";
import { colorSchema } from "./value-schemas.js";

/** Where a Column's Blocks sit when it's shorter than its Row. */
const VERTICAL_ALIGN_OPTIONS = [
  { labelId: "verticalAlign.top", value: "top" },
  { labelId: "verticalAlign.middle", value: "middle" },
  { labelId: "verticalAlign.bottom", value: "bottom" },
] as const;

/** Vertical alignment of a Column's Blocks inside its Row. */
export type VerticalAlign = (typeof VERTICAL_ALIGN_OPTIONS)[number]["value"];

/** Visual, layout, and Phone override settings for a Column. */
export interface ColumnProps extends PaddingProps, BorderProps {
  /** Column background color (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  backgroundColor?: string;
  /** Optional Column background image (rendered with CSS and Outlook VML). */
  backgroundImage?: BackgroundImage;
  /** Optional Phone-only padding overrides below the phone breakpoint. */
  phone?: PaddingProps;
  /** Vertical alignment of Blocks inside this Column (`"top"`, `"middle"`, or `"bottom"`). */
  verticalAlign?: VerticalAlign;
}

export const columnPropsSchema: v.GenericSchema<unknown, ColumnProps> =
  v.strictObject({
    backgroundColor: v.optional(colorSchema),
    backgroundImage: v.optional(backgroundImageSchema),
    ...paddingEntries,
    ...borderEntries,
    ...phoneEntry(),
    verticalAlign: v.optional(
      v.picklist(VERTICAL_ALIGN_OPTIONS.map(({ value }) => value))
    ),
  });

/**
 * The settings fields for a Column.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const COLUMN_SETTINGS_FIELDS: readonly SettingsField[] = [
  BACKGROUND_COLOR_FIELD,
  ...paddingFields(0),
  {
    default: "top",
    invalidMessageId: "invalid.verticalAlign",
    key: "verticalAlign",
    labelId: "field.verticalAlign",
    options: VERTICAL_ALIGN_OPTIONS,
    type: "select",
  },
  ...BORDER_FIELDS,
];

/**
 * A Column's CSS, for both the canvas and the email output, apart from its
 * alignment, which each draws its own way. Its props must be valid, as in a
 * loaded document, because they're not checked again here.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const columnStyles = ({
  props,
}: Pick<Column, "props">): Record<string, string> => {
  const { backgroundColor, backgroundImage, ...rest } = props;
  return {
    ...(backgroundColor === undefined
      ? {}
      : { "background-color": backgroundColor }),
    ...backgroundImageStyles(backgroundImage),
    ...paddingStyles(rest),
    ...borderStyles(rest),
  };
};
