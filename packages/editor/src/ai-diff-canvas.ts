import type { Block, EmailStyle, Row } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { DOMSerializer } from "prosemirror-model";

import type { AiActiveDiff, AiController } from "./ai-controller.js";
import { splitMergeTagRuns } from "./ai-diff-plan.js";
import type { EditorAiDiffEntry, EditorAiTextDiffSegment } from "./ai-types.js";
import { BLOCK_VIEWS, hasRichText, renderBlockContent } from "./block-types.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";

/**
 * Paper-true Visual Canvas Diffs:
 * - Zero header slabs, zero left color stripes, zero pill badges inside `.email`
 * - Modified text renders directly in the Block's own typography & padding
 * - Per-Block / per-Row `✓` and `✕` controls float in the outer right margin
 *   using the same capsule grammar as `.margin-actions`
 */

export const aiDiffStyles = css`
  /* Suppress regular selection margin capsule while a Block shows diff controls */
  .block[data-ai-diff] > .margin-actions,
  .row-frame[data-ai-diff] > .margin-actions {
    display: none;
  }

  /* Subtle paper-native highlights — zero thick left stripes or dashed red boxes */
  .block[data-ai-diff="modified"],
  .row-frame[data-ai-diff="modified"] > .row {
    background-image: linear-gradient(
      rgb(37 99 235 / 0.03),
      rgb(37 99 235 / 0.03)
    );
  }

  .block[data-ai-diff="removed"],
  .row-frame[data-ai-diff="removed"] > .row {
    background-image: linear-gradient(
      rgb(220 38 38 / 0.055),
      rgb(220 38 38 / 0.055)
    );
  }

  .block[data-ai-diff="removed"] > :is(.padded-block, .text-block),
  .row-frame[data-ai-diff="removed"] > .row {
    opacity: 0.78;
  }

  .block[data-ai-diff="removed"] > .text-block,
  .block[data-ai-diff="removed"] > .text-block * {
    text-decoration: line-through;
    text-decoration-color: rgb(185 28 28 / 0.65);
    text-decoration-thickness: 1px;
  }

  .ai-diff-added-frame {
    background: color-mix(
      in srgb,
      #16a34a 5.5%,
      var(--_mq-email-background, #ffffff)
    );
    outline: 1px solid rgb(22 163 74 / 0.22);
    outline-offset: -1px;
    position: relative;
  }

  .ai-diff-added-preview {
    pointer-events: none;
  }

  /*
   * Per-entry Accept / Reject capsule floating outside the right edge of the
   * email paper — native to Mailquilt's .margin-actions grammar.
   */
  .ai-diff-margin {
    background: var(--_mq-surface-card-head);
    border: 1px solid var(--mq-color-border);
    border-radius: 9px;
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: row;
    gap: 2px;
    inset-block-start: 50%;
    inset-inline-start: calc(100% + 8px);
    padding: 2px;
    position: absolute;
    transform: translateY(-50%);
    z-index: var(--_mq-layer-tags);
  }

  .column:not(:last-child) .block > .ai-diff-margin,
  .column:not(:last-child) .ai-diff-added-frame > .ai-diff-margin {
    inset-block-start: -4px;
    inset-inline-end: 0;
    inset-inline-start: auto;
    transform: translateY(-100%);
  }

  .ai-diff-icon-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 6px;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    height: 24px;
    justify-content: center;
    padding: 0;
    transition:
      background-color 120ms ease,
      color 120ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  .ai-diff-icon-btn .icon {
    height: 14px;
    width: 14px;
  }

  .ai-diff-icon-btn:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-diff-icon-btn.accept:hover {
      background: color-mix(in srgb, var(--mq-color-success) 14%, transparent);
      color: var(--mq-color-success);
    }

    .ai-diff-icon-btn.reject:hover {
      background: color-mix(in srgb, var(--mq-color-danger) 12%, transparent);
      color: var(--mq-color-danger);
    }
  }

  /*
   * Inline editorial word diff inside a modified Text/Heading Block.
   * Inherits the Block's own font, size, color, alignment, and padding so the
   * email paper stays visually continuous.
   */
  .ai-diff-text-box {
    display: block;
    overflow-wrap: anywhere;
    padding: var(--_mq-block-padding, 12px 16px);
    white-space: normal;
  }

  .ai-diff-eq,
  .ai-diff-del,
  .ai-diff-ins {
    white-space: pre-wrap;
  }

  .ai-diff-del {
    background: color-mix(in srgb, var(--mq-color-danger) 12%, transparent);
    border-radius: 2px;
    color: var(--mq-color-text);
    padding: 0 1px;
    text-decoration: line-through;
    text-decoration-color: color-mix(
      in srgb,
      var(--mq-color-danger) 75%,
      currentColor
    );
    text-decoration-thickness: 1px;
  }

  .ai-diff-ins {
    background: color-mix(in srgb, var(--mq-color-success) 15%, transparent);
    border-radius: 2px;
    color: inherit;
    padding: 0 2px;
    text-decoration: none;
  }

  .ai-diff-text-box .ai-diff-del {
    background: rgb(220 38 38 / 0.09);
    color: #52525b;
    opacity: 1;
    text-decoration-color: rgb(185 28 28 / 0.65);
  }

  .ai-diff-text-box .ai-diff-ins {
    background: rgb(22 163 74 / 0.14);
    color: inherit;
  }

  .ai-inline-tag {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: 4px;
    color: inherit;
    display: inline-block;
    font-size: 0.88em;
    font-weight: 500;
    line-height: 1.3;
    padding: 0 4px;
  }

  .ai-diff-text-box .ai-inline-tag {
    background: rgb(15 23 42 / 0.06);
    border-color: rgb(15 23 42 / 0.2);
    color: #111827;
  }

  .ai-diff-summary-note {
    color: #52525b;
    display: block;
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size-small);
    padding: 6px 16px 0;
  }

  /* Hide live editable ProseMirror while showing its inline word diff */
  .block[data-ai-has-text-diff] > .text-block {
    display: none;
  }

  /* Phone viewport: clean top-right corner micro-capsule inside changed blocks */
  .app[data-phone] .ai-diff-margin {
    border-radius: 8px;
    flex-direction: row;
    gap: 2px;
    inset-block-start: 4px;
    inset-inline-end: 6px;
    inset-inline-start: auto;
    padding: 2px;
    transform: none;
  }

  .app[data-phone] .ai-diff-icon-btn {
    height: 32px;
    width: 32px;
  }

  .app[data-phone] .block[data-ai-diff],
  .app[data-phone] .ai-diff-added-frame {
    padding-block-start: 36px;
  }

  /* Unplaced / email-level diff rows stacked cleanly above the bottom review pill */
  .ai-diff-top-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin-block-end: 6px;
    overflow: hidden;
    background: var(--_mq-surface-card);
    border: 1px solid var(--mq-color-border);
    border-radius: 12px;
    box-shadow: var(--_mq-float-shadow);
  }

  .ai-diff-top-row {
    align-items: center;
    display: flex;
    gap: 10px;
    justify-content: space-between;
    padding-block: 6px;
    padding-inline: 12px 8px;
  }

  .ai-diff-top-row + .ai-diff-top-row {
    border-block-start: 1px solid var(--_mq-hairline);
  }

  .ai-diff-top-summary {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-diff-top-actions {
    display: inline-flex;
    flex: none;
    gap: 2px;
  }
`;

