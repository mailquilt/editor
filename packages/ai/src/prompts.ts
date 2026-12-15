import {
  BLOCK_TYPES,
  BUILTIN_CUSTOM_BLOCKS,
  ROW_LAYOUTS,
} from "@mailquilt/core";
import type {
  BlocksDocument,
  BlockType,
  CustomBlockDefinition,
  EmailStyle,
  PublicSettingsField,
  RowLayout,
  TextDirection,
} from "@mailquilt/core";
import { resolveCustomBlockMap } from "@mailquilt/core/internal";
import coreDocumentSchema from "@mailquilt/core/schema.json" with { type: "json" };

import { extractRichTextPlain, isRecord } from "./inspect.js";

/** Merge Tag metadata passed to AI prompts (compatible with `<mailquilt-editor>`'s `mergeTags`). */
export interface AiMergeTagInput {
  readonly name: string;
  readonly label?: string;
  readonly sample?: string;
  readonly unsubscribe?: boolean;
}

/** Selected canvas target passed to `proposeEdits` (compatible with `<mailquilt-editor>`'s `SelectionTarget`). */
export type AiSelectionTarget =
  | { readonly blockId: string }
  | { readonly columnId: string }
  | { readonly rowId: string };

/** Contrast data attached to a Check Problem (compatible with `@mailquilt/renderer`'s `Contrast`). */
export interface AiCheckContrast {
  readonly color: string;
  readonly background: string;
  readonly ratio: number;
  readonly required: number;
}

/**
 * Structural input type for Check Problems, compatible with `@mailquilt/renderer`'s
 * `Problem` without importing `@mailquilt/renderer` or MJML at runtime.
 */
export interface AiCheckProblem {
  readonly code: string;
  readonly message: string;
  readonly rowId?: string;
  readonly columnId?: string;
  readonly blockId?: string;
  readonly field?: string;
  readonly mergeTag?: string;
  readonly contrast?: AiCheckContrast;
  readonly linkText?: string;
}

/** Rewrite modes supported by `rewriteText`. */
export type RewriteAction =
  | "shorten"
  | "expand"
  | "clearer"
  | "friendly"
  | "formal"
  | "fix-grammar"
  | "translate"
  | "custom";

/** Per-Block schema metadata derived dynamically from `@mailquilt/core`. */
export interface BlockSchemaSummary {
  readonly type: BlockType | string;
  readonly label: string;
  readonly requiredProps: readonly string[];
  readonly propNames: readonly string[];
}

/** Per-Custom-Block metadata derived dynamically from registered definitions. */
export interface CustomBlockSummary {
  readonly type: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly defaults: Record<string, unknown>;
  readonly fields: readonly PublicSettingsField[];
}

/** Live summary of Mailquilt's document format derived dynamically at runtime. */
export interface CoreSchemaSummary {
  readonly documentVersion: number;
  readonly schemaId: string | null;
  readonly rowLayouts: readonly RowLayout[];
  readonly blockTypes: readonly BlockSchemaSummary[];
  readonly customBlocks: readonly CustomBlockSummary[];
  readonly emailStyleProps: readonly string[];
  readonly emailSettingsProps: readonly string[];
  readonly rowProps: readonly string[];
  readonly columnProps: readonly string[];
  readonly documentSchema: Record<string, unknown>;
}

/** Prompt bundle built for an `AiCompletionRequest`. */
export interface BuiltAiPrompt {
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly schemaName: string;
  readonly jsonSchema: Record<string, unknown>;
}

const getNestedRecord = (
  root: Record<string, unknown> | undefined,
  keys: readonly string[]
): Record<string, unknown> | undefined => {
  let cursor: unknown = root;
  for (const key of keys) {
    if (!isRecord(cursor)) {
      return undefined;
    }
    cursor = cursor[key];
  }
  return isRecord(cursor) ? cursor : undefined;
};

const stringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

const objectPropertyNames = (record: Record<string, unknown> | undefined) =>
  record && isRecord(record.properties) ? Object.keys(record.properties) : [];

