import * as v from "valibot";

import type { BlockProps, BlockType, CustomBlockProps } from "./blocks.js";
import type { ColumnProps } from "./column-settings.js";
import type { EmailSettings, EmailStyle } from "./document.js";
import { ROW_LAYOUTS } from "./row-layouts.js";
import type { RowLayout } from "./row-layouts.js";
import type { RowProps } from "./row-settings.js";
import { localeKeySchema, translationVariantSchema } from "./translations.js";
import type { TranslationVariant } from "./translations.js";
import { isPlainObject } from "./value-schemas.js";

const indexSchema = v.pipe(v.number(), v.safeInteger(), v.minValue(0));

const layoutSchema = v.picklist(ROW_LAYOUTS);

/**
 * A Block's, Row's or the email's properties or Email style, or changes to
 * them. Not v.record, which accepts an array and silently drops a key such as
 * "constructor". An undefined is left out, as the key would be gone once the
 * Command is JSON.
 */
const changesSchema = v.pipe(
  v.custom<Record<string, unknown>>(isPlainObject, "Expected an object"),
  v.transform((changes) =>
    Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined)
    )
  )
);

/**
 * Patch object for `update*` Commands: any property may be omitted (leave
 * unchanged), set to a new value, or set to `null` (clear an optional field).
 */
export type NullablePatch<T extends object> = {
  [K in keyof T]?: T[K] | null | undefined;
};

/** Initial `props` accepted when inserting a new Block of `Type`. */
export type NewBlockProps<Type extends BlockType = BlockType> =
  Type extends "custom"
    ? Omit<CustomBlockProps, "data"> & { data?: Record<string, unknown> }
    : BlockProps[Type];

/** Union of partial prop patches accepted by `updateBlockProps`. */
export type BlockPropsPatch = {
  [Type in BlockType]: NullablePatch<BlockProps[Type]>;
}[BlockType];

/** A new Block's content, for `insertRow`. Core generates its ID. */
export type NewBlock = {
  [Type in BlockType]: {
    /** Block type to create. */
    type: Type;
    /** Initial Block props, or omit to use the Block type's defaults. */
    props?: NewBlockProps<Type>;
  };
}[BlockType];

/** A new Column's content, for `insertRow`. Its width comes from the layout. */
export interface NewColumn {
  /** Ordered Blocks to insert inside this Column. */
  blocks: NewBlock[];
  /** Optional Column props, or omit for defaults. */
  props?: ColumnProps;
}

/** `insertBlock` Command discriminated by `blockType` for typed `props` autocomplete. */
type InsertBlockCommand = {
  [Type in BlockType]: {
    type: "insertBlock";
    /** Type of Block to insert. */
    blockType: Type;
    /** Target Column ID. */
    columnId: string;
    /** Zero-based insertion index within the Column. */
    index: number;
    /** Initial Block props, or omit to use the Block type's defaults. */
    props?: NewBlockProps<Type>;
  };
}[BlockType];

/** `insertBlockInNewRow` Command discriminated by `blockType` for typed `props` autocomplete. */
type InsertBlockInNewRowCommand = {
  [Type in BlockType]: {
    type: "insertBlockInNewRow";
    /** Type of Block to insert inside the new single-Column Row. */
    blockType: Type;
    /** Zero-based insertion index for the new Row. */
    rowIndex: number;
    /** Initial Block props, or omit to use the Block type's defaults. */
    props?: NewBlockProps<Type>;
  };
}[BlockType];

/**
 * A validated request to change a `BlocksDocument`. Commands can be refused
 * with `{ ok: false, code, reason }`. In `update*` Commands, pass `null` to
 * clear an optional field; omitting a key leaves it unchanged.
 */
export type Command =
  /** Updates top-level properties on a Block (pass `null` to clear optional fields). */
  | {
      type: "updateBlockProps";
      blockId: string;
      props: BlockPropsPatch;
    }
  /** Updates top-level properties on a Row (pass `null` to clear optional fields). */
  | { type: "updateRowProps"; rowId: string; props: NullablePatch<RowProps> }
  /** Updates top-level properties on a Column (pass `null` to clear optional fields). */
  | {
      type: "updateColumnProps";
      columnId: string;
      props: NullablePatch<ColumnProps>;
    }
  /** Updates document-level `EmailSettings` (pass `null` to clear optional fields). */
  | { type: "updateEmailSettings"; settings: NullablePatch<EmailSettings> }
  /** Updates fields on `settings.style` (`EmailStyle`); removes `settings.style` when all fields are cleared. */
  | { type: "updateEmailStyle"; style: NullablePatch<EmailStyle> }
  /** Inserts a new Block into an existing Column; returns the new Block ID in `createdId`. */
  | InsertBlockCommand
  /** Removes a Block by ID. */
  | { type: "removeBlock"; blockId: string }
  /** Moves an existing Block to another Column or index. */
  | {
      type: "moveBlock";
      blockId: string;
      columnId: string;
      /** Where the Block goes once it has left its current place. */
      index: number;
    }
  /** Moves an existing Block into a new single-Column Row at `rowIndex`. */
  | { type: "moveBlockToNewRow"; blockId: string; rowIndex: number }
  /** Inserts a new Block inside a new single-Column Row; returns the new Block ID in `createdId`. */
  | InsertBlockInNewRowCommand
  /** Inserts a new Row with the given Column `layout`; returns the new Row ID in `createdId`. */
  | {
      type: "insertRow";
      index: number;
      /** Preset layout determining each Column's percentage width. */
      layout: RowLayout;
      /** Optional Row props, or omit for defaults. */
      props?: RowProps;
      /** Optional initial Columns (length must match `layout`), or omit for empty Columns. */
      columns?: NewColumn[];
    }
  /** Removes a Row and all of its Columns and Blocks by ID. */
  | { type: "removeRow"; rowId: string }
  /** Moves a Row to a new zero-based `index`. */
  | {
      type: "moveRow";
      /** Where the Row goes once it has left its current place. */
      index: number;
      rowId: string;
    }
  /** Changes a Row's Column preset `layout`, merging excess Columns' Blocks into the last remaining Column. */
  | { type: "setRowLayout"; layout: RowLayout; rowId: string }
  /** Detaches a Row from its host-managed Synced Row link (`syncedRowId`/`syncedRowName`). */
  | { type: "detachSyncedRow"; rowId: string }
  /** Emits a Synced Row propagation marker from an edited instance Row. */
  | { type: "syncRowFromInstance"; rowId: string }
  /** Creates or replaces a locale translation variant under `document.translations[locale]`. */
  | { type: "setTranslation"; locale: string; variant: TranslationVariant }
  /** Removes a locale translation variant from `document.translations`. */
  | { type: "removeTranslation"; locale: string };

