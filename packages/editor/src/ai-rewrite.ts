import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";

import type { AiController, AiRewriteState } from "./ai-controller.js";
import { renderWordDiff } from "./ai-diff-canvas.js";
import type { EditorAiRewriteAction } from "./ai-types.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

/**
 * Direction A — Inline Text Rewrite Popover (desktop) & Bottom Sheet (phone).
 * Opens directly from the text format bar (`format-bar.ts`) when `ai` is set.
 */

const PRESETS: readonly { action: EditorAiRewriteAction; labelId: StringId }[] =
  [
    { action: "shorten", labelId: "ai.rewriteShorten" },
    { action: "clearer", labelId: "ai.rewriteClearer" },
    { action: "friendly", labelId: "ai.rewriteFriendly" },
    { action: "formal", labelId: "ai.rewriteFormal" },
  ];

const QUICK_LANGUAGES = ["Spanish", "French", "German", "Japanese"] as const;

export const aiRewriteStyles = css`
  .ai-rewrite-pop {
    background: transparent;
    border: 0;
    border-block-start: 1px solid var(--mq-color-border);
    border-radius: 0;
    box-shadow: none;
    display: flex;
    flex-basis: 100%;
    flex-direction: column;
    gap: 8px;
    margin-block-start: 4px;
    max-width: min(352px, calc(100vw - 32px));
    padding: 10px 4px 4px;
    transform-origin: top right;
    width: 348px;
  }

  @media (prefers-reduced-motion: no-preference) {
    .ai-rewrite-pop {
      animation: ai-rewrite-in 140ms var(--_mq-ease-out);
    }
  }

  @keyframes ai-rewrite-in {
    from {
      opacity: 0;
      transform: scale(0.96);
    }
  }

  .ai-rewrite-head {
    align-items: center;
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  .ai-rewrite-title {
    align-items: center;
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    gap: 5px;
    margin: 0;
  }

  .ai-rewrite-title .icon {
    color: var(--mq-color-accent-strong);
    height: 14px;
    width: 14px;
  }

  .ai-rewrite-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ai-rewrite-chip {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: 999px;
    color: var(--mq-color-text);
    cursor: pointer;
    font: 500 var(--mq-font-size-small) / 1.2 var(--mq-font-family);
    height: 26px;
    padding: 0 8px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .ai-rewrite-chip:active:not(:disabled):not([aria-disabled="true"]) {
    transform: scale(0.97);
  }

  .ai-rewrite-chip[aria-disabled="true"] {
    cursor: default;
    opacity: 0.55;
  }

  .ai-rewrite-chip[aria-pressed="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent-strong);
    color: var(--mq-color-accent-strong);
    font-weight: 600;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-rewrite-chip:hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
      border-color: var(--mq-color-border-strong);
    }
  }

  .ai-rewrite-row {
    display: flex;
    gap: 6px;
  }

  .ai-rewrite-row input {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    flex: 1 1 auto;
    font-size: var(--mq-font-size-small);
    height: 30px;
    min-width: 0;
    padding: 0 8px;
  }

  .ai-rewrite-row input:focus-visible {
    border-color: var(--mq-color-accent);
    box-shadow: 0 0 0 3px var(--mq-color-accent-soft);
    outline: none;
  }

  .ai-rewrite-translate {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
  }

  .ai-rewrite-preview {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
  }

  .ai-rewrite-preview-label {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-weight: 600;
    margin: 0;
  }

  .ai-rewrite-diff {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .ai-rewrite-actions {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  /* Phone sheet sizing */
  dialog.sheet.ai-rewrite-sheet .ai-rewrite-pop {
    border: 0;
    box-shadow: none;
    margin: 0;
    max-width: none;
    padding: 0;
    width: 100%;
  }

  dialog.sheet.ai-rewrite-sheet .ai-rewrite-chip {
    height: 36px;
    padding: 0 12px;
  }

  dialog.sheet.ai-rewrite-sheet .ai-rewrite-row input {
    height: 44px;
  }

  dialog.sheet.ai-rewrite-sheet .ai-cta,
  dialog.sheet.ai-rewrite-sheet .text-button:not(.sheet-done) {
    height: 44px;
    min-width: 44px;
  }
`;

