import { countTranslationProgress, isHtmlDocument } from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  BuiltinMergeTagSyntax,
  CustomBlockDefinition,
  EmailDocument,
  MergeTagSyntax,
  TestPersona,
} from "@mailquilt/core";
import { MERGE_TAG } from "@mailquilt/core/internal";
import { checkEmail } from "@mailquilt/renderer";
import type {
  CompatibilityFeature,
  Problem,
  ProblemCode,
} from "@mailquilt/renderer";
import {
  checkableLinkUrls,
  GMAIL_CLIP_BYTES,
  gmailKilobytes,
  prepareDynamicDocument,
} from "@mailquilt/renderer/internal";
import type { PersonaEvaluationSummary } from "@mailquilt/renderer/internal";
import { css, html, nothing, unsafeCSS } from "lit";
import { guard } from "lit/directives/guard.js";
import { live } from "lit/directives/live.js";

import { renderCheckAiFixBox, renderCheckAiFixButton } from "./ai-check-fix.js";
import type { AiController } from "./ai-controller.js";
import { simulateDarkModeHtml } from "./check-dark-sim.js";
import type { DarkSimMode } from "./check-dark-sim.js";
import { findPlace, place } from "./editor-places.js";
import { shadowRootsUpFrom } from "./geometry.js";
import type { EmailField, HostAppProperties } from "./host-app.js";
import { htmlLines } from "./html-lines.js";
import type { HtmlPart } from "./html-lines.js";
import { ICONS } from "./icons.js";
import { claim, keyFor } from "./key-map.js";
import { STYLE, withoutStyles } from "./pasted-html.js";
import { locate } from "./positions.js";
import { renderRefusalNotice } from "./refusal-notice.js";
import { refuseFiles } from "./refuse-files.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";
import type { Text, TextValues } from "./text.js";
import { PHONE_WIDTH } from "./top-bar.js";

// The Check Mode: the email as it's exported, in an inbox at desktop and phone
// width, as plain text or as HTML, beside its Problems, each with what's wrong,
// why it matters and a fix button. Problems only warn, so nothing here stops an
// export.

/** How long Check waits to say the email is loading, so a quick render says nothing. */
const LOADING_SAID_AFTER_MS = 150;

/** The Problems panel's card width, matching Edit & Style's 300px right panel. */
export const CHECK_PANEL_WIDTH_PX = 300;

/** Space around the inbox, between the Workspace's edge and the panel. */
export const CHECK_STAGE_PADDING_PX = 24;

/** Around the email in the desktop inbox, which shows the page behind it. */
const INBOX_MARGIN_PX = 20;

/** The phone's screen, on which a phone-wide email is drawn smaller. */
const PHONE_SCREEN_PX = 286;

/** The phone's frame around its screen. */
const PHONE_FRAME_PX = PHONE_SCREEN_PX + 14;

/** The phone's frame, as tall as its screen and its edge. */
const PHONE_FRAME_HEIGHT_PX = 626 + 14;

/** Between the desktop inbox and the phone, side by side. */
const PREVIEWS_GAP_PX = 36;

/** The least the two side by side are drawn at before the phone goes below. */
const LEAST_SIDE_BY_SIDE = 0.8;

/** The HTML tab's widest, which leaves its lines room to read. */

/** How long a copy button says it copied. */
const COPIED_SHOWN_MS = 2000;

/** What Check shows the email as, each in a tab of its own. */
const VIEWS = [
  { label: "check.viewInbox", view: "inbox" },
  { label: "check.viewText", view: "text" },
  { label: "check.viewHtml", view: "html" },
] as const satisfies readonly { label: StringId; view: string }[];

type CheckViewName = (typeof VIEWS)[number]["view"];

const viewTabId = (view: CheckViewName) => `check-view-${view}`;

const VIEW_PANEL_ID = "check-view-panel";

/**
 * Whether both the desktop inbox and the phone frame fit side by side in
 * `room` px at >= 80% scale. Below this, Check shows a Desktop/Phone switcher
 * instead of stacking two tall previews vertically.
 */
export const checkFitsSideBySide = (room: number, width: number) => {
  if (room <= 0) {
    return true;
  }
  const inbox = width + 2 * INBOX_MARGIN_PX;
  const both = inbox + PHONE_FRAME_PX;
  return (room - PREVIEWS_GAP_PX) / both >= LEAST_SIDE_BY_SIDE;
};

export const checkPhoneZoom = (room: number) => {
  if (room <= 0) {
    return 1;
  }
  return Math.min(1, room / PHONE_FRAME_PX);
};

/**
 * How much smaller the inbox and phone are drawn in `room` px, for an email
 * `width` wide: side by side while they're at least 80% of their size, as on
 * a laptop, and otherwise the inbox alone as wide as there's room for. Never larger.
 */
export const checkZoom = (room: number, width: number) => {
  const inbox = width + 2 * INBOX_MARGIN_PX;
  const both = inbox + PHONE_FRAME_PX;
  if (room <= 0) {
    return 1;
  }
  const sideBySide = (room - PREVIEWS_GAP_PX) / both;
  return Math.min(
    1,
    sideBySide >= LEAST_SIDE_BY_SIDE ? sideBySide : room / inbox
  );
};

