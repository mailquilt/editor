import { ROW_LAYOUTS } from "@mailquilt/core";
import type { Block, EmailStyle, Row } from "@mailquilt/core";
import {
  blockBoxStyles,
  EMAIL_LOOK,
  isHiddenOn,
} from "@mailquilt/core/internal";
import { css, html, nothing, unsafeCSS } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { DOMSerializer } from "prosemirror-model";

import { renderSavedRows } from "./adding.js";
import { BLOCK_VIEWS, hasRichText, renderBlockContent } from "./block-types.js";
import {
  blockLook,
  columnBoxLook,
  columnFrameLook,
  renderAwayStrip,
  rowLook,
  SHOWN_ONLY_ON,
} from "./canvas.js";
import { closestPlace, findPlace, findPlaces, place } from "./editor-places.js";
import type { EditorFocus } from "./focus.js";
import { roomFor, scaleOf } from "./geometry.js";
import { ICONS } from "./icons.js";
import { keyLabel, keysInWords } from "./key-map.js";
import type { PanelApi } from "./panel-api.js";
import { selectedRowPosition } from "./positions.js";
import { renderThumbnail } from "./row-thumbnail.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import { styleProperties } from "./style-properties.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * The Rows list, beside the Canvas in Edit: each Row as a small picture, to
 * select, drag or move with Alt+↑ and Alt+↓, and a + that adds an empty Row.
 * Collapsed, each Row is its number.
 */

/** A picture's width in the Rows sheet on a phone. */
const SHEET_PICTURE_WIDTH_PX = 72;

/** The expanded list's width, and the collapsed one's. */
export const ROWS_LIST_WIDTH_PX = 232;
export const ROWS_LIST_COLLAPSED_WIDTH_PX = 52;

/**
 * A picture's width: the list's, less its sides and the Row's number. The
 * Row is drawn at the email's width and scaled down to it. When `saveRow`
 * offers a Save Row button beside each Row, the card narrows to make room.
 */
const PICTURE_WIDTH_PX = 184;
const PICTURE_WIDTH_WITH_SAVE_PX = 150;

export interface RowsListState {
  /**
   * Whether the person expanded the list, or collapsed it, once they have.
   * Until then, it's expanded where it fits, as the element decides.
   */
  expanded: boolean | undefined;
  /** Whether the + has its layouts open. */
  addOpen: boolean;
}

interface RowsListHost {
  focus: Pick<EditorFocus, "focusWhenRendered">;
  requestUpdate: () => void;
}

export const createRowsList = ({ focus, requestUpdate }: RowsListHost) => {
  let expanded: boolean | undefined;
  let addOpen = false;
  /**
   * Each text Block's picture, drawn again only once its text changes, and
   * kept in its place in the list, rather than drawn on every update.
   */
  // By its text as JSON, as each update's email is a new copy.
  const texts = new Map<string, { content: string; element: HTMLElement }>();

  const closeAdd = (returnFocus: boolean) => {
    if (!addOpen) {
      return;
    }
    addOpen = false;
    if (returnFocus) {
      focus.focusWhenRendered({ action: "add-row", on: "rowsList" });
    }
    requestUpdate();
  };

  return {
    closeAdd,

    /** A new email: its Blocks are another email's. */
    forget() {
      texts.clear();
      addOpen = false;
    },

    /** Drops cached text pictures for Blocks no longer in the email. */
    prune(liveBlockIds: ReadonlySet<string>) {
      for (const blockId of texts.keys()) {
        if (!liveBlockIds.has(blockId)) {
          texts.delete(blockId);
        }
      }
    },

    textPicture(block: Extract<Block, { type: "heading" | "text" }>) {
      const made = texts.get(block.id);
      const content = JSON.stringify(block.props.content);
      if (made?.content === content) {
        return made.element;
      }
      const element = drawText(block);
      texts.set(block.id, { content, element });
      return element;
    },

    /** The layouts close once focus leaves them and their +. */
    onFocusout({ relatedTarget }: FocusEvent) {
      if (
        addOpen &&
        relatedTarget instanceof Element &&
        !closestPlace(relatedTarget, "rowsAdd") &&
        (relatedTarget as HTMLElement).dataset.action !== "add-row"
      ) {
        closeAdd(false);
      }
    },

    /** A press anywhere but the layouts and their + closes them. */
    onPointerdown({ target }: PointerEvent) {
      if (
        addOpen &&
        target instanceof Element &&
        !closestPlace(target, "rowsAdd") &&
        target.closest<HTMLElement>("[data-action]")?.dataset.action !==
          "add-row"
      ) {
        closeAdd(false);
      }
    },

    /** Opens the layouts, with focus on the first, or closes them. */
    toggleAdd(fromKeyboard: boolean) {
      if (addOpen) {
        closeAdd(true);
        return;
      }
      addOpen = true;
      focus.focusWhenRendered(
        { action: "layout", on: "rowsList" },
        { focusVisible: fromKeyboard }
      );
    },

    /** Expands the list, or collapses it, and it stays so while the element lives. */
    toggleExpanded(isExpanded: boolean, fromKeyboard: boolean) {
      expanded = !isExpanded;
      addOpen = false;
      focus.focusWhenRendered(
        { action: "toggle-rows", on: "rowsList" },
        { focusVisible: fromKeyboard }
      );
    },

    get state(): RowsListState {
      return { addOpen, expanded };
    },
  };
};

