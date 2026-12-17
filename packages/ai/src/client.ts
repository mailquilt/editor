import {
  BUILTIN_CUSTOM_BLOCKS,
  createEditor,
  createEmail,
  isRtlLanguage,
  loadBlocksDocument,
  resolveDocumentLocale,
} from "@mailquilt/core";
import type {
  BlocksDocument,
  Command,
  CustomBlockDefinition,
  EmailStyle,
  TextDirection,
  TranslationVariant,
} from "@mailquilt/core";
import { resolveCustomBlockMap } from "@mailquilt/core/internal";

import { AiAdapterError } from "./adapter.js";
import type {
  AiAdapter,
  AiCompletionResponse,
  AiTaskKind,
  AiUsage,
} from "./adapter.js";
import { computeDiffPlan, computeWordDiff } from "./diff.js";
import type { AiDiffPlan, TextDiffSegment } from "./diff.js";
import {
  containsUnsafeScheme,
  extractDocumentImageUrls,
  extractHtmlImgUrls,
  extractHttpUrlsFromText,
  extractTextMergeTags,
  extractValueMergeTags,
  isAllowedImageUrl,
  isAllowedLinkUrl,
  isMergeTagUrl,
  isRecord,
  locateBlock,
} from "./inspect.js";
import {
  buildExtractEmailStylePrompt,
  buildFixProblemPrompt,
  buildGenerateEmailPrompt,
  buildProposeEditsPrompt,
  buildRewriteTextPrompt,
  buildTranslateEmailPrompt,
} from "./prompts.js";
import type {
  AiCheckProblem,
  AiMergeTagInput,
  AiSelectionTarget,
  BuiltAiPrompt,
  RewriteAction,
} from "./prompts.js";

/** Structured error codes returned by `MailquiltAiClient`. */
export type AiErrorCode =
  | "aborted"
  | "adapter-error"
  | "invalid-json"
  | "validation-failed"
  | "merge-tags-lost"
  | "unsafe-url";

/** Structured failure result returned by every `MailquiltAiClient` method. */
export interface AiFailure {
  readonly ok: false;
  readonly code: AiErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
}

/** Options for `createAiClient`. */
export interface AiClientOptions {
  /** Number of validation retries after the initial attempt (defaults to `1`). */
  readonly maxRetries?: number | undefined;
  /** Optional Custom Block definitions registered for prompts and validation. */
  readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
}

/** Shared optional telemetry returned on every successful `MailquiltAiClient` call. */
export interface AiResponseMeta {
  /** Number of model attempts required (1 = succeeded on first try). */
  readonly attempts: number;
  /** Optional model identifier reported by the adapter on the final attempt. */
  readonly model?: string;
  /** Accumulated token usage across all attempts when reported by the adapter. */
  readonly usage?: AiUsage;
}

/** Input options for `MailquiltAiClient.generateEmail()`. */
export interface GenerateEmailInput {
  /** Natural-language brief describing the email to draft. */
  readonly prompt: string;
  /** Optional brand `EmailStyle` defaults to apply to the generated email. */
  readonly emailStyle?: EmailStyle | undefined;
  /** Optional Merge Tags the model may insert. */
  readonly mergeTags?: readonly AiMergeTagInput[] | undefined;
  /** Explicit allowlist of `http:`/`https:` image URLs the model may reference beyond URLs in `prompt`. */
  readonly allowedImageUrls?: readonly string[] | undefined;
  /** Optional streaming text delta callback (uses `adapter.stream()` when available). */
  readonly onDelta?: ((delta: string) => void) | undefined;
  /** Optional `AbortSignal` to cancel the request. */
  readonly signal?: AbortSignal | undefined;
}

/** Discriminated result returned by `MailquiltAiClient.generateEmail()`. */
export type GenerateEmailResult =
  | ({
      readonly ok: true;
      readonly document: BlocksDocument;
    } & AiResponseMeta)
  | AiFailure;

/** Input options for `MailquiltAiClient.proposeEdits()`. */
export interface ProposeEditsInput {
  /** Current Format `v7` `BlocksDocument` to edit. */
  readonly document: BlocksDocument;
  /** Natural-language edit request. */
  readonly prompt: string;
  /** Optional currently selected Block or Row to focus edits on. */
  readonly selection?: AiSelectionTarget | undefined;
  /** Optional Merge Tags available in the Host app. */
  readonly mergeTags?: readonly AiMergeTagInput[] | undefined;
  /** When `true` (default), rejects edits that drop existing Merge Tags unless the prompt asks to remove them. */
  readonly preserveMergeTags?: boolean | undefined;
  /** Explicit allowlist of `http:`/`https:` image URLs the model may insert. */
  readonly allowedImageUrls?: readonly string[] | undefined;
  /** Optional streaming text delta callback (uses `adapter.stream()` when available). */
  readonly onDelta?: ((delta: string) => void) | undefined;
  /** Optional `AbortSignal` to cancel the request. */
  readonly signal?: AbortSignal | undefined;
}

/** Discriminated result returned by `MailquiltAiClient.proposeEdits()`. */
export type ProposeEditsResult =
  | ({
      readonly ok: true;
      readonly commands: readonly Command[];
      readonly diffPlan: AiDiffPlan;
      readonly summary?: string;
    } & AiResponseMeta)
  | AiFailure;

/** Input options for `MailquiltAiClient.rewriteText()`. */
export interface RewriteTextInput {
  /** Original selected text to rewrite. */
  readonly text: string;
  /** Rewrite transformation preset or `"custom"`. */
  readonly action: RewriteAction;
  /** Custom instruction (used when `action` is `"custom"`). */
  readonly instruction?: string | undefined;
  /** Target language (used when `action` is `"translate"`). */
  readonly targetLanguage?: string | undefined;
  /** Optional Merge Tags available in the Host app. */
  readonly mergeTags?: readonly AiMergeTagInput[] | undefined;
  /** Optional streaming text delta callback (uses `adapter.stream()` when available). */
  readonly onDelta?: ((delta: string) => void) | undefined;
  /** Optional `AbortSignal` to cancel the request. */
  readonly signal?: AbortSignal | undefined;
}

/** Discriminated result returned by `MailquiltAiClient.rewriteText()`. */
export type RewriteTextResult =
  | ({
      readonly ok: true;
      readonly original: string;
      readonly suggested: string;
      readonly wordDiff: readonly TextDiffSegment[];
    } & AiResponseMeta)
  | AiFailure;

/** Input options for `MailquiltAiClient.extractEmailStyle()`. */
export interface ExtractEmailStyleInput {
  /** Brand CSS, HTML snippet, design tokens, or plain-English style notes. */
  readonly source: string;
  /** Optional website or stylesheet URL for context. */
  readonly url?: string | undefined;
  /** Optional streaming text delta callback (uses `adapter.stream()` when available). */
  readonly onDelta?: ((delta: string) => void) | undefined;
  /** Optional `AbortSignal` to cancel the request. */
  readonly signal?: AbortSignal | undefined;
}