export const checkStyles = css`
  /*
   * The inbox is a mail client's, drawn the same in either theme, as an email
   * client doesn't take the editor's.
   */
  .check {
    --_mq-inbox-paper: #ffffff;
    --_mq-inbox-ink: #18181b;
    --_mq-inbox-muted: #63636b;
    --_mq-inbox-line: #e4e4e7;
    --_mq-inbox-link: #2440e0;
    --_mq-inbox-danger: #b42318;
    --_mq-inbox-zoom: 1;
    /* How tall the inbox is drawn: as the window shows, under the top bar,
     * the switch and the captions, with a gap below. */
    --_mq-inbox-height: max(480px, var(--_mq-panel-height) - 140px);
    background-color: var(--mq-color-workspace);
    display: flex;
    flex: 1 0 auto;
    min-height: 0;
  }

  .check[data-sim="darken"],
  .check[data-sim="invert"] {
    --_mq-inbox-paper: #1a1b1f;
    --_mq-inbox-ink: #f1f2f5;
    --_mq-inbox-muted: #9da2ae;
    --_mq-inbox-line: rgb(255 255 255 / 10%);
    --_mq-inbox-link: #8ca4ff;
    --_mq-inbox-danger: #ff7a6e;
  }

  .check-stage {
    align-items: center;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    padding: 0;
  }

  .check-stage-inner {
    align-items: stretch;
    display: flex;
    flex-direction: column;
    gap: var(--mq-space-4);
    max-width: calc(
      var(--_mq-inbox-width) + 300px + 36px + 2 *
        ${unsafeCSS(CHECK_STAGE_PADDING_PX)}px
    );
    padding: var(--mq-space-4) ${unsafeCSS(CHECK_STAGE_PADDING_PX)}px
      ${unsafeCSS(CHECK_STAGE_PADDING_PX)}px;
    width: 100%;
  }

  .check-samples {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    display: flex;
    font-weight: 500;
    gap: var(--mq-space-2);
    min-height: var(--_mq-ctrl-h);
    padding: 0 var(--mq-space-3);
  }

  /* Full-width sub-toolbar anchored across the Check stage so tabs stay stationary
   * and centered views below (Inbox, Plain text, HTML) never look misaligned. */
  .check-bar {
    align-items: center;
    align-self: stretch;
    border-block-end: 1px solid var(--mq-color-border);
    display: flex;
    flex-wrap: wrap;
    gap: var(--mq-space-2);
    justify-content: space-between;
    padding: 10px ${unsafeCSS(CHECK_STAGE_PADDING_PX)}px;
  }

  .check-bar-start {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: var(--mq-space-2);
  }

  /* Distinct track on the matte workspace so inactive tabs never blend in. */
  .check-views {
    background: var(--_mq-workspace-track);
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
  }

  .check-views > .segment {
    flex: none;
    height: 26px;
    padding: 0 14px;
  }

  .check-device {
    background: var(--_mq-workspace-track);
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
  }

  .check-device > .segment {
    flex: none;
    height: 26px;
    padding: 0 10px;
  }

  .check-device > .segment .icon {
    height: 14px;
    width: 14px;
  }

  .check-sim {
    background: var(--_mq-workspace-track);
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
  }

  .check-sim > .segment {
    flex: none;
    height: 26px;
    padding: 0 11px;
  }

  .check-select-pill {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    height: var(--_mq-ctrl-h);
    padding: 0 8px;
  }

  .check-select-pill label {
    color: var(--mq-color-text-muted);
    font-weight: 500;
    white-space: nowrap;
  }

  .check-select-pill:focus-within {
    border-color: var(--mq-color-accent);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .check-select-pill select {
    background: transparent;
    border: 0;
    color: var(--mq-color-text);
    cursor: pointer;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    max-width: 150px;
    outline: none;
    padding-block: 2px;
    padding-inline: 0 2px;
  }

  .app[data-phone] .check-select-pill {
    height: 40px;
  }

  .app[data-phone] .check-select-pill select {
    font-size: 16px;
  }

  .check-persona-summary {
    border-block-end: 1px solid var(--_mq-hairline);
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
    margin: 0;
    padding: 8px 16px;
  }

  .check-sim-legend {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 7px;
    margin: 0;
    padding: 6px 10px;
  }

  .check-sim-legend .icon {
    color: var(--mq-color-text-muted);
    flex: none;
    height: 14px;
    width: 14px;
  }

  /* The plain text or the HTML, as tall as the inbox. */
  .check-code {
    align-self: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow-small);
    display: flex;
    flex-direction: column;
    height: var(--_mq-inbox-height);
    max-width: 100%;
    overflow: hidden;
    width: var(--_mq-inbox-width);
  }

  .check-code.html {
    align-self: stretch;
    max-width: none;
    width: 100%;
  }

  .check-code-head {
    align-items: center;
    border-bottom: 1px solid var(--mq-color-border);
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: var(--mq-space-2) var(--mq-space-3);
    justify-content: space-between;
    padding: var(--mq-space-2) var(--mq-space-2) var(--mq-space-2)
      var(--mq-space-4);
  }

  .check-code-head p {
    color: var(--mq-color-text-muted);
    flex: 1 1 220px;
    margin: 0;
    text-wrap: pretty;
  }

  .check-code-head .text-button {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 6px;
  }

  /* Stack idle and "Copied" labels in one grid cell so the button width never
     changes when clicked (avoiding reflow of the header note beside it). */
  .check-code-head .check-copy {
    display: inline-grid;
    place-items: center;
  }

  .check-code-head .check-copy-state {
    align-items: center;
    display: inline-flex;
    gap: 6px;
    grid-area: 1 / 1;
    justify-content: center;
    white-space: nowrap;
  }

  .check-code-head .check-copy-state[data-hidden] {
    visibility: hidden;
  }

  .check-code-head .text-button .icon {
    height: 14px;
    width: 14px;
  }

  .check-code-head-acts {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: var(--mq-space-2);
  }

  .app[data-phone] .check-code {
    height: auto;
    max-height: 100%;
  }

  .app[data-phone] .code-text-input {
    min-height: 180px;
  }

  .app[data-phone] .check-code-head {
    align-items: stretch;
    flex-direction: column;
    gap: var(--mq-space-2);
    padding: var(--mq-space-3);
  }

  .app[data-phone] .check-code-head p {
    flex: none;
  }

  .app[data-phone] .check-code-head-acts {
    justify-content: space-between;
  }

  .check-text-mode {
    padding: 2px;
  }

  .check-text-mode .segment {
    display: inline-grid;
    flex: none;
    font-size: var(--mq-font-size-small);
    height: 26px;
    padding: 0 10px;
    place-items: center;
  }

  .check-text-mode .segment-label,
  .check-text-mode .segment-sizer {
    grid-area: 1 / 1;
    white-space: nowrap;
  }

  /* Reserve bold width so switching Auto/Custom never nudges the header note. */
  .check-text-mode .segment-sizer {
    font-weight: 600;
    visibility: hidden;
  }

  .code-text-input {
    background: transparent;
    border: 0;
    color: var(--mq-color-text);
    color-scheme: var(--mq-color-scheme);
    flex: 1;
    font-family: var(--_mq-font-family-code);
    font-size: var(--_mq-font-size-code);
    line-height: 1.7;
    margin: 0;
    min-height: 240px;
    outline: none;
    padding: var(--mq-space-4);
    resize: none;
    width: 100%;
  }

  .code-text-input:focus-visible {
    box-shadow: inset 0 0 0 2px var(--mq-color-accent);
  }

  .check.phone .code-text-input {
    font-size: 16px;
  }

  .check-code-foot {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border-block-start: 1px solid var(--mq-color-border);
    color: var(--mq-color-text-muted);
    display: flex;
    flex-wrap: wrap;
    font-size: var(--mq-font-size-small);
    gap: 8px 12px;
    justify-content: space-between;
    padding: 8px var(--mq-space-4);
  }

  .check-code-foot p {
    margin: 0;
  }

  .check-reset-auto {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 5px;
    height: 28px;
    padding: 0 10px;
  }

  .check-reset-auto .icon {
    height: 13px;
    width: 13px;
  }

  /* Copied, in green on the button's own surface, hovered or not. */
  .check-code-head .copied {
    background: var(--mq-color-surface);
    color: var(--mq-color-success);
  }

  @media (hover: hover) and (pointer: fine) {
    .check-code-head .copied:hover {
      background: var(--mq-color-surface);
      color: var(--mq-color-success);
    }
  }

  .check-code-body {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .check-code-body:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .check-code-body pre {
    font-family: var(--_mq-font-family-code);
    font-size: var(--_mq-font-size-code);
    line-height: 1.7;
    margin: 0;
    padding: var(--mq-space-4);
  }

  /* Plain text wraps, as an email app that shows only text wraps it. */
  .code-text {
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  /* HTML doesn't, so each tag keeps its line, and it scrolls sideways. */
  .code-lines {
    flex: 1;
    padding-block-end: var(--mq-space-5);
    padding-inline-end: var(--mq-space-5);
    white-space: pre;
  }

  /* The line numbers stay as the lines scroll sideways. */
  .code-gutter {
    background: var(--_mq-cm-gutter);
    border-inline-end: 1px solid var(--mq-color-border);
    color: var(--_mq-cm-gutter-text);
    flex: none;
    font-variant-numeric: tabular-nums;
    padding-block-end: var(--mq-space-5);
    inset-inline-start: 0;
    min-height: 100%;
    position: sticky;
    text-align: end;
    user-select: none;
  }

  .code-name {
    color: var(--_mq-cm-tag);
  }

  .code-value {
    color: var(--_mq-cm-str);
  }

  .code-comment {
    color: var(--_mq-cm-cmt);
  }

  .check-previews {
    align-items: flex-start;
    display: flex;
    flex-wrap: wrap;
    gap: var(--mq-space-5) ${unsafeCSS(PREVIEWS_GAP_PX)}px;
    justify-content: center;
  }

  /*
   * The inbox and the phone are drawn smaller where the Workspace is too
   * narrow for them, as pictures, and their captions keep their size. Each is
   * scaled in a slot of the size it's drawn at, as CSS zoom would need
   * Firefox 126 and the editor supports 121.
   */
  .inbox-slot {
    direction: ltr;
    height: var(--_mq-inbox-height);
    width: calc(var(--_mq-inbox-width) * var(--_mq-inbox-zoom));
  }

  .phone-slot {
    direction: ltr;
    height: calc(${unsafeCSS(PHONE_FRAME_HEIGHT_PX)}px * var(--_mq-inbox-zoom));
    width: calc(${unsafeCSS(PHONE_FRAME_PX)}px * var(--_mq-inbox-zoom));
  }

  .inbox,
  .phone-frame {
    transform: scale(var(--_mq-inbox-zoom));
    transform-origin: 0 0;
  }

  .check-preview {
    margin: 0;
  }

  .check-preview > figcaption {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: var(--mq-space-2);
    margin-block-end: var(--mq-space-2);
  }

  .check-preview > figcaption .icon {
    height: 14px;
    width: 14px;
  }

  .inbox {
    background: var(--_mq-inbox-paper);
    border-radius: var(--mq-radius);
    box-shadow:
      0 0 0 1px var(--mq-color-border),
      var(--_mq-paper-shadow);
    color: var(--_mq-inbox-ink);
    display: flex;
    flex-direction: column;
    height: calc(var(--_mq-inbox-height) / var(--_mq-inbox-zoom));
    overflow: hidden;
    width: var(--_mq-inbox-width);
  }

  .inbox-header {
    align-items: center;
    border-bottom: 1px solid var(--_mq-inbox-line);
    direction: var(--_mq-ui-dir, ltr);
    display: grid;
    gap: var(--mq-space-3);
    grid-template-columns: auto 1fr auto;
    padding: var(--mq-space-3) var(--mq-space-4);
  }

  /* With no sender, no avatar either, and the preheader at the start. */
  .inbox-header.plain {
    grid-template-columns: 1fr auto;
    padding-block: var(--mq-space-3);
  }

  .inbox-avatar {
    align-items: center;
    background: var(--_mq-inbox-ink);
    border-radius: 50%;
    color: var(--_mq-inbox-paper);
    display: grid;
    font-weight: 700;
    height: 36px;
    justify-items: center;
    width: 36px;
  }

  .inbox-lines {
    min-width: 0;
  }

  .inbox-lines > p {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .inbox-sender {
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
  }

  .inbox-snippet {
    color: var(--_mq-inbox-muted);
  }

  .inbox-subject {
    color: var(--_mq-inbox-ink);
  }

  .inbox-time {
    color: var(--_mq-inbox-muted);
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
  }

  .phone-frame {
    background: var(--mq-color-surface);
    border-radius: 40px;
    box-shadow:
      inset 0 0 0 1.5px var(--mq-color-border-strong),
      var(--_mq-float-shadow);
    padding: 7px;
    /* Its own size, which the slot it's scaled in is not. */
    width: max-content;
  }

  .check:is([data-sim="darken"], [data-sim="invert"]) .phone-frame {
    background: var(--_mq-inbox-paper);
    box-shadow:
      inset 0 0 0 1.5px var(--_mq-inbox-line),
      var(--_mq-float-shadow);
  }

  .phone-screen {
    background: var(--_mq-inbox-paper);
    border-radius: 33px;
    display: flex;
    flex-direction: column;
    height: 626px;
    overflow: hidden;
    width: ${unsafeCSS(PHONE_SCREEN_PX)}px;
  }

  .phone-bar {
    align-items: flex-end;
    color: var(--_mq-inbox-link);
    direction: var(--_mq-ui-dir, ltr);
    display: flex;
    flex: none;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    height: 44px;
    padding: 0 var(--mq-space-4) var(--mq-space-2);
  }

  .phone-back {
    align-items: center;
    display: inline-flex;
    gap: 2px;
  }

  .phone-bar .icon {
    height: 12px;
    width: 12px;
  }

  /* A phone's width, drawn to the screen's, which clips what it leaves. */
  .phone-screen > .inbox-email {
    flex: none;
    height: ${unsafeCSS((582 * PHONE_WIDTH) / PHONE_SCREEN_PX)}px;
    transform: scale(${unsafeCSS(PHONE_SCREEN_PX / PHONE_WIDTH)});
    transform-origin: 0 0;
    width: ${unsafeCSS(PHONE_WIDTH)}px;
  }

  .inbox-email {
    background: var(--_mq-inbox-paper);
    border: 0;
    display: block;
    flex: 1;
    min-height: 0;
    transition: opacity 160ms var(--_mq-ease-out);
  }

  @starting-style {
    .inbox-email {
      opacity: 0;
    }
  }

  /* Where the email will be, so it takes the same room when it arrives. */
  .inbox-waiting {
    align-items: center;
    color: var(--_mq-inbox-muted);
    display: flex;
    flex: 1;
    justify-content: center;
    padding: var(--mq-space-4);
    text-align: center;
  }

  .inbox-waiting.failed {
    color: var(--_mq-inbox-danger);
  }

  .check-dock {
    flex: 0 0 calc(${unsafeCSS(CHECK_PANEL_WIDTH_PX)}px + var(--_mq-float-gap));
    min-width: 0;
    padding-block: var(--_mq-float-gap);
    padding-inline: 0 var(--_mq-float-gap);
  }

  .check-panel {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    min-height: min(
      420px,
      calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap))
    );
    overflow: hidden;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
  }

  #check-problems {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }

  :host([chrome="docked"]) .check-dock {
    background: var(--_mq-surface-card);
    border-inline-start: 1px solid var(--mq-color-border);
    flex: 0 0 ${unsafeCSS(CHECK_PANEL_WIDTH_PX)}px;
    padding: 0;
  }

  :host([chrome="docked"]) .check-panel {
    border-radius: 0;
    box-shadow: none;
    max-height: var(--_mq-panel-height);
    top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
  }

  .check-head {
    background: var(--_mq-surface-card-head);
    border-bottom: 1px solid var(--_mq-hairline);
    flex: none;
    padding: 12px 16px;
  }

  .check-head h2 {
    font: inherit;
    font-size: var(--_mq-font-size-panel-title);
    font-weight: 600;
    margin: 0;
  }

  .check-head p {
    color: var(--mq-color-text-muted);
    margin: 3px 0 0;
  }

  /* The title, with Send a test at the panel's end. */
  .check-title {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
    min-height: 28px;
  }

  .send-test {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 6px;
  }

  .send-test .icon {
    height: 14px;
    width: 14px;
  }

  .send-test[aria-disabled="true"] {
    background: var(--mq-color-surface);
    color: var(--mq-color-text-muted);
    cursor: default;
  }

  @media (hover: hover) and (pointer: fine) {
    .send-test[aria-disabled="true"]:hover {
      background: var(--mq-color-surface);
      color: var(--mq-color-text-muted);
    }
  }

  /* Off until the check ends, its parts fade, as the Modes do when off. */
  .send-test.waiting > * {
    opacity: 0.45;
  }

  .check-head .test-result {
    align-items: flex-start;
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    margin: var(--mq-space-2) 0 0;
  }

  .test-result .icon {
    flex: none;
    height: 14px;
    margin-top: 1px;
    width: 14px;
  }

  .check-head .test-result.sent {
    color: var(--mq-color-success);
  }

  .check-head .test-result.failed {
    color: var(--mq-color-text);
  }

  .test-result.failed .icon {
    color: var(--mq-color-warning);
  }

  .check-head-actions {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: var(--mq-space-2);
  }

  .check-link-cancel,
  .check-link-retry,
  .problem-edit-link,
  .check-undo-btn {
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    flex: none;
    font: inherit;
    font-size: var(--mq-font-size-small);
    min-height: 26px;
    padding: 0 6px;
    transition:
      background-color 140ms ease,
      color 140ms ease;
    white-space: nowrap;
  }

  .check-link-retry,
  .check-undo-btn {
    color: var(--mq-color-accent-strong);
    font-weight: 500;
  }

  @media (hover: hover) and (pointer: fine) {
    .check-link-cancel:hover,
    .problem-edit-link:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }

    .check-link-retry:hover,
    .check-undo-btn:hover {
      background: var(--mq-color-accent-soft);
    }
  }

  .check-link-cancel:focus-visible,
  .check-link-retry:focus-visible,
  .problem-edit-link:focus-visible,
  .check-undo-btn:focus-visible,
  .check-disclosure:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .check-fix-banner {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    justify-content: space-between;
    margin-top: var(--mq-space-2);
    padding-block: 5px;
    padding-inline: 9px 6px;
  }

  .check-fix-banner-text {
    align-items: center;
    display: inline-flex;
    gap: 6px;
    min-width: 0;
  }

  .check-fix-banner-text .icon {
    color: var(--mq-color-success);
    flex: none;
    height: 14px;
    width: 14px;
  }

  .brand-fix-btn {
    align-items: center;
    display: inline-flex;
    gap: 6px;
  }

  .swatch-pair {
    align-items: center;
    display: inline-flex;
    gap: 3px;
  }

  .swatch-dot {
    border-radius: 50%;
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--mq-color-text) 28%, transparent),
      var(--_mq-swatch-edge);
    display: inline-block;
    flex: none;
    height: 10px;
    width: 10px;
  }

  .swatch-arrow {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1;
  }

  .check-section .check-notes-heading {
    margin: 0;
  }

  .check-disclosure {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font: inherit;
    font-weight: 600;
    justify-content: space-between;
    margin-inline: -6px;
    min-height: 28px;
    padding: 4px 6px;
    transition: background-color 140ms ease;
    width: calc(100% + 12px);
  }

  @media (hover: hover) and (pointer: fine) {
    .check-disclosure:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .check-disclosure-label {
    align-items: center;
    display: inline-flex;
    gap: 5px;
  }

  .check-disclosure-label .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    width: 14px;
  }

  .check-disclosure[aria-expanded="true"] .check-disclosure-label .icon {
    transform: rotate(180deg);
  }

  .check-disclosure-meta {
    color: var(--mq-color-text-muted);
    font-weight: 500;
  }

  .check-notes-list {
    margin-top: var(--mq-space-2);
  }

  .check-section {
    border-bottom: 1px solid var(--mq-color-border);
    padding: var(--mq-space-4) var(--mq-space-4) var(--mq-space-2);
  }

  .check-section:last-child {
    border-bottom: 0;
  }

  .check-section h3 {
    display: flex;
    font: inherit;
    font-weight: 600;
    justify-content: space-between;
    margin: 0 0 var(--mq-space-2);
  }

  .check-section h3 > span {
    color: var(--mq-color-text-muted);
    font-weight: 500;
  }

  .check-section ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .problem {
    border-top: 1px solid var(--mq-color-border);
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: 16px 1fr;
    padding: var(--mq-space-3) 0;
  }

  .problem:first-child {
    border-top: 0;
    padding-top: 0;
  }

  .problem > .icon {
    color: var(--mq-color-warning);
    margin-top: 1px;
  }

  .problem.problem-icon-danger > .icon {
    color: var(--mq-color-danger);
  }

  .problem.problem-advisory > .icon {
    color: var(--mq-color-text-muted);
  }

  .problem-title {
    font-weight: 600;
    margin: 0;
  }

  .problem-why {
    color: var(--mq-color-text-muted);
    margin: 2px 0 var(--mq-space-2);
  }

  .problem-fix {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: var(--mq-space-2);
  }

  .problem-head {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .problem-where {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  .passed {
    display: grid;
    gap: var(--mq-space-2);
  }

  .check-section .passed {
    padding-bottom: var(--mq-space-2);
  }

  .passed > li {
    align-items: flex-start;
    color: var(--mq-color-text-muted);
    display: flex;
    gap: var(--mq-space-2);
  }

  .passed .icon {
    color: var(--mq-color-success);
    flex: none;
    margin-top: 2px;
  }

  .check-ready {
    border-bottom: 1px solid var(--mq-color-border);
    padding: var(--mq-space-5) var(--mq-space-4) var(--mq-space-4);
    text-align: center;
  }

  .check-ready-mark {
    align-items: center;
    background: color-mix(in srgb, var(--mq-color-success) 14%, transparent);
    border-radius: 50%;
    color: var(--mq-color-success);
    display: inline-grid;
    height: 40px;
    justify-items: center;
    width: 40px;
  }

  @media (prefers-reduced-motion: no-preference) {
    .check-ready-mark {
      animation: check-ready-in 240ms var(--_mq-ease-out);
    }

    .check-disclosure-label .icon {
      transition: transform 160ms var(--_mq-ease-out);
    }
  }

  @keyframes check-ready-in {
    from {
      opacity: 0;
      transform: scale(0.9);
    }
  }

  .check-ready h3 {
    font: inherit;
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: var(--mq-space-3) 0 var(--mq-space-1);
  }

  .check-ready p {
    color: var(--mq-color-text-muted);
    margin: 0;
  }

  /* The Problem a fix button opened Edit for, under the field to fix. */
  .fix-note {
    background: var(--_mq-surface-raised);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-float-shadow);
    inset: 0 auto auto 0;
    margin: 0;
    max-width: 260px;
    padding: var(--mq-space-2) var(--mq-space-3);
    pointer-events: none;
    position: fixed;
    transform-origin: top center;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    z-index: var(--_mq-layer-tooltip);
  }

  .fix-note[data-above] {
    transform-origin: bottom center;
  }

  @starting-style {
    .fix-note {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .fix-note b {
    display: block;
    font-weight: 600;
  }

  .fix-note span {
    color: var(--mq-color-text-muted);
  }

  /* Inside a phone modal sheet: in flow below the head so the top layer never covers or clips it. */
  dialog.sheet > .fix-note {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    box-shadow: none;
    display: block;
    flex: none;
    inset: auto;
    margin: 0 var(--mq-space-4) var(--mq-space-3);
    max-width: none;
    position: static;
    transition: none;
  }

  /*
   * On a phone, the inbox alone, as wide as the screen, and the Problems at
   * the bottom, over the email's end, as frame p04 draws them.
   */
  .check.phone {
    flex-direction: column;
  }

  .check.phone .check-stage {
    padding: 0;
  }

  .check.phone .check-stage-inner {
    align-items: center;
    gap: 0;
    max-width: 100%;
    min-width: 0;
    padding: 0;
    width: 100%;
  }

  .check.phone .check-bar {
    align-items: stretch;
    flex-direction: column;
    gap: 6px;
    justify-content: center;
    max-width: 100%;
    min-width: 0;
    padding: 8px var(--mq-space-3);
    width: 100%;
  }

  .check.phone .check-bar-start {
    align-items: stretch;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    width: 100%;
  }

  .check.phone .check-views,
  .check.phone .check-sim {
    max-width: 100%;
    min-width: 0;
    width: 100%;
  }

  .check.phone .check-views > .segment,
  .check.phone .check-sim > .segment {
    flex: 1 1 0;
    height: auto;
    min-height: 30px;
    min-width: 0;
    padding: 4px 8px;
  }

  .check.phone .check-samples {
    justify-content: space-between;
    min-height: 30px;
    padding: 0 10px;
    width: 100%;
  }

  .check.phone .check-sim-legend {
    background: transparent;
    border: 0;
    margin: var(--mq-space-2) var(--mq-space-3);
    max-width: calc(100% - 2 * var(--mq-space-3));
    padding: 0 2px;
  }

  .check.phone .check-previews,
  .check.phone .check-preview,
  .check.phone .inbox-slot {
    width: 100%;
  }

  .check.phone .inbox {
    border-radius: 0;
    box-shadow: none;
    width: 100%;
  }

  .check.phone .check-code {
    box-sizing: border-box;
    margin: var(--mq-space-3);
    max-width: calc(100% - 2 * var(--mq-space-3));
  }

  .check.phone .check-dock {
    background: var(--mq-color-surface);
    border-block-start: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-large) var(--mq-radius-large) 0 0;
    bottom: 0;
    box-shadow: var(--mq-shadow);
    display: flex;
    flex: none;
    flex-direction: column;
    margin-block-start: 0;
    padding: var(--mq-space-2) 0 0;
    position: sticky;
    z-index: var(--_mq-layer-selection-bar);
  }

  /* The grab, which shows or hides the Problems under the head. */
  .check-handle {
    background: transparent;
    border: 0;
    cursor: pointer;
  }

  .check-handle:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .check.phone .check-panel {
    border-radius: 0;
    box-shadow: none;
    max-height: 28dvh;
    min-height: 0;
    padding-block-end: env(safe-area-inset-bottom);
    position: static;
  }

  .check.phone .check-head {
    padding: 10px 14px;
  }

  .check.phone .check-section {
    padding: 10px 14px 6px;
  }
`;

