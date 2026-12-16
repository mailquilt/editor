import type { ApplyResult, BlocksDocument } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import type { Announcements } from "./announcements.js";
import { place } from "./editor-places.js";
import { renderRefusalAlert } from "./field-controls.js";
import type { EditorFocus, FocusTarget } from "./focus.js";
import type { HostAppProperties } from "./host-app.js";
import { ICONS } from "./icons.js";
import { UPLOADABLE_TYPES, uploadWithHost } from "./image-uploads.js";
import { blocksIn, locate } from "./positions.js";
import { renderSheet } from "./sheet.js";
import type { Text } from "./text.js";

/** One image asset returned by a Host app's `media` provider. */
export interface MediaItem {
  id: string;
  url: string;
  name: string;
  alt?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  folder?: string | undefined;
  thumbnailUrl?: string | undefined;
  mimeType?: string | undefined;
  sizeBytes?: number | undefined;
}

/** Query passed to `MediaLibraryProvider.list()`. */
export interface MediaListQuery {
  query?: string | undefined;
  folder?: string | undefined;
  cursor?: string | undefined;
  signal: AbortSignal;
}

/** Page of image assets returned by `MediaLibraryProvider.list()`. */
export interface MediaListResult {
  items: readonly MediaItem[];
  nextCursor?: string | null | undefined;
  folders?: readonly string[] | undefined;
}

/** Host-supplied Media Library provider powering the built-in modal picker. */
export interface MediaLibraryProvider {
  list: (query: MediaListQuery) => Promise<MediaListResult>;
}

/** Context passed to the Host app's `pickImage` override. */
export interface ImagePickerContext {
  blockId: string;
  currentSrc?: string | undefined;
  kind: "image" | "video-thumbnail";
  signal: AbortSignal;
}

/** Result resolved by the Host app's `pickImage` override. */
export interface ImagePickerResult {
  url: string;
  alt?: string | undefined;
}

/** Whether a Block picks an Image `src` or a Video's `thumbnail`. */
export type MediaPickKind = ImagePickerContext["kind"];

/** Search debounce duration before issuing a new `media.list()` request. */
export const SEARCH_DEBOUNCE_MS = 200;

/** Stable skeleton tile count while loading a fresh page. */
const SKELETON_COUNT = 8;

const SKELETON_INDICES = Array.from(
  { length: SKELETON_COUNT },
  (_, index) => index
);

/** Formats an optional `W×H` dimension label when both values are positive numbers. */
export const formatDimensions = (
  item: Pick<MediaItem, "height" | "width">,
  text: Text
): string | undefined => {
  const { height, width } = item;
  if (
    typeof width === "number" &&
    typeof height === "number" &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  ) {
    return text("media.dimensions", {
      height: Math.round(height),
      width: Math.round(width),
    });
  }
};

/** Builds the concise selected-item summary shown in the modal footer. */
export const formatMediaSummary = (item: MediaItem, text: Text) => {
  const parts = [item.name];
  const dims = formatDimensions(item, text);
  if (dims) {
    parts.push(dims);
  }
  if (typeof item.alt === "string" && item.alt.trim().length > 0) {
    parts.push(text("media.altIncluded"));
  }
  return parts.join(" · ");
};

/** Normalizes a host pagination cursor: non-empty string or `undefined`. */
const normalizeCursor = (cursor: unknown): string | undefined =>
  typeof cursor === "string" && cursor.length > 0 ? cursor : undefined;

