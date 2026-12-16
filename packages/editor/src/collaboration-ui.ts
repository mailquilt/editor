import type {
  BlocksDocument,
  CollaboratorPresence,
  CommentAuthor,
  CommentTarget,
  CommentThread,
  PresenceTarget,
} from "@mailquilt/core";
import { css, html, nothing } from "lit";

import {
  contrastTextOnColor,
  formatCommentTime,
  initialsOf,
  safeAvatarUrl,
  safeCollaboratorColor,
} from "./collaboration.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { locate, locateColumn, locateRow } from "./positions.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import { styleProperties } from "./style-properties.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/** Filtered view tab inside the Comments panel. */
export type CommentFilterTab = "open" | "resolved";

/** Target metadata resolved against the current email document. */
export interface ResolvedTargetInfo {
  readonly exists: boolean;
  readonly primary: string;
  readonly secondary?: string | undefined;
}

/** Indexed collaboration lookup maps derived per render for O(1) Canvas lookups. */
export interface CanvasCollaborationIndex {
  readonly activeThreadId: string | undefined;
  readonly commentsOpen: boolean;
  readonly onOpenTargetComments: (target: CommentTarget) => void;
  readonly openThreadsByBlock: ReadonlyMap<string, readonly CommentThread[]>;
  readonly openThreadsByRow: ReadonlyMap<string, readonly CommentThread[]>;
  readonly peersByBlock: ReadonlyMap<string, readonly CollaboratorPresence[]>;
  readonly peersByRow: ReadonlyMap<string, readonly CollaboratorPresence[]>;
}

