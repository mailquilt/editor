import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { keyLabel, withKeys } from "./key-map.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";
import type { MailquiltPreset } from "./theme.js";

/** What the editor is for at the moment: changing the email, or checking it. */
export type Mode = "check" | "edit";

/** The width the email is viewed at. */
export type Device = "desktop" | "phone";

/** A common phone's width, below every phone media query of an email's. */
export { PHONE_WIDTH } from "./canvas-layout.js";

const MODES: readonly { label: StringId; mode: Mode }[] = [
  { label: "topBar.edit", mode: "edit" },
  { label: "topBar.check", mode: "check" },
];

const DEVICES = [
  { device: "desktop", icon: ICONS.monitor, label: "topBar.desktop" },
  { device: "phone", icon: ICONS.phone, label: "topBar.phone" },
] as const;

const PRESETS = [
  { label: "topBar.simple", preset: "simple" },
  { label: "topBar.studio", preset: "studio" },
] as const;

const UNDO = keyLabel("editor", "undo");
const REDO = keyLabel("editor", "redo");
const ASK_AI = keyLabel("editor", "toggleAi");

/** The ID of a Mode's tab, and of the panel it shows. */
export const modeTabId = (mode: Mode) => `mode-tab-${mode}`;
export const modePanelId = (mode: Mode) => `mode-panel-${mode}`;

