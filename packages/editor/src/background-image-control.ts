import type {
  ApplyOptions,
  ApplyResult,
  BackgroundImage,
  BackgroundImagePosition,
  BackgroundImageRepeat,
  BackgroundImageSize,
  BlocksDocument,
  Command,
} from "@mailquilt/core";
import { BACKGROUND_IMAGE_DEFAULTS, MERGE_TAG } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";

import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import type { PanelApi } from "./panel-api.js";
import { locateColumn, locateRow } from "./positions.js";
import { renderFieldInfoTip } from "./settings-panel.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

/**
 * Direction A (Compact Expansion + 3×3 Focal Grid) for Row & Column Background Images:
 * - Lives directly inside the Row or Column Inspector below Background Color.
 * - Unset: quiet 1-line `Image` + `Choose image` trigger (opens `pickImage` / `media`
 *   when configured, or reveals a compact inline URL + Upload row).
 * - Set: compact 38×38 thumbnail strip with filename/URL, "Outlook VML included",
 *   Replace/Remove buttons, and expands Size (Cover/Contain/Auto), 3×3 9-point
 *   focal grid (`radiogroup` with arrow-key navigation), Repeat dropdown, and
 *   the fallback color hint.
 */

export const FOCAL_POSITIONS: readonly {
  readonly labelId: StringId;
  readonly value: BackgroundImagePosition;
}[] = [
  { labelId: "bgImage.pos.topLeft", value: "top left" },
  { labelId: "bgImage.pos.topCenter", value: "top center" },
  { labelId: "bgImage.pos.topRight", value: "top right" },
  { labelId: "bgImage.pos.centerLeft", value: "center left" },
  { labelId: "bgImage.pos.center", value: "center" },
  { labelId: "bgImage.pos.centerRight", value: "center right" },
  { labelId: "bgImage.pos.bottomLeft", value: "bottom left" },
  { labelId: "bgImage.pos.bottomCenter", value: "bottom center" },
  { labelId: "bgImage.pos.bottomRight", value: "bottom right" },
];

const SIZE_OPTIONS: readonly {
  readonly labelId: StringId;
  readonly value: BackgroundImageSize;
}[] = [
  { labelId: "bgImage.sizeCover", value: "cover" },
  { labelId: "bgImage.sizeContain", value: "contain" },
  { labelId: "bgImage.sizeAuto", value: "auto" },
];

const REPEAT_OPTIONS: readonly {
  readonly labelId: StringId;
  readonly value: BackgroundImageRepeat;
}[] = [
  { labelId: "bgImage.repeatNone", value: "no-repeat" },
  { labelId: "bgImage.repeatAll", value: "repeat" },
  { labelId: "bgImage.repeatX", value: "repeat-x" },
  { labelId: "bgImage.repeatY", value: "repeat-y" },
];

export type BackgroundTarget =
  | { kind: "column"; id: string; backgroundImage: BackgroundImage | undefined }
  | { kind: "row"; id: string; backgroundImage: BackgroundImage | undefined };

/** Extracts a concise filename or hostname/path label for the thumbnail strip. */
export const backgroundImageLabel = (url: string): string => {
  const trimmed = url.trim();
  if (MERGE_TAG.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const segment = parsed.pathname.split("/").findLast(Boolean);
    return segment ? decodeURIComponent(segment) : parsed.hostname;
  } catch {
    return trimmed;
  }
};

export interface BackgroundImageControllerHost {
  apply: (command: Command, options?: ApplyOptions) => ApplyResult | undefined;
  email?: () => BlocksDocument | undefined;
  focusChoose?: (targetId: string) => void;
  requestUpdate: () => void;
  say?: (words: string) => void;
  text?: Text;
}

interface UrlEditorState {
  draft: string;
  error: boolean;
  refusals: number;
  targetId: string;
}

interface UploadErrorState {
  message: string;
  refusals: number;
  targetId: string;
}