/** Discriminated result returned by `MailquiltAiClient.extractEmailStyle()`. */
export type ExtractEmailStyleResult =
  | ({
      readonly ok: true;
      readonly style: EmailStyle;
      readonly command: Extract<Command, { type: "updateEmailStyle" }>;
      readonly settingsCommand?: Extract<
        Command,
        { type: "updateEmailSettings" }
      >;
      readonly summary: string;
    } & AiResponseMeta)
  | AiFailure;

/** Input options for `MailquiltAiClient.fixProblem()`. */
export interface FixProblemInput {
  /** Current Format `v7` `BlocksDocument`. */
  readonly document: BlocksDocument;
  /** Check `Problem` to auto-fix. */
  readonly problem: AiCheckProblem;
  /** Optional Merge Tags available in the Host app. */
  readonly mergeTags?: readonly AiMergeTagInput[] | undefined;
  /** Optional streaming text delta callback (uses `adapter.stream()` when available). */
  readonly onDelta?: ((delta: string) => void) | undefined;
  /** Optional `AbortSignal` to cancel the request. */
  readonly signal?: AbortSignal | undefined;
}

/** Discriminated result returned by `MailquiltAiClient.fixProblem()`. */
export type FixProblemResult =
  | ({
      readonly ok: true;
      readonly summary: string;
      readonly proposedValue: string;
      readonly commands: readonly Command[];
      readonly diffPlan: AiDiffPlan;
    } & AiResponseMeta)
  | AiFailure;

/** Input options for `MailquiltAiClient.translateEmail()`. */
export interface TranslateEmailInput {
  /** Base Format `v7` `BlocksDocument` to translate. */
  readonly document: BlocksDocument;
  /** Target BCP 47 locale key (for example `"es"`, `"fr"`, `"ar"`, `"pt-BR"`). */
  readonly targetLocale: string;
  /** Optional human-readable target language name for the prompt (for example `"Brazilian Portuguese"`). */
  readonly targetLanguage?: string | undefined;
  /** Optional explicit text direction override (otherwise inferred from `targetLocale`). */
  readonly direction?: TextDirection | undefined;
  /** Optional Merge Tags available in the Host app. */
  readonly mergeTags?: readonly AiMergeTagInput[] | undefined;
  /** Optional streaming text delta callback (uses `adapter.stream()` when available). */
  readonly onDelta?: ((delta: string) => void) | undefined;
  /** Optional `AbortSignal` to cancel the request. */
  readonly signal?: AbortSignal | undefined;
}

/** Discriminated result returned by `MailquiltAiClient.translateEmail()`. */
export type TranslateEmailResult =
  | ({
      readonly ok: true;
      readonly locale: string;
      readonly translation: TranslationVariant;
      readonly command: Extract<Command, { type: "setTranslation" }>;
    } & AiResponseMeta)
  | AiFailure;

/** Validated Mailquilt AI client built over a Host app's `AiAdapter`. Every method resolves to `{ ok: true, ... } | AiFailure` instead of throwing on model or validation errors. */
export interface MailquiltAiClient {
  /** Generates a validated Format `v7` `BlocksDocument` from a natural-language prompt, rejecting fabricated image URLs not in the prompt or `allowedImageUrls`. */
  readonly generateEmail: (
    input: GenerateEmailInput
  ) => Promise<GenerateEmailResult>;
  /** Proposes lock-aware `Command[]` edits and a reviewable `AiDiffPlan` while preserving existing Merge Tags unless `preserveMergeTags` is `false`. */
  readonly proposeEdits: (
    input: ProposeEditsInput
  ) => Promise<ProposeEditsResult>;
  /** Rewrites a text selection according to `action` (`shorten`, `expand`, `clearer`, `friendly`, `formal`, `fix-grammar`, `translate`, or `custom`) and returns a word-level diff. */
  readonly rewriteText: (input: RewriteTextInput) => Promise<RewriteTextResult>;
  /** Extracts a validated `EmailStyle` and `updateEmailStyle` Command from brand CSS, HTML, or notes. */
  readonly extractEmailStyle: (
    input: ExtractEmailStyleInput
  ) => Promise<ExtractEmailStyleResult>;
  /** Generates validated `Command[]` and an `AiDiffPlan` to auto-fix a supported Check `Problem`. */
  readonly fixProblem: (input: FixProblemInput) => Promise<FixProblemResult>;
  /** Translates email copy into a Format `v7` locale variant (`document.translations[targetLocale]`), returning a validated `setTranslation` Command with inferred RTL direction. */
  readonly translateEmail: (
    input: TranslateEmailInput
  ) => Promise<TranslateEmailResult>;
}

const FENCED_JSON_BLOCK = /```(?:json)?\s*(?<json>[\s\S]*?)```/giu;
const REMOVAL_INTENT = /\b(?:remove|delete|drop|strip|clear|omit|replace)\b/iu;
const MERGE_TAG_MENTION = /merge\s*tags?|\{\{/iu;
const MAX_FEEDBACK_PREVIEW = 600;

/** Canonical Check Problem categories supported by `fixProblem()` and `buildFixProblemPrompt()`. */
export type NormalizedProblemKind =
  | "missing-alt-text"
  | "vague-link-text"
  | "missing-preheader"
  | "missing-language"
  | "low-contrast";

const PROBLEM_CODE_MAP: Record<string, NormalizedProblemKind> = {
  "empty-preheader": "missing-preheader",
  "image-without-alt": "missing-alt-text",
  "low-button-contrast": "low-contrast",
  "low-contrast": "low-contrast",
  "low-link-contrast": "low-contrast",
  "low-text-contrast": "low-contrast",
  "missing-alt-text": "missing-alt-text",
  "missing-language": "missing-language",
  "missing-preheader": "missing-preheader",
  "no-language": "missing-language",
  "vague-link-text": "vague-link-text",
};

/**
 * Maps a `@mailquilt/renderer` `ProblemCode` (such as `"image-without-alt"` or
 * `"empty-preheader"`) to the normalized category accepted by `buildFixProblemPrompt()`.
 */
export const normalizeProblemCode = (
  code: string
): NormalizedProblemKind | undefined =>
  Object.hasOwn(PROBLEM_CODE_MAP, code) ? PROBLEM_CODE_MAP[code] : undefined;

const fail = (
  code: AiErrorCode,
  message: string,
  retryable: boolean,
  details?: Record<string, unknown>
): AiFailure => ({
  code,
  ...(details === undefined ? {} : { details }),
  message,
  ok: false,
  retryable,
});

const toAdapterFailure = (error: unknown): AiFailure => {
  const message = error instanceof Error ? error.message : String(error);
  const retryable = error instanceof AiAdapterError ? error.retryable : true;
  const details =
    error instanceof AiAdapterError && error.status !== undefined
      ? { status: error.status }
      : undefined;
  return fail("adapter-error", message, retryable, details);
};

const isAbortError = (error: unknown, signal?: AbortSignal): boolean => {
  if (signal?.aborted) {
    return true;
  }
  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }
  return (
    isRecord(error) &&
    typeof error.name === "string" &&
    error.name === "AbortError"
  );
};

const parseFirstBalancedJson = (
  text: string
): { readonly ok: true; readonly value: unknown } | undefined => {
  for (let start = 0; start < text.length; start += 1) {
    const open = text[start];
    if (open !== "{" && open !== "[") {
      continue;
    }
    const stack: string[] = [open === "{" ? "}" : "]"];
    let inString = false;
    let escaped = false;

    for (let cursor = start + 1; cursor < text.length; cursor += 1) {
      const char = text[cursor];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (char === "\\") {
          escaped = true;
        } else if (char === '"') {
          inString = false;
        }
        continue;
      }
      if (char === '"') {
        inString = true;
      } else if (char === "{") {
        stack.push("}");
      } else if (char === "[") {
        stack.push("]");
      } else if (char === "}" || char === "]") {
        if (stack.at(-1) !== char) {
          break;
        }
        stack.pop();
        if (stack.length === 0) {
          const candidate = text.slice(start, cursor + 1);
          try {
            return { ok: true, value: JSON.parse(candidate) };
          } catch {
            // Non-JSON balanced braces (such as `{{tag}}` or prose); keep scanning.
            break;
          }
        }
      }
    }
  }
  return undefined;
};

