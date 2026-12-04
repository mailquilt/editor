import { ROW_LAYOUTS } from "@mailquilt/core";
import { rowLayoutOf } from "@mailquilt/core/internal";
import type { SettingsField } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { live } from "lit/directives/live.js";

import type { Control, NamedControl } from "./bar-controls.js";
import { IN_MORE } from "./bar-panels.js";
import type { Target } from "./bar-sections.js";
import { place } from "./editor-places.js";
import {
  phoneMarkState,
  renderRefusalAlert,
  renderSwitchInput,
  renderTextInput,
  textFieldState,
} from "./field-controls.js";
import { ICONS } from "./icons.js";
import { UPLOADABLE_TYPES } from "./image-uploads.js";
import { fieldTags } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import type { BlockPosition, RowPosition } from "./positions.js";
import { renderThumbnail } from "./row-thumbnail.js";
import { fieldId, fieldText, fieldWords } from "./settings-drafts.js";
import type { SettingsDrafts, SettingsSection } from "./settings-drafts.js";
import { renderSettingsPanel } from "./settings-panel.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { styleProperties } from "./style-properties.js";

/*
 * How each of the Selection bar's controls draws: a field, a number, a switch,
 * a choice, a color, a button that opens a popover, a Row's layout, Upload and
 * a Video's play button. More draws a popover's button and the play button
 * with these too.
 */