const blocksBranchOf = (
  schema: Record<string, unknown>
): Record<string, unknown> => {
  if (Array.isArray(schema.oneOf)) {
    const found = schema.oneOf.find(
      (branch) =>
        isRecord(branch) &&
        getNestedRecord(branch, ["properties", "kind"])?.const === "blocks"
    );
    if (isRecord(found)) {
      return found;
    }
  }
  return schema;
};

const extractBlockPropSchemas = (
  schema: Record<string, unknown>
): Map<string, Record<string, unknown>> => {
  const result = new Map<string, Record<string, unknown>>();
  const blockItems = getNestedRecord(blocksBranchOf(schema), [
    "properties",
    "rows",
    "items",
    "properties",
    "columns",
    "items",
    "properties",
    "blocks",
    "items",
  ]);
  const variants = blockItems?.oneOf;
  if (!Array.isArray(variants)) {
    return result;
  }
  for (const variant of variants) {
    if (!isRecord(variant) || !isRecord(variant.properties)) {
      continue;
    }
    const typeSchema = variant.properties.type;
    const propsSchema = variant.properties.props;
    if (
      isRecord(typeSchema) &&
      typeof typeSchema.const === "string" &&
      isRecord(propsSchema)
    ) {
      result.set(typeSchema.const, propsSchema);
    }
  }
  return result;
};

/**
 * Inspects `BLOCK_TYPES`, `ROW_LAYOUTS`, `BUILTIN_CUSTOM_BLOCKS`, caller
 * `customBlocks`, and `@mailquilt/core/schema.json` at runtime so prompts and
 * schemas automatically include every registered Block and Custom Block type.
 */
export const getCoreSchemaSummary = (
  customBlocks?: readonly CustomBlockDefinition[]
): CoreSchemaSummary => {
  const schema = coreDocumentSchema as unknown as Record<string, unknown>;
  const blocksSchema = blocksBranchOf(schema);
  const blockSchemas = extractBlockPropSchemas(schema);
  const versionSchema =
    getNestedRecord(blocksSchema, ["properties", "version"]) ??
    getNestedRecord(schema, ["properties", "version"]);
  const documentVersion =
    typeof versionSchema?.const === "number" ? versionSchema.const : 7;
  const schemaId = typeof schema.$id === "string" ? schema.$id : null;

  const blockTypes: BlockSchemaSummary[] = BLOCK_TYPES.map(
    ({ label, type }) => {
      const propsSchema = blockSchemas.get(type);
      return {
        label,
        propNames: objectPropertyNames(propsSchema),
        requiredProps: propsSchema ? stringArray(propsSchema.required) : [],
        type,
      };
    }
  );

  // Surface any future/custom Block types present in schema.json beyond BLOCK_TYPES.
  const known = new Set<string>(blockTypes.map(({ type }) => type));
  for (const [type, propsSchema] of blockSchemas.entries()) {
    if (known.has(type)) {
      continue;
    }
    blockTypes.push({
      label: type,
      propNames: objectPropertyNames(propsSchema),
      requiredProps: stringArray(propsSchema.required),
      type,
    });
  }

  const settingsSchema = getNestedRecord(blocksSchema, [
    "properties",
    "settings",
  ]);
  const styleSchema = getNestedRecord(settingsSchema, ["properties", "style"]);
  const rowPropsSchema = getNestedRecord(blocksSchema, [
    "properties",
    "rows",
    "items",
    "properties",
    "props",
  ]);
  const columnPropsSchema = getNestedRecord(blocksSchema, [
    "properties",
    "rows",
    "items",
    "properties",
    "columns",
    "items",
    "properties",
    "props",
  ]);

  const resolvedCustomBlocks: CustomBlockSummary[] = [
    ...resolveCustomBlockMap(customBlocks, BUILTIN_CUSTOM_BLOCKS).values(),
  ].map((def) => ({
    defaults: structuredClone(def.defaults) as Record<string, unknown>,
    ...(def.description === undefined ? {} : { description: def.description }),
    fields: def.fields,
    label: def.label,
    type: def.type,
  }));

  return {
    blockTypes,
    columnProps: objectPropertyNames(columnPropsSchema),
    customBlocks: resolvedCustomBlocks,
    documentSchema: schema,
    documentVersion,
    emailSettingsProps: objectPropertyNames(settingsSchema),
    emailStyleProps: objectPropertyNames(styleSchema),
    rowLayouts: [...ROW_LAYOUTS],
    rowProps: objectPropertyNames(rowPropsSchema),
    schemaId,
  };
};

