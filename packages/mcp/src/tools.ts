import {
  BLOCK_TYPES,
  BUILTIN_CUSTOM_BLOCKS,
  BUILTIN_MERGE_TAG_SYNTAXES,
  createEditor,
  createEmail,
  isHtmlDocument,
  loadBlocksDocument,
  loadDocument,
  ROW_LAYOUTS,
} from "@mailquilt/core";
import type {
  BuiltinMergeTagSyntax,
  Command,
  CustomBlockDefinition,
  EmailDocument,
  MergeTagSyntax,
  TestPersona,
} from "@mailquilt/core";
import { resolveCustomBlockMap } from "@mailquilt/core/internal";
import { importEmail } from "@mailquilt/importers";
import type { ImportFormat } from "@mailquilt/importers";
import {
  checkEmail,
  GMAIL_CLIP_BYTES,
  gmailKilobytes,
  renderEmail,
  renderText,
} from "@mailquilt/renderer";
import type {
  CheckEmailOptions,
  CompatibilityFeature,
} from "@mailquilt/renderer";

import { buildBlockCatalog } from "./catalog.js";
import { summarizeDocument } from "./summary.js";
import {
  readWorkspaceFile,
  resolveWorkspaceWritePath,
  WorkspacePathError,
  writeWorkspaceFileAtomic,
} from "./workspace.js";

/** MCP tool behavior hints per Model Context Protocol specification. */
export interface McpToolAnnotations {
  readonly readOnlyHint?: boolean;
  readonly destructiveHint?: boolean;
  readonly idempotentHint?: boolean;
  readonly openWorldHint?: boolean;
}

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly annotations?: McpToolAnnotations;
}

export interface McpToolResult {
  readonly content: readonly [{ readonly type: "text"; readonly text: string }];
  readonly isError?: boolean;
}

