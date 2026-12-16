import { effectiveLock, isRtlLanguage, ROW_LAYOUTS } from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  Column,
  EmailStyle,
  Row,
} from "@mailquilt/core";
import {
  blockBoxStyles,
  blockPaddingCss,
  columnStyles,
  EMAIL_LOOK,
  isHiddenOn,
  onPhone,
  rowBackground,
  rowStyles,
} from "@mailquilt/core/internal";
import type { ShowOn } from "@mailquilt/core/internal";
import { css, html, nothing, unsafeCSS } from "lit";
import { repeat } from "lit/directives/repeat.js";

import { renderAddPicker, renderInsertPoint } from "./adding.js";
import type {
  renderAddedBlockDiff,
  renderAddedRowDiff,
  renderBlockDiffHeader,
  renderRowDiffHeader,
} from "./ai-diff-canvas.js";
import type { IndexedAiDiff } from "./ai-diff-plan.js";
import { actionsOf } from "./bar-controls.js";
import {
  hasRichText,
  renderBlockContent,
  textBlockLook,
} from "./block-types.js";
import type {
  CanvasCollaborationIndex,
  renderMarginCommentPin,
  renderPeerPill,
} from "./collaboration-ui.js";
import { safeCollaboratorColor } from "./collaboration.js";
import { place } from "./editor-places.js";
import { renderFormatBar } from "./format-bar.js";
import { ICONS } from "./icons.js";
import { formatDynamicTabLabel } from "./inspector-dynamic.js";
import { withKeys } from "./key-map.js";
import { renderMergeTagPicker } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import { blocksIn, columnPlace, placeIn } from "./positions.js";
import { renderThumbnail } from "./row-thumbnail.js";
import { renderSimpleQuickBar } from "./simple-quick-bar.js";
import { renderSlashMenu } from "./slash-menu.js";
import type { StyleMark } from "./style-panel.js";
import { styleProperties } from "./style-properties.js";
import { blockTypeName } from "./text.js";
import type { TextValues } from "./text.js";
import type { Device } from "./top-bar.js";

/**
 * The Rows, Columns and Blocks on the canvas, their tags and handles,
 * and the floating toolbar.
 */
