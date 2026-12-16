import type { SettingsField } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { createRef, ref } from "lit/directives/ref.js";
import { repeat } from "lit/directives/repeat.js";

import { renderColorSwatchButton } from "./color-picker.js";
import type { ColorPickerController } from "./color-picker.js";
import { place } from "./editor-places.js";
import {
  renderLinkSaves,
  renderRefusalAlert,
  renderSwitchInput,
  renderTextInput,
  settingsPhoneMark,
  textFieldState,
} from "./field-controls.js";
import { ICONS } from "./icons.js";
import type { FieldTags } from "./merge-tag-picker.js";
import {
  descriptionOf,
  draftKey,
  fieldId,
  fieldText,
  fieldWords,
  itemLabel,
  itemsOf,
  keyOf,
  LINK_KEYS,
  typedIn,
} from "./settings-drafts.js";
import type {
  ListChange,
  ListField,
  ListItem,
  SettingsDrafts,
  SettingsSection,
} from "./settings-drafts.js";
import type { Text } from "./text.js";

export const settingsPanelStyles = css`
  /* A field's Phone value, in the Phone view: tinted, with a phone before it. */
  .settings [data-phone-value] input {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-accent-strong);
  }

  .phone-icon,
  .phone-clear {
    align-items: center;
    color: var(--mq-color-accent-strong);
    display: inline-flex;
    flex: none;
  }

  .phone-icon .icon,
  .phone-clear .icon {
    height: 14px;
    width: 14px;
  }

  /* At least 24px, the least a target is. */
  .phone-clear {
    background: none;
    border: 0;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    height: 24px;
    justify-content: center;
    padding: 0;
    transition: background-color 120ms ease;
    width: 24px;
  }

  @media (hover: hover) and (pointer: fine) {
    .phone-clear:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  /* In a panel, the phone and the ✕ sit inside the field, at either end. */
  .settings .unit-field[data-phone-value] input {
    padding-inline: 28px 58px;
  }

  .settings .unit-field[data-phone-value] .unit {
    inset-inline-end: 32px;
  }

  .settings .unit-field[data-phone-value] .phone-icon {
    inset-block: 0;
    inset-inline-start: 9px;
    pointer-events: none;
    position: absolute;
  }

  .settings .unit-field[data-phone-value] .phone-clear {
    inset-block: 0;
    inset-inline-end: 3px;
    margin-block: auto;
    position: absolute;
  }

  .settings {
    display: flex;
    flex-direction: column;
  }

  .settings .section {
    padding: var(--mq-space-4) var(--mq-space-4) 20px;
  }

  .settings fieldset {
    border: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin: 0;
    min-width: 0;
    padding: 0;
  }

  /* Floated, so the legend lays out in the fieldset like any other heading. */
  .settings legend {
    float: inline-start;
    font-size: var(--mq-font-size);
    font-weight: 600;
    letter-spacing: -0.005em;
    padding: 0 0 2px;
    width: 100%;
  }

  .settings legend + * {
    clear: both;
  }

  .settings .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /* The label on the left and the control on the right, as a settings row. */
  .settings .field.inline {
    align-items: center;
    display: grid;
    gap: 6px var(--mq-space-3);
    grid-template-columns: minmax(0, 1fr) 136px;
  }

  .settings .field.inline:has(> input[role="switch"]) {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .settings .field.inline > p {
    grid-column: 1 / -1;
  }

  .settings label {
    color: var(--mq-color-text-muted);
    display: block;
    font-size: var(--mq-font-size);
  }

  .field-label-row {
    align-items: center;
    display: flex;
    gap: 6px;
    justify-content: space-between;
    min-width: 0;
  }

  .settings .field.inline .field-label-row {
    justify-content: flex-start;
  }

  .field-info {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 50%;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    height: 24px;
    justify-content: center;
    margin: -3px 0;
    opacity: 0.72;
    padding: 0;
    transition:
      background-color 120ms ease,
      color 120ms ease,
      opacity 120ms ease;
    width: 24px;
  }

  .field-info .icon {
    height: 13px;
    width: 13px;
  }

  @media (hover: hover) and (pointer: fine) {
    .field-info:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
      opacity: 1;
    }
  }

  .field-info:focus-visible {
    color: var(--mq-color-text);
    opacity: 1;
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .app[data-phone] .field-info {
    height: 28px;
    margin: -5px 0;
    width: 28px;
  }

  .app[data-phone] .field-info .icon {
    height: 15px;
    width: 15px;
  }

  .settings .field p,
  .settings .description,
  .settings .error {
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
  }

  .settings .description {
    color: var(--mq-color-text-muted);
  }

  .settings .error {
    color: var(--mq-color-danger);
  }

  /* What a link field will save, as frame e06 draws it: a scheme filled in. */
  .link-saves {
    align-items: flex-start;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: var(--mq-space-1);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .link-saves .icon {
    color: var(--mq-color-success);
    flex: none;
    height: 14px;
    margin-block-start: 1px;
    width: 14px;
  }

  /* A list field's name reads as any field's label. */
  .settings .list-label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size);
  }

  .settings .list-items {
    display: flex;
    flex-direction: column;
    gap: var(--mq-space-2);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  /* Each item a compact card: its name and its tools, then its text. */
  .settings .list-item {
    --_mq-surface-well: var(--_mq-surface-well-nested);
    background: color-mix(
      in srgb,
      var(--mq-color-surface-muted) 70%,
      var(--mq-color-surface)
    );
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 7px 9px 9px;
  }

  .settings .list-item-head {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
  }

  .settings .list-item label {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 600;
  }

  .settings .list-item-tools {
    display: flex;
    gap: 2px;
  }

  .settings .list-item-tools .icon-button {
    height: 24px;
    width: 24px;
  }

  .settings .list-item-tools .icon-button .icon {
    height: 14px;
    width: 14px;
  }

  .app[data-phone] .settings .list-item-tools .icon-button {
    height: 40px;
    width: 40px;
  }

  .app[data-phone] .settings .list-item-tools .icon-button .icon {
    height: 16px;
    width: 16px;
  }

  .settings .list-field > .with-control,
  .settings .list-field > .add-item {
    margin-block-start: 4px;
  }

  /*
   * An item with several fields, in a list without options, is one line: its
   * fields, then its tools, as frame k02 draws a Menu's links.
   */
  .settings .list-item.in-line {
    background: transparent;
    border: 0;
    gap: var(--mq-space-1);
    padding: 0;
  }

  .settings .list-item-line {
    align-items: center;
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto;
  }

  .settings .list-part {
    min-width: 0;
    position: relative;
  }

  /* A link field's icon, inside its start. */
  .settings .list-part > .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    inset-block: 0;
    inset-inline-start: 10px;
    margin-block: auto;
    pointer-events: none;
    position: absolute;
    width: 14px;
  }

  .settings .list-part > .icon + input {
    padding-inline-start: 30px;
  }

  .settings .add-item {
    align-items: center;
    align-self: start;
    display: inline-flex;
    gap: var(--mq-space-1);
  }

  .settings .add-item .icon {
    height: 14px;
    width: 14px;
  }

  /* A field with a control beside it, which takes what room is left. */
  .settings .with-control {
    display: flex;
    gap: var(--mq-space-2);
  }

  .settings .with-control > :first-child {
    flex: 1;
  }

  .settings .add-item,
  .settings .with-control .text-button {
    height: var(--_mq-ctrl-h-input, 30px);
  }

  .settings .with-control .text-button {
    white-space: nowrap;
  }

  /*
   * Soft Studio v2 input wells on recessed floating cards, with crisp focus rings.
   */
  .settings input:not([role="switch"], [type="radio"], [type="range"]),
  .settings select {
    background-color: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font-variant-numeric: tabular-nums;
    height: var(--_mq-ctrl-h-input);
    min-width: 0;
    padding: 0 var(--_mq-ctrl-px-input, 9px);
    text-overflow: ellipsis;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  .app[data-phone] .settings {
    --_mq-ctrl-h-input: 40px;
    --_mq-ctrl-px-input: 11px;
  }

  @media (hover: hover) and (pointer: fine) {
    .settings
      input:not([role="switch"], [type="radio"], [type="range"]):hover:not(
        :disabled,
        :focus
      ),
    .settings select:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .settings
    input:not([role="switch"], [type="radio"], [type="range"])::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  .settings input:not([role="switch"], [type="radio"], [type="range"]):disabled,
  .settings select:disabled {
    background-color: var(--mq-color-surface-muted);
    border-color: var(--mq-color-border);
    box-shadow: none;
    color: var(--mq-color-text-muted);
    cursor: not-allowed;
  }

  .settings select {
    appearance: none;
    cursor: pointer;
    padding-inline-end: 32px;
    text-overflow: ellipsis;
  }

  .settings .select-field {
    position: relative;
  }

  /*
   * An icon in the page, not an image, so a Content Security Policy's
   * img-src can't hide it.
   */
  .settings .select-field .icon {
    color: var(--mq-color-text-muted);
    height: 16px;
    inset-block: 0;
    inset-inline-end: 8px;
    margin-block: auto;
    pointer-events: none;
    position: absolute;
    width: 16px;
  }

  .settings [aria-invalid="true"] {
    border-color: var(--mq-color-danger);
  }

  /* Not :focus-visible, which Firefox leaves off a select pressed with a mouse. */
  .settings input:not([role="switch"], [type="radio"], [type="range"]):focus,
  .settings select:focus {
    background-color: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .settings .unit-field {
    direction: ltr;
    position: relative;
  }

  .settings .unit-field input {
    -moz-appearance: textfield;
    padding-inline-end: 34px;
  }

  .settings .unit-field input::-webkit-inner-spin-button,
  .settings .unit-field input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .settings .unit {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    inset-block: 0;
    inset-inline-end: 9px;
    line-height: var(--_mq-ctrl-h-input);
    pointer-events: none;
    position: absolute;
  }

  /* The swatch sits inside the start of the field, as one control. */
  .settings .color {
    direction: ltr;
    position: relative;
  }

  /* Unset color ("None"): quiet neutral transparency checkerboard (never a red error slash). */
  .settings .color[data-empty]::before {
    background: repeating-conic-gradient(
        var(--_mq-checker-a) 0% 25%,
        var(--_mq-checker-b) 0% 50%
      )
      50% / 8px 8px;
    border-radius: 3px;
    box-shadow: var(--_mq-swatch-edge);
    content: "";
    height: 24px;
    inset-block-start: 3px;
    inset-inline-start: 3px;
    pointer-events: none;
    position: absolute;
    width: 24px;
    z-index: 1;
  }

  .app[data-phone] .settings .color[data-empty]::before {
    height: 32px;
    inset-block-start: 4px;
    inset-inline-start: 4px;
    padding: 0;
    width: 32px;
  }

  .app[data-phone] .settings .color input[type="text"] {
    padding-inline-start: 42px;
  }

  .settings .color[data-empty]:has(.color-swatch-btn:focus-visible)::before {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .settings .color input[type="text"] {
    padding-inline-start: 34px;
  }
`;