/**
 * Places the +'s layouts beside it, level with its top, and moves them up as
 * far as they need to fit the room the editor has, as frame l09 draws them and
 * as Style's color popover is placed. Where there's less room than they need,
 * such as with many Saved Rows in a short window, they scroll. Measured after
 * each update, before the page is painted, so they're never drawn elsewhere
 * first.
 */
export const placeRowsAdd = (root: ShadowRoot) => {
  const popover = findPlace(root, "rowsAdd");
  const anchor = popover?.parentElement;
  if (!(popover && anchor)) {
    return;
  }
  const gap = 8;
  const box = anchor.getBoundingClientRect();
  const editor = closestPlace(anchor, "editor");
  const scaleY =
    editor instanceof HTMLElement
      ? scaleOf(editor.getBoundingClientRect().height, editor.offsetHeight)
      : scaleOf(box.height, anchor.offsetHeight);
  const room = roomFor(anchor, scaleY);
  const screenGap = gap * scaleY;
  const screenMaxHeight = Math.max(0, room.bottom - room.top - 2 * screenGap);
  const height = Math.min(popover.scrollHeight * scaleY, screenMaxHeight);
  const top = Math.max(
    room.top + screenGap,
    Math.min(box.top, room.bottom - screenGap - height)
  );
  popover.style.maxHeight = `${screenMaxHeight / scaleY}px`;
  popover.style.insetBlockStart = `${(top - box.top) / scaleY}px`;
};

/**
 * Sizes each picture's card to its Row as it's drawn, scaled down, and keeps
 * the current Row in view in the list. A ResizeObserver reports before the
 * page is painted, so a card is never drawn at a guessed height, and again as
 * the Row's images load.
 */
/** From the picture's own height and scale, as its box on screen also has the host's scale. */
const sizeRowCard = (target: Element) => {
  const card = target.parentElement;
  if (!(card && target instanceof HTMLElement && target.isConnected)) {
    return;
  }
  const scale = Number(getComputedStyle(target).scale);
  const next = `${target.offsetHeight * (Number.isFinite(scale) ? scale : 1)}px`;
  if (card.style.height !== next) {
    card.style.height = next;
  }
};

export const createRowPictures = (root: ShadowRoot) => {
  const observed = new Set<Element>();
  const pending = new Set<HTMLElement>();
  let frame = 0;
  let shownRowId: string | undefined;
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (target instanceof HTMLElement) {
        pending.add(target);
      }
    }
    if (frame === 0 && pending.size > 0) {
      // Deferred a frame so growing a card never triggers a ResizeObserver loop
      // error on the shallower `<mailquilt-editor>` host observer (notably in WebKit).
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const target of pending) {
          sizeRowCard(target);
        }
        pending.clear();
      });
    }
  });
  return {
    destroy: () => {
      cancelAnimationFrame(frame);
      frame = 0;
      pending.clear();
      sizes.disconnect();
    },

    /** After an update: new pictures, and the current Row if it changed. */
    sync() {
      // Not those gone with their Row, or a list collapsed, kept no longer.
      for (const picture of observed) {
        if (!picture.isConnected) {
          observed.delete(picture);
          sizes.unobserve(picture);
        }
      }
      for (const picture of findPlaces(root, "rowPicture")) {
        if (!observed.has(picture)) {
          observed.add(picture);
          sizeRowCard(picture);
          sizes.observe(picture);
        }
      }
      const [items] = findPlaces(root, "rowsItems");
      const current = items?.querySelector<HTMLElement>(
        '[aria-current="true"]'
      );
      const rowId = current?.dataset.rowId;
      if (!(items && current) || rowId === shownRowId) {
        shownRowId = rowId;
        return;
      }
      shownRowId = rowId;
      // The list's own scroll, as scrolling the item into view would scroll
      // the page and the Shell too.
      const scroller = items.parentElement;
      if (scroller) {
        const view = scroller.getBoundingClientRect();
        const scaleY = scaleOf(view.height, scroller.offsetHeight);
        const box = current.getBoundingClientRect();
        if (box.top < view.top) {
          scroller.scrollTop -= (view.top - box.top) / scaleY;
        } else if (box.bottom > view.bottom) {
          scroller.scrollTop += (box.bottom - view.bottom) / scaleY;
        }
      }
    },
  };
};

