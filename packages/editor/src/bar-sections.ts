import type { Block, Row } from "@mailquilt/core";
import {
  blockBoxFields,
  blockSettingsFields,
  COLUMN_SETTINGS_FIELDS,
  EMAIL_SETTINGS_FIELDS,
  fontSizeField,
  phoneValueKeys,
  rowBackground,
  rowSettingsFields,
  TEXT_LOOK,
} from "@mailquilt/core/internal";
import type { PhoneValueTarget, SettingsField } from "@mailquilt/core/internal";

import { renderUpload } from "./bar-control-views.js";
import { renderMediaInspectorActions } from "./inspector-controls.js";
import type { MediaPickKind } from "./media-library.js";
import type { PanelApi } from "./panel-api.js";
import type {
  BlockPosition,
  ColumnPosition,
  RowPosition,
} from "./positions.js";
import { draftKey } from "./settings-drafts.js";
import type { ListPart, SettingsSection } from "./settings-drafts.js";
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
}: Pick<
  PanelApi,
  "selectedBlock" | "selectedColumn" | "selectedRow"
>): Target => {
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

/** The email section's ID, which keeps what's typed with the email settings. */
const EMAIL_SECTION_ID = "email";

/** The Block section's ID, which keeps what's typed with the Block it's for. */
const BLOCK_SECTION_ID = "block";

/** Where what's typed in one of the email's own settings fields is kept. */
export const emailDraftKey = (fieldKey: string) =>
  draftKey({ id: EMAIL_SECTION_ID, targetId: "" }, { key: fieldKey });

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

/** Where what's typed in a selected Row's field is kept. */
export const rowDraftKey = (rowId: string, fieldKey: string) =>
  draftKey({ id: "row", targetId: rowId }, { key: fieldKey });

/** Where what's typed in a selected Column's field is kept. */
export const columnDraftKey = (columnId: string, fieldKey: string) =>
  draftKey({ id: "column", targetId: columnId }, { key: fieldKey });

/**
 * In the Phone view, `section` as a phone shows it: each field that can have
 * a Phone value shows and changes that, or the setting's own value while it
 * has none. The other fields change the setting on every device. Its fields
 * keep their draft keys, as Check's Fix and an upload find them by those.
 */
const onDevice = (
  section: SettingsSection,
  props: Record<string, unknown>,
  target: PhoneValueTarget,
  api: PanelApi
): SettingsSection => {
  if (api.device !== "phone") {
    return section;
  }
  const keys = new Set(phoneValueKeys(target));
  const set = (props.phone ?? {}) as Record<string, unknown>;
  let latestPhone = set;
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
        ...latestPhone,
        ...Object.fromEntries(entries.filter(([key]) => keys.has(key))),
      }).filter(([, value]) => value !== null);
      return section.command({
        ...Object.fromEntries(own),
        phone: phone.length > 0 ? Object.fromEntries(phone) : null,
      });
    },
    onApplied: (changes) => {
      const phoneEntries = Object.entries(changes).filter(([key]) =>
        keys.has(key)
      );
      if (phoneEntries.length > 0) {
        const next = Object.entries({
          ...latestPhone,
          ...Object.fromEntries(phoneEntries),
        }).filter(([, value]) => value !== null);
        latestPhone = Object.fromEntries(next);
      }
      section.onApplied?.(changes);
    },
    phone: { desktop: section.values, keys, set },
    values: { ...section.values, ...set },
  };
};

const uploadExtra = (
  blockId: string,
  kind: MediaPickKind,
  api: PanelApi,
  hasImage: boolean,
  imagePlaceholder = false
) => {
  const hasMedia = Boolean(api.openMedia && api.mediaPickerMode);
  return {
    after: hasMedia
      ? renderMediaInspectorActions(blockId, kind, api)
      : undefined,
    control:
      !hasMedia && api.uploadImage
        ? renderUpload(
            blockId,
            api.uploadImage,
            api.text(hasImage ? "bar.replace" : "bar.upload"),
            {
              className: "text-button",
            }
          )
        : undefined,
    error: api.uploadErrorOf(blockId),
    placeholder:
      imagePlaceholder && !hasImage
        ? api.text(
            api.uploadImage || hasMedia ? "bar.pasteImageUrl" : "bar.imageUrl"
          )
        : undefined,
    refusal: api.mediaErrorOf(blockId),
  };
};

const blockExtras = (
  block: Block,
  api: PanelApi
): SettingsSection["extras"] => {
  if (block.type === "image") {
    return {
      src: uploadExtra(block.id, "image", api, Boolean(block.props.src), true),
    };
  }
  if (block.type === "video") {
    return {
      thumbnail: uploadExtra(
        block.id,
        "video-thumbnail",
        api,
        Boolean(block.props.thumbnail)
      ),
    };
  }
  return undefined;
};

/**
 * After a Video's props change from the bar: a YouTube link fills in a
 * thumbnail it doesn't have, and a new thumbnail is drawn on again where the
 * play button was on the picture.
 */
