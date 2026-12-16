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
 * Quiet borderless Inline Text Rewrite extension for `format-bar.ts`.
 * No redundant header, no pill chip soup, no nested boxes.
 */

const PRESETS: readonly { action: EditorAiRewriteAction; labelId: StringId }[] =
  [
    { action: "shorten", labelId: "ai.rewriteShorten" },
    { action: "clearer", labelId: "ai.rewriteClearer" },
    { action: "friendly", labelId: "ai.rewriteFriendly" },
    { action: "formal", labelId: "ai.rewriteFormal" },
  ];

const QUICK_LANGUAGES: readonly { labelId: StringId; value: string }[] = [
  { labelId: "ai.langSpanish", value: "Spanish" },
  { labelId: "ai.langFrench", value: "French" },
  { labelId: "ai.langGerman", value: "German" },
  { labelId: "ai.langJapanese", value: "Japanese" },
];

export const aiRewriteStyles = css`
  .ai-rewrite-pop {
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex-basis: 100%;
    flex-direction: column;
    gap: 6px;
    margin-block-start: 4px;
    max-width: min(328px, calc(100vw - 32px));
    padding: 8px 2px 2px;
    transform-origin: top var(--_mq-origin-end, right);
    transition: opacity var(--_mq-dur-pop) var(--_mq-ease-out);
    width: 320px;
  }

  @starting-style {
    .ai-rewrite-pop {
      opacity: 0;
    }
  }

  .ai-rewrite-field {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    display: flex;
    gap: 4px;
    padding-block: 2px;
    padding-inline: 9px 3px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease;
  }

  .ai-rewrite-field:focus-within {
    background: var(--mq-color-surface);
    border-color: var(--mq-color-border-strong);
    box-shadow: 0 0 0 2px var(--mq-color-accent-soft);
  }

  .ai-rewrite-field input {
    background: transparent;
    border: 0;
    color: var(--mq-color-text);
    flex: 1 1 auto;
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size-small);
    height: 28px;
    min-width: 0;
    outline: none;
    padding: 0;
  }

  .ui .ai-rewrite-field input:focus-visible {
    outline: none;
  }

  .ai-rewrite-field input::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  .ai-rewrite-go {
    align-items: center;
    background: var(--_mq-cta-bg);
    border: 0;
    border-radius: 5px;
    color: var(--_mq-cta-fg);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    height: 24px;
    justify-content: center;
    padding: 0 7px;
    font: 500 var(--_mq-font-size-tag) / 1 var(--mq-font-family);
    transition:
      opacity 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .ai-rewrite-go:active:not([aria-disabled="true"]) {
    transform: scale(var(--_mq-press-scale));
  }

  .ai-rewrite-go[aria-disabled="true"] {
    background: transparent;
    color: var(--mq-color-text-muted);
    cursor: default;
    opacity: 0.45;
  }

  .ai-rewrite-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .ai-rewrite-item {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 6px;
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font: 450 var(--mq-font-size-small) / 1.2 var(--mq-font-family);
    height: 30px;
    justify-content: space-between;
    padding: 0 8px;
    text-align: start;
    transition: background-color 120ms ease;
    width: 100%;
  }

  .ai-rewrite-item[aria-disabled="true"] {
    cursor: default;
    opacity: 0.5;
  }

  .ai-rewrite-item[aria-pressed="true"] {
    background: var(--mq-color-surface-hover);
    font-weight: 500;
  }

  .ai-rewrite-item .icon {
    color: var(--mq-color-text-muted);
    height: 13px;
    width: 13px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-rewrite-item:hover:not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
    }
  }

  .ai-rewrite-translate {
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-block-start: 6px;
  }

  .ai-rewrite-langs {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }

  .ai-rewrite-lang-btn {
    background: transparent;
    border: 0;
    border-radius: 5px;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    font: 500 var(--mq-font-size-small) / 1.2 var(--mq-font-family);
    height: 26px;
    padding: 0 8px;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .ai-rewrite-lang-btn[aria-pressed="true"] {
    background: var(--mq-color-surface-hover);
    color: var(--mq-color-text);
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-rewrite-lang-btn:hover:not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .ai-rewrite-preview {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 6px 2px;
  }

  .ai-rewrite-diff {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    line-height: 1.55;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .ai-rewrite-footer {
    align-items: center;
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    gap: 6px;
    justify-content: space-between;
    padding-block-start: 8px;
  }

  .ai-rewrite-note {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    line-height: 1.4;
    margin: 0;
  }

  .ai-rewrite-footer-right {
    align-items: center;
    display: inline-flex;
    gap: 4px;
  }

  /* Phone sheet sizing */
  dialog.sheet.ai-rewrite-sheet .ai-rewrite-pop {
    border: 0;
    margin: 0;
    max-width: none;
    padding: 0;
    width: 100%;
  }

  dialog.sheet.ai-rewrite-sheet .ai-rewrite-field input {
    height: 44px;
  }

  dialog.sheet.ai-rewrite-sheet .ai-rewrite-go {
    height: 36px;
    min-width: 44px;
  }

  dialog.sheet.ai-rewrite-sheet .ai-rewrite-item {
    height: 44px;
    padding: 0 10px;
  }

  dialog.sheet.ai-rewrite-sheet .ai-rewrite-lang-btn {
    height: 38px;
    padding: 0 12px;
  }

  dialog.sheet.ai-rewrite-sheet .ai-cta,
  dialog.sheet.ai-rewrite-sheet .ai-ghost-btn {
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
  const canTranslate = !busy && state.language.trim().length > 0;
  return html`
    <div class="ai-rewrite-translate" data-testid="ai-rewrite-translate">
      <div class="ai-rewrite-langs">
        ${QUICK_LANGUAGES.map(({ labelId, value }) => {
          const label = text(labelId);
          return html`
            <button
              aria-disabled=${busy ? "true" : nothing}
              aria-pressed=${
                state.language === label || state.language === value
                  ? "true"
                  : "false"
              }
              class="ai-rewrite-lang-btn"
              type="button"
              @click=${() => {
                if (busy) {
                  return;
                }
                controller.setRewriteLanguage(label);
                void controller.runRewrite("translate", {
                  targetLanguage: value,
                });
              }}
            >
              ${label}
            </button>
          `;
        })}
      </div>
      <form
        class="ai-rewrite-field"
        @submit=${(event: SubmitEvent) => {
          event.preventDefault();
          if (canTranslate) {
            void controller.runRewrite("translate");
          }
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
          aria-disabled=${canTranslate ? nothing : "true"}
          class="ai-rewrite-go"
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
  const canSubmitCustom = !busy && state.customInstruction.trim().length > 0;
  return html`
    <div
      class="ai-rewrite-pop"
      data-place=${phone ? nothing : place("aiRewrite")}
      data-testid="ai-rewrite-popover"
    >
      <form
        class="ai-rewrite-field"
        @submit=${(event: SubmitEvent) => {
          event.preventDefault();
          if (canSubmitCustom) {
            void controller.runRewrite("custom");
          }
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
          aria-disabled=${canSubmitCustom ? nothing : "true"}
          class="ai-rewrite-go"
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
                class="ai-status-row"
                data-testid="ai-rewrite-loading"
                role="status"
              >
                <span class="ai-status-left">
                  <span aria-hidden="true" class="spinner"></span>
                  <span>${text("ai.rewriting")}</span>
                </span>
                <button
                  class="ai-ghost-btn"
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
                      class="ai-ghost-btn"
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
                <div class="ai-rewrite-diff">
                  ${renderWordDiff(state.result.wordDiff)}
                </div>
                ${
                  state.hasPartialMarks
                    ? html`<p
                        class="ai-rewrite-note"
                        data-testid="ai-rewrite-marks-note"
                      >
                        ${text("ai.rewritePartialMarksNote")}
                      </p>`
                    : nothing
                }
                <div class="ai-rewrite-footer">
                  <button
                    class="ai-ghost-btn"
                    type="button"
                    @click=${() => controller.retryRewrite()}
                  >
                    ${text("ai.tryAgain")}
                  </button>
                  <div class="ai-rewrite-footer-right">
                    <button
                      class="ai-ghost-btn"
                      type="button"
                      @click=${() => controller.closeRewrite(true)}
                    >
                      ${text("ai.cancel")}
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
              </div>
            `
          : html`
              <div
                aria-label=${text("ai.rewritePresets")}
                class="ai-rewrite-list"
                role="group"
              >
                ${PRESETS.map(
                  ({ action, labelId }) => html`
                    <button
                      aria-disabled=${busy ? "true" : nothing}
                      aria-pressed=${state.action === action ? "true" : "false"}
                      class="ai-rewrite-item"
                      data-rewrite-action=${action}
                      type="button"
                      @click=${() => {
                        if (!busy) {
                          controller.runRewrite(action);
                        }
                      }}
                    >
                      <span>${text(labelId)}</span>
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
                  class="ai-rewrite-item"
                  data-rewrite-action="translate"
                  type="button"
                  @click=${() => {
                    if (!busy) {
                      controller.toggleRewriteTranslate();
                    }
                  }}
                >
                  <span>${text("ai.rewriteTranslate")}</span>
                  ${ICONS.chevronRight}
                </button>
              </div>
              ${renderTranslateControls(state, controller, text)}
            `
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
