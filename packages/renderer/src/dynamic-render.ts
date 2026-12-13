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
import { MERGE_TAG } from "@mailquilt/core/internal";

const MERGE_TAGS_GLOBAL = new RegExp(MERGE_TAG.source, "gu");

export interface PersonaEvaluationSummary {
  readonly hiddenRows: number;
  readonly hiddenBlocks: number;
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

const substituteInline = (
  inline: RichTextParagraph["content"],
  values: Record<string, unknown>
): RichTextParagraph["content"] => {
  if (!inline) {
    return inline;
  }
  return inline.map((node) => {
    const marks = node.marks?.map((mark) =>
      mark.type === "link"
        ? {
            ...mark,
            attrs: { href: substituteString(mark.attrs.href, values) },
          }
        : mark
    );
    if (node.type === "mergeTag") {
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
        text: substituteString(node.text, values),
      };
    }
    return { ...node, ...(marks ? { marks } : {}) };
  });
};

const substituteBlock = (
  block: Block,
  values: Record<string, unknown>
): Block => {
  const { condition: _cond, ...restProps } = block.props;
  switch (block.type) {
    case "text": {
      const content = {
        ...block.props.content,
        content: block.props.content.content.map((node) =>
          node.type === "paragraph"
            ? { ...node, content: substituteInline(node.content, values) }
            : {
                ...node,
                content: node.content.map(({ content: [para], type }) => ({
                  content: [
                    {
                      ...para,
                      content: substituteInline(para.content, values),
                    },
                  ] as [RichTextParagraph],
                  type,
                })),
              }
        ),
      };
      return { ...block, props: { ...restProps, content } } as Block;
    }
    case "heading": {
      const content = {
        ...block.props.content,
        content: block.props.content.content.map((para) => ({
          ...para,
          content: substituteInline(para.content, values),
        })),
      };
      return { ...block, props: { ...restProps, content } } as Block;
    }
    case "button": {
      return {
        ...block,
        props: {
          ...restProps,
          ...(block.props.href === undefined
            ? {}
            : { href: substituteString(block.props.href, values) }),
          label: substituteString(block.props.label, values),
        },
      } as Block;
    }
    case "image": {
      return {
        ...block,
        props: {
          ...restProps,
          ...(block.props.alt === undefined
            ? {}
            : { alt: substituteString(block.props.alt, values) }),
          ...(block.props.href === undefined
            ? {}
            : { href: substituteString(block.props.href, values) }),
          ...(block.props.src === undefined
            ? {}
            : { src: substituteString(block.props.src, values) }),
        },
      } as Block;
    }
    case "table": {
      return {
        ...block,
        props: {
          ...restProps,
          rows: block.props.rows.map((row) =>
            row.map((cell) => ({
              ...cell,
              text: substituteString(cell.text, values),
            }))
          ),
        },
      } as Block;
    }
    case "html": {
      return {
        ...block,
        props: {
          ...restProps,
          html: substituteString(block.props.html, values),
        },
      } as Block;
    }
    case "video": {
      return {
        ...block,
        props: {
          ...restProps,
          ...(block.props.label === undefined
            ? {}
            : { label: substituteString(block.props.label, values) }),
          ...(block.props.thumbnail === undefined
            ? {}
            : { thumbnail: substituteString(block.props.thumbnail, values) }),
          ...(block.props.url === undefined
            ? {}
            : { url: substituteString(block.props.url, values) }),
        },
      } as Block;
    }
    case "menu": {
      return {
        ...block,
        props: {
          ...restProps,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.label === undefined
              ? {}
              : { label: substituteString(link.label, values) }),
            ...(link.url === undefined
              ? {}
              : { url: substituteString(link.url, values) }),
          })),
        },
      } as Block;
    }
    case "social": {
      return {
        ...block,
        props: {
          ...restProps,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.url === undefined
              ? {}
              : { url: substituteString(link.url, values) }),
          })),
        },
      } as Block;
    }
    default: {
      return { ...block, props: restProps } as Block;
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
 * Resolves a document's optional `locale` and optional `persona` before HTML,
 * plain-text, or check rendering. Returns the original document untouched when
 * neither `locale` nor `persona` is supplied.
 */
export const prepareDynamicDocument = (
  document: BlocksDocument,
  options: {
    locale?: string | undefined;
    persona?: TestPersona | undefined;
  } = {}
): {
  document: BlocksDocument;
  evaluation?: PersonaEvaluationSummary;
} => {
  const localized = resolveDocumentLocale(document, options.locale);
  if (!options.persona) {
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