/** Appends new items while avoiding duplicate IDs across paginated responses. */
export const mergeMediaItems = (
  existing: readonly MediaItem[],
  incoming: readonly MediaItem[]
): readonly MediaItem[] => {
  if (existing.length === 0) {
    return [...incoming];
  }
  const seen = new Set(existing.map(({ id }) => id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
};

/** Normalizes optional folder names from a host list result. */
const normalizeFolders = (folders: unknown): readonly string[] | undefined => {
  if (!Array.isArray(folders)) {
    return undefined;
  }
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const entry of folders) {
    if (typeof entry === "string" && entry.trim().length > 0) {
      const name = entry.trim();
      if (!seen.has(name)) {
        seen.add(name);
        clean.push(name);
      }
    }
  }
  return clean;
};

/** Whether a pointer event landed on a `<dialog>`'s backdrop outside its box. */
const isOutsideDialog = (dialog: HTMLDialogElement, event: MouseEvent) => {
  if (event.target !== dialog) {
    return false;
  }
  const { bottom, left, right, top } = dialog.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x < left || x > right || y < top || y > bottom;
};

/** Measures the live rendered column count of the thumbnail grid for Up/Down arrow navigation. */
const gridColumnsOf = (grid: HTMLElement) => {
  const tiles = [...grid.querySelectorAll<HTMLElement>('[role="option"]')];
  if (tiles.length < 2) {
    return 1;
  }
  const firstTop = tiles[0]?.getBoundingClientRect().top ?? 0;
  let cols = 0;
  for (const tile of tiles) {
    if (Math.abs(tile.getBoundingClientRect().top - firstTop) <= 2) {
      cols += 1;
    } else {
      break;
    }
  }
  return Math.max(1, cols);
};

export const mediaLibraryStyles = css`
  /* ==================== MEDIA LIBRARY MODAL (DESKTOP) ==================== */
  dialog.media-dialog {
    --_mq-media-rail: color-mix(
      in srgb,
      var(--_mq-segments-track) 55%,
      var(--_mq-surface-raised)
    );
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    display: grid;
    grid-template-areas:
      "title search bar"
      "body  body   body"
      "foot  foot   foot";
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: min(620px, calc(100dvh - 48px));
    inset: 0;
    margin: auto;
    max-width: none;
    overflow: hidden;
    padding: 0;
    position: fixed;
    transition:
      opacity var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      transform var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      overlay var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete,
      display var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete;
    width: min(840px, calc(100vw - 32px));
  }

  dialog.media-dialog[data-has-folders] {
    grid-template-areas:
      "title   bar"
      "search  body"
      "folders body"
      "foot    foot";
    grid-template-columns: 204px minmax(0, 1fr);
    grid-template-rows: minmax(52px, auto) auto minmax(0, 1fr) auto;
  }

  dialog.media-dialog:focus {
    outline: none;
  }

  dialog.media-dialog:not([open]) {
    display: none;
    opacity: 0;
    transform: scale(var(--_mq-pop-scale));
  }

  dialog.media-dialog::backdrop {
    background: var(--mq-color-scrim);
    transition:
      opacity var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      overlay var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete,
      display var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete;
  }

  dialog.media-dialog:not([open])::backdrop {
    opacity: 0;
  }

  @starting-style {
    dialog.media-dialog[open] {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }

    dialog.media-dialog[open]::backdrop {
      opacity: 0;
    }
  }

  /* ==================== PHONE SHEET OVERRIDES ==================== */
  dialog.sheet.media-sheet {
    height: min(88dvh, var(--_mq-panel-height));
    max-height: min(92dvh, calc(100dvh - 24px));
    padding-block-end: 0;
  }

  dialog.sheet.media-sheet .sheet-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px var(--mq-space-4) var(--mq-space-4);
  }

  /* ==================== HEADER & DESKTOP SPLIT CELLS ==================== */
  .media-title-cell {
    align-items: center;
    background: var(--_mq-surface-raised);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    grid-area: title;
    min-height: 52px;
    padding-inline: 20px 12px;
  }

  dialog.media-dialog[data-has-folders] .media-title-cell {
    background: var(--_mq-media-rail);
    border-block-end: 0;
    border-inline-end: 1px solid var(--_mq-hairline);
    min-height: 52px;
    padding-block: 10px;
    padding-inline: 20px 12px;
  }

  .media-search-cell {
    align-items: center;
    background: var(--_mq-surface-raised);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    grid-area: search;
    justify-content: flex-end;
    min-height: 52px;
    min-width: 0;
    padding-inline: 8px;
  }

  .media-search-cell .media-search {
    max-width: 248px;
  }

  dialog.media-dialog[data-has-folders] .media-search-cell {
    background: var(--_mq-media-rail);
    border-block-end: 0;
    border-inline-end: 1px solid var(--_mq-hairline);
    justify-content: stretch;
    min-height: 0;
    padding: 2px 12px 12px;
  }

  dialog.media-dialog[data-has-folders] .media-search-cell .media-search {
    max-width: none;
    width: 100%;
  }

  dialog.media-dialog .media-search input {
    font-size: var(--mq-font-size-small);
    height: 30px;
    padding-inline: 28px 28px;
  }

  dialog.media-dialog[data-has-folders] .media-search input:not(:focus) {
    background: var(--_mq-surface-well-nested);
  }

  dialog.media-dialog .media-search-icon {
    inset-inline-start: 8px;
  }

  dialog.media-dialog .media-search-icon .icon {
    height: 14px;
    width: 14px;
  }

  dialog.media-dialog .media-search-clear {
    height: 24px;
    inset-inline-end: 3px;
    width: 24px;
  }

  .media-bar-cell {
    align-items: center;
    background: var(--_mq-surface-raised);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    gap: 8px;
    grid-area: bar;
    justify-content: flex-end;
    min-height: 52px;
    min-width: 0;
    padding-inline: 4px 12px;
  }

  dialog.media-dialog[data-has-folders] .media-bar-cell {
    justify-content: space-between;
    padding-inline: 20px 12px;
  }

  .media-folder-heading {
    color: var(--mq-color-text);
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    letter-spacing: -0.01em;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .media-bar-actions {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 8px;
  }

  .media-foot-cell {
    display: flex;
    flex-direction: column;
    grid-area: foot;
    min-width: 0;
  }

  .media-head {
    align-items: center;
    background: var(--_mq-surface-raised);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    flex: none;
    gap: var(--mq-space-2);
    justify-content: space-between;
    min-height: 52px;
    padding-block: 10px;
    padding-inline: 20px 14px;
  }

  .media-sheet .media-head {
    min-height: 48px;
    padding-block: 4px 10px;
    padding-inline: var(--mq-space-4) 10px;
  }

  .media-title {
    color: var(--mq-color-text);
    font-size: var(--_mq-font-size-panel-title);
    font-weight: 600;
    letter-spacing: -0.012em;
    margin: 0;
  }

  .media-sheet .media-title {
    font-size: var(--_mq-font-size-sheet-title);
  }

  .media-close {
    height: 30px;
    width: 30px;
  }

  .media-sheet .media-close {
    height: 44px;
    width: 44px;
  }

  /* ==================== SEARCH, UPLOAD & FOLDERS ==================== */
  .media-toolbar {
    background: var(--_mq-surface-raised);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 10px;
    padding: 12px 20px;
  }

  .media-sheet .media-toolbar {
    padding: 10px var(--mq-space-4);
  }

  .media-search-row {
    align-items: center;
    display: flex;
    gap: 8px;
  }

  .media-sheet .media-search-row {
    flex-wrap: wrap;
  }

  .media-search {
    align-items: center;
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    position: relative;
  }

  .media-sheet .media-search {
    flex: 1 1 180px;
  }

  .media-search-icon {
    color: var(--mq-color-text-muted);
    display: inline-flex;
    inset-block: 0;
    inset-inline-start: 10px;
    margin-block: auto;
    pointer-events: none;
    position: absolute;
    align-items: center;
  }

  .media-search-icon .icon {
    height: 15px;
    width: 15px;
  }

  .media-search input {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    height: 34px;
    min-width: 0;
    padding-block: 0;
    padding-inline: 32px 34px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  .media-sheet .media-search input {
    font-size: max(16px, 1em);
    min-height: 44px;
    padding-inline-end: 46px;
  }

  .media-search input::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  @media (hover: hover) and (pointer: fine) {
    .media-search input:hover:not(:focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .media-search input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .media-search-clear {
    height: 26px;
    inset-block: 0;
    inset-inline-end: 4px;
    margin-block: auto;
    position: absolute;
    width: 26px;
  }

  .media-sheet .media-search-clear {
    height: 44px;
    inset-inline-end: 0;
    width: 44px;
  }

  .media-search-clear .icon {
    height: 14px;
    width: 14px;
  }

  .media-upload-btn {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 6px;
    height: 30px;
    white-space: nowrap;
  }

  .media-sheet .media-upload-btn {
    min-height: 44px;
  }

  .media-upload-btn .icon {
    height: 14px;
    width: 14px;
  }

  .media-upload-btn[aria-disabled="true"] {
    cursor: default;
    opacity: 0.72;
  }

  /* ==================== FOLDER SIDEBAR & PHONE STRIP ==================== */
  .media-sidebar {
    background: var(--_mq-media-rail);
    border-inline-end: 1px solid var(--_mq-hairline);
    display: flex;
    flex-direction: column;
    gap: 1px;
    grid-area: folders;
    min-height: 0;
    overflow-y: auto;
    padding: 0 12px 14px;
  }

  .media-sidebar-label {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: var(--_mq-font-size-tag);
    font-weight: 600;
    letter-spacing: 0.01em;
    padding: 14px 8px 5px;
    -webkit-user-select: none;
    user-select: none;
  }

  .media-folder-item {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    flex: none;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 8px;
    height: 32px;
    padding: 0 8px;
    text-align: start;
    transition:
      background-color 140ms ease,
      color 140ms ease;
    width: 100%;
  }

  .media-folder-item .icon {
    flex: none;
    height: 14px;
    opacity: 0.72;
    transition: opacity 140ms ease;
    width: 14px;
  }

  .media-folder-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .media-folder-item:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  /* Phone folder segmented strip */
  .media-folders {
    background: var(--_mq-segments-track);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-segments-track-shadow);
    display: flex;
    flex-wrap: nowrap;
    gap: 2px;
    overflow-x: auto;
    padding: 2px;
  }

  .media-folders .media-folder-item {
    border-radius: calc(var(--mq-radius-small) - 2px);
    height: auto;
    justify-content: center;
    min-height: 44px;
    padding: 0 12px;
    width: auto;
  }

  .media-folders .media-folder-label {
    overflow: visible;
    text-overflow: clip;
  }

  @media (hover: hover) and (pointer: fine) {
    .media-sidebar .media-folder-item:hover:not([aria-pressed="true"]) {
      background: color-mix(in srgb, var(--mq-color-text) 4.5%, transparent);
      color: var(--mq-color-text);
    }

    .media-folders .media-folder-item:hover:not([aria-pressed="true"]) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }

    .media-folder-item:hover:not([aria-pressed="true"]) .icon {
      opacity: 0.9;
    }
  }

  .media-sidebar .media-folder-item[aria-pressed="true"] {
    background: color-mix(in srgb, var(--mq-color-text) 8%, transparent);
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .media-folders .media-folder-item[aria-pressed="true"] {
    background: var(--_mq-segment-chosen);
    box-shadow: var(--_mq-segment-chosen-shadow);
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .media-folder-item[aria-pressed="true"] .icon {
    color: var(--mq-color-text);
    opacity: 1;
  }

  @media (forced-colors: active) {
    .media-folder-item[aria-pressed="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* ==================== SCROLL BODY & GRID ==================== */
  .media-body {
    container-type: inline-size;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 14px;
    grid-area: body;
    min-height: 0;
    min-width: 0;
    overflow-y: auto;
    padding: 16px 20px 20px;
  }

  .media-grid {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  @container (max-width: 700px) {
    .media-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @container (max-width: 480px) {
    .media-grid {
      gap: 8px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .media-sheet .media-grid {
    gap: 8px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  /* ==================== THUMBNAIL TILE ==================== */
  .media-tile {
    align-items: stretch;
    background: var(--_mq-surface-raised);
    border: 1px solid var(--_mq-hairline);
    border-radius: var(--mq-radius);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    margin: 0;
    min-width: 0;
    overflow: hidden;
    padding: 0;
    position: relative;
    text-align: start;
    transition:
      border-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .media-tile:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .media-tile:hover:not([aria-selected="true"]) {
      border-color: var(--_mq-ctrl-border-hover);
      box-shadow: var(--mq-shadow-small);
    }
  }

  .media-tile[aria-selected="true"] {
    border-color: var(--mq-color-accent);
    box-shadow:
      0 0 0 1px var(--mq-color-accent),
      0 0 0 3px var(--mq-color-accent-soft);
  }

  .media-tile:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  @media (forced-colors: active) {
    .media-tile[aria-selected="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* Quiet matte well with subtle transparency grid so photos sit edge-to-edge while transparent logos stay legible. */
  .media-thumb {
    --_mq-checker: color-mix(in srgb, var(--mq-color-text) 4.5%, transparent);
    align-items: center;
    aspect-ratio: 16 / 10;
    background-color: var(--_mq-surface-well);
    background-image:
      linear-gradient(45deg, var(--_mq-checker) 25%, transparent 25%),
      linear-gradient(-45deg, var(--_mq-checker) 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, var(--_mq-checker) 75%),
      linear-gradient(-45deg, transparent 75%, var(--_mq-checker) 75%);
    background-position:
      0 0,
      0 6px,
      6px -6px,
      -6px 0;
    background-size: 12px 12px;
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    justify-content: center;
    overflow: hidden;
    padding: 0;
    position: relative;
    width: 100%;
  }

  .media-thumb img {
    display: block;
    height: 100%;
    max-height: 100%;
    max-width: 100%;
    object-fit: contain;
    -webkit-user-select: none;
    user-select: none;
    width: 100%;
  }

  .media-thumb-fallback {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    flex-direction: column;
    font-size: var(--_mq-font-size-tag);
    gap: 4px;
    justify-content: center;
    text-align: center;
  }

  .media-thumb-fallback .icon {
    height: 20px;
    opacity: 0.7;
    width: 20px;
  }

  .media-check {
    align-items: center;
    background: var(--mq-color-accent);
    border-radius: 50%;
    box-shadow:
      0 0 0 2px var(--_mq-surface-raised),
      var(--mq-shadow-small);
    color: var(--mq-color-on-accent);
    display: inline-flex;
    height: 18px;
    inset-block-start: 8px;
    inset-inline-end: 8px;
    justify-content: center;
    position: absolute;
    width: 18px;
  }

  .media-check .icon {
    height: 12px;
    width: 12px;
  }

  .media-meta {
    background: transparent;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 8px 10px 9px;
  }

  .media-name {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .media-dims {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-variant-numeric: tabular-nums;
    line-height: 1.35;
    min-height: 15px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* ==================== SKELETON LOADING ==================== */
  .media-skeleton-tile {
    background: var(--_mq-surface-raised);
    border: 1px solid var(--_mq-hairline);
    border-radius: var(--mq-radius);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .media-skeleton-thumb {
    aspect-ratio: 16 / 10;
    background: var(--mq-color-surface-hover);
    border-block-end: 1px solid var(--_mq-hairline);
  }

  .media-skeleton-meta {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 8px 9px 9px;
  }

  .media-skeleton-line {
    background: var(--mq-color-surface-hover);
    border-radius: 4px;
    height: 11px;
    width: 78%;
  }

  .media-skeleton-line.short {
    height: 10px;
    width: 44%;
  }

  @media (prefers-reduced-motion: no-preference) {
    .media-skeleton-thumb,
    .media-skeleton-line {
      animation: media-pulse 1.4s ease-in-out 250ms infinite;
    }
  }

  @keyframes media-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.45;
    }
  }

  /* ==================== EMPTY & ERROR STATES ==================== */
  .media-empty {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1.5px dashed var(--mq-color-border-strong);
    border-radius: var(--mq-radius);
    color: var(--mq-color-text-muted);
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 8px;
    justify-content: center;
    margin: auto 0;
    min-height: 220px;
    padding: var(--mq-space-5) var(--mq-space-4);
    text-align: center;
  }

  .media-empty-icon {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: 50%;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    height: 40px;
    justify-content: center;
    margin-block-end: 2px;
    width: 40px;
  }

  .media-empty-icon .icon {
    height: 20px;
    width: 20px;
  }

  .media-empty-title {
    color: var(--mq-color-text);
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0;
  }

  .media-empty-hint {
    font-size: var(--mq-font-size-small);
    margin: 0;
    max-width: 38ch;
  }

  .media-empty-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
    margin-block-start: 6px;
  }

  .media-sheet .media-empty-actions .text-button,
  .media-sheet .media-alert-actions .text-button {
    min-height: 44px;
  }

  .media-alert {
    --_mq-danger-surface: color-mix(
      in srgb,
      var(--mq-color-danger) 8%,
      var(--mq-color-surface)
    );
    --_mq-danger-border: color-mix(
      in srgb,
      var(--mq-color-danger) 28%,
      var(--mq-color-border)
    );
    align-items: flex-start;
    background: var(--_mq-danger-surface);
    border: 1px solid var(--_mq-danger-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    display: flex;
    gap: 10px;
    padding: 10px 12px;
  }

  .media-alert > .icon {
    color: var(--mq-color-danger);
    margin-block-start: 2px;
  }

  .media-alert-body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .media-alert-body p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .media-alert-actions {
    display: flex;
    gap: 8px;
  }

  .media-refusal-slot {
    flex: none;
    padding: 0 20px 10px;
  }

  dialog.media-dialog[data-has-folders] .media-refusal-slot {
    border-block-start: 1px solid var(--_mq-hairline);
    padding-block-start: 10px;
  }

  .media-sheet .media-refusal-slot {
    padding: 0 var(--mq-space-4) 10px;
  }

  .media-refusal-alert {
    --_mq-danger-surface: color-mix(
      in srgb,
      var(--mq-color-danger) 8%,
      var(--mq-color-surface)
    );
    --_mq-danger-border: color-mix(
      in srgb,
      var(--mq-color-danger) 28%,
      var(--mq-color-border)
    );
    background: var(--_mq-danger-surface);
    border: 1px solid var(--_mq-danger-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
    overflow-wrap: anywhere;
    padding: 8px 10px;
  }

  /* ==================== PAGINATION ==================== */
  .media-more {
    align-items: center;
    display: flex;
    flex-direction: column;
    gap: 8px;
    justify-content: center;
    padding-block: 4px;
  }

  .media-more-btn {
    align-items: center;
    display: inline-flex;
    gap: 8px;
    height: 32px;
    padding: 0 16px;
  }

  .media-sheet .media-more-btn {
    min-height: 44px;
    padding: 0 20px;
  }

  /* ==================== FOOTER BAR ==================== */
  .media-foot {
    align-items: center;
    background: var(--_mq-surface-raised);
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex: none;
    gap: 12px;
    justify-content: space-between;
    min-height: 54px;
    padding: 10px 20px;
  }

  .media-summary {
    color: var(--mq-color-text-muted);
    flex: 1 1 auto;
    font-size: var(--mq-font-size-small);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .media-summary[data-selected] {
    color: var(--mq-color-text);
    font-weight: 500;
  }

  .media-foot-actions {
    align-items: center;
    display: flex;
    flex: none;
    gap: 8px;
  }

  .media-foot-actions .text-button {
    height: 32px;
  }

  .media-foot-actions .text-button:disabled {
    cursor: default;
    opacity: 0.45;
  }

  .media-sheet .media-foot {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
    padding: 10px var(--mq-space-4) calc(12px + env(safe-area-inset-bottom));
  }

  .media-sheet .media-foot-actions {
    display: grid;
    gap: 8px;
    grid-template-columns: 1fr 1fr;
  }

  .media-sheet .media-foot-actions .text-button {
    min-height: 44px;
  }
`;

interface MediaLibraryHost {
  announcements: Pick<Announcements, "say">;
  email: () => BlocksDocument | undefined;
  focus: Pick<EditorFocus, "focusWhenRendered">;
  media: () => HostAppProperties["media"];
  onRefusal?: (blockId: string, message: string) => void;
  phone: () => boolean;
  pickImage: () => HostAppProperties["pickImage"];
  requestUpdate: () => void;
  selectBlock: (blockId: string) => void;
  setImage: (
    blockId: string,
    url: string,
    options?: { alt?: string | undefined; wantPlay?: boolean }
  ) => ApplyResult | undefined;
  text: Text;
  uploadImage: () => HostAppProperties["uploadImage"];
}

interface ModalSession {
  blockId: string;
  error: string | undefined;
  failedThumbs: Set<string>;
  fetchedFolder: string | undefined;
  fetchedQuery: string;
  focusedId: string | undefined;
  folder: string | undefined;
  folders: readonly string[];
  fromKeyboard: boolean;
  items: readonly MediaItem[];
  kind: MediaPickKind;
  listController: AbortController | undefined;
  loadMoreError: string | undefined;
  loadingMore: boolean;
  nextCursor: string | undefined;
  onPicked?: ((url: string, alt?: string) => boolean | undefined) | undefined;
  opener: HTMLElement | undefined;
  query: string;
  refusal: { count: number; message: string } | undefined;
  searchTimer: ReturnType<typeof setTimeout> | undefined;
  selectedId: string | undefined;
  status: "error" | "loading" | "ready";
  uploadController: AbortController | undefined;
  uploading: boolean;
}

interface BlockPickError {
  count: number;
  message: string;
  src: unknown;
}

export type MediaLibraryController = ReturnType<typeof createMediaLibrary>;

const hasKeyModifier = (event: KeyboardEvent) =>
  event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;

const nextGridIndex = (
  key: string,
  index: number,
  count: number,
  grid: HTMLElement
): number | undefined => {
  const inlineStep = getComputedStyle(grid).direction === "rtl" ? -1 : 1;
  switch (key) {
    case "ArrowRight": {
      return Math.max(0, Math.min(count - 1, index + inlineStep));
    }
    case "ArrowLeft": {
      return Math.max(0, Math.min(count - 1, index - inlineStep));
    }
    case "ArrowDown": {
      return Math.min(count - 1, index + gridColumnsOf(grid));
    }
    case "ArrowUp": {
      const up = index - gridColumnsOf(grid);
      return up >= 0 ? up : undefined;
    }
    case "Home": {
      return 0;
    }
    case "End": {
      return count - 1;
    }
    default: {
      return undefined;
    }
  }
};

export const createMediaLibrary = ({
  announcements,
  email: currentEmail,
  focus,
  media: hostMedia,
  onRefusal,
  phone,
  pickImage: hostPickImage,
  requestUpdate,
  selectBlock,
  setImage,
  text,
  uploadImage: hostUploadImage,
}: MediaLibraryHost) => {
  let session: ModalSession | undefined;
  /** Active host `pickImage` calls, keyed by Block ID. */
  const pendingPicks = new Map<string, AbortController>();
  /** Refusal or error from `pickImage` per Block, cleared once its URL changes. */
  const blockErrors = new Map<string, BlockPickError>();

  const srcOf = (blockId: string) => {
    const email = currentEmail();
    const block = email && locate(email, blockId)?.block;
    if (block?.type === "video") {
      return block.props.thumbnail;
    }
    return block?.type === "image" ? block.props.src : undefined;
  };

  const abortPick = (blockId: string) => {
    pendingPicks.get(blockId)?.abort();
    pendingPicks.delete(blockId);
  };

  const stopSessionRequests = (active: ModalSession) => {
    clearTimeout(active.searchTimer);
    active.searchTimer = undefined;
    active.listController?.abort();
    active.listController = undefined;
    active.uploadController?.abort();
    active.uploadController = undefined;
  };

  const restoreOpenerFocus = (
    targetId: string,
    opener: HTMLElement | undefined,
    fromKeyboard: boolean
  ) => {
    const email = currentEmail();
    const isBlock = Boolean(email && locate(email, targetId));
    const fallback: FocusTarget = isBlock
      ? { blockId: targetId, on: "block" }
      : { on: "more" };
    focus.focusWhenRendered(
      { element: opener, fallback, on: "mediaOpener" },
      { focusVisible: fromKeyboard }
    );
  };

  const recordBlockError = (blockId: string, message: string) => {
    const previous = blockErrors.get(blockId);
    blockErrors.set(blockId, {
      count: (previous?.count ?? 0) + 1,
      message,
      src: srcOf(blockId),
    });
    announcements.say(message);
    onRefusal?.(blockId, message);
    requestUpdate();
  };

  const recordModalRefusal = (active: ModalSession, message: string) => {
    active.refusal = {
      count: (active.refusal?.count ?? 0) + 1,
      message,
    };
    announcements.say(message);
    requestUpdate();
  };

  const close = (returnFocus = true, focusVisible?: boolean) => {
    if (!session) {
      return;
    }
    const closing = session;
    stopSessionRequests(closing);
    session = undefined;
    requestUpdate();
    if (returnFocus) {
      restoreOpenerFocus(
        closing.blockId,
        closing.opener,
        focusVisible ?? closing.fromKeyboard
      );
    }
  };

  const prepareFetch = (active: ModalSession, append: boolean) => {
    if (append) {
      active.loadingMore = true;
      active.loadMoreError = undefined;
      return;
    }
    active.status = "loading";
    active.error = undefined;
    active.loadMoreError = undefined;
    active.loadingMore = false;
    active.items = [];
    active.nextCursor = undefined;
    active.selectedId = undefined;
    active.focusedId = undefined;
    active.failedThumbs.clear();
  };

  const buildListQuery = (
    active: ModalSession,
    append: boolean,
    signal: AbortSignal
  ): MediaListQuery => {
    const trimmedQuery = active.query.trim();
    return {
      ...(append && active.nextCursor ? { cursor: active.nextCursor } : {}),
      ...(active.folder ? { folder: active.folder } : {}),
      ...(trimmedQuery ? { query: trimmedQuery } : {}),
      signal,
    };
  };

  const applyListResult = (
    active: ModalSession,
    result: MediaListResult,
    append: boolean,
    requestedQuery: string,
    requestedFolder: string | undefined,
    announce: boolean
  ) => {
    const previousCount = active.items.length;
    const nextFolders = normalizeFolders(result.folders);
    if (nextFolders !== undefined) {
      active.folders = nextFolders;
    }
    active.items = append
      ? mergeMediaItems(active.items, result.items)
      : [...result.items];
    active.fetchedQuery = requestedQuery;
    active.fetchedFolder = requestedFolder;
    active.nextCursor = normalizeCursor(result.nextCursor);
    active.loadingMore = false;
    active.status = "ready";
    if (
      active.focusedId !== undefined &&
      !active.items.some(({ id }) => id === active.focusedId)
    ) {
      active.focusedId = undefined;
    }
    if (append) {
      const addedCount = active.items.length - previousCount;
      if (addedCount > 0) {
        announcements.say(text("media.moreLoaded", { count: addedCount }));
        const firstNew = active.items[previousCount];
        if (!active.nextCursor && firstNew) {
          active.focusedId = firstNew.id;
          focus.focusWhenRendered({ itemId: firstNew.id, on: "mediaTile" });
        }
      }
      return;
    }
    if (announce) {
      if (active.items.length === 0) {
        if (requestedQuery) {
          announcements.say(
            text("media.noSearchMatch", { query: requestedQuery })
          );
        } else if (requestedFolder) {
          announcements.say(
            text("media.emptyFolder", { folder: requestedFolder })
          );
        } else {
          announcements.say(text("media.emptyTitle"));
        }
      } else {
        announcements.say(
          active.items.length === 1
            ? text("media.resultsOne")
            : text("media.resultsCount", { count: active.items.length })
        );
      }
    }
  };

  const fetchList = async ({
    announce = false,
    append = false,
  }: {
    announce?: boolean;
    append?: boolean;
  } = {}) => {
    const active = session;
    const provider = hostMedia();
    if (!(active && provider)) {
      return;
    }
    clearTimeout(active.searchTimer);
    active.searchTimer = undefined;
    active.listController?.abort();
    const controller = new AbortController();
    active.listController = controller;
    const requestedQuery = active.query.trim();
    const requestedFolder = active.folder;

    prepareFetch(active, append);
    requestUpdate();

    try {
      const result = await provider.list(
        buildListQuery(active, append, controller.signal)
      );
      if (
        session !== active ||
        active.listController !== controller ||
        controller.signal.aborted
      ) {
        return;
      }
      active.listController = undefined;
      if (!(result && Array.isArray(result.items))) {
        throw new Error(text("media.loadFailed"));
      }
      applyListResult(
        active,
        result,
        append,
        requestedQuery,
        requestedFolder,
        announce
      );
      requestUpdate();
    } catch (error) {
      if (
        session !== active ||
        active.listController !== controller ||
        controller.signal.aborted
      ) {
        return;
      }
      active.listController = undefined;
      const message =
        error instanceof Error && error.message
          ? error.message
          : text("media.loadFailed");
      if (append) {
        active.loadingMore = false;
        active.loadMoreError = message;
      } else {
        active.status = "error";
        active.error = message;
      }
      announcements.say(message);
      requestUpdate();
    }
  };

  const runHostPicker = async (
    blockId: string,
    kind: MediaPickKind,
    opener: HTMLElement | undefined,
    fromKeyboard: boolean
  ) => {
    const pickImage = hostPickImage();
    if (!pickImage) {
      return;
    }
    abortPick(blockId);
    blockErrors.delete(blockId);
    const controller = new AbortController();
    pendingPicks.set(blockId, controller);
    const currentSrc = srcOf(blockId);
    const context: ImagePickerContext = {
      blockId,
      ...(typeof currentSrc === "string" ? { currentSrc } : {}),
      kind,
      signal: controller.signal,
    };

    try {
      const picked = await pickImage(context);
      if (
        pendingPicks.get(blockId) !== controller ||
        controller.signal.aborted
      ) {
        return;
      }
      pendingPicks.delete(blockId);
      if (picked === null || picked === undefined) {
        if (opener?.isConnected) {
          restoreOpenerFocus(blockId, opener, fromKeyboard);
        }
        return;
      }
      if (typeof picked.url !== "string") {
        recordBlockError(blockId, text("invalid.imageUrl"));
        return;
      }
      const alt = typeof picked.alt === "string" ? picked.alt : undefined;
      const applied = setImage(blockId, picked.url, { alt });
      if (applied?.ok || applied?.code === "unchanged") {
        blockErrors.delete(blockId);
        announcements.say(text("media.selected"));
        restoreOpenerFocus(blockId, opener, fromKeyboard);
      } else {
        recordBlockError(blockId, text("invalid.imageUrl"));
      }
    } catch (error) {
      if (
        pendingPicks.get(blockId) !== controller ||
        controller.signal.aborted
      ) {
        return;
      }
      pendingPicks.delete(blockId);
      const message =
        error instanceof Error && error.message
          ? error.message
          : text("media.pickFailed");
      recordBlockError(blockId, message);
    }
  };

  const open = (
    blockId: string,
    kind: MediaPickKind,
    opener?: HTMLElement,
    fromKeyboard = false
  ) => {
    selectBlock(blockId);
    if (hostPickImage()) {
      void runHostPicker(blockId, kind, opener, fromKeyboard);
      return;
    }
    if (!hostMedia()) {
      return;
    }
    if (session) {
      stopSessionRequests(session);
    }
    blockErrors.delete(blockId);
    session = {
      blockId,
      error: undefined,
      failedThumbs: new Set(),
      fetchedFolder: undefined,
      fetchedQuery: "",
      focusedId: undefined,
      folder: undefined,
      folders: [],
      fromKeyboard,
      items: [],
      kind,
      listController: undefined,
      loadMoreError: undefined,
      loadingMore: false,
      nextCursor: undefined,
      opener,
      query: "",
      refusal: undefined,
      searchTimer: undefined,
      selectedId: undefined,
      status: "loading",
      uploadController: undefined,
      uploading: false,
    };
    void fetchList({ append: false });
    if (!phone() || fromKeyboard) {
      focus.focusWhenRendered(
        { on: "mediaSearch" },
        { focusVisible: fromKeyboard }
      );
    }
  };

  const setQuery = (value: string) => {
    const active = session;
    if (!active) {
      return;
    }
    active.query = value;
    active.refusal = undefined;
    clearTimeout(active.searchTimer);
    active.listController?.abort();
    active.listController = undefined;
    active.loadingMore = false;
    active.searchTimer = setTimeout(() => {
      if (session === active) {
        void fetchList({ announce: true, append: false });
      }
    }, SEARCH_DEBOUNCE_MS);
    requestUpdate();
  };

  const clearSearch = (focusInput = true) => {
    const active = session;
    if (!active) {
      return;
    }
    active.query = "";
    active.refusal = undefined;
    void fetchList({ announce: true, append: false });
    if (focusInput) {
      focus.focusWhenRendered({ on: "mediaSearch" });
    }
  };

  const selectFolder = (folder: string | undefined) => {
    const active = session;
    if (!active || active.folder === folder) {
      return;
    }
    active.folder = folder;
    active.refusal = undefined;
    void fetchList({ announce: true, append: false });
  };

  const selectItem = (itemId: string) => {
    const active = session;
    if (!active) {
      return;
    }
    active.selectedId = itemId;
    active.focusedId = itemId;
    active.refusal = undefined;
    requestUpdate();
  };

  const confirm = (itemId?: string) => {
    const active = session;
    if (!active) {
      return;
    }
    const targetId = itemId ?? active.selectedId;
    const chosen = active.items.find(({ id }) => id === targetId);
    if (!chosen) {
      return;
    }
    if (active.onPicked) {
      if (active.onPicked(chosen.url, chosen.alt) === false) {
        recordModalRefusal(active, text("invalid.imageUrl"));
        return;
      }
      announcements.say(text("media.selected"));
      close(true);
      return;
    }
    const applied = setImage(active.blockId, chosen.url, { alt: chosen.alt });
    if (applied?.ok || applied?.code === "unchanged") {
      blockErrors.delete(active.blockId);
      announcements.say(text("media.selected"));
      close(true);
    } else {
      recordModalRefusal(active, text("invalid.imageUrl"));
    }
  };

  const uploadFile = async (file: File) => {
    const active = session;
    const uploadImage = hostUploadImage();
    if (!(active && uploadImage)) {
      return;
    }
    if (!UPLOADABLE_TYPES.includes(file.type)) {
      recordModalRefusal(active, text("upload.wrongType"));
      return;
    }
    active.uploadController?.abort();
    const controller = new AbortController();
    active.uploadController = controller;
    active.uploading = true;
    active.refusal = undefined;
    announcements.say(text("upload.started"));
    requestUpdate();

    const uploaded = await uploadWithHost(uploadImage, file, controller.signal);
    if (
      session !== active ||
      active.uploadController !== controller ||
      controller.signal.aborted
    ) {
      return;
    }
    active.uploadController = undefined;
    active.uploading = false;

    if (!uploaded.ok) {
      recordModalRefusal(active, uploaded.message ?? text("upload.failed"));
      return;
    }
    if (active.onPicked) {
      if (active.onPicked(uploaded.url) === false) {
        recordModalRefusal(active, text("invalid.imageUrl"));
        return;
      }
      announcements.say(text("upload.done"));
      close(true);
      return;
    }
    const applied = setImage(active.blockId, uploaded.url);
    if (applied?.ok || applied?.code === "unchanged") {
      blockErrors.delete(active.blockId);
      announcements.say(text("upload.done"));
      close(true);
    } else {
      recordModalRefusal(active, text("invalid.imageUrl"));
    }
  };

  const onThumbError = (itemId: string) => {
    const active = session;
    if (!active || active.failedThumbs.has(itemId)) {
      return;
    }
    active.failedThumbs.add(itemId);
    requestUpdate();
  };

  const loadMore = () => {
    const active = session;
    if (
      !active ||
      active.loadingMore ||
      active.searchTimer !== undefined ||
      !active.nextCursor
    ) {
      return;
    }
    void fetchList({ append: true });
  };

  const retry = () => {
    const active = session;
    if (!active) {
      return;
    }
    void fetchList({
      append: active.status === "ready" && Boolean(active.loadMoreError),
    });
  };

  const onGridKeydown = (event: KeyboardEvent, index: number) => {
    const active = session;
    if (hasKeyModifier(event) || !active || active.items.length === 0) {
      return;
    }
    const grid = (event.currentTarget as HTMLElement).closest<HTMLElement>(
      '[role="listbox"]'
    );
    if (!grid) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const item = active.items[index];
      if (!item) {
        return;
      }
      if (event.key === "Enter") {
        confirm(item.id);
      } else {
        selectItem(item.id);
      }
      return;
    }
    const nextIndex = nextGridIndex(
      event.key,
      index,
      active.items.length,
      grid
    );
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    const targetItem = active.items[nextIndex];
    if (!targetItem) {
      return;
    }
    selectItem(targetItem.id);
    const tiles = [...grid.querySelectorAll<HTMLElement>('[role="option"]')];
    const nextTile = tiles[nextIndex];
    nextTile?.focus();
    nextTile?.scrollIntoView({ block: "nearest" });
  };

  const onSearchKeydown = (event: KeyboardEvent) => {
    if (hasKeyModifier(event)) {
      return;
    }
    const active = session;
    if (!active) {
      return;
    }
    if (event.key === "Enter" && active.searchTimer !== undefined) {
      event.preventDefault();
      void fetchList({ announce: true, append: false });
      return;
    }
    if (
      event.key === "ArrowDown" &&
      active.status === "ready" &&
      active.items.length > 0
    ) {
      const dialog = (event.currentTarget as HTMLElement).closest("dialog");
      const firstTile =
        dialog?.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ??
        dialog?.querySelector<HTMLElement>('[role="option"]');
      if (firstTile) {
        event.preventDefault();
        const id = firstTile.dataset.mediaId;
        if (id) {
          selectItem(id);
        }
        firstTile.focus();
      }
    }
  };

  const renderUploadControl = (active: ModalSession, primary = false) => {
    if (!hostUploadImage()) {
      return nothing;
    }
    return html`
      <button
        aria-disabled=${active.uploading ? "true" : nothing}
        class=${primary ? "text-button primary media-upload-btn" : "text-button media-upload-btn"}
        data-action="media-upload"
        type="button"
        @click=${({ currentTarget }: MouseEvent) => {
          if (active.uploading) {
            return;
          }
          (
            (currentTarget as Element).nextElementSibling as HTMLInputElement
          ).click();
        }}
      >
        ${
          active.uploading
            ? html`<span aria-hidden="true" class="spinner"></span
                ><span>${text("media.uploading")}</span>`
            : html`${ICONS.export}<span>${text("bar.uploadImage")}</span>`
        }
      </button>
      <input
        accept=${UPLOADABLE_TYPES.join(",")}
        hidden
        type="file"
        @change=${({ currentTarget }: Event) => {
          const input = currentTarget as HTMLInputElement;
          const [file] = input.files ?? [];
          input.value = "";
          if (file) {
            void uploadFile(file);
          }
        }}
      />
    `;
  };

  const renderBodyContent = (active: ModalSession) => {
    if (active.status === "loading") {
      return html`
        <div
          aria-busy="true"
          aria-label=${text("media.loading")}
          class="media-grid"
          data-testid="media-loading"
          role="status"
        >
          <span class="visually-hidden">${text("media.loading")}</span>
          ${SKELETON_INDICES.map(
            () => html`
              <div aria-hidden="true" class="media-skeleton-tile">
                <div class="media-skeleton-thumb"></div>
                <div class="media-skeleton-meta">
                  <div class="media-skeleton-line"></div>
                  <div class="media-skeleton-line short"></div>
                </div>
              </div>
            `
          )}
        </div>
      `;
    }
    if (active.status === "error") {
      return html`
        <div class="media-alert" data-testid="media-error" role="alert">
          ${ICONS.alert}
          <div class="media-alert-body">
            <p>${active.error ?? text("media.loadFailed")}</p>
            <div class="media-alert-actions">
              <button
                class="text-button"
                data-action="media-retry"
                type="button"
                @click=${retry}
              >
                ${text("media.tryAgain")}
              </button>
            </div>
          </div>
        </div>
      `;
    }
    if (active.items.length === 0) {
      const hasQuery = active.fetchedQuery.length > 0;
      const hasFolder = active.fetchedFolder !== undefined;
      if (hasQuery) {
        return html`
          <div class="media-empty" data-testid="media-empty-search">
            <span aria-hidden="true" class="media-empty-icon">
              ${ICONS.search}
            </span>
            <p class="media-empty-title">
              ${text("media.noSearchMatch", { query: active.fetchedQuery })}
            </p>
            <p class="media-empty-hint">${text("media.noSearchHint")}</p>
            <div class="media-empty-actions">
              <button
                class="text-button"
                data-action="media-clear-search"
                type="button"
                @click=${() => clearSearch(true)}
              >
                ${text("media.clearSearch")}
              </button>
              ${renderUploadControl(active, false)}
            </div>
          </div>
        `;
      }
      if (hasFolder) {
        return html`
          <div class="media-empty" data-testid="media-empty-folder">
            <span aria-hidden="true" class="media-empty-icon">
              ${ICONS.image}
            </span>
            <p class="media-empty-title">
              ${text("media.emptyFolder", { folder: active.fetchedFolder ?? "" })}
            </p>
            <div class="media-empty-actions">
              <button
                class="text-button"
                data-action="media-show-all"
                type="button"
                @click=${() => selectFolder(undefined)}
              >
                ${text("media.showAllImages")}
              </button>
              ${renderUploadControl(active, false)}
            </div>
          </div>
        `;
      }
      return html`
        <div class="media-empty" data-testid="media-empty">
          <span aria-hidden="true" class="media-empty-icon">
            ${ICONS.image}
          </span>
          <p class="media-empty-title">${text("media.emptyTitle")}</p>
          <p class="media-empty-hint">
            ${text(
              hostUploadImage() ? "media.emptyHint" : "media.emptyNoUpload"
            )}
          </p>
          ${
            hostUploadImage()
              ? html`<div class="media-empty-actions">
                  ${renderUploadControl(active, true)}
                </div>`
              : nothing
          }
        </div>
      `;
    }

    const activeTabId =
      active.focusedId ?? active.selectedId ?? active.items[0]?.id;

    return html`
      <div
        aria-label=${text("media.images")}
        class="media-grid"
        data-testid="media-grid"
        role="listbox"
      >
        ${active.items.map((item, index) => {
          const selected = item.id === active.selectedId;
          const tabbable = item.id === activeTabId;
          const dims = formatDimensions(item, text);
          const thumbFailed = active.failedThumbs.has(item.id);
          return html`
            <button
              aria-selected=${selected ? "true" : "false"}
              class="media-tile"
              data-media-id=${item.id}
              data-testid="media-tile"
              role="option"
              tabindex=${tabbable ? "0" : "-1"}
              type="button"
              @click=${() => selectItem(item.id)}
              @dblclick=${() => confirm(item.id)}
              @keydown=${(event: KeyboardEvent) => onGridKeydown(event, index)}
            >
              <div class="media-thumb">
                ${
                  thumbFailed
                    ? html`<span class="media-thumb-fallback">
                        ${ICONS.image}
                        <span>${text("media.imagePreviewFailed")}</span>
                      </span>`
                    : html`<img
                        alt=""
                        draggable="false"
                        loading="lazy"
                        src=${item.thumbnailUrl ?? item.url}
                        @error=${() => onThumbError(item.id)}
                      />`
                }
                ${
                  selected
                    ? html`<span aria-hidden="true" class="media-check"
                        >${ICONS.check}</span
                      >`
                    : nothing
                }
              </div>
              <div class="media-meta">
                <span class="media-name" title=${item.name}>${item.name}</span>
                <span class="media-dims">${dims ?? ""}</span>
              </div>
            </button>
          `;
        })}
      </div>
      ${renderLoadMore(active)}
    `;
  };

  const renderLoadMore = (active: ModalSession) => {
    if (active.loadMoreError) {
      return html`
        <div class="media-alert" data-testid="media-more-error" role="alert">
          ${ICONS.alert}
          <div class="media-alert-body">
            <p>${active.loadMoreError}</p>
            <div class="media-alert-actions">
              <button
                class="text-button"
                data-action="media-retry"
                type="button"
                @click=${retry}
              >
                ${text("media.tryAgain")}
              </button>
            </div>
          </div>
        </div>
      `;
    }
    if (active.nextCursor) {
      return html`
        <div class="media-more">
          <button
            aria-disabled=${active.loadingMore ? "true" : nothing}
            class="text-button media-more-btn"
            data-action="media-load-more"
            type="button"
            @click=${loadMore}
          >
            ${
              active.loadingMore
                ? html`<span aria-hidden="true" class="spinner"></span
                    ><span>${text("media.loadingMore")}</span>`
                : text("media.loadMore")
            }
          </button>
        </div>
      `;
    }
    return nothing;
  };

  const renderSearchInput = (active: ModalSession) => html`
    <div class="media-search">
      <span aria-hidden="true" class="media-search-icon">
        ${ICONS.search}
      </span>
      <input
        aria-label=${text("media.search")}
        autocomplete="off"
        data-action="media-search"
        placeholder=${text("media.searchPlaceholder")}
        role="searchbox"
        spellcheck="false"
        type="text"
        .value=${live(active.query)}
        @input=${({ currentTarget }: Event) =>
          setQuery((currentTarget as HTMLInputElement).value)}
        @keydown=${onSearchKeydown}
      />
      ${
        active.query.length > 0
          ? html`<button
              aria-label=${text("media.clearSearch")}
              class="icon-button media-search-clear"
              data-action="media-search-clear"
              type="button"
              @click=${() => clearSearch(true)}
            >
              ${ICONS.close}
            </button>`
          : nothing
      }
    </div>
  `;

  const renderFolders = (
    active: ModalSession,
    variant: "sidebar" | "strip"
  ) => {
    if (active.folders.length === 0) {
      return nothing;
    }
    const isSidebar = variant === "sidebar";
    return html`
      <div
        aria-label=${text("media.folders")}
        class=${
          isSidebar
            ? "media-sidebar thin-scrollbar"
            : "media-folders thin-scrollbar"
        }
        data-testid="media-folders"
        role="group"
      >
        <button
          aria-pressed=${active.folder === undefined ? "true" : "false"}
          class="media-folder-item"
          data-action="media-folder-all"
          type="button"
          @click=${() => selectFolder(undefined)}
        >
          ${isSidebar ? ICONS.image : nothing}
          <span class="media-folder-label">${text("media.allImages")}</span>
        </button>
        ${
          isSidebar
            ? html`<span aria-hidden="true" class="media-sidebar-label"
                >${text("media.folders")}</span
              >`
            : nothing
        }
        ${active.folders.map(
          (folder) => html`
            <button
              aria-pressed=${active.folder === folder ? "true" : "false"}
              class="media-folder-item"
              data-action="media-folder"
              data-folder=${folder}
              type="button"
              @click=${() => selectFolder(folder)}
            >
              ${isSidebar ? ICONS.folder : nothing}
              <span class="media-folder-label">${folder}</span>
            </button>
          `
        )}
      </div>
    `;
  };

  const renderPhoneToolbar = (active: ModalSession) => html`
    <div class="media-toolbar">
      <div class="media-search-row">
        ${renderSearchInput(active)} ${renderUploadControl(active, false)}
      </div>
      ${renderFolders(active, "strip")}
    </div>
  `;

  const renderRefusalSlot = (active: ModalSession) =>
    active.refusal
      ? html`<div class="media-refusal-slot">
          ${renderRefusalAlert(
            "media-library-refusal",
            active.refusal.count,
            active.refusal.message,
            "media-refusal-alert"
          )}
        </div>`
      : nothing;

  const renderFooter = (active: ModalSession) => {
    const selectedItem = active.items.find(
      ({ id }) => id === active.selectedId
    );
    return html`
      ${renderRefusalSlot(active)}
      <div class="media-foot" data-testid="media-footer">
        <span
          class="media-summary"
          ?data-selected=${Boolean(selectedItem)}
          data-testid="media-summary"
        >
          ${
            selectedItem
              ? formatMediaSummary(selectedItem, text)
              : text("media.noSelection")
          }
        </span>
        <div class="media-foot-actions">
          <button
            class="text-button"
            data-action="media-cancel"
            type="button"
            @click=${({ detail }: MouseEvent) => close(true, detail === 0)}
          >
            ${text("media.cancel")}
          </button>
          <button
            class="text-button primary"
            data-action="media-confirm"
            ?disabled=${!selectedItem}
            type="button"
            @click=${() => confirm()}
          >
            ${text("media.useImage")}
          </button>
        </div>
      </div>
    `;
  };

  const renderCloseButton = () => html`
    <button
      aria-label=${text("bar.close")}
      class="icon-button media-close"
      data-action="media-close"
      type="button"
      @click=${({ detail }: MouseEvent) => close(true, detail === 0)}
    >
      ${ICONS.close}
    </button>
  `;

  const renderHeader = () => html`
    <div class="media-head">
      <h2 class="media-title" id="media-library-title">
        ${text("media.title")}
      </h2>
      ${renderCloseButton()}
    </div>
  `;

  const onDialogKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      close(true, true);
    }
  };

  const render = () => {
    const active = session;
    if (!active) {
      return nothing;
    }
    if (phone()) {
      return renderSheet({
        body: renderBodyContent(active),
        className: "media-sheet",
        footer: renderFooter(active),
        head: html`${renderHeader()}${renderPhoneToolbar(active)}`,
        labelledBy: "media-library-title",
        onClose: () => close(true, true),
        onKeydown: onDialogKeydown,
        sheetPlace: "mediaLibrary",
        testId: "media-library",
      });
    }
    const hasFolders = active.folders.length > 0;
    return html`
      <dialog
        aria-labelledby="media-library-title"
        class="ui media-dialog"
        ?data-has-folders=${hasFolders}
        data-place=${place("mediaLibrary")}
        data-testid="media-library"
        tabindex="-1"
        @cancel=${(event: Event) => {
          if (event.target !== event.currentTarget) {
            return;
          }
          event.preventDefault();
          close(true, true);
        }}
        @keydown=${onDialogKeydown}
        @pointerdown=${(event: PointerEvent) => {
          const dialog = event.currentTarget as HTMLDialogElement;
          dialog.toggleAttribute(
            "data-pressed-outside",
            isOutsideDialog(dialog, event)
          );
        }}
        @click=${(event: MouseEvent) => {
          const dialog = event.currentTarget as HTMLDialogElement;
          if (
            Object.hasOwn(dialog.dataset, "pressedOutside") &&
            isOutsideDialog(dialog, event)
          ) {
            close(true, false);
          }
        }}
      >
        <div class="media-title-cell">
          <h2 class="media-title" id="media-library-title">
            ${text("media.title")}
          </h2>
        </div>
        <div class="media-search-cell">${renderSearchInput(active)}</div>
        ${renderFolders(active, "sidebar")}
        <div class="media-bar-cell">
          ${
            hasFolders
              ? html`<span class="media-folder-heading"
                  >${active.folder ?? text("media.allImages")}</span
                >`
              : nothing
          }
          <div class="media-bar-actions">
            ${renderUploadControl(active, false)} ${renderCloseButton()}
          </div>
        </div>
        <div class="visually-hidden" data-sheet-status role="status"></div>
        <div class="media-body thin-scrollbar">
          ${renderBodyContent(active)}
        </div>
        <div class="media-foot-cell">${renderFooter(active)}</div>
      </dialog>
    `;
  };

  const openForCallback = ({
    currentSrc,
    fromKeyboard = false,
    onPicked,
    opener,
    targetId,
  }: {
    currentSrc?: string | undefined;
    fromKeyboard?: boolean;
    onPicked: (url: string, alt?: string) => boolean | undefined;
    opener?: HTMLElement | undefined;
    targetId: string;
  }) => {
    const pick = hostPickImage();
    if (pick) {
      abortPick(targetId);
      blockErrors.delete(targetId);
      const controller = new AbortController();
      pendingPicks.set(targetId, controller);
      void (async () => {
        try {
          const picked = await pick({
            blockId: targetId,
            currentSrc,
            kind: "image",
            signal: controller.signal,
          });
          if (
            pendingPicks.get(targetId) !== controller ||
            controller.signal.aborted
          ) {
            return;
          }
          pendingPicks.delete(targetId);
          if (!picked) {
            if (opener?.isConnected) {
              restoreOpenerFocus(targetId, opener, fromKeyboard);
            }
            return;
          }
          const url = typeof picked.url === "string" ? picked.url.trim() : "";
          if (!url) {
            recordBlockError(targetId, text("invalid.imageUrl"));
            return;
          }
          if (onPicked(url, picked.alt) === false) {
            recordBlockError(targetId, text("invalid.imageUrl"));
            return;
          }
          blockErrors.delete(targetId);
          announcements.say(text("media.selected"));
          restoreOpenerFocus(targetId, opener, fromKeyboard);
        } catch (error) {
          if (
            pendingPicks.get(targetId) !== controller ||
            controller.signal.aborted
          ) {
            return;
          }
          pendingPicks.delete(targetId);
          const message =
            error instanceof Error && error.message
              ? error.message
              : text("media.pickFailed");
          recordBlockError(targetId, message);
        }
      })();
      return;
    }
    if (!hostMedia()) {
      return;
    }
    if (session) {
      stopSessionRequests(session);
    }
    session = {
      blockId: targetId,
      error: undefined,
      failedThumbs: new Set(),
      fetchedFolder: undefined,
      fetchedQuery: "",
      focusedId: undefined,
      folder: undefined,
      folders: [],
      fromKeyboard,
      items: [],
      kind: "image",
      listController: undefined,
      loadMoreError: undefined,
      loadingMore: false,
      nextCursor: undefined,
      onPicked,
      opener,
      query: "",
      refusal: undefined,
      searchTimer: undefined,
      selectedId: undefined,
      status: "loading",
      uploadController: undefined,
      uploading: false,
    };
    void fetchList({ append: false });
    if (!phone() || fromKeyboard) {
      focus.focusWhenRendered(
        { on: "mediaSearch" },
        { focusVisible: fromKeyboard }
      );
    }
  };

  return {
    /** Aborts pending picks/requests and closes the modal (on new email or disconnect). */
    clear: () => {
      for (const blockId of pendingPicks.keys()) {
        abortPick(blockId);
      }
      blockErrors.clear();
      if (session) {
        stopSessionRequests(session);
        session = undefined;
      }
    },

    close,

    /** Last pickImage refusal/error for `blockId`, until its URL changes. */
    errorOf: (blockId: string) => {
      const error = blockErrors.get(blockId);
      return error && error.src === srcOf(blockId)
        ? { count: error.count, message: error.message }
        : undefined;
    },

    /** Whether the built-in Media Library modal/sheet is currently open. */
    get isOpen() {
      return session !== undefined;
    },

    /** After each document change, aborts picks or closes the modal if the target Block was removed. */
    onChange: () => {
      if (pendingPicks.size === 0 && !session) {
        return;
      }
      const email = currentEmail();
      const liveIds = new Set(
        email
          ? [
              ...blocksIn(email).map(({ id }) => id),
              ...email.rows.map(({ id }) => id),
              ...email.rows.flatMap(({ columns }) =>
                columns.map(({ id }) => id)
              ),
            ]
          : []
      );
      for (const blockId of pendingPicks.keys()) {
        if (!liveIds.has(blockId)) {
          abortPick(blockId);
        }
      }
      if (session && !liveIds.has(session.blockId)) {
        close(false);
      }
    },

    /** Reconciles open modal / pending picks when `media` or `pickImage` properties change. */
    onProvidersChanged: () => {
      if (!hostPickImage() && pendingPicks.size > 0) {
        for (const blockId of pendingPicks.keys()) {
          abortPick(blockId);
        }
      }
      if (session && (hostPickImage() || !hostMedia())) {
        close(false);
      }
    },

    open,
    openForCallback,
    render,
  };
};