/** Styles for top-bar presence, canvas presence/pins, Review panel, and phone sheets. */
export const collaborationStyles = css`
  /* ------------------------------------------------------------------------
   * Top-bar Collaborators Stack & Anchored Popover (No outer capsule pill)
   * ------------------------------------------------------------------------ */
  .collab-anchor {
    align-items: center;
    display: inline-flex;
    flex: none;
    position: relative;
  }

  .collab-stack-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 999px;
    cursor: pointer;
    display: inline-flex;
    height: 30px;
    padding: 0 2px;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .collab-stack-btn:active {
    transform: scale(var(--_mq-press-scale));
  }

  .collab-avatar {
    align-items: center;
    background: var(--_mq-avatar-bg, #2563eb);
    border: 2px solid var(--mq-color-surface);
    border-radius: 999px;
    color: var(--_mq-avatar-fg, #ffffff);
    display: inline-flex;
    flex: none;
    font:
      600 10px / 1 var(--mq-font-family),
      sans-serif;
    height: 24px;
    justify-content: center;
    letter-spacing: -0.01em;
    overflow: hidden;
    position: relative;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  .collab-stack-btn .collab-avatar + .collab-avatar {
    margin-inline-start: -6px;
  }

  .collab-avatar img {
    display: block;
    height: 100%;
    object-fit: cover;
    width: 100%;
  }

  .collab-avatar.overflow {
    background: var(--mq-color-surface-hover);
    color: var(--mq-color-text-muted);
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .collab-stack-btn:hover .collab-avatar {
      transform: translateY(-1px);
    }
  }

  .collab-popover {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    inset-inline-end: 0;
    max-width: calc(100vw - 24px);
    min-width: 248px;
    overflow: hidden;
    position: absolute;
    top: calc(100% + 8px);
    transform-origin: top var(--_mq-origin-end, right);
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    z-index: calc(var(--_mq-layer-top-bar) + 5);
  }

  @starting-style {
    .collab-popover {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .collab-popover-head {
    align-items: center;
    border-block-end: 1px solid var(--_mq-hairline);
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    justify-content: space-between;
    letter-spacing: 0.02em;
    padding: 9px 12px;
    text-transform: uppercase;
  }

  .collab-peer-list {
    display: flex;
    flex-direction: column;
    max-height: 260px;
    overflow-y: auto;
    padding: 4px;
  }

  .collab-peer-row {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    gap: 10px;
    min-height: 40px;
    padding: 6px 8px;
    text-align: start;
    transition: background-color 140ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .collab-peer-row:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .collab-peer-row .collab-avatar {
    border-color: transparent;
    height: 26px;
    width: 26px;
  }

  .collab-peer-info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .collab-peer-name {
    color: var(--mq-color-text);
    font-size: 12.5px;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .collab-peer-where {
    color: var(--mq-color-text-muted);
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* ------------------------------------------------------------------------
   * Top-bar Comments Toggle Button
   * ------------------------------------------------------------------------ */
  .top-bar .comments-toggle {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size) / 1 var(--mq-font-family);
    gap: 5px;
    height: var(--_mq-ctrl-h);
    padding: 0 10px;
    position: relative;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .top-bar .comments-toggle .icon {
    color: currentColor;
    height: 15px;
    width: 15px;
  }

  @media (hover: hover) and (pointer: fine) {
    .top-bar .comments-toggle:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .top-bar .comments-toggle[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent-strong);
    color: var(--mq-color-accent-strong);
  }

  @media (forced-colors: active) {
    .top-bar .comments-toggle[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .top-bar .comments-count {
    background: var(--mq-color-surface-hover);
    border-radius: 999px;
    color: var(--mq-color-text);
    display: inline-grid;
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    height: 17px;
    min-width: 17px;
    padding: 0 5px;
    place-items: center;
  }

  .top-bar .comments-toggle[aria-expanded="true"] .comments-count {
    background: var(--mq-color-accent);
    color: var(--mq-color-on-accent);
  }

  .top-bar[data-phone] .comments-phone-btn {
    position: relative;
  }

  .top-bar[data-phone] .comments-phone-badge {
    background: var(--mq-color-accent);
    border: 1.5px solid var(--mq-color-surface);
    border-radius: 999px;
    color: var(--mq-color-on-accent);
    display: inline-grid;
    font-size: 9.5px;
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    height: 16px;
    min-width: 16px;
    padding: 0 3.5px;
    place-items: center;
    pointer-events: none;
    position: absolute;
    inset-inline-end: 5px;
    top: 5px;
  }

  /* ------------------------------------------------------------------------
   * Canvas Collaborator Presence Outlines & Flush Corner Name Pills
   * ------------------------------------------------------------------------ */
  .block[data-peer-active]:not([aria-current="true"]) {
    outline: 1.5px solid var(--_mq-peer-color);
    outline-offset: -1.5px;
  }

  .row-frame[data-peer-active]:not([data-row-selected]) > .row {
    outline: 1.5px solid var(--_mq-peer-color);
    outline-offset: -1.5px;
  }

  .peer-pill {
    align-items: center;
    background: var(--_mq-peer-color);
    border-radius: 4px 4px 0 0;
    bottom: 100%;
    color: var(--_mq-peer-ink, #ffffff);
    display: inline-flex;
    font:
      600 10.5px / 18px var(--mq-font-family),
      sans-serif;
    height: 18px;
    inset-inline-end: 0;
    max-width: 180px;
    overflow: hidden;
    padding: 0 7px;
    pointer-events: none;
    position: absolute;
    text-overflow: ellipsis;
    white-space: nowrap;
    z-index: calc(var(--_mq-layer-tags) + 1);
  }

  /* Row peer pills anchor top-start so they never collide with Block pills (top-end) or Row tags. */
  .row-frame > .peer-pill {
    inset-inline-end: auto;
    inset-inline-start: 0;
  }

  .styling .peer-pill,
  .email[data-dragging] .peer-pill {
    display: none;
  }

  .styling .block[data-peer-active],
  .styling .row-frame[data-peer-active] > .row {
    outline: none;
  }

  /* ------------------------------------------------------------------------
   * Canvas Margin Comment Pins (Architectural 24px Desk Margin Badge)
   * ------------------------------------------------------------------------ */
  .margin-comment-pin {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: 999px;
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    font:
      600 11px / 1 var(--mq-font-family),
      sans-serif;
    font-variant-numeric: tabular-nums;
    height: 24px;
    inset-inline-start: calc(100% + 10px);
    justify-content: center;
    min-width: 24px;
    padding: 0 6px;
    position: absolute;
    top: 6px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform 140ms var(--_mq-ease-out);
    z-index: var(--_mq-layer-tags);
  }

  .margin-comment-pin::before {
    background: var(--mq-color-border-strong);
    content: "";
    height: 1px;
    inset-inline-end: 100%;
    opacity: 0;
    pointer-events: none;
    position: absolute;
    top: 50%;
    transition:
      opacity 140ms ease,
      background-color 140ms ease;
    width: 8px;
  }

  /* Avoid colliding with adjacent columns or outer-margin quick actions. */
  .column:not(:last-child) .block > .margin-comment-pin,
  .block:has(> .margin-actions) > .margin-comment-pin,
  .row-frame:has(> .margin-actions) > .margin-comment-pin {
    inset-inline-end: 6px;
    inset-inline-start: auto;
    top: 6px;
  }

  .column:not(:last-child) .block > .margin-comment-pin::before,
  .block:has(> .margin-actions) > .margin-comment-pin::before,
  .row-frame:has(> .margin-actions) > .margin-comment-pin::before {
    display: none;
  }

  @media (hover: hover) and (pointer: fine) {
    .margin-comment-pin:hover {
      border-color: var(--mq-color-accent);
      color: var(--mq-color-accent-strong);
    }

    .margin-comment-pin:hover::before {
      background: var(--mq-color-accent);
      opacity: 0.7;
    }
  }

  .margin-comment-pin:active {
    transform: scale(var(--_mq-press-scale));
  }

  .margin-comment-pin[data-active] {
    background: var(--mq-color-accent);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-on-accent);
  }

  .margin-comment-pin[data-active]::before {
    background: var(--mq-color-accent);
    opacity: 0.85;
  }

  /* Row pins sit slightly lower if a Block pin is on the first Block. */
  .row-frame > .margin-comment-pin {
    top: 2px;
  }

  /* On phones, show a compact inline pin at top-end of the selected Block only. */
  .app[data-phone] .margin-comment-pin {
    display: none;
  }

  .phone-comment-pill {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: 999px;
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    font:
      600 11px / 1 var(--mq-font-family),
      sans-serif;
    font-variant-numeric: tabular-nums;
    gap: 4px;
    height: 24px;
    inset-inline-end: 6px;
    padding: 0 8px;
    position: absolute;
    top: 6px;
    z-index: calc(var(--_mq-layer-tags) + 2);
  }

  .phone-comment-pill .icon {
    height: 12px;
    width: 12px;
  }

  .styling .margin-comment-pin,
  .styling .phone-comment-pill,
  .email[data-dragging] .margin-comment-pin,
  .email[data-dragging] .phone-comment-pill {
    display: none;
  }

  /* ------------------------------------------------------------------------
   * Studio Review Comments Panel (Editorial Hairline List, Zero Card-in-Card)
   * ------------------------------------------------------------------------ */
  .comments-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .comments-head-row {
    align-items: center;
    display: flex;
    gap: 8px;
    justify-content: space-between;
  }

  .comments-title {
    color: var(--mq-color-text);
    font-size: 13.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .comments-tabs {
    border-radius: var(--mq-radius-small);
    margin-block-start: 6px;
    padding: 2px;
    width: 100%;
  }

  .comments-tabs > .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    flex: 1 1 0;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    height: 26px;
    padding: 0 8px;
  }

  .comments-feed {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .comments-empty {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    justify-content: center;
    padding: 36px 20px;
    text-align: center;
  }

  .comments-empty .icon {
    height: 22px;
    opacity: 0.45;
    width: 22px;
  }

  .comments-empty-title {
    color: var(--mq-color-text);
    font-size: 13px;
    font-weight: 500;
    margin: 2px 0 0;
  }

  .comments-empty-hint {
    color: var(--mq-color-text-muted);
    font-size: 12px;
    line-height: 1.45;
    margin: 0;
    max-width: 220px;
  }

  .comment-thread {
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    transition: background-color 140ms ease;
  }

  .comment-thread[data-active] {
    background: var(--mq-color-surface-hover);
  }

  .comment-thread-top {
    align-items: center;
    display: flex;
    gap: 6px;
    justify-content: space-between;
    min-width: 0;
  }

  .comment-target-link {
    align-items: baseline;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: 1;
    font:
      500 11.5px / 1.3 var(--mq-font-family),
      sans-serif;
    gap: 5px;
    margin-inline-start: -4px;
    min-width: 0;
    overflow: hidden;
    padding: 2px 4px;
    text-align: start;
    transition:
      background-color 140ms ease,
      color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .comment-target-link:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .comment-target-primary {
    color: var(--mq-color-text);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comment-target-secondary {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: 11px;
  }

  .comment-thread-actions {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 2px;
  }

  .comment-icon-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    height: 24px;
    justify-content: center;
    padding: 0;
    transition:
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  .comment-icon-btn .icon {
    height: 14px;
    width: 14px;
  }

  .comment-icon-btn:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .comment-icon-btn:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }

    .comment-icon-btn.danger:hover:not(:disabled) {
      color: var(--mq-color-danger);
    }
  }

  .comment-messages {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .comment-msg {
    display: grid;
    gap: 2px 9px;
    grid-template-columns: 22px minmax(0, 1fr);
  }

  .comment-msg .collab-avatar {
    border: 0;
    grid-row: 1 / span 2;
    height: 22px;
    margin-block-start: 1px;
    width: 22px;
  }

  .comment-msg-meta {
    align-items: baseline;
    display: flex;
    gap: 6px;
    min-width: 0;
  }

  .comment-msg-author {
    color: var(--mq-color-text);
    font-size: 12.5px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comment-msg-time {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  .comment-msg-delete {
    margin-inline-start: auto;
    opacity: 0;
  }

  @media (hover: hover) and (pointer: fine) {
    .comment-msg:hover .comment-msg-delete {
      opacity: 1;
    }
  }

  .comment-msg:focus-within .comment-msg-delete,
  .comment-thread[data-active] .comment-msg-delete {
    opacity: 1;
  }

  .comment-msg-body {
    color: var(--mq-color-text);
    font-size: 13px;
    line-height: 1.48;
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .comment-resolved-note {
    color: var(--mq-color-text-muted);
    font-size: 11px;
    margin: 0;
  }

  /* Inline reply composer inside active thread & sticky bottom new-thread composer */
  .comment-reply-form,
  .comment-new-form {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .comment-reply-form {
    padding-inline-start: 31px;
  }

  .comment-new-form {
    background: var(--_mq-surface-card);
    border-block-start: 1px solid var(--_mq-hairline);
    flex: none;
    padding: 10px 14px 12px;
  }

  .comment-composer-target {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: 11.5px;
    gap: 6px;
    justify-content: space-between;
  }

  .comment-composer-target strong {
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .comment-target-reset {
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-accent-strong);
    cursor: pointer;
    font:
      500 11px / 1 var(--mq-font-family),
      sans-serif;
    padding: 3px 5px;
  }

  @media (hover: hover) and (pointer: fine) {
    .comment-target-reset:hover {
      background: var(--mq-color-accent-soft);
    }
  }

  .comment-textarea {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font:
      400 13px / 1.45 var(--mq-font-family),
      sans-serif;
    min-height: 54px;
    padding: 7px 9px;
    resize: vertical;
    transition:
      background-color 140ms ease,
      border-color 140ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .comment-textarea:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .comment-textarea:focus {
    background: var(--_mq-surface-raised);
  }

  .app[data-phone] .comment-textarea {
    font-size: 16px;
    resize: none;
  }

  .app[data-phone] .comment-hint {
    display: none;
  }

  .app[data-phone] .comment-form-foot {
    justify-content: flex-end;
  }

  .top-bar[data-compact] .comments-toggle {
    gap: 4px;
    padding: 0 6px;
  }

  .comment-textarea:focus {
    border-color: var(--mq-color-accent);
  }

  .comment-textarea:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .comment-form-foot {
    align-items: center;
    display: flex;
    gap: 8px;
    justify-content: space-between;
  }

  .comment-hint {
    color: var(--mq-color-text-muted);
    font-size: 11px;
  }

  .comment-submit {
    align-items: center;
    background: var(--_mq-cta-bg);
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--_mq-cta-fg);
    cursor: pointer;
    display: inline-flex;
    font:
      500 12px / 1 var(--mq-font-family),
      sans-serif;
    gap: 5px;
    height: 28px;
    justify-content: center;
    padding: 0 11px;
    transition:
      opacity 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .comment-submit:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  .comment-submit:disabled {
    cursor: default;
    opacity: 0.45;
  }

  .comment-error {
    background: color-mix(
      in srgb,
      var(--mq-color-danger) 10%,
      var(--mq-color-surface)
    );
    border: 1px solid
      color-mix(in srgb, var(--mq-color-danger) 28%, var(--mq-color-border));
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-danger);
    font-size: 12px;
    line-height: 1.4;
    padding: 6px 9px;
  }

  /* Keep floating Comments clear of the sticky top bar in Check & Full HTML modes. */
  .app > .more-float {
    inset-block-start: var(--_mq-top-bar-height);
  }

  .comment-reply-trigger {
    align-self: flex-start;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    font:
      500 12px / 1 var(--mq-font-family),
      sans-serif;
    margin-inline-start: 27px;
    padding: 4px 6px;
  }

  @media (hover: hover) and (pointer: fine) {
    .comment-reply-trigger:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  /* Phone comments & collaborators sheets */
  .comments-sheet .sheet-body {
    display: flex;
    flex-direction: column;
    padding: 0;
  }

  .comments-sheet .comments-tabs-wrap {
    border-block-end: 1px solid var(--_mq-hairline);
    padding: 8px 16px 10px;
  }

  .comments-sheet .comment-icon-btn {
    height: 32px;
    width: 32px;
  }

  .comments-sheet .comment-msg-delete {
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    .collab-stack-btn,
    .collab-avatar,
    .margin-comment-pin,
    .comment-icon-btn,
    .comment-submit {
      transition: none;
    }
  }

  @media (forced-colors: active) {
    .margin-comment-pin[data-active],
    .peer-pill {
      forced-color-adjust: none;
      outline: 2px solid Highlight;
    }

    .comment-thread[data-active] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

const renderAvatar = (
  name: string,
  color: string | undefined,
  avatarUrl: string | undefined
) => {
  const bg = safeCollaboratorColor(color);
  const fg = contrastTextOnColor(bg);
  const safeUrl = safeAvatarUrl(avatarUrl);
  return html`<span
    aria-hidden="true"
    class="collab-avatar"
    style=${styleProperties({
      "--_mq-avatar-bg": bg,
      "--_mq-avatar-fg": fg,
    })}
  >
    ${
      safeUrl
        ? html`<img alt="" decoding="async" loading="lazy" src=${safeUrl} />`
        : initialsOf(name)
    }
  </span>`;
};

/** Describes where a presence target or comment target lives in the email. */
export const describeTarget = (
  target: CommentTarget | PresenceTarget | undefined,
  email: BlocksDocument | undefined,
  text: Text
): ResolvedTargetInfo => {
  if (!target || target.type === "email") {
    return { exists: true, primary: text("collab.wholeEmail") };
  }
  if (target.type === "html") {
    return { exists: true, primary: text("htmlMode.htmlLabel") };
  }
  if (!email) {
    return { exists: false, primary: text("collab.targetDeleted") };
  }
  if (target.type === "block") {
    const pos = locate(email, target.blockId);
    if (!pos) {
      return { exists: false, primary: text("collab.targetDeleted") };
    }
    return {
      exists: true,
      primary: blockTypeName(pos.block.type, text),
      secondary: text("canvas.row", { row: pos.rowIndex + 1 }),
    };
  }
  if (target.type === "column") {
    const pos = locateColumn(email, target.columnId);
    if (!pos) {
      return { exists: false, primary: text("collab.targetDeleted") };
    }
    return {
      exists: true,
      primary: text("canvas.column", { column: pos.columnIndex + 1 }),
      secondary: text("canvas.row", { row: pos.rowIndex + 1 }),
    };
  }
  const pos = locateRow(email, target.rowId);
  if (!pos) {
    return { exists: false, primary: text("collab.targetDeleted") };
  }
  return {
    exists: true,
    primary: text("canvas.row", { row: pos.rowIndex + 1 }),
  };
};

const peerLocationLabel = (
  peer: CollaboratorPresence,
  email: BlocksDocument | undefined,
  text: Text
): string => {
  if (peer.mode === "style") {
    return text("topBar.style");
  }
  if (peer.mode === "check") {
    return text("topBar.check");
  }
  const info = describeTarget(peer.target, email, text);
  const where = info.secondary
    ? `${info.primary} · ${info.secondary}`
    : info.primary;
  return peer.editing ? text("collab.editingWhere", { where }) : where;
};

/** Indexes remote peers and open comment threads by Block ID and Row ID for O(1) Canvas rendering. */
export const indexCanvasCollaboration = ({
  activeThreadId,
  collaborators,
  comments,
  commentsOpen,
  onOpenTargetComments,
}: {
  activeThreadId: string | undefined;
  collaborators: readonly CollaboratorPresence[];
  comments: readonly CommentThread[] | undefined;
  commentsOpen: boolean;
  onOpenTargetComments: (target: CommentTarget) => void;
}): CanvasCollaborationIndex => {
  const peersByBlock = new Map<string, CollaboratorPresence[]>();
  const peersByRow = new Map<string, CollaboratorPresence[]>();
  for (const peer of collaborators) {
    if (peer.mode && peer.mode !== "edit") {
      continue;
    }
    if (peer.target?.type === "block") {
      const list = peersByBlock.get(peer.target.blockId) ?? [];
      list.push(peer);
      peersByBlock.set(peer.target.blockId, list);
    } else if (peer.target?.type === "row") {
      const list = peersByRow.get(peer.target.rowId) ?? [];
      list.push(peer);
      peersByRow.set(peer.target.rowId, list);
    }
  }
  const openThreadsByBlock = new Map<string, CommentThread[]>();
  const openThreadsByRow = new Map<string, CommentThread[]>();
  if (comments) {
    for (const thread of comments) {
      if (thread.resolved) {
        continue;
      }
      if (thread.target.type === "block") {
        const list = openThreadsByBlock.get(thread.target.blockId) ?? [];
        list.push(thread);
        openThreadsByBlock.set(thread.target.blockId, list);
      } else if (thread.target.type === "row") {
        const list = openThreadsByRow.get(thread.target.rowId) ?? [];
        list.push(thread);
        openThreadsByRow.set(thread.target.rowId, list);
      }
    }
  }
  return {
    activeThreadId,
    commentsOpen,
    onOpenTargetComments,
    openThreadsByBlock,
    openThreadsByRow,
    peersByBlock,
    peersByRow,
  };
};

/** Flush top-end collaborator pill shown on Blocks or Rows focused by remote peers. */
export const renderPeerPill = (
  peers: readonly CollaboratorPresence[] | undefined
) => {
  const first = peers?.[0];
  if (!first) {
    return nothing;
  }
  const bg = safeCollaboratorColor(first.color);
  const fg = contrastTextOnColor(bg);
  const label =
    peers.length > 1 ? `${first.name} +${peers.length - 1}` : first.name;
  return html`<div
    aria-hidden="true"
    class="ui peer-pill"
    data-testid="peer-pill"
    style=${styleProperties({
      "--_mq-peer-color": bg,
      "--_mq-peer-ink": fg,
    })}
  >
    ${label}
  </div>`;
};

/** Margin comment pin rendered beside a Block or Row with open threads. */
export const renderMarginCommentPin = ({
  active,
  count,
  onClick,
  phone,
  selected,
  targetLabel,
  text,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  phone: boolean;
  selected: boolean;
  targetLabel: string;
  text: Text;
}) => {
  if (count <= 0) {
    return nothing;
  }
  const label =
    count === 1
      ? text("collab.pinLabelOne", { target: targetLabel })
      : text("collab.pinLabelMany", { count, target: targetLabel });
  if (phone) {
    if (!selected) {
      return nothing;
    }
    return html`<button
      aria-label=${label}
      class="ui phone-comment-pill"
      data-testid="phone-comment-pill"
      type="button"
      @mousedown=${(event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      @pointerdown=${(event: PointerEvent) => event.stopPropagation()}
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        onClick();
      }}
    >
      ${ICONS.comment}<span>${count}</span>
    </button>`;
  }
  return html`<button
    aria-label=${label}
    class="ui margin-comment-pin"
    ?data-active=${active}
    data-testid="comment-pin"
    data-tooltip=${label}
    type="button"
    @mousedown=${(event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    }}
    @pointerdown=${(event: PointerEvent) => event.stopPropagation()}
    @click=${(event: MouseEvent) => {
      event.stopPropagation();
      onClick();
    }}
  >
    ${count}
  </button>`;
};

/** Desktop top-bar overlapping collaborator avatars + anchored Collaborators popover. */
export const renderTopBarPresence = ({
  collaborators,
  compact = false,
  email,
  maxVisible: maxVisibleOverride,
  onClose,
  onJumpToPeer,
  onToggle,
  open,
  text,
}: {
  collaborators: readonly CollaboratorPresence[];
  compact?: boolean | undefined;
  email: BlocksDocument | undefined;
  maxVisible?: number | undefined;
  onClose: (returnFocus: boolean) => void;
  onJumpToPeer: (peer: CollaboratorPresence) => void;
  onToggle: (fromKeyboard: boolean) => void;
  open: boolean;
  text: Text;
}) => {
  if (collaborators.length === 0) {
    return;
  }
  const maxVisible = maxVisibleOverride ?? (compact ? 2 : 4);
  const visible = collaborators.slice(0, maxVisible);
  const overflow = collaborators.length - visible.length;
  const triggerLabel =
    collaborators.length === 1
      ? text("collab.onlineOne")
      : text("collab.onlineMany", { count: collaborators.length });
  return html`
    <div
      class="collab-anchor"
      data-testid="presence-anchor"
      @keydown=${(event: KeyboardEvent) => {
        if (event.isComposing) {
          return;
        }
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose(true);
        }
      }}
    >
      <button
        aria-expanded=${open ? "true" : "false"}
        aria-haspopup="dialog"
        class="collab-stack-btn"
        data-action="toggle-presence"
        data-place=${place("presenceToggle")}
        data-testid="presence-stack"
        data-tooltip=${triggerLabel}
        type="button"
        @click=${({ detail }: MouseEvent) => onToggle(detail === 0)}
      >
        <span class="visually-hidden">${triggerLabel}</span>
        ${visible.map((peer) =>
          renderAvatar(peer.name, peer.color, peer.avatarUrl)
        )}
        ${
          overflow > 0
            ? html`<span aria-hidden="true" class="collab-avatar overflow"
                >+${overflow}</span
              >`
            : nothing
        }
      </button>
      ${
        open
          ? html`
              <div
                aria-label=${text("collab.collaborators")}
                class="collab-popover"
                data-place=${place("presencePopover")}
                data-testid="presence-popover"
                role="dialog"
                tabindex="-1"
              >
                <div class="collab-popover-head">
                  <span>${text("collab.collaborators")}</span>
                  <span>${collaborators.length}</span>
                </div>
                <div class="collab-peer-list">
                  ${collaborators.map(
                    (peer) => html`
                      <button
                        class="collab-peer-row"
                        data-testid="presence-peer-row"
                        type="button"
                        @click=${() => onJumpToPeer(peer)}
                      >
                        ${renderAvatar(peer.name, peer.color, peer.avatarUrl)}
                        <span class="collab-peer-info">
                          <span class="collab-peer-name">${peer.name}</span>
                          <span class="collab-peer-where"
                            >${peerLocationLabel(peer, email, text)}</span
                          >
                        </span>
                      </button>
                    `
                  )}
                </div>
              </div>
            `
          : nothing
      }
    </div>
  `;
};

/** Desktop top-bar Comments toggle button. */
export const renderTopBarCommentsToggle = ({
  enabled,
  onToggle,
  open,
  openCount,
  text,
}: {
  enabled: boolean;
  onToggle: (fromKeyboard: boolean) => void;
  open: boolean;
  openCount: number;
  text: Text;
}) => {
  if (!enabled) {
    return;
  }
  const label =
    openCount > 0
      ? text("collab.commentsCount", { count: openCount })
      : text("collab.comments");
  return html`
    <button
      aria-expanded=${open ? "true" : "false"}
      class="comments-toggle"
      data-action="toggle-comments"
      data-place=${place("commentsToggle")}
      data-testid="comments-toggle"
      data-tooltip=${label}
      type="button"
      @click=${({ detail }: MouseEvent) => onToggle(detail === 0)}
    >
      ${ICONS.comment}<span class="visually-hidden">${label}</span>
      ${
        openCount > 0
          ? html`<span aria-hidden="true" class="comments-count"
              >${openCount}</span
            >`
          : nothing
      }
    </button>
  `;
};

/** Phone top-bar compact Comments icon button. */
export const renderPhoneCommentsButton = ({
  enabled,
  onToggle,
  open,
  openCount,
  text,
}: {
  enabled: boolean;
  onToggle: (fromKeyboard: boolean) => void;
  open: boolean;
  openCount: number;
  text: Text;
}) => {
  if (!enabled) {
    return;
  }
  const label =
    openCount > 0
      ? text("collab.commentsCount", { count: openCount })
      : text("collab.comments");
  return html`
    <button
      aria-expanded=${open ? "true" : "false"}
      aria-haspopup="dialog"
      class="icon-button comments-phone-btn"
      data-action="toggle-comments"
      data-place=${place("commentsToggle")}
      data-testid="comments-toggle"
      type="button"
      @click=${({ detail }: MouseEvent) => onToggle(detail === 0)}
    >
      ${ICONS.comment}<span class="visually-hidden">${label}</span>
      ${
        openCount > 0
          ? html`<span aria-hidden="true" class="comments-phone-badge"
              >${openCount}</span
            >`
          : nothing
      }
    </button>
  `;
};

/** Phone top-menu item opening the Collaborators bottom sheet. */
export const renderPhonePresenceMenuItem = ({
  collaborators,
  onOpen,
  text,
}: {
  collaborators: readonly CollaboratorPresence[];
  onOpen: () => void;
  text: Text;
}) => {
  if (collaborators.length === 0) {
    return;
  }
  return html`
    <button
      class="sheet-item"
      data-action="collaborators"
      data-testid="phone-collaborators-item"
      type="button"
      @click=${onOpen}
    >
      ${ICONS.users}<span>${text("collab.collaborators")}</span>
      <span class="count">${collaborators.length}</span>
    </button>
  `;
};

/** Phone Collaborators bottom sheet. */
export const renderPhonePresenceSheet = ({
  collaborators,
  email,
  onClose,
  onJumpToPeer,
  text,
}: {
  collaborators: readonly CollaboratorPresence[];
  email: BlocksDocument | undefined;
  onClose: () => void;
  onJumpToPeer: (peer: CollaboratorPresence) => void;
  text: Text;
}) => {
  const titleId = "collab-presence-sheet-title";
  return renderSheet({
    body: html`
      <div class="collab-peer-list">
        ${collaborators.map(
          (peer) => html`
            <button
              class="collab-peer-row"
              data-testid="presence-peer-row"
              type="button"
              @click=${() => onJumpToPeer(peer)}
            >
              ${renderAvatar(peer.name, peer.color, peer.avatarUrl)}
              <span class="collab-peer-info">
                <span class="collab-peer-name">${peer.name}</span>
                <span class="collab-peer-where"
                  >${peerLocationLabel(peer, email, text)}</span
                >
              </span>
            </button>
          `
        )}
      </div>
    `,
    className: "collab-presence-sheet",
    head: renderSheetHead(
      {
        done: onClose,
        title: `${text("collab.collaborators")} (${collaborators.length})`,
        titleId,
      },
      text
    ),
    labelledBy: titleId,
    onClose,
    sheetPlace: "presencePopover",
    testId: "presence-sheet",
  });
};

export interface CommentsPanelModel {
  readonly activeThreadId: string | undefined;
  readonly canCreate: boolean;
  readonly canDelete: boolean;
  readonly canReply: boolean;
  readonly canResolve: boolean;
  readonly composerError: string | undefined;
  readonly composerSubmitting: boolean;
  readonly composerTarget: CommentTarget;
  readonly composerText: string;
  readonly currentUser: CommentAuthor | undefined;
  readonly email: BlocksDocument | undefined;
  readonly filter: CommentFilterTab;
  readonly isDocked: boolean;
  readonly lang: string;
  readonly phone: boolean;
  readonly replyDrafts: ReadonlyMap<string, string>;
  readonly replyErrorByThread: ReadonlyMap<string, string>;
  readonly replySubmittingThreadId: string | undefined;
  readonly text: Text;
  readonly threads: readonly CommentThread[];
}

export interface CommentsPanelEvents {
  readonly onActivateThread: (threadId: string) => void;
  readonly onClose: (fromKeyboard: boolean) => void;
  readonly onComposerInput: (value: string) => void;
  readonly onCreateSubmit: () => void;
  readonly onDeleteMessage: (threadId: string, messageId: string) => void;
  readonly onDeleteThread: (threadId: string) => void;
  readonly onFilterChange: (tab: CommentFilterTab) => void;
  readonly onJumpToTarget: (target: CommentTarget, threadId: string) => void;
  readonly onReplyInput: (threadId: string, value: string) => void;
  readonly onReplySubmit: (threadId: string) => void;
  readonly onResetComposerTarget: () => void;
  readonly onResolveToggle: (threadId: string, resolved: boolean) => void;
}

const isModEnter = (event: KeyboardEvent) =>
  event.key === "Enter" && (event.metaKey || event.ctrlKey);

const canDeleteAuthor = (
  canDelete: boolean,
  currentUser: CommentAuthor | undefined,
  authorId: string | undefined
) => canDelete && (!currentUser || !authorId || currentUser.id === authorId);

const nextFilterTab = (
  key: string,
  filter: CommentFilterTab
): CommentFilterTab => {
  if (key === "Home") {
    return "open";
  }
  if (key === "End") {
    return "resolved";
  }
  return filter === "open" ? "resolved" : "open";
};

const renderFilterTabs = (
  filter: CommentFilterTab,
  openCount: number,
  resolvedCount: number,
  text: Text,
  onFilterChange: (tab: CommentFilterTab) => void
) => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      event.preventDefault();
      const next = nextFilterTab(event.key, filter);
      onFilterChange(next);
      const list = event.currentTarget as HTMLElement;
      requestAnimationFrame(() => {
        list
          .querySelector<HTMLButtonElement>(`[data-filter="${next}"]`)
          ?.focus();
      });
    }
  };
  return html`
    <div
      aria-label=${text("collab.filterLabel")}
      class="segments comments-tabs"
      role="tablist"
      @keydown=${onKeyDown}
    >
      <button
        aria-selected=${filter === "open" ? "true" : "false"}
        class="segment"
        data-filter="open"
        data-testid="comments-tab-open"
        role="tab"
        tabindex=${filter === "open" ? "0" : "-1"}
        type="button"
        @click=${() => onFilterChange("open")}
      >
        ${text("collab.filterOpen", { count: openCount })}
      </button>
      <button
        aria-selected=${filter === "resolved" ? "true" : "false"}
        class="segment"
        data-filter="resolved"
        data-testid="comments-tab-resolved"
        role="tab"
        tabindex=${filter === "resolved" ? "0" : "-1"}
        type="button"
        @click=${() => onFilterChange("resolved")}
      >
        ${text("collab.filterResolved", { count: resolvedCount })}
      </button>
    </div>
  `;
};

const renderThreadReplySection = (
  thread: CommentThread,
  active: boolean,
  model: CommentsPanelModel,
  events: CommentsPanelEvents
) => {
  if (!model.canReply || thread.resolved) {
    return nothing;
  }
  const { replyDrafts, replySubmittingThreadId, text } = model;
  if (!active) {
    return html`<button
      class="comment-reply-trigger"
      data-testid="comment-reply-open"
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        events.onActivateThread(thread.id);
      }}
    >
      ${text("collab.reply")}
    </button>`;
  }
  const replyDraft = replyDrafts.get(thread.id) ?? "";
  const replySubmitting = replySubmittingThreadId === thread.id;
  return html`
    <div
      class="comment-reply-form"
      @click=${(event: MouseEvent) => event.stopPropagation()}
    >
      <textarea
        aria-label=${text("collab.replyPlaceholder")}
        class="comment-textarea"
        data-testid="comment-reply-input"
        placeholder=${text("collab.replyPlaceholder")}
        rows="2"
        .value=${replyDraft}
        ?disabled=${replySubmitting}
        @input=${(event: Event) =>
          events.onReplyInput(
            thread.id,
            (event.target as HTMLTextAreaElement).value
          )}
        @keydown=${(event: KeyboardEvent) => {
          if (!event.isComposing && isModEnter(event)) {
            event.preventDefault();
            events.onReplySubmit(thread.id);
          }
        }}
      ></textarea>
      <div class="comment-form-foot">
        <span class="comment-hint">${text("collab.sendHint")}</span>
        <button
          class="comment-submit"
          data-testid="comment-reply-submit"
          ?disabled=${replySubmitting || replyDraft.trim().length === 0}
          type="button"
          @click=${() => events.onReplySubmit(thread.id)}
        >
          ${text(replySubmitting ? "collab.posting" : "collab.reply")}
        </button>
      </div>
    </div>
  `;
};

const renderThreadItem = (
  thread: CommentThread,
  model: CommentsPanelModel,
  events: CommentsPanelEvents
) => {
  const {
    activeThreadId,
    canDelete,
    canResolve,
    currentUser,
    email,
    lang,
    replyErrorByThread,
    text,
  } = model;
  const active = thread.id === activeThreadId;
  const threadError = replyErrorByThread.get(thread.id);
  const targetInfo = describeTarget(thread.target, email, text);
  const firstAuthorId = thread.messages[0]?.author.id;
  const showDeleteThread = canDeleteAuthor(
    canDelete,
    currentUser,
    firstAuthorId
  );

  return html`
    <article
      class="comment-thread"
      ?data-active=${active}
      data-testid="comment-thread"
      data-thread-id=${thread.id}
      @click=${() => {
        if (!active) {
          events.onActivateThread(thread.id);
        }
      }}
    >
      <div class="comment-thread-top">
        <button
          class="comment-target-link"
          data-testid="comment-target-jump"
          type="button"
          @click=${(event: MouseEvent) => {
            event.stopPropagation();
            events.onJumpToTarget(thread.target, thread.id);
          }}
        >
          <span class="comment-target-primary">${targetInfo.primary}</span>
          ${
            targetInfo.secondary
              ? html`<span class="comment-target-secondary"
                  >${targetInfo.secondary}</span
                >`
              : nothing
          }
        </button>
        <div class="comment-thread-actions">
          ${
            canResolve
              ? html`<button
                  aria-label=${text(
                    thread.resolved ? "collab.reopen" : "collab.resolve"
                  )}
                  class="comment-icon-btn"
                  data-action=${thread.resolved ? "reopen-thread" : "resolve-thread"}
                  data-testid=${thread.resolved ? "reopen-thread" : "resolve-thread"}
                  data-tooltip=${text(
                    thread.resolved ? "collab.reopen" : "collab.resolve"
                  )}
                  type="button"
                  @click=${(event: MouseEvent) => {
                    event.stopPropagation();
                    events.onResolveToggle(thread.id, !thread.resolved);
                  }}
                >
                  ${thread.resolved ? ICONS.rotateCcw : ICONS.checkCircle}
                </button>`
              : nothing
          }
          ${
            showDeleteThread
              ? html`<button
                  aria-label=${text("collab.deleteThread")}
                  class="comment-icon-btn danger"
                  data-action="delete-thread"
                  data-testid="delete-thread"
                  data-tooltip=${text("collab.deleteThread")}
                  type="button"
                  @click=${(event: MouseEvent) => {
                    event.stopPropagation();
                    events.onDeleteThread(thread.id);
                  }}
                >
                  ${ICONS.delete}
                </button>`
              : nothing
          }
        </div>
      </div>

      <div class="comment-messages">
        ${thread.messages.map((message, index) => {
          const canDeleteMsg =
            index > 0 &&
            canDeleteAuthor(canDelete, currentUser, message.author.id);
          return html`
            <div class="comment-msg" data-message-id=${message.id}>
              ${renderAvatar(
                message.author.name,
                message.author.color,
                message.author.avatarUrl
              )}
              <div class="comment-msg-meta">
                <span class="comment-msg-author">${message.author.name}</span>
                <span class="comment-msg-time">
                  ${formatCommentTime(
                    message.createdAt,
                    lang,
                    text("collab.justNow")
                  )}
                </span>
                ${
                  canDeleteMsg
                    ? html`<button
                        aria-label=${text("collab.deleteMessage")}
                        class="comment-icon-btn danger comment-msg-delete"
                        data-testid="delete-message"
                        data-tooltip=${text("collab.deleteMessage")}
                        type="button"
                        @click=${(event: MouseEvent) => {
                          event.stopPropagation();
                          events.onDeleteMessage(thread.id, message.id);
                        }}
                      >
                        ${ICONS.delete}
                      </button>`
                    : nothing
                }
              </div>
              <p class="comment-msg-body">${message.body}</p>
            </div>
          `;
        })}
      </div>

      ${
        thread.resolved && thread.resolvedBy
          ? html`<p class="comment-resolved-note">
              ${text("collab.resolvedBy", { name: thread.resolvedBy.name })}
            </p>`
          : nothing
      }
      ${
        threadError
          ? html`<div
              class="comment-error"
              data-testid="comment-thread-error"
              role="alert"
            >
              ${threadError}
            </div>`
          : nothing
      }
      ${renderThreadReplySection(thread, active, model, events)}
    </article>
  `;
};

const renderCommentsContent = (
  model: CommentsPanelModel,
  events: CommentsPanelEvents
) => {
  const {
    canCreate,
    composerError,
    composerSubmitting,
    composerTarget,
    composerText,
    email,
    filter,
    text,
    threads,
  } = model;
  const openThreads = threads.filter((t) => !t.resolved);
  const resolvedThreads = threads.filter((t) => t.resolved);
  const shown = filter === "open" ? openThreads : resolvedThreads;
  const composerTargetInfo = describeTarget(composerTarget, email, text);
  const composerTargetLabel = composerTargetInfo.secondary
    ? `${composerTargetInfo.primary} · ${composerTargetInfo.secondary}`
    : composerTargetInfo.primary;

  return {
    composer:
      canCreate && filter === "open"
        ? html`
            <div class="comment-new-form" data-testid="comment-composer">
              <div class="comment-composer-target">
                <span>
                  ${text("collab.commentingOn")}
                  <strong>${composerTargetLabel}</strong>
                </span>
                ${
                  composerTarget.type === "email"
                    ? nothing
                    : html`<button
                        class="comment-target-reset"
                        data-testid="comment-target-whole-email"
                        type="button"
                        @click=${events.onResetComposerTarget}
                      >
                        ${text("collab.wholeEmail")}
                      </button>`
                }
              </div>
              ${
                composerError
                  ? html`<div
                      class="comment-error"
                      data-testid="comment-composer-error"
                      role="alert"
                    >
                      ${composerError}
                    </div>`
                  : nothing
              }
              <textarea
                aria-label=${text("collab.newPlaceholder")}
                class="comment-textarea"
                data-testid="comment-new-input"
                placeholder=${text("collab.newPlaceholder")}
                rows="2"
                .value=${composerText}
                ?disabled=${composerSubmitting}
                @input=${(event: Event) =>
                  events.onComposerInput(
                    (event.target as HTMLTextAreaElement).value
                  )}
                @keydown=${(event: KeyboardEvent) => {
                  if (!event.isComposing && isModEnter(event)) {
                    event.preventDefault();
                    events.onCreateSubmit();
                  }
                }}
              ></textarea>
              <div class="comment-form-foot">
                <span class="comment-hint">${text("collab.sendHint")}</span>
                <button
                  class="comment-submit"
                  data-testid="comment-new-submit"
                  ?disabled=${composerSubmitting || composerText.trim().length === 0}
                  type="button"
                  @click=${events.onCreateSubmit}
                >
                  ${text(composerSubmitting ? "collab.posting" : "collab.post")}
                </button>
              </div>
            </div>
          `
        : nothing,
    feed: html`
      <div class="comments-feed" data-testid="comments-feed">
        ${
          shown.length === 0
            ? html`
                <div class="comments-empty" data-testid="comments-empty">
                  ${ICONS.comment}
                  <p class="comments-empty-title">
                    ${text(
                      filter === "open"
                        ? "collab.emptyOpenTitle"
                        : "collab.emptyResolvedTitle"
                    )}
                  </p>
                  <p class="comments-empty-hint">
                    ${text(
                      filter === "open"
                        ? "collab.emptyOpenHint"
                        : "collab.emptyResolvedHint"
                    )}
                  </p>
                </div>
              `
            : shown.map((thread) => renderThreadItem(thread, model, events))
        }
      </div>
    `,
    tabs: renderFilterTabs(
      filter,
      openThreads.length,
      resolvedThreads.length,
      text,
      events.onFilterChange
    ),
  };
};

/** Desktop floating / docked Studio Review Comments card (320px). */
export const renderCommentsPanel = (
  model: CommentsPanelModel,
  events: CommentsPanelEvents
) => {
  const { isDocked, text } = model;
  const { composer, feed, tabs } = renderCommentsContent(model, events);
  const card = html`
    <section
      aria-label=${text("collab.comments")}
      class=${isDocked ? "ui more-panel docked comments-panel" : "ui more-panel floating comments-panel"}
      data-place=${place("commentsPanel")}
      data-testid="comments-panel"
      @keydown=${(event: KeyboardEvent) => {
        if (!event.isComposing && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          events.onClose(true);
        }
      }}
    >
      <div class="more-head">
        <div class="comments-head-row">
          <h2 class="comments-title">${text("collab.comments")}</h2>
          <button
            aria-label=${text("collab.closeComments")}
            class="icon-button"
            data-action="close-comments"
            data-testid="comments-close"
            data-tooltip=${text("collab.closeComments")}
            type="button"
            @click=${({ detail }: MouseEvent) => events.onClose(detail === 0)}
          >
            ${ICONS.close}
          </button>
        </div>
        ${tabs}
      </div>
      ${feed} ${composer}
    </section>
  `;
  return isDocked
    ? html`<div class="more-dock">${card}</div>`
    : html`<div class="more-float">${card}</div>`;
};

/** Phone native `<dialog class="sheet">` Comments bottom sheet. */
export const renderPhoneCommentsSheet = (
  model: CommentsPanelModel,
  events: CommentsPanelEvents
) => {
  const { text } = model;
  const { composer, feed, tabs } = renderCommentsContent(model, events);
  const titleId = "comments-sheet-title";
  return renderSheet({
    body: html`
      <div class="comments-tabs-wrap">${tabs}</div>
      ${feed} ${composer}
    `,
    className: "comments-sheet",
    head: renderSheetHead(
      {
        done: () => events.onClose(true),
        title: text("collab.comments"),
        titleId,
      },
      text
    ),
    labelledBy: titleId,
    onClose: () => events.onClose(true),
    sheetPlace: "commentsPanel",
    testId: "comments-sheet",
  });
};