export const rowsListStyles = css`
  /* Studio v2 Floating Rows Drawer beside the left icon rail. */
  .rows-dock {
    flex: 0 0 ${ROWS_LIST_WIDTH_PX}px;
    min-width: 0;
    padding-block: var(--_mq-float-gap);
    padding-inline: var(--mq-space-2) 0;
    position: relative;
  }

  .rows-list {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    pointer-events: auto;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
  }

  /* Floating over the canvas's left edge when viewport is narrower. */
  .rows-dock.floating {
    flex: 0 0 0;
    inset-block: 0;
    inset-inline-start: calc(var(--_mq-left-rail-dock) + var(--mq-space-2));
    padding: var(--_mq-float-gap) 0;
    pointer-events: none;
    position: absolute;
    width: ${ROWS_LIST_WIDTH_PX}px;
    z-index: var(--_mq-layer-top-bar);
  }

  .rows-dock.floating .rows-list {
    max-height: calc(
      min(
          var(--_mq-panel-height),
          var(--_mq-editor-height, 100dvh) - var(--_mq-top-bar-height)
        ) -
        2 * var(--_mq-float-gap)
    );
    transform-origin: top var(--_mq-origin-start, left);
  }

  @media (prefers-reduced-motion: no-preference) {
    .rows-dock.floating .rows-list,
    .rows-add {
      animation: rows-pop-in 150ms var(--_mq-ease-out);
    }
  }

  @keyframes rows-pop-in {
    from {
      opacity: 0;
      transform: scale(0.97);
    }
  }

  /* Docked chrome: flush vertical panel beside the left rail (except when floating). */
  :host([chrome="docked"]) .rows-dock:not(.floating) {
    background: var(--_mq-surface-card);
    border-inline-end: 1px solid var(--mq-color-border);
    padding: 0;
  }

  :host([chrome="docked"]) .rows-dock:not(.floating) .rows-list {
    border-radius: 0;
    box-shadow: none;
    max-height: var(--_mq-panel-height);
    top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
  }

  :host([chrome="docked"]) .rows-dock:not(.floating) .rows-head {
    border-radius: 0;
  }

  .rows-list[data-adding] {
    z-index: var(--_mq-layer-top-bar);
  }

  .rows-head {
    align-items: center;
    background: var(--_mq-surface-card-head);
    border-block-end: 1px solid var(--_mq-hairline);
    border-radius: var(--mq-radius-large) var(--mq-radius-large) 0 0;
    display: flex;
    gap: var(--mq-space-1);
    min-height: 44px;
    padding-block: 8px;
    padding-inline: 14px 10px;
    position: relative;
  }

  /* Open or not, it's a plain button, as the accent marks the current Row. */
  .rows-toggle[aria-expanded="true"]:not(:hover) {
    background: none;
    box-shadow: none;
    color: var(--mq-color-text-muted);
  }

  .rows-title {
    flex: 1;
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0;
  }

  .rows-count {
    color: var(--mq-color-text-muted);
    font-weight: 500;
    margin-inline-start: var(--mq-space-1);
  }

  .rows-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .rows-items {
    display: grid;
    gap: var(--mq-space-3);
    padding: var(--mq-space-3) var(--mq-space-3) var(--mq-space-4);
    position: relative;
  }

  /* When Save Row is offered, each Row pairs its thumbnail with a quiet bookmark button. */
  .rows-entry {
    align-items: start;
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, 1fr) 26px;
  }

  .rows-save-btn {
    height: 26px;
    width: 26px;
  }

  .rows-save-btn .icon {
    height: 14px;
    width: 14px;
  }

  /* A Row: its number, and its picture. */
  .rows-item {
    align-items: start;
    background: none;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: grab;
    display: grid;
    font: 500 var(--_mq-font-size-tag) / 1 var(--mq-font-family);
    gap: var(--mq-space-2);
    grid-template-columns: 16px minmax(0, 1fr);
    padding: 0;
    position: relative;
    text-align: end;
    /* A touch that goes up or down scrolls the list, and one sideways drags. */
    touch-action: pan-y;
    -webkit-user-select: none;
    user-select: none;
  }

  .rows-item:active {
    cursor: grabbing;
  }

  .rows-number {
    font-variant-numeric: tabular-nums;
    padding-block-start: var(--mq-space-1);
  }

  /* The number's cell, which the grip covers without changing its height. */
  .rows-item > .rows-number,
  .rows-item > .rows-grip {
    grid-column: 1;
    grid-row: 1;
  }

  .rows-item[aria-current="true"] .rows-number {
    color: var(--mq-color-text);
    font-weight: 600;
  }

  /* Under the pointer, the grip that drags it takes the number's place. */
  .rows-grip {
    align-items: center;
    background: var(--mq-color-surface);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow-small);
    display: none;
    height: 24px;
    justify-content: center;
    position: absolute;
    width: 16px;
  }

  .rows-grip .icon {
    height: 14px;
    width: 14px;
  }

  @media (hover: hover) {
    .rows-item:hover .rows-number {
      visibility: hidden;
    }

    .rows-item:hover .rows-grip {
      display: flex;
    }
  }

  .rows-card {
    background: var(--_mq-email-background);
    border-radius: var(--mq-radius-small);
    box-shadow: 0 0 0 1px var(--mq-color-border);
    direction: ltr;
    display: block;
    min-height: 18px;
    overflow: hidden;
    position: relative;
    transition: box-shadow 120ms;
  }

  @media (hover: hover) and (pointer: fine) {
    .rows-item:hover .rows-card {
      box-shadow: 0 0 0 1px var(--mq-color-border-strong);
    }
  }

  .rows-item[aria-current="true"] .rows-card {
    box-shadow:
      0 0 0 2px var(--mq-color-surface),
      0 0 0 4px var(--mq-color-accent);
  }

  /* The ring is the card's, so it's on the picture, not around the number. */
  .ui .rows-item:focus-visible {
    outline: none;
  }

  /*
   * Keyboard focus is a ring further out than the current Row's, so a Row
   * with focus and the current Row are told apart, and one that's both has
   * both.
   */
  .rows-item:focus-visible .rows-card {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 5px;
  }

  /* The Row as it's drawn, at the email's width, scaled to the card. */
  .rows-picture {
    color: ${unsafeCSS(EMAIL_LOOK.color)};
    display: block;
    font-family: var(--_mq-email-font);
    font-size: ${unsafeCSS(EMAIL_LOOK.fontSize)};
    line-height: ${unsafeCSS(EMAIL_LOOK.lineHeight)};
    pointer-events: none;
    scale: var(--_mq-picture-scale);
    text-align: start;
    transform-origin: 0 0;
    width: var(--_mq-email-width);
  }

  .rows-picture .picture-row {
    display: flex;
  }

  .rows-picture .picture-column {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .rows-picture .picture-column-box {
    box-sizing: border-box;
    display: block;
    min-width: 0;
  }

  .rows-picture .picture-block {
    position: relative;
  }

  /* An empty Column, as its placeholder is drawn on the email. */
  .rows-picture .picture-column.empty {
    min-height: 112px;
    padding: var(--mq-space-2);
  }

  .rows-picture .picture-column.empty > .picture-column-box {
    display: flex;
    flex: 1;
  }

  .rows-picture .picture-column.empty > .picture-column-box::before {
    border: 1.5px dashed var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    content: "";
    display: block;
    flex: 1;
    min-height: 96px;
  }

  /* What's dragged stays in its place, faded, while its picture moves. */
  .rows-item[data-drag-source] {
    opacity: 0.3;
  }

  .rows-card[data-drag-ghost] {
    box-shadow: var(--mq-shadow);
  }

  /* That it shows on one device only, on its picture, or beside its number. */
  .rows-badge {
    align-items: center;
    background: var(--mq-color-text);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-surface);
    display: flex;
    height: 20px;
    inset-block-start: var(--mq-space-1);
    inset-inline-end: var(--mq-space-1);
    justify-content: center;
    position: absolute;
    width: 20px;
  }

  .rows-badge .icon {
    height: 12px;
    width: 12px;
  }

  /* Where a dragged Row would land. */
  .rows-drop {
    background: var(--mq-color-accent);
    border-radius: 2px;
    height: 2px;
    inset-inline: calc(var(--mq-space-3) + 24px) var(--mq-space-3);
    margin-block-start: -1px;
    pointer-events: none;
    position: absolute;
  }

  .rows-drop::before {
    background: var(--mq-color-accent);
    border-radius: 50%;
    content: "";
    height: 8px;
    inset-inline-start: -4px;
    position: absolute;
    top: -3px;
    width: 8px;
  }

  @media (forced-colors: active) {
    .rows-card {
      border: 1px solid CanvasText;
    }

    .rows-item[aria-current="true"] .rows-card,
    .rows-number-button[aria-current="true"] {
      border: 2px solid Highlight;
    }

    .rows-sheet-row:has(> [aria-current="true"]) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    .rows-drop,
    .rows-drop::before {
      background: CanvasText;
      forced-color-adjust: none;
    }
  }

  .rows-none {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin: 0;
    padding: var(--mq-space-5) var(--mq-space-4);
    text-align: center;
  }

  .rows-none strong {
    color: var(--mq-color-text);
    display: block;
    font-size: var(--mq-font-size);
    font-weight: 500;
    margin-block-end: var(--mq-space-1);
  }

  /* Collapsed: each Row is its number. */
  .rows-list.collapsed {
    align-items: center;
    padding-block: var(--mq-space-3);
  }

  .rows-list.collapsed .rows-items {
    gap: var(--mq-space-1);
    justify-items: center;
    padding: 0;
  }

  .rows-list.collapsed .rows-scroll {
    align-self: stretch;
  }

  .rows-rule {
    background: var(--mq-color-border);
    height: 1px;
    margin: var(--mq-space-1) 0;
    width: 18px;
  }

  .rows-number-button {
    align-items: center;
    background: none;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    font-variant-numeric: tabular-nums;
    height: 30px;
    justify-content: center;
    position: relative;
    width: 30px;
  }

  @media (hover: hover) and (pointer: fine) {
    .rows-number-button:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .rows-number-button[aria-current="true"] {
    background: var(--mq-color-accent-soft);
    color: var(--mq-color-accent-strong);
    font-weight: 600;
  }

  .rows-number-badge {
    inset-block-start: -1px;
    inset-inline-end: -1px;
    line-height: 0;
    position: absolute;
  }

  .rows-number-button .icon {
    color: var(--mq-color-text-muted);
    height: 11px;
    width: 11px;
  }

  .rows-list.collapsed .rows-add-button {
    margin-block-start: var(--mq-space-1);
  }

  /* The +'s layouts, beside it. */
  .rows-add {
    background: var(--mq-color-surface);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    color: var(--mq-color-text);
    inset-block-start: 0;
    inset-inline-start: calc(100% + var(--mq-space-2));
    /* Placed by placeRowsAdd, which also sets its height where it must scroll. */
    overflow-y: auto;
    padding: var(--mq-space-3);
    position: absolute;
    transform-origin: top var(--_mq-origin-start, left);
    width: 300px;
    z-index: var(--_mq-layer-selection-bar);
  }

  /* Wider for two Saved Rows across, as frame l03-add-row draws it. */
  .rows-add.saved {
    width: 360px;
  }

  .rows-add-anchor {
    position: relative;
  }

  .rows-add h3 {
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    margin: 0 0 var(--mq-space-2);
  }

  .rows-add .saved-rows-title {
    margin-block-start: var(--mq-space-4);
  }

  .rows-add-foot {
    border-block-start: 1px solid var(--mq-color-border);
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin: var(--mq-space-3) 0 0;
    padding-block-start: var(--mq-space-2);
    text-align: center;
  }

  /*
   * On a phone, the Rows list is a sheet from the top bar's menu, as frame
   * p14 draws it: each Row's number, picture and Blocks, and buttons to move
   * it, as there's no Alt+↑ or dragging there.
   */
  .rows-sheet-items {
    display: flex;
    flex-direction: column;
    gap: 2px;
    list-style: none;
    margin: 0 calc(-1 * var(--mq-space-2)) var(--mq-space-3);
    padding: 0;
  }

  .rows-sheet-row {
    align-items: center;
    border-radius: var(--mq-radius);
    display: flex;
    gap: var(--mq-space-1);
    padding-inline-end: var(--mq-space-1);
  }

  .rows-sheet-row:has(> [aria-current="true"]) {
    background: var(--mq-color-accent-soft);
  }

  .rows-sheet-select {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius);
    cursor: pointer;
    display: grid;
    flex: 1;
    gap: var(--mq-space-3);
    grid-template-columns: 20px ${unsafeCSS(SHEET_PICTURE_WIDTH_PX)}px minmax(
        0,
        1fr
      );
    min-height: 52px;
    min-width: 0;
    padding: var(--mq-space-1) var(--mq-space-2);
    position: relative;
    text-align: start;
  }

  .rows-sheet-select .rows-number {
    color: var(--mq-color-text-muted);
    text-align: center;
  }

  .rows-sheet-words {
    display: flex;
    flex-direction: column;
    font-size: var(--_mq-font-size-sheet-title);
    min-width: 0;
  }

  .rows-sheet-words > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rows-sheet-words .shown-on {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size);
  }

  .rows-sheet-row .icon-button {
    height: 44px;
    width: 36px;
  }

  .rows-sheet-add {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    height: 44px;
    justify-content: center;
    width: 100%;
  }

  .rows-sheet .rows-none {
    margin: 0 0 var(--mq-space-3);
  }
`;