/**
 * Extracts and parses JSON from raw model output, supporting plain JSON,
 * fenced ```json code blocks, or JSON embedded inside surrounding prose.
 */
export const extractJsonFromText = (
  rawText: string
):
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly message: string } => {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return { message: "Model returned an empty response.", ok: false };
  }

  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    // Try fenced code blocks next.
  }

  for (const match of trimmed.matchAll(FENCED_JSON_BLOCK)) {
    const block = match.groups?.json?.trim();
    if (!block) {
      continue;
    }
    try {
      return { ok: true, value: JSON.parse(block) };
    } catch {
      // Keep scanning other fenced blocks.
    }
  }

  const parsedBalanced = parseFirstBalancedJson(trimmed);
  if (parsedBalanced) {
    return parsedBalanced;
  }

  return {
    message: "Could not parse valid JSON from the model response.",
    ok: false,
  };
};

const extractResponsePayload = (
  response: AiCompletionResponse
):
  | { readonly ok: true; readonly value: unknown; readonly rawText: string }
  | AiFailure => {
  if (response.json !== undefined) {
    return {
      ok: true,
      rawText: response.text || JSON.stringify(response.json),
      value: response.json,
    };
  }
  const parsed = extractJsonFromText(response.text);
  if (!parsed.ok) {
    return fail("invalid-json", parsed.message, true);
  }
  return { ok: true, rawText: response.text, value: parsed.value };
};

/**
 * Normalizes empty `src: ""` / `thumbnail: ""` placeholder values to omitted
 * (`undefined`) so placeholder Image/Video Blocks pass `@mailquilt/core`'s
 * strict URL schemas while any non-empty fabricated URL is still rejected.
 */
const normalizeEmptyImageUrlsInBlockProps = (
  props: Record<string, unknown>,
  blockType: string | undefined,
  mode: "insert" | "update"
): Record<string, unknown> => {
  let changed = false;
  const next = { ...props };

  if ((blockType === undefined || blockType === "image") && next.src === "") {
    if (mode === "insert") {
      delete next.src;
    } else {
      next.src = null;
    }
    changed = true;
  }
  if (
    (blockType === undefined || blockType === "video") &&
    next.thumbnail === ""
  ) {
    if (mode === "insert") {
      delete next.thumbnail;
    } else {
      next.thumbnail = null;
    }
    changed = true;
  }
  return changed ? next : props;
};

const normalizeDocumentPlaceholders = (input: unknown): unknown => {
  if (!isRecord(input) || !Array.isArray(input.rows)) {
    return input;
  }
  const cloned = structuredClone(input);
  for (const row of cloned.rows as unknown[]) {
    if (!isRecord(row) || !Array.isArray(row.columns)) {
      continue;
    }
    for (const column of row.columns as unknown[]) {
      if (!isRecord(column) || !Array.isArray(column.blocks)) {
        continue;
      }
      for (const block of column.blocks as unknown[]) {
        if (
          isRecord(block) &&
          typeof block.type === "string" &&
          isRecord(block.props)
        ) {
          block.props = normalizeEmptyImageUrlsInBlockProps(
            block.props,
            block.type,
            "insert"
          );
        }
      }
    }
  }
  return cloned;
};

const normalizeCommandsPlaceholders = (
  commands: readonly unknown[]
): unknown[] =>
  commands.map((command) => {
    if (!isRecord(command) || typeof command.type !== "string") {
      return command;
    }
    if (
      (command.type === "insertBlock" ||
        command.type === "insertBlockInNewRow") &&
      typeof command.blockType === "string" &&
      isRecord(command.props)
    ) {
      return {
        ...command,
        props: normalizeEmptyImageUrlsInBlockProps(
          command.props,
          command.blockType,
          "insert"
        ),
      };
    }
    if (command.type === "updateBlockProps" && isRecord(command.props)) {
      return {
        ...command,
        props: normalizeEmptyImageUrlsInBlockProps(
          command.props,
          undefined,
          "update"
        ),
      };
    }
    if (command.type === "insertRow" && Array.isArray(command.columns)) {
      return {
        ...command,
        columns: command.columns.map((column) => {
          if (!isRecord(column) || !Array.isArray(column.blocks)) {
            return column;
          }
          return {
            ...column,
            blocks: column.blocks.map((block) => {
              if (
                isRecord(block) &&
                typeof block.type === "string" &&
                isRecord(block.props)
              ) {
                return {
                  ...block,
                  props: normalizeEmptyImageUrlsInBlockProps(
                    block.props,
                    block.type,
                    "insert"
                  ),
                };
              }
              return block;
            }),
          };
        }),
      };
    }
    return command;
  });

const checkUrlSafetyInRichText = (node: unknown): AiFailure | undefined => {
  if (!isRecord(node)) {
    return undefined;
  }
  if (Array.isArray(node.marks)) {
    for (const mark of node.marks) {
      if (
        isRecord(mark) &&
        mark.type === "link" &&
        isRecord(mark.attrs) &&
        typeof mark.attrs.href === "string" &&
        !isAllowedLinkUrl(mark.attrs.href)
      ) {
        return fail(
          "unsafe-url",
          `Unsafe link URL "${mark.attrs.href}". Links must start with http:, https:, mailto:, tel:, or a Merge Tag.`,
          true,
          { url: mark.attrs.href }
        );
      }
    }
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      const failure = checkUrlSafetyInRichText(child);
      if (failure) {
        return failure;
      }
    }
  }
  return undefined;
};

