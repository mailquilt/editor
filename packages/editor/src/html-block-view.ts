import type { ApplyOptions, Block, Command } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import {
  ensureIsolatedHtmlDefined,
  preventPreviewLinkNavigation,
  sanitizePreviewHtml,
} from "./isolated-html.js";
import type { PanelApi } from "./panel-api.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { Text } from "./text.js";

/**
 * Direction A (Inline `Preview | Code` Toggle) for the HTML Block:
 * - Gated by host opt-in `allowHtmlBlock` (defaults to `false`).
 * - Always renders sanitized live HTML via `sanitizeEmailHtml(..., { allowMsoConditionals: false })`
 *   so `<script>`, event handlers, and unsafe CSS never execute on the canvas.
 * - Quiet `Preview | Code` segmented toggle on desktop, synced with the Right Inspector.
 * - Clean modal bottom sheet (`<dialog>`) on phones (`< 640px`).
 */

export type HtmlBlock = Extract<Block, { type: "html" }>;
export type HtmlViewMode = "code" | "preview";

export interface HtmlControllerHost {
  apply: (
    command: Command,
    options?: ApplyOptions
  ) => { ok: boolean } | undefined;
  focusBlock: (blockId: string) => void;
  focusCode: (blockId: string) => void;
  isAllowed: () => boolean;
  isPhone: () => boolean;
  requestUpdate: () => void;
  selectBlock: (blockId: string) => void;
}

/** Reports how many unsafe tags, attributes, or CSS rules were removed by the sanitizer. */
export const countStrippedHtmlConstructs = (raw: string): number =>
  sanitizePreviewHtml(raw).removedCount;

const syncCodeTextareaHeight = (area: HTMLTextAreaElement) => {
  const supportsFieldSizing =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("field-sizing", "content");
  if (supportsFieldSizing) {
    return;
  }
  area.style.height = "auto";
  area.style.height = `${Math.min(360, Math.max(148, area.scrollHeight))}px`;
};

export const createHtmlController = ({
  apply,
  focusBlock,
  focusCode,
  isAllowed,
  isPhone,
  requestUpdate,
  selectBlock,
}: HtmlControllerHost) => {
  let codeBlockId: string | undefined;
  let sheetBlockId: string | undefined;
  let editSession = 0;

  return {
    clear() {
      if (codeBlockId !== undefined || sheetBlockId !== undefined) {
        codeBlockId = undefined;
        sheetBlockId = undefined;
        requestUpdate();
      }
    },

    closeSheet(returnFocus: boolean) {
      const target = sheetBlockId;
      if (target === undefined) {
        return;
      }
      sheetBlockId = undefined;
      editSession += 1;
      requestUpdate();
      if (returnFocus) {
        focusBlock(target);
      }
    },

    editBlock(blockId: string) {
      if (!isAllowed()) {
        return;
      }
      selectBlock(blockId);
      editSession += 1;
      if (isPhone()) {
        sheetBlockId = blockId;
        codeBlockId = undefined;
      } else {
        codeBlockId = blockId;
        sheetBlockId = undefined;
      }
      requestUpdate();
      focusCode(blockId);
    },

    modeOf(blockId: string): HtmlViewMode {
      return isAllowed() && codeBlockId === blockId ? "code" : "preview";
    },

    onInput(blockId: string, nextHtml: string) {
      if (!isAllowed()) {
        return;
      }
      apply(
        {
          blockId,
          props: { html: nextHtml },
          type: "updateBlockProps",
        },
        { mergeKey: `html-code:${blockId}:${editSession}` }
      );
    },

    onSelectionChanged(selectedBlockId: string | undefined) {
      if (codeBlockId !== undefined && codeBlockId !== selectedBlockId) {
        codeBlockId = undefined;
        editSession += 1;
      }
      if (sheetBlockId !== undefined && sheetBlockId !== selectedBlockId) {
        sheetBlockId = undefined;
        editSession += 1;
      }
    },

    setMode(blockId: string, mode: HtmlViewMode, returnFocus = false) {
      if (!isAllowed()) {
        return;
      }
      if (mode === "code") {
        this.editBlock(blockId);
        return;
      }
      if (codeBlockId === blockId) {
        codeBlockId = undefined;
        editSession += 1;
        requestUpdate();
        if (returnFocus) {
          focusBlock(blockId);
        }
      }
    },

    get sheetBlockId() {
      return isAllowed() ? sheetBlockId : undefined;
    },
  };
};

export type HtmlController = ReturnType<typeof createHtmlController>;