const formatBlockCatalog = (summary: CoreSchemaSummary): string =>
  summary.blockTypes
    .map((block) => {
      const required =
        block.requiredProps.length > 0
          ? `required: [${block.requiredProps.join(", ")}]`
          : "required: []";
      return `- "${block.type}" (${block.label}): ${required}; props: [${block.propNames.join(", ")}]`;
    })
    .join("\n");

const formatMergeTagsSection = (
  mergeTags: readonly AiMergeTagInput[] | undefined
): string => {
  if (!mergeTags || mergeTags.length === 0) {
    return "No Host app Merge Tag list was supplied. Preserve any existing `{{tag}}` Merge Tags in the email untouched.";
  }
  const lines = mergeTags.map((tag) => {
    const extras: string[] = [];
    if (tag.label) {
      extras.push(tag.label);
    }
    if (tag.sample) {
      extras.push(`sample: "${tag.sample}"`);
    }
    if (tag.unsubscribe) {
      extras.push("unsubscribe link");
    }
    const suffix = extras.length > 0 ? ` (${extras.join(", ")})` : "";
    return `- {{${tag.name}}}${suffix}`;
  });
  return `Available Merge Tags:\n${lines.join("\n")}`;
};

const formatCustomBlockCatalog = (summary: CoreSchemaSummary): string => {
  if (summary.customBlocks.length === 0) {
    return "No Custom Blocks are registered.";
  }
  return summary.customBlocks
    .map((block) => {
      const fields = block.fields
        .map(
          (field) =>
            `${field.key}: ${field.type}${field.required ? " (required)" : ""}`
        )
        .join(", ");
      const desc = block.description ? ` — ${block.description}` : "";
      return `- customType "${block.type}" (${block.label})${desc}; data fields: [${fields}]; defaults: ${JSON.stringify(block.defaults)}`;
    })
    .join("\n");
};