const checkImageUrl = (
  url: string,
  allowedImageUrls: ReadonlySet<string>,
  fieldLabel: string
): AiFailure | undefined => {
  if (url === "") {
    return undefined;
  }
  if (!isAllowedImageUrl(url)) {
    return fail(
      "unsafe-url",
      `Unsafe ${fieldLabel} URL "${url}". Image URLs must start with http:, https:, or a Merge Tag.`,
      true,
      { url }
    );
  }
  if (!isMergeTagUrl(url) && !allowedImageUrls.has(url)) {
    return fail(
      "unsafe-url",
      `Fabricated ${fieldLabel} URL "${url}" is not allowed. Omit src or use "" for new Image Blocks unless the user supplied the URL.`,
      true,
      { url }
    );
  }
  return undefined;
};

const checkCustomListFieldUrls = (
  items: readonly unknown[],
  subFields: readonly { key: string; type: string }[]
): AiFailure | undefined => {
  for (const item of items) {
    if (!isRecord(item)) {
      continue;
    }
    for (const sub of subFields) {
      const value = item[sub.key];
      if (
        sub.type === "url" &&
        typeof value === "string" &&
        value !== "" &&
        !isAllowedLinkUrl(value)
      ) {
        return fail(
          "unsafe-url",
          `Unsafe custom block link URL "${value}". Links must start with http:, https:, mailto:, tel:, or a Merge Tag.`,
          true,
          { url: value }
        );
      }
    }
  }
  return undefined;
};

const checkCustomBlockDataUrls = (
  data: Record<string, unknown>,
  customType: string | undefined,
  allowedImageUrls: ReadonlySet<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>
): AiFailure | undefined => {
  const def = customType ? customBlockMap?.get(customType) : undefined;
  const checkedImageKeys = new Set<string>();
  if (def) {
    for (const field of def.fields) {
      const value = data[field.key];
      if (field.type === "image") {
        checkedImageKeys.add(field.key);
        if (typeof value === "string") {
          const failure = checkImageUrl(
            value,
            allowedImageUrls,
            `custom block ${field.key} image`
          );
          if (failure) {
            return failure;
          }
        }
      } else if (
        field.type === "url" &&
        typeof value === "string" &&
        value !== "" &&
        !isAllowedLinkUrl(value)
      ) {
        return fail(
          "unsafe-url",
          `Unsafe custom block link URL "${value}". Links must start with http:, https:, mailto:, tel:, or a Merge Tag.`,
          true,
          { url: value }
        );
      } else if (field.type === "list" && Array.isArray(value)) {
        const failure = checkCustomListFieldUrls(value, field.itemFields);
        if (failure) {
          return failure;
        }
      }
    }
  }
  if (!checkedImageKeys.has("imageUrl") && typeof data.imageUrl === "string") {
    return checkImageUrl(data.imageUrl, allowedImageUrls, "custom block image");
  }
  return undefined;
};

const checkNestedImageUrls = (
  props: Record<string, unknown>,
  allowedImageUrls: ReadonlySet<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>,
  customTypeHint?: string
): AiFailure | undefined => {
  if (
    isRecord(props.backgroundImage) &&
    typeof props.backgroundImage.url === "string"
  ) {
    const failure = checkImageUrl(
      props.backgroundImage.url,
      allowedImageUrls,
      "background image"
    );
    if (failure) {
      return failure;
    }
  }
  if (isRecord(props.data)) {
    const customType =
      typeof props.customType === "string" ? props.customType : customTypeHint;
    return checkCustomBlockDataUrls(
      props.data,
      customType,
      allowedImageUrls,
      customBlockMap
    );
  }
  return undefined;
};

const checkBlockMediaUrls = (
  props: Record<string, unknown>,
  allowedImageUrls: ReadonlySet<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>,
  customTypeHint?: string
): AiFailure | undefined => {
  const mediaFields: readonly [string, string][] = [
    ["src", "image"],
    ["thumbnail", "thumbnail"],
    ["playThumbnail", "play thumbnail"],
  ];
  for (const [key, label] of mediaFields) {
    const value = props[key];
    if (typeof value === "string") {
      const failure = checkImageUrl(value, allowedImageUrls, label);
      if (failure) {
        return failure;
      }
    }
  }
  if (typeof props.html === "string") {
    for (const imgSrc of extractHtmlImgUrls(props.html)) {
      const failure = checkImageUrl(imgSrc, allowedImageUrls, "HTML image");
      if (failure) {
        return failure;
      }
    }
  }
  return checkNestedImageUrls(
    props,
    allowedImageUrls,
    customBlockMap,
    customTypeHint
  );
};

const checkUrlSafetyInBlockProps = (
  props: Record<string, unknown>,
  allowedImageUrls: ReadonlySet<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>,
  customTypeHint?: string
): AiFailure | undefined => {
  if (typeof props.href === "string" && !isAllowedLinkUrl(props.href)) {
    return fail(
      "unsafe-url",
      `Unsafe link URL "${props.href}". Links must start with http:, https:, mailto:, tel:, or a Merge Tag.`,
      true,
      { url: props.href }
    );
  }
  if (typeof props.url === "string" && !isAllowedLinkUrl(props.url)) {
    return fail(
      "unsafe-url",
      `Unsafe link URL "${props.url}". Links must start with http:, https:, mailto:, tel:, or a Merge Tag.`,
      true,
      { url: props.url }
    );
  }
  const mediaFailure = checkBlockMediaUrls(
    props,
    allowedImageUrls,
    customBlockMap,
    customTypeHint
  );
  if (mediaFailure) {
    return mediaFailure;
  }
  if (Array.isArray(props.links)) {
    for (const item of props.links) {
      if (
        isRecord(item) &&
        typeof item.url === "string" &&
        !isAllowedLinkUrl(item.url)
      ) {
        return fail(
          "unsafe-url",
          `Unsafe link URL "${item.url}". Links must start with http:, https:, mailto:, tel:, or a Merge Tag.`,
          true,
          { url: item.url }
        );
      }
    }
  }
  if (isRecord(props.content)) {
    return checkUrlSafetyInRichText(props.content);
  }
  return undefined;
};