export const topBarStyles = css`
  /*
   * Above every Mode, and in sight while the email scrolls, in a Shell or on
   * the host's page. Its corners are the frame's, so a host's frame without
   * corners has a top bar without them.
   */
  .top-bar {
    align-items: center;
    background: var(--mq-color-surface);
    border-block-end: 1px solid var(--mq-color-border);
    border-start-end-radius: inherit;
    border-start-start-radius: inherit;
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, 1fr) auto minmax(auto, 1fr);
    min-height: var(--_mq-top-bar-height);
    padding-block: 0;
    padding-inline: var(--mq-space-4) var(--mq-space-3);
    position: sticky;
    top: var(--_mq-sticky-top);
    z-index: var(--_mq-layer-top-bar);
  }

  /*
   * On a phone, as frame p08 draws it: Undo, the Modes and ⋯, which opens a
   * sheet with the rest, and while typing, Done in place of the Modes and ⋯.
   */
  .top-bar[data-phone] {
    grid-template-columns: auto minmax(0, 1fr) auto;
    padding: 0 var(--mq-space-2);
  }

  /* Narrower than they are, as in a narrow part of a page, they scroll. */
  .top-bar[data-phone] .modes {
    justify-self: center;
    max-width: 100%;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .top-bar[data-phone] .modes > .segment {
    font-size: var(--mq-font-size-small);
    height: 30px;
    padding: 0 10px;
  }

  .top-bar:not([data-phone]) .icon-button {
    height: var(--_mq-ctrl-h);
    width: var(--_mq-ctrl-h);
  }

  .top-bar[data-phone] .icon-button {
    height: 44px;
    width: 44px;
  }

  @media (max-width: 360px) {
    .top-bar[data-phone] {
      gap: 2px;
      padding: 0 4px;
    }

    .top-bar[data-phone] .icon-button {
      width: 36px;
    }

    .top-bar[data-phone] .modes > .segment {
      font-size: var(--mq-font-size-small);
      padding: 0 6px;
    }
  }

  .top-bar-phone-end {
    align-items: center;
    display: inline-flex;
    gap: 2px;
  }

  .top-bar .ai-toggle {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size) / 1 var(--mq-font-family);
    gap: var(--_mq-space-1-5);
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

  .top-bar .ai-toggle:active {
    transform: scale(var(--_mq-press-scale));
  }

  .top-bar .ai-toggle .icon {
    color: currentColor;
    height: var(--_mq-icon-md);
    width: var(--_mq-icon-md);
  }

  @media (hover: hover) and (pointer: fine) {
    .top-bar .ai-toggle:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .top-bar .ai-toggle[aria-expanded="true"] {
    background: var(--mq-color-surface-hover);
    border-color: var(--mq-color-border);
    color: var(--mq-color-text);
  }

  .top-bar[data-compact] .ai-toggle {
    justify-content: center;
    padding: 0;
    width: var(--_mq-ctrl-h);
  }

  .top-bar[data-compact] .ai-toggle > .ai-toggle-label {
    display: none;
  }

  @media (forced-colors: active) {
    .top-bar .ai-toggle[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .top-bar .done-typing {
    grid-column: 3;
    height: 36px;
  }

  /* The top bar's menu on a phone: lines of a menu, each 44px tall. */
  .top-menu .top-menu-heading {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    margin: var(--mq-space-3) 0 var(--_mq-space-1-5);
  }

  .top-menu .segments {
    margin-block-end: var(--mq-space-2);
  }

  .top-menu .top-menu-note {
    align-items: flex-start;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: var(--mq-space-1);
    margin: 0 0 var(--mq-space-3);
  }

  .top-menu .top-menu-note .icon {
    height: 14px;
    margin-block-start: 2px;
    width: 14px;
  }

  .top-menu hr {
    border: 0;
    border-block-start: 1px solid var(--mq-color-border);
    margin: var(--mq-space-2) 0;
  }

  .top-menu .count {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: var(--mq-font-size);
  }

  .phone-header-slots {
    display: flex;
    flex-direction: column;
    gap: var(--mq-space-2);
    margin-block-start: var(--mq-space-2);
  }

  .phone-header-slots:empty {
    display: none;
  }

  .top-bar-start,
  .top-bar-end {
    align-items: center;
    display: flex;
    gap: 2px;
    min-width: 0;
  }

  .top-bar-end {
    gap: 6px;
    justify-content: flex-end;
    margin-inline-start: auto;
  }

  .top-bar-start ::slotted(*) {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
  }

  .top-bar-start > [data-place="history"] {
    flex: none;
  }

  .top-bar .modes > .segment {
    flex: none;
    height: 26px;
    padding: 0 12px;
  }

  /* How many Problems the email has, once it has been checked as it is. */
  .top-bar .modes .count {
    background: var(--mq-color-warning);
    border-radius: var(--_mq-radius-pill);
    color: var(--mq-color-on-warning);
    display: inline-grid;
    font-size: var(--_mq-font-size-tag);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    height: 16px;
    margin-inline: 0 -4px;
    min-width: 16px;
    padding: 0 4px;
    place-items: center;
  }

  .top-bar[data-compact] {
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto;
    padding: 0 var(--mq-space-2);
  }

  .top-bar[data-compact] .modes {
    justify-self: center;
  }

  .top-bar[data-compact] .top-bar-start {
    overflow: hidden;
  }

  .top-bar[data-compact] .top-bar-start .icon-button {
    flex: none;
    width: 28px;
  }

  .top-bar[data-compact] .modes > .segment {
    padding: 0 8px;
  }

  .top-bar[data-compact] .top-bar-end {
    gap: 6px;
  }

  .top-bar .preset-switch > .segment {
    flex: none;
    height: 26px;
    padding: 0 10px;
  }

  .top-bar[data-compact] .preset-switch > .segment {
    font-size: var(--mq-font-size-small);
    padding: 0 7px;
  }

  .top-bar .inspector-toggle {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size) / 1 var(--mq-font-family);
    gap: var(--_mq-space-1-5);
    height: var(--_mq-ctrl-h);
    padding: 0 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .top-bar .inspector-toggle:active {
    transform: scale(var(--_mq-press-scale));
  }

  .top-bar .inspector-toggle .icon {
    color: currentColor;
    height: var(--_mq-icon-md);
    width: var(--_mq-icon-md);
  }

  @media (hover: hover) and (pointer: fine) {
    .top-bar .inspector-toggle:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .top-bar .inspector-toggle[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent-strong);
    color: var(--mq-color-accent-strong);
  }

  .top-bar .inspector-toggle[aria-expanded="true"] .icon {
    color: currentColor;
  }

  .top-bar[data-compact] .inspector-toggle {
    justify-content: center;
    padding: 0;
    width: var(--_mq-ctrl-h);
  }

  .top-bar[data-compact] .inspector-toggle > .inspector-label {
    display: none;
  }

  @media (forced-colors: active) {
    .top-bar .inspector-toggle[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .top-bar .device > .segment {
    flex: none;
    height: 26px;
    padding: 0;
    width: 28px;
  }

  /* The chosen view in the text's color, as the Modes' is. */
  .top-bar .device > .segment .icon {
    color: inherit;
  }

  .top-bar .segment[aria-disabled="true"] {
    color: var(--mq-color-text-muted);
    cursor: default;
  }

  .top-bar .segment[aria-disabled="true"] > * {
    opacity: 0.58;
  }

  .top-bar .html-mode-btn {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size) / 1 var(--mq-font-family);
    gap: var(--_mq-space-1-5);
    height: var(--_mq-ctrl-h);
    padding: 0 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .top-bar .html-mode-btn .icon {
    color: currentColor;
    height: var(--_mq-icon-md);
    width: var(--_mq-icon-md);
  }

  @media (hover: hover) and (pointer: fine) {
    .top-bar .html-mode-btn:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .top-bar .html-mode-btn:active {
    transform: scale(var(--_mq-press-scale));
  }

  .top-bar[data-compact] .html-mode-btn {
    justify-content: center;
    padding: 0;
    width: var(--_mq-ctrl-h);
  }

  .top-bar[data-compact] .html-mode-btn > span {
    display: none;
  }
`;

