import { BLOCK_TYPES, ROW_LAYOUTS } from "@mailquilt/core";
import type {
  BlockType,
  CustomBlockDefinition,
  RowLayout,
} from "@mailquilt/core";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { live } from "lit/directives/live.js";

import { BLOCK_VIEWS } from "./block-types.js";
import {
  BUILTIN_CUSTOM_TYPE_SET,
  customBlockIcon,
} from "./custom-block-view.js";
import { closestPlace, findPlace, findPlaces, place } from "./editor-places.js";
import type { EditorFocus } from "./focus.js";
import { ICONS } from "./icons.js";
import { keyLabel } from "./key-map.js";
import type { PanelApi } from "./panel-api.js";
import { locate } from "./positions.js";
import { renderThumbnail } from "./row-thumbnail.js";
import type { OfferedSavedRow } from "./saved-rows.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import { styleProperties } from "./style-properties.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * Adding a Block where the person is working: the Add panel, opened from the
 * email's bar or with `/`, and the picker that opens at a place on the Canvas,
 * from the + between two Blocks or an empty Column's button.
 */

/** Where in a Column what's picked goes. */
export interface AddPlace {
  columnId: string;
  index: number;
  /**
   * The Block it goes after, which it follows if the Block moves, or else
   * none, in an empty Column.
   */
  afterBlockId?: string;
}

export interface AddingState {
  /** The Add panel while it's open, with what's typed in its search. */
  panel: { query: string } | undefined;
  /** The picker while it's open, where it adds, and what's typed in its search. */
  picker: { at: AddPlace; fromKeyboard?: boolean; query: string } | undefined;
}

interface AddingHost {
  focus: Pick<EditorFocus, "current" | "focusWhenRendered">;
  /** Whether a Block is selected and reachable on the Canvas, to return focus to. */
  hasSelectedBlock: () => boolean;
  /** Whether the editor is currently read-only. */
  isReadOnly?: () => boolean;
  requestUpdate: () => void;
}

export const createAdding = ({
  focus,
  hasSelectedBlock,
  isReadOnly,
  requestUpdate,
}: AddingHost) => {
  let panel: AddingState["panel"];
  let picker: AddingState["picker"];
  /** Where focus was when the panel or the picker opened, to go back to. */
  let panelOpenedFrom: ReturnType<EditorFocus["current"]>;
  let pickerOpenedFrom: ReturnType<EditorFocus["current"]>;

  const closePicker = (returnFocus: boolean) => {
    if (!picker) {
      return;
    }
    picker = undefined;
    if (returnFocus && pickerOpenedFrom) {
      focus.focusWhenRendered(pickerOpenedFrom);
    }
    requestUpdate();
  };

  return {
    /**
     * Closes the panel. Focus goes to the selected Block if reachable, or else
     * back where it was when the panel opened.
     */
    closePanel(returnFocus: boolean) {
      if (!panel) {
        return;
      }
      panel = undefined;
      const to = hasSelectedBlock()
        ? ({ on: "block" } as const)
        : panelOpenedFrom;
      if (returnFocus && to) {
        focus.focusWhenRendered(to);
      }
      requestUpdate();
    },

    closePicker,

    /** The picker closes once focus leaves it for anywhere else. */
    onFocusout({ relatedTarget }: FocusEvent) {
      if (
        picker &&
        relatedTarget instanceof Element &&
        !closestPlace(relatedTarget, "addPicker")
      ) {
        closePicker(false);
      }
    },

    /** A press anywhere but the picker (or its open empty-column trigger) closes it. */
    onPointerdown({ target }: PointerEvent) {
      if (
        picker &&
        !(
          target instanceof Element &&
          (closestPlace(target, "addPicker") ||
            closestPlace(target, "addBlocks")?.getAttribute("aria-expanded") ===
              "true")
        )
      ) {
        closePicker(false);
      }
    },

    /**
     * Opens the panel, or with it open, goes back to its search. On a phone,
     * a touch leaves the search alone, or the keyboard would cover the sheet.
     */
    openPanel(fromKeyboard: boolean, toSearch = true) {
      if (isReadOnly?.()) {
        return;
      }
      const from = focus.current();
      if (!(from?.on === "adding" && from.in === "addPanel")) {
        // From the picker, which closes, back where the picker came from.
        panelOpenedFrom =
          from?.on === "adding" && from.in === "addPicker"
            ? pickerOpenedFrom
            : from;
      }
      if (!panel) {
        panel = { query: "" };
      }
      closePicker(false);
      requestUpdate();
      if (toSearch) {
        focus.focusWhenRendered(
          { in: "addPanel", on: "adding" },
          { focusVisible: fromKeyboard }
        );
      }
    },

    /** Opens the picker at a place, with focus in it. */
    openPicker(at: AddPlace, fromKeyboard: boolean) {
      if (isReadOnly?.()) {
        return;
      }
      pickerOpenedFrom = focus.current();
      picker = { at, fromKeyboard, query: "" };
      focus.focusWhenRendered(
        { in: "addPicker", on: "adding" },
        { focusVisible: fromKeyboard }
      );
    },

    /** What's typed in the open panel's or picker's search. */
    search(where: "panel" | "picker", query: string) {
      if (where === "panel" && panel) {
        panel = { query };
      } else if (where === "picker" && picker) {
        picker = { ...picker, query };
      }
      requestUpdate();
    },

    get state(): AddingState {
      return { panel, picker };
    },

    /**
     * Before an update, with each Column's Blocks by ID (all Blocks in the
     * document and those drawn on the viewed device): the picker follows the
     * Block it adds after, even if a change moves it to another Column, and
     * closes once its place is gone, as an undo, a device change or a new email
     * can take it away. A place after a Block needs that Block still drawn in
     * a Column, and an empty Column's needs the Column drawn with no Blocks.
     */
    beforeUpdate(
      blocksByColumn: ReadonlyMap<
        string,
        { all: readonly string[]; drawn: readonly string[] | undefined }
      >
    ) {
      if (!picker) {
        return;
      }
      const { afterBlockId, columnId } = picker.at;
      if (afterBlockId === undefined) {
        const column = blocksByColumn.get(columnId);
        if (column?.drawn === undefined || column.drawn.length > 0) {
          picker = undefined;
        }
        return;
      }
      for (const [nextColumnId, column] of blocksByColumn) {
        if (column.drawn === undefined) {
          continue;
        }
        const after = column.all.indexOf(afterBlockId);
        if (after !== -1 && column.drawn.includes(afterBlockId)) {
          picker = {
            ...picker,
            at: { ...picker.at, columnId: nextColumnId, index: after + 1 },
          };
          return;
        }
      }
      picker = undefined;
    },
  };
};