const renderRuns = (value: string) =>
  splitMergeTagRuns(value).map((part) =>
    part.isMergeTag
      ? html`<span class="ai-inline-tag">${part.text}</span>`
      : part.text
  );

/** Renders a calm editorial word-level diff preserving `{{merge_tag}}` tokens intact. */
export const renderWordDiff = (segments: readonly EditorAiTextDiffSegment[]) =>
  segments.map((segment) => {
    if (segment.kind === "removed") {
      return html`<del class="ai-diff-del">${renderRuns(segment.text)}</del>`;
    }
    if (segment.kind === "added") {
      return html`<ins class="ai-diff-ins">${renderRuns(segment.text)}</ins>`;
    }
    return html`<span class="ai-diff-eq">${renderRuns(segment.text)}</span>`;
  });

const renderMarginCapsule = (
  entry: EditorAiDiffEntry,
  controller: AiController,
  text: Text
) => html`
  <div
    class="ui ai-diff-margin"
    data-ai-entry-id=${entry.id}
    data-place=${place("aiDiffBar")}
    data-testid="ai-diff-entry"
    @click=${(event: MouseEvent) => event.stopPropagation()}
  >
    <button
      aria-label=${text("ai.acceptEntryAria", { summary: entry.summary })}
      class="ai-diff-icon-btn accept"
      data-action="ai-accept-entry"
      data-entry-id=${entry.id}
      data-tooltip=${text("ai.accept")}
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        controller.acceptDiffEntry(entry.id, event.detail === 0);
      }}
    >
      ${ICONS.check}
    </button>
    <button
      aria-label=${text("ai.rejectEntryAria", { summary: entry.summary })}
      class="ai-diff-icon-btn reject"
      data-action="ai-reject-entry"
      data-entry-id=${entry.id}
      data-tooltip=${text("ai.reject")}
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        controller.rejectDiffEntry(entry.id, event.detail === 0);
      }}
    >
      ${ICONS.close}
    </button>
  </div>
`;

