import * as v from "valibot";

import type { Command } from "./command-schema.js";
import type { Block, BlocksDocument } from "./document.js";
import {
  headingTextSchema,
  linkHrefSchema,
  richTextSchema,
} from "./rich-text.js";
import type { RichTextDocument, RichTextHeadingDocument } from "./rich-text.js";
import type { TableCell } from "./table-block.js";
import { tableRowsSchema } from "./table-block.js";

/** Reading direction of an email or translation variant. */
export const TEXT_DIRECTIONS = ["ltr", "rtl"] as const;

export type TextDirection = (typeof TEXT_DIRECTIONS)[number];

export const textDirectionSchema = v.picklist(TEXT_DIRECTIONS);

/** Primary BCP 47 language subtags whose default script is right-to-left. */
const RTL_LANGUAGES = new Set([
  "ar",
  "arc",
  "dv",
  "fa",
  "ha",
  "he",
  "iw",
  "khw",
  "ks",
  "ku",
  "ps",
  "sd",
  "ug",
  "ur",
  "yi",
]);

/** Whether a BCP 47 language tag (such as `ar`, `ar-SA`, or `he-IL`) is right-to-left. */
export const isRtlLanguage = (language?: string): boolean => {
  if (!language) {
    return false;
  }
  const primary = language.trim().toLowerCase().split("-")[0] ?? "";
  return RTL_LANGUAGES.has(primary);
};

/** Per-Block translated text/copy overrides inside a TranslationVariant. */
export interface BlockTranslationOverride {
  content?: RichTextDocument | RichTextHeadingDocument;
  label?: string;
  alt?: string;
  title?: string;
  href?: string;
  rows?: TableCell[][];
}

/** One language variant of an email sharing the base document's layout and rules. */
export interface TranslationVariant {
  direction?: TextDirection;
  preheader?: string;
  plainText?: string;
  blocks?: Record<string, BlockTranslationOverride>;
}

const LOCALE_KEY_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z\d]{1,8})*$/u;

export const localeKeySchema = v.pipe(
  v.string(),
  v.regex(
    LOCALE_KEY_PATTERN,
    "Must be a BCP 47 language code such as ar, fr, or pt-BR"
  )
);

const blockTranslationOverrideSchema: v.GenericSchema<
  unknown,
  BlockTranslationOverride
> = v.strictObject({
  alt: v.optional(v.string()),
  content: v.optional(v.union([richTextSchema, headingTextSchema])),
  href: v.optional(linkHrefSchema),
  label: v.optional(v.string()),
  rows: v.optional(tableRowsSchema),
  title: v.optional(v.string()),
});

export const translationVariantSchema: v.GenericSchema<
  unknown,
  TranslationVariant
> = v.strictObject({
  blocks: v.optional(
    v.record(v.pipe(v.string(), v.nonEmpty()), blockTranslationOverrideSchema)
  ),
  direction: v.optional(textDirectionSchema),
  plainText: v.optional(v.string()),
  preheader: v.optional(v.string()),
});

export const translationsMapSchema: v.GenericSchema<
  unknown,
  Record<string, TranslationVariant>
> = v.record(localeKeySchema, translationVariantSchema);

const applyBlockTranslation = (
  block: Block,
  override: BlockTranslationOverride
): Block => {
  switch (block.type) {
    case "text": {
      if (!override.content) {
        return block;
      }
      const parsed = v.safeParse(richTextSchema, override.content);
      return parsed.success
        ? { ...block, props: { ...block.props, content: parsed.output } }
        : block;
    }
    case "heading": {
      if (!override.content) {
        return block;
      }
      const parsed = v.safeParse(headingTextSchema, override.content);
      return parsed.success
        ? { ...block, props: { ...block.props, content: parsed.output } }
        : block;
    }
    case "button": {
      return {
        ...block,
        props: {
          ...block.props,
          ...(override.label === undefined ? {} : { label: override.label }),
          ...(override.href === undefined ? {} : { href: override.href }),
        },
      };
    }
    case "image": {
      return {
        ...block,
        props: {
          ...block.props,
          ...(override.alt === undefined ? {} : { alt: override.alt }),
          ...(override.href === undefined ? {} : { href: override.href }),
        },
      };
    }
    case "video": {
      return {
        ...block,
        props: {
          ...block.props,
          ...(override.label === undefined ? {} : { label: override.label }),
          ...(override.alt === undefined ? {} : { alt: override.alt }),
        },
      };
    }
    case "table": {
      return override.rows === undefined
        ? block
        : { ...block, props: { ...block.props, rows: override.rows } };
    }
    default: {
      return block;
    }
  }
};

/**
 * Resolves a document for a specific translation `locale`, overlaying its
 * translated copy and reading direction onto the shared layout. Returns the
 * original document unchanged when `locale` is omitted or not present.
 */
export const resolveDocumentLocale = (
  document: BlocksDocument,
  locale?: string
): BlocksDocument => {
  if (
    !locale ||
    !document.translations ||
    !Object.hasOwn(document.translations, locale)
  ) {
    return document;
  }
  const variant = document.translations[locale];
  if (!variant) {
    return document;
  }
  const resolved = structuredClone(document);
  resolved.settings.language = locale;
  const resolvedDirection =
    variant.direction ??
    (isRtlLanguage(locale) ? "rtl" : document.settings.direction);
  if (resolvedDirection !== undefined) {
    resolved.settings.direction = resolvedDirection;
  }
  if (variant.preheader !== undefined) {
    resolved.settings.preheader = variant.preheader;
  }
  if (variant.plainText !== undefined) {
    resolved.settings.plainText = variant.plainText;
  }
  const blockOverrides = variant.blocks;
  if (blockOverrides) {
    for (const row of resolved.rows) {
      for (const column of row.columns) {
        column.blocks = column.blocks.map((block) => {
          const override = Object.hasOwn(blockOverrides, block.id)
            ? blockOverrides[block.id]
            : undefined;
          return override ? applyBlockTranslation(block, override) : block;
        });
      }
    }
  }
  return resolved;
};

