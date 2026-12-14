import {
  evaluateCondition,
  evaluateLoopItems,
  formatMergeTag,
  resolveDocumentLocale,
  resolvePathValue,
} from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  ConditionRule,
  DisplayCondition,
  MergeTagSyntax,
  RichTextParagraph,
  Row,
  RowLoop,
  TestPersona,
} from "@mailquilt/core";
import {
  isAllowedImageSrc,
  isAllowedLinkHref,
  MERGE_TAG,
} from "@mailquilt/core/internal";

const MERGE_TAGS_GLOBAL = new RegExp(MERGE_TAG.source, "gu");

/** Summary of how a `TestPersona` affected dynamic Rows and Blocks during rendering. */
export interface PersonaEvaluationSummary {
  /** Number of conditional Rows omitted because their `condition` evaluated to `false`. */
  readonly hiddenRows: number;
  /** Number of conditional Blocks omitted because their `condition` evaluated to `false`. */
  readonly hiddenBlocks: number;
  /** Total number of Row instances expanded from repeating `loop` Rows. */
  readonly expandedLoopItems: number;
}

export interface DynamicWrapperPair {
  readonly close: string;
  readonly open: string;
}

export const DYNAMIC_MARKER_PREFIX = "mq-dyn-";

const escapeLiteral = (value: string) =>
  value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');

const formatOperand = (
  value: string | number | boolean | undefined
): string => {
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return `"${escapeLiteral(String(value ?? ""))}"`;
};

const formatLiquidRule = (rule: ConditionRule): string => {
  switch (rule.operator) {
    case "exists": {
      return rule.field;
    }
    case "notExists": {
      return `${rule.field} == blank`;
    }
    case "equals": {
      return `${rule.field} == ${formatOperand(rule.value)}`;
    }
    case "notEquals": {
      return `${rule.field} != ${formatOperand(rule.value)}`;
    }
    case "contains": {
      return `${rule.field} contains ${formatOperand(rule.value)}`;
    }
    case "notContains": {
      return `not (${rule.field} contains ${formatOperand(rule.value)})`;
    }
    case "gt": {
      return `${rule.field} > ${formatOperand(rule.value)}`;
    }
    case "lt": {
      return `${rule.field} < ${formatOperand(rule.value)}`;
    }
    default: {
      return rule.field;
    }
  }
};

const formatJinjaRule = (rule: ConditionRule): string => {
  switch (rule.operator) {
    case "exists": {
      return rule.field;
    }
    case "notExists": {
      return `not ${rule.field}`;
    }
    case "equals": {
      return `${rule.field} == ${formatOperand(rule.value)}`;
    }
    case "notEquals": {
      return `${rule.field} != ${formatOperand(rule.value)}`;
    }
    case "contains": {
      return `${formatOperand(rule.value)} in ${rule.field}`;
    }
    case "notContains": {
      return `${formatOperand(rule.value)} not in ${rule.field}`;
    }
    case "gt": {
      return `${rule.field} > ${formatOperand(rule.value)}`;
    }
    case "lt": {
      return `${rule.field} < ${formatOperand(rule.value)}`;
    }
    default: {
      return rule.field;
    }
  }
};

const formatHandlebarsRule = (rule: ConditionRule): string => {
  switch (rule.operator) {
    case "exists": {
      return rule.field;
    }
    case "notExists": {
      return `(not ${rule.field})`;
    }
    case "equals": {
      return `(eq ${rule.field} ${formatOperand(rule.value)})`;
    }
    case "notEquals": {
      return `(ne ${rule.field} ${formatOperand(rule.value)})`;
    }
    case "contains": {
      return `(contains ${rule.field} ${formatOperand(rule.value)})`;
    }
    case "notContains": {
      return `(not (contains ${rule.field} ${formatOperand(rule.value)}))`;
    }
    case "gt": {
      return `(gt ${rule.field} ${formatOperand(rule.value)})`;
    }
    case "lt": {
      return `(lt ${rule.field} ${formatOperand(rule.value)})`;
    }
    default: {
      return rule.field;
    }
  }
};