export const canvasStyles = css`
  .row-frame {
    position: relative;
  }

  .row {
    display: flex;
  }

  /* In Style, the email is only looked at, so Edit's tools and selection chrome stay off it. */
  .styling .drag-handle,
  .styling .insert-point,
  .styling .margin-actions,
  .styling .row-tag,
  .styling .block::after,
  .styling .column[data-column-selected] > .column-box::after {
    display: none;
  }

  .styling .row-frame[data-row-selected] > .row:not([data-style-mark]),
  .styling .block[aria-current="true"]:not([data-style-mark]),
  .styling .column[data-column-selected] > .column-box:not([data-style-mark]) {
    box-shadow: none;
    outline: none;
  }

  /*
   * Simple writing mode (Quiet Sheet): hide outer-margin chrome, tags, handles,
   * and hover + lines while writing so the email reads as a calm paper sheet.
   * Keep keyboard focus rings and non-text Block outlines clear.
   */
  .app[data-simple] .drag-handle,
  .app[data-simple] .insert-point,
  .app[data-simple] .margin-actions,
  .app[data-simple] .row-tag,
  .app[data-simple] .block::after,
  .app[data-simple] .column[data-column-selected] > .column-box::after {
    display: none;
  }

  @media (hover: hover) and (pointer: fine) {
    .app[data-simple]:not([data-phone]) .row-frame:hover > .row,
    .app[data-simple]:not([data-phone])
      .block[data-rich]:hover:not([aria-current="true"], :focus-visible) {
      outline: none;
    }
  }

  .app[data-simple]
    .block[data-rich][aria-current="true"]:not(
      :focus-visible,
      [data-style-mark]
    ) {
    box-shadow: none;
    outline: none;
  }

  .app[data-simple] .ProseMirror:focus {
    outline: none;
  }

  /* In Style: what the setting being looked at changes, and what keeps its own. */
  [data-style-mark="changes"] {
    outline: 1.5px solid var(--mq-color-accent);
    outline-offset: -1.5px;
  }

  /* A selected Block that's marked says what the setting does, in its place. */
  .styling .block[data-style-tagged]::after {
    display: none;
  }

  [data-style-mark="keeps"] {
    outline: 1px dotted var(--mq-color-text-muted);
    outline-offset: -1px;
  }

  .style-tag {
    border-radius: 5px;
    font:
      600 var(--_mq-font-size-tag) / 20px var(--mq-font-family),
      sans-serif;
    inset-block-start: 50%;
    inset-inline-end: calc(100% + 10px);
    padding: 0 7px;
    pointer-events: none;
    position: absolute;
    transform: translateY(-50%);
    white-space: nowrap;
    z-index: var(--_mq-layer-tags);
  }

  .app[data-phone] .style-tag {
    bottom: calc(100% + 2px);
    inset-block-start: auto;
    inset-inline: 0 auto;
    transform: none;
  }

  .style-tag.changes {
    background: var(--mq-color-accent);
    color: var(--mq-color-on-accent);
  }

  .style-tag.keeps {
    background: var(--_mq-surface-raised);
    box-shadow: var(--_mq-micro-shadow);
    color: var(--mq-color-text-muted);
  }

  @media (hover: hover) and (pointer: fine) {
    .app:not([data-phone])
      .row-frame:hover:not([data-row-selected]):not(:has([aria-current="true"]))
      > .row {
      outline: 1px dashed var(--mq-color-outline-hover);
      outline-offset: -1px;
    }
  }

  /*
   * A Row's tag, and a Block's: quiet surface chrome on hover, accent only when selected.
   */
  .row-tag,
  .block:hover::after,
  .block[aria-current="true"]::after,
  .column[data-column-selected] > .column-box::after {
    background: var(--_mq-surface-raised);
    border-radius: var(--_mq-radius-xs) var(--_mq-radius-xs) 0 0;
    bottom: 100%;
    box-shadow: var(--_mq-micro-shadow);
    color: var(--mq-color-text-muted);
    font:
      600 var(--_mq-font-size-tag) / 18px var(--mq-font-family),
      sans-serif;
    position: absolute;
    z-index: var(--_mq-layer-tags);
  }

  /* Float Block tags 3px clear of the outer border edge with full rounded corners so they never notch into rounded Box corners or sit on thick borders. */
  .block:hover::after,
  .block[aria-current="true"]::after {
    border-radius: var(--_mq-radius-xs);
    bottom: calc(100% + var(--_mq-block-bw, 0px) + 3px);
  }

  .row-frame[data-row-selected] > .row-tag,
  .block[aria-current="true"]::after,
  .column[data-column-selected] > .column-box::after {
    background: var(--mq-color-accent);
    box-shadow: none;
    color: var(--mq-color-on-accent);
    z-index: calc(var(--_mq-layer-tags) + 1);
  }

  /*
   * 21px selection tab for active Conditional / Repeating Rows and Blocks.
   */
  .dyn-tab {
    align-items: center;
    background: var(--mq-color-accent);
    border-radius: 4px 4px 0 0;
    bottom: 100%;
    color: var(--mq-color-on-accent);
    display: inline-flex;
    font:
      600 11px / 21px var(--mq-font-family),
      sans-serif;
    gap: 6px;
    height: 21px;
    inset-inline-start: 0;
    max-width: 100%;
    overflow: hidden;
    padding: 0 8px;
    pointer-events: none;
    position: absolute;
    text-overflow: ellipsis;
    white-space: nowrap;
    z-index: calc(var(--_mq-layer-tags) + 1);
  }

  .block > .dyn-tab {
    border-radius: var(--_mq-radius-xs);
    bottom: calc(100% + var(--_mq-block-bw, 0px) + 3px);
    inset-inline-start: calc(-1 * var(--_mq-block-bw, 0px));
  }

  .dyn-meta {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: 0 0 4px 4px;
    color: var(--mq-color-text-muted);
    font:
      500 10px / 17px var(--mq-font-family),
      sans-serif;
    inset-inline-end: 0;
    padding: 0 7px;
    pointer-events: none;
    position: absolute;
    top: 100%;
    white-space: nowrap;
    z-index: var(--_mq-layer-tags);
  }

  .block > .dyn-meta {
    border-radius: var(--_mq-radius-xs);
    inset-inline-end: calc(-1 * var(--_mq-block-bw, 0px));
    top: calc(100% + var(--_mq-block-bw, 0px) + 3px);
  }

  .block[data-has-dyn-tab][aria-current="true"]::after,
  .row-frame[data-has-dyn-tab][data-row-selected] > .row-tag {
    display: none;
  }

  .styling .dyn-tab,
  .styling .dyn-meta,
  .app[data-simple] .dyn-tab,
  .app[data-simple] .dyn-meta,
  .email[data-dragging] .dyn-tab,
  .email[data-dragging] .dyn-meta {
    display: none;
  }

  .row-frame:has(.add-picker) > .row-tag,
  .row-frame:has(.add-picker) .margin-actions,
  .row-frame:has([data-place="linkField"], [data-place="mergeTagPicker"])
    > .row-tag {
    display: none;
  }

  .email[data-dragging] .row-tag,
  .email[data-dragging] .block::after,
  .email[data-dragging] .column[data-column-selected] > .column-box::after {
    display: none;
  }

  .email[data-dragging] .drag-handle {
    opacity: 0;
    pointer-events: none;
  }

  /* While typing in a text Block, keep non-hovered hover tags quiet. */
  .email:has(.ProseMirror:focus) .block:hover:not([aria-current="true"])::after,
  .email:has(.ProseMirror:focus)
    .row-frame:not([data-row-selected], :hover)
    > .row-tag {
    opacity: 0;
    pointer-events: none;
  }

  /*
   * At the end, away from its Blocks' tags. A press on it selects the Row.
   */
  .row-tag {
    cursor: pointer;
    inset-inline-end: 0;
    opacity: 0;
    padding: 0 8px;
    pointer-events: none;
    /* It drags the Row, which a touch would otherwise scroll the page for. */
    touch-action: none;
    transition: opacity 110ms ease;
  }

  .row-frame[data-row-selected] > .row-tag {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: hover) and (pointer: fine) {
    .row-frame:hover > .row-tag {
      opacity: 1;
      pointer-events: auto;
    }
  }

  /* With no hover to bring it out, it shows, as a Block's handle does. */
  @media (hover: none) {
    .row-tag {
      opacity: 1;
      pointer-events: auto;
    }
  }

  /*
   * On a phone, a Block moves from More, and a Row is chosen from the chip's
   * menu or the Rows sheet, so only what's selected has its tag, as frames
   * 8-phone and p15 draw it, and the email keeps the whole width.
   */
  .app[data-phone] .drag-handle,
  .app[data-phone] .margin-actions,
  .app[data-phone] .row-frame:not([data-row-selected]) > .row-tag {
    display: none;
  }

  /*
   * As tall as its Row, so a drop anywhere in it lands there. What the email
   * shows of it, its background, padding and border, is only as tall as its
   * Blocks, at the top, middle or bottom, as MJML draws it.
   */
  .column {
    display: flex;
    flex-direction: column;
    min-width: 0;
    position: relative;
    transition: background-color 120ms ease;
  }

  /* While a Block is dragged, where it can land, and where it will. */
  .email[data-dragging="block"] .column {
    outline: 1px dashed var(--mq-color-outline-hover);
    outline-offset: -1px;
  }

  .email[data-dragging="block"] .column[data-drop-target] {
    background-image: linear-gradient(
      var(--mq-color-accent-soft),
      var(--mq-color-accent-soft)
    );
    outline: 1px dashed var(--mq-color-accent);
    outline-offset: -1px;
  }

  /* An Image Block that files dragged over it would give its image. */
  .email[data-dragging="block"] .block[data-drop-target] {
    background-image: linear-gradient(
      var(--mq-color-accent-soft),
      var(--mq-color-accent-soft)
    );
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .column.empty {
    min-height: 112px;
  }

  .column-box {
    box-sizing: border-box;
    min-width: 0;
    position: relative;
  }

  .column.empty > .column-box {
    display: flex;
    flex: 1;
  }

  /*
   * Quiet until the pointer or focus comes to it, and a drop target while a
   * Block is dragged over it. Margin keeps the dashed drop-zone inset inside
   * the Column's true edge so a Column border or selection outline never
   * collides with the rounded button corners.
   */
  .placeholder {
    display: flex;
    flex: 1;
    margin: var(--mq-space-2);
    min-width: 0;
    position: relative;
  }

  .placeholder-button {
    align-items: center;
    background: color-mix(in srgb, var(--mq-color-stand-in) 22%, white);
    border: 1.5px dashed
      color-mix(in srgb, var(--mq-color-on-stand-in) 34%, transparent);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-on-stand-in);
    cursor: pointer;
    display: flex;
    flex: 1;
    flex-direction: column;
    font: 500 var(--mq-font-size-small) / 1.4 var(--mq-font-family);
    gap: var(--mq-space-2);
    justify-content: center;
    min-width: 0;
    padding: var(--mq-space-3) var(--mq-space-2);
    text-align: center;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      color 120ms ease;
  }

  .placeholder-button[aria-expanded="true"],
  .email[data-dragging] .column[data-drop-target] .placeholder-button {
    background: color-mix(in srgb, var(--mq-color-accent) 5%, white);
    border-color: var(--mq-color-accent);
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 80%, black);
  }

  .placeholder-button[aria-expanded="true"] .placeholder-icon,
  .email[data-dragging]
    .column[data-drop-target]
    .placeholder-button
    .placeholder-icon {
    background: color-mix(in srgb, var(--mq-color-accent) 12%, white);
    box-shadow: inset 0 0 0 1px var(--mq-color-accent);
    color: color-mix(in srgb, var(--mq-color-accent) 80%, black);
  }

  @media (hover: hover) and (pointer: fine) {
    .placeholder-button:hover {
      background: color-mix(in srgb, var(--mq-color-accent) 5%, white);
      border-color: var(--mq-color-accent);
      color: color-mix(in srgb, var(--mq-color-on-stand-in) 80%, black);
    }

    .placeholder-button:hover .placeholder-icon {
      background: color-mix(in srgb, var(--mq-color-accent) 12%, white);
      box-shadow: inset 0 0 0 1px var(--mq-color-accent);
      color: color-mix(in srgb, var(--mq-color-accent) 80%, black);
    }
  }

  .placeholder-icon {
    align-items: center;
    background: #ffffff;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--mq-color-on-stand-in) 30%, transparent);
    display: flex;
    height: 28px;
    justify-content: center;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 28px;
  }

  .placeholder-button:active .placeholder-icon {
    transform: scale(var(--_mq-press-scale));
  }

  .block {
    position: relative;
  }

  /*
   * Where a focused Block is scrolled to: clear of the top bar and its tag above.
   */
  .block,
  .ProseMirror {
    scroll-margin-block: calc(
        var(--_mq-sticky-top) + var(--_mq-top-bar-height) + 28px
      )
      72px;
  }

  @media (hover: hover) and (pointer: fine) {
    .app:not([data-phone])
      .block:hover:not([aria-current="true"], :focus-visible) {
      outline: 1px solid var(--mq-color-outline-hover);
      outline-offset: -1px;
    }
  }

  /*
   * Studio v2 selection outline: crisp 1.5px accent frame.
   * Rows & Columns inset inside their bounds; Blocks hug the outer edge
   * (outline-offset: 0) so a Block's own border and rounded corners stay
   * visible without square-vs-rounded corner conflicts.
   */
  .row-frame[data-row-selected] > .row,
  .column[data-column-selected] > .column-box {
    box-shadow: inset 0 0 0 2px rgb(255 255 255 / 80%);
    outline: 1.5px solid var(--mq-color-accent);
    outline-offset: -1.5px;
    position: relative;
    z-index: 1;
  }

  .block[aria-current="true"] {
    outline: 1.5px solid var(--mq-color-accent);
    outline-offset: -1.5px;
  }

  .app[data-phone] .block[aria-current="true"] {
    z-index: var(--_mq-layer-tags);
  }

  .app:not([data-simple]) .block:has(.ProseMirror:focus-visible) {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  /* Stands out from a Block that's only selected, without tinting the email paper. */
  .block:focus-visible {
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--mq-color-accent) 22%, transparent);
    outline: 2px solid var(--_mq-block-focus);
    outline-offset: -2px;
  }

  /*
   * Selected Block/Row quick actions floating outside the right edge of the
   * email paper (never overlapping email content). Anchored to the top edge
   * and clamped inside the canvas by tool-fitting.ts so bottom blocks never
   * clip Delete.
   */
  .margin-actions {
    background: var(--_mq-surface-raised);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-micro-shadow);
    display: flex;
    flex-direction: column;
    gap: 1px;
    inset-block-start: 0;
    inset-inline-start: calc(100% + 8px);
    padding: 3px;
    position: absolute;
    z-index: var(--_mq-layer-tags);
  }

  .block > .margin-actions {
    inset-block-start: calc(-1 * var(--_mq-block-bw, 0px));
    inset-inline-start: calc(100% + var(--_mq-block-bw, 0px) + 8px);
  }

  .column:not(:last-child) .block > .margin-actions {
    border-radius: var(--mq-radius-small);
    bottom: calc(100% + var(--_mq-block-bw, 0px) + 4px);
    flex-direction: row;
    inset-block-start: auto;
    inset-inline-end: calc(-1 * var(--_mq-block-bw, 0px));
    inset-inline-start: auto;
    padding: 2px;
    z-index: calc(var(--_mq-layer-tags) + 2);
  }

  .block:has([data-place="linkField"], [data-place="mergeTagPicker"])
    > .margin-actions {
    display: none;
  }

  .margin-actions .icon-button {
    border-radius: var(--_mq-radius-xs);
    height: 24px;
    width: 24px;
  }

  .margin-actions .icon-button .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  .email[data-dragging] .margin-actions {
    opacity: 0;
    pointer-events: none;
  }

  /*
   * The type of Block, at the start. It takes no clicks, so it never covers
   * the Block above.
   */
  .block[aria-current="true"]::after,
  .column[data-column-selected] > .column-box::after {
    content: attr(data-label);
    inset-inline-start: calc(-1 * var(--_mq-block-bw, 0px));
    letter-spacing: 0.01em;
    padding: 0 7px;
    pointer-events: none;
    white-space: nowrap;
  }

  @media (hover: hover) and (pointer: fine) {
    .block:hover::after {
      content: attr(data-label);
      inset-inline-start: calc(-1 * var(--_mq-block-bw, 0px));
      letter-spacing: 0.01em;
      padding: 0 7px;
      pointer-events: none;
      white-space: nowrap;
    }
  }

  /*
   * The copy that follows the pointer is a popover, so that it's in the top
   * layer. This takes away a popover's own look, leaving what it copies.
   */
  :where([data-drag-ghost]) {
    background: none;
    border: none;
    color: inherit;
    overflow: visible;
    padding: 0;
  }

  /* Vacated source slot stays faintly visible so the origin reads cleanly. */
  [data-drag-source] {
    opacity: 0.22;
  }

  /*
   * Elevated lift on every dragged ghost (canvas Blocks, Rows, and Add tiles).
   */
  [data-drag-ghost] {
    border-radius: var(--mq-radius-small);
    box-shadow:
      0 0 0 1px var(--mq-color-accent),
      var(--mq-shadow);
    opacity: 0.92;
  }

  .block[data-drag-ghost],
  .row-frame[data-drag-ghost] {
    background: var(--_mq-row-background, var(--_mq-email-background));
    outline: none;
  }

  [data-drag-ghost] .drag-handle,
  [data-drag-ghost] .margin-actions {
    opacity: 0 !important;
    pointer-events: none;
  }

  /*
   * Outer gutter drag handle: 24px wide to meet WCAG 2.5.8 target floor inside
   * the 36px canvas gutter.
   */
  .drag-handle {
    align-items: center;
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--_mq-radius-xs);
    box-shadow: var(--_mq-micro-shadow);
    color: var(--mq-color-text-muted);
    cursor: grab;
    display: flex;
    height: 28px;
    inset-block-start: 50%;
    inset-inline-end: calc(100% + var(--_mq-block-bw, 0px) + 6px);
    inset-inline-start: auto;
    justify-content: center;
    opacity: 0;
    position: absolute;
    touch-action: none;
    transform: translateY(-50%);
    transition: opacity 110ms ease;
    -webkit-user-select: none;
    user-select: none;
    width: 24px;
    z-index: var(--_mq-layer-handle);
  }

  .app[data-phone] .block:not([aria-current="true"])::after {
    display: none;
  }

  /* On phones, keep the selected Block tag above the block; only the very first Block tucks inside. */
  .app[data-phone] .block[aria-current="true"]::after {
    border-radius: var(--_mq-radius-xs);
    bottom: calc(100% + 3px);
    font-size: var(--_mq-font-size-tag);
    inset-block-start: auto;
    inset-inline-end: auto;
    inset-inline-start: 0;
    line-height: 18px;
    padding: 0 6px;
    transform: none;
  }

  .app[data-phone]
    .row-frame:first-child
    .block:first-child[aria-current="true"]::after {
    border-radius: 0;
    border-end-end-radius: var(--_mq-radius-xs);
    bottom: auto;
    inset-block-start: 0;
  }

  /* Inner columns keep a compact corner grip so it never covers column text. */
  .column:not(:first-child) .drag-handle {
    height: 18px;
    inset-block-start: 2px;
    inset-inline-end: auto;
    inset-inline-start: 2px;
    transform: none;
    width: 14px;
  }

  .drag-handle .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  .block[aria-current="true"] .drag-handle {
    opacity: 1;
    z-index: var(--_mq-layer-shown-handle);
  }

  @media (hover: hover) and (pointer: fine) {
    .block:hover .drag-handle {
      opacity: 1;
      z-index: var(--_mq-layer-shown-handle);
    }
  }

  @media (hover: none) {
    .drag-handle {
      opacity: 1;
    }
  }

  /*
   * Only a thin Spacer's handle reaches past its Block. While it's hidden it
   * leaves that space alone. While it shows, it's on top, to be pressed.
   */
  @media (hover: hover) and (pointer: fine) {
    .block:has(> .padded-block > .spacer):not(:hover, [aria-current="true"])
      .drag-handle {
      pointer-events: none;
    }
  }

  /* In the Phone view, a Row's Columns one under another, as on a phone. */
  .row[data-stacked] {
    flex-direction: column;
  }

  .row[data-stacked][data-reversed] {
    flex-direction: column-reverse;
  }

  .row[data-stacked] > .column {
    width: 100% !important;
  }

  /*
   * Folded: what isn't on the device being viewed, as a thin strip that says
   * what it is and where it shows, and that can still be selected.
   */
  /* On the email, in stripes of the stand-in color over its background. */
  .away-strip {
    align-items: center;
    background: repeating-linear-gradient(
      -45deg,
      var(--mq-color-stand-in) 0 6px,
      transparent 6px 12px
    );
    border-block: 1px solid var(--mq-color-stand-in);
    color: var(--mq-color-on-stand-in);
    cursor: pointer;
    display: flex;
    font:
      500 var(--mq-font-size-small) / 1 var(--mq-font-family),
      sans-serif;
    gap: var(--mq-space-2);
    justify-content: center;
    min-height: 38px;
  }

  .block > .away-strip {
    border: 0;
    border-radius: var(--mq-radius-small);
    margin-block: var(--mq-space-2);
    margin-inline: var(--_mq-strip-left, ${unsafeCSS(EMAIL_LOOK.blockPadding)})
      var(--_mq-strip-right, ${unsafeCSS(EMAIL_LOOK.blockPadding)});
    min-height: 30px;
  }

  /* A selected folded Row, ringed as a selected Row is. */
  .row-frame[data-row-selected] > .away-strip {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .away-strip .icon {
    height: 14px;
    width: 14px;
  }

  /*
   * Faded: only Block content fades, so nested toolbars (format bar, Merge
   * Tag picker, add pickers), tags and handles stay at full opacity, and a
   * faded Block in a faded Row doesn't multiply opacities.
   */
  .block[data-away="fade"] > :is(.padded-block, .text-block),
  .row-frame[data-away="fade"] .block > :is(.padded-block, .text-block) {
    opacity: 0.38;
  }

  .away-tag {
    align-items: center;
    background: var(--mq-color-text);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-surface);
    display: flex;
    font:
      500 var(--_mq-font-size-tag) / 20px var(--mq-font-family),
      sans-serif;
    gap: var(--mq-space-1);
    inset-block-start: var(--mq-space-2);
    inset-inline-start: var(--mq-space-2);
    padding: 0 6px;
    pointer-events: none;
    position: absolute;
    z-index: var(--_mq-layer-tags);
  }

  /* On a Block, above its end corner, clear of its content and its own tag. */
  .block > .away-tag {
    bottom: calc(100% + var(--_mq-block-bw, 0px) + 3px);
    inset-block-start: auto;
    inset-inline: auto calc(-1 * var(--_mq-block-bw, 0px));
  }

  .away-tag .icon {
    height: 12px;
    width: 12px;
  }

  /* Beside "Row" on its tag, the devices it shows on alone. */
  .row-tag .icon {
    display: inline-block;
    height: 12px;
    margin-inline-start: 4px;
    vertical-align: -2px;
    width: 12px;
  }

  /*
   * An email with no Rows: a slot to start one, with the layouts, as an empty
   * Column's placeholder is drawn.
   */
  .start-row {
    align-items: center;
    display: flex;
    justify-content: center;
    min-height: 420px;
    padding: var(--mq-space-5);
  }

  /*
   * On the editor's surface, as an empty Column's button is, so its words,
   * in the editor's colors, read on any email background and in either theme.
   */
  .start-slot {
    background: color-mix(in srgb, var(--mq-color-stand-in) 22%, white);
    border: 1.5px dashed
      color-mix(in srgb, var(--mq-color-on-stand-in) 34%, transparent);
    border-radius: var(--mq-radius-large);
    color: var(--mq-color-on-stand-in);
    font: var(--mq-font-size) / 1.45 var(--mq-font-family);
    padding: calc(var(--mq-space-5) + var(--mq-space-3)) var(--mq-space-5);
    text-align: center;
    width: min(520px, 100%);
  }

  .start-title {
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 45%, black);
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0 0 var(--mq-space-1);
  }

  .start-text {
    margin: 0;
  }

  .start-layouts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mq-space-2);
    justify-content: center;
    margin-block-start: var(--mq-space-4);
  }

  .start-layouts .add-tile {
    background: #ffffff;
    border-color: color-mix(
      in srgb,
      var(--mq-color-on-stand-in) 26%,
      transparent
    );
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-on-stand-in);
    min-height: 46px;
    padding: 8px 6px;
    width: 74px;
  }

  @media (hover: hover) and (pointer: fine) {
    .start-layouts .add-tile:hover {
      background: color-mix(in srgb, var(--mq-color-stand-in) 28%, white);
      border-color: var(--mq-color-accent);
      color: color-mix(in srgb, var(--mq-color-on-stand-in) 45%, black);
    }
  }
`;

