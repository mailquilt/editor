import {
  BUILTIN_MERGE_TAG_SYNTAXES,
  loadDocument,
  toBlocksDocument,
  toHtmlDocument,
} from "@mailquilt/core";
import type {
  BlocksDocument,
  BuiltinMergeTagSyntax,
  EmailDocument,
  HtmlDocument,
  HtmlEmailSettings,
  MergeTagSyntax,
  TextDirection,
} from "@mailquilt/core";
import { renderEmail } from "@mailquilt/renderer";
import { gmailKilobytes } from "@mailquilt/renderer/internal";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import { simulateDarkModeHtml } from "./check-dark-sim.js";
import type { DarkSimMode } from "./check-dark-sim.js";
import { findPlace, place } from "./editor-places.js";
import { hasMergeTagSyntaxChanged } from "./host-app.js";
import type { EmailField, ImportHtmlHandler } from "./host-app.js";
import type { HtmlCodeEditorHandle } from "./html-code-editor.js";
import { ICONS } from "./icons.js";
import { claim, keyFor } from "./key-map.js";
import { refuseFiles } from "./refuse-files.js";
import { isOutside, renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";
import { PHONE_WIDTH } from "./top-bar.js";

export type HtmlSwitchDialogKind = "to-blocks" | "to-html";
export type HtmlToBlocksChoice = "convert" | "restore";
export type HtmlPhoneTab = "code" | "preview";

const PREVIEW_DEBOUNCE_MS = 120;
const GMAIL_CLIP_KB = 102;
const GMAIL_WARN_KB = 85;
const MIN_SPLIT_RATIO = 0.3;
const MAX_SPLIT_RATIO = 0.7;
const DEFAULT_SPLIT_RATIO = 0.52;
const KEYBOARD_SPLIT_STEP = 0.04;

const DARK_SIM_MODES = [
  { label: "check.darkSimLight", mode: "light" },
  { label: "check.darkSimDarken", mode: "darken" },
  { label: "check.darkSimInvert", mode: "invert" },
] as const satisfies readonly { label: StringId; mode: DarkSimMode }[];

const MERGE_TAG_SYNTAX_OPTIONS = BUILTIN_MERGE_TAG_SYNTAXES.map((syntax) => ({
  label: `htmlMode.syntax.${syntax}` as const,
  syntax,
}));

const SKELETON_WIDTHS = [
  { indent: 0, width: 128 },
  { indent: 0, width: 210 },
  { indent: 16, width: 76 },
  { indent: 32, width: 256 },
  { indent: 32, width: 188 },
  { indent: 16, width: 84 },
  { indent: 16, width: 280 },
  { indent: 32, width: 230 },
  { indent: 32, width: 160 },
  { indent: 0, width: 110 },
] as const;

const clampRatio = (ratio: number) =>
  Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio));

const builtinSyntaxOf = (
  syntax: MergeTagSyntax | undefined
): BuiltinMergeTagSyntax =>
  typeof syntax === "string" ? syntax : "handlebars";

const isPlainBlocksDocument = (value: unknown): value is BlocksDocument =>
  typeof value === "object" &&
  value !== null &&
  "rows" in value &&
  Array.isArray((value as { rows?: unknown }).rows);

const darkSimCaptionId = (sim: DarkSimMode): StringId | undefined => {
  if (sim === "darken") {
    return "check.darkSimDarkenNote";
  }
  if (sim === "invert") {
    return "check.darkSimInvertNote";
  }
  return undefined;
};

export interface HtmlModeHost {
  allowHtmlMode: () => boolean;
  currentDocument: () => EmailDocument | undefined;
  exportBlocksHtml: (document: BlocksDocument) => Promise<string>;
  importHtml: () => ImportHtmlHandler | undefined;
  isPhone: () => boolean;
  mergeTagSyntax: () => MergeTagSyntax | undefined;
  onReplaceDocument: (next: EmailDocument, announcement?: string) => void;
  onStepHistory: (step: "redo" | "undo") => boolean;
  onUpdateHtml: (nextHtml: string) => void;
  onUpdateSettings: (settings: Partial<HtmlEmailSettings>) => void;
  requestUpdate: () => void;
  root: () => ShadowRoot;
  say: (words: string) => void;
  text: Text;
}