/** The controls and their popovers, in the bar and in More. */
export const controlViewStyles = css`
  /* Where a popover or a menu hangs from its button. */
  .bar-anchor {
    display: inline-flex;
    flex: none;
    position: relative;
  }

  /*
   * A field typed in. Its edge is at 3:1, as every field's is, so an empty one
   * still reads as a field.
   */
  .bar-field {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    display: inline-flex;
    flex: 0 1 auto;
    gap: var(--mq-space-2);
    height: 32px;
    min-width: 96px;
    width: var(--_mq-field-width, 160px);
    padding: 0 var(--mq-space-2);
    position: relative;
    transition:
      border-color 120ms,
      box-shadow 120ms;
  }

  .bar-field:hover:not(:focus-within) {
    border-color: var(--mq-color-text-muted);
  }

  .bar-field:focus-within {
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .bar-field[data-invalid] {
    border-color: var(--mq-color-danger);
  }

  .bar-field > .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    width: 14px;
  }

  .bar-field .bar-label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 400;
  }

  /*
   * As wide as the field leaves it, rather than the 20 characters a browser
   * gives a field, so the field can shrink to its least where the bar is short
   * of room.
   */
  .bar-field input {
    background: transparent;
    border: 0;
    color: var(--mq-color-text);
    flex: 1;
    height: 30px;
    min-width: 0;
    padding: 0;
    text-overflow: ellipsis;
    width: 0;
  }

  /* The field draws the focus ring. */
  .selection-bar .bar-field input:focus-visible {
    outline: none;
  }

  .bar-field input::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  /* While the bar measures what it needs, a field is at its least. */
  .bar-content[data-measuring] .bar-field:not(.number) {
    width: 96px;
  }

  .bar-field.number {
    flex: none;
    min-width: 0;
    width: auto;
    padding-inline-end: var(--mq-space-2);
  }

  .bar-field.number input {
    -moz-appearance: textfield;
    flex: none;
    font-variant-numeric: tabular-nums;
    text-align: end;
    width: 4ch;
  }

  .bar-field.number input::-webkit-inner-spin-button,
  .bar-field.number input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .bar-field .unit {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  /* A bar field's Phone value: tinted, with both values in its card below. */
  .bar-field[data-phone-value] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-accent-strong);
  }

  .bar-field[data-phone-value] input {
    color: inherit;
    text-align: start;
  }

  /* Both values, and a way back to the desktop's, while it has focus or the pointer. */
  .phone-card {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    color: var(--mq-color-text);
    display: none;
    font-size: var(--mq-font-size-small);
    inset-block-start: calc(100% + var(--mq-space-1));
    inset-inline-start: 0;
    padding: var(--mq-space-3);
    position: absolute;
    white-space: nowrap;
    z-index: var(--_mq-layer-tooltip);
  }

  [data-phone-value]:is(:hover, :focus-within) > .phone-card {
    align-items: flex-start;
    display: flex;
    flex-direction: column;
    gap: var(--mq-space-1);
  }

  .phone-card p {
    color: var(--mq-color-text-muted);
    margin: 0 0 var(--mq-space-1);
  }

  .phone-card .phone-card-title {
    color: var(--mq-color-text);
    font-weight: 600;
    margin: 0;
  }

  /* A setting's name before its control, where the control doesn't say. */
  .bar-name {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: var(--mq-font-size-small);
    font-weight: 400;
    margin-inline: var(--mq-space-1);
  }

  /* A switch, its name, and while it's on, what that means. */
  .bar-switch {
    align-items: center;
    gap: var(--mq-space-2);
    margin-inline: var(--mq-space-1);
  }

  .bar-switch label {
    cursor: pointer;
    font-weight: 500;
  }

  .bar-switch .means {
    color: var(--mq-color-text-muted);
  }

  /*
   * Under a field, what's wrong with what was typed, or the Merge Tags it
   * takes. Over the email, as the bar's popovers are.
   */
  .bar-field .bar-error,
  .bar-field .link-saves,
  .bar-anchor > .bar-error,
  .bar-field .field-merge-tag-picker {
    inset-block-start: calc(100% + var(--mq-space-2));
    inset-inline-start: -1px;
    position: absolute;
    z-index: 1;
  }

  .bar-field .field-merge-tag-picker {
    min-width: 220px;
  }

  /*
   * Why a play button couldn't be added, with a way to upload a thumbnail,
   * from the button's end, as it's near the bar's, so it stays on screen.
   */
  .bar-anchor > .bar-error.play-failed {
    inset-inline-end: 0;
    inset-inline-start: auto;
  }

  .bar-error.play-failed {
    color: var(--mq-color-text);
    display: grid;
    gap: var(--mq-space-1);
    justify-items: start;
    width: 300px;
  }

  .play-failed b {
    font-weight: 600;
  }

  .play-failed .text-button {
    margin-block-start: var(--mq-space-1);
  }

  /* A Video's play button choices, each a line with what it means. */
  .play-choices {
    padding: var(--mq-space-1);
    width: 310px;
  }

  .play-choices fieldset {
    border: 0;
    margin: 0;
    padding: 0;
  }

  .play-choice {
    align-items: start;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: 16px 1fr;
    padding: var(--mq-space-2);
    position: relative;
  }

  .play-choice:hover:not(.off),
  .play-choice:has(input:checked) {
    background: var(--mq-color-surface-hover);
  }

  /* The line shows the ring, inside the popover's edge, and the radio none. */
  .play-choice:has(input:focus-visible) {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -2px;
  }

  .play-choices .play-choice input:focus-visible {
    outline: none;
  }

  .play-choice.off {
    cursor: default;
  }

  .play-choice.off .words > span:first-child {
    color: var(--mq-color-text-muted);
  }

  /* The radio is the choice's whole line, so only its check mark shows. */
  .play-choice input {
    appearance: none;
    inset: 0;
    margin: 0;
    position: absolute;
  }

  .play-choice .mark {
    color: var(--mq-color-text);
    margin-block-start: 2px;
    visibility: hidden;
  }

  .play-choice .mark .icon {
    height: 16px;
    width: 16px;
  }

  .play-choice:has(input:checked) .mark {
    visibility: visible;
  }

  .play-choice .words {
    display: grid;
    gap: 2px;
  }

  .play-choice .meaning {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
  }

  .bar-error,
  .bar-field .link-saves {
    background: var(--mq-color-surface);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow);
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
    padding: var(--mq-space-2) var(--mq-space-3);
    white-space: normal;
    width: max(100%, 260px);
  }

  /* What a link field will save, in the error's place, without its color. */
  .bar-field .link-saves {
    color: var(--mq-color-text-muted);
  }

  /* A button with words, such as Padding or Upload, quiet until it's pressed. */
  .bar-button {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font-weight: 500;
    gap: var(--mq-space-2);
    height: 32px;
    padding: 0 var(--mq-space-2);
  }

  .bar-button:hover:not([aria-disabled="true"]) {
    background: var(--mq-color-surface-hover);
    color: var(--mq-color-text);
  }

  /*
   * Off until something else is set, such as a Video's thumbnail before its
   * link. As an icon button's, its words fade, so its focus ring stays at
   * full strength.
   */
  .bar-button[aria-disabled="true"] {
    cursor: default;
  }

  .bar-button[aria-disabled="true"] > * {
    opacity: 0.45;
  }

  .bar-button[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    box-shadow: inset 0 0 0 1px var(--mq-color-accent-strong);
    color: var(--mq-color-accent-strong);
  }

  /* The key a button's action has, as frame a04 draws it after "Add". */
  .bar-button kbd {
    color: var(--mq-color-text-muted);
    font: inherit;
    margin-inline-start: calc(var(--mq-space-1) - var(--mq-space-2));
  }

  .bar-button .count {
    color: var(--mq-color-text-muted);
  }

  /* A color, on a swatch with an edge, so white shows on the white bar. */
  .swatch {
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-swatch-edge);
    flex: none;
    height: 18px;
    width: 18px;
  }

  /* A choice of a few, such as an alignment, as a track of buttons. */
  .selection-bar .segments {
    border-radius: var(--mq-radius);
    flex: none;
    gap: 0;
    padding: calc(var(--mq-space-1) / 2);
  }

  .selection-bar .segment {
    flex: none;
    height: 28px;
    min-width: 28px;
    padding: 0 var(--mq-space-2);
  }

  .selection-bar .segment:has(> .icon:only-child) {
    padding: 0;
  }

  .layout-option:is(:hover, [aria-pressed="true"]) .thumbnail > span {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
  }

  .selection-bar .layout-option {
    padding: 0 var(--mq-space-1);
    width: 34px;
  }

  .selection-bar .layout-option .thumbnail {
    height: 14px;
  }

  .selection-bar .layout-option .thumbnail > span {
    border-radius: calc(var(--mq-radius-small) / 2);
  }

  /* Forced colors drop the backgrounds that show a pressed or open button. */
  @media (forced-colors: active) {
    .bar-button[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* A popover or a menu from the bar, over the email. */
  .bar-popover,
  .bar-menu {
    background: var(--mq-color-surface);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    inset-block-start: calc(100% + var(--mq-space-2));
    inset-inline-start: 0;
    position: absolute;
    transform-origin: top left;
    white-space: normal;
    z-index: 1;
  }

  /* A list whose items are lines, as frame k02 draws a Menu's links. */
  .bar-popover.wide {
    width: min(520px, calc(100vw - 2 * var(--mq-space-4)));
  }

  /* The way to add a list's first item, in the accent, as frame k03 draws it. */
  .add-first {
    align-items: center;
    display: inline-flex;
    gap: var(--mq-space-1);
    white-space: nowrap;
  }

  .add-first .icon {
    height: 14px;
    width: 14px;
  }

  .bar-popover {
    max-height: calc(
      var(--_mq-panel-height) - var(--_mq-selection-bar-height) -
        var(--mq-space-5)
    );
    overflow-y: auto;
    width: 320px;
  }

  /* Short number fields, such as the four sides of a padding, two by two. */
  .bar-popover.grid fieldset {
    display: grid;
    gap: var(--mq-space-3);
    grid-template-columns: 1fr 1fr;
  }

  .bar-popover.grid legend,
  .bar-popover.grid .same-sides,
  .bar-popover.grid .same-sides + .field:last-child {
    grid-column: 1 / -1;
  }

  /* The switch's name and the switch on one line. */
  .bar-popover.grid .field.inline.same-sides {
    align-items: center;
    flex-direction: row;
    justify-content: space-between;
  }

  .bar-popover.grid .field.inline {
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }
  /* Box's padding and border buttons, with a field's edge and width. */
  .box .field.inline > .bar-anchor {
    justify-self: stretch;
  }

  .box .bar-anchor > .bar-button,
  .bar-name + .bar-anchor:not(.play) > .bar-button {
    background-color: var(--mq-color-surface);
    color: var(--mq-color-text);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow-small);
    height: 32px;
    justify-content: space-between;
    padding: 0 var(--mq-space-2);
    width: 100%;
  }

  .bar-name + .bar-anchor.play > .bar-button {
    padding: 0 var(--mq-space-2);
    width: auto;
  }

  .box .bar-anchor > .bar-button:hover,
  .bar-name + .bar-anchor:not(.play) > .bar-button:hover {
    border-color: var(--mq-color-text-muted);
  }
  /* No color: a line across, as a color field shows "None". */
  .swatch.none {
    background: linear-gradient(
      135deg,
      transparent calc(50% - 1px),
      var(--mq-color-danger) calc(50% - 1px),
      var(--mq-color-danger) calc(50% + 1px),
      transparent calc(50% + 1px)
    );
  }

  .words.unset {
    color: var(--mq-color-text-muted);
  }
  /* Over the room and the place tool-fitting.ts gives a popover under its button. */
  dialog.sheet.bar-popover,
  dialog.sheet.bar-popover.wide {
    max-height: var(--_mq-panel-height);
    max-width: none !important;
    translate: none !important;
    width: 100%;
  }

  /* In a sheet, a button that opens another sheet points on, not down. */
  dialog.sheet .bar-button[aria-haspopup] > .words ~ .icon:last-child {
    rotate: -90deg;
  }
`;