const sharedFormatRules = (summary: CoreSchemaSummary): string =>
  [
    `Mailquilt document format version ${summary.documentVersion} (kind: "blocks", version: ${summary.documentVersion}).`,
    `Available Row layouts: ${summary.rowLayouts.join(", ")}. Every Row's Column widths must sum to 100.`,
    `Row props: [${summary.rowProps.join(", ")}] (including optional \`backgroundImage\`, \`reverseOnPhone\`, \`showOn\`, \`phone\`, \`condition\`, \`loop\`, \`lock\`, \`syncedRowId\`, and \`syncedRowName\`).`,
    `Column props: [${summary.columnProps.join(", ")}] (including optional \`backgroundImage: { url, size?, position?, repeat? }\`, \`verticalAlign\`, and \`phone\` overrides).`,
    `Available Block types (live from @mailquilt/core):\n${formatBlockCatalog(summary)}`,
    `Registered Custom Blocks (emit as \`{ "type": "custom", "props": { "customType": "...", "data": { ... } } }\`):\n${formatCustomBlockCatalog(summary)}`,
    `Email settings fields: ${summary.emailSettingsProps.join(", ")} (including optional \`plainText\`, \`direction\` ("ltr" | "rtl"), and \`mergeTagSyntax\` for Multi-ESP output).`,
    `Email style fields: ${summary.emailStyleProps.join(", ")}.`,
    "Governance & Locks: Rows and Blocks may set `lock: { content?: boolean, design?: boolean }` (`content: true` locks copy/content/alt/label/links/rows; `design: true` locks layout, colors, padding, borders, fonts, and structural moves/removals; both `true` makes the item read-only). Never emit Commands that violate locks.",
    'Table Blocks (`type: "table"`) take a rectangular `rows` 2D array (1–50 rows, 1–8 columns, every row same length) of `{ text: string, align?: "left" | "center" | "right" }` cells, plus optional `headerRow`, `striped`, `borderColor`, `headerBackgroundColor`, `headerTextColor`, `color`, `cellPadding` (0–32), `fontSize`, and `phone.fontSize`.',
    'HTML Blocks (`type: "html"`) take `{ html: string }`. Output is always sanitized through `sanitizeEmailHtml()` (safe email HTML tags, inline styles, and Outlook MSO conditionals only; scripts/forms/event handlers are stripped).',
    "Expanded Phone overrides (`phone` object on Rows, Columns, and Blocks) support responsive `paddingTop/Right/Bottom/Left`, plus Block-specific overrides (`align`, `fontSize`, Image `width`, Spacer `height`).",
    'Rich text (`content` on Text and Heading Blocks) uses limited ProseMirror JSON: `{ type: "doc", content: [{ type: "paragraph", content: [...] }] }`. Inline nodes are `{ type: "text", text: "...", marks?: [...] }`, `{ type: "mergeTag", attrs: { name: "first_name" } }`, and `{ type: "hardBreak" }`. Allowed marks: `bold`, `italic`, `underline`, `{ type: "link", attrs: { href: "..." } }`. Text Blocks also allow one-level `bulletList` and `orderedList` containing `listItem` nodes with one `paragraph`. Heading Blocks allow `paragraph` nodes only, with `level` 1, 2, or 3.',
    "Safety rules (strictly enforced):",
    "1. Preserve every existing Merge Tag (`{{tag}}` or `mergeTag` node) unless the user explicitly asks to remove it.",
    "2. Link URLs (`href`, `url`) must start with `http:`, `https:`, `mailto:`, `tel:`, or a Merge Tag (`{{tag}}`). Never emit `javascript:`, `data:`, `vbscript:`, or relative URLs.",
    '3. Never invent or fabricate image URLs. For any new Image Block without a user-supplied URL or Merge Tag, use `src: ""` (or omit `src`) so the canvas renders an upload placeholder.',
    "4. Colors must be `#rgb`, `#rrggbb`, `rgb(r, g, b)` or `rgba(r, g, b, a)` — and Button `backgroundColor` / Email style `buttonBackgroundColor` must be solid colors (no `rgba()`).",
    "5. Return valid JSON only (no prose outside JSON).",
  ].join("\n\n");

const COMMANDS_SPEC = [
  "Valid Mailquilt Commands:",
  '- `{ "type": "updateBlockProps", "blockId": string, "props": object }`',
  '- `{ "type": "updateRowProps", "rowId": string, "props": object }`',
  '- `{ "type": "updateColumnProps", "columnId": string, "props": object }`',
  '- `{ "type": "updateEmailSettings", "settings": object }`',
  '- `{ "type": "updateEmailStyle", "style": object }`',
  '- `{ "type": "insertBlock", "blockType": string, "columnId": string, "index": number, "props"?: object }`',
  '- `{ "type": "removeBlock", "blockId": string }`',
  '- `{ "type": "moveBlock", "blockId": string, "columnId": string, "index": number }`',
  '- `{ "type": "moveBlockToNewRow", "blockId": string, "rowIndex": number }`',
  '- `{ "type": "insertBlockInNewRow", "blockType": string, "rowIndex": number, "props"?: object }`',
  '- `{ "type": "insertRow", "index": number, "layout": RowLayout, "props"?: object, "columns"?: [{ "blocks": [{ "type": string, "props"?: object }], "props"?: object }] }`',
  '- `{ "type": "removeRow", "rowId": string }`',
  '- `{ "type": "moveRow", "rowId": string, "index": number }`',
  '- `{ "type": "setRowLayout", "rowId": string, "layout": RowLayout }`',
  '- `{ "type": "detachSyncedRow", "rowId": string }`',
  '- `{ "type": "syncRowFromInstance", "rowId": string }`',
  '- `{ "type": "setTranslation", "locale": string, "variant": object }`',
  '- `{ "type": "removeTranslation", "locale": string }`',
  "Setting a property to `null` clears an optional property.",
].join("\n");