export const htmlBlockStyles = css`
  .html-canvas-wrap {
    position: relative;
  }

  .html-empty-slot {
    align-items: center;
    background: color-mix(in srgb, var(--mq-color-stand-in) 22%, white);
    border: 1.5px dashed
      color-mix(in srgb, var(--mq-color-on-stand-in) 34%, transparent);
    border-radius: var(--mq-radius);
    color: var(--mq-color-on-stand-in);
    display: flex;
    flex-direction: column;
    font:
      400 13px / 1.45 var(--mq-font-family),
      sans-serif;
    gap: 6px;
    justify-content: center;
    padding: 20px 16px;
    text-align: center;
  }

  .html-empty-slot .icon {
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 75%, transparent);
    height: 22px;
    width: 22px;
  }

  .html-empty-slot b {
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 45%, black);
    font-size: 14px;
    font-weight: 600;
  }

  .html-empty-slot span {
    max-width: 38ch;
  }

  .html-empty-slot .text-button {
    align-items: center;
    background: #ffffff;
    border-color: color-mix(
      in srgb,
      var(--mq-color-on-stand-in) 34%,
      transparent
    );
    box-shadow: 0 1px 2px rgb(0 0 0 / 5%);
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 45%, black);
    display: inline-flex;
    gap: 6px;
    margin-block-start: 6px;
  }

  @media (hover: hover) and (pointer: fine) {
    .html-empty-slot .text-button:hover {
      background: color-mix(in srgb, var(--mq-color-stand-in) 40%, white);
      border-color: color-mix(
        in srgb,
        var(--mq-color-on-stand-in) 48%,
        transparent
      );
    }
  }

  .html-empty-slot .text-button .icon {
    color: currentColor;
    height: 14px;
    width: 14px;
  }

  .html-mode-pill {
    inset-block-start: 6px;
    inset-inline-end: 6px;
    position: absolute;
    z-index: var(--_mq-layer-block-tools);
  }

  .html-mode-pill .segments {
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow-small);
    padding: 2px;
  }

  .html-mode-pill .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    font-size: var(--mq-font-size-small);
    gap: 4px;
    height: 26px;
    padding: 0 8px;
  }

  .html-mode-pill .segment .icon {
    height: 13px;
    width: 13px;
  }

  .html-code-card {
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius);
    display: block;
    overflow: hidden;
    position: relative;
    transition: border-color 140ms ease;
  }

  .html-code-card:focus-within {
    border-color: transparent;
  }

  .html-code-card:focus-within::after {
    border-radius: inherit;
    box-shadow: inset 0 0 0 2px var(--mq-color-accent);
    content: "";
    inset: 0;
    pointer-events: none;
    position: absolute;
  }

  .html-code-head {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border-block-end: 1px solid var(--mq-color-border);
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
    padding-block: 6px;
    padding-inline: 12px 8px;
  }

  .html-code-title {
    align-items: center;
    color: var(--mq-color-text);
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    gap: 6px;
  }

  .html-code-title .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    width: 14px;
  }

  .html-code-head .segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
  }

  .html-code-head .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    flex: none;
    font-size: var(--mq-font-size-small);
    gap: 4px;
    height: 26px;
    padding: 0 8px;
  }

  .html-code-head .segment .icon {
    height: 13px;
    width: 13px;
  }

  .html-code-textarea {
    background: var(--mq-color-surface);
    border: 0;
    color: var(--mq-color-text);
    color-scheme: var(--mq-color-scheme);
    display: block;
    field-sizing: content;
    font: 400 var(--_mq-font-size-code) / 1.55 var(--_mq-font-family-code);
    max-height: 360px;
    min-height: 148px;
    outline: none;
    overflow-y: auto;
    padding: 12px;
    resize: none;
    scroll-padding-block: 12px;
    tab-size: 2;
    width: 100%;
  }

  .html-code-textarea:focus-visible {
    outline: none;
  }

  .html-code-textarea::placeholder {
    color: var(--mq-color-text-muted);
  }

  .app[data-phone] .html-code-textarea {
    font-size: 16px;
    min-height: 220px;
  }

  .html-code-foot {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border-block-start: 1px solid var(--mq-color-border);
    color: var(--mq-color-text-muted);
    display: flex;
    flex-wrap: wrap;
    font-size: var(--_mq-font-size-tag);
    gap: 6px 12px;
    justify-content: space-between;
    padding: 7px 12px;
  }

  .html-sanitized-pill {
    background: var(--mq-color-surface-hover);
    border: 1px solid var(--mq-color-border);
    border-radius: 999px;
    color: var(--mq-color-text);
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
    padding: 2px 8px;
  }

  .html-ins-notice {
    align-items: flex-start;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    line-height: 1.45;
    padding: 10px 12px;
  }

  .html-ins-notice .icon {
    color: var(--mq-color-text-muted);
    flex: none;
    height: 15px;
    margin-block-start: 2px;
    width: 15px;
  }

  .html-sheet-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .html-sheet-body .html-code-textarea {
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
  }

  .html-sheet-body .html-code-foot {
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
  }
`;