/**
 * Opens the file picker, with only the types an upload takes. The picker is
 * the button's, so it's no Tab stop of its own.
 */
export const renderUpload = (
  blockId: string,
  uploadImage: (blockId: string, file: File) => void,
  label: string,
  attributes: {
    action?: string;
    className: string;
    describedBy?: string;
    icon?: TemplateResult;
  }
) => html`
  <button
    aria-describedby=${attributes.describedBy ?? nothing}
    class=${attributes.className}
    data-action=${attributes.action ?? nothing}
    tabindex=${attributes.action ? "-1" : nothing}
    type="button"
    @click=${({ currentTarget }: MouseEvent) =>
      (
        (currentTarget as Element).nextElementSibling as HTMLInputElement
      ).click()}
  >
    ${attributes.icon ?? nothing}<span>${label}</span>
  </button>
  <input
    accept=${UPLOADABLE_TYPES.join(",")}
    hidden
    type="file"
    @change=${({ currentTarget }: Event) => {
      const input = currentTarget as HTMLInputElement;
      const [file] = input.files ?? [];
      // So the same file can be picked again.
      input.value = "";
      if (file) {
        uploadImage(blockId, file);
      }
    }}
  />
`;

/** What a field shows unset: its default, or for a color, what's behind it. */
const shownValue = (section: SettingsSection, field: SettingsField) =>
  fieldText(field, section.values) || section.unsetColor || "";

/** What a field shows empty, which can point to the Upload button before it. */
const placeholderOf = (
  control: Extract<Control, { kind: "text" }>,
  api: PanelApi
) => (api.uploadImage && control.placeholderAfterUpload) || control.placeholder;

/** A field typed in, which applies on Enter or as focus leaves, as every field does. */
const renderTextControl = (
  section: SettingsSection,
  field: SettingsField,
  control: Extract<Control, { kind: "text" }>,
  api: PanelApi,
  isStop: boolean
) => {
  const { drafts, text } = api;
  const placeholder = placeholderOf(control, api);
  const id = `bar-${section.id}-${field.key}`;
  const state = textFieldState(section, field, drafts, fieldTags(api), text, {
    id,
    includeExtraError: false,
  });
  return html`
    <label
      class="bar-field"
      ?data-invalid=${state.refused}
      style=${styleProperties({ "--_mq-field-width": `${control.width}px` })}
    >
      ${control.icon ?? nothing}
      ${
        control.label
          ? html`<span aria-hidden="true" class="bar-label">
              ${text(control.label)}
            </span>`
          : nothing
      }
      ${renderTextInput({
        action: `field-${field.key}`,
        ariaLabel: fieldWords(field.labelId, text),
        field,
        id,
        idlePlace: "barField",
        placeholder: placeholder ? text(placeholder) : undefined,
        state,
        tabIndex: isStop ? "0" : "-1",
        type: "text",
      })}
      ${
        state.description
          ? html`<span class="visually-hidden" id=${state.descriptionId}>
              ${state.description}
            </span>`
          : nothing
      }
      ${state.tags.list} ${state.saves.hint}
      ${renderRefusalAlert(
        state.errorId,
        state.refusals,
        fieldWords(field.invalidMessageId, text),
        "bar-error"
      )}
    </label>
  `;
};

