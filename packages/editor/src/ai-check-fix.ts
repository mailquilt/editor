import type { Problem } from "@mailquilt/renderer";
import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";

import type { AiController } from "./ai-controller.js";
import { isAiFixableProblem } from "./ai-diff-plan.js";
import { ICONS } from "./icons.js";
import type { Text } from "./text.js";

/**
 * Quiet monochrome 1-Click Check Auto-Fix UI for `check-mode.ts`.
 * Renders zero markup unless the Host app provides `ai`.
 */

export const aiCheckFixStyles = css`
  .ai-fix-btn {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    height: 30px;
    padding: 0 8px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .ai-fix-btn:active:not(:disabled):not([aria-disabled="true"]) {
    transform: scale(var(--_mq-press-scale));
  }

  .ai-fix-btn:disabled,
  .ai-fix-btn[aria-disabled="true"] {
    cursor: default;
    opacity: 0.5;
  }

  .ai-fix-btn[aria-expanded="true"] {
    background: var(--mq-color-surface-hover);
    color: var(--mq-color-text);
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-fix-btn:hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .ai-problem-box {
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-block-start: 10px;
    padding-block-start: 10px;
  }

  .ai-problem-summary {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
  }

  .ai-problem-value {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    line-height: 1.5;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .ai-problem-actions {
    align-items: center;
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  .ai-problem-loading {
    align-items: center;
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    justify-content: space-between;
  }

  .ai-problem-loading-left {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    gap: 7px;
  }
`;

/** Renders the quiet secondary AI auto-fix button beside a fixable Check Problem. */
export const renderCheckAiFixButton = (
  problem: Problem,
  id: string,
  controller: AiController | undefined,
  text: Text
) => {
  if (!controller || !isAiFixableProblem(problem)) {
    return nothing;
  }
  const fixState = controller.checkFixOf(problem);
  const loading = fixState?.status === "loading";
  return html`
    <button
      aria-describedby=${`${id} ${id}-where`}
      aria-disabled=${loading ? "true" : nothing}
      aria-expanded=${fixState ? "true" : "false"}
      class="ai-fix-btn"
      data-action="ai-fix-problem"
      data-problem-code=${problem.code}
      data-testid="ai-fix-problem"
      type="button"
      @click=${() => {
        if (!loading) {
          controller.startCheckFix(problem);
        }
      }}
    >
      ${text("ai.fixWithAi")}
    </button>
  `;
};

/** Renders the hairline inline loading / proposed fix preview / error under a Check Problem. */
export const renderCheckAiFixBox = (
  problem: Problem,
  controller: AiController | undefined,
  text: Text
) => {
  if (!controller) {
    return nothing;
  }
  const fixState = controller.checkFixOf(problem);
  if (!fixState) {
    return nothing;
  }

  if (fixState.status === "loading") {
    return html`
      <div
        class="ai-problem-box"
        data-testid="ai-check-fix-loading"
        role="status"
      >
        <div class="ai-problem-loading">
          <span class="ai-problem-loading-left">
            <span aria-hidden="true" class="spinner"></span>
            <span>${text("ai.checkFixing")}</span>
          </span>
          <button
            class="ai-ghost-btn"
            type="button"
            @click=${() => controller.cancelCheckFix(problem)}
          >
            ${text("ai.cancel")}
          </button>
        </div>
      </div>
    `;
  }

  if (fixState.status === "error" && fixState.error) {
    return keyed(
      fixState.error.id,
      html`
        <div
          class="ai-alert"
          data-error-id=${fixState.error.id}
          data-testid="ai-check-fix-error"
          role="alert"
        >
          <div class="ai-alert-row">
            ${ICONS.alert}
            <p class="ai-alert-text">${fixState.error.message}</p>
          </div>
          <div class="ai-alert-actions">
            <button
              class="ai-ghost-btn"
              type="button"
              @click=${() => {
                controller.startCheckFix(problem);
              }}
            >
              ${text("ai.tryAgain")}
            </button>
            <button
              class="ai-ghost-btn"
              type="button"
              @click=${() => controller.cancelCheckFix(problem)}
            >
              ${text("ai.dismiss")}
            </button>
          </div>
        </div>
      `
    );
  }

  if (fixState.status === "preview" && fixState.result) {
    return html`
      <div class="ai-problem-box" data-testid="ai-check-fix-preview">
        <p class="ai-problem-summary">${fixState.result.summary}</p>
        ${
          fixState.result.proposedValue
            ? html`<p class="ai-problem-value">
                “${fixState.result.proposedValue}”
              </p>`
            : nothing
        }
        <div class="ai-problem-actions">
          <button
            class="ai-ghost-btn"
            data-testid="ai-check-fix-dismiss"
            type="button"
            @click=${() => controller.cancelCheckFix(problem)}
          >
            ${text("ai.dismiss")}
          </button>
          <button
            class="ai-cta"
            data-testid="ai-check-fix-apply"
            type="button"
            @click=${() => controller.applyCheckFix(problem)}
          >
            ${text("ai.apply")}
          </button>
        </div>
      </div>
    `;
  }

  return nothing;
};
