import { hexColor } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { renderUpload } from "./bar-control-views.js";
import { blockDraftKey, blockSection } from "./bar-sections.js";
import { renderColorSwatchButton } from "./color-picker.js";
import { place } from "./editor-places.js";
import {
  renderRefusalAlert,
  renderTextInput,
  textFieldState,
} from "./field-controls.js";
import { ICONS } from "./icons.js";
import { keyLabel, withKeys } from "./key-map.js";
import { fieldTags } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import type { BlockPosition } from "./positions.js";
import { fieldId, fieldText, fieldWords } from "./settings-drafts.js";
import type { SettingsSection } from "./settings-drafts.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * Slim floating contextual quick bar anchored cleanly above a selected
 * non-text Block on desktop in Simple writing mode (while the full Right
 * Inspector drawer is closed). Exposes 2–3 essential controls per Block type,
 * an Inspector button, and Duplicate / Delete actions. Fitted inside the
 * canvas by `tool-fitting.ts`.
 */

const ALIGN_ICONS: Readonly<Record<string, TemplateResult>> = {
  center: ICONS.alignCenter,
  left: ICONS.alignLeft,
  right: ICONS.alignRight,
};

const DUPLICATE_KEYS = keyLabel("simpleQuickBar", "duplicateBlock");

export const simpleQuickBarStyles = css`
  .simple-quick-bar {
    align-items: center;
    bottom: calc(100% + 8px);
    display: flex;
    flex-wrap: nowrap;
    gap: 4px;
    left: 50%;
    max-width: min(560px, calc(100vw - 24px));
    padding: 4px 5px;
    position: absolute;
    transform: translateX(-50%);
    transform-origin: bottom center;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    width: max-content;
    z-index: var(--_mq-layer-block-tools);
  }

  .simple-quick-bar[data-flipped="true"] {
    transform-origin: top center;
  }

  @starting-style {
    .simple-quick-bar {
      opacity: 0;
      transform: translateX(-50%) scale(var(--_mq-pop-scale));
    }
  }

  .styling .simple-quick-bar,
  .email[data-dragging] .simple-quick-bar {
    display: none;
  }

  .sqb-pill {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    flex: 0 1 auto;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 6px;
    height: 28px;
    max-width: 176px;
    min-width: 0;
    padding: 0 9px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .sqb-pill:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .sqb-pill:hover {
      background: var(--mq-color-surface-hover);
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .sqb-pill .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    width: 14px;
  }

  .sqb-pill > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sqb-pill[data-unset] > span {
    color: var(--mq-color-text-muted);
  }

  .sqb-swatch {
    align-items: center;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: inline-flex;
    height: 28px;
    justify-content: center;
    position: relative;
    transition: background-color 140ms ease;
    width: 28px;
  }

  @media (hover: hover) and (pointer: fine) {
    .sqb-swatch:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .sqb-swatch .sqb-swatch-btn {
    border: 0;
    border-radius: 4px;
    box-shadow: var(--_mq-swatch-edge);
    cursor: pointer;
    height: 24px;
    padding: 0;
    width: 24px;
  }

  .sqb-swatch .sqb-swatch-btn:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  .sqb-align {
    background: var(--_mq-segments-track);
    border-radius: var(--mq-radius-small);
    display: inline-flex;
    gap: 1px;
    padding: 2px;
  }

  .sqb-align .icon-button {
    border-radius: 5px;
    height: 24px;
    width: 24px;
  }

  .sqb-align .icon-button .icon {
    height: 14px;
    width: 14px;
  }

  .sqb-align .icon-button[aria-pressed="true"] {
    background: var(--_mq-segment-chosen);
    box-shadow: var(--mq-shadow-small);
    color: var(--mq-color-text);
  }

  .sqb-number {
    align-items: center;
    display: inline-flex;
    gap: 4px;
    position: relative;
  }

  .sqb-number-label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    padding-inline-start: 4px;
  }

  .sqb-number input {
    -moz-appearance: textfield;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
    height: 28px;
    padding-block: 0;
    padding-inline: 8px 24px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 64px;
  }

  @media (hover: hover) and (pointer: fine) {
    .sqb-number input:hover:not([aria-invalid="true"]) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .sqb-number input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .sqb-error {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-danger);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    inset-block-start: calc(100% + 8px);
    inset-inline-start: 0;
    line-height: 1.35;
    margin: 0;
    max-width: min(280px, calc(100vw - 32px));
    padding: 6px 10px;
    position: absolute;
    white-space: normal;
    width: max-content;
    z-index: calc(var(--_mq-layer-block-tools) + 2);
  }

  .sqb-number input::-webkit-inner-spin-button,
  .sqb-number input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .sqb-number input[aria-invalid="true"] {
    border-color: var(--mq-color-danger);
  }

  .sqb-number-unit {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    inset-inline-end: 7px;
    pointer-events: none;
    position: absolute;
  }

  .sqb-inspector {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 5px;
    height: 28px;
    padding: 0 8px;
    transition:
      background-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .sqb-inspector:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .sqb-inspector:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .sqb-inspector .icon {
    color: var(--mq-color-text-muted);
    height: 15px;
    width: 15px;
  }
`;