/** What a Row's picture is drawn with, besides the Row. */
export interface PictureContext {
  api: PanelApi;
  /** A text Block's picture, as `createRowsList`'s `textPicture` makes it. */
  textPicture: (
    block: Extract<Block, { type: "heading" | "text" }>
  ) => HTMLElement;
  emailLang: string;
  failedImages: ReadonlySet<string>;
  socialIconsUrl: string | undefined;
}

/**
 * A text as its schema draws it, without its editor: no cursor, nothing to
 * type in, and no focus.
 */
export const drawText = (
  block: Extract<Block, { type: "heading" | "text" }>
) => {
  const { schema } = BLOCK_VIEWS[block.type].text;
  const element = document.createElement("div");
  element.className = "ProseMirror";
  element.dataset.testid = "picture-text";
  element.append(
    DOMSerializer.fromSchema(schema).serializeFragment(
      schema.nodeFromJSON(block.props.content).content
    )
  );
  return element;
};

/**
 * A Block in a Row's picture, or where it isn't on the device being viewed,
 * its strip, so the list marks it however the Canvas shows it.
 */
const renderPictureBlock = (
  block: Block,
  context: PictureContext,
  style: EmailStyle
) => {
  if (isHiddenOn(block, context.api.device)) {
    const box = blockBoxStyles(block);
    return html`<div
      class="block"
      style=${styleProperties({
        "--_mq-strip-left": box["padding-left"],
        "--_mq-strip-right": box["padding-right"],
      })}
    >
      ${renderAwayStrip(
        block,
        blockTypeName(block.type, context.api.text),
        context.api
      )}
    </div>`;
  }
  return html`<div
    class="picture-block"
    data-testid="picture-block"
    style=${styleProperties(blockLook(block, style))}
  >
    ${
      hasRichText(block)
        ? context.textPicture(block)
        : renderBlockContent(block, {
            failedImages: context.failedImages,
            lang: context.emailLang,
            onImageError: () => {
              // The Canvas hears an image that fails, as it shows the same one.
            },
            socialIconsUrl: context.socialIconsUrl,
            style,
            text: context.api.text,
            uploading: false,
            addingPlay: false,
          })
    }
  </div>`;
};