export interface ToolContext {
  readonly root: string;
  readonly devUrl?: string | undefined;
  readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const jsonResult = (payload: unknown, isError = false): McpToolResult => ({
  content: [{ text: JSON.stringify(payload, null, 2), type: "text" }],
  ...(isError ? { isError: true } : {}),
});

const errorResult = (message: string, extra: Record<string, unknown> = {}) =>
  jsonResult({ error: message, ok: false, ...extra }, true);

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const parseOptionalString = (
  args: Record<string, unknown>,
  key: string
): { ok: true; value: string | undefined } | { ok: false; error: string } => {
  const value = args[key];
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (typeof value !== "string" || value.trim() === "") {
    return { ok: false, error: `"${key}" must be a non-empty string.` };
  }
  return { ok: true, value };
};

const SYNTAX_PRESET_SET = new Set<string>(BUILTIN_MERGE_TAG_SYNTAXES);

const parseMergeTagSyntax = (
  value: unknown
):
  | { ok: true; value: MergeTagSyntax | undefined }
  | { ok: false; error: string } => {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (typeof value === "string" && SYNTAX_PRESET_SET.has(value)) {
    return { ok: true, value: value as BuiltinMergeTagSyntax };
  }
  if (
    isRecord(value) &&
    typeof value.open === "string" &&
    value.open.length > 0 &&
    typeof value.close === "string" &&
    value.close.length > 0
  ) {
    return { ok: true, value: { close: value.close, open: value.open } };
  }
  return {
    error: `"mergeTagSyntax" must be one of ${BUILTIN_MERGE_TAG_SYNTAXES.join(", ")} or { open, close }.`,
    ok: false,
  };
};

const parseTestPersona = (
  value: unknown
):
  | { ok: true; value: TestPersona | undefined }
  | { ok: false; error: string } => {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (!isRecord(value)) {
    return { error: '"persona" must be an object.', ok: false };
  }
  if (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isRecord(value.values)
  ) {
    return {
      ok: true,
      value: { id: value.id, name: value.name, values: value.values },
    };
  }
  // Shorthand: accept any plain key/value data map (matching @mailquilt/cli --persona).
  return {
    ok: true,
    value: { id: "inline", name: "Inline persona", values: value },
  };
};

const parseDynamicRenderArgs = (
  args: Record<string, unknown>
):
  | {
      ok: true;
      locale?: string;
      mergeTagSyntax?: MergeTagSyntax;
      persona?: TestPersona;
    }
  | { ok: false; error: string } => {
  const locale = parseOptionalString(args, "locale");
  if (!locale.ok) {
    return locale;
  }
  const mergeTagSyntax = parseMergeTagSyntax(args.mergeTagSyntax);
  if (!mergeTagSyntax.ok) {
    return mergeTagSyntax;
  }
  const persona = parseTestPersona(args.persona);
  if (!persona.ok) {
    return persona;
  }
  return {
    ...(locale.value === undefined ? {} : { locale: locale.value }),
    ...(mergeTagSyntax.value === undefined
      ? {}
      : { mergeTagSyntax: mergeTagSyntax.value }),
    ok: true,
    ...(persona.value === undefined ? {} : { persona: persona.value }),
  };
};

const loadTargetDocument = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<
  | { ok: true; document: EmailDocument; relativePath?: string }
  | { ok: false; result: McpToolResult }
> => {
  const hasPath = args.path !== undefined;
  const hasDocument = args.document !== undefined;

  if (hasPath === hasDocument) {
    return {
      ok: false,
      result: errorResult(
        'Provide either "path" (inside the workspace root) or inline "document", not both.'
      ),
    };
  }

  if (hasPath) {
    if (typeof args.path !== "string") {
      return { ok: false, result: errorResult('"path" must be a string.') };
    }
    let content: string;
    let relativePath: string;
    try {
      const read = await readWorkspaceFile(context.root, args.path);
      ({ content, relativePath } = read);
    } catch (error) {
      return {
        ok: false,
        result: errorResult(
          errorMessage(error),
          error instanceof WorkspacePathError ? { code: error.code } : {}
        ),
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      return {
        ok: false,
        result: errorResult(
          `Invalid JSON in "${relativePath}": ${errorMessage(error)}`,
          { code: "invalid_json", path: relativePath }
        ),
      };
    }

    const loaded = loadDocument(parsed);
    if (!loaded.ok) {
      return {
        ok: false,
        result: errorResult(
          `Document "${relativePath}" was refused: ${loaded.reason}`,
          {
            code: "invalid_document",
            path: relativePath,
            reason: loaded.reason,
          }
        ),
      };
    }
    return { document: loaded.document, ok: true, relativePath };
  }

  const loaded = loadDocument(args.document);
  if (!loaded.ok) {
    return {
      ok: false,
      result: errorResult(`Document was refused: ${loaded.reason}`, {
        code: "invalid_document",
        reason: loaded.reason,
      }),
    };
  }
  return { document: loaded.document, ok: true };
};

const parseMergeTags = (
  value: unknown
):
  | { ok: true; value: CheckEmailOptions["mergeTags"] }
  | { ok: false; error: string } => {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (!Array.isArray(value)) {
    return { ok: false, error: '"mergeTags" must be an array.' };
  }
  const tags: { name: string; unsubscribe?: boolean }[] = [];
  for (const [index, entry] of value.entries()) {
    if (typeof entry === "string") {
      if (entry.trim() === "") {
        return {
          error: `"mergeTags[${index}]" must be a non-empty string or { name, unsubscribe? } object.`,
          ok: false,
        };
      }
      tags.push({ name: entry.trim() });
      continue;
    }
    if (
      !isRecord(entry) ||
      typeof entry.name !== "string" ||
      entry.name.trim() === ""
    ) {
      return {
        error: `"mergeTags[${index}]" must be a non-empty string or { name, unsubscribe? } object.`,
        ok: false,
      };
    }
    if (
      entry.unsubscribe !== undefined &&
      typeof entry.unsubscribe !== "boolean"
    ) {
      return {
        error: `"mergeTags[${index}].unsubscribe" must be a boolean.`,
        ok: false,
      };
    }
    tags.push(
      entry.unsubscribe === undefined
        ? { name: entry.name.trim() }
        : { name: entry.name.trim(), unsubscribe: entry.unsubscribe }
    );
  }
  return { ok: true, value: tags };
};

const handleListBlockTypes = (
  context: ToolContext,
  args: Record<string, unknown>
): McpToolResult => {
  const blockTypeArg = parseOptionalString(args, "blockType");
  if (!blockTypeArg.ok) {
    return errorResult(blockTypeArg.error);
  }

  const catalog = buildBlockCatalog(blockTypeArg.value, context.customBlocks);
  if (
    blockTypeArg.value !== undefined &&
    catalog.blockTypes.length === 0 &&
    catalog.customBlocks.length === 0
  ) {
    const valid = [
      ...new Set([
        ...BLOCK_TYPES.map(({ type }) => type),
        ...resolveCustomBlockMap(
          context.customBlocks,
          BUILTIN_CUSTOM_BLOCKS
        ).keys(),
      ]),
    ].join(", ");
    return errorResult(
      `Unknown Block type "${blockTypeArg.value}". Available Block types: ${valid}.`
    );
  }
  return jsonResult({ ...catalog, ok: true });
};

const validateCreateArgs = (
  args: Record<string, unknown>
): McpToolResult | null => {
  if (args.overwrite !== undefined && typeof args.overwrite !== "boolean") {
    return errorResult('"overwrite" must be a boolean.');
  }
  if (args.blank !== undefined && typeof args.blank !== "boolean") {
    return errorResult('"blank" must be a boolean.');
  }
  if (args.settings !== undefined && !isRecord(args.settings)) {
    return errorResult('"settings" must be an object.');
  }
  if (args.style !== undefined && !isRecord(args.style)) {
    return errorResult('"style" must be an object.');
  }
  if (args.rows !== undefined && !Array.isArray(args.rows)) {
    return errorResult('"rows" must be an array.');
  }
  return null;
};

const applyCreateRows = (
  initialEditor: ReturnType<typeof createEditor>,
  rows: readonly unknown[],
  customBlocks?: readonly CustomBlockDefinition[]
):
  | { ok: true; editor: ReturnType<typeof createEditor> }
  | { ok: false; result: McpToolResult } => {
  let editor = initialEditor;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const rowSpec: unknown = rows[rowIndex];
    if (!isRecord(rowSpec)) {
      return {
        ok: false,
        result: errorResult(`"rows[${rowIndex}]" must be an object.`),
      };
    }
    if ("layout" in rowSpec) {
      const applied = editor.apply({
        ...rowSpec,
        index: rowIndex,
        type: "insertRow",
      } as Command);
      if (!applied.ok) {
        return {
          ok: false,
          result: errorResult(applied.reason, {
            code: applied.code,
            index: rowIndex,
          }),
        };
      }
    } else {
      const candidate = editor.getDocument();
      const loaded = loadBlocksDocument({
        ...candidate,
        rows: [...candidate.rows, rowSpec],
      });
      if (!loaded.ok) {
        return {
          ok: false,
          result: errorResult(loaded.reason, {
            code: "invalid_document",
            index: rowIndex,
          }),
        };
      }
      const addedRow = loaded.document.rows.at(-1);
      if (addedRow) {
        const customMap = resolveCustomBlockMap(
          customBlocks,
          BUILTIN_CUSTOM_BLOCKS
        );
        for (const column of addedRow.columns) {
          for (const block of column.blocks) {
            if (block.type !== "custom") {
              continue;
            }
            const definition = customMap.get(block.props.customType);
            if (!definition?.validate) {
              continue;
            }
            const check = definition.validate(block.props.data);
            if (!check.ok) {
              return {
                ok: false,
                result: errorResult(check.reason, {
                  code: "invalid_document",
                  index: rowIndex,
                }),
              };
            }
            block.props.data = { ...check.value };
          }
        }
      }
      editor = createEditor({
        ...(customBlocks === undefined ? {} : { customBlocks }),
        document: loaded.document,
      });
    }
  }
  return { editor, ok: true };
};

const handleCreateEmail = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  const pathArg = parseOptionalString(args, "path");
  if (!pathArg.ok) {
    return errorResult(pathArg.error);
  }
  const argError = validateCreateArgs(args);
  if (argError !== null) {
    return argError;
  }

  const base = createEmail();
  if (args.blank === true || args.rows !== undefined) {
    base.rows = [];
  }

  let editor = createEditor({
    ...(context.customBlocks === undefined
      ? {}
      : { customBlocks: context.customBlocks }),
    document: base,
  });