export const addingStyles = css`
  /*
   * Studio v2 Floating Add / Layouts Drawer beside the left icon rail.
   */
  .add-dock {
    flex: 0 0 var(--_mq-add-width);
    min-width: 0;
    padding-block: var(--_mq-float-gap);
    padding-inline: var(--mq-space-2) 0;
    position: relative;
  }

  .add-dock.floating {
    flex: 0 0 0;
    inset-block: 0;
    inset-inline-start: calc(var(--_mq-left-rail-dock) + var(--mq-space-2));
    padding: var(--_mq-float-gap) 0;
    pointer-events: none;
    position: absolute;
    width: var(--_mq-add-width);
    z-index: var(--_mq-layer-top-bar);
  }

  .app[data-simple] .add-dock.floating {
    inset-inline-start: var(--_mq-float-gap);
  }

  .add-panel {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    min-height: min(
      440px,
      calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap))
    );
    overflow: hidden;
    pointer-events: auto;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
  }

  .add-dock.floating .add-panel {
    max-height: calc(
      min(
          var(--_mq-panel-height),
          var(--_mq-editor-height, 100dvh) - var(--_mq-top-bar-height)
        ) -
        2 * var(--_mq-float-gap)
    );
  }

  :host([chrome="docked"]) .add-dock:not(.floating) {
    background: var(--_mq-surface-card);
    border-inline-end: 1px solid var(--mq-color-border);
    padding: 0;
  }

  :host([chrome="docked"]) .add-dock:not(.floating) .add-panel {
    border-radius: 0;
    box-shadow: none;
    max-height: var(--_mq-panel-height);
    top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
  }

  .add-head {
    align-items: center;
    background: var(--_mq-surface-card-head);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    flex: none;
    justify-content: space-between;
    min-height: 44px;
    padding-block: 8px;
    padding-inline: 16px 10px;
  }

  .add-title {
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0;
  }

  .add-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--mq-space-3) var(--mq-space-4) var(--mq-space-4);
  }

  /* Soft recessed search field */
  .add-search {
    align-items: center;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text-muted);
    display: flex;
    gap: var(--mq-space-2);
    height: var(--_mq-ctrl-h);
    padding-block: 0;
    padding-inline: var(--mq-space-3) var(--mq-space-2);
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .add-search:hover:not(:focus-within) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .app[data-phone] .add-search {
    height: 40px;
  }

  .add-search:focus-within {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .add-search-clear {
    height: 24px;
    margin-inline-end: -2px;
    width: 24px;
  }

  .add-search-clear .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  .add-search input {
    background: none;
    border: 0;
    color: var(--mq-color-text);
    flex: 1;
    font: inherit;
    min-width: 0;
    outline: none;
    padding: 0;
  }

  .add-search input::placeholder {
    color: var(--mq-color-text-muted);
  }

  .ui .add-search input:focus-visible {
    outline: none;
  }

  .add-search kbd {
    border-radius: var(--mq-radius-small);
    box-shadow: inset 0 0 0 1px var(--mq-color-border-strong);
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    padding: 3px 7px;
  }

  .add-search:focus-within kbd {
    display: none;
  }

  .add-section-title {
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    margin: var(--mq-space-4) 0 var(--mq-space-2);
  }

  /* The tiles: a balanced 3-column grid for Blocks and Row layouts. */
  .add-tiles {
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  /* In an empty Column, tighten spacing inside the compact 3-column popover. */
  .add-picker.in-column .add-tiles {
    gap: 4px;
  }

  .add-picker.in-column .add-tile {
    gap: var(--mq-space-1);
    min-height: 52px;
  }

  .add-tile {
    align-items: center;
    background: var(--_mq-surface-well);
    border: 0;
    border-radius: var(--mq-radius);
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    font: 500 var(--mq-font-size-small) / 1.2 var(--mq-font-family);
    gap: var(--mq-space-2);
    justify-content: center;
    min-height: 58px;
    min-width: 0;
    outline: 1px solid transparent;
    outline-offset: -1px;
    padding: var(--mq-space-2) var(--mq-space-1);
    transition:
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    -webkit-user-select: none;
    user-select: none;
  }

  .add-tile .icon {
    color: var(--mq-color-text);
    height: var(--_mq-icon-md);
    width: var(--_mq-icon-md);
  }

  @media (hover: hover) and (pointer: fine) {
    .add-tile:hover {
      background: var(--mq-color-surface-hover);
      box-shadow:
        inset 0 0 0 1px
          color-mix(in srgb, var(--mq-color-border-strong) 75%, transparent),
        var(--mq-shadow-small);
      color: var(--mq-color-text);
    }
  }

  /* In the panel, a press may be a drag, which keeps the tile still. */
  .add-picker .add-tile:active {
    transform: scale(var(--_mq-press-scale));
  }

  /* What a drag picks up, in the panel. */
  .add-panel .add-tile {
    cursor: grab;
    /*
     * A touch that goes up or down scrolls the panel, and one that goes
     * sideways, towards the email, drags the tile.
     */
    touch-action: pan-y;
  }

  .add-panel .add-tile:active {
    cursor: grabbing;
  }

  .add-tiles.layouts .add-tile {
    min-height: 44px;
    padding: var(--mq-space-2);
  }

  .add-tile .thumbnail {
    height: 20px;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .add-tile:hover .thumbnail > span {
      background: var(--mq-color-accent-soft);
      border-color: var(--mq-color-accent);
    }
  }

  /* "Saved Rows" and how many, at the end. */
  .saved-rows-title {
    display: flex;
    justify-content: space-between;
  }

  .saved-rows-count {
    color: var(--mq-color-text-muted);
    font-weight: 500;
  }

  /* A Saved Row: full-width readable preview sized to the row, with a compact label below. */
  .add-tiles.saved-rows {
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, 1fr);
  }

  .add-tiles.saved-rows .add-tile {
    align-items: stretch;
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius);
    color: var(--mq-color-text);
    gap: 0;
    justify-content: start;
    padding: var(--mq-space-1);
    text-align: start;
  }

  .saved-row-picture {
    background: #ffffff;
    border-radius: calc(var(--mq-radius) - var(--mq-space-1));
    box-shadow: inset 0 0 0 1px rgb(15 23 42 / 8%);
    direction: ltr;
    display: block;
    height: var(--_mq-saved-height, 64px);
    overflow: hidden;
    position: relative;
  }

  .saved-row-picture .rows-picture {
    inset: var(--_mq-saved-top, 0px) auto auto 0;
    position: absolute;
  }

  /* A long word, such as a German name, wraps rather than leaving the card. */
  .saved-row-name {
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    line-height: 1.3;
    overflow-wrap: anywhere;
    padding: 6px 6px 3px;
  }

  .add-none {
    margin: var(--mq-space-5) 0 var(--mq-space-4);
    text-align: center;
  }

  .add-none p {
    margin: 0;
  }

  .add-none p + p {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin-block-start: 2px;
  }

  /*
   * The picker, under the place it adds to: centred on the + between two
   * Blocks, or over an empty Column's button.
   */
  .add-picker {
    background: var(--_mq-surface-raised);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    font: var(--mq-font-size) / 1.4 var(--mq-font-family);
    gap: var(--mq-space-2);
    left: 50%;
    padding: var(--mq-space-2);
    position: absolute;
    top: 18px;
    transform-origin: top center;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      scale var(--_mq-dur-pop) var(--_mq-ease-out);
    /* Moved back inside the Canvas by tool-fitting.ts, where it would reach past it. */
    translate: calc(-50% + var(--_mq-picker-shift, 0px))
      var(--_mq-picker-lift, 0px);
    width: 336px;
    z-index: var(--_mq-layer-block-tools);

    @starting-style {
      opacity: 0;
      scale: var(--_mq-pop-scale);
    }
  }

  .add-picker[data-flipped="true"] {
    transform-origin: bottom center;
  }

  .add-picker[data-instant] {
    transition-duration: 0ms;
  }

  .add-picker .add-tile {
    border-radius: calc(var(--mq-radius-large) - var(--mq-space-2));
  }

  /*
   * In an empty Column, float cleanly below the placeholder button instead of
   * expanding inline and stretching sibling columns in multi-column Rows.
   * Fitted inside the canvas by tool-fitting.ts.
   */
  .add-picker.in-column {
    top: calc(100% + 6px);
    width: 288px;
  }

  .add-picker-foot {
    border-block-start: 1px solid var(--mq-color-border);
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin: 0;
    padding: 6px var(--mq-space-1) 2px;
  }

  /*
   * After each Block, a line across the Column with a + in its middle, which
   * opens the picker. It shows once the pointer has rested at the edge
   * between two Blocks, and until then takes no presses, so the text, a
   * thin Spacer and a handle at that edge keep theirs.
   */
  .insert-point {
    display: block;
    height: 0;
    position: relative;
  }

  .insert-zone {
    align-items: center;
    display: flex;
    height: 24px;
    inset-inline: 0;
    justify-content: center;
    pointer-events: none;
    position: absolute;
    top: -12px;
  }

  .insert-zone::before {
    background: var(--mq-color-accent);
    box-shadow: 0 0 0 1px rgb(255 255 255 / 75%);
    content: "";
    height: 2px;
    inset-inline: 0;
    position: absolute;
    top: 11px;
  }

  .insert-zone::before,
  .insert-button {
    opacity: 0;
    transition: opacity 120ms ease;
    visibility: hidden;
  }

  .insert-point[data-shown] .insert-zone::before,
  .insert-point[data-shown] .insert-button,
  .insert-point[data-open] .insert-zone::before,
  .insert-point[data-open] .insert-button {
    opacity: 1;
    visibility: visible;
  }

  /* Over the Blocks around it once it shows. */
  .insert-button {
    pointer-events: auto;
    z-index: var(--_mq-layer-handle);
  }

  /* The picker, once open, is over the tools of the Blocks below it. */
  .insert-point > .add-picker {
    z-index: var(--_mq-layer-block-tools);
  }

  .insert-button {
    align-items: center;
    background: var(--mq-color-accent);
    border-radius: 50%;
    box-shadow:
      0 0 0 2px #ffffff,
      var(--mq-shadow-small);
    color: var(--mq-color-on-accent);
    cursor: pointer;
    display: flex;
    height: 24px;
    justify-content: center;
    position: relative;
    transition:
      opacity 120ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  .insert-button:active {
    transform: scale(var(--_mq-press-scale));
  }

  .insert-button .icon {
    height: 14px;
    width: 14px;
  }

  /* While anything is dragged, the drop line shows where it goes instead. */
  .email[data-dragging] .insert-point {
    display: none;
  }

  /*
   * Forced colors drop the line's background, the button's background and the
   * search field's border color, so give each its own high-contrast mark.
   */
  @media (forced-colors: active) {
    .add-search {
      border: 1px solid ButtonBorder;
    }

    .add-search:focus-within {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    .insert-zone::before,
    .insert-button {
      background: CanvasText;
      color: Canvas;
      forced-color-adjust: none;
    }
  }
`;

