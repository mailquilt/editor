import { isHtmlDocument } from "@mailquilt/core";
import type { Block, EmailDocument } from "@mailquilt/core";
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

export interface HtmlDocumentSummary {
  readonly kind: "html";
  readonly version: number;
  readonly htmlBytes: number;
  readonly hasPreviousBlocks: boolean;
  readonly settings: {
    readonly preheader?: string;
    readonly language?: string;
    readonly direction?: string;
  };
}

export interface BlocksDocumentSummary {
  readonly kind: "blocks";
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

export type DocumentSummary = BlocksDocumentSummary | HtmlDocumentSummary;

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

const summarizeLinksPreview = (
  links: readonly unknown[]
): string | undefined => {
  const items = links
    .map((item) => {
      if (typeof item !== "object" || item === null) {
        return "";
      }
      const entry = item as Record<string, unknown>;
      if (typeof entry.label === "string" && entry.label.trim() !== "") {
        return entry.label.trim();
      }
      return typeof entry.network === "string" ? entry.network : "";
    })
    .filter((part) => part !== "");
  return items.length > 0 ? truncate(items.join(", ")) : undefined;
};

const summarizeStructuredPreview = (block: Block): string | undefined => {
  if (block.type === "table") {
    const firstRow = block.props.rows[0]
      ?.map(({ text }) => text.trim())
      .filter(Boolean)
      .join(" | ");
    const dims = `${block.props.rows.length}×${block.props.rows[0]?.length ?? 0}`;
    return truncate(firstRow ? `${firstRow} (${dims})` : `${dims} table`);
  }
  if (block.type === "html") {
    const stripped = block.props.html
      .replaceAll(/<[^>]+>/gu, " ")
      .replaceAll(/\s+/gu, " ")
      .trim();
    if (stripped) {
      return truncate(stripped);
    }
    return block.props.html.length > 0
      ? `HTML (${block.props.html.length} chars)`
      : undefined;
  }
  if (block.type === "custom") {
    const label =
      typeof block.props.data.label === "string" &&
      block.props.data.label.trim() !== ""
        ? `${block.props.customType}: ${block.props.data.label.trim()}`
        : block.props.customType;
    return truncate(label);
  }
  return undefined;
};

const summarizeBlockPreview = (block: Block): string | undefined => {
  const structured = summarizeStructuredPreview(block);
  if (structured !== undefined) {
    return structured;
  }
  const props: Record<string, unknown> = { ...block.props };
  if ("content" in props) {
    const snippet = truncate(extractRichTextSnippet(props.content));
    if (snippet !== "") {
      return snippet;
    }
  }
  for (const key of ["label", "alt", "src", "url"] as const) {
    const value = props[key];
    if (typeof value === "string" && value.trim() !== "") {
      return truncate(value);
    }
  }
  if (Array.isArray(props.links)) {
    const preview = summarizeLinksPreview(props.links);
    if (preview !== undefined) {
      return preview;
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
export const summarizeDocument = (document: EmailDocument): DocumentSummary => {
  if (isHtmlDocument(document)) {
    const { settings } = document;
    return {
      hasPreviousBlocks: document.previousBlocks !== undefined,
      htmlBytes: Buffer.byteLength(document.html, "utf-8"),
      kind: "html",
      settings: {
        ...(settings.direction === undefined
          ? {}
          : { direction: settings.direction }),
        ...(settings.language === undefined
          ? {}
          : { language: settings.language }),
        ...(settings.preheader === undefined
          ? {}
          : { preheader: settings.preheader }),
      },
      version: document.version,
    };
  }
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
    kind: "blocks",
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