/** What's checked, by the Problems that fail it, and what it says once it passes. */
const CHECKS: readonly {
  codes: readonly ProblemCode[];
  passed: StringId;
  /** Only run with what the Host app gives. */
  needs?: "brand" | "compatibility" | "mergeTags" | "unsubscribe";
}[] = [
  {
    codes: ["brand-color", "brand-font", "brand-word", "brand-link-domain"],
    needs: "brand",
    passed: "passed.brand",
  },
  { codes: ["image-without-alt"], passed: "passed.imageAlt" },
  {
    codes: ["button-without-link", "placeholder-link", "video-without-link"],
    passed: "passed.links",
  },
  { codes: ["image-without-src"], passed: "passed.imageSrc" },
  { codes: ["empty-preheader"], passed: "passed.preheader" },
  {
    codes: ["unknown-merge-tag", "malformed-merge-tag"],
    needs: "mergeTags",
    passed: "passed.mergeTags",
  },
  { codes: ["html-too-large", "style-too-large"], passed: "passed.size" },
  { codes: ["no-language"], passed: "passed.language" },
  {
    codes: ["low-text-contrast", "low-link-contrast", "low-button-contrast"],
    passed: "passed.contrast",
  },
  { codes: ["vague-link-text"], passed: "passed.linkText" },
  {
    codes: ["no-unsubscribe-link"],
    needs: "unsubscribe",
    passed: "passed.unsubscribe",
  },
  {
    codes: ["client-compatibility"],
    needs: "compatibility",
    passed: "passed.compatibility",
  },
];

const COMPAT_TITLES: Readonly<Record<CompatibilityFeature, StringId>> = {
  "background-image-fallback": "problem.compatBgFallback",
  "border-radius": "problem.compatBorderRadius",
  "dark-mode-contrast": "problem.compatDarkContrast",
  "email-too-wide": "problem.compatEmailWide",
  "gmail-size-warning": "problem.compatGmailSize",
  "heading-hierarchy": "problem.compatHeadingOrder",
  "html-css": "problem.compatHtmlCss",
  "html-tags": "problem.compatHtmlTags",
  "image-format": "problem.compatImageFormat",
  "insecure-image": "problem.compatInsecureImage",
  "phone-only": "problem.compatPhoneOnly",
  "rgba-background": "problem.compatRgba",
  "small-font-size": "problem.compatSmallFont",
  "url-shortener": "problem.compatUrlShortener",
  "web-font-fallback": "problem.compatWebFont",
};

const COMPAT_WHY: Readonly<Record<CompatibilityFeature, StringId>> = {
  "background-image-fallback": "problem.compatBgFallbackWhy",
  "border-radius": "problem.compatBorderRadiusWhy",
  "dark-mode-contrast": "problem.compatDarkContrastWhy",
  "email-too-wide": "problem.compatEmailWideWhy",
  "gmail-size-warning": "problem.compatGmailSizeWhy",
  "heading-hierarchy": "problem.compatHeadingOrderWhy",
  "html-css": "problem.compatHtmlCssWhy",
  "html-tags": "problem.compatHtmlTagsWhy",
  "image-format": "problem.compatImageFormatWhy",
  "insecure-image": "problem.compatInsecureImageWhy",
  "phone-only": "problem.compatPhoneOnlyWhy",
  "rgba-background": "problem.compatRgbaWhy",
  "small-font-size": "problem.compatSmallFontWhy",
  "url-shortener": "problem.compatUrlShortenerWhy",
  "web-font-fallback": "problem.compatWebFontWhy",
};

const EMAIL_FIELD_LABELS: Readonly<Record<string, StringId>> = {
  backgroundColor: "style.page",
  buttonBackgroundColor: "style.buttons",
  buttonBorderRadius: "style.corners",
  emailBackgroundColor: "style.email",
  fontFamily: "style.body",
  headingFontFamily: "style.headings",
  linkColor: "style.links",
  plainText: "check.viewText",
  subject: "check.subjectField",
  textColor: "style.text",
  width: "field.width",
};

const ITEM_FIELD_LABELS: Readonly<Record<string, StringId>> = {
  backgroundColor: "field.backgroundColor",
  borderColor: "field.borderColor",
  boxBackgroundColor: "field.backgroundColor",
  color: "field.color",
  headerBackgroundColor: "table.headerFill",
  headerTextColor: "table.headerText",
  textColor: "field.textColor",
};

const ACTIONABLE_COMPAT_FEATURES = new Set<CompatibilityFeature>([
  "background-image-fallback",
  "dark-mode-contrast",
  "email-too-wide",
  "heading-hierarchy",
  "html-css",
  "image-format",
  "insecure-image",
  "rgba-background",
  "small-font-size",
  "url-shortener",
]);

/** Each Problem's words: what's wrong, why it matters, and its fix button. */
const WORDS: Partial<
  Readonly<
    Record<ProblemCode, { title: StringId; why: StringId; fix?: StringId }>
  >
> = {
  "brand-color": {
    fix: "check.showInEdit",
    title: "problem.brandColor",
    why: "problem.brandColorWhy",
  },
  "brand-font": {
    fix: "check.showInEdit",
    title: "problem.brandFont",
    why: "problem.brandFontWhy",
  },
  "brand-link-domain": {
    fix: "problem.brandLinkDomainFix",
    title: "problem.brandLinkDomain",
    why: "problem.brandLinkDomainWhy",
  },
  "brand-word": {
    fix: "check.showInEdit",
    title: "problem.brandWord",
    why: "problem.brandWordWhy",
  },
  "broken-link": {
    fix: "problem.brokenLinkFix",
    title: "problem.brokenLink",
    why: "problem.brokenLinkWhy",
  },
  "button-without-link": {
    fix: "problem.buttonLinkFix",
    title: "problem.buttonLink",
    why: "problem.buttonLinkWhy",
  },
  "custom-block": {
    title: "problem.customBlock",
    why: "problem.customBlockWhy",
  },
  "empty-plain-text": {
    fix: "problem.emptyPlainTextFix",
    title: "problem.emptyPlainText",
    why: "problem.emptyPlainTextWhy",
  },
  "empty-preheader": {
    fix: "problem.preheaderFix",
    title: "problem.preheader",
    why: "problem.preheaderWhy",
  },
  "html-too-large": { title: "problem.size", why: "problem.sizeWhy" },
  "image-without-alt": {
    fix: "problem.imageAltFix",
    title: "problem.imageAlt",
    why: "problem.imageAltWhy",
  },
  "image-without-src": {
    fix: "problem.imageSrcFix",
    title: "problem.imageSrc",
    why: "problem.imageSrcWhy",
  },
  "low-button-contrast": {
    fix: "problem.contrastFix",
    title: "problem.buttonContrast",
    why: "problem.contrastWhy",
  },
  "low-link-contrast": {
    fix: "problem.contrastFix",
    title: "problem.linkContrast",
    why: "problem.contrastWhy",
  },
  "low-text-contrast": {
    fix: "problem.contrastFix",
    title: "problem.textContrast",
    why: "problem.contrastWhy",
  },
  "malformed-merge-tag": {
    fix: "problem.mergeTagFix",
    title: "problem.malformedMergeTag",
    why: "problem.malformedMergeTagWhy",
  },
  "missing-merge-tag-fallback": {
    fix: "check.showInEdit",
    title: "problem.missingFallback",
    why: "problem.missingFallbackWhy",
  },
  "missing-translation": {
    fix: "check.showInEdit",
    title: "problem.missingTranslation",
    why: "problem.missingTranslationWhy",
  },
  "no-language": {
    fix: "problem.languageFix",
    title: "problem.language",
    why: "problem.languageWhy",
  },
  "no-unsubscribe-link": {
    fix: "problem.unsubscribeFix",
    title: "problem.unsubscribe",
    why: "problem.unsubscribeWhy",
  },
  "placeholder-link": {
    fix: "problem.brokenLinkFix",
    title: "problem.placeholderLink",
    why: "problem.placeholderLinkWhy",
  },
  "rtl-direction-mismatch": {
    title: "problem.rtlMismatch",
    why: "problem.rtlMismatchWhy",
  },
  "style-too-large": {
    title: "problem.styleTooLarge",
    why: "problem.styleTooLargeWhy",
  },
  "unknown-merge-tag": {
    fix: "problem.mergeTagFix",
    title: "problem.mergeTag",
    why: "problem.mergeTagWhy",
  },
  "unsupported-dynamic-syntax": {
    fix: "check.showInEdit",
    title: "problem.unsupportedDynamic",
    why: "problem.unsupportedDynamicWhy",
  },
  "vague-link-text": {
    fix: "problem.linkTextFix",
    title: "problem.linkText",
    why: "problem.linkTextWhy",
  },
  "video-without-link": {
    fix: "problem.videoLinkFix",
    title: "problem.videoLink",
    why: "problem.videoLinkWhy",
  },
};

/** A Video's words for the Problems it shares with an Image, as its picture is a thumbnail. */
const VIDEO_WORDS: Partial<typeof WORDS> = {
  "image-without-alt": {
    fix: "problem.imageAltFix",
    title: "problem.videoAlt",
    why: "problem.videoAltWhy",
  },
  "image-without-src": {
    fix: "problem.videoThumbnailFix",
    title: "problem.videoThumbnail",
    why: "problem.videoThumbnailWhy",
  },
};

type MergeTags = HostAppProperties["mergeTags"];

/** The email as it's exported, and its Problems. */
interface Checked {
  html: string;
  /** The HTML's size in KB. */
  size: number;
  /** Its first words, as an inbox shows them without a preheader. */
  words: string;
  /** With each Merge Tag's sample, once it's been shown so. */
  sampled?: { html: string; words: string };
  /** The HTML laid out to read, once the HTML tab has shown it. */
  lines?: HtmlPart[][];
  /** Clean ESP template HTML (without persona evaluation) for HTML view & Copy HTML. */
  templateHtml: string;
  /** The template HTML's size in KB. */
  templateSize: number;
  /** The template HTML laid out to read, once the HTML tab has shown it. */
  templateLines?: HtmlPart[][];
  problems: readonly Problem[];
  /** Number of deduplicated external HTTP(S) links available for `checkLinks`. */
  checkableUrlCount: number;
  /** Optional host-configured `brand.maxHtmlKilobytes` cap in KB. */
  maxHtmlKilobytes?: number | undefined;
  /** Optional persona evaluation counters when a Test Persona is active. */
  personaEvaluation?: PersonaEvaluationSummary | undefined;
  /** Optional active persona name for the Check panel summary strip. */
  personaName?: string | undefined;
  /** Whether host `preheader` stood in because the document's own preheader was empty. */
  usedHostPreheader?: boolean | undefined;
  /** Which opt-in / configurable checks ran for this email. */
  ran: {
    brand: boolean;
    compatibility: boolean;
    mergeTags: boolean;
    unsubscribe: boolean;
  };
}

/** Async broken-link check state for a single Check run. */
type LinksRunState =
  | { state: "running"; controller: AbortController }
  | { state: "done"; checkedCount: number; broken: readonly Problem[] }
  | { state: "failed"; message?: string };

/** One run of the check, for the email as it was then. */
interface Run {
  /** The plain text, which needs no MJML, so it's there from the start. */
  text: string;
  /** Clean template plain text (without persona evaluation) for Copy text. */
  templateText: string;
  /** With each Merge Tag's sample, once it's been shown so. */
  sampledText?: string;
  /** Unset while it renders. */
  result?: Checked | { failure: string };
  /** Set once Check's failure was heard on screen, so leaving can forget it. */
  heardFailure?: boolean;
  /** Set once it's time to say the email is loading. */
  saysLoading?: boolean;
  /**
   * How the last test of this email sent through the Host app went. A failure
   * has the host's message, if it gave one.
   */
  test?: { state: "sent" } | { state: "failed"; message?: string };
  /** Opt-in async broken-link check status for this run. */
  links?: LinksRunState;
}

/**
 * Bytes in KB, as Gmail counts them, to one decimal that never crosses its
 * cut-off: an email over it shows more than 102, and one under it, less.
 */
export const kilobytes = gmailKilobytes;

const SEND_TEST_WHY_ID = "send-test-why";

const MERGE_TAGS = new RegExp(MERGE_TAG.source, "gu");

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/**
 * Each Merge Tag in `text` with its `sample`, as one reader would get it. A tag
 * with no sample stays as it's written.
 */
export const withSamples = (text: string, tags: MergeTags, inHtml = false) => {
  const samples = new Map(
    (tags ?? []).flatMap(({ name, sample }) =>
      sample === undefined ? [] : [[name, sample] as const]
    )
  );
  return text.replaceAll(MERGE_TAGS, (tag) => {
    // A tag cut by markup, as when its runs have different marks, isn't one
    // the sending service fills, so every reader gets it as it's written.
    if (inHtml && tag.includes("<")) {
      return tag;
    }
    const written = tag.slice(2, -2).trim();
    // The export writes a tag's name as any text, so `a&b` is `a&amp;b`.
    const name =
      inHtml && written.includes("&")
        ? (new DOMParser().parseFromString(written, "text/html").body
            .textContent ?? written)
        : written;
    const sample = samples.get(name);
    if (sample === undefined) {
      return tag;
    }
    return inHtml ? escapeHtml(sample) : sample;
  });
};

/** A style that hides an element, as the export writes it. */
const DISPLAY_NONE = /(?:^|;)\s*display\s*:\s*none\s*(?:;|$)/iu;

/** Elements that separate words visually in rendered email HTML. */
const BLOCK_ELEMENTS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "BR",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIELDSET",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "FORM",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TABLE",
  "TBODY",
  "TD",
  "TFOOT",
  "TH",
  "THEAD",
  "TR",
  "UL",
]);

/** Extracts visible text while inserting spaces across block boundaries and `<br>`. */
const collectText = (node: Node): string => {
  if (node.nodeType === 3) {
    return node.nodeValue ?? "";
  }
  if (node.nodeType !== 1) {
    return "";
  }
  const tag = (node as Element).tagName.toUpperCase();
  if (tag === "BR") {
    return " ";
  }
  let text = "";
  for (const child of node.childNodes) {
    text += collectText(child);
  }
  return BLOCK_ELEMENTS.has(tag) ? ` ${text} ` : text;
};

/** The first words a reader sees in the email, as an inbox shows them with no preheader. */
export const firstWords = (emailHtml: string, count: number) => {
  // Move `style` attributes and `<style>` elements out of CSP's reach before
  // parsing so strict `style-src` policies (notably WebKit) do not report
  // violations for exported HTML's inline styles.
  const { body } = new DOMParser().parseFromString(
    withoutStyles(emailHtml),
    "text/html"
  );
  // Rows and Blocks hidden from desktop are hidden inline, so no reader of the
  // inbox's desktop email sees their words.
  for (const element of body.querySelectorAll(`[${STYLE}]`)) {
    if (DISPLAY_NONE.test(element.getAttribute(STYLE) ?? "")) {
      element.remove();
    }
  }
  const raw = body.childNodes?.length
    ? collectText(body)
    : (body.textContent ?? "");
  const words = raw
    .replaceAll(/[\u034F\u200B-\u200D\u2060\uFEFF]/gu, "")
    .split(/\s+/u)
    .filter(Boolean);
  return words.slice(0, count).join(" ");
};