export const createHtmlModeController = (host: HtmlModeHost) => {
  let codeMirror: HtmlCodeEditorHandle | undefined;
  let cmHostEl: HTMLElement | undefined;
  let cmLoadPromise: Promise<void> | undefined;
  let cmModule: typeof import("./html-code-editor.js") | undefined;
  let loadingCodeMirror = false;
  let loadError: string | undefined;

  let wrap = true;
  let previewDevice: "desktop" | "phone" = "desktop";
  let darkSim: DarkSimMode = "light";
  let phoneTab: HtmlPhoneTab = "code";
  let splitRatio = DEFAULT_SPLIT_RATIO;
  let settingsOpen = false;
  let switchDialog: HtmlSwitchDialogKind | undefined;
  let toBlocksChoice: HtmlToBlocksChoice = "restore";
  let switchBusy = false;
  let switchError: string | undefined;
  let switchGeneration = 0;

  let previewSrcdoc = "";
  let previewSizeKb = 0;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  let previewGeneration = 0;
  let lastPreviewKey = "";
  let lastPreviewSyntax: MergeTagSyntax | undefined;

  let draggingSeam = false;
  let pointerStartX = 0;
  let pointerStartRatio = DEFAULT_SPLIT_RATIO;
  let dragDeskWidth = 1000;
  let dragDirSign: -1 | 1 = 1;

  const focusTriggerAfterClose = (
    placeName: "htmlModeSwitch" | "htmlSettingsTrigger"
  ) => {
    requestAnimationFrame(() => {
      const target =
        findPlace(host.root(), placeName) ??
        (placeName === "htmlModeSwitch"
          ? (findPlace(host.root(), "topMenuButton") ??
            host.root().host.querySelector<HTMLElement>("#more-button") ??
            findPlace(host.root().host, "shellMenuButton"))
          : undefined);
      target?.focus();
    });
  };

  const destroyCodeMirror = () => {
    codeMirror?.destroy();
    codeMirror = undefined;
    cmHostEl = undefined;
  };

  const updatePreviewNow = async (doc: HtmlDocument) => {
    const syntax = host.mergeTagSyntax() ?? doc.settings.mergeTagSyntax;
    const key = `${doc.html}\0${doc.settings.language ?? ""}\0${doc.settings.direction ?? "ltr"}\0${doc.settings.preheader ?? ""}\0${darkSim}`;
    if (
      key === lastPreviewKey &&
      !hasMergeTagSyntaxChanged(syntax, lastPreviewSyntax) &&
      previewSrcdoc.length > 0
    ) {
      return;
    }
    lastPreviewKey = key;
    lastPreviewSyntax = syntax;
    previewGeneration += 1;
    const gen = previewGeneration;
    try {
      const rendered = await renderEmail(
        doc,
        syntax === undefined ? {} : { mergeTagSyntax: syntax }
      );
      if (gen !== previewGeneration) {
        return;
      }
      previewSizeKb = gmailKilobytes(new TextEncoder().encode(rendered).length);
      previewSrcdoc =
        darkSim === "light"
          ? rendered
          : simulateDarkModeHtml(rendered, darkSim);
      host.requestUpdate();
    } catch {
      if (gen !== previewGeneration) {
        return;
      }
      previewSizeKb = gmailKilobytes(new TextEncoder().encode(doc.html).length);
      previewSrcdoc =
        darkSim === "light"
          ? doc.html
          : simulateDarkModeHtml(doc.html, darkSim);
      host.requestUpdate();
    }
  };

  const schedulePreview = (doc: HtmlDocument, immediate = false) => {
    clearTimeout(previewTimer);
    if (immediate) {
      void updatePreviewNow(doc);
      return;
    }
    previewTimer = setTimeout(() => {
      previewTimer = undefined;
      void updatePreviewNow(doc);
    }, PREVIEW_DEBOUNCE_MS);
  };

  const loadCodeMirrorModule = async () => {
    try {
      const mod = await import("./html-code-editor.js");
      cmModule = mod;
      loadingCodeMirror = false;
      host.requestUpdate();
    } catch (error: unknown) {
      cmLoadPromise = undefined;
      loadingCodeMirror = false;
      loadError = error instanceof Error ? error.message : String(error);
      host.requestUpdate();
    }
  };

  const ensureCodeMirrorLoaded = () => {
    if (cmModule || cmLoadPromise) {
      return;
    }
    loadingCodeMirror = true;
    loadError = undefined;
    cmLoadPromise = loadCodeMirrorModule();
  };

  const mountOrSyncCodeMirror = (doc: HtmlDocument) => {
    const container = host.root().querySelector<HTMLElement>(".html-cm-host");
    if (!container || !host.allowHtmlMode()) {
      destroyCodeMirror();
      return;
    }
    if (!cmModule) {
      ensureCodeMirrorLoaded();
      return;
    }
    if (codeMirror && cmHostEl === container) {
      codeMirror.setValue(doc.html);
      codeMirror.setWrap(wrap);
      return;
    }
    destroyCodeMirror();
    cmHostEl = container;
    codeMirror = cmModule.mountHtmlCodeEditor({
      ariaLabel: host.text("htmlMode.codeLabel"),
      onChange: (nextHtml) => {
        host.onUpdateHtml(nextHtml);
      },
      onStepHistory: (step) => host.onStepHistory(step),
      parent: container,
      placeholder: host.text("htmlMode.emptyPlaceholder"),
      value: doc.html,
      wrap,
    });
  };

  const positionSettingsPopover = () => {
    if (!settingsOpen || host.isPhone()) {
      return;
    }
    const popover = findPlace(host.root(), "htmlSettingsPopover");
    const trigger = findPlace(host.root(), "htmlSettingsTrigger");
    if (!popover || !trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const popWidth = popover.offsetWidth || 284;
    const margin = 8;
    const isRtl = getComputedStyle(trigger).direction === "rtl";
    const preferredLeft = isRtl ? rect.left : rect.right - popWidth;
    const left = Math.min(
      window.innerWidth - popWidth - margin,
      Math.max(margin, preferredLeft)
    );
    const popHeight = popover.offsetHeight || 260;
    const spaceBelow = window.innerHeight - rect.bottom - 6 - margin;
    const spaceAbove = rect.top - 6 - margin;
    const flipAbove = popHeight > spaceBelow && spaceAbove > spaceBelow;
    const top = flipAbove
      ? Math.max(margin, rect.top - popHeight - 6)
      : Math.min(
          window.innerHeight - popHeight - margin,
          Math.max(margin, rect.bottom + 6)
        );
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
    popover.style.maxHeight = `${Math.max(120, window.innerHeight - 2 * margin)}px`;
    if (flipAbove) {
      popover.dataset.above = "";
    } else {
      delete popover.dataset.above;
    }
  };

  const syncModalDialogs = () => {
    const switchEl = findPlace(host.root(), "htmlSwitchDialog");
    if (switchEl instanceof HTMLDialogElement && !switchEl.open) {
      switchEl.showModal();
    }
    const settingsEl = findPlace(host.root(), "htmlSettingsPopover");
    if (settingsEl instanceof HTMLDialogElement && !settingsEl.open) {
      settingsEl.showModal();
    }
  };

  const onSeamPointerMove = (event: PointerEvent) => {
    if (!draggingSeam) {
      return;
    }
    const delta =
      (dragDirSign * (event.clientX - pointerStartX)) /
      Math.max(320, dragDeskWidth);
    splitRatio = clampRatio(pointerStartRatio + delta);
    host.requestUpdate();
  };

  const stopSeamDrag = () => {
    if (!draggingSeam) {
      return;
    }
    draggingSeam = false;
    window.removeEventListener("pointermove", onSeamPointerMove);
    window.removeEventListener("pointerup", stopSeamDrag);
    window.removeEventListener("pointercancel", stopSeamDrag);
  };

  const onDocumentKeydown = (event: KeyboardEvent) => {
    if (
      event.key === "Escape" &&
      !event.isComposing &&
      settingsOpen &&
      !host.isPhone()
    ) {
      event.preventDefault();
      event.stopPropagation();
      setSettingsOpen(false);
      host.requestUpdate();
      focusTriggerAfterClose("htmlSettingsTrigger");
    }
  };

  const onSettingsViewportChange = () => {
    positionSettingsPopover();
  };

  const setSettingsOpen = (next: boolean) => {
    if (settingsOpen === next) {
      return;
    }
    settingsOpen = next;
    if (next && !host.isPhone()) {
      window.addEventListener("keydown", onDocumentKeydown, { capture: true });
      window.addEventListener("resize", onSettingsViewportChange);
      window.addEventListener("scroll", onSettingsViewportChange, {
        capture: true,
        passive: true,
      });
    } else {
      window.removeEventListener("keydown", onDocumentKeydown, {
        capture: true,
      });
      window.removeEventListener("resize", onSettingsViewportChange);
      window.removeEventListener("scroll", onSettingsViewportChange, {
        capture: true,
      });
    }
  };

  const openSwitchToHtml = () => {
    if (!host.allowHtmlMode()) {
      return;
    }
    switchGeneration += 1;
    setSettingsOpen(false);
    switchError = undefined;
    switchBusy = false;
    switchDialog = "to-html";
    host.requestUpdate();
  };

  const openSwitchToBlocks = () => {
    if (!host.allowHtmlMode()) {
      return;
    }
    const doc = host.currentDocument();
    if (!doc || doc.kind !== "html") {
      return;
    }
    switchGeneration += 1;
    setSettingsOpen(false);
    switchError = undefined;
    switchBusy = false;
    toBlocksChoice = doc.previousBlocks ? "restore" : "convert";
    switchDialog = "to-blocks";
    host.requestUpdate();
  };

  const closeSwitchDialog = (returnFocus = true) => {
    if (switchDialog === undefined) {
      return;
    }
    switchGeneration += 1;
    switchDialog = undefined;
    switchBusy = false;
    switchError = undefined;
    host.requestUpdate();
    if (returnFocus) {
      focusTriggerAfterClose("htmlModeSwitch");
    }
  };

  const confirmSwitchToHtml = async () => {
    if (!host.allowHtmlMode()) {
      return;
    }
    const doc = host.currentDocument();
    if (!doc || doc.kind === "html" || switchBusy) {
      return;
    }
    switchGeneration += 1;
    const gen = switchGeneration;
    switchBusy = true;
    switchError = undefined;
    host.requestUpdate();
    try {
      const compiledHtml = await host.exportBlocksHtml(doc);
      if (gen !== switchGeneration || switchDialog !== "to-html") {
        return;
      }
      const htmlDoc = toHtmlDocument(doc, compiledHtml, {
        keepPreviousBlocks: true,
      });
      switchDialog = undefined;
      switchBusy = false;
      phoneTab = "code";
      ensureCodeMirrorLoaded();
      host.onReplaceDocument(htmlDoc, host.text("htmlMode.switchedToHtml"));
    } catch (error) {
      if (gen !== switchGeneration) {
        return;
      }
      switchBusy = false;
      switchError =
        error instanceof Error && error.message
          ? error.message
          : host.text("htmlMode.switchFailed");
      host.requestUpdate();
    }
  };

  const confirmSwitchToBlocks = async () => {
    if (!host.allowHtmlMode()) {
      return;
    }
    const doc = host.currentDocument();
    if (!doc || doc.kind !== "html" || switchBusy) {
      return;
    }
    if (toBlocksChoice === "restore") {
      const restored = toBlocksDocument(doc);
      if (!restored?.ok) {
        switchError = host.text("htmlMode.noSavedBlocks");
        host.requestUpdate();
        return;
      }
      switchGeneration += 1;
      switchDialog = undefined;
      switchError = undefined;
      destroyCodeMirror();
      host.onReplaceDocument(
        restored.document,
        host.text("htmlMode.restoredBlocks")
      );
      return;
    }
    const importer = host.importHtml();
    if (!importer) {
      switchError = host.text("htmlMode.convertUnavailable");
      host.requestUpdate();
      return;
    }
    switchGeneration += 1;
    const gen = switchGeneration;
    switchBusy = true;
    switchError = undefined;
    host.requestUpdate();
    try {
      const result = await importer(doc.html, { allowHtmlFallback: true });
      if (gen !== switchGeneration || switchDialog !== "to-blocks") {
        return;
      }
      const blocksDoc = isPlainBlocksDocument(result)
        ? result
        : result.document;
      const validated = loadDocument(blocksDoc);
      if (!validated.ok || validated.document.kind !== "blocks") {
        throw new Error(host.text("htmlMode.convertFailed"));
      }
      switchDialog = undefined;
      switchBusy = false;
      destroyCodeMirror();
      host.onReplaceDocument(
        validated.document,
        host.text("htmlMode.convertedBlocks")
      );
    } catch (error) {
      if (gen !== switchGeneration) {
        return;
      }
      switchBusy = false;
      switchError =
        error instanceof Error && error.message
          ? error.message
          : host.text("htmlMode.convertFailed");
      host.requestUpdate();
    }
  };

  return {
    closeSettings: (returnFocus = false) => {
      if (!settingsOpen) {
        return;
      }
      setSettingsOpen(false);
      host.requestUpdate();
      if (returnFocus) {
        focusTriggerAfterClose("htmlSettingsTrigger");
      }
    },
    closeSwitchDialog,
    confirmSwitchToBlocks,
    confirmSwitchToHtml,
    destroy: () => {
      switchGeneration += 1;
      switchBusy = false;
      clearTimeout(previewTimer);
      stopSeamDrag();
      destroyCodeMirror();
      setSettingsOpen(false);
      switchDialog = undefined;
      switchError = undefined;
    },
    get darkSim() {
      return darkSim;
    },
    get hasOpenDialog() {
      return switchDialog !== undefined || (settingsOpen && host.isPhone());
    },
    get loadError() {
      return loadError;
    },
    get loadingCodeMirror() {
      return loadingCodeMirror;
    },
    onDocumentChanged: (doc: EmailDocument | undefined, immediate = false) => {
      if (!doc || doc.kind !== "html") {
        switchGeneration += 1;
        switchBusy = false;
        switchDialog = undefined;
        switchError = undefined;
        clearTimeout(previewTimer);
        lastPreviewKey = "";
        previewSrcdoc = "";
        previewSizeKb = 0;
        setSettingsOpen(false);
        destroyCodeMirror();
        return;
      }
      switchBusy = false;
      if (host.allowHtmlMode()) {
        ensureCodeMirrorLoaded();
      }
      schedulePreview(doc, immediate);
    },
    onPointerDownOutside: (target: Node) => {
      if (!settingsOpen || host.isPhone()) {
        return;
      }
      const popover = findPlace(host.root(), "htmlSettingsPopover");
      const trigger = findPlace(host.root(), "htmlSettingsTrigger");
      if (popover?.contains(target) || trigger?.contains(target)) {
        return;
      }
      setSettingsOpen(false);
      host.requestUpdate();
    },
    onSeamKeydown: (event: KeyboardEvent) => {
      const dirSign =
        event.currentTarget instanceof HTMLElement &&
        getComputedStyle(event.currentTarget).direction === "rtl"
          ? -1
          : 1;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        splitRatio = clampRatio(splitRatio - dirSign * KEYBOARD_SPLIT_STEP);
        host.requestUpdate();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        splitRatio = clampRatio(splitRatio + dirSign * KEYBOARD_SPLIT_STEP);
        host.requestUpdate();
      } else if (event.key === "Home") {
        event.preventDefault();
        splitRatio = MIN_SPLIT_RATIO;
        host.requestUpdate();
      } else if (event.key === "End") {
        event.preventDefault();
        splitRatio = MAX_SPLIT_RATIO;
        host.requestUpdate();
      }
    },
    onSeamPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      const desk = (event.currentTarget as HTMLElement).parentElement;
      dragDeskWidth = desk?.clientWidth ?? 1000;
      dragDirSign = desk && getComputedStyle(desk).direction === "rtl" ? -1 : 1;
      draggingSeam = true;
      pointerStartX = event.clientX;
      pointerStartRatio = splitRatio;
      event.preventDefault();
      window.addEventListener("pointermove", onSeamPointerMove);
      window.addEventListener("pointerup", stopSeamDrag);
      window.addEventListener("pointercancel", stopSeamDrag);
    },
    openSwitchToBlocks,
    openSwitchToHtml,
    get phoneTab() {
      return phoneTab;
    },
    get previewDevice() {
      return previewDevice;
    },
    get previewSizeKb() {
      return previewSizeKb;
    },
    get previewSrcdoc() {
      return previewSrcdoc;
    },
    setDarkSim: (mode: DarkSimMode) => {
      if (darkSim === mode) {
        return;
      }
      darkSim = mode;
      const doc = host.currentDocument();
      if (doc?.kind === "html") {
        schedulePreview(doc, true);
      }
      host.requestUpdate();
    },
    setPhoneTab: (tab: HtmlPhoneTab) => {
      if (phoneTab === tab) {
        return;
      }
      phoneTab = tab;
      host.requestUpdate();
    },
    setPreviewDevice: (device: "desktop" | "phone") => {
      if (previewDevice === device) {
        return;
      }
      previewDevice = device;
      host.requestUpdate();
    },
    setToBlocksChoice: (choice: HtmlToBlocksChoice) => {
      if (toBlocksChoice === choice) {
        return;
      }
      toBlocksChoice = choice;
      switchError = undefined;
      host.requestUpdate();
    },
    get settingsOpen() {
      return settingsOpen;
    },
    get splitRatio() {
      return splitRatio;
    },
    get switchBusy() {
      return switchBusy;
    },
    get switchDialog() {
      return switchDialog;
    },
    get switchError() {
      return switchError;
    },
    syncAfterUpdate: (doc: EmailDocument | undefined, inCheckMode: boolean) => {
      syncModalDialogs();
      if (doc?.kind !== "html" || inCheckMode) {
        destroyCodeMirror();
        return;
      }
      if (host.isPhone() && phoneTab !== "code") {
        destroyCodeMirror();
      } else {
        mountOrSyncCodeMirror(doc);
      }
      positionSettingsPopover();
    },
    get toBlocksChoice() {
      return toBlocksChoice;
    },
    toggleSettings: () => {
      const opening = !settingsOpen;
      setSettingsOpen(opening);
      host.requestUpdate();
      if (opening && !host.isPhone()) {
        requestAnimationFrame(() => {
          const popover = findPlace(host.root(), "htmlSettingsPopover");
          popover
            ?.querySelector<HTMLElement>(
              "#html-preheader, #html-language, [data-action^='html-dir-'], #html-syntax"
            )
            ?.focus();
        });
      }
    },
    toggleWrap: () => {
      wrap = !wrap;
      codeMirror?.setWrap(wrap);
      host.requestUpdate();
    },
    get wrap() {
      return wrap;
    },
  };
};