const barPhoneMark = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "number" }>,
  drafts: SettingsDrafts,
  text: PanelApi["text"],
  id: string
) => {
  const state = phoneMarkState(section, field, drafts, text, id);
  if (state.kind === "none") {
    return {
      clear: nothing,
      description: nothing,
      descriptionId: undefined,
      icon: nothing,
      marked: false,
      tooltip: undefined,
    };
  }
  if (state.kind === "everyDevice") {
    return {
      clear: nothing,
      description: nothing,
      descriptionId: undefined,
      icon: nothing,
      marked: false,
      tooltip: state.tooltip,
    };
  }
  return {
    clear: html`<span
      aria-hidden="true"
      class="phone-clear"
      data-testid="phone-clear"
      @click=${state.clear}
      >${ICONS.close}</span
    >`,
    description: html`
      <div class="ui phone-card" data-testid="phone-card">
        <p class="phone-card-title">${state.title}</p>
        <p id=${state.descriptionId}>${state.values}</p>
        <button
          class="text-button"
          data-action=${`phone-clear-${field.key}`}
          tabindex="-1"
          type="button"
          @click=${state.clear}
        >
          ${state.useDesktop}
        </button>
      </div>
    `,
    descriptionId: state.descriptionId,
    icon: state.icon,
    marked: true,
    tooltip: undefined,
  };
};

/** A number of px, with its name before it where the bar shows one. */
const renderNumberControl = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "number" }>,
  control: Extract<Control, { kind: "number" }>,
  api: PanelApi
) => {
  const { drafts, text } = api;
  const id = `bar-${section.id}-${field.key}`;
  const unit = text(`unit.${field.unit}`);
  const mark = barPhoneMark(section, field, drafts, text, id);
  const state = textFieldState(section, field, drafts, fieldTags(api), text, {
    describedByMore: mark.descriptionId,
    id,
  });
  return html`
    ${
      control.label
        ? html`<span aria-hidden="true" class="bar-name">
            ${text(control.label)}
          </span>`
        : nothing
    }
    <div
      class="bar-field number"
      ?data-invalid=${state.refused}
      ?data-phone-value=${mark.marked}
      data-tooltip=${mark.tooltip ?? (control.icon ? fieldWords(field.labelId, text) : nothing)}
    >
      ${control.icon ?? nothing}${mark.icon}
      ${renderTextInput({
        action: `field-${field.key}`,
        ariaLabel: text("settings.numberLabel", {
          label: fieldWords(field.labelId, text),
          unit,
        }),
        field,
        id,
        idlePlace: "barField",
        limits: field,
        state,
        tabIndex: "-1",
        type: "number",
      })}
      <span aria-hidden="true" class="unit">${unit}</span>
      ${mark.clear} ${mark.description}
      ${
        state.description
          ? html`<span class="visually-hidden" id=${state.descriptionId}>
              ${state.description}
            </span>`
          : nothing
      }
      ${renderRefusalAlert(
        state.errorId,
        state.refusals,
        fieldWords(field.invalidMessageId, text, {
          max: field.max,
          min: field.min,
        }),
        "bar-error"
      )}
    </div>
  `;
};

/**
 * A switch with its name beside it, and while it's on, what that means. A
 * change that's refused stays shown, with why under it, as what's typed in a
 * field does, and is made once what it was refused for is fixed.
 */
const renderToggleControl = (
  section: SettingsSection,
  field: SettingsField,
  control: Extract<Control, { kind: "toggle" }>,
  api: PanelApi
) => {
  const { drafts, text } = api;
  const id = `bar-${section.id}-${field.key}`;
  const meansId = `${id}-means`;
  const errorId = `${id}-error`;
  const state = textFieldState(section, field, drafts, fieldTags(api), text, {
    id,
    includeExtraError: false,
  });
  const on = state.text === "true";
  const means = on && control.whenOn ? text(control.whenOn) : undefined;
  const describedBy = [means ? meansId : "", state.describedBy]
    .filter(Boolean)
    .join(" ");
  return html`
    <span class="bar-anchor bar-switch">
      ${renderSwitchInput({
        action: `field-${field.key}`,
        checked: (state.draft?.text ?? String(on)) === "true",
        describedBy,
        draft: state.draft !== undefined,
        draftKeyValue: state.key,
        draftPlace: "barSwitchDraft",
        field,
        id,
        onCommit: (checked) =>
          drafts.onCommit(section, field, {
            badInput: false,
            text: String(checked),
          }),
        refused: state.refused,
        tabIndex: "-1",
      })}
      <label for=${id}>${fieldWords(field.labelId, text)}</label>
      ${
        state.description
          ? html`<span class="visually-hidden" id=${state.descriptionId}>
              ${state.description}
            </span>`
          : nothing
      }
      ${means ? html`<span class="means" id=${meansId}>${means}</span>` : nothing}
      ${renderRefusalAlert(
        errorId,
        state.refusals,
        fieldWords(field.invalidMessageId, text),
        "bar-error"
      )}
    </span>
  `;
};