const checkUrlSafetyInDocument = (
  input: unknown,
  allowedImageUrls: ReadonlySet<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>
): AiFailure | undefined => {
  if (!isRecord(input) || !Array.isArray(input.rows)) {
    return undefined;
  }
  for (const row of input.rows) {
    if (!isRecord(row)) {
      continue;
    }
    if (isRecord(row.props)) {
      const rowFailure = checkNestedImageUrls(
        row.props,
        allowedImageUrls,
        customBlockMap
      );
      if (rowFailure) {
        return rowFailure;
      }
    }
    if (!Array.isArray(row.columns)) {
      continue;
    }
    for (const column of row.columns) {
      if (!isRecord(column)) {
        continue;
      }
      if (isRecord(column.props)) {
        const colFailure = checkNestedImageUrls(
          column.props,
          allowedImageUrls,
          customBlockMap
        );
        if (colFailure) {
          return colFailure;
        }
      }
      if (!Array.isArray(column.blocks)) {
        continue;
      }
      for (const block of column.blocks) {
        if (isRecord(block) && isRecord(block.props)) {
          const failure = checkUrlSafetyInBlockProps(
            block.props,
            allowedImageUrls,
            customBlockMap
          );
          if (failure) {
            return failure;
          }
        }
      }
    }
  }
  return undefined;
};

const resolveCommandCustomType = (
  command: Record<string, unknown>,
  document?: BlocksDocument
): string | undefined => {
  if (
    command.type !== "updateBlockProps" ||
    typeof command.blockId !== "string" ||
    !document
  ) {
    return undefined;
  }
  const existing = locateBlock(document, command.blockId)?.block;
  return existing?.type === "custom" ? existing.props.customType : undefined;
};

const checkUrlSafetyInCommands = (
  commands: readonly unknown[],
  allowedImageUrls: ReadonlySet<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>,
  document?: BlocksDocument
): AiFailure | undefined => {
  for (const command of commands) {
    if (!isRecord(command)) {
      continue;
    }
    if (isRecord(command.props)) {
      const failure = checkUrlSafetyInBlockProps(
        command.props,
        allowedImageUrls,
        customBlockMap,
        resolveCommandCustomType(command, document)
      );
      if (failure) {
        return failure;
      }
    }
    if (Array.isArray(command.columns)) {
      for (const column of command.columns) {
        if (!isRecord(column)) {
          continue;
        }
        if (isRecord(column.props)) {
          const colFailure = checkNestedImageUrls(
            column.props,
            allowedImageUrls,
            customBlockMap
          );
          if (colFailure) {
            return colFailure;
          }
        }
        if (!Array.isArray(column.blocks)) {
          continue;
        }
        for (const block of column.blocks) {
          if (isRecord(block) && isRecord(block.props)) {
            const failure = checkUrlSafetyInBlockProps(
              block.props,
              allowedImageUrls,
              customBlockMap
            );
            if (failure) {
              return failure;
            }
          }
        }
      }
    }
  }
  return undefined;
};

const validateDocumentCustomBlocks = (
  document: BlocksDocument,
  customBlockMap: ReadonlyMap<string, CustomBlockDefinition>
): AiFailure | undefined => {
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (block.type !== "custom") {
          continue;
        }
        const definition = customBlockMap.get(block.props.customType);
        if (!definition?.validate) {
          continue;
        }
        const checked = definition.validate(block.props.data);
        if (!checked.ok) {
          return fail(
            "validation-failed",
            `Generated custom block "${block.props.customType}" failed validation: ${checked.reason}`,
            true,
            {
              blockId: block.id,
              customType: block.props.customType,
              reason: checked.reason,
            }
          );
        }
        if (isRecord(checked.value)) {
          block.props.data = { ...checked.value };
        }
      }
    }
  }
  return undefined;
};

const promptRequestsTagRemoval = (
  prompt: string,
  droppedTags: readonly string[]
): boolean => {
  if (!REMOVAL_INTENT.test(prompt)) {
    return false;
  }
  if (MERGE_TAG_MENTION.test(prompt)) {
    return true;
  }
  const lower = prompt.toLowerCase();
  return droppedTags.every((tag) => lower.includes(tag.toLowerCase()));
};

const buildAllowedImageUrlSet = (
  promptText: string,
  document?: BlocksDocument,
  extraAllowed?: readonly string[],
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>
): Set<string> => {
  const allowed = extractHttpUrlsFromText(promptText);
  if (document) {
    for (const url of extractDocumentImageUrls(document, customBlockMap)) {
      allowed.add(url);
    }
  }
  if (extraAllowed) {
    for (const url of extraAllowed) {
      allowed.add(url);
    }
  }
  return allowed;
};

const summarizeExtractedStyle = (
  style: EmailStyle,
  settings?: Record<string, unknown>
): string => {
  const parts: string[] = [];
  if (style.emailBackgroundColor) {
    parts.push(`email background ${style.emailBackgroundColor}`);
  }
  if (typeof settings?.backgroundColor === "string") {
    parts.push(`page background ${settings.backgroundColor}`);
  }
  if (style.textColor) {
    parts.push(`text ${style.textColor}`);
  }
  if (style.linkColor) {
    parts.push(`links ${style.linkColor}`);
  }
  if (style.buttonBackgroundColor) {
    parts.push(`buttons ${style.buttonBackgroundColor}`);
  }
  if (style.buttonBorderRadius !== undefined) {
    parts.push(`button radius ${style.buttonBorderRadius}px`);
  }
  if (style.headingFontFamily) {
    parts.push(`heading font ${style.headingFontFamily}`);
  }
  if (typeof settings?.fontFamily === "string") {
    parts.push(`body font ${settings.fontFamily}`);
  }
  return parts.length > 0
    ? `Extracted Email style: ${parts.join(", ")}.`
    : "Extracted Email style.";
};

const extractRawCommands = (payload: unknown): unknown[] | undefined => {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (isRecord(payload) && Array.isArray(payload.commands)) {
    return payload.commands;
  }
  return undefined;
};

const extractSuggestedText = (payload: unknown): string | undefined => {
  if (!isRecord(payload)) {
    return undefined;
  }
  if (typeof payload.suggested === "string") {
    return payload.suggested;
  }
  if (typeof payload.text === "string") {
    return payload.text;
  }
  return undefined;
};

const withValidationFeedback = (
  baseUserPrompt: string,
  failure: AiFailure,
  previousRawText: string
): string => {
  const snippet =
    previousRawText.length > MAX_FEEDBACK_PREVIEW
      ? `${previousRawText.slice(0, MAX_FEEDBACK_PREVIEW)}…`
      : previousRawText;
  return [
    baseUserPrompt,
    `Previous response failed validation (${failure.code}): ${failure.message}`,
    snippet ? `Previous response excerpt:\n${snippet}` : "",
    "Fix the issue and return strictly valid JSON matching the schema.",
  ]
    .filter(Boolean)
    .join("\n\n");
};