/**
 * Runtime Command shape with loose prop records and string Block types so
 * runtime validation can refuse unknown types or fields from JavaScript or
 * JSON callers with `unknownBlockType` / `invalidProps`.
 */
type CommandInput =
  | {
      type: "updateBlockProps";
      blockId: string;
      props: Record<string, unknown>;
    }
  | { type: "updateRowProps"; rowId: string; props: Record<string, unknown> }
  | {
      type: "updateColumnProps";
      columnId: string;
      props: Record<string, unknown>;
    }
  | { type: "updateEmailSettings"; settings: Record<string, unknown> }
  | { type: "updateEmailStyle"; style: Record<string, unknown> }
  | {
      type: "insertBlock";
      blockType: string;
      columnId: string;
      index: number;
      props?: Record<string, unknown>;
    }
  | { type: "removeBlock"; blockId: string }
  | {
      type: "moveBlock";
      blockId: string;
      columnId: string;
      index: number;
    }
  | { type: "moveBlockToNewRow"; blockId: string; rowIndex: number }
  | {
      type: "insertBlockInNewRow";
      blockType: string;
      rowIndex: number;
      props?: Record<string, unknown>;
    }
  | {
      type: "insertRow";
      index: number;
      layout: RowLayout;
      props?: Record<string, unknown>;
      columns?: {
        blocks: { type: string; props?: Record<string, unknown> }[];
        props?: Record<string, unknown>;
      }[];
    }
  | { type: "removeRow"; rowId: string }
  | { type: "moveRow"; index: number; rowId: string }
  | { type: "setRowLayout"; layout: RowLayout; rowId: string }
  | { type: "detachSyncedRow"; rowId: string }
  | { type: "syncRowFromInstance"; rowId: string }
  | { type: "setTranslation"; locale: string; variant: TranslationVariant }
  | { type: "removeTranslation"; locale: string };

// Written out above, so hosts see Commands rather than the library's types.
export const commandSchema = v.variant("type", [
  v.strictObject({
    blockId: v.string(),
    props: changesSchema,
    type: v.literal("updateBlockProps"),
  }),
  v.strictObject({
    props: changesSchema,
    rowId: v.string(),
    type: v.literal("updateRowProps"),
  }),
  v.strictObject({
    columnId: v.string(),
    props: changesSchema,
    type: v.literal("updateColumnProps"),
  }),
  v.strictObject({
    settings: changesSchema,
    type: v.literal("updateEmailSettings"),
  }),
  v.strictObject({
    style: changesSchema,
    type: v.literal("updateEmailStyle"),
  }),
  v.strictObject({
    blockType: v.string(),
    columnId: v.string(),
    index: indexSchema,
    props: v.optional(changesSchema),
    type: v.literal("insertBlock"),
  }),
  v.strictObject({
    blockId: v.string(),
    type: v.literal("removeBlock"),
  }),
  v.strictObject({
    blockId: v.string(),
    columnId: v.string(),
    index: indexSchema,
    type: v.literal("moveBlock"),
  }),
  v.strictObject({
    blockId: v.string(),
    rowIndex: indexSchema,
    type: v.literal("moveBlockToNewRow"),
  }),
  v.strictObject({
    blockType: v.string(),
    props: v.optional(changesSchema),
    rowIndex: indexSchema,
    type: v.literal("insertBlockInNewRow"),
  }),
  v.strictObject({
    columns: v.optional(
      v.array(
        v.strictObject({
          blocks: v.array(
            v.strictObject({
              props: v.optional(changesSchema),
              type: v.string(),
            })
          ),
          props: v.optional(changesSchema),
        })
      )
    ),
    index: indexSchema,
    layout: layoutSchema,
    props: v.optional(changesSchema),
    type: v.literal("insertRow"),
  }),
  v.strictObject({
    rowId: v.string(),
    type: v.literal("removeRow"),
  }),
  v.strictObject({
    index: indexSchema,
    rowId: v.string(),
    type: v.literal("moveRow"),
  }),
  v.strictObject({
    layout: layoutSchema,
    rowId: v.string(),
    type: v.literal("setRowLayout"),
  }),
  v.strictObject({
    rowId: v.string(),
    type: v.literal("detachSyncedRow"),
  }),
  v.strictObject({
    rowId: v.string(),
    type: v.literal("syncRowFromInstance"),
  }),
  v.strictObject({
    locale: localeKeySchema,
    type: v.literal("setTranslation"),
    variant: translationVariantSchema,
  }),
  v.strictObject({
    locale: localeKeySchema,
    type: v.literal("removeTranslation"),
  }),
]) satisfies v.GenericSchema<unknown, CommandInput>;

export type ParsedCommand = v.InferOutput<typeof commandSchema>;