/**
 * How the Canvas shows a Block or Row that isn't on the device being viewed:
 * as a thin strip, full size and faded, or not at all. The person picks it,
 * and the Shell remembers it.
 */
export type NotOnDevice = "fade" | "fold" | "hide";

/**
 * Where a Block or Row shows, as its marks say it on the Canvas and in the
 * Rows list, and their icon.
 */
export const SHOWN_ONLY_ON = {
  desktop: { icon: ICONS.phoneOff, words: "device.desktopOnly" },
  phone: { icon: ICONS.phone, words: "device.phonesOnly" },
} as const;

/**
 * Whether a Block or Row is on the device being viewed, or else how it shows:
 * as a strip, faded, or not at all.
 */
const awayOf = (
  item: { props: object },
  { device, notOnDevice }: Pick<PanelApi, "device" | "notOnDevice">
) => (isHiddenOn(item, device) ? notOnDevice : undefined);

/** What a Block or Row isn't on the device being viewed says, and its icon. */
const awayWords = (item: { props: object }, api: PanelApi) => {
  const { icon, words } =
    SHOWN_ONLY_ON[(item.props as { showOn: ShowOn }).showOn];
  return { icon, words: api.text(words) };
};

/** A strip in place of what isn't on the device: "Row 5 · Phones only". */
export const renderAwayStrip = (
  item: { props: object },
  name: string,
  api: PanelApi,
  onClick?: () => void
) => {
  const { icon, words } = awayWords(item, api);
  return html`<div
    aria-hidden=${onClick ? nothing : "true"}
    class="ui away-strip"
    data-testid="away-strip"
    @click=${onClick}
  >
    ${icon}<span>${api.text("canvas.notHere", { name, words })}</span>
  </div>`;
};