interface CheckHost {
  /** Active translation locale code, if editing a translation. */
  activeLocale?: () => string | undefined;
  /** Optional Host Brand Check guardrails. */
  brand?: () => HostAppProperties["brand"];
  /** Optional Host async broken-link checker callback. */
  checkLinks?: () => HostAppProperties["checkLinks"];
  /** Optional Host custom check rules. */
  checkRules?: () => HostAppProperties["checkRules"];
  /** Optional Can I email compatibility setting (defaults to `true` in Check Mode). */
  compatibility?: () => HostAppProperties["compatibility"];
  /** Host Custom Block definitions (merged with built-ins). */
  customBlocks?: () => readonly CustomBlockDefinition[] | undefined;
  /** The email as it is now. */
  email: () => EmailDocument | undefined;
  exportHtml: (options?: {
    locale?: string | undefined;
    mergeTagSyntax?: MergeTagSyntax | undefined;
    persona?: TestPersona | undefined;
  }) => Promise<string>;
  exportText: (options?: {
    locale?: string | undefined;
    mergeTagSyntax?: MergeTagSyntax | undefined;
    persona?: TestPersona | undefined;
  }) => string;
  mergeTags: () => MergeTags;
  mergeTagSyntax?: () => MergeTagSyntax | undefined;
  personas?: () => readonly TestPersona[] | undefined;
  /** Host-owned fallback preheader used when the document's resolved preheader is empty. */
  preheader?: () => string | undefined;
  requireMergeTagFallbacks?: () => HostAppProperties["requireMergeTagFallbacks"];
  sendTest: () => HostAppProperties["sendTest"];
  subject: () => string | undefined;
  /** Whether Check is shown, so a result that arrives after is still heard. */
  isShown: () => boolean;
  requestUpdate: () => void;
  say: (words: string) => void;
  text: Text;
}

const hasSamples = (tags: MergeTags) =>
  tags?.some(({ sample }) => sample !== undefined) ?? false;

const blockingProblemsOf = (
  result: Checked,
  links: LinksRunState | undefined
): readonly Problem[] => {
  const base = result.problems.filter(
    (problem) => problem.severity !== "advisory"
  );
  return links?.state === "done" && links.broken.length > 0
    ? [...links.broken, ...base]
    : base;
};

const advisoryProblemsOf = (result: Checked): readonly Problem[] =>
  result.problems.filter((problem) => problem.severity === "advisory");

/** What a check found, as a sentence, said as it arrives and over the panel. */
const summaryOf = (
  checked: Checked,
  links: LinksRunState | undefined,
  text: Text
) => {
  const blocking = blockingProblemsOf(checked, links);
  if (blocking.length === 0) {
    const passedCount =
      checksRun(checked.ran).filter(({ codes }) =>
        codes.every(
          (code) => !checked.problems.some((problem) => problem.code === code)
        )
      ).length + (links?.state === "done" && links.broken.length === 0 ? 1 : 0);
    return text("check.allPassed", { count: passedCount });
  }
  return blocking.length === 1
    ? text("check.toFixOne", { count: blocking.length })
    : text("check.toFixMany", { count: blocking.length });
};

const checksRun = (ran: Checked["ran"]) =>
  CHECKS.filter(({ needs }) => needs === undefined || ran[needs]);

const DARK_SIM_MODES = [
  { label: "check.darkSimLight", mode: "light" },
  { label: "check.darkSimDarken", mode: "darken" },
  { label: "check.darkSimInvert", mode: "invert" },
] as const satisfies readonly { label: StringId; mode: DarkSimMode }[];

const CHECK_LINKS_WHY_ID = "check-links-why";

const hasBrandConfig = (brand: HostAppProperties["brand"]): boolean =>
  brand !== undefined &&
  Boolean(
    brand.colors?.length ||
    brand.fonts?.length ||
    brand.disallowedWords?.length ||
    brand.allowedLinkDomains?.length ||
    brand.maxHtmlKilobytes !== undefined
  );

const linksAnnouncement = (
  brokenCount: number,
  checkedCount: number,
  text: Text
): string => {
  if (brokenCount === 0) {
    return checkedCount === 1
      ? text("check.linksCheckedAllOkOne")
      : text("check.linksCheckedAllOk", { count: checkedCount });
  }
  return brokenCount === 1
    ? text("check.linksCheckedBrokenOne")
    : text("check.linksCheckedBrokenMany", { count: brokenCount });
};

const resolvedPreheaderOf = (
  document: EmailDocument,
  locale: string | undefined
): string | undefined => {
  if (!isHtmlDocument(document) && locale && document.translations) {
    const variant = Object.hasOwn(document.translations, locale)
      ? document.translations[locale]
      : undefined;
    if (variant?.preheader !== undefined) {
      return variant.preheader;
    }
  }
  return document.settings.preheader;
};

const withFallbackPreheader = (
  document: EmailDocument,
  fallbackPreheader: string,
  locale: string | undefined
): EmailDocument => {
  if (isHtmlDocument(document)) {
    return {
      ...document,
      settings: { ...document.settings, preheader: fallbackPreheader },
    };
  }
  if (locale && document.translations) {
    const variant = Object.hasOwn(document.translations, locale)
      ? document.translations[locale]
      : undefined;
    if (variant) {
      return {
        ...document,
        translations: {
          ...document.translations,
          [locale]: { ...variant, preheader: fallbackPreheader },
        },
      };
    }
  }
  return {
    ...document,
    settings: { ...document.settings, preheader: fallbackPreheader },
  };
};

const resolveCheckDocument = (
  document: EmailDocument,
  locale: string | undefined,
  rawHostPreheader: string | undefined
): { docForCheck: EmailDocument; usedHostPreheader: boolean } => {
  const fallbackPreheader = rawHostPreheader?.trim()
    ? rawHostPreheader
    : undefined;
  const docPreheader = resolvedPreheaderOf(document, locale);
  const usedHostPreheader =
    !docPreheader?.trim() && fallbackPreheader !== undefined;
  return {
    docForCheck: usedHostPreheader
      ? withFallbackPreheader(document, fallbackPreheader, locale)
      : document,
    usedHostPreheader,
  };
};

const translatableBlockField = (block: Block): string => {
  switch (block.type) {
    case "button":
    case "video": {
      return "label";
    }
    case "image": {
      return "alt";
    }
    case "table": {
      return "rows";
    }
    default: {
      return "content";
    }
  }
};

const findBlockLocation = (
  document: BlocksDocument,
  blockId: string
): { block: Block; columnId: string; rowId: string } | undefined => {
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (block.id === blockId) {
          return { block, columnId: column.id, rowId: row.id };
        }
      }
    }
  }
  return undefined;
};

const collectMissingTranslationProblems = (
  document: BlocksDocument
): Problem[] => {
  if (!document.translations) {
    return [];
  }
  const problems: Problem[] = [];
  for (const code of Object.keys(document.translations)) {
    if (!Object.hasOwn(document.translations, code)) {
      continue;
    }
    const progress = countTranslationProgress(document, code);
    const missingCount =
      progress.missingBlockIds.length + (progress.missingPreheader ? 1 : 0);
    if (missingCount > 0) {
      const [firstBlockId] = progress.missingBlockIds;
      const located =
        !progress.missingPreheader && firstBlockId !== undefined
          ? findBlockLocation(document, firstBlockId)
          : undefined;
      let field = "content";
      if (progress.missingPreheader) {
        field = "preheader";
      } else if (located) {
        field = translatableBlockField(located.block);
      }
      problems.push({
        ...(located === undefined
          ? {}
          : {
              blockId: located.block.id,
              columnId: located.columnId,
              rowId: located.rowId,
            }),
        code: "missing-translation",
        field,
        message: `Translation "${code}" is missing ${missingCount} ${missingCount === 1 ? "field" : "fields"} (${progress.translated}/${progress.total} translated).`,
      });
    }
  }
  return problems;
};

const replaceMissingTranslationProblems = (
  problems: readonly Problem[],
  document: BlocksDocument
): Problem[] => {
  const firstIndex = problems.findIndex(
    (problem) => problem.code === "missing-translation"
  );
  if (firstIndex === -1) {
    return [...problems];
  }
  const next = problems.filter(
    (problem) => problem.code !== "missing-translation"
  );
  next.splice(firstIndex, 0, ...collectMissingTranslationProblems(document));
  return next;
};

const buildCheckedResult = (
  document: EmailDocument,
  exported: string,
  problems: readonly Problem[],
  meta: {
    brandConfig: HostAppProperties["brand"];
    compatConfig: NonNullable<HostAppProperties["compatibility"]>;
    locale: string | undefined;
    persona: TestPersona | undefined;
    personaEval: PersonaEvaluationSummary | undefined;
    tags: MergeTags;
    templateHtml: string;
    usedHostPreheader?: boolean;
  }
): Checked => ({
  checkableUrlCount: checkableLinkUrls(document, {
    locale: meta.locale,
    persona: meta.persona,
  }).length,
  html: exported,
  ...(meta.brandConfig?.maxHtmlKilobytes === undefined
    ? {}
    : { maxHtmlKilobytes: meta.brandConfig.maxHtmlKilobytes }),
  ...(meta.personaEval === undefined
    ? {}
    : {
        personaEvaluation: meta.personaEval,
        personaName: meta.persona?.name,
      }),
  ...(meta.usedHostPreheader ? { usedHostPreheader: true } : {}),
  problems,
  ran: {
    brand: hasBrandConfig(meta.brandConfig),
    compatibility: meta.compatConfig !== false,
    mergeTags: meta.tags !== undefined && meta.tags !== null,
    unsubscribe: meta.tags?.some((tag) => tag.unsubscribe) ?? false,
  },
  size: kilobytes(new TextEncoder().encode(exported).length),
  templateHtml: meta.templateHtml,
  templateSize: kilobytes(new TextEncoder().encode(meta.templateHtml).length),
  words: firstWords(exported, 16),
});

/**
 * Check's state: the run for the email as it is now, if any, which a change to
 * the email forgets, and whether sample values are shown, which stays.
 */