  if (isRecord(args.settings)) {
    const applied = editor.apply({
      settings: args.settings,
      type: "updateEmailSettings",
    });
    if (!applied.ok && applied.code !== "unchanged") {
      return errorResult(applied.reason, { code: applied.code });
    }
  }

  if (isRecord(args.style)) {
    const applied = editor.apply({
      style: args.style,
      type: "updateEmailStyle",
    });
    if (!applied.ok && applied.code !== "unchanged") {
      return errorResult(applied.reason, { code: applied.code });
    }
  }

  if (Array.isArray(args.rows)) {
    const builtRows = applyCreateRows(editor, args.rows, context.customBlocks);
    if (!builtRows.ok) {
      return builtRows.result;
    }
    ({ editor } = builtRows);
  }

  const finalLoaded = loadBlocksDocument(editor.getDocument());
  if (!finalLoaded.ok) {
    return errorResult(finalLoaded.reason, { code: "invalid_document" });
  }

  const { document } = finalLoaded;
  const summary = summarizeDocument(document);

  if (pathArg.value !== undefined) {
    try {
      const written = await writeWorkspaceFileAtomic(
        context.root,
        pathArg.value,
        `${JSON.stringify(document, null, 2)}\n`,
        { overwrite: args.overwrite === true }
      );
      return jsonResult({
        document,
        ok: true,
        path: written.relativePath,
        summary,
      });
    } catch (error) {
      return errorResult(
        errorMessage(error),
        error instanceof WorkspacePathError ? { code: error.code } : {}
      );
    }
  }

  return jsonResult({ document, ok: true, summary });
};

const handleReadEmail = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  if (typeof args.path !== "string") {
    return errorResult('"path" is required and must be a string.');
  }
  const target = await loadTargetDocument(context, { path: args.path });
  if (!target.ok) {
    return target.result;
  }
  return jsonResult({
    document: target.document,
    ok: true,
    path: target.relativePath,
    summary: summarizeDocument(target.document),
  });
};

const handleApplyCommands = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  if (!Array.isArray(args.commands)) {
    return errorResult('"commands" must be an array of Mailquilt Commands.');
  }

  const target = await loadTargetDocument(context, args);
  if (!target.ok) {
    return target.result;
  }
  if (isHtmlDocument(target.document)) {
    return errorResult(
      'apply_commands only edits Blocks documents (kind: "blocks"), not Full HTML documents (kind: "html").',
      { code: "invalid_document" }
    );
  }

  if (typeof args.path === "string") {
    try {
      await resolveWorkspaceWritePath(context.root, args.path);
    } catch (error) {
      return errorResult(
        errorMessage(error),
        error instanceof WorkspacePathError ? { code: error.code } : {}
      );
    }
  }

  const editor = createEditor({
    ...(context.customBlocks === undefined
      ? {}
      : { customBlocks: context.customBlocks }),
    document: target.document,
  });
  const createdIds: string[] = [];
  let appliedCount = 0;

  for (let index = 0; index < args.commands.length; index += 1) {
    const command: unknown = args.commands[index];
    const applied = editor.apply(command as Command);
    if (!applied.ok) {
      if (applied.code === "unchanged") {
        continue;
      }
      // Roll back completely: discard in-memory mutations and leave any file
      // on disk untouched.
      while (editor.undo()) {
        // Rewind applied steps before discarding.
      }
      const hint =
        applied.code === "locked"
          ? "Target is locked. Edit unlocked properties or remove the lock first."
          : "Call list_block_types to inspect valid Block types, prop schemas, and Row layouts.";
      return jsonResult(
        {
          code: applied.code,
          error: applied.reason,
          hint,
          index,
          ok: false,
          reason: applied.reason,
          rolledBack: true,
        },
        true
      );
    }
    appliedCount += 1;
    if (applied.createdId !== undefined) {
      createdIds.push(applied.createdId);
    }
  }

  const updated = editor.getDocument();
  const verified = loadBlocksDocument(updated);
  if (!verified.ok) {
    return errorResult(
      `Updated document failed validation: ${verified.reason}`,
      { code: "invalid_document", rolledBack: true }
    );
  }

  const summary = summarizeDocument(verified.document);

  if (typeof args.path === "string") {
    if (appliedCount === 0) {
      return jsonResult({
        appliedCount: 0,
        createdIds,
        ok: true,
        ...(target.relativePath === undefined
          ? {}
          : { path: target.relativePath }),
        summary,
      });
    }
    try {
      const written = await writeWorkspaceFileAtomic(
        context.root,
        args.path,
        `${JSON.stringify(verified.document, null, 2)}\n`,
        { overwrite: true }
      );
      return jsonResult({
        appliedCount,
        createdIds,
        ok: true,
        path: written.relativePath,
        summary,
      });
    } catch (error) {
      return errorResult(
        errorMessage(error),
        error instanceof WorkspacePathError ? { code: error.code } : {}
      );
    }
  }

  return jsonResult({
    appliedCount,
    createdIds,
    document: verified.document,
    ok: true,
    summary,
  });
};

const handleRenderHtml = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  const socialIconsUrl = parseOptionalString(args, "socialIconsUrl");
  if (!socialIconsUrl.ok) {
    return errorResult(socialIconsUrl.error);
  }
  const dynamic = parseDynamicRenderArgs(args);
  if (!dynamic.ok) {
    return errorResult(dynamic.error);
  }

  const target = await loadTargetDocument(context, args);
  if (!target.ok) {
    return target.result;
  }

  try {
    const html = await renderEmail(target.document, {
      ...(context.customBlocks === undefined
        ? {}
        : { customBlocks: context.customBlocks }),
      ...(dynamic.locale === undefined ? {} : { locale: dynamic.locale }),
      ...(dynamic.mergeTagSyntax === undefined
        ? {}
        : { mergeTagSyntax: dynamic.mergeTagSyntax }),
      ...(dynamic.persona === undefined ? {} : { persona: dynamic.persona }),
      ...(socialIconsUrl.value === undefined
        ? {}
        : { socialIconsUrl: socialIconsUrl.value }),
    });
    const bytes = Buffer.byteLength(html, "utf-8");
    const gmailClipped = bytes > GMAIL_CLIP_BYTES;
    return jsonResult({
      bytes,
      gmailClipped,
      gmailLimitBytes: GMAIL_CLIP_BYTES,
      gmailStatus: gmailClipped ? "clipped" : "ok",
      html,
      kilobytes: gmailKilobytes(bytes),
      ok: true,
      ...(target.relativePath === undefined
        ? {}
        : { path: target.relativePath }),
    });
  } catch (error) {
    return errorResult(`Failed to render HTML: ${errorMessage(error)}`);
  }
};