/**
 * A Block's name for screen readers, with where it shows when that isn't
 * every device, as its strip or tag isn't read.
 */
const blockName = (
  block: Block,
  where: TextValues,
  type: string,
  api: PanelApi
) => {
  const { showOn } = block.props as { showOn?: ShowOn };
  return showOn === undefined
    ? api.text("canvas.block", { ...where, type })
    : api.text("canvas.blockShownOn", {
        ...where,
        type,
        words: api.text(SHOWN_ONLY_ON[showOn].words),
      });
};

/** The tag on what's faded, as it isn't on the device: "Phones only". */
const renderAwayTag = (item: { props: object }, api: PanelApi) => {
  const { icon, words } = awayWords(item, api);
  return html`<span
    aria-hidden="true"
    class="ui away-tag"
    data-testid="away-tag"
    >${icon}${words}</span
  >`;
};

const filterEmailForDevice = (
  email: BlocksDocument,
  device: Device,
  notOnDevice: NotOnDevice,
  keepFoldedRows: boolean
): BlocksDocument => {
  if (notOnDevice === "fade") {
    return email;
  }
  return {
    ...email,
    rows: email.rows.flatMap((row) => {
      if (isHiddenOn(row, device)) {
        return keepFoldedRows && notOnDevice === "fold"
          ? [
              {
                ...row,
                columns: row.columns.map((column) => ({
                  ...column,
                  blocks: [],
                })),
              },
            ]
          : [];
      }
      return [
        notOnDevice === "hide"
          ? {
              ...row,
              columns: row.columns.map((column) => ({
                ...column,
                blocks: column.blocks.filter(
                  (block) => !isHiddenOn(block, device)
                ),
              })),
            }
          : row,
      ];
    }),
  };
};

/**
 * The email as the Canvas draws it on a device: without what's hidden there,
 * and without the Blocks of a folded Row, which only its strip stands for. A
 * folded Block is drawn as its strip, and a faded one in full. The arrow keys
 * go only to what it draws.
 */
export const drawnEmail = (
  email: BlocksDocument,
  device: Device,
  notOnDevice: NotOnDevice
): BlocksDocument => filterEmailForDevice(email, device, notOnDevice, true);

