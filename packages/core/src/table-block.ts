import * as v from "valibot";

import { alignSchema, lineHeightFor } from "./block-look.js";
import type { BlockDefinition } from "./block-look.js";
import { blockBoxEntries } from "./box-settings.js";
import { deviceEntries } from "./device-settings.js";
import { omitFromJsonSchema } from "./validation.js";
import {
  colorSchema,
  fontSizeSchema,
  nonNegativePixelSchema,
} from "./value-schemas.js";

export const MAX_TABLE_COLUMNS = 8;
export const MAX_TABLE_ROWS = 50;
export const MAX_TABLE_CELL_PADDING = 32;

/** What a Table Block looks like until a person changes it. */
export const TABLE_LOOK = {
  borderColor: "#e4e4e7",
  cellPadding: 10,
  color: "#14161a",
  fontSize: 14,
  headerBackgroundColor: "#f4f5f7",
  headerRow: true,
  headerTextColor: "#14161a",
  stripeBackgroundColor: "#fafafa",
  striped: false,
} as const;

const tableCellSchema = v.strictObject({
  align: v.optional(alignSchema),
  text: v.string(),
});

export type TableCell = v.InferOutput<typeof tableCellSchema>;

export const tableRowsSchema = v.pipe(
  v.array(
    v.pipe(
      v.array(tableCellSchema),
      v.minLength(1),
      v.maxLength(MAX_TABLE_COLUMNS)
    )
  ),
  v.minLength(1),
  v.maxLength(MAX_TABLE_ROWS),
  omitFromJsonSchema(
    v.check((rows) => {
      const columns = rows[0]?.length ?? 0;
      return rows.every((row) => row.length === columns);
    }, "Every row in a Table must have the same number of columns")
  )
);

export const tableBlockSchema = v.strictObject({
  ...blockBoxEntries,
  ...deviceEntries({ fontSize: v.optional(fontSizeSchema) }),
  borderColor: v.optional(colorSchema),
  cellPadding: v.optional(nonNegativePixelSchema(MAX_TABLE_CELL_PADDING)),
  color: v.optional(colorSchema),
  fontSize: v.optional(fontSizeSchema),
  headerBackgroundColor: v.optional(colorSchema),
  headerRow: v.optional(v.boolean()),
  headerTextColor: v.optional(colorSchema),
  rows: tableRowsSchema,
  striped: v.optional(v.boolean()),
});

export type TableBlockProps = v.InferOutput<typeof tableBlockSchema>;

export const tableBlock = {
  defaults: {
    headerRow: true,
    rows: [
      [{ text: "Item" }, { align: "right", text: "Amount" }],
      [{ text: "Starter plan" }, { align: "right", text: "$29" }],
      [{ text: "Total" }, { align: "right", text: "$29" }],
    ],
  } satisfies TableBlockProps,
  fields: () => [],
  label: "Table",
  schema: tableBlockSchema,
  styles: (props, { textColor, textFontSize }) => {
    const color = props.color ?? textColor ?? TABLE_LOOK.color;
    const fontSize = props.fontSize ?? textFontSize ?? TABLE_LOOK.fontSize;
    return {
      color,
      "font-size": `${fontSize}px`,
      "line-height": lineHeightFor(fontSize),
    };
  },
} satisfies BlockDefinition<TableBlockProps>;
