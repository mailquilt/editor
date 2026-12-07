import type { EmailStyle } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";

import type { AiController, AiDrawerState } from "./ai-controller.js";
import { splitMergeTagRuns } from "./ai-diff-plan.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

/**
 * Direction A — Quiet Studio Extensions AI Composer Drawer:
 * - Desktop (`>= 640px`): 300px right card swapping seamlessly with the
 *   Right Inspector (zero horizontal canvas shift!) or floating in narrow/Simple layouts.
 * - Phone (`< 640px`): modal bottom `<dialog class="sheet">` via `renderSheet`.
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
  .ai-dock {
    flex: 0 0 var(--_mq-panel-width);
    min-width: 0;
    padding: var(--_mq-float-gap) var(--_mq-float-gap) var(--_mq-float-gap) 0;
  }

  .ai-float {
    inset-block: 0;
    inset-inline-end: 0;
    padding: var(--_mq-float-gap) var(--_mq-float-gap) var(--_mq-float-gap) 0;
    pointer-events: none;
    position: absolute;
    z-index: var(--_mq-layer-selection-bar);
  }

  .ai-panel {
    background: var(--_mq-surface-card);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
    overflow: hidden;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
    white-space: normal;
  }

  .ai-panel.floating {
    height: auto;
    max-height: calc(
      min(
          var(--_mq-panel-height),
          var(--_mq-editor-height, 100dvh) - var(--_mq-top-bar-height)
        ) -
        2 * var(--_mq-float-gap)
    );
    min-height: 400px;
    pointer-events: auto;
    transform-origin: top right;
    width: calc(var(--_mq-panel-width) - var(--_mq-float-gap));
  }

  :host([chrome="docked"]) .ai-dock {
    background: var(--_mq-surface-card);
    border-inline-start: 1px solid var(--mq-color-border);
    flex: 0 0 calc(var(--_mq-panel-width) - var(--_mq-float-gap));
    padding: 0;
  }

  :host([chrome="docked"]) .ai-panel.docked {
    border-radius: 0;
    box-shadow: none;
    height: var(--_mq-panel-height);
    max-height: var(--_mq-panel-height);
    top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
  }

  @media (prefers-reduced-motion: no-preference) {
    .ai-panel.floating {
      animation: ai-drawer-in 180ms var(--_mq-ease-out);
    }
  }

  @keyframes ai-drawer-in {
    from {
      opacity: 0;
      transform: translateX(10px) scale(0.98);
    }
  }

  .ai-head {
    align-items: center;
    background: var(--_mq-surface-card-head);
    border-block-end: 1px solid var(--_mq-hairline);
    display: flex;
    flex: none;
    gap: var(--mq-space-2);
    justify-content: space-between;
    min-height: 44px;
    padding: 8px 10px 8px 14px;
  }

  .ai-head-title {
    align-items: center;
    display: flex;
    gap: 6px;
    min-width: 0;
  }

  .ai-head-title .icon {
    color: var(--mq-color-accent-strong);
    height: 15px;
    width: 15px;
  }

  .ai-head-title h2 {
    font: 600 var(--_mq-font-size-bar-title) / 1.2 var(--mq-font-family);
    margin: 0;
    white-space: nowrap;
  }

  .ai-scope-chip {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: 999px;
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
    max-width: 112px;
    overflow: hidden;
    padding: 1px 7px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-mode-bar {
    border-block-end: 1px solid var(--_mq-hairline);
    flex: none;
    padding: 8px 12px;
  }

  .ai-mode-bar .segment {
    font-size: var(--mq-font-size-small);
    height: 26px;
    padding: 0 8px;
  }

  .ai-body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    padding: 12px;
  }

  .ai-welcome {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ai-welcome-lead {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.5;
    margin: 0;
  }

  .ai-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ai-chip {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: 999px;
    color: var(--mq-color-text);
    cursor: pointer;
    font: 500 var(--mq-font-size-small) / 1.3 var(--mq-font-family);
    min-height: 28px;
    padding: 4px 10px;
    text-align: start;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .ai-chip:active:not(:disabled) {
    transform: scale(0.97);
  }

  .ai-chip:disabled {
    cursor: default;
    opacity: 0.5;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-chip:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
      border-color: var(--mq-color-border-strong);
    }
  }

  .ai-messages {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ai-msg {
    border-radius: var(--mq-radius);
    font-size: var(--mq-font-size-small);
    line-height: 1.5;
    overflow-wrap: anywhere;
    padding: 8px 10px;
  }

  .ai-msg.user {
    align-self: flex-end;
    background: var(--mq-color-accent-soft);
    border: 1px solid
      color-mix(in srgb, var(--mq-color-accent) 26%, transparent);
    color: var(--mq-color-text);
    max-width: 92%;
  }

  .ai-msg.assistant {
    align-self: flex-start;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    color: var(--mq-color-text);
    width: 100%;
  }

  .ai-msg-tags {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    flex-wrap: wrap;
    font-size: var(--_mq-font-size-tag);
    gap: 4px;
    margin-block-start: 6px;
  }

  .ai-inline-tag {
    background: var(--mq-color-accent-soft);
    border: 1px solid
      color-mix(in srgb, var(--mq-color-accent) 35%, transparent);
    border-radius: 4px;
    color: var(--mq-color-accent-strong);
    display: inline-block;
    font-size: var(--_mq-font-size-tag);
    font-weight: 600;
    line-height: 1.35;
    padding: 0 4px;
  }

  .ai-status-card {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    justify-content: space-between;
    padding: 8px 10px;
  }

  .ai-status-left {
    align-items: center;
    color: var(--mq-color-text);
    display: inline-flex;
    gap: 8px;
    min-width: 0;
  }

  .ai-pending-summary {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-inline-start: 3px solid var(--mq-color-accent);
    border-radius: var(--mq-radius-small);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 10px;
  }

  .ai-pending-summary-text {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 7px;
    margin: 0;
    width: 100%;
  }

  .ai-pending-summary-dot {
    background: var(--mq-color-accent);
    border-radius: 50%;
    flex: none;
    height: 6px;
    width: 6px;
  }

  .ai-pending-summary-actions {
    display: flex;
    gap: 6px;
    width: 100%;
  }

  .ai-alert {
    background: color-mix(
      in srgb,
      var(--mq-color-danger) 9%,
      var(--mq-color-surface)
    );
    border: 1px solid
      color-mix(in srgb, var(--mq-color-danger) 35%, var(--mq-color-border));
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 9px 10px;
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
    margin-block-start: 2px;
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
    gap: 6px;
  }

  .ai-composer {
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px 12px;
  }

  .ai-field-label {
    color: var(--mq-color-text-muted);
    display: block;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    margin-block-end: 4px;
  }

  .ai-textarea,
  .ai-input {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size);
    line-height: 1.45;
    padding: 8px 10px;
    width: 100%;
  }

  .ai-textarea {
    min-height: 68px;
    resize: none;
  }

  .ai-input {
    height: 34px;
    padding: 0 10px;
  }

  .ai-textarea:focus-visible,
  .ai-input:focus-visible {
    border-color: var(--mq-color-accent);
    box-shadow: 0 0 0 3px var(--mq-color-accent-soft);
    outline: none;
  }

  .ai-textarea:disabled,
  .ai-input:disabled {
    opacity: 0.6;
  }

  .ai-composer-foot {
    align-items: center;
    display: flex;
    gap: 8px;
    justify-content: space-between;
  }

  .ai-composer-hint {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-cta {
    align-items: center;
    background: var(--_mq-cta-bg);
    border: 1px solid var(--_mq-cta-bg);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow-small);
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
      transform 140ms var(--_mq-ease-out);
    white-space: nowrap;
  }

  .ai-cta:active:not(:disabled) {
    transform: scale(0.97);
  }

  .ai-cta:disabled {
    background: var(--mq-color-surface-muted);
    border-color: var(--mq-color-border);
    box-shadow: none;
    color: var(--mq-color-text-muted);
    cursor: default;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-cta:hover:not(:disabled) {
      background: color-mix(in srgb, var(--_mq-cta-bg) 86%, var(--_mq-cta-fg));
    }
  }

  .ai-btn-sm {
    height: 28px;
    padding: 0 9px;
    font-size: var(--mq-font-size-small);
  }

  /* Extract Email style swatches card */
  .ai-style-card {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px;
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
    gap: 6px;
  }

  .ai-swatch-pill {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: 999px;
    color: var(--mq-color-text);
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    gap: 5px;
    padding: 2px 8px 2px 5px;
  }

  .ai-swatch-dot {
    border-radius: 50%;
    box-shadow: var(--_mq-swatch-edge);
    flex: none;
    height: 12px;
    width: 12px;
  }

  .ai-style-meta {
    color: var(--mq-color-text-muted);
    display: flex;
    flex-direction: column;
    font-size: var(--_mq-font-size-tag);
    gap: 2px;
  }

  .ai-style-actions {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  /* Phone sheet adjustments: >= 44px touch targets & clean vertical spacing */
  dialog.sheet.ai-sheet .ai-mode-bar {
    border-block-end: 0;
    padding: 0 0 10px;
  }

  dialog.sheet.ai-sheet .ai-body {
    padding: 0 0 12px;
  }

  dialog.sheet.ai-sheet .ai-composer {
    border-block-start: 1px solid var(--_mq-hairline);
    padding: 10px var(--mq-space-4) var(--mq-space-3);
  }

  dialog.sheet.ai-sheet .ai-chip {
    min-height: 36px;
    padding: 6px 12px;
  }

  dialog.sheet.ai-sheet .ai-cta,
  dialog.sheet.ai-sheet .text-button:not(.sheet-done) {
    height: 44px;
    min-width: 44px;
  }

  dialog.sheet.ai-sheet .ai-composer-foot {
    justify-content: flex-end;
  }
`;

export interface AiDrawerRenderOptions {
  readonly controller: AiController;
  readonly docked: boolean;
  readonly isEmpty: boolean;
  readonly phone: boolean;
  readonly scopeLabel: string;
  readonly text: Text;
}

const renderMessageText = (value: string) =>
  splitMergeTagRuns(value).map((part) =>
    part.isMergeTag
      ? html`<span class="ai-inline-tag">${part.text}</span>`
      : part.text
  );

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
  return html`
    <div class="ai-style-card" data-testid="ai-style-preview">
      <p class="ai-style-summary">${result.summary}</p>
      ${
        swatches.length > 0
          ? html`
              <div class="ai-swatches">
                ${swatches.map(
                  ({ color, label }) => html`
                    <span class="ai-swatch-pill">
                      <span
                        aria-hidden="true"
                        class="ai-swatch-dot"
                        style=${`background-color:${color}`}
                      ></span>
                      <span>${label}</span>
                    </span>
                  `
                )}
              </div>
            `
          : nothing
      }
      <div class="ai-style-meta">
        ${
          result.style.headingFontFamily
            ? html`<span
                >${text("ai.styleHeadingFont", {
                  font: result.style.headingFontFamily,
                })}</span
              >`
            : nothing
        }
        ${
          bodyFont
            ? html`<span>${text("ai.styleBodyFont", { font: bodyFont })}</span>`
            : nothing
        }
        ${
          result.style.buttonBorderRadius === undefined
            ? nothing
            : html`<span
                >${text("ai.styleButtonRadius", {
                  radius: result.style.buttonBorderRadius,
                })}</span
              >`
        }
      </div>
      <div class="ai-style-actions">
        <button
          class="text-button ai-btn-sm"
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
            class="text-button ai-btn-sm"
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

const renderLoadingStatus = (
  drawer: AiDrawerState,
  controller: AiController,
  text: Text
) => {
  if (drawer.status !== "loading") {
    return nothing;
  }
  let statusLabel = text("ai.thinkingEdits");
  if (drawer.loadingKind === "generate") {
    statusLabel = text("ai.thinkingGenerate");
  } else if (drawer.loadingKind === "extractStyle") {
    statusLabel = text("ai.thinkingStyle");
  }
  return html`
    <div class="ai-status-card" data-testid="ai-loading" role="status">
      <span class="ai-status-left">
        <span aria-hidden="true" class="spinner"></span>
        <span>${statusLabel}</span>
      </span>
      <button
        class="text-button ai-btn-sm"
        data-action="ai-stop"
        type="button"
        @click=${() => controller.stopDrawerRequest()}
      >
        ${text("ai.stop")}
      </button>
    </div>
  `;
};

const renderPendingSummary = (
  controller: AiController,
  text: Text,
  phone: boolean
) => {
  const count = controller.diff?.entries.length ?? 0;
  if (count === 0) {
    return nothing;
  }
  return html`
    <div class="ai-pending-summary" data-testid="ai-drawer-pending">
      <p class="ai-pending-summary-text">
        <span aria-hidden="true" class="ai-pending-summary-dot"></span>
        <span>
          ${
            count === 1
              ? text("ai.pendingOne")
              : text("ai.pendingMany", { count })
          }
        </span>
      </p>
      ${
        phone
          ? html`
              <div class="ai-pending-summary-actions">
                <button
                  class="text-button ai-btn-sm"
                  type="button"
                  @click=${() => controller.rejectAllDiffs(false)}
                >
                  ${text("ai.rejectAll")}
                </button>
                <button
                  class="ai-cta"
                  type="button"
                  @click=${() => controller.acceptAllDiffs()}
                >
                  ${text("ai.acceptAll")}
                </button>
              </div>
            `
          : nothing
      }
    </div>
  `;
};

const renderChatBody = ({
  controller,
  isEmpty,
  phone,
  text,
}: AiDrawerRenderOptions) => {
  const { drawer } = controller;
  const busy = drawer.status === "loading";
  const hasPendingDiff = (controller.diff?.entries.length ?? 0) > 0;
  const chips = isEmpty ? EMPTY_STARTERS : EDIT_SUGGESTIONS;
  return html`
    <div class="ai-body thin-scrollbar">
      ${
        drawer.messages.length === 0
          ? html`
              <div class="ai-welcome">
                <p class="ai-welcome-lead">
                  ${text(isEmpty ? "ai.welcomeEmpty" : "ai.welcomeExisting")}
                </p>
                <div class="ai-chips">
                  ${chips.map(
                    ({ labelId, promptId }) => html`
                      <button
                        class="ai-chip"
                        data-testid="ai-starter-chip"
                        ?disabled=${busy}
                        type="button"
                        @click=${() => controller.submitPrompt(text(promptId))}
                      >
                        ${text(labelId)}
                      </button>
                    `
                  )}
                </div>
              </div>
            `
          : html`
              <div class="ai-messages" data-testid="ai-messages">
                ${drawer.messages.map(
                  (message) => html`
                    <div class=${`ai-msg ${message.role}`}>
                      <div>${renderMessageText(message.text)}</div>
                      ${
                        message.preservedMergeTags &&
                        message.preservedMergeTags.length > 0
                          ? html`
                              <div class="ai-msg-tags">
                                <span>${text("ai.keptMergeTags")}</span>
                                ${message.preservedMergeTags.map(
                                  (tag) =>
                                    html`<span class="ai-inline-tag"
                                      >${`{{${tag}}}`}</span
                                    >`
                                )}
                              </div>
                            `
                          : nothing
                      }
                    </div>
                  `
                )}
              </div>
              ${
                hasPendingDiff
                  ? nothing
                  : html`
                      <div class="ai-chips">
                        ${chips.map(
                          ({ labelId, promptId }) => html`
                            <button
                              class="ai-chip"
                              ?disabled=${busy}
                              type="button"
                              @click=${() =>
                                controller.submitPrompt(text(promptId))}
                            >
                              ${text(labelId)}
                            </button>
                          `
                        )}
                      </div>
                    `
              }
            `
      }
      ${renderPendingSummary(controller, text, phone)}
      ${renderLoadingStatus(drawer, controller, text)}
      ${renderErrorAlert(drawer, text)}
    </div>
  `;
};

const renderChatComposer = ({
  controller,
  isEmpty,
  phone,
  text,
}: AiDrawerRenderOptions) => {
  const { drawer } = controller;
  const busy = drawer.status === "loading";
  const canSend = !busy && drawer.prompt.trim().length > 0;
  return html`
    <form
      class="ai-composer"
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
          isEmpty ? "ai.promptPlaceholderEmpty" : "ai.promptPlaceholderEdit"
        )}
        rows="3"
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
      <div class="ai-composer-foot">
        ${
          phone
            ? nothing
            : html`<span class="ai-composer-hint"
                >${text("ai.enterToSend")}</span
              >`
        }
        <button
          class="ai-cta"
          data-action="ai-send"
          data-testid="ai-send"
          ?disabled=${!canSend}
          type="submit"
        >
          ${text(isEmpty ? "ai.generate" : "ai.send")}
        </button>
      </div>
    </form>
  `;
};

const renderExtractStyleBody = ({
  controller,
  text,
}: AiDrawerRenderOptions) => {
  const { drawer } = controller;
  const busy = drawer.status === "loading";
  const canExtract = !busy && drawer.extractSource.trim().length > 0;
  return html`
    <div class="ai-body thin-scrollbar">
      <p class="ai-welcome-lead">${text("ai.extractDescription")}</p>
      <form
        style="display:flex;flex-direction:column;gap:10px"
        @submit=${(event: SubmitEvent) => {
          event.preventDefault();
          void controller.runExtractEmailStyle();
        }}
      >
        <div>
          <label class="ai-field-label" for="ai-style-source">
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
            rows="4"
            .value=${live(drawer.extractSource)}
            @input=${({ currentTarget }: Event) =>
              controller.setExtractSource(
                (currentTarget as HTMLTextAreaElement).value
              )}
          ></textarea>
        </div>
        <div>
          <label class="ai-field-label" for="ai-style-url">
            ${text("ai.extractUrlLabel")}
          </label>
          <input
            class="ai-input"
            data-testid="ai-style-url"
            ?readonly=${busy}
            aria-busy=${busy ? "true" : nothing}
            id="ai-style-url"
            placeholder=${text("ai.extractUrlPlaceholder")}
            type="url"
            .value=${live(drawer.extractUrl)}
            @input=${({ currentTarget }: Event) =>
              controller.setExtractUrl(
                (currentTarget as HTMLInputElement).value
              )}
          />
        </div>
        <div style="display:flex;justify-content:flex-end">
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
      ${renderLoadingStatus(drawer, controller, text)}
      ${renderErrorAlert(drawer, text)}
      ${renderExtractedStylePreview(drawer, controller, text)}
    </div>
  `;
};

const renderModeSwitch = (
  drawer: AiDrawerState,
  controller: AiController,
  text: Text
) => html`
  <div class="ai-mode-bar">
    <div aria-label=${text("ai.modeGroup")} class="segments" role="group">
      <button
        aria-pressed=${drawer.mode === "chat" ? "true" : "false"}
        class="segment"
        data-testid="ai-mode-chat"
        type="button"
        @click=${() => controller.setDrawerMode("chat")}
      >
        ${text("ai.tabAssistant")}
      </button>
      <button
        aria-pressed=${drawer.mode === "extractStyle" ? "true" : "false"}
        class="segment"
        data-testid="ai-mode-style"
        type="button"
        @click=${() => controller.setDrawerMode("extractStyle")}
      >
        ${text("ai.tabExtractStyle")}
      </button>
    </div>
  </div>
`;

/** Renders the AI Composer Drawer (desktop right card or phone bottom sheet). */
export const renderAiDrawer = (options: AiDrawerRenderOptions) => {
  const { controller, docked, phone, scopeLabel, text } = options;
  const { drawer } = controller;
  if (!drawer.open) {
    return nothing;
  }

  if (phone) {
    const titleId = "ai-sheet-title";
    return renderSheet({
      body: html`
        ${renderModeSwitch(drawer, controller, text)}
        ${
          drawer.mode === "chat"
            ? renderChatBody(options)
            : renderExtractStyleBody(options)
        }
      `,
      className: "ai-sheet",
      footer: drawer.mode === "chat" ? renderChatComposer(options) : nothing,
      head: renderSheetHead(
        {
          done: ({ detail }: MouseEvent) =>
            controller.closeDrawer(true, detail === 0),
          subtitle: text("ai.scopePrefix", { scope: scopeLabel }),
          title: text("ai.askAi"),
          titleId,
        },
        text
      ),
      labelledBy: titleId,
      onClose: () => controller.closeDrawer(true, false),
      sheetPlace: "aiDrawer",
      testId: "ai-drawer",
    });
  }

  const panel = html`
    <section
      aria-labelledby="ai-drawer-title"
      class=${docked ? "ui ai-panel docked" : "ui ai-panel floating"}
      data-place=${place("aiDrawer")}
      data-testid="ai-drawer"
    >
      <div class="ai-head">
        <div class="ai-head-title">
          ${ICONS.sparkles}
          <h2 id="ai-drawer-title">${text("ai.askAi")}</h2>
          <span class="ai-scope-chip" title=${scopeLabel}>${scopeLabel}</span>
        </div>
        <button
          aria-label=${text("ai.close")}
          class="icon-button"
          data-action="close-ai"
          data-tooltip=${text("ai.close")}
          type="button"
          @click=${({ detail }: MouseEvent) =>
            controller.closeDrawer(true, detail === 0)}
        >
          ${ICONS.close}
        </button>
      </div>
      ${renderModeSwitch(drawer, controller, text)}
      ${
        drawer.mode === "chat"
          ? html`${renderChatBody(options)} ${renderChatComposer(options)}`
          : renderExtractStyleBody(options)
      }
    </section>
  `;

  return docked
    ? html`<div class="ai-dock" data-testid="ai-dock">${panel}</div>`
    : html`<div class="ai-float" data-testid="ai-float">${panel}</div>`;
};