export const createCheck = ({
  activeLocale,
  brand: hostBrand,
  checkLinks: hostCheckLinks,
  checkRules: hostCheckRules,
  compatibility: hostCompatibility,
  customBlocks,
  email,
  exportHtml,
  exportText,
  isShown,
  mergeTags,
  mergeTagSyntax: hostSyntax,
  personas: hostPersonas,
  preheader: hostPreheader,
  requestUpdate,
  requireMergeTagFallbacks: hostRequireFallbacks,
  say,
  sendTest: hostSendTest,
  subject,
  text,
}: CheckHost) => {
  let current: Run | undefined;
  /** Retained previous checked result while re-checking inside Check so the panel doesn't collapse. */
  let previous: Checked | undefined;
  /** Whether a finished check result was already announced on this visit. */
  let announcedThisVisit = false;
  let showSamples = true;
  let view: CheckViewName = "inbox";
  let darkSim: DarkSimMode = "light";
  let selectedPersonaId: string | undefined;
  let selectedSyntax: BuiltinMergeTagSyntax | undefined;
  let clientNotesOpen = true;
  let lastAppliedFix: { banner: string } | undefined;
  let pendingFixAnnouncement: string | undefined;
  /** Which preview shows when desktop and phone don't fit side by side. */
  let previewDevice: "desktop" | "phone" = "desktop";
  /**
   * On a phone, whether the Problems are shown under their head, as over
   * the inbox, or only the head, as over the text and HTML. Frames p04, p11.
   */
  let problemsShown = true;
  /** The view whose copy button says it copied, for a moment. */
  let copied: CheckViewName | undefined;
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  let loadingTimer: ReturnType<typeof setTimeout> | undefined;
  /** The code view whose last Copy attempt was refused by the browser. */
  let copyFailed: CheckViewName | undefined;
  /** Whether a test is sending, of this email or one before a change. */
  let sending = false;

  const abortLinks = (run: Run | undefined) => {
    if (run?.links?.state === "running") {
      run.links.controller.abort();
      run.links = undefined;
    }
  };

  const clearCopied = () => {
    clearTimeout(copiedTimer);
    copiedTimer = undefined;
    copied = undefined;
  };

  const clearLoadingTimer = () => {
    clearTimeout(loadingTimer);
    loadingTimer = undefined;
  };

  const scheduleLoading = (run: Run) => {
    clearLoadingTimer();
    loadingTimer = setTimeout(() => {
      loadingTimer = undefined;
      if (current === run && !run.result) {
        run.saysLoading = true;
        requestUpdate();
      }
    }, LOADING_SAID_AFTER_MS);
  };

  const announceRun = (run: Run) => {
    if (!isShown() || !run.result) {
      return;
    }
    announcedThisVisit = true;
    const fixAnnouncement = pendingFixAnnouncement;
    pendingFixAnnouncement = undefined;
    if ("html" in run.result) {
      const summary = summaryOf(run.result, run.links, text);
      say(fixAnnouncement ? `${fixAnnouncement} ${summary}` : summary);
    } else {
      run.heardFailure = true;
      say(text("check.cantCheck"));
    }
  };

  const retainedResult = (clearPrevious?: boolean): Checked | undefined => {
    if (clearPrevious || !isShown()) {
      return undefined;
    }
    return current?.result && "html" in current.result
      ? current.result
      : previous;
  };

  const resolveDynamicCheckContext = (document: EmailDocument) => {
    const locale = activeLocale?.();
    const availablePersonas = hostPersonas?.();
    const persona = selectedPersonaId
      ? availablePersonas?.find((p) => p.id === selectedPersonaId)
      : undefined;
    if (selectedPersonaId !== undefined && persona === undefined) {
      selectedPersonaId = undefined;
    }
    const effectiveSyntax: MergeTagSyntax | undefined =
      selectedSyntax ?? hostSyntax?.() ?? document.settings.mergeTagSyntax;
    const templateOpts = {
      ...(locale === undefined ? {} : { locale }),
      ...(effectiveSyntax === undefined
        ? {}
        : { mergeTagSyntax: effectiveSyntax }),
    };
    const renderOpts = {
      ...templateOpts,
      ...(persona === undefined ? {} : { persona }),
    };
    const personaEval =
      persona && !isHtmlDocument(document)
        ? prepareDynamicDocument(document, { locale, persona }).evaluation
        : undefined;
    return { persona, personaEval, renderOpts, templateOpts };
  };

  const runChecks = async (
    document: EmailDocument,
    exported: string,
    renderOpts: {
      locale?: string | undefined;
      mergeTagSyntax?: MergeTagSyntax | undefined;
      persona?: TestPersona | undefined;
    },
    meta: {
      brandConfig: HostAppProperties["brand"];
      compatConfig: NonNullable<HostAppProperties["compatibility"]>;
      rulesConfig: HostAppProperties["checkRules"];
      tags: MergeTags;
    }
  ) => {
    const currentSubject = subject();
    const { docForCheck, usedHostPreheader } = resolveCheckDocument(
      document,
      renderOpts.locale,
      hostPreheader?.()
    );
    const rawProblems = await checkEmail(docForCheck, {
      ...renderOpts,
      ...(meta.brandConfig === undefined ? {} : { brand: meta.brandConfig }),
      compatibility: meta.compatConfig,
      customBlocks: customBlocks?.(),
      html: exported,
      mergeTags: meta.tags,
      ...(hostRequireFallbacks?.() ? { requireMergeTagFallbacks: true } : {}),
      ...(meta.rulesConfig === undefined ? {} : { rules: meta.rulesConfig }),
      ...(currentSubject === undefined ? {} : { subject: currentSubject }),
    });
    const problems =
      usedHostPreheader &&
      !isHtmlDocument(document) &&
      renderOpts.locale === undefined &&
      document.translations &&
      Object.keys(document.translations).length > 0
        ? replaceMissingTranslationProblems(rawProblems, document)
        : rawProblems;
    return { problems, usedHostPreheader };
  };

  const start = async (document: EmailDocument) => {
    const run: Run = { templateText: "", text: "" };
    current = run;
    scheduleLoading(run);
    const tags = mergeTags();
    const brandConfig = hostBrand?.();
    const compatConfig = hostCompatibility?.() ?? true;
    const rulesConfig = hostCheckRules?.();
    const { persona, personaEval, renderOpts, templateOpts } =
      resolveDynamicCheckContext(document);
    try {
      run.templateText = exportText(templateOpts);
      run.text = persona ? exportText(renderOpts) : run.templateText;
      const exported = await exportHtml(renderOpts);
      if (current !== run) {
        return;
      }
      const templateHtml = persona ? await exportHtml(templateOpts) : exported;
      if (current !== run) {
        return;
      }
      const { problems, usedHostPreheader } = await runChecks(
        document,
        exported,
        renderOpts,
        { brandConfig, compatConfig, rulesConfig, tags }
      );
      if (current !== run) {
        return;
      }
      run.result = buildCheckedResult(document, exported, problems, {
        brandConfig,
        compatConfig,
        locale: renderOpts.locale,
        persona,
        personaEval,
        tags,
        templateHtml,
        usedHostPreheader,
      });
      previous = run.result;
    } catch (error) {
      console.error("<mailquilt-editor> couldn't check the email", error);
      previous = undefined;
      run.result = {
        failure: error instanceof Error ? error.message : String(error),
      };
    } finally {
      if (current === run) {
        clearLoadingTimer();
      }
    }
    // The email changed while it rendered, so this run is for an older one.
    if (current !== run) {
      return;
    }
    announceRun(run);
    requestUpdate();
  };

  return {
    /** The number of blocking Problems the email has, once it's checked as it is now. */
    get count() {
      const result = current?.result;
      return result && "problems" in result
        ? blockingProblemsOf(result, current?.links).length
        : undefined;
    },

    /** Checks the email as it is now, unless it has been checked already. */
    ensure: () => {
      const document = email();
      if (!document) {
        return;
      }
      if (!current) {
        announcedThisVisit = false;
        void start(document);
        return;
      }
      const { result } = current;
      if (!result) {
        if (!current.saysLoading && loadingTimer === undefined) {
          scheduleLoading(current);
        }
        return;
      }
      if ("html" in result) {
        if (!announcedThisVisit) {
          announcedThisVisit = true;
          say(summaryOf(result, current.links, text));
        }
        return;
      }
      if (!current.heardFailure) {
        current = undefined;
        announcedThisVisit = false;
        void start(document);
      }
    },

    /** Clears pending timers and drops any in-flight check on disconnect. */
    destroy: () => {
      abortLinks(current);
      clearLoadingTimer();
      clearCopied();
      current = undefined;
      previous = undefined;
      copyFailed = undefined;
      lastAppliedFix = undefined;
      pendingFixAnnouncement = undefined;
      announcedThisVisit = false;
    },

    /** The email, or what it's checked with, changed. */
    forget: (options?: { clearPrevious?: boolean }) => {
      abortLinks(current);
      clearLoadingTimer();
      const retained = retainedResult(options?.clearPrevious);
      const hadFix =
        lastAppliedFix !== undefined || pendingFixAnnouncement !== undefined;
      lastAppliedFix = undefined;
      pendingFixAnnouncement = undefined;
      if (
        current === undefined &&
        previous === retained &&
        copyFailed === undefined &&
        copied === undefined &&
        !hadFix
      ) {
        return;
      }
      clearCopied();
      current = undefined;
      previous = retained;
      copyFailed = undefined;
      announcedThisVisit = false;
      requestUpdate();
    },

    /** Leaving Check: a heard failure is tried again on the next visit. */
    leave: () => {
      abortLinks(current);
      clearLoadingTimer();
      clearCopied();
      copyFailed = undefined;
      lastAppliedFix = undefined;
      pendingFixAnnouncement = undefined;
      previous = undefined;
      announcedThisVisit = false;
      if (
        current?.result &&
        "failure" in current.result &&
        current.heardFailure
      ) {
        current = undefined;
      }
    },

    get run() {
      return current;
    },

    get previousResult() {
      return previous;
    },

    get showSamples() {
      return showSamples;
    },

    get view() {
      return view;
    },

    get darkSim() {
      return darkSim;
    },

    get personaId() {
      if (selectedPersonaId === undefined) {
        return;
      }
      const list = hostPersonas?.();
      if (
        hostPersonas &&
        (!list || !list.some((p) => p.id === selectedPersonaId))
      ) {
        selectedPersonaId = undefined;
      }
      return selectedPersonaId;
    },

    selectPersona: (next: string | undefined) => {
      if (next !== selectedPersonaId) {
        abortLinks(current);
        clearLoadingTimer();
        selectedPersonaId = next;
        current = undefined;
        requestUpdate();
      }
    },

    get syntax() {
      return selectedSyntax;
    },

    selectSyntax: (next: BuiltinMergeTagSyntax | undefined) => {
      if (next !== selectedSyntax) {
        abortLinks(current);
        clearLoadingTimer();
        selectedSyntax = next;
        current = undefined;
        requestUpdate();
      }
    },

    selectDarkSim: (next: DarkSimMode) => {
      if (next !== darkSim) {
        darkSim = next;
        requestUpdate();
      }
    },

    get clientNotesOpen() {
      return clientNotesOpen;
    },

    toggleClientNotes: () => {
      clientNotesOpen = !clientNotesOpen;
      requestUpdate();
    },

    get lastAppliedFix() {
      return lastAppliedFix;
    },

    setAppliedFix: (
      applied: { announcement: string; banner: string } | undefined
    ) => {
      lastAppliedFix = applied ? { banner: applied.banner } : undefined;
      pendingFixAnnouncement = applied?.announcement;
      requestUpdate();
    },

    get previewDevice() {
      return previewDevice;
    },

    selectPreviewDevice: (next: "desktop" | "phone") => {
      if (next !== previewDevice) {
        previewDevice = next;
        requestUpdate();
      }
    },

    get problemsShown() {
      return problemsShown;
    },

    toggleProblems: () => {
      problemsShown = !problemsShown;
      requestUpdate();
    },

    get sending() {
      return sending;
    },

    get copied() {
      return copied;
    },

    get copyFailed() {
      return copyFailed;
    },

    dismissCopyFailed: () => {
      if (copyFailed === undefined) {
        return;
      }
      copyFailed = undefined;
      requestUpdate();
    },

    selectView: (next: CheckViewName) => {
      if (next !== view) {
        view = next;
        problemsShown = next === "inbox";
        clearCopied();
        copyFailed = undefined;
        requestUpdate();
      }
    },

    /** Copies what the view shows, and says so on its button and aloud. */
    copy: (shown: CheckViewName, value: string) => {
      if (!copyToClipboard(value)) {
        clearTimeout(copiedTimer);
        copied = undefined;
        copyFailed = shown;
        say(text("check.cantCopy"));
        requestUpdate();
        return;
      }
      copyFailed = undefined;
      copied = shown;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        copied = undefined;
        requestUpdate();
      }, COPIED_SHOWN_MS);
      say(text(shown === "html" ? "check.copiedHtml" : "check.copiedText"));
      requestUpdate();
    },

    /**
     * Runs the Host app's opt-in `checkLinks` callback on demand for the
     * current email, with `AbortController` cancellation support.
     */
    runCheckLinks: async () => {
      const checker = hostCheckLinks?.();
      const document = email();
      const run = current;
      const result = run?.result;
      if (
        !checker ||
        !document ||
        !result ||
        !("html" in result) ||
        result.checkableUrlCount === 0 ||
        run.links?.state === "running"
      ) {
        return;
      }
      const controller = new AbortController();
      run.links = { controller, state: "running" };
      requestUpdate();
      try {
        const { renderOpts } = resolveDynamicCheckContext(document);
        const found = await checkEmail(document, {
          ...renderOpts,
          checkLinks: checker,
          customBlocks: customBlocks?.(),
          html: result.html,
          signal: controller.signal,
        });
        if (current !== run || controller.signal.aborted) {
          return;
        }
        const broken = found.filter(
          (problem) => problem.code === "broken-link"
        );
        run.links = {
          broken,
          checkedCount: result.checkableUrlCount,
          state: "done",
        };
        say(linksAnnouncement(broken.length, result.checkableUrlCount, text));
      } catch (error) {
        if (current !== run || controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof Error && error.message ? error.message : undefined;
        run.links =
          message === undefined
            ? { state: "failed" }
            : { message, state: "failed" };
        say(message ?? text("check.linksFailed"));
      }
      requestUpdate();
    },

    cancelCheckLinks: () => {
      if (current?.links?.state === "running") {
        abortLinks(current);
        say(text("check.linksCancelled"));
        requestUpdate();
      }
    },

    /**
     * Sends a test of the email as it's checked through the Host app, once at
     * a time, and says how it went. A change to the email meanwhile gives a
     * new run, which doesn't show it, but it's still said.
     */
    sendTest: async () => {
      const send = hostSendTest();
      const run = current;
      const result = run?.result;
      if (!send || !result || !("html" in result) || sending) {
        return;
      }
      sending = true;
      run.test = undefined;
      requestUpdate();
      try {
        await send({ html: result.html, subject: subject(), text: run.text });
        run.test = { state: "sent" };
      } catch (error) {
        // A JavaScript Host app can reject with anything.
        run.test =
          error instanceof Error && error.message
            ? { message: error.message, state: "failed" }
            : { state: "failed" };
      }
      sending = false;
      say(
        "message" in run.test && run.test.message
          ? run.test.message
          : text(
              run.test.state === "sent" ? "check.testSent" : "check.testFailed"
            )
      );
      requestUpdate();
    },

    toggleSamples: (on: boolean) => {
      showSamples = on;
      requestUpdate();
    },
  };
};

export type Check = ReturnType<typeof createCheck>;

/**
 * Puts `value` on the clipboard as text, through the browser's own copy, as
 * More's Copy does: the one way a page fires it with its own data in every
 * browser without asking for a permission, and outside HTTPS too. The editor's
 * own copy has nothing to do on a Check button, so it leaves the event alone.
 * Whether it copied is whether the event came with somewhere to put it, as
 * WebKit's `execCommand` returns false once the event is prevented.
 */
const copyToClipboard = (value: string) => {
  let copied = false;
  const onCopy = (event: ClipboardEvent) => {
    if (event.clipboardData) {
      event.clipboardData.setData("text/plain", value);
      event.preventDefault();
      copied = true;
    }
  };
  window.addEventListener("copy", onCopy, { capture: true });
  try {
    // oxlint-disable-next-line typescript/no-deprecated -- As More's Copy, the one way without a permission.
    document.execCommand("copy");
  } finally {
    window.removeEventListener("copy", onCopy, { capture: true });
  }
  return copied;
};

/**
 * A key pressed in the email is pressed in the inbox, as the key map has it, so
 * Alt+← doesn't go back a page. The email's own document would also let the
 * browser open a dropped file. The editor never hears what happens in it.
 */
const claimKey = (event: KeyboardEvent) => {
  const binding = keyFor("inbox", event);
  if (binding) {
    claim(event, binding);
  }
};

const preventInboxLinkClick = (event: Event) => {
  const { target } = event;
  // Compare structurally so targets from the inbox preview iframe's realm match.
  const element =
    target && typeof target === "object" && "closest" in target
      ? (target as Element)
      : (target as Node | null)?.parentElement;
  if (
    element &&
    typeof element.closest === "function" &&
    element.closest("a, area")
  ) {
    event.preventDefault();
  }
};

const guardEmail = (event: Event) => {
  const email = (event.currentTarget as HTMLIFrameElement).contentDocument;
  if (!email) {
    return;
  }
  email.addEventListener("dragover", refuseFiles);
  email.addEventListener("drop", refuseFiles);
  email.addEventListener("keydown", claimKey);
  email.addEventListener("click", preventInboxLinkClick);
  email.addEventListener("auxclick", preventInboxLinkClick);
  // WebKit suppresses JS event listeners inside sandboxed iframes without
  // allow-scripts. Keep `href` intact (for role="link" / inspection), and set
  // `target="_blank"` so the sandbox (without allow-popups) blocks navigation
  // natively in every engine.
  for (const link of email.querySelectorAll("a[href], area[href]")) {
    link.setAttribute("target", "_blank");
  }
};

/**
 * The `sandbox` gives the email no scripts, forms, popups or top-level
 * navigation. Its origin is the host page's, only so the editor can refuse a
 * file dropped on it, and keep Alt+← from going back a page. Never add
 * `allow-scripts` with it: together they let the email remove its own sandbox.
 */
const renderEmailFrame = (emailHtml: string, title: string) => html`
  <iframe
    class="inbox-email"
    data-place=${place("inbox")}
    sandbox="allow-same-origin"
    srcdoc=${emailHtml}
    tabindex="-1"
    title=${title}
    @load=${guardEmail}
  ></iframe>
`;

/**
 * The email, or what's in its place until it's there. A failure is said once,
 * by the status region as the check ends, so it's no alert.
 */
const renderInboxEmail = (
  run: Run | undefined,
  shown: string | undefined,
  { title }: { title: string },
  text: Text
) => {
  const result = run?.result;
  if (result && "failure" in result) {
    return html`<p class="inbox-waiting failed">
      ${text("check.failed", { reason: result.failure })}
    </p>`;
  }
  if (shown !== undefined) {
    return renderEmailFrame(shown, title);
  }
  return html`<p class="inbox-waiting">
    ${run?.saysLoading ? text("check.loading") : ""}
  </p>`;
};

interface CheckEvents {
  onApplyFix?: (
    problem: Problem,
    feedback: { announcement: string; banner: string }
  ) => void;
  onDismissCopyFailed: (fromKeyboard: boolean) => void;
  onFix: (problem: Problem, note: FixNote) => void;
  onPlainTextBlur?: () => void;
  onPlainTextChange?: (next: string | null) => void;
  onSamples: (on: boolean) => void;
  onUndoFix?: () => void;
}

interface CheckView {
  /** Optional AI controller for 1-click Check Auto-Fix. Unset renders zero AI UI. */
  ai?: AiController | undefined;
  /** Whether Edit mode is enabled, so Fix buttons can jump to a field there. */
  canEdit?: boolean;
  /** Whether Custom Plain Text editing is allowed (true even in Full HTML Mode when not read-only). */
  canEditPlainText?: boolean;
  /** Specific Email Inspector fields hidden by the host (`hideEmailFields`). */
  hideEmailFields?: readonly EmailField[] | undefined;
  /** Whether Email style settings are hidden by the host (`hideEmailStyle`). */
  hideEmailStyle?: boolean;
  /** Whether the Host app supplied `checkLinks`, so there's a "Check links" button. */
  checksLinks?: boolean;
  check: Check;
  email: EmailDocument;
  events: CheckEvents;
  mergeTags: MergeTags;
  mergeTagSyntax?: MergeTagSyntax | undefined;
  personas?: readonly TestPersona[] | undefined;
  /** Host-owned fallback preheader displayed when the document's preheader is empty. */
  preheader?: string | undefined;
  sender: string | undefined;
  /** Whether the Host app sends tests, so there's a button to. */
  sendsTests: boolean;
  subject: string | undefined;
  text: Text;
  /** How much smaller the inbox is drawn, where the Workspace is too narrow. */
  zoom: number;
  /** How much smaller the single-Phone preview is drawn when narrower than PHONE_FRAME_PX. */
  phoneZoom: number;
  /** Whether both Desktop and Phone previews fit side by side without vertical stacking. */
  sideBySide: boolean;
  /**
   * On a phone, the inbox alone, at the phone's width, with the Problems in
   * a panel at the bottom, as frame p04 draws it.
   */
  phone: boolean;
}

/**
 * The inbox's line for the email: the sender, then the subject and preheader,
 * or the preheader alone, as the Host app gives them. Without a preheader, an
 * inbox shows the email's first words.
 */
