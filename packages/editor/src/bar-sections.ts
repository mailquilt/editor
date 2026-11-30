import type { Block, Command, EmailStyle } from "@mailquilt/core";
import {
  blockBoxFields,
  blockStyles,
  blockSettingsFields,
  COLUMN_SETTINGS_FIELDS,
  EMAIL_LOOK,
  EMAIL_SETTINGS_FIELDS,
  phoneValueKeys,
  rowSettingsFields,
} from "@mailquilt/core/internal";
import type {
  ColumnProps,
  RowProps,
  SettingsField,
} from "@mailquilt/core/internal";

import { renderUpload } from "./bar-control-views.js";
import type { PanelApi } from "./panel-api.js";
import type {
  BlockPosition,
  ColumnPosition,
  RowPosition,
} from "./positions.js";
import { draftKey } from "./settings-panel.js";
import type { ListPart, SettingsSection } from "./settings-panel.js";
import { blockTypeName } from "./text.js";

/*
 * What the Selection bar and More show the settings of, and those settings:
 * each a section of fields, with the values a field shows while it's unset
 * and, in the Phone view, the Phone values.
 */

/** What the bar and More show: the selected Block, Row, Column, or the email. */
export type Target =
  | { kind: "block"; position: BlockPosition }
  | { kind: "row"; position: RowPosition }
  | { kind: "column"; position: ColumnPosition }
  | { kind: "email" };

export const targetOf = ({
  selectedBlock,
  selectedColumn,
  selectedRow,
}: PanelApi): Target => {
  if (selectedBlock) {
    return { kind: "block", position: selectedBlock };
  }
  if (selectedColumn) {
    return { kind: "column", position: selectedColumn };
  }
  return selectedRow
    ? { kind: "row", position: selectedRow }
    : { kind: "email" };
};

/** MJML's corners on a Button, which the Canvas draws too, in px. */
const BUTTON_CORNERS = "3px";

/** The Block section's ID, which keeps what's typed with the Block it's for. */
const BLOCK_SECTION_ID = "block";

/**
 * Where what's typed in a selected Block's field is kept, or in a list
 * field, in one of an item's fields.
 */
export const blockDraftKey = (
  blockId: string,
  fieldKey: string,
  part?: ListPart
) =>
  draftKey(
    { id: BLOCK_SECTION_ID, targetId: blockId },
    { key: fieldKey },
    part
  );

/** The CSS a Block's prop is drawn as, where Email style can give its value. */
const SHARED_PROPS = {
  backgroundColor: "background-color",
  color: "color",
  fontSize: "font-size",
} as const;

/**
 * A Block's fields, each showing what the Canvas draws while the Block sets
 * none of its own: Email style's value, or else the built-in look.
 */
const withSharedDefaults = (block: Block, style: EmailStyle) => {
  // Its other props stay, such as a Heading's level, which its size is for.
  const others = Object.fromEntries(
    Object.entries(block.props).filter(
      ([key]) => !Object.hasOwn(SHARED_PROPS, key)
    )
  );
  const shared = blockStyles(
    { props: others, type: block.type } as Block,
    style
  );
  return blockSettingsFields(block).map((field) => {
    const property = SHARED_PROPS[field.key as keyof typeof SHARED_PROPS];
    const value = property && shared[property];
    if (value === undefined) {
      return field;
    }
    return {
      ...field,
      default: field.type === "number" ? Number(value.slice(0, -2)) : value,
    };
  });
};

/**
 * In the Phone view, `section` as a phone shows it: each field that can have
 * a Phone value shows and changes that, or the setting's own value while it
 * has none. The other fields change the setting on every device. Its fields
 * keep their draft keys, as Check's Fix and an upload find them by those.
 */
const onDevice = (
  section: SettingsSection,
  props: Record<string, unknown>,
  type: string | undefined,
  api: PanelApi
): SettingsSection => {
  if (api.device !== "phone") {
    return section;
  }
  const keys = new Set(phoneValueKeys(type));
  const set = (props.phone ?? {}) as Record<string, unknown>;
  return {
    ...section,
    command: (changes) => {
      const entries = Object.entries(changes);
      const own = entries.filter(([key]) => !keys.has(key));
      if (own.length === entries.length) {
        return section.command(changes);
      }
      // A null takes the Phone value away, as it does a setting.
      const phone = Object.entries({
        ...set,
        ...Object.fromEntries(entries.filter(([key]) => keys.has(key))),
      }).filter(([, value]) => value !== null);
      return section.command({
        ...Object.fromEntries(own),
        phone: phone.length > 0 ? Object.fromEntries(phone) : null,
      });
    },
    phone: { desktop: section.values, keys, set },
    values: { ...section.values, ...set },
  };
};

/**
 * A Button's font size, which only a Phone value sets, so its field is
 * only in the Phone view. Unset, it's the size every Block shares.
 */
const buttonFontSizeOnPhones = (style: EmailStyle): SettingsField => ({
  default: style.textFontSize ?? Number(EMAIL_LOOK.fontSize.slice(0, -2)),
  invalidMessageId: "invalid.pixelsBetween",
  key: "fontSize",
  labelId: "field.fontSize",
  max: 200,
  min: 1,
  type: "number",
  unit: "px",
});

export const blockSection = (position: BlockPosition, api: PanelApi) =>
  onDevice(
    desktopBlockSection(position, api),
    position.block.props as Record<string, unknown>,
    position.block.type,
    api
  );

