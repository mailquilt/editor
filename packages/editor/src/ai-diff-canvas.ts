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
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * Direction A — Quiet Studio Extensions Visual Canvas Diffs:
 * - Sticky Review Ribbon directly above the email paper
 * - Surgical per-Block & per-Row diff highlights (Added, Modified, Removed)
 * - Word-level inline diff preserving `{{merge_tag}}` pills
 * - 100% `--mq-*` theme tokens passing WCAG 2.2 AA in Light and Dark themes
 */

export const aiDiffStyles = css`
  /* Sticky Review Ribbon above the email paper */
  .ai-diff-ribbon-wrap {
    align-self: center;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 100%;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
    width: min(var(--_mq-email-width, 600px), 100%);
    z-index: var(--_mq-layer-selection-bar);
  }

  .ai-diff-ribbon {
    align-items: center;
    background: var(--_mq-surface-card);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    justify-content: space-between;
    padding: 8px 12px;
  }

  .ai-diff-ribbon-meta {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    gap: 7px;
    min-width: 0;
  }

  .ai-diff-dot {
    background: var(--mq-color-accent);
    border-radius: 50%;
    flex: none;
    height: 8px;
    width: 8px;
  }

  .ai-diff-sub {
    color: var(--mq-color-text-muted);
    font-weight: 500;
  }

  .ai-diff-warn-pill {
    background: color-mix(
      in srgb,
      var(--mq-color-warning) 14%,
      var(--mq-color-surface)
    );
    border: 1px solid
      color-mix(in srgb, var(--mq-color-warning) 35%, var(--mq-color-border));
    border-radius: 999px;
    color: var(--mq-color-text);
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
    padding: 1px 8px;
  }

  .ai-diff-ribbon-actions {
    align-items: center;
    display: flex;
    flex: none;
    gap: 6px;
  }

  .ai-diff-email-card {
    align-items: center;
    background: var(--_mq-surface-card);
    border: 1px solid var(--mq-color-border);
    border-inline-start: 3px solid var(--mq-color-accent);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow-small);
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    padding: 8px 10px;
  }

  .ai-diff-email-info {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    min-width: 0;
  }

  /* Per-Block and per-Row canvas diff framing */
  .block[data-ai-diff="modified"],
  .row-frame[data-ai-diff="modified"] > .row {
    background-image: linear-gradient(
      color-mix(in srgb, var(--mq-color-accent) 6%, transparent),
      color-mix(in srgb, var(--mq-color-accent) 6%, transparent)
    );
    box-shadow: inset 3px 0 0 var(--mq-color-accent);
    outline: 1px solid
      color-mix(in srgb, var(--mq-color-accent) 45%, transparent);
    outline-offset: -1px;
  }

  .block[data-ai-diff="removed"],
  .row-frame[data-ai-diff="removed"] > .row {
    background-image: linear-gradient(
      color-mix(in srgb, var(--mq-color-danger) 6%, transparent),
      color-mix(in srgb, var(--mq-color-danger) 6%, transparent)
    );
    outline: 1.5px dashed var(--mq-color-danger);
    outline-offset: -1.5px;
  }

  .block[data-ai-diff="removed"] > :is(.padded-block, .text-block),
  .row-frame[data-ai-diff="removed"] > .row {
    opacity: 0.9;
  }

  .block[data-ai-diff="removed"] > .text-block,
  .block[data-ai-diff="removed"] > .text-block * {
    text-decoration: line-through;
    text-decoration-color: var(--mq-color-danger);
    text-decoration-thickness: 1.5px;
  }

  .ai-diff-added-frame {
    background: color-mix(
      in srgb,
      var(--mq-color-success) 7%,
      var(--_mq-email-background, #ffffff)
    );
    border: 1px solid
      color-mix(in srgb, var(--mq-color-success) 45%, transparent);
    border-inline-start: 3px solid var(--mq-color-success);
    border-radius: 0;
    margin: 0;
    overflow: hidden;
    position: relative;
  }

  .ai-diff-added-preview {
    pointer-events: none;
  }

  .ai-diff-entry-bar {
    align-items: center;
    background: var(--mq-color-surface);
    border-block-end: 1px solid var(--mq-color-border);
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: space-between;
    padding: 5px 8px;
  }

  /*
   * Inside .email, the email paper keeps its own light colors even in Dark
   * theme. Harmonize embedded diff strips and inline word diffs with paper so
   * Added, Modified, and Removed look cohesive and never paint dark chrome slabs
   * inside light email paper.
   */
  .email .ai-diff-entry-bar {
    background: #f8fafc;
    border-block-end-color: #e2e8f0;
    color: #111827;
  }

  .email .ai-diff-badge {
    color: #111827;
  }

  .email .ai-diff-badge.added {
    background: #dcfce7;
    color: #14532d;
  }

  .email .ai-diff-badge.modified {
    background: #dbeafe;
    color: #1e3a8a;
  }

  .email .ai-diff-badge.removed {
    background: #fee2e2;
    color: #7f1d1d;
  }

  .email .ai-diff-btn {
    background: #ffffff;
    border-color: #cbd5e1;
    color: #111827;
  }

  @media (hover: hover) and (pointer: fine) {
    .email .ai-diff-btn:hover {
      background: #f1f5f9;
      border-color: #94a3b8;
    }
  }

  .email .ai-diff-btn.accept {
    background: #111827;
    border-color: #111827;
    color: #ffffff;
  }

  @media (hover: hover) and (pointer: fine) {
    .email .ai-diff-btn.accept:hover {
      background: #1f2937;
      border-color: #1f2937;
    }
  }

  .email .ai-diff-text-box {
    background: #ffffff;
    color: #111827;
  }

  .email .ai-diff-text-box .ai-diff-del {
    background: #fee2e2;
    color: #7f1d1d;
    text-decoration-color: #dc2626;
  }

  .email .ai-diff-text-box .ai-diff-ins {
    background: #dcfce7;
    color: #14532d;
  }

  .email .ai-diff-text-box .ai-inline-tag {
    background: #eff6ff;
    border-color: #93c5fd;
    color: #1d4ed8;
  }

  .email .ai-diff-summary-note {
    background: #f8fafc;
    color: #475569;
  }

  .ai-diff-badge {
    align-items: center;
    border-radius: 5px;
    color: var(--mq-color-text);
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    font-weight: 600;
    gap: 5px;
    line-height: 1.3;
    padding: 2px 7px;
  }

  .ai-diff-badge::before {
    border-radius: 50%;
    content: "";
    flex: none;
    height: 6px;
    width: 6px;
  }

  .ai-diff-badge.added {
    background: color-mix(
      in srgb,
      var(--mq-color-success) 16%,
      var(--mq-color-surface)
    );
  }

  .ai-diff-badge.added::before {
    background: var(--mq-color-success);
  }

  .ai-diff-badge.modified {
    background: color-mix(
      in srgb,
      var(--mq-color-accent) 16%,
      var(--mq-color-surface)
    );
  }

  .ai-diff-badge.modified::before {
    background: var(--mq-color-accent);
  }

  .ai-diff-badge.removed {
    background: color-mix(
      in srgb,
      var(--mq-color-danger) 16%,
      var(--mq-color-surface)
    );
  }

  .ai-diff-badge.removed::before {
    background: var(--mq-color-danger);
  }

  .ai-diff-entry-actions {
    display: inline-flex;
    flex: none;
    gap: 4px;
  }

  .ai-diff-btn {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: 5px;
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    font: 600 var(--_mq-font-size-tag) / 1 var(--mq-font-family);
    height: 24px;
    justify-content: center;
    padding: 0 8px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .ai-diff-btn:active {
    transform: scale(0.97);
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-diff-btn:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .ai-diff-btn.accept {
    background: var(--_mq-cta-bg);
    border-color: var(--_mq-cta-bg);
    color: var(--_mq-cta-fg);
  }

  @media (hover: hover) and (pointer: fine) {
    .ai-diff-btn.accept:hover {
      background: color-mix(in srgb, var(--_mq-cta-bg) 86%, var(--_mq-cta-fg));
    }
  }

  /* Word-level inline diff box (shared by Canvas modified text & Rewrite preview) */
  .ai-diff-text-box {
    background: var(--mq-color-surface);
    color: var(--mq-color-text);
    display: block;
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size);
    line-height: 1.6;
    overflow-wrap: anywhere;
    padding: 12px 16px;
    white-space: normal;
  }

  .ai-diff-eq,
  .ai-diff-del,
  .ai-diff-ins {
    white-space: pre-wrap;
  }

  .ai-diff-del {
    background: color-mix(
      in srgb,
      var(--mq-color-danger) 15%,
      var(--mq-color-surface)
    );
    border-radius: 3px;
    color: var(--mq-color-text);
    padding: 1px 2px;
    text-decoration: line-through;
    text-decoration-color: var(--mq-color-danger);
    text-decoration-thickness: 1px;
  }

  .ai-diff-ins {
    background: color-mix(
      in srgb,
      var(--mq-color-success) 18%,
      var(--mq-color-surface)
    );
    border-radius: 3px;
    color: var(--mq-color-text);
    padding: 1px 2px;
    text-decoration: none;
  }

  .ai-diff-summary-note {
    background: var(--mq-color-surface-muted);
    color: var(--mq-color-text-muted);
    display: block;
    font-size: var(--mq-font-size-small);
    padding: 8px 12px;
  }

  /* Hide live editable ProseMirror while showing its inline word diff to prevent double text */
  .block[data-ai-has-text-diff] > .text-block {
    display: none;
  }

  /* Phone viewport: >= 44px touch targets & compact wrapping */
  .app[data-phone] .ai-diff-ribbon-wrap {
    padding-inline: var(--mq-space-2);
    width: 100%;
  }

  .app[data-phone] .ai-diff-ribbon .text-button,
  .app[data-phone] .ai-diff-ribbon .ai-cta {
    height: 44px;
    min-width: 44px;
  }

  .app[data-phone] .ai-diff-btn {
    height: 44px;
    min-width: 44px;
    padding: 0 12px;
  }

  @media (max-width: 420px) {
    .app[data-phone] .ai-diff-ribbon {
      align-items: stretch;
      flex-direction: column;
      gap: 8px;
    }

    .app[data-phone] .ai-diff-ribbon-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      width: 100%;
    }
  }
`;