export type HtmlModeController = ReturnType<typeof createHtmlModeController>;

const renderByteMeter = (kb: number, text: Text) => {
  const scale = Math.min(1, Math.max(0, kb / GMAIL_CLIP_KB));
  let tone = "ok";
  if (kb >= GMAIL_CLIP_KB) {
    tone = "danger";
  } else if (kb >= GMAIL_WARN_KB) {
    tone = "warn";
  }
  return html`
    <span class="html-kb-meter" data-tone=${tone}>
      <span aria-hidden="true" class="html-kb-track">
        <span
          style=${styleProperties({
            transform: `scaleX(${scale.toFixed(4)})`,
          })}
        ></span>
      </span>
      <span
        >${text("htmlMode.sizeMeter", { limit: GMAIL_CLIP_KB, size: kb.toFixed(1) })}</span
      >
    </span>
  `;
};

const renderCodeSkeleton = () => html`
  <div aria-hidden="true" class="html-cm-skeleton">
    <div class="html-cm-skel-gutters">
      ${SKELETON_WIDTHS.map((_, index) => html`<span>${index + 1}</span>`)}
    </div>
    <div class="html-cm-skel-lines">
      ${SKELETON_WIDTHS.map(
        ({ indent, width }) => html`
          <div>
            <span
              class="html-skel-bar"
              style=${styleProperties({
                "margin-inline-start": `${indent}px`,
                width: `${width}px`,
              })}
            ></span>
          </div>
        `
      )}
    </div>
  </div>
`;