const findField = (section: SettingsSection, key: string) =>
  section.fields.find((field) => field.key === key);

/** Shortens a URL for the compact summary pill (e.g. "https://example.com/shop" -> "example.com/shop"). */
const shortUrl = (value: string) =>
  value.replace(/^https?:\/\//iu, "").replace(/\/$/u, "");

const renderFieldTrigger = (
  {
    action,
    draftKey,
    icon,
    label,
    unset,
  }: {
    action: string;
    draftKey: string;
    icon?: TemplateResult;
    label: string;
    unset: boolean;
  },
  api: PanelApi
) => html`
  <button
    class="sqb-pill"
    data-action=${action}
    ?data-unset=${unset}
    type="button"
    @click=${({ detail }: MouseEvent) =>
      api.openInspectorField(draftKey, detail === 0)}
  >
    ${icon ?? nothing}<span>${label}</span>
  </button>
`;

const renderColorSwatch = (
  section: SettingsSection,
  key: string,
  label: string,
  api: PanelApi
) => {
  const field = findField(section, key);
  if (!field || field.type !== "color") {
    return nothing;
  }
  const current = fieldText(field, section.values);
  const picked = hexColor(current) ?? "#000000";
  return html`
    <span class="sqb-swatch">
      ${renderColorSwatchButton(
        {
          allowEmpty:
            key !== "backgroundColor" || section.unsetColor !== undefined,
          className: "sqb-swatch-btn",
          colorPicker: api.colorPicker,
          dataAction: `quick-${key}`,
          id: `sqb-${fieldId(section, field)}`,
          label,
          onCommit: (nextColor, mergeKey) =>
            api.drafts.onCommit(
              section,
              field,
              {
                badInput: false,
                text: nextColor,
              },
              undefined,
              mergeKey
            ),
          tooltip: label,
          unsetColor: section.unsetColor ?? picked,
          value: current || picked,
        },
        api.text
      )}
    </span>
  `;
};

const renderAlignGroup = (section: SettingsSection, api: PanelApi) => {
  const field = findField(section, "align");
  if (!field || field.type !== "select") {
    return nothing;
  }
  const current = fieldText(field, section.values);
  return html`
    <div
      aria-label=${api.text("field.alignment")}
      class="sqb-align"
      role="group"
    >
      ${field.options.map(({ labelId, value }) => {
        const optionLabel = fieldWords(labelId, api.text);
        return html`
          <button
            aria-label=${optionLabel}
            aria-pressed=${value === current ? "true" : "false"}
            class="icon-button"
            data-action=${`quick-align-${value}`}
            data-tooltip=${optionLabel}
            type="button"
            @click=${() =>
              api.drafts.onCommit(section, field, {
                badInput: false,
                text: String(value),
              })}
          >
            ${ALIGN_ICONS[String(value)] ?? optionLabel}
          </button>
        `;
      })}
    </div>
  `;
};

const renderCompactNumber = (
  section: SettingsSection,
  key: string,
  label: string,
  api: PanelApi
) => {
  const field = findField(section, key);
  if (!field || field.type !== "number") {
    return nothing;
  }
  const id = `sqb-${fieldId(section, field)}`;
  const unit = api.text(`unit.${field.unit}`);
  const state = textFieldState(
    section,
    field,
    api.drafts,
    fieldTags(api),
    api.text,
    { id }
  );
  const refusalMessage = fieldWords(field.invalidMessageId, api.text, {
    max: field.max,
    min: field.min,
  });
  return html`
    <div class="sqb-number">
      <label class="sqb-number-label" for=${id}>${label}</label>
      ${renderTextInput({
        action: `quick-${key}`,
        ariaLabel: api.text("settings.numberLabel", { label, unit }),
        field,
        id,
        idlePlace: "quickBarField",
        limits: { max: field.max, min: field.min },
        state,
        type: "number",
      })}
      <span aria-hidden="true" class="sqb-number-unit">${unit}</span>
      ${renderRefusalAlert(
        state.errorId,
        state.refusals,
        refusalMessage,
        "sqb-error"
      )}
    </div>
  `;
};

const linksCountLabel = (count: number, text: Text, emptyLabel: string) => {
  if (count === 0) {
    return emptyLabel;
  }
  return count === 1
    ? text("simple.oneLink")
    : text("simple.linksCount", { count });
};

const renderImageQuickControls = (
  block: Extract<BlockPosition["block"], { type: "image" }>,
  api: PanelApi
) => {
  const { text } = api;
  const { alt, decorative, src } = block.props;
  const altLabel = decorative
    ? text("field.decorative")
    : alt || text("simple.addAlt");
  return html`
    ${
      api.openMedia && api.mediaPickerMode
        ? html`<button
            aria-haspopup=${api.mediaPickerMode === "library" ? "dialog" : nothing}
            class="sqb-pill"
            data-action="quick-library"
            type="button"
            @click=${(event: MouseEvent) =>
              api.openMedia?.(
                block.id,
                "image",
                event.currentTarget as HTMLElement,
                event.detail === 0
              )}
          >
            ${ICONS.image}<span
              >${text(
                api.mediaPickerMode === "pick"
                  ? "media.chooseImage"
                  : "media.quickBar"
              )}</span
            >
          </button>`
        : nothing
    }
    ${
      api.uploadImage
        ? renderUpload(
            block.id,
            api.uploadImage,
            text(src ? "bar.replace" : "bar.upload"),
            { className: "sqb-pill" }
          )
        : nothing
    }
    ${renderFieldTrigger(
      {
        action: "quick-src",
        draftKey: blockDraftKey(block.id, "src"),
        icon: ICONS.link,
        label: src ? shortUrl(src) : text("field.imageUrl"),
        unset: !src,
      },
      api
    )}
    ${renderFieldTrigger(
      {
        action: "quick-alt",
        draftKey: blockDraftKey(block.id, decorative ? "decorative" : "alt"),
        label: altLabel,
        unset: !(alt || decorative),
      },
      api
    )}
  `;
};

const renderControlsFor = (
  position: BlockPosition,
  section: SettingsSection,
  api: PanelApi
) => {
  const { block } = position;
  const { text } = api;
  switch (block.type) {
    case "button": {
      const { href } = block.props;
      return html`
        ${renderFieldTrigger(
          {
            action: "quick-link",
            draftKey: blockDraftKey(block.id, "href"),
            icon: ICONS.link,
            label: href ? shortUrl(href) : text("bar.addLink"),
            unset: !href,
          },
          api
        )}
        ${renderColorSwatch(section, "backgroundColor", text("bar.fill"), api)}
        ${renderAlignGroup(section, api)}
      `;
    }
    case "image": {
      return renderImageQuickControls(block, api);
    }
    case "divider": {
      return html`
        ${renderColorSwatch(section, "color", text("bar.color"), api)}
        ${renderCompactNumber(section, "thickness", text("bar.thickness"), api)}
      `;
    }
    case "spacer": {
      return renderCompactNumber(section, "height", text("bar.height"), api);
    }
    case "social": {
      const count = block.props.links.length;
      return html`
        ${renderFieldTrigger(
          {
            action: "quick-links",
            draftKey: blockDraftKey(block.id, "links"),
            icon: ICONS.link,
            label: linksCountLabel(count, text, text("simple.addLinks")),
            unset: count === 0,
          },
          api
        )}
        ${renderAlignGroup(section, api)}
      `;
    }
    case "menu": {
      const count = block.props.links.length;
      return html`
        ${renderFieldTrigger(
          {
            action: "quick-links",
            draftKey: blockDraftKey(block.id, "links"),
            icon: ICONS.link,
            label: linksCountLabel(count, text, text("field.menuLinks.add")),
            unset: count === 0,
          },
          api
        )}
        ${renderAlignGroup(section, api)}
      `;
    }
    case "video": {
      const { thumbnail, url } = block.props;
      return html`
        ${renderFieldTrigger(
          {
            action: "quick-url",
            draftKey: blockDraftKey(block.id, "url"),
            icon: ICONS.link,
            label: url ? shortUrl(url) : text("field.videoUrl"),
            unset: !url,
          },
          api
        )}
        ${renderFieldTrigger(
          {
            action: "quick-thumbnail",
            draftKey: blockDraftKey(block.id, "thumbnail"),
            label: text(thumbnail ? "bar.thumbnail" : "bar.addThumbnail"),
            unset: !thumbnail,
          },
          api
        )}
      `;
    }
    default: {
      return nothing;
    }
  }
};

/**
 * Renders the floating contextual quick bar above a selected non-text Block
 * on desktop in Simple mode while the Right Inspector drawer is closed.
 */
export const renderSimpleQuickBar = (
  position: BlockPosition,
  api: PanelApi
) => {
  const { text } = api;
  const section = blockSection(position, api);
  const name = blockTypeName(position.block.type, text);
  return html`
    <div
      aria-label=${text("simple.quickBar", { name })}
      class="ui bar simple-quick-bar"
      data-place=${place("simpleQuickBar")}
      data-testid="simple-quick-bar"
      role="toolbar"
      @click=${(event: MouseEvent) => event.stopPropagation()}
    >
      ${renderControlsFor(position, section, api)}
      <span class="separator"></span>
      <button
        aria-expanded="false"
        class="sqb-inspector"
        data-action="open-inspector"
        type="button"
        @click=${() => api.toggleMore(true)}
      >
        ${ICONS.panelRight}<span>${text("simple.inspector")}</span>
      </button>
      <button
        aria-keyshortcuts=${DUPLICATE_KEYS.shortcuts}
        aria-label=${text("canvas.duplicateBlock")}
        class="icon-button"
        data-action="duplicate"
        data-tooltip=${withKeys(
          text("canvas.duplicateBlock"),
          DUPLICATE_KEYS.keys,
          text
        )}
        type="button"
        @click=${({ detail }: MouseEvent) => api.duplicateBlock(detail === 0)}
      >
        ${ICONS.duplicate}
      </button>
      <button
        aria-label=${text("canvas.deleteBlock")}
        class="icon-button danger"
        data-action="delete"
        data-tooltip=${text("canvas.deleteBlock")}
        type="button"
        @click=${({ detail }: MouseEvent) => api.deleteBlock(detail === 0)}
      >
        ${ICONS.delete}
      </button>
    </div>
  `;
};
