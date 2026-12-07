import type { Problem } from "@mailquilt/renderer";
import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";

import type { AiController } from "./ai-controller.js";
import { isAiFixableProblem } from "./ai-diff-plan.js";
import { ICONS } from "./icons.js";
import type { Text } from "./text.js";

/**
 * 1-Click Check Auto-Fix UI for `check-mode.ts` (Direction A — Quiet Studio Extensions).
 * Renders zero markup unless the Host app provides `ai`.
 */

export const aiCheckFixStyles = css`
  .ai-fix-btn {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-accent-strong);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    gap: 5px;
    height: 30px;
    padding: 0 9px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .ai-fix-btn .icon {
    height: 13px;
    width: 13px;
  }

  .ai-fix-btn:active:not(:disabled):not([aria-disabled="true"]) {
    transform: scale(0.97);
  }

  .ai-fix-btn:disabled,
  .ai-fix-btn[aria-disabled="true"] {
    cursor: default;
    opacity: 0.55;
  }

  .ai-fix-btn[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent-strong);
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-fix-btn:hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--mq-color-accent-soft);
      border-color: var(--mq-color-accent-strong);
    }
  }

  .ai-problem-box {
    background: var(--mq-color-surface-muted);
    border: 1px solid
      color-mix(in srgb, var(--mq-color-accent) 35%, var(--mq-color-border));
    border-radius: var(--mq-radius-small);
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-block-start: var(--mq-space-2);
    padding: 8px 10px;
  }

  .ai-problem-summary {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
  }

  .ai-problem-value {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: 5px;
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    line-height: 1.45;
    overflow-wrap: anywhere;
    padding: 6px 8px;
  }

  .ai-problem-actions {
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
    color: var(--mq-color-text);
    display: inline-flex;
    gap: 7px;
  }
`;

/** Renders the secondary `Fix with AI` button beside a fixable Check Problem. */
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
      ${ICONS.sparkles}<span>${text("ai.fixWithAi")}</span>
    </button>
  `;
};

/** Renders the inline loading / proposed fix preview / error box under a Check Problem. */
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
            class="text-button ai-btn-sm"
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
          style="margin-block-start:var(--mq-space-2)"
        >
          <div class="ai-alert-row">
            ${ICONS.alert}
            <p class="ai-alert-text">${fixState.error.message}</p>
          </div>
          <div class="ai-alert-actions">
            <button
              class="text-button ai-btn-sm"
              type="button"
              @click=${() => {
                controller.startCheckFix(problem);
              }}
            >
              ${text("ai.tryAgain")}
            </button>
            <button
              class="text-button ai-btn-sm"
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
            ? html`<div class="ai-problem-value">
                ${fixState.result.proposedValue}
              </div>`
            : nothing
        }
        <div class="ai-problem-actions">
          <button
            class="text-button ai-btn-sm"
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