const renderSettingsFields = (
  doc: HtmlDocument,
  onUpdateSettings: (settings: Partial<HtmlEmailSettings>) => void,
  text: Text,
  hideEmailFields?: readonly EmailField[]
) => {
  const hidden = new Set<EmailField>(hideEmailFields);
  const showPreheader = !hidden.has("preheader");
  const showLanguage = !hidden.has("language");
  const showDirection = !hidden.has("direction");
  const {
    direction = "ltr",
    language = "en",
    mergeTagSyntax,
    preheader,
  } = doc.settings;
  const activeSyntax = builtinSyntaxOf(mergeTagSyntax);
  const languageField = showLanguage
    ? html`
        <div class="html-field">
          <label class="html-field-label" for="html-language">
            ${text("htmlMode.language")}
          </label>
          <input
            class="html-field-input"
            data-testid="html-language-input"
            id="html-language"
            type="text"
            .value=${live(language)}
            @input=${(event: Event) => {
              const next = (
                event.currentTarget as HTMLInputElement
              ).value.trim();
              if (next.length > 0) {
                onUpdateSettings({ language: next });
              }
            }}
          />
        </div>
      `
    : nothing;
  const directionField = showDirection
    ? html`
        <div class="html-field">
          <span class="html-field-label" id="html-dir-label">
            ${text("htmlMode.direction")}
          </span>
          <div
            aria-labelledby="html-dir-label"
            class="segments html-dir-segments"
            role="group"
          >
            ${(["ltr", "rtl"] as const).map(
              (choice: TextDirection) => html`
                <button
                  aria-pressed=${direction === choice ? "true" : "false"}
                  class="segment"
                  data-action=${`html-dir-${choice}`}
                  type="button"
                  @click=${() => onUpdateSettings({ direction: choice })}
                >
                  ${choice.toUpperCase()}
                </button>
              `
            )}
          </div>
        </div>
      `
    : nothing;
  let languageDirectionRow: unknown = nothing;
  if (showLanguage && showDirection) {
    languageDirectionRow = html`<div class="html-field-row">
      ${languageField}${directionField}
    </div>`;
  } else if (showLanguage) {
    languageDirectionRow = languageField;
  } else if (showDirection) {
    languageDirectionRow = directionField;
  }
  return html`
    ${
      showPreheader
        ? html`
            <div class="html-field">
              <label class="html-field-label" for="html-preheader">
                ${text("htmlMode.preheader")}
              </label>
              <input
                class="html-field-input"
                data-testid="html-preheader-input"
                id="html-preheader"
                placeholder=${text("htmlMode.preheaderPlaceholder")}
                type="text"
                .value=${live(preheader ?? "")}
                @input=${(event: Event) => {
                  const next = (event.currentTarget as HTMLInputElement).value;
                  onUpdateSettings({
                    preheader: next.length > 0 ? next : undefined,
                  });
                }}
              />
            </div>
          `
        : nothing
    }
    ${languageDirectionRow}
    <div class="html-field">
      <label class="html-field-label" for="html-syntax">
        ${text("htmlMode.mergeTagSyntax")}
      </label>
      <select
        class="html-field-input html-field-select"
        data-testid="html-syntax-select"
        id="html-syntax"
        .value=${live(activeSyntax)}
        @change=${(event: Event) => {
          const next = (event.currentTarget as HTMLSelectElement)
            .value as BuiltinMergeTagSyntax;
          onUpdateSettings({ mergeTagSyntax: next });
        }}
      >
        ${MERGE_TAG_SYNTAX_OPTIONS.map(
          ({ label, syntax }) => html`
            <option value=${syntax}>${text(label)}</option>
          `
        )}
      </select>
    </div>
  `;
};

const claimPreviewKey = (event: KeyboardEvent) => {
  const binding = keyFor("inbox", event);
  if (binding) {
    claim(event, binding);
  }
};

const preventPreviewLinkClick = (event: Event) => {
  const { target } = event;
  // Compare structurally so targets from the preview iframe's realm match.
  const element =
    target && typeof target === "object" && "closest" in target
      ? (target as Element)
      : (target as Node | null)?.parentElement;
  if (
    element &&
    typeof element.closest === "function" &&
    element.closest("a")
  ) {
    event.preventDefault();
  }
};

const guardHtmlPreview = (event: Event) => {
  const doc = (event.currentTarget as HTMLIFrameElement).contentDocument;
  if (!doc) {
    return;
  }
  doc.addEventListener("dragover", refuseFiles);
  doc.addEventListener("drop", refuseFiles);
  doc.addEventListener("keydown", claimPreviewKey);
  doc.addEventListener("click", preventPreviewLinkClick);
  doc.addEventListener("auxclick", preventPreviewLinkClick);
  // WebKit suppresses JS event listeners inside sandboxed iframes without
  // allow-scripts, and resolves fragment hrefs against the parent page URL in
  // srcdoc frames; removing href/target prevents any preview navigation.
  for (const link of doc.querySelectorAll("a[href], area[href]")) {
    link.removeAttribute("href");
    link.removeAttribute("target");
  }
};

const renderPreviewStage = (
  controller: HtmlModeController,
  phone: boolean,
  text: Text
) => {
  const captionId = darkSimCaptionId(controller.darkSim);
  const frameWidth =
    !phone && controller.previewDevice === "phone" ? PHONE_WIDTH : undefined;

  return html`
    <div class="html-paper-stage" data-testid="html-preview-stage">
      <div class="html-paper-bar">
        ${
          phone
            ? nothing
            : html`
                <div
                  aria-label=${text("topBar.view")}
                  class="segments html-bar-segments"
                  role="group"
                >
                  <button
                    aria-label=${text("topBar.desktop")}
                    aria-pressed=${controller.previewDevice === "desktop" ? "true" : "false"}
                    class="segment html-ico-seg"
                    data-action="html-preview-desktop"
                    type="button"
                    @click=${() => controller.setPreviewDevice("desktop")}
                  >
                    ${ICONS.monitor}
                  </button>
                  <button
                    aria-label=${text("topBar.phone")}
                    aria-pressed=${controller.previewDevice === "phone" ? "true" : "false"}
                    class="segment html-ico-seg"
                    data-action="html-preview-phone"
                    type="button"
                    @click=${() => controller.setPreviewDevice("phone")}
                  >
                    ${ICONS.phone}
                  </button>
                </div>
              `
        }
        <div
          aria-label=${text("check.darkSim")}
          class="segments html-bar-segments"
          role="group"
        >
          ${DARK_SIM_MODES.map(
            ({ label, mode }) => html`
              <button
                aria-pressed=${controller.darkSim === mode ? "true" : "false"}
                class="segment"
                data-action=${`html-sim-${mode}`}
                type="button"
                @click=${() => controller.setDarkSim(mode)}
              >
                ${text(label)}
              </button>
            `
          )}
        </div>
      </div>
      ${
        captionId
          ? html`
              <p class="html-sim-caption">
                ${ICONS.moon}<span>${text(captionId)}</span>
              </p>
            `
          : nothing
      }
      <div
        class="html-paper-frame"
        data-device=${phone ? "phone" : controller.previewDevice}
        style=${styleProperties({
          "max-width": frameWidth === undefined ? undefined : `${frameWidth}px`,
        })}
      >
        <iframe
          class="html-preview-iframe"
          ?data-dark-sim=${controller.darkSim !== "light"}
          data-testid="html-preview-iframe"
          sandbox="allow-same-origin"
          tabindex="-1"
          title=${text("htmlMode.previewTitle")}
          .srcdoc=${controller.previewSrcdoc}
          @load=${guardHtmlPreview}
        ></iframe>
      </div>
    </div>
  `;
};