export interface HtmlDrawContext {
  allowHtmlBlock: boolean;
  block: HtmlBlock;
  controller: HtmlController | undefined;
  lang: string;
  phone: boolean;
  selected: boolean;
  text: Text;
}

const renderModeSwitch = (
  blockId: string,
  mode: HtmlViewMode,
  controller: HtmlController,
  text: Text
) => html`
  <div
    aria-label=${text("html.mode")}
    class="segments"
    data-testid="html-mode-switch"
    role="group"
  >
    <button
      aria-pressed=${mode === "preview" ? "true" : "false"}
      class="segment"
      data-action="html-mode-preview"
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        controller.setMode(blockId, "preview");
      }}
    >
      ${ICONS.eye}<span>${text("html.preview")}</span>
    </button>
    <button
      aria-pressed=${mode === "code" ? "true" : "false"}
      class="segment"
      data-action="html-mode-code"
      type="button"
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        controller.setMode(blockId, "code");
      }}
    >
      ${ICONS.code}<span>${text("html.code")}</span>
    </button>
  </div>
`;

export const renderHtmlCanvas = ({
  allowHtmlBlock,
  block,
  controller,
  lang,
  phone,
  selected,
  text,
}: HtmlDrawContext) => {
  const rawHtml = block.props.html;
  const { html: sanitized, removedCount: stripped } =
    sanitizePreviewHtml(rawHtml);
  const mode = controller?.modeOf(block.id) ?? "preview";

  if (allowHtmlBlock && controller && selected && mode === "code" && !phone) {
    return html`
      <div
        class="padded-block html-canvas-wrap"
        data-testid="html-block"
        @click=${(event: MouseEvent) => event.stopPropagation()}
      >
        <div class="ui html-code-card" data-testid="html-code-editor">
          <div class="html-code-head">
            <span class="html-code-title"
              >${ICONS.code}${text("block.html")}</span
            >
            ${renderModeSwitch(block.id, "code", controller, text)}
          </div>
          <textarea
            aria-label=${text("html.codeLabel")}
            class="html-code-textarea thin-scrollbar"
            data-block-id=${block.id}
            data-place=${place("htmlCode")}
            data-testid="html-code-textarea"
            placeholder=${text("html.codePlaceholder")}
            spellcheck="false"
            .value=${live(rawHtml)}
            @input=${(event: InputEvent) => {
              const area = event.currentTarget as HTMLTextAreaElement;
              syncCodeTextareaHeight(area);
              controller.onInput(block.id, area.value);
            }}
            @keydown=${(event: KeyboardEvent) => {
              if (event.isComposing) {
                return;
              }
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                controller.setMode(block.id, "preview", true);
              }
            }}
          ></textarea>
          <div class="html-code-foot">
            <span>${text("html.footer")}</span>
            <span>${text("html.mergeTagsSupported")}</span>
            ${
              stripped > 0
                ? html`<span
                    class="html-sanitized-pill"
                    data-testid="html-sanitized-pill"
                  >
                    ${
                      stripped === 1
                        ? text("html.sanitizedRemovedOne")
                        : text("html.sanitizedRemovedMany", { count: stripped })
                    }
                  </span>`
                : nothing
            }
          </div>
        </div>
      </div>
    `;
  }

  if (sanitized.trim() === "") {
    return html`
      <div
        class="padded-block html-canvas-wrap"
        data-testid="html-block"
        @dblclick=${(event: MouseEvent) => {
          if (allowHtmlBlock && controller) {
            event.stopPropagation();
            controller.editBlock(block.id);
          }
        }}
      >
        <div class="ui html-empty-slot" data-testid="html-empty-slot">
          ${ICONS.code}
          <b>${text("html.addTitle")}</b>
          <span>${text("html.addHint")}</span>
          ${
            allowHtmlBlock && controller
              ? html`<button
                  class="text-button"
                  data-action="html-edit"
                  data-place=${place("controls")}
                  type="button"
                  @click=${(event: MouseEvent) => {
                    event.stopPropagation();
                    controller.editBlock(block.id);
                  }}
                >
                  ${ICONS.code}<span>${text("html.edit")}</span>
                </button>`
              : nothing
          }
        </div>
      </div>
    `;
  }

  ensureIsolatedHtmlDefined();
  return html`
    <div
      class="padded-block html-canvas-wrap"
      data-testid="html-block"
      @auxclick=${preventPreviewLinkNavigation}
      @click=${preventPreviewLinkNavigation}
      @dblclick=${(event: MouseEvent) => {
        if (allowHtmlBlock && controller) {
          event.stopPropagation();
          controller.editBlock(block.id);
        }
      }}
    >
      <div data-testid="html-preview" lang=${lang}>
        <mq-isolated-html .markup=${sanitized}></mq-isolated-html>
      </div>
      ${
        selected && allowHtmlBlock && controller && !phone
          ? html`<div
              class="ui html-mode-pill"
              data-place=${place("controls")}
              @click=${(event: MouseEvent) => event.stopPropagation()}
            >
              ${renderModeSwitch(block.id, "preview", controller, text)}
            </div>`
          : nothing
      }
    </div>
  `;
};

