import type { EmailStyle } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";

import type { AiController, AiDrawerState } from "./ai-controller.js";
import { renderUnplacedDiffRows } from "./ai-diff-canvas.js";
import type { IndexedAiDiff } from "./ai-diff-plan.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";

/**
 * Floating Bottom Command Bar (Figma / Linear style) over `.canvas-area`:
 * - Zero sidebar, zero chat bubbles, zero left color stripes, zero colored dots
 * - Compact centered command pill that expands cleanly for brand style extraction
 * - Morphs smoothly into the single-CTA floating Review Pill when diffs are active
 * - Phone (`< 640px`): calm bottom sheet for prompting + floating review pill
 */

const EMPTY_STARTERS: readonly { labelId: StringId; promptId: StringId }[] = [
  { labelId: "ai.starterLaunch", promptId: "ai.starterLaunchPrompt" },
  { labelId: "ai.starterDigest", promptId: "ai.starterDigestPrompt" },
  { labelId: "ai.starterWelcome", promptId: "ai.starterWelcomePrompt" },
];

const EDIT_SUGGESTIONS: readonly { labelId: StringId; promptId: StringId }[] = [
  { labelId: "ai.suggestTighten", promptId: "ai.suggestTightenPrompt" },
  { labelId: "ai.suggestFriendly", promptId: "ai.suggestFriendlyPrompt" },
  { labelId: "ai.suggestCta", promptId: "ai.suggestCtaPrompt" },
];