/**
 * A Row's Columns and Blocks as the Canvas draws them on a desktop, with their
 * desktop values, in the Phone view too.
 */
const renderPictureRow = (row: Row, context: PictureContext) => {
  const style = context.api.email.settings.style ?? {};
  return html`
    <span class="picture-row" style=${styleProperties(rowLook(row, style))}>
      ${row.columns.map(
        (column) => html`
          <span
            class=${column.blocks.length === 0 ? "picture-column empty" : "picture-column"}
            data-testid="picture-column"
            style=${styleProperties(columnFrameLook(column))}
          >
            <span
              class="picture-column-box"
              data-testid="picture-column-box"
              style=${styleProperties(columnBoxLook(column))}
            >
              ${column.blocks.map((block) =>
                renderPictureBlock(block, context, style)
              )}
            </span>
          </span>
        `
      )}
    </span>
  `;
};

/** A Row as the Canvas draws it, but nothing in it to press or reach. */
const renderPicture = (row: Row, context: PictureContext) => html`
  <span class="rows-card" data-testid="rows-card">
    <span
      aria-hidden="true"
      class="rows-picture"
      data-place=${place("rowPicture")}
      data-testid="rows-picture"
      inert
    >
      ${renderPictureRow(row, context)}
    </span>
    ${renderShownOnBadge(row, "rows-badge", context.api)}
  </span>
`;