/** Whether `name` has what's typed in it, ignoring case and the ends' spaces. */
const isMatch = (name: string, query: string) =>
  name.toLowerCase().includes(query.trim().toLowerCase());

type PaletteBlockEntry =
  | { kind: "builtin"; type: BlockType; label: string; icon: TemplateResult }
  | {
      kind: "custom";
      customType: string;
      label: string;
      icon: TemplateResult;
      description?: string | undefined;
    };

const customMatches = (def: CustomBlockDefinition, query: string) =>
  isMatch(def.label, query) || isMatch(def.type, query);

const builtinBlocksMatching = (
  query: string,
  text: Text,
  api: Pick<
    PanelApi,
    | "allowedBlocks"
    | "allowHtmlBlock"
    | "customBlocks"
    | "offersBuiltinCustomBlocks"
  >
): PaletteBlockEntry[] => {
  const ordered = api.allowedBlocks
    ? api.allowedBlocks
        .filter(
          (type) =>
            type !== "custom" &&
            (type !== "html" || Boolean(api.allowHtmlBlock))
        )
        .map((type) => BLOCK_TYPES.find((entry) => entry.type === type))
        .filter((entry): entry is (typeof BLOCK_TYPES)[number] =>
          Boolean(entry)
        )
    : BLOCK_TYPES.filter(
        ({ type }) =>
          type !== "custom" && (type !== "html" || Boolean(api.allowHtmlBlock))
      );

  const entries: PaletteBlockEntry[] = ordered
    .filter(({ type }) => isMatch(blockTypeName(type, text), query))
    .map(({ type }) => ({
      icon: BLOCK_VIEWS[type].icon,
      kind: "builtin" as const,
      label: blockTypeName(type, text),
      type,
    }));

  // Built-in Custom Blocks (such as Countdown) sit directly in the Built-in Blocks grid.
  if (api.offersBuiltinCustomBlocks !== false && api.customBlocks) {
    for (const type of BUILTIN_CUSTOM_TYPE_SET) {
      const def = api.customBlocks.get(type);
      if (def && customMatches(def, query)) {
        entries.push({
          customType: def.type,
          description: def.description,
          icon: customBlockIcon(def.icon),
          kind: "custom",
          label: def.label,
        });
      }
    }
  }

  return entries;
};