/**
 * The email whose Rows and Columns can take an added or moved Block on the
 * device being viewed. Unlike `drawnEmail`, folded Rows are left out too, since
 * their Columns aren't open on the Canvas.
 */
export const drawableEmail = (
  email: BlocksDocument,
  device: Device,
  notOnDevice: NotOnDevice
): BlocksDocument => filterEmailForDevice(email, device, notOnDevice, false);

export interface CanvasAiRenderers {
  readonly renderAddedBlockDiff: typeof renderAddedBlockDiff;
  readonly renderAddedRowDiff: typeof renderAddedRowDiff;
  readonly renderBlockDiffHeader: typeof renderBlockDiffHeader;
  readonly renderRowDiffHeader: typeof renderRowDiffHeader;
}

export interface CanvasCollabRenderers {
  readonly renderMarginCommentPin: typeof renderMarginCommentPin;
  readonly renderPeerPill: typeof renderPeerPill;
}

/**
 * What the Canvas shows of its own, besides what the panel API gives it. Its
 * format bar uses only the panel API.
 */
export interface CanvasState {
  /** Indexed Visual Canvas Diffs when an AI diff plan is awaiting review. */
  aiDiff?: IndexedAiDiff | undefined;
  /** Lazy-loaded AI diff renderers (set when AI module is ready). */
  aiRender?: CanvasAiRenderers | undefined;
  /** Lazy-loaded collaboration renderers (set when collaboration module is ready). */
  collabRender?: CanvasCollabRenderers | undefined;
  /** On each Block's content. With none set, it's unknown, as in the export. */
  emailLang: string;
  /** Image URLs that didn't load, which the canvas stops trying to show. */
  failedImages: ReadonlySet<string>;
  /** Whether an image is being uploaded for the Block. */
  isUploading: (blockId: string) => boolean;
  /** Whether a play button is being drawn on a Video's thumbnail and uploaded. */
  isAddingPlay: (blockId: string) => boolean;
  /** Live timestamp (ms) for Countdown blocks. */
  liveCountdown?: boolean | undefined;
  /** The Host app's folder of Social icons, as the export takes it. */
  socialIconsUrl: string | undefined;
  /** A Block's text, once its editor has been made. */
  textOf: (blockId: string) => HTMLElement | undefined;
  /** In Style, what the setting being looked at changes, or leaves its own. */
  styleMarks: ReadonlyMap<string, StyleMark>;
  /** Opt-in live presence & comment pin lookup tables (unset when idle). */
  collaboration?: CanvasCollaborationIndex | undefined;
}

export interface CanvasEvents {
  onBlockFocus: (blockId: string) => void;
  /**
   * Focus on an empty Column's button, in a Row with no visible Blocks, which
   * then has no other way in from the keyboard.
   */
  onEmptyRowFocus: (rowId: string) => void;
  onBlockFocusout: () => void;
  onImageError: (src: string) => void;
}

/**
 * Marks the outer-margin drag handle as an interactive pointer target so
 * Blink's mobile touch adjustment doesn't retarget presses onto an adjacent
 * contenteditable Text Block (`dragging.ts` handles the press at the root).
 */
const keepTouchTarget = () => {
  // Intentional no-op: marks `.drag-handle` as an interactive touch target.
};

/** Only a pointer drags, so this isn't offered to assistive technology. */
const renderDragHandle = (tooltip: string) => html`
  <div
    aria-hidden="true"
    class="drag-handle"
    data-place=${place("dragHandle")}
    data-testid="drag-handle"
    data-tooltip=${tooltip}
    @mousedown=${keepTouchTarget}
  >
    ${ICONS.grip}
  </div>
`;

/** Over what a setting in Style changes, or keeps its own value: what and how. */
const renderStyleTag = (mark: StyleMark | undefined) =>
  mark?.tag
    ? html`<span
        aria-hidden="true"
        class=${`ui style-tag ${mark.kind}`}
        data-testid="style-tag"
        >${mark.tag}</span
      >`
    : nothing;

/**
 * A Block's Box, as the export draws it: its background, border and corners
 * on the Block, and its padding on what's inside, which a Social Block's
 * icons take their own share of.
 */
const blockBoxLook = (block: Block) => {
  const {
    "padding-top": _top,
    "padding-right": _right,
    "padding-bottom": _bottom,
    "padding-left": _left,
    ...box
  } = blockBoxStyles(block);
  const bw = (block.props as { borderWidth?: number }).borderWidth;
  return {
    ...box,
    ...(bw ? { "--_mq-block-bw": `${bw}px` } : {}),
    "--_mq-block-padding": blockPaddingCss(block),
  };
};

const isRtlEmail = (email: BlocksDocument) =>
  (email.settings.direction ??
    (isRtlLanguage(email.settings.language) ? "rtl" : "ltr")) === "rtl";

/** A Block's wrapper CSS: rich text look (for Heading/Text) plus its Box. */
export const blockLook = (block: Block, style: EmailStyle, isRtl = false) => ({
  ...(hasRichText(block) ? textBlockLook(block, style, isRtl) : {}),
  ...blockBoxLook(block),
});

/** Where a Column's Blocks sit, as its `verticalAlign` says. */
const COLUMN_ALIGN = {
  bottom: "flex-end",
  middle: "center",
  top: "flex-start",
} as const;

/** A Column's outer flex-wrapper CSS: width and vertical alignment. */
export const columnFrameLook = ({ props, width }: Column) => ({
  "justify-content": COLUMN_ALIGN[props.verticalAlign ?? "top"],
  width: `${width}%`,
});

/** A Column's inner box CSS: background, padding and border. */
export const columnBoxLook = (column: Column) => columnStyles(column);

/**
 * A Block that isn't on the device being viewed, folded: a strip in its
 * place, which is selected, reached and moved as the Block is.
 */
const renderFoldedBlock = (
  block: Block,
  where: TextValues,
  isTabStop: boolean,
  api: PanelApi,
  events: CanvasEvents
) => {
  const { text } = api;
  const type = blockTypeName(block.type, text);
  const drawn = api.device === "phone" ? onPhone(block) : block;
  const box = blockBoxStyles(drawn);
  return html`
    <div
      aria-current=${block.id === api.selectedBlock?.block.id ? "true" : nothing}
      aria-describedby="block-keys-no-text"
      aria-label=${blockName(block, where, type, api)}
      class="block"
      data-away="fold"
      data-block-id=${block.id}
      data-label=${type}
      data-place=${place("block")}
      role="group"
      style=${styleProperties({
        "--_mq-strip-left": box["padding-left"],
        "--_mq-strip-right": box["padding-right"],
      })}
      tabindex=${isTabStop ? "0" : "-1"}
      @focus=${() => events.onBlockFocus(block.id)}
      @focusout=${events.onBlockFocusout}
    >
      ${renderDragHandle(text("canvas.dragBlock"))}
      ${renderAwayStrip(block, type, api)}
    </div>
  `;
};

const openMediaFor = (
  block: Block,
  selected: boolean,
  away: "fade" | "hide" | undefined,
  api: PanelApi
) => {
  if (!(block.type === "image" && api.openMedia && api.mediaPickerMode)) {
    return;
  }
  return {
    hasDialog: api.mediaPickerMode === "library",
    label: api.text(
      api.mediaPickerMode === "pick"
        ? "media.chooseImage"
        : "media.chooseFromLibrary"
    ),
    onOpen: (opener: HTMLElement | undefined, fromKeyboard: boolean) =>
      api.openMedia?.(block.id, "image", opener, fromKeyboard),
    tabbable: selected && away === undefined,
  };
};

const blockDiffMeta = (blockId: string, state: CanvasState, api: PanelApi) => {
  const entry = state.aiDiff?.blockEntries.get(blockId);
  return {
    hasWordDiff: entry?.kind === "modified" && Boolean(entry.textDiff?.length),
    header:
      entry && api.ai && state.aiRender
        ? state.aiRender.renderBlockDiffHeader(entry, api.ai, api.text)
        : nothing,
    kind: entry?.kind ?? nothing,
  };
};