export const createBackgroundImageController = ({
  apply,
  email,
  focusChoose,
  requestUpdate,
  say,
  text,
}: BackgroundImageControllerHost) => {
  let urlEditor: UrlEditorState | undefined;
  let uploadError: UploadErrorState | undefined;
  const failedThumbs = new Set<string>();

  const updateTarget = (
    target: Pick<BackgroundTarget, "id" | "kind">,
    next: BackgroundImage | null,
    options?: ApplyOptions
  ): ApplyResult | undefined =>
    target.kind === "row"
      ? apply(
          {
            props: { backgroundImage: next },
            rowId: target.id,
            type: "updateRowProps",
          },
          options
        )
      : apply(
          {
            columnId: target.id,
            props: { backgroundImage: next },
            type: "updateColumnProps",
          },
          options
        );

  const commitWithBackground = (
    target: BackgroundTarget,
    rawUrl: string
  ): boolean => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      urlEditor = {
        draft: trimmed,
        error: true,
        refusals: (urlEditor?.refusals ?? 0) + 1,
        targetId: target.id,
      };
      requestUpdate();
      return false;
    }
    const next: BackgroundImage = target.backgroundImage
      ? { ...target.backgroundImage, url: trimmed }
      : {
          position: BACKGROUND_IMAGE_DEFAULTS.position,
          repeat: BACKGROUND_IMAGE_DEFAULTS.repeat,
          size: BACKGROUND_IMAGE_DEFAULTS.size,
          url: trimmed,
        };
    const result = updateTarget(target, next);
    if (result?.ok || result?.code === "unchanged") {
      urlEditor = undefined;
      uploadError = undefined;
      failedThumbs.delete(trimmed);
      requestUpdate();
      return true;
    }
    urlEditor = {
      draft: rawUrl,
      error: true,
      refusals: (urlEditor?.refusals ?? 0) + 1,
      targetId: target.id,
    };
    requestUpdate();
    return false;
  };

  return {
    clear() {
      failedThumbs.clear();
      if (urlEditor !== undefined || uploadError !== undefined) {
        urlEditor = undefined;
        uploadError = undefined;
        requestUpdate();
      }
    },

    closeUrlEditor() {
      if (urlEditor !== undefined) {
        urlEditor = undefined;
        requestUpdate();
      }
    },

    commitUrl(target: BackgroundTarget, rawUrl: string): boolean {
      return commitWithBackground(target, rawUrl);
    },

    /**
     * Commits an uploaded or picked background URL against fresh live props from
     * the current document, preventing async callbacks from reverting edits made
     * while the upload was in flight.
     */
    commitUrlById(
      kind: "column" | "row",
      targetId: string,
      rawUrl: string
    ): boolean {
      const doc = email?.();
      if (!doc) {
        return false;
      }
      const existing =
        kind === "row"
          ? locateRow(doc, targetId)?.row
          : locateColumn(doc, targetId)?.column;
      if (!existing) {
        return false;
      }
      const freshTarget: BackgroundTarget =
        kind === "row"
          ? {
              backgroundImage: existing.props.backgroundImage,
              id: targetId,
              kind: "row",
            }
          : {
              backgroundImage: existing.props.backgroundImage,
              id: targetId,
              kind: "column",
            };
      return commitWithBackground(freshTarget, rawUrl);
    },

    failUpload(targetId: string, message: string) {
      uploadError = {
        message,
        refusals:
          uploadError?.targetId === targetId ? uploadError.refusals + 1 : 1,
        targetId,
      };
      requestUpdate();
    },

    isThumbFailed(url: string) {
      return failedThumbs.has(url);
    },

    isUrlEditorOpen(targetId: string) {
      return urlEditor?.targetId === targetId;
    },

    markThumbFailed(url: string) {
      if (!failedThumbs.has(url)) {
        failedThumbs.add(url);
        requestUpdate();
      }
    },

    onSelectionChanged(selectedId: string | undefined) {
      if (urlEditor && urlEditor.targetId !== selectedId) {
        urlEditor = undefined;
      }
      if (uploadError && uploadError.targetId !== selectedId) {
        uploadError = undefined;
      }
    },

    openUrlEditor(targetId: string, initialUrl = "") {
      uploadError = undefined;
      urlEditor = {
        draft: initialUrl,
        error: false,
        refusals: 0,
        targetId,
      };
      requestUpdate();
    },

    remove(target: BackgroundTarget) {
      urlEditor = undefined;
      uploadError = undefined;
      if (updateTarget(target, null)?.ok) {
        say?.(text ? text("bgImage.removed") : "Background image removed.");
        focusChoose?.(target.id);
      }
      requestUpdate();
    },

    setDraft(targetId: string, draft: string) {
      if (urlEditor && urlEditor.targetId === targetId) {
        urlEditor = { ...urlEditor, draft };
      }
    },

    updateField<Key extends "position" | "repeat" | "size">(
      target: BackgroundTarget,
      key: Key,
      value: NonNullable<BackgroundImage[Key]>,
      options?: ApplyOptions
    ) {
      if (!target.backgroundImage) {
        return;
      }
      updateTarget(
        target,
        { ...target.backgroundImage, [key]: value },
        options
      );
      requestUpdate();
    },

    uploadErrorOf(targetId: string): UploadErrorState | undefined {
      return uploadError?.targetId === targetId ? uploadError : undefined;
    },

    urlEditorOf(targetId: string): UrlEditorState | undefined {
      return urlEditor?.targetId === targetId ? urlEditor : undefined;
    },
  };
};