const hostCustomBlocksMatching = (
  query: string,
  api: Pick<PanelApi, "customBlocks">
): Extract<PaletteBlockEntry, { kind: "custom" }>[] => {
  if (!api.customBlocks) {
    return [];
  }
  const entries: Extract<PaletteBlockEntry, { kind: "custom" }>[] = [];
  for (const def of api.customBlocks.values()) {
    if (BUILTIN_CUSTOM_TYPE_SET.has(def.type)) {
      continue;
    }
    if (customMatches(def, query)) {
      entries.push({
        customType: def.type,
        description: def.description,
        icon: customBlockIcon(def.icon),
        kind: "custom",
        label: def.label,
      });
    }
  }
  return entries;
};

/** Every Saved Row for "Saved Rows" or a word of it, or one's own name. */
const savedRowsMatching = (
  saved: readonly OfferedSavedRow[],
  query: string,
  text: Text
) =>
  isMatch(text("add.savedRows"), query)
    ? saved
    : saved.filter(({ name }) => isMatch(name, query));

/** Every layout for "Empty Rows" or a word of it, or a layout's own name. */
const layoutsMatching = (query: string, text: Text) =>
  isMatch(text("add.emptyRows"), query)
    ? ROW_LAYOUTS
    : ROW_LAYOUTS.filter((layout) => isMatch(layout, query));