const renderInboxHeader = (
  {
    email,
    mergeTags,
    preheader: hostPreheader,
    sender,
    subject,
    text,
  }: CheckView,
  shownWords: string | undefined,
  samples: boolean
) => {
  const sample = (value: string) =>
    samples ? withSamples(value, mergeTags) : value;
  let effectivePreheader: string | undefined;
  if (email.settings.preheader?.trim()) {
    effectivePreheader = email.settings.preheader;
  } else if (hostPreheader?.trim()) {
    effectivePreheader = hostPreheader;
  }
  const preheader = effectivePreheader
    ? sample(effectivePreheader)
    : shownWords;
  const time = new Intl.DateTimeFormat(text("language"), {
    timeStyle: "short",
  }).format(new Date());
  const from = sender?.trim();
  const shownFrom = from ? sample(from) : undefined;
  const avatar = shownFrom
    ? [...shownFrom.trim()][0]?.toUpperCase()
    : undefined;
  return html`
    <div class=${from ? "inbox-header" : "inbox-header plain"}>
      ${
        from
          ? html`<span aria-hidden="true" class="inbox-avatar">
              ${avatar}
            </span>`
          : nothing
      }
      <div class="inbox-lines">
        ${from ? html`<p class="inbox-sender"><bdi dir="auto">${shownFrom}</bdi></p>` : nothing}
        <p class="inbox-snippet">
          <bdi dir="auto"
            >${
              subject?.trim()
                ? html`<span class="inbox-subject">${sample(subject)}</span>
                    ${preheader ? " — " : ""}`
                : nothing
            }${preheader}</bdi
          >
        </p>
      </div>
      <span class="inbox-time">${time}</span>
    </div>
  `;
};

const fieldDetailFor = (problem: Problem, text: Text): string | undefined => {
  const { field } = problem;
  if (!field) {
    return undefined;
  }
  if (problem.blockId === undefined && problem.rowId === undefined) {
    const id = EMAIL_FIELD_LABELS[field];
    return id ? text(id) : undefined;
  }
  if (problem.code === "brand-color") {
    const id = ITEM_FIELD_LABELS[field];
    return id ? text(id) : undefined;
  }
  return undefined;
};

/** Where a Problem is, as its words say it. */
const whereOf = (problem: Problem, email: EmailDocument, text: Text) => {
  const withDetail = (where: string) => {
    const detail = fieldDetailFor(problem, text);
    return detail ? text("check.whereDetail", { detail, where }) : where;
  };
  if (isHtmlDocument(email)) {
    return { values: {}, words: withDetail(text("check.inEmail")) };
  }
  if (problem.blockId !== undefined) {
    const position = locate(email, problem.blockId);
    if (position) {
      const values = {
        column: position.columnIndex + 1,
        row: position.rowIndex + 1,
      };
      return {
        values,
        words: withDetail(
          position.row.columns.length > 1
            ? text("check.inColumn", values)
            : text("check.inRow", values)
        ),
      };
    }
  }
  if (problem.rowId !== undefined) {
    // Expanded loop rows in Persona previews have synthetic IDs `${row.id}__item_${index}`.
    const baseRowId = problem.rowId.replace(/__item_\d+$/u, "");
    const rowIndex = email.rows.findIndex(
      (row) => row.id === problem.rowId || row.id === baseRowId
    );
    const row = rowIndex === -1 ? undefined : email.rows[rowIndex];
    if (row !== undefined) {
      const columnIndex =
        problem.columnId === undefined
          ? -1
          : row.columns.findIndex((column) => column.id === problem.columnId);
      const values = {
        ...(columnIndex === -1 ? {} : { column: columnIndex + 1 }),
        row: rowIndex + 1,
      };
      return {
        values,
        words: withDetail(
          columnIndex !== -1 && row.columns.length > 1
            ? text("check.inColumn", values)
            : text("check.inRow", values)
        ),
      };
    }
  }
  return { values: {}, words: withDetail(text("check.inEmail")) };
};

const tagValueOf = (problem: Problem): string | undefined => {
  if (problem.mergeTag === undefined) {
    return undefined;
  }
  return problem.code === "malformed-merge-tag"
    ? problem.mergeTag
    : `{{${problem.mergeTag}}}`;
};

/** What fills in a Problem's words. */
const valuesOf = (
  problem: Problem,
  { email, text }: CheckView,
  checked: Checked,
  row: TextValues
): TextValues => {
  const block =
    problem.blockId === undefined || isHtmlDocument(email)
      ? undefined
      : locate(email, problem.blockId)?.block;
  const label = block?.type === "button" ? block.props.label.trim() : undefined;
  const { contrast } = problem;
  return {
    ...row,
    actual:
      problem.brand?.kind === "color"
        ? problem.brand.actual.toUpperCase()
        : problem.brand?.actual,
    label,
    limit: checked.maxHtmlKilobytes,
    name: problem.mergeTag,
    reason: problem.link?.reason,
    size: checked.size,
    status: problem.link?.status,
    tag: tagValueOf(problem),
    text: problem.linkText,
    url: problem.link?.url,
    words:
      problem.code === "empty-preheader"
        ? checked.words.split(" ").slice(0, 3).join(" ")
        : undefined,
    ...(contrast && {
      background: contrast.background.toUpperCase(),
      color: contrast.color.toUpperCase(),
      // Down, so a ratio just short of what's needed never reads as enough.
      ratio: (Math.floor(contrast.ratio * 10) / 10).toLocaleString(
        text("language")
      ),
      required: contrast.required.toLocaleString(text("language")),
    }),
  };
};

export const resolveProblemWordIds = (
  problem: Problem,
  words: { title: StringId; why: StringId },
  values: TextValues,
  checked: Checked
): { titleId: StringId; whyId: StringId } => {
  if (problem.code === "empty-preheader" && !values.words) {
    return { titleId: words.title, whyId: "problem.preheaderWhyEmpty" };
  }
  if (
    problem.code === "html-too-large" &&
    checked.maxHtmlKilobytes !== undefined &&
    Number.isFinite(checked.maxHtmlKilobytes) &&
    checked.maxHtmlKilobytes > 0 &&
    Math.floor(checked.maxHtmlKilobytes * 1024) < GMAIL_CLIP_BYTES
  ) {
    return { titleId: "problem.sizeBrand", whyId: "problem.sizeBrandWhy" };
  }
  if (problem.code === "broken-link") {
    return {
      titleId:
        problem.link?.status === undefined
          ? words.title
          : "problem.brokenLinkStatus",
      whyId: problem.link?.reason ? "problem.brokenLinkWhyReason" : words.why,
    };
  }
  if (problem.code === "no-unsubscribe-link" && problem.field === "plainText") {
    return {
      titleId: words.title,
      whyId: "problem.unsubscribePlainTextWhy",
    };
  }
  return { titleId: words.title, whyId: words.why };
};

const dynamicProblemWords = (
  problem: Problem,
  whereWords: string,
  text: Text
) => {
  if (problem.code === "client-compatibility" && problem.compatibility) {
    const { feature } = problem.compatibility;
    return {
      fix: ACTIONABLE_COMPAT_FEATURES.has(feature)
        ? text("check.showInEdit")
        : undefined,
      title: text(COMPAT_TITLES[feature]),
      where: whereWords,
      why: text(COMPAT_WHY[feature]),
    };
  }
  if (problem.code === "custom-rule" || problem.code === "custom-block") {
    const hasLocation =
      problem.blockId !== undefined ||
      problem.rowId !== undefined ||
      problem.field !== undefined;
    return {
      fix: hasLocation ? text("check.showInEdit") : undefined,
      title:
        problem.title ??
        text(
          problem.code === "custom-block"
            ? "problem.customBlock"
            : "problem.customRule"
        ),
      where: whereWords,
      why: problem.message,
    };
  }
  if (problem.code === "missing-translation") {
    const hasLocation =
      problem.blockId !== undefined || problem.field !== undefined;
    return {
      fix: hasLocation ? text("check.showInEdit") : undefined,
      title: text("problem.missingTranslation"),
      where: whereWords,
      why: problem.message || text("problem.missingTranslationWhy"),
    };
  }
};

/** A Problem's title and why, for the note beside the field its fix focuses. */
export const problemWords = (
  problem: Problem,
  view: CheckView,
  checked: Checked
) => {
  const { text, email } = view;
  const where = whereOf(problem, email, text);
  const isHostOwnedEnvelopeField =
    (problem.field === "subject" ||
      (problem.field === "preheader" && checked.usedHostPreheader)) &&
    problem.blockId === undefined;
  const dynamic = dynamicProblemWords(problem, where.words, text);
  if (dynamic) {
    return isHostOwnedEnvelopeField ? { ...dynamic, fix: undefined } : dynamic;
  }
  const block =
    problem.blockId === undefined || isHtmlDocument(email)
      ? undefined
      : locate(email, problem.blockId)?.block;
  const words =
    (block?.type === "video" ? VIDEO_WORDS[problem.code] : undefined) ??
    WORDS[problem.code];
  if (words === undefined) {
    return {
      fix: undefined,
      title: problem.title ?? problem.code,
      where: where.words,
      why: problem.message,
    };
  }
  const values = valuesOf(problem, view, checked, where.values);
  const { titleId, whyId } = resolveProblemWordIds(
    problem,
    words,
    values,
    checked
  );
  let fixId = words.fix;
  if (isHostOwnedEnvelopeField) {
    fixId = undefined;
  } else if (
    problem.code === "no-unsubscribe-link" &&
    problem.field === "plainText"
  ) {
    fixId = "problem.emptyPlainTextFix";
  }
  return {
    fix: fixId && text(fixId),
    title: text(titleId, values),
    where: where.words,
    why: text(whyId, values),
  };
};

const localizedFixText = (
  problem: Problem,
  text: Text
): { announcement: string; banner: string; button: string } => {
  const { brand, fix } = problem;
  if (problem.code === "brand-color" && brand?.suggested) {
    const color = brand.suggestedName ?? brand.suggested.toUpperCase();
    return {
      announcement: text("check.fixChangedSaid", { value: color }),
      banner: text("check.fixChanged", { value: color }),
      button: text("check.fixUseColor", { color }),
    };
  }
  if (problem.code === "brand-font" && brand?.suggested) {
    const font = brand.suggestedName ?? brand.suggested;
    return {
      announcement: text("check.fixChangedSaid", { value: font }),
      banner: text("check.fixChanged", { value: font }),
      button: text("check.fixUseFont", { font }),
    };
  }
  if (problem.code === "rtl-direction-mismatch") {
    const label = text("problem.rtlMismatchFix");
    return {
      announcement: text("check.fixAppliedSaid", { label }),
      banner: text("check.fixApplied", { label }),
      button: label,
    };
  }
  const label = fix?.label ?? "";
  return {
    announcement: text("check.fixAppliedSaid", { label }),
    banner: text("check.fixApplied", { label }),
    button: label,
  };
};

const HIDDEN_EMAIL_STYLE_FIELDS = new Set([
  "backgroundColor",
  "buttonBackgroundColor",
  "buttonBorderRadius",
  "emailBackgroundColor",
  "fontFamily",
  "heading1FontSize",
  "heading2FontSize",
  "heading3FontSize",
  "headingFontFamily",
  "linkColor",
  "textColor",
  "textFontSize",
]);

const isHiddenStyleProblem = (problem: Problem, view: CheckView): boolean => {
  if (!view.hideEmailStyle) {
    return false;
  }
  const isEmailLevel =
    problem.blockId === undefined &&
    problem.rowId === undefined &&
    problem.columnId === undefined;
  if (
    isEmailLevel &&
    problem.field !== undefined &&
    HIDDEN_EMAIL_STYLE_FIELDS.has(problem.field)
  ) {
    return true;
  }
  return Boolean(
    problem.fix?.commands.some(
      (cmd) =>
        cmd.type === "updateEmailStyle" ||
        (cmd.type === "updateEmailSettings" &&
          (cmd.settings.style !== undefined ||
            cmd.settings.backgroundColor !== undefined ||
            cmd.settings.fontFamily !== undefined ||
            cmd.settings.fonts !== undefined))
    )
  );
};

export const isHiddenEmailFieldProblem = (
  problem: Problem,
  view: CheckView
): boolean => {
  const hidden = view.hideEmailFields;
  if (!hidden || hidden.length === 0) {
    return false;
  }
  const isEmailLevel =
    problem.blockId === undefined &&
    problem.rowId === undefined &&
    problem.columnId === undefined;
  if (
    isEmailLevel &&
    problem.field !== undefined &&
    hidden.includes(problem.field as EmailField)
  ) {
    return true;
  }
  return Boolean(
    problem.fix?.commands.some(
      (cmd) =>
        cmd.type === "updateEmailSettings" &&
        hidden.some(
          (field) =>
            Object.hasOwn(cmd.settings, field) &&
            cmd.settings[field] !== undefined
        )
    )
  );
};

const renderApplyFixButton = (
  problem: Problem,
  id: string,
  view: CheckView
) => {
  const { fix } = problem;
  if (
    !fix ||
    view.canEdit === false ||
    !view.events.onApplyFix ||
    isHiddenStyleProblem(problem, view) ||
    isHiddenEmailFieldProblem(problem, view)
  ) {
    return nothing;
  }
  const showSwatch =
    problem.code === "brand-color" && problem.brand?.suggested !== undefined;
  const labels = localizedFixText(problem, view.text);
  return html`<button
    aria-describedby=${`${id} ${id}-where`}
    class="text-button brand-fix-btn"
    data-action="apply-check-fix"
    type="button"
    @click=${() =>
      view.events.onApplyFix?.(problem, {
        announcement: labels.announcement,
        banner: labels.banner,
      })}
  >
    ${
      showSwatch
        ? html`<span aria-hidden="true" class="swatch-pair">
            <span
              class="swatch-dot"
              style=${styleProperties({ background: problem.brand?.actual })}
            ></span
            ><span class="swatch-arrow">→</span
            ><span
              class="swatch-dot"
              style=${styleProperties({ background: problem.brand?.suggested })}
            ></span>
          </span>`
        : nothing
    }<span>${labels.button}</span>
  </button>`;
};

const problemItemClass = (problem: Problem): string => {
  if (problem.severity === "advisory") {
    return "problem problem-advisory";
  }
  if (problem.code === "broken-link") {
    return "problem problem-icon-danger";
  }
  return "problem";
};

const renderProblem = (
  problem: Problem,
  index: number,
  view: CheckView,
  checked: Checked,
  prefix = "check-problem"
) => {
  const { fix, title, where, why } = problemWords(problem, view, checked);
  const id = `${prefix}-${index}`;
  const isAdvisory = problem.severity === "advisory";
  const hiddenStyle = isHiddenStyleProblem(problem, view);
  const hiddenEmailField = isHiddenEmailFieldProblem(problem, view);
  const hasOneClickFix =
    !hiddenStyle &&
    !hiddenEmailField &&
    Boolean(problem.fix) &&
    view.canEdit !== false &&
    Boolean(view.events.onApplyFix);
  const itemClass = problemItemClass(problem);
  return html`
    <li class=${itemClass} data-problem-code=${problem.code}>
      ${isAdvisory ? ICONS.info : ICONS.alert}
      <div>
        <div class="problem-head">
          <p class="problem-title" id=${id}>${title}</p>
          <span class="problem-where" id=${`${id}-where`}>${where}</span>
        </div>
        <p class="problem-why">${why}</p>
        <div class="problem-fix">
          ${renderApplyFixButton(problem, id, view)}
          ${
            fix && view.canEdit !== false && !hiddenStyle && !hiddenEmailField
              ? html`<button
                  aria-describedby=${`${id} ${id}-where`}
                  class=${hasOneClickFix ? "problem-edit-link" : "text-button"}
                  data-action="fix-problem"
                  type="button"
                  @click=${() => view.events.onFix(problem, { title, why })}
                >
                  ${fix}
                </button>`
              : nothing
          }
          ${
            hasOneClickFix || isAdvisory || hiddenStyle || hiddenEmailField
              ? nothing
              : renderCheckAiFixButton(problem, id, view.ai, view.text)
          }
        </div>
        ${
          hasOneClickFix || isAdvisory || hiddenStyle || hiddenEmailField
            ? nothing
            : renderCheckAiFixBox(problem, view.ai, view.text)
        }
      </div>
    </li>
  `;
};