const handleRenderText = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  const dynamic = parseDynamicRenderArgs(args);
  if (!dynamic.ok) {
    return errorResult(dynamic.error);
  }

  const target = await loadTargetDocument(context, args);
  if (!target.ok) {
    return target.result;
  }

  try {
    const text = renderText(target.document, {
      ...(context.customBlocks === undefined
        ? {}
        : { customBlocks: context.customBlocks }),
      ...(dynamic.locale === undefined ? {} : { locale: dynamic.locale }),
      ...(dynamic.mergeTagSyntax === undefined
        ? {}
        : { mergeTagSyntax: dynamic.mergeTagSyntax }),
      ...(dynamic.persona === undefined ? {} : { persona: dynamic.persona }),
    });
    return jsonResult({
      bytes: Buffer.byteLength(text, "utf-8"),
      ok: true,
      ...(target.relativePath === undefined
        ? {}
        : { path: target.relativePath }),
      text,
    });
  } catch (error) {
    return errorResult(`Failed to render plain text: ${errorMessage(error)}`);
  }
};

const parseStringList = (
  value: unknown,
  field: string
):
  | { ok: true; value: readonly string[] | undefined }
  | { ok: false; error: string } => {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (
    !Array.isArray(value) ||
    !value.every((entry) => typeof entry === "string" && entry.trim() !== "")
  ) {
    return {
      error: `"${field}" must be an array of non-empty strings.`,
      ok: false,
    };
  }
  return { ok: true, value };
};

const parseBrandColors = (
  value: unknown
):
  | {
      ok: true;
      value: NonNullable<CheckEmailOptions["brand"]>["colors"] | undefined;
    }
  | { ok: false; error: string } => {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (!Array.isArray(value)) {
    return { error: '"brand.colors" must be an array.', ok: false };
  }
  const parsedColors: (string | { value: string; name?: string })[] = [];
  for (const [index, entry] of value.entries()) {
    if (typeof entry === "string" && entry.trim() !== "") {
      parsedColors.push(entry);
      continue;
    }
    if (
      isRecord(entry) &&
      typeof entry.value === "string" &&
      entry.value.trim() !== ""
    ) {
      if (entry.name !== undefined && typeof entry.name !== "string") {
        return {
          error: `"brand.colors[${index}].name" must be a string.`,
          ok: false,
        };
      }
      parsedColors.push(
        entry.name === undefined
          ? { value: entry.value }
          : { name: entry.name, value: entry.value }
      );
      continue;
    }
    return {
      error: `"brand.colors[${index}]" must be a color string or { value, name? } object.`,
      ok: false,
    };
  }
  return { ok: true, value: parsedColors };
};

const parseBrand = (
  value: unknown
):
  | { ok: true; value: CheckEmailOptions["brand"] }
  | { ok: false; error: string } => {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (!isRecord(value)) {
    return { error: '"brand" must be an object.', ok: false };
  }
  const colors = parseBrandColors(value.colors);
  if (!colors.ok) {
    return colors;
  }
  const fonts = parseStringList(value.fonts, "brand.fonts");
  if (!fonts.ok) {
    return fonts;
  }
  const disallowedWords = parseStringList(
    value.disallowedWords,
    "brand.disallowedWords"
  );
  if (!disallowedWords.ok) {
    return disallowedWords;
  }
  const allowedLinkDomains = parseStringList(
    value.allowedLinkDomains,
    "brand.allowedLinkDomains"
  );
  if (!allowedLinkDomains.ok) {
    return allowedLinkDomains;
  }
  if (
    value.maxHtmlKilobytes !== undefined &&
    (typeof value.maxHtmlKilobytes !== "number" ||
      !Number.isFinite(value.maxHtmlKilobytes) ||
      value.maxHtmlKilobytes <= 0)
  ) {
    return {
      error: '"brand.maxHtmlKilobytes" must be a positive finite number.',
      ok: false,
    };
  }
  return {
    ok: true,
    value: {
      ...(allowedLinkDomains.value === undefined
        ? {}
        : { allowedLinkDomains: allowedLinkDomains.value }),
      ...(colors.value === undefined ? {} : { colors: colors.value }),
      ...(disallowedWords.value === undefined
        ? {}
        : { disallowedWords: disallowedWords.value }),
      ...(fonts.value === undefined ? {} : { fonts: fonts.value }),
      ...(value.maxHtmlKilobytes === undefined
        ? {}
        : { maxHtmlKilobytes: value.maxHtmlKilobytes }),
    },
  };
};

const COMPATIBILITY_FEATURE_MAP: Record<CompatibilityFeature, true> = {
  "background-image-fallback": true,
  "border-radius": true,
  "dark-mode-contrast": true,
  "email-too-wide": true,
  "gmail-size-warning": true,
  "heading-hierarchy": true,
  "html-css": true,
  "html-tags": true,
  "image-format": true,
  "insecure-image": true,
  "phone-only": true,
  "rgba-background": true,
  "small-font-size": true,
  "url-shortener": true,
  "web-font-fallback": true,
};

const COMPATIBILITY_FEATURES = Object.keys(
  COMPATIBILITY_FEATURE_MAP
) as readonly CompatibilityFeature[];

const isCompatibilityFeature = (value: string): value is CompatibilityFeature =>
  Object.hasOwn(COMPATIBILITY_FEATURE_MAP, value);