export const aiDrawerStyles = css`
  /* Floating bottom-center anchor inside .canvas-area */
  .ai-bar-anchor {
    align-self: center;
    bottom: 20px;
    display: flex;
    flex-direction: column;
    margin-block-start: auto;
    max-width: calc(100% - 32px);
    padding-block-start: 16px;
    position: sticky;
    width: min(500px, calc(100% - 32px));
    z-index: var(--_mq-layer-selection-bar);
  }

  .ai-bar-anchor[data-review-only] {
    width: auto;
    min-width: min(340px, calc(100% - 32px));
  }

  .ai-bar-card {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transform-origin: bottom center;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    white-space: normal;
  }

  .ai-bar-card:has(.ai-cmd-input:focus-visible) {
    box-shadow:
      0 0 0 1px var(--mq-color-accent),
      0 0 0 3px var(--mq-color-accent-soft),
      var(--_mq-float-shadow);
  }

  @starting-style {
    .ai-bar-card {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .ai-bar-card[data-instant] {
    transition-duration: 0ms;
  }

  /* Command prompt row */
  .ai-cmd-form {
    align-items: center;
    display: flex;
    gap: 6px;
    padding-block: 8px;
    padding-inline: 14px 8px;
  }

  .ai-cmd-input {
    background: transparent;
    border: 0;
    color: var(--mq-color-text);
    field-sizing: content;
    flex: 1 1 auto;
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size);
    line-height: 1.45;
    max-height: 120px;
    min-height: 24px;
    min-width: 0;
    outline: none;
    padding: 4px 0;
    resize: none;
  }

  .ai-cmd-input::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  .ui .ai-cmd-input:focus-visible {
    outline: none;
  }

  .ai-cmd-scope {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: var(--_mq-font-size-tag);
    padding-inline-end: 4px;
    white-space: nowrap;
  }

  .ai-send-btn {
    align-items: center;
    background: var(--_mq-cta-bg);
    border: 0;
    border-radius: 8px;
    color: var(--_mq-cta-fg);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    height: 30px;
    justify-content: center;
    padding: 0;
    transition:
      opacity 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 30px;
  }

  .ai-send-btn .icon {
    height: 15px;
    width: 15px;
  }

  .ai-send-btn:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  .ai-send-btn:disabled {
    background: var(--mq-color-surface-muted);
    color: var(--mq-color-text-muted);
    cursor: default;
    opacity: 0.55;
  }

  .ai-close-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 8px;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    height: 30px;
    justify-content: center;
    padding: 0;
    transition:
      background-color 120ms ease,
      color 120ms ease;
    width: 30px;
  }

  .ai-close-btn .icon {
    height: 14px;
    width: 14px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-close-btn:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  /* Quiet flat quick-action strip below a single hairline */
  .ai-quick-strip {
    align-items: center;
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    justify-content: space-between;
    padding: 5px 8px;
  }

  .ai-quick-group {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }

  .ai-ghost-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 6px;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    gap: 5px;
    height: 28px;
    padding: 0 8px;
    transition:
      background-color 120ms ease,
      color 120ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .ai-ghost-btn .icon {
    height: 13px;
    width: 13px;
  }

  .ai-ghost-btn:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  .ai-ghost-btn:disabled {
    cursor: default;
    opacity: 0.45;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-ghost-btn:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  /* Single calm primary CTA (shared across Review Pill, Rewrite, Check Auto-Fix) */
  .ai-cta {
    align-items: center;
    background: var(--_mq-cta-bg);
    border: 0;
    border-radius: 8px;
    color: var(--_mq-cta-fg);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 600 var(--mq-font-size-small) / 1 var(--mq-font-family);
    gap: 5px;
    height: 30px;
    justify-content: center;
    padding: 0 12px;
    transition:
      background-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .ai-cta:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  .ai-cta:disabled {
    background: var(--mq-color-surface-muted);
    color: var(--mq-color-text-muted);
    cursor: default;
    opacity: 0.55;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-cta:hover:not(:disabled) {
      background: color-mix(in srgb, var(--_mq-cta-bg) 86%, var(--_mq-cta-fg));
    }
  }

  /* Loading / status row */
  .ai-status-row {
    align-items: center;
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 10px;
    justify-content: space-between;
    padding-block: 8px;
    padding-inline: 14px 10px;
  }

  .ai-status-left {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    gap: 8px;
    min-width: 0;
  }

  /* Quiet inline alert */
  .ai-alert {
    border-block-start: 1px solid var(--_mq-hairline);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 9px 12px;
  }

  .ai-dock-alert {
    background: var(--_mq-surface-card);
    border: 1px solid var(--mq-color-border);
    border-radius: 12px;
    box-shadow: var(--_mq-float-shadow);
    margin-block-end: 6px;
  }

  .ai-alert-row {
    align-items: flex-start;
    display: flex;
    gap: 7px;
  }

  .ai-alert-row .icon {
    color: var(--mq-color-danger);
    flex: none;
    height: 15px;
    margin-block-start: 1px;
    width: 15px;
  }

  .ai-alert-text {
    font-size: var(--mq-font-size-small);
    line-height: 1.45;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .ai-alert-actions {
    display: flex;
    gap: 4px;
    justify-content: flex-end;
  }

  /* Floating Review Pill (morphed state when Visual Canvas Diffs are active) */
  .ai-review-pill {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    justify-content: space-between;
    padding-block: 7px;
    padding-inline: 14px 8px;
  }

  .ai-review-meta {
    align-items: center;
    display: flex;
    flex: 1 1 auto;
    flex-wrap: nowrap;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    min-width: 0;
  }

  .ai-review-count {
    color: var(--mq-color-text);
    flex: none;
    font-weight: 600;
    white-space: nowrap;
  }

  .ai-review-summary {
    color: var(--mq-color-text-muted);
    max-width: 240px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-review-warn {
    color: var(--mq-color-danger);
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
  }

  .ai-review-actions {
    align-items: center;
    display: inline-flex;
    flex: none;
    gap: 4px;
  }

  /* Brand style extractor expanded inside the same floating bar */
  .ai-style-head {
    align-items: center;
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    gap: 6px;
    justify-content: space-between;
    padding-block: 7px;
    padding-inline: 10px 8px;
  }

  .ai-style-head-left {
    align-items: center;
    display: inline-flex;
    gap: 4px;
  }

  .ai-style-title {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    margin: 0;
  }

  .ai-style-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px 12px;
  }

  .ai-textarea,
  .ai-input {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size-small);
    line-height: 1.45;
    padding: 8px 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-textarea:hover:not(:disabled, :focus),
    .ai-input:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .ai-textarea {
    min-height: 68px;
    resize: none;
  }

  .ai-input {
    height: var(--_mq-ctrl-h-input);
    padding: 0 10px;
  }

  .app[data-phone] .ai-input,
  dialog.sheet.ai-sheet .ai-input {
    height: 44px;
  }

  .ai-textarea:focus,
  .ai-input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .ai-style-row {
    align-items: center;
    display: flex;
    gap: 8px;
  }

  .ai-style-preview {
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-block-start: 10px;
  }

  .ai-style-summary {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    line-height: 1.45;
    margin: 0;
  }

  .ai-swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .ai-swatch-item {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    gap: 5px;
  }

  .ai-swatch-dot {
    border-radius: 50%;
    box-shadow: var(--_mq-swatch-edge);
    flex: none;
    height: 11px;
    width: 11px;
  }

  .ai-style-meta {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    margin: 0;
  }

  .ai-style-actions {
    display: flex;
    gap: 4px;
    justify-content: flex-end;
  }

  /* Phone viewport: bottom sheet + floating review bar above phone dock */
  .app[data-phone] .ai-bar-anchor {
    bottom: calc(var(--_mq-phone-bar-height, 56px) + 12px);
    max-width: calc(100% - 16px);
    padding-block-start: 10px;
    width: calc(100% - 16px);
  }

  .app[data-phone] .ai-review-pill {
    flex-wrap: nowrap;
    gap: 8px;
    padding-block: 6px;
    padding-inline: 12px 6px;
  }

  .app[data-phone] .ai-review-summary {
    display: none;
  }

  .app[data-phone] .ai-review-actions .ai-ghost-btn,
  .app[data-phone] .ai-review-actions .ai-cta {
    height: 44px;
    min-width: 44px;
    padding: 0 12px;
  }

  @media (max-width: 340px) {
    .app[data-phone] .ai-review-actions .ai-ghost-btn,
    .app[data-phone] .ai-review-actions .ai-cta {
      padding: 0 10px;
    }
  }

  /* Phone Ask AI sheet */
  dialog.sheet.ai-sheet .ai-sheet-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-block-end: 8px;
  }

  dialog.sheet.ai-sheet .ai-sheet-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  dialog.sheet.ai-sheet .ai-sheet-item {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 8px;
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font: 500 var(--mq-font-size) / 1.3 var(--mq-font-family);
    height: 44px;
    justify-content: space-between;
    padding: 0 8px;
    text-align: start;
    transition: background-color 140ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    dialog.sheet.ai-sheet .ai-sheet-item:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  dialog.sheet.ai-sheet .ai-sheet-item:active:not(:disabled) {
    background: var(--mq-color-surface-hover);
  }

  dialog.sheet.ai-sheet .ai-sheet-composer {
    align-items: flex-end;
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    gap: 8px;
    padding: 10px var(--mq-space-4) var(--mq-space-3);
  }

  dialog.sheet.ai-sheet .ai-sheet-composer .ai-textarea {
    min-height: 44px;
    padding: 10px 12px;
  }

  dialog.sheet.ai-sheet .ai-send-btn {
    height: 44px;
    width: 44px;
  }

  dialog.sheet.ai-sheet .ai-cta,
  dialog.sheet.ai-sheet .ai-ghost-btn {
    height: 44px;
    min-width: 44px;
  }

  .ai-back-btn {
    align-self: flex-start;
  }

  .ai-style-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
`;