/** The search at the top of the panel or the picker. */
const renderSearch = (
  where: "panel" | "picker",
  query: string,
  api: PanelApi
) => {
  const { text } = api;
  const label = text(where === "panel" ? "add.searchAll" : "add.searchBlocks");
  const keys = keyLabel("block", "openAddPanel");
  return html`
    <label class="add-search" data-testid="add-search">
      ${ICONS.search}
      <input
        aria-label=${label}
        autocomplete="off"
        data-place=${place("addSearch")}
        placeholder=${label}
        spellcheck="false"
        type="text"
        .value=${live(query)}
        @input=${({ target }: InputEvent) =>
          api.searchAdd(where, (target as HTMLInputElement).value)}
      />
      ${(() => {
        if (query.length > 0) {
          return html`<button
            aria-label=${text("bar.close")}
            class="icon-button add-search-clear"
            data-action="clear-add-search"
            type="button"
            @click=${(event: MouseEvent) => {
              api.searchAdd(where, "");
              const input = (event.currentTarget as HTMLElement)
                .closest(".add-search")
                ?.querySelector<HTMLInputElement>("input");
              input?.focus();
            }}
          >
            ${ICONS.close}
          </button>`;
        }
        return where === "panel" && !api.phone
          ? html`<kbd aria-hidden="true">${keys.keys}</kbd>`
          : nothing;
      })()}
    </label>
  `;
};