const checkLinksDisabledReason = (
  result: Run["result"],
  links: LinksRunState | undefined,
  text: Text
): string | undefined => {
  if (links?.state === "running") {
    return text("check.checkingLinks");
  }
  if (!result) {
    return text("check.testWaits");
  }
  if ("failure" in result) {
    return text("check.cantCheck");
  }
  if (result.checkableUrlCount === 0) {
    return text("check.noLinksToCheck");
  }
  return undefined;
};

const renderCheckLinksAction = ({ check, text }: CheckView) => {
  const result = check.run?.result;
  const links = check.run?.links;
  const running = links?.state === "running";
  const why = checkLinksDisabledReason(result, links, text);
  const off = why !== undefined;
  const waiting = !running && off;
  const label =
    links?.state === "done"
      ? text("check.recheckLinks")
      : text("check.checkLinks");
  return html`<button
      aria-describedby=${why === undefined ? nothing : CHECK_LINKS_WHY_ID}
      aria-disabled=${off ? "true" : nothing}
      class=${waiting ? "text-button send-test waiting" : "text-button send-test"}
      data-action="check-links"
      data-tooltip=${why ?? nothing}
      type="button"
      @click=${check.runCheckLinks}
    >
      ${
        running
          ? html`<span aria-hidden="true" class="spinner"></span
              ><span>${text("check.checkingLinks")}</span>`
          : html`${ICONS.link}<span>${label}</span>`
      }</button
    >${
      running
        ? html`<button
            class="check-link-cancel"
            data-action="cancel-check-links"
            type="button"
            @click=${check.cancelCheckLinks}
          >
            ${text("check.cancelLinks")}
          </button>`
        : nothing
    }${
      why === undefined
        ? nothing
        : html`<span class="visually-hidden" id=${CHECK_LINKS_WHY_ID}
            >${why}</span
          >`
    }`;
};

const renderLinksFailure = ({ check, text }: CheckView) => {
  const links = check.run?.links;
  if (links?.state !== "failed") {
    return nothing;
  }
  return html`<div class="test-result failed" data-testid="check-links-error">
    ${ICONS.alert}
    <span>${links.message ?? text("check.linksFailed")}</span>
    <button
      class="check-link-retry"
      data-action="retry-check-links"
      type="button"
      @click=${check.runCheckLinks}
    >
      ${text("check.linksTryAgain")}
    </button>
  </div>`;
};

const renderAppliedFixBanner = ({ check, events, text }: CheckView) => {
  const applied = check.lastAppliedFix;
  if (!applied || !events.onUndoFix) {
    return nothing;
  }
  return html`<div class="check-fix-banner" data-testid="check-fix-banner">
    <span class="check-fix-banner-text"
      >${ICONS.check}<span>${applied.banner}</span></span
    >
    <button
      class="check-undo-btn"
      data-action="undo-check-fix"
      type="button"
      @click=${events.onUndoFix}
    >
      ${text("check.undoFix")}
    </button>
  </div>`;
};

/**
 * Off until the email is checked, as it sends the HTML the check renders, and
 * while a test sends. Off with `aria-disabled`, so focus stays on it as it
 * says it's sending.
 */
const renderSendTest = ({ check, text }: CheckView) => {
  const result = check.run?.result;
  const { sending } = check;
  let why: string | undefined;
  if (sending) {
    why = text("check.testSending");
  } else if (!result) {
    why = text("check.testWaits");
  } else if ("failure" in result) {
    why = text("check.cantCheck");
  }
  const off = why !== undefined;
  const waiting = !sending && off;
  return html`<button
      aria-describedby=${why === undefined ? nothing : SEND_TEST_WHY_ID}
      aria-disabled=${off ? "true" : nothing}
      class=${waiting ? "text-button send-test waiting" : "text-button send-test"}
      data-tooltip=${why ?? nothing}
      type="button"
      @click=${check.sendTest}
    >
      ${
        sending
          ? html`<span aria-hidden="true" class="spinner"></span
              ><span>${text("check.sendingTest")}</span>`
          : html`${ICONS.send}<span>${text("check.sendTest")}</span>`
      }</button
    >${
      why === undefined
        ? nothing
        : html`<span class="visually-hidden" id=${SEND_TEST_WHY_ID}
            >${why}</span
          >`
    }`;
};

/** How the last test of this email went, which the status region also says. */
const renderTestResult = ({ check, text }: CheckView) => {
  const test = check.run?.test;
  if (test?.state === "sent") {
    return html`<p class="test-result sent">
      ${ICONS.check}<span>${text("check.testSent")}</span>
    </p>`;
  }
  if (test?.state === "failed") {
    return html`<p class="test-result failed">
      ${ICONS.alert}<span>${test.message ?? text("check.testFailed")}</span>
    </p>`;
  }
  return nothing;
};

const renderPanelBody = (
  view: CheckView,
  result: Checked,
  links: LinksRunState | undefined
) => {
  const { check, text } = view;
  const blocking = blockingProblemsOf(result, links);
  const advisories = advisoryProblemsOf(result);
  const { size } = result;
  const failed = new Set(result.problems.map(({ code }) => code));
  const passedLines: string[] = checksRun(result.ran)
    .filter(({ codes }) => codes.every((code) => !failed.has(code)))
    .map(({ passed: line }) => text(line, { size }));
  if (links?.state === "done" && links.broken.length === 0) {
    passedLines.unshift(
      links.checkedCount === 1
        ? text("passed.linksReachableOne")
        : text("passed.linksReachableMany", { count: links.checkedCount })
    );
  }
  return html`
    ${
      blocking.length === 0
        ? html`<div class="check-ready">
            <span aria-hidden="true" class="check-ready-mark">
              ${ICONS.check}
            </span>
            <h3>${text("check.ready")}</h3>
            <p>${text("check.readyText")}</p>
          </div>`
        : html`<section class="check-section">
            <h3>${text("check.toFix")}<span>${blocking.length}</span></h3>
            <ul>
              ${blocking.map((problem, index) =>
                renderProblem(problem, index, view, result, "check-problem")
              )}
            </ul>
          </section>`
    }
    ${
      advisories.length > 0
        ? html`<section class="check-section" data-testid="check-client-notes">
            <h3 class="check-notes-heading">
              <button
                aria-controls="check-client-notes-list"
                aria-expanded=${check.clientNotesOpen ? "true" : "false"}
                class="check-disclosure"
                data-action="toggle-client-notes"
                type="button"
                @click=${check.toggleClientNotes}
              >
                <span class="check-disclosure-label"
                  >${text("check.clientNotes")}${ICONS.chevronDown}</span
                >
                <span class="check-disclosure-meta">${advisories.length}</span>
              </button>
            </h3>
            <ul
              class="check-notes-list"
              id="check-client-notes-list"
              ?hidden=${!check.clientNotesOpen}
            >
              ${advisories.map((problem, index) =>
                renderProblem(problem, index, view, result, "check-note")
              )}
            </ul>
          </section>`
        : nothing
    }
    ${
      passedLines.length > 0
        ? html`<section class="check-section">
            <h3>${text("check.passed")}<span>${passedLines.length}</span></h3>
            <ul class="passed">
              ${passedLines.map((line) => html`<li>${ICONS.check}${line}</li>`)}
            </ul>
          </section>`
        : nothing
    }
  `;
};

const renderPhoneHandle = ({ check, phone, text }: CheckView) =>
  phone
    ? html`<button
        aria-controls="check-problems"
        aria-expanded=${check.problemsShown ? "true" : "false"}
        aria-label=${text(
          check.problemsShown ? "check.hideProblems" : "check.showProblems"
        )}
        class="sheet-grab check-handle"
        type="button"
        @click=${check.toggleProblems}
      ></button>`
    : nothing;

const renderPanelHead = (
  view: CheckView,
  summary: string,
  links: LinksRunState | undefined
) => {
  const { text } = view;
  const hasActions = Boolean(view.checksLinks) || view.sendsTests;
  const stackActions =
    (Boolean(view.checksLinks) && view.sendsTests) ||
    links?.state === "running";
  return html`<div class="check-head">
    <div class="check-title">
      <h2 id="check-title">${text("check.title")}</h2>
      ${!stackActions && view.sendsTests ? renderSendTest(view) : nothing}
      ${
        !stackActions && view.checksLinks
          ? renderCheckLinksAction(view)
          : nothing
      }
    </div>
    <p>${summary}</p>
    ${
      stackActions
        ? html`<div class="check-head-actions">
            ${view.checksLinks ? renderCheckLinksAction(view) : nothing}
            ${view.sendsTests ? renderSendTest(view) : nothing}
          </div>`
        : nothing
    }
    ${hasActions ? renderLinksFailure(view) : nothing}
    ${view.sendsTests ? renderTestResult(view) : nothing}
    ${renderAppliedFixBanner(view)}
  </div>`;
};

const renderPanel = (view: CheckView) => {
  const { check, text } = view;
  const result = check.run?.result ?? check.previousResult;
  const links = check.run?.result ? check.run.links : undefined;
  let summary = text("check.checking");
  let body: unknown = nothing;
  if (result && "failure" in result) {
    summary = text("check.cantCheck");
  } else if (result) {
    summary = summaryOf(result, links, text);
    body = renderPanelBody(view, result, links);
  }
  return html`
    <div class="check-dock" data-testid="check-dock">
      ${renderPhoneHandle(view)}
      <div
        aria-labelledby="check-title"
        class="check-panel thin-scrollbar"
        data-place=${place("checkPanel")}
        part="check-panel"
        role="region"
        tabindex="-1"
      >
        ${renderPanelHead(view, summary, links)}
        ${
          result && "personaEvaluation" in result && result.personaEvaluation
            ? html`<p
                class="check-persona-summary"
                data-testid="persona-evaluation-summary"
              >
                ${text("check.personaSummary", {
                  hidden:
                    result.personaEvaluation.hiddenRows +
                    result.personaEvaluation.hiddenBlocks,
                  items: result.personaEvaluation.expandedLoopItems,
                  name: result.personaName ?? "",
                })}
              </p>`
            : nothing
        }
        <div
          class="thin-scrollbar"
          id="check-problems"
          ?hidden=${view.phone && !check.problemsShown}
        >
          ${body}
        </div>
      </div>
    </div>
  `;
};

/**
 * The tabs, one Tab stop with arrow keys between them, each chosen as focus
 * reaches it, as the Modes are.
 */
const renderViews = ({ check, text }: CheckView) => html`
  <div
    aria-label=${text("check.views")}
    class="segments check-views"
    data-place=${place("checkViews")}
    role="tablist"
  >
    ${VIEWS.map(
      ({ label, view }) => html`
        <button
          aria-controls=${VIEW_PANEL_ID}
          aria-selected=${view === check.view ? "true" : "false"}
          class="segment"
          id=${viewTabId(view)}
          role="tab"
          tabindex=${view === check.view ? "0" : "-1"}
          type="button"
          @click=${() => check.selectView(view)}
          @focus=${() => check.selectView(view)}
        >
          ${text(label)}
        </button>
      `
    )}
  </div>
`;

const renderSamples = ({ check, events, text }: CheckView) => html`
  <label class="check-samples">
    ${text("check.samples")}
    <input
      role="switch"
      type="checkbox"
      .checked=${live(check.showSamples)}
      @change=${({ currentTarget }: Event) =>
        events.onSamples((currentTarget as HTMLInputElement).checked)}
    />
  </label>
`;

const renderPreviewDevice = ({ check, text }: CheckView) => html`
  <div
    aria-label=${text("topBar.view")}
    class="segments check-device"
    data-testid="check-device"
    role="group"
  >
    <button
      aria-pressed=${check.previewDevice === "desktop" ? "true" : "false"}
      class="segment"
      type="button"
      @click=${() => check.selectPreviewDevice("desktop")}
    >
      ${ICONS.monitor}<span>${text("topBar.desktop")}</span>
    </button>
    <button
      aria-pressed=${check.previewDevice === "phone" ? "true" : "false"}
      class="segment"
      type="button"
      @click=${() => check.selectPreviewDevice("phone")}
    >
      ${ICONS.phone}<span>${text("topBar.phone")}</span>
    </button>
  </div>
`;

const renderDarkSim = ({ check, text }: CheckView) => html`
  <div
    aria-label=${text("check.darkSim")}
    class="segments check-sim"
    data-testid="check-dark-sim"
    role="group"
  >
    ${DARK_SIM_MODES.map(
      ({ label, mode }) => html`
        <button
          aria-pressed=${check.darkSim === mode ? "true" : "false"}
          class="segment"
          data-sim=${mode}
          type="button"
          @click=${() => check.selectDarkSim(mode)}
        >
          ${text(label)}
        </button>
      `
    )}
  </div>
`;

const renderDarkSimLegend = ({ check, text }: CheckView) => {
  if (check.view !== "inbox" || check.darkSim === "light") {
    return nothing;
  }
  const noteId =
    check.darkSim === "darken"
      ? "check.darkSimDarkenNote"
      : "check.darkSimInvertNote";
  return html`<p class="check-sim-legend" data-testid="check-sim-legend">
    ${ICONS.moon}<span>${text(noteId)}</span>
  </p>`;
};

const renderInbox = (
  view: CheckView,
  shown: Checked["sampled"],
  samples: boolean
) => {
  const { check, email, sideBySide, text } = view;
  const width = isHtmlDocument(email) ? 600 : email.settings.width;
  const showDesktop =
    view.phone || sideBySide || check.previewDevice === "desktop";
  const showPhone =
    !view.phone && (sideBySide || check.previewDevice === "phone");
  const simulatedHtml =
    shown?.html === undefined
      ? undefined
      : simulateDarkModeHtml(shown.html, check.darkSim);
  return html`
    <div
      aria-labelledby=${viewTabId("inbox")}
      class="check-previews"
      id=${VIEW_PANEL_ID}
      role="tabpanel"
    >
      ${
        showDesktop
          ? html`<figure class="check-preview">
              ${
                view.phone
                  ? nothing
                  : html`<figcaption>
                      ${ICONS.monitor}${text("check.desktop", { width })}
                    </figcaption>`
              }
              <div class="inbox-slot">
                <div class="inbox">
                  ${renderInboxHeader(view, shown?.words, samples)}
                  ${renderInboxEmail(
                    check.run,
                    simulatedHtml,
                    { title: text("check.desktopFrame") },
                    text
                  )}
                </div>
              </div>
            </figure>`
          : nothing
      }
      ${
        showPhone
          ? html`<figure class="check-preview">
              <figcaption>
                ${ICONS.phone}${text("check.phone", { width: PHONE_WIDTH })}
              </figcaption>
              <div class="phone-slot">
                <div class="phone-frame">
                  <div class="phone-screen">
                    <span aria-hidden="true" class="phone-bar">
                      <span class="phone-back">
                        ${ICONS.chevronLeft}${text("check.inbox")}
                      </span>
                    </span>
                    ${renderInboxEmail(
                      check.run,
                      simulatedHtml,
                      { title: text("check.phoneFrame") },
                      text
                    )}
                  </div>
                </div>
              </div>
            </figure>`
          : nothing
      }
    </div>
  `;
};

/**
 * The plain text or the HTML, read-only, under a line that says what it is and
 * a button that copies it. The text or code scrolls in its own box, which takes
 * focus so the keyboard scrolls it too.
 */