const renderRuns = (value: string) =>
  splitMergeTagRuns(value).map((part) =>
    part.isMergeTag
      ? html`<span class="ai-inline-tag">${part.text}</span>`
      : part.text
  );

/** Renders a word-level diff preserving `{{merge_tag}}` pills intact. */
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

const entryBadgeText = (entry: EditorAiDiffEntry, text: Text): string => {
  const kindLabel = text(`ai.diff.${entry.kind}`);
  if (entry.blockType) {
    return `${kindLabel} · ${blockTypeName(entry.blockType, text)}`;
  }
  if (entry.target === "row") {
    return `${kindLabel} · ${text("canvas.rowTag")}`;
  }
  return `${kindLabel} · ${text("bar.email")}`;
};

const renderEntryActions = (
  entry: EditorAiDiffEntry,
  controller: AiController,
  text: Text
) => html`
  <div class="ai-diff-entry-actions">
    <button
      aria-label=${text("ai.rejectEntryAria", { summary: entry.summary })}
      class="ai-diff-btn reject"
      data-action="ai-reject-entry"
      data-entry-id=${entry.id}
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        controller.rejectDiffEntry(entry.id, event.detail === 0);
      }}
    >
      ${text("ai.reject")}
    </button>
    <button
      aria-label=${text("ai.acceptEntryAria", { summary: entry.summary })}
      class="ai-diff-btn accept"
      data-action="ai-accept-entry"
      data-entry-id=${entry.id}
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        controller.acceptDiffEntry(entry.id, event.detail === 0);
      }}
    >
      ${text("ai.accept")}
    </button>
  </div>
`;