const renderCodeCard = (
  doc: HtmlDocument,
  controller: HtmlModeController,
  onUpdateHtml: (next: string) => void,
  phone: boolean,
  text: Text
) => html`
  <div class="html-mode-code-card" data-testid="html-code-card">
    ${
      phone
        ? nothing
        : html`
            <div class="html-card-head">
              <div class="html-card-head-group">
                ${
                  controller.loadingCodeMirror
                    ? html`<span aria-hidden="true" class="spinner"></span>`
                    : html`<span class="html-card-icon">${ICONS.code}</span>`
                }
                <span class="html-card-title"
                  >${text("htmlMode.htmlLabel")}</span
                >
                ${
                  controller.loadingCodeMirror
                    ? html`<span class="html-loading-text"
                        >${text("htmlMode.loading")}</span
                      >`
                    : renderByteMeter(controller.previewSizeKb, text)
                }
              </div>
              <div class="html-card-head-group html-card-actions">
                <button
                  aria-pressed=${controller.wrap ? "true" : "false"}
                  class="html-quiet-btn"
                  data-action="html-wrap"
                  ?disabled=${controller.loadingCodeMirror}
                  type="button"
                  @click=${() => controller.toggleWrap()}
                >
                  ${text("htmlMode.wrap")}
                </button>
                <button
                  aria-expanded=${controller.settingsOpen ? "true" : "false"}
                  aria-haspopup="dialog"
                  class="text-button html-settings-btn"
                  data-action="html-settings"
                  data-place=${place("htmlSettingsTrigger")}
                  ?disabled=${controller.loadingCodeMirror}
                  type="button"
                  @click=${() => controller.toggleSettings()}
                >
                  <span>${text("htmlMode.settings")}</span>
                  ${ICONS.chevronDown}
                </button>
              </div>
            </div>
          `
    }
    <div class="html-code-body">
      ${
        controller.loadError
          ? html`
              <div class="html-fallback-wrap">
                <p class="html-fallback-note" role="alert">
                  ${ICONS.alert}<span>${text("htmlMode.loadFailed")}</span>
                </p>
                <textarea
                  aria-label=${text("htmlMode.codeLabel")}
                  class="html-fallback-textarea"
                  data-place=${place("htmlModeEditor")}
                  data-testid="html-code-fallback"
                  spellcheck="false"
                  .value=${live(doc.html)}
                  @input=${(event: Event) => {
                    onUpdateHtml(
                      (event.currentTarget as HTMLTextAreaElement).value
                    );
                  }}
                ></textarea>
              </div>
            `
          : html`
              ${controller.loadingCodeMirror ? renderCodeSkeleton() : nothing}
              <div
                class="html-cm-host"
                data-place=${place("htmlModeEditor")}
                ?hidden=${controller.loadingCodeMirror}
              ></div>
            `
      }
    </div>
    ${
      phone
        ? html`
            <div class="html-phone-foot">
              ${renderByteMeter(controller.previewSizeKb, text)}
              <div class="html-phone-foot-actions">
                <button
                  class="html-quiet-btn html-phone-foot-btn"
                  data-action="switch-to-blocks"
                  data-place=${place("htmlModeSwitch")}
                  type="button"
                  @click=${() => controller.openSwitchToBlocks()}
                >
                  ${text("htmlMode.blocks")}
                </button>
                <button
                  aria-expanded=${controller.settingsOpen ? "true" : "false"}
                  aria-haspopup="dialog"
                  class="text-button html-phone-foot-btn"
                  data-action="html-settings"
                  data-place=${place("htmlSettingsTrigger")}
                  type="button"
                  @click=${() => controller.toggleSettings()}
                >
                  ${text("htmlMode.settings")}
                </button>
              </div>
            </div>
          `
        : nothing
    }
  </div>
`;

export const renderHtmlWorkspace = ({
  allowHtmlMode,
  controller,
  doc,
  hideEmailFields,
  onUpdateHtml,
  onUpdateSettings,
  phone,
  text,
}: {
  allowHtmlMode: boolean;
  controller: HtmlModeController;
  doc: HtmlDocument;
  hideEmailFields?: readonly EmailField[] | undefined;
  onUpdateHtml: (next: string) => void;
  onUpdateSettings: (settings: Partial<HtmlEmailSettings>) => void;
  phone: boolean;
  text: Text;
}) => {
  if (!allowHtmlMode) {
    return html`
      <div
        class="html-desk html-readonly-desk"
        data-testid="html-readonly-view"
      >
        ${renderPreviewStage(controller, phone, text)}
      </div>
    `;
  }

  if (phone) {
    return html`
      <div class="html-phone-workspace" data-testid="html-mode-workspace">
        ${
          controller.phoneTab === "code"
            ? renderCodeCard(doc, controller, onUpdateHtml, true, text)
            : html`<div class="html-desk html-phone-preview-desk">
                ${renderPreviewStage(controller, true, text)}
              </div>`
        }
        ${renderHtmlSettingsOverlay(doc, controller, onUpdateSettings, true, text, hideEmailFields)}
      </div>
    `;
  }

  const splitPct = `${Math.round(controller.splitRatio * 100)}%`;
  return html`
    <div
      class="html-desk html-studio-split"
      data-testid="html-mode-workspace"
      style=${styleProperties({ "--_mq-html-split": splitPct })}
    >
      ${renderCodeCard(doc, controller, onUpdateHtml, false, text)}
      <div
        aria-label=${text("htmlMode.resizeSplit")}
        aria-orientation="vertical"
        aria-valuemax=${Math.round(MAX_SPLIT_RATIO * 100)}
        aria-valuemin=${Math.round(MIN_SPLIT_RATIO * 100)}
        aria-valuenow=${Math.round(controller.splitRatio * 100)}
        class="html-split-seam"
        role="separator"
        tabindex="0"
        @keydown=${controller.onSeamKeydown}
        @pointerdown=${controller.onSeamPointerDown}
      ></div>
      ${renderPreviewStage(controller, false, text)}
      ${renderHtmlSettingsOverlay(doc, controller, onUpdateSettings, false, text, hideEmailFields)}
    </div>
  `;
};