const COMMAND_JSON_SCHEMA: Record<string, unknown> = {
  additionalProperties: false,
  properties: {
    commands: {
      items: {
        properties: {
          type: {
            enum: [
              "updateBlockProps",
              "updateRowProps",
              "updateColumnProps",
              "updateEmailSettings",
              "updateEmailStyle",
              "insertBlock",
              "removeBlock",
              "moveBlock",
              "moveBlockToNewRow",
              "insertBlockInNewRow",
              "insertRow",
              "removeRow",
              "moveRow",
              "setRowLayout",
              "detachSyncedRow",
              "syncRowFromInstance",
              "setTranslation",
              "removeTranslation",
            ],
            type: "string",
          },
        },
        required: ["type"],
        type: "object",
      },
      type: "array",
    },
    summary: { type: "string" },
  },
  required: ["commands"],
  type: "object",
};

const summarizeEmailForContext = (document: BlocksDocument): string => {
  const lines: string[] = [];
  if (document.settings.preheader) {
    lines.push(`Preheader: ${document.settings.preheader}`);
  }
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        const props = block.props as Record<string, unknown>;
        if (block.type === "text" || block.type === "heading") {
          const text = extractRichTextPlain(props.content).trim();
          if (text) {
            lines.push(`[${block.type} ${block.id}] ${text}`);
          }
        } else if (block.type === "button" && typeof props.label === "string") {
          lines.push(`[button ${block.id}] ${props.label}`);
        } else if (block.type === "image") {
          const alt = typeof props.alt === "string" ? props.alt : "(no alt)";
          lines.push(`[image ${block.id}] alt="${alt}"`);
        } else if (block.type === "table") {
          const firstRow = block.props.rows[0]
            ?.map(({ text }) => text.trim())
            .join(" | ");
          lines.push(
            `[table ${block.id}] ${block.props.rows.length} rows${firstRow ? ` (${firstRow})` : ""}`
          );
        } else if (block.type === "html") {
          lines.push(`[html ${block.id}] ${block.props.html.length} chars`);
        } else if (block.type === "custom") {
          lines.push(`[custom:${block.props.customType} ${block.id}]`);
        }
      }
    }
  }
  return lines.join("\n");
};

/** Builds the prompt bundle for `generateEmail`. */
export const buildGenerateEmailPrompt = (options: {
  readonly prompt: string;
  readonly emailStyle?: EmailStyle;
  readonly mergeTags?: readonly AiMergeTagInput[];
  readonly customBlocks?: readonly CustomBlockDefinition[];
}): BuiltAiPrompt => {
  const summary = getCoreSchemaSummary(options.customBlocks);
  const systemPrompt = [
    "You are Mailquilt's email generation engine. Generate a complete, valid Mailquilt BlocksDocument JSON matching the schema below.",
    sharedFormatRules(summary),
    "Every Row, Column, and Block must have a unique non-empty string `id`. Include sensible `settings` (width: 600, backgroundColor, fontFamily, preheader, language).",
    "Return the BlocksDocument JSON object directly.",
  ].join("\n\n");

  const parts = [`User request:\n${options.prompt}`];
  if (options.emailStyle && Object.keys(options.emailStyle).length > 0) {
    parts.push(
      `Apply this EmailStyle in settings.style:\n${JSON.stringify(options.emailStyle, null, 2)}`
    );
  }
  parts.push(formatMergeTagsSection(options.mergeTags));

  return {
    jsonSchema: summary.documentSchema,
    schemaName: "MailquiltBlocksDocument",
    systemPrompt,
    userPrompt: parts.join("\n\n"),
  };
};