/** Sticky review ribbon + any email-level or unplaced diff cards above `.email`. */
export const renderAiReviewRibbon = ({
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
  const count = diff.entries.length;
  const countLabel =
    count === 1
      ? text("ai.changesCountOne")
      : text("ai.changesCountMany", { count });
  const topCards = [...emailEntries, ...unplacedEntries];
  return html`
    <div
      aria-label=${text("ai.reviewRegion")}
      class="ui ai-diff-ribbon-wrap"
      data-place=${place("aiDiffBar")}
      data-testid="ai-diff-ribbon"
      role="region"
    >
      <div class="ai-diff-ribbon">
        <div class="ai-diff-ribbon-meta">
          <span aria-hidden="true" class="ai-diff-dot"></span>
          <span>${countLabel}</span>
          <span class="ai-diff-sub">· ${text("ai.oneUndoStep")}</span>
          ${
            diff.droppedMergeTags.length > 0
              ? html`<span class="ai-diff-warn-pill"
                  >${text("ai.droppedMergeTags", {
                    tags: diff.droppedMergeTags
                      .map((tag) => `{{${tag}}}`)
                      .join(", "),
                  })}</span
                >`
              : nothing
          }
        </div>
        <div class="ai-diff-ribbon-actions">
          <button
            class="text-button ai-btn-sm"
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
      ${
        diff.applyError
          ? keyed(
              diff.applyError.id,
              html`
                <div
                  class="ai-alert"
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
      ${topCards.map(
        (entry) => html`
          <div
            class="ai-diff-email-card"
            data-ai-entry-id=${entry.id}
            data-testid="ai-diff-entry"
          >
            <div class="ai-diff-email-info">
              <span class=${`ai-diff-badge ${entry.kind}`}
                >${entryBadgeText(entry, text)}</span
              >
              <span>${entry.summary}</span>
            </div>
            ${renderEntryActions(entry, controller, text)}
          </div>
        `
      )}
    </div>
  `;
};

const renderModifiedBlockBody = (entry: EditorAiDiffEntry) => {
  if (entry.kind !== "modified") {
    return nothing;
  }
  if (entry.textDiff && entry.textDiff.length > 0) {
    return html`<div class="ui ai-diff-text-box" data-testid="ai-word-diff">
      ${renderWordDiff(entry.textDiff)}
    </div>`;
  }
  return html`<div class="ui ai-diff-summary-note">${entry.summary}</div>`;
};

/** Diff header + optional inline word-level diff or summary inside an existing Block. */
export const renderBlockDiffHeader = (
  entry: EditorAiDiffEntry,
  controller: AiController,
  text: Text
) => html`
  <div
    class="ui ai-diff-entry-bar"
    data-ai-entry-id=${entry.id}
    data-place=${place("aiDiffBar")}
    data-testid="ai-diff-entry"
    @click=${(event: MouseEvent) => event.stopPropagation()}
  >
    <span class=${`ai-diff-badge ${entry.kind}`}
      >${entryBadgeText(entry, text)}</span
    >
    ${renderEntryActions(entry, controller, text)}
  </div>
  ${renderModifiedBlockBody(entry)}
`;

/** Diff bar rendered at the top of a Modified or Removed Row. */
export const renderRowDiffHeader = (
  entry: EditorAiDiffEntry,
  controller: AiController,
  text: Text
) => html`
  <div
    class="ui ai-diff-entry-bar"
    data-ai-entry-id=${entry.id}
    data-place=${place("aiDiffBar")}
    data-testid="ai-diff-entry"
    @click=${(event: MouseEvent) => event.stopPropagation()}
  >
    <span class=${`ai-diff-badge ${entry.kind}`}
      >${entryBadgeText(entry, text)} · ${entry.summary}</span
    >
    ${renderEntryActions(entry, controller, text)}
  </div>
`;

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
  element.append(
    DOMSerializer.fromSchema(schema).serializeFragment(
      schema.nodeFromJSON(block.props.content).content
    )
  );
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

/** Renders an Added Block preview in-place inside its target Column. */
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
    <div class="ui ai-diff-entry-bar" data-place=${place("aiDiffBar")}>
      <span class="ai-diff-badge added"
        >${entryBadgeText(entry, context.text)}</span
      >
      ${renderEntryActions(entry, controller, context.text)}
    </div>
    <div
      class="ai-diff-added-preview"
      inert
      style=${styleProperties(blockLookFn(previewBlock, context.style))}
    >
      ${renderPreviewBlockBody(previewBlock, context)}
    </div>
  </div>
`;

/** Renders an Added Row preview in-place inside `.email`. */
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
    <div class="ui ai-diff-entry-bar" data-place=${place("aiDiffBar")}>
      <span class="ai-diff-badge added"
        >${entryBadgeText(entry, context.text)}</span
      >
      ${renderEntryActions(entry, controller, context.text)}
    </div>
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