export interface AiFloatingBarOptions {
  readonly controller: AiController;
  readonly hideEmailStyle?: boolean | undefined;
  readonly indexedDiff: IndexedAiDiff | undefined;
  readonly isEmpty: boolean;
  readonly phone: boolean;
  readonly scopeLabel: string;
  readonly text: Text;
}

const styleSwatchesOf = (
  style: EmailStyle,
  settings: Record<string, unknown> | undefined,
  text: Text
): { color: string; label: string }[] => {
  const swatches: { color: string; label: string }[] = [];
  if (typeof settings?.backgroundColor === "string") {
    swatches.push({
      color: settings.backgroundColor,
      label: text("ai.swatchPage"),
    });
  }
  if (style.emailBackgroundColor) {
    swatches.push({
      color: style.emailBackgroundColor,
      label: text("ai.swatchEmail"),
    });
  }
  if (style.textColor) {
    swatches.push({ color: style.textColor, label: text("ai.swatchText") });
  }
  if (style.linkColor) {
    swatches.push({ color: style.linkColor, label: text("ai.swatchLink") });
  }
  if (style.buttonBackgroundColor) {
    swatches.push({
      color: style.buttonBackgroundColor,
      label: text("ai.swatchButton"),
    });
  }
  return swatches;
};

const renderErrorAlert = (drawer: AiDrawerState, text: Text) => {
  if (!drawer.error) {
    return nothing;
  }
  const { error } = drawer;
  return keyed(
    error.id,
    html`
      <div
        class="ai-alert"
        data-error-id=${error.id}
        data-testid="ai-error"
        role="alert"
      >
        <div class="ai-alert-row">
          ${ICONS.alert}
          <p class="ai-alert-text">${error.message}</p>
        </div>
        <div class="ai-alert-actions">
          <button
            class="ai-ghost-btn"
            data-action="ai-retry"
            type="button"
            @click=${() => error.retry()}
          >
            ${text("ai.tryAgain")}
          </button>
        </div>
      </div>
    `
  );
};