export type BackgroundImageController = ReturnType<
  typeof createBackgroundImageController
>;

export const backgroundImageStyles = css`
  .bg-img-block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bg-img-unset {
    align-items: center;
    display: grid;
    gap: 6px var(--_mq-ins-col-gap);
    grid-template-columns: minmax(0, 1fr) var(--_mq-ins-ctrl-w);
  }

  .app[data-phone] .bg-img-unset {
    grid-template-columns: minmax(0, 1fr) minmax(156px, 54%);
  }

  .bg-img-choose-btn {
    align-items: center;
    display: inline-flex;
    gap: 6px;
    height: var(--_mq-ctrl-h-input);
    justify-content: center;
    padding: 0 10px;
    white-space: nowrap;
    width: 100%;
  }

  .app[data-phone] .bg-img-choose-btn {
    height: 40px;
  }

  .bg-img-panel .segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
  }

  .bg-img-panel .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    height: calc(var(--_mq-ctrl-h-input, 30px) - 4px);
  }

  .app[data-phone] .bg-img-panel .segment {
    height: 36px;
  }

  .bg-img-choose-btn[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-accent-strong);
  }

  @media (forced-colors: active) {
    .bg-img-choose-btn[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .bg-img-choose-btn .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  .bg-img-url-form {
    --_mq-surface-well: var(--_mq-surface-well-nested);
    background: color-mix(
      in srgb,
      var(--mq-color-surface-muted) 65%,
      var(--mq-color-surface)
    );
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: var(--mq-space-2);
    transition: opacity var(--_mq-dur-pop) var(--_mq-ease-out);

    @starting-style {
      opacity: 0;
    }
  }

  .bg-img-url-row {
    display: flex;
    gap: 6px;
  }

  .bg-img-url-row input {
    flex: 1;
    min-width: 0;
  }

  .bg-img-strip {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    display: flex;
    gap: 10px;
    padding-block: 6px;
    padding-inline: 8px 6px;
  }

  .bg-img-thumb {
    align-items: center;
    background: var(--mq-color-surface-hover);
    border: 1px solid var(--mq-color-border);
    border-radius: calc(var(--mq-radius-small) - 2px);
    color: var(--mq-color-text-muted);
    display: flex;
    flex: none;
    height: 40px;
    justify-content: center;
    overflow: hidden;
    width: 40px;
  }

  .bg-img-thumb img {
    display: block;
    height: 100%;
    object-fit: cover;
    width: 100%;
  }

  .bg-img-meta {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .bg-img-name {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bg-img-sub {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    gap: 4px;
    line-height: 1.3;
    white-space: nowrap;
  }

  .bg-img-acts {
    display: inline-flex;
    flex: none;
    gap: 2px;
  }

  /* Tactile 3×3 9-point focal grid */
  .bg-img-pos-row {
    align-items: flex-start;
    display: flex;
    gap: var(--mq-space-3);
    justify-content: space-between;
  }

  .bg-img-pos-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-block-start: 4px;
  }

  .bg-img-pos-val {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .focal-grid {
    background: var(--_mq-segments-track);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    direction: ltr;
    display: grid;
    gap: 3px;
    grid-template-columns: repeat(3, 24px);
    grid-template-rows: repeat(3, 24px);
    padding: 4px;
  }

  .app[data-phone] .focal-grid {
    gap: 4px;
    grid-template-columns: repeat(3, 30px);
    grid-template-rows: repeat(3, 30px);
    padding: 5px;
  }

  .focal-dot {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: calc(var(--mq-radius-small) - 3px);
    cursor: pointer;
    display: flex;
    height: 100%;
    justify-content: center;
    padding: 0;
    transition: background-color 140ms ease;
    width: 100%;
  }

  .focal-dot::before {
    background: var(--mq-color-border-strong);
    border-radius: 50%;
    content: "";
    height: 6px;
    transition:
      background-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 6px;
  }

  @media (hover: hover) and (pointer: fine) {
    .focal-dot:hover {
      background: var(--mq-color-surface-hover);
    }

    .focal-dot:hover::before {
      background: var(--mq-color-text);
    }
  }

  .focal-dot[aria-checked="true"] {
    background: var(--_mq-segment-chosen);
    box-shadow: var(--_mq-segment-chosen-shadow);
  }

  .focal-dot[aria-checked="true"]::before {
    background: var(--mq-color-text);
    transform: scale(1.25);
  }

  @media (forced-colors: active) {
    .focal-dot[aria-checked="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    .focal-dot::before {
      background: CanvasText;
      forced-color-adjust: none;
    }
  }
`;