export interface TopBarState {
  /** Opt-in AI assistant state. Unset renders zero AI UI in the top bar. */
  ai?: { open: boolean; pendingCount: number } | undefined;
  canRedo: boolean;
  canUndo: boolean;
  /**
   * The email's Problems, once it has been checked as it is. A change clears
   * it, as the check renders the email, which only Check and export load.
   */
  checkCount: number | undefined;
  /** Narrow desktop width where the top bar tightens spacing and icon-only toggles. */
  compact?: boolean;
  device: Device;
  /** Opt-in Full HTML Mode state. Unset renders zero HTML mode UI. */
  htmlMode?:
    | {
        readonly active: boolean;
        readonly canSwitch: boolean;
        readonly hideSwitchToHtml?: boolean;
        readonly phoneTab: "code" | "preview";
      }
    | undefined;
  /** Whether the on-demand Right Inspector drawer is open in Simple mode. */
  inspectorOpen?: boolean;
  /** With nothing in the email, there's nothing to check. */
  isEmpty: boolean;
  /** Optional anchored Locale switcher control when translations are enabled. */
  localeControl?: TemplateResult | undefined;
  /** Optional opt-in top-bar Comments toggle button (desktop). */
  commentsControl?: TemplateResult | undefined;
  /** Optional opt-in top-bar Collaborators avatar stack + popover (desktop). */
  presenceControl?: TemplateResult | undefined;
  /** Optional opt-in compact Comments button in the phone top bar. */
  phoneCommentsControl?: TemplateResult | undefined;
  /** Optional phone top-menu sheet section for switching email translations. */
  phoneLocaleSection?: TemplateResult | undefined;
  /** Optional phone top-menu sheet item opening the Collaborators sheet. */
  phonePresenceItem?: TemplateResult | undefined;
  mode: Mode;
  /** Modes enabled by the host app (defaults to Edit and Check). */
  modes?: readonly Mode[] | undefined;
  /**
   * On a phone, only Undo, the Modes and ⋯ show, and while typing, Undo and
   * Done. The Shell's own are in the menu.
   */
  phone: { menuOpen: boolean; typing: boolean } | undefined;
  /** Active editor layout preset ("simple" or "studio"). */
  preset: MailquiltPreset;
  /** Allowed editor layout presets (hides switcher when only one is allowed). */
  presets?: readonly MailquiltPreset[] | undefined;
  /** When `true`, disables/hides UI mutation controls in the top bar. */
  readOnly?: boolean | undefined;
  text: Text;
}

export interface TopBarEvents {
  openHtmlSwitch?: (() => void) | undefined;
  preloadCheck?: (() => void) | undefined;
  selectDevice: (device: Device) => void;
  selectHtmlPhoneTab?: ((tab: "code" | "preview") => void) | undefined;
  selectMode: (mode: Mode) => void;
  selectPreset: (preset: MailquiltPreset) => void;
  stepHistory: (step: "redo" | "undo") => void;
  /** In Simple Edit mode: opens or closes the on-demand Right Inspector drawer. */
  toggleInspector: (fromKeyboard: boolean) => void;
  /** Opens or closes the opt-in AI Composer drawer (or phone sheet). */
  toggleAi?: (fromKeyboard: boolean) => void;
  /** On a phone: opens the menu, or closes it. */
  toggleMenu: (fromKeyboard: boolean) => void;
  /** On a phone: leaves the text being typed in, for its Block. */
  doneTyping: () => void;
}