const parseCompatibility = (
  value: unknown
):
  | { ok: true; value: CheckEmailOptions["compatibility"] }
  | { ok: false; error: string } => {
  if (value === undefined || typeof value === "boolean") {
    return { ok: true, value };
  }
  if (!isRecord(value)) {
    return {
      error: '"compatibility" must be a boolean or an options object.',
      ok: false,
    };
  }
  const clients = parseStringList(value.clients, "compatibility.clients");
  if (!clients.ok) {
    return clients;
  }
  const rawFeatures = parseStringList(value.features, "compatibility.features");
  if (!rawFeatures.ok) {
    return rawFeatures;
  }
  let validatedFeatures: readonly CompatibilityFeature[] | undefined;
  if (rawFeatures.value !== undefined) {
    const normalized: CompatibilityFeature[] = [];
    for (const rawFeature of rawFeatures.value) {
      const trimmed = rawFeature.trim();
      if (!isCompatibilityFeature(trimmed)) {
        return {
          error: `Unknown compatibility.features entry "${rawFeature}". Valid features: ${COMPATIBILITY_FEATURES.join(", ")}.`,
          ok: false,
        };
      }
      normalized.push(trimmed);
    }
    validatedFeatures = normalized;
  }
  return {
    ok: true,
    value: {
      ...(clients.value === undefined ? {} : { clients: clients.value }),
      ...(validatedFeatures === undefined
        ? {}
        : { features: validatedFeatures }),
    },
  };
};

const parseCheckOptions = (
  context: ToolContext,
  args: Record<string, unknown>
):
  | { ok: true; options: CheckEmailOptions }
  | { ok: false; result: McpToolResult } => {
  const socialIconsUrl = parseOptionalString(args, "socialIconsUrl");
  if (!socialIconsUrl.ok) {
    return { ok: false, result: errorResult(socialIconsUrl.error) };
  }
  const subject = parseOptionalString(args, "subject");
  if (!subject.ok) {
    return { ok: false, result: errorResult(subject.error) };
  }
  const dynamic = parseDynamicRenderArgs(args);
  if (!dynamic.ok) {
    return { ok: false, result: errorResult(dynamic.error) };
  }
  if (
    args.requireMergeTagFallbacks !== undefined &&
    typeof args.requireMergeTagFallbacks !== "boolean"
  ) {
    return {
      ok: false,
      result: errorResult('"requireMergeTagFallbacks" must be a boolean.'),
    };
  }
  const mergeTags = parseMergeTags(args.mergeTags);
  if (!mergeTags.ok) {
    return { ok: false, result: errorResult(mergeTags.error) };
  }
  const brand = parseBrand(args.brand);
  if (!brand.ok) {
    return { ok: false, result: errorResult(brand.error) };
  }
  const compatibility = parseCompatibility(args.compatibility);
  if (!compatibility.ok) {
    return { ok: false, result: errorResult(compatibility.error) };
  }
  return {
    ok: true,
    options: {
      ...(brand.value === undefined ? {} : { brand: brand.value }),
      ...(compatibility.value === undefined
        ? {}
        : { compatibility: compatibility.value }),
      ...(context.customBlocks === undefined
        ? {}
        : { customBlocks: context.customBlocks }),
      ...(dynamic.locale === undefined ? {} : { locale: dynamic.locale }),
      ...(mergeTags.value === undefined ? {} : { mergeTags: mergeTags.value }),
      ...(dynamic.mergeTagSyntax === undefined
        ? {}
        : { mergeTagSyntax: dynamic.mergeTagSyntax }),
      ...(dynamic.persona === undefined ? {} : { persona: dynamic.persona }),
      ...(args.requireMergeTagFallbacks === true
        ? { requireMergeTagFallbacks: true }
        : {}),
      ...(socialIconsUrl.value === undefined
        ? {}
        : { socialIconsUrl: socialIconsUrl.value }),
      ...(subject.value === undefined ? {} : { subject: subject.value }),
    },
  };
};

const handleCheckEmail = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  const parsed = parseCheckOptions(context, args);
  if (!parsed.ok) {
    return parsed.result;
  }

  const target = await loadTargetDocument(context, args);
  if (!target.ok) {
    return target.result;
  }

  try {
    const problems = await checkEmail(target.document, parsed.options);
    const blocking = problems.filter(
      (problem) => problem.severity !== "advisory"
    );
    const advisories = problems.filter(
      (problem) => problem.severity === "advisory"
    );
    return jsonResult({
      ...(advisories.length > 0 ? { advisoryCount: advisories.length } : {}),
      ok: true,
      passed: blocking.length === 0,
      ...(target.relativePath === undefined
        ? {}
        : { path: target.relativePath }),
      problemCount: blocking.length,
      problems,
    });
  } catch (error) {
    return errorResult(`Failed to check email: ${errorMessage(error)}`);
  }
};

const handleGetPreviewUrl = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  const pathArg = parseOptionalString(args, "path");
  if (!pathArg.ok) {
    return errorResult(pathArg.error);
  }

  let relativePath: string | undefined;
  if (pathArg.value !== undefined) {
    try {
      const resolved = await resolveWorkspaceWritePath(
        context.root,
        pathArg.value
      );
      ({ relativePath } = resolved);
    } catch (error) {
      return errorResult(
        errorMessage(error),
        error instanceof WorkspacePathError ? { code: error.code } : {}
      );
    }
  }

  const configured = (
    context.devUrl ??
    process.env.MAILQUILT_DEV_URL ??
    ""
  ).trim();
  if (configured === "") {
    return jsonResult({
      active: false,
      message:
        "No local mailquilt dev server URL is active. Start one with `mailquilt dev [dir]` (or `npx @mailquilt/cli dev [dir]`) and set MAILQUILT_DEV_URL (for example, http://127.0.0.1:4173).",
      ok: true,
      ...(relativePath === undefined ? {} : { path: relativePath }),
      url: null,
    });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(configured);
  } catch {
    return errorResult(
      `Configured dev URL "${configured}" is not a valid URL.`
    );
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return errorResult(
      `Configured dev URL "${configured}" must use http: or https:.`
    );
  }

  if (relativePath !== undefined) {
    parsedUrl.searchParams.set("file", relativePath);
  }

  return jsonResult({
    active: true,
    ok: true,
    ...(relativePath === undefined ? {} : { path: relativePath }),
    url: parsedUrl.toString(),
  });
};

const IMPORT_FORMATS = new Set<string>([
  "auto",
  "beefree",
  "html",
  "mjml",
  "unlayer",
]);

interface ParsedImportArgs {
  readonly allowHtmlFallback?: boolean;
  readonly content?: unknown;
  readonly defaultLanguage?: string;
  readonly from: "auto" | ImportFormat;
  readonly outPath?: string;
  readonly overwrite: boolean;
  readonly sourcePath?: string;
}