/**
 * Upload beside an Image's URL or a Video's thumbnail, and why its last
 * upload failed.
 */
const uploadExtra = (blockId: string, api: PanelApi) => ({
  control: api.uploadImage
    ? renderUpload(blockId, api.uploadImage, api.text("bar.uploadImage"), {
        className: "text-button",
      })
    : undefined,
  error: api.uploadErrorOf(blockId),
});

/**
 * A Video's Command from the bar: a YouTube link fills in a thumbnail it
 * doesn't have, and a new thumbnail is drawn on again where the play button
 * was on the picture.
 */
const videoCommand = (
  blockId: string,
  props: Record<string, unknown>,
  api: PanelApi
): Command => {
  if (typeof props.url === "string") {
    api.videos.fillThumbnail(blockId, props.url);
  }
  api.videos.willChange(blockId, props);
  return { blockId, props, type: "updateBlockProps" };
};

const desktopBlockSection = (
  { block }: BlockPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) =>
    block.type === "video"
      ? videoCommand(block.id, props, api)
      : { blockId: block.id, props, type: "updateBlockProps" },
  extras: {
    image: { src: uploadExtra(block.id, api) },
    video: { thumbnail: uploadExtra(block.id, api) },
  }[block.type as string],
  fields: [
    ...withSharedDefaults(block, api.email.settings.style ?? {}),
    ...(block.type === "button" && api.device === "phone"
      ? [buttonFontSizeOnPhones(api.email.settings.style ?? {})]
      : []),
  ],
  id: BLOCK_SECTION_ID,
  legend: blockTypeName(block.type, api.text),
  targetId: block.id,
  values: block.props,
});

export const rowSection = (position: RowPosition, api: PanelApi) =>
  onDevice(
    desktopRowSection(position, api),
    position.row.props as Record<string, unknown>,
    undefined,
    api
  );

const desktopRowSection = (
  { row }: RowPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) => ({ props, rowId: row.id, type: "updateRowProps" }),
  fields: rowSettingsFields(row),
  id: "row",
  legend: api.text("bar.row"),
  targetId: row.id,
  // Behind a Row without its own: the email's color, or else the page's.
  unsetColor:
    api.email.settings.style?.emailBackgroundColor ??
    api.email.settings.backgroundColor,
  values: row.props,
});

/** What's behind a Column without a color of its own: its Row's, or the email's. */
const behindColumn = ({ row }: ColumnPosition, api: PanelApi) =>
  (row.props as RowProps).backgroundColor ??
  api.email.settings.style?.emailBackgroundColor ??
  api.email.settings.backgroundColor;

const columnSection = (position: ColumnPosition, api: PanelApi) =>
  onDevice(
    desktopColumnSection(position, api),
    position.column.props as Record<string, unknown>,
    undefined,
    api
  );

const desktopColumnSection = (
  position: ColumnPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) => ({
    columnId: position.column.id,
    props,
    type: "updateColumnProps",
  }),
  fields: COLUMN_SETTINGS_FIELDS,
  id: "column",
  legend: api.text("bar.column"),
  targetId: position.column.id,
  unsetColor: behindColumn(position, api),
  values: position.column.props,
});

/**
 * A Block's Box, in More: its padding, background, border and corners. Its
 * own section, so what's typed in it is kept apart from the Block's own.
 */
export const boxSection = (position: BlockPosition, api: PanelApi) =>
  onDevice(
    desktopBoxSection(position, api),
    position.block.props as Record<string, unknown>,
    position.block.type,
    api
  );

const desktopBoxSection = (
  { block, column, row }: BlockPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) => ({ blockId: block.id, props, type: "updateBlockProps" }),
  // Behind a Box without its own color: its Column's, or what's behind that.
  unsetColor:
    (column.props as ColumnProps).backgroundColor ??
    behindColumn({ column, columnIndex: 0, row, rowIndex: 0 }, api),
  // A Button's corners are its own shape's, so unset they're what it shows.
  fields: blockBoxFields(block.type).map((field) =>
    field.key === "borderRadius" && block.type === "button"
      ? {
          ...field,
          default: Number(
            (
              blockStyles(block, api.email.settings.style ?? {})[
                "border-radius"
              ] ?? BUTTON_CORNERS
            ).slice(0, -"px".length)
          ),
        }
      : field
  ),
  id: "box",
  legend: api.text("more.box"),
  targetId: block.id,
  values: block.props,
});

/** The email's look, its background and font, which is set in Style. */
const STYLED_IN_STYLE = new Set(["backgroundColor", "fontFamily"]);

const emailSection = (api: PanelApi): SettingsSection => ({
  command: (settings) => ({ settings, type: "updateEmailSettings" }),
  fields: EMAIL_SETTINGS_FIELDS.filter(({ key }) => !STYLED_IN_STYLE.has(key)),
  id: "email",
  legend: api.text("bar.email"),
  targetId: "",
  values: { ...api.email.settings },
});

export const sectionOf = (target: Target, api: PanelApi) => {
  switch (target.kind) {
    case "block": {
      return blockSection(target.position, api);
    }
    case "row": {
      return rowSection(target.position, api);
    }
    case "column": {
      return columnSection(target.position, api);
    }
    default: {
      return emailSection(api);
    }
  }
};