/**
 * Buttons for Block types, one stop for Tab with arrow keys between them. In
 * the panel, each is also what a drag picks up.
 */
const renderBlockTiles = (
  entries: readonly PaletteBlockEntry[],
  groupLabel: string,
  draggable: boolean,
  onPickBuiltin: (type: BlockType) => void,
  onPickCustom: (customType: string) => void,
  text: Text
) => html`
  <div
    aria-label=${groupLabel}
    class="add-tiles"
    data-place=${place("addTiles")}
    role="group"
  >
    ${entries.map((entry, index) =>
      entry.kind === "builtin"
        ? html`
            <button
              aria-label=${text("add.addBlock", { type: entry.label })}
              class="add-tile"
              data-block-type=${entry.type}
              data-place=${draggable ? place("paletteItem") : nothing}
              tabindex=${index === 0 ? "0" : "-1"}
              type="button"
              @click=${() => onPickBuiltin(entry.type)}
            >
              ${entry.icon}<span>${entry.label}</span>
            </button>
          `
        : html`
            <button
              aria-label=${text("add.addBlock", { type: entry.label })}
              class="add-tile"
              data-block-type="custom"
              data-custom-type=${entry.customType}
              data-place=${draggable ? place("paletteItem") : nothing}
              tabindex=${index === 0 ? "0" : "-1"}
              type="button"
              @click=${() => onPickCustom(entry.customType)}
            >
              ${entry.icon}<span>${entry.label}</span>
            </button>
          `
    )}
  </div>
`;

/**
 * The Host app's Saved Rows, under their title and how many: one stop for Tab,
 * with arrow keys between them, each a picture of its top and its name, which
 * is all it's named by, as the picture's words are on screen too. In the
 * Add panel, each is also what a drag picks up, by its place in `api.savedRows`.
 */
const renderSavedRows = (api: PanelApi, shown: readonly OfferedSavedRow[]) => {
  const { text } = api;
  const { backgroundColor, width } = api.email.settings;
  const positions = new Map(
    api.savedRows.map((saved, index) => [saved, index])
  );
  return html`
    <h3 class="add-section-title saved-rows-title">
      <span>${text("add.savedRows")}</span>
      <span aria-hidden="true" class="saved-rows-count">${shown.length}</span>
    </h3>
    <div
      aria-label=${text("add.savedRows")}
      class="add-tiles saved-rows"
      data-place=${place("addTiles")}
      role="group"
    >
      ${shown.map(
        (saved, index) => html`
          <button
            class="add-tile"
            data-place=${place("paletteItem")}
            data-saved-row=${positions.get(saved)}
            data-testid="saved-row"
            tabindex=${index === 0 ? "0" : "-1"}
            type="button"
            @click=${({ detail }: MouseEvent) =>
              api.addSavedRow(saved, detail === 0)}
          >
            <span
              aria-hidden="true"
              class="saved-row-picture"
              data-email-width=${width}
              data-place=${place("emailPicture")}
              style=${styleProperties({ "background-color": backgroundColor })}
            >
              ${api.savedRowPicture(saved)}
            </span>
            <span class="saved-row-name">${saved.name}</span>
          </button>
        `
      )}
    </div>
  `;
};

/**
 * A live region there from the panel's or picker's first render, apart from
 * the editor's one status for its changes, so a screen
 * reader hears the words put in it later, as it may not hear a status that
 * arrives with its words.
 */
const renderSaid = (words: string) =>
  html`<p aria-live="polite" class="visually-hidden">${words}</p>`;

const renderNoMatch = (
  query: string,
  id: "add.noBlock" | "add.nothing",
  text: Text
) => html`
  <div class="add-none">
    <p>${text(id, { query: query.trim() })}</p>
    <p>${text("add.try")}</p>
  </div>
`;

/**
 * The Add panel: every Block type and every empty Row's layout, to add after
 * what's selected with a click or Enter, or to drag onto the email.
 */