const onVideoApplied = (
  block: Extract<Block, { type: "video" }>,
  props: Record<string, unknown>,
  api: PanelApi
) => {
  if (typeof props.url === "string") {
    void api.videos.fillThumbnail(block.id, props.url);
  }
  if (
    block.props.play === "on" &&
    typeof props.thumbnail === "string" &&
    props.thumbnail !== block.props.thumbnail
  ) {
    api.videos.wantPlay(block.id);
  }
};

export const blockSection = (position: BlockPosition, api: PanelApi) =>
  onDevice(
    desktopBlockSection(position, api),
    position.block.props as Record<string, unknown>,
    { kind: "block", type: position.block.type },
    api
  );

const IMAGE_ALIGN_FIELD: SettingsField = {
  default: "center",
  invalidMessageId: "invalid.alignment",
  key: "align",
  labelId: "field.alignment",
  options: [
    { labelId: "align.left", value: "left" },
    { labelId: "align.center", value: "center" },
    { labelId: "align.right", value: "right" },
  ],
  type: "select",
};

const ROW_REVERSE_ON_PHONE_FIELD: SettingsField = {
  default: false,
  descriptionId: "field.reverseOnPhone.description",
  invalidMessageId: "invalid.toggle",
  key: "reverseOnPhone",
  labelId: "field.reverseOnPhone",
  type: "toggle",
};

const desktopBlockSection = (
  { block }: BlockPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) => ({ blockId: block.id, props, type: "updateBlockProps" }),
  extras: blockExtras(block, api),
  fields: [
    ...blockSettingsFields(block, api.email.settings.style ?? {}),
    ...(block.type === "image" ? [IMAGE_ALIGN_FIELD] : []),
    ...((block.type === "button" || block.type === "video") &&
    api.device === "phone"
      ? [
          fontSizeField(
            api.email.settings.style?.textFontSize ?? TEXT_LOOK.fontSize
          ),
        ]
      : []),
  ],
  id: BLOCK_SECTION_ID,
  legend: blockTypeName(block.type, api.text),
  onApplied:
    block.type === "video"
      ? (props) => onVideoApplied(block, props, api)
      : undefined,
  targetId: block.id,
  values: { ...block.props },
});

export const rowSection = (position: RowPosition, api: PanelApi) =>
  onDevice(
    desktopRowSection(position, api),
    position.row.props as Record<string, unknown>,
    { kind: "row" },
    api
  );

/** Behind an email's Rows without their own color: Email style's or page's. */
const behindEmail = ({ email: { settings } }: PanelApi) =>
  settings.style?.emailBackgroundColor ?? settings.backgroundColor;

/** Behind a Row's Columns and Blocks without their own color. */
const behindRow = (row: Row, api: PanelApi) =>
  rowBackground(row, api.email.settings.style ?? {}) ??
  api.email.settings.backgroundColor;

const desktopRowSection = (
  { row }: RowPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) => ({ props, rowId: row.id, type: "updateRowProps" }),
  fields: [
    ...rowSettingsFields(row),
    ...(row.columns.length > 1 && row.props.stackOnPhone !== false
      ? [ROW_REVERSE_ON_PHONE_FIELD]
      : []),
  ],
  id: "row",
  legend: api.text("bar.row"),
  targetId: row.id,
  unsetColor: behindEmail(api),
  values: { ...row.props },
});

const columnSection = (position: ColumnPosition, api: PanelApi) =>
  onDevice(
    desktopColumnSection(position, api),
    position.column.props as Record<string, unknown>,
    { kind: "column" },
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
  unsetColor: behindRow(position.row, api),
  values: { ...position.column.props },
});

/**
 * A Block's Box, in More: its padding, background, border and corners. Its
 * own section, so what's typed in it is kept apart from the Block's own.
 */
export const boxSection = (position: BlockPosition, api: PanelApi) =>
  onDevice(
    desktopBoxSection(position, api),
    position.block.props as Record<string, unknown>,
    { kind: "block", type: position.block.type },
    api
  );

const desktopBoxSection = (
  { block, column, row }: BlockPosition,
  api: PanelApi
): SettingsSection => ({
  command: (props) => ({
    blockId: block.id,
    props,
    type: "updateBlockProps",
  }),
  // Behind a Box without its own color: its Column's, or what's behind that.
  unsetColor: column.props.backgroundColor ?? behindRow(row, api),
  // A Button's corners are its own shape's, so unset they're what it shows.
  fields: blockBoxFields(block.type, api.email.settings.style ?? {}),
  id: "box",
  legend: api.text("more.box"),
  targetId: block.id,
  values: { ...block.props },
});

/** The email's look, its background and font, which is set in Style. */
const STYLED_IN_STYLE = new Set(["backgroundColor", "fontFamily"]);

const emailSection = (api: PanelApi): SettingsSection => ({
  command: (settings) => ({ settings, type: "updateEmailSettings" }),
  fields: EMAIL_SETTINGS_FIELDS.filter(({ key }) => !STYLED_IN_STYLE.has(key)),
  id: EMAIL_SECTION_ID,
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