/**
 * A choice of a few, each a button that's pressed while it's the value, in
 * a group named for the setting. Each is one of the bar's controls.
 */
const renderChoiceControl = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "select" }>,
  control: Extract<Control, { kind: "choice" }>,
  api: PanelApi
) => {
  const { drafts, text } = api;
  const current = fieldText(field, section.values);
  return html`
    <span
      aria-label=${fieldWords(field.labelId, text)}
      class="segments"
      role="group"
    >
      ${field.options.map(({ labelId, value }) => {
        const label = fieldWords(labelId, text);
        const icon = control.icons?.[String(value)];
        // A short name shown is the button's name, as a person who speaks
        // to their computer says what they see; its tooltip says it in full.
        const shown = icon ?? control.short?.(value) ?? label;
        return html`
          <button
            aria-label=${icon ? label : nothing}
            aria-pressed=${String(value) === current ? "true" : "false"}
            class="segment"
            data-action=${`choice-${field.key}-${value}`}
            data-tooltip=${icon || control.short ? label : nothing}
            tabindex="-1"
            type="button"
            @click=${() =>
              drafts.onCommit(section, field, {
                badInput: false,
                text: String(value),
              })}
          >
            ${shown}
          </button>
        `;
      })}
    </span>
  `;
};

/**
 * A popover from the bar, under its button, or on a phone, a sheet, with a
 * back arrow where it's from More, which is a sheet too.
 */
const renderPopoverBox = (
  api: PanelApi,
  {
    className,
    describedBy,
    legend,
  }: { className: string; describedBy?: string; legend: string },
  content: unknown
) => {
  if (!api.phone) {
    return html`
      <div
        aria-describedby=${describedBy || nothing}
        aria-label=${legend}
        class=${`ui bar-popover ${className}`}
        data-place=${place("barPopover")}
        role="dialog"
        tabindex="-1"
      >
        ${content}
      </div>
    `;
  }
  const close = () => api.closePopover(true);
  return renderSheet({
    body: content,
    className: `bar-popover ${className}`,
    head: renderSheetHead(
      {
        back: api.bar.popover?.startsWith(IN_MORE) ? close : undefined,
        done: close,
        title: legend,
        titleId: "bar-popover-title",
      },
      api.text
    ),
    labelledBy: "bar-popover-title",
    note: api.fixNote,
    onClose: close,
    sheetPlace: "barPopover",
  });
};

/** The settings in a popover, under its button, titled `legend`. */
const renderPopover = (
  section: SettingsSection,
  fields: readonly SettingsField[],
  {
    grid = false,
    legend,
    wide = false,
  }: { grid?: boolean; legend: string; wide?: boolean },
  api: PanelApi
) => {
  const describedBy =
    fields.length > 0 && fields.every((field) => field.disabled)
      ? fields
          .flatMap((field) =>
            field.descriptionId
              ? [`${fieldId(section, field)}-description`]
              : []
          )
          .join(" ")
      : undefined;
  return renderPopoverBox(
    api,
    {
      className: [grid ? "grid" : "", wide ? "wide" : ""]
        .filter(Boolean)
        .join(" "),
      describedBy,
      legend,
    },
    renderSettingsPanel(
      { ...section, legend },
      api.drafts,
      fieldTags(api),
      api.text,
      fields,
      nothing,
      api.phone || !grid
    )
  );
};

/** The one field a Row's padding is while it's the same on every side. */
const EVERY_SIDE = "paddingEverySide";

/**
 * Padding for a Row, Column, or Block's Box: one field while it's the same on
 * every side, which sets all four as one step, or a field for each side once
 * "Same on every side" is off. It's on wherever every side is the same, unless
 * the person turned it off; turning it on gives every side Top's value.
 */
const renderPaddingPopover = (
  section: SettingsSection,
  sides: readonly SettingsField[],
  legend: string,
  api: PanelApi
) => {
  const { drafts, text } = api;
  const [top] = sides;
  if (!top) {
    return nothing;
  }
  const texts = sides.map((side) => fieldText(side, section.values));
  // In the Phone view, the sides are one field only while each has a Phone
  // value or none does, so the field's mark holds for all four.
  const set = section.phone?.set;
  const equal =
    texts.every((value) => value === texts[0]) &&
    (set === undefined ||
      sides.every(
        ({ key }) => (set[key] === undefined) === (set[top.key] === undefined)
      ));
  const same = equal && !api.bar.paddingBySide.has(section.targetId);
  const everySide = { ...top, key: EVERY_SIDE, labelId: "bar.everySide" };
  const everySection: SettingsSection = {
    ...section,
    command: (changes) =>
      section.command(
        Object.fromEntries(sides.map(({ key }) => [key, changes[EVERY_SIDE]]))
      ),
    fields: [everySide],
    // In the Phone view, it's every side's Phone value, as one.
    phone: section.phone && {
      desktop: {
        ...section.phone.desktop,
        [EVERY_SIDE]: section.phone.desktop[top.key],
      },
      keys: new Set([...section.phone.keys, EVERY_SIDE]),
      set: { ...section.phone.set, [EVERY_SIDE]: section.phone.set[top.key] },
    },
    values: { ...section.values, [EVERY_SIDE]: section.values[top.key] },
  };
  // A side set on its own keeps the sides apart, so the fields don't change
  // under the person once the sides happen to be the same.
  const bySideSection: SettingsSection = {
    ...section,
    onApplied: (changes) => {
      section.onApplied?.(changes);
      api.showPaddingBySide(section.targetId, true);
    },
  };
  const switchId = `bar-${section.id}-padding-same`;
  const onSame = ({ currentTarget }: Event) => {
    const on = (currentTarget as HTMLInputElement).checked;
    // What was typed in a field it hid or hides isn't what the email has.
    drafts.drop(section, sides);
    drafts.drop(everySection, [everySide]);
    api.showPaddingBySide(section.targetId, !on);
    if (on && !equal) {
      drafts.onCommit(everySection, everySide, {
        badInput: false,
        text: texts[0] ?? "",
      });
    }
  };
  // Under the name and above the fields, so it stays where it was pressed
  // as they change.
  const sameSides = html`
    <div class="field same-sides inline">
      <label for=${switchId}>${text("bar.sameOnEverySide")}</label>
      <input
        id=${switchId}
        role="switch"
        type="checkbox"
        .checked=${live(same)}
        @change=${onSame}
      />
    </div>
  `;
  return renderPopoverBox(
    api,
    { className: "grid", legend },
    renderSettingsPanel(
      same ? { ...everySection, legend } : { ...bySideSection, legend },
      drafts,
      fieldTags(api),
      text,
      same ? [everySide] : sides,
      sameSides,
      api.phone
    )
  );
};

