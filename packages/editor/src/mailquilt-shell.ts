import { isHtmlDocument, isRtlLanguage } from "@mailquilt/core";
import type {
  ApplyOptions,
  ApplyRemoteResult,
  ApplyResult,
  ChangeMeta,
  CollaboratorPresence,
  Command,
  EmailDocument,
  HtmlApplyOptions,
  HtmlApplyResult,
  HtmlCommand,
  HtmlOperation,
  Operation,
} from "@mailquilt/core";
import { css, html, LitElement, nothing, render, unsafeCSS } from "lit";
import type { PropertyValues, TemplateResult } from "lit";
import { createRef, ref } from "lit/directives/ref.js";
import { repeat } from "lit/directives/repeat.js";

import type { NotOnDevice } from "./canvas.js";
import { place, placeOf } from "./editor-places.js";
import { focusBoundaryElement } from "./focus.js";
import {
  hasCheckRulesChanged,
  hasCustomBlocksChanged,
  hasHostListChanged,
  hasMergeTagSyntaxChanged,
  hasStringsChanged,
  HOST_APP_PROPERTIES,
} from "./host-app.js";
import type { HostAppProperties, ImportHtmlHandler } from "./host-app.js";
import { ICONS } from "./icons.js";
import { claim, hasShellKeys, keyFor } from "./key-map.js";
import type { Action } from "./key-map.js";
import {
  hasRefusedValue,
  onSuppressedChange,
  setShellHtmlSwitchMenu,
} from "./mailquilt-editor.js";
import type { MailquiltEditor } from "./mailquilt-editor.js";
import { refuseFiles } from "./refuse-files.js";
import type { SelectionTarget } from "./selection.js";
import { sheetStyles } from "./sheet.js";
import {
  canStoreNotOnDevice,
  cantSaveStringId,
  emptyEmailText,
  INITIAL_OPENING,
  INITIAL_SAVE_STATUS,
  isAsyncExportCurrent,
  isAsyncImportCurrent,
  isDocumentEmpty,
  markRefused,
  markSuppressedChange,
  NOT_ON_DEVICE,
  openingAfterImport,
  openSavedForKey,
  parseNotice,
  parseShellActions,
  persistEmail,
  planHostValue,
  readImportedEmail,
  reasonOf,
  reconcileSaveStatusAfterHostValue,
  saveStatusBadge,
  shouldApplyImportedDocument,
  writeNotOnDevice,
} from "./shell-state.js";
import type {
  Opening,
  SaveStatusState,
  ShellAction,
  ShellStorage,
} from "./shell-state.js";
import { createText } from "./text.js";
import type { Text } from "./text.js";
import { themeTokens, uiStyles } from "./theme.js";
import type {
  MailquiltChrome,
  MailquiltPreset,
  MailquiltTheme,
} from "./theme.js";
import type { Device, Mode } from "./top-bar.js";
import { capturePropertiesSetEarly } from "./value-set-early.js";

/** Manual getter/setter properties on `<mailquilt-shell>` rescued lazily on upgrade (SSR-safe). */
const SHELL_EARLY_PROPERTIES = [
  "value",
  "locale",
  "ai",
  "checkLinks",
  "createComment",
  "deleteComment",
  "importHtml",
  "media",
  "pickImage",
  "replyToComment",
  "resolveComment",
  "richTextPlugins",
  "saveRow",
  "sendTest",
  "updateSyncedRow",
  "uploadImage",
] as const;

const SHELL_EXPORTPARTS =
  "top-bar: header, workspace, canvas, left-rail, inspector, inspector-head, inspector-body, add-panel, rows-list, check-panel, start-screen";

/** The Shell's own buttons. */
export type { ShellAction } from "./shell-state.js";

/** The Shell's menus in the top bar: Export, and ⋯ with the view and Import JSON. */
type Menu = "export" | "more";

/** Where focus goes in a menu once it's drawn. */
type MenuFocus = "button" | "first" | "last";

interface MenuItem {
  /** What the item does, as its part's name. */
  action: NotOnDevice | ShellAction | "switch-to-html";
  /** One of a group's choices, checked while it's the one chosen. */
  checked?: boolean;
  /** What the item gives the person, under its name. */
  help?: string;
  icon: TemplateResult;
  label: string;
  run: () => unknown;
}

/**
 * Every theme token's name, from the one list that defines them, once, as the
 * dark theme names them again.
 */
const TOKEN_NAMES = new Set(themeTokens.cssText.match(/--mq-[\w-]+(?=\s*:)/gu));

/**
 * The editor inside takes the Shell's tokens rather than its own defaults, so
 * a token set on the Shell restyles both.
 */
const inheritTokens = unsafeCSS(
  `mailquilt-editor { --mq-accent: inherit; --mq-min-height: inherit; ${[...TOKEN_NAMES].map((name) => `${name}: inherit;`).join(" ")} --mq-sticky-top: 0px; }`
);

/**
 * What a notice in the message bar reports: an export, an import, an email the
 * host set that the editor refused, or a saved email that couldn't be opened.
 * Each is kept apart, so none hides another.
 */
type NoticeOf = "export" | "import" | "refused" | "saved";

interface Notice {
  readonly id: number;
  readonly words: (text: Text) => string;
}

/** Reads `localStorage` safely, returning `undefined` when browser storage is blocked. */
const browserStorage = (): ShellStorage | undefined => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
};

/** A group of a menu's items, under a heading if it has one. */
interface MenuSection {
  heading?: string;
  items: readonly MenuItem[];
}

/**
 * A press on a menu's button or items leaves focus where it is. Safari and
 * Firefox on a Mac don't focus a button that's pressed, so focus would leave
 * the menu and close it before the click.
 */
const keepFocus = (event: MouseEvent) => {
  event.preventDefault();
};