const EMPTY_EMAIL_WHY_ID = "modes-empty-off";

/**
 * One Tab stop, with arrow keys between the Modes, which are chosen as focus
 * reaches them, as in any tab list. A Mode that's off still takes
 * focus, so its tooltip can say why.
 */
interface HtmlTopBarTab {
  action: string;
  badge?: number | undefined;
  controls: string;
  disabled?: boolean;
  id: string;
  label: string;
  onSelect: () => void;
  selected: boolean;
  tooltip: string;
}

const renderHtmlTopBarTab = (tab: HtmlTopBarTab, text: Text) => html`
  <button
    aria-controls=${tab.controls}
    aria-describedby=${tab.disabled ? EMPTY_EMAIL_WHY_ID : nothing}
    aria-disabled=${tab.disabled ? "true" : nothing}
    aria-selected=${tab.selected ? "true" : "false"}
    class="segment"
    data-action=${tab.action}
    data-tooltip=${tab.tooltip}
    id=${tab.id}
    role="tab"
    tabindex=${tab.selected ? "0" : "-1"}
    type="button"
    @click=${tab.onSelect}
    @focus=${tab.onSelect}
  >
    <span>${tab.label}</span>${
      tab.badge
        ? html`<span aria-hidden="true" class="count">${tab.badge}</span
            ><span class="visually-hidden">
              ${text("check.tabCount", { count: tab.badge })}</span
            >`
        : nothing
    }
  </button>
`;

const renderHtmlTopBarModes = (
  {
    checkCount,
    htmlMode,
    isEmpty,
    mode: current,
    modes: allowed,
    phone,
    text,
  }: TopBarState,
  { selectHtmlPhoneTab, selectMode }: TopBarEvents
) => {
  const showCheck = allowed === undefined || allowed.includes("check");
  const canEditCode = htmlMode?.canSwitch ?? false;
  const inCheck = current === "check";
  const phoneTab = htmlMode?.phoneTab ?? "code";
  const primaryLabel = text(
    canEditCode ? "htmlMode.tabCode" : "htmlMode.tabPreview"
  );
  const tabs: HtmlTopBarTab[] = [
    {
      action: canEditCode ? "html-tab-code" : "html-tab-preview",
      controls: modePanelId("edit"),
      id: modeTabId("edit"),
      label: primaryLabel,
      onSelect: () => {
        selectHtmlPhoneTab?.(canEditCode ? "code" : "preview");
        if (inCheck) {
          selectMode("edit");
        }
      },
      selected: !inCheck && (!phone || !canEditCode || phoneTab === "code"),
      tooltip: text("topBar.modeKeys", { mode: primaryLabel }),
    },
  ];
  if (phone && canEditCode) {
    const previewLabel = text("htmlMode.tabPreview");
    tabs.push({
      action: "html-tab-preview",
      controls: modePanelId("edit"),
      id: "mode-tab-html-preview",
      label: previewLabel,
      onSelect: () => {
        selectHtmlPhoneTab?.("preview");
        if (inCheck) {
          selectMode("edit");
        }
      },
      selected: !inCheck && phoneTab === "preview",
      tooltip: text("topBar.modeKeys", { mode: previewLabel }),
    });
  }
  if (showCheck) {
    tabs.push({
      action: "html-tab-check",
      badge: checkCount,
      controls: modePanelId("check"),
      disabled: isEmpty,
      id: modeTabId("check"),
      label: text("topBar.check"),
      onSelect: () => {
        if (!isEmpty) {
          selectMode("check");
        }
      },
      selected: inCheck,
      tooltip: isEmpty
        ? text("topBar.emptyEmail")
        : text("topBar.modeKeys", { mode: text("topBar.check") }),
    });
  }

  return html`
    <div
      aria-label=${text("topBar.modes")}
      class="segments modes"
      data-place=${place("modes")}
      role="tablist"
    >
      ${tabs.map((tab) => renderHtmlTopBarTab(tab, text))}
    </div>
    ${
      isEmpty
        ? html`<span class="visually-hidden" id=${EMPTY_EMAIL_WHY_ID}
            >${text("topBar.emptyEmail")}</span
          >`
        : nothing
    }
  `;
};