/** Formats opening and closing ESP tags for a structured DisplayCondition. */
export const formatConditionWrapper = (
  condition: DisplayCondition,
  syntax: MergeTagSyntax
): DynamicWrapperPair | undefined => {
  if (typeof syntax !== "string") {
    return undefined;
  }
  const joiner = condition.match === "all" ? " and " : " or ";
  switch (syntax) {
    case "liquid": {
      if (condition.rules.length === 1) {
        const only = condition.rules[0] as ConditionRule;
        if (only.operator === "notContains") {
          return {
            close: "{% endunless %}",
            open: `{% unless ${only.field} contains ${formatOperand(only.value)} %}`,
          };
        }
      }
      const expr = condition.rules.map(formatLiquidRule).join(joiner);
      return { close: "{% endif %}", open: `{% if ${expr} %}` };
    }
    case "jinja": {
      const expr = condition.rules.map(formatJinjaRule).join(joiner);
      return { close: "{% endif %}", open: `{% if ${expr} %}` };
    }
    case "mailchimp": {
      const [first] = condition.rules;
      if (!first) {
        return undefined;
      }
      const field = first.field.toUpperCase();
      if (first.operator === "notExists") {
        return { close: "*|END:IF|*", open: `*|IFNOT:${field}|*` };
      }
      if (first.operator === "equals" && first.value !== undefined) {
        return {
          close: "*|END:IF|*",
          open: `*|IF:${field}=${String(first.value)}|*`,
        };
      }
      return { close: "*|END:IF|*", open: `*|IF:${field}|*` };
    }
    default: {
      if (condition.rules.length === 1) {
        const only = condition.rules[0] as ConditionRule;
        if (only.operator === "notExists") {
          return { close: "{{/unless}}", open: `{{#unless ${only.field}}}` };
        }
        return {
          close: "{{/if}}",
          open: `{{#if ${formatHandlebarsRule(only)}}}`,
        };
      }
      const fn = condition.match === "all" ? "and" : "or";
      const expr = condition.rules.map(formatHandlebarsRule).join(" ");
      return { close: "{{/if}}", open: `{{#if (${fn} ${expr})}}` };
    }
  }
};

/** Formats opening and closing ESP tags for a structured RowLoop. */
export const formatLoopWrapper = (
  loop: RowLoop,
  syntax: MergeTagSyntax
): DynamicWrapperPair | undefined => {
  if (typeof syntax !== "string") {
    return undefined;
  }
  switch (syntax) {
    case "liquid":
    case "jinja": {
      return {
        close: "{% endfor %}",
        open: `{% for ${loop.itemAlias} in ${loop.collection} %}`,
      };
    }
    case "handlebars": {
      return {
        close: "{{/each}}",
        open: `{{#each ${loop.collection} as |${loop.itemAlias}|}}`,
      };
    }
    case "mailchimp": {
      return undefined;
    }
    default: {
      return undefined;
    }
  }
};

/** Rewrites plain `{{name}}` tokens in a string to a non-default ESP syntax. */
export const rewriteMergeTagsInString = (
  text: string,
  syntax: MergeTagSyntax | undefined
): string => {
  if (!syntax || syntax === "handlebars" || !MERGE_TAG.test(text)) {
    return text;
  }
  return text.replaceAll(MERGE_TAGS_GLOBAL, (tag) =>
    formatMergeTag(tag.slice(2, -2).trim(), { syntax })
  );
};

export const substituteString = (
  text: string,
  values: Record<string, unknown>
): string => {
  if (!MERGE_TAG.test(text)) {
    return text;
  }
  return text.replaceAll(MERGE_TAGS_GLOBAL, (tag) => {
    const rawName = tag.slice(2, -2).trim();
    const resolved = resolvePathValue(values, rawName);
    if (resolved === undefined || resolved === null) {
      return tag;
    }
    return typeof resolved === "string" ||
      typeof resolved === "number" ||
      typeof resolved === "boolean"
      ? String(resolved)
      : tag;
  });
};

const escapeHtmlSample = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export type SampleSubstitutionContext = "html" | "image" | "link" | "plain";

/**
 * Replaces `{{name}}` tags whose trimmed name is an own string property of
 * `sampleValues`, escaping HTML in HTML contexts and rejecting disallowed URL
 * schemes (such as `javascript:`) in link/image contexts.
 */