const renderHtmlSettingsOverlay = (
  doc: HtmlDocument,
  controller: HtmlModeController,
  onUpdateSettings: (settings: Partial<HtmlEmailSettings>) => void,
  phone: boolean,
  text: Text,
  hideEmailFields?: readonly EmailField[]
) => {
  if (!controller.settingsOpen) {
    return nothing;
  }
  const titleId = "html-settings-title";
  if (phone) {
    return renderSheet({
      body: html`
        <div class="html-settings-body">
          ${renderSettingsFields(doc, onUpdateSettings, text, hideEmailFields)}
        </div>
      `,
      className: "html-settings-sheet",
      head: renderSheetHead(
        {
          done: () => controller.closeSettings(true),
          title: text("htmlMode.settingsTitle"),
          titleId,
        },
        text
      ),
      labelledBy: titleId,
      onClose: () => controller.closeSettings(true),
      sheetPlace: "htmlSettingsPopover",
      testId: "html-settings-sheet",
    });
  }
  return html`
    <div
      aria-labelledby=${titleId}
      class="html-settings-popover"
      data-place=${place("htmlSettingsPopover")}
      data-testid="html-settings-popover"
      role="dialog"
      @keydown=${(event: KeyboardEvent) => {
        if (event.key === "Escape" && !event.isComposing) {
          event.stopPropagation();
          controller.closeSettings(true);
        }
      }}
    >
      <div class="html-popover-head">
        <h2 class="html-popover-title" id=${titleId}>
          ${text("htmlMode.settingsTitle")}
        </h2>
        <button
          aria-label=${text("sheet.done")}
          class="icon-button html-popover-close"
          type="button"
          @click=${() => controller.closeSettings(true)}
        >
          ${ICONS.close}
        </button>
      </div>
      <div class="html-settings-body">
        ${renderSettingsFields(doc, onUpdateSettings, text, hideEmailFields)}
      </div>
    </div>
  `;
};

const renderToHtmlBody = (controller: HtmlModeController, text: Text) => html`
  <p class="html-dlg-copy">${text("htmlMode.toHtmlBody")}</p>
  <div class="html-quiet-note">
    ${ICONS.info}
    <span>${text("htmlMode.toHtmlSnapshotNote")}</span>
  </div>
  ${
    controller.switchError
      ? html`<p class="html-dlg-error" role="alert">
          ${ICONS.alert}<span>${controller.switchError}</span>
        </p>`
      : nothing
  }
`;

const renderToBlocksBody = (
  doc: HtmlDocument,
  controller: HtmlModeController,
  hasImportHtml: boolean,
  text: Text
) => {
  const hasSnapshot = doc.previousBlocks !== undefined;
  const onRadioKeydown = (event: KeyboardEvent) => {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowRight" &&
      event.key !== "ArrowUp" &&
      event.key !== "ArrowLeft"
    ) {
      return;
    }
    const group = event.currentTarget as HTMLElement;
    const enabled = [
      ...group.querySelectorAll<HTMLButtonElement>(
        '[role="radio"]:not(:disabled)'
      ),
    ];
    if (enabled.length < 2) {
      return;
    }
    event.preventDefault();
    const index = enabled.indexOf(event.target as HTMLButtonElement);
    const isRtl = getComputedStyle(group).direction === "rtl";
    const step =
      event.key === "ArrowDown" ||
      (event.key === "ArrowRight" && !isRtl) ||
      (event.key === "ArrowLeft" && isRtl)
        ? 1
        : -1;
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) {
      return;
    }
    const choice: HtmlToBlocksChoice =
      next.dataset.action === "choose-restore-blocks" ? "restore" : "convert";
    controller.setToBlocksChoice(choice);
    next.focus();
  };
  const restoreTabIndex =
    controller.toBlocksChoice === "restore" || !hasImportHtml ? "0" : "-1";
  const convertTabIndex =
    hasImportHtml && (controller.toBlocksChoice === "convert" || !hasSnapshot)
      ? "0"
      : "-1";
  return html`
    <div
      aria-label=${text("htmlMode.toBlocksTitle")}
      class="html-radio-list"
      role="radiogroup"
      @keydown=${onRadioKeydown}
    >
      ${
        hasSnapshot
          ? html`
              <button
                aria-checked=${controller.toBlocksChoice === "restore" ? "true" : "false"}
                class="html-radio-opt"
                data-action="choose-restore-blocks"
                role="radio"
                tabindex=${restoreTabIndex}
                type="button"
                @click=${() => controller.setToBlocksChoice("restore")}
              >
                <span aria-hidden="true" class="html-radio-dot"></span>
                <span class="html-radio-copy">
                  <span class="html-radio-head">
                    <span>${text("htmlMode.restoreTitle")}</span>
                    <span class="html-neutral-pill"
                      >${text("htmlMode.lossless")}</span
                    >
                  </span>
                  <span class="html-radio-desc"
                    >${text("htmlMode.restoreDesc")}</span
                  >
                </span>
              </button>
            `
          : nothing
      }
      <button
        aria-checked=${controller.toBlocksChoice === "convert" ? "true" : "false"}
        class="html-radio-opt"
        data-action="choose-convert-blocks"
        ?disabled=${!hasImportHtml}
        role="radio"
        tabindex=${convertTabIndex}
        type="button"
        @click=${() => controller.setToBlocksChoice("convert")}
      >
        <span aria-hidden="true" class="html-radio-dot"></span>
        <span class="html-radio-copy">
          <span class="html-radio-head">${text("htmlMode.convertTitle")}</span>
          <span class="html-radio-desc">
            ${text(
              hasImportHtml
                ? "htmlMode.convertDesc"
                : "htmlMode.convertUnavailable"
            )}
          </span>
        </span>
      </button>
    </div>
    ${
      controller.switchError
        ? html`<p class="html-dlg-error" role="alert">
            ${ICONS.alert}<span>${controller.switchError}</span>
          </p>`
        : nothing
    }
  `;
};

export const renderHtmlSwitchDialog = ({
  controller,
  doc,
  hasImportHtml,
  phone,
  text,
}: {
  controller: HtmlModeController;
  doc: EmailDocument | undefined;
  hasImportHtml: boolean;
  phone: boolean;
  text: Text;
}) => {
  const kind = controller.switchDialog;
  if (!kind || !doc) {
    return nothing;
  }
  const isToHtml = kind === "to-html";
  if (!isToHtml && doc.kind !== "html") {
    return nothing;
  }
  const titleId = "html-switch-dialog-title";
  const title = text(
    isToHtml ? "htmlMode.toHtmlTitle" : "htmlMode.toBlocksTitle"
  );
  const confirmLabel = isToHtml
    ? text("htmlMode.toHtmlConfirm")
    : text(
        controller.toBlocksChoice === "restore"
          ? "htmlMode.restoreConfirm"
          : "htmlMode.convertConfirm"
      );
  const canConfirm =
    !controller.switchBusy &&
    (isToHtml ||
      (doc.kind === "html" &&
        (controller.toBlocksChoice === "restore"
          ? doc.previousBlocks !== undefined
          : hasImportHtml)));
  const onConfirm = () => {
    if (isToHtml) {
      void controller.confirmSwitchToHtml();
    } else {
      void controller.confirmSwitchToBlocks();
    }
  };
  const body = isToHtml
    ? renderToHtmlBody(controller, text)
    : renderToBlocksBody(doc as HtmlDocument, controller, hasImportHtml, text);

  if (phone) {
    return renderSheet({
      body: html`
        <div class="html-sheet-stack">
          ${body}
          <button
            class="text-button ink html-phone-confirm"
            data-action="html-switch-confirm"
            ?disabled=${!canConfirm}
            type="button"
            @click=${onConfirm}
          >
            ${
              controller.switchBusy
                ? html`<span aria-hidden="true" class="spinner"></span>`
                : nothing
            }
            <span>${confirmLabel}</span>
          </button>
        </div>
      `,
      className: "html-switch-sheet",
      head: renderSheetHead(
        {
          done: () => controller.closeSwitchDialog(true),
          title,
          titleId,
        },
        text
      ),
      labelledBy: titleId,
      onClose: () => controller.closeSwitchDialog(true),
      sheetPlace: "htmlSwitchDialog",
      testId: "html-switch-dialog",
    });
  }

  return html`
    <dialog
      aria-labelledby=${titleId}
      class="ui html-modal"
      data-place=${place("htmlSwitchDialog")}
      data-testid="html-switch-dialog"
      @cancel=${(event: Event) => {
        event.preventDefault();
        controller.closeSwitchDialog(true);
      }}
      @pointerdown=${(event: PointerEvent) => {
        const dialog = event.currentTarget as HTMLDialogElement;
        dialog.toggleAttribute(
          "data-pressed-outside",
          isOutside(dialog, event)
        );
      }}
      @click=${(event: MouseEvent) => {
        const dialog = event.currentTarget as HTMLDialogElement;
        if (
          Object.hasOwn(dialog.dataset, "pressedOutside") &&
          isOutside(dialog, event)
        ) {
          controller.closeSwitchDialog(true);
        }
      }}
    >
      <div class="html-modal-head">
        <h2 class="html-modal-title" id=${titleId}>${title}</h2>
        <button
          aria-label=${text("htmlMode.cancel")}
          class="icon-button"
          type="button"
          @click=${() => controller.closeSwitchDialog(true)}
        >
          ${ICONS.close}
        </button>
      </div>
      <div class="html-modal-body">${body}</div>
      <div class="html-modal-foot">
        <button
          class="text-button"
          data-action="html-switch-cancel"
          type="button"
          @click=${() => controller.closeSwitchDialog(true)}
        >
          ${text("htmlMode.cancel")}
        </button>
        <button
          class="text-button ink html-confirm-btn"
          data-action="html-switch-confirm"
          ?disabled=${!canConfirm}
          type="button"
          @click=${onConfirm}
        >
          ${
            controller.switchBusy
              ? html`<span aria-hidden="true" class="spinner"></span>`
              : nothing
          }
          <span>${confirmLabel}</span>
        </button>
      </div>
    </dialog>
  `;
};