/**
 * The list field of a popover that adds its first item, while it has none and
 * the popover is closed. Once open, it stays as it is, so removing the last
 * item leaves the popover and its own way to add one.
 */
const emptyListOf = (
  section: SettingsSection,
  control: Extract<NamedControl, { kind: "popover" }>,
  [field]: readonly SettingsField[],
  open: boolean
) =>
  control.addFirst &&
  !open &&
  field?.type === "list" &&
  ((section.values[field.key] as unknown[] | undefined)?.length ?? 0) === 0
    ? field
    : undefined;

/**
 * In place of a list's popover button while it has no items, the way to add
 * the first, in the accent, as frame k03 draws it. It opens the popover with
 * the new item, whose first field takes focus, as the popover's own Add does.
 */
const renderAddFirst = (
  section: SettingsSection,
  control: Extract<NamedControl, { kind: "popover" }>,
  list: Extract<SettingsField, { type: "list" }>,
  api: PanelApi,
  inMore: boolean
) => html`
  <span class="bar-anchor">
    <button
      aria-expanded="false"
      aria-haspopup="dialog"
      class="text-button primary add-first"
      data-action=${control.id}
      tabindex=${inMore ? "0" : "-1"}
      type="button"
      @click=${() => {
        api.togglePopover(control.id);
        api.drafts.changeList(section, list, { type: "add" }, true);
      }}
    >
      ${ICONS.plus}${control.addFirst ? api.text(control.addFirst) : nothing}
    </button>
  </span>
`;

/**
 * A popover's button while it can't open, which stays reachable so its tooltip
 * can say why. It's named by its words where it has them, as a button with
 * words is.
 */
const renderOffPopoverControl = (
  section: SettingsSection,
  control: Extract<NamedControl, { kind: "popover" }> & { offWhy: StringId },
  { inMore, label, name }: { inMore: boolean; label?: string; name: string },
  api: PanelApi
) => {
  const whyId = `bar-${section.id}-${control.id}-off`;
  return html`
    <span class="bar-anchor">
      <button
        aria-describedby=${whyId}
        aria-disabled="true"
        aria-label=${label ? nothing : name}
        class=${label ? "bar-button" : "icon-button"}
        data-action=${control.id}
        data-tooltip=${api.text(control.offWhy)}
        tabindex=${inMore ? "0" : "-1"}
        type="button"
      >
        ${control.icon ?? nothing}${
          label ? html`<span class="words">${label}</span>` : nothing
        }
      </button>
      <span class="visually-hidden" id=${whyId}>
        ${api.text(control.offWhy)}
      </span>
    </span>
  `;
};

export const renderPopoverControl = (
  section: SettingsSection,
  control: Extract<NamedControl, { kind: "popover" }>,
  api: PanelApi,
  open: boolean,
  /** In More, where it's a stop for Tab, not one of the bar's controls. */
  inMore = false
) => {
  const fields = section.fields.filter(({ key }) => control.keys.includes(key));
  if (fields.length === 0) {
    return nothing;
  }
  const name = api.text(control.name);
  const label = control.label?.(section.values, api.text);
  // Where its name shows before it, its words are its value.
  let ariaLabel: string | typeof nothing = name;
  if (label) {
    ariaLabel =
      control.lead || inMore
        ? api.text("bar.valueOf", { label: name, value: label })
        : nothing;
  }
  if (control.offWhy) {
    return renderOffPopoverControl(
      section,
      { ...control, offWhy: control.offWhy },
      { inMore, label, name },
      api
    );
  }
  const popoverOf = () =>
    control.padding
      ? renderPaddingPopover(section, fields, name, api)
      : renderPopover(
          section,
          fields,
          { grid: control.grid, legend: name, wide: control.wide },
          api
        );
  const empty = emptyListOf(section, control, fields, open);
  if (empty) {
    return renderAddFirst(section, control, empty, api, inMore);
  }
  return html`
    <span class="bar-anchor">
      <button
        aria-expanded=${open ? "true" : "false"}
        aria-haspopup="dialog"
        aria-label=${ariaLabel}
        class=${label ? "bar-button" : "icon-button"}
        data-action=${control.id}
        data-tooltip=${name}
        tabindex=${inMore ? "0" : "-1"}
        type="button"
        @click=${() => api.togglePopover(control.id)}
      >
        ${control.icon ?? nothing}
        ${
          label
            ? html`<span class="words">${label}</span>${
                  control.showCount
                    ? html`<span class="count">
                        ${(section.values[control.keys[0] ?? ""] as unknown[] | undefined)?.length ?? 0}
                      </span>`
                    : nothing
                }${ICONS.chevronDown}`
            : nothing
        }
      </button>
      ${open ? popoverOf() : nothing}
    </span>
  `;
};