/** Builds the prompt bundle for `proposeEdits`. */
export const buildProposeEditsPrompt = (options: {
  readonly document: BlocksDocument;
  readonly prompt: string;
  readonly selection?: AiSelectionTarget;
  readonly mergeTags?: readonly AiMergeTagInput[];
  readonly preserveMergeTags?: boolean;
  readonly customBlocks?: readonly CustomBlockDefinition[];
}): BuiltAiPrompt => {
  const summary = getCoreSchemaSummary(options.customBlocks);
  const systemPrompt = [
    "You are Mailquilt's email editing engine. Return minimal, targeted Mailquilt Commands that fulfill the user's edit request against the current email document.",
    sharedFormatRules(summary),
    COMMANDS_SPEC,
    'Return JSON with shape: `{ "commands": Command[], "summary": "Short description of the proposed edits" }`. Only target IDs that exist in the provided document.',
  ].join("\n\n");

  const parts = [
    `Edit request:\n${options.prompt}`,
    options.selection
      ? `Current selection:\n${JSON.stringify(options.selection)}`
      : "Current selection: none (whole email).",
    options.preserveMergeTags === false
      ? "Merge Tag preservation: relaxed (the user may drop tags if needed)."
      : "Merge Tag preservation: STRICT — keep every existing Merge Tag in the document unless the user explicitly asks to remove it.",
    formatMergeTagsSection(options.mergeTags),
    `Current document JSON:\n${JSON.stringify(options.document)}`,
  ];

  return {
    jsonSchema: COMMAND_JSON_SCHEMA,
    schemaName: "MailquiltProposedCommands",
    systemPrompt,
    userPrompt: parts.join("\n\n"),
  };
};

const REWRITE_ACTION_GUIDANCE: Record<RewriteAction, string> = {
  clearer: "Rewrite the text so it is clearer, direct, and easy to scan.",
  custom: "Follow the user's custom rewrite instruction carefully.",
  expand:
    "Expand the text with helpful supporting detail while staying natural for email.",
  "fix-grammar":
    "Fix grammar, spelling, and punctuation without changing the meaning or tone.",
  formal: "Rewrite the text in a polished, professional, formal tone.",
  friendly: "Rewrite the text in a warm, approachable, friendly tone.",
  shorten: "Make the text more concise while preserving the core message.",
  translate:
    "Translate the text faithfully into the requested target language.",
};

const REWRITE_JSON_SCHEMA: Record<string, unknown> = {
  additionalProperties: false,
  properties: {
    suggested: { type: "string" },
  },
  required: ["suggested"],
  type: "object",
};

/** Builds the prompt bundle for `rewriteText`. */
export const buildRewriteTextPrompt = (options: {
  readonly text: string;
  readonly action: RewriteAction;
  readonly instruction?: string;
  readonly targetLanguage?: string;
  readonly mergeTags?: readonly AiMergeTagInput[];
}): BuiltAiPrompt => {
  const systemPrompt = [
    "You are Mailquilt's inline copy editor.",
    "Rules:",
    "1. Preserve every `{{merge_tag}}` token verbatim — do not rename, translate, split, or drop any Merge Tag.",
    "2. Never emit `javascript:`, `vbscript:`, or `data:text/html` URLs.",
    '3. Return JSON only with shape: `{ "suggested": "..." }`.',
  ].join("\n");

  const parts = [
    `Action: ${options.action} — ${REWRITE_ACTION_GUIDANCE[options.action]}`,
  ];
  if (options.targetLanguage) {
    parts.push(`Target language: ${options.targetLanguage}`);
  }
  if (options.instruction) {
    parts.push(`Additional instruction: ${options.instruction}`);
  }
  parts.push(
    formatMergeTagsSection(options.mergeTags),
    `Original text:\n${options.text}`
  );

  return {
    jsonSchema: REWRITE_JSON_SCHEMA,
    schemaName: "MailquiltRewriteText",
    systemPrompt,
    userPrompt: parts.join("\n\n"),
  };
};

const EXTRACT_STYLE_JSON_SCHEMA: Record<string, unknown> = {
  additionalProperties: false,
  properties: {
    settings: {
      additionalProperties: false,
      properties: {
        backgroundColor: { type: "string" },
        fontFamily: { type: "string" },
      },
      type: "object",
    },
    style: {
      additionalProperties: false,
      properties: {
        buttonBackgroundColor: { type: "string" },
        buttonBorderRadius: { type: "integer" },
        emailBackgroundColor: { type: "string" },
        heading1FontSize: { type: "integer" },
        heading2FontSize: { type: "integer" },
        heading3FontSize: { type: "integer" },
        headingFontFamily: { type: "string" },
        linkColor: { type: "string" },
        textColor: { type: "string" },
        textFontSize: { type: "integer" },
      },
      type: "object",
    },
    summary: { type: "string" },
  },
  required: ["style", "summary"],
  type: "object",
};