export const htmlModeStyles = css`
  .html-desk {
    background-color: var(--mq-color-workspace);
    flex: 1 1 auto;
    min-height: 0;
  }

  .html-studio-split {
    display: grid;
    grid-template-columns: minmax(
        300px,
        var(--_mq-html-split, 52%)
      ) 14px minmax(280px, 1fr);
    height: var(--_mq-panel-height);
    min-height: 520px;
    padding: 14px;
    position: relative;
  }

  .html-readonly-desk {
    display: flex;
    justify-content: center;
    min-height: var(--_mq-panel-height);
    padding: 16px;
  }

  .html-mode-code-card {
    background: var(--mq-color-surface);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }

  .html-mode-code-card:has(.mq-ce-input:focus-visible) {
    box-shadow:
      0 0 0 1px var(--mq-color-accent),
      0 0 0 3px var(--mq-color-accent-soft),
      var(--mq-shadow);
  }

  .html-card-head {
    align-items: center;
    background: var(--mq-color-surface);
    border-block-end: 1px solid var(--mq-color-border);
    display: flex;
    flex: none;
    gap: 8px;
    height: 40px;
    justify-content: space-between;
    padding-block: 0;
    padding-inline: 14px 10px;
  }

  .html-card-head-group {
    align-items: center;
    display: flex;
    gap: 8px;
    min-width: 0;
  }

  .html-card-actions {
    gap: 4px;
  }

  .html-card-icon {
    color: var(--mq-color-text-muted);
    display: inline-flex;
  }

  .html-card-icon .icon {
    height: 14px;
    width: 14px;
  }

  .html-card-title {
    font-size: var(--mq-font-size);
    font-weight: 600;
  }

  .html-loading-text {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  .html-kb-meter {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    font-variant-numeric: tabular-nums;
    gap: 7px;
    white-space: nowrap;
  }

  .html-kb-track {
    background: var(--mq-color-surface-hover);
    border-radius: 99px;
    display: inline-block;
    height: 3.5px;
    overflow: hidden;
    width: 38px;
  }

  .html-kb-track > span {
    background: var(--mq-color-success);
    border-radius: 99px;
    display: block;
    height: 100%;
    transform-origin: var(--_mq-origin-start, left) center;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 100%;
  }

  .html-kb-meter[data-tone="warn"] .html-kb-track > span {
    background: var(--mq-color-warning);
  }

  .html-kb-meter[data-tone="danger"] {
    color: var(--mq-color-danger);
  }

  .html-kb-meter[data-tone="danger"] .html-kb-track > span {
    background: var(--mq-color-danger);
  }

  .html-quiet-btn {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 5px;
    height: 26px;
    padding: 0 8px;
    transition:
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .html-quiet-btn:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .html-quiet-btn:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .html-quiet-btn[aria-pressed="true"] {
    background: var(--mq-color-accent-soft);
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--mq-color-accent) 30%, transparent);
    color: var(--mq-color-accent-strong);
  }

  .html-settings-btn {
    align-items: center;
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    gap: 4px;
    height: 26px;
    padding-block: 0;
    padding-inline: 10px 8px;
  }

  .html-settings-btn .icon {
    height: 13px;
    width: 13px;
  }

  .html-code-body {
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
    position: relative;
  }

  .html-cm-host {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }

  .html-cm-skeleton {
    background: var(--_mq-cm-bg);
    direction: ltr;
    display: grid;
    flex: 1 1 auto;
    font-family: var(--_mq-font-family-code);
    font-size: var(--_mq-font-size-code);
    grid-template-columns: 40px minmax(0, 1fr);
    line-height: 1.7;
    overflow: hidden;
  }

  .html-cm-skel-gutters {
    background: var(--_mq-cm-gutter);
    border-inline-end: 1px solid var(--mq-color-border);
    color: var(--_mq-cm-gutter-text);
    display: flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
    padding: 12px 10px 12px 8px;
    text-align: end;
  }

  .html-cm-skel-lines {
    display: flex;
    flex-direction: column;
    padding: 12px 14px;
  }

  .html-skel-bar {
    background: var(--mq-color-surface-hover);
    border-radius: 4px;
    display: inline-block;
    height: 9px;
    vertical-align: middle;
  }

  .html-fallback-wrap {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }

  .html-fallback-note {
    align-items: center;
    border-block-end: 1px solid var(--mq-color-border);
    color: var(--mq-color-danger);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    margin: 0;
    padding: 8px 12px;
  }

  .html-fallback-textarea {
    background: var(--_mq-cm-bg);
    border: 0;
    color: var(--mq-color-text);
    direction: ltr;
    flex: 1 1 auto;
    font-family: var(--_mq-font-family-code);
    font-size: var(--_mq-font-size-code);
    line-height: 1.7;
    padding: 12px 14px;
    resize: none;
  }

  .html-split-seam {
    align-items: center;
    cursor: col-resize;
    display: flex;
    justify-content: center;
    touch-action: none;
  }

  .html-split-seam::after {
    background: var(--mq-color-border-strong);
    border-radius: 99px;
    content: "";
    height: 36px;
    opacity: 0.3;
    transition: opacity 140ms ease;
    width: 3px;
  }

  @media (hover: hover) and (pointer: fine) {
    .html-split-seam:hover::after {
      opacity: 0.7;
    }
  }

  .html-split-seam:focus-visible::after {
    opacity: 0.7;
  }

  .html-split-seam:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .html-paper-stage {
    align-items: center;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    min-width: 0;
    overflow: auto;
    padding: 2px 4px 8px;
  }

  .html-paper-bar {
    align-items: center;
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    max-width: 600px;
    min-height: 40px;
    width: 100%;
  }

  .html-bar-segments {
    background: var(--_mq-workspace-track);
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
  }

  .html-bar-segments > .segment {
    flex: none;
    height: 26px;
    padding: 0 11px;
  }

  .html-bar-segments > .html-ico-seg {
    padding: 0 9px;
  }

  .html-bar-segments > .html-ico-seg .icon {
    height: 14px;
    width: 14px;
  }

  .html-sim-caption {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    flex: none;
    font-size: var(--_mq-font-size-tag);
    gap: 6px;
    margin: -4px 0 0;
    max-width: 600px;
    width: 100%;
  }

  .html-sim-caption .icon {
    height: 12px;
    width: 12px;
  }

  .html-paper-frame {
    background: var(--mq-color-surface);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    display: flex;
    flex: 1 1 auto;
    max-width: 600px;
    min-height: 440px;
    overflow: hidden;
    width: 100%;
  }

  .html-preview-iframe {
    background: #ffffff;
    border: 0;
    display: block;
    flex: 1 1 auto;
    height: 100%;
    width: 100%;
  }

  .html-preview-iframe[data-dark-sim] {
    background: #141416;
  }

  /* Anchored HTML settings popover (desktop) */
  .html-settings-popover {
    background: var(--_mq-surface-raised);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    gap: 12px;
    overflow-y: auto;
    padding: 14px;
    position: fixed;
    transform-origin: top var(--_mq-origin-end, right);
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    width: 284px;
    z-index: var(--_mq-layer-popover);
  }

  .html-settings-popover[data-above] {
    transform-origin: bottom var(--_mq-origin-end, right);
  }

  @starting-style {
    .html-settings-popover {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .html-popover-head {
    align-items: center;
    display: flex;
    justify-content: space-between;
  }

  .html-popover-title {
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0;
  }

  .html-popover-close {
    height: 24px;
    width: 24px;
  }

  .html-settings-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .html-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .html-field-row {
    display: grid;
    gap: 8px;
    grid-template-columns: 1fr 1fr;
  }

  .html-field-label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .html-field-input {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    height: 30px;
    min-width: 0;
    padding: 0 9px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .html-field-input:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .html-field-input:focus-visible {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .html-dir-segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
    width: 100%;
  }

  .html-dir-segments > .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    height: 26px;
    padding: 0;
  }

  /* Phone workspace */
  .html-phone-workspace {
    --_mq-cm-font-size: 16px;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    height: var(--_mq-panel-height);
    min-height: 420px;
  }

  .html-phone-workspace .html-fallback-textarea {
    font-size: 16px;
  }

  .html-phone-workspace .html-mode-code-card {
    border-radius: 0;
    box-shadow: none;
    flex: 1 1 auto;
  }

  .html-phone-preview-desk {
    display: flex;
    flex: 1 1 auto;
    padding: 12px;
  }

  .html-phone-foot {
    align-items: center;
    background: var(--mq-color-surface);
    border-block-start: 1px solid var(--mq-color-border);
    display: flex;
    flex: none;
    inset-block-end: 0;
    justify-content: space-between;
    min-height: 48px;
    padding-block: 7px calc(7px + env(safe-area-inset-bottom));
    padding-inline: 14px 12px;
    position: sticky;
    z-index: 2;
  }

  .html-phone-foot-actions {
    align-items: center;
    display: flex;
    gap: 6px;
  }

  .html-phone-foot-btn {
    height: 34px;
  }

  /* Phone inputs stay >= 16px to prevent iOS Safari zoom */
  .html-settings-sheet .html-field-input {
    font-size: 16px;
    height: 44px;
  }

  .html-settings-sheet .html-dir-segments > .segment {
    height: 36px;
  }

  /* Paper-native modal dialogs (desktop) */
  dialog.html-modal {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    height: fit-content;
    inset: 0;
    margin: auto;
    max-height: calc(100dvh - 48px);
    max-width: calc(100vw - 32px);
    overflow: hidden;
    padding: 0;
    position: fixed;
    transition:
      opacity var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      transform var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      overlay var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete,
      display var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete;
    width: 440px;
  }

  dialog.html-modal:focus {
    outline: none;
  }

  dialog.html-modal:not([open]) {
    display: none;
    opacity: 0;
    transform: scale(var(--_mq-pop-scale));
  }

  dialog.html-modal::backdrop {
    background: var(--mq-color-scrim);
    transition:
      opacity var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      overlay var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete,
      display var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete;
  }

  dialog.html-modal:not([open])::backdrop {
    opacity: 0;
  }

  @starting-style {
    dialog.html-modal[open] {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }

    dialog.html-modal[open]::backdrop {
      opacity: 0;
    }
  }

  .html-modal-head {
    align-items: center;
    display: flex;
    justify-content: space-between;
    padding: 16px 18px 10px;
  }

  .html-modal-head .icon-button {
    margin-inline-end: -6px;
  }

  .html-modal-title {
    font-size: var(--_mq-font-size-panel-title);
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .html-modal-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    padding: 4px 18px 18px;
  }

  .html-modal-foot {
    border-block-start: 1px solid var(--mq-color-border);
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    padding: 12px 18px;
  }

  .html-dlg-copy {
    color: var(--mq-color-text-muted);
    line-height: 1.55;
    margin: 0;
  }

  .html-quiet-note {
    align-items: flex-start;
    background: var(--mq-color-surface-muted);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    line-height: 1.5;
    padding: 10px 12px;
  }

  .html-quiet-note .icon {
    height: 14px;
    margin-block-start: 2px;
    width: 14px;
  }

  .html-dlg-error {
    align-items: flex-start;
    color: var(--mq-color-danger);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    margin: 0;
  }

  .html-dlg-error .icon {
    height: 14px;
    margin-block-start: 2px;
    width: 14px;
  }

  .html-radio-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .html-radio-opt {
    align-items: flex-start;
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: 9px;
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    gap: 11px;
    padding: 12px 13px;
    text-align: start;
    transition:
      background-color 140ms ease,
      border-color 140ms ease;
    width: 100%;
  }

  .html-radio-opt[aria-checked="true"] {
    background: var(--mq-color-surface-muted);
    border-color: var(--mq-color-text);
    box-shadow: inset 0 0 0 0.5px var(--mq-color-text);
  }

  .html-radio-opt:disabled {
    cursor: default;
    opacity: 0.45;
  }

  .html-radio-dot {
    align-items: center;
    border: 1.5px solid var(--mq-color-border-strong);
    border-radius: 50%;
    display: inline-flex;
    flex: none;
    height: 15px;
    justify-content: center;
    margin-block-start: 2px;
    width: 15px;
  }

  .html-radio-opt[aria-checked="true"] .html-radio-dot {
    border-color: var(--mq-color-text);
  }

  .html-radio-opt[aria-checked="true"] .html-radio-dot::after {
    background: var(--mq-color-text);
    border-radius: 50%;
    content: "";
    height: 7px;
    width: 7px;
  }

  @media (forced-colors: active) {
    .html-quiet-btn[aria-pressed="true"],
    .html-radio-opt[aria-checked="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    .html-radio-opt[aria-checked="true"] .html-radio-dot::after {
      background: Highlight;
      forced-color-adjust: none;
    }
  }

  .html-radio-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .html-radio-head {
    align-items: center;
    display: flex;
    font-weight: 600;
    gap: 7px;
  }

  .html-neutral-pill {
    background: var(--mq-color-surface-hover);
    border-radius: var(--_mq-radius-xs);
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
    padding: 1px 6px;
  }

  .html-radio-desc {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.45;
  }

  .html-confirm-btn {
    align-items: center;
    display: inline-flex;
    gap: 6px;
  }

  .html-sheet-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .html-phone-confirm {
    align-items: center;
    display: inline-flex;
    font-size: var(--mq-font-size);
    gap: 8px;
    height: 44px;
    justify-content: center;
    width: 100%;
  }
`;
