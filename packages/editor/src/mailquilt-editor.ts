import {
  BLOCK_TYPES,
  BUILTIN_CUSTOM_BLOCKS,
  isHtmlDocument,
  isRtlLanguage,
  isSameDocument,
  loadDocument,
  resolveDocumentLocale,
} from "@mailquilt/core";
import type {
  ApplyOptions,
  ApplyRemoteResult,
  ApplyResult,
  Block,
  BlocksDocument,
  BlockType,
  ChangeMeta,
  CollaboratorPresence,
  Command,
  CommentTarget,
  CustomBlockDefinition,
  DisplayCondition,
  EmailDocument,
  HtmlApplyOptions,
  HtmlApplyResult,
  HtmlCommand,
  HtmlDocument,
  HtmlEditor,
  HtmlEmailSettings,
  HtmlOperation,
  LoadResult,
  LockConfig,
  MergeTagSyntax,
  Operation,
  PresenceTarget,
  RichTextDocument,
  RowLoop,
  TestPersona,
} from "@mailquilt/core";
import {
  EMAIL_LOOK,
  editorOfLoaded,
  htmlEditorOfLoaded,
  isHiddenOn,
  parseColor,
  resolveCustomBlockMap,
} from "@mailquilt/core/internal";
import type { InternalEditor } from "@mailquilt/core/internal";
import type { Problem } from "@mailquilt/renderer";
import { renderEmail, renderText } from "@mailquilt/renderer";
import { css, html, LitElement, nothing, unsafeCSS } from "lit";
import type { CSSResult, PropertyValues } from "lit";
import { keyed } from "lit/directives/keyed.js";

import {
  addingStyles,
  createAdding,
  createInsertHover,
  renderAddPanel,
} from "./adding.js";
import type { AiController } from "./ai-controller.js";
import type { IndexedAiDiff } from "./ai-diff-plan.js";
import { createAnnouncements } from "./announcements.js";
import {
  backgroundImageStyles,
  createBackgroundImageController,
} from "./background-image-control.js";
import { openablePopovers } from "./bar-controls.js";
import { createBarPanels } from "./bar-panels.js";
import { blockDraftKey, targetOf } from "./bar-sections.js";
import { BLOCK_VIEWS, blockTypeStyles, hasRichText } from "./block-types.js";
import {
  ADD_WIDTH_PX,
  CANVAS_GUTTER_PX,
  createCanvasLayout,
  PANEL_WIDTH_PX,
  PHONE_LAYOUT_WIDTH,
} from "./canvas-layout.js";
import {
  canvasStyles,
  drawableEmail,
  drawnEmail,
  renderRows,
} from "./canvas.js";
import type { CanvasEvents, CanvasState, NotOnDevice } from "./canvas.js";
import type { createCheckFix } from "./check-fix.js";
import type { createCheck, createFixNote } from "./check-mode.js";
import type {
  CommentFilterTab,
  CommentsPanelEvents,
  CommentsPanelModel,
} from "./collaboration-ui.js";
import {
  isSameLocalPresence,
  resolveCollaborators,
  resolveRichTextPlugins,
} from "./collaboration.js";
import type {
  LocalPresenceState,
  MailquiltPresenceEvent,
} from "./collaboration.js";
import { colorPickerStyles, createColorPicker } from "./color-picker.js";
import {
  BUILTIN_CUSTOM_TYPE_SET,
  createCustomBlockController,
  customBlockStyles,
} from "./custom-block-view.js";
import { createDragging } from "./dragging.js";
import type { Dragging } from "./dragging.js";
import { createEditingActions } from "./editing-actions.js";
import {
  closestPlace,
  findBlock,
  findPlace,
  findRow,
  place,
} from "./editor-places.js";
import { createEmailPictures } from "./email-pictures.js";
import { createFieldMergeTags } from "./field-merge-tags.js";
import { createFocus, focusBoundaryElement } from "./focus.js";
import type { FocusTarget } from "./focus.js";
import { createLinkForm, formatBarStyles } from "./format-bar.js";
import {
  hasCheckRulesChanged,
  hasCustomBlocksChanged,
  hasHostListChanged,
  hasMergeTagSyntaxChanged,
  hasStringsChanged,
} from "./host-app.js";
import type { AllowedBlockEntry, HostAppProperties } from "./host-app.js";
import {
  createHtmlController,
  htmlBlockStyles,
  renderHtmlPhoneSheet,
} from "./html-block-view.js";
import type { HtmlModeController } from "./html-mode.js";
import {
  createImageUploads,
  UPLOADABLE_TYPES,
  uploadWithHost,
} from "./image-uploads.js";
import { resolveDynamicCapabilities } from "./inspector-dynamic.js";
import { createKeyDispatch } from "./key-dispatch.js";
import { keyLabel, keysInWords } from "./key-map.js";
import type { Action, KeyScope } from "./key-map.js";
import { leftRailStyles, renderLeftRail } from "./left-rail.js";
import {
  buildLocaleOptions,
  localeSwitcherStyles,
  normalizeLocale,
  renderLocaleContextStrip,
  renderLocaleSwitcher,
  renderPhoneLocaleSection,
  resolveExportLocale,
  rewriteCommandsForLocale,
} from "./locale-switcher.js";
import type { createMediaLibrary } from "./media-library.js";
import {
  mergeTagPickerStyles,
  showHighlightedTag,
} from "./merge-tag-picker.js";
import { usableMergeTags } from "./merge-tags.js";
import { renderMoreDock } from "./more-panel.js";
import type { PanelApi } from "./panel-api.js";
import { createPasteBelow } from "./paste-below.js";
import { createPhoneSheet } from "./phone-sheet.js";
import {
  blockPlace,
  blocksIn,
  locate,
  locateColumn,
  locateRow,
} from "./positions.js";
import { createPresses } from "./presses.js";
import {
  refusalMessage,
  refusalNoticeStyles,
  renderRefusalNotice,
} from "./refusal-notice.js";
import type { RefusalReason } from "./refusal-notice.js";
import { rowThumbnailStyles } from "./row-thumbnail.js";
import {
  createRowPictures,
  createRowsList,
  drawText,
  renderEmailPicture,
  renderRowsList,
  rowsListStyles,
} from "./rows-list.js";
import type { PictureContext } from "./rows-list.js";
import { createSaveRow, renderSaveRow, saveRowStyles } from "./save-row.js";
import { usableSavedRows } from "./saved-rows.js";
import type { OfferedSavedRow } from "./saved-rows.js";
import { renderSelectionBar, selectionBarStyles } from "./selection-bar.js";
import { createSelection } from "./selection.js";
import type { SelectionTarget } from "./selection.js";
import { createSettingsDrafts } from "./settings-drafts.js";
import { settingsPanelStyles } from "./settings-panel.js";
import { openSheets, sheetStyles, syncSheetStatus } from "./sheet.js";
import { simpleQuickBarStyles } from "./simple-quick-bar.js";
import {
  planSlashBlockInsert,
  showHighlightedSlashItem,
  slashMenuStyles,
} from "./slash-menu.js";
import type { ShownSlashMenu, SlashPlaceholder } from "./slash-menu.js";
import { renderStartScreen, startScreenStyles } from "./start-screen.js";
import { startFrom, usableStarters } from "./starter-emails.js";
import type { OfferedStarter } from "./starter-emails.js";
import { createStylePanel, stylePanelStyles } from "./style-panel.js";
import { styleProperties } from "./style-properties.js";
import { createTableController, tableBlockStyles } from "./table-block-view.js";
import {
  createTextBlockView,
  richTextUpdatesFromOperations,
  textBlockStyles,
} from "./text-block-view.js";
import type { ShownMergeTagPicker, TextBlockView } from "./text-block-view.js";
import type { TextFormats } from "./text-commands.js";
import { blockTypeName, createText } from "./text.js";
import type { Text } from "./text.js";
import { themeTokens, uiStyles } from "./theme.js";
import type {
  MailquiltChrome,
  MailquiltPreset,
  MailquiltTheme,
} from "./theme.js";
import { createToolFitting } from "./tool-fitting.js";
import type { ToolFitting } from "./tool-fitting.js";
import { createTooltips } from "./tooltips.js";
import type { Tooltips } from "./tooltips.js";
import {
  modePanelId,
  modeTabId,
  renderTopBar,
  topBarStyles,
} from "./top-bar.js";
import type { Device, Mode, TopBarEvents } from "./top-bar.js";
import {
  capturePropertiesSetEarly,
  takeValueSetEarly,
} from "./value-set-early.js";
import { createVideos } from "./videos.js";
import { createWebFonts, usableFonts } from "./web-fonts.js";
import type { HostFont } from "./web-fonts.js";

/**
 * Heard on the page, on the way in, as Firefox fires them at the body and
 * WebKit at this element, rather than at the Block or Row with focus.
 */
const CLIPBOARD_EVENTS = ["copy", "cut", "paste"] as const;

/** Typing after a gap this long starts a new undo step. */
const TYPING_PAUSE_MS = 1000;

const uiDirectionOf = (language: string): "ltr" | "rtl" =>
  isRtlLanguage(language) ? "rtl" : "ltr";

type LazyCheckMod = typeof import("./lazy-check.js");
type LazyHtmlModeMod = typeof import("./html-mode.js");
type LazyMediaMod = typeof import("./media-library.js");
type LazyAiMod = typeof import("./lazy-ai.js");
type LazyCollabMod = typeof import("./collaboration-ui.js");

let cachedCheckMod: LazyCheckMod | undefined;
let cachedHtmlModeMod: LazyHtmlModeMod | undefined;
let cachedMediaMod: LazyMediaMod | undefined;
let cachedAiMod: LazyAiMod | undefined;
let cachedCollabMod: LazyCollabMod | undefined;

/**
 * The keys for an action, for the Block key help, which a screen reader reads,
 * so each key is named as `aria-keyshortcuts` names it: "A, B, or C".
 */
const keysFor = (scope: KeyScope, action: Action, text: Text) =>
  new Intl.ListFormat(text("language"), { type: "disjunction" }).format(
    keyLabel(scope, action)
      .shortcuts.split(" ")
      .map((keys) => keysInWords(keys, text))
  );

/** The keys the Block key help names. */
const blockKeys = (text: Text) => ({
  backToBlock: keysFor("text", "backToBlock", text),
  editText: keysFor("block", "editText", text),
  formatBar: keysFor("text", "focusFormatBar", text),
  moveBlock: keysFor("block", "moveBlock", text),
  selectBlock: keysFor("block", "selectBlock", text),
});

const LANGUAGE_CODE = /^[A-Za-z]{2,3}(?:-[A-Za-z\d]{1,8})*$/u;

/** A language tag a screen reader can use; Merge Tags and invalid tags stay empty. */
const safeLang = (language: string | undefined) =>
  language && LANGUAGE_CODE.test(language) ? language : "";

/**
 * Composites a translucent `rgba(...)` page background over `#ffffff`, matching
 * `renderEmail` and `checkEmail` so the Canvas matches the exported email.
 */
const pageBackground = (color: string) => {
  if (!/^rgba/iu.test(color)) {
    return color;
  }
  const parsed = parseColor(color);
  if (!parsed) {
    return color;
  }
  const [red, green, blue, alpha] = parsed;
  const hex = (channel: number) =>
    Math.round((channel * alpha + (1 - alpha)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(red)}${hex(green)}${hex(blue)}`;
};

/** The element's own frame, the workspace, the email card and the drop line. */
const elementStyles = css`
  /* A column, so the editor fills any height the host gives the element. */
  :host {
    display: flex;
    flex-direction: column;
  }

  :host([hidden]) {
    display: none;
  }

  /* Static rule so the CDN CSS-var mangler rewrites --_mq-top-bar-height cleanly. */
  :host([hide-top-bar]) {
    --_mq-top-bar-height: 0px;
  }

  :host([read-only]) .drag-handle,
  :host([read-only]) .insert-point,
  :host([read-only]) .margin-actions,
  :host([read-only]) .left-rail-dock,
  :host([read-only]) .phone-dock-add,
  :host([read-only]) .placeholder,
  :host([read-only]) .start-row,
  :host([read-only]) .ins-media-actions,
  :host([read-only]) .ai-bar-anchor {
    display: none !important;
  }

  /*
   * The top bar, then the Mode's panel, which fills any height the host gives,
   * while the Shell's messages float over the bottom without shifting layout.
   */
  .app {
    --_mq-panel-width: ${unsafeCSS(PANEL_WIDTH_PX)}px;
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    min-height: var(--mq-min-height, 600px);
    position: relative;
  }

  .messages-dock {
    align-items: flex-end;
    display: flex;
    inset: 0;
    justify-content: center;
    padding: 0 20px var(--mq-space-4);
    pointer-events: none;
    position: absolute;
    z-index: var(--_mq-layer-selection-bar);
  }

  .messages-anchor {
    bottom: var(--mq-space-4);
    max-width: min(560px, 100%);
    pointer-events: none;
    position: sticky;
    width: 100%;
  }

  .app[data-phone] .messages-dock:not([data-empty]) {
    padding-block-end: calc(
      var(--_mq-phone-bar-height) + var(--mq-space-3) +
        var(--_mq-keyboard-inset, 0px)
    );
    padding-inline: var(--mq-space-2);
  }

  .app[data-phone] .messages-dock:not([data-empty]) .messages-anchor {
    bottom: calc(
      var(--_mq-phone-bar-height) + var(--mq-space-3) +
        var(--_mq-keyboard-inset, 0px)
    );
    max-width: none;
  }

  .app[data-phone] .messages-dock[data-empty] {
    padding-inline: var(--mq-space-2);
  }

  .app[data-phone] .messages-dock[data-empty] .messages-anchor {
    max-width: none;
  }

  /*
   * On a phone, the email takes the width, with no gutters, so there's no
   * room for a Block's handle, as touch doesn't drag. Frame p08.
   */
  .app[data-phone] .editor {
    --_mq-gutter: 0px;
  }

  .app[data-phone] .canvas-area {
    background-image: none;
    gap: 0;
    padding: 0;
  }

  .app[data-phone] .email {
    border-radius: 0;
    box-shadow: none;
  }

  /* Inputs under 16px make Safari on a phone zoom the page. */
  .app[data-phone] :is(input, select, textarea) {
    font-size: max(16px, 1em);
  }

  /* A Mode's panel other than the Canvas, which fills it: Check. */
  .mode-panel {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
  }

  .check-skeleton {
    background-color: var(--mq-color-workspace);
    display: flex;
    flex: 1 0 auto;
    min-height: 0;
  }

  .check-skeleton-stage {
    align-items: center;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--mq-space-4);
    padding: var(--mq-space-4) 24px 24px;
  }

  .check-skeleton-bar {
    background: var(--_mq-segments-track);
    border-radius: var(--mq-radius);
    height: var(--_mq-ctrl-h);
    max-width: 936px;
    width: 100%;
  }

  .check-skeleton-frame {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-paper-shadow);
    flex: 1 1 auto;
    max-width: 640px;
    min-height: 420px;
    width: 100%;
  }

  .check-skeleton-card {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    flex: 0 0 300px;
    margin: var(--_mq-float-gap) var(--_mq-float-gap) var(--_mq-float-gap) 0;
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    min-height: 360px;
  }

  .app[data-phone] .check-skeleton {
    flex-direction: column;
  }

  .app[data-phone] .check-skeleton-card {
    display: none;
  }

  /*
   * Edit: the Add panel while it's open, the canvas, then More where it docks.
   * Clipped rather than hidden, which would stop the panels and toolbar
   * sticking. What focus scrolls to stays clear of the top bar.
   */
  .editor {
    /* Beside the email, room for a Block's handle and a Row's tag. */
    --_mq-gutter: ${unsafeCSS(CANVAS_GUTTER_PX)}px;
    --_mq-panel-width: ${unsafeCSS(PANEL_WIDTH_PX)}px;
    --_mq-add-width: ${unsafeCSS(ADD_WIDTH_PX)}px;
    align-items: stretch;
    display: flex;
    overflow: clip;
    flex: 1 0 auto;
    position: relative;
  }

  .editor * {
    scroll-margin-block-start: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
  }

  /* The Selection bar itself is shown under the top bar alone. */
  .editor .bar-dock {
    scroll-margin-block-start: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height)
    );
  }

  /* On a phone, the Selection bar is at the bottom, so it's kept clear of. */
  .app[data-phone] .editor * {
    scroll-margin-block: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height))
      calc(var(--_mq-phone-bar-height) + 2 * var(--mq-space-2));
  }

  .canvas-area {
    background-color: var(--mq-color-workspace);
    display: flex;
    flex: 1 1 calc(var(--_mq-email-width) + 2 * var(--_mq-gutter));
    flex-direction: column;
    gap: var(--mq-space-5);
    /* Room for a selected Block's tools. */
    min-height: 480px;
    min-width: 0;
    /* Clean breathing room around the email paper (extra bottom space for side actions). */
    padding: 24px var(--_mq-gutter) 48px;
    position: relative;
  }

  .canvas-area:focus {
    outline: none;
  }

  /*
   * The email card: the email's own settings, and of the editor's tokens only
   * its shadow, on the workspace. Inherited properties cross the Shadow DOM
   * boundary, so hostile values on the host element stop here. Direction and
   * custom properties aren't reset by all, so the email takes the editor's:
   * left to right, as its export is, and the tokens for its outlines and tools.
   */
  .email {
    all: initial;
    border-radius: 0;
    box-shadow: var(--_mq-paper-shadow);
    box-sizing: border-box;
    color: ${unsafeCSS(EMAIL_LOOK.color)};
    display: block;
    font-size: ${unsafeCSS(EMAIL_LOOK.fontSize)};
    line-height: ${unsafeCSS(EMAIL_LOOK.lineHeight)};
    margin: 0 auto;
    max-width: 100%;
    position: relative;
  }

  .drop-indicator {
    background: var(--mq-color-accent);
    border-radius: 2px;
    box-shadow: 0 0 0 2px rgb(255 255 255 / 80%);
    height: 3px;
    margin-block-start: -1.5px;
    pointer-events: none;
    position: absolute;
    z-index: var(--_mq-layer-drop-indicator);
  }

  .drop-indicator::before,
  .drop-indicator::after {
    background: #ffffff;
    border: 2px solid var(--mq-color-accent);
    border-radius: 50%;
    box-sizing: border-box;
    content: "";
    height: 9px;
    position: absolute;
    top: -3px;
    width: 9px;
  }

  .drop-indicator::before {
    left: -4.5px;
  }

  .drop-indicator::after {
    right: -4.5px;
  }

  /*
   * Forced colors drop the line's background, which is all it's drawn with.
   * The text's color stands out from the email in every palette.
   */
  @media (forced-colors: active) {
    .drop-indicator {
      background: CanvasText;
      forced-color-adjust: none;
    }
  }