/** Renders the HTML Block Inspector section (read-only notice when `allowHtmlBlock` is false). */
export const renderHtmlInspector = (block: HtmlBlock, api: PanelApi) => {
  const { allowHtmlBlock, htmlBlock, phone, text } = api;
  if (!allowHtmlBlock) {
    return html`
      <div class="ins-section" data-testid="html-inspector">
        <div class="html-ins-notice" data-testid="html-disabled-notice">
          ${ICONS.info}
          <span>${text("html.disabledNote")}</span>
        </div>
      </div>
    `;
  }
  const mode = htmlBlock?.modeOf(block.id) ?? "preview";
  const renderInspectorControl = () => {
    if (!htmlBlock) {
      return nothing;
    }
    if (phone) {
      return html`<button
        aria-haspopup="dialog"
        class="text-button"
        data-action="html-open-sheet"
        type="button"
        @click=${() => {
          api.closeMore(false);
          htmlBlock.editBlock(block.id);
        }}
      >
        ${text("html.edit")}
      </button>`;
    }
    return renderModeSwitch(block.id, mode, htmlBlock, text);
  };
  return html`
    <div
      class="settings"
      data-place=${place("settings")}
      data-testid="html-inspector"
    >
      <div class="section">
        <fieldset>
          <legend>${text("block.html")}</legend>
          ${renderInspectorControl()}
          <p class="description">
            ${text(phone ? "html.inspectorHintPhone" : "html.inspectorHint")}
          </p>
        </fieldset>
      </div>
    </div>
  `;
};

/** Renders the phone modal sheet for editing an HTML Block's code (< 640px). */
export const renderHtmlPhoneSheet = (
  block: HtmlBlock | undefined,
  controller: HtmlController,
  text: Text
) => {
  if (!block) {
    return nothing;
  }
  const rawHtml = block.props.html;
  const { removedCount: stripped } = sanitizePreviewHtml(rawHtml);
  return renderSheet({
    body: html`
      <div class="html-sheet-body">
        <textarea
          aria-label=${text("html.codeLabel")}
          class="html-code-textarea thin-scrollbar"
          data-block-id=${block.id}
          data-place=${place("htmlCode")}
          data-testid="html-code-textarea"
          placeholder=${text("html.codePlaceholder")}
          spellcheck="false"
          .value=${live(rawHtml)}
          @input=${(event: InputEvent) =>
            controller.onInput(
              block.id,
              (event.currentTarget as HTMLTextAreaElement).value
            )}
        ></textarea>
        <div class="html-code-foot">
          <span>${text("html.footer")}</span>
          <span>${text("html.mergeTagsSupported")}</span>
          ${
            stripped > 0
              ? html`<span class="html-sanitized-pill">
                  ${
                    stripped === 1
                      ? text("html.sanitizedRemovedOne")
                      : text("html.sanitizedRemovedMany", { count: stripped })
                  }
                </span>`
              : nothing
          }
        </div>
      </div>
    `,
    className: "html-code-sheet",
    head: renderSheetHead(
      {
        done: () => controller.closeSheet(true),
        title: text("html.edit"),
        titleId: "html-sheet-title",
      },
      text
    ),
    labelledBy: "html-sheet-title",
    onClose: () => controller.closeSheet(true),
    sheetPlace: "htmlSheet",
    testId: "html-code-sheet",
  });
};
