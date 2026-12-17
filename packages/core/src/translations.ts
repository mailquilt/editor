import * as v from "valibot";

import type { Command } from "./command-schema.js";
import type { Block, BlocksDocument } from "./document.js";
import { findBlock } from "./operations.js";
import {
  headingTextSchema,
  linkHrefSchema,
  richTextSchema,
} from "./rich-text.js";
import type { RichTextDocument, RichTextHeadingDocument } from "./rich-text.js";
import type { TableCell } from "./table-block.js";
import { tableRowsSchema } from "./table-block.js";
import { plainObject, safeObjectKeys } from "./value-schemas.js";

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
> = v.pipe(
  v.unknown(),
  plainObject,
  v.strictObject({
    alt: v.optional(v.string()),
    content: v.optional(v.union([richTextSchema, headingTextSchema])),
    href: v.optional(linkHrefSchema),
    label: v.optional(v.string()),
    rows: v.optional(tableRowsSchema),
  })
);

export const translationVariantSchema: v.GenericSchema<
  unknown,
  TranslationVariant
> = v.pipe(
  v.unknown(),
  plainObject,
  v.strictObject({
    blocks: v.optional(
      v.pipe(
        v.unknown(),
        plainObject,
        safeObjectKeys,
        v.record(
          v.pipe(v.string(), v.nonEmpty()),
          blockTranslationOverrideSchema
        )
      )
    ),
    direction: v.optional(textDirectionSchema),
    plainText: v.optional(v.string()),
    preheader: v.optional(v.string()),
  })
);

export const translationsMapSchema: v.GenericSchema<
  unknown,
  Record<string, TranslationVariant>
> = v.pipe(
  v.unknown(),
  plainObject,
  safeObjectKeys,
  v.record(localeKeySchema, translationVariantSchema)
);

/**
 * Overlays `override` onto `block.props` without silently discarding invalid
 * fields, so `planSetTranslation` can validate the merged props against the
 * Block's own schema.
 */
export const overlayBlockTranslationProps = (
  block: Block,
  override: BlockTranslationOverride
): Record<string, unknown> => {
  switch (block.type) {
    case "text":
    case "heading": {
      return override.content === undefined
        ? { ...block.props }
        : { ...block.props, content: override.content };
    }
    case "button": {
      return {
        ...block.props,
        ...(override.label === undefined ? {} : { label: override.label }),
        ...(override.href === undefined ? {} : { href: override.href }),
      };
    }
    case "image": {
      return {
        ...block.props,
        ...(override.alt === undefined ? {} : { alt: override.alt }),
        ...(override.href === undefined ? {} : { href: override.href }),
      };
    }
    case "video": {
      return {
        ...block.props,
        ...(override.label === undefined ? {} : { label: override.label }),
        ...(override.alt === undefined ? {} : { alt: override.alt }),
      };
    }
    case "table": {
      return override.rows === undefined
        ? { ...block.props }
        : { ...block.props, rows: override.rows };
    }
    default: {
      return { ...block.props };
    }
  }
};

const nonBlankOrUndefined = (value: string | undefined): string | undefined =>
  value !== undefined && value.trim().length > 0 ? value : undefined;