const renderDynamicChrome = (tabLabel: string, metaLabel: string) => html`
  ${
    tabLabel
      ? html`<div aria-hidden="true" class="ui dyn-tab" data-testid="dyn-tab">
          ${tabLabel}
        </div>`
      : nothing
  }
  ${
    metaLabel
      ? html`<div aria-hidden="true" class="ui dyn-meta" data-testid="dyn-meta">
          ${metaLabel}
        </div>`
      : nothing
  }
`;

const itemMetaLabel = (
  lock: Block["props"]["lock"],
  syncedRowId: string | undefined,
  selected: boolean,
  api: PanelApi
): string => {
  if (!selected) {
    return "";
  }
  const parts: string[] = [];
  if (syncedRowId) {
    parts.push(api.text("dynamic.syncedRow"));
  }
  const locked = effectiveLock(lock);
  if (locked.content || locked.design) {
    parts.push(
      api.text(locked.content ? "dynamic.lockAll" : "dynamic.lockDesign")
    );
  }
  return parts.join(" · ");
};

const blockCollabChrome = (
  blockId: string,
  targetLabel: string,
  selected: boolean,
  state: CanvasState,
  api: PanelApi
) => {
  const collab = state.collaboration;
  const peers = collab?.peersByBlock.get(blockId);
  const threads = collab?.openThreadsByBlock.get(blockId);
  const pinActive = Boolean(
    collab?.commentsOpen && threads?.some((t) => t.id === collab.activeThreadId)
  );
  const { collabRender } = state;
  return {
    hasPeers: Boolean(peers?.length),
    peerColor: peers?.[0] ? safeCollaboratorColor(peers[0].color) : undefined,
    peerPill: collabRender ? collabRender.renderPeerPill(peers) : nothing,
    pin:
      threads?.length && collab && collabRender
        ? collabRender.renderMarginCommentPin({
            active: pinActive,
            count: threads.length,
            onClick: () =>
              collab.onOpenTargetComments({ blockId, type: "block" }),
            phone: api.phone,
            selected,
            targetLabel,
            text: api.text,
          })
        : nothing,
  };
};

const rowCollabChrome = (
  rowId: string,
  rowIndex: number,
  selected: boolean,
  state: CanvasState,
  api: PanelApi
) => {
  const collab = state.collaboration;
  const peers = collab?.peersByRow.get(rowId);
  const threads = collab?.openThreadsByRow.get(rowId);
  const pinActive = Boolean(
    collab?.commentsOpen && threads?.some((t) => t.id === collab.activeThreadId)
  );
  const { collabRender } = state;
  return {
    frameStyle: peers?.[0]
      ? styleProperties({
          "--_mq-peer-color": safeCollaboratorColor(peers[0].color),
        })
      : nothing,
    hasPeers: Boolean(peers?.length),
    peerPill: collabRender ? collabRender.renderPeerPill(peers) : nothing,
    pin:
      threads?.length && collab && collabRender
        ? collabRender.renderMarginCommentPin({
            active: pinActive,
            count: threads.length,
            onClick: () => collab.onOpenTargetComments({ rowId, type: "row" }),
            phone: api.phone,
            selected,
            targetLabel: api.text("canvas.row", { row: rowIndex + 1 }),
            text: api.text,
          })
        : nothing,
  };
};

const renderBlock = (
  block: Block,
  /** Where the Block is, as `blockPlace` gives it. */
  where: TextValues,
  /** Whether it's the email's one stop for Tab, as `renderRows` says. */
  isTabStop: boolean,
  api: PanelApi,
  state: CanvasState,
  events: CanvasEvents
) => {
  const { text } = api;
  const style = api.email.settings.style ?? {};
  const mark = state.styleMarks.get(block.id);
  const selected = block.id === api.selectedBlock?.block.id;
  const rich = hasRichText(block);
  const type =
    block.type === "custom"
      ? (api.customBlocks?.get(block.props.customType)?.label ??
        blockTypeName(block.type, text))
      : blockTypeName(block.type, text);
  // As the device being viewed shows it.
  const drawn = api.device === "phone" ? onPhone(block) : block;
  const away = awayOf(block, api);
  if (away === "fold") {
    return renderFoldedBlock(block, where, isTabStop, api, events);
  }
  const diff = blockDiffMeta(block.id, state, api);
  const dynLabel = selected ? formatDynamicTabLabel(block.props.condition) : "";
  const blockMeta = itemMetaLabel(block.props.lock, undefined, selected, api);
  const collab = blockCollabChrome(block.id, type, selected, state, api);
  const blockStyle = {
    ...blockLook(drawn, style, isRtlEmail(api.email)),
    ...(collab.peerColor ? { "--_mq-peer-color": collab.peerColor } : {}),
  };
  return html`
    <div
      aria-current=${selected ? "true" : nothing}
      aria-describedby=${rich ? "block-keys" : "block-keys-no-text"}
      aria-label=${blockName(block, where, type, api)}
      class="block"
      data-ai-diff=${diff.kind}
      ?data-ai-has-text-diff=${diff.hasWordDiff}
      data-away=${away ?? nothing}
      data-block-id=${block.id}
      ?data-has-dyn-tab=${dynLabel !== ""}
      data-label=${type}
      ?data-peer-active=${collab.hasPeers}
      data-place=${place("block")}
      ?data-rich=${rich}
      data-style-mark=${mark?.kind ?? nothing}
      ?data-style-tagged=${mark?.tag !== undefined}
      role="group"
      style=${styleProperties(blockStyle)}
      tabindex=${isTabStop ? "0" : "-1"}
      @focus=${() => events.onBlockFocus(block.id)}
      @focusout=${events.onBlockFocusout}
    >
      ${renderDynamicChrome(dynLabel, blockMeta)} ${collab.peerPill}
      ${diff.header} ${renderDragHandle(text("canvas.dragBlock"))}
      ${renderStyleTag(mark)}
      ${away === "fade" ? renderAwayTag(block, api) : nothing}
      ${rich ? state.textOf(block.id) : nothing}
      ${renderBlockContent(drawn, {
        addingPlay: state.isAddingPlay(block.id),
        allowHtmlBlock: api.allowHtmlBlock,
        customBlocks: api.customBlocks,
        device: api.device,
        emailSettings: api.email.settings,
        failedImages: state.failedImages,
        htmlBlock: api.htmlBlock,
        lang: state.emailLang,
        liveCountdown: state.liveCountdown,
        onImageError: events.onImageError,
        openMedia: openMediaFor(block, selected, away, api),
        phone: api.phone,
        selected,
        socialIconsUrl: state.socialIconsUrl,
        style,
        table: api.table,
        text,
        uploading: state.isUploading(block.id),
      })}
      ${collab.pin} ${renderBlockOverlays(selected, rich, api)}
    </div>
  `;
};

const renderBlockOverlays = (
  selected: boolean,
  rich: boolean,
  api: PanelApi
) => {
  if (!selected) {
    return nothing;
  }
  return html`
    ${
      rich && api.editingText && !api.slashMenu ? renderFormatBar(api) : nothing
    }
    ${rich ? renderMergeTagPicker(api) : nothing}
    ${rich && api.simple ? renderSlashMenu(api) : nothing}
    ${
      !api.phone &&
      api.simple &&
      !rich &&
      !api.bar.moreOpen &&
      api.selectedBlock
        ? renderSimpleQuickBar(api.selectedBlock, api)
        : nothing
    }
    ${
      !api.phone && !api.simple && api.selectedBlock
        ? renderMarginActions(
            { kind: "block", position: api.selectedBlock },
            api
          )
        : nothing
    }
  `;
};