const renderModes = (state: TopBarState, events: TopBarEvents) => {
  if (state.htmlMode?.active) {
    return renderHtmlTopBarModes(state, events);
  }
  const { checkCount, isEmpty, mode: current, modes: allowed, text } = state;
  const { selectMode } = events;
  const visible = allowed
    ? MODES.filter(({ mode }) => allowed.includes(mode))
    : MODES;
  if (visible.length <= 1) {
    return nothing;
  }
  return html`
    <div
      aria-label=${text("topBar.modes")}
      class="segments modes"
      data-place=${place("modes")}
      role="tablist"
    >
      ${visible.map(({ label, mode }) => {
        const off = isEmpty && mode !== "edit";
        const select = () => {
          if (!off) {
            selectMode(mode);
          }
        };
        return html`
          <button
            aria-controls=${modePanelId(mode)}
            aria-describedby=${off ? EMPTY_EMAIL_WHY_ID : nothing}
            aria-disabled=${off ? "true" : nothing}
            aria-selected=${mode === current ? "true" : "false"}
            class="segment"
            data-tooltip=${
              off
                ? text("topBar.emptyEmail")
                : text("topBar.modeKeys", { mode: text(label) })
            }
            id=${modeTabId(mode)}
            role="tab"
            tabindex=${mode === current ? "0" : "-1"}
            type="button"
            @click=${select}
            @focus=${select}
            @pointerenter=${
              mode === "check" && !off ? () => events.preloadCheck?.() : nothing
            }
          >
            <span>${text(label)}</span>${
              mode === "check" && checkCount
                ? html`<span aria-hidden="true" class="count"
                      >${checkCount}</span
                    ><span class="visually-hidden">
                      ${text("check.tabCount", { count: checkCount })}</span
                    >`
                : nothing
            }
          </button>
        `;
      })}
    </div>
    ${
      isEmpty
        ? html`<span class="visually-hidden" id=${EMPTY_EMAIL_WHY_ID}
            >${text("topBar.emptyEmail")}</span
          >`
        : nothing
    }
  `;
};

const canEdit = (modes: readonly Mode[] | undefined) =>
  modes === undefined || modes.includes("edit");

const renderPresetSwitch = (
  { preset: current, presets, text }: TopBarState,
  { selectPreset }: TopBarEvents
) => {
  if (presets !== undefined && presets.length <= 1) {
    return nothing;
  }
  const offered =
    presets === undefined
      ? PRESETS
      : PRESETS.filter(({ preset }) => presets.includes(preset));
  if (offered.length <= 1) {
    return nothing;
  }
  return html`
    <div
      aria-label=${text("topBar.preset")}
      class="segments preset-switch"
      data-place=${place("controls")}
      data-testid="preset-switch"
      role="group"
    >
      ${offered.map(
        ({ label, preset }) => html`
          <button
            aria-pressed=${preset === current ? "true" : "false"}
            class="segment"
            data-preset=${preset}
            type="button"
            @click=${() => selectPreset(preset)}
          >
            ${text(label)}
          </button>
        `
      )}
    </div>
  `;
};

const renderAiToggle = (
  { ai, mode, readOnly, text }: TopBarState,
  { toggleAi }: TopBarEvents
) => {
  if (!ai || readOnly || mode === "check" || !toggleAi) {
    return nothing;
  }
  const label = text("ai.askAi");
  return html`
    <button
      aria-expanded=${ai.open ? "true" : "false"}
      aria-keyshortcuts=${ASK_AI.shortcuts}
      aria-label=${label}
      class="ai-toggle"
      data-action="toggle-ai"
      data-place=${place("aiToggle")}
      data-testid="ai-toggle"
      data-tooltip=${withKeys(label, ASK_AI.keys, text)}
      type="button"
      @click=${({ detail }: MouseEvent) => toggleAi(detail === 0)}
    >
      ${ICONS.sparkles}<span aria-hidden="true" class="ai-toggle-label"
        >${label}</span
      >
    </button>
  `;
};