const renderLoadingRow = (
  drawer: AiDrawerState,
  controller: AiController,
  text: Text
) => {
  if (drawer.status !== "loading") {
    return nothing;
  }
  let label = text("ai.thinkingEdits");
  if (drawer.loadingKind === "generate") {
    label = text("ai.thinkingGenerate");
  } else if (drawer.loadingKind === "extractStyle") {
    label = text("ai.thinkingStyle");
  }
  return html`
    <div class="ai-status-row" data-testid="ai-loading" role="status">
      <span class="ai-status-left">
        <span aria-hidden="true" class="spinner"></span>
        <span>${label}</span>
      </span>
      <button
        class="ai-ghost-btn"
        data-action="ai-stop"
        type="button"
        @click=${() => controller.stopDrawerRequest()}
      >
        ${text("ai.stop")}
      </button>
    </div>
  `;
};

const renderExtractedStylePreview = (
  drawer: AiDrawerState,
  controller: AiController,
  text: Text
) => {
  const result = drawer.extractResult;
  if (!result) {
    return nothing;
  }
  const settingsRecord = result.settingsCommand?.settings as
    | Record<string, unknown>
    | undefined;
  const swatches = styleSwatchesOf(result.style, settingsRecord, text);
  const bodyFont =
    typeof settingsRecord?.fontFamily === "string"
      ? settingsRecord.fontFamily
      : undefined;
  const metaParts = [
    result.style.headingFontFamily
      ? text("ai.styleHeadingFont", { font: result.style.headingFontFamily })
      : undefined,
    bodyFont ? text("ai.styleBodyFont", { font: bodyFont }) : undefined,
    result.style.buttonBorderRadius === undefined
      ? undefined
      : text("ai.styleButtonRadius", {
          radius: result.style.buttonBorderRadius,
        }),
  ].filter(Boolean);

  return html`
    <div class="ai-style-preview" data-testid="ai-style-preview">
      <p class="ai-style-summary">${result.summary}</p>
      ${
        swatches.length > 0
          ? html`
              <div class="ai-swatches">
                ${swatches.map(
                  ({ color, label }) => html`
                    <span class="ai-swatch-item">
                      <span
                        aria-hidden="true"
                        class="ai-swatch-dot"
                        style=${styleProperties({ "background-color": color })}
                      ></span>
                      <span>${label}</span>
                    </span>
                  `
                )}
              </div>
            `
          : nothing
      }
      ${
        metaParts.length > 0
          ? html`<p class="ai-style-meta">${metaParts.join(" · ")}</p>`
          : nothing
      }
      <div class="ai-style-actions">
        <button
          class="ai-ghost-btn"
          type="button"
          @click=${() => controller.dismissExtractedStyle()}
        >
          ${text("ai.dismiss")}
        </button>
        <button
          class="ai-cta"
          data-action="ai-apply-style"
          type="button"
          @click=${() => controller.applyExtractedStyle()}
        >
          ${text("ai.applyStyle")}
        </button>
      </div>
    </div>
  `;
};