const isTranslatableBlock = (block: Block): boolean => {
  switch (block.type) {
    case "text":
    case "heading":
    case "button":
    case "table": {
      return true;
    }
    case "image": {
      return Boolean(block.props.alt && !block.props.decorative);
    }
    case "video": {
      return Boolean(block.props.label || block.props.alt);
    }
    default: {
      return false;
    }
  }
};

const hasBlockTranslation = (
  block: Block,
  override: BlockTranslationOverride | undefined
): boolean => {
  if (!override) {
    return false;
  }
  switch (block.type) {
    case "text":
    case "heading": {
      return override.content !== undefined;
    }
    case "button": {
      return override.label !== undefined && override.label.trim().length > 0;
    }
    case "image": {
      return override.alt !== undefined && override.alt.trim().length > 0;
    }
    case "video": {
      return Boolean(override.label?.trim() || override.alt?.trim());
    }
    case "table": {
      return override.rows !== undefined && override.rows.length > 0;
    }
    default: {
      return false;
    }
  }
};

export interface TranslationProgress {
  readonly total: number;
  readonly translated: number;
  readonly missingBlockIds: readonly string[];
  readonly missingPreheader: boolean;
}

/** Counts translated vs missing fields for a locale variant against the base email. */
export const countTranslationProgress = (
  document: BlocksDocument,
  locale: string
): TranslationProgress => {
  const variant =
    document.translations && Object.hasOwn(document.translations, locale)
      ? document.translations[locale]
      : undefined;
  const blockOverrides = variant?.blocks;
  const missingBlockIds: string[] = [];
  let total = 0;
  let translated = 0;

  if (document.settings.preheader?.trim()) {
    total += 1;
    if (variant?.preheader?.trim()) {
      translated += 1;
    }
  }
  const missingPreheader = Boolean(
    document.settings.preheader?.trim() && !variant?.preheader?.trim()
  );

  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (!isTranslatableBlock(block)) {
          continue;
        }
        total += 1;
        const override =
          blockOverrides && Object.hasOwn(blockOverrides, block.id)
            ? blockOverrides[block.id]
            : undefined;
        if (hasBlockTranslation(block, override)) {
          translated += 1;
        } else {
          missingBlockIds.push(block.id);
        }
      }
    }
  }

  return { missingBlockIds, missingPreheader, total, translated };
};

const TRANSLATABLE_BLOCK_KEYS = new Set([
  "alt",
  "content",
  "href",
  "label",
  "rows",
]);

const rewriteSettingsForLocale = (
  existing: TranslationVariant,
  locale: string,
  settings: Record<string, unknown>
): Command | undefined => {
  const { direction, plainText, preheader, ...rest } = settings;
  const hasTranslatable =
    direction !== undefined ||
    plainText !== undefined ||
    preheader !== undefined;
  if (!hasTranslatable || Object.keys(rest).length > 0) {
    return undefined;
  }
  const next: TranslationVariant = { ...existing };
  if (typeof direction === "string") {
    next.direction = direction as TextDirection;
  }
  if (typeof plainText === "string") {
    next.plainText = plainText;
  }
  if (typeof preheader === "string") {
    next.preheader = preheader;
  }
  return { locale, type: "setTranslation", variant: next };
};

const rewriteBlockForLocale = (
  existing: TranslationVariant,
  locale: string,
  blockId: string,
  props: Record<string, unknown>
): Command | undefined => {
  const entries = Object.entries(props);
  if (
    entries.length === 0 ||
    !entries.every(([key]) => TRANSLATABLE_BLOCK_KEYS.has(key))
  ) {
    return undefined;
  }
  const currentEntries = Object.entries(existing.blocks?.[blockId] ?? {});
  const nextMap = new Map<string, unknown>(currentEntries);
  for (const [key, value] of entries) {
    if (value === null) {
      nextMap.delete(key);
    } else {
      nextMap.set(key, value);
    }
  }
  const nextBlock = Object.fromEntries(nextMap) as BlockTranslationOverride;
  return {
    locale,
    type: "setTranslation",
    variant: {
      ...existing,
      blocks: {
        ...existing.blocks,
        [blockId]: nextBlock,
      },
    },
  };
};

/**
 * Rewrites a copy/direction edit `Command` into a `setTranslation` `Command`
 * when editing a non-default translation `locale`. Returns `undefined` when
 * the command should run against the base document instead.
 */
export const rewriteCommandForLocale = (
  document: BlocksDocument,
  locale: string | undefined,
  command: Command
): Command | undefined => {
  if (!locale) {
    return undefined;
  }
  const existing: TranslationVariant = document.translations?.[locale] ?? {
    blocks: {},
    direction: isRtlLanguage(locale) ? "rtl" : "ltr",
  };
  if (command.type === "updateEmailSettings") {
    return rewriteSettingsForLocale(existing, locale, command.settings);
  }
  if (command.type === "updateBlockProps") {
    return rewriteBlockForLocale(
      existing,
      locale,
      command.blockId,
      command.props
    );
  }
  return undefined;
};