const onFocalKeydown = (
  index: number,
  target: BackgroundTarget,
  controller: BackgroundImageController,
  event: KeyboardEvent
) => {
  const row = Math.floor(index / 3);
  const col = index % 3;
  let nextRow = row;
  let nextCol = col;
  switch (event.key) {
    case "ArrowUp": {
      nextRow = (row + 2) % 3;
      break;
    }
    case "ArrowDown": {
      nextRow = (row + 1) % 3;
      break;
    }
    case "ArrowLeft": {
      nextCol = (col + 2) % 3;
      break;
    }
    case "ArrowRight": {
      nextCol = (col + 1) % 3;
      break;
    }
    case "Home": {
      nextRow = 0;
      nextCol = 0;
      break;
    }
    case "End": {
      nextRow = 2;
      nextCol = 2;
      break;
    }
    default: {
      return;
    }
  }
  event.preventDefault();
  event.stopPropagation();
  const nextIndex = nextRow * 3 + nextCol;
  const nextPos = FOCAL_POSITIONS[nextIndex];
  if (!nextPos) {
    return;
  }
  controller.updateField(target, "position", nextPos.value, {
    mergeKey: `bg-position-${target.id}`,
  });
  const grid = (event.currentTarget as HTMLElement).closest(".focal-grid");
  const buttons = grid?.querySelectorAll<HTMLElement>('[role="radio"]');
  buttons?.[nextIndex]?.focus();
};

const renderUrlEditor = (
  target: BackgroundTarget,
  editor: UrlEditorState,
  controller: BackgroundImageController,
  api: PanelApi
) => {
  const { text } = api;
  const inputId = `bg-img-url-${target.id}`;
  const errorId = `${inputId}-error`;
  return html`
    <div class="bg-img-url-form" data-testid="bg-image-url-form">
      <div class="bg-img-url-row">
        <input
          aria-describedby=${editor.error ? errorId : nothing}
          aria-invalid=${editor.error ? "true" : "false"}
          aria-label=${text("bgImage.label")}
          data-testid="bg-image-url-input"
          id=${inputId}
          placeholder=${text("bgImage.urlPlaceholder")}
          spellcheck="false"
          type="text"
          .value=${live(editor.draft)}
          @input=${(event: InputEvent) =>
            controller.setDraft(
              target.id,
              (event.currentTarget as HTMLInputElement).value
            )}
          @keydown=${(event: KeyboardEvent) => {
            if (event.isComposing) {
              return;
            }
            if (event.key === "Enter") {
              event.preventDefault();
              controller.commitUrl(
                target,
                (event.currentTarget as HTMLInputElement).value
              );
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              controller.closeUrlEditor();
            }
          }}
        />
        <button
          class="text-button primary"
          data-action="bg-image-apply"
          type="button"
          @click=${(event: MouseEvent) => {
            const form = (event.currentTarget as HTMLElement).closest(
              ".bg-img-url-form"
            );
            const input =
              form?.querySelector<HTMLInputElement>("input[type='text']");
            controller.commitUrl(target, input?.value ?? editor.draft);
          }}
        >
          ${text("bgImage.apply")}
        </button>
      </div>
      ${
        api.uploadAsset
          ? html`<div>
              <button
                class="text-button bg-img-choose-btn"
                data-action="bg-image-upload"
                type="button"
                @click=${(event: MouseEvent) => {
                  const input = (event.currentTarget as HTMLElement)
                    .nextElementSibling;
                  if (input instanceof HTMLInputElement) {
                    input.click();
                  }
                }}
              >
                ${ICONS.export}<span>${text("bar.uploadImage")}</span>
              </button>
              <input
                accept="image/*"
                hidden
                type="file"
                @change=${(event: Event) => {
                  const input = event.currentTarget as HTMLInputElement;
                  const [file] = input.files ?? [];
                  input.value = "";
                  if (file) {
                    const { id: targetId, kind } = target;
                    api.uploadAsset?.(
                      file,
                      (url) => {
                        controller.commitUrlById(kind, targetId, url);
                      },
                      (message) => {
                        controller.failUpload(targetId, message);
                      }
                    );
                  }
                }}
              />
            </div>`
          : nothing
      }
      ${
        editor.error
          ? keyed(
              editor.refusals,
              html`<p class="error" id=${errorId} role="alert">
                ${text("invalid.imageUrl")}
              </p>`
            )
          : nothing
      }
    </div>
  `;
};