const renderInspectorToggle = (
  { inspectorOpen, text }: TopBarState,
  { toggleInspector }: TopBarEvents
) => html`
  <button
    aria-expanded=${inspectorOpen ? "true" : "false"}
    aria-label=${text("topBar.inspector")}
    class="inspector-toggle"
    data-action="more"
    data-place=${place("inspectorToggle")}
    data-testid="inspector-toggle"
    data-tooltip=${text("topBar.inspector")}
    type="button"
    @click=${({ detail }: MouseEvent) => toggleInspector(detail === 0)}
  >
    ${ICONS.panelRight}<span aria-hidden="true" class="inspector-label"
      >${text("topBar.inspector")}</span
    >
  </button>
`;

const renderDevices = (
  { device: current, text }: TopBarState,
  { selectDevice }: TopBarEvents
) => html`
  <div
    aria-label=${text("topBar.view")}
    class="segments device"
    data-place=${place("controls")}
    role="group"
  >
    ${DEVICES.map(
      ({ device, icon, label }) => html`
        <button
          aria-label=${text(label)}
          aria-pressed=${device === current ? "true" : "false"}
          class="segment"
          data-tooltip=${text(label)}
          type="button"
          @click=${() => selectDevice(device)}
        >
          ${icon}
        </button>
      `
    )}
  </div>
`;

/** Undo, and Redo but on a phone, where it's in the menu. */
const renderHistory = (
  { canRedo, canUndo, phone, readOnly, text }: TopBarState,
  events: TopBarEvents
) =>
  readOnly
    ? nothing
    : html`
        <div class="top-bar-start" data-place=${place("history")}>
          <button
            aria-keyshortcuts=${UNDO.shortcuts}
            aria-label=${text("topBar.undo")}
            class="icon-button"
            data-action="undo"
            data-tooltip=${withKeys(text("topBar.undo"), UNDO.keys, text)}
            ?disabled=${!canUndo}
            type="button"
            @click=${() => events.stepHistory("undo")}
          >
            ${ICONS.undo}
          </button>
          ${
            phone
              ? nothing
              : html`<button
                  aria-keyshortcuts=${REDO.shortcuts}
                  aria-label=${text("topBar.redo")}
                  class="icon-button"
                  data-action="redo"
                  data-tooltip=${withKeys(text("topBar.redo"), REDO.keys, text)}
                  ?disabled=${!canRedo}
                  type="button"
                  @click=${() => events.stepHistory("redo")}
                >
                  ${ICONS.redo}
                </button>`
          }
        </div>
      `;

/**
 * On a phone, as frame p08 draws it: Undo, the Modes and ⋯, and while
 * typing, as frame p06 draws it, Undo and Done, which leaves the text.
 */
const renderPhoneTopBar = (
  state: TopBarState & { phone: NonNullable<TopBarState["phone"]> },
  events: TopBarEvents
) => {
  const { phone, text } = state;
  return html`
    ${renderHistory(state, events)}
    ${
      // Done's press keeps focus in the text, which would otherwise leave it,
      // and take Done away before its click.
      phone.typing
        ? html`<button
            class="text-button primary done-typing"
            data-action="done-typing"
            data-place=${place("controls")}
            type="button"
            @click=${events.doneTyping}
          >
            ${text("topBar.doneTyping")}
          </button>`
        : html`
            ${renderModes(state, events)}
            <div class="top-bar-phone-end">
              ${state.phoneCommentsControl ?? nothing}
              ${
                state.ai &&
                !state.readOnly &&
                !state.htmlMode?.active &&
                state.mode !== "check" &&
                events.toggleAi
                  ? html`<button
                      aria-expanded=${state.ai.open ? "true" : "false"}
                      aria-haspopup="dialog"
                      aria-label=${text("ai.askAi")}
                      class="icon-button"
                      data-action="toggle-ai"
                      data-place=${place("aiToggle")}
                      data-testid="ai-toggle"
                      type="button"
                      @click=${({ detail }: MouseEvent) =>
                        events.toggleAi?.(detail === 0)}
                    >
                      ${ICONS.sparkles}
                    </button>`
                  : nothing
              }
              <button
                aria-expanded=${phone.menuOpen ? "true" : "false"}
                aria-haspopup="dialog"
                aria-label=${text("topBar.menu")}
                class="icon-button"
                data-place=${place("topMenuButton")}
                type="button"
                @click=${({ detail }: MouseEvent) =>
                  events.toggleMenu(detail === 0)}
              >
                ${ICONS.more}
              </button>
            </div>
          `
    }
  `;
};