/** Vertical outer-margin quick-action capsule (↑ ↓ ⧉ 🗑) beside a selected Block or Row. */
const renderMarginActions = (
  target:
    | { kind: "block"; position: NonNullable<PanelApi["selectedBlock"]> }
    | { kind: "row"; position: NonNullable<PanelApi["selectedRow"]> },
  api: PanelApi
) => {
  const { text } = api;
  const label =
    target.kind === "block"
      ? text("bar.of", {
          name: blockTypeName(target.position.block.type, text),
        })
      : text("bar.of", {
          name: text("canvas.row", { row: target.position.rowIndex + 1 }),
        });
  return html`
    <div
      aria-label=${label}
      class="ui margin-actions"
      data-place=${place(
        target.kind === "block" ? "marginBlockActions" : "marginRowActions"
      )}
      data-testid="margin-actions"
      role="toolbar"
      @click=${(event: MouseEvent) => event.stopPropagation()}
    >
      ${actionsOf(target, api).map((button, index) => {
        const off = button.disabledWhy !== undefined;
        const descId = `margin-action-why-${button.action}`;
        const tooltip =
          button.disabledWhy ??
          (button.keys
            ? withKeys(button.label, button.keys.keys, text)
            : button.label);
        return html`
          ${
            off
              ? html`<span class="visually-hidden" id=${descId}
                  >${button.disabledWhy}</span
                >`
              : nothing
          }
          <button
            aria-describedby=${off ? descId : nothing}
            aria-disabled=${off ? "true" : nothing}
            aria-keyshortcuts=${button.keys?.shortcuts ?? nothing}
            aria-label=${button.label}
            class=${button.danger ? "icon-button danger" : "icon-button"}
            data-action=${button.action}
            data-tooltip=${tooltip}
            tabindex=${index === 0 ? "0" : "-1"}
            type="button"
            @click=${(event: MouseEvent) => {
              event.stopPropagation();
              if (!off) {
                button.onClick(event);
              }
            }}
          >
            ${button.icon}
          </button>
        `;
      })}
    </div>
  `;
};

/** Whether a Column has no Blocks drawn on the device being viewed. */
const isColumnEmpty = (column: Column, api: PanelApi) =>
  column.blocks.every((block) => awayOf(block, api) === "hide");

/** Tracks whether a pointer press started on a Column's own space rather than a Block inside it. */
let columnPressTarget: EventTarget | null = null;

const onColumnPointerDown = (event: PointerEvent) => {
  if (event.target === event.currentTarget) {
    columnPressTarget = event.currentTarget;
  } else if (columnPressTarget !== event.target) {
    columnPressTarget = null;
  }
};

/**
 * A Column, with its Blocks, and after each a + that adds a Block there. An
 * empty one has a button that opens the picker in it, one stop for Tab. In a
 * Row with no visible Blocks, focus there selects the Row, so Tab goes on to
 * the Selection bar with its settings.
 */
const renderColumn = (
  column: Column,
  /** Where the Column is, as `columnPlace` gives it. */
  where: TextValues,
  /** The Block that's the email's one stop for Tab, if any. */
  tabStop: string | undefined,
  /** Its Row's, when the Row has no visible Blocks at all. */
  emptyRowId: string | undefined,
  api: PanelApi,
  state: CanvasState,
  events: CanvasEvents
) => {
  const { blocks, id } = column;
  const addedInColumn = state.aiDiff?.addedBlocksByColumn.get(id) ?? [];
  const empty = isColumnEmpty(column, api) && addedInColumn.length === 0;
  const previewCtx = {
    emailLang: state.emailLang,
    failedImages: state.failedImages,
    socialIconsUrl: state.socialIconsUrl,
    style: api.email.settings.style ?? {},
    text: api.text,
  };
  const { ai } = api;
  const { aiRender } = state;
  const addedAt = (index: number) =>
    ai && aiRender
      ? addedInColumn
          .filter((item) => item.index === index)
          .map((item) =>
            aiRender.renderAddedBlockDiff(
              item.entry,
              item.previewBlock,
              ai,
              previewCtx,
              blockLook
            )
          )
      : nothing;
  const trailingAdded =
    ai && aiRender
      ? addedInColumn
          .filter((item) => item.index >= blocks.length)
          .map((item) =>
            aiRender.renderAddedBlockDiff(
              item.entry,
              item.previewBlock,
              ai,
              previewCtx,
              blockLook
            )
          )
      : nothing;
  /** A press that starts and ends on the Column's own space, not on a Block inside it, selects it. */
  const onClick = (event: MouseEvent) => {
    const startedOnSelf =
      event.detail === 0 || columnPressTarget === event.currentTarget;
    if (event.target === event.currentTarget && startedOnSelf) {
      columnPressTarget = null;
      api.selectColumn(id, false);
    }
  };
  return html`
    <div
      class=${empty ? "column empty" : "column"}
      data-column-id=${id}
      data-place=${place("column")}
      ?data-column-selected=${id === api.selectedColumn?.column.id}
      data-testid="column"
      style=${styleProperties(columnFrameLook(column))}
      @click=${onClick}
      @pointerdown=${onColumnPointerDown}
    >
      <div
        class="column-box"
        data-testid="column-box"
        data-label=${api.text("canvas.column", { column: where.column })}
        style=${styleProperties(
          columnBoxLook(api.device === "phone" ? onPhone(column) : column)
        )}
        @click=${onClick}
        @pointerdown=${onColumnPointerDown}
      >
        ${repeat(
          blocks,
          (block) => block.id,
          (block, blockIndex) =>
            awayOf(block, api) === "hide"
              ? addedAt(blockIndex)
              : html`
                  ${addedAt(blockIndex)}
                  ${renderBlock(
                    block,
                    { ...where, ...placeIn(blockIndex, blocks.length) },
                    block.id === tabStop,
                    api,
                    state,
                    events
                  )}
                  ${renderInsertPoint(
                    {
                      afterBlockId: block.id,
                      columnId: id,
                      index: blockIndex + 1,
                    },
                    api
                  )}
                `
        )}
        ${trailingAdded}
        ${
          empty
            ? (() => {
                const pickerOpen = api.adding.picker?.at.columnId === id;
                return html`
                  <div class="ui placeholder" data-testid="placeholder">
                    <button
                      aria-expanded=${pickerOpen ? "true" : "false"}
                      aria-haspopup="dialog"
                      aria-label=${api.text("canvas.addToColumn", where)}
                      class="placeholder-button"
                      data-place=${place("addBlocks")}
                      data-testid="add-blocks"
                      type="button"
                      @mousedown=${(event: MouseEvent) => {
                        if (pickerOpen) {
                          event.preventDefault();
                        }
                      }}
                      @click=${({ detail }: MouseEvent) => {
                        if (pickerOpen) {
                          api.closeAddPicker(detail === 0);
                        } else {
                          api.openPicker(
                            { columnId: id, index: 0 },
                            detail === 0
                          );
                        }
                      }}
                      @focusin=${() => {
                        if (emptyRowId !== undefined) {
                          events.onEmptyRowFocus(emptyRowId);
                        }
                      }}
                    >
                      <span class="placeholder-icon">${ICONS.plus}</span>
                      <span data-testid="placeholder-label"
                        >${api.text("canvas.dropHere")}</span
                      >
                    </button>
                    ${pickerOpen ? renderAddPicker(api, true) : nothing}
                  </div>
                `;
              })()
            : nothing
        }
      </div>
    </div>
  `;
};

/**
 * As in the export, where a Row without a color of its own takes the Email
 * style's, and for what's dragged out of it, which has no Row behind it.
 */
export const rowLook = (row: Row, style: EmailStyle) => {
  const styles = rowStyles(row);
  const background = rowBackground(row, style);
  return {
    ...styles,
    "--_mq-row-background": background,
    "background-color": background,
  };
};

/**
 * With no Rows, a slot to start one, which adds a Row with the layout picked.
 * Its layouts are one stop for Tab, with arrow keys between them.
 */