const openPickerOrUrl = (
  target: BackgroundTarget,
  controller: BackgroundImageController,
  api: PanelApi,
  opener: HTMLElement,
  fromKeyboard: boolean
) => {
  if (api.pickImageAsset) {
    const { id: targetId, kind } = target;
    api.pickImageAsset({
      currentSrc: target.backgroundImage?.url,
      fromKeyboard,
      onPicked: (url) => controller.commitUrlById(kind, targetId, url),
      opener,
      targetId,
    });
    return;
  }
  if (controller.isUrlEditorOpen(target.id)) {
    controller.closeUrlEditor();
  } else {
    controller.openUrlEditor(target.id, target.backgroundImage?.url ?? "");
  }
};

/** Renders the Background Image section inside Row or Column Inspector. */
export const renderBackgroundImageControl = (
  target: BackgroundTarget,
  api: PanelApi
) => {
  const controller = api.backgroundImage;
  if (!controller) {
    return nothing;
  }
  const { text } = api;
  const bg = target.backgroundImage;
  const urlEditor = controller.urlEditorOf(target.id);
  const uploadErr = controller.uploadErrorOf(target.id);
  const uploadErrorEl = uploadErr
    ? keyed(
        uploadErr.refusals,
        html`<p class="error" data-testid="bg-image-upload-error" role="alert">
          ${uploadErr.message}
        </p>`
      )
    : nothing;

  if (!bg) {
    return html`
      <div
        class="bg-img-block"
        data-place=${place("settings")}
        data-testid="bg-image-control"
      >
        <div class="bg-img-unset">
          <span class="ins-prop-lbl">${text("bgImage.short")}</span>
          <button
            aria-expanded=${urlEditor ? "true" : "false"}
            aria-haspopup=${api.mediaPickerMode === "library" ? "dialog" : nothing}
            class="text-button bg-img-choose-btn"
            data-action="bg-image-choose"
            data-target-id=${target.id}
            type="button"
            @click=${(event: MouseEvent) =>
              openPickerOrUrl(
                target,
                controller,
                api,
                event.currentTarget as HTMLElement,
                event.detail === 0
              )}
          >
            ${ICONS.image}<span>${text("bgImage.choose")}</span>
          </button>
        </div>
        ${
          urlEditor
            ? renderUrlEditor(target, urlEditor, controller, api)
            : nothing
        }
        ${uploadErrorEl}
      </div>
    `;
  }

  const size = bg.size ?? BACKGROUND_IMAGE_DEFAULTS.size;
  const position = bg.position ?? BACKGROUND_IMAGE_DEFAULTS.position;
  const repeat = bg.repeat ?? BACKGROUND_IMAGE_DEFAULTS.repeat;
  const positionEntry =
    FOCAL_POSITIONS.find((item) => item.value === position) ??
    FOCAL_POSITIONS[4];
  const isTag = MERGE_TAG.test(bg.url);
  const thumbFailed = controller.isThumbFailed(bg.url);
  const repeatId = `bg-img-repeat-${target.id}`;

  return html`
    <div
      class="bg-img-block"
      data-place=${place("settings")}
      data-testid="bg-image-control"
    >
      <div class="bg-img-strip" data-testid="bg-image-strip">
        <div class="bg-img-thumb" ?data-failed=${thumbFailed}>
          ${
            isTag || thumbFailed
              ? ICONS.image
              : html`<img
                  alt=""
                  draggable="false"
                  src=${bg.url}
                  @error=${() => controller.markThumbFailed(bg.url)}
                />`
          }
        </div>
        <div class="bg-img-meta">
          <span class="bg-img-name" title=${bg.url}
            >${backgroundImageLabel(bg.url)}</span
          >
          <span class="bg-img-sub"
            >${text("bgImage.vmlIncluded")}${renderFieldInfoTip(
              text("bgImage.label"),
              text("bgImage.fallbackHint"),
              false,
              text
            )}</span
          >
          <span class="visually-hidden" id="bg-img-fallback-hint"
            >${text("bgImage.fallbackHint")}</span
          >
        </div>
        <div class="bg-img-acts">
          <button
            aria-describedby="bg-img-fallback-hint"
            aria-label=${text("bgImage.replace")}
            class="icon-button"
            data-action="bg-image-replace"
            data-tooltip=${text("bgImage.replace")}
            type="button"
            @click=${(event: MouseEvent) =>
              openPickerOrUrl(
                target,
                controller,
                api,
                event.currentTarget as HTMLElement,
                event.detail === 0
              )}
          >
            ${ICONS.image}
          </button>
          <button
            aria-label=${text("bgImage.remove")}
            class="icon-button danger"
            data-action="bg-image-remove"
            data-tooltip=${text("bgImage.remove")}
            type="button"
            @click=${() => controller.remove(target)}
          >
            ${ICONS.delete}
          </button>
        </div>
      </div>

      ${
        urlEditor
          ? renderUrlEditor(target, urlEditor, controller, api)
          : nothing
      }
      ${uploadErrorEl}

      <div class="field">
        <span class="list-label">${text("bgImage.size")}</span>
        <div
          aria-label=${text("bgImage.size")}
          class="segments"
          data-testid="bg-image-size"
          role="group"
        >
          ${SIZE_OPTIONS.map(
            (opt) => html`
              <button
                aria-pressed=${opt.value === size ? "true" : "false"}
                class="segment"
                data-action=${`bg-size-${opt.value}`}
                type="button"
                @click=${() => controller.updateField(target, "size", opt.value)}
              >
                ${text(opt.labelId)}
              </button>
            `
          )}
        </div>
      </div>

      <div class="bg-img-pos-row">
        <div class="bg-img-pos-meta">
          <span class="list-label">${text("bgImage.position")}</span>
          <span class="bg-img-pos-val" data-testid="bg-image-pos-label"
            >${positionEntry ? text(positionEntry.labelId) : position}</span
          >
        </div>
        <div
          aria-label=${text("bgImage.position")}
          class="focal-grid"
          data-testid="bg-image-focal-grid"
          role="radiogroup"
        >
          ${FOCAL_POSITIONS.map((item, index) => {
            const checked = item.value === position;
            const posLabel = text(item.labelId);
            return html`
              <button
                aria-checked=${checked ? "true" : "false"}
                aria-label=${posLabel}
                class="focal-dot"
                data-pos=${item.value}
                data-tooltip=${posLabel}
                role="radio"
                tabindex=${checked ? "0" : "-1"}
                type="button"
                @click=${() =>
                  controller.updateField(target, "position", item.value)}
                @keydown=${(event: KeyboardEvent) =>
                  onFocalKeydown(index, target, controller, event)}
              ></button>
            `;
          })}
        </div>
      </div>

      <div class="field inline">
        <label for=${repeatId}>${text("bgImage.repeat")}</label>
        <div class="select-field">
          <select
            data-testid="bg-image-repeat"
            id=${repeatId}
            .value=${live(repeat)}
            @change=${(event: Event) =>
              controller.updateField(
                target,
                "repeat",
                (event.currentTarget as HTMLSelectElement)
                  .value as BackgroundImageRepeat
              )}
          >
            ${REPEAT_OPTIONS.map(
              (opt) => html`
                <option ?selected=${opt.value === repeat} value=${opt.value}>
                  ${text(opt.labelId)}
                </option>
              `
            )}
          </select>
          ${ICONS.chevronDown}
        </div>
      </div>
    </div>
  `;
};