/** Short controls sit beside their label. Text that runs long gets the row. */
const INLINE_TYPES = new Set<string>(["color", "number", "select", "toggle"]);

/** The buttons on a list field's item, with what each does. */
const ITEM_TOOLS = [
  {
    action: "moveUp",
    icon: ICONS.up,
    label: "settings.moveUp",
    step: -1,
  },
  {
    action: "moveDown",
    icon: ICONS.down,
    label: "settings.moveDown",
    step: 1,
  },
  {
    action: "remove",
    icon: ICONS.delete,
    label: "settings.remove",
    step: 0,
  },
] as const;

/**
 * A list field: its items in order, each with its fields and a toolbar to move
 * or remove it, then a way to add an item: for an option not yet used, or an
 * empty one. An item with options is a card, named by its option, with its
 * toolbar before its field. One without is a line, its fields then its
 * toolbar, as frame k02 draws a Menu's links. Each item's parts are kept by
 * its key, so what's typed in one stays with it through a move, or the
 * removal of another.
 */
const renderListField = (
  section: SettingsSection,
  field: ListField,
  drafts: SettingsDrafts,
  tagsOf: (fieldId: string) => FieldTags,
  textOf: Text
) => {
  const id = fieldId(section, field);
  const descriptionId = `${id}-description`;
  const items = itemsOf(field, section.values);
  const inLine = field.itemKey === undefined;
  const { hint } = tagsOf(id);
  const description = descriptionOf(
    [
      field.descriptionId,
      ...field.itemFields.map((itemField) => itemField.descriptionId),
    ],
    hint,
    textOf
  );
  const label = fieldWords(field.labelId, textOf);
  // A pressed button has focus when nothing else in the editor did, and then
  // focus goes with the change, as it does from the keyboard.
  const change = (listChange: ListChange) => (event: MouseEvent) =>
    drafts.changeList(
      section,
      field,
      listChange,
      event.detail === 0 || (event.currentTarget as Element).matches(":focus")
    );

  const renderItem = (entry: ListItem, index: number) => {
    const item = keyOf(field, entry, index);
    const name = itemLabel(field, items, index, textOf);
    const enabled = {
      moveDown: index < items.length - 1,
      moveUp: index > 0,
      remove: true,
    };
    // The toolbar's one Tab stop is its first button that works.
    const stop = ITEM_TOOLS.find(({ action }) => enabled[action])?.action;
    const tools = html`
      <div
        aria-label=${name}
        class="list-item-tools"
        data-place=${place("listItemTools")}
        role="toolbar"
      >
        ${ITEM_TOOLS.map(
          ({ action, icon, label: toolLabel, step }) => html`
            <button
              aria-label=${textOf(toolLabel, { name })}
              class=${action === "remove" ? "icon-button danger" : "icon-button"}
              data-action=${action}
              data-tooltip=${textOf(toolLabel, { name })}
              ?disabled=${!enabled[action]}
              tabindex=${action === stop ? "0" : "-1"}
              type="button"
              @click=${change(
                step === 0
                  ? { item, type: "remove" }
                  : { item, step, type: "move" }
              )}
            >
              ${icon}
            </button>
          `
        )}
      </div>
    `;
    const parts = field.itemFields.map((itemField) => {
      const part = { item, key: itemField.key };
      const inputId = `${id}-${item}-${itemField.key}`;
      const errorId = `${inputId}-error`;
      const tags = tagsOf(inputId);
      const key = draftKey(section, field, part);
      const draft = drafts.draftOf(key);
      const refusals = draft?.refusals ?? 0;
      const fieldName = fieldWords(itemField.labelId, textOf);
      const saves = renderLinkSaves(
        itemField,
        draft,
        tags,
        `${inputId}-saves`,
        textOf
      );
      const placeholderText =
        !inLine && LINK_KEYS.has(itemField.key) ? "https://…" : fieldName;
      // Named as one text, so a translation can put the item's name where
      // its language needs it.
      const input = html`
        <input
          aria-activedescendant=${tags.activeDescendant}
          aria-controls=${tags.controls}
          aria-describedby=${[saves.describedBy, description ? descriptionId : "", refusals ? errorId : ""].filter(Boolean).join(" ") || nothing}
          aria-invalid=${refusals ? "true" : "false"}
          aria-label=${textOf("settings.listItem", { label: fieldName, name })}
          autocomplete="off"
          data-draft-key=${key}
          ?data-merge-tags=${tags.takesTags}
          data-place=${draft ? place("settingsDraft") : nothing}
          id=${inputId}
          placeholder=${placeholderText}
          spellcheck="false"
          type="text"
          .value=${live(draft?.text ?? fieldText(field, section.values, part))}
          @change=${({ currentTarget }: Event) =>
            drafts.onCommit(
              section,
              field,
              typedIn(currentTarget as HTMLInputElement),
              part
            )}
          @input=${({ currentTarget }: Event) =>
            drafts.onInput(
              section,
              field,
              typedIn(currentTarget as HTMLInputElement),
              part
            )}
        />
      `;
      return {
        control: html`<span class="list-part">
          ${inLine && LINK_KEYS.has(itemField.key) ? ICONS.link : nothing}${input}
          ${tags.list}
        </span>`,
        error: renderRefusalAlert(
          errorId,
          refusals,
          fieldWords(itemField.invalidMessageId, textOf),
          "error"
        ),
        inputId,
        saves: saves.hint,
      };
    });
    if (inLine) {
      return html`
        <li class="in-line list-item" data-item-key=${item}>
          <div class="list-item-line">
            ${parts.map(({ control }) => control)} ${tools}
          </div>
          ${parts.map((part) => part.saves)} ${parts.map(({ error }) => error)}
        </li>
      `;
    }
    return html`
      <li class="list-item" data-item-key=${item}>
        <div class="list-item-head">
          <label for=${parts[0]?.inputId ?? nothing}>${name}</label>
          ${tools}
        </div>
        ${parts.map(
          ({ control, error, saves }) => html`${control}${saves}${error}`
        )}
      </li>
    `;
  };

  const renderAdd = () => {
    if (field.itemKey === undefined) {
      return html`
        <button
          class="text-button add-item"
          data-action="add-item"
          data-place=${place("controls")}
          type="button"
          @click=${change({ type: "add" })}
        >
          ${ICONS.plus}${fieldWords(field.addLabelId, textOf)}
        </button>
      `;
    }
    const used = new Set(items.map((entry) => entry[field.itemKey]));
    const unused = field.options.filter(({ value }) => !used.has(value));
    const chosen = createRef<HTMLSelectElement>();
    if (unused.length === 0) {
      return html`<p class="description">
        ${fieldWords(field.allAddedId, textOf)}
      </p>`;
    }
    return html`
      <div class="with-control">
        <div class="select-field">
          <select
            aria-label=${fieldWords(field.chooseLabelId, textOf)}
            ${ref(chosen)}
          >
            ${unused.map(
              ({ labelId, value }) =>
                html`<option .value=${value}>
                  ${fieldWords(labelId, textOf)}
                </option>`
            )}
          </select>
          ${ICONS.chevronDown}
        </div>
        <button
          class="text-button"
          data-place=${place("controls")}
          type="button"
          @click=${(event: MouseEvent) => {
            if (chosen.value) {
              change({ item: chosen.value.value, type: "add" })(event);
            }
          }}
        >
          ${textOf("settings.add")}
        </button>
      </div>
    `;
  };

  // Named with aria-label, as a group named by aria-labelledby here crashed
  // Firefox's page once a field after it changed. Its visible name is hidden
  // from screen readers, so it isn't read twice.
  return html`
    <div aria-label=${label} class="field list-field" id=${id} role="group">
      <div class="field-label-row">
        <span aria-hidden="true" class="list-label">${label}</span>
        ${
          description
            ? html`<button
                aria-label=${textOf("settings.fieldInfo", { label })}
                class="field-info"
                data-tooltip=${description}
                data-tooltip-tap
                type="button"
              >
                ${ICONS.info}
              </button>`
            : nothing
        }
      </div>
      ${
        description
          ? html`<span class="visually-hidden" id=${descriptionId}
              >${description}</span
            >`
          : nothing
      }
      ${
        items.length > 0
          ? html`
              <ul class="list-items">
                ${repeat(
                  items,
                  (entry, index) => keyOf(field, entry, index),
                  renderItem
                )}
              </ul>
            `
          : nothing
      }
      ${renderAdd()}
    </div>
  `;
};