const renderStartRow = (api: PanelApi) => {
  const { text } = api;
  return html`
    <slot name="canvas-empty">
      <div class="ui start-row" data-testid="start-row">
        <div class="start-slot">
          <p class="start-title">${text("canvas.startTitle")}</p>
          <p class="start-text">${text("canvas.startText")}</p>
          <div
            aria-label=${text("canvas.startTitle")}
            class="start-layouts"
            data-place=${place("startLayouts")}
            role="group"
          >
            ${ROW_LAYOUTS.map(
              (layout, index) => html`
                <button
                  aria-label=${text("add.addLayout", { layout })}
                  class="add-tile"
                  data-tooltip=${text("add.addLayout", { layout })}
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
        </div>
      </div>
    </slot>
  `;
};

/**
 * The email's Rows, with their tags, Columns and Blocks.
 *
 * Of the Blocks, one is a stop for Tab: the selected Block, or with nothing
 * selected the first, and the arrow keys go to the others. So Tab from the
 * selected Block selects no other Block on its way to the Selection bar,
 * stopping only at the empty Columns' buttons after it. With a Row selected
 * no Block is a stop.
 */
export const renderRows = (
  api: PanelApi,
  state: CanvasState,
  events: CanvasEvents
) => {
  const { rows } = api.email;
  const addedRows = state.aiDiff?.addedRows ?? [];
  const previewCtx = {
    emailLang: state.emailLang,
    failedImages: state.failedImages,
    socialIconsUrl: state.socialIconsUrl,
    style: api.email.settings.style ?? {},
    text: api.text,
  };
  const { ai } = api;
  const { aiRender } = state;
  const looks = { blockLook, columnBoxLook, columnFrameLook, rowLook };
  if (rows.length === 0) {
    if (addedRows.length > 0 && ai && aiRender) {
      return html`${addedRows.map((item) =>
        aiRender.renderAddedRowDiff(
          item.entry,
          item.previewRow,
          ai,
          previewCtx,
          looks
        )
      )}`;
    }
    return renderStartRow(api);
  }
  const drawn = blocksIn(drawnEmail(api.email, api.device, api.notOnDevice));
  const selected = api.selectedBlock?.block.id;
  // The selected Block, unless it isn't drawn, as in a folded Row. With a Row
  // or a Column selected, no Block is a stop, so Tab and Shift+Tab leave the
  // selection alone.
  let tabStop =
    api.selectedRow || api.selectedColumn ? undefined : drawn[0]?.id;
  if (selected !== undefined && drawn.some(({ id }) => id === selected)) {
    tabStop = selected;
  }
  const addedRowsAt = (index: number) =>
    ai && aiRender
      ? addedRows
          .filter((item) => item.index === index)
          .map((item) =>
            aiRender.renderAddedRowDiff(
              item.entry,
              item.previewRow,
              ai,
              previewCtx,
              looks
            )
          )
      : nothing;
  const trailingRows =
    ai && aiRender
      ? addedRows
          .filter((item) => item.index >= rows.length)
          .map((item) =>
            aiRender.renderAddedRowDiff(
              item.entry,
              item.previewRow,
              ai,
              previewCtx,
              looks
            )
          )
      : nothing;
  return html`
    ${repeat(
      rows,
      (row) => row.id,
      (row, rowIndex) => html`
        ${addedRowsAt(rowIndex)}
        ${renderRow(row, rowIndex, tabStop, api, state, events)}
      `
    )}
    ${trailingRows}
  `;
};

/**
 * A Row, with its tag, its Columns and their Blocks, as the device being
 * viewed shows it, or its strip or nothing where it isn't on that device.
 */
const renderRowTag = (row: Row, api: PanelApi) => {
  const { showOn } = row.props;
  return html`
    <div
      aria-hidden="true"
      class="ui row-tag"
      data-place=${place("rowTag")}
      data-testid="row-tag"
      @click=${() => api.selectRow(row.id, false)}
    >
      ${api.text("canvas.rowTag")}${
        showOn === undefined
          ? nothing
          : html`<span
              data-testid="row-badge"
              data-tooltip=${api.text(SHOWN_ONLY_ON[showOn].words)}
              >${SHOWN_ONLY_ON[showOn].icon}</span
            >`
      }
    </div>
  `;
};

const renderFoldedRow = (
  row: Row,
  rowIndex: number,
  selected: boolean,
  api: PanelApi
) => html`
  <div
    class="row-frame"
    data-away="fold"
    data-place=${place("row")}
    data-row-id=${row.id}
    data-testid="row-frame"
    ?data-row-selected=${selected}
  >
    ${renderAwayStrip(
      row,
      api.text("canvas.row", { row: rowIndex + 1 }),
      api,
      () => api.selectRow(row.id, false)
    )}
  </div>
`;

const rowDiffMeta = (rowId: string, state: CanvasState, api: PanelApi) => {
  const entry = state.aiDiff?.rowEntries.get(rowId);
  return {
    header:
      entry && api.ai && state.aiRender
        ? state.aiRender.renderRowDiffHeader(entry, api.ai, api.text)
        : nothing,
    kind: entry?.kind ?? nothing,
  };
};

const renderRow = (
  row: Row,
  rowIndex: number,
  tabStop: string | undefined,
  api: PanelApi,
  state: CanvasState,
  events: CanvasEvents
) => {
  const away = awayOf(row, api);
  if (away === "hide") {
    return nothing;
  }
  const selected = row.id === api.selectedRow?.row.id;
  if (away === "fold") {
    return renderFoldedRow(row, rowIndex, selected, api);
  }
  const drawn = api.device === "phone" ? onPhone(row) : row;
  const { reverseOnPhone, stackOnPhone } = row.props;
  const stacked =
    api.device === "phone" && row.columns.length > 1 && stackOnPhone !== false;
  const emptyRowId = row.columns.every((col) => isColumnEmpty(col, api))
    ? row.id
    : undefined;
  const diff = rowDiffMeta(row.id, state, api);
  const rowDynLabel = selected
    ? formatDynamicTabLabel(row.props.condition, row.props.loop)
    : "";
  const rowMeta = itemMetaLabel(
    row.props.lock,
    row.props.syncedRowId,
    selected,
    api
  );
  const collab = rowCollabChrome(row.id, rowIndex, selected, state, api);
  return html`
    <div
      class="row-frame"
      data-ai-diff=${diff.kind}
      data-away=${away ?? nothing}
      ?data-has-dyn-tab=${rowDynLabel !== ""}
      ?data-peer-active=${collab.hasPeers}
      data-place=${place("row")}
      data-row-id=${row.id}
      data-testid="row-frame"
      ?data-row-selected=${selected}
      style=${collab.frameStyle}
    >
      ${renderDynamicChrome(rowDynLabel, rowMeta)} ${collab.peerPill}
      ${diff.header} ${renderRowTag(row, api)}
      ${renderStyleTag(state.styleMarks.get(row.id))}
      ${away === "fade" ? renderAwayTag(row, api) : nothing}
      <div
        class="row"
        data-style-mark=${state.styleMarks.get(row.id)?.kind ?? nothing}
        ?data-reversed=${stacked && reverseOnPhone === true}
        ?data-stacked=${stacked}
        data-testid="row"
        style=${styleProperties(rowLook(drawn, api.email.settings.style ?? {}))}
      >
        ${repeat(
          row.columns,
          (column) => column.id,
          (column, columnIndex) =>
            renderColumn(
              column,
              columnPlace(rowIndex, columnIndex),
              tabStop,
              emptyRowId,
              api,
              state,
              events
            )
        )}
      </div>
      ${collab.pin}
      ${
        selected && !api.phone && !api.simple && api.selectedRow
          ? renderMarginActions({ kind: "row", position: api.selectedRow }, api)
          : nothing
      }
    </div>
  `;
};