/** A color's swatch and its short name, which opens the color's field. */
const renderColorControl = (
  section: SettingsSection,
  field: SettingsField,
  control: Extract<NamedControl, { kind: "color" }>,
  api: PanelApi,
  open: boolean
) => {
  const { text } = api;
  const id = `popover-${field.key}`;
  const name = fieldWords(field.labelId, text);
  // Shown as words, it's the setting's own value, so unset says "None".
  const value = control.showValue
    ? fieldText(field, section.values)
    : shownValue(section, field);
  return html`
    <span class="bar-anchor">
      <button
        aria-expanded=${open ? "true" : "false"}
        aria-haspopup="dialog"
        aria-label=${text("bar.valueOf", {
          label: text(control.label),
          value: value || text("settings.none"),
        })}
        class="bar-button"
        data-action=${id}
        data-tooltip=${control.lead ? text(control.lead) : name}
        tabindex="-1"
        type="button"
        @click=${() => api.togglePopover(id)}
      >
        <span
          class=${value ? "swatch" : "swatch none"}
          style=${styleProperties({ "background-color": value || undefined })}
        ></span>
        <span class=${control.showValue && !value ? "words unset" : "words"}
          >${
            control.showValue
              ? value.toUpperCase() || text("settings.none")
              : text(control.label)
          }</span
        >
      </button>
      ${open ? renderPopover(section, [field], { legend: name }, api) : nothing}
    </span>
  `;
};

/** On a phone, the popover of a Row's layouts. */
const LAYOUT_POPOVER = "popover-layout";

const renderLayoutControl = ({ row }: RowPosition, api: PanelApi) => {
  const { text } = api;
  const current = rowLayoutOf(row);
  const choices = html`
    <span aria-label=${text("bar.columns")} class="segments" role="group">
      ${ROW_LAYOUTS.map(
        (layout) => html`
          <button
            aria-label=${text("bar.layout", { layout })}
            aria-pressed=${layout === current ? "true" : "false"}
            class="segment layout-option"
            data-action=${`layout-${layout}`}
            ?data-start=${api.phone && layout === current}
            data-tooltip=${text("bar.layout", { layout })}
            tabindex=${api.phone ? "0" : "-1"}
            type="button"
            @click=${() => {
              api.setRowLayout(row.id, layout);
              // A sheet's done once a layout's chosen.
              if (api.phone) {
                api.closePopover(true);
              }
            }}
          >
            ${renderThumbnail(layout)}
          </button>
        `
      )}
    </span>
  `;
  if (!api.phone) {
    return html`
      <span aria-hidden="true" class="bar-name">${text("bar.columns")}</span>
      ${choices}
    `;
  }
  // On a phone, the layout it has, which opens the rest as a sheet, as frame
  // p15 draws it.
  const open = api.bar.popover === LAYOUT_POPOVER;
  return html`
    <span class="bar-anchor">
      <button
        aria-expanded=${open ? "true" : "false"}
        aria-haspopup="dialog"
        aria-label=${
          current === undefined
            ? text("bar.columns")
            : text("bar.valueOf", {
                label: text("bar.columns"),
                value: text("bar.layout", { layout: current }),
              })
        }
        class="bar-button"
        data-action=${LAYOUT_POPOVER}
        tabindex="-1"
        type="button"
        @click=${() => api.togglePopover(LAYOUT_POPOVER)}
      >
        ${current === undefined ? nothing : renderThumbnail(current)}<span
          class="words"
          >${text("bar.columns")}</span
        >
      </button>
      ${
        open
          ? renderPopoverBox(
              api,
              { className: "layouts", legend: text("bar.columns") },
              choices
            )
          : nothing
      }
    </span>
  `;
};

/** Upload, or Replace once there's an image, and why the last upload failed. */
const renderUploadControl = ({ block }: BlockPosition, api: PanelApi) => {
  const { text, uploadImage } = api;
  if (!uploadImage) {
    return nothing;
  }
  const error = api.uploadErrorOf(block.id);
  return html`
    <span class="bar-anchor">
      ${renderUpload(
        block.id,
        uploadImage,
        text(
          block.type === "image" && block.props.src !== undefined
            ? "bar.replace"
            : "bar.upload"
        ),
        {
          action: "upload",
          className: "bar-button",
          describedBy: error ? "bar-upload-error" : undefined,
          icon: ICONS.export,
        }
      )}
      ${
        error
          ? html`<p
              class="bar-error"
              data-testid="upload-error"
              id="bar-upload-error"
              role="alert"
            >
              ${error}
            </p>`
          : nothing
      }
    </span>
  `;
};

/** The popover of a Video's play button choices. */
export const PLAY_POPOVER = "popover-play";

/**
 * A Video's play button: its name and choice, which opens the choices, each
 * with what it means, as frame k07 draws them. "On the picture" needs the
 * Host app's `uploadImage`, and says so without it, as frame k10 does. While
 * the play button is drawn, it shows as chosen. Why it couldn't be added stays
 * under the button, with a way to upload a thumbnail, as frame k11 draws it.
 */