const downloadFile = (name: string, type: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  // Later, because a browser may still be starting the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/**
 * Ready-made `<mailquilt-shell>` editor page: `<mailquilt-editor>` with a top-bar
 * heading, Export/Import menus, optional `localStorage` persistence (`save-key`),
 * and an accessible message bar.
 *
 * Accepts `heading`, `actions`, `save-key` (`saveKey`),
 * `theme` (`"light" | "dark" | "auto"`), `chrome` (`"floating" | "docked"`),
 * `preset` (`"studio" | "simple"`), and forwards every `HostAppProperties`
 * property to `<mailquilt-editor>`. Emits `mq-change`, `mq-error`,
 * `mq-presence`, `mq-selection-change`, and `mq-view-change`, and forwards
 * `exportHtml()`, `exportText()`, `apply()`, `applyAll()`, `applyHtml()`,
 * `applyRemote()`, `undo()`, `redo()`, `getMode()`/`setMode()`,
 * `getDevice()`/`setDevice()`, `getPreset()`/`setPreset()`,
 * `getLocale()`/`setLocale()`, `openInspector()`, `openRows()`/`closeRows()`,
 * `openAddPanel()`/`closeAddPanel()`, `openAi()`/`closeAi()`,
 * `openComments()`/`closeComments()`, `openHtmlSwitch()`, `exitTextEditing()`,
 * `focusFirst()`, `focusLast()`,
 * `select()`, `getSelection()`, `setPresence()`, `clearPresence()`,
 * `subscribeOperations()`, and `subscribeHtmlOperations()`.
 *
 * @fires {MailquiltChangeEvent} mq-change - Fired after each edit with `{ document }`.
 * @fires {MailquiltErrorEvent} mq-error - Fired when a document assigned to `value` is refused, with `{ reason }`.
 * @fires {MailquiltPresenceEvent} mq-presence - Fired when the local user's selection target, editing state, or mode changes.
 *
 * @fires {MailquiltSelectionChangeEvent} mq-selection-change - Fired when the selected Block, Column, or Row changes.
 * @fires {MailquiltViewChangeEvent} mq-view-change - Fired when Mode, device, preset, locale, or undo/redo availability changes.
 *
 * Slots: `header-start`, `header-end`, `inspector-start`, `inspector-end`, `left-rail-end`, `canvas-empty`.
 * CSS parts: `frame`, `header`, `heading`, `status`, `actions`, `export`, `export-html`, `export-json`, `import-json`, `messages`, `message`, plus forwarded editor parts (`workspace`, `canvas`, `left-rail`, `inspector`, `inspector-head`, `inspector-body`, `add-panel`, `rows-list`, `check-panel`, `start-screen`).
 * CSS custom properties: `--mq-accent`, `--mq-min-height`, `--mq-font-family`, `--mq-color-workspace`, `--mq-color-surface`, plus all `--mq-*` tokens in `custom-elements.json`.
 */
export class MailquiltShell extends LitElement implements HostAppProperties {
  static override properties = {
    actions: {},
    chrome: { reflect: true },
    heading: {},
    locale: { noAccessor: true },
    preset: { reflect: true },
    saveKey: { attribute: "save-key" },
    // Reflected, as the theme is drawn from the attribute.
    theme: { reflect: true },
    // Passed on to the editor, as properties only.
    ...Object.fromEntries(
      HOST_APP_PROPERTIES.map((name) => [name, { attribute: false }])
    ),
    ai: { attribute: false, noAccessor: true },
    availableLocales: { attribute: false, hasChanged: hasHostListChanged },
    blocks: { attribute: false, hasChanged: hasHostListChanged },
    brand: { attribute: false, hasChanged: hasHostListChanged },
    canLock: { attribute: false },
    canUnlock: { attribute: false },
    checkLinks: { attribute: false, noAccessor: true },
    checkRules: { attribute: false, hasChanged: hasCheckRulesChanged },
    comments: { attribute: false, hasChanged: hasHostListChanged },
    compatibility: { attribute: false, hasChanged: hasHostListChanged },
    createComment: { attribute: false, noAccessor: true },
    currentUser: { attribute: false, hasChanged: hasHostListChanged },
    customBlocks: { attribute: false, hasChanged: hasCustomBlocksChanged },
    deleteComment: { attribute: false, noAccessor: true },
    dynamic: { attribute: false, hasChanged: hasHostListChanged },
    fonts: { attribute: false, hasChanged: hasHostListChanged },
    hideEmailFields: { attribute: false, hasChanged: hasHostListChanged },
    hideEmailStyle: {
      attribute: "hide-email-style",
      reflect: true,
      type: Boolean,
    },
    hideLocaleSwitcher: {
      attribute: "hide-locale-switcher",
      reflect: true,
      type: Boolean,
    },
    hideTopBar: { attribute: "hide-top-bar", reflect: true, type: Boolean },
    importHtml: { attribute: false, noAccessor: true },
    media: { attribute: false, noAccessor: true },
    mergeTags: { attribute: false, hasChanged: hasHostListChanged },
    mergeTagSyntax: { attribute: false, hasChanged: hasMergeTagSyntaxChanged },
    modes: { attribute: false, hasChanged: hasHostListChanged },
    personas: { attribute: false, hasChanged: hasHostListChanged },
    pickImage: { attribute: false, noAccessor: true },
    preheader: { attribute: "preheader" },
    presence: { attribute: false, hasChanged: hasHostListChanged },
    presets: { attribute: false, hasChanged: hasHostListChanged },
    readOnly: { attribute: "read-only", reflect: true, type: Boolean },
    requireMergeTagFallbacks: { attribute: false, type: Boolean },
    replyToComment: { attribute: false, noAccessor: true },
    resolveComment: { attribute: false, noAccessor: true },
    richTextPlugins: { attribute: false, noAccessor: true },
    savedRows: { attribute: false, hasChanged: hasHostListChanged },
    saveRow: { attribute: false, noAccessor: true },
    sendTest: { attribute: false, noAccessor: true },
    starterEmails: { attribute: false, hasChanged: hasHostListChanged },
    strings: { attribute: false, hasChanged: hasStringsChanged },
    updateSyncedRow: { attribute: false, noAccessor: true },
    uploadImage: { attribute: false, noAccessor: true },
  };

  static override styles = [
    themeTokens,
    uiStyles,
    inheritTokens,
    sheetStyles,
    css`
      :host {
        display: block;
        height: 100%;
      }

      :host([hidden]) {
        display: none;
      }

      .shell {
        display: flex;
        overflow: clip;
        flex-direction: column;
        height: 100%;
        min-height: 0;
      }

      /*
       * Everything, scrolling when the email is longer, under the editor's top
       * bar, which stays in sight.
       */
      .body {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        min-height: 0;
        overflow: auto;
      }

      mailquilt-editor {
        flex: 1 0 auto;
      }

      /* The Shell's frame is the editor's, so the editor doesn't draw its own. */
      mailquilt-editor::part(frame) {
        border-radius: 0;
        box-shadow: none;
      }

      /*
       * On a phone, the editor's top bar has no room for these, so they're in
       * its menu, as frame p09 draws it: the name and status as its title,
       * the choice of how what's not on this device shows, Export and Import.
       */
      .phone-title {
        display: flex;
        flex-direction: column;
        font-size: var(--_mq-font-size-sheet-title);
        font-weight: 600;
        min-width: 0;
      }

      .phone-title .status {
        background: transparent;
        font-size: var(--mq-font-size);
        font-weight: 400;
        padding: 0;
      }

      .phone-view {
        display: block;
      }

      .phone-view .phone-heading {
        color: var(--mq-color-text-muted);
        font-size: var(--mq-font-size-small);
        font-weight: 600;
        margin: var(--mq-space-3) 0 var(--_mq-space-1-5);
      }

      .phone-view .segments {
        margin-block-end: var(--mq-space-2);
      }

      .phone-actions {
        display: block;
      }

      .phone-actions hr {
        border: 0;
        border-block-start: 1px solid var(--mq-color-border);
        margin: var(--mq-space-2) 0;
      }

      /* In the editor's top bar: the email's name and whether it's saved. */
      .bar-start {
        align-items: center;
        display: flex;
        gap: var(--mq-space-2);
        min-width: 0;
      }

      .heading {
        font-size: var(--mq-font-size);
        font-weight: 600;
        letter-spacing: -0.005em;
        margin: 0;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .status {
        align-items: center;
        color: var(--mq-color-text-muted);
        display: inline-flex;
        flex: none;
        font-size: var(--_mq-font-size-tag);
        font-weight: 500;
        gap: 5px;
        line-height: 1;
      }

      .bar-start .status:not(:empty) {
        background: var(--mq-color-surface-muted);
        border-radius: var(--_mq-radius-pill);
        padding: 4px 8px;
      }

      .status:not([data-failed]):not(:empty)::before {
        background: var(--mq-color-success);
        border-radius: 50%;
        content: "";
        height: 6px;
        width: 6px;
      }

      .status[data-failed] {
        color: var(--mq-color-danger);
      }

      .status[data-failed]::before {
        background: currentColor;
        border-radius: 50%;
        content: "";
        height: 6px;
        width: 6px;
      }

      /* Between the Shell's own and undo. */
      .divider {
        background: var(--mq-color-border);
        flex: none;
        height: 16px;
        margin-inline: 2px 8px;
        width: 1px;
      }

      /* In the top bar's other end: the ⋯ menu, then Export. */
      .bar-end {
        align-items: center;
        display: flex;
        gap: var(--_mq-space-1-5);
      }

      .bar-end .icon-button {
        background: var(--mq-color-surface);
        border: 1px solid var(--mq-color-border);
        border-radius: var(--mq-radius-small);
        color: var(--mq-color-text-muted);
        height: var(--_mq-ctrl-h);
        width: var(--_mq-ctrl-h);
      }

      .bar-end .icon-button[aria-expanded="true"] {
        background: var(--mq-color-surface-hover);
        border-color: var(--_mq-ctrl-border-hover);
        color: var(--mq-color-text);
      }

      @media (hover: hover) and (pointer: fine) {
        .bar-end .icon-button:hover {
          background: var(--mq-color-surface-hover);
          border-color: var(--_mq-ctrl-border-hover);
          color: var(--mq-color-text);
        }
      }

      .menu-anchor {
        display: inline-flex;
        position: relative;
      }

      .export {
        align-items: center;
        display: inline-flex;
        font-weight: 600;
        gap: var(--_mq-space-1-5);
        height: var(--_mq-ctrl-h);
        padding-inline: 12px 10px;
      }

      .export > .icon:last-child {
        height: 13px;
        margin-inline-start: -2px;
        opacity: 0.8;
        width: 13px;
      }

      @media (prefers-reduced-motion: no-preference) {
        .export > .icon:last-child {
          transition: transform var(--_mq-dur-pop) var(--_mq-ease-out);
        }
      }

      .export[aria-expanded="true"] > .icon:last-child {
        transform: rotate(180deg);
      }

      /* Studio v2: ONE calm primary CTA in neutral architectural ink. */
      .export.primary {
        background: var(--_mq-cta-bg);
        border-color: var(--_mq-cta-bg);
        box-shadow: var(--mq-shadow-small);
        color: var(--_mq-cta-fg);
      }

      .export.primary[aria-expanded="true"] {
        background: color-mix(
          in srgb,
          var(--_mq-cta-bg) 88%,
          var(--_mq-cta-fg)
        );
        border-color: color-mix(
          in srgb,
          var(--_mq-cta-bg) 88%,
          var(--_mq-cta-fg)
        );
      }

      @media (hover: hover) and (pointer: fine) {
        .export.primary:hover:not([aria-disabled="true"]) {
          background: color-mix(
            in srgb,
            var(--_mq-cta-bg) 88%,
            var(--_mq-cta-fg)
          );
          border-color: color-mix(
            in srgb,
            var(--_mq-cta-bg) 88%,
            var(--_mq-cta-fg)
          );
        }
      }

      /* Off, it's a quiet button, not a faded call to action. */
      .export[aria-disabled="true"] {
        background: var(--mq-color-surface-muted);
        border-color: var(--mq-color-border);
        box-shadow: none;
        color: var(--mq-color-text-muted);
        cursor: default;
      }

      .bar-end > .menu-anchor > button:active:not([aria-disabled="true"]) {
        transform: scale(var(--_mq-press-scale));
      }

      .bar-end > .menu-anchor > button {
        transition:
          background-color 140ms ease,
          border-color 140ms ease,
          color 140ms ease,
          transform var(--_mq-dur-press) var(--_mq-ease-out);
      }

      /* It grows from its button, at the top bar's right edge. */
      .menu {
        background: var(--_mq-surface-raised);
        border: 0;
        border-radius: var(--mq-radius);
        box-shadow: var(--_mq-float-shadow);
        display: flex;
        flex-direction: column;
        gap: 2px;
        inset-block-start: calc(100% + 6px);
        inset-inline-end: 0;
        min-width: 240px;
        padding: var(--mq-space-1);
        position: absolute;
        transform-origin: top var(--_mq-origin-end, right);
        transition:
          opacity var(--_mq-dur-pop) var(--_mq-ease-out),
          transform var(--_mq-dur-pop) var(--_mq-ease-out);
      }

      @starting-style {
        .menu {
          opacity: 0;
          transform: scale(var(--_mq-pop-scale));
        }
      }

      .menu-item {
        align-items: center;
        background: transparent;
        border: 0;
        border-radius: calc(var(--mq-radius) - var(--mq-space-1));
        color: var(--mq-color-text);
        cursor: pointer;
        display: flex;
        gap: var(--_mq-space-2-5);
        padding: 6px 10px;
        text-align: start;
        transition: background-color 120ms ease;
        width: 100%;
      }

      .menu-item:has(.menu-help) {
        align-items: flex-start;
      }

      .menu-item:has(.menu-help) > .icon {
        margin-block-start: 2px;
      }

      .menu-item > .icon {
        color: var(--mq-color-text-muted);
      }

      @media (hover: hover) and (pointer: fine) {
        .menu-item:hover {
          background: var(--mq-color-surface-hover);
        }
      }

      .menu-item:focus-visible {
        background: var(--mq-color-surface-hover);
      }

      .ui .menu-item:focus-visible {
        outline-offset: -2px;
      }

      .menu-label,
      .menu-help {
        display: block;
      }

      .menu-label {
        font-weight: 500;
        line-height: 1.35;
      }

      /* As wide as its longest help stays on one line. */
      #more-menu {
        min-width: 290px;
      }

      .menu-group {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .menu-heading {
        color: var(--mq-color-text-muted);
        font-size: var(--_mq-font-size-tag);
        font-weight: 600;
        letter-spacing: 0.02em;
        margin: 0;
        padding: 6px 10px 4px;
      }

      .menu-separator {
        border-block-start: 1px solid var(--mq-color-border);
        margin: var(--mq-space-1) 0;
      }

      .menu-help {
        color: var(--mq-color-text-muted);
        font-size: var(--mq-font-size-small);
      }

      /* Floats over the bottom of the workspace without shifting layout. */
      .messages {
        align-items: center;
        display: flex;
        flex-direction: column;
        gap: var(--mq-space-2);
        max-height: min(460px, calc(100dvh - 140px));
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 2px;
        pointer-events: none;
        width: 100%;
      }

      .message {
        background: var(--_mq-surface-raised);
        border: 1px solid
          color-mix(in srgb, var(--mq-color-danger) 30%, var(--mq-color-border));
        border-radius: var(--mq-radius);
        box-shadow: var(--mq-shadow);
        color: var(--mq-color-text);
        flex: none;
        font-size: var(--mq-font-size-small);
        line-height: 1.45;
        max-width: 100%;
        padding: 10px 10px 10px 14px;
        pointer-events: auto;
        transition:
          opacity var(--_mq-dur-pop) var(--_mq-ease-out),
          transform var(--_mq-dur-pop) var(--_mq-ease-out);
        width: fit-content;
      }

      /* Stacked notices share one clean edge instead of ragged widths. */
      .messages:has(> .message + .message) .message,
      .message.is-expanded {
        width: 100%;
      }

      @starting-style {
        .message {
          opacity: 0;
          transform: translateY(8px) scale(0.985);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        @starting-style {
          .message {
            transform: none;
          }
        }
      }

      .message-head {
        align-items: flex-start;
        display: flex;
        gap: 10px;
      }

      .message-head > .icon {
        color: var(--mq-color-danger);
        flex: none;
        margin-block-start: 2px;
      }

      .message-content {
        flex: 1 1 auto;
        min-width: 0;
      }

      .message-content.can-wrap {
        align-items: center;
        column-gap: 12px;
        display: flex;
        flex-wrap: wrap;
        row-gap: 8px;
      }

      .message-content.can-wrap .message-summary {
        flex: 1 1 260px;
      }

      .message-summary,
      .message-headline,
      .message-preview {
        margin: 0;
        min-width: 0;
        overflow-wrap: break-word;
      }

      .message-headline {
        font-weight: 500;
      }

      .message-preview {
        color: var(--mq-color-text-muted);
        font-family: var(--_mq-font-family-code);
        font-size: var(--_mq-font-size-tag);
        margin-block-start: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .message-summary.is-clamped {
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
      }

      .message-summary.is-expanded {
        max-height: 180px;
        overflow-y: auto;
        overscroll-behavior: contain;
      }

      .message-list {
        background: var(--_mq-surface-well);
        border: 1px solid var(--mq-color-border);
        border-radius: var(--mq-radius-small);
        font-family: var(--_mq-font-family-code);
        font-size: 12px;
        line-height: 1.5;
        list-style: none;
        margin: 8px 0 0;
        max-height: 180px;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 4px 10px;
      }

      .message-list li {
        overflow-wrap: break-word;
        padding: 4px 0;
      }

      .message-list li + li {
        border-block-start: 1px solid var(--mq-color-border);
      }

      .message-actions {
        align-items: center;
        display: flex;
        gap: 10px;
        margin-block-start: 4px;
      }

      .message-action {
        align-items: center;
        background: transparent;
        border: 0;
        border-radius: var(--mq-radius-small);
        color: var(--mq-color-text-muted);
        cursor: pointer;
        display: inline-flex;
        font: inherit;
        font-size: var(--_mq-font-size-tag);
        font-weight: 500;
        margin-inline-start: -6px;
        min-height: 24px;
        padding: 0 6px;
        transition:
          background-color 120ms ease,
          color 120ms ease;
      }

      .message-action + .message-action {
        margin-inline-start: 0;
      }

      @media (hover: hover) and (pointer: fine) {
        .message-action:hover {
          background: var(--mq-color-surface-hover);
          color: var(--mq-color-text);
        }
      }

      .message-action:focus-visible {
        outline: 2px solid var(--mq-color-accent);
        outline-offset: 1px;
      }

      .message-close {
        flex: none;
        margin: -4px -2px -4px 0;
      }

      .message .text-button {
        flex: none;
        height: 28px;
        margin-block: -2px;
        padding: 0 10px;
      }

      .phone-actions .message {
        background: color-mix(
          in srgb,
          var(--mq-color-danger) 8%,
          var(--mq-color-surface)
        );
        box-shadow: none;
        margin-block-start: var(--mq-space-2);
        width: 100%;
      }

      @media (forced-colors: active) {
        .message {
          border: 1px solid CanvasText;
        }
      }
    `,
  ];

  /**
   * The buttons to show, by name and separated by spaces. Without it, all of
   * them show. Names the Shell doesn't know are ignored.
   */
  declare actions: string | null | undefined;
  /** As on `<mailquilt-editor>`: `"floating"` (default) or `"docked"`. */
  declare chrome: MailquiltChrome | undefined;
  /** The Shell's own heading, `shell.email` in `strings`, when unset or empty. */
  declare heading: string | null | undefined;
  /** As on `<mailquilt-editor>`: active translation locale code, or `undefined` for the primary email. */
  get locale(): string | undefined {
    return this.#editor.locale;
  }

  set locale(value: string | undefined) {
    const previous = this.#editor.locale;
    this.#editor.locale = value;
    if (this.#editor.locale !== previous) {
      this.requestUpdate("locale", previous);
    }
  }
  /** As on `<mailquilt-editor>`: `"studio"` (default) or `"simple"`. */
  declare preset: MailquiltPreset | undefined;
  /** Where the email is kept in the browser. Without it, nothing is stored. */
  declare saveKey: string | null | undefined;
  /** As on `<mailquilt-editor>`, for the Shell's own parts too. */
  declare theme: MailquiltTheme | undefined;
  /** Optional BYO AI client forwarded to `<mailquilt-editor>`. */
  get ai(): HostAppProperties["ai"] {
    return this.#editor.ai;
  }

  set ai(value: HostAppProperties["ai"]) {
    this.#editor.ai = value;
  }
  /** Enables the opt-in sanitized HTML Block in the editor. Defaults to `false`. */
  declare allowHtmlBlock: HostAppProperties["allowHtmlBlock"];
  /** Enables Full HTML Mode (`HtmlDocument` split code editor view). Defaults to `false`. */
  declare allowHtmlMode: HostAppProperties["allowHtmlMode"];
  /** Translation locales offered in the topbar Locale switcher. */
  declare availableLocales: HostAppProperties["availableLocales"];
  /** Allowlist filtering and ordering Block types offered in the editor. */
  declare blocks: HostAppProperties["blocks"];
  /** Brand Check guardrails run in Check Mode with 1-click fixes. */
  declare brand: HostAppProperties["brand"];
  /** Shows the Protection (`Open | Design | All`) lock control in the Right Inspector. */
  declare canLock: HostAppProperties["canLock"];
  /** Allows editing and unlocking locked Rows and Blocks (`bypassLocks: true`). */
  declare canUnlock: HostAppProperties["canUnlock"];
  /** Optional async broken-link checker invoked from Check Mode. */
  get checkLinks(): HostAppProperties["checkLinks"] {
    return this.#editor.checkLinks;
  }

  set checkLinks(value: HostAppProperties["checkLinks"]) {
    this.#editor.checkLinks = value;
  }
  /** Optional sync or async custom host rules evaluated in Check Mode. */
  declare checkRules: HostAppProperties["checkRules"];
  /** Controls offline Can I email advisories ("Client notes") in Check Mode. Defaults to `true`. */
  declare compatibility: HostAppProperties["compatibility"];
  /** Host-registered Custom Block definitions merged over `BUILTIN_CUSTOM_BLOCKS`. */
  declare customBlocks: HostAppProperties["customBlocks"];
  /** Capability gates controlling Display Condition creation/operators and Repeating Row Loop creation. */
  declare dynamic: HostAppProperties["dynamic"];
  /** Host web fonts offered under "Your fonts" in Email style. */
  declare fonts: HostAppProperties["fonts"];
  /** Hides specific Email Inspector and HTML settings fields (`"preheader" | "language" | "direction" | "width"`). */
  declare hideEmailFields: HostAppProperties["hideEmailFields"];
  /** Hides the Email style sections in the Email Inspector when `true`. */
  declare hideEmailStyle: HostAppProperties["hideEmailStyle"];
  /** Hides the locale switcher in the top bar and phone menu when `true`. */
  declare hideLocaleSwitcher: HostAppProperties["hideLocaleSwitcher"];
  /** Hides the built-in top bar when `true`. */
  declare hideTopBar: HostAppProperties["hideTopBar"];
  /** Optional HTML → Blocks converter forwarded to `<mailquilt-editor>`. */
  get importHtml(): ImportHtmlHandler | undefined {
    return this.#editor.importHtml;
  }

  set importHtml(value: ImportHtmlHandler | undefined) {
    this.#editor.importHtml = value;
  }
  /** Host Media Library provider powering the built-in asset picker modal. */
  get media(): HostAppProperties["media"] {
    return this.#editor.media;
  }

  set media(value: HostAppProperties["media"]) {
    this.#editor.media = value;
  }
  /** Host Merge Tags offered in the editor and checked in Check Mode. */
  declare mergeTags: HostAppProperties["mergeTags"];
  /** ESP Merge Tag syntax (`"handlebars"`, `"liquid"`, `"jinja"`, `"mailchimp"`, or `{ open, close }`). */
  declare mergeTagSyntax: HostAppProperties["mergeTagSyntax"];
  /** Allowlist of editor Modes shown in the top bar (`"edit"`, `"check"`). */
  declare modes: HostAppProperties["modes"];
  /** Host-owned threaded review comments anchored to Email, Row, or Block IDs. */
  declare comments: HostAppProperties["comments"];
  /** Current signed-in user for comment attribution, delete permissions, and presence self-filtering. */
  declare currentUser: HostAppProperties["currentUser"];
  /** Callback invoked when the user creates a new review comment thread. */
  get createComment(): HostAppProperties["createComment"] {
    return this.#editor.createComment;
  }

  set createComment(value: HostAppProperties["createComment"]) {
    this.#editor.createComment = value;
  }
  /** Callback invoked when the user deletes a comment message or thread. */
  get deleteComment(): HostAppProperties["deleteComment"] {
    return this.#editor.deleteComment;
  }

  set deleteComment(value: HostAppProperties["deleteComment"]) {
    this.#editor.deleteComment = value;
  }
  /** Callback invoked when the user replies to an existing review comment thread. */
  get replyToComment(): HostAppProperties["replyToComment"] {
    return this.#editor.replyToComment;
  }

  set replyToComment(value: HostAppProperties["replyToComment"]) {
    this.#editor.replyToComment = value;
  }
  /** Callback invoked when the user resolves or reopens a review comment thread. */
  get resolveComment(): HostAppProperties["resolveComment"] {
    return this.#editor.resolveComment;
  }

  set resolveComment(value: HostAppProperties["resolveComment"]) {
    this.#editor.resolveComment = value;
  }
  /** Callback invoked when the user saves a Row to the Host app's Saved Rows library. */
  get saveRow(): HostAppProperties["saveRow"] {
    return this.#editor.saveRow;
  }

  set saveRow(value: HostAppProperties["saveRow"]) {
    this.#editor.saveRow = value;
  }
  /** Callback invoked when the user clicks "Update all" on a Synced Row instance. */
  get updateSyncedRow(): HostAppProperties["updateSyncedRow"] {
    return this.#editor.updateSyncedRow;
  }

  set updateSyncedRow(value: HostAppProperties["updateSyncedRow"]) {
    this.#editor.updateSyncedRow = value;
  }
  /** Optional Test Personas offered in Check Studio. */
  declare personas: HostAppProperties["personas"];
  /** Custom host image picker overriding the built-in Media Library modal. */
  get pickImage(): HostAppProperties["pickImage"] {
    return this.#editor.pickImage;
  }

  set pickImage(value: HostAppProperties["pickImage"]) {
    this.#editor.pickImage = value;
  }
  /** Host-owned fallback preheader used in Check Mode when the document's resolved preheader is empty. */
  declare preheader: HostAppProperties["preheader"];
  /** Live remote collaborators currently viewing or editing this email. */
  declare presence: HostAppProperties["presence"];
  /** Allowed editor layout presets (`"studio"`, `"simple"`). */
  declare presets: HostAppProperties["presets"];
  /** When `true`, disables all UI mutations without modifying the document. */
  declare readOnly: HostAppProperties["readOnly"];
  /** When `true`, Check Mode flags Merge Tags without fallback values. */
  declare requireMergeTagFallbacks: HostAppProperties["requireMergeTagFallbacks"];
  /** Optional ProseMirror plugin factory mounted on each Text and Heading Block view. */
  get richTextPlugins(): HostAppProperties["richTextPlugins"] {
    return this.#editor.richTextPlugins;
  }

  set richTextPlugins(value: HostAppProperties["richTextPlugins"]) {
    this.#editor.richTextPlugins = value;
  }
  /** Sender display name shown in Check Mode's inbox preview header. */
  declare sender: HostAppProperties["sender"];
  /** Ready-made Saved Rows offered in the Rows list `+` menu and Add panel. */
  declare savedRows: HostAppProperties["savedRows"];
  /** Ready-made Starter emails offered on the start screen when the email has zero Rows. */
  declare starterEmails: HostAppProperties["starterEmails"];
  /** Callback invoked by Check Mode's "Send a test" button with `{ html, text, subject }`. */
  get sendTest(): HostAppProperties["sendTest"] {
    return this.#editor.sendTest;
  }

  set sendTest(value: HostAppProperties["sendTest"]) {
    this.#editor.sendTest = value;
  }
  /** Base URL serving Social Block PNG icons instead of the default jsDelivr CDN. */
  declare socialIconsUrl: HostAppProperties["socialIconsUrl"];
  /** UI localization dictionary overriding default English `STRINGS` for both the Shell and `<mailquilt-editor>`. */
  declare strings: HostAppProperties["strings"];
  /** Subject line shown in Check Mode's inbox preview header and passed to `sendTest`. */
  declare subject: HostAppProperties["subject"];
  /** Image upload callback returning `{ url }` for Image Blocks, dropped files, and Video thumbnails. */
  get uploadImage(): HostAppProperties["uploadImage"] {
    return this.#editor.uploadImage;
  }

  set uploadImage(value: HostAppProperties["uploadImage"]) {
    this.#editor.uploadImage = value;
  }

  /** The Shell's own words, in the Host app's where it gives them. */
  readonly #text = createText(() => this.strings);
  /** Properties assigned onto `<mailquilt-shell>` before upgrade, flushed lazily once `#editor` exists. */
  #earlyProps: Map<string, unknown> | undefined;
  #editorInstance: MailquiltEditor | undefined;
  /** Lazily created so instantiating `MailquiltShell` in SSR/Node does not touch `document`. */
  get #editor(): MailquiltEditor {
    if (this.#editorInstance === undefined) {
      const editor = document.createElement("mailquilt-editor");
      this.#editorInstance = editor;
      // Forward editor CSS parts (excluding `frame`, which Shell owns).
      editor.setAttribute("exportparts", SHELL_EXPORTPARTS);
      setShellHtmlSwitchMenu(editor);
      onSuppressedChange(editor, (email) => this.#onSuppressedChange(email));
      editor.addEventListener("mq-change", ({ detail }) => {
        this.#keep(detail.document);
      });
      editor.addEventListener("mq-error", ({ detail }) => {
        if (!hasRefusedValue(editor)) {
          return;
        }
        this.#saveStatus = markRefused(this.#saveStatus);
        this.#showNotice("refused", (text) =>
          text("shell.cantOpen", { reason: detail.reason })
        );
      });
      this.#flushEarlyProps();
    }
    return this.#editorInstance;
  }

  #flushEarlyProps() {
    const captured = this.#earlyProps;
    if (!captured || captured.size === 0) {
      return;
    }
    this.#earlyProps = undefined;
    const record = this as unknown as Record<string, unknown>;
    for (const [name, value] of captured) {
      if (name === "value") {
        this.#hostSets(value);
      } else {
        record[name] = value;
      }
    }
  }
  /**
   * How the editor shows what isn't on the device being viewed: as the
   * person chose, or as they chose before where the Shell keeps it.
   */
  #notOnDevice: NotOnDevice = "fold";

  /** Sets how what isn't on the device shows, and keeps it where it can. */
  #chooseNotOnDevice(choice: NotOnDevice) {
    this.#notOnDevice = choice;
    this.#editor.notOnDevice = choice;
    // Never in place of an email kept under the same key.
    if (canStoreNotOnDevice(this.saveKey)) {
      writeNotOnDevice(browserStorage(), this.saveKey, choice);
    }
    this.requestUpdate();
  }
  readonly #body = createRef<HTMLElement>();
  readonly #fileInput = createRef<HTMLInputElement>();
  /** The menu that's open in the top bar, if any. */
  #openMenu: Menu | undefined;
  /** Document where the outside-press menu dismissal listener is attached. */
  #pointerdownDocument: Document | undefined;
  /**
   * Monotonic counter bumped on document/key changes, edits, imports, and
   * disconnects so stale async imports and exports bail out cleanly.
   */
  #documentGeneration = 0;
  /**
   * Where focus goes once the menus are drawn, with a ring only from the
   * keyboard, as a press doesn't focus the button first.
   */
  #menuFocus: { fromKeyboard: boolean; menu: Menu; to: MenuFocus } | undefined;
  /** Whether the top bar was last drawn with nothing in the email. */
  #drawnEmpty = true;
  /** Whether the top bar was last drawn for a Full HTML document. */
  #drawnHtml = false;
  /** The email to open is chosen at the first update, or earlier if asked for. */
  #opening: Opening = INITIAL_OPENING;
  /**
   * Gives the editor the height of the part the email scrolls in, for its side
   * panel. Made at the first render, as that's when there's a body to observe.
   */
  #bodyObserver: ResizeObserver | undefined;
  /** Watches direct host children so dynamic `slot="canvas-empty"` mounts re-render. */
  #slotObserver: MutationObserver | undefined;
  /** Persistence and refusal status flags for the current `save-key`. */
  #saveStatus: SaveStatusState = INITIAL_SAVE_STATUS;
  /**
   * What went wrong, until the next change, or until an import or export
   * works. Each has an ID, so the same notice again is a new alert and is
   * read out.
   */
  readonly #notices = new Map<NoticeOf, Notice>();
  #expandedNotice: number | undefined;
  #copiedNotice: number | undefined;
  #copyTimer: ReturnType<typeof setTimeout> | undefined;
  #noticeId = 0;

  constructor() {
    super();
    // Its header is outside <mailquilt-editor>, which takes or refuses the rest.
    const refuseOutsideEditor = (event: DragEvent) => {
      if (!event.composedPath().includes(this.#editor)) {
        refuseFiles(event);
      }
    };
    this.addEventListener("dragover", refuseOutsideEditor);
    this.addEventListener("drop", refuseOutsideEditor);
    // Capture without instantiating `#editor` so SSR/Node constructors never touch `document`.
    this.#earlyProps = capturePropertiesSetEarly(this, SHELL_EARLY_PROPERTIES);
  }

  get value(): EmailDocument | undefined {
    // Started early if need be, as for `exportHtml()`, so this is the email the
    // editor opens: with `save-key`, the saved one.
    this.#ensureOpened();
    return this.#editor.value;
  }

  /**
   * As on `<mailquilt-editor>`. With `save-key`, a saved email opens instead of the
   * host's first email. Until the host sets a different one, setting that
   * first email again leaves the open email as it is, saved or typed, as a
   * host that renders again does. While a saved email stands in, so do
   * setting nothing before the first email and that first email set late.
   */
  set value(value: unknown) {
    this.#hostSets(value);
  }

  /** As on `<mailquilt-editor>`, and also straight after `value` is set. */
  async exportHtml(options?: Parameters<MailquiltEditor["exportHtml"]>[0]) {
    this.#requireDocument();
    return await this.#editor.exportHtml(options);
  }

  /** As on `<mailquilt-editor>`, and also straight after `value` is set. */
  exportText(options?: Parameters<MailquiltEditor["exportText"]>[0]) {
    this.#requireDocument();
    return this.#editor.exportText(options);
  }

  /** As on `<mailquilt-editor>`, and also straight after `value` is set. */
  apply(command: Command, options?: ApplyOptions): ApplyResult {
    this.#ensureOpened();
    if (!this.#editor.value) {
      throw new Error("<mailquilt-shell> has no document");
    }
    return this.#editor.apply(command, options);
  }

  /** As on `<mailquilt-editor>`: validates and executes multiple Commands atomically as one undo step. */
  applyAll(
    commands: readonly Command[],
    options?: Pick<ApplyOptions, "bypassLocks">
  ): ApplyResult {
    this.#ensureOpened();
    if (!this.#editor.value) {
      throw new Error("<mailquilt-shell> has no document");
    }
    return this.#editor.applyAll(commands, options);
  }

  /** As on `<mailquilt-editor>`: applies an `HtmlCommand` when a Full HTML Mode document is open. */
  applyHtml(command: HtmlCommand, options?: HtmlApplyOptions): HtmlApplyResult {
    this.#ensureOpened();
    return this.#editor.applyHtml(command, options);
  }

  /** As on `<mailquilt-editor>`: whether a local step can be undone. */
  get canUndo(): boolean {
    this.#ensureOpened();
    return this.#editor.canUndo;
  }

  /** As on `<mailquilt-editor>`: whether an undone step can be redone. */
  get canRedo(): boolean {
    this.#ensureOpened();
    return this.#editor.canRedo;
  }

  /** As on `<mailquilt-editor>`: undoes the last local edit step. */
  undo(): boolean {
    this.#ensureOpened();
    return this.#editor.undo();
  }

  /** As on `<mailquilt-editor>`: redoes the last undone edit step. */
  redo(): boolean {
    this.#ensureOpened();
    return this.#editor.redo();
  }

  /** As on `<mailquilt-editor>`: returns the active Mode. */
  getMode(): Mode {
    this.#ensureOpened();
    return this.#editor.getMode();
  }

  /** As on `<mailquilt-editor>`: switches the active Mode. */
  setMode(mode: Mode): void {
    this.#ensureOpened();
    this.#editor.setMode(mode);
  }

  /** As on `<mailquilt-editor>`: returns the active Canvas preview device. */
  getDevice(): Device {
    this.#ensureOpened();
    return this.#editor.getDevice();
  }

  /** As on `<mailquilt-editor>`: sets the Canvas preview device. */
  setDevice(device: Device): void {
    this.#ensureOpened();
    this.#editor.setDevice(device);
  }

  /** As on `<mailquilt-editor>`: returns the active translation locale code. */
  getLocale(): string | undefined {
    this.#ensureOpened();
    return this.#editor.getLocale();
  }

  /** As on `<mailquilt-editor>`: sets the active translation locale code. */
  setLocale(locale: string | undefined): void {
    this.#ensureOpened();
    this.#editor.setLocale(locale);
  }

  /** As on `<mailquilt-editor>`: returns the active layout preset. */
  getPreset(): MailquiltPreset {
    this.#ensureOpened();
    return this.#editor.getPreset();
  }

  /** As on `<mailquilt-editor>`: switches the active layout preset. */
  setPreset(preset: MailquiltPreset): void {
    this.#ensureOpened();
    this.#editor.setPreset(preset);
  }

  /** As on `<mailquilt-editor>`: opens the Rows drawer or phone Rows sheet. */
  openRows(): void {
    this.#ensureOpened();
    this.#editor.openRows();
  }

  /** As on `<mailquilt-editor>`: closes the Rows drawer or phone sheet. */
  closeRows(): void {
    this.#ensureOpened();
    this.#editor.closeRows();
  }

  /** As on `<mailquilt-editor>`: opens the Inspector drawer or phone More sheet. */
  openInspector(): void {
    this.#ensureOpened();
    this.#editor.openInspector();
  }

  /** As on `<mailquilt-editor>`: opens the Add panel or phone Add sheet. */
  openAddPanel(): void {
    this.#ensureOpened();
    this.#editor.openAddPanel();
  }

  /** As on `<mailquilt-editor>`: closes the Add panel if open. */
  closeAddPanel(): void {
    this.#editor.closeAddPanel();
  }

  /** As on `<mailquilt-editor>`: opens the AI command bar when configured. */
  openAi(): void {
    this.#ensureOpened();
    this.#editor.openAi();
  }

  /** As on `<mailquilt-editor>`: closes the AI command bar if open. */
  closeAi(): void {
    this.#editor.closeAi();
  }

  /** As on `<mailquilt-editor>`: opens the review Comments panel when enabled. */
  openComments(): void {
    this.#ensureOpened();
    this.#editor.openComments();
  }

  /** As on `<mailquilt-editor>`: closes the review Comments panel if open. */
  closeComments(): void {
    this.#editor.closeComments();
  }

  /** As on `<mailquilt-editor>`: opens the Blocks ↔ Full HTML switch dialog. */
  openHtmlSwitch(): void {
    this.#ensureOpened();
    this.#editor.openHtmlSwitch();
  }

  /** As on `<mailquilt-editor>`: exits inline text editing. */
  exitTextEditing(): void {
    this.#editor.exitTextEditing();
  }

  /**
   * Focuses the first visible, enabled, tabbable control inside the Shell or
   * its inner `<mailquilt-editor>` Shadow DOM. Returns `false` if none exists.
   */
  focusFirst(): boolean {
    if (!(this.isConnected && this.shadowRoot)) {
      return false;
    }
    return focusBoundaryElement(this.shadowRoot, "first");
  }

  /**
   * Focuses the last visible, enabled, tabbable control inside the Shell or
   * its inner `<mailquilt-editor>` Shadow DOM. Returns `false` if none exists.
   */
  focusLast(): boolean {
    if (!(this.isConnected && this.shadowRoot)) {
      return false;
    }
    return focusBoundaryElement(this.shadowRoot, "last");
  }

  /** As on `<mailquilt-editor>`: applies remote Operations without touching local undo history. */
  applyRemote(
    operations: readonly Operation[] | readonly HtmlOperation[]
  ): ApplyRemoteResult {
    this.#ensureOpened();
    return this.#editor.applyRemote(operations);
  }

  /** As on `<mailquilt-editor>`: sets or clears one remote collaborator's live presence. */
  setPresence(
    userId: string,
    state: Omit<CollaboratorPresence, "userId"> | null
  ): void {
    this.#editor.setPresence(userId, state);
  }

  /** As on `<mailquilt-editor>`: clears all imperatively set collaborator presence entries. */
  clearPresence(): void {
    this.#editor.clearPresence();
  }

  /** As on `<mailquilt-editor>`, and also straight after `value` is set. */
  select(target: SelectionTarget | null): void {
    this.#ensureOpened();
    this.#editor.select(target);
  }

  /** As on `<mailquilt-editor>`, and also straight after `value` is set. */
  getSelection(): SelectionTarget | null {
    this.#ensureOpened();
    return this.#editor.getSelection();
  }

  /** As on `<mailquilt-editor>`. Survives new `value` loads and JSON imports. */
  subscribeOperations(
    listener: (operations: readonly Operation[], meta: ChangeMeta) => void
  ): () => void {
    return this.#editor.subscribeOperations(listener);
  }

  /** As on `<mailquilt-editor>`. Streams `HtmlOperation`s in Full HTML Mode. */
  subscribeHtmlOperations(
    listener: (operations: readonly HtmlOperation[], meta: ChangeMeta) => void
  ): () => void {
    return this.#editor.subscribeHtmlOperations(listener);
  }

  override connectedCallback() {
    super.connectedCallback();
    // Flush early-set callbacks/value once attached to a browser document.
    void this.#editor;
    this.#observeBody();
    if (typeof MutationObserver !== "undefined" && !this.#slotObserver) {
      this.#slotObserver = new MutationObserver(() => {
        this.requestUpdate();
      });
      this.#slotObserver.observe(this, { childList: true });
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#documentGeneration += 1;
    this.#bodyObserver?.disconnect();
    this.#slotObserver?.disconnect();
    this.#slotObserver = undefined;
    if (this.#copyTimer !== undefined) {
      clearTimeout(this.#copyTimer);
      this.#copyTimer = undefined;
    }
    this.#closeMenu();
  }

  protected override async getUpdateComplete(): Promise<boolean> {
    const result = await super.getUpdateComplete();
    if (this.#editorInstance) {
      await this.#editorInstance.updateComplete;
    }
    return result;
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    this.#syncEditorProps(changed);
    this.#openSaved();
  }

  protected override firstUpdated() {
    this.#observeBody();
  }

  /**
   * The Shell's parts of the top bar and its messages go in the editor's
   * slots. They're in the Shell's shadow root, so its styles and parts reach
   * them.
   */
  protected override updated() {
    const first = this.#editor.childElementCount === 0;
    render(this.#renderSlotted(), this.#editor, { host: this });
    // With no email, the editor draws its top bar only once these are in it.
    if (first) {
      this.#editor.requestUpdate();
    }
    const focus = this.#menuFocus;
    this.#menuFocus = undefined;
    if (focus) {
      const button =
        this.renderRoot.querySelector<HTMLElement>(`#${focus.menu}-button`) ??
        this.renderRoot.querySelector<HTMLElement>("#more-button") ??
        this.#editor;
      const items = [
        ...this.renderRoot.querySelectorAll<HTMLElement>(
          `#${focus.menu}-menu [role^="menuitem"]`
        ),
      ];
      const to = { button, first: items[0], last: items.at(-1) }[focus.to];
      to?.focus({ focusVisible: focus.fromKeyboard });
    }
  }

  protected override render() {
    const language = this.#text("language");
    const uiDir = isRtlLanguage(language) ? "rtl" : "ltr";
    return html`
      <div
        class="ui frame shell"
        dir=${uiDir}
        lang=${language}
        part="frame"
        @keydown=${this.#onKeydown}
      >
        <div class="body thin-scrollbar" data-testid="body" ${ref(this.#body)}>
          ${this.#editor}
        </div>
      </div>
    `;
  }

  /** The heading's text, language and direction, shared by top bar and phone menu. */
  #heading() {
    return {
      dir: this.heading ? ("auto" as const) : nothing,
      label: this.heading || this.#text("shell.email"),
      lang: this.heading ? nothing : this.#text("language"),
    };
  }

  /** Save status in the Shell's UI language, shared by top bar and phone menu. */
  #renderStatus(part?: "status") {
    const badge = saveStatusBadge(this.#saveStatus, this.saveKey);
    if (!badge) {
      return nothing;
    }
    const failed = badge === "not-saved";
    return html`
      <span
        class="status"
        lang=${this.#text("language")}
        part=${part ?? nothing}
        ?data-failed=${failed}
      >
        ${this.#text(failed ? "shell.notSaved" : "shell.saved")}
      </span>
    `;
  }

  /** The email's name and save status, Export and ⋯, and the messages. */
  #renderSlotted() {
    const visibleActions = parseShellActions(this.actions, this.readOnly);
    const shows = (action: ShellAction) => visibleActions.includes(action);
    const text = this.#text;
    const language = text("language");
    const isEmpty = isDocumentEmpty(this.#editor.value);
    const isHtml = Boolean(
      this.#editor.value && isHtmlDocument(this.#editor.value)
    );
    this.#drawnEmpty = isEmpty;
    this.#drawnHtml = isHtml;
    const cantSave = text(cantSaveStringId(visibleActions));
    const exports: MenuItem[] = [
      {
        action: "export-html" as const,
        help: text("shell.exportHtmlHelp"),
        icon: ICONS.code,
        label: text("shell.exportHtml"),
        run: this.#exportHtmlFile,
      },
      {
        action: "export-json" as const,
        help: text("shell.exportJsonHelp"),
        icon: ICONS.file,
        label: text("shell.exportJson"),
        run: this.#exportJson,
      },
    ].filter(({ action }) => shows(action));
    if (this.#openMenu === "export" && (isEmpty || exports.length === 0)) {
      const hadFocus = this.#anchorHasFocus("export");
      this.#clearOpenMenu();
      if (hadFocus) {
        this.#menuFocus = {
          fromKeyboard: false,
          menu: exports.length > 0 ? "export" : "more",
          to: "button",
        };
      }
    }

    const heading = this.#heading();
    const hasCustomEmpty =
      this.querySelector(':scope > [slot="canvas-empty"]') !== null;
    return html`
      <slot name="header-start" slot="header-start"></slot>
      <slot name="header-end" slot="header-end"></slot>
      <slot name="inspector-start" slot="inspector-start"></slot>
      <slot name="inspector-end" slot="inspector-end"></slot>
      <slot name="left-rail-end" slot="left-rail-end"></slot>
      ${
        hasCustomEmpty
          ? html`<slot name="canvas-empty" slot="canvas-empty"></slot>`
          : nothing
      }
      <div class="ui bar-start" slot="top-bar-start">
        <!--
          A heading the host sets is in the host page's language, and takes
          its direction from its own text, as the Shell is left to right.
        -->
        <h2
          class="heading"
          dir=${heading.dir}
          lang=${heading.lang}
          part="heading"
        >
          ${heading.label}
        </h2>
        ${this.#renderStatus("status")}
        <span aria-hidden="true" class="divider"></span>
      </div>
      <div
        class="ui bar-end"
        lang=${language}
        part="actions"
        slot="top-bar-end"
      >
        ${this.#renderMenu(
          "more",
          {
            className: "icon-button",
            content: ICONS.more,
            label: text("shell.more"),
            tooltip: text("shell.more"),
          },
          [
            {
              heading: text("shell.notOnDevice"),
              items: NOT_ON_DEVICE.map((choice) => ({
                action: choice,
                checked: this.#notOnDevice === choice,
                help: text(`shell.${choice}Help`),
                icon: ICONS.check,
                label: text(`shell.${choice}`),
                run: () => this.#chooseNotOnDevice(choice),
              })),
            },
            ...(() => {
              const items: MenuItem[] = [];
              if (
                this.allowHtmlMode &&
                !this.readOnly &&
                this.#editor.value !== undefined &&
                !isHtml
              ) {
                items.push({
                  action: "switch-to-html",
                  icon: ICONS.code,
                  label: text("htmlMode.switchToHtmlTip"),
                  run: () => this.openHtmlSwitch(),
                });
              }
              if (shows("import-json")) {
                items.push({
                  action: "import-json",
                  icon: ICONS.import,
                  label: text("shell.importJson"),
                  run: this.#chooseFile,
                });
              }
              return items.length > 0 ? [{ items }] : [];
            })(),
          ]
        )}
        ${
          exports.length > 0
            ? this.#renderMenu(
                "export",
                {
                  className: "text-button primary export",
                  content: html`
                    ${ICONS.export}<span>${text("shell.export")}</span>
                    ${ICONS.chevronDown}
                  `,
                  off: isEmpty,
                  part: "export",
                  tooltip: isEmpty
                    ? emptyEmailText(this.strings, text)
                    : undefined,
                },
                [{ items: exports }]
              )
            : nothing
        }
        ${
          shows("import-json")
            ? html`
                <input
                  accept=".json,application/json"
                  data-testid="file-input"
                  hidden
                  type="file"
                  ${ref(this.#fileInput)}
                  @change=${this.#importJson}
                />
              `
            : nothing
        }
      </div>
      ${this.#renderPhoneMenu(exports, shows("import-json"), isEmpty)}
      <div
        class="ui messages"
        data-place=${place("shellControls")}
        lang=${language}
        part="messages"
        slot="messages"
      >
        ${
          this.#saveStatus.cantSave
            ? html`
                <div class="message" part="message">
                  <div class="message-head">
                    ${ICONS.alert}
                    <div class="message-content can-wrap">
                      <p class="message-summary" role="alert">${cantSave}</p>
                      ${
                        shows("export-json")
                          ? html`
                              <button
                                class="text-button"
                                type="button"
                                @click=${this.#exportJson}
                              >
                                ${text("shell.exportJsonNow")}
                              </button>
                            `
                          : nothing
                      }
                    </div>
                  </div>
                </div>
              `
            : nothing
        }
        ${this.#renderNotices([...this.#notices.entries()])}
      </div>
    `;
  }

  #renderNotices(notices: [NoticeOf, Notice][]) {
    const text = this.#text;
    return repeat(
      notices,
      ([, { id }]) => id,
      ([of, { id, words }]) => {
        const fullText = words(text);
        const parsed = parseNotice(fullText);
        const expanded = parsed.long && this.#expandedNotice === id;
        const multiItem = parsed.items.length > 1;
        let summaryClass = "message-summary";
        if (multiItem) {
          summaryClass = "message-summary visually-hidden";
        } else if (expanded) {
          summaryClass = "message-summary is-expanded";
        } else if (parsed.long) {
          summaryClass = "message-summary is-clamped";
        }
        return html`
          <div
            class=${expanded ? "message is-expanded" : "message"}
            part="message"
          >
            <div class="message-head">
              ${ICONS.alert}
              <div class="message-content">
                <p class=${summaryClass} role="alert">${fullText}</p>
                ${
                  multiItem
                    ? html`
                        <p class="message-headline">${parsed.lead}</p>
                        ${
                          expanded
                            ? html`
                                <ul class="message-list">
                                  ${parsed.items.map(
                                    (item) => html`<li>${item}</li>`
                                  )}
                                </ul>
                              `
                            : html`
                                <p class="message-preview">
                                  ${parsed.items[0]}
                                </p>
                              `
                        }
                      `
                    : nothing
                }
                ${
                  parsed.long
                    ? html`
                        <div class="message-actions">
                          <button
                            aria-expanded=${String(expanded)}
                            class="message-action"
                            type="button"
                            @click=${() => this.#toggleNoticeDetails(id)}
                          >
                            ${
                              expanded
                                ? text("shell.hideDetails")
                                : text("shell.showDetails")
                            }
                          </button>
                          ${
                            expanded
                              ? html`
                                  <button
                                    class="message-action"
                                    type="button"
                                    @click=${() =>
                                      this.#copyNotice(id, fullText)}
                                  >
                                    ${
                                      this.#copiedNotice === id
                                        ? text("check.copied")
                                        : text("more.copy")
                                    }
                                  </button>
                                `
                              : nothing
                          }
                        </div>
                      `
                    : nothing
                }
              </div>
              <button
                aria-label=${text("bar.close")}
                class="icon-button message-close"
                data-action="dismiss-message"
                data-tooltip=${text("bar.close")}
                type="button"
                @click=${({ currentTarget }: MouseEvent) =>
                  this.#dismissNotice(of, currentTarget as HTMLElement)}
              >
                ${ICONS.close}
              </button>
            </div>
          </div>
        `;
      }
    );
  }

  /**
   * On a phone, the Shell's pieces of the editor's menu, which the editor
   * shows only there: the name and save status, how what's not on this
   * device shows, and Export and Import.
   */
  #renderPhoneMenu(exports: MenuItem[], imports: boolean, isEmpty: boolean) {
    const text = this.#text;
    const language = text("language");
    const heading = this.#heading();
    return html`
      <span
        class="ui phone-title"
        data-testid="phone-menu-title"
        slot="phone-menu-title"
      >
        <span dir=${heading.dir} lang=${heading.lang}>${heading.label}</span>
        ${this.#renderStatus()}
      </span>
      <div
        class="ui phone-view"
        data-place=${place("shellControls")}
        lang=${language}
        slot="phone-menu-view"
      >
        <p class="phone-heading" id="phone-not-on-device">
          ${text("shell.notOnDevice")}
        </p>
        <div
          aria-labelledby="phone-not-on-device"
          class="segments sheet-choices"
          role="group"
        >
          ${NOT_ON_DEVICE.map(
            (choice) => html`
              <button
                aria-pressed=${this.#notOnDevice === choice ? "true" : "false"}
                class="segment"
                type="button"
                @click=${() => this.#chooseNotOnDevice(choice)}
              >
                ${text(`shell.${choice}`)}
              </button>
            `
          )}
        </div>
      </div>
      ${
        exports.length > 0 || imports
          ? html`<div
              class="ui phone-actions"
              data-place=${place("shellControls")}
              lang=${language}
              slot="phone-menu-actions"
            >
              <hr />
              ${exports.map(
                ({ action, label, run }) => html`
                  <button
                    aria-describedby=${isEmpty ? "phone-export-off" : nothing}
                    aria-disabled=${isEmpty ? "true" : nothing}
                    class="sheet-item"
                    data-action=${`phone-${action}`}
                    data-tooltip=${isEmpty ? emptyEmailText(this.strings, text) : nothing}
                    type="button"
                    @click=${() => {
                      if (!isEmpty) {
                        void run();
                      }
                    }}
                  >
                    ${ICONS.export}<span
                      >${text("shell.exportFile", { file: label })}</span
                    >
                  </button>
                `
              )}
              ${
                isEmpty && exports.length > 0
                  ? html`<span class="visually-hidden" id="phone-export-off">
                      ${emptyEmailText(this.strings, text)}
                    </span>`
                  : nothing
              }
              ${
                imports
                  ? html`<button
                      class="sheet-item"
                      data-action="phone-import-json"
                      type="button"
                      @click=${this.#chooseFile}
                    >
                      ${ICONS.import}<span>${text("shell.importJson")}</span>
                    </button>`
                  : nothing
              }
              ${this.#renderNotices(
                // Here too, as the page behind the open menu is inert.
                (["export", "import"] as const).flatMap((of) => {
                  const notice = this.#notices.get(of);
                  return notice ? ([[of, notice]] as [NoticeOf, Notice][]) : [];
                })
              )}
            </div>`
          : nothing
      }
    `;
  }

  /**
   * A menu button, and its menu while it's open. Arrow keys go along the
   * items, Escape closes it and goes back to its button, and focus leaving it
   * closes it.
   */
  #renderMenu(
    menu: Menu,
    button: {
      className: string;
      content: TemplateResult;
      /** For a button without words. */
      label?: string;
      /** With nothing in the email, it's off and says so. */
      off?: boolean;
      part?: string;
      tooltip?: string;
    },
    sections: readonly MenuSection[]
  ) {
    const open = this.#openMenu === menu;
    const why = button.off ? button.tooltip : undefined;
    const whyId = `${menu}-off`;
    const menuStatePlace = open ? "shellMenuButtonOpen" : "shellMenuButton";
    const buttonPlace = button.off ? "shellControls" : menuStatePlace;
    return html`
      <div
        class="menu-anchor"
        data-menu=${menu}
        id=${`${menu}-anchor`}
        @focusout=${this.#onMenuFocusout}
        @mousedown=${keepFocus}
      >
        <button
          aria-controls=${`${menu}-menu`}
          aria-describedby=${why ? whyId : nothing}
          aria-disabled=${button.off ? "true" : nothing}
          aria-expanded=${open ? "true" : "false"}
          aria-haspopup="menu"
          aria-label=${button.label ?? nothing}
          class=${button.className}
          data-place=${place(buttonPlace)}
          data-tooltip=${button.tooltip ?? nothing}
          id=${`${menu}-button`}
          part=${button.part ?? nothing}
          type="button"
          @click=${({ detail }: MouseEvent) => {
            if (!button.off) {
              this.#toggleMenu(menu, "first", detail === 0);
            }
          }}
        >
          ${button.content}
        </button>
        ${
          why
            ? html`<span class="visually-hidden" id=${whyId}>${why}</span>`
            : nothing
        }
        <div
          aria-labelledby=${`${menu}-button`}
          class="menu"
          data-place=${place("shellMenu")}
          id=${`${menu}-menu`}
          role="menu"
          ?hidden=${!open}
        >
          ${sections.map(
            ({ heading, items }, index) => html`
              ${
                index > 0
                  ? html`<div class="menu-separator" role="separator"></div>`
                  : nothing
              }
              <div
                aria-labelledby=${heading ? `${menu}-heading-${index}` : nothing}
                class="menu-group"
                role="group"
              >
                ${
                  heading
                    ? html`<p
                        class="menu-heading"
                        id=${`${menu}-heading-${index}`}
                      >
                        ${heading}
                      </p>`
                    : nothing
                }
                ${items.map((item) => this.#renderMenuItem(item))}
              </div>
            `
          )}
        </div>
      </div>
    `;
  }

  /**
   * One of a menu's items. A group's choice is checked while it's chosen,
   * with a check in place of an icon.
   */
  #renderMenuItem({ action, checked, help, icon, label, run }: MenuItem) {
    return html`
      <button
        aria-checked=${checked === undefined ? nothing : String(checked)}
        class="menu-item"
        part=${
          checked === undefined && action !== "switch-to-html"
            ? action
            : nothing
        }
        role=${checked === undefined ? "menuitem" : "menuitemradio"}
        tabindex="-1"
        type="button"
        @click=${({ detail }: MouseEvent) => {
          if (action === "switch-to-html") {
            this.#closeMenu();
          } else {
            this.#closeMenu("button", detail === 0);
          }
          run();
        }}
      >
        ${
          checked === false
            ? html`<span aria-hidden="true" class="icon"></span>`
            : icon
        }
        <!-- Named by both, as the name has to hold what's shown. -->
        <span>
          <span class="menu-label">${label}</span>
          ${help ? html`<span class="menu-help">${help}</span>` : nothing}
        </span>
      </button>
    `;
  }

  /** Opens a menu with focus on its first item, or closes it. */
  #toggleMenu(menu: Menu, to: MenuFocus, fromKeyboard: boolean) {
    if (this.#openMenu === menu) {
      this.#closeMenu("button", fromKeyboard);
      return;
    }
    this.#openMenu = menu;
    this.#menuFocus = { fromKeyboard, menu, to };
    this.#listenOutsidePointerdown();
    this.requestUpdate();
  }

  /** Clears open menu state and detaches the outside-press listener. */
  #clearOpenMenu() {
    const menu = this.#openMenu;
    this.#openMenu = undefined;
    if (menu && this.#menuFocus?.menu === menu) {
      this.#menuFocus = undefined;
    }
    this.#pointerdownDocument?.removeEventListener(
      "pointerdown",
      this.#onDocumentPointerdown,
      { capture: true }
    );
    this.#pointerdownDocument = undefined;
  }

  /** Closes the open menu, and moves focus back to its button if asked. */
  #closeMenu(focus?: "button", fromKeyboard = true) {
    const menu = this.#openMenu;
    if (menu === undefined) {
      return;
    }
    this.#clearOpenMenu();
    if (focus) {
      this.#menuFocus = { fromKeyboard, menu, to: focus };
    }
    this.requestUpdate();
  }

  #listenOutsidePointerdown() {
    if (this.#pointerdownDocument === this.ownerDocument) {
      return;
    }
    this.#pointerdownDocument?.removeEventListener(
      "pointerdown",
      this.#onDocumentPointerdown,
      { capture: true }
    );
    this.#pointerdownDocument = this.ownerDocument;
    this.#pointerdownDocument.addEventListener(
      "pointerdown",
      this.#onDocumentPointerdown,
      { capture: true }
    );
  }

  /** Whether focus is currently inside the given menu's button or items. */
  #anchorHasFocus(menu: Menu) {
    const active = this.shadowRoot?.activeElement;
    return Boolean(
      active &&
      this.renderRoot.querySelector(`#${menu}-anchor`)?.contains(active)
    );
  }

  /**
   * A press outside the open menu's anchor closes it, including presses on
   * controls that keep focus where it is (such as Selection bar space or a
   * disabled Export button). Moving focus to the trigger before the menu hides
   * avoids dropping focus to document.body when the press prevents default,
   * while letting normal focusable targets still take focus on mousedown.
   */
  readonly #onDocumentPointerdown = (event: PointerEvent) => {
    const menu = this.#openMenu;
    if (menu === undefined) {
      return;
    }
    const anchor = this.renderRoot.querySelector(`#${menu}-anchor`);
    if (!(anchor && event.composedPath().includes(anchor))) {
      if (this.#anchorHasFocus(menu)) {
        this.renderRoot
          .querySelector<HTMLElement>(`#${menu}-button`)
          ?.focus({ focusVisible: false, preventScroll: true });
      }
      this.#closeMenu();
    }
  };

  /**
   * Focus leaving a menu and its button closes it, such as with Tab, or a
   * press anywhere else, which takes focus from the item that has it.
   */
  readonly #onMenuFocusout = ({ currentTarget, relatedTarget }: FocusEvent) => {
    const anchor = currentTarget as HTMLElement;
    // Only its own menu, as focus leaves one menu's button for another's.
    if (
      anchor.dataset.menu === this.#openMenu &&
      !(relatedTarget instanceof Node && anchor.contains(relatedTarget))
    ) {
      this.#closeMenu();
    }
  };

  /** Answers keys in the Shell's own menus and controls from the shared key map. */
  readonly #onKeydown = (event: KeyboardEvent) => {
    const { target } = event;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const scope = placeOf(target, hasShellKeys);
    const binding = scope && keyFor(scope, event);
    if (!binding) {
      return;
    }
    claim(event, binding);
    if (binding.action === "keepPage") {
      return;
    }
    if (binding.action === "closeMenu") {
      this.#closeMenu("button");
      return;
    }
    const anchor = target.closest<HTMLElement>("[data-menu]");
    const menu = anchor?.dataset.menu as Menu | undefined;
    if (!(anchor && menu)) {
      return;
    }
    const items = [
      ...anchor.querySelectorAll<HTMLElement>('[role^="menuitem"]'),
    ];
    if (scope === "shellMenuButton") {
      this.#toggleMenu(
        menu,
        binding.action === "firstButton" ? "first" : "last",
        true
      );
      return;
    }
    if (scope === "shellMenuButtonOpen") {
      (binding.action === "firstButton" ? items[0] : items.at(-1))?.focus();
      return;
    }
    const index = items.indexOf(target);
    if (index === -1) {
      return;
    }
    const last = items.length - 1;
    const next: Partial<Record<Action, HTMLElement | undefined>> = {
      firstButton: items[0],
      lastButton: items[last],
      nextButton: items[index === last ? 0 : index + 1],
      previousButton: items[index === 0 ? last : index - 1],
    };
    next[binding.action]?.focus();
  };

  /** Forwards Shell host properties to the inner `<mailquilt-editor>`. */
  #syncEditorProps(changed?: PropertyValues<this>) {
    for (const name of HOST_APP_PROPERTIES) {
      if (!changed || changed.has(name)) {
        Object.assign(this.#editor, { [name]: this[name] });
      }
    }
    // The tokens reach the editor anyway, as it inherits them, but what it
    // draws from its own theme, such as a color swatch's edge, needs this.
    if (!changed || changed.has("theme")) {
      this.#editor.theme = this.theme;
    }
    if (!changed || changed.has("chrome")) {
      this.#editor.chrome = this.chrome;
    }
    if (!changed || changed.has("preset")) {
      this.#editor.preset = this.preset;
    }
  }

  /** Starts the Shell early if a caller reads or exports before the first update. */
  #ensureOpened() {
    void this.#editor;
    this.#syncEditorProps();
    if (this.#opening.state === "waiting") {
      this.#openSaved();
    }
  }

  /** Starts the Shell early if needed and ensures there is a document to export. */
  #requireDocument() {
    this.#ensureOpened();
    if (!this.#editor.value) {
      throw new Error("<mailquilt-shell> has no document to export");
    }
  }

  /** Until the first update, the host's `value` waits for `#openSaved()`. */
  #hostSets(value: unknown) {
    const shown = this.#editor.value;
    const plan = planHostValue(this.#opening, value, shown);
    this.#opening = plan.opening;
    if (!plan.apply) {
      return;
    }
    this.#editor.value = value;
    if (plan.bumpGeneration) {
      this.#documentGeneration += 1;
    }
    this.#saveStatus = reconcileSaveStatusAfterHostValue(this.#saveStatus, {
      editorValue: this.#editor.value,
      previousEditorValue: shown,
      refused: hasRefusedValue(this.#editor),
      saveKey: this.saveKey,
    });
    // Export is off with nothing in the email.
    this.requestUpdate();
  }

  /**
   * The email saved under `save-key` opens instead of the host's `value`, if
   * it can: at the first update, or before it when `value` or `exportHtml()`
   * needs the email, and when `save-key` changes.
   */
  #openSaved() {
    const outcome = openSavedForKey({
      getStorage: browserStorage,
      hasRefused: hasRefusedValue(this.#editor),
      opening: this.#opening,
      saveKey: this.saveKey,
      status: this.#saveStatus,
    });
    if (!outcome.changed) {
      return;
    }
    this.#documentGeneration += 1;
    if (outcome.notOnDevice) {
      this.#notOnDevice = outcome.notOnDevice;
    }
    this.#editor.notOnDevice = this.#notOnDevice;
    this.#notices.delete("saved");
    this.#saveStatus = outcome.status;
    this.#opening = outcome.opening;
    if (outcome.savedUnread) {
      const { savedUnread } = outcome;
      this.#showNotice("saved", (text) =>
        text("shell.cantOpenSaved", { reason: reasonOf(savedUnread, text) })
      );
    }
    if (outcome.editorValue.set) {
      this.#editor.value = outcome.editorValue.value;
    }
  }

  /** Once rendered, and again whenever the Shell is put back on the page. */
  #observeBody() {
    const body = this.#body.value;
    if (body) {
      this.#bodyObserver ??= new ResizeObserver(([entry]) => {
        this.#editor.style.setProperty(
          "--_mq-visible-height",
          `${entry?.target.clientHeight ?? 0}px`
        );
      });
      this.#bodyObserver.observe(body);
    }
  }

  /** Clears ordinary notices and refreshes Export when emptiness changes. */
  #afterChange(email: EmailDocument) {
    this.#documentGeneration += 1;
    let update =
      isDocumentEmpty(email) !== this.#drawnEmpty ||
      isHtmlDocument(email) !== this.#drawnHtml;
    // Only when there are any, as this runs on every keystroke.
    if (this.#notices.size > 0) {
      this.#notices.clear();
      update = true;
    }
    if (update) {
      this.requestUpdate();
    }
  }

  /** Updates local UI state when an edit's `mq-change` was withheld after a refusal. */
  #onSuppressedChange(email: EmailDocument) {
    const result = markSuppressedChange(this.#saveStatus, this.saveKey);
    this.#saveStatus = result.status;
    if (result.statusChanged) {
      this.requestUpdate();
    }
    this.#afterChange(email);
  }

  /** Saves a changed email, which also answers whatever went wrong before it. */
  #keep(email: EmailDocument) {
    const result = persistEmail(
      this.#saveStatus,
      this.saveKey,
      email,
      browserStorage
    );
    this.#saveStatus = result.status;
    if (result.statusChanged) {
      this.requestUpdate();
    }
    this.#afterChange(email);
  }

  /**
   * Always renders, so the same notice again is read out again. `words` are
   * made at each render, so they follow a change to `strings`.
   */
  #showNotice(of: NoticeOf, words: (text: Text) => string) {
    const previous = this.#notices.get(of);
    if (previous && this.#expandedNotice === previous.id) {
      this.#expandedNotice = undefined;
    }
    this.#noticeId += 1;
    this.#notices.set(of, { id: this.#noticeId, words });
    this.requestUpdate();
  }

  #clearNotice(of: NoticeOf) {
    const existing = this.#notices.get(of);
    if (!existing) {
      return;
    }
    this.#notices.delete(of);
    if (this.#expandedNotice === existing.id) {
      this.#expandedNotice = undefined;
    }
    if (this.#copiedNotice === existing.id) {
      this.#copiedNotice = undefined;
    }
    this.requestUpdate();
  }

  async #dismissNotice(of: NoticeOf, button: HTMLElement) {
    const active = this.shadowRoot?.activeElement ?? null;
    const hadFocus =
      active === button ||
      Boolean(active && button.closest(".message")?.contains(active));
    this.#clearNotice(of);
    if (!hadFocus) {
      return;
    }
    await this.updateComplete;
    if (!this.isConnected) {
      return;
    }
    const next = this.shadowRoot?.querySelector<HTMLElement>(
      ".messages .message button:not(:disabled)"
    );
    if (next) {
      next.focus();
      return;
    }
    this.#editor.shadowRoot
      ?.querySelector<HTMLElement>(".app")
      ?.focus({ preventScroll: true });
  }

  #toggleNoticeDetails(id: number) {
    this.#expandedNotice = this.#expandedNotice === id ? undefined : id;
    this.requestUpdate();
  }

  async #copyNotice(id: number, text: string) {
    if (!navigator.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard denial; the details remain selectable in the list.
      return;
    }
    if (!this.isConnected) {
      return;
    }
    this.#copiedNotice = id;
    if (this.#copyTimer !== undefined) {
      clearTimeout(this.#copyTimer);
    }
    this.#copyTimer = setTimeout(() => {
      this.#copyTimer = undefined;
      if (this.#copiedNotice === id) {
        this.#copiedNotice = undefined;
        this.requestUpdate();
      }
    }, 1800);
    this.requestUpdate();
  }

  readonly #exportHtmlFile = async () => {
    if (!this.value) {
      this.#showNotice("export", (text) => text("shell.nothingToExport"));
      return;
    }
    const generation = this.#documentGeneration;
    try {
      const exported = await this.exportHtml();
      if (
        !isAsyncExportCurrent(
          generation,
          this.#documentGeneration,
          this.isConnected
        )
      ) {
        return;
      }
      downloadFile("email.html", "text/html", exported);
      this.#clearNotice("export");
    } catch (error) {
      if (
        !isAsyncExportCurrent(
          generation,
          this.#documentGeneration,
          this.isConnected
        )
      ) {
        return;
      }
      const reason = error instanceof Error ? error.message : String(error);
      this.#showNotice("export", (text) =>
        text("shell.cantExport", { reason })
      );
    }
  };

  readonly #exportJson = () => {
    const email = this.value;
    if (!email) {
      this.#showNotice("export", (text) => text("shell.nothingToExport"));
      return;
    }
    downloadFile(
      "email.json",
      "application/json",
      JSON.stringify(email, null, 2)
    );
    this.#clearNotice("export");
  };

  readonly #chooseFile = () => {
    this.#fileInput.value?.click();
  };

  #applyImportedDocument(document: EmailDocument) {
    this.#documentGeneration += 1;
    if (
      !shouldApplyImportedDocument(
        document,
        this.#editor.value,
        hasRefusedValue(this.#editor)
      )
    ) {
      this.#clearNotice("import");
      return;
    }
    this.#editor.value = document;
    const email = this.#editor.value;
    this.requestUpdate();
    if (email) {
      this.#opening = openingAfterImport(this.#opening);
      this.#keep(email);
      this.dispatchEvent(
        new CustomEvent("mq-change", {
          bubbles: true,
          composed: true,
          detail: { document: email },
        })
      );
    }
  }

  readonly #importJson = async ({ currentTarget }: Event) => {
    const input = currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    // So that choosing the same file again, once it's fixed, is reported too.
    input.value = "";
    if (!file) {
      return;
    }
    this.#documentGeneration += 1;
    const generation = this.#documentGeneration;
    const { saveKey } = this;
    const loaded = await readImportedEmail(() => file.text());
    if (
      !isAsyncImportCurrent(
        { generation, saveKey },
        {
          generation: this.#documentGeneration,
          isConnected: this.isConnected,
          saveKey: this.saveKey,
        }
      )
    ) {
      return;
    }
    if (!loaded.ok) {
      const unread = loaded;
      this.#showNotice("import", (text) =>
        text("shell.cantImport", { reason: reasonOf(unread, text) })
      );
      return;
    }
    this.#applyImportedDocument(loaded.document);
  };
}

if (
  typeof customElements !== "undefined" &&
  !customElements.get("mailquilt-shell")
) {
  customElements.define("mailquilt-shell", MailquiltShell);
}

declare global {
  interface HTMLElementTagNameMap {
    "mailquilt-shell": MailquiltShell;
  }
}