`;

/**
 * Editors whose last host `value` was refused, so `mq-change` is withheld
 * until the host sets a value the editor takes.
 */
const refusedEditors = new WeakSet<MailquiltEditor>();

const suppressedChangeListeners = new WeakMap<
  MailquiltEditor,
  (document: EmailDocument) => void
>();

const shellHtmlMenuEditors = new WeakSet<MailquiltEditor>();

/**
 * Package-private: marks `editor` as hosted inside `<mailquilt-shell>`, which
 * moves the desktop "Switch to HTML" entry into its `⋯` overflow menu while
 * keeping the "Blocks" return button directly visible in Full HTML Mode.
 */
export const setShellHtmlSwitchMenu = (editor: MailquiltEditor) => {
  shellHtmlMenuEditors.add(editor);
};

/**
 * Package-private: whether `editor` is withholding `mq-change` after a refused
 * host `value`.
 */
export const hasRefusedValue = (editor: MailquiltEditor) =>
  refusedEditors.has(editor);

/**
 * Package-private: notifies `<mailquilt-shell>` of local edits whose public
 * `mq-change` was withheld after a refused host `value`.
 */
export const onSuppressedChange = (
  editor: MailquiltEditor,
  listener: (document: EmailDocument) => void
) => {
  suppressedChangeListeners.set(editor, listener);
};

const isLocalTextCommitOp = (
  operations: Operation[],
  localBlockId: string | undefined,
  isRemote: boolean
): boolean => {
  if (isRemote || localBlockId === undefined || operations.length !== 1) {
    return false;
  }
  const [first] = operations;
  return (
    (first?.type === "setProps" &&
      "blockId" in first &&
      first.blockId === localBlockId) ||
    first?.type === "setTranslations"
  );
};

/**
 * The `<mailquilt-editor>` drag-and-drop email editor Web Component.
 *
 * Set `value` to open a Format `v7` `EmailDocument` (`BlocksDocument` or
 * `HtmlDocument`) and listen for `mq-change`, `mq-error` (emitted on a
 * microtask, so listeners attached before or synchronously after setting
 * `value` — including declarative React 19 `onmq-error` — receive it),
 * `mq-presence`, `mq-selection-change`, and `mq-view-change`. Use
 * `exportHtml()`, `exportText()`, `apply()`, `applyAll()`, `applyHtml()`,
 * `applyRemote()`, `undo()`, `redo()`, `getMode()`/`setMode()`,
 * `getDevice()`/`setDevice()`, `getPreset()`/`setPreset()`,
 * `getLocale()`/`setLocale()`, `openInspector()`, `openRows()`/`closeRows()`,
 * `openAddPanel()`/`closeAddPanel()`, `openAi()`/`closeAi()`,
 * `openComments()`/`closeComments()`, `openHtmlSwitch()`, `exitTextEditing()`,
 * `focusFirst()`, `focusLast()`,
 * `select()`, `getSelection()`, `setPresence()`, `clearPresence()`,
 * `subscribeOperations()`, and `subscribeHtmlOperations()` for imperative control.
 *
 * @fires {MailquiltChangeEvent} mq-change - Fired after each local or programmatic edit with `{ document }`.
 * @fires {MailquiltErrorEvent} mq-error - Fired when a document assigned to `value` is refused, with `{ reason }`.
 * @fires {MailquiltPresenceEvent} mq-presence - Fired when the local user's selection target, editing state, or mode changes.
 *
 * @fires {MailquiltSelectionChangeEvent} mq-selection-change - Fired when the selected Block, Column, or Row changes.
 * @fires {MailquiltViewChangeEvent} mq-view-change - Fired when Mode, device, preset, locale, or undo/redo availability changes.
 *
 * Slots: `header-start`, `header-end`, `inspector-start`, `inspector-end`, `left-rail-end`, `canvas-empty`.
 * CSS parts: `frame`, `top-bar`, `workspace`, `canvas`, `left-rail`, `inspector`, `inspector-head`, `inspector-body`, `add-panel`, `rows-list`, `check-panel`, `start-screen`.
 * CSS custom properties: `--mq-accent`, `--mq-min-height`, `--mq-sticky-top`, `--mq-font-family`, `--mq-color-workspace`, `--mq-color-surface`, `--mq-color-text`, plus all `--mq-*` tokens in `custom-elements.json`.
 */
export class MailquiltEditor extends LitElement implements HostAppProperties {
  static override properties = {
    // As uploadImage: only presence toggles AI UI, and a React host may pass a
    // new client wrapper on every render.
    ai: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    allowHtmlBlock: { attribute: false },
    allowHtmlMode: { attribute: false },
    availableLocales: { attribute: false, hasChanged: hasHostListChanged },
    blocks: { attribute: false, hasChanged: hasHostListChanged },
    brand: { attribute: false, hasChanged: hasHostListChanged },
    canLock: { attribute: false },
    canUnlock: { attribute: false },
    checkLinks: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    checkRules: { attribute: false, hasChanged: hasCheckRulesChanged },
    // Reflected, so `:host([chrome="docked"])` styles apply directly.
    chrome: { reflect: true },
    comments: { attribute: false, hasChanged: hasHostListChanged },
    compatibility: { attribute: false, hasChanged: hasHostListChanged },
    currentUser: { attribute: false, hasChanged: hasHostListChanged },
    customBlocks: { attribute: false, hasChanged: hasCustomBlocksChanged },
    dynamic: { attribute: false, hasChanged: hasHostListChanged },
    // As mergeTags.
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
    locale: { noAccessor: true },
    importHtml: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    // As uploadImage: only presence toggles Media Library UI, and a React host
    // may pass a new object on every render.
    media: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    // A React host gives a new list at each render, which only a change to
    // one of its tags redraws. No list isn't an empty one, which Check reads
    // as a list that has none of the email's tags.
    mergeTags: { attribute: false, hasChanged: hasHostListChanged },
    mergeTagSyntax: { attribute: false, hasChanged: hasMergeTagSyntaxChanged },
    modes: { attribute: false, hasChanged: hasHostListChanged },
    createComment: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    deleteComment: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    replyToComment: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    resolveComment: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    // As uploadImage: only presence toggles the Save Row UI.
    saveRow: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    updateSyncedRow: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    personas: { attribute: false, hasChanged: hasHostListChanged },
    // As uploadImage: overrides Media Library when present.
    pickImage: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    preheader: { attribute: "preheader" },
    presence: { attribute: false, hasChanged: hasHostListChanged },
    // Reflected, so hosts can read or style against the configured preset.
    preset: { reflect: true },
    presets: { attribute: false, hasChanged: hasHostListChanged },
    readOnly: { attribute: "read-only", reflect: true, type: Boolean },
    requireMergeTagFallbacks: { attribute: false, type: Boolean },
    richTextPlugins: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    savedRows: { attribute: false, hasChanged: hasHostListChanged },
    sender: { attribute: false },
    socialIconsUrl: { attribute: false },
    starterEmails: { attribute: false, hasChanged: hasHostListChanged },
    // A React host gives a new object at each render.
    strings: { attribute: false, hasChanged: hasStringsChanged },
    // Only whether there's one changes what shows, and a React host may give
    // a new function at each render, such as on each key.
    uploadImage: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    subject: { attribute: false },
    // As uploadImage.
    sendTest: {
      attribute: false,
      hasChanged: (next: unknown, previous: unknown) =>
        Boolean(next) !== Boolean(previous),
    },
    // Reflected, as the theme is drawn from the attribute.
    theme: { reflect: true },
    notOnDevice: { attribute: "not-on-device" },
  };

  static override styles = [
    themeTokens,
    uiStyles,
    settingsPanelStyles,
    addingStyles,
    leftRailStyles,
    rowsListStyles,
    saveRowStyles,
    colorPickerStyles,
    startScreenStyles,
    rowThumbnailStyles,
    ...selectionBarStyles,
    stylePanelStyles,
    refusalNoticeStyles,
    blockTypeStyles,
    tableBlockStyles,
    htmlBlockStyles,
    customBlockStyles,
    backgroundImageStyles,
    formatBarStyles,
    mergeTagPickerStyles,
    slashMenuStyles,
    simpleQuickBarStyles,
    topBarStyles,
    localeSwitcherStyles,
    sheetStyles,
    elementStyles,
    canvasStyles,
    textBlockStyles,
  ];

  /** Lit's, which is this element's shadow root, as Lit attaches it. */
  declare readonly renderRoot: ShadowRoot;

  /** Optional BYO AI client (for example from `@mailquilt/ai`) enabling AI Composer, visual diffs, inline Rewrite, and Check Auto-fix. */
  declare ai: HostAppProperties["ai"];
  /** Enables the opt-in sanitized HTML Block in the Add panel, insert picker, and `/` slash menu. Defaults to `false`. */
  declare allowHtmlBlock: HostAppProperties["allowHtmlBlock"];
  /** Enables Full HTML Mode (`HtmlDocument` split code editor with live preview). Defaults to `false`. */
  declare allowHtmlMode: HostAppProperties["allowHtmlMode"];
  /** Translation locales offered in the topbar Locale switcher. */
  declare availableLocales: HostAppProperties["availableLocales"];
  /** Allowlist filtering and ordering the Block types offered in the left rail, Add panel, and insert picker. */
  declare blocks: HostAppProperties["blocks"];
  /** Brand Check guardrails (approved colors, fonts, disallowed words, link domains, and HTML size budget) run in Check Mode. */
  declare brand: HostAppProperties["brand"];
  /** Shows the Protection (`Open | Design | All`) lock control in the Right Inspector. Defaults to `false`. */
  declare canLock: HostAppProperties["canLock"];
  /** Allows editing and unlocking locked Rows and Blocks (`bypassLocks: true`). Defaults to `false`. */
  declare canUnlock: HostAppProperties["canUnlock"];
  /** Optional async broken-link checker invoked from Check Mode's "Check links" button. */
  declare checkLinks: HostAppProperties["checkLinks"];
  /** Optional sync or async custom host rules evaluated in Check Mode with optional 1-click fixes. */
  declare checkRules: HostAppProperties["checkRules"];
  /** Chrome framing style: `"floating"` cards (default) or `"docked"` flush rails. */
  declare chrome: MailquiltChrome | undefined;
  /** Host-owned threaded review comments anchored to Email, Row, or Block IDs (never serialized into document JSON). */
  declare comments: HostAppProperties["comments"];
  /** Controls offline Can I email advisories ("Client notes") in Check Mode. Defaults to `true`. */
  declare compatibility: HostAppProperties["compatibility"];
  /** Current signed-in user for comment attribution, delete permissions, and self-filtering in presence. */
  declare currentUser: HostAppProperties["currentUser"];
  /** Host-registered Custom Block definitions merged over `BUILTIN_CUSTOM_BLOCKS` (such as `countdown`). */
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
  /** Hides the built-in top bar when `true` so the Host app can render its own header. */
  declare hideTopBar: HostAppProperties["hideTopBar"];
  /** Optional HTML → Blocks converter (such as `importHtml` from `@mailquilt/importers`) for switching out of Full HTML Mode. */
  declare importHtml: HostAppProperties["importHtml"];
  /** Host Media Library provider powering Mailquilt's built-in asset picker modal (ignored when `pickImage` is set). */
  declare media: HostAppProperties["media"];
  /** Host Merge Tags offered when typing `{{`, in settings fields, and checked in Check Mode. */
  declare mergeTags: HostAppProperties["mergeTags"];
  /** ESP Merge Tag syntax (`"handlebars"`, `"liquid"`, `"jinja"`, `"mailchimp"`, or `{ open, close }`). */
  declare mergeTagSyntax: HostAppProperties["mergeTagSyntax"];
  /** Allowlist of editor Modes shown in the top bar (`"edit"`, `"check"`). */
  declare modes: HostAppProperties["modes"];
  /** Callback invoked when the user creates a new review comment thread. Enables the Comments panel and composer. */
  declare createComment: HostAppProperties["createComment"];
  /** Callback invoked when the user deletes a comment message or thread. */
  declare deleteComment: HostAppProperties["deleteComment"];
  /** Callback invoked when the user replies to an existing review comment thread. */
  declare replyToComment: HostAppProperties["replyToComment"];
  /** Callback invoked when the user resolves or reopens a review comment thread. */
  declare resolveComment: HostAppProperties["resolveComment"];
  /** Callback invoked when the user saves a Row to the Host app's Saved Rows library. Enables Save Row UI. */
  declare saveRow: HostAppProperties["saveRow"];
  /** Callback invoked when the user clicks "Update all" on a Synced Row instance. */
  declare updateSyncedRow: HostAppProperties["updateSyncedRow"];
  /** Optional Test Personas offered in Check Studio to preview Display Conditions, Loops, and Merge Tags. */
  declare personas: HostAppProperties["personas"];
  /** Custom host image picker overriding the built-in Media Library modal. */
  declare pickImage: HostAppProperties["pickImage"];
  /** Host-owned fallback preheader used in Check Mode when the document's resolved preheader is empty. */
  declare preheader: HostAppProperties["preheader"];
  /** Live remote collaborators currently viewing or editing this email (never serialized into document JSON). */
  declare presence: HostAppProperties["presence"];
  /** Layout preset: full Studio (`"studio"`, default) or distraction-free Simple writing mode (`"simple"`). */
  declare preset: MailquiltPreset | undefined;
  /** Allowed editor presets (`"studio"`, `"simple"`). Pass a single preset to hide the preset switcher. */
  declare presets: HostAppProperties["presets"];
  /** When `true`, disables all UI mutations without modifying the document. */
  declare readOnly: HostAppProperties["readOnly"];
  /** When `true`, Check Mode flags Merge Tags without fallback values (`missing-merge-tag-fallback`). */
  declare requireMergeTagFallbacks: HostAppProperties["requireMergeTagFallbacks"];
  /** Optional ProseMirror plugin factory mounted on each Text and Heading Block view (e.g. `y-prosemirror`). */
  declare richTextPlugins: HostAppProperties["richTextPlugins"];
  /** Ready-made Saved Rows offered in the Rows list `+` menu and Add panel. */
  declare savedRows: HostAppProperties["savedRows"];
  /** Sender display name shown in Check Mode's inbox preview header. */
  declare sender: HostAppProperties["sender"];
  /** Callback invoked by Check Mode's "Send a test" button with `{ html, text, subject }`. */
  declare sendTest: HostAppProperties["sendTest"];
  /** Base URL serving Social Block PNG icons instead of the default jsDelivr CDN. */
  declare socialIconsUrl: HostAppProperties["socialIconsUrl"];
  /** Ready-made Starter emails offered on the start screen when `value` has zero Rows. */
  declare starterEmails: HostAppProperties["starterEmails"];
  /** UI localization dictionary overriding default English `STRINGS` (see `@mailquilt/editor/locales`). */
  declare strings: HostAppProperties["strings"];
  /** Subject line shown in Check Mode's inbox preview header and passed to `sendTest`. */
  declare subject: HostAppProperties["subject"];
  /** Image upload callback returning `{ url }` for Image Blocks, dropped files, and Video thumbnails. */
  declare uploadImage: HostAppProperties["uploadImage"];
  /**
   * The editor's built-in theme: `"light"` (default), `"dark"`, or `"auto"`,
   * which follows the user's system preference. Host `--mq-*` tokens win over either.
   */
  declare theme: MailquiltTheme | undefined;
  /**
   * How Rows and Blocks hidden on the active preview device (`showOn`) display
   * on the Canvas: `"fold"` (default collapsed strip), `"fade"` (dimmed), or
   * `"hide"` (omitted from the Canvas).
   */
  declare notOnDevice: NotOnDevice | undefined;

  get #notOnDevice(): NotOnDevice {
    return this.notOnDevice ?? "fold";
  }

  /** The email as the Canvas draws it on the device being viewed. */
  #drawnEmail() {
    const email = this.#editor?.getDocument();
    return email && drawnEmail(email, this.#device, this.#notOnDevice);
  }

  /** The email whose Rows and Columns can take an added or moved Block. */
  #drawableEmail() {
    const email = this.#editor?.getDocument();
    return email && drawableEmail(email, this.#device, this.#notOnDevice);
  }

  /** A Block's text view while it is drawn on the Canvas (connected to the DOM). */
  #connectedTextOf(blockId: string) {
    const view = this.#views.get(blockId);
    return view?.element.isConnected ? view : undefined;
  }

  /** Each of the editor's texts, in the Host app's words where it gives them. */
  readonly #text = createText(() => this.strings);
  #editor: InternalEditor | undefined;
  #htmlEditor: HtmlEditor | undefined;
  #documentGeneration = 0;
  #operationGeneration = 0;
  readonly #assetUploadControllers = new Set<AbortController>();
  #htmlEditSession = 0;
  #renderedHtml: HtmlDocument | undefined;
  readonly #operationListeners = new Set<
    (operations: readonly Operation[], meta: ChangeMeta) => void
  >();
  readonly #htmlOperationListeners = new Set<
    (operations: readonly HtmlOperation[], meta: ChangeMeta) => void
  >();
  /** Imperative remote collaborator presence overrides set via `setPresence()`. */
  readonly #imperativePresence = new Map<string, CollaboratorPresence | null>();
  #lastLocalPresence: LocalPresenceState | undefined;
  #lastViewState:
    | {
        canRedo: boolean;
        canUndo: boolean;
        device: Device;
        locale: string | undefined;
        mode: Mode;
        preset: MailquiltPreset;
      }
    | undefined;
  #lastSelectionKey: string | undefined;
  #presencePopoverOpen = false;
  #commentsOpen = false;
  #commentsFilter: CommentFilterTab = "open";
  #activeThreadId: string | undefined;
  #composerText = "";
  #composerWholeEmail = false;
  #composerSubmitting = false;
  #composerError: string | undefined;
  readonly #replyDrafts = new Map<string, string>();
  readonly #replyErrors = new Map<string, string>();
  #replySubmittingThreadId: string | undefined;
  /** Block ID currently being committed from local ProseMirror typing. */
  #localTextCommit: string | undefined;
  readonly #views = new Map<string, TextBlockView>();
  /** Edits in the same typing session merge into one undo step. */
  #typingSession = 0;
  #lastTypedAt = 0;
  #formats: TextFormats | undefined;
  #mergeTagPicker: ShownMergeTagPicker | undefined;
  #slashMenu: ShownSlashMenu | undefined;
  #mergeTags: ReturnType<typeof usableMergeTags>;
  #lastInspectorKey = "";
  #lastPlaceholderKey = "";
  /** Mutable mirror of host `customBlocks` passed to `editorOfLoaded` so updates keep undo history. */
  readonly #customBlockList: CustomBlockDefinition[] = [];
  #customBlockMap: ReadonlyMap<string, CustomBlockDefinition> =
    resolveCustomBlockMap(undefined, BUILTIN_CUSTOM_BLOCKS);
  #plainTextSession = 0;
  readonly #mergeTagsGiven = () => this.#mergeTags ?? [];
  /** The Host app's fonts the editor can use, checked once for each list. */
  #fonts: HostFont[] = [];
  readonly #webFonts = createWebFonts({
    offered: () => this.#fonts,
    requestUpdate: () => this.requestUpdate(),
  });
  readonly #focus = createFocus({
    requestUpdate: () => this.requestUpdate(),
    root: () => this.renderRoot,
    selectedBlockId: () => this.#selection.blockId,
    textOf: (blockId) => this.#connectedTextOf(blockId),
  });
  readonly #selection = createSelection({
    focus: this.#focus,
    hasDocumentFocus: () => this.ownerDocument.hasFocus(),
    onSelect: () => {
      this.#linkForm.close();
      this.#ai?.closeRewrite(false);
      this.#composerWholeEmail = false;
      if (
        this.#selection.blockId !== undefined ||
        this.#selection.columnId !== undefined ||
        this.#selection.rowId !== undefined
      ) {
        this.#stylePanel.forget();
      }
      this.#colorPicker.close(false);
      if (this.#saveRow.state?.source === "inspector") {
        this.#saveRow.close(false);
      }
      this.#barPanels.onSelect();
      this.#table.onSelectionChanged(this.#selection.blockId);
      this.#html.onSelectionChanged(this.#selection.blockId);
      this.#backgroundImage.onSelectionChanged(
        this.#selection.rowId ?? this.#selection.columnId
      );
      this.#formats = this.#selection.selectedText?.formats();
      this.#mergeTagPicker = this.#selection.selectedText?.mergeTagPicker();
      this.#slashMenu = this.#selection.selectedText?.slashMenu();
      this.requestUpdate();
    },
    requestUpdate: () => this.requestUpdate(),
    textOf: (blockId) => this.#connectedTextOf(blockId),
  });
  readonly #adding = createAdding({
    focus: this.#focus,
    hasSelectedBlock: () =>
      this.#selection.blockId !== undefined &&
      findBlock(this.renderRoot, this.#selection.blockId) !== null,
    isReadOnly: () => Boolean(this.readOnly),
    requestUpdate: () => this.requestUpdate(),
  });
  readonly #rowsList = createRowsList({
    focus: this.#focus,
  });
  /** Set while the element is connected, as it observes sizes on the page. */
  #rowPictures: ReturnType<typeof createRowPictures> | undefined;
  #emailPictures: ReturnType<typeof createEmailPictures> | undefined;
  /** The Host app's Starter emails the editor can offer, checked once for each list. */
  #starters: OfferedStarter[] = [];
  /**
   * Whether the person has started this email: picked a Starter email or
   * Blank, or it has had a Row. Until then, an email with no Rows shows the
   * start screen, if there are Starter emails.
   */
  #started = false;
  /** The Host app's Saved Rows the editor can offer, checked once for each list. */
  #savedRows: OfferedSavedRow[] = [];
  /** Each Starter email's and Saved Row's text Blocks' pictures, drawn once. */
  readonly #offeredTexts = new WeakMap<object, HTMLElement>();
  readonly #barPanels = createBarPanels({
    focus: this.#focus,
    requestUpdate: () => this.requestUpdate(),
  });
  readonly #presses = createPresses({
    focus: this.#focus,
    selection: this.#selection,
  });
  readonly #stylePanel = createStylePanel({
    apply: (command, mergeKey) =>
      this.#apply(command, { mergeKey, refusable: true }),
    colorPicker: () => this.#colorPicker,
    email: () => this.#editor?.getDocument() ?? this.#rendered,
    focus: this.#focus,
    fonts: () => this.#fonts,
    webFonts: this.#webFonts,
    requestUpdate: () => this.requestUpdate(),
    text: this.#text,
  });
  readonly #drafts = createSettingsDrafts({
    apply: (command, mergeKey) =>
      this.#apply(command, { mergeKey, refusable: true }),
    currentEditor: () => this.#editor,
    focusInList: (listId, at) =>
      this.#focus.focusWhenRendered({ at, listId, on: "list" }),
    onEnter: (value) => {
      // An image URL that failed may load now, so entering it again tries again.
      if (typeof value === "string" && this.#failedImages.delete(value)) {
        this.requestUpdate();
      }
    },
    requestUpdate: () => this.requestUpdate(),
    say: (words) => this.#announcements.say(words),
    text: this.#text,
  });
  /** One copy of the document for each update, as `value` makes a new one. */
  #rendered: BlocksDocument | undefined;
  /** Image URLs that didn't load, which the canvas stops trying to show. */
  readonly #failedImages = new Set<string>();
  readonly #linkForm = createLinkForm({
    editingText: () => this.#selection.editingText,
    focusField: () => this.#focus.focusWhenRendered({ on: "linkField" }),
    focusText: () => this.#focus.focus({ on: "text" }),
    isReadOnly: () => Boolean(this.readOnly),
    requestUpdate: () => this.requestUpdate(),
    view: () => this.#selection.selectedText,
  });
  #activeLocale: string | undefined;
  #declaredLocale: string | undefined;
  #localeMenuOpen = false;
  #mergeTagFallback = "";

  readonly #adoptedLazySheets = new Set<CSSStyleSheet>();
  readonly #pendingLazyStyles = new Set<CSSResult>();
  readonly #failedLazyLoads = new Set<string>();

  #checkMod: LazyCheckMod | undefined;
  #checkLoading: Promise<void> | undefined;
  #check: ReturnType<typeof createCheck> | undefined;
  #fixNote: ReturnType<typeof createFixNote> | undefined;
  #checkFix: ReturnType<typeof createCheckFix> | undefined;

  #htmlMod: LazyHtmlModeMod | undefined;
  #htmlModeLoading: Promise<void> | undefined;
  #htmlMode: HtmlModeController | undefined;
  #pendingHtmlAction: ((ctrl: HtmlModeController) => void) | undefined;

  #mediaLoading: Promise<void> | undefined;
  #mediaLibrary: ReturnType<typeof createMediaLibrary> | undefined;
  #pendingMediaAction:
    | ((ctrl: ReturnType<typeof createMediaLibrary>) => void)
    | undefined;

  #aiMod: LazyAiMod | undefined;
  #aiLoading: Promise<void> | undefined;
  #ai: AiController | undefined;
  #pendingAiAction: ((ctrl: AiController) => void) | undefined;

  #collabMod: LazyCollabMod | undefined;
  #collabLoading: Promise<void> | undefined;

  #adoptLazyStyles(results: readonly CSSResult[]) {
    for (const result of results) {
      this.#pendingLazyStyles.add(result);
    }
    this.#flushLazyStyles();
  }

  #flushLazyStyles() {
    if (this.#pendingLazyStyles.size === 0) {
      return;
    }
    const root = this.shadowRoot;
    if (!root || !("adoptedStyleSheets" in root)) {
      return;
    }
    const toAdd: CSSStyleSheet[] = [];
    for (const result of this.#pendingLazyStyles) {
      const sheet = result.styleSheet;
      if (sheet && !this.#adoptedLazySheets.has(sheet)) {
        this.#adoptedLazySheets.add(sheet);
        toAdd.push(sheet);
      }
    }
    this.#pendingLazyStyles.clear();
    if (toAdd.length > 0) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...toAdd];
    }
  }

  #initCheck(mod: LazyCheckMod) {
    if (this.#checkMod) {
      return;
    }
    this.#checkMod = mod;
    this.#adoptLazyStyles([mod.checkStyles, mod.aiCheckFixStyles]);
    this.#fixNote = mod.createFixNote({
      requestUpdate: () => this.requestUpdate(),
      root: () => this.shadowRoot,
    });
    this.#check = mod.createCheck({
      activeLocale: () => this.#activeLocale,
      brand: () => this.brand,
      checkLinks: () => this.checkLinks,
      checkRules: () => this.checkRules,
      compatibility: () => this.compatibility,
      customBlocks: () => this.customBlocks,
      email: () =>
        this.#htmlEditor?.getDocument() ?? this.#editor?.getDocument(),
      exportHtml: (options) => this.exportHtml(options),
      exportText: (options) => this.exportText(options),
      isShown: () => this.#mode === "check",
      mergeTags: () => this.#mergeTags,
      mergeTagSyntax: () => this.mergeTagSyntax,
      personas: () => this.personas,
      preheader: () => this.preheader,
      requestUpdate: () => this.requestUpdate(),
      requireMergeTagFallbacks: () => this.requireMergeTagFallbacks,
      say: (words) => this.#announcements.say(words),
      sendTest: () => this.sendTest,
      subject: () => this.subject,
      text: this.#text,
    });
    this.#checkFix = mod.createCheckFix({
      barPanels: this.#barPanels,
      device: () => this.#device,
      email: () => this.#editor?.getDocument(),
      fixNote: this.#fixNote,
      focus: this.#focus,
      focusStyleSetting: (field: string) => {
        this.#stylePanel.showSetting(field);
      },
      hideEmailFields: () => this.hideEmailFields,
      hideEmailStyle: () => Boolean(this.hideEmailStyle),
      notOnDevice: () => this.#notOnDevice,
      openPlainTextFix: () => {
        this.#mode = "check";
        this.#check?.selectView("text");
        if (this.#check?.showSamples) {
          this.#check.toggleSamples(false);
        }
        const doc = this.#editor?.getDocument();
        if (doc && doc.settings.plainText === undefined) {
          this.#apply({
            settings: { plainText: this.exportText() },
            type: "updateEmailSettings",
          });
        }
        this.requestUpdate();
        void (async () => {
          await this.updateComplete;
          const area = this.shadowRoot?.querySelector<HTMLTextAreaElement>(
            '[data-testid="plain-text-textarea"]'
          );
          area?.focus();
        })();
      },
      overlaysMore: () =>
        this.#phone || this.#simple || !this.#layout.docksMore(this.#width),
      phone: () => this.#phone,
      say: (words) => this.#announcements.say(words),
      selection: this.#selection,
      text: this.#text,
      toEdit: () => this.#topBarEvents.selectMode("edit"),
    });
  }

  #ensureCheckLoaded() {
    if (this.#check) {
      return;
    }
    if (cachedCheckMod) {
      this.#initCheck(cachedCheckMod);
      return;
    }
    if (this.#checkLoading || this.#failedLazyLoads.has("check")) {
      return;
    }
    this.#checkLoading = (async () => {
      try {
        const mod = await import("./lazy-check.js");
        cachedCheckMod = mod;
        if (!this.isConnected) {
          return;
        }
        this.#initCheck(mod);
        if (this.#mode === "check") {
          this.#check?.ensure();
        }
        this.requestUpdate();
      } catch (error) {
        this.#failedLazyLoads.add("check");
        console.error("<mailquilt-editor> couldn't load Check mode", error);
        if (this.isConnected) {
          this.#announcements.say(this.#text("check.cantCheck"));
          this.requestUpdate();
        }
      } finally {
        this.#checkLoading = undefined;
      }
    })();
  }

  #initHtmlMode(mod: LazyHtmlModeMod) {
    if (this.#htmlMode) {
      return this.#htmlMode;
    }
    this.#htmlMod = mod;
    this.#adoptLazyStyles([mod.htmlModeStyles]);
    this.#htmlMode = mod.createHtmlModeController({
      allowHtmlMode: () => Boolean(this.allowHtmlMode && !this.readOnly),
      currentDocument: () =>
        this.#htmlEditor?.getDocument() ?? this.#editor?.getDocument(),
      exportBlocksHtml: async (doc) =>
        await renderEmail(doc, {
          customBlocks: this.customBlocks,
          ...(this.#activeLocale === undefined
            ? {}
            : { locale: this.#activeLocale }),
          ...(this.mergeTagSyntax === undefined
            ? {}
            : { mergeTagSyntax: this.mergeTagSyntax }),
          socialIconsUrl: this.socialIconsUrl,
        }),
      importHtml: () => this.importHtml,
      isPhone: () => this.#phone,
      mergeTagSyntax: () => this.mergeTagSyntax,
      onReplaceDocument: (next, announcement) => {
        if (this.readOnly || !this.allowHtmlMode) {
          return;
        }
        const loaded = loadDocument(next);
        if (!loaded.ok) {
          return;
        }
        this.#mode = "edit";
        this.#show(loaded);
        const activeDoc = this.value;
        if (activeDoc) {
          this.#emitChange(activeDoc);
        }
        if (announcement) {
          this.#announcements.say(announcement);
        }
      },
      onStepHistory: (step) =>
        this.readOnly ? false : this.#stepHistory(step),
      onUpdateHtml: (nextHtml) => this.#applyHtmlEdit(nextHtml),
      onUpdateSettings: (settings) => this.#applyHtmlSettings(settings),
      requestUpdate: () => this.requestUpdate(),
      root: () => this.renderRoot,
      say: (words) => this.#announcements.say(words),
      text: this.#text,
    });
    if (this.#renderedHtml) {
      this.#htmlMode.onDocumentChanged(this.#renderedHtml, true);
    }
    return this.#htmlMode;
  }

  #ensureHtmlModeLoaded(after?: (ctrl: HtmlModeController) => void) {
    if (this.#htmlMode) {
      after?.(this.#htmlMode);
      return;
    }
    if (cachedHtmlModeMod) {
      const ctrl = this.#initHtmlMode(cachedHtmlModeMod);
      after?.(ctrl);
      return;
    }
    if (after) {
      this.#failedLazyLoads.delete("html");
      this.#pendingHtmlAction = after;
    }
    if (this.#htmlModeLoading || this.#failedLazyLoads.has("html")) {
      return;
    }
    this.#htmlModeLoading = (async () => {
      try {
        const mod = await import("./html-mode.js");
        cachedHtmlModeMod = mod;
        if (!this.isConnected) {
          return;
        }
        const ctrl = this.#initHtmlMode(mod);
        const pending = this.#pendingHtmlAction;
        this.#pendingHtmlAction = undefined;
        if (!this.readOnly && this.allowHtmlMode) {
          pending?.(ctrl);
        }
        this.requestUpdate();
      } catch (error) {
        this.#failedLazyLoads.add("html");
        console.error("<mailquilt-editor> couldn't load HTML mode", error);
        if (this.isConnected) {
          const message = this.#text("htmlMode.switchFailed");
          this.#announcements.say(message);
          this.#showRefusal({ message });
          this.requestUpdate();
        }
      } finally {
        this.#pendingHtmlAction = undefined;
        this.#htmlModeLoading = undefined;
      }
    })();
  }

  #initMediaLibrary(mod: LazyMediaMod) {
    if (this.#mediaLibrary) {
      return this.#mediaLibrary;
    }
    this.#adoptLazyStyles([mod.mediaLibraryStyles]);
    this.#mediaLibrary = mod.createMediaLibrary({
      announcements: this.#announcements,
      email: () => this.#editor?.getDocument(),
      focus: this.#focus,
      media: () => this.media,
      onRefusal: (blockId, message) => {
        const block =
          blockId && this.#editor
            ? locate(this.#editor.getDocument(), blockId)?.block
            : undefined;
        const rendersInlineMediaError =
          block?.type === "image" || block?.type === "video";
        const inspectorVisible =
          !this.#phone && !this.#simple
            ? this.#layout.docksMore(this.#width) ||
              this.#barPanels.state.moreOpen
            : this.#barPanels.state.moreOpen;
        if (!(
          rendersInlineMediaError &&
          inspectorVisible &&
          this.#selection.blockId === blockId
        )) {
          this.#showRefusal({ message });
        }
      },
      phone: () => this.#phone,
      pickImage: () => this.pickImage,
      requestUpdate: () => this.requestUpdate(),
      selectBlock: (blockId) => this.#selection.select({ blockId }),
      setImage: (blockId, url, options) =>
        this.#setImage(blockId, url, options),
      text: this.#text,
      uploadImage: () => this.uploadImage,
    });
    return this.#mediaLibrary;
  }

  #ensureMediaLoaded(
    after?: (ctrl: ReturnType<typeof createMediaLibrary>) => void
  ) {
    if (this.#mediaLibrary) {
      after?.(this.#mediaLibrary);
      return;
    }
    if (cachedMediaMod) {
      const ctrl = this.#initMediaLibrary(cachedMediaMod);
      after?.(ctrl);
      return;
    }
    if (after) {
      this.#failedLazyLoads.delete("media");
      this.#pendingMediaAction = after;
    }
    if (this.#mediaLoading || this.#failedLazyLoads.has("media")) {
      return;
    }
    this.#mediaLoading = (async () => {
      try {
        const mod = await import("./media-library.js");
        cachedMediaMod = mod;
        if (!this.isConnected) {
          return;
        }
        const ctrl = this.#initMediaLibrary(mod);
        const pending = this.#pendingMediaAction;
        this.#pendingMediaAction = undefined;
        if (!this.readOnly) {
          pending?.(ctrl);
        }
        this.requestUpdate();
      } catch (error) {
        this.#failedLazyLoads.add("media");
        console.error("<mailquilt-editor> couldn't load Media Library", error);
        if (this.isConnected && this.#pendingMediaAction) {
          const message = this.#text("media.loadFailed");
          this.#announcements.say(message);
          this.#showRefusal({ message });
          this.requestUpdate();
        }
      } finally {
        this.#pendingMediaAction = undefined;
        this.#mediaLoading = undefined;
      }
    })();
  }

  #initAi(mod: LazyAiMod) {
    if (this.#ai) {
      return this.#ai;
    }
    this.#aiMod = mod;
    this.#adoptLazyStyles([
      mod.aiDrawerStyles,
      mod.aiDiffStyles,
      mod.aiRewriteStyles,
    ]);
    this.#ai = mod.createAiController({
      ai: () => this.ai,
      announcements: this.#announcements,
      applyBatch: (commands) => this.#applyBatch(commands),
      canEditMode: () => this.#allowedModes.includes("edit"),
      email: () => this.#editor?.getDocument(),
      ensureEditMode: () => {
        if (this.#mode !== "edit" && this.#allowedModes.includes("edit")) {
          this.#topBarEvents.selectMode("edit");
        }
      },
      focus: this.#focus,
      hideEmailStyle: () => Boolean(this.hideEmailStyle),
      isPhone: () => this.#phone,
      mergeTags: () =>
        this.#mergeTags?.map(({ label, name, sample, unsubscribe }) => ({
          ...(label === undefined ? {} : { label }),
          name,
          ...(sample === undefined ? {} : { sample }),
          ...(unsubscribe === undefined ? {} : { unsubscribe }),
        })),
      onBeforeOpenDrawer: () => {
        this.#saveRow.close(false);
        this.#closeInspectorPopovers();
        this.#adding.closePicker(false);
        if (this.#moreOverlaysCanvas()) {
          this.#barPanels.closeMore(false);
        }
      },
      onBeforeOpenRewrite: () => {
        this.#linkForm.close();
      },
      onMarkStarted: () => {
        this.#started = true;
      },
      replaceRewriteRange: (blockId, from, to, suggested, isWholeBlock) =>
        this.#views
          .get(blockId)
          ?.replaceRange(from, to, suggested, isWholeBlock) ?? false,
      requestUpdate: () => this.requestUpdate(),
      rewriteTarget: () => {
        const { blockId } = this.#selection;
        const range = blockId
          ? this.#views.get(blockId)?.rewriteRange()
          : undefined;
        return blockId && range ? { blockId, ...range } : undefined;
      },
      selection: () => this.getSelection() ?? undefined,
      text: this.#text,
    });
    return this.#ai;
  }

  #ensureAiLoaded(after?: (ctrl: AiController) => void) {
    if (this.#ai) {
      after?.(this.#ai);
      return;
    }
    if (cachedAiMod) {
      const ctrl = this.#initAi(cachedAiMod);
      after?.(ctrl);
      return;
    }
    if (after) {
      this.#failedLazyLoads.delete("ai");
      this.#pendingAiAction = after;
    }
    if (this.#aiLoading || this.#failedLazyLoads.has("ai")) {
      return;
    }
    this.#aiLoading = (async () => {
      try {
        const mod = await import("./lazy-ai.js");
        cachedAiMod = mod;
        if (!this.isConnected) {
          return;
        }
        const ctrl = this.#initAi(mod);
        const pending = this.#pendingAiAction;
        this.#pendingAiAction = undefined;
        if (!this.readOnly && this.ai && this.#mode !== "check") {
          pending?.(ctrl);
        }
        this.requestUpdate();
      } catch (error) {
        this.#failedLazyLoads.add("ai");
        console.error("<mailquilt-editor> couldn't load AI assistant", error);
        if (this.isConnected && this.#pendingAiAction) {
          const message = this.#text("ai.errorFallback");
          this.#announcements.say(message);
          this.#showRefusal({ message });
          this.requestUpdate();
        }
      } finally {
        this.#pendingAiAction = undefined;
        this.#aiLoading = undefined;
      }
    })();
  }

  #ensureCollabLoaded(retry = false) {
    if (this.#collabMod) {
      return;
    }
    if (cachedCollabMod) {
      this.#collabMod = cachedCollabMod;
      this.#adoptLazyStyles([cachedCollabMod.collaborationStyles]);
      return;
    }
    if (retry) {
      this.#failedLazyLoads.delete("collab");
    }
    if (this.#collabLoading || this.#failedLazyLoads.has("collab")) {
      return;
    }
    this.#collabLoading = (async () => {
      try {
        const mod = await import("./collaboration-ui.js");
        cachedCollabMod = mod;
        if (!this.isConnected) {
          return;
        }
        this.#collabMod = mod;
        this.#adoptLazyStyles([mod.collaborationStyles]);
        this.requestUpdate();
      } catch (error) {
        this.#failedLazyLoads.add("collab");
        console.error(
          "<mailquilt-editor> couldn't load collaboration UI",
          error
        );
      } finally {
        this.#collabLoading = undefined;
      }
    })();
  }
  readonly #table = createTableController({
    apply: (command) => this.#apply(command, { refusable: true }),
    focusBlock: (blockId) =>
      this.#focus.focusWhenRendered({ blockId, on: "block" }),
    focusCell: (blockId) => {
      void (async () => {
        await this.updateComplete;
        const blockEl = this.shadowRoot
          ? findBlock(this.shadowRoot, blockId)
          : null;
        const input = blockEl ? findPlace(blockEl, "tableCell") : null;
        input?.focus();
      })();
    },
    focusMenu: (blockId, which) => {
      void (async () => {
        await this.updateComplete;
        const blockEl = this.shadowRoot
          ? findBlock(this.shadowRoot, blockId)
          : null;
        if (!blockEl) {
          return;
        }
        if (which === "trigger") {
          blockEl
            .querySelector<HTMLElement>('[data-testid="table-menu-trigger"]')
            ?.focus();
          return;
        }
        const popover = blockEl.querySelector<HTMLElement>(
          '[data-testid="table-menu-popover"]'
        );
        const firstEnabled = popover?.querySelector<HTMLElement>(
          '[role="menuitem"]:not([aria-disabled="true"])'
        );
        const firstItem =
          firstEnabled ??
          popover?.querySelector<HTMLElement>('[role="menuitem"]');
        firstItem?.focus();
      })();
    },
    requestUpdate: () => this.requestUpdate(),
    say: (words) => this.#announcements.say(words),
    selectBlock: (blockId) => this.#selection.select({ blockId }),
    text: this.#text,
  });
  readonly #html = createHtmlController({
    apply: (command, options) =>
      this.#apply(command, { mergeKey: options?.mergeKey, refusable: true }),
    focusBlock: (blockId) =>
      this.#focus.focusWhenRendered({ blockId, on: "block" }),
    focusCode: (blockId) => {
      void (async () => {
        await this.updateComplete;
        const root = this.shadowRoot;
        if (!root) {
          return;
        }
        const blockEl = findBlock(root, blockId);
        const area =
          (blockEl ? findPlace(blockEl, "htmlCode") : null) ??
          findPlace(root, "htmlCode");
        if (area instanceof HTMLTextAreaElement) {
          const supportsFieldSizing =
            typeof CSS !== "undefined" &&
            typeof CSS.supports === "function" &&
            CSS.supports("field-sizing", "content");
          if (!supportsFieldSizing) {
            area.style.height = "auto";
            area.style.height = `${Math.min(360, Math.max(148, area.scrollHeight))}px`;
          }
          area.focus();
        }
      })();
    },
    isAllowed: () => Boolean(this.allowHtmlBlock),
    isPhone: () => this.#phone,
    requestUpdate: () => this.requestUpdate(),
    selectBlock: (blockId) => this.#selection.select({ blockId }),
  });
  readonly #customBlock = createCustomBlockController({
    apply: (command, options) =>
      this.#apply(command, { mergeKey: options?.mergeKey, refusable: true }),
    email: () => this.#editor?.getDocument(),
    requestUpdate: () => this.requestUpdate(),
    say: (words) => this.#announcements.say(words),
    text: this.#text,
  });
  readonly #backgroundImage = createBackgroundImageController({
    apply: (command, options) =>
      this.#apply(command, { mergeKey: options?.mergeKey, refusable: true }),
    email: () => this.#editor?.getDocument(),
    focusChoose: (targetId) => {
      void (async () => {
        await this.updateComplete;
        const choose = this.shadowRoot?.querySelector<HTMLElement>(
          `[data-action="bg-image-choose"][data-target-id="${CSS.escape(targetId)}"]`
        );
        choose?.focus();
      })();
    },
    requestUpdate: () => this.requestUpdate(),
    say: (words) => this.#announcements.say(words),
    text: this.#text,
  });
  /** Set while the element is connected. */
  #dragging: Dragging | undefined;
  /** Set while the element is connected. */
  #insertHover: { destroy: () => void } | undefined;
  /** Set while the element is connected, as it observes sizes on the page. */
  #toolFitting: ToolFitting | undefined;
  #tooltips: { element: HTMLElement; tooltips: Tooltips } | undefined;
  /** Laid out for a phone, as on one or in a narrow part of a page. */
  #phone = false;
  /** On a phone, the top bar's menu, or the Rows sheet from it, while open. */
  readonly #phoneSheet = createPhoneSheet({
    emailWidth: () => this.#layout.canvasWidths()?.email,
    focus: this.#focus,
    moveRow: (rowId, direction) => this.#editing.moveRow(rowId, direction),
    openAddPanel: (fromKeyboard) => {
      this.#started = true;
      this.#adding.openPanel(fromKeyboard, fromKeyboard);
    },
    panelApi: (email) => this.#panelApi(email),
    pictures: () => this.#rowPictureContext(),
    requestUpdate: () => this.requestUpdate(),
    selection: this.#selection,
    toEdit: () => this.#topBarEvents.selectMode("edit"),
  });
  /** The element's width, which More docks beside the email where it fits. */
  #width = 0;
  /** The element's height, which More floating over the email stays inside. */
  #height = 0;
  /** Sequence number so repeated in-sheet refusals produce a fresh status element. */
  #refusalSeq = 0;
  /** Visible refusal notice for paste or dropped non-image files in Edit. */
  #refusal: { id: number; inMore: boolean; reason: RefusalReason } | undefined;
  /** Where the Canvas's panels go at the element's width. */
  readonly #layout = createCanvasLayout({
    addOpen: () => this.#adding.state.panel !== undefined,
    device: () => this.#device,
    rowsListExpanded: () => this.#rowsList.state.expanded,
    settings: () => this.#rendered?.settings,
  });
  /** What the person last used in the editor: its keys or a pointer. */
  #lastInput: "keys" | "pointer" = "pointer";
  /** Edit until the person picks another, and with nothing in the email. */
  #mode: Mode = "edit";
  /** The view the person picked, if they have. */
  #chosenDevice: Device | undefined;
  /** The preset the person picked from the top bar or phone menu, until the host changes `preset`. */
  #chosenPreset: MailquiltPreset | undefined;

  /** What the Canvas shows, which on a phone is the Phone view until another is picked. */
  get #device(): Device {
    return this.#chosenDevice ?? (this.#phone ? "phone" : "desktop");
  }

  /** Active layout preset: user toggle wins until the host changes `preset` or `presets`. */
  get #preset(): MailquiltPreset {
    const allowed = this.#allowedPresets;
    const preferred =
      this.#chosenPreset ?? (this.preset === "simple" ? "simple" : "studio");
    return allowed.includes(preferred) ? preferred : (allowed[0] ?? "studio");
  }

  get #simple(): boolean {
    return this.#preset === "simple";
  }

  #slashPlaceholder(): SlashPlaceholder | undefined {
    if (!this.#simple || this.#mode !== "edit" || this.readOnly) {
      return undefined;
    }
    const email = this.#rendered;
    const blocks = email ? blocksIn(email) : [];
    return {
      emptyEmail: this.#text("simple.emptyEmailHint"),
      emptyParagraph: this.#text("simple.emptyParagraphHint"),
      isOnlyEmptyBlock: blocks.length === 1 && blocks[0]?.type === "text",
    };
  }

  readonly #topBarEvents: TopBarEvents = {
    doneTyping: () =>
      this.#focus.focus({ on: "block" }, { preventScroll: true }),
    openHtmlSwitch: () => {
      this.#ensureHtmlModeLoaded((ctrl) => {
        if (this.#htmlEditor) {
          ctrl.openSwitchToBlocks();
        } else {
          ctrl.openSwitchToHtml();
        }
      });
    },
    preloadCheck: () => this.#ensureCheckLoaded(),
    selectDevice: (device) => {
      if (device !== this.#device) {
        this.#drafts.clear();
      }
      this.#chosenDevice = device;
      this.requestUpdate();
    },
    selectHtmlPhoneTab: (tab) => {
      this.#ensureHtmlModeLoaded((ctrl) => {
        ctrl.setPhoneTab(tab);
      });
    },
    selectMode: (mode) => {
      if (mode !== this.#mode) {
        if (this.#mode === "check") {
          this.#check?.leave();
          this.#ai?.abortCheckFixes();
        }
        this.#clearRefusal();
        this.#saveRow.close(false);
        this.#colorPicker.close(false);
        if (mode === "check") {
          this.#failedLazyLoads.delete("check");
          this.#pendingAiAction = undefined;
          this.#ai?.closeDrawer(false);
          this.#ai?.closeRewrite(false);
        }
        this.#mode = mode;
        this.#stylePanel.forget();
        this.requestUpdate();
      }
    },
    selectPreset: (preset) => {
      if (preset === this.#preset) {
        return;
      }
      this.#chosenPreset = preset;
      this.#saveRow.close(false);
      this.#closeInspectorPopovers();
      if (preset === "simple") {
        this.#adding.closePanel(false);
        this.#adding.closePicker(false);
        this.#barPanels.closeMore(false);
      } else {
        this.#closeTextPickersExcept();
      }
      this.requestUpdate();
    },
    stepHistory: (step) => (this.readOnly ? false : this.#stepHistory(step)),
    toggleAi: (fromKeyboard) => {
      if (!this.readOnly && this.ai && this.#mode !== "check") {
        this.#ensureAiLoaded((ctrl) => {
          ctrl.toggleDrawer(fromKeyboard);
        });
      }
    },
    toggleInspector: () => {
      this.#ai?.closeDrawer(false);
      this.#commentsOpen = false;
      if (this.#barPanels.state.moreOpen) {
        this.#closeInspectorPopovers();
      }
      this.#barPanels.toggleMore(true);
    },
    toggleMenu: (fromKeyboard) => this.#phoneSheet.toggle(fromKeyboard),
  };

  /** Made on the page, as a server rendering the editor has no ResizeObserver. */
  #resizeObserver: ResizeObserver | undefined;
  #scrollBoxObserver: ResizeObserver | undefined;
  #resizeFrame = 0;
  #wasHidden = false;
  #keyboardOpen = false;

  /** Finds the nearest enclosing scroll container (excluding document/body). */
  #findScrollBox(): HTMLElement | undefined {
    const view = this.ownerDocument.defaultView;
    if (!view) {
      return undefined;
    }
    let current = this.parentElement;
    while (
      current &&
      current !== this.ownerDocument.body &&
      current !== this.ownerDocument.documentElement
    ) {
      const { overflowY } = view.getComputedStyle(current);
      if (overflowY === "auto" || overflowY === "scroll") {
        return current;
      }
      current = current.parentElement;
    }
    return undefined;
  }

  /**
   * When embedded in a bounded scroll box, tracks its height so sticky panels
   * (Inspector, Add, Rows, Check) stay inside it and scroll independently.
   */
  #observeScrollBox() {
    this.#scrollBoxObserver?.disconnect();
    this.#scrollBoxObserver = undefined;
    const scrollBox = this.#findScrollBox();
    if (!scrollBox) {
      this.style.removeProperty("--_mq-scroll-box-height");
      return;
    }
    const syncHeight = (height: number) => {
      if (height > 0) {
        this.style.setProperty(
          "--_mq-scroll-box-height",
          `${Math.round(height)}px`
        );
      }
    };
    syncHeight(scrollBox.clientHeight);
    this.#scrollBoxObserver = new ResizeObserver(([entry]) => {
      syncHeight(entry?.target.clientHeight ?? 0);
    });
    this.#scrollBoxObserver.observe(scrollBox);
  }

  /**
   * How much of the window's bottom the on-screen keyboard covers, which what
   * stays at the bottom on a phone, such as the format bar, keeps above.
   */
  readonly #onViewport = () => {
    if (!this.#phone) {
      this.style.removeProperty("--_mq-keyboard-inset");
      if (this.#keyboardOpen) {
        this.#keyboardOpen = false;
        this.requestUpdate();
      }
      return;
    }
    const viewport = this.ownerDocument.defaultView?.visualViewport;
    const covered = viewport
      ? Math.max(
          0,
          (this.ownerDocument.defaultView?.innerHeight ?? 0) -
            viewport.height -
            viewport.offsetTop
        )
      : 0;
    this.style.setProperty("--_mq-keyboard-inset", `${Math.round(covered)}px`);
    const nextKeyboardOpen = covered > 0;
    if (nextKeyboardOpen !== this.#keyboardOpen) {
      this.#keyboardOpen = nextKeyboardOpen;
      this.requestUpdate();
    }
  };

  #windowFocusTimer: ReturnType<typeof setTimeout> | undefined;
  #pickingPicker = false;

  #onAiRewriteFocusout(event: FocusEvent) {
    if (!this.#ai?.rewrite || this.#phone) {
      return;
    }
    const from = event.target;
    if (!(from instanceof Element) || !closestPlace(from, "aiRewrite")) {
      return;
    }
    const next = event.relatedTarget;
    if (
      next instanceof Element &&
      !closestPlace(next, "aiRewrite", "formatBar", "text")
    ) {
      this.#ai.closeRewrite(false);
    }
  }

  #onAiRewritePointerdown(event: PointerEvent) {
    if (!this.#ai?.rewrite || this.#phone) {
      return;
    }
    const { target } = event;
    if (
      target instanceof Element &&
      !closestPlace(target, "aiRewrite", "formatBar", "text")
    ) {
      this.#ai.closeRewrite(false);
    }
  }

  #closeOverlays(scope: "outside" | "reset") {
    this.#localeMenuOpen = false;
    this.#presencePopoverOpen = false;
    this.#barPanels.closePopover(false);
    this.#barPanels.closeMenu(false);
    this.#adding.closePicker(false);
    this.#colorPicker.close(false);
    if (scope === "outside") {
      this.#saveRow.close(false);
      this.#ai?.closeRewrite(false);
      const typing = this.shadowRoot?.activeElement;
      if (
        typing instanceof HTMLInputElement &&
        closestPlace(typing, "stylePopover")
      ) {
        typing.blur();
      }
    }
    this.#stylePanel.closePopover(false);
    if (scope === "reset") {
      this.#commentsOpen = false;
      this.#activeThreadId = undefined;
      this.#composerError = undefined;
      this.#replyErrors.clear();
      this.#saveRow.reset();
      this.#mediaLibrary?.close(false);
      this.#barPanels.closeMore(false);
      this.#barPanels.prunePaddingBySide(new Set());
      this.#adding.closePanel(false);
      if (this.#phoneSheet.open === "rows") {
        this.#phoneSheet.forget();
      }
      this.#fieldMergeTags.clear();
      this.#ai?.reset();
    }
  }

  #closeTextPickersExcept(keep?: (view: TextBlockView) => boolean) {
    let closed = false;
    for (const view of this.#views.values()) {
      if (!keep?.(view)) {
        if (view.closeMergeTagPicker()) {
          closed = true;
        }
        if (view.closeSlashMenu()) {
          closed = true;
        }
      }
    }
    if (closed) {
      this.#syncFormats();
    }
  }

  readonly #onDocumentPointerdown = (event: PointerEvent) => {
    const path = event.composedPath();
    const inPicker = path.some(
      (node) =>
        node instanceof Element &&
        closestPlace(
          node,
          "mergeTagPicker",
          "fieldMergeTagPicker",
          "slashMenu"
        ) !== null
    );
    if (inPicker) {
      this.#pickingPicker = true;
    }
    if (!inPicker) {
      // Text pickers close with the text's focus, through its blur and the
      // focus that follows, so a press that keeps focus there, such as a drag
      // handle's, leaves its picker open.
      this.#fieldMergeTags.dismissIfOutside(path);
    }
    const inTableMenu = path.some(
      (node) =>
        node instanceof Element && node.closest(".table-menu-anchor") !== null
    );
    if (!inTableMenu) {
      this.#table.closeMenu();
    }
    const inLocaleMenu = path.some(
      (node) =>
        node instanceof Element && node.closest(".locale-anchor") !== null
    );
    if (this.#localeMenuOpen && !inLocaleMenu) {
      this.#localeMenuOpen = false;
      this.requestUpdate();
    }
    const inPresenceMenu = path.some(
      (node) =>
        node instanceof Element && node.closest(".collab-anchor") !== null
    );
    if (this.#presencePopoverOpen && !this.#phone && !inPresenceMenu) {
      this.#presencePopoverOpen = false;
      this.requestUpdate();
    }
    const [firstTarget] = path;
    if (firstTarget instanceof Node) {
      this.#htmlMode?.onPointerDownOutside(firstTarget);
    }
    if (!this.#phone && !path.includes(this)) {
      this.#closeOverlays("outside");
    }
  };

  readonly #onDocumentPointerEnd = () => {
    this.#pickingPicker = false;
  };

  readonly #onDocumentFocusin = (event: FocusEvent) => {
    if (!this.ownerDocument.hasFocus()) {
      return;
    }
    const path = event.composedPath();
    const inMergeTagPicker = path.some(
      (node) =>
        node instanceof Element && closestPlace(node, "mergeTagPicker") !== null
    );
    if (!inMergeTagPicker) {
      this.#closeTextPickersExcept((view) => path.includes(view.element));
    }
    this.#fieldMergeTags.dismissIfOutside(path);
    const inLocaleMenu = path.some(
      (node) =>
        node instanceof Element && node.closest(".locale-anchor") !== null
    );
    if (this.#localeMenuOpen && !inLocaleMenu) {
      this.#localeMenuOpen = false;
      this.requestUpdate();
    }
    const inPresenceMenu = path.some(
      (node) =>
        node instanceof Element && node.closest(".collab-anchor") !== null
    );
    if (this.#presencePopoverOpen && !this.#phone && !inPresenceMenu) {
      this.#presencePopoverOpen = false;
      this.requestUpdate();
    }
    const [firstTarget] = path;
    if (firstTarget instanceof Node) {
      this.#htmlMode?.onPointerDownOutside(firstTarget);
    }
    if (!this.#phone && !path.includes(this)) {
      this.#closeOverlays("outside");
    }
  };

  readonly #onWindowFocus = () => {
    this.#selection.onWindowFocus();
    clearTimeout(this.#windowFocusTimer);
    // Wait until the browser finishes placing focus after the window returns.
    this.#windowFocusTimer = setTimeout(() => {
      if (
        !this.isConnected ||
        !this.ownerDocument.hasFocus() ||
        this.#pickingPicker
      ) {
        return;
      }
      const active = this.shadowRoot?.activeElement ?? null;
      this.#closeTextPickersExcept((view) =>
        Boolean(active && view.element.contains(active))
      );
      this.#fieldMergeTags.syncFocus(active);
    }, 0);
  };

  readonly #announcements = createAnnouncements({
    email: () => this.#editor?.getDocument(),
    requestUpdate: () => this.requestUpdate(),
    text: this.#text,
  });
  readonly #colorPicker = createColorPicker({
    isPhone: () => this.#phone,
    isReadOnly: () => Boolean(this.readOnly),
    requestUpdate: () => this.requestUpdate(),
    root: () => this.renderRoot as ShadowRoot,
  });
  readonly #saveRow = createSaveRow({
    announcements: this.#announcements,
    email: () => this.#editor?.getDocument(),
    focus: this.#focus,
    isPhone: () => this.#phone,
    requestUpdate: () => this.requestUpdate(),
    saveRow: () => this.saveRow,
    text: this.#text,
  });
  readonly #editing = createEditingActions({
    announcements: this.#announcements,
    apply: (command) => this.#apply(command),
    drawableEmail: () => this.#drawableEmail(),
    drawnEmail: () => this.#drawnEmail(),
    email: () => this.#editor?.getDocument(),
    focus: this.#focus,
    // Refused without uploadImage, as a dropped file is.
    onPasteRefused: (reason) => this.#showRefusal(reason),
    onPasteStart: () => this.#clearRefusal(),
    pasteFiles: (files, position) => {
      if (this.readOnly) {
        return;
      }
      if (this.uploadImage) {
        return this.#uploads.drop(files, position);
      }
      this.#announcements.say(this.#text("paste.noUploads"));
      this.#showRefusal("paste.noUploads");
    },
    selection: this.#selection,
    text: this.#text,
  });
  readonly #uploads = createImageUploads({
    addImageBlocks: (count, position) =>
      this.#editing.addBlocksAt("image", count, position),
    announcements: this.#announcements,
    email: () => this.#editor?.getDocument(),
    onDropStart: () => this.#clearRefusal(),
    onRefusedFiles: (files) => this.#showRefusal({ files }),
    select: (blockId) => this.#selection.selectLanded(blockId),
    setImage: (blockId, src, wantPlay = false) =>
      this.#setImage(blockId, src, { wantPlay }),
    text: this.#text,
    uploadImage: () => (this.readOnly ? undefined : this.uploadImage),
  });
  readonly #videos = createVideos({
    announcements: this.#announcements,
    apply: (blockId, props) =>
      this.#apply(
        { blockId, props, type: "updateBlockProps" },
        { keepRefusal: true, refusable: true }
      ),
    email: () => this.#editor?.getDocument(),
    isReadOnly: () => Boolean(this.readOnly),
    requestUpdate: () => this.requestUpdate(),
    text: this.#text,
    uploadImage: () => (this.readOnly ? undefined : this.uploadImage),
  });
  readonly #uploadImage = (blockId: string, file: File, wantPlay = false) => {
    void this.#uploads.upload(blockId, file, false, wantPlay);
  };
  readonly #fieldMergeTags = createFieldMergeTags({
    requestUpdate: () => this.requestUpdate(),
    tags: this.#mergeTagsGiven,
  });
  readonly #keys = createKeyDispatch({
    adding: this.#adding,
    ai: {
      closeDrawer: (returnFocus, fromKeyboard) =>
        this.#ai?.closeDrawer(returnFocus, fromKeyboard),
      closeRewrite: (returnFocus) => this.#ai?.closeRewrite(returnFocus),
      dismissDiff: (returnFocus, fromKeyboard) =>
        this.#ai?.rejectAllDiffs(returnFocus, fromKeyboard),
      hasAi: () => Boolean(!this.readOnly && this.ai && this.#mode !== "check"),
      hasDiff: () => Boolean(this.ai && this.#ai?.diff),
      hasOpenDrawer: () => Boolean(this.ai && this.#ai?.drawer.open),
      toggleDrawer: (fromKeyboard) => {
        if (!this.readOnly && this.ai && this.#mode !== "check") {
          this.#ensureAiLoaded((ctrl) => {
            ctrl.toggleDrawer(fromKeyboard);
          });
        }
      },
    },
    bar: {
      closeMenu: (returnFocus) => this.#barPanels.closeMenu(returnFocus),
      closeMore: (returnFocus) => {
        this.#closeInspectorPopovers();
        this.#barPanels.closeMore(returnFocus);
      },
      closePopover: (returnFocus) => this.#barPanels.closePopover(returnFocus),
    },
    canStep: (step) => {
      if (this.readOnly) {
        return false;
      }
      return step === "undo"
        ? (this.#htmlEditor?.canUndo() ?? this.#editor?.canUndo() ?? false)
        : (this.#htmlEditor?.canRedo() ?? this.#editor?.canRedo() ?? false);
    },
    closeRefusal: () => {
      if (this.#mode === "check") {
        this.#dismissCheckCopyFailed(true);
        return;
      }
      this.#dismissRefusal(true);
    },
    drafts: {
      discard: (event) => {
        if (!this.#customBlock.discardDraft(event)) {
          this.#drafts.discard(event);
        }
      },
    },
    editSelectedBlock: () => {
      if (this.readOnly) {
        return false;
      }
      const { blockId } = this.#selection;
      const drawn = this.#drawnEmail();
      const found =
        blockId && drawn ? locate(drawn, blockId)?.block : undefined;
      if (found?.type === "table") {
        this.#table.openLastOrFirstCell(found);
        return true;
      }
      return false;
    },
    editing: this.#editing,
    fieldMergeTags: this.#fieldMergeTags,
    // Of the Blocks the Canvas draws, as one it hides has nowhere for focus.
    firstBlockIn: (rowId) => {
      const email = this.#drawnEmail();
      const position = email && locateRow(email, rowId);
      return position?.row.columns.flatMap(({ blocks }) => blocks)[0]?.id;
    },
    firstBlockInColumn: (columnId) => {
      const drawn = this.#drawnEmail();
      const drawnColumn = drawn && locateColumn(drawn, columnId);
      const position =
        drawnColumn ??
        (this.#rendered && locateColumn(this.#rendered, columnId));
      return (
        position && {
          blockId: drawnColumn?.column.blocks[0]?.id,
          rowId: position.row.id,
        }
      );
    },
    focus: this.#focus,
    hasClosableMore: () => this.#moreOverlaysCanvas(),
    hasMoreRefusal: () =>
      this.#mode === "edit" &&
      this.#phoneSheet.open === undefined &&
      this.#refusal !== undefined &&
      (this.#moreOverlaysCanvas()
        ? this.#refusal.inMore
        : !this.#refusal.inMore),
    hasRefusal: () =>
      this.#phoneSheet.open === undefined &&
      (this.#mode === "check"
        ? this.#check?.copyFailed !== undefined
        : this.#mode === "edit" && this.#refusal !== undefined),
    isDragging: () => this.#dragging?.isDragging() ?? false,
    isReadOnly: () => Boolean(this.readOnly),
    linkForm: this.#linkForm,
    checking: () => this.#mode === "check",
    ownerDocument: () => this.ownerDocument,
    saveRow: this.#saveRow,
    selection: this.#selection,
    slashMenu: {
      close: () => this.#selection.selectedText?.closeSlashMenu(),
      move: (step) => this.#selection.selectedText?.moveInSlashMenu(step),
      pick: () => this.#executeSlashItem(),
    },
    stepHistory: (step) => (this.readOnly ? false : this.#stepHistory(step)),
    style: {
      closePopover: (returnFocus: boolean) => {
        this.#stylePanel.closePopover(returnFocus);
        this.#colorPicker.close(returnFocus);
      },
      moveFont: (step: -1 | 1) => this.#stylePanel.moveFont(step),
      nudgeColor: (direction, far) =>
        this.#colorPicker.nudgeColor(direction, far),
      pickFont: () => this.#stylePanel.pickFont(),
      tabOut: (event: KeyboardEvent) => this.#stylePanel.tabOut(event),
    },
  });

  /** What the Add panel, the Selection bar and More do, made once. */
  readonly #panelActions = {
    addBlock: (blockType) => {
      this.#closeFloatingAdd();
      this.#editing.addBlock(blockType);
    },
    addBlockAt: (blockType, { columnId, index }) => {
      this.#adding.closePicker(false);
      this.#editing.addBlock(blockType, { columnId, index });
    },
    addCustomBlock: (customType: string) => {
      this.#closeFloatingAdd();
      const def = this.#customBlockMap.get(customType);
      this.#editing.addBlock(
        "custom",
        undefined,
        {
          customType,
          data: def ? structuredClone(def.defaults) : {},
        },
        def?.label
      );
    },
    addCustomBlockAt: (
      customType: string,
      { columnId, index }: { columnId: string; index: number }
    ) => {
      this.#adding.closePicker(false);
      const def = this.#customBlockMap.get(customType);
      this.#editing.addBlock(
        "custom",
        { columnId, index },
        {
          customType,
          data: def ? structuredClone(def.defaults) : {},
        },
        def?.label
      );
    },
    addRow: (layout, fromKeyboard) => {
      this.#closeFloatingAdd();
      this.#editing.addRow(layout, fromKeyboard);
    },
    addSavedRow: (saved, fromKeyboard) => {
      this.#closeFloatingAdd();
      this.#editing.addSavedRow(saved, fromKeyboard);
    },
    cancelLink: () => this.#linkForm.cancel(),
    closeAddPanel: (returnFocus) => this.#adding.closePanel(returnFocus),
    closeMenu: (returnFocus) => this.#barPanels.closeMenu(returnFocus),
    closeMore: (returnFocus) => {
      this.#colorPicker.close(false);
      this.#stylePanel.closePopover(false);
      this.#barPanels.closeMore(returnFocus);
    },
    closePopover: (returnFocus) => this.#barPanels.closePopover(returnFocus),
    copySelected: () =>
      this.#keys.runClipboard(
        this.#selection.rowId === undefined ? "copyBlock" : "copyRow"
      ),
    cutSelected: (fromKeyboard) =>
      this.#keys.runClipboard(
        this.#selection.rowId === undefined ? "cutBlock" : "cutRow",
        fromKeyboard
      ),
    deleteBlock: (fromKeyboard) => this.#editing.deleteBlock(fromKeyboard),
    deleteRow: (rowId, fromKeyboard) =>
      this.#editing.deleteRow(rowId, fromKeyboard),
    drafts: this.#drafts.fields,
    duplicateBlock: (fromKeyboard) => {
      if (this.#editing.duplicateBlock(fromKeyboard) && this.#phone) {
        this.#barPanels.closeMore(false);
      }
    },
    duplicateRow: (rowId) => this.#editing.duplicateRow(rowId),
    insertLineBreak: () => this.#selection.selectedText?.insertLineBreak(),
    moveBlock: (direction) => this.#editing.moveBlock(direction),
    moveRow: (rowId, direction) => this.#editing.moveRow(rowId, direction),
    openAddPanel: (fromKeyboard) =>
      this.#adding.openPanel(fromKeyboard, fromKeyboard || !this.#phone),
    openInspectorField: (draftKey, fromKeyboard) => {
      this.#ai?.closeDrawer(false);
      this.#commentsOpen = false;
      if (!this.#barPanels.state.moreOpen) {
        this.#barPanels.toggleMore(false);
      }
      this.#focus.focusWhenRendered(
        { draftKey, on: "field" },
        { focusVisible: fromKeyboard || this.#lastInput === "keys" }
      );
    },
    openLinkField: () => {
      this.#ai?.closeRewrite(false);
      this.#linkForm.open();
    },
    closeAddPicker: (returnFocus) => this.#adding.closePicker(returnFocus),
    openPicker: (at, fromKeyboard) => {
      if (this.readOnly) {
        return;
      }
      this.#adding.openPicker(at, fromKeyboard);
    },
    openCheck: () => {
      this.#topBarEvents.selectMode("check");
      // The button is hidden with the Canvas, so focus goes to Check's tab.
      this.#focus.focusWhenRendered({ on: "emailTools" });
    },
    pasteBelow: (fromKeyboard) => {
      void this.#pasteBelow(fromKeyboard);
    },
    pickMergeTag: (index, fallbackOverride) => {
      const override =
        fallbackOverride ?? (this.#mergeTagFallback || undefined);
      this.#mergeTagFallback = "";
      this.#selection.selectedText?.pickMergeTag(index, override);
      this.#selection.selectedText?.focus();
    },
    pickSlashItem: (index) => {
      this.#executeSlashItem(index);
    },
    removeLink: () => this.#linkForm.remove(),
    searchAdd: (where, query) => this.#adding.search(where, query),
    selectEmail: (fromKeyboard) => {
      this.#selection.select(undefined);
      this.#focus.focusWhenRendered(
        { action: "field-preheader", on: "bar" },
        { focusVisible: fromKeyboard }
      );
    },
    selectColumn: (columnId, fromKeyboard) =>
      this.#selection.selectColumn(columnId, fromKeyboard),
    selectRow: (rowId, fromKeyboard) => {
      if (this.#phone) {
        this.#barPanels.closeMore(false);
      }
      this.#selection.selectRow(rowId, fromKeyboard);
    },
    selectRowInList: (rowId, fromKeyboard) => {
      this.#selection.select({ rowId });
      this.#focus.focusWhenRendered(
        { on: "rowsList", rowId },
        { focusVisible: fromKeyboard }
      );
      this.#focus.revealRow(rowId);
    },
    setRowLayout: (rowId, layout) => {
      this.#apply({ layout, rowId, type: "setRowLayout" });
    },
    submitLink: (href) => this.#linkForm.submit(href),
    typeLink: (typed) => this.#linkForm.type(typed),
    toggleList: (type) => this.#selection.selectedText?.toggleList(type),
    toggleMark: (mark) => this.#selection.selectedText?.toggleMark(mark),
    toggleMenu: () => this.#barPanels.toggleMenu(),
    focusMore: (target) => {
      this.#focus.focusWhenRendered(
        "draftKey" in target
          ? { draftKey: target.draftKey, on: "field" }
          : { action: target.action, on: "more" },
        { focusVisible: this.#lastInput === "keys" }
      );
    },
    toggleMore: (fromKeyboard) => {
      this.#ai?.closeDrawer(false);
      if (this.#barPanels.state.moreOpen) {
        this.#colorPicker.close(false);
        this.#stylePanel.closePopover(false);
        if (this.#saveRow.state?.source === "inspector") {
          this.#saveRow.close(false);
        }
      }
      this.#barPanels.toggleMore(fromKeyboard);
    },
    togglePopover: (id) => this.#barPanels.togglePopover(id),
    toggleRowsList: (expanded, fromKeyboard) => {
      if (!expanded && this.#saveRow.state?.source === "rowsList") {
        this.#saveRow.close(false);
      }
      this.#rowsList.toggleExpanded(expanded, fromKeyboard);
    },
    showPaddingBySide: (targetId, bySide) =>
      this.#barPanels.showPaddingBySide(targetId, bySide),
  } satisfies Partial<PanelApi>;

  readonly #canvasEvents: CanvasEvents = {
    onBlockFocus: (blockId) => {
      this.#linkForm.close();
      this.#selection.onBlockFocus(blockId);
      // More over the email can cover a narrow Column's Block, so it closes
      // for a Block reached from the keyboard. A click shows where it went.
      if (
        this.#lastInput === "keys" &&
        this.#barPanels.state.moreOpen &&
        (this.#simple || !this.#layout.docksMore(this.#width))
      ) {
        this.#closeInspectorPopovers();
        this.#barPanels.closeMore(false);
      }
    },
    onBlockFocusout: () => this.#selection.onBlockFocusout(),
    onEmptyRowFocus: (rowId) => {
      // Not as focus comes back after an update, which changes nothing.
      if (!this.#focus.restoring) {
        this.#selection.select({ rowId });
      }
    },
    onImageError: (src) => this.#onImageError(src),
  };

  protected override createRenderRoot() {
    const root = super.createRenderRoot();
    root.addEventListener("keydown", this.#keys.onKeydown);
    // What's typed in a field, and where its cursor goes, for the Merge Tag
    // picker. A key that moves the cursor has moved it by its keyup.
    for (const type of ["click", "input", "keyup"]) {
      root.addEventListener(type, this.#fieldMergeTags.onFieldEvent);
    }
    root.addEventListener("focusin", () => this.#selection.onFocusin());
    root.addEventListener("focusout", (event) => {
      const focusEvent = event as FocusEvent;
      this.#adding.onFocusout(focusEvent);
      this.#saveRow.onFocusout(focusEvent);
      this.#colorPicker.onFocusout(focusEvent);
      this.#fieldMergeTags.onFocusout(focusEvent);
      this.#barPanels.onFocusout(focusEvent);
      this.#onAiRewriteFocusout(focusEvent);
    });
    root.addEventListener("mousedown", (event) =>
      this.#presses.onMousedown(event as MouseEvent)
    );
    root.addEventListener("pointerdown", (event) => {
      const pointerEvent = event as PointerEvent;
      this.#lastInput = "pointer";
      this.#adding.onPointerdown(pointerEvent);
      this.#saveRow.onPointerdown(pointerEvent);
      this.#colorPicker.onPointerdown(pointerEvent);
      this.#barPanels.onPointerdown(pointerEvent);
      this.#stylePanel.onPointerdown(pointerEvent);
      this.#onAiRewritePointerdown(pointerEvent);
    });
    root.addEventListener(
      "wheel",
      (event) => this.#presses.onWheel(event as WheelEvent),
      { passive: true }
    );
    return root;
  }

  constructor() {
    super();
    // On the way in, because a Block's text answers a key before it bubbles here.
    this.addEventListener("keydown", this.#keys.onKeydownCapture, {
      capture: true,
    });
    this.addEventListener(
      "keydown",
      () => {
        this.#lastInput = "keys";
      },
      { capture: true }
    );
    const earlyLocale = capturePropertiesSetEarly(this, ["locale"]);
    if (earlyLocale.has("locale")) {
      this.locale = earlyLocale.get("locale") as string | undefined;
    }
    takeValueSetEarly(this);
  }

  get value(): EmailDocument | undefined {
    return this.#htmlEditor?.getDocument() ?? this.#editor?.getDocument();
  }

  /**
   * A document with the same content as the current one changes nothing, so a
   * controlled host keeps its undo history and cursor. Any other document loads
   * and clears undo history. A document that can't be trusted fires `mq-error`,
   * and the current email stays as it was, sending no `mq-change` until it
   * takes a value, so a host can't save it over the one it set. Any value is
   * checked, such as a saved email read back from JSON, so any is allowed.
   */
  set value(value: unknown) {
    refusedEditors.delete(this);
    const current =
      this.#htmlEditor?.getDocument() ?? this.#editor?.getDocument();
    // Checked first, because a controlled host does this after every keystroke.
    if (isSameDocument(value, current)) {
      return;
    }
    // Null too, which is what JSON.parse gives for nothing saved.
    if (value === undefined || value === null) {
      this.#show(undefined);
      return;
    }
    const loaded = loadDocument(value);
    if (!loaded.ok) {
      refusedEditors.add(this);
      this.#emitError(loaded.reason);
      return;
    }
    // An older document only matches the current one once it has been migrated.
    if (!isSameDocument(loaded.document, current)) {
      this.#show(loaded);
    }
  }

  /** Returns the final HTML. The email compiler loads the first time this is called. */
  async exportHtml(options?: {
    locale?: string | null | undefined;
    mergeTagSyntax?: MergeTagSyntax | undefined;
    persona?: TestPersona | undefined;
  }) {
    const doc = this.value;
    if (!doc) {
      throw new Error("<mailquilt-editor> has no document to export");
    }
    const locale = resolveExportLocale(options?.locale, this.#activeLocale);
    const mergeTagSyntax = options?.mergeTagSyntax ?? this.mergeTagSyntax;
    return await renderEmail(doc, {
      customBlocks: this.customBlocks,
      ...(locale === undefined ? {} : { locale }),
      ...(mergeTagSyntax === undefined ? {} : { mergeTagSyntax }),
      ...(options?.persona === undefined ? {} : { persona: options.persona }),
      socialIconsUrl: this.socialIconsUrl,
    });
  }

  /**
   * Returns the email as plain text, to send beside its HTML, for email apps
   * that show only text. It needs no HTML compilation, so it returns at once.
   */
  exportText(options?: {
    locale?: string | null | undefined;
    mergeTagSyntax?: MergeTagSyntax | undefined;
    persona?: TestPersona | undefined;
  }) {
    const doc = this.value;
    if (!doc) {
      throw new Error("<mailquilt-editor> has no document to export");
    }
    const locale = resolveExportLocale(options?.locale, this.#activeLocale);
    const mergeTagSyntax = options?.mergeTagSyntax ?? this.mergeTagSyntax;
    return renderText(doc, {
      customBlocks: this.customBlocks,
      ...(locale === undefined ? {} : { locale }),
      ...(mergeTagSyntax === undefined ? {} : { mergeTagSyntax }),
      ...(options?.persona === undefined ? {} : { persona: options.persona }),
    });
  }

  /** Applies a Command to the open email through the same pipeline as UI edits. */
  apply(command: Command, options?: ApplyOptions): ApplyResult {
    if (!this.#editor) {
      throw new Error("<mailquilt-editor> has no document");
    }
    const result = this.#apply(command, {
      bypassLocks: options?.bypassLocks,
      mergeKey: options?.mergeKey,
      programmatic: true,
      refusable: true,
    });
    if (!result) {
      throw new Error("<mailquilt-editor> has no document");
    }
    return result;
  }

  /**
   * Validates and executes multiple Commands atomically as a single undo step,
   * preserving cursor focus and firing `mq-change` when accepted.
   */
  applyAll(
    commands: readonly Command[],
    options?: Pick<ApplyOptions, "bypassLocks">
  ): ApplyResult {
    const editor = this.#editor;
    if (!editor) {
      throw new Error("<mailquilt-editor> has no document");
    }
    const before = editor.getDocument();
    const effectiveCommands = rewriteCommandsForLocale(
      before,
      this.#activeLocale,
      commands
    );
    const opsBefore = this.#operationGeneration;
    let result: ApplyResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = editor.applyAll(effectiveCommands, {
        bypassLocks: options?.bypassLocks ?? Boolean(this.canUnlock),
      });
    } catch (error) {
      listenerError = { error };
    }
    if (!listenerError && result && !result.ok) {
      this.#reportApplyFailure(result, true);
      return result;
    }
    if (this.#operationGeneration !== opsBefore) {
      this.#refusal = undefined;
      this.requestUpdate();
      this.#emitChange(editor.getDocument());
    }
    if (listenerError) {
      throw listenerError.error;
    }
    return result ?? { ok: true };
  }

  /**
   * Applies an `HtmlCommand` when a Full HTML Mode document (`kind: "html"`)
   * is open, pushing onto its undo stack and firing `mq-change`.
   */
  applyHtml(command: HtmlCommand, options?: HtmlApplyOptions): HtmlApplyResult {
    const htmlEditor = this.#htmlEditor;
    if (!htmlEditor) {
      throw new Error("<mailquilt-editor> has no HtmlDocument open");
    }
    let result: HtmlApplyResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = htmlEditor.apply(command, options);
    } catch (error) {
      listenerError = { error };
    }
    if (!listenerError && result && !result.ok) {
      return result;
    }
    const doc = htmlEditor.getDocument();
    this.#htmlMode?.onDocumentChanged(doc, true);
    this.requestUpdate();
    this.#emitChange(doc);
    if (listenerError) {
      throw listenerError.error;
    }
    return result ?? { ok: true };
  }

  /** Whether there is a local edit step available to undo. */
  get canUndo(): boolean {
    return this.#htmlEditor?.canUndo() ?? this.#editor?.canUndo() ?? false;
  }

  /** Whether there is an undone edit step available to redo. */
  get canRedo(): boolean {
    return this.#htmlEditor?.canRedo() ?? this.#editor?.canRedo() ?? false;
  }

  /** Undoes the last local edit step. Returns `false` when nothing can be undone. */
  undo(): boolean {
    return this.#stepHistory("undo");
  }

  /** Redoes the last undone edit step. Returns `false` when nothing can be redone. */
  redo(): boolean {
    return this.#stepHistory("redo");
  }

  /** Returns the active editor Mode (`"edit"` or `"check"`). */
  getMode(): Mode {
    return this.#mode;
  }

  /** Switches the active Mode if allowed by `modes` and valid for the open document. */
  setMode(mode: Mode): void {
    const allowed = this.#allowedModes;
    if (!allowed.includes(mode)) {
      return;
    }
    if (this.#htmlEditor) {
      if (
        mode === "check" &&
        this.#htmlEditor.getDocument().html.trim().length === 0
      ) {
        return;
      }
    } else if (
      mode !== "edit" &&
      !(this.#editor?.getDocument().rows.length ?? 0)
    ) {
      return;
    }
    this.#topBarEvents.selectMode(mode);
  }

  /** Returns the active Canvas preview device (`"desktop"` or `"phone"`). */
  getDevice(): Device {
    return this.#device;
  }

  /** Sets the Canvas preview device (`"desktop"` or `"phone"`). */
  setDevice(device: Device): void {
    if (device !== "desktop" && device !== "phone") {
      return;
    }
    this.#topBarEvents.selectDevice(device);
  }

  /** Active translation locale code, or `undefined` for the primary email. */
  get locale(): string | undefined {
    return this.#activeLocale;
  }

  set locale(value: string | undefined) {
    const normalized = normalizeLocale(value);
    this.#declaredLocale = normalized;
    if (normalized === this.#activeLocale) {
      return;
    }
    this.#selectLocale(normalized);
  }

  /** Returns the active translation locale code, or `undefined` for the primary email. */
  getLocale(): string | undefined {
    return this.#activeLocale;
  }

  /** Switches the active translation locale (or `undefined` for the primary email). */
  setLocale(locale: string | undefined): void {
    this.#selectLocale(normalizeLocale(locale));
  }

  /** Returns the active layout preset (`"studio"` or `"simple"`). */
  getPreset(): MailquiltPreset {
    return this.#preset;
  }

  /** Switches the active layout preset if allowed by `presets`. */
  setPreset(preset: MailquiltPreset): void {
    if (!this.#allowedPresets.includes(preset)) {
      return;
    }
    this.#topBarEvents.selectPreset(preset);
  }

  /** Opens the Rows drawer on desktop or the Rows sheet on phones. */
  openRows(): void {
    if (this.#phone) {
      this.#phoneSheet.openRows();
    } else {
      this.#adding.closePanel(false);
      if (!this.#rowsList.state.expanded) {
        this.#rowsList.toggleExpanded(false, false);
      }
    }
  }

  /** Closes the Rows drawer on desktop or active phone sheet. */
  closeRows(): void {
    if (this.#phone) {
      if (this.#phoneSheet.open) {
        this.#phoneSheet.forget();
        this.requestUpdate();
      }
    } else if (this.#rowsList.state.expanded) {
      this.#rowsList.toggleExpanded(true, false);
    }
  }

  /** Opens the Inspector panel (on-demand drawer in Simple/narrow mode, or More sheet on phones). */
  openInspector(): void {
    if (
      this.#phone ||
      this.#preset === "simple" ||
      !this.#layout.docksMore(this.#width)
    ) {
      this.#ai?.closeDrawer(false);
      this.#commentsOpen = false;
      if (!this.#barPanels.state.moreOpen) {
        this.#barPanels.toggleMore(false);
      }
    }
  }

  /** Opens the Add panel (or phone Add sheet) when in Edit Mode and not `readOnly`. */
  openAddPanel(): void {
    if (this.readOnly || this.#htmlEditor || this.#mode !== "edit") {
      return;
    }
    this.#adding.openPanel(false, !this.#phone);
  }

  /** Closes the Add panel (or phone Add sheet) if open. */
  closeAddPanel(): void {
    this.#adding.closePanel(false);
  }

  /** Opens the floating AI command bar when `ai` is configured, not in Check Mode, and not `readOnly`. */
  openAi(): void {
    if (this.readOnly || !this.ai || this.#mode === "check") {
      return;
    }
    this.#ensureAiLoaded((ctrl) => {
      if (!ctrl.drawer.open) {
        ctrl.toggleDrawer(false);
      }
    });
  }

  /** Closes the floating AI command bar if open. */
  closeAi(): void {
    this.#ai?.closeDrawer(false);
  }

  /** Opens the threaded review Comments panel when Comments are enabled. */
  openComments(): void {
    if (!this.#commentsEnabled || this.#commentsOpen) {
      return;
    }
    this.#toggleCommentsPanel(false);
  }

  /** Closes the review Comments panel if open. */
  closeComments(): void {
    this.#closeCommentsPanel(false);
  }

  /** Opens the Blocks ↔ Full HTML switch dialog when `allowHtmlMode` is enabled and not `readOnly`. */
  openHtmlSwitch(): void {
    if (
      this.readOnly ||
      !this.allowHtmlMode ||
      !(this.#editor || this.#htmlEditor)
    ) {
      return;
    }
    this.#topBarEvents.openHtmlSwitch?.();
  }

  /** Exits inline text editing in the selected Text or Heading Block. */
  exitTextEditing(): void {
    if (this.#selection.editingText) {
      this.#focus.focus({ on: "block" });
    }
  }

  /**
   * Focuses the first visible, enabled, tabbable control inside the editor's
   * Shadow DOM (descending into nested shadow roots and assigned slots).
   * Returns `false` when disconnected or when no focusable control exists.
   */
  focusFirst(): boolean {
    if (!this.isConnected) {
      return false;
    }
    return focusBoundaryElement(this.renderRoot, "first");
  }

  /**
   * Focuses the last visible, enabled, tabbable control inside the editor's
   * Shadow DOM (descending into nested shadow roots and assigned slots).
   * Returns `false` when disconnected or when no focusable control exists.
   */
  focusLast(): boolean {
    if (!this.isConnected) {
      return false;
    }
    return focusBoundaryElement(this.renderRoot, "last");
  }

  /**
   * Selects a Block, Column, or Row in the open email, or clears selection
   * with `null`. Unknown IDs and calls without a document are ignored without
   * changing the current selection.
   */
  select(target: SelectionTarget | null): void {
    if (target === null || target === undefined) {
      this.#selection.select(undefined);
      return;
    }
    const email = this.#editor?.getDocument();
    if (!email || typeof target !== "object") {
      return;
    }
    if ("blockId" in target && typeof target.blockId === "string") {
      if (locate(email, target.blockId)) {
        this.#selection.select({ blockId: target.blockId });
      }
      return;
    }
    if ("columnId" in target && typeof target.columnId === "string") {
      if (locateColumn(email, target.columnId)) {
        this.#selection.select({ columnId: target.columnId });
      }
      return;
    }
    if (
      "rowId" in target &&
      typeof target.rowId === "string" &&
      locateRow(email, target.rowId)
    ) {
      this.#selection.select({ rowId: target.rowId });
    }
  }

  /** Returns the currently selected Block, Column, or Row, or `null`. */
  getSelection(): SelectionTarget | null {
    const { blockId, columnId, rowId } = this.#selection;
    if (blockId !== undefined) {
      return { blockId };
    }
    if (columnId !== undefined) {
      return { columnId };
    }
    if (rowId !== undefined) {
      return { rowId };
    }
    return null;
  }

  /**
   * Applies validated remote Operations from a collaborator without touching
   * local undo/redo history, keeping local selection and focus intact unless a
   * remote delete removes the selected item.
   */
  applyRemote(
    operations: readonly Operation[] | readonly HtmlOperation[]
  ): ApplyRemoteResult {
    const htmlEditor = this.#htmlEditor;
    if (htmlEditor) {
      let result: ApplyRemoteResult | undefined;
      let listenerError: { error: unknown } | undefined;
      try {
        result = htmlEditor.applyRemote(operations as readonly HtmlOperation[]);
      } catch (error) {
        // Core notifies listeners only after applying >= 1 operation.
        listenerError = { error };
      }
      if (listenerError || (result?.ok && result.appliedCount > 0)) {
        const doc = htmlEditor.getDocument();
        this.#htmlMode?.onDocumentChanged(doc, true);
        this.requestUpdate();
        this.#emitChange(doc);
      }
      if (listenerError) {
        throw listenerError.error;
      }
      return result as ApplyRemoteResult;
    }
    const editor = this.#editor;
    if (!editor) {
      return {
        code: "invalidDocument",
        ok: false,
        reason: "<mailquilt-editor> has no document",
      };
    }
    let result: ApplyRemoteResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = editor.applyRemote(operations as readonly Operation[]);
    } catch (error) {
      // Core notifies listeners only after applying >= 1 operation.
      listenerError = { error };
    }
    if (listenerError || (result?.ok && result.appliedCount > 0)) {
      this.requestUpdate();
      this.#emitChange(editor.getDocument());
    }
    if (listenerError) {
      throw listenerError.error;
    }
    return result as ApplyRemoteResult;
  }

  /**
   * Imperatively sets or removes one remote collaborator's live presence entry
   * (merged with the declarative `presence` property). Pass `null` to clear.
   */
  setPresence(
    userId: string,
    state: Omit<CollaboratorPresence, "userId"> | null
  ): void {
    if (typeof userId !== "string" || userId.length === 0) {
      return;
    }
    if (state === null) {
      this.#imperativePresence.set(userId, null);
    } else {
      this.#imperativePresence.set(userId, { ...state, userId });
    }
    this.requestUpdate();
  }

  /** Clears all imperatively set collaborator presence overrides. */
  clearPresence(): void {
    if (this.#imperativePresence.size === 0) {
      return;
    }
    this.#imperativePresence.clear();
    this.requestUpdate();
  }

  /**
   * Calls `listener` with the Operations of every change to the open email,
   * including UI edits, `apply()`, `applyRemote()`, undo, and redo. Survives
   * new `value` loads and returns an unsubscribe function.
   */
  subscribeOperations(
    listener: (operations: readonly Operation[], meta: ChangeMeta) => void
  ): () => void {
    this.#operationListeners.add(listener);
    return () => {
      this.#operationListeners.delete(listener);
    };
  }

  /**
   * Calls `listener` with the `HtmlOperation`s of every change when a Full HTML
   * Mode document (`kind: "html"`) is open. Survives new `value` loads.
   */
  subscribeHtmlOperations(
    listener: (operations: readonly HtmlOperation[], meta: ChangeMeta) => void
  ): () => void {
    this.#htmlOperationListeners.add(listener);
    return () => {
      this.#htmlOperationListeners.delete(listener);
    };
  }

  override connectedCallback() {
    super.connectedCallback();
    // Laid out for its width from the first frame, rather than as on a laptop
    // and then, once the observer reports, as on a phone.
    const { clientWidth } = this;
    if (clientWidth > 0) {
      this.#width = clientWidth;
      this.#phone = clientWidth < PHONE_LAYOUT_WIDTH;
    }
    this.#resizeObserver ??= new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      const height = entry?.contentRect.height ?? 0;
      // Hiding the editor (via `hidden` or a `display: none` ancestor) reports
      // 0×0; keep the last layout so desktop panels never promote to modal sheets.
      if (width === 0 && height === 0) {
        this.#wasHidden = true;
        return;
      }
      const revealed = this.#wasHidden;
      this.#wasHidden = false;
      const phone = width < PHONE_LAYOUT_WIDTH;
      const changed =
        revealed ||
        phone !== this.#phone ||
        height !== this.#height ||
        this.#width < 920 !== width < 920 ||
        this.#width < 1120 !== width < 1120 ||
        this.#layout.fitChanged(this.#width, width) ||
        // Check draws its inbox smaller to fit, but on a phone.
        (this.#mode === "check" && !phone && width !== this.#width);
      // What's only on a phone closes with the phone layout.
      if (phone !== this.#phone) {
        this.#saveRow.close(false);
        this.#closeInspectorPopovers();
      }
      if (!phone) {
        this.#phoneSheet.forget();
      }
      this.#phone = phone;
      // As the keyboard may be open already, with no viewport event to come.
      this.#onViewport();
      this.#width = width;
      this.#height = height;
      if (changed) {
        // A frame later, as changing size inside this callback is reported as a
        // ResizeObserver loop error.
        cancelAnimationFrame(this.#resizeFrame);
        this.#resizeFrame = requestAnimationFrame(() => {
          this.#resizeFrame = 0;
          this.requestUpdate();
        });
      }
    });
    this.#resizeObserver.observe(this);
    this.#observeScrollBox();
    const view = this.ownerDocument.defaultView;
    const viewport = view?.visualViewport;
    view?.addEventListener("focus", this.#onWindowFocus);
    this.ownerDocument.addEventListener(
      "pointerdown",
      this.#onDocumentPointerdown,
      { capture: true }
    );
    for (const type of ["pointercancel", "pointerup"] as const) {
      this.ownerDocument.addEventListener(type, this.#onDocumentPointerEnd, {
        capture: true,
      });
    }
    this.ownerDocument.addEventListener("focusin", this.#onDocumentFocusin, {
      capture: true,
    });
    viewport?.addEventListener("resize", this.#onViewport);
    viewport?.addEventListener("scroll", this.#onViewport);
    for (const type of CLIPBOARD_EVENTS) {
      this.ownerDocument.addEventListener(type, this.#onDocumentClipboard, {
        capture: true,
      });
    }
    this.#dragging = createDragging({
      acceptsFiles: () =>
        !this.readOnly && this.#mode === "edit" && Boolean(this.uploadImage),
      isReadOnly: () => Boolean(this.readOnly),
      itemIds: (columnId) => {
        const email = this.#rendered;
        if (!email) {
          return [];
        }
        if (columnId !== undefined) {
          return (
            locateColumn(email, columnId)?.column.blocks.map(({ id }) => id) ??
            []
          );
        }
        return email.rows.map(({ id }) => id);
      },
      onDrop: (source, position) => {
        if (this.readOnly) {
          return;
        }
        if (!("savedRow" in source)) {
          if (
            "blockType" in source &&
            source.blockType === "custom" &&
            typeof source.props?.customType === "string"
          ) {
            const { customType } = source.props;
            const def = this.#customBlockMap.get(customType);
            this.#editing.drop(
              {
                blockType: "custom",
                props: {
                  customType,
                  data: def ? structuredClone(def.defaults) : {},
                },
              },
              position
            );
            return;
          }
          this.#editing.drop(source, position);
          return;
        }
        // A Row lands only between Rows.
        if ("rowIndex" in position) {
          this.#editing.addSavedRow(source.savedRow, false, position.rowIndex);
        }
      },
      onDropFiles: (files, target) => this.#uploads.drop(files, target),
      root: this.renderRoot,
      savedRow: (index) => this.#savedRows[index],
      // As it's drawn, which a drag goes by.
      takesFiles: (blockId) => {
        const email = this.#rendered;
        return email ? locate(email, blockId)?.block.type === "image" : false;
      },
    });
    this.#insertHover = createInsertHover(this.renderRoot);
    this.#rowPictures = createRowPictures(this.renderRoot);
    this.#emailPictures = createEmailPictures(this.renderRoot);
    this.#toolFitting = createToolFitting({
      onMove: () => this.#tooltips?.tooltips.sync(),
      root: this.renderRoot,
    });
    this.requestUpdate();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#resizeObserver?.disconnect();
    this.#scrollBoxObserver?.disconnect();
    this.#scrollBoxObserver = undefined;
    this.style.removeProperty("--_mq-scroll-box-height");
    cancelAnimationFrame(this.#resizeFrame);
    this.#resizeFrame = 0;
    const view = this.ownerDocument.defaultView;
    const viewport = view?.visualViewport;
    view?.removeEventListener("focus", this.#onWindowFocus);
    clearTimeout(this.#windowFocusTimer);
    this.#pickingPicker = false;
    this.ownerDocument.removeEventListener(
      "pointerdown",
      this.#onDocumentPointerdown,
      { capture: true }
    );
    for (const type of ["pointercancel", "pointerup"] as const) {
      this.ownerDocument.removeEventListener(type, this.#onDocumentPointerEnd, {
        capture: true,
      });
    }
    this.ownerDocument.removeEventListener("focusin", this.#onDocumentFocusin, {
      capture: true,
    });
    viewport?.removeEventListener("resize", this.#onViewport);
    viewport?.removeEventListener("scroll", this.#onViewport);
    for (const type of CLIPBOARD_EVENTS) {
      this.ownerDocument.removeEventListener(type, this.#onDocumentClipboard, {
        capture: true,
      });
    }
    this.#dragging?.destroy();
    this.#dragging = undefined;
    this.#insertHover?.destroy();
    this.#insertHover = undefined;
    this.#rowPictures?.destroy();
    this.#rowPictures = undefined;
    this.#emailPictures?.destroy();
    this.#emailPictures = undefined;
    this.#toolFitting?.destroy();
    this.#toolFitting = undefined;
    this.#tooltips?.tooltips.destroy();
    this.#tooltips = undefined;
    this.#documentGeneration += 1;
    this.#composerSubmitting = false;
    this.#replySubmittingThreadId = undefined;
    this.#abortAssetUploads();
    this.#uploads.clear();
    this.#mediaLibrary?.clear();
    // A play button still waiting to be drawn isn't, for an email no one sees.
    this.#videos.clear();
    this.#stylePanel.forget();
    this.#saveRow.destroy();
    this.#colorPicker.destroy();
    this.#ai?.destroy();
    this.#table.clear();
    this.#html.clear();
    this.#htmlMode?.destroy();
    this.#customBlock.clear();
    this.#backgroundImage.clear();
    this.#selection.clear();
    this.#check?.destroy();
    this.#pendingHtmlAction = undefined;
    this.#pendingMediaAction = undefined;
    this.#pendingAiAction = undefined;
    this.#failedLazyLoads.clear();
    this.#reset();
  }

  /**
   * Checks the Host app's fonts once for each list it gives, and loads the
   * email's web fonts into the page, which the Canvas draws in.
   */
  #takeFonts(changed: PropertyValues<this>, email: BlocksDocument | undefined) {
    if (changed.has("fonts")) {
      this.#fonts = usableFonts(this.fonts);
    }
    for (const font of email?.settings.fonts ?? []) {
      this.#webFonts.load(font);
    }
  }

  /**
   * Checks the Host app's Starter emails and Saved Rows once for each list it
   * gives, and notes an email that has had a Row as started.
   */
  #takeHostLists(
    changed: PropertyValues<this>,
    email: BlocksDocument | undefined
  ) {
    if (changed.has("starterEmails")) {
      this.#starters = usableStarters(this.starterEmails);
    }
    if (changed.has("savedRows")) {
      this.#savedRows = usableSavedRows(this.savedRows);
    }
    if (changed.has("saveRow") && !this.saveRow) {
      this.#saveRow.reset();
    }
    if (email?.rows.length) {
      this.#started = true;
    }
  }

  /** Reconciles local preset override when the host changes `preset`. */
  #takePreset(changed: PropertyValues<this>) {
    if (!changed.has("preset")) {
      return;
    }
    this.#chosenPreset = undefined;
    this.#saveRow.close(false);
    this.#colorPicker.close(false);
    this.#stylePanel.closePopover(false);
    if (this.#simple) {
      this.#adding.closePanel(false);
      this.#adding.closePicker(false);
      this.#barPanels.closeMore(false);
    } else {
      this.#closeTextPickersExcept();
    }
  }

  /** Refreshes ProseMirror slash placeholder decorations when simple-mode state changes. */
  #syncSlashPlaceholders(blocks: readonly { type: BlockType }[]) {
    const isOnlyText = blocks.length === 1 && blocks[0]?.type === "text";
    const key = `${this.#simple}:${isOnlyText}:${this.#text("simple.emptyEmailHint")}:${this.#text("simple.emptyParagraphHint")}`;
    if (key === this.#lastPlaceholderKey) {
      return;
    }
    this.#lastPlaceholderKey = key;
    for (const view of this.#views.values()) {
      view.refreshSlash();
    }
  }

  /** Reconciles the active mode when the email is empty or `modes` changes. */
  #reconcileMode() {
    const allowedModes = this.#allowedModes;
    if (this.#renderedHtml) {
      const isHtmlEmpty = this.#renderedHtml.html.trim().length === 0;
      if (isHtmlEmpty && this.#mode === "check") {
        this.#mode = "edit";
      }
      return;
    }
    if (!this.#rendered?.rows.length && allowedModes.includes("edit")) {
      this.#mode = "edit";
      return;
    }
    if (!allowedModes.includes(this.#mode)) {
      this.#mode = allowedModes[0] ?? "edit";
      if (this.#mode !== "edit") {
        this.#stylePanel.forget();
        this.#colorPicker.close(false);
      }
    }
  }

  #closeMutatingOverlaysForReadOnly() {
    this.#abortAssetUploads();
    this.#uploads.clear();
    this.#videos.clear();
    this.#drafts.clear();
    this.#check?.setAppliedFix(undefined);
    this.#selection.exitTextEditing();
    this.#barPanels.closePopover(false);
    this.#stylePanel.forget();
    this.#colorPicker.close(false);
    this.#adding.closePanel(false);
    this.#adding.closePicker(false);
    this.#saveRow.close(false);
    this.#ai?.reset();
    this.#linkForm.close();
    this.#mediaLibrary?.clear();
    this.#htmlMode?.closeSwitchDialog(false);
    this.#htmlMode?.closeSettings(false);
    this.#html.clear();
    this.#table.clear();
    this.#customBlock.clear();
    this.#backgroundImage.closeUrlEditor();
    this.#closeTextPickersExcept();
  }

  #syncHiddenChromeProps(changed: PropertyValues<this>) {
    if (changed.has("hideEmailStyle") && this.hideEmailStyle) {
      this.#stylePanel.forget();
      if (this.#colorPicker.openId?.startsWith("style-color:")) {
        this.#colorPicker.close(false);
      }
      if (this.#ai?.drawer.mode === "extractStyle") {
        this.#ai.setDrawerMode("chat");
        this.#ai.dismissExtractedStyle();
      }
    }
    if (changed.has("hideLocaleSwitcher") && this.hideLocaleSwitcher) {
      this.#localeMenuOpen = false;
    }
  }

  #syncChangedHostProps(changed: PropertyValues<this>) {
    if (changed.has("customBlocks")) {
      this.#syncCustomBlocks();
      this.#check?.forget();
    }
    if (changed.has("allowHtmlBlock") && !this.allowHtmlBlock) {
      this.#html.clear();
    }
    this.#syncHiddenChromeProps(changed);
    if (changed.has("readOnly") && this.readOnly) {
      this.#closeMutatingOverlaysForReadOnly();
    }
    if (changed.has("richTextPlugins")) {
      for (const view of this.#views.values()) {
        view.destroy();
      }
      this.#views.clear();
    }
    this.#takePreset(changed);
    this.#syncMediaProviders(changed);
    if (changed.has("mergeTags")) {
      this.#mergeTags = usableMergeTags(this.mergeTags);
      for (const view of this.#views.values()) {
        view.showMergeTags();
      }
      this.#fieldMergeTags.showMergeTags();
      this.#syncFormats();
    }
    // The export names the icons' folder, and the check reads the Merge Tags.
    if (changed.has("socialIconsUrl")) {
      this.#failedImages.clear();
    }
    const checkInvalidatingProps = [
      "socialIconsUrl",
      "subject",
      "preheader",
      "mergeTags",
      "mergeTagSyntax",
      "personas",
      "brand",
      "checkLinks",
      "checkRules",
      "compatibility",
      "requireMergeTagFallbacks",
    ] as const;
    if (checkInvalidatingProps.some((prop) => changed.has(prop))) {
      this.#check?.forget();
    }
  }

  #syncRenderedDocument(changed: PropertyValues<this>) {
    const currentValue = this.value;
    if (currentValue && isHtmlDocument(currentValue)) {
      this.#rendered = undefined;
      this.#renderedHtml = currentValue;
      if (
        changed.has("allowHtmlMode") ||
        changed.has("mergeTagSyntax") ||
        changed.has("readOnly")
      ) {
        this.#htmlMode?.onDocumentChanged(currentValue, true);
      }
      return;
    }
    this.#rendered = currentValue;
    this.#renderedHtml = undefined;
  }

  #loadActiveLazyModules() {
    this.#flushLazyStyles();
    if (this.#mode === "check") {
      this.#ensureCheckLoaded();
      this.#check?.ensure();
    }
    if (this.#renderedHtml) {
      this.#ensureHtmlModeLoaded();
    }
    if (this.ai) {
      this.#ensureAiLoaded();
    }
    if (this.#collaborators.length > 0 || this.#commentsEnabled) {
      this.#ensureCollabLoaded();
    }
  }

  async #waitForLazyLoads(
    result: boolean,
    remainingPasses: number
  ): Promise<boolean> {
    const pending = [
      this.#checkLoading,
      this.#htmlModeLoading,
      this.#mediaLoading,
      this.#aiLoading,
      this.#collabLoading,
    ].filter((load): load is Promise<void> => load !== undefined);
    if (pending.length === 0 || remainingPasses <= 0) {
      return result;
    }
    await Promise.allSettled(pending);
    const next = await super.getUpdateComplete();
    return this.#waitForLazyLoads(next, remainingPasses - 1);
  }

  protected override async getUpdateComplete(): Promise<boolean> {
    const result = await super.getUpdateComplete();
    return this.#waitForLazyLoads(result, 4);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    this.#syncChangedHostProps(changed);
    this.#syncRenderedDocument(changed);
    this.#takeHostLists(changed, this.#rendered);
    this.#reconcileMode();
    this.#phoneSheet.openFor(this.#rendered);
    this.#pruneRefusal();
    if (this.isConnected) {
      this.#loadActiveLazyModules();
    }
    const email = this.isConnected ? this.#rendered : undefined;
    this.#takeFonts(changed, email);
    const blocks = email ? blocksIn(email) : [];
    const blockIds = new Set(blocks.map(({ id }) => id));
    this.#rowsList.prune(blockIds);
    this.#focus.beforeUpdate();
    if (email) {
      const drawnByColumn = new Map(
        email.rows.flatMap((row) =>
          isHiddenOn(row, this.#device) && this.#notOnDevice !== "fade"
            ? []
            : row.columns.map(
                (column) =>
                  [
                    column.id,
                    (this.#notOnDevice === "hide"
                      ? column.blocks.filter(
                          (block) => !isHiddenOn(block, this.#device)
                        )
                      : column.blocks
                    ).map(({ id }) => id),
                  ] as const
              )
        )
      );
      this.#adding.beforeUpdate(
        new Map(
          email.rows.flatMap(({ columns }) =>
            columns.map(
              (column) =>
                [
                  column.id,
                  {
                    all: column.blocks.map(({ id }) => id),
                    drawn: drawnByColumn.get(column.id),
                  },
                ] as const
            )
          )
        )
      );
      const columnIds = new Set(
        email.rows.flatMap(({ columns }) => columns.map(({ id }) => id))
      );
      const rowIds = new Set(email.rows.map(({ id }) => id));
      this.#saveRow.prune(rowIds);
      this.#barPanels.prunePaddingBySide(
        new Set([...blockIds, ...columnIds, ...rowIds])
      );
      this.#selection.beforeUpdate({
        blockIds,
        columnIds,
        rowIds,
      });
      if (this.#barPanels.state.popover !== undefined) {
        const target = targetOf({
          selectedBlock: this.#editing.selectedBlock(email),
          selectedColumn: this.#editing.selectedColumn(email),
          selectedRow: this.#editing.selectedRow(email),
        });
        this.#barPanels.beforeUpdate(
          openablePopovers(target, this.#phone, this.#barPanels.state.moreOpen)
        );
      }
    }
    // Lit still updates detached elements, and nothing would destroy these
    // views. connectedCallback requests an update that creates them instead.
    if (!this.isConnected) {
      return;
    }
    const resolvedBlocks =
      email && this.#activeLocale
        ? blocksIn(resolveDocumentLocale(email, this.#activeLocale))
        : blocks;
    for (const block of resolvedBlocks) {
      if (hasRichText(block) && !this.#views.has(block.id)) {
        const { canBold, schema } = BLOCK_VIEWS[block.type].text;
        const pluginBinding = resolveRichTextPlugins(this.richTextPlugins, {
          blockId: block.id,
          blockType: block.type,
          schema,
        });
        this.#views.set(
          block.id,
          createTextBlockView({
            canBold,
            content: block.props.content,
            extraPlugins: pluginBinding?.plugins,
            label: this.#textLabel(block.type),
            managesRemoteSync: pluginBinding?.managesRemoteSync,
            mergeTags: this.#mergeTagsGiven,
            onChange: (next) => this.#commitText(block.id, next),
            onDestroy: pluginBinding?.destroy,
            onFocus: () => {
              // As on the Block: focus back in the text closes the link field.
              this.#linkForm.close();
              this.#ai?.closeRewrite(false);
              if (this.readOnly) {
                this.#selection.onBlockFocus(block.id);
              } else {
                this.#selection.onTextFocus(block.id);
              }
            },
            onKeyAnswered: (event) => this.#keys.onTextKeyAnswered(event),
            onPickerKey: (event) => this.#keys.onPickerKey(event),
            ...(block.type === "text"
              ? {
                  onSlashKey: (event: KeyboardEvent) =>
                    this.#keys.onSlashKey(event),
                  slashMenu: {
                    allowedBlocks: () => this.#allowedBlocks,
                    customBlocks: () => this.#slashCustomBlocks(),
                    enabled: () => this.#simple && !this.readOnly,
                    placeholder: () => this.#slashPlaceholder(),
                    text: this.#text,
                  },
                }
              : {}),
            onStateChange: () => this.#syncFormats(),
            onTypingBreak: () => {
              this.#typingSession += 1;
            },
            readOnly: Boolean(this.readOnly),
            schema,
          })
        );
      }
    }
    this.#removeViewsExcept(blockIds);
    const typeOf = new Map(blocks.map(({ id, type }) => [id, type]));
    const isReadOnly = Boolean(this.readOnly);
    for (const [blockId, view] of this.#views) {
      const type = typeOf.get(blockId);
      if (type) {
        view.setLabel(this.#textLabel(type));
      }
      view.setLang(this.#emailLang);
      view.setReadOnly(isReadOnly);
      view.setTabStop(blockId === this.#selection.blockId);
    }
    this.#syncSlashPlaceholders(blocks);
  }

  protected override updated() {
    // First, so focus that moves scrolls to where the tools end up.
    this.#toolFitting?.sync();
    // Before focus moves, as it goes into them.
    if (
      this.isConnected &&
      this.shadowRoot &&
      this.getClientRects().length > 0
    ) {
      openSheets(this.shadowRoot);
      syncSheetStatus(
        this.shadowRoot,
        this.#announcements.takePending(),
        this.#text("language")
      );
    }
    this.#rowPictures?.sync();
    this.#emailPictures?.sync();
    this.#saveRow.place(this.renderRoot);
    this.#colorPicker.place();
    const inspectorKey =
      this.#selection.blockId ??
      this.#selection.columnId ??
      this.#selection.rowId ??
      "email";
    if (inspectorKey !== this.#lastInspectorKey) {
      this.#lastInspectorKey = inspectorKey;
      this.#colorPicker.close(false);
      const body = this.shadowRoot?.querySelector(".more-body");
      if (body instanceof HTMLElement) {
        body.scrollTop = 0;
      }
    }
    this.#focus.afterUpdate();
    this.#fixNote?.sync();
    if (this.isConnected && this.shadowRoot) {
      this.#flushLazyStyles();
      this.#stylePanel.sync(this.shadowRoot);
      this.#syncTooltips(this.shadowRoot);
      showHighlightedTag(this.shadowRoot);
      showHighlightedSlashItem(this.shadowRoot);
      this.#htmlMode?.syncAfterUpdate(
        this.#renderedHtml ?? this.#rendered,
        this.#mode === "check"
      );
      this.#emitLocalPresenceIfChanged();
      this.#emitViewAndSelectionIfChanged();
    }
  }

  get #collaborators(): CollaboratorPresence[] {
    return resolveCollaborators(
      this.presence,
      this.#imperativePresence,
      this.currentUser?.id
    );
  }

  get #commentsEnabled(): boolean {
    return this.comments !== undefined || this.createComment !== undefined;
  }

  #localPresenceTarget(): PresenceTarget {
    if (this.#htmlEditor) {
      return { type: "html" };
    }
    const { blockId, columnId, rowId } = this.#selection;
    if (blockId !== undefined) {
      return { blockId, type: "block" };
    }
    if (columnId !== undefined) {
      return { columnId, type: "column" };
    }
    if (rowId !== undefined) {
      return { rowId, type: "row" };
    }
    return { type: "email" };
  }

  #emitLocalPresenceIfChanged() {
    const hasDocument = Boolean(this.#editor || this.#htmlEditor);
    if (!hasDocument && this.#lastLocalPresence === undefined) {
      return;
    }
    const next: LocalPresenceState = hasDocument
      ? {
          editing: this.#mode === "edit" && this.#selection.editingText,
          mode: this.#mode,
          target: this.#localPresenceTarget(),
        }
      : {
          editing: false,
          mode: this.#mode,
          target: { type: "email" },
        };
    if (isSameLocalPresence(this.#lastLocalPresence, next)) {
      return;
    }
    this.#lastLocalPresence = next;
    this.dispatchEvent(
      new CustomEvent("mq-presence", {
        bubbles: true,
        composed: true,
        detail: next,
      })
    );
  }

  #emitViewAndSelectionIfChanged() {
    const hasDocument = Boolean(this.#editor || this.#htmlEditor);
    if (
      !hasDocument &&
      this.#lastSelectionKey === undefined &&
      this.#lastViewState === undefined
    ) {
      return;
    }
    const selection = hasDocument ? this.getSelection() : null;
    const selKey = MailquiltEditor.#selectionKeyOf(selection);
    if (
      this.#lastSelectionKey !== undefined &&
      selKey !== this.#lastSelectionKey
    ) {
      this.#lastSelectionKey = selKey;
      this.dispatchEvent(
        new CustomEvent("mq-selection-change", {
          bubbles: true,
          composed: true,
          detail: { selection },
        })
      );
    } else if (this.#lastSelectionKey === undefined && hasDocument) {
      this.#lastSelectionKey = selKey;
    }

    const nextView = {
      canRedo: this.canRedo,
      canUndo: this.canUndo,
      device: this.#device,
      locale: this.#activeLocale,
      mode: this.#mode,
      preset: this.#preset,
    };
    const prev = this.#lastViewState;
    if (
      prev !== undefined &&
      (prev.mode !== nextView.mode ||
        prev.device !== nextView.device ||
        prev.preset !== nextView.preset ||
        prev.locale !== nextView.locale ||
        prev.canUndo !== nextView.canUndo ||
        prev.canRedo !== nextView.canRedo)
    ) {
      this.#lastViewState = nextView;
      this.dispatchEvent(
        new CustomEvent("mq-view-change", {
          bubbles: true,
          composed: true,
          detail: nextView,
        })
      );
    } else if (prev === undefined && hasDocument) {
      this.#lastViewState = nextView;
    }
  }

  async #focusPresenceTrigger() {
    await this.updateComplete;
    findPlace(
      this.renderRoot,
      this.#phone ? "topMenuButton" : "presenceToggle"
    )?.focus();
  }

  async #focusCommentsTrigger() {
    await this.updateComplete;
    findPlace(this.renderRoot, "commentsToggle")?.focus();
  }

  async #focusPresencePopover(fromKeyboard: boolean) {
    await this.updateComplete;
    if (fromKeyboard) {
      this.shadowRoot
        ?.querySelector<HTMLButtonElement>(".collab-peer-row")
        ?.focus();
    } else {
      this.shadowRoot
        ?.querySelector<HTMLElement>(".collab-popover")
        ?.focus({ preventScroll: true });
    }
  }

  async #focusCommentsClose() {
    await this.updateComplete;
    this.shadowRoot
      ?.querySelector<HTMLElement>('[data-testid="comments-close"]')
      ?.focus();
  }

  async #scrollThreadIntoView(threadId: string) {
    await this.updateComplete;
    this.shadowRoot
      ?.querySelector<HTMLElement>(`[data-thread-id="${CSS.escape(threadId)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }

  async #scrollTargetIntoView(target: PresenceTarget | CommentTarget) {
    await this.updateComplete;
    const reduced =
      this.ownerDocument.defaultView?.matchMedia?.(
        "(prefers-reduced-motion: reduce)"
      ).matches ?? false;
    const behavior: ScrollBehavior = reduced ? "auto" : "smooth";
    if (target.type === "block") {
      findBlock(this.renderRoot, target.blockId)?.scrollIntoView({
        behavior,
        block: "center",
      });
    } else if (target.type === "column") {
      this.shadowRoot
        ?.querySelector<HTMLElement>(
          `[data-column-id="${CSS.escape(target.columnId)}"]`
        )
        ?.scrollIntoView({
          behavior,
          block: "center",
        });
    } else if (target.type === "row") {
      findRow(this.renderRoot, target.rowId)?.scrollIntoView({
        behavior,
        block: "center",
      });
    }
  }

  async #runThreadAction(threadId: string, action: () => Promise<void> | void) {
    const generation = this.#documentGeneration;
    try {
      await action();
    } catch (error) {
      if (generation !== this.#documentGeneration || !this.isConnected) {
        return;
      }
      this.#replyErrors.set(
        threadId,
        error instanceof Error && error.message
          ? error.message
          : this.#text("collab.actionFailed")
      );
      this.requestUpdate();
    }
  }

  #togglePresencePopover(fromKeyboard: boolean) {
    this.#presencePopoverOpen = !this.#presencePopoverOpen;
    if (this.#presencePopoverOpen) {
      this.#localeMenuOpen = false;
      if (this.#phone) {
        this.#phoneSheet.forget();
        this.#commentsOpen = false;
      }
    }
    this.requestUpdate();
    if (this.#presencePopoverOpen && !this.#phone) {
      void this.#focusPresencePopover(fromKeyboard);
    }
  }

  #closePresencePopover(returnFocus: boolean) {
    if (!this.#presencePopoverOpen) {
      return;
    }
    this.#presencePopoverOpen = false;
    this.requestUpdate();
    if (returnFocus) {
      void this.#focusPresenceTrigger();
    }
  }

  #toggleCommentsPanel(fromKeyboard: boolean) {
    this.#commentsOpen = !this.#commentsOpen;
    if (this.#commentsOpen) {
      this.#ensureCollabLoaded(true);
      this.#presencePopoverOpen = false;
      this.#localeMenuOpen = false;
      this.#ai?.closeDrawer(false);
      this.#closeInspectorPopovers();
      if (!this.#layout.docksMore(this.#width) || this.#simple) {
        this.#barPanels.closeMore(false);
      }
      if (this.#phone) {
        this.#phoneSheet.forget();
      }
    }
    this.requestUpdate();
    if (this.#commentsOpen && fromKeyboard) {
      void this.#focusCommentsClose();
    }
  }

  #closeCommentsPanel(returnFocus: boolean) {
    if (!this.#commentsOpen) {
      return;
    }
    this.#commentsOpen = false;
    this.requestUpdate();
    if (returnFocus) {
      void this.#focusCommentsTrigger();
    }
  }

  #openCommentsForTarget(target: CommentTarget) {
    const matching = (this.comments ?? []).find(
      (thread) =>
        !thread.resolved &&
        thread.target.type === target.type &&
        ((target.type === "block" &&
          thread.target.type === "block" &&
          thread.target.blockId === target.blockId) ||
          (target.type === "row" &&
            thread.target.type === "row" &&
            thread.target.rowId === target.rowId) ||
          target.type === "email")
    );
    this.#commentsFilter = "open";
    this.#activeThreadId = matching?.id;
    this.#presencePopoverOpen = false;
    this.#commentsOpen = true;
    this.#ensureCollabLoaded(true);
    this.#closeInspectorPopovers();
    if (!this.#layout.docksMore(this.#width) || this.#simple) {
      this.#barPanels.closeMore(false);
    }
    if (this.#phone) {
      this.#phoneSheet.forget();
    }
    this.requestUpdate();
    if (matching) {
      void this.#scrollThreadIntoView(matching.id);
    }
  }

  #jumpToTarget(target: PresenceTarget | CommentTarget, mode?: Mode) {
    if (mode && this.#allowedModes.includes(mode) && this.#mode !== mode) {
      this.#mode = mode;
    } else if (
      (target.type === "block" ||
        target.type === "column" ||
        target.type === "row") &&
      this.#mode !== "edit" &&
      this.#allowedModes.includes("edit")
    ) {
      this.#mode = "edit";
    }
    const email = this.#editor?.getDocument();
    if (email) {
      if (target.type === "block" && locate(email, target.blockId)) {
        this.#selection.select({ blockId: target.blockId });
      } else if (
        target.type === "column" &&
        locateColumn(email, target.columnId)
      ) {
        this.#selection.select({ columnId: target.columnId });
      } else if (target.type === "row" && locateRow(email, target.rowId)) {
        this.#selection.select({ rowId: target.rowId });
      }
    }
    this.#presencePopoverOpen = false;
    if (this.#phone) {
      this.#commentsOpen = false;
      this.#phoneSheet.forget();
    }
    this.requestUpdate();
    void this.#scrollTargetIntoView(target);
  }

  #currentComposerTarget(): CommentTarget {
    if (this.#composerWholeEmail || this.#htmlEditor) {
      return { type: "email" };
    }
    if (this.#selection.blockId !== undefined) {
      return { blockId: this.#selection.blockId, type: "block" };
    }
    if (this.#selection.rowId !== undefined) {
      return { rowId: this.#selection.rowId, type: "row" };
    }
    return { type: "email" };
  }

  async #submitNewComment() {
    const handler = this.createComment;
    const body = this.#composerText.trim();
    if (!handler || body.length === 0 || this.#composerSubmitting) {
      return;
    }
    const generation = this.#documentGeneration;
    this.#composerSubmitting = true;
    this.#composerError = undefined;
    this.requestUpdate();
    try {
      await handler({ body, target: this.#currentComposerTarget() });
      if (generation !== this.#documentGeneration || !this.isConnected) {
        return;
      }
      this.#composerText = "";
      this.#composerError = undefined;
    } catch (error) {
      if (generation !== this.#documentGeneration || !this.isConnected) {
        return;
      }
      this.#composerError =
        error instanceof Error && error.message
          ? error.message
          : this.#text("collab.postFailed");
    } finally {
      if (generation === this.#documentGeneration && this.isConnected) {
        this.#composerSubmitting = false;
        this.requestUpdate();
      }
    }
  }

  async #submitReplyComment(threadId: string) {
    const handler = this.replyToComment;
    const body = (this.#replyDrafts.get(threadId) ?? "").trim();
    if (!handler || body.length === 0 || this.#replySubmittingThreadId) {
      return;
    }
    const generation = this.#documentGeneration;
    this.#replySubmittingThreadId = threadId;
    this.#replyErrors.delete(threadId);
    this.requestUpdate();
    try {
      await handler({ body, threadId });
      if (generation !== this.#documentGeneration || !this.isConnected) {
        return;
      }
      this.#replyDrafts.delete(threadId);
      this.#replyErrors.delete(threadId);
    } catch (error) {
      if (generation !== this.#documentGeneration || !this.isConnected) {
        return;
      }
      this.#replyErrors.set(
        threadId,
        error instanceof Error && error.message
          ? error.message
          : this.#text("collab.postFailed")
      );
    } finally {
      if (generation === this.#documentGeneration && this.isConnected) {
        this.#replySubmittingThreadId = undefined;
        this.requestUpdate();
      }
    }
  }

  readonly #commentsPanelEvents: CommentsPanelEvents = {
    onActivateThread: (threadId) => {
      this.#activeThreadId = threadId;
      this.requestUpdate();
    },
    onClose: (fromKeyboard) => this.#closeCommentsPanel(fromKeyboard),
    onComposerInput: (value) => {
      this.#composerText = value;
      if (this.#composerError) {
        this.#composerError = undefined;
      }
      this.requestUpdate();
    },
    onCreateSubmit: () => {
      void this.#submitNewComment();
    },
    onDeleteMessage: (threadId, messageId) => {
      void this.#runThreadAction(threadId, () =>
        this.deleteComment?.({ messageId, threadId })
      );
    },
    onDeleteThread: (threadId) => {
      void this.#runThreadAction(threadId, () =>
        this.deleteComment?.({ threadId })
      );
    },
    onFilterChange: (tab) => {
      this.#commentsFilter = tab;
      this.requestUpdate();
    },
    onJumpToTarget: (target, threadId) => {
      this.#activeThreadId = threadId;
      this.#jumpToTarget(target);
    },
    onReplyInput: (threadId, value) => {
      this.#replyDrafts.set(threadId, value);
      if (this.#replyErrors.has(threadId)) {
        this.#replyErrors.delete(threadId);
      }
      this.requestUpdate();
    },
    onReplySubmit: (threadId) => {
      void this.#submitReplyComment(threadId);
    },
    onResetComposerTarget: () => {
      this.#composerWholeEmail = true;
      this.requestUpdate();
    },
    onResolveToggle: (threadId, resolved) => {
      void this.#runThreadAction(threadId, () =>
        this.resolveComment?.({ resolved, threadId })
      );
    },
  };

  #commentsPanelModel(
    email: BlocksDocument | undefined,
    isDocked: boolean
  ): CommentsPanelModel {
    return {
      activeThreadId: this.#activeThreadId,
      canCreate: Boolean(this.createComment),
      canDelete: Boolean(this.deleteComment),
      canReply: Boolean(this.replyToComment),
      canResolve: Boolean(this.resolveComment),
      composerError: this.#composerError,
      composerSubmitting: this.#composerSubmitting,
      composerTarget: this.#currentComposerTarget(),
      composerText: this.#composerText,
      currentUser: this.currentUser,
      email,
      filter: this.#commentsFilter,
      isDocked,
      lang: this.#text("language"),
      phone: this.#phone,
      replyDrafts: this.#replyDrafts,
      replyErrorByThread: this.#replyErrors,
      replySubmittingThreadId: this.#replySubmittingThreadId,
      text: this.#text,
      threads: this.comments ?? [],
    };
  }

  #renderPhoneCollaborationSheets(
    email: BlocksDocument | undefined,
    phone: boolean,
    text: Text
  ) {
    const collabMod = this.#collabMod;
    if (!phone || !collabMod) {
      return nothing;
    }
    if (this.#commentsOpen && this.#commentsEnabled) {
      return collabMod.renderPhoneCommentsSheet(
        this.#commentsPanelModel(email, false),
        this.#commentsPanelEvents
      );
    }
    const collaborators = this.#collaborators;
    if (this.#presencePopoverOpen && collaborators.length > 0) {
      return collabMod.renderPhonePresenceSheet({
        collaborators,
        email,
        onClose: () => this.#closePresencePopover(true),
        onJumpToPeer: (peer) =>
          this.#jumpToTarget(peer.target ?? { type: "email" }, peer.mode),
        text,
      });
    }
    return nothing;
  }

  #syncTextViewsForActiveLocale(doc: BlocksDocument) {
    const resolved = this.#activeLocale
      ? resolveDocumentLocale(doc, this.#activeLocale)
      : doc;
    for (const block of blocksIn(resolved)) {
      if (hasRichText(block)) {
        this.#views.get(block.id)?.setContent(block.props.content);
      }
    }
  }

  async #focusLocaleTrigger() {
    await this.updateComplete;
    this.shadowRoot
      ?.querySelector<HTMLButtonElement>(".locale-trigger")
      ?.focus();
  }

  async #focusLocaleMenuOption() {
    await this.updateComplete;
    const menu = this.shadowRoot?.querySelector<HTMLElement>(".locale-menu");
    if (!menu) {
      return;
    }
    const target =
      menu.querySelector<HTMLButtonElement>(
        '.locale-option[aria-checked="true"]'
      ) ?? menu.querySelector<HTMLButtonElement>(".locale-option");
    target?.focus();
  }

  #closeLocaleMenu(returnFocus: boolean) {
    if (!this.#localeMenuOpen) {
      return;
    }
    this.#localeMenuOpen = false;
    this.requestUpdate();
    if (returnFocus) {
      void this.#focusLocaleTrigger();
    }
  }

  #toggleLocaleMenu(_fromKeyboard: boolean) {
    this.#localeMenuOpen = !this.#localeMenuOpen;
    this.requestUpdate();
    if (this.#localeMenuOpen) {
      void this.#focusLocaleMenuOption();
    }
  }

  #selectLocale(nextLocale: string | undefined, returnFocus = false) {
    const normalized = normalizeLocale(nextLocale);
    const previous = this.#activeLocale;
    this.#localeMenuOpen = false;
    if (this.#phone && this.#phoneSheet.open === "menu") {
      this.#phoneSheet.forget();
    }
    if (normalized === previous) {
      this.requestUpdate();
    } else {
      this.#activeLocale = normalized;
      this.#check?.forget();
      const doc = this.#editor?.getDocument();
      if (doc) {
        this.#syncTextViewsForActiveLocale(doc);
      }
      this.requestUpdate("locale", previous);
    }
    if (returnFocus) {
      void this.#focusLocaleTrigger();
    }
  }

  #historyFlags() {
    const active = this.#htmlEditor ?? this.#editor;
    return {
      canRedo: active?.canRedo() ?? false,
      canUndo: active?.canUndo() ?? false,
    };
  }

  #topBarCollabControls(
    email: BlocksDocument | undefined,
    phone: boolean,
    compact: boolean,
    collaborators: readonly CollaboratorPresence[]
  ) {
    const collabMod = this.#collabMod;
    if (!collabMod) {
      return {
        commentsControl: undefined,
        phoneCommentsControl: undefined,
        phonePresenceItem: undefined,
        presenceControl: undefined,
      };
    }
    const openCount = (this.comments ?? []).filter(
      (thread) => !thread.resolved
    ).length;
    if (phone) {
      return {
        commentsControl: undefined,
        phoneCommentsControl: collabMod.renderPhoneCommentsButton({
          enabled: this.#commentsEnabled,
          onToggle: (fromKeyboard) => this.#toggleCommentsPanel(fromKeyboard),
          open: this.#commentsOpen,
          openCount,
          text: this.#text,
        }),
        phonePresenceItem: collabMod.renderPhonePresenceMenuItem({
          collaborators,
          onOpen: () => {
            this.#phoneSheet.forget();
            this.#presencePopoverOpen = true;
            this.requestUpdate();
          },
          text: this.#text,
        }),
        presenceControl: undefined,
      };
    }
    return {
      commentsControl: collabMod.renderTopBarCommentsToggle({
        enabled: this.#commentsEnabled,
        onToggle: (fromKeyboard) => this.#toggleCommentsPanel(fromKeyboard),
        open: this.#commentsOpen,
        openCount,
        text: this.#text,
      }),
      phoneCommentsControl: undefined,
      phonePresenceItem: undefined,
      presenceControl: collabMod.renderTopBarPresence({
        collaborators,
        compact,
        email,
        maxVisible: this.#width > 0 && this.#width < 920 ? 1 : undefined,
        onClose: (returnFocus) => this.#closePresencePopover(returnFocus),
        onJumpToPeer: (peer) =>
          this.#jumpToTarget(peer.target ?? { type: "email" }, peer.mode),
        onToggle: (fromKeyboard) => this.#togglePresencePopover(fromKeyboard),
        open: this.#presencePopoverOpen,
        text: this.#text,
      }),
    };
  }

  #topBarOptionalState(htmlDoc: HtmlDocument | undefined) {
    return {
      ai: this.ai
        ? {
            open: this.#ai?.drawer.open ?? false,
            pendingCount: this.#ai?.diff?.entries.length ?? 0,
          }
        : undefined,
      htmlMode:
        htmlDoc || this.allowHtmlMode
          ? {
              active: htmlDoc !== undefined,
              canSwitch: Boolean(this.allowHtmlMode && !this.readOnly),
              hideSwitchToHtml: shellHtmlMenuEditors.has(this),
              phoneTab: this.#htmlMode?.phoneTab ?? "code",
            }
          : undefined,
    };
  }

  #topBarState(
    email: BlocksDocument | undefined,
    htmlDoc: HtmlDocument | undefined,
    allowedModes: readonly Mode[]
  ) {
    const mode = this.#mode;
    const phone = this.#phone;
    const localeOptions =
      email && !this.hideLocaleSwitcher
        ? buildLocaleOptions(email, this.availableLocales, this.#text)
        : [];
    const isEmpty = htmlDoc
      ? htmlDoc.html.trim().length === 0
      : !email?.rows.length;
    const collaborators = this.#collaborators;
    const compact = !phone && this.#width > 0 && this.#width < 1120;
    return {
      ...this.#topBarOptionalState(htmlDoc),
      ...this.#historyFlags(),
      checkCount: this.#check?.count,
      ...this.#topBarCollabControls(email, phone, compact, collaborators),
      compact,
      device: this.#device,
      inspectorOpen: this.#barPanels.state.moreOpen,
      isEmpty,
      localeControl: renderLocaleSwitcher({
        activeLocale: this.#activeLocale,
        onClose: (returnFocus) => this.#closeLocaleMenu(returnFocus),
        onSelect: (code, returnFocus) => this.#selectLocale(code, returnFocus),
        onToggle: (fromKeyboard) => this.#toggleLocaleMenu(fromKeyboard),
        open: this.#localeMenuOpen,
        options: localeOptions,
        text: this.#text,
      }),
      mode,
      modes: allowedModes,
      phone: phone
        ? {
            menuOpen: this.#phoneSheet.open !== undefined,
            typing:
              !this.readOnly && mode === "edit" && this.#selection.editingText,
          }
        : undefined,
      phoneLocaleSection: phone
        ? renderPhoneLocaleSection({
            activeLocale: this.#activeLocale,
            onSelect: (code) => this.#selectLocale(code),
            options: localeOptions,
            text: this.#text,
          })
        : undefined,
      preset: this.#preset,
      presets: this.#allowedPresets,
      readOnly: Boolean(this.readOnly),
      text: this.#text,
    };
  }

  #renderDesktopOverlayComments(
    email: BlocksDocument | undefined,
    htmlDoc: HtmlDocument | undefined,
    mode: Mode,
    phone: boolean
  ) {
    const collabMod = this.#collabMod;
    if (
      !collabMod ||
      phone ||
      !this.#commentsOpen ||
      !this.#commentsEnabled ||
      (htmlDoc === undefined && mode !== "check")
    ) {
      return nothing;
    }
    return collabMod.renderCommentsPanel(
      this.#commentsPanelModel(email, false),
      this.#commentsPanelEvents
    );
  }

  #renderPhoneAiDrawer(
    email: BlocksDocument | undefined,
    phone: boolean,
    mode: Mode,
    text: Text
  ) {
    const aiMod = this.#aiMod;
    const ai = this.#ai;
    if (!(
      aiMod &&
      ai &&
      phone &&
      email &&
      this.ai &&
      ai.drawer.open &&
      mode !== "check"
    )) {
      return nothing;
    }
    return aiMod.renderAiPhoneSheet({
      controller: ai,
      hideEmailStyle: Boolean(this.hideEmailStyle),
      isEmpty: !email.rows.length,
      scopeLabel: this.#aiScopeLabel(email),
      text,
    });
  }

  #renderHtmlDocPanels(
    htmlDoc: HtmlDocument,
    mode: Mode,
    phone: boolean,
    text: Text
  ) {
    if (mode === "check") {
      return html`
        <div
          aria-labelledby=${modeTabId("check")}
          class="mode-panel"
          id=${modePanelId("check")}
          role="tabpanel"
        >
          ${this.#renderCheck(htmlDoc)}
        </div>
      `;
    }
    const editableHtmlMode = Boolean(this.allowHtmlMode && !this.readOnly);
    const labelledBy =
      phone &&
      editableHtmlMode &&
      (this.#htmlMode?.phoneTab ?? "code") === "preview"
        ? "mode-tab-html-preview"
        : modeTabId("edit");
    let workspaceContent: unknown = nothing;
    if (this.#htmlMod && this.#htmlMode) {
      workspaceContent = this.#htmlMod.renderHtmlWorkspace({
        allowHtmlMode: editableHtmlMode,
        controller: this.#htmlMode,
        doc: htmlDoc,
        hideEmailFields: this.hideEmailFields,
        onUpdateHtml: (next) => this.#applyHtmlEdit(next),
        onUpdateSettings: (settings) => this.#applyHtmlSettings(settings),
        phone,
        text,
      });
    } else if (this.#failedLazyLoads.has("html")) {
      workspaceContent = html`<p class="ui" role="alert">
        ${text("htmlMode.switchFailed")}
      </p>`;
    }
    return html`
      <div
        aria-labelledby=${labelledBy}
        class="mode-panel"
        id=${modePanelId("edit")}
        role="tabpanel"
      >
        ${workspaceContent}
      </div>
    `;
  }

  #renderHtmlSwitchModal(
    activeDoc: EmailDocument | undefined,
    phone: boolean,
    text: Text
  ) {
    if (!(this.#htmlMod && this.#htmlMode)) {
      return nothing;
    }
    return this.#htmlMod.renderHtmlSwitchDialog({
      controller: this.#htmlMode,
      doc: activeDoc,
      hasImportHtml: Boolean(this.importHtml),
      phone,
      text,
    });
  }

  /**
   * With no email, nothing, unless something is in the top bar's slots, such
   * as the Shell's name, Export and messages, which then show with the top
   * bar, its controls off.
   */
  protected override render() {
    const email = this.#rendered;
    const htmlDoc = this.#renderedHtml;
    const activeDoc = htmlDoc ?? email;
    const hasTopBarSlot = Boolean(
      this.querySelector(
        ':scope > [slot="header-start"], :scope > [slot="header-end"], :scope > [slot="top-bar-start"], :scope > [slot="top-bar-end"], :scope > [slot="messages"]'
      )
    );
    if (!(activeDoc || hasTopBarSlot)) {
      return nothing;
    }
    const text = this.#text;
    const language = text("language");
    const allowedModes = this.#allowedModes;
    const hasModeTabs = !this.hideTopBar && allowedModes.length > 1;
    const mode = this.#mode;
    const phone = this.#phone;
    const keys = blockKeys(text);
    const topBar = this.#topBarState(email, htmlDoc, allowedModes);

    const fixNoteInSheet =
      phone &&
      mode === "edit" &&
      (this.#barPanels.state.popover !== undefined ||
        this.#barPanels.state.moreOpen);

    const sheetOpen = this.#hasOpenDialog(email);
    const uiDir = uiDirectionOf(language);

    return html`
      ${
        activeDoc
          ? html`
              ${this.#announcements.render(!sheetOpen)}
              ${fixNoteInSheet ? nothing : (this.#fixNote?.render() ?? nothing)}
              <p hidden id="block-keys" lang=${language}>
                ${text("canvas.blockKeys", keys)}
              </p>
              <p hidden id="block-keys-no-text" lang=${language}>
                ${text("canvas.blockKeysNoText", keys)}
              </p>
            `
          : nothing
      }
      <div
        class="ui frame app"
        data-place=${place("editor")}
        dir=${uiDir}
        lang=${language}
        part="frame"
        tabindex="-1"
        ?data-keyboard-open=${this.#keyboardOpen}
        ?data-phone=${phone}
        ?data-readonly=${Boolean(this.readOnly)}
        ?data-simple=${this.#simple && !htmlDoc}
      >
        ${this.hideTopBar ? nothing : renderTopBar(topBar, this.#topBarEvents)}
        ${
          htmlDoc
            ? this.#renderHtmlDocPanels(htmlDoc, mode, phone, text)
            : html`
                ${email ? this.#renderEdit(email) : nothing}
                ${(["edit", "check"] as const)
                  .filter((panel) => !(email && panel === "edit"))
                  .map(
                    (panel) => html`
                      <div
                        aria-label=${hasModeTabs ? nothing : text(`topBar.${panel}`)}
                        aria-labelledby=${hasModeTabs ? modeTabId(panel) : nothing}
                        class="mode-panel"
                        id=${modePanelId(panel)}
                        role=${hasModeTabs ? "tabpanel" : "region"}
                        ?hidden=${mode !== panel}
                      >
                        ${
                          email && panel === "check" && mode === "check"
                            ? this.#renderCheck(email)
                            : nothing
                        }
                      </div>
                    `
                  )}
              `
        }
        <div class="messages-dock" ?data-empty=${!activeDoc}>
          <div class="messages-anchor">
            <slot name="messages"></slot>
          </div>
        </div>
        ${
          // A new dialog for each, so the one opening takes focus.
          phone
            ? keyed(
                this.#phoneSheet.openFor(email),
                this.#phoneSheet.render(email, topBar, this.#topBarEvents)
              )
            : nothing
        }
        ${this.#renderSaveRow(email, phone, text)}
        ${this.#renderColorPicker(email, phone, mode, text)}
        ${this.#renderStyleFontPopover(email, mode, phone)}
        ${this.#renderPhoneAiDrawer(email, phone, mode, text)}
        ${this.#renderPhoneCollaborationSheets(email, phone, text)}
        ${this.#renderDesktopOverlayComments(email, htmlDoc, mode, phone)}
        ${this.#renderHtmlPhoneSheet(email, phone, text)}
        ${email ? (this.#mediaLibrary?.render() ?? nothing) : nothing}
        ${this.#renderHtmlSwitchModal(activeDoc, phone, text)}
        <div
          class="ui tooltip"
          data-place=${place("tooltip")}
          hidden
          role="tooltip"
        ></div>
      </div>
    `;
  }

  #closeInspectorPopovers() {
    this.#colorPicker.close(false);
    this.#stylePanel.closePopover(false);
  }

  #renderStyleFontPopover(
    email: BlocksDocument | undefined,
    mode: Mode,
    phone: boolean
  ) {
    if (!(email && mode === "edit") || this.readOnly || this.hideEmailStyle) {
      return nothing;
    }
    return this.#stylePanel.renderPopover(email, phone);
  }

  /** Unified custom Color Picker popover on desktop or bottom sheet on phones. */
  #renderColorPicker(
    email: BlocksDocument | undefined,
    phone: boolean,
    mode: Mode,
    text: Text
  ) {
    if (!(email && mode === "edit") || this.readOnly) {
      return nothing;
    }
    return this.#colorPicker.render(email, phone, text);
  }

  /** Save Row popover on desktop or bottom sheet on phones, while open in Edit. */
  #renderSaveRow(
    email: BlocksDocument | undefined,
    phone: boolean,
    text: Text
  ) {
    if (!(email && this.#saveRow.state && this.#mode === "edit")) {
      return nothing;
    }
    return renderSaveRow(this.#saveRow.state, {
      onCancel: (fromKeyboard) => this.#saveRow.close(true, fromKeyboard),
      onInput: (value) => this.#saveRow.setName(value),
      onSubmit: () => {
        void this.#saveRow.submit(this.#lastInput === "keys");
      },
      phone,
      text,
    });
  }

  /** Whether the start screen shows in Edit's place, as an email starts. */
  #showsStart(email: BlocksDocument) {
    return (
      !this.readOnly &&
      !this.#started &&
      email.rows.length === 0 &&
      this.#starters.length > 0
    );
  }

  /** Edit's panel: the start screen while it shows, or else the Canvas. */
  #renderEdit(email: BlocksDocument) {
    return this.#showsStart(email)
      ? this.#renderStartScreen()
      : this.#renderCanvas(email);
  }

  #renderStartScreen() {
    return renderStartScreen({
      hasModeTabs: !this.hideTopBar && this.#allowedModes.length > 1,
      onBlank: (fromKeyboard) => {
        this.#started = true;
        this.requestUpdate();
        // The empty email's layouts, its next step, take focus from the card.
        this.#focus.focusWhenRendered(
          { on: "startLayouts" },
          { focusVisible: fromKeyboard }
        );
      },
      onPick: (starter) => this.#startFrom(starter),
      picture: (starter) => this.#emailPicture(starter.email),
      starters: this.#starters,
      text: this.#text,
    });
  }

  /**
   * Makes the email a copy of a Starter email, in one undo step, and says so.
   * Its card is gone, so focus goes where it goes when a new `value` takes it.
   */
  #startFrom(starter: OfferedStarter) {
    const editor = this.#editor;
    if (!editor || this.readOnly) {
      return;
    }
    let result: ApplyResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = startFrom(editor, starter.email);
    } catch (error) {
      listenerError = { error };
    }
    if (!listenerError && result && !result.ok) {
      // The Starter emails offered are those a pick works for.
      console.error(
        `<mailquilt-editor> couldn't start from a Starter email: ${result.reason}`
      );
      return;
    }
    // Here too, for a Starter email with no Rows.
    this.#started = true;
    this.#announcements.say(this.#text("said.started", { name: starter.name }));
    this.requestUpdate();
    this.#emitChange(editor.getDocument());
    if (listenerError) {
      throw listenerError.error;
    }
  }

  #renderLeftPanels(
    api: PanelApi,
    settings: BlocksDocument["settings"],
    width: number,
    phone: boolean
  ) {
    if (this.#simple) {
      return api.adding.panel ? renderAddPanel(api, false) : nothing;
    }
    const rowsShape = this.#layout.shownRowsList(this.#width);
    const docksAdd = this.#layout.docksAdd(this.#width);
    return html`
      ${
        phone
          ? nothing
          : renderLeftRail(api, {
              addOpen: Boolean(api.adding.panel),
              blocks: this.#allowedRailBlocks,
              rowsExpanded: rowsShape.expanded,
            })
      }
      ${
        phone || docksAdd || !rowsShape.expanded
          ? nothing
          : renderRowsList(
              api,
              {
                ...rowsShape,
                email: {
                  background: settings.backgroundColor,
                  font: settings.fontFamily,
                  width,
                },
              },
              this.#rowPictureContext()
            )
      }
      ${api.adding.panel ? renderAddPanel(api, docksAdd) : nothing}
    `;
  }

  #resolvedCanvasEmail(rawEmail: BlocksDocument) {
    const email = this.#activeLocale
      ? resolveDocumentLocale(rawEmail, this.#activeLocale)
      : rawEmail;
    const emailDir =
      email.settings.direction ??
      (isRtlLanguage(email.settings.language) ? "rtl" : "ltr");
    const localeStrip = renderLocaleContextStrip({
      activeLocale: this.#activeLocale,
      onReset: () => this.#selectLocale(undefined),
      options: buildLocaleOptions(rawEmail, this.availableLocales, this.#text),
      text: this.#text,
    });
    return { email, emailDir, localeStrip };
  }

  /**
   * The Canvas in Edit Mode, with the floating left rail, Rows/Add panels, and
   * unified Right Inspector (including Email style when Email is selected).
   */
  #renderCanvas(rawEmail: BlocksDocument) {
    const { email, emailDir, localeStrip } =
      this.#resolvedCanvasEmail(rawEmail);
    const { settings } = email;
    const api = this.#panelApi(email);
    const phone = this.#phone;
    const hasModeTabs = !this.hideTopBar && this.#allowedModes.length > 1;
    // The Phone view's email is a phone's width. Its Rows stack and hide as on
    // a phone once the Canvas draws Phone values.
    const width = this.#layout.canvasWidths()?.email ?? settings.width;
    const indexedDiff = this.#indexedAiDiff(email, api);
    return html`
      <div
        aria-label=${hasModeTabs ? nothing : this.#text("topBar.edit")}
        aria-labelledby=${hasModeTabs ? modeTabId("edit") : nothing}
        class="editor"
        ?data-simple=${this.#simple}
        data-testid="editor"
        id=${modePanelId("edit")}
        role=${hasModeTabs ? "tabpanel" : "region"}
        ?hidden=${this.#mode === "check"}
        style=${styleProperties({
          "--_mq-editor-height": this.#height ? `${this.#height}px` : undefined,
          "--_mq-email-width": `${width}px`,
        })}
      >
        ${this.#renderLeftPanels(api, settings, width, phone)}
        <div
          class="canvas-area"
          data-place=${place("workspace")}
          data-testid="workspace"
          part="workspace"
          tabindex="-1"
          @click=${this.#presses.onWorkspaceClick}
          @pointerdown=${this.#presses.onWorkspacePointerdown}
        >
          ${localeStrip}
          <div
            class="email"
            data-place=${place("email")}
            data-testid="email"
            dir=${emailDir === "rtl" ? "rtl" : "ltr"}
            part="canvas"
            @beforeinput=${this.#keys.onBeforeInput}
            style=${styleProperties({
              // Also for what's dragged, which has nothing behind it.
              "--_mq-email-background": pageBackground(
                settings.backgroundColor
              ),
              "background-color": pageBackground(settings.backgroundColor),
              "font-family": settings.fontFamily,
              width: `${width}px`,
            })}
          >
            ${renderRows(api, this.#canvasStateWith(indexedDiff), this.#canvasEvents)}
            <div
              class="drop-indicator"
              data-place=${place("dropIndicator")}
              data-testid="drop-indicator"
              hidden
            ></div>
          </div>
          ${renderSelectionBar(api)}
          ${
            this.#refusal && !this.#refusal.inMore
              ? html`<div class="refusal-dock">
                  ${this.#renderRefusalNotice("card")}
                </div>`
              : nothing
          }
          ${this.#renderAiBar(email, indexedDiff, phone)}
        </div>
        ${this.#renderRightPanel(email, api, phone)}
      </div>
    `;
  }

  #indexedAiDiff(
    email: BlocksDocument,
    api: PanelApi
  ): IndexedAiDiff | undefined {
    if (!this.ai || !this.#aiMod || !this.#ai?.diff) {
      return undefined;
    }
    return this.#aiMod.indexAiDiffPlan(email, this.#ai.diff, {
      device: api.device,
      notOnDevice: api.notOnDevice,
    });
  }

  #renderAiBar(
    email: BlocksDocument,
    indexedDiff: IndexedAiDiff | undefined,
    phone: boolean
  ) {
    if (!(this.ai && this.#aiMod && this.#ai)) {
      return nothing;
    }
    return this.#aiMod.renderAiFloatingBar({
      controller: this.#ai,
      hideEmailStyle: Boolean(this.hideEmailStyle),
      indexedDiff,
      isEmpty: !email.rows.length,
      phone,
      scopeLabel: this.#aiScopeLabel(email),
      text: this.#text,
    });
  }

  #aiScopeLabel(email: BlocksDocument): string {
    const selectedBlock = this.#editing.selectedBlock(email);
    if (selectedBlock) {
      return blockTypeName(selectedBlock.block.type, this.#text);
    }
    if (this.#selection.columnId !== undefined) {
      return this.#text("ai.scopeColumn");
    }
    if (this.#selection.rowId !== undefined) {
      return this.#text("ai.scopeRow");
    }
    return this.#text("ai.scopeWholeEmail");
  }

  #renderRightPanel(email: BlocksDocument, api: PanelApi, phone: boolean) {
    if (
      !phone &&
      this.#commentsOpen &&
      this.#commentsEnabled &&
      this.#collabMod
    ) {
      return this.#collabMod.renderCommentsPanel(
        this.#commentsPanelModel(email, api.bar.docked),
        this.#commentsPanelEvents
      );
    }
    if (!phone && api.bar.docked) {
      return renderMoreDock(api);
    }
    return nothing;
  }

  #renderCheck(email: EmailDocument) {
    const checkMod = this.#checkMod;
    const check = this.#check;
    if (!(checkMod && check)) {
      if (this.#failedLazyLoads.has("check")) {
        return html`<p class="ui" role="alert">
          ${this.#text("check.cantCheck")}
        </p>`;
      }
      return html`
        <div aria-busy="true" class="check-skeleton">
          <div class="check-skeleton-stage">
            <div class="check-skeleton-bar"></div>
            <div class="check-skeleton-frame"></div>
          </div>
          <div class="check-skeleton-card"></div>
        </div>
      `;
    }
    const checkDoc =
      !isHtmlDocument(email) && this.#activeLocale
        ? resolveDocumentLocale(email, this.#activeLocale)
        : email;
    const docWidth = isHtmlDocument(checkDoc) ? 600 : checkDoc.settings.width;
    const floatGap = this.chrome === "docked" ? 0 : 12;
    const room =
      this.#width -
      checkMod.CHECK_PANEL_WIDTH_PX -
      floatGap -
      2 * checkMod.CHECK_STAGE_PADDING_PX;
    return checkMod.renderCheck({
      ai:
        !this.readOnly && this.ai && !isHtmlDocument(checkDoc)
          ? this.#ai
          : undefined,
      canEdit:
        !this.readOnly &&
        !isHtmlDocument(checkDoc) &&
        this.#allowedModes.includes("edit"),
      canEditPlainText:
        !this.readOnly &&
        this.#allowedModes.includes("edit") &&
        (!isHtmlDocument(checkDoc) || Boolean(this.allowHtmlMode)),
      check,
      checksLinks: Boolean(this.checkLinks),
      email: checkDoc,
      events: this.#checkEvents,
      hideEmailFields: this.hideEmailFields,
      hideEmailStyle: Boolean(this.hideEmailStyle),
      mergeTags: this.#mergeTags,
      mergeTagSyntax: this.mergeTagSyntax,
      personas: isHtmlDocument(checkDoc) ? undefined : this.personas,
      phone: this.#phone,
      phoneZoom: this.#phone ? 1 : checkMod.checkPhoneZoom(room),
      preheader: this.preheader,
      sender: this.sender,
      sendsTests: Boolean(this.sendTest),
      sideBySide: this.#phone
        ? false
        : checkMod.checkFitsSideBySide(room, docWidth),
      subject: this.subject,
      text: this.#text,
      zoom: this.#phone ? 1 : checkMod.checkZoom(room, docWidth),
    });
  }

  readonly #checkEvents = {
    onApplyFix: (
      problem: Problem,
      feedback: { announcement: string; banner: string }
    ) => {
      const { fix } = problem;
      if (!fix || fix.commands.length === 0 || !this.#editor) {
        return;
      }
      const result = this.#applyBatch(fix.commands);
      if (!result.ok) {
        return;
      }
      this.#check?.setAppliedFix(feedback);
      void (async () => {
        await this.updateComplete;
        const root = this.shadowRoot;
        if (!root || this.#mode !== "check") {
          return;
        }
        const nextFix = root.querySelector<HTMLElement>(
          '[data-action="apply-check-fix"], [data-action="fix-problem"]'
        );
        if (nextFix) {
          nextFix.focus();
        } else {
          findPlace(root, "checkPanel")?.focus();
        }
      })();
    },
    onDismissCopyFailed: (fromKeyboard: boolean) =>
      this.#dismissCheckCopyFailed(fromKeyboard),
    onFix: (...args: Parameters<ReturnType<typeof createCheckFix>["fix"]>) => {
      this.#commentsOpen = false;
      this.#checkFix?.fix(...args);
    },
    onUndoFix: () => {
      if (this.readOnly || !this.#check?.lastAppliedFix) {
        return;
      }
      this.#check.setAppliedFix(undefined);
      this.#stepHistory("undo");
      this.#announcements.say(this.#text("check.fixUndoneSaid"));
      void (async () => {
        await this.updateComplete;
        const root = this.shadowRoot;
        if (root && this.#mode === "check") {
          findPlace(root, "checkPanel")?.focus();
        }
      })();
    },
    onPlainTextBlur: () => {
      this.#plainTextSession += 1;
    },
    onPlainTextChange: (next: string | null) => {
      const htmlEditor = this.#htmlEditor;
      if (htmlEditor) {
        if (!this.allowHtmlMode || this.readOnly) {
          return;
        }
        const mergeOptions =
          next === null
            ? undefined
            : { mergeKey: `check-plain-text:${this.#plainTextSession}` };
        if (next === null) {
          this.#plainTextSession += 1;
        }
        let result: ApplyResult | undefined;
        let listenerError: { error: unknown } | undefined;
        try {
          result = htmlEditor.apply(
            { settings: { plainText: next }, type: "updateHtmlSettings" },
            mergeOptions
          );
        } catch (error) {
          // Core notifies listeners only after mutating the document.
          listenerError = { error };
        }
        if (!listenerError && result && !result.ok) {
          return;
        }
        const doc = htmlEditor.getDocument();
        this.#htmlMode?.onDocumentChanged(doc, true);
        this.#check?.forget();
        this.requestUpdate();
        this.#emitChange(doc);
        if (next === null) {
          this.#announcements.say(this.#text("check.plainTextResetSaid"));
        }
        if (listenerError) {
          throw listenerError.error;
        }
        return;
      }
      if (next === null) {
        this.#plainTextSession += 1;
        this.#apply({
          settings: { plainText: null },
          type: "updateEmailSettings",
        });
        this.#announcements.say(this.#text("check.plainTextResetSaid"));
        return;
      }
      this.#apply(
        {
          settings: { plainText: next },
          type: "updateEmailSettings",
        },
        { mergeKey: `check-plain-text:${this.#plainTextSession}` }
      );
    },
    onSamples: (on: boolean) => this.#check?.toggleSamples(on),
  };

  /**
   * The Add panel over the Canvas's start closes once it adds, as what it
   * added could be under it. Docked, it stays open to add another.
   */
  #closeFloatingAdd() {
    if (this.#simple || !this.#layout.docksAdd(this.#width)) {
      this.#adding.closePanel(false);
    }
  }

  /** More's Paste below. */
  readonly #pasteBelow = createPasteBelow({
    active: () => this.#mode === "edit",
    editor: () => this.#editor,
    onNotAllowed: () => this.#showRefusal("paste.notAllowed"),
    paste: (pasted, target, fromKeyboard) => {
      if (
        this.#editing.paste(pasted, { fromKeyboard, target }) &&
        this.#phone
      ) {
        this.#barPanels.closeMore(false);
        if (this.#refusal?.inMore) {
          this.#refusal = { ...this.#refusal, inMore: false };
          this.#announcements.say(
            refusalMessage(this.#refusal.reason, this.#text)
          );
        }
      }
    },
    say: (words) => {
      this.#announcements.say(words);
    },
    target: () => {
      const { blockId, columnId, rowId } = this.#selection;
      if (blockId !== undefined) {
        return { id: blockId, kind: "block" };
      }
      if (rowId !== undefined) {
        return { id: rowId, kind: "row" };
      }
      return columnId === undefined ? { kind: "end" } : undefined;
    },
    text: this.#text,
  });

  #renderRefusalNotice(variant: "card" | "inline") {
    if (!this.#refusal) {
      return nothing;
    }
    return renderRefusalNotice({
      message: refusalMessage(this.#refusal.reason, this.#text),
      onClose: ({ detail }) => this.#dismissRefusal(detail === 0),
      text: this.#text,
      variant,
    });
  }

  /** Whether a phone modal `<dialog class="sheet">` is open on this render. */
  #hasOpenPhoneSheet(email: BlocksDocument | undefined) {
    if (!this.#phone) {
      return false;
    }
    if (this.#phoneSheet.openFor(email) !== undefined) {
      return true;
    }
    if (email && this.#saveRow.state !== undefined) {
      return true;
    }
    if (!email) {
      return false;
    }
    if (
      this.ai &&
      this.#mode !== "check" &&
      (this.#ai?.drawer.open || this.#ai?.rewrite !== undefined)
    ) {
      return true;
    }
    return this.#mode === "edit" && this.#hasOpenEditPhoneSheet(email);
  }

  #hasOpenEditPhoneSheet(email: BlocksDocument | undefined) {
    return (
      (email !== undefined &&
        !this.#showsStart(email) &&
        this.#adding.state.panel !== undefined) ||
      this.#barPanels.state.menuOpen ||
      this.#barPanels.state.popover !== undefined ||
      this.#barPanels.state.moreOpen ||
      this.#linkForm.state !== undefined ||
      this.#html.sheetBlockId !== undefined ||
      this.#colorPicker.state !== undefined ||
      this.#stylePanel.popoverOpen
    );
  }

  #addOverlaysCanvas() {
    return (
      this.#mode === "edit" &&
      this.#adding.state.panel !== undefined &&
      (this.#phone || this.#simple || !this.#layout.docksAdd(this.#width))
    );
  }

  #moreOverlaysCanvas() {
    return (
      this.#mode === "edit" &&
      this.#barPanels.state.moreOpen &&
      this.#barPanels.state.popover === undefined &&
      (this.#phone || this.#simple || !this.#layout.docksMore(this.#width))
    );
  }

  #showRefusal(reason: RefusalReason) {
    this.#fixNote?.close();
    this.#refusalSeq += 1;
    const inMore = this.#moreOverlaysCanvas();
    this.#refusal = {
      id: this.#refusalSeq,
      inMore,
      reason,
    };
    this.requestUpdate();
  }

  #clearRefusal() {
    if (!this.#refusal) {
      return;
    }
    this.#refusal = undefined;
    this.requestUpdate();
  }

  /**
   * Drops a refusal when the surface that owns it closes, moves between
   * inline and Canvas placement, or is covered by a floating Add or More panel.
   */
  #pruneRefusal() {
    if (!this.#refusal) {
      return;
    }
    const staleInMore = this.#refusal.inMore && !this.#moreOverlaysCanvas();
    const coveredOnCanvas =
      !this.#refusal.inMore &&
      (this.#moreOverlaysCanvas() || this.#addOverlaysCanvas());
    if (staleInMore || coveredOnCanvas) {
      this.#refusal = undefined;
    }
  }

  #dismissRefusal(fromKeyboard: boolean) {
    const was = this.#refusal;
    if (!was) {
      return;
    }
    const focused = this.#focus.focused();
    const inNotice =
      focused !== null && closestPlace(focused, "refusalNotice") !== null;
    this.#refusal = undefined;
    if (inNotice) {
      let returnFocus: FocusTarget = { on: "emailTools" };
      if (was.inMore) {
        returnFocus = { action: "more-paste", on: "more" };
      } else if (this.#selection.blockId !== undefined) {
        returnFocus = { on: "block" };
      } else if (
        this.#selection.rowId !== undefined ||
        this.#selection.columnId !== undefined
      ) {
        returnFocus = { action: "chip", on: "bar" };
      }
      this.#focus.focusWhenRendered(returnFocus, {
        focusVisible: fromKeyboard,
      });
      return;
    }
    this.requestUpdate();
  }

  #dismissCheckCopyFailed(fromKeyboard: boolean) {
    if (this.#check?.copyFailed === undefined) {
      return;
    }
    const focused = this.#focus.focused();
    const inNotice =
      focused !== null && closestPlace(focused, "refusalNotice") !== null;
    this.#check.dismissCopyFailed();
    if (inNotice) {
      this.#focus.focusWhenRendered(
        { on: "checkCopy" },
        { focusVisible: fromKeyboard }
      );
    }
  }

  /** What a Row's picture in the Rows list or its sheet is drawn with, besides the Row. */
  #rowPictureContext(): Omit<PictureContext, "api"> {
    return {
      emailLang: this.#emailLang,
      failedImages: this.#failedImages,
      socialIconsUrl: this.socialIconsUrl,
      textPicture: (block) => this.#rowsList.textPicture(block),
    };
  }

  /**
   * An email the editor offers, a Starter email or the email with a Saved Row,
   * as the Canvas draws it, each text drawn once.
   */
  #emailPicture(email: BlocksDocument) {
    return renderEmailPicture({
      api: this.#panelApi(email),
      emailLang:
        email.settings.language === undefined
          ? this.#emailLang
          : safeLang(email.settings.language),
      failedImages: this.#failedImages,
      socialIconsUrl: this.socialIconsUrl,
      textPicture: (block) => {
        let element = this.#offeredTexts.get(block.props);
        if (!element) {
          element = drawText(block);
          this.#offeredTexts.set(block.props, element);
        }
        // A copy, as the same Saved Row may be drawn in two places at once.
        return element.cloneNode(true) as HTMLElement;
      },
    });
  }

  #syncCustomBlocks() {
    this.#customBlockList.splice(
      0,
      this.#customBlockList.length,
      ...(this.customBlocks ?? [])
    );
    this.#customBlockMap = resolveCustomBlockMap(
      this.customBlocks,
      BUILTIN_CUSTOM_BLOCKS
    );
  }

  #renderHtmlPhoneSheet(
    email: BlocksDocument | undefined,
    phone: boolean,
    text: Text
  ) {
    if (!(email && phone && this.#mode === "edit" && this.#html.sheetBlockId)) {
      return nothing;
    }
    const found = locate(email, this.#html.sheetBlockId)?.block;
    const block = found?.type === "html" ? found : undefined;
    return renderHtmlPhoneSheet(block, this.#html, text);
  }

  #slashCustomBlocks(): readonly CustomBlockDefinition[] {
    const list: CustomBlockDefinition[] = [];
    if (this.#offersBuiltinCustomBlocks) {
      for (const type of BUILTIN_CUSTOM_TYPE_SET) {
        const def = this.#customBlockMap.get(type);
        if (def) {
          list.push(def);
        }
      }
    }
    for (const def of this.#customBlockMap.values()) {
      if (!BUILTIN_CUSTOM_TYPE_SET.has(def.type)) {
        list.push(def);
      }
    }
    return list;
  }

  get #offersBuiltinCustomBlocks(): boolean {
    if (!Array.isArray(this.blocks)) {
      return true;
    }
    return (
      this.blocks.includes("custom") ||
      this.blocks.some(
        (entry) =>
          entry.startsWith("custom:") &&
          BUILTIN_CUSTOM_TYPE_SET.has(entry.slice("custom:".length))
      )
    );
  }

  get #allowedBlocks(): readonly BlockType[] {
    const all = BLOCK_TYPES.map(({ type }) => type);
    const allowHtml = Boolean(this.allowHtmlBlock);
    if (!Array.isArray(this.blocks)) {
      return all.filter(
        (type) => type !== "custom" && (type !== "html" || allowHtml)
      );
    }
    const known = new Set<string>(all);
    const seen = new Set<BlockType>();
    const filtered: BlockType[] = [];
    for (const entry of this.blocks) {
      if (
        entry !== "custom" &&
        !entry.startsWith("custom:") &&
        known.has(entry) &&
        !seen.has(entry as BlockType) &&
        (entry !== "html" || allowHtml)
      ) {
        const blockType = entry as BlockType;
        seen.add(blockType);
        filtered.push(blockType);
      }
    }
    return filtered;
  }

  get #allowedRailBlocks(): readonly AllowedBlockEntry[] {
    if (!Array.isArray(this.blocks)) {
      const builtinCustom: AllowedBlockEntry[] = [];
      if (this.#offersBuiltinCustomBlocks) {
        for (const customType of BUILTIN_CUSTOM_TYPE_SET) {
          if (this.#customBlockMap.has(customType)) {
            builtinCustom.push(`custom:${customType}`);
          }
        }
      }
      return [...this.#allowedBlocks, ...builtinCustom];
    }
    const all = new Set<string>(BLOCK_TYPES.map(({ type }) => type));
    const allowHtml = Boolean(this.allowHtmlBlock);
    const seen = new Set<string>();
    const filtered: AllowedBlockEntry[] = [];
    for (const entry of this.blocks) {
      if (seen.has(entry)) {
        continue;
      }
      if (entry.startsWith("custom:")) {
        const customType = entry.slice("custom:".length);
        if (this.#customBlockMap.has(customType)) {
          seen.add(entry);
          filtered.push(entry);
        }
      } else if (
        entry !== "custom" &&
        all.has(entry) &&
        (entry !== "html" || allowHtml)
      ) {
        seen.add(entry);
        filtered.push(entry);
      }
    }
    return filtered;
  }

  get #allowedPresets(): readonly MailquiltPreset[] {
    const all: readonly MailquiltPreset[] = ["studio", "simple"];
    if (!Array.isArray(this.presets)) {
      return all;
    }
    const seen = new Set<MailquiltPreset>();
    const filtered: MailquiltPreset[] = [];
    for (const preset of this.presets) {
      if ((preset === "studio" || preset === "simple") && !seen.has(preset)) {
        seen.add(preset);
        filtered.push(preset);
      }
    }
    return filtered.length > 0 ? filtered : all;
  }

  get #allowedModes(): readonly Mode[] {
    const all: readonly Mode[] = ["edit", "check"];
    if (!Array.isArray(this.modes)) {
      return all;
    }
    const known = new Set<string>(all);
    const seen = new Set<Mode>();
    const filtered: Mode[] = [];
    for (const mode of this.modes) {
      if (known.has(mode) && !seen.has(mode)) {
        seen.add(mode);
        filtered.push(mode);
      }
    }
    return filtered.length > 0 ? filtered : ["edit"];
  }

  #dynamicPanelApi(): NonNullable<PanelApi["dynamic"]> {
    const capabilities = resolveDynamicCapabilities(
      this.dynamic,
      this.personas !== undefined || this.mergeTagSyntax !== undefined
    );
    return {
      ...capabilities,
      canLock: Boolean(this.canLock),
      canUnlock: Boolean(this.canUnlock),
      canUpdateSyncedRow: Boolean(this.updateSyncedRow),
      detachSyncedRow: (rowId: string) => {
        this.#apply({ rowId, type: "detachSyncedRow" }, { refusable: true });
      },
      setCondition: (
        kind: "block" | "row",
        id: string,
        condition: DisplayCondition | null
      ) => {
        const command: Command =
          kind === "row"
            ? { props: { condition }, rowId: id, type: "updateRowProps" }
            : { blockId: id, props: { condition }, type: "updateBlockProps" };
        this.#apply(command, { refusable: true });
      },
      setLock: (kind: "block" | "row", id: string, lock: LockConfig | null) => {
        const command: Command =
          kind === "row"
            ? { props: { lock }, rowId: id, type: "updateRowProps" }
            : { blockId: id, props: { lock }, type: "updateBlockProps" };
        this.#apply(command, {
          bypassLocks: Boolean(this.canUnlock),
          refusable: true,
        });
      },
      setLoop: (rowId: string, loop: RowLoop | null) => {
        this.#apply(
          { props: { loop }, rowId, type: "updateRowProps" },
          { refusable: true }
        );
      },
      updateSyncedRow: (rowId: string) => {
        if (this.readOnly) {
          return;
        }
        const currentDoc = this.#editor?.getDocument();
        const row = currentDoc?.rows.find((r) => r.id === rowId);
        const handler = this.updateSyncedRow;
        if (currentDoc && row?.props.syncedRowId && handler) {
          const payload = {
            row: structuredClone(row),
            syncedRowId: row.props.syncedRowId,
            version: currentDoc.version,
          };
          void (async () => {
            try {
              await handler(payload);
            } catch (error) {
              console.error(
                "<mailquilt-editor> couldn't update Synced Row",
                error
              );
            }
          })();
        }
      },
    };
  }

  #abortAssetUploads() {
    for (const controller of this.#assetUploadControllers) {
      controller.abort();
    }
    this.#assetUploadControllers.clear();
  }

  #mediaPanelHooks() {
    const hasPicker = !this.readOnly && Boolean(this.pickImage || this.media);
    return {
      mediaErrorOf: (blockId: string) => this.#mediaLibrary?.errorOf(blockId),
      mediaPickerMode: this.#mediaPickerMode,
      openMedia: hasPicker
        ? (
            blockId: string,
            kind: "image" | "video-thumbnail",
            opener?: HTMLElement,
            fromKeyboard?: boolean
          ) => {
            if (this.readOnly) {
              return;
            }
            this.#ensureMediaLoaded((ctrl) => {
              ctrl.open(blockId, kind, opener, fromKeyboard);
            });
          }
        : undefined,
      pickImageAsset: hasPicker
        ? (options: {
            currentSrc?: string | undefined;
            fromKeyboard: boolean;
            onPicked: (url: string) => boolean | undefined;
            opener?: HTMLElement | undefined;
            targetId: string;
          }) => {
            if (this.readOnly) {
              return;
            }
            this.#ensureMediaLoaded((ctrl) => {
              ctrl.openForCallback(options);
            });
          }
        : undefined,
    };
  }

  #uploadAssetHook(): PanelApi["uploadAsset"] {
    if (this.readOnly || !this.uploadImage) {
      return undefined;
    }
    return (file, onUploaded, onFailed) => {
      const uploadFn = this.uploadImage;
      if (!uploadFn || this.readOnly) {
        return;
      }
      if (!UPLOADABLE_TYPES.includes(file.type)) {
        const wrongType = this.#text("upload.wrongType");
        this.#announcements.say(wrongType);
        onFailed?.(wrongType);
        return;
      }
      const controller = new AbortController();
      const generation = this.#documentGeneration;
      this.#assetUploadControllers.add(controller);
      this.#announcements.say(this.#text("upload.started"));
      void (async () => {
        try {
          const result = await uploadWithHost(
            uploadFn,
            file,
            controller.signal
          );
          if (
            !this.isConnected ||
            this.readOnly ||
            generation !== this.#documentGeneration ||
            controller.signal.aborted
          ) {
            return;
          }
          if (result.ok) {
            onUploaded(result.url);
            this.#announcements.say(this.#text("upload.done"));
          } else {
            const message = result.message ?? this.#text("upload.failed");
            this.#announcements.say(message);
            onFailed?.(message);
          }
        } finally {
          this.#assetUploadControllers.delete(controller);
        }
      })();
    };
  }

  #editablePanelHooks() {
    if (this.readOnly) {
      return {
        ai: undefined,
        allowHtmlBlock: false,
        colorPicker: undefined,
        htmlBlock: undefined,
        renderAiRewrite: undefined,
        saveRow: undefined,
        table: undefined,
        uploadImage: undefined,
      };
    }
    return {
      ai: this.ai ? this.#ai : undefined,
      allowHtmlBlock: Boolean(this.allowHtmlBlock),
      colorPicker: this.#colorPicker,
      htmlBlock: this.#html,
      renderAiRewrite: this.#aiMod?.renderAiRewrite,
      saveRow: this.saveRow
        ? {
            open: this.#saveRow.open,
            state: this.#saveRow.state,
          }
        : undefined,
      table: this.#table,
      uploadImage: this.uploadImage ? this.#uploadImage : undefined,
    };
  }

  /** What the Add panel, the Selection bar and More show, and what they do. */
  #panelApi(email: BlocksDocument): PanelApi {
    // Only with a tag the picker can offer.
    const offersTags = (this.#mergeTags?.length ?? 0) > 0;
    return {
      ...this.#panelActions,
      ...this.#mediaPanelHooks(),
      ...this.#editablePanelHooks(),
      adding: this.#adding.state,
      allowedBlocks: this.#allowedBlocks,
      readOnly: Boolean(this.readOnly),
      backgroundImage: this.#backgroundImage,
      customBlock: this.#customBlock,
      customBlocks: this.#customBlockMap,
      device: this.#device,
      dynamic: this.#dynamicPanelApi(),
      fixNote:
        this.#phone && this.#mode === "edit"
          ? (this.#fixNote?.render() ?? nothing)
          : nothing,
      offersBuiltinCustomBlocks: this.#offersBuiltinCustomBlocks,
      refusalNotice:
        this.#refusal?.inMore && this.#moreOverlaysCanvas()
          ? this.#renderRefusalNotice("inline")
          : nothing,
      notOnDevice: this.#notOnDevice,
      phone: this.#phone,
      uploadAsset: this.#uploadAssetHook(),
      bar: {
        ...this.#barPanels.state,
        docked: !this.#simple && this.#layout.docksMore(this.#width),
      },
      editingText: this.#selection.editingText,
      email,
      emailStyle: this.#stylePanel,
      hideEmailFields: this.hideEmailFields,
      hideEmailStyle: Boolean(this.hideEmailStyle),
      fieldMergeTags: offersTags
        ? {
            pick: this.#pickFieldMergeTag,
            shown: this.#fieldMergeTags.shown,
          }
        : undefined,
      formats: this.#formats,
      insertMergeTag: offersTags ? this.#insertMergeTag : undefined,
      linkField: this.#linkForm.state,
      rowsList: this.#rowsList.state,
      savedRows: this.#savedRows,
      // In the email it's added to, so its look is the email's.
      savedRowPicture: (saved) =>
        this.#emailPicture({ ...email, rows: [saved.row] }),
      mergeTagFallback: this.#mergeTagFallback,
      mergeTagPicker: this.#mergeTagPicker,
      onMergeTagFallbackCancel: () => {
        this.#mergeTagFallback = "";
        this.#selection.selectedText?.closeMergeTagPicker();
        this.#syncFormats();
        this.#selection.selectedText?.focus();
      },
      onMergeTagFallbackChange: (value: string) => {
        this.#mergeTagFallback = value;
        this.requestUpdate();
      },
      selectedBlock: this.#editing.selectedBlock(email),
      selectedColumn: this.#editing.selectedColumn(email),
      selectedRow: this.#editing.selectedRow(email),
      simple: this.#simple,
      slashMenu: this.#slashMenu,
      text: this.#text,
      uploadErrorOf: this.#uploads.errorOf,
      videos: this.#videos,
    };
  }

  #canvasStateWith(aiDiff: IndexedAiDiff | undefined): CanvasState {
    const collaborators = this.#collaborators;
    const hasComments = (this.comments?.length ?? 0) > 0;
    const collabMod = this.#collabMod;
    const aiMod = this.#aiMod;
    return {
      aiDiff,
      aiRender: aiMod
        ? {
            renderAddedBlockDiff: aiMod.renderAddedBlockDiff,
            renderAddedRowDiff: aiMod.renderAddedRowDiff,
            renderBlockDiffHeader: aiMod.renderBlockDiffHeader,
            renderRowDiffHeader: aiMod.renderRowDiffHeader,
          }
        : undefined,
      collabRender: collabMod
        ? {
            renderMarginCommentPin: collabMod.renderMarginCommentPin,
            renderPeerPill: collabMod.renderPeerPill,
          }
        : undefined,
      collaboration:
        collabMod && (collaborators.length > 0 || hasComments)
          ? collabMod.indexCanvasCollaboration({
              activeThreadId: this.#activeThreadId,
              collaborators,
              comments: this.comments,
              commentsOpen: this.#commentsOpen,
              onOpenTargetComments: (target) =>
                this.#openCommentsForTarget(target),
            })
          : undefined,
      emailLang: this.#emailLang,
      failedImages: this.#failedImages,
      isUploading: this.#uploads.isUploading,
      isAddingPlay: this.#videos.isAdding,
      liveCountdown: this.#mode === "edit",
      socialIconsUrl: this.socialIconsUrl,
      textOf: (blockId) => this.#views.get(blockId)?.element,
    };
  }

  /**
   * On each Block's content. With none set, it's unknown, as in the export. A
   * Merge Tag is unknown too until it's filled, and isn't a language a screen
   * reader could read the Canvas in.
   */
  get #emailLang() {
    return safeLang(this.#rendered?.settings.language);
  }

  /** What a screen reader calls a Block's text. */
  readonly #textLabel = (type: BlockType) =>
    this.#text("canvas.textOf", { type: blockTypeName(type, this.#text) });

  readonly #insertMergeTag = () =>
    this.#selection.selectedText?.startMergeTag();

  readonly #pickFieldMergeTag = (index: number) =>
    this.#fieldMergeTags.pickMergeTag(index);

  #finishSlashBlockInsert(
    nextEmail: BlocksDocument,
    columnId: string,
    blockId: string,
    insertedIndex: number | undefined,
    addedTypeName: string
  ) {
    if (insertedIndex === undefined) {
      this.#focus.focusWhenRendered({
        blockId,
        on: "text",
      });
      return;
    }
    const created = locateColumn(nextEmail, columnId)?.column.blocks[
      insertedIndex
    ];
    if (!created) {
      return;
    }
    const placed = blockPlace(nextEmail, created.id);
    if (placed) {
      this.#announcements.say(
        this.#text("said.blockAdded", {
          ...placed,
          type: addedTypeName,
        })
      );
    }
    this.#selection.selectLanded(created.id);
  }

  /** Executes a slash command item from Simple mode's inline `/` menu. */
  #executeSlashItem(index?: number): boolean {
    if (this.readOnly) {
      return false;
    }
    const editor = this.#editor;
    const email = editor?.getDocument();
    const view = this.#selection.selectedText;
    const menu = view?.slashMenu();
    const position = email && this.#editing.selectedBlock(email);
    if (!(
      editor &&
      email &&
      view &&
      menu &&
      position &&
      position.block.type === "text"
    )) {
      return false;
    }
    const item = menu.options[index ?? menu.highlighted];
    if (!item) {
      return false;
    }
    if (item.kind === "list") {
      this.#typingSession += 1;
      view.applySlashList(item.id, menu.from, menu.to);
      this.#typingSession += 1;
      this.#announcements.say(
        this.#text("said.slashListAdded", {
          list: this.#text(item.labelId),
        })
      );
      return true;
    }
    return this.#applySlashBlockInsert({
      block: position.block,
      columnId: position.column.id,
      editor,
      email,
      index: position.index,
      item,
      menu,
      view,
    });
  }

  #applySlashBlockInsert({
    block,
    columnId,
    editor,
    email,
    index,
    item,
    menu,
    view,
  }: {
    block: Extract<Block, { type: "text" }>;
    columnId: string;
    editor: InternalEditor;
    email: BlocksDocument;
    index: number;
    item: Exclude<
      NonNullable<ReturnType<TextBlockView["slashMenu"]>>["options"][number],
      { kind: "list" }
    >;
    menu: NonNullable<ReturnType<TextBlockView["slashMenu"]>>;
    view: TextBlockView;
  }): boolean {
    const isCustom = item.kind === "custom";
    const customDef = isCustom
      ? this.#customBlockMap.get(item.customType)
      : undefined;
    const plan = planSlashBlockInsert({
      block,
      blockType: isCustom ? "custom" : item.id,
      columnId,
      doc: view.doc(),
      from: menu.from,
      index,
      preserveExistingBlock: Boolean(this.#activeLocale),
      props: isCustom
        ? {
            customType: item.customType,
            data: customDef ? structuredClone(customDef.defaults) : {},
          }
        : undefined,
      to: menu.to,
    });
    const effectiveCommands = rewriteCommandsForLocale(
      email,
      this.#activeLocale,
      plan.commands
    );
    const { listenerError, result } = this.#executeCommands(
      editor,
      effectiveCommands,
      { bypassLocks: Boolean(this.canUnlock) }
    );
    if (!listenerError && result && !result.ok) {
      console.error(
        `<mailquilt-editor> rejected slash insert: ${result.reason}`
      );
      return false;
    }
    this.#typingSession += 1;
    this.#refusal = undefined;
    if (plan.updatedExistingContent) {
      view.setContent(plan.updatedExistingContent);
    }
    const nextEmail = editor.getDocument();
    this.#slashMenu = undefined;
    this.#emitChange(nextEmail);
    this.#finishSlashBlockInsert(
      nextEmail,
      columnId,
      block.id,
      plan.insertedIndex,
      isCustom ? item.label : blockTypeName(item.id, this.#text)
    );
    this.requestUpdate();
    if (listenerError) {
      throw listenerError.error;
    }
    return true;
  }

  /**
   * The formats, Merge Tag picker, and slash menu the text shows. Re-renders
   * only on a change, because this runs on every transaction.
   */
  #syncFormats() {
    const text = this.#selection.selectedText;
    const formats = text?.formats();
    const picker = text?.mergeTagPicker();
    const slash = text?.slashMenu();
    if (
      JSON.stringify([formats, picker, slash]) !==
      JSON.stringify([this.#formats, this.#mergeTagPicker, this.#slashMenu])
    ) {
      this.#formats = formats;
      this.#mergeTagPicker = picker;
      if (!picker) {
        this.#mergeTagFallback = "";
      }
      this.#slashMenu = slash;
      this.requestUpdate();
    }
  }

  get #mediaPickerMode(): "library" | "pick" | undefined {
    if (this.pickImage) {
      return "pick";
    }
    if (this.media) {
      return "library";
    }
  }

  #syncMediaProviders(changed: PropertyValues<this>) {
    if (changed.has("media") || changed.has("pickImage")) {
      this.#mediaLibrary?.onProvidersChanged();
    }
    if (changed.has("ai") && !this.ai) {
      this.#ai?.reset();
    }
  }

  #hasOpenDialog(email: BlocksDocument | undefined) {
    return (
      this.#hasOpenPhoneSheet(email) ||
      Boolean(this.#mediaLibrary?.isOpen) ||
      Boolean(this.#htmlMode?.hasOpenDialog)
    );
  }

  static #carriedAltFor(block: Block | undefined, alt: string | undefined) {
    const trimmed = typeof alt === "string" ? alt.trim() : "";
    if (!trimmed || !block) {
      return;
    }
    if (block.type === "image" && !block.props.alt && !block.props.decorative) {
      return trimmed;
    }
    if (block.type === "video" && !block.props.alt) {
      return trimmed;
    }
  }

  #setImage(
    blockId: string,
    src: string,
    {
      alt,
      wantPlay = false,
    }: { alt?: string | undefined; wantPlay?: boolean } = {}
  ) {
    // A Video's image is its thumbnail.
    const email = this.#editor?.getDocument();
    const block = email && locate(email, blockId)?.block;
    const isVideo = block?.type === "video";
    const key = isVideo ? "thumbnail" : "src";
    const carriedAlt = MailquiltEditor.#carriedAltFor(block, alt);
    const nextProps: Record<string, unknown> = carriedAlt
      ? { alt: carriedAlt, [key]: src }
      : { [key]: src };
    if (isVideo) {
      this.#videos.willChange(blockId, { thumbnail: src }, wantPlay);
    }
    const result = this.#apply(
      {
        blockId,
        props: nextProps,
        type: "updateBlockProps",
      },
      { keepRefusal: true, refusable: true }
    );
    // The field shows the new URL, rather than what was typed and refused,
    // and the canvas tries it again, as it may not have been there before.
    if (result?.ok || result?.code === "unchanged") {
      this.#drafts.forget(blockDraftKey(blockId, key));
      if (carriedAlt) {
        this.#drafts.forget(blockDraftKey(blockId, "alt"));
      }
      if (this.#failedImages.delete(src)) {
        this.requestUpdate();
      }
      if (!result.ok && isVideo && wantPlay) {
        this.#videos.wantPlay(blockId);
      }
    } else if (isVideo) {
      this.#videos.cancelWant(blockId);
    }
    return result;
  }

  #onImageError(src: string) {
    this.#failedImages.add(src);
    this.requestUpdate();
  }

  readonly #onDocumentClipboard = (event: Event) => {
    if (this.readOnly && (event.type === "cut" || event.type === "paste")) {
      return;
    }
    this.#keys.onClipboard(event);
  };

  /** Applies a batch of AI Commands atomically in ONE undo step. */
  #applyBatch(commands: readonly Command[]): ApplyResult {
    if (this.readOnly) {
      return {
        code: "locked",
        ok: false,
        reason: "Editor is read-only",
      };
    }
    const editor = this.#editor;
    if (!editor) {
      return {
        code: "invalidCommand",
        ok: false,
        reason: "No email is open.",
      };
    }
    const before = editor.getDocument();
    const effectiveCommands = rewriteCommandsForLocale(
      before,
      this.#activeLocale,
      commands
    );
    const opsBefore = this.#operationGeneration;
    let result: ApplyResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = editor.applyAll(effectiveCommands, {
        bypassLocks: Boolean(this.canUnlock),
      });
    } catch (error) {
      listenerError = { error };
    }
    if (!listenerError && result && !result.ok) {
      return result;
    }
    if (this.#operationGeneration !== opsBefore) {
      this.#refusal = undefined;
      this.requestUpdate();
      this.#emitChange(editor.getDocument());
    }
    if (listenerError) {
      throw listenerError.error;
    }
    return result ?? { ok: true };
  }

  #reportApplyFailure(
    result: Extract<ApplyResult, { ok: false }>,
    refusable: boolean
  ) {
    if (result.code === "locked") {
      const message = this.#text("refusal.locked");
      this.#announcements.say(message);
      this.#showRefusal({ message });
      return;
    }
    if (!(result.code === "unchanged" || refusable)) {
      // The controls only offer what's allowed, so this is a bug here.
      console.error(`<mailquilt-editor> rejected a Command: ${result.reason}`);
    }
  }

  static #selectionKeyOf(selection: SelectionTarget | null): string {
    if (!selection) {
      return "";
    }
    if ("blockId" in selection) {
      return `b:${selection.blockId}`;
    }
    if ("columnId" in selection) {
      return `c:${selection.columnId}`;
    }
    return `r:${selection.rowId}`;
  }

  #executeCommand(
    editor: InternalEditor,
    command: Command,
    { bypassLocks, mergeKey }: { bypassLocks?: boolean; mergeKey?: string }
  ): {
    listenerError?: { error: unknown };
    result?: ApplyResult;
  } {
    try {
      const result = editor.apply(command, {
        bypassLocks: bypassLocks ?? Boolean(this.canUnlock),
        mergeKey,
      });
      return { result };
    } catch (error) {
      return { listenerError: { error } };
    }
  }

  #executeCommands(
    editor: InternalEditor,
    commands: readonly Command[],
    { bypassLocks }: { bypassLocks?: boolean }
  ): {
    listenerError?: { error: unknown };
    result?: ApplyResult;
  } {
    const opsBefore = this.#operationGeneration;
    try {
      const result = editor.applyAll(commands, {
        bypassLocks: bypassLocks ?? Boolean(this.canUnlock),
      });
      if (result.ok && this.#operationGeneration === opsBefore) {
        return {
          result: {
            code: "unchanged",
            ok: false,
            reason: "Nothing would change",
          },
        };
      }
      return { result };
    } catch (error) {
      return { listenerError: { error } };
    }
  }

  /**
   * Applies a Command and reports a change with `mq-change`. A rejection is a bug
   * here unless it's `refusable`, as what a person typed is. Text on the canvas
   * shows its own change, so it needs no `render`.
   */
  #apply(
    command: Command,
    {
      bypassLocks,
      keepRefusal = false,
      mergeKey,
      programmatic = false,
      refusable = false,
      render = true,
    }: {
      bypassLocks?: boolean;
      keepRefusal?: boolean;
      mergeKey?: string;
      programmatic?: boolean;
      refusable?: boolean;
      render?: boolean;
    } = {}
  ) {
    if (this.readOnly && !programmatic) {
      return {
        code: "locked" as const,
        ok: false as const,
        reason: "Editor is read-only",
      };
    }
    const editor = this.#editor;
    if (!editor) {
      return;
    }
    const effectiveCommands = rewriteCommandsForLocale(
      editor.getDocument(),
      this.#activeLocale,
      [command]
    );
    const could = { redo: editor.canRedo(), undo: editor.canUndo() };
    const { listenerError, result } =
      effectiveCommands.length === 1
        ? this.#executeCommand(editor, effectiveCommands[0] as Command, {
            bypassLocks,
            mergeKey,
          })
        : this.#executeCommands(editor, effectiveCommands, { bypassLocks });
    if (!listenerError && result && !result.ok) {
      this.#reportApplyFailure(result, refusable);
      return result;
    }
    const clearedRefusal = !keepRefusal && this.#refusal !== undefined;
    if (clearedRefusal) {
      this.#refusal = undefined;
    }
    // Undo and Redo show whether there's a step to take, typing included.
    if (
      render ||
      clearedRefusal ||
      could.undo !== editor.canUndo() ||
      could.redo !== editor.canRedo()
    ) {
      this.requestUpdate();
    }
    this.#emitChange(editor.getDocument());
    if (listenerError) {
      throw listenerError.error;
    }
    return result;
  }

  /** The text schema is no wider than core's, so a rejection is a bug here. */
  #commitText(blockId: string, content: RichTextDocument) {
    const now = performance.now();
    if (now - this.#lastTypedAt >= TYPING_PAUSE_MS) {
      this.#typingSession += 1;
    }
    this.#lastTypedAt = now;
    this.#localTextCommit = blockId;
    let result: ApplyResult | undefined;
    try {
      result = this.#apply(
        { blockId, props: { content }, type: "updateBlockProps" },
        {
          mergeKey: `${blockId}:${this.#typingSession}`,
          // The Rows list's picture of it, where the list shows pictures.
          render:
            !this.#layout.docksAdd(this.#width) &&
            this.#layout.shownRowsList(this.#width).expanded,
        }
      );
    } finally {
      this.#localTextCommit = undefined;
    }
    if (result && !result.ok) {
      const doc = this.#editor?.getDocument();
      if (doc) {
        const resolved = this.#activeLocale
          ? resolveDocumentLocale(doc, this.#activeLocale)
          : doc;
        const current = blocksIn(resolved).find((b) => b.id === blockId);
        if (current && hasRichText(current)) {
          this.#views.get(blockId)?.setContent(current.props.content);
        }
      }
    }
  }

  /** Drops a selection targeting a Block, Column, or Row that was removed. */
  #pruneSelection(email: BlocksDocument) {
    const { blockId, columnId, rowId } = this.#selection;
    if (
      (blockId !== undefined && !locate(email, blockId)) ||
      (columnId !== undefined && !locateColumn(email, columnId)) ||
      (rowId !== undefined && !locateRow(email, rowId))
    ) {
      this.#selection.select(undefined);
    }
  }

  #reconcileRichTextBlockUpdate(
    blockId: string,
    content: RichTextDocument,
    doc: BlocksDocument | undefined,
    resolved: BlocksDocument | undefined,
    isRemote: boolean
  ) {
    const view = this.#views.get(blockId);
    if (isRemote && view?.managesRemoteSync) {
      return;
    }
    const resolvedBlock = resolved
      ? locate(resolved, blockId)?.block
      : undefined;
    const effectiveContent =
      resolvedBlock && hasRichText(resolvedBlock)
        ? resolvedBlock.props.content
        : content;
    const activeLocale = this.#activeLocale;
    const overriddenByActiveLocale = Boolean(
      activeLocale &&
      doc?.translations?.[activeLocale]?.blocks?.[blockId]?.content !==
        undefined
    );
    if (blockId === this.#selection.blockId && !overriddenByActiveLocale) {
      this.#linkForm.close();
    }
    view?.setContent(effectiveContent);
  }

  #reconcileTextViewsFromOperations(
    operations: Operation[],
    localBlockId: string | undefined,
    isRemote: boolean
  ) {
    if (isLocalTextCommitOp(operations, localBlockId, isRemote)) {
      return;
    }
    const updates = richTextUpdatesFromOperations(operations);
    if (updates.size > 0) {
      if (!isRemote) {
        this.#typingSession += 1;
      }
      const doc = this.#activeLocale ? this.#editor?.getDocument() : undefined;
      const resolved =
        doc && this.#activeLocale
          ? resolveDocumentLocale(doc, this.#activeLocale)
          : undefined;
      for (const [blockId, content] of updates) {
        this.#reconcileRichTextBlockUpdate(
          blockId,
          content,
          doc,
          resolved,
          isRemote
        );
      }
    }
    if (operations.some((op) => op.type === "setTranslations")) {
      const doc = this.#editor?.getDocument();
      if (doc) {
        this.#typingSession += 1;
        this.#syncTextViewsForActiveLocale(doc);
      }
    }
  }

  /**
   * Reconciles mounted TextBlockViews and selection with every Operation
   * stream (UI edits, programmatic `apply()`, `applyRemote()`, undo, redo),
   * then forwards a clone and ChangeMeta to every external `subscribeOperations`
   * listener.
   */
  readonly #onOperations = (operations: Operation[], meta: ChangeMeta) => {
    this.#operationGeneration += 1;
    const localBlockId = this.#localTextCommit;
    this.#localTextCommit = undefined;
    this.#reconcileTextViewsFromOperations(
      operations,
      localBlockId,
      meta.origin === "remote"
    );

    if (operations.some((operation) => operation.type === "remove")) {
      const email = this.#editor?.getDocument();
      if (email) {
        this.#pruneSelection(email);
      }
    }

    this.#editing.onOperations(operations);
    this.#uploads.onChange();
    this.#mediaLibrary?.onChange();
    this.#videos.onChange();
    this.#ai?.onDocumentMutated();

    if (this.#operationListeners.size === 0) {
      return;
    }
    let failure: { error: unknown } | undefined;
    const snapshot = [...this.#operationListeners];
    for (const listener of snapshot) {
      try {
        listener(structuredClone(operations), meta);
      } catch (error) {
        failure ??= { error };
      }
    }
    if (failure) {
      throw failure.error;
    }
  };

  readonly #onHtmlOperations = (
    operations: HtmlOperation[],
    meta: ChangeMeta
  ) => {
    if (this.#htmlOperationListeners.size === 0) {
      return;
    }
    let failure: { error: unknown } | undefined;
    const snapshot = [...this.#htmlOperationListeners];
    for (const listener of snapshot) {
      try {
        listener(structuredClone(operations), meta);
      } catch (error) {
        failure ??= { error };
      }
    }
    if (failure) {
      throw failure.error;
    }
  };

  /** A new render can replace the tooltip, along with everything else. */
  #syncTooltips(root: ShadowRoot) {
    const element = findPlace(root, "tooltip");
    if (element !== this.#tooltips?.element) {
      this.#tooltips?.tooltips.destroy();
      this.#tooltips = element
        ? { element, tooltips: createTooltips({ root, tooltip: element }) }
        : undefined;
    }
    this.#tooltips?.tooltips.sync();
  }

  #applyHtmlEdit(nextHtml: string) {
    const htmlEditor = this.#htmlEditor;
    if (!htmlEditor || !this.allowHtmlMode || this.readOnly) {
      return;
    }
    const now = Date.now();
    if (now - this.#lastTypedAt > TYPING_PAUSE_MS) {
      this.#htmlEditSession += 1;
    }
    this.#lastTypedAt = now;
    let result: ApplyResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = htmlEditor.apply(
        { html: nextHtml, type: "setHtml" },
        { mergeKey: `html-doc:${this.#htmlEditSession}` }
      );
    } catch (error) {
      // Core notifies listeners only after mutating the document.
      listenerError = { error };
    }
    if (!listenerError && result && !result.ok) {
      return;
    }
    const doc = htmlEditor.getDocument();
    this.#htmlMode?.onDocumentChanged(doc);
    this.requestUpdate();
    this.#emitChange(doc);
    if (listenerError) {
      throw listenerError.error;
    }
  }

  #applyHtmlSettings(settings: Partial<HtmlEmailSettings>) {
    const htmlEditor = this.#htmlEditor;
    if (!htmlEditor || !this.allowHtmlMode || this.readOnly) {
      return;
    }
    this.#htmlEditSession += 1;
    let result: ApplyResult | undefined;
    let listenerError: { error: unknown } | undefined;
    try {
      result = htmlEditor.apply({
        settings,
        type: "updateHtmlSettings",
      });
    } catch (error) {
      // Core notifies listeners only after mutating the document.
      listenerError = { error };
    }
    if (!listenerError && result && !result.ok) {
      return;
    }
    const doc = htmlEditor.getDocument();
    this.#htmlMode?.onDocumentChanged(doc, true);
    this.requestUpdate();
    this.#emitChange(doc);
    if (listenerError) {
      throw listenerError.error;
    }
  }

  #stepHistory(step: "redo" | "undo"): boolean {
    const htmlEditor = this.#htmlEditor;
    if (htmlEditor) {
      let stepped = false;
      let listenerError: { error: unknown } | undefined;
      try {
        stepped = htmlEditor[step]();
      } catch (error) {
        // Core notifies listeners only after popping and applying a step.
        stepped = true;
        listenerError = { error };
      }
      if (!stepped) {
        return false;
      }
      this.#htmlEditSession += 1;
      const doc = htmlEditor.getDocument();
      this.#htmlMode?.onDocumentChanged(doc, true);
      this.requestUpdate();
      this.#emitChange(doc);
      if (listenerError) {
        throw listenerError.error;
      }
      return true;
    }
    const editor = this.#editor;
    if (!editor) {
      return false;
    }
    let stepped = false;
    let listenerError: { error: unknown } | undefined;
    try {
      stepped = editor[step]();
    } catch (error) {
      // Core notifies listeners only after popping and applying a step.
      stepped = true;
      listenerError = { error };
    }
    if (!stepped) {
      return false;
    }
    this.#refusal = undefined;
    // The change can move the selection the link field would apply to.
    this.#linkForm.close();
    this.#colorPicker.close(false);
    // What was refused may be fine now, and the fields show what's come back.
    this.#drafts.clear();
    this.#stylePanel.clearRefused();
    this.#editing.historyStepped(step);
    this.#ai?.onDocumentMutated();
    // Undo and redo can add, remove or move Blocks, Columns and Rows.
    this.requestUpdate();
    this.#emitChange(editor.getDocument());
    if (listenerError) {
      throw listenerError.error;
    }
    return true;
  }

  /** Opens an email that `loadDocument` accepted, or none. */
  #show(loaded: Extract<LoadResult, { ok: true }> | undefined) {
    this.#documentGeneration += 1;
    this.#abortAssetUploads();
    const hadFocus = Boolean(this.shadowRoot?.activeElement);
    this.#check?.forget({ clearPrevious: true });
    this.#announcements.clear();
    this.#drafts.clear();
    // A URL that failed before may load now, as its image may have been
    // uploading, or the connection down.
    this.#failedImages.clear();
    // Their Blocks are gone with the email they were in.
    this.#uploads.clear();
    this.#mediaLibrary?.clear();
    this.#videos.clear();
    this.#rowsList.forget();
    this.#stylePanel.forget();
    this.#ai?.reset();
    this.#table.clear();
    this.#html.clear();
    this.#customBlock.clear();
    this.#backgroundImage.clear();
    this.#closeOverlays("reset");
    this.#activeThreadId = undefined;
    this.#composerText = "";
    this.#composerWholeEmail = false;
    this.#composerSubmitting = false;
    this.#composerError = undefined;
    this.#replyDrafts.clear();
    this.#replyErrors.clear();
    this.#replySubmittingThreadId = undefined;
    this.#activeLocale = this.#declaredLocale;
    this.#localeMenuOpen = false;
    this.#mergeTagFallback = "";
    this.#started = false;
    this.#reset();
    // Checked once, by the value's setter.
    this.#syncCustomBlocks();
    if (loaded && isHtmlDocument(loaded.document)) {
      this.#editor = undefined;
      this.#htmlEditor = htmlEditorOfLoaded({
        document: loaded.document,
        ok: true,
      });
      this.#htmlEditor.subscribe(this.#onHtmlOperations);
      this.#htmlEditSession += 1;
      this.#htmlMode?.onDocumentChanged(loaded.document, true);
    } else {
      this.#htmlEditor = undefined;
      this.#htmlMode?.onDocumentChanged(undefined);
      this.#editor =
        loaded && !isHtmlDocument(loaded.document)
          ? editorOfLoaded(
              { document: loaded.document, ok: true },
              { customBlocks: this.#customBlockList }
            )
          : undefined;
      this.#editor?.subscribe(this.#onOperations);
    }
    this.requestUpdate();
    // Taking down the text views took focus out of the editor if it was in
    // one, before the update could see where it was.
    if (hadFocus && !this.shadowRoot?.activeElement) {
      this.#focus.focusWhenRendered({ on: "emailTools" });
    }
  }

  /** With a copy of the email, which the host owns and may change. */
  #emitChange(email: EmailDocument) {
    const hadCheckCount = this.#check?.count !== undefined;
    this.#check?.forget();
    this.#fixNote?.close();
    if (hadCheckCount) {
      this.requestUpdate();
    }
    if (refusedEditors.has(this)) {
      suppressedChangeListeners.get(this)?.(email);
      return;
    }
    this.dispatchEvent(
      new CustomEvent("mq-change", {
        bubbles: true,
        composed: true,
        detail: { document: email },
      })
    );
  }

  #emitError(reason: string) {
    // Later, because a host may set `value` just before adding its listener.
    queueMicrotask(() => {
      this.dispatchEvent(
        new CustomEvent("mq-error", {
          bubbles: true,
          composed: true,
          detail: { reason },
        })
      );
    });
  }

  /** A Block that undo brings back gets a new view from the document. */
  #removeViewsExcept(blockIds: Set<string>) {
    for (const [blockId, view] of this.#views) {
      if (!blockIds.has(blockId)) {
        view.destroy();
        this.#views.delete(blockId);
      }
    }
  }

  /** Destroys the text views, and the selection that describes them. */
  #reset() {
    for (const view of this.#views.values()) {
      view.destroy();
    }
    this.#views.clear();
    // The toolbar's state describes those views and their selections.
    this.#selection.select(undefined);
    this.#fixNote?.close();
    this.#refusal = undefined;
  }
}