/** Builds the prompt bundle for `extractEmailStyle`. */
export const buildExtractEmailStylePrompt = (options: {
  readonly source: string;
  readonly url?: string;
}): BuiltAiPrompt => {
  const summary = getCoreSchemaSummary();
  const systemPrompt = [
    "You are Mailquilt's brand style extractor. Extract an EmailStyle from the provided CSS, HTML, or brand description.",
    `Allowed EmailStyle fields: ${summary.emailStyleProps.join(", ")}.`,
    "Rules:",
    "1. Use `#rrggbb` hex colors (solid colors only for `buttonBackgroundColor`; no `rgba()`).",
    "2. `buttonBorderRadius` is a non-negative whole integer in pixels (0-999).",
    "3. Font sizes (`textFontSize`, `heading1FontSize`, `heading2FontSize`, `heading3FontSize`) are whole integers in pixels (1-200).",
    "4. Font families (`headingFontFamily`, optional `settings.fontFamily`) must be valid CSS font lists such as `Georgia, 'Times New Roman', serif` or `Arial, Helvetica, sans-serif`.",
    '5. Return JSON only with shape: `{ "style": { ... }, "settings"?: { "backgroundColor"?: "#...", "fontFamily"?: "..." }, "summary": "Human-readable summary of extracted colors, button radius, and fonts" }`.',
  ].join("\n\n");

  const parts: string[] = [];
  if (options.url) {
    parts.push(`Source URL: ${options.url}`);
  }
  parts.push(`Brand source material:\n${options.source}`);

  return {
    jsonSchema: EXTRACT_STYLE_JSON_SCHEMA,
    schemaName: "MailquiltExtractedEmailStyle",
    systemPrompt,
    userPrompt: parts.join("\n\n"),
  };
};

const FIX_PROBLEM_JSON_SCHEMA: Record<string, unknown> = {
  additionalProperties: false,
  properties: {
    commands: COMMAND_JSON_SCHEMA.properties
      ? (COMMAND_JSON_SCHEMA.properties as Record<string, unknown>).commands
      : { type: "array" },
    proposedValue: { type: "string" },
    summary: { type: "string" },
  },
  required: ["summary", "proposedValue", "commands"],
  type: "object",
};

/** Builds the prompt bundle for `fixProblem`. */
export const buildFixProblemPrompt = (options: {
  readonly document: BlocksDocument;
  readonly problem: AiCheckProblem;
  readonly normalizedProblemKind:
    | "missing-alt-text"
    | "vague-link-text"
    | "missing-preheader"
    | "missing-language"
    | "low-contrast";
  readonly mergeTags?: readonly AiMergeTagInput[];
  readonly customBlocks?: readonly CustomBlockDefinition[];
}): BuiltAiPrompt => {
  const summary = getCoreSchemaSummary(options.customBlocks);
  const guidanceByKind: Record<typeof options.normalizedProblemKind, string> = {
    "low-contrast":
      "Adjust the color or backgroundColor on the target Block/Row/Email style so the text meets WCAG AA contrast (at least 4.5:1 for normal text, 3:1 for large text) while preserving the email's palette.",
    "missing-alt-text":
      'Write concise, descriptive alt text for the target Image Block via `updateBlockProps` (`{ alt: "..." }`), using the surrounding email context.',
    "missing-language":
      'Infer the email\'s primary BCP-47 language code (e.g. `en`, `es`, `fr`, `pt-BR`) and set it via `updateEmailSettings` (`{ language: "..." }`).',
    "missing-preheader":
      'Write a concise, engaging inbox preheader (40–90 characters) summarizing the email and set it via `updateEmailSettings` (`{ preheader: "..." }`).',
    "vague-link-text":
      'Replace the vague link label (such as "click here" or "read more") with clear, descriptive link text via `updateBlockProps`, keeping the link `href` and any Merge Tags intact.',
  };

  const systemPrompt = [
    "You are Mailquilt's Check auto-fix engine. Produce the smallest valid Command(s) to resolve the reported Check Problem.",
    sharedFormatRules(summary),
    COMMANDS_SPEC,
    `Fix instructions: ${guidanceByKind[options.normalizedProblemKind]}`,
    'Return JSON only with shape: `{ "summary": "Short human-readable explanation", "proposedValue": "The key value being set (alt text, preheader, language code, link label, or color)", "commands": Command[] }`.',
  ].join("\n\n");

  const emailOutline = summarizeEmailForContext(options.document);
  const parts = [
    `Problem to fix:\n${JSON.stringify(options.problem, null, 2)}`,
    formatMergeTagsSection(options.mergeTags),
    emailOutline ? `Email content outline:\n${emailOutline}` : "",
    `Current document JSON:\n${JSON.stringify(options.document)}`,
  ].filter(Boolean);

  return {
    jsonSchema: FIX_PROBLEM_JSON_SCHEMA,
    schemaName: "MailquiltCheckProblemFix",
    systemPrompt,
    userPrompt: parts.join("\n\n"),
  };
};