export const renderPlayControl = (
  target: Target,
  section: SettingsSection,
  api: PanelApi,
  open: boolean,
  /** In More on a phone, where it's a stop for Tab and its sheet has a back arrow. */
  inMore = false
) => {
  const field = fieldOf(section, "play");
  if (target.kind !== "block" || field?.type !== "select") {
    return nothing;
  }
  const { block } = target.position;
  const { text, uploadImage, videos } = api;
  const id = inMore ? `${IN_MORE}${PLAY_POPOVER}` : PLAY_POPOVER;
  const name = text("bar.playButton");
  const chosen = videos.isAdding(block.id)
    ? "on"
    : String(section.values.play ?? field.default);
  const choice = field.options.find(({ value }) => value === chosen);
  const words = choice ? fieldWords(choice.labelId, text) : chosen;
  const failure = videos.failureOf(block.id);
  const failureId = `bar-${section.id}-play-failed`;
  const choices = renderPopoverBox(
    api,
    { className: "play-choices", legend: name },
    html`
      <fieldset>
        <legend class="visually-hidden">${name}</legend>
        ${field.options.map(({ descriptionId, labelId, value }) => {
          const optionId = `bar-play-${value}`;
          // Choosing a copy already drawn uploads nothing.
          const off =
            value === "on" &&
            !uploadImage &&
            section.values.playThumbnail === undefined;
          const meaning = off ? "play.on.noUploads" : descriptionId;
          return html`
            <label
              class=${off ? "play-choice off" : "play-choice"}
              for=${optionId}
            >
              <input
                aria-describedby=${meaning ? `${optionId}-meaning` : nothing}
                ?disabled=${off}
                id=${optionId}
                name="bar-play"
                type="radio"
                .checked=${live(value === chosen)}
                .value=${String(value)}
                @change=${() =>
                  videos.choosePlay(block.id, value as "below" | "none" | "on")}
              />
              <span aria-hidden="true" class="mark">${ICONS.check}</span>
              <span class="words">
                <span>${fieldWords(labelId, text)}</span>
                ${
                  meaning
                    ? html`<span class="meaning" id=${`${optionId}-meaning`}
                        >${fieldWords(meaning, text)}</span
                      >`
                    : nothing
                }
              </span>
            </label>
          `;
        })}
      </fieldset>
    `
  );
  // Its name shows before it, as a Column's settings' do, and is in its own.
  return html`
    <span aria-hidden="true" class=${inMore ? "box-label" : "bar-name"}
      >${name}</span
    >
    <span class="bar-anchor play">
      <button
        aria-describedby=${failure && !open ? failureId : nothing}
        aria-expanded=${open ? "true" : "false"}
        aria-haspopup="dialog"
        aria-label=${text("bar.valueOf", { label: name, value: words })}
        class="bar-button"
        data-action=${id}
        data-tooltip=${name}
        tabindex=${inMore ? "0" : "-1"}
        type="button"
        @click=${() => api.togglePopover(id)}
      >
        <span class="words">${words}</span>${ICONS.chevronDown}
      </button>
      ${open ? choices : nothing}
      ${
        failure && !open
          ? html`<div
              class="bar-error play-failed"
              data-testid="play-failed"
              id=${failureId}
              role="alert"
            >
              <b>${text("play.failed")}</b>
              <span>${failure}</span>
              ${
                uploadImage
                  ? renderUpload(
                      block.id,
                      (blockId, file) => {
                        uploadImage(blockId, file, true);
                      },
                      text("bar.uploadThumbnail"),
                      { className: "text-button" }
                    )
                  : nothing
              }
            </div>`
          : nothing
      }
    </span>
  `;
};

/** A field by its key, if what's selected has it. */
const fieldOf = (section: SettingsSection, key: string) =>
  section.fields.find((field) => field.key === key);

export const renderControl = (
  target: Target,
  section: SettingsSection,
  control: NamedControl,
  api: PanelApi,
  isStop: boolean
) => {
  const shown = renderOwnControl(target, section, control, api, isStop);
  return control.lead && shown !== nothing
    ? html`<span aria-hidden="true" class="bar-name"
          >${api.text(control.lead)}</span
        >${shown}`
    : shown;
};

const renderOwnControl = (
  target: Target,
  section: SettingsSection,
  control: NamedControl,
  api: PanelApi,
  isStop: boolean
) => {
  const open = (id: string) => api.bar.popover === id;
  switch (control.kind) {
    case "layout": {
      return target.kind === "row"
        ? renderLayoutControl(target.position, api)
        : nothing;
    }
    case "upload": {
      return target.kind === "block"
        ? renderUploadControl(target.position, api)
        : nothing;
    }
    case "play": {
      return renderPlayControl(target, section, api, open(PLAY_POPOVER));
    }
    case "popover": {
      return renderPopoverControl(section, control, api, open(control.id));
    }
    default: {
      break;
    }
  }
  const field = fieldOf(section, control.key);
  if (!field) {
    return nothing;
  }
  switch (control.kind) {
    case "text": {
      return renderTextControl(section, field, control, api, isStop);
    }
    case "number": {
      return field.type === "number"
        ? renderNumberControl(section, field, control, api)
        : nothing;
    }
    case "toggle": {
      return renderToggleControl(section, field, control, api);
    }
    case "color": {
      return renderColorControl(
        section,
        field,
        control,
        api,
        open(`popover-${field.key}`)
      );
    }
    default: {
      return field.type === "select"
        ? renderChoiceControl(section, field, control, api)
        : nothing;
    }
  }
};
