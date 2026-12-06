import type { Block, BlocksDocument } from "@mailquilt/core";
import { rowLayoutOf } from "@mailquilt/core/internal";

export interface BlockSummary {
  readonly id: string;
  readonly index: number;
  readonly type: Block["type"];
  readonly preview?: string;
}

export interface ColumnSummary {
  readonly id: string;
  readonly index: number;
  readonly width: number;
  readonly blockCount: number;
  readonly blocks: readonly BlockSummary[];
}

export interface RowSummary {
  readonly id: string;
  readonly index: number;
  readonly layout?: string;
  readonly columnCount: number;
  readonly columns: readonly ColumnSummary[];
}

export interface DocumentSummary {
  readonly version: number;
  readonly settings: {
    readonly width: number;
    readonly backgroundColor: string;
    readonly fontFamily: string;
    readonly preheader?: string;
    readonly language?: string;
    readonly hasStyle: boolean;
  };
  readonly rowCount: number;
  readonly blockCount: number;
  readonly rows: readonly RowSummary[];
}

const MAX_PREVIEW_LENGTH = 80;

const truncate = (value: string): string => {
  const collapsed = value.replaceAll(/\s+/gu, " ").trim();
  if (collapsed.length <= MAX_PREVIEW_LENGTH) {
    return collapsed;
  }
  return `${collapsed.slice(0, MAX_PREVIEW_LENGTH - 1)}…`;
};

const extractRichTextSnippet = (node: unknown): string => {
  if (typeof node !== "object" || node === null) {
    return "";
  }
  const record = node as Record<string, unknown>;
  if (record.type === "text" && typeof record.text === "string") {
    return record.text;
  }
  if (record.type === "mergeTag") {
    const attrs = record.attrs as { name?: unknown } | undefined;
    return typeof attrs?.name === "string" ? `{{${attrs.name}}}` : "";
  }
  if (record.type === "hardBreak") {
    return " ";
  }
  if (Array.isArray(record.content)) {
    return record.content
      .map((child) => extractRichTextSnippet(child))
      .filter((part) => part !== "")
      .join(" ");
  }
  return "";
};

const summarizeBlockPreview = (block: Block): string | undefined => {
  const props = block.props as Record<string, unknown>;
  if ("content" in props) {
    const snippet = truncate(extractRichTextSnippet(props.content));
    if (snippet !== "") {
      return snippet;
    }
  }
  if (typeof props.label === "string" && props.label.trim() !== "") {
    return truncate(props.label);
  }
  if (typeof props.alt === "string" && props.alt.trim() !== "") {
    return truncate(props.alt);
  }
  if (typeof props.src === "string" && props.src.trim() !== "") {
    return truncate(props.src);
  }
  if (typeof props.url === "string" && props.url.trim() !== "") {
    return truncate(props.url);
  }
  if (Array.isArray(props.links)) {
    const items = props.links
      .map((item) => {
        if (typeof item !== "object" || item === null) {
          return "";
        }
        const entry = item as Record<string, unknown>;
        if (typeof entry.label === "string" && entry.label.trim() !== "") {
          return entry.label.trim();
        }
        if (typeof entry.network === "string") {
          return entry.network;
        }
        return "";
      })
      .filter((part) => part !== "");
    if (items.length > 0) {
      return truncate(items.join(", "));
    }
  }
  if (typeof props.height === "number") {
    return `${props.height}px`;
  }
  if (typeof props.thickness === "number") {
    return `${props.thickness}px`;
  }
  return undefined;
};

/**
 * Produces a concise structural outline of an email (Rows, Columns, Blocks and
 * their IDs) so agents can target Commands without scanning full ProseMirror JSON.
 */
export const summarizeDocument = (
  document: BlocksDocument
): DocumentSummary => {
  let blockCount = 0;
  const rows: RowSummary[] = document.rows.map((row, rowIndex) => {
    const layout = rowLayoutOf(row);
    const columns: ColumnSummary[] = row.columns.map((column, columnIndex) => {
      const blocks: BlockSummary[] = column.blocks.map((block, blockIndex) => {
        blockCount += 1;
        const preview = summarizeBlockPreview(block);
        return preview === undefined
          ? { id: block.id, index: blockIndex, type: block.type }
          : { id: block.id, index: blockIndex, preview, type: block.type };
      });
      return {
        blockCount: blocks.length,
        blocks,
        id: column.id,
        index: columnIndex,
        width: column.width,
      };
    });
    return {
      columnCount: columns.length,
      columns,
      id: row.id,
      index: rowIndex,
      ...(layout === undefined ? {} : { layout }),
    };
  });

  const { settings } = document;
  return {
    blockCount,
    rowCount: rows.length,
    rows,
    settings: {
      backgroundColor: settings.backgroundColor,
      fontFamily: settings.fontFamily,
      hasStyle: settings.style !== undefined,
      ...(settings.language === undefined
        ? {}
        : { language: settings.language }),
      ...(settings.preheader === undefined
        ? {}
        : { preheader: settings.preheader }),
      width: settings.width,
    },
    version: document.version,
  };
};
