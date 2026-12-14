import * as v from "valibot";

import type { BackgroundImage } from "./background-image.js";
import {
  backgroundImageSchema,
  backgroundImageStyles,
} from "./background-image.js";
import type { PaddingProps } from "./box-settings.js";
import {
  paddingEntries,
  paddingFields,
  paddingStyles,
} from "./box-settings.js";
import type { ShowOn } from "./device-settings.js";
import { deviceEntries } from "./device-settings.js";
import type { EmailStyle, Row } from "./document.js";
import type { DisplayCondition, LockConfig, RowLoop } from "./dynamic.js";
import {
  displayConditionSchema,
  lockConfigSchema,
  rowLoopSchema,
  syncedRowIdSchema,
  syncedRowNameSchema,
} from "./dynamic.js";
import { BACKGROUND_COLOR_FIELD } from "./settings-fields.js";
import type { SettingsField } from "./settings-fields.js";
import { colorSchema } from "./value-schemas.js";

/** Visual, responsive, dynamic, and governance settings for a Row. */
export interface RowProps extends PaddingProps {
  /** Row background color (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  backgroundColor?: string;
  /** Optional Row background image (rendered with CSS and Outlook VML). */
  backgroundImage?: BackgroundImage;
  /** Optional display rule controlling when the Row is rendered for a recipient. */
  condition?: DisplayCondition;
  /** Optional content/design governance lock on the Row and its Blocks. */
  lock?: LockConfig;
  /** Optional repeating loop metadata for rendering this Row per collection item. */
  loop?: RowLoop;
  /** Optional Phone-only padding overrides below the phone breakpoint. */
  phone?: PaddingProps;
  /** When `true`, reverses stacked Column order on phones (requires `stackOnPhone !== false`). */
  reverseOnPhone?: boolean;
  /** Restricts the Row to `"desktop"` or `"phone"`. Unset shows on all devices. */
  showOn?: ShowOn;
  /** Whether multi-Column Rows stack vertically on phones. Defaults to `true`. */
  stackOnPhone?: boolean;
  /** Identifier linking this Row to a host-managed Synced Row library entry. */
  syncedRowId?: string;
  /** Display name of the linked Synced Row shown in the editor UI. */
  syncedRowName?: string;
}

export const rowPropsSchema: v.GenericSchema<unknown, RowProps> =
  v.strictObject({
    backgroundColor: v.optional(colorSchema),
    backgroundImage: v.optional(backgroundImageSchema),
    condition: v.optional(displayConditionSchema),
    lock: v.optional(lockConfigSchema),
    loop: v.optional(rowLoopSchema),
    ...paddingEntries,
    ...deviceEntries(),
    reverseOnPhone: v.optional(v.boolean()),
    stackOnPhone: v.optional(v.boolean()),
    syncedRowId: v.optional(syncedRowIdSchema),
    syncedRowName: v.optional(syncedRowNameSchema),
  });

const ROW_FIELDS: readonly SettingsField[] = [
  BACKGROUND_COLOR_FIELD,
  ...paddingFields(0),
];

/** Columns only stack when there's more than one. */
const ROW_FIELDS_WITH_COLUMNS: readonly SettingsField[] = [
  ...ROW_FIELDS,
  {
    default: true,
    descriptionId: "field.stackOnPhone.description",
    invalidMessageId: "invalid.toggle",
    key: "stackOnPhone",
    labelId: "field.stackOnPhone",
    type: "toggle",
  },
];

/**
 * The settings panel's fields for a Row.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const rowSettingsFields = ({ columns }: Pick<Row, "columns">) =>
  columns.length > 1 ? ROW_FIELDS_WITH_COLUMNS : ROW_FIELDS;

/**
 * A Row's background color in the email: its own color, or else the Email
 * style's background color behind the Rows.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const rowBackground = (
  { props }: Pick<Row, "props">,
  { emailBackgroundColor }: EmailStyle
) => props.backgroundColor ?? emailBackgroundColor;

/**
 * A Row's CSS, for both the canvas and the email output. Its props must be
 * valid, as in a loaded document, because they're not checked again here.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const rowStyles = ({
  props,
}: Pick<Row, "props">): Record<string, string> => {
  const { backgroundColor, backgroundImage, ...padding } = props;
  return {
    ...(backgroundColor === undefined
      ? {}
      : { "background-color": backgroundColor }),
    ...backgroundImageStyles(backgroundImage),
    ...paddingStyles(padding),
  };
};