const renderTranslateControls = (
  state: AiRewriteState,
  controller: AiController,
  text: Text
) => {
  if (!state.showTranslate) {
    return nothing;
  }
  const busy = state.status === "loading";
  return html`
    <div class="ai-rewrite-translate" data-testid="ai-rewrite-translate">
      <div class="ai-rewrite-presets">
        ${QUICK_LANGUAGES.map(
          (language) => html`
            <button
              aria-disabled=${busy ? "true" : nothing}
              aria-pressed=${state.language === language ? "true" : "false"}
              class="ai-rewrite-chip"
              type="button"
              @click=${() => {
                if (busy) {
                  return;
                }
                controller.setRewriteLanguage(language);
                void controller.runRewrite("translate", {
                  targetLanguage: language,
                });
              }}
            >
              ${language}
            </button>
          `
        )}
      </div>
      <form
        class="ai-rewrite-row"
        @submit=${(event: SubmitEvent) => {
          event.preventDefault();
          void controller.runRewrite("translate");
        }}
      >
        <label class="visually-hidden" for="ai-rewrite-lang">
          ${text("ai.rewriteLanguageLabel")}
        </label>
        <input
          ?readonly=${busy}
          aria-busy=${busy ? "true" : nothing}
          id="ai-rewrite-lang"
          placeholder=${text("ai.rewriteLanguagePlaceholder")}
          type="text"
          .value=${live(state.language)}
          @input=${({ currentTarget }: Event) =>
            controller.setRewriteLanguage(
              (currentTarget as HTMLInputElement).value
            )}
        />
        <button
          aria-disabled=${
            busy || state.language.trim().length === 0 ? "true" : nothing
          }
          class="ai-cta"
          type="submit"
        >
          ${text("ai.rewriteTranslateGo")}
        </button>
      </form>
    </div>
  `;
};