/**
 * The whole of `context.api.email` as the Canvas draws it, at its width, to
 * scale with `--_mq-picture-scale`, such as a Starter email on its card.
 */
export const renderEmailPicture = (context: PictureContext) => {
  const { settings } = context.api.email;
  return html`
    <span
      aria-hidden="true"
      class="rows-picture"
      inert
      style=${styleProperties({
        "--_mq-email-font": settings.fontFamily,
        "--_mq-email-width": `${settings.width}px`,
        "background-color": settings.backgroundColor,
      })}
    >
      ${context.api.email.rows.map((row) => renderPictureRow(row, context))}
    </span>
  `;
};

/** A badge for a Row that shows on one device: "Desktop only" or "Phones only". */
const renderShownOnBadge = (row: Row, className: string, api: PanelApi) => {
  const { showOn } = row.props;
  return showOn === undefined
    ? nothing
    : html`<span
        aria-hidden="true"
        class=${className}
        data-testid="rows-badge"
        data-tooltip=${api.text(SHOWN_ONLY_ON[showOn].words)}
        >${SHOWN_ONLY_ON[showOn].icon}</span
      >`;
};

/** The names of a Row's Blocks, such as "Heading, Text, Button", or none for a Row without any. */
const blockNames = (row: Row, text: Text) => {
  const types = row.columns.flatMap(({ blocks }) =>
    blocks.map(({ type }) => blockTypeName(type, text))
  );
  return types.length === 0
    ? undefined
    : new Intl.ListFormat(text("language"), {
        style: "short",
        type: "unit",
      }).format(types);
};

/** "Row 3 of 6: Heading, Text, Button", and where it shows if not everywhere. */
const rowName = (
  row: Row,
  index: number,
  count: number,
  api: PanelApi,
  emptyLabel = api.text("rows.noBlocks")
) => {
  const { text } = api;
  const blocks = blockNames(row, text) ?? emptyLabel;
  const values = { blocks, count, position: index + 1 };
  const { showOn } = row.props;
  return showOn === undefined
    ? text("rows.item", values)
    : text("rows.itemShownOn", {
        ...values,
        words: text(SHOWN_ONLY_ON[showOn].words),
      });
};

/** "Row 3 of 6 (Alt+↑ or Alt+↓ to move)", for keyboard focus. */
const moveTooltip = (index: number, count: number, api: PanelApi) => {
  const { text } = api;
  const keys = (direction: "down" | "up") =>
    keysInWords(keyLabel("rowsItems", "moveRow", { direction }).keys, text);
  return text("rows.moveKeys", {
    count,
    down: keys("down"),
    position: index + 1,
    up: keys("up"),
  });
};

/** The Row that what's selected is in, if anything is. */
const currentRow = (api: PanelApi) =>
  selectedRowPosition(api.email, {
    blockId: api.selectedBlock?.block.id,
    columnId: api.selectedColumn?.column.id,
    rowId: api.selectedRow?.row.id,
  });

/** The + button that opens the Row layouts popover. */
const renderAddButton = (api: PanelApi, open: boolean) => {
  const { text } = api;
  return html`
    <button
      aria-expanded=${open ? "true" : "false"}
      aria-haspopup="dialog"
      aria-label=${text("rows.add")}
      class="icon-button rows-add-button"
      data-action="add-row"
      data-tooltip=${text("rows.add")}
      type="button"
      @click=${({ detail }: MouseEvent) => api.toggleRowsAdd(detail === 0)}
    >
      ${ICONS.plus}
    </button>
  `;
};