const TRANSLATE_EMAIL_JSON_SCHEMA: Record<string, unknown> = {
  additionalProperties: false,
  properties: {
    blocks: {
      additionalProperties: {
        additionalProperties: false,
        properties: {
          alt: { type: "string" },
          content: { type: "object" },
          label: { type: "string" },
          links: {
            items: {
              additionalProperties: false,
              properties: {
                label: { type: "string" },
                url: { type: "string" },
              },
              required: ["label"],
              type: "object",
            },
            type: "array",
          },
          rows: {
            items: {
              items: {
                additionalProperties: false,
                properties: {
                  align: { enum: ["left", "center", "right"], type: "string" },
                  text: { type: "string" },
                },
                required: ["text"],
                type: "object",
              },
              type: "array",
            },
            type: "array",
          },
        },
        type: "object",
      },
      type: "object",
    },
    direction: { enum: ["ltr", "rtl"], type: "string" },
    plainText: { type: "string" },
    preheader: { type: "string" },
  },
  required: ["blocks"],
  type: "object",
};

/** Builds the prompt bundle for `translateEmail`. */
export const buildTranslateEmailPrompt = (options: {
  readonly document: BlocksDocument;
  readonly targetLocale: string;
  readonly targetLanguage?: string;
  readonly direction?: TextDirection;
  readonly mergeTags?: readonly AiMergeTagInput[];
  readonly customBlocks?: readonly CustomBlockDefinition[];
}): BuiltAiPrompt => {
  const summary = getCoreSchemaSummary(options.customBlocks);
  const systemPrompt = [
    "You are Mailquilt's email localization engine. Translate all human-readable copy in the provided email into a Mailquilt DocumentTranslation JSON object.",
    sharedFormatRules(summary),
    [
      "Translation rules:",
      '1. Return JSON matching `{ "preheader"?: string, "plainText"?: string, "direction"?: "ltr" | "rtl", "blocks": { "<blockId>": { "content"?: RichText, "label"?: string, "alt"?: string, "links"?: [...], "rows"?: [...] } } }`.',
      "2. Preserve every `blockId`, rich-text structure (paragraphs, lists, marks, link `href`), and every Merge Tag (`mergeTag` node `name` and `{{tag}}` tokens) verbatim. You may translate `mergeTag` `fallback` text naturally.",
      '3. Set `"direction": "rtl"` for right-to-left languages (Arabic, Hebrew, Persian, Urdu) and `"ltr"` otherwise.',
      "4. Never alter or invent URLs.",
    ].join("\n"),
  ].join("\n\n");

  const parts = [
    `Target locale: ${options.targetLocale}${options.targetLanguage ? ` (${options.targetLanguage})` : ""}`,
    options.direction ? `Requested direction: ${options.direction}` : "",
    formatMergeTagsSection(options.mergeTags),
    `Source email JSON:\n${JSON.stringify(options.document)}`,
  ].filter(Boolean);

  return {
    jsonSchema: TRANSLATE_EMAIL_JSON_SCHEMA,
    schemaName: "MailquiltDocumentTranslation",
    systemPrompt,
    userPrompt: parts.join("\n\n"),
  };
};