const parseImportEmailArgs = (
  args: Record<string, unknown>
):
  | { ok: true; parsed: ParsedImportArgs }
  | { ok: false; result: McpToolResult } => {
  const sourcePath = parseOptionalString(args, "sourcePath");
  if (!sourcePath.ok) {
    return { ok: false, result: errorResult(sourcePath.error) };
  }
  const hasContent = args.content !== undefined;
  if (sourcePath.value !== undefined && hasContent) {
    return {
      ok: false,
      result: errorResult('Pass either "sourcePath" or "content", not both.'),
    };
  }
  if (sourcePath.value === undefined && !hasContent) {
    return {
      ok: false,
      result: errorResult(
        'Provide either "sourcePath" (workspace file) or "content" (string or JSON object).'
      ),
    };
  }
  const outPath = parseOptionalString(args, "path");
  if (!outPath.ok) {
    return { ok: false, result: errorResult(outPath.error) };
  }
  if (args.overwrite !== undefined && typeof args.overwrite !== "boolean") {
    return { ok: false, result: errorResult('"overwrite" must be a boolean.') };
  }
  if (
    args.allowHtmlFallback !== undefined &&
    typeof args.allowHtmlFallback !== "boolean"
  ) {
    return {
      ok: false,
      result: errorResult('"allowHtmlFallback" must be a boolean.'),
    };
  }
  const defaultLanguage = parseOptionalString(args, "defaultLanguage");
  if (!defaultLanguage.ok) {
    return { ok: false, result: errorResult(defaultLanguage.error) };
  }
  const fromRaw = args.from ?? "auto";
  if (typeof fromRaw !== "string" || !IMPORT_FORMATS.has(fromRaw)) {
    return {
      ok: false,
      result: errorResult(
        '"from" must be one of "auto", "html", "mjml", "unlayer", or "beefree".'
      ),
    };
  }
  return {
    ok: true,
    parsed: {
      ...(args.allowHtmlFallback === undefined
        ? {}
        : { allowHtmlFallback: args.allowHtmlFallback }),
      ...(hasContent ? { content: args.content } : {}),
      ...(defaultLanguage.value === undefined
        ? {}
        : { defaultLanguage: defaultLanguage.value }),
      from: fromRaw as "auto" | ImportFormat,
      ...(outPath.value === undefined ? {} : { outPath: outPath.value }),
      overwrite: args.overwrite === true,
      ...(sourcePath.value === undefined
        ? {}
        : { sourcePath: sourcePath.value }),
    },
  };
};

const handleImportEmail = async (
  context: ToolContext,
  args: Record<string, unknown>
): Promise<McpToolResult> => {
  const checked = parseImportEmailArgs(args);
  if (!checked.ok) {
    return checked.result;
  }
  const { parsed } = checked;

  let input: unknown = parsed.content;
  if (parsed.sourcePath !== undefined) {
    try {
      const read = await readWorkspaceFile(context.root, parsed.sourcePath);
      input = read.content;
    } catch (error) {
      return errorResult(
        errorMessage(error),
        error instanceof WorkspacePathError ? { code: error.code } : {}
      );
    }
  }

  let imported: ReturnType<typeof importEmail>;
  try {
    imported = importEmail(input, {
      ...(parsed.allowHtmlFallback === undefined
        ? {}
        : { allowHtmlFallback: parsed.allowHtmlFallback }),
      ...(parsed.defaultLanguage === undefined
        ? {}
        : { defaultLanguage: parsed.defaultLanguage }),
      from: parsed.from,
    });
  } catch (error) {
    return errorResult(`Import failed: ${errorMessage(error)}`);
  }

  const summary = summarizeDocument(imported.document);
  if (parsed.outPath !== undefined) {
    try {
      const written = await writeWorkspaceFileAtomic(
        context.root,
        parsed.outPath,
        `${JSON.stringify(imported.document, null, 2)}\n`,
        { overwrite: parsed.overwrite }
      );
      return jsonResult({
        format: imported.format,
        ok: true,
        path: written.relativePath,
        summary,
        warnings: imported.warnings,
      });
    } catch (error) {
      return errorResult(
        errorMessage(error),
        error instanceof WorkspacePathError ? { code: error.code } : {}
      );
    }
  }

  return jsonResult({
    document: imported.document,
    format: imported.format,
    ok: true,
    summary,
    warnings: imported.warnings,
  });
};

const READ_ONLY_ANNOTATIONS: McpToolAnnotations = {
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
  readOnlyHint: true,
};

const CREATE_ANNOTATIONS: McpToolAnnotations = {
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
  readOnlyHint: false,
};

const MUTATE_ANNOTATIONS: McpToolAnnotations = {
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
  readOnlyHint: false,
};