if (
  typeof customElements !== "undefined" &&
  !customElements.get("mailquilt-editor")
) {
  customElements.define("mailquilt-editor", MailquiltEditor);
}

/** Fired with the new document after each change. */
export type MailquiltChangeEvent = CustomEvent<{ document: EmailDocument }>;
/** Fired when a document set as `value` is refused, with why. */
export type MailquiltErrorEvent = CustomEvent<{ reason: string }>;
/** Fired when the selected Block, Column, or Row changes. */
export type MailquiltSelectionChangeEvent = CustomEvent<{
  selection: SelectionTarget | null;
}>;
/** Fired when editor view state (mode, device, preset, locale, or undo/redo availability) changes. */
export type MailquiltViewChangeEvent = CustomEvent<{
  canRedo: boolean;
  canUndo: boolean;
  device: Device;
  locale: string | undefined;
  mode: Mode;
  preset: MailquiltPreset;
}>;
export type { MailquiltPresenceEvent } from "./collaboration.js";

declare global {
  interface HTMLElementEventMap {
    "mq-change": MailquiltChangeEvent;
    "mq-error": MailquiltErrorEvent;
    "mq-presence": MailquiltPresenceEvent;
    "mq-selection-change": MailquiltSelectionChangeEvent;
    "mq-view-change": MailquiltViewChangeEvent;
  }

  interface HTMLElementTagNameMap {
    "mailquilt-editor": MailquiltEditor;
  }
}