const renderAddPopover = (api: PanelApi) => {
  const { text } = api;
  const current = currentRow(api);
  return html`
    <div
      aria-label=${text("rows.add")}
      class=${api.savedRows.length > 0 ? "ui rows-add saved" : "ui rows-add"}
      data-place=${place("rowsAdd")}
      data-testid="rows-add"
      role="dialog"
    >
      <h3>${text("rows.emptyRow")}</h3>
      <div
        aria-label=${text("rows.emptyRow")}
        class="add-tiles layouts"
        role="group"
      >
        ${ROW_LAYOUTS.map(
          (layout, index) => html`
            <button
              aria-label=${text("add.addLayout", { layout })}
              class="add-tile"
              data-action=${index === 0 ? "layout" : nothing}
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
      ${
        api.savedRows.length > 0
          ? renderSavedRows(api, api.savedRows, false)
          : nothing
      }
      <p class="rows-add-foot">
        ${
          current
            ? text("rows.addsBelow", { row: current.rowIndex + 1 })
            : text("rows.addsAtEnd")
        }
      </p>
    </div>
  `;
};

/** The + and its layouts, anchored to itself when collapsed. */
const renderAdd = (api: PanelApi, open: boolean) => html`
  <span class="rows-add-anchor">
    ${renderAddButton(api, open)} ${open ? renderAddPopover(api) : nothing}
  </span>
`;

const renderToggle = (api: PanelApi, expanded: boolean) => {
  const label = api.text(expanded ? "rows.collapse" : "rows.expand");
  return html`
    <button
      aria-expanded=${expanded ? "true" : "false"}
      aria-label=${label}
      class="icon-button rows-toggle"
      data-action="toggle-rows"
      data-tooltip=${label}
      type="button"
      @click=${({ detail }: MouseEvent) =>
        api.toggleRowsList(expanded, detail === 0)}
    >
      ${expanded ? ICONS.close : ICONS.rows}
    </button>
  `;
};

/**
 * Each Row, one stop for Tab, with arrow keys between them: the current Row,
 * or else the first. Each is also what a drag picks up, expanded.
 */
const renderItems = (
  api: PanelApi,
  expanded: boolean,
  context: PictureContext
) => {
  const { rows } = api.email;
  const current = currentRow(api)?.row.id;
  const stop = rows.some(({ id }) => id === current) ? current : rows[0]?.id;
  return html`
    <div
      aria-label=${api.text("rows.list")}
      class="rows-items"
      data-place=${place("rowsItems")}
      data-testid="rows-items"
      role="group"
    >
      ${repeat(
        rows,
        (row) => row.id,
        (row, index) => {
          const name = rowName(row, index, rows.length, api);
          const shared = {
            current: row.id === current ? "true" : nothing,
            tabindex: row.id === stop ? "0" : "-1",
            tooltip: moveTooltip(index, rows.length, api),
          };
          if (!expanded) {
            return html`
              <button
                aria-current=${shared.current}
                class="rows-number-button"
                data-row-id=${row.id}
                data-testid="rows-item"
                data-tooltip=${shared.tooltip}
                data-tooltip-on="focus"
                data-tooltip-side="end"
                tabindex=${shared.tabindex}
                type="button"
                @click=${({ detail }: MouseEvent) =>
                  api.selectRowInList(row.id, detail === 0)}
              >
                <span class="visually-hidden">${name}</span>
                <span aria-hidden="true">${index + 1}</span
                >${renderShownOnBadge(row, "rows-number-badge", api)}
              </button>
            `;
          }
          const itemButton = html`
            <button
              aria-current=${shared.current}
              class="rows-item"
              data-row-id=${row.id}
              data-testid="rows-item"
              data-tooltip=${shared.tooltip}
              data-tooltip-on="focus"
              data-tooltip-side="end"
              tabindex=${shared.tabindex}
              type="button"
              @click=${({ detail }: MouseEvent) =>
                api.selectRowInList(row.id, detail === 0)}
            >
              <span class="visually-hidden">${name}</span>
              <span aria-hidden="true" class="rows-number">${index + 1}</span>
              <span aria-hidden="true" class="rows-grip">${ICONS.grip}</span>
              ${renderPicture(row, context)}
            </button>
          `;
          if (!api.saveRow) {
            return itemButton;
          }
          const saveOpen =
            api.saveRow.state?.source === "rowsList" &&
            api.saveRow.state.rowId === row.id;
          return html`
            <div class="rows-entry">
              ${itemButton}
              <button
                aria-expanded=${saveOpen ? "true" : "false"}
                aria-haspopup="dialog"
                aria-label=${api.text("saveRow.rowButton", {
                  position: index + 1,
                })}
                class="icon-button rows-save-btn"
                data-action="rows-save-row"
                data-place=${place("rowsSaveButton")}
                data-save-row-id=${row.id}
                data-tooltip=${api.text("saveRow.action")}
                tabindex="-1"
                type="button"
                @click=${({ detail }: MouseEvent) =>
                  api.saveRow?.open(row.id, "rowsList", detail === 0)}
              >
                ${ICONS.bookmark}
              </button>
            </div>
          `;
        }
      )}
      <div
        class="rows-drop"
        data-place=${place("rowsDropIndicator")}
        data-testid="rows-drop"
        hidden
      ></div>
    </div>
  `;
};

/**
 * The Rows list, expanded or collapsed. Expanded where it doesn't fit beside
 * the email, it's over the Canvas's start, and the collapsed list's room is
 * kept for it, so the email doesn't move.
 */
export const renderRowsList = (
  api: PanelApi,
  shape: {
    expanded: boolean;
    floating: boolean;
    /** The email's width on the Canvas, its background and its font. */
    email: { background: string; font: string; width: number };
  },
  context: Omit<PictureContext, "api">
) => {
  const { text } = api;
  const { email, expanded, floating } = shape;
  const { rows } = api.email;
  const open = api.rowsList.addOpen;
  const pictures = { ...context, api };
  return html`
    <div
      class=${floating ? "rows-dock floating" : "rows-dock"}
      ?data-floating=${floating}
      data-testid="rows-dock"
      style=${styleProperties({
        "--_mq-email-background": email.background,
        "--_mq-email-font": email.font,
        "--_mq-picture-scale": String(
          (api.saveRow ? PICTURE_WIDTH_WITH_SAVE_PX : PICTURE_WIDTH_PX) /
            email.width
        ),
        "--_mq-rows-width": `${
          expanded ? ROWS_LIST_WIDTH_PX : ROWS_LIST_COLLAPSED_WIDTH_PX
        }px`,
      })}
    >
      <section
        aria-label=${text("rows.list")}
        class=${expanded ? "ui rows-list" : "ui rows-list collapsed"}
        data-place=${place("rowsList")}
        data-testid="rows-list"
        part="rows-list"
        ?data-adding=${open}
      >
        ${
          expanded
            ? html`
                <div class="rows-head">
                  <h2 class="rows-title">
                    ${text("rows.list")}<span
                      aria-hidden="true"
                      class="rows-count"
                      >${rows.length}</span
                    >
                  </h2>
                  ${renderAddButton(api, open)} ${renderToggle(api, true)}
                  ${open ? renderAddPopover(api) : nothing}
                </div>
                <div class="rows-scroll thin-scrollbar">
                  ${
                    rows.length === 0
                      ? html`<p class="rows-none">
                          <strong>${text("rows.none")}</strong>
                          ${text("rows.noneHint")}
                        </p>`
                      : renderItems(api, true, pictures)
                  }
                </div>
              `
            : html`
                ${renderToggle(api, false)}
                <span aria-hidden="true" class="rows-rule"></span>
                <div class="rows-scroll thin-scrollbar">
                  ${renderItems(api, false, pictures)}
                </div>
                ${renderAdd(api, open)}
              `
        }
      </section>
    </div>
  `;
};

/**
 * On a phone, the Rows list as a sheet, from the top bar's menu: a Row is
 * selected by its line, which closes the sheet, and moved by its arrows, and
 * "Add a Row" opens the Add sheet, which has the empty Rows.
 */
export const renderRowsSheet = (
  api: PanelApi,
  email: { background: string; font: string; width: number },
  context: Omit<PictureContext, "api">,
  events: {
    addRow: (fromKeyboard: boolean) => void;
    close: () => void;
    /** Moves a Row one step, keeping focus with it. */
    move: (rowId: string, direction: "down" | "up") => void;
    select: (rowId: string, fromKeyboard: boolean) => void;
  }
) => {
  const { text } = api;
  const { rows } = api.email;
  const current = currentRow(api)?.row.id;
  const pictures = { ...context, api };
  const titleId = "rows-sheet-title";
  return renderSheet({
    body: html`
      ${
        rows.length === 0
          ? html`<p class="rows-none">
              <strong>${text("rows.none")}</strong>
            </p>`
          : html`<ol class="rows-sheet-items">
              ${repeat(
                rows,
                (row) => row.id,
                (row, index) => {
                  const { showOn } = row.props;
                  const move = (direction: "down" | "up") => {
                    const off =
                      direction === "up"
                        ? index === 0
                        : index === rows.length - 1;
                    return html`
                      <button
                        aria-label=${text(
                          direction === "up" ? "rows.moveUp" : "rows.moveDown",
                          { count: rows.length, position: index + 1 }
                        )}
                        class="icon-button"
                        data-move=${direction}
                        ?disabled=${off}
                        type="button"
                        @click=${() => events.move(row.id, direction)}
                      >
                        ${ICONS[direction]}
                      </button>
                    `;
                  };
                  return html`
                    <li class="rows-sheet-row" data-row-id=${row.id}>
                      <button
                        aria-current=${row.id === current ? "true" : nothing}
                        class="rows-sheet-select"
                        data-action="select-row"
                        type="button"
                        @click=${({ detail }: MouseEvent) =>
                          events.select(row.id, detail === 0)}
                      >
                        <span class="visually-hidden"
                          >${rowName(
                            row,
                            index,
                            rows.length,
                            api,
                            text("rows.emptyRow")
                          )}</span
                        >
                        <span aria-hidden="true" class="rows-number"
                          >${index + 1}</span
                        >
                        ${renderPicture(row, pictures)}
                        <span aria-hidden="true" class="rows-sheet-words">
                          <span
                            >${blockNames(row, text) ?? text("rows.emptyRow")}</span
                          >
                          ${
                            showOn === undefined
                              ? nothing
                              : html`<span class="shown-on"
                                  >${text(SHOWN_ONLY_ON[showOn].words)}</span
                                >`
                          }
                        </span>
                      </button>
                      ${
                        api.saveRow
                          ? html`
                              <button
                                aria-expanded=${
                                  api.saveRow.state?.source === "rowsSheet" &&
                                  api.saveRow.state.rowId === row.id
                                    ? "true"
                                    : "false"
                                }
                                aria-haspopup="dialog"
                                aria-label=${text("saveRow.rowButton", {
                                  position: index + 1,
                                })}
                                class="icon-button"
                                data-action="rows-save-row"
                                data-save-row-id=${row.id}
                                type="button"
                                @click=${({ detail }: MouseEvent) =>
                                  api.saveRow?.open(
                                    row.id,
                                    "rowsSheet",
                                    detail === 0
                                  )}
                              >
                                ${ICONS.bookmark}
                              </button>
                            `
                          : nothing
                      }
                      ${move("up")} ${move("down")}
                    </li>
                  `;
                }
              )}
            </ol>`
      }
      <button
        class="text-button rows-sheet-add"
        data-action="add-row"
        type="button"
        @click=${({ detail }: MouseEvent) => events.addRow(detail === 0)}
      >
        ${ICONS.plus}${text("rows.add")}
      </button>
    `,
    className: "rows-sheet",
    head: renderSheetHead(
      {
        back: events.close,
        done: events.close,
        title: text("rows.list"),
        titleId,
      },
      text
    ),
    labelledBy: titleId,
    onClose: events.close,
    sheetPlace: "rowsSheet",
    style: {
      "--_mq-email-background": email.background,
      "--_mq-email-font": email.font,
      "--_mq-email-width": `${email.width}px`,
      "--_mq-picture-scale": String(SHEET_PICTURE_WIDTH_PX / email.width),
    },
    testId: "rows-sheet",
  });
};