export const renderAddPanel = (api: PanelApi, docked: boolean) => {
  const { text } = api;
  const query = api.adding.panel?.query ?? "";
  const blocks = builtinBlocksMatching(query, text, api);
  const hostCustom = hostCustomBlocksMatching(query, api);
  const layouts = layoutsMatching(query, text);
  const saved = savedRowsMatching(api.savedRows, query, text);
  const nothingMatches =
    blocks.length === 0 &&
    hostCustom.length === 0 &&
    layouts.length === 0 &&
    saved.length === 0;
  const onPickCustom = (customType: string) => api.addCustomBlock?.(customType);
  const body = html`
    ${renderSearch("panel", query, api)}
    ${
      blocks.length > 0
        ? html`
            <h3 class="add-section-title">${text("add.blocks")}</h3>
            ${renderBlockTiles(
              blocks,
              text("add.blocks"),
              true,
              (type) => api.addBlock(type),
              onPickCustom,
              text
            )}
          `
        : nothing
    }
    ${
      hostCustom.length > 0
        ? html`
            <h3 class="add-section-title" data-testid="add-custom-heading">
              ${text("add.customBlocks")}
            </h3>
            ${renderBlockTiles(
              hostCustom,
              text("add.customBlocks"),
              true,
              (type) => api.addBlock(type),
              onPickCustom,
              text
            )}
          `
        : nothing
    }
    ${
      layouts.length > 0
        ? html`
            <h3 class="add-section-title">${text("add.emptyRows")}</h3>
            <div
              aria-label=${text("add.emptyRows")}
              class="add-tiles layouts"
              data-place=${place("addTiles")}
              role="group"
            >
              ${layouts.map(
                (layout: RowLayout, index) => html`
                  <button
                    aria-label=${text("add.addLayout", { layout })}
                    class="add-tile"
                    data-place=${place("paletteItem")}
                    data-row-layout=${layout}
                    tabindex=${index === 0 ? "0" : "-1"}
                    type="button"
                    @click=${({ detail }: MouseEvent) =>
                      api.addRow(layout, detail === 0)}
                  >
                    ${renderThumbnail(layout)}
                  </button>
                `
              )}
            </div>
          `
        : nothing
    }
    ${saved.length > 0 ? renderSavedRows(api, saved) : nothing}
    ${nothingMatches ? renderNoMatch(query, "add.nothing", text) : nothing}
    ${renderSaid(nothingMatches ? text("add.nothingSaid", { query: query.trim() }) : "")}
  `;
  if (api.phone) {
    return renderSheet({
      body,
      className: "add-sheet",
      head: renderSheetHead(
        {
          done: () => api.closeAddPanel(true),
          title: text("add.panel"),
          titleId: "add-title",
        },
        text
      ),
      labelledBy: "add-title",
      onClose: () => api.closeAddPanel(true),
      sheetPlace: "addPanel",
      testId: "add-panel",
    });
  }
  return html`
    <div class=${docked ? "add-dock" : "add-dock floating"}>
      <section
        aria-label=${text("add.panel")}
        class="ui add-panel"
        data-place=${place("addPanel")}
        data-testid="add-panel"
        part="add-panel"
      >
        <div class="add-head">
          <h2 class="add-title">${text("add.panel")}</h2>
          <button
            aria-label=${text("bar.close")}
            class="icon-button"
            data-tooltip=${text("bar.close")}
            type="button"
            @click=${() => api.closeAddPanel(true)}
          >
            ${ICONS.close}
          </button>
        </div>
        <div class="add-body thin-scrollbar">${body}</div>
      </section>
    </div>
  `;
};

/** The Block a place is just after, in its Column. */
const findBlockBefore = (api: PanelApi, { columnId, index }: AddPlace) =>
  api.email.rows
    .flatMap(({ columns }) => columns)
    .find(({ id }) => id === columnId)?.blocks[index - 1]?.id;

/**
 * The picker at a place on the Canvas. Between two Blocks it has a search,
 * and says where it adds; in an empty Column, where that's plain, only the
 * Block types.
 */
export const renderAddPicker = (api: PanelApi, inColumn: boolean) => {
  const { text } = api;
  const { picker } = api.adding;
  if (!picker) {
    return nothing;
  }
  const { at, query } = picker;
  const blocks = [
    ...builtinBlocksMatching(query, text, api),
    ...hostCustomBlocksMatching(query, api),
  ];
  const above = locate(api.email, findBlockBefore(api, at) ?? "");
  return html`
    <div
      aria-label=${text("add.here")}
      class=${inColumn ? "ui add-picker in-column" : "ui add-picker"}
      ?data-instant=${Boolean(picker.fromKeyboard)}
      data-place=${place("addPicker")}
      data-testid="add-picker"
      role="dialog"
    >
      ${inColumn ? nothing : renderSearch("picker", query, api)}
      ${
        blocks.length > 0
          ? renderBlockTiles(
              blocks,
              text("add.blocks"),
              false,
              (type) => api.addBlockAt(type, at),
              (customType) => api.addCustomBlockAt?.(customType, at),
              text
            )
          : renderNoMatch(query, "add.noBlock", text)
      }
      ${renderSaid(
        blocks.length === 0
          ? text("add.noBlockSaid", { query: query.trim() })
          : ""
      )}
      ${
        above && !inColumn && blocks.length > 0
          ? html`<p class="add-picker-foot">
              ${text("add.below", {
                row: above.rowIndex + 1,
                type: blockTypeName(above.block.type, text),
              })}
            </p>`
          : nothing
      }
    </div>
  `;
};