/** Returns the live MCP tool definitions dynamically reflecting `@mailquilt/core` and any registered `customBlocks`. */
export const getToolDefinitions = (
  customBlocks?: readonly CustomBlockDefinition[]
): readonly McpToolDefinition[] => {
  const blockTypeEnum = [
    ...new Set([
      ...BLOCK_TYPES.map(({ type }) => type),
      ...resolveCustomBlockMap(customBlocks, BUILTIN_CUSTOM_BLOCKS).keys(),
    ]),
  ];
  return [
    {
      annotations: READ_ONLY_ANNOTATIONS,
      description:
        "Return the live catalog of Mailquilt Block types, Row layouts, and JSON Schemas derived directly from @mailquilt/core.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          blockType: {
            description:
              "Optional Block type (or custom Block type) to filter the returned catalog to a single entry.",
            enum: blockTypeEnum,
            type: "string",
          },
        },
        type: "object",
      },
      name: "list_block_types",
    },
    {
      annotations: CREATE_ANNOTATIONS,
      description:
        "Create a new validated Mailquilt email (BlocksDocument), optionally applying initial settings, Email style, and Rows, and either write it inside the workspace root or return the JSON.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          blank: {
            description:
              "When true and rows is omitted, create an email with zero Rows instead of the default single-Text Row.",
            type: "boolean",
          },
          overwrite: {
            description:
              "Allow overwriting an existing file at path (default false).",
            type: "boolean",
          },
          path: {
            description:
              "Optional path inside the workspace root where the JSON email will be written.",
            type: "string",
          },
          rows: {
            description:
              "Optional initial Rows, either as insertRow specs ({ layout, props?, columns? }) or full validated Row objects.",
            items: { type: "object" },
            type: "array",
          },
          settings: {
            description:
              "Optional EmailSettings overrides (width, backgroundColor, fontFamily, preheader, language, style, fonts).",
            type: "object",
          },
          style: {
            description: "Optional EmailStyle overrides.",
            type: "object",
          },
        },
        type: "object",
      },
      name: "create_email",
    },
    {
      annotations: READ_ONLY_ANNOTATIONS,
      description:
        "Read and validate an email JSON file inside the workspace root via loadDocument(), returning both the document and a concise structural summary of Row, Column, and Block IDs.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          path: {
            description:
              "Path to the email JSON file inside the workspace root.",
            type: "string",
          },
        },
        required: ["path"],
        type: "object",
      },
      name: "read_email",
    },
    {
      annotations: MUTATE_ANNOTATIONS,
      description:
        "Atomically apply an array of Mailquilt Commands (insertRow, removeRow, moveRow, setRowLayout, updateRowProps, updateColumnProps, insertBlock, insertBlockInNewRow, removeBlock, moveBlock, moveBlockToNewRow, updateBlockProps, updateEmailSettings, updateEmailStyle, detachSyncedRow, syncRowFromInstance, setTranslation, removeTranslation) to an email file or inline document via createEditor(). Rolls back completely if any Command is refused (including locked Rows or Blocks).",
      inputSchema: {
        additionalProperties: false,
        properties: {
          commands: {
            description: `Ordered list of Mailquilt Commands to apply atomically. Supported Row layouts: ${ROW_LAYOUTS.join(", ")}. Call list_block_types for live Block types and prop schemas.`,
            items: { type: "object" },
            type: "array",
          },
          document: {
            description:
              "Inline BlocksDocument to update in memory (mutually exclusive with path).",
            type: "object",
          },
          path: {
            description:
              "Path to the email JSON file inside the workspace root to update (mutually exclusive with document).",
            type: "string",
          },
        },
        required: ["commands"],
        type: "object",
      },
      name: "apply_commands",
    },
    {
      annotations: READ_ONLY_ANNOTATIONS,
      description:
        "Render a Mailquilt email file or inline document to email-client HTML via renderEmail(), returning HTML, UTF-8 byte size, and Gmail 102 KB clipping status.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          document: {
            description:
              "Inline EmailDocument (BlocksDocument or HtmlDocument) to render (mutually exclusive with path).",
            type: "object",
          },
          locale: {
            description:
              "Optional translation locale code (e.g. ar, fr) resolved from document.translations.",
            type: "string",
          },
          mergeTagSyntax: {
            description:
              "Optional ESP syntax preset (handlebars, liquid, jinja, mailchimp) or custom { open, close } delimiters.",
            oneOf: [
              { enum: [...BUILTIN_MERGE_TAG_SYNTAXES], type: "string" },
              {
                additionalProperties: false,
                properties: {
                  close: { type: "string" },
                  open: { type: "string" },
                },
                required: ["open", "close"],
                type: "object",
              },
            ],
          },
          path: {
            description:
              "Path to the email JSON file inside the workspace root (mutually exclusive with document).",
            type: "string",
          },
          persona: {
            description:
              "Optional Test Persona ({ id, name, values }) or plain key/value object to evaluate Conditions, expand Loops, and fill Merge Tags.",
            type: "object",
          },
          socialIconsUrl: {
            description:
              "Optional base URL of a folder hosting Social Block icons instead of jsDelivr.",
            type: "string",
          },
        },
        type: "object",
      },
      name: "render_html",
    },
    {
      annotations: READ_ONLY_ANNOTATIONS,
      description:
        "Render a Mailquilt email file or inline document to plain text via renderText().",
      inputSchema: {
        additionalProperties: false,
        properties: {
          document: {
            description:
              "Inline EmailDocument (BlocksDocument or HtmlDocument) to render (mutually exclusive with path).",
            type: "object",
          },
          locale: {
            description:
              "Optional translation locale code (e.g. ar, fr) resolved from document.translations.",
            type: "string",
          },
          mergeTagSyntax: {
            description:
              "Optional ESP syntax preset (handlebars, liquid, jinja, mailchimp) or custom { open, close } delimiters.",
            oneOf: [
              { enum: [...BUILTIN_MERGE_TAG_SYNTAXES], type: "string" },
              {
                additionalProperties: false,
                properties: {
                  close: { type: "string" },
                  open: { type: "string" },
                },
                required: ["open", "close"],
                type: "object",
              },
            ],
          },
          path: {
            description:
              "Path to the email JSON file inside the workspace root (mutually exclusive with document).",
            type: "string",
          },
          persona: {
            description:
              "Optional Test Persona ({ id, name, values }) or plain key/value object to evaluate Conditions, expand Loops, and fill Merge Tags.",
            type: "object",
          },
        },
        type: "object",
      },
      name: "render_text",
    },
    {
      annotations: READ_ONLY_ANNOTATIONS,
      description:
        "Run Mailquilt's checkEmail() on a file or inline document, returning structured Problems and pass/fail status.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          brand: {
            additionalProperties: false,
            description:
              "Optional Brand Check guardrails (approved colors, fonts, disallowedWords, allowedLinkDomains, maxHtmlKilobytes).",
            properties: {
              allowedLinkDomains: {
                items: { type: "string" },
                type: "array",
              },
              colors: {
                items: {
                  oneOf: [
                    { type: "string" },
                    {
                      additionalProperties: false,
                      properties: {
                        name: { type: "string" },
                        value: { type: "string" },
                      },
                      required: ["value"],
                      type: "object",
                    },
                  ],
                },
                type: "array",
              },
              disallowedWords: {
                items: { type: "string" },
                type: "array",
              },
              fonts: {
                items: { type: "string" },
                type: "array",
              },
              maxHtmlKilobytes: {
                type: "number",
              },
            },
            type: "object",
          },
          compatibility: {
            description:
              "Enable Can I email HTML/CSS compatibility advisories (true, or { clients?: [...], features?: [...] }).",
            oneOf: [
              { type: "boolean" },
              {
                additionalProperties: false,
                properties: {
                  clients: {
                    items: { type: "string" },
                    type: "array",
                  },
                  features: {
                    items: {
                      enum: [...COMPATIBILITY_FEATURES],
                      type: "string",
                    },
                    type: "array",
                  },
                },
                type: "object",
              },
            ],
          },
          document: {
            description:
              "Inline EmailDocument (BlocksDocument or HtmlDocument) to check (mutually exclusive with path).",
            type: "object",
          },
          locale: {
            description:
              "Optional translation locale code (e.g. ar, fr) resolved from document.translations.",
            type: "string",
          },
          mergeTags: {
            description:
              "Optional list of Host app Merge Tags (strings or { name, unsubscribe? } objects) to check unknown tags and unsubscribe link presence.",
            items: {
              oneOf: [
                { type: "string" },
                {
                  additionalProperties: false,
                  properties: {
                    name: { type: "string" },
                    unsubscribe: { type: "boolean" },
                  },
                  required: ["name"],
                  type: "object",
                },
              ],
            },
            type: "array",
          },
          mergeTagSyntax: {
            description:
              "Optional ESP syntax preset (handlebars, liquid, jinja, mailchimp) or custom { open, close } delimiters.",
            oneOf: [
              { enum: [...BUILTIN_MERGE_TAG_SYNTAXES], type: "string" },
              {
                additionalProperties: false,
                properties: {
                  close: { type: "string" },
                  open: { type: "string" },
                },
                required: ["open", "close"],
                type: "object",
              },
            ],
          },
          path: {
            description:
              "Path to the email JSON file inside the workspace root (mutually exclusive with document).",
            type: "string",
          },
          persona: {
            description:
              "Optional Test Persona ({ id, name, values }) or plain key/value object to evaluate before checking.",
            type: "object",
          },
          requireMergeTagFallbacks: {
            description:
              "When true, flag rich-text Merge Tags that omit a fallback value.",
            type: "boolean",
          },
          socialIconsUrl: {
            description:
              "Optional base URL of a folder hosting Social Block icons when measuring rendered HTML.",
            type: "string",
          },
          subject: {
            description:
              "Optional email subject line checked for unknown/malformed Merge Tags and Brand disallowed words.",
            type: "string",
          },
        },
        type: "object",
      },
      name: "check_email",
    },
    {
      annotations: CREATE_ANNOTATIONS,
      description:
        "Import HTML, MJML, Unlayer JSON, or Beefree JSON into a validated Mailquilt Format v7 BlocksDocument, optionally saving it to the workspace.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          allowHtmlFallback: {
            description:
              "When true (default), unrecognized HTML widgets are preserved in sanitized HTML Blocks; when false, downgraded to plain text.",
            type: "boolean",
          },
          content: {
            description:
              "Inline HTML, MJML, or Unlayer/Beefree JSON content (string or object; mutually exclusive with sourcePath).",
            oneOf: [{ type: "string" }, { type: "object" }],
          },
          defaultLanguage: {
            description:
              "Optional BCP 47 language code to apply if the source does not specify one.",
            type: "string",
          },
          from: {
            description:
              'Source format: "auto" (default), "html", "mjml", "unlayer", or "beefree".',
            enum: ["auto", "html", "mjml", "unlayer", "beefree"],
            type: "string",
          },
          overwrite: {
            description:
              "When true and path is set, allow overwriting an existing file.",
            type: "boolean",
          },
          path: {
            description:
              "Optional output path inside the workspace root to save the imported Blocks JSON file.",
            type: "string",
          },
          sourcePath: {
            description:
              "Path to a source HTML, MJML, Unlayer, or Beefree file inside the workspace root (mutually exclusive with content).",
            type: "string",
          },
        },
        type: "object",
      },
      name: "import_email",
    },
    {
      annotations: READ_ONLY_ANNOTATIONS,
      description:
        "Return the active local mailquilt dev preview URL when MAILQUILT_DEV_URL (or a configured dev server URL) is set, or instructions for starting mailquilt dev.",
      inputSchema: {
        additionalProperties: false,
        properties: {
          path: {
            description:
              "Optional email file path inside the workspace root to link directly in the dev editor.",
            type: "string",
          },
        },
        type: "object",
      },
      name: "get_preview_url",
    },
  ];
};