const renderExtractStyleForm = (
  controller: AiController,
  text: Text,
  phone: boolean
) => {
  const { drawer } = controller;
  const busy = drawer.status === "loading";
  const canExtract = !busy && drawer.extractSource.trim().length > 0;
  return html`
    ${
      phone
        ? html`
            <button
              class="ai-ghost-btn ai-back-btn"
              type="button"
              @click=${() => controller.setDrawerMode("chat")}
            >
              ${ICONS.chevronLeft}<span>${text("ai.tabAssistant")}</span>
            </button>
          `
        : html`
            <div class="ai-style-head">
              <div class="ai-style-head-left">
                <button
                  aria-label=${text("ai.tabAssistant")}
                  class="ai-close-btn"
                  type="button"
                  @click=${() => controller.setDrawerMode("chat")}
                >
                  ${ICONS.chevronLeft}
                </button>
                <p class="ai-style-title">${text("ai.tabExtractStyle")}</p>
              </div>
              <button
                aria-label=${text("ai.close")}
                class="ai-close-btn"
                data-action="close-ai"
                type="button"
                @click=${({ detail }: MouseEvent) =>
                  controller.closeDrawer(true, detail === 0)}
              >
                ${ICONS.close}
              </button>
            </div>
          `
    }
    <div class="ai-style-body">
      <form
        class="ai-style-form"
        @submit=${(event: SubmitEvent) => {
          event.preventDefault();
          void controller.runExtractEmailStyle();
        }}
      >
        <label class="visually-hidden" for="ai-style-source">
          ${text("ai.extractSourceLabel")}
        </label>
        <textarea
          class="ai-textarea"
          data-action="ai-prompt"
          data-testid="ai-style-source"
          ?readonly=${busy}
          aria-busy=${busy ? "true" : nothing}
          id="ai-style-source"
          placeholder=${text("ai.extractSourcePlaceholder")}
          rows="3"
          .value=${live(drawer.extractSource)}
          @input=${({ currentTarget }: Event) =>
            controller.setExtractSource(
              (currentTarget as HTMLTextAreaElement).value
            )}
        ></textarea>
        <div class="ai-style-row">
          <label class="visually-hidden" for="ai-style-url">
            ${text("ai.extractUrlLabel")}
          </label>
          <input
            class="ai-input"
            data-testid="ai-style-url"
            ?readonly=${busy}
            id="ai-style-url"
            placeholder=${text("ai.extractUrlPlaceholder")}
            type="url"
            .value=${live(drawer.extractUrl)}
            @input=${({ currentTarget }: Event) =>
              controller.setExtractUrl(
                (currentTarget as HTMLInputElement).value
              )}
          />
          <button
            class="ai-cta"
            data-testid="ai-extract-submit"
            ?disabled=${!canExtract}
            type="submit"
          >
            ${text("ai.extractAction")}
          </button>
        </div>
      </form>
      ${renderLoadingRow(drawer, controller, text)}
      ${renderErrorAlert(drawer, text)}
      ${renderExtractedStylePreview(drawer, controller, text)}
    </div>
  `;
};

const renderPromptCard = ({
  controller,
  hideEmailStyle = false,
  isEmpty,
  scopeLabel,
  text,
}: AiFloatingBarOptions) => {
  const { drawer } = controller;
  if (drawer.mode === "extractStyle" && !hideEmailStyle) {
    return renderExtractStyleForm(controller, text, false);
  }
  const busy = drawer.status === "loading";
  const canSend = !busy && drawer.prompt.trim().length > 0;
  const suggestions = isEmpty ? EMPTY_STARTERS : EDIT_SUGGESTIONS;
  const showScope = scopeLabel !== text("ai.scopeWholeEmail");

  return html`
    <form
      class="ai-cmd-form"
      @submit=${(event: SubmitEvent) => {
        event.preventDefault();
        controller.submitPrompt();
      }}
    >
      <label class="visually-hidden" for="ai-prompt-input">
        ${text("ai.promptLabel")}
      </label>
      <textarea
        class="ai-cmd-input"
        data-action="ai-prompt"
        data-testid="ai-prompt"
        ?readonly=${busy}
        aria-busy=${busy ? "true" : nothing}
        id="ai-prompt-input"
        placeholder=${text(
          isEmpty ? "ai.promptPlaceholderEmpty" : "ai.promptPlaceholderEdit"
        )}
        rows="1"
        .value=${live(drawer.prompt)}
        @input=${({ currentTarget }: Event) =>
          controller.setPrompt((currentTarget as HTMLTextAreaElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            controller.submitPrompt();
          }
        }}
      ></textarea>
      ${
        showScope
          ? html`<span class="ai-cmd-scope">${scopeLabel}</span>`
          : nothing
      }
      <button
        aria-label=${text(isEmpty ? "ai.generate" : "ai.send")}
        class="ai-send-btn"
        data-action="ai-send"
        data-testid="ai-send"
        ?disabled=${!canSend}
        type="submit"
      >
        ${ICONS.up}
      </button>
      <button
        aria-label=${text("ai.close")}
        class="ai-close-btn"
        data-action="close-ai"
        type="button"
        @click=${({ detail }: MouseEvent) =>
          controller.closeDrawer(true, detail === 0)}
      >
        ${ICONS.close}
      </button>
    </form>
    ${renderLoadingRow(drawer, controller, text)}
    ${renderErrorAlert(drawer, text)}
    ${
      busy
        ? nothing
        : html`
            <div class="ai-quick-strip">
              <div class="ai-quick-group">
                ${suggestions.map(
                  ({ labelId, promptId }) => html`
                    <button
                      class="ai-ghost-btn"
                      data-testid="ai-starter-chip"
                      type="button"
                      @click=${() => controller.submitPrompt(text(promptId))}
                    >
                      ${text(labelId)}
                    </button>
                  `
                )}
              </div>
              ${
                hideEmailStyle
                  ? nothing
                  : html`<button
                      class="ai-ghost-btn"
                      data-testid="ai-mode-style"
                      type="button"
                      @click=${() => controller.setDrawerMode("extractStyle")}
                    >
                      ${text("ai.tabExtractStyle")}
                    </button>`
              }
            </div>
          `
    }
  `;
};