/**
 * Undo and redo, the Modes, and the Desktop/Phone switch, in every Mode. Check
 * shows both widths, so it has no switch. The Shell puts the email's name and
 * save status, Export and its menu in the slots either side; they're the
 * Shell's own, and not yet a promise to hosts. On a phone, the Shell's go in
 * the menu instead.
 */
const renderHtmlModeSwitch = (
  { htmlMode, mode, readOnly, text }: TopBarState,
  { openHtmlSwitch }: TopBarEvents
) => {
  if (!htmlMode?.canSwitch || readOnly || !openHtmlSwitch) {
    return nothing;
  }
  if (!htmlMode.active && (mode === "check" || htmlMode.hideSwitchToHtml)) {
    return nothing;
  }
  const label = text(
    htmlMode.active ? "htmlMode.blocks" : "htmlMode.htmlLabel"
  );
  const tooltip = text(
    htmlMode.active ? "htmlMode.switchToBlocksTip" : "htmlMode.switchToHtmlTip"
  );
  return html`
    <button
      aria-label=${tooltip}
      class="html-mode-btn"
      data-action=${htmlMode.active ? "switch-to-blocks" : "switch-to-html"}
      data-place=${place("htmlModeSwitch")}
      data-testid=${htmlMode.active ? "switch-to-blocks" : "switch-to-html"}
      data-tooltip=${tooltip}
      type="button"
      @click=${() => openHtmlSwitch()}
    >
      ${htmlMode.active ? ICONS.blocks : ICONS.code}
      <span aria-hidden="true">${label}</span>
    </button>
  `;
};

const renderEndTools = (state: TopBarState, events: TopBarEvents) => {
  if (state.htmlMode?.active || state.mode === "check") {
    return nothing;
  }
  if (state.mode === "edit" && state.preset === "simple") {
    return renderInspectorToggle(state, events);
  }
  return renderDevices(state, events);
};

export const renderTopBar = (state: TopBarState, events: TopBarEvents) => {
  const { compact, mode, modes, phone, text } = state;
  return html`
    <div
      class="ui top-bar"
      lang=${text("language")}
      part="top-bar"
      ?data-compact=${!phone && Boolean(compact)}
      ?data-phone=${phone !== undefined}
    >
      ${
        phone
          ? renderPhoneTopBar({ ...state, phone }, events)
          : html`
              <div class="top-bar-start">
                <slot name="header-start"></slot>
                <slot name="top-bar-start"></slot>
                ${renderHistory(state, events)}
              </div>
              ${renderModes(state, events)}
              <div class="top-bar-end">
                ${state.presenceControl ?? nothing}
                ${state.commentsControl ?? nothing}
                ${state.htmlMode?.active ? nothing : (state.localeControl ?? nothing)}
                ${state.htmlMode?.active ? nothing : renderAiToggle(state, events)}
                ${
                  !state.htmlMode?.active && mode === "edit" && canEdit(modes)
                    ? renderPresetSwitch(state, events)
                    : nothing
                }
                ${renderEndTools(state, events)}
                ${renderHtmlModeSwitch(state, events)}
                <slot name="header-end"></slot>
                <slot name="top-bar-end"></slot>
              </div>
            `
      }
    </div>
  `;
};

