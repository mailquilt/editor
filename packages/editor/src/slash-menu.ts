import type {
  Block,
  BlockType,
  Command,
  CustomBlockDefinition,
  RichTextDocument,
} from "@mailquilt/core";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { Fragment } from "prosemirror-model";
import type { Node as ProseMirrorNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import type { Command as TextCommand, EditorState } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import { Decoration, DecorationSet } from "prosemirror-view";

import { BLOCK_VIEWS } from "./block-types.js";
import { customBlockIcon } from "./custom-block-view.js";
import { findPlace, place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { PICKER_GAP_PX } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";
import type { ListType } from "./text-commands.js";
import { cleanRichTextJson } from "./text-schema.js";
import type { Text } from "./text.js";

/**
 * Inline `/` slash command menu inside ProseMirror Text Blocks for Simple
 * writing mode: typing `/` at the start of a paragraph or after whitespace
 * opens a keyboard-navigable, filterable list of allowed Blocks and Lists
 * anchored below the caret, with zero animation on open (emil-design-eng).
 */

export type SlashCommandId = BlockType | ListType | string;

export type SlashItem =
  | {
      readonly command: string;
      readonly descriptionId: StringId;
      readonly id: BlockType;
      readonly keywords: readonly string[];
      readonly kind: "block";
      readonly labelId: StringId;
    }
  | {
      readonly command: string;
      readonly customType: string;
      readonly description: string;
      readonly iconSpec?: string | undefined;
      readonly id: string;
      readonly keywords: readonly string[];
      readonly kind: "custom";
      readonly label: string;
    }
  | {
      readonly command: string;
      readonly descriptionId: StringId;
      readonly id: ListType;
      readonly keywords: readonly string[];
      readonly kind: "list";
      readonly labelId: StringId;
    };

const BLOCK_ITEMS: Readonly<
  Record<BlockType, Extract<SlashItem, { kind: "block" }>>
> = {
  button: {
    command: "/button",
    descriptionId: "slash.desc.button",
    id: "button",
    keywords: ["cta", "link", "action"],
    kind: "block",
    labelId: "block.button",
  },
  custom: {
    command: "/custom",
    descriptionId: "slash.desc.custom",
    id: "custom",
    keywords: ["countdown", "widget", "plugin"],
    kind: "block",
    labelId: "block.custom",
  },
  divider: {
    command: "/divider",
    descriptionId: "slash.desc.divider",
    id: "divider",
    keywords: ["hr", "line", "rule", "separator"],
    kind: "block",
    labelId: "block.divider",
  },
  heading: {
    command: "/heading",
    descriptionId: "slash.desc.heading",
    id: "heading",
    keywords: ["h1", "h2", "h3", "title", "header"],
    kind: "block",
    labelId: "block.heading",
  },
  html: {
    command: "/html",
    descriptionId: "slash.desc.html",
    id: "html",
    keywords: ["code", "embed", "markup", "snippet"],
    kind: "block",
    labelId: "block.html",
  },
  image: {
    command: "/image",
    descriptionId: "slash.desc.image",
    id: "image",
    keywords: ["img", "photo", "picture", "logo"],
    kind: "block",
    labelId: "block.image",
  },
  menu: {
    command: "/menu",
    descriptionId: "slash.desc.menu",
    id: "menu",
    keywords: ["nav", "navigation", "links"],
    kind: "block",
    labelId: "block.menu",
  },
  social: {
    command: "/social",
    descriptionId: "slash.desc.social",
    id: "social",
    keywords: ["icons", "links", "follow"],
    kind: "block",
    labelId: "block.social",
  },
  spacer: {
    command: "/spacer",
    descriptionId: "slash.desc.spacer",
    id: "spacer",
    keywords: ["space", "gap", "padding"],
    kind: "block",
    labelId: "block.spacer",
  },
  table: {
    command: "/table",
    descriptionId: "slash.desc.table",
    id: "table",
    keywords: ["grid", "rows", "columns", "pricing", "data"],
    kind: "block",
    labelId: "block.table",
  },
  text: {
    command: "/text",
    descriptionId: "slash.desc.text",
    id: "text",
    keywords: ["paragraph", "body", "copy"],
    kind: "block",
    labelId: "block.text",
  },
  video: {
    command: "/video",
    descriptionId: "slash.desc.video",
    id: "video",
    keywords: ["youtube", "vimeo", "play", "movie"],
    kind: "block",
    labelId: "block.video",
  },
};

const LIST_ITEMS: readonly Extract<SlashItem, { kind: "list" }>[] = [
  {
    command: "/bullet",
    descriptionId: "slash.desc.bulletList",
    id: "bulletList",
    keywords: ["list", "bullets", "bulleted", "ul", "unordered"],
    kind: "list",
    labelId: "format.bulletList",
  },
  {
    command: "/numbered",
    descriptionId: "slash.desc.orderedList",
    id: "orderedList",
    keywords: ["list", "numbered", "ordered", "ol", "123"],
    kind: "list",
    labelId: "format.numberedList",
  },
];

/**
 * Slash menu items for the Host app's `allowedBlocks`: non-Text Blocks in
 * allowlist order, with Bulleted and Numbered lists inserted right after
 * Heading (or at the start) and Text at the end when Text is allowed.
 */
export const slashItemsFor = (
  allowedBlocks: readonly BlockType[],
  customBlocks: readonly CustomBlockDefinition[] = []
): readonly SlashItem[] => {
  const allowsText = allowedBlocks.includes("text");
  const others = allowedBlocks.filter(
    (type) => type !== "text" && type !== "custom"
  );
  const items: SlashItem[] = [];
  let listsAdded = false;
  for (const type of others) {
    items.push(BLOCK_ITEMS[type]);
    if (type === "heading" && allowsText) {
      items.push(...LIST_ITEMS);
      listsAdded = true;
    }
  }
  for (const def of customBlocks) {
    items.push({
      command: `/${def.type}`,
      customType: def.type,
      description: def.description ?? def.category ?? def.label,
      iconSpec: def.icon,
      id: `custom:${def.type}`,
      keywords: [
        def.type,
        def.label.toLowerCase(),
        ...(def.category ? [def.category.toLowerCase()] : []),
      ],
      kind: "custom",
      label: def.label,
    });
  }
  if (allowsText) {
    if (!listsAdded) {
      items.unshift(...LIST_ITEMS);
    }
    items.push(BLOCK_ITEMS.text);
  }
  return items;
};

/**
 * Filters slash items by `query`, ranking prefix matches on the localized
 * label or command name ahead of substring and keyword matches.
 */
export const matchingSlashItems = (
  allowedBlocks: readonly BlockType[],
  query: string,
  text: Text,
  customBlocks: readonly CustomBlockDefinition[] = []
): readonly SlashItem[] => {
  const all = slashItemsFor(allowedBlocks, customBlocks);
  const wanted = query.trim().toLowerCase();
  if (!wanted) {
    return all;
  }
  const prefix: SlashItem[] = [];
  const other: SlashItem[] = [];
  for (const item of all) {
    const label = (
      item.kind === "custom" ? item.label : text(item.labelId)
    ).toLowerCase();
    const cmd = item.command.slice(1).toLowerCase();
    const id = item.id.toLowerCase();
    if (
      label.startsWith(wanted) ||
      cmd.startsWith(wanted) ||
      id.startsWith(wanted)
    ) {
      prefix.push(item);
      continue;
    }
    const description = (
      item.kind === "custom" ? item.description : text(item.descriptionId)
    ).toLowerCase();
    if (
      label.includes(wanted) ||
      cmd.includes(wanted) ||
      id.includes(wanted) ||
      description.includes(wanted) ||
      item.keywords.some((keyword) => keyword.includes(wanted))
    ) {
      other.push(item);
    }
  }
  return [...prefix, ...other];
};

/** The slash menu's listbox ID and each option's ID for aria-activedescendant. */
export const SLASH_MENU_ID = "slash-menu";
export const slashOptionId = (index: number) => `${SLASH_MENU_ID}-${index}`;

export interface SlashQuery {
  /** Position of the `/` character in the ProseMirror document. */
  from: number;
  /** Characters typed after `/` up to the cursor. */
  text: string;
  /** Position of the cursor. */
  to: number;
}

/**
 * Reads an active `/` query at the cursor: `/` at the start of a paragraph or
 * immediately after whitespace, followed by non-whitespace, non-slash text.
 */
export const slashQueryAt = ({
  selection,
}: EditorState): SlashQuery | undefined => {
  const { $head, empty } = selection;
  if (!(empty && $head.parent.isTextblock)) {
    return undefined;
  }
  const before = $head.parent.textBetween(
    0,
    $head.parentOffset,
    undefined,
    "\uFFFC"
  );
  const match = /(?:^|[\s\u00A0])\/(?<text>[^\s/\uFFFC]*)$/u.exec(before);
  if (!match) {
    return undefined;
  }
  const typed = match.groups?.text ?? "";
  return {
    from: $head.pos - typed.length - 1,
    text: typed,
    to: $head.pos,
  };
};

export interface SlashMenuState {
  from: number;
  highlighted: number;
  options: readonly SlashItem[];
  query: string;
  to: number;
}

/** The open slash menu with its caret anchor relative to the Block. */
export interface ShownSlashMenu extends SlashMenuState {
  anchor: { bottom: number; left: number; top: number };
}

export interface SlashPlaceholder {
  emptyEmail: string;
  emptyParagraph: string;
  isOnlyEmptyBlock: boolean;
}

export interface SlashMenuPluginConfig {
  allowedBlocks: () => readonly BlockType[];
  customBlocks?: () => readonly CustomBlockDefinition[];
  enabled: () => boolean;
  placeholder: () => SlashPlaceholder | undefined;
  text: Text;
}

interface SlashPluginState {
  closedAt: number | undefined;
  composing: boolean;
  config: SlashMenuPluginConfig;
  focused: boolean;
  highlighted: number;
  query: SlashQuery | undefined;
}

interface SlashMeta {
  close?: true;
  composing?: boolean;
  focused?: boolean;
  highlight?: number;
}

const slashMenuKey = new PluginKey<SlashPluginState>("slashMenu");

/** The active slash menu in `state`, or undefined while disabled, composing, or closed. */
export const slashMenuOf = (state: EditorState): SlashMenuState | undefined => {
  const plugin = slashMenuKey.getState(state);
  if (!plugin || plugin.composing || !plugin.config.enabled()) {
    return undefined;
  }
  const { query } = plugin;
  if (!query || plugin.closedAt === query.from) {
    return undefined;
  }
  const options = matchingSlashItems(
    plugin.config.allowedBlocks(),
    query.text,
    plugin.config.text,
    plugin.config.customBlocks?.() ?? []
  );
  if (options.length === 0) {
    return undefined;
  }
  return {
    from: query.from,
    highlighted: Math.min(plugin.highlighted, options.length - 1),
    options,
    query: query.text,
    to: query.to,
  };
};

/** Closes the open slash menu while leaving the typed `/` text intact. */
export const closeSlashMenu: TextCommand = (state, dispatch) => {
  if (!slashMenuOf(state)) {
    return false;
  }
  dispatch?.(
    state.tr.setMeta(slashMenuKey, { close: true } satisfies SlashMeta)
  );
  return true;
};

/** Highlights the next or previous item in the open slash menu, wrapping around. */
export const moveInSlashMenu =
  (step: -1 | 1): TextCommand =>
  (state, dispatch) => {
    const menu = slashMenuOf(state);
    if (!menu) {
      return false;
    }
    const count = menu.options.length;
    dispatch?.(
      state.tr.setMeta(slashMenuKey, {
        highlight: (menu.highlighted + step + count) % count,
      } satisfies SlashMeta)
    );
    return true;
  };

const isSingleEmptyParagraph = (doc: ProseMirrorNode) =>
  doc.childCount === 1 &&
  doc.firstChild?.type.name === "paragraph" &&
  doc.firstChild.content.size === 0;

/**
 * ProseMirror plugin powering Simple mode's inline `/` slash menu and empty
 * paragraph placeholder hints.
 */
export const slashMenuPlugin = (config: SlashMenuPluginConfig) =>
  new Plugin<SlashPluginState>({
    key: slashMenuKey,
    props: {
      attributes: (state): Record<string, string> => {
        const menu = slashMenuOf(state);
        return menu
          ? {
              "aria-activedescendant": slashOptionId(menu.highlighted),
              "aria-controls": SLASH_MENU_ID,
            }
          : {};
      },
      decorations: (state) => {
        const plugin = slashMenuKey.getState(state);
        if (!plugin || plugin.composing) {
          return DecorationSet.empty;
        }
        const hint = config.placeholder();
        if (!hint) {
          return DecorationSet.empty;
        }
        const { doc, selection } = state;
        const first = doc.firstChild;
        if (first && hint.isOnlyEmptyBlock && isSingleEmptyParagraph(doc)) {
          return DecorationSet.create(doc, [
            Decoration.node(0, first.nodeSize, {
              "data-slash-placeholder": hint.emptyEmail,
            }),
          ]);
        }
        if (first && isSingleEmptyParagraph(doc)) {
          return DecorationSet.create(doc, [
            Decoration.node(0, first.nodeSize, {
              "data-slash-placeholder": hint.emptyParagraph,
            }),
          ]);
        }
        const { $head, empty } = selection;
        if (
          plugin.focused &&
          empty &&
          $head.depth === 1 &&
          $head.parent.type.name === "paragraph" &&
          $head.parent.content.size === 0
        ) {
          return DecorationSet.create(doc, [
            Decoration.node($head.before(1), $head.after(1), {
              "data-slash-placeholder": hint.emptyParagraph,
            }),
          ]);
        }
        return DecorationSet.empty;
      },
      handleDOMEvents: {
        blur: (view) => {
          const { dispatch, state } = view;
          const meta: SlashMeta = { focused: false };
          if (view.dom.ownerDocument.hasFocus() && slashMenuOf(state)) {
            meta.close = true;
          }
          dispatch(state.tr.setMeta(slashMenuKey, meta));
          return false;
        },
        compositionend: (view) => {
          view.dispatch(
            view.state.tr.setMeta(slashMenuKey, {
              composing: false,
            } satisfies SlashMeta)
          );
          return false;
        },
        compositionstart: (view) => {
          view.dispatch(
            view.state.tr.setMeta(slashMenuKey, {
              composing: true,
            } satisfies SlashMeta)
          );
          return false;
        },
        focus: (view) => {
          view.dispatch(
            view.state.tr.setMeta(slashMenuKey, {
              focused: true,
            } satisfies SlashMeta)
          );
          return false;
        },
      },
    },
    state: {
      apply: (tr, previous, _before, state) => {
        const meta = tr.getMeta(slashMenuKey) as SlashMeta | undefined;
        let { composing, focused } = previous;
        if (meta?.composing !== undefined) {
          ({ composing } = meta);
        }
        if (meta?.focused !== undefined) {
          ({ focused } = meta);
        }
        const query = slashQueryAt(state);
        if (!query) {
          return {
            closedAt: undefined,
            composing,
            config,
            focused,
            highlighted: 0,
            query,
          };
        }
        const same =
          previous.query?.from === query.from &&
          previous.query.text === query.text;
        let closedAt =
          previous.closedAt === undefined
            ? undefined
            : tr.mapping.map(previous.closedAt);
        let highlighted = same ? previous.highlighted : 0;
        if (meta?.close || composing || previous.composing) {
          closedAt = query.from;
        } else if (meta?.highlight !== undefined) {
          ({ highlight: highlighted } = meta);
        }
        return {
          closedAt,
          composing,
          config,
          focused,
          highlighted,
          query,
        };
      },
      init: (_pluginConfig, state) => {
        const query = slashQueryAt(state);
        return {
          closedAt: query?.from,
          composing: false,
          config,
          focused: false,
          highlighted: 0,
          query,
        };
      },
    },
  });

/**
 * Deletes the `/query` range in `doc`, also removing a single preceding space
 * when `/query` was typed at the end of a non-empty paragraph (so "Hello /but"
 * leaves "Hello" without a dangling trailing space).
 */
export const deleteSlashQueryRange = (
  doc: ProseMirrorNode,
  from: number,
  to: number
) => {
  const $from = doc.resolve(from);
  const atParagraphEnd = to === $from.end();
  let deleteFrom = from;
  if (atParagraphEnd && from > $from.start()) {
    const prevChar = doc.textBetween(from - 1, from);
    if (prevChar === " " || prevChar === "\u00A0") {
      deleteFrom = from - 1;
    }
  }
  return { deleteFrom, deleteTo: to };
};

const docJsonFromNodes = (
  doc: ProseMirrorNode,
  nodes: readonly ProseMirrorNode[]
): RichTextDocument =>
  cleanRichTextJson(
    doc.type.create(null, Fragment.from(nodes)).toJSON()
  ) as RichTextDocument;

export interface SlashBlockInsertPlan {
  /** Atomic Commands to execute via `editor.applyAll(commands)` as one undo step. */
  commands: readonly Command[];
  /** Index in `columnId` where the newly inserted Block lands (or undefined if kept existing). */
  insertedIndex: number | undefined;
  /** If the existing Text Block survives with modified content, its updated content for view sync. */
  updatedExistingContent: RichTextDocument | undefined;
}

/**
 * Computes the atomic Command sequence to turn an empty Text Block into
 * `blockType`, or split/insert `blockType` cleanly around the paragraph where
 * `/query` was typed, removing `/query` in the same undo step.
 */
export const planSlashBlockInsert = ({
  block,
  blockType,
  columnId,
  doc,
  from,
  index,
  preserveExistingBlock = false,
  props,
  to,
}: {
  block: Extract<Block, { type: "text" }>;
  blockType: BlockType;
  columnId: string;
  doc: ProseMirrorNode;
  from: number;
  index: number;
  /** Keep the existing Text Block intact (e.g. when editing a non-default locale translation). */
  preserveExistingBlock?: boolean | undefined;
  props?: Record<string, unknown> | undefined;
  to: number;
}): SlashBlockInsertPlan => {
  const insertCmd = (at: number): Command =>
    ({
      blockType,
      columnId,
      index: at,
      ...(props === undefined ? {} : { props }),
      type: "insertBlock",
    }) as Command;
  const { deleteFrom, deleteTo } = deleteSlashQueryRange(doc, from, to);
  const $start = doc.resolve(deleteFrom);
  const topIndex = $start.index(0);
  const withoutQuery = new Transform(doc).delete(deleteFrom, deleteTo).doc;

  // Case 1: The entire Text Block is empty once `/query` is removed.
  if (isSingleEmptyParagraph(withoutQuery)) {
    const emptyContent = cleanRichTextJson(
      withoutQuery.toJSON()
    ) as RichTextDocument;
    if (blockType === "text") {
      return {
        commands: [
          {
            blockId: block.id,
            props: { content: emptyContent },
            type: "updateBlockProps",
          },
        ],
        insertedIndex: undefined,
        updatedExistingContent: emptyContent,
      };
    }
    if (preserveExistingBlock) {
      return {
        commands: [
          {
            blockId: block.id,
            props: { content: emptyContent },
            type: "updateBlockProps",
          },
          insertCmd(index + 1),
        ],
        insertedIndex: index + 1,
        updatedExistingContent: emptyContent,
      };
    }
    return {
      commands: [{ blockId: block.id, type: "removeBlock" }, insertCmd(index)],
      insertedIndex: index,
      updatedExistingContent: undefined,
    };
  }

  // Case 2: Check whether the paragraph containing `/query` is now empty.
  const currentChild = withoutQuery.child(
    Math.min(topIndex, withoutQuery.childCount - 1)
  );
  const currentEmpty =
    currentChild.type.name === "paragraph" && currentChild.content.size === 0;

  const beforeNodes: ProseMirrorNode[] = [];
  const afterNodes: ProseMirrorNode[] = [];
  for (
    let childIndex = 0;
    childIndex < withoutQuery.childCount;
    childIndex += 1
  ) {
    const child = withoutQuery.child(childIndex);
    if (childIndex < topIndex) {
      beforeNodes.push(child);
    } else if (childIndex === topIndex) {
      if (!currentEmpty) {
        beforeNodes.push(child);
      }
    } else {
      afterNodes.push(child);
    }
  }

  // If the empty `/query` paragraph was at the very top with trailing text below:
  // keep remaining text in the existing Block and insert the new Block before it.
  if (beforeNodes.length === 0 && afterNodes.length > 0) {
    const afterContent = docJsonFromNodes(withoutQuery, afterNodes);
    return {
      commands: [
        {
          blockId: block.id,
          props: { content: afterContent },
          type: "updateBlockProps",
        },
        insertCmd(index),
      ],
      insertedIndex: index,
      updatedExistingContent: afterContent,
    };
  }

  if (preserveExistingBlock && afterNodes.length > 0) {
    const combinedContent = docJsonFromNodes(withoutQuery, [
      ...beforeNodes,
      ...afterNodes,
    ]);
    return {
      commands: [
        {
          blockId: block.id,
          props: { content: combinedContent },
          type: "updateBlockProps",
        },
        insertCmd(index + 1),
      ],
      insertedIndex: index + 1,
      updatedExistingContent: combinedContent,
    };
  }

  const beforeContent = docJsonFromNodes(withoutQuery, beforeNodes);
  const commands: Command[] = [
    {
      blockId: block.id,
      props: { content: beforeContent },
      type: "updateBlockProps",
    },
    insertCmd(index + 1),
  ];

  // If paragraphs exist after the split point, carry them into a trailing Text Block.
  if (afterNodes.length > 0) {
    const { content: _old, ...restProps } = block.props;
    commands.push({
      blockType: "text",
      columnId,
      index: index + 2,
      props: {
        ...restProps,
        content: docJsonFromNodes(withoutQuery, afterNodes),
      },
      type: "insertBlock",
    });
  }

  return {
    commands,
    insertedIndex: index + 1,
    updatedExistingContent: beforeContent,
  };
};

const iconFor = (item: SlashItem): TemplateResult => {
  if (item.kind === "block") {
    return BLOCK_VIEWS[item.id].icon;
  }
  if (item.kind === "custom") {
    return customBlockIcon(item.iconSpec);
  }
  return item.id === "bulletList" ? ICONS.bulletList : ICONS.orderedList;
};

export const slashMenuStyles = css`
  /*
   * Empty Text Block paragraph placeholder in Simple writing mode.
   * Rendered via CSS generated content so document text and ARIA value stay clean.
   */
  .ProseMirror p[data-slash-placeholder] {
    position: relative;
  }

  .ProseMirror p[data-slash-placeholder]::before {
    color: currentColor;
    content: attr(data-slash-placeholder);
    inset-block-start: 0;
    inset-inline: 0;
    max-width: 100%;
    opacity: 0.66;
    overflow: hidden;
    pointer-events: none;
    position: absolute;
    text-overflow: ellipsis;
    -webkit-user-select: none;
    user-select: none;
    white-space: nowrap;
  }

  /*
   * Inline / slash command popover anchored at the caret.
   * Zero open/close animation per emil-design-eng (keyboard-triggered command menu).
   */
  .slash-menu {
    border-radius: 10px;
    display: block;
    max-width: min(300px, calc(100vw - 24px));
    min-width: 248px;
    padding: 5px;
    position: absolute;
    z-index: calc(var(--_mq-layer-block-tools) + 1);
  }

  .slash-menu-options {
    display: flex;
    flex-direction: column;
    gap: 2px;
    list-style: none;
    margin: 0;
    max-height: 276px;
    overflow-y: auto;
    padding: 0;
  }

  .slash-menu-options li {
    align-items: center;
    border-radius: 6px;
    cursor: pointer;
    display: flex;
    gap: var(--_mq-space-2-5);
    min-height: 36px;
    padding: 4px 10px;
    transition: background-color 120ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .slash-menu-options li:hover:not([aria-selected="true"]) {
      background: color-mix(in srgb, var(--mq-color-text) 5%, transparent);
    }
  }

  /* Crisp neutral active row with >= 3:1 hairline edge, matching merge-tag-picker. */
  .slash-menu-options li[aria-selected="true"] {
    background: var(--mq-color-surface-hover);
    box-shadow: inset 0 0 0 1px var(--mq-color-border-strong);
  }

  .slash-item-icon {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--_mq-radius-xs);
    color: var(--mq-color-text);
    display: flex;
    flex: none;
    height: 28px;
    justify-content: center;
    width: 28px;
  }

  .slash-menu-options li[aria-selected="true"] .slash-item-icon {
    background: var(--mq-color-surface);
    border-color: transparent;
    color: var(--mq-color-accent-strong);
  }

  .slash-item-icon .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  .slash-item-copy {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .slash-item-label {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size);
    font-weight: 500;
    line-height: 1.25;
  }

  .slash-item-desc {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (forced-colors: active) {
    .slash-menu-options li[aria-selected="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

/** Renders the inline `/` slash command popover anchored at the caret. */
export const renderSlashMenu = ({
  pickSlashItem,
  slashMenu: menu,
  text,
}: PanelApi) => {
  if (!menu) {
    return nothing;
  }
  const { anchor, highlighted, options } = menu;
  return html`
    <div
      class="ui bar slash-menu"
      data-line-height=${anchor.bottom - anchor.top}
      data-place=${place("slashMenu")}
      data-testid="slash-menu"
      style=${styleProperties({
        "inset-block-start": `${anchor.bottom + PICKER_GAP_PX}px`,
        left: `${anchor.left}px`,
      })}
    >
      <ul
        aria-label=${text("slash.picker")}
        class="slash-menu-options thin-scrollbar"
        id=${SLASH_MENU_ID}
        role="listbox"
        tabindex="0"
      >
        ${options.map(
          (item, index) => html`
            <li
              aria-selected=${index === highlighted ? "true" : "false"}
              data-slash-id=${item.id}
              id=${slashOptionId(index)}
              role="option"
              @click=${() => pickSlashItem(index)}
            >
              <span aria-hidden="true" class="slash-item-icon"
                >${iconFor(item)}</span
              >
              <span class="slash-item-copy">
                <span class="slash-item-label"
                  >${item.kind === "custom" ? item.label : text(item.labelId)}</span
                >
                <span class="slash-item-desc"
                  >${
                    item.kind === "custom"
                      ? item.description
                      : text(item.descriptionId)
                  }</span
                >
              </span>
            </li>
          `
        )}
      </ul>
    </div>
  `;
};

/** Keeps the highlighted option scrolled into view inside `.slash-menu`. */
export const showHighlightedSlashItem = (root: ParentNode) => {
  const menu = findPlace(root, "slashMenu");
  const list = menu?.querySelector<HTMLElement>('[role="listbox"]');
  const item = list?.querySelector<HTMLElement>('[aria-selected="true"]');
  if (!(list && item)) {
    return;
  }
  const { offsetHeight, offsetTop } = item;
  if (offsetTop < list.scrollTop) {
    list.scrollTop = offsetTop;
  } else if (offsetTop + offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = offsetTop + offsetHeight - list.clientHeight;
  }
};