const renderReviewPill = ({
  controller,
  indexedDiff,
  text,
}: AiFloatingBarOptions) => {
  const { diff } = controller;
  if (!(diff && indexedDiff)) {
    return nothing;
  }
  const count = diff.entries.length;
  const countLabel =
    count === 1
      ? text("ai.changesCountOne")
      : text("ai.changesCountMany", { count });
  const lastAssistant = controller.drawer.messages
    .toReversed()
    .find((message) => message.role === "assistant");

  return html`
    ${renderUnplacedDiffRows({
      controller,
      diff,
      emailEntries: indexedDiff.emailEntries,
      text,
      unplacedEntries: indexedDiff.unplacedEntries,
    })}
    <div
      aria-label=${text("ai.reviewRegion")}
      class="ai-bar-card"
      data-place=${place("aiDiffBar")}
      data-testid="ai-diff-ribbon"
      role="region"
    >
      <div class="ai-review-pill">
        <div class="ai-review-meta">
          <span class="ai-review-count">${countLabel}</span>
          ${
            lastAssistant
              ? html`<span class="ai-review-summary" title=${lastAssistant.text}
                  >· ${lastAssistant.text}</span
                >`
              : nothing
          }
          ${
            diff.droppedMergeTags.length > 0
              ? html`<span class="ai-review-warn"
                  >${text("ai.droppedMergeTags", {
                    tags: diff.droppedMergeTags
                      .map((tag) => `{{${tag}}}`)
                      .join(", "),
                  })}</span
                >`
              : nothing
          }
        </div>
        <div class="ai-review-actions">
          <button
            class="ai-ghost-btn"
            data-action="ai-reject-all"
            data-testid="ai-reject-all"
            type="button"
            @click=${({ detail }: MouseEvent) =>
              controller.rejectAllDiffs(true, detail === 0)}
          >
            ${text("ai.rejectAll")}
          </button>
          <button
            class="ai-cta"
            data-action="ai-accept-all"
            data-testid="ai-accept-all"
            type="button"
            @click=${({ detail }: MouseEvent) =>
              controller.acceptAllDiffs(detail === 0)}
          >
            ${text("ai.acceptAll")}
          </button>
        </div>
      </div>
    </div>
  `;
};

/**
 * Renders the Floating Bottom Command Bar (or morphed Review Pill) directly
 * inside `.canvas-area`. Zero sidebar, zero Inspector displacement.
 */