const applyImageTranslation = (
  block: Extract<Block, { type: "image" }>,
  override: BlockTranslationOverride
): Block => {
  if (block.props.decorative) {
    return block;
  }
  const hasBaseLink = block.props.href !== undefined;
  const safeAlt =
    override.alt !== undefined &&
    (!hasBaseLink || override.alt.trim().length > 0)
      ? override.alt
      : undefined;
  const effectiveAlt = safeAlt ?? block.props.alt;
  const canLink = Boolean(effectiveAlt && effectiveAlt.trim().length > 0);
  return {
    ...block,
    props: {
      ...block.props,
      ...(safeAlt === undefined ? {} : { alt: safeAlt }),
      ...(override.href !== undefined && canLink
        ? { href: override.href }
        : {}),
    },
  };
};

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
      const nextLabel = nonBlankOrUndefined(override.label);
      return {
        ...block,
        props: {
          ...block.props,
          ...(nextLabel === undefined ? {} : { label: nextLabel }),
          ...(override.href === undefined ? {} : { href: override.href }),
        },
      };
    }
    case "image": {
      return applyImageTranslation(block, override);
    }
    case "video": {
      const nextLabel = nonBlankOrUndefined(override.label);
      return {
        ...block,
        props: {
          ...block.props,
          ...(nextLabel === undefined ? {} : { label: nextLabel }),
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
  let resolvedDirection = variant.direction;
  if (resolvedDirection === undefined) {
    if (isRtlLanguage(locale)) {
      resolvedDirection = "rtl";
    } else if (document.settings.direction === "rtl") {
      resolvedDirection = "ltr";
    } else {
      resolvedDirection = document.settings.direction;
    }
  }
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

const TRANSLATABLE_SETTINGS_KEYS = new Set([
  "direction",
  "plainText",
  "preheader",
]);

const TRANSLATABLE_KEYS_BY_BLOCK_TYPE: Partial<
  Record<Block["type"], ReadonlySet<string>>
> = {
  button: new Set(["href", "label"]),
  heading: new Set(["content"]),
  image: new Set(["alt", "href"]),
  table: new Set(["rows"]),
  text: new Set(["content"]),
  video: new Set(["alt", "label"]),
};

const splitSettingsForLocale = (
  existing: TranslationVariant,
  locale: string,
  settings: Record<string, unknown>
): readonly Command[] => {
  const translatedEntries: [string, unknown][] = [];
  const baseEntries: [string, unknown][] = [];
  for (const [key, value] of Object.entries(settings)) {
    if (value === undefined) {
      continue;
    }
    if (TRANSLATABLE_SETTINGS_KEYS.has(key)) {
      translatedEntries.push([key, value]);
    } else {
      baseEntries.push([key, value]);
    }
  }
  if (translatedEntries.length === 0) {
    return [{ settings, type: "updateEmailSettings" }];
  }
  const nextEntries = new Map<string, unknown>(Object.entries(existing));
  for (const [key, value] of translatedEntries) {
    if (value === null) {
      nextEntries.delete(key);
    } else {
      nextEntries.set(key, value);
    }
  }
  const translationCommand: Command = {
    locale,
    type: "setTranslation",
    variant: Object.fromEntries(nextEntries) as TranslationVariant,
  };
  if (baseEntries.length === 0) {
    return [translationCommand];
  }
  return [
    {
      settings: Object.fromEntries(baseEntries),
      type: "updateEmailSettings",
    },
    translationCommand,
  ];
};

const splitDecorativeImageForLocale = (
  existing: TranslationVariant,
  locale: string,
  blockId: string,
  props: Record<string, unknown>
): readonly Command[] => {
  const baseCommand: Command = {
    blockId,
    props,
    type: "updateBlockProps",
  } as Command;
  const currentBlockOverride =
    existing.blocks && Object.hasOwn(existing.blocks, blockId)
      ? existing.blocks[blockId]
      : undefined;
  if (
    !currentBlockOverride ||
    (currentBlockOverride.alt === undefined &&
      currentBlockOverride.href === undefined)
  ) {
    return [baseCommand];
  }
  const nextOverrideEntries = Object.entries(currentBlockOverride).filter(
    ([key]) => key !== "alt" && key !== "href"
  );
  const nextBlocksMap = new Map<string, BlockTranslationOverride>(
    Object.entries(existing.blocks ?? {})
  );
  if (nextOverrideEntries.length === 0) {
    nextBlocksMap.delete(blockId);
  } else {
    nextBlocksMap.set(
      blockId,
      Object.fromEntries(nextOverrideEntries) as BlockTranslationOverride
    );
  }
  return [
    baseCommand,
    {
      locale,
      type: "setTranslation",
      variant: {
        ...existing,
        blocks: Object.fromEntries(nextBlocksMap),
      },
    },
  ];
};

const splitBlockForLocale = (
  document: BlocksDocument,
  existing: TranslationVariant,
  locale: string,
  blockId: string,
  props: Record<string, unknown>
): readonly Command[] => {
  const block = findBlock(document, blockId);
  if (!block) {
    return [{ blockId, props, type: "updateBlockProps" } as Command];
  }
  const allowedKeys = TRANSLATABLE_KEYS_BY_BLOCK_TYPE[block.type];
  if (!allowedKeys) {
    return [{ blockId, props, type: "updateBlockProps" } as Command];
  }
  if (block.type === "image" && props.decorative === true) {
    return splitDecorativeImageForLocale(existing, locale, blockId, props);
  }
  const translatedEntries: [string, unknown][] = [];
  const baseEntries: [string, unknown][] = [];
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) {
      continue;
    }
    if (allowedKeys.has(key)) {
      translatedEntries.push([key, value]);
    } else {
      baseEntries.push([key, value]);
    }
  }
  if (translatedEntries.length === 0) {
    return [{ blockId, props, type: "updateBlockProps" } as Command];
  }
  const currentBlockOverride =
    existing.blocks && Object.hasOwn(existing.blocks, blockId)
      ? existing.blocks[blockId]
      : undefined;
  const nextMap = new Map<string, unknown>(
    Object.entries(currentBlockOverride ?? {})
  );
  for (const [key, value] of translatedEntries) {
    if (value === null) {
      nextMap.delete(key);
    } else {
      nextMap.set(key, value);
    }
  }
  const nextBlocksMap = new Map<string, BlockTranslationOverride>(
    Object.entries(existing.blocks ?? {})
  );
  if (nextMap.size === 0) {
    nextBlocksMap.delete(blockId);
  } else {
    nextBlocksMap.set(
      blockId,
      Object.fromEntries(nextMap) as BlockTranslationOverride
    );
  }
  const translationCommand: Command = {
    locale,
    type: "setTranslation",
    variant: {
      ...existing,
      blocks: Object.fromEntries(nextBlocksMap),
    },
  };
  if (baseEntries.length === 0) {
    return [translationCommand];
  }
  return [
    {
      blockId,
      props: Object.fromEntries(baseEntries),
      type: "updateBlockProps",
    } as Command,
    translationCommand,
  ];
};

/**
 * Rewrites a batch of `Command`s for a non-default translation `locale`,
 * splitting mixed copy+style edits so shared styles apply to the base document
 * while translated copy writes to `document.translations[locale]`, and
 * accumulating sequential `setTranslation` edits across the batch.
 */
export const rewriteCommandsForLocale = (
  document: BlocksDocument,
  locale: string | undefined,
  commands: readonly Command[]
): readonly Command[] => {
  if (!locale) {
    return commands;
  }
  const workingTranslations = new Map<string, TranslationVariant>(
    Object.entries(document.translations ?? {})
  );
  const currentVariant = (): TranslationVariant =>
    workingTranslations.get(locale) ?? {
      blocks: {},
      direction: isRtlLanguage(locale) ? "rtl" : "ltr",
    };
  const result: Command[] = [];
  for (const command of commands) {
    let expanded: readonly Command[];
    if (command.type === "updateEmailSettings") {
      expanded = splitSettingsForLocale(
        currentVariant(),
        locale,
        command.settings
      );
    } else if (command.type === "updateBlockProps") {
      expanded = splitBlockForLocale(
        document,
        currentVariant(),
        locale,
        command.blockId,
        command.props
      );
    } else {
      expanded = [command];
    }
    for (const step of expanded) {
      if (step.type === "setTranslation") {
        workingTranslations.set(step.locale, step.variant);
      } else if (step.type === "removeTranslation") {
        workingTranslations.delete(step.locale);
      }
      result.push(step);
    }
  }
  return result;
};