const TOOL_ALLOWED_ARGS: ReadonlyMap<string, ReadonlySet<string>> = new Map(
  getToolDefinitions().map((tool) => [
    tool.name,
    new Set(
      Object.keys(
        (tool.inputSchema.properties as Record<string, unknown> | undefined) ??
          {}
      )
    ),
  ])
);

export const TOOL_NAMES: ReadonlySet<string> = new Set(
  TOOL_ALLOWED_ARGS.keys()
);

/** Executes a named MCP tool with raw arguments. Returns `null` if unknown. */
export const dispatchTool = async (
  context: ToolContext,
  name: string,
  rawArgs: Record<string, unknown>
): Promise<McpToolResult | null> => {
  const allowedArgs = TOOL_ALLOWED_ARGS.get(name);
  if (!allowedArgs) {
    return null;
  }
  const unknownKeys = Object.keys(rawArgs).filter(
    (key) => !allowedArgs.has(key)
  );
  if (unknownKeys.length > 0) {
    const allowedList = [...allowedArgs].toSorted().join(", ");
    return errorResult(
      `Unknown argument(s) for "${name}": ${unknownKeys.join(", ")}. Allowed arguments: ${allowedList || "(none)"}.`
    );
  }
  switch (name) {
    case "list_block_types": {
      return handleListBlockTypes(context, rawArgs);
    }
    case "create_email": {
      return await handleCreateEmail(context, rawArgs);
    }
    case "read_email": {
      return await handleReadEmail(context, rawArgs);
    }
    case "apply_commands": {
      return await handleApplyCommands(context, rawArgs);
    }
    case "render_html": {
      return await handleRenderHtml(context, rawArgs);
    }
    case "render_text": {
      return await handleRenderText(context, rawArgs);
    }
    case "check_email": {
      return await handleCheckEmail(context, rawArgs);
    }
    case "import_email": {
      return await handleImportEmail(context, rawArgs);
    }
    case "get_preview_url": {
      return await handleGetPreviewUrl(context, rawArgs);
    }
    default: {
      return null;
    }
  }
};