export const substituteSampleString = (
  text: string,
  sampleValues: Readonly<Record<string, string>>,
  context: SampleSubstitutionContext = "plain"
): string => {
  if (!MERGE_TAG.test(text)) {
    return text;
  }
  const replaced = text.replaceAll(MERGE_TAGS_GLOBAL, (tag) => {
    const rawName = tag.slice(2, -2).trim();
    if (!Object.hasOwn(sampleValues, rawName)) {
      return tag;
    }
    const sample = sampleValues[rawName];
    if (typeof sample !== "string") {
      return tag;
    }
    return context === "html" ? escapeHtmlSample(sample) : sample;
  });
  if (context === "link" && !isAllowedLinkHref(replaced)) {
    return text;
  }
  if (context === "image" && !isAllowedImageSrc(replaced)) {
    return text;
  }
  return replaced;
};

interface SubstitutionMode {
  readonly sampleValues?: Readonly<Record<string, string>>;
  readonly stripCondition: boolean;
}

const substituteField = (
  text: string,
  values: Record<string, unknown>,
  mode: SubstitutionMode,
  context: SampleSubstitutionContext = "plain"
): string => {
  if (mode.sampleValues !== undefined) {
    return substituteSampleString(text, mode.sampleValues, context);
  }
  const replaced = substituteString(text, values);
  if (context === "link" && !isAllowedLinkHref(replaced)) {
    return text;
  }
  if (context === "image" && !isAllowedImageSrc(replaced)) {
    return text;
  }
  return replaced;
};

const substituteInline = (
  inline: RichTextParagraph["content"],
  values: Record<string, unknown>,
  mode: SubstitutionMode
): RichTextParagraph["content"] => {
  if (!inline) {
    return inline;
  }
  return inline.map((node) => {
    const marks = node.marks?.map((mark) =>
      mark.type === "link"
        ? {
            ...mark,
            attrs: {
              href: substituteField(mark.attrs.href, values, mode, "link"),
            },
          }
        : mark
    );
    if (node.type === "mergeTag") {
      if (mode.sampleValues !== undefined) {
        const key = node.attrs.name.trim();
        if (Object.hasOwn(mode.sampleValues, key)) {
          const sample = mode.sampleValues[key];
          if (typeof sample === "string") {
            return {
              ...(marks ? { marks } : {}),
              text: sample,
              type: "text" as const,
            };
          }
        }
        return { ...node, ...(marks ? { marks } : {}) };
      }
      const resolved = resolvePathValue(values, node.attrs.name.trim());
      const filled =
        resolved !== undefined && resolved !== null && String(resolved) !== ""
          ? String(resolved)
          : node.attrs.fallback;
      if (filled !== undefined && filled.length > 0) {
        return {
          ...(marks ? { marks } : {}),
          text: filled,
          type: "text" as const,
        };
      }
      return { ...node, ...(marks ? { marks } : {}) };
    }
    if (node.type === "text") {
      return {
        ...node,
        ...(marks ? { marks } : {}),
        text: substituteField(node.text, values, mode, "plain"),
      };
    }
    return { ...node, ...(marks ? { marks } : {}) };
  });
};

const PERSONA_SUBSTITUTION_MODE: SubstitutionMode = { stripCondition: true };

const substituteVideoProps = (
  props: Extract<Block, { type: "video" }>["props"],
  baseProps: Record<string, unknown>,
  values: Record<string, unknown>,
  mode: SubstitutionMode
) => ({
  ...baseProps,
  ...(props.alt === undefined
    ? {}
    : { alt: substituteField(props.alt, values, mode, "plain") }),
  ...(props.label === undefined
    ? {}
    : { label: substituteField(props.label, values, mode, "plain") }),
  ...(props.playThumbnail === undefined
    ? {}
    : {
        playThumbnail: substituteField(
          props.playThumbnail,
          values,
          mode,
          "image"
        ),
      }),
  ...(props.thumbnail === undefined
    ? {}
    : { thumbnail: substituteField(props.thumbnail, values, mode, "image") }),
  ...(props.url === undefined
    ? {}
    : { url: substituteField(props.url, values, mode, "link") }),
});