export const renderAiFloatingBar = (options: AiFloatingBarOptions) => {
  const { controller, indexedDiff, phone, text } = options;
  const hasDiff = Boolean(controller.diff && indexedDiff);

  // On phone, prompting lives in the modal bottom sheet; only the Review Pill floats over the canvas.
  if (phone) {
    if (!hasDiff) {
      return nothing;
    }
    return html`
      <div class="ui ai-bar-anchor" data-review-only>
        ${renderReviewPill(options)}
      </div>
    `;
  }

  if (hasDiff) {
    return html`
      <div class="ui ai-bar-anchor" data-review-only>
        ${renderReviewPill(options)}
      </div>
    `;
  }

  if (!controller.drawer.open) {
    return nothing;
  }

  return html`
    <div class="ui ai-bar-anchor">
      <section
        aria-label=${text("ai.askAi")}
        class="ai-bar-card"
        ?data-instant=${Boolean(controller.drawer.fromKeyboard)}
        data-place=${place("aiDrawer")}
        data-testid="ai-drawer"
      >
        ${renderPromptCard(options)}
      </section>
    </div>
  `;
};

/** Renders the phone bottom sheet (`<dialog class="sheet">`) for Ask AI. */
export const renderAiPhoneSheet = ({
  controller,
  hideEmailStyle = false,
  isEmpty,
  scopeLabel,
  text,
}: {
  readonly controller: AiController;
  readonly hideEmailStyle?: boolean | undefined;
  readonly isEmpty: boolean;
  readonly scopeLabel: string;
  readonly text: Text;
}) => {
  const { drawer } = controller;
  if (!drawer.open) {
    return nothing;
  }
  const busy = drawer.status === "loading";
  const canSend = !busy && drawer.prompt.trim().length > 0;
  const suggestions = isEmpty ? EMPTY_STARTERS : EDIT_SUGGESTIONS;
  const titleId = "ai-sheet-title";
  const inExtractStyle = drawer.mode === "extractStyle" && !hideEmailStyle;

  return renderSheet({
    body: inExtractStyle
      ? renderExtractStyleForm(controller, text, true)
      : html`
          <div class="ai-sheet-body">
            <div class="ai-sheet-list">
              ${suggestions.map(
                ({ labelId, promptId }) => html`
                  <button
                    class="ai-sheet-item"
                    data-testid="ai-starter-chip"
                    ?disabled=${busy}
                    type="button"
                    @click=${() => controller.submitPrompt(text(promptId))}
                  >
                    <span>${text(labelId)}</span>
                  </button>
                `
              )}
              ${
                hideEmailStyle
                  ? nothing
                  : html`<button
                      class="ai-sheet-item"
                      data-testid="ai-mode-style"
                      ?disabled=${busy}
                      type="button"
                      @click=${() => controller.setDrawerMode("extractStyle")}
                    >
                      <span>${text("ai.tabExtractStyle")}</span>
                      ${ICONS.chevronRight}
                    </button>`
              }
            </div>
            ${renderLoadingRow(drawer, controller, text)}
            ${renderErrorAlert(drawer, text)}
          </div>
        `,
    className: "ai-sheet",
    footer: inExtractStyle
      ? undefined
      : html`
          <form
            class="ai-sheet-composer"
            @submit=${(event: SubmitEvent) => {
              event.preventDefault();
              controller.submitPrompt();
            }}
          >
            <label class="visually-hidden" for="ai-prompt-input">
              ${text("ai.promptLabel")}
            </label>
            <textarea
              class="ai-textarea"
              data-action="ai-prompt"
              data-testid="ai-prompt"
              ?readonly=${busy}
              aria-busy=${busy ? "true" : nothing}
              id="ai-prompt-input"
              placeholder=${text(
                isEmpty
                  ? "ai.promptPlaceholderEmpty"
                  : "ai.promptPlaceholderEdit"
              )}
              rows="2"
              .value=${live(drawer.prompt)}
              @input=${({ currentTarget }: Event) =>
                controller.setPrompt(
                  (currentTarget as HTMLTextAreaElement).value
                )}
            ></textarea>
            <button
              aria-label=${text(isEmpty ? "ai.generate" : "ai.send")}
              class="ai-send-btn"
              data-action="ai-send"
              data-testid="ai-send"
              ?disabled=${!canSend}
              type="submit"
            >
              ${ICONS.up}
            </button>
          </form>
        `,
    head: renderSheetHead(
      {
        done: () => controller.closeDrawer(true),
        subtitle:
          scopeLabel === text("ai.scopeWholeEmail") ? undefined : scopeLabel,
        title: text("ai.askAi"),
        titleId,
      },
      text
    ),
    labelledBy: titleId,
    onClose: () => controller.closeDrawer(true),
    sheetPlace: "aiDrawer",
    testId: "ai-drawer",
  });
};