const renderRewriteContent = (
  state: AiRewriteState,
  controller: AiController,
  text: Text,
  phone: boolean
) => {
  const busy = state.status === "loading";
  return html`
    <div
      class="ai-rewrite-pop"
      data-place=${phone ? nothing : place("aiRewrite")}
      data-testid="ai-rewrite-popover"
    >
      ${
        phone
          ? nothing
          : html`
              <div class="ai-rewrite-head">
                <p class="ai-rewrite-title">
                  ${ICONS.sparkles}<span>${text("ai.rewrite")}</span>
                </p>
                <button
                  aria-label=${text("ai.close")}
                  class="icon-button"
                  type="button"
                  @click=${() => controller.closeRewrite(true)}
                >
                  ${ICONS.close}
                </button>
              </div>
            `
      }
      <div
        class="ai-rewrite-presets"
        role="group"
        aria-label=${text("ai.rewritePresets")}
      >
        ${PRESETS.map(
          ({ action, labelId }) => html`
            <button
              aria-disabled=${busy ? "true" : nothing}
              aria-pressed=${state.action === action ? "true" : "false"}
              class="ai-rewrite-chip"
              data-rewrite-action=${action}
              type="button"
              @click=${() => {
                if (busy) {
                  return;
                }
                controller.runRewrite(action);
              }}
            >
              ${text(labelId)}
            </button>
          `
        )}
        <button
          aria-disabled=${busy ? "true" : nothing}
          aria-expanded=${state.showTranslate ? "true" : "false"}
          aria-pressed=${
            state.action === "translate" || state.showTranslate
              ? "true"
              : "false"
          }
          class="ai-rewrite-chip"
          data-rewrite-action="translate"
          type="button"
          @click=${() => {
            if (!busy) {
              controller.toggleRewriteTranslate();
            }
          }}
        >
          ${text("ai.rewriteTranslate")}
        </button>
      </div>
      ${renderTranslateControls(state, controller, text)}
      <form
        class="ai-rewrite-row"
        @submit=${(event: SubmitEvent) => {
          event.preventDefault();
          void controller.runRewrite("custom");
        }}
      >
        <label class="visually-hidden" for="ai-rewrite-custom">
          ${text("ai.rewriteCustomLabel")}
        </label>
        <input
          data-action="ai-rewrite-input"
          data-testid="ai-rewrite-input"
          ?readonly=${busy}
          aria-busy=${busy ? "true" : nothing}
          id="ai-rewrite-custom"
          placeholder=${text("ai.rewriteCustomPlaceholder")}
          type="text"
          .value=${live(state.customInstruction)}
          @input=${({ currentTarget }: Event) =>
            controller.setRewriteCustom(
              (currentTarget as HTMLInputElement).value
            )}
        />
        <button
          aria-disabled=${
            busy || state.customInstruction.trim().length === 0
              ? "true"
              : nothing
          }
          class="text-button ai-btn-sm"
          data-testid="ai-rewrite-submit"
          type="submit"
        >
          ${text("ai.rewriteApplyPrompt")}
        </button>
      </form>
      ${
        state.status === "loading"
          ? html`
              <div
                class="ai-status-card"
                data-testid="ai-rewrite-loading"
                role="status"
              >
                <span class="ai-status-left">
                  <span aria-hidden="true" class="spinner"></span>
                  <span>${text("ai.rewriting")}</span>
                </span>
                <button
                  class="text-button ai-btn-sm"
                  type="button"
                  @click=${() => controller.cancelRewriteRequest()}
                >
                  ${text("ai.cancel")}
                </button>
              </div>
            `
          : nothing
      }
      ${
        state.status === "error" && state.error
          ? keyed(
              state.error.id,
              html`
                <div
                  class="ai-alert"
                  data-error-id=${state.error.id}
                  data-testid="ai-rewrite-error"
                  role="alert"
                >
                  <div class="ai-alert-row">
                    ${ICONS.alert}
                    <p class="ai-alert-text">${state.error.message}</p>
                  </div>
                  <div class="ai-alert-actions">
                    <button
                      class="text-button ai-btn-sm"
                      type="button"
                      @click=${() => controller.retryRewrite()}
                    >
                      ${text("ai.tryAgain")}
                    </button>
                  </div>
                </div>
              `
            )
          : nothing
      }
      ${
        state.status === "preview" && state.result
          ? html`
              <div class="ai-rewrite-preview" data-testid="ai-rewrite-preview">
                <p class="ai-rewrite-preview-label">
                  ${text("ai.rewriteSuggested")}
                </p>
                <div class="ai-rewrite-diff">
                  ${renderWordDiff(state.result.wordDiff)}
                </div>
                <div class="ai-rewrite-actions">
                  <button
                    class="text-button ai-btn-sm"
                    type="button"
                    @click=${() => controller.closeRewrite(true)}
                  >
                    ${text("ai.cancel")}
                  </button>
                  <button
                    class="text-button ai-btn-sm"
                    type="button"
                    @click=${() => controller.retryRewrite()}
                  >
                    ${text("ai.tryAgain")}
                  </button>
                  <button
                    class="ai-cta"
                    data-testid="ai-rewrite-replace"
                    type="button"
                    @click=${() => controller.applyRewrite()}
                  >
                    ${text("ai.replace")}
                  </button>
                </div>
              </div>
            `
          : nothing
      }
    </div>
  `;
};

/** Renders the inline text rewrite popover on desktop or bottom sheet on phone. */
export const renderAiRewrite = (
  controller: AiController,
  text: Text,
  phone: boolean
) => {
  const { rewrite } = controller;
  if (!rewrite) {
    return nothing;
  }
  if (!phone) {
    return renderRewriteContent(rewrite, controller, text, false);
  }
  const titleId = "ai-rewrite-sheet-title";
  return renderSheet({
    body: renderRewriteContent(rewrite, controller, text, true),
    className: "ai-rewrite-sheet",
    head: renderSheetHead(
      {
        done: () => controller.closeRewrite(true),
        title: text("ai.rewrite"),
        titleId,
      },
      text
    ),
    labelledBy: titleId,
    onClose: () => controller.closeRewrite(true),
    sheetPlace: "aiRewrite",
    testId: "ai-rewrite-sheet",
  });
};