const substituteBlock = (
  block: Block,
  values: Record<string, unknown>,
  mode: SubstitutionMode = PERSONA_SUBSTITUTION_MODE
): Block => {
  const baseProps = mode.stripCondition
    ? (() => {
        const { condition: _cond, ...restProps } = block.props;
        return restProps;
      })()
    : { ...block.props };
  switch (block.type) {
    case "text": {
      const content = {
        ...block.props.content,
        content: block.props.content.content.map((node) =>
          node.type === "paragraph"
            ? {
                ...node,
                content: substituteInline(node.content, values, mode),
              }
            : {
                ...node,
                content: node.content.map(({ content: [para], type }) => ({
                  content: [
                    {
                      ...para,
                      content: substituteInline(para.content, values, mode),
                    },
                  ] as [RichTextParagraph],
                  type,
                })),
              }
        ),
      };
      return { ...block, props: { ...baseProps, content } } as Block;
    }
    case "heading": {
      const content = {
        ...block.props.content,
        content: block.props.content.content.map((para) => ({
          ...para,
          content: substituteInline(para.content, values, mode),
        })),
      };
      return { ...block, props: { ...baseProps, content } } as Block;
    }
    case "button": {
      return {
        ...block,
        props: {
          ...baseProps,
          ...(block.props.href === undefined
            ? {}
            : {
                href: substituteField(block.props.href, values, mode, "link"),
              }),
          label: substituteField(block.props.label, values, mode, "plain"),
        },
      } as Block;
    }
    case "image": {
      return {
        ...block,
        props: {
          ...baseProps,
          ...(block.props.alt === undefined
            ? {}
            : { alt: substituteField(block.props.alt, values, mode, "plain") }),
          ...(block.props.href === undefined
            ? {}
            : {
                href: substituteField(block.props.href, values, mode, "link"),
              }),
          ...(block.props.src === undefined
            ? {}
            : {
                src: substituteField(block.props.src, values, mode, "image"),
              }),
        },
      } as Block;
    }
    case "table": {
      return {
        ...block,
        props: {
          ...baseProps,
          rows: block.props.rows.map((row) =>
            row.map((cell) => ({
              ...cell,
              text: substituteField(cell.text, values, mode, "plain"),
            }))
          ),
        },
      } as Block;
    }
    case "html": {
      return {
        ...block,
        props: {
          ...baseProps,
          html: substituteField(block.props.html, values, mode, "html"),
        },
      } as Block;
    }
    case "video": {
      return {
        ...block,
        props: substituteVideoProps(block.props, baseProps, values, mode),
      } as Block;
    }
    case "menu": {
      return {
        ...block,
        props: {
          ...baseProps,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.label === undefined
              ? {}
              : {
                  label: substituteField(link.label, values, mode, "plain"),
                }),
            ...(link.url === undefined
              ? {}
              : { url: substituteField(link.url, values, mode, "link") }),
          })),
        },
      } as Block;
    }
    case "social": {
      return {
        ...block,
        props: {
          ...baseProps,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.url === undefined
              ? {}
              : { url: substituteField(link.url, values, mode, "link") }),
          })),
        },
      } as Block;
    }
    default: {
      return { ...block, props: baseProps } as Block;
    }
  }
};

const evaluateRowForPersona = (
  row: Row,
  values: Record<string, unknown>,
  counters: { hiddenBlocks: number }
): Row => {
  const { condition: _cond, loop: _loop, ...cleanRowProps } = row.props;
  return {
    ...row,
    columns: row.columns.map((column) => ({
      ...column,
      blocks: column.blocks.flatMap((block) => {
        if (
          block.props.condition &&
          !evaluateCondition(block.props.condition, values)
        ) {
          counters.hiddenBlocks += 1;
          return [];
        }
        return [substituteBlock(block, values)];
      }),
    })),
    props: cleanRowProps,
  };
};

/**
 * Replaces Merge Tags across a `BlocksDocument` using `sampleValues` without
 * evaluating Display Conditions or expanding Repeating Loops.
 */