const renderCode = (
  { check, events, text }: CheckView,
  shown: Exclude<CheckViewName, "inbox">,
  {
    body,
    copy,
    foot,
    headExtra,
    note,
  }: {
    body: unknown;
    copy: string | undefined;
    foot?: unknown;
    headExtra?: unknown;
    note: string;
  }
) => {
  const copied = check.copied === shown;
  return html`
    <div class=${`check-code ${shown}`} data-testid="check-code">
      <div class="check-code-head" data-testid="check-code-head">
        <p>${note}</p>
        <div class="check-code-head-acts">
          ${headExtra ?? nothing}
          ${
            copy === undefined
              ? nothing
              : html`<button
                  class=${
                    copied
                      ? "text-button check-copy copied"
                      : "text-button check-copy"
                  }
                  data-place=${place("checkCopy")}
                  type="button"
                  @click=${() => check.copy(shown, copy)}
                >
                  <span
                    aria-hidden=${copied ? "true" : nothing}
                    class="check-copy-state"
                    ?data-hidden=${copied}
                  >
                    ${ICONS.duplicate}${text(
                      shown === "html" ? "check.copyHtml" : "check.copyText"
                    )}
                  </span>
                  <span
                    aria-hidden=${copied ? nothing : "true"}
                    class="check-copy-state"
                    ?data-hidden=${!copied}
                  >
                    ${ICONS.check}${text("check.copied")}
                  </span>
                </button>`
          }
        </div>
      </div>
      ${
        check.copyFailed === shown
          ? renderRefusalNotice({
              message: text("check.cantCopy"),
              onClose: ({ detail }) => events.onDismissCopyFailed(detail === 0),
              text,
              variant: "inline",
            })
          : nothing
      }
      <div
        aria-labelledby=${viewTabId(shown)}
        class="check-code-body thin-scrollbar"
        dir=${shown === "html" ? "ltr" : nothing}
        id=${VIEW_PANEL_ID}
        role="tabpanel"
        tabindex="0"
      >
        ${body}
      </div>
      ${foot ?? nothing}
    </div>
  `;
};

/** The export's lines, numbered, with their tag names and values colored. */
const renderHtmlLines = (lines: HtmlPart[][]) =>
  html`<pre aria-hidden="true" class="code-gutter">
${lines.map((_, index) => index + 1).join("\n")}</pre>
    <pre class="code-lines"><code>${lines.map(
      (parts, index) =>
        html`${index === 0 ? "" : "\n"}${parts.map(({ kind, text }) =>
          kind === "text"
            ? text
            : html`<span class=${`code-${kind}`}>${text}</span>`
        )}`
    )}</code></pre>`;

const plainTextDisplay = (
  email: EmailDocument,
  run: Run | undefined,
  samples: boolean
) => {
  const isCustom = email.settings.plainText !== undefined;
  const rawText = isCustom
    ? (email.settings.plainText ?? "")
    : (run?.templateText ?? run?.text ?? "");
  const displayText = isCustom ? rawText : (run?.text ?? rawText);
  const sampledText = samples ? (run?.sampledText ?? displayText) : displayText;
  return { isCustom, rawText, sampledText };
};

const renderPlainTextCode = (view: CheckView, samples: boolean) => {
  const { check, email, events, text } = view;
  const { run } = check;
  const { isCustom, rawText, sampledText } = plainTextDisplay(
    email,
    run,
    samples
  );
  const canEditPlainText =
    (view.canEditPlainText ?? view.canEdit !== false) &&
    Boolean(events.onPlainTextChange);
  const modeSwitch = canEditPlainText
    ? html`<div
        aria-label=${text("check.plainTextMode")}
        class="segments check-text-mode"
        data-testid="plain-text-mode"
        role="group"
      >
        <button
          aria-pressed=${isCustom ? "false" : "true"}
          class="segment"
          data-action="plain-text-auto"
          type="button"
          @click=${() => {
            if (isCustom) {
              events.onPlainTextChange?.(null);
            }
          }}
        >
          <span class="segment-label">${text("check.plainTextAuto")}</span>
          <span aria-hidden="true" class="segment-sizer"
            >${text("check.plainTextAuto")}</span
          >
        </button>
        <button
          aria-pressed=${isCustom ? "true" : "false"}
          class="segment"
          data-action="plain-text-custom"
          type="button"
          @click=${() => {
            if (!isCustom) {
              // Always seed Custom plain text from the clean template (with Merge Tags),
              // never persona-evaluated text, so recipient data isn't saved into the email.
              events.onPlainTextChange?.(run?.templateText ?? run?.text ?? "");
            }
          }}
        >
          <span class="segment-label">${text("check.plainTextCustom")}</span>
          <span aria-hidden="true" class="segment-sizer"
            >${text("check.plainTextCustom")}</span
          >
        </button>
      </div>`
    : nothing;

  const editable = isCustom && !samples && canEditPlainText;
  const body = editable
    ? html`<textarea
        aria-label=${text("check.plainTextLabel")}
        class="code-text-input thin-scrollbar"
        data-place=${place("checkPlainText")}
        data-testid="plain-text-textarea"
        spellcheck="true"
        .value=${live(rawText)}
        @blur=${() => events.onPlainTextBlur?.()}
        @input=${(event: InputEvent) =>
          events.onPlainTextChange?.(
            (event.currentTarget as HTMLTextAreaElement).value
          )}
      ></textarea>`
    : html`<pre class="code-text">${sampledText}</pre>`;

  const customNote =
    rawText.length === 1
      ? text("check.plainTextCustomNoteOne")
      : text("check.plainTextCustomNoteMany", { count: rawText.length });

  const foot = isCustom
    ? html`<div class="check-code-foot" data-testid="plain-text-foot">
        <p>${samples ? text("check.plainTextSamplesReadOnly") : customNote}</p>
        ${
          canEditPlainText
            ? html`<button
                class="text-button check-reset-auto"
                data-action="plain-text-reset"
                type="button"
                @click=${() => events.onPlainTextChange?.(null)}
              >
                ${ICONS.rotateCcw}<span>${text("check.plainTextReset")}</span>
              </button>`
            : nothing
        }
      </div>`
    : nothing;

  return renderCode(view, "text", {
    body,
    copy: rawText,
    foot,
    headExtra: modeSwitch,
    note: isCustom ? text("check.textNoteCustom") : text("check.textNote"),
  });
};

/**
 * The plain text, or the HTML once it's rendered, with what's in its place
 * until then. Each copies as it's exported, with its Merge Tags, so a sample
 * shown in their place never goes to every reader.
 */
const SYNTAX_CHOICES: readonly {
  label: StringId;
  value: BuiltinMergeTagSyntax;
}[] = [
  { label: "check.syntaxHandlebars", value: "handlebars" },
  { label: "check.syntaxLiquid", value: "liquid" },
  { label: "check.syntaxJinja", value: "jinja" },
  { label: "check.syntaxMailchimp", value: "mailchimp" },
];

const renderPersonaSelect = ({ check, personas, text }: CheckView) => {
  if (!personas || personas.length === 0) {
    return nothing;
  }
  return html`
    <div class="check-select-pill" data-testid="check-persona-select">
      <label for="check-persona">${text("check.persona")}</label>
      <select
        id="check-persona"
        @change=${({ currentTarget }: Event) => {
          const val = (currentTarget as HTMLSelectElement).value;
          check.selectPersona(val || undefined);
        }}
      >
        <option ?selected=${!check.personaId} value="">
          ${text("check.allPersonas")}
        </option>
        ${personas.map(
          (persona) => html`
            <option
              ?selected=${check.personaId === persona.id}
              value=${persona.id}
            >
              ${persona.name}
            </option>
          `
        )}
      </select>
    </div>
  `;
};

const renderSyntaxSelect = ({
  check,
  email,
  mergeTagSyntax,
  text,
}: CheckView) => {
  const configured = mergeTagSyntax ?? email.settings.mergeTagSyntax;
  if (configured === undefined) {
    return nothing;
  }
  const active =
    check.syntax ?? (typeof configured === "string" ? configured : undefined);
  const isCustomSyntax = active === undefined && typeof configured === "object";
  return html`
    <div class="check-select-pill" data-testid="check-syntax-select">
      <label for="check-syntax">${text("check.syntax")}</label>
      <select
        id="check-syntax"
        @change=${({ currentTarget }: Event) => {
          const val = (currentTarget as HTMLSelectElement).value;
          if (val) {
            check.selectSyntax(val as BuiltinMergeTagSyntax);
          }
        }}
      >
        ${
          isCustomSyntax
            ? html`<option disabled selected value="">
                ${`${configured.open}…${configured.close}`}
              </option>`
            : nothing
        }
        ${SYNTAX_CHOICES.map(
          ({ label, value }) => html`
            <option ?selected=${active === value} value=${value}>
              ${text(label)}
            </option>
          `
        )}
      </select>
    </div>
  `;
};

const renderShownCode = (
  view: CheckView,
  checked: Checked | undefined,
  samples: boolean
) => {
  const { check, text } = view;
  if (check.view === "text") {
    return renderPlainTextCode(view, samples);
  }
  if (checked) {
    return renderCode(view, "html", {
      body: guard([checked], () =>
        renderHtmlLines(
          (checked.templateLines ??= htmlLines(checked.templateHtml))
        )
      ),
      copy: checked.templateHtml,
      headExtra: renderSyntaxSelect(view),
      note: text("check.htmlNote", { size: checked.templateSize }),
    });
  }
  return html`<div
    aria-labelledby=${viewTabId("html")}
    class="check-code html"
    id=${VIEW_PANEL_ID}
    role="tabpanel"
  >
    ${renderInboxEmail(check.run, undefined, { title: "" }, text)}
  </div>`;
};

const renderCheckBar = (view: CheckView) => {
  const { check, mergeTags } = view;
  const showDevice = !view.phone && !view.sideBySide && check.view === "inbox";
  const showSamples =
    !check.personaId && hasSamples(mergeTags) && check.view !== "html";
  return html`
    <div class="check-bar">
      <div class="check-bar-start">
        ${renderViews(view)}
        ${check.view === "inbox" ? renderDarkSim(view) : nothing}
        ${showDevice ? renderPreviewDevice(view) : nothing}
        ${renderPersonaSelect(view)}
      </div>
      ${showSamples ? renderSamples(view) : nothing}
    </div>
  `;
};

const showsCheckSamples = ({ check, mergeTags }: CheckView) =>
  !check.personaId && check.showSamples && hasSamples(mergeTags);

/** Check: the email in its tabs, the sample values switch, and the Problems. */
export const renderCheck = (view: CheckView) => {
  const { check, email, mergeTags, zoom } = view;
  const samples = showsCheckSamples(view);
  const { run } = check;
  const result = run?.result ?? check.previousResult;
  const checked = result && "html" in result ? result : undefined;
  if (checked && samples) {
    // Once a check, as the sample values can't change without a new one.
    checked.sampled ??= (() => {
      const sampled = withSamples(checked.html, mergeTags, true);
      return { html: sampled, words: firstWords(sampled, 16) };
    })();
  }
  if (run && samples) {
    run.sampledText ??= withSamples(run.text, mergeTags);
  }
  const shown = samples ? checked?.sampled : checked;
  const width = isHtmlDocument(email) ? 600 : email.settings.width;
  const body =
    check.view === "inbox"
      ? renderInbox(view, shown, samples)
      : renderShownCode(view, checked, samples);
  const singlePhone =
    !view.phone && !view.sideBySide && check.previewDevice === "phone";
  return html`
    <div
      class=${view.phone ? "check phone" : "check"}
      data-sim=${check.darkSim}
      style=${styleProperties({
        "--_mq-inbox-width": `${width + 2 * INBOX_MARGIN_PX}px`,
        "--_mq-inbox-zoom": String(singlePhone ? view.phoneZoom : zoom),
      })}
    >
      <div class="check-stage" data-testid="check-stage">
        ${renderCheckBar(view)}
        <div class="check-stage-inner" data-view=${check.view}>
          ${renderDarkSimLegend(view)} ${body}
        </div>
      </div>
      ${renderPanel(view)}
    </div>
  `;
};

/** What a fix button opened Edit for, shown under the field it focused. */
export interface FixNote {
  title: string;
  why: string;
}

/**
 * The note under the field a fix button focused. It's placed once focus is
 * there, follows the field as the page scrolls, and goes as focus leaves the
 * field or a press lands anywhere.
 */
export const createFixNote = ({
  root,
  requestUpdate,
}: {
  root: () => ShadowRoot | null;
  requestUpdate: () => void;
}) => {
  let note: FixNote | undefined;
  let focusedField: HTMLElement | undefined;
  let stop: (() => void) | undefined;

  const shownNote = () => {
    const shadow = root();
    return shadow ? findPlace(shadow, "fixNote") : null;
  };

  const close = () => {
    if (!note) {
      return;
    }
    note = undefined;
    focusedField = undefined;
    stop?.();
    stop = undefined;
    requestUpdate();
  };

  /** Under `anchor`, clamped to the viewport or flipped above, or in flow inside a phone sheet. */
  const moveUnder = (anchor: Element) => {
    const shown = shownNote();
    if (!shown) {
      return;
    }
    shown.hidden = false;
    if (shown.closest("dialog")) {
      shown.style.removeProperty("translate");
      return;
    }
    const edgeGap = 8;
    const noteGap = 6;
    const box = anchor.getBoundingClientRect();
    const view = anchor.ownerDocument.defaultView ?? window;
    const width = shown.offsetWidth;
    const height = shown.offsetHeight;
    const maxLeft = Math.max(edgeGap, view.innerWidth - width - edgeGap);
    const preferredLeft =
      box.width > width ? box.left + (box.width - width) / 2 : box.left;
    const left = Math.min(Math.max(edgeGap, preferredLeft), maxLeft);
    const below = box.bottom + noteGap;
    const above = box.top - noteGap - height;
    const maxTop = Math.max(edgeGap, view.innerHeight - height - edgeGap);
    let top: number;
    let placedAbove = false;
    if (below + height + edgeGap <= view.innerHeight) {
      top = Math.max(edgeGap, below);
    } else if (above >= edgeGap) {
      top = Math.min(Math.max(edgeGap, above), maxTop);
      placedAbove = true;
    } else {
      top = Math.min(Math.max(edgeGap, below), maxTop);
    }
    shown.toggleAttribute("data-above", placedAbove);
    shown.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
  };

  return {
    close,

    /** Shows `next` under the field focus goes to in the next update. */
    open(next: FixNote) {
      close();
      note = next;
      requestUpdate();
    },

    render: () =>
      note
        ? html`<p class="ui fix-note" data-place=${place("fixNote")} hidden>
            <b>${note.title}</b><span>${note.why}</span>
          </p>`
        : nothing,

    /** After an update: under the focused field, once focus has reached it. */
    sync() {
      if (!note) {
        return;
      }
      if (stop) {
        if (
          !focusedField?.isConnected ||
          root()?.activeElement !== focusedField
        ) {
          close();
          return;
        }
        moveUnder(focusedField.closest("label") ?? focusedField);
        return;
      }
      const element = root()?.activeElement;
      if (!(element instanceof HTMLElement)) {
        close();
        return;
      }
      focusedField = element;
      const anchor = element.closest("label") ?? element;
      moveUnder(anchor);
      const view = element.ownerDocument.defaultView ?? window;
      const inSheet = Boolean(shownNote()?.closest("dialog"));
      // A scroll isn't composed, so one in a Shell's shadow root never
      // reaches the window. Inside a phone sheet the note is in flow.
      const shadow = element.getRootNode();
      const scrolled: EventTarget[] = inSheet
        ? []
        : [
            view,
            ...(shadow instanceof ShadowRoot ? shadowRootsUpFrom(shadow) : []),
          ];
      const onScroll = () => moveUnder(anchor);
      element.addEventListener("focusout", close, { once: true });
      for (const target of scrolled) {
        target.addEventListener("scroll", onScroll, { capture: true });
      }
      view.addEventListener("pointerdown", close, {
        capture: true,
        once: true,
      });
      stop = () => {
        element.removeEventListener("focusout", close);
        for (const target of scrolled) {
          target.removeEventListener("scroll", onScroll, { capture: true });
        }
        view.removeEventListener("pointerdown", close, { capture: true });
      };
    },
  };
};