const renderPhonePresetSection = (
  state: TopBarState,
  events: Pick<TopBarEvents, "selectPreset">
) => {
  const { modes, preset: activePreset, presets, text } = state;
  if (
    !canEdit(modes) ||
    state.htmlMode?.active ||
    (presets !== undefined && presets.length <= 1)
  ) {
    return nothing;
  }
  const visiblePresets =
    presets === undefined
      ? PRESETS
      : PRESETS.filter(({ preset }) => presets.includes(preset));
  return html`
    <p class="top-menu-heading" id="top-menu-preset">
      ${text("topBar.preset")}
    </p>
    <div
      aria-labelledby="top-menu-preset"
      class="segments sheet-choices"
      data-place=${place("controls")}
      data-testid="phone-preset-switch"
      role="group"
    >
      ${visiblePresets.map(
        ({ label, preset }) => html`
          <button
            aria-pressed=${preset === activePreset ? "true" : "false"}
            class="segment"
            data-action=${`preset-${preset}`}
            data-preset=${preset}
            type="button"
            @click=${() => events.selectPreset(preset)}
          >
            ${text(label)}
          </button>
        `
      )}
    </div>
    <hr />
  `;
};

/**
 * On a phone, the top bar's menu, as frame p09 draws it: the Shell's name and
 * save status, the View with what the Phone view changes, the Shell's choice
 * of how what's not on this device shows, Redo, the Rows sheet, and the
 * Shell's Export and Import. The Shell's are in its slots, as in the top bar.
 */
export const renderTopMenu = (
  state: TopBarState & { rowCount: number | undefined },
  events: TopBarEvents & { close: () => void; openRows: () => void }
) => {
  const { canRedo, device: current, mode, rowCount, text } = state;
  const titleId = "top-menu-title";
  return renderSheet({
    body: html`
      ${
        mode === "check" || state.htmlMode?.active
          ? nothing
          : html`
              <p class="top-menu-heading" id="top-menu-view">
                ${text("topBar.view")}
              </p>
              <div
                aria-labelledby="top-menu-view"
                class="segments sheet-choices"
                data-place=${place("controls")}
                role="group"
              >
                ${DEVICES.map(
                  ({ device, label }) => html`
                    <button
                      aria-pressed=${device === current ? "true" : "false"}
                      class="segment"
                      data-action=${`view-${device}`}
                      type="button"
                      @click=${() => events.selectDevice(device)}
                    >
                      ${text(label)}
                    </button>
                  `
                )}
              </div>
              <p class="top-menu-note">
                ${ICONS.info}${text("topBar.phoneValues")}
              </p>
              <slot name="phone-menu-view"></slot>
              <hr />
            `
      }
      ${renderPhonePresetSection(state, events)}
      ${state.htmlMode?.active ? nothing : (state.phoneLocaleSection ?? nothing)}
      ${state.phonePresenceItem ?? nothing}
      ${
        state.htmlMode?.canSwitch && !state.readOnly && events.openHtmlSwitch
          ? html`
              <button
                class="sheet-item"
                data-action=${state.htmlMode.active ? "phone-switch-to-blocks" : "phone-switch-to-html"}
                type="button"
                @click=${() => {
                  events.close();
                  events.openHtmlSwitch?.();
                }}
              >
                ${state.htmlMode.active ? ICONS.blocks : ICONS.code}
                <span>
                  ${text(
                    state.htmlMode.active
                      ? "htmlMode.switchToBlocksTip"
                      : "htmlMode.switchToHtmlTip"
                  )}
                </span>
              </button>
            `
          : nothing
      }
      ${
        state.readOnly
          ? nothing
          : html`<button
              class="sheet-item"
              data-action="redo"
              ?disabled=${!canRedo}
              type="button"
              @click=${() => events.stepHistory("redo")}
            >
              ${ICONS.redo}<span>${text("topBar.redo")}</span>
            </button>`
      }
      ${
        state.htmlMode?.active
          ? nothing
          : html`
              <button
                class="sheet-item"
                data-action="rows"
                ?disabled=${rowCount === undefined}
                type="button"
                @click=${events.openRows}
              >
                ${ICONS.rows}<span>${text("rows.list")}</span>
                <span class="count">${rowCount ?? 0}</span>
              </button>
            `
      }
      <slot name="phone-menu-actions"></slot>
      <div class="phone-header-slots">
        <slot name="header-start"></slot>
        <slot name="header-end"></slot>
      </div>
    `,
    className: "top-menu",
    head: renderSheetHead(
      {
        done: events.close,
        title: html`<slot name="phone-menu-title"
          >${text("topBar.menu")}</slot
        >`,
        titleId,
      },
      text
    ),
    labelledBy: titleId,
    onClose: events.close,
    sheetPlace: "topMenu",
    testId: "top-menu",
  });
};