const mergeUsage = (
  accumulated: AiUsage | undefined,
  next: AiUsage | undefined
): AiUsage | undefined => {
  if (!next) {
    return accumulated;
  }
  const inputTokens =
    accumulated?.inputTokens !== undefined || next.inputTokens !== undefined
      ? (accumulated?.inputTokens ?? 0) + (next.inputTokens ?? 0)
      : undefined;
  const outputTokens =
    accumulated?.outputTokens !== undefined || next.outputTokens !== undefined
      ? (accumulated?.outputTokens ?? 0) + (next.outputTokens ?? 0)
      : undefined;
  if (inputTokens === undefined && outputTokens === undefined) {
    return accumulated;
  }
  return {
    ...(inputTokens === undefined ? {} : { inputTokens }),
    ...(outputTokens === undefined ? {} : { outputTokens }),
  };
};

const findMissingPerBlockMergeTags = (
  baseDoc: BlocksDocument,
  resolvedDoc: BlocksDocument
): string[] => {
  const missing = new Set<string>();
  const checkField = (baseVal: unknown, translatedVal: unknown) => {
    const translatedSet = new Set(extractValueMergeTags(translatedVal));
    for (const tag of extractValueMergeTags(baseVal)) {
      if (!translatedSet.has(tag)) {
        missing.add(tag);
      }
    }
  };
  checkField(baseDoc.settings.preheader, resolvedDoc.settings.preheader);
  checkField(baseDoc.settings.plainText, resolvedDoc.settings.plainText);
  const resolvedBlocks = new Map<string, unknown>();
  for (const row of resolvedDoc.rows) {
    for (const col of row.columns) {
      for (const block of col.blocks) {
        resolvedBlocks.set(block.id, block.props);
      }
    }
  }
  for (const row of baseDoc.rows) {
    for (const col of row.columns) {
      for (const block of col.blocks) {
        const translatedProps = resolvedBlocks.get(block.id);
        if (translatedProps !== undefined) {
          checkField(block.props, translatedProps);
        }
      }
    }
  }
  return [...missing].toSorted();
};

/**
 * Creates a validated Mailquilt AI client over a Host app's `AiAdapter`.
 * Automatically validates every model output against `@mailquilt/core`,
 * accumulates `model`/`usage` telemetry across attempts, supports streaming
 * via `onDelta` when `adapter.stream` is implemented, and retries with
 * structured feedback up to `maxRetries` times (default `1`).
 *
 * @param adapter - Host app's `AiAdapter` (for example from `createFetchAiAdapter()`).
 * @param options - Optional retry count (`maxRetries`) and registered `customBlocks`.
 * @returns A validated `MailquiltAiClient`.
 */