/**
 * After a Block, the + that opens the picker there, for the pointer, as a
 * drag handle is: the keyboard adds with `/`. The picker opens in it.
 */
export const renderInsertPoint = (at: AddPlace, api: PanelApi) => {
  const open =
    api.adding.picker?.at.columnId === at.columnId &&
    api.adding.picker.at.index === at.index;
  return html`
    <div
      class="ui insert-point"
      data-place=${place("insertPoint")}
      data-testid="insert-point"
      ?data-open=${open}
    >
      <div aria-hidden="true" class="insert-zone" data-testid="insert-zone">
        <div
          class="insert-button"
          data-testid="insert-button"
          data-tooltip=${api.text("add.here")}
          @click=${() => api.openPicker(at, false)}
        >
          ${ICONS.plus}
        </div>
      </div>
      ${open ? renderAddPicker(api, false) : nothing}
    </div>
  `;
};

/** How near a Block's edge the pointer shows the + there. */
const EDGE_PX = 6;

/** How long the pointer rests at an edge before the + shows. */
const REST_MS = 200;

/**
 * The insert point that the pointer is at the edge of: after the Block whose
 * bottom it's near, or before the one whose top it's near, in the Column it's
 * over.
 */
const insertPointAt = (target: Element, y: number) => {
  const column = closestPlace(target, "column");
  if (!column) {
    return;
  }
  const blocks = findPlaces(column, "block");
  const points = findPlaces(column, "insertPoint");
  for (const [index, block] of blocks.entries()) {
    const { bottom, top } = block.getBoundingClientRect();
    if (Math.abs(y - bottom) <= EDGE_PX) {
      return points[index];
    }
    if (index > 0 && Math.abs(y - top) <= EDGE_PX) {
      return points[index - 1];
    }
  }
};

/**
 * Shows the + at the edge between two Blocks where a mouse rests, and hides
 * it once the mouse leaves. The + itself keeps it showing. A touch has no
 * hover, so it never shows for one.
 */
export const createInsertHover = (root: ShadowRoot) => {
  let shown: HTMLElement | undefined;
  let waiting: { point: HTMLElement; timer: number } | undefined;

  const show = (point: HTMLElement | undefined) => {
    if (point === shown) {
      return;
    }
    if (shown) {
      delete shown.dataset.shown;
    }
    shown = point;
    if (shown) {
      shown.dataset.shown = "";
    }
  };

  const wait = (point: HTMLElement | undefined) => {
    if (point === waiting?.point) {
      return;
    }
    if (waiting) {
      clearTimeout(waiting.timer);
    }
    waiting = point && {
      point,
      timer: window.setTimeout(() => {
        waiting = undefined;
        show(point);
      }, REST_MS),
    };
  };

  const onPointermove = (event: Event) => {
    const { clientY, pointerType, target } = event as PointerEvent;
    if (pointerType === "touch" || !(target instanceof Element)) {
      return;
    }
    // On the + that shows, it stays.
    const on = closestPlace(target, "insertPoint");
    if (on && on === shown) {
      wait(undefined);
      return;
    }
    const point = insertPointAt(target, clientY);
    if (point !== shown) {
      show(undefined);
    }
    wait(point === shown ? undefined : point);
  };

  const onPointerleave = () => {
    wait(undefined);
    show(undefined);
  };

  const listeners = new AbortController();
  root.addEventListener("pointermove", onPointermove, {
    signal: listeners.signal,
  });
  root.host.addEventListener("pointerleave", onPointerleave, {
    signal: listeners.signal,
  });
  return {
    destroy: () => {
      listeners.abort();
      onPointerleave();
    },
  };
};

/** Focus on the first tile of the panel or picker that `from` is in. */
export const focusFirstTile = (from: Element) => {
  const container = closestPlace(from, "addPanel", "addPicker");
  const tiles = container && findPlace(container, "addTiles");
  tiles?.querySelector<HTMLElement>("button")?.focus();
};

/** Picks the first tile of the panel or picker that `from` is in, as Enter on it. */
export const pickFirstTile = (from: Element) => {
  const container = closestPlace(from, "addPanel", "addPicker");
  const tiles = container && findPlace(container, "addTiles");
  tiles
    ?.querySelector<HTMLElement>("button")
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
};