const renderFieldDescription = (
  descriptionId: string,
  description: string,
  inline: boolean
) => {
  if (!description) {
    return nothing;
  }
  return inline
    ? html`<p class="description" id=${descriptionId}>${description}</p>`
    : html`<span class="visually-hidden" id=${descriptionId}>
        ${description}
      </span>`;
};

export const renderFieldInfoTip = (
  label: string,
  description: string,
  inline: boolean,
  textOf: Text
) =>
  description && !inline
    ? html`<button
        aria-label=${textOf("settings.fieldInfo", { label })}
        class="field-info"
        data-tooltip=${description}
        data-tooltip-tap
        tabindex="-1"
        type="button"
      >
        ${ICONS.info}
      </button>`
    : nothing;

export const renderField = (
  section: SettingsSection,
  field: SettingsField,
  drafts: SettingsDrafts,
  tagsOf: (fieldId: string) => FieldTags,
  textOf: Text,
  colorPicker?: ColorPickerController
) => {
  if (field.type === "list") {
    return renderListField(section, field, drafts, tagsOf, textOf);
  }
  const label = fieldWords(field.labelId, textOf);
  const id = fieldId(section, field);
  const mark =
    field.type === "number"
      ? settingsPhoneMark(section, field, drafts, textOf, id)
      : undefined;
  const state = textFieldState(section, field, drafts, tagsOf, textOf, {
    describedByMore: mark?.descriptionId,
    id,
  });
  const keepDescriptionInline = Boolean(field.disabled);

  const placeholder = state.extra?.placeholder;
  const control = () => {
    switch (field.type) {
      case "color": {
        const empty = state.text.trim() === "";
        return html`
          <div class="color" ?data-empty=${empty}>
            ${renderColorSwatchButton(
              {
                allowEmpty:
                  field.key !== "backgroundColor" ||
                  section.unsetColor !== undefined,
                colorPicker,
                describedBy: state.describedBy,
                disabled: field.disabled ?? false,
                id,
                label,
                onCommit: (nextColor, mergeKey) =>
                  drafts.onCommit(
                    section,
                    field,
                    {
                      badInput: false,
                      text: nextColor,
                    },
                    undefined,
                    mergeKey
                  ),
                solid:
                  field.key === "backgroundColor" &&
                  section.unsetColor === undefined,
                unsetColor: section.unsetColor,
                value: state.text,
              },
              textOf
            )}
            ${renderTextInput({
              field,
              id,
              placeholder: textOf("settings.none"),
              state,
              type: "text",
            })}
          </div>
        `;
      }
      // The unit shows inside the field, and is part of its name.
      case "number": {
        const numberMark =
          mark ?? settingsPhoneMark(section, field, drafts, textOf, id);
        return html`
          <div
            class="unit-field"
            ?data-phone-value=${numberMark.marked}
            data-tooltip=${numberMark.tooltip ?? nothing}
          >
            ${numberMark.icon}
            ${renderTextInput({
              field,
              id,
              limits: field,
              state,
              type: "number",
            })}
            <span aria-hidden="true" class="unit">
              ${textOf(`unit.${field.unit}`)}
            </span>
            ${numberMark.clear} ${numberMark.description}
          </div>
        `;
      }
      case "select": {
        const shown = state.draft?.text ?? state.text;
        const base = field.options.map(({ labelId, value }) => ({
          label: fieldWords(labelId, textOf),
          value,
        }));
        // A saved email can have what the list doesn't.
        const options = base.some(({ value }) => String(value) === shown)
          ? base
          : [...base, { label: shown, value: shown }];
        return html`
          <div class="select-field">
            <select
              aria-describedby=${state.describedBy || nothing}
              aria-invalid=${state.refused ? "true" : "false"}
              data-draft-key=${state.key}
              data-place=${state.draft ? place("settingsDraft") : nothing}
              ?disabled=${Boolean(field.disabled)}
              id=${id}
              @change=${state.onCommit}
            >
              ${options.map(
                ({ label: optionLabel, value }) => html`
                  <option
                    .selected=${live(String(value) === shown)}
                    .value=${String(value)}
                  >
                    ${optionLabel}
                  </option>
                `
              )}
            </select>
            ${ICONS.chevronDown}
          </div>
        `;
      }
      // Its text is "true" or "false", as `fieldText` gives for a yes or no. A
      // change that's refused stays shown, as what's typed in a field does.
      case "toggle": {
        return renderSwitchInput({
          checked: (state.draft?.text ?? state.text) === "true",
          describedBy: state.describedBy,
          draft: Boolean(state.draft),
          draftKeyValue: state.key,
          draftPlace: "settingsDraft",
          field,
          id,
          onCommit: (checked) =>
            drafts.onCommit(section, field, {
              badInput: false,
              text: String(checked),
            }),
          refused: state.refused,
        });
      }
      default: {
        return renderTextInput({
          field,
          id,
          placeholder,
          state,
          type: "text",
        });
      }
    }
  };

  return html`
    <div class=${INLINE_TYPES.has(field.type) ? "field inline" : "field"}>
      <div class="field-label-row">
        <label for=${id}>
          ${label}${
            field.type === "number"
              ? html`<span class="visually-hidden">
                  ${textOf("settings.unit", {
                    unit: textOf(`unit.${field.unit}`),
                  })}</span
                >`
              : nothing
          }
        </label>
        ${renderFieldInfoTip(label, state.description, keepDescriptionInline, textOf)}
      </div>
      ${
        state.extra?.control
          ? html`<div class="with-control">
              ${control()}${state.extra.control}
            </div>`
          : control()
      }
      ${state.extra?.after ?? nothing} ${state.tags.list} ${state.saves.hint}
      ${renderFieldDescription(
        state.descriptionId,
        state.description,
        keepDescriptionInline
      )}
      ${renderRefusalAlert(
        state.errorId,
        state.refusals,
        fieldWords(
          field.invalidMessageId,
          textOf,
          field.type === "number"
            ? { max: field.max, min: field.min }
            : undefined
        ),
        "error"
      )}
      ${
        state.extra?.error
          ? html`<p
              class="error"
              data-testid="upload-error"
              id=${state.extraErrorId}
            >
              ${state.extra.error}
            </p>`
          : nothing
      }
      ${
        state.extra?.refusal
          ? renderRefusalAlert(
              state.extraRefusalId,
              state.extra.refusal.count,
              state.extra.refusal.message,
              "error"
            )
          : nothing
      }
    </div>
  `;
};

/**
 * The one settings panel: every control in it comes from fields that are data.
 * It shows `shown` of the section's fields, or else all of them, and a change
 * to one retries what was refused in any of them.
 */
export const renderSettingsPanel = (
  section: SettingsSection,
  drafts: SettingsDrafts,
  tagsOf: (fieldId: string) => FieldTags,
  textOf: Text,
  shown: readonly SettingsField[] = section.fields,
  /** A control of its own under the section's name, before its fields. */
  lead: TemplateResult | typeof nothing = nothing,
  hideLegend = false,
  colorPicker?: ColorPickerController
) => html`
  <div class="settings" data-place=${place("settings")}>
    <div class="section">
      <fieldset>
        <legend class=${hideLegend ? "visually-hidden" : nothing}>
          ${section.legend}
        </legend>
        ${lead}
        ${shown.map((field) =>
          renderField(section, field, drafts, tagsOf, textOf, colorPicker)
        )}
      </fieldset>
    </div>
  </div>
`;