/** Renders email-level or unplaced diff rows (if any) cleanly above the review pill. */
export const renderUnplacedDiffRows = ({
  controller,
  diff,
  emailEntries,
  text,
  unplacedEntries,
}: {
  controller: AiController;
  diff: AiActiveDiff;
  emailEntries: readonly EditorAiDiffEntry[];
  text: Text;
  unplacedEntries: readonly EditorAiDiffEntry[];
}) => {
  const topCards = [...emailEntries, ...unplacedEntries];
  return html`
    ${
      diff.applyError
        ? keyed(
            diff.applyError.id,
            html`
              <div
                class="ai-alert ai-dock-alert"
                data-error-id=${diff.applyError.id}
                role="alert"
              >
                <div class="ai-alert-row">
                  ${ICONS.alert}
                  <p class="ai-alert-text">${diff.applyError.message}</p>
                </div>
              </div>
            `
          )
        : nothing
    }
    ${
      topCards.length > 0
        ? html`
            <div class="ai-diff-top-list">
              ${topCards.map(
                (entry) => html`
                  <div
                    class="ai-diff-top-row"
                    data-ai-entry-id=${entry.id}
                    data-place=${place("aiDiffBar")}
                    data-testid="ai-diff-entry"
                  >
                    <span class="ai-diff-top-summary">${entry.summary}</span>
                    <div class="ai-diff-top-actions">
                      <button
                        aria-label=${text("ai.rejectEntryAria", {
                          summary: entry.summary,
                        })}
                        class="ai-diff-icon-btn reject"
                        data-action="ai-reject-entry"
                        data-entry-id=${entry.id}
                        data-tooltip=${text("ai.reject")}
                        type="button"
                        @click=${(event: MouseEvent) => {
                          event.stopPropagation();
                          controller.rejectDiffEntry(
                            entry.id,
                            event.detail === 0
                          );
                        }}
                      >
                        ${ICONS.close}
                      </button>
                      <button
                        aria-label=${text("ai.acceptEntryAria", {
                          summary: entry.summary,
                        })}
                        class="ai-diff-icon-btn accept"
                        data-action="ai-accept-entry"
                        data-entry-id=${entry.id}
                        data-tooltip=${text("ai.accept")}
                        type="button"
                        @click=${(event: MouseEvent) => {
                          event.stopPropagation();
                          controller.acceptDiffEntry(
                            entry.id,
                            event.detail === 0
                          );
                        }}
                      >
                        ${ICONS.check}
                      </button>
                    </div>
                  </div>
                `
              )}
            </div>
          `
        : nothing
    }
  `;
};

const renderModifiedBlockBody = (entry: EditorAiDiffEntry) => {
  if (entry.kind !== "modified") {
    return nothing;
  }
  if (entry.textDiff && entry.textDiff.length > 0) {
    return html`<div class="ai-diff-text-box" data-testid="ai-word-diff">
      ${renderWordDiff(entry.textDiff)}
    </div>`;
  }
  return html`<div class="ai-diff-summary-note">${entry.summary}</div>`;
};