export const applyDocumentSampleValues = (
  document: BlocksDocument,
  sampleValues: Readonly<Record<string, string>>
): BlocksDocument => {
  const mode: SubstitutionMode = { sampleValues, stripCondition: false };
  return {
    ...document,
    rows: document.rows.map((row) => ({
      ...row,
      columns: row.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => substituteBlock(block, {}, mode)),
      })),
    })),
    settings: {
      ...document.settings,
      ...(document.settings.preheader === undefined
        ? {}
        : {
            preheader: substituteSampleString(
              document.settings.preheader,
              sampleValues,
              "plain"
            ),
          }),
      ...(document.settings.plainText === undefined
        ? {}
        : {
            plainText: substituteSampleString(
              document.settings.plainText,
              sampleValues,
              "plain"
            ),
          }),
    },
  };
};

/**
 * Resolves a document's optional `locale`, `persona`, and `sampleValues` before
 * HTML, plain-text, or check rendering. Returns the original document untouched
 * when none are supplied.
 */
export const prepareDynamicDocument = (
  document: BlocksDocument,
  options: {
    locale?: string | undefined;
    persona?: TestPersona | undefined;
    sampleValues?: Readonly<Record<string, string>> | undefined;
  } = {}
): {
  document: BlocksDocument;
  evaluation?: PersonaEvaluationSummary;
} => {
  const localized = resolveDocumentLocale(document, options.locale);
  if (!options.persona) {
    if (options.sampleValues) {
      return {
        document: applyDocumentSampleValues(localized, options.sampleValues),
      };
    }
    return { document: localized };
  }
  const { values } = options.persona;
  let hiddenRows = 0;
  let expandedLoopItems = 0;
  const counters = { hiddenBlocks: 0 };

  const evaluatedRows: Row[] = [];
  for (const row of localized.rows) {
    if (
      row.props.condition &&
      !evaluateCondition(row.props.condition, values)
    ) {
      hiddenRows += 1;
      continue;
    }
    if (row.props.loop) {
      const items = evaluateLoopItems(row.props.loop, values);
      const { itemAlias } = row.props.loop;
      expandedLoopItems += items.length;
      for (const [itemIndex, item] of items.entries()) {
        const scopedValues = { ...values, [itemAlias]: item };
        const expanded = evaluateRowForPersona(
          { ...row, id: `${row.id}__item_${itemIndex}` },
          scopedValues,
          counters
        );
        evaluatedRows.push(expanded);
      }
      continue;
    }
    evaluatedRows.push(evaluateRowForPersona(row, values, counters));
  }

  const nextSettings = {
    ...localized.settings,
    ...(localized.settings.preheader === undefined
      ? {}
      : { preheader: substituteString(localized.settings.preheader, values) }),
    ...(localized.settings.plainText === undefined
      ? {}
      : { plainText: substituteString(localized.settings.plainText, values) }),
  };

  return {
    document: {
      ...localized,
      rows: evaluatedRows,
      settings: nextSettings,
    },
    evaluation: {
      expandedLoopItems,
      hiddenBlocks: counters.hiddenBlocks,
      hiddenRows,
    },
  };
};

const DYNAMIC_OPEN_MARKER = new RegExp(
  String.raw`<!--${DYNAMIC_MARKER_PREFIX}open:(\d+)-->`,
  "gu"
);
const DYNAMIC_CLOSE_MARKER = new RegExp(
  String.raw`<!--${DYNAMIC_MARKER_PREFIX}close:(\d+)-->`,
  "gu"
);

/** Replaces dynamic markers in compiled HTML with their ESP template directives. */
export const applyDynamicWrappers = (
  html: string,
  wrappers: readonly DynamicWrapperPair[]
): string => {
  if (wrappers.length === 0) {
    return html;
  }
  return html
    .replaceAll(DYNAMIC_OPEN_MARKER, (_match, rawIndex: string) => {
      const entry = wrappers[Number(rawIndex)];
      return entry ? entry.open : "";
    })
    .replaceAll(DYNAMIC_CLOSE_MARKER, (_match, rawIndex: string) => {
      const entry = wrappers[Number(rawIndex)];
      return entry ? entry.close : "";
    });
};