export const createAiClient = (
  adapter: AiAdapter,
  options: AiClientOptions = {}
): MailquiltAiClient => {
  const maxRetries = Math.max(0, Math.floor(options.maxRetries ?? 1));
  const { customBlocks } = options;
  const customBlockMap = resolveCustomBlockMap(
    customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );

  const invokeAdapter = async (
    request: Parameters<AiAdapter["complete"]>[0],
    signal: AbortSignal | undefined,
    onDelta: ((delta: string) => void) | undefined
  ): Promise<AiCompletionResponse> => {
    const callOptions = signal === undefined ? undefined : { signal };
    if (onDelta && adapter.stream) {
      let accumulated = "";
      let finalResponse: AiCompletionResponse | undefined;
      for await (const event of adapter.stream(request, callOptions)) {
        if (event.type === "delta") {
          accumulated += event.text;
          onDelta(event.text);
        } else if (event.type === "done") {
          finalResponse = event.response;
        } else if (event.type === "error") {
          throw new Error(event.message);
        }
      }
      return finalResponse ?? { text: accumulated };
    }
    return await adapter.complete(request, callOptions);
  };

  const runWithValidation = async <
    Result extends { readonly ok: true } & AiResponseMeta,
  >(
    task: AiTaskKind,
    built: BuiltAiPrompt,
    signal: AbortSignal | undefined,
    validate: (payload: unknown, attempt: number) => Result | AiFailure,
    context?: Record<string, unknown>,
    onDelta?: (delta: string) => void
  ): Promise<Result | AiFailure> => {
    let totalUsage: AiUsage | undefined;
    let lastModel: string | undefined;

    const attemptOnce = async (
      attempt: number,
      userPrompt: string
    ): Promise<Result | AiFailure> => {
      if (signal?.aborted) {
        return fail("aborted", "AI request was aborted.", false);
      }

      let response: AiCompletionResponse;
      try {
        response = await invokeAdapter(
          {
            ...(context === undefined ? {} : { context }),
            jsonSchema: built.jsonSchema,
            schemaName: built.schemaName,
            systemPrompt: built.systemPrompt,
            task,
            userPrompt,
          },
          signal,
          onDelta
        );
      } catch (error) {
        if (isAbortError(error, signal)) {
          return fail("aborted", "AI request was aborted.", false);
        }
        const failure = toAdapterFailure(error);
        if (failure.retryable && attempt <= maxRetries) {
          return await attemptOnce(attempt + 1, userPrompt);
        }
        return failure;
      }

      if (response.model !== undefined) {
        lastModel = response.model;
      }
      totalUsage = mergeUsage(totalUsage, response.usage);

      if (signal?.aborted) {
        return fail("aborted", "AI request was aborted.", false);
      }

      const extracted = extractResponsePayload(response);
      const outcome = extracted.ok
        ? validate(extracted.value, attempt)
        : extracted;

      if (outcome.ok) {
        return {
          ...outcome,
          ...(lastModel === undefined ? {} : { model: lastModel }),
          ...(totalUsage === undefined ? {} : { usage: totalUsage }),
        };
      }

      if (!outcome.retryable || attempt > maxRetries) {
        return outcome;
      }

      const nextPrompt = withValidationFeedback(
        built.userPrompt,
        outcome,
        extracted.ok ? extracted.rawText : response.text
      );
      return await attemptOnce(attempt + 1, nextPrompt);
    };

    return await attemptOnce(1, built.userPrompt);
  };

  return {
    extractEmailStyle: async ({ onDelta, signal, source, url }) => {
      const built = buildExtractEmailStylePrompt({ source, url });
      return await runWithValidation<
        Extract<ExtractEmailStyleResult, { ok: true }>
      >(
        "extract-email-style",
        built,
        signal,
        (payload, attempts) => {
          if (!isRecord(payload)) {
            return fail(
              "validation-failed",
              "Expected a JSON object containing `style` and `summary`.",
              true
            );
          }

          const rawStyle = isRecord(payload.style) ? payload.style : undefined;
          if (!rawStyle || Object.keys(rawStyle).length === 0) {
            return fail(
              "validation-failed",
              "Extracted Email style must include at least one valid style property.",
              true
            );
          }

          const dryRun = createEditor({ document: createEmail() });
          const styleCommand: Extract<Command, { type: "updateEmailStyle" }> = {
            style: rawStyle,
            type: "updateEmailStyle",
          };
          const styleResult = dryRun.apply(styleCommand);
          if (!styleResult.ok) {
            return fail(
              "validation-failed",
              `Invalid Email style: ${styleResult.reason}`,
              true,
              { code: styleResult.code }
            );
          }

          let settingsCommand:
            | Extract<Command, { type: "updateEmailSettings" }>
            | undefined;
          const rawSettings = isRecord(payload.settings)
            ? payload.settings
            : undefined;
          const filteredSettings: Record<string, unknown> = {};
          if (rawSettings) {
            if ("backgroundColor" in rawSettings) {
              filteredSettings.backgroundColor = rawSettings.backgroundColor;
            }
            if ("fontFamily" in rawSettings) {
              filteredSettings.fontFamily = rawSettings.fontFamily;
            }
          }
          if (Object.keys(filteredSettings).length > 0) {
            const candidate: Extract<Command, { type: "updateEmailSettings" }> =
              {
                settings: filteredSettings,
                type: "updateEmailSettings",
              };
            const settingsResult = dryRun.apply(candidate);
            if (!settingsResult.ok && settingsResult.code !== "unchanged") {
              return fail(
                "validation-failed",
                `Invalid email settings: ${settingsResult.reason}`,
                true,
                { code: settingsResult.code }
              );
            }
            settingsCommand = candidate;
          }

          const validatedStyle = dryRun.getDocument().settings.style ?? {};
          const summary =
            typeof payload.summary === "string" &&
            payload.summary.trim().length > 0
              ? payload.summary.trim()
              : summarizeExtractedStyle(validatedStyle, filteredSettings);

          return {
            attempts,
            command: {
              style: validatedStyle,
              type: "updateEmailStyle",
            },
            ok: true,
            ...(settingsCommand === undefined ? {} : { settingsCommand }),
            style: validatedStyle,
            summary,
          };
        },
        url === undefined ? undefined : { url },
        onDelta
      );
    },

    fixProblem: async ({ document, mergeTags, onDelta, problem, signal }) => {
      const normalizedProblemKind = normalizeProblemCode(problem.code);
      if (!normalizedProblemKind) {
        return fail(
          "validation-failed",
          `Unsupported Check Problem code "${problem.code}". Supported codes: ${Object.keys(PROBLEM_CODE_MAP).join(", ")}.`,
          false,
          { problemCode: problem.code }
        );
      }

      const loadedBefore = loadBlocksDocument(document);
      if (!loadedBefore.ok) {
        return fail(
          "validation-failed",
          `Input document is invalid: ${loadedBefore.reason}`,
          false
        );
      }

      const built = buildFixProblemPrompt({
        customBlocks,
        document: loadedBefore.document,
        mergeTags,
        normalizedProblemKind,
        problem,
      });
      const allowedImageUrls = buildAllowedImageUrlSet(
        problem.message,
        loadedBefore.document,
        undefined,
        customBlockMap
      );

      return await runWithValidation<Extract<FixProblemResult, { ok: true }>>(
        "fix-problem",
        built,
        signal,
        (payload, attempts) => {
          if (!isRecord(payload) || !Array.isArray(payload.commands)) {
            return fail(
              "validation-failed",
              "Expected a JSON object with `summary`, `proposedValue`, and a `commands` array.",
              true
            );
          }
          if (payload.commands.length === 0) {
            return fail(
              "validation-failed",
              "Fix response must include at least one Command.",
              true
            );
          }

          const normalizedCommands = normalizeCommandsPlaceholders(
            payload.commands
          );
          const urlFailure = checkUrlSafetyInCommands(
            normalizedCommands,
            allowedImageUrls,
            customBlockMap,
            loadedBefore.document
          );
          if (urlFailure) {
            return urlFailure;
          }

          const commands = normalizedCommands as Command[];
          const diffResult = computeDiffPlan(
            loadedBefore.document,
            commands,
            customBlocks
          );
          if (!diffResult.ok) {
            return fail("validation-failed", diffResult.message, true, {
              reason: diffResult.reason,
            });
          }

          if (diffResult.plan.droppedMergeTags.length > 0) {
            return fail(
              "merge-tags-lost",
              `Fix dropped existing Merge Tags: ${diffResult.plan.droppedMergeTags.map((tag) => `{{${tag}}}`).join(", ")}.`,
              true,
              { droppedMergeTags: diffResult.plan.droppedMergeTags }
            );
          }

          const summary =
            typeof payload.summary === "string" &&
            payload.summary.trim().length > 0
              ? payload.summary.trim()
              : (diffResult.plan.entries[0]?.summary ??
                `Fix ${normalizedProblemKind}`);
          const proposedValue =
            typeof payload.proposedValue === "string"
              ? payload.proposedValue
              : "";

          return {
            attempts,
            commands,
            diffPlan: diffResult.plan,
            ok: true,
            proposedValue,
            summary,
          };
        },
        { problemCode: problem.code },
        onDelta
      );
    },

    generateEmail: async ({
      allowedImageUrls: extraAllowedUrls,
      emailStyle,
      mergeTags,
      onDelta,
      prompt,
      signal,
    }) => {
      const built = buildGenerateEmailPrompt({
        customBlocks,
        emailStyle,
        mergeTags,
        prompt,
      });
      const allowedImageUrls = buildAllowedImageUrlSet(
        prompt,
        undefined,
        extraAllowedUrls,
        customBlockMap
      );

      return await runWithValidation<
        Extract<GenerateEmailResult, { ok: true }>
      >(
        "generate-email",
        built,
        signal,
        (payload, attempts) => {
          const candidate =
            isRecord(payload) && isRecord(payload.document)
              ? payload.document
              : payload;

          const normalized = normalizeDocumentPlaceholders(candidate);
          const urlFailure = checkUrlSafetyInDocument(
            normalized,
            allowedImageUrls,
            customBlockMap
          );
          if (urlFailure) {
            return urlFailure;
          }

          const loaded = loadBlocksDocument(normalized);
          if (!loaded.ok) {
            return fail(
              "validation-failed",
              `Generated email failed validation: ${loaded.reason}`,
              true,
              { reason: loaded.reason }
            );
          }

          const customFailure = validateDocumentCustomBlocks(
            loaded.document,
            customBlockMap
          );
          if (customFailure) {
            return customFailure;
          }

          return {
            attempts,
            document: loaded.document,
            ok: true,
          };
        },
        undefined,
        onDelta
      );
    },

    proposeEdits: async ({
      allowedImageUrls: extraAllowedUrls,
      document,
      mergeTags,
      onDelta,
      preserveMergeTags = true,
      prompt,
      selection,
      signal,
    }) => {
      const loadedBefore = loadBlocksDocument(document);
      if (!loadedBefore.ok) {
        return fail(
          "validation-failed",
          `Input document is invalid: ${loadedBefore.reason}`,
          false
        );
      }

      const built = buildProposeEditsPrompt({
        customBlocks,
        document: loadedBefore.document,
        mergeTags,
        preserveMergeTags,
        prompt,
        selection,
      });
      const allowedImageUrls = buildAllowedImageUrlSet(
        prompt,
        loadedBefore.document,
        extraAllowedUrls,
        customBlockMap
      );

      return await runWithValidation<Extract<ProposeEditsResult, { ok: true }>>(
        "propose-edits",
        built,
        signal,
        (payload, attempts) => {
          const rawCommands = extractRawCommands(payload);

          if (!rawCommands) {
            return fail(
              "validation-failed",
              'Expected a JSON array of Commands or `{ "commands": Command[] }`.',
              true
            );
          }

          const normalizedCommands = normalizeCommandsPlaceholders(rawCommands);
          const urlFailure = checkUrlSafetyInCommands(
            normalizedCommands,
            allowedImageUrls,
            customBlockMap,
            loadedBefore.document
          );
          if (urlFailure) {
            return urlFailure;
          }

          const commands = normalizedCommands as Command[];
          const diffResult = computeDiffPlan(
            loadedBefore.document,
            commands,
            customBlocks
          );
          if (!diffResult.ok) {
            return fail("validation-failed", diffResult.message, true, {
              reason: diffResult.reason,
            });
          }

          if (
            preserveMergeTags &&
            diffResult.plan.droppedMergeTags.length > 0 &&
            !promptRequestsTagRemoval(prompt, diffResult.plan.droppedMergeTags)
          ) {
            return fail(
              "merge-tags-lost",
              `Proposed edits dropped Merge Tags: ${diffResult.plan.droppedMergeTags.map((tag) => `{{${tag}}}`).join(", ")}. Keep all existing Merge Tags intact.`,
              true,
              { droppedMergeTags: diffResult.plan.droppedMergeTags }
            );
          }

          const summary =
            isRecord(payload) &&
            typeof payload.summary === "string" &&
            payload.summary.trim().length > 0
              ? payload.summary.trim()
              : undefined;

          return {
            attempts,
            commands,
            diffPlan: diffResult.plan,
            ok: true,
            ...(summary === undefined ? {} : { summary }),
          };
        },
        selection === undefined ? undefined : { selection },
        onDelta
      );
    },

    rewriteText: async ({
      action,
      instruction,
      mergeTags,
      onDelta,
      signal,
      targetLanguage,
      text,
    }) => {
      const built = buildRewriteTextPrompt({
        action,
        instruction,
        mergeTags,
        targetLanguage,
        text,
      });
      const requiredMergeTags = extractTextMergeTags(text);

      return await runWithValidation<Extract<RewriteTextResult, { ok: true }>>(
        "rewrite-text",
        built,
        signal,
        (payload, attempts) => {
          const suggested = extractSuggestedText(payload);

          if (suggested === undefined || suggested.trim().length === 0) {
            return fail(
              "validation-failed",
              'Expected JSON with a non-empty string `"suggested"`.',
              true
            );
          }

          if (containsUnsafeScheme(suggested)) {
            return fail(
              "unsafe-url",
              "Rewritten text contains a disallowed URL scheme (javascript:, vbscript:, or data:text/html).",
              true
            );
          }

          const suggestedTags = new Set(extractTextMergeTags(suggested));
          const missing = requiredMergeTags.filter(
            (tag) => !suggestedTags.has(tag)
          );
          if (missing.length > 0) {
            return fail(
              "merge-tags-lost",
              `Rewritten text dropped Merge Tags: ${missing.map((tag) => `{{${tag}}}`).join(", ")}. Keep every Merge Tag verbatim.`,
              true,
              { droppedMergeTags: missing }
            );
          }

          return {
            attempts,
            ok: true,
            original: text,
            suggested,
            wordDiff: computeWordDiff(text, suggested),
          };
        },
        { action },
        onDelta
      );
    },

    translateEmail: async ({
      direction,
      document,
      mergeTags,
      onDelta,
      signal,
      targetLanguage,
      targetLocale,
    }) => {
      const locale = targetLocale.trim();
      if (locale === "") {
        return fail(
          "validation-failed",
          "targetLocale must be a non-empty locale code.",
          false
        );
      }

      const loadedBefore = loadBlocksDocument(document);
      if (!loadedBefore.ok) {
        return fail(
          "validation-failed",
          `Input document is invalid: ${loadedBefore.reason}`,
          false
        );
      }

      const effectiveDirection: TextDirection =
        direction ?? (isRtlLanguage(locale) ? "rtl" : "ltr");
      const built = buildTranslateEmailPrompt({
        customBlocks,
        direction: effectiveDirection,
        document: loadedBefore.document,
        mergeTags,
        ...(targetLanguage === undefined ? {} : { targetLanguage }),
        targetLocale: locale,
      });

      return await runWithValidation<
        Extract<TranslateEmailResult, { ok: true }>
      >(
        "translate-email",
        built,
        signal,
        (payload, attempts) => {
          if (!isRecord(payload)) {
            return fail(
              "validation-failed",
              "Expected a DocumentTranslation JSON object.",
              true
            );
          }

          const candidate: Record<string, unknown> = {
            ...payload,
            ...(payload.direction === undefined
              ? { direction: effectiveDirection }
              : {}),
          };

          if (isRecord(candidate.blocks)) {
            for (const entry of Object.values(candidate.blocks)) {
              if (!isRecord(entry)) {
                continue;
              }
              const urlFailure = checkUrlSafetyInBlockProps(entry, new Set());
              if (urlFailure) {
                return urlFailure;
              }
            }
          }

          const dryRun = createEditor({
            ...(customBlocks === undefined ? {} : { customBlocks }),
            document: loadedBefore.document,
          });
          const command: Extract<Command, { type: "setTranslation" }> = {
            locale,
            type: "setTranslation",
            variant: candidate as TranslationVariant,
          };
          const applied = dryRun.apply(command);
          if (!applied.ok) {
            return fail(
              "validation-failed",
              `Invalid translation payload: ${applied.reason}`,
              true,
              { code: applied.code }
            );
          }

          const validated = dryRun.getDocument().translations?.[locale];
          if (!validated) {
            return fail(
              "validation-failed",
              "Translation was not stored on the document.",
              true
            );
          }

          const resolvedDoc = resolveDocumentLocale(
            dryRun.getDocument(),
            locale
          );
          const missing = findMissingPerBlockMergeTags(
            loadedBefore.document,
            resolvedDoc
          );
          if (missing.length > 0) {
            return fail(
              "merge-tags-lost",
              `Translation dropped Merge Tags: ${missing.map((tag) => `{{${tag}}}`).join(", ")}. Keep every Merge Tag verbatim.`,
              true,
              { droppedMergeTags: missing }
            );
          }

          return {
            attempts,
            command: {
              locale,
              type: "setTranslation",
              variant: validated,
            },
            locale,
            ok: true,
            translation: validated,
          };
        },
        { targetLocale: locale },
        onDelta
      );
    },
  };
};