/** Outer-margin diff controls + optional inline editorial word diff on a Block. */
export const renderBlockDiffHeader = (
  entry: EditorAiDiffEntry,
  controller: AiController,
  text: Text
) => html`
  ${renderMarginCapsule(entry, controller, text)}
  ${renderModifiedBlockBody(entry)}
`;

/** Outer-margin diff controls on a Modified or Removed Row. */
export const renderRowDiffHeader = (
  entry: EditorAiDiffEntry,
  controller: AiController,
  text: Text
) => renderMarginCapsule(entry, controller, text);

export interface PreviewBlockContext {
  readonly emailLang: string;
  readonly failedImages: ReadonlySet<string>;
  readonly socialIconsUrl: string | undefined;
  readonly style: EmailStyle;
  readonly text: Text;
}

const drawPreviewText = (
  block: Extract<Block, { type: "heading" | "text" }>
) => {
  const { schema } = BLOCK_VIEWS[block.type].text;
  const element = document.createElement("div");
  element.className = "ProseMirror";
  try {
    element.append(
      DOMSerializer.fromSchema(schema).serializeFragment(
        schema.nodeFromJSON(block.props.content).content
      )
    );
  } catch {
    element.textContent = "";
  }
  return element;
};

const renderPreviewBlockBody = (block: Block, context: PreviewBlockContext) => {
  if (hasRichText(block)) {
    return drawPreviewText(block);
  }
  return renderBlockContent(block, {
    addingPlay: false,
    failedImages: context.failedImages,
    lang: context.emailLang,
    onImageError: () => {
      // Preview image errors are non-fatal.
    },
    socialIconsUrl: context.socialIconsUrl,
    style: context.style,
    text: context.text,
    uploading: false,
  });
};

/** Renders an Added Block preview seamlessly in-place with outer-margin `✓` / `✕` controls. */
export const renderAddedBlockDiff = (
  entry: EditorAiDiffEntry,
  previewBlock: Block,
  controller: AiController,
  context: PreviewBlockContext,
  blockLookFn: (
    block: Block,
    style: EmailStyle
  ) => Record<string, string | undefined>
) => html`
  <div
    class="ai-diff-added-frame"
    data-ai-diff="added"
    data-ai-entry-id=${entry.id}
    data-testid="ai-diff-added-block"
  >
    ${renderMarginCapsule(entry, controller, context.text)}
    <div
      class="ai-diff-added-preview"
      inert
      style=${styleProperties(blockLookFn(previewBlock, context.style))}
    >
      ${renderPreviewBlockBody(previewBlock, context)}
    </div>
  </div>
`;

/** Renders an Added Row preview seamlessly in-place with outer-margin `✓` / `✕` controls. */
export const renderAddedRowDiff = (
  entry: EditorAiDiffEntry,
  previewRow: Row,
  controller: AiController,
  context: PreviewBlockContext,
  looks: {
    blockLook: (
      block: Block,
      style: EmailStyle
    ) => Record<string, string | undefined>;
    columnBoxLook: (
      column: Row["columns"][number]
    ) => Record<string, string | undefined>;
    columnFrameLook: (
      column: Row["columns"][number]
    ) => Record<string, string | undefined>;
    rowLook: (
      row: Row,
      style: EmailStyle
    ) => Record<string, string | undefined>;
  }
) => html`
  <div
    class="ai-diff-added-frame"
    data-ai-diff="added"
    data-ai-entry-id=${entry.id}
    data-testid="ai-diff-added-row"
  >
    ${renderMarginCapsule(entry, controller, context.text)}
    <div class="ai-diff-added-preview" inert>
      <div
        class="row"
        style=${styleProperties(looks.rowLook(previewRow, context.style))}
      >
        ${previewRow.columns.map(
          (column) => html`
            <div
              class="column"
              style=${styleProperties(looks.columnFrameLook(column))}
            >
              <div
                class="column-box"
                style=${styleProperties(looks.columnBoxLook(column))}
              >
                ${column.blocks.map(
                  (block) => html`
                    <div
                      class="block"
                      style=${styleProperties(
                        looks.blockLook(block, context.style)
                      )}
                    >
                      ${renderPreviewBlockBody(block, context)}
                    </div>
                  `
                )}
              </div>
            </div>
          `
        )}
      </div>
    </div>
  </div>
`;
