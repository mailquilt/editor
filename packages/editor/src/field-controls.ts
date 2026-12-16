import type { SettingsField } from "@mailquilt/core/internal";
import { html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";

import { place } from "./editor-places.js";
import type { Place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { linkFilledIn } from "./links.js";
import { NO_FIELD_TAGS } from "./merge-tag-picker.js";
import type { FieldTags } from "./merge-tag-picker.js";
import {
  descriptionOf,
  draftKey,
  fieldText,
  fieldWords,
  LINK_KEYS,
  typedIn,
} from "./settings-drafts.js";
import type { SettingsDrafts, SettingsSection } from "./settings-drafts.js";
import type { Text } from "./text.js";

/**
 * What a link field will save, while that's what's typed with a scheme filled
 * in, as frame e06 draws it. Left out while the Merge Tag picker is open, or
 * the field says why what was typed was refused, as both show in its place in
 * the Selection bar.
 */
export const renderLinkSaves = (
  field: Pick<SettingsField, "key">,
  draft: { refusals: number; text?: string } | undefined,
  tags: Pick<FieldTags, "list">,
  id: string,
  textOf: Text
) => {
  const href =
    LINK_KEYS.has(field.key) && tags.list === nothing && !draft?.refusals
      ? linkFilledIn(draft?.text)
      : undefined;
  return {
    describedBy: href ? id : "",
    hint: href
      ? html`<span class="link-saves" id=${id}>
          ${ICONS.check}<span>${textOf("field.link.saves", { href })}</span>
        </span>`
      : nothing,
  };
};

/**
 * A fresh `role="alert"` node per refusal count, so repeating an invalid value
 * announces the error again.
 */
export const renderRefusalAlert = (
  errorId: string,
  refusals: number,
  message: string,
  className?: string
) =>
  refusals > 0
    ? keyed(
        refusals,
        html`<p class=${className || nothing} id=${errorId} role="alert">
          ${message}
        </p>`
      )
    : nothing;

/**
 * Phone-override details for a number field when the Phone view is active and
 * the field holds a Phone value, or a tooltip/empty state otherwise.
 */
export interface PhoneMarkDetails {
  clear: () => void;
  descriptionId: string;
  desktop: string;
  icon: ReturnType<typeof html>;
  title: string;
  useDesktop: string;
  values: string;
}

export const phoneMarkState = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "number" | "select" }>,
  drafts: SettingsDrafts,
  textOf: Text,
  id: string
):
  | { kind: "none" }
  | { kind: "everyDevice"; tooltip: string }
  | ({ kind: "phone" } & PhoneMarkDetails) => {
  const { phone } = section;
  if (!phone) {
    return { kind: "none" };
  }
  if (!phone.keys.has(field.key)) {
    return { kind: "everyDevice", tooltip: textOf("phone.everyDevice") };
  }
  if (phone.set[field.key] === undefined) {
    return { kind: "none" };
  }
  let desktop: string;
  let phoneDisplay: string;
  if (field.type === "select") {
    const labelOf = (raw: string) => {
      const match = field.options.find(({ value }) => String(value) === raw);
      return match ? fieldWords(match.labelId, textOf) : raw;
    };
    desktop = labelOf(fieldText(field, phone.desktop));
    phoneDisplay = labelOf(fieldText(field, section.values));
  } else {
    const unit = textOf(`unit.${field.unit}`);
    // An Image without a width of its own fills its Column on desktop.
    const desktopText = fieldText(field, phone.desktop);
    desktop = desktopText
      ? `${desktopText}${unit}`
      : textOf("phone.fillsColumn");
    phoneDisplay = `${fieldText(field, section.values)}${unit}`;
  }
  const values = textOf("phone.values", {
    desktop,
    phone: phoneDisplay,
  });
  return {
    clear: () => drafts.onCommit(section, field, { badInput: false, text: "" }),
    descriptionId: `${id}-phone`,
    desktop,
    icon: html`<span aria-hidden="true" class="phone-icon"
      >${ICONS.phone}</span
    >`,
    kind: "phone",
    title: textOf("phone.title", { field: fieldWords(field.labelId, textOf) }),
    useDesktop: textOf("phone.useDesktop", { desktop }),
    values,
  };
};

const NO_PANEL_PHONE_MARK = {
  clear: nothing,
  description: nothing,
  descriptionId: undefined,
  icon: nothing,
  marked: false,
  tooltip: undefined,
} as const;

/** Panel / popover Phone mark: clear button + visually hidden both-values description. */
export const settingsPhoneMark = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "number" | "select" }>,
  drafts: SettingsDrafts,
  textOf: Text,
  id: string
) => {
  const state = phoneMarkState(section, field, drafts, textOf, id);
  if (state.kind === "none") {
    return NO_PANEL_PHONE_MARK;
  }
  if (state.kind === "everyDevice") {
    return { ...NO_PANEL_PHONE_MARK, tooltip: state.tooltip };
  }
  return {
    ...NO_PANEL_PHONE_MARK,
    clear: html`<button
      aria-label=${state.useDesktop}
      class="icon-button phone-clear"
      data-testid="phone-clear"
      data-tooltip=${state.values}
      type="button"
      @click=${state.clear}
    >
      ${ICONS.close}
    </button>`,
    description: html`<span class="visually-hidden" id=${state.descriptionId}
      >${textOf("phone.description", {
        title: state.title,
        values: state.values,
      })}</span
    >`,
    descriptionId: state.descriptionId,
    icon: state.icon,
    marked: true,
    tooltip: undefined,
  };
};

/** Shared state for a text, number, color, or select settings field. */
export const textFieldState = (
  section: SettingsSection,
  field: SettingsField,
  drafts: SettingsDrafts,
  tagsOf: (fieldId: string) => FieldTags,
  textOf: Text,
  {
    describedByMore,
    id,
    includeExtraError = true,
  }: {
    describedByMore?: string | undefined;
    id: string;
    includeExtraError?: boolean;
  }
) => {
  // Every enabled field that holds text or a URL takes Merge Tags.
  const tags =
    field.type === "text" && !field.disabled ? tagsOf(id) : NO_FIELD_TAGS;
  const descriptionId = `${id}-description`;
  const description = descriptionOf([field.descriptionId], tags.hint, textOf);
  const errorId = `${id}-error`;
  const extra = section.extras?.[field.key];
  const extraErrorId = `${id}-extra-error`;
  const extraRefusalId = `${id}-media-error`;
  const key = draftKey(section, field);
  const draft = drafts.draftOf(key);
  const refusals = draft?.refusals ?? 0;
  const refused = refusals > 0;
  const text = fieldText(field, section.values);
  const saves = renderLinkSaves(field, draft, tags, `${id}-saves`, textOf);
  const describedBy = [
    saves.describedBy,
    description ? descriptionId : "",
    refused ? errorId : "",
    includeExtraError && extra?.error ? extraErrorId : "",
    includeExtraError && extra?.refusal ? extraRefusalId : "",
    describedByMore,
  ]
    .filter(Boolean)
    .join(" ");
  const onInput = ({ currentTarget }: Event) =>
    drafts.onInput(section, field, typedIn(currentTarget as HTMLInputElement));
  const onCommit = ({ currentTarget }: Event) =>
    drafts.onCommit(
      section,
      field,
      typedIn(currentTarget as HTMLInputElement | HTMLSelectElement)
    );
  return {
    describedBy,
    description,
    descriptionId,
    draft,
    errorId,
    extra,
    extraErrorId,
    extraRefusalId,
    key,
    onCommit,
    onInput,
    refusals,
    refused,
    saves,
    tags,
    text,
  };
};

const LTR_INPUT_KEYS = new Set(["href", "language", "src", "thumbnail", "url"]);

const inputDirFor = (
  type: "number" | "text",
  field: SettingsField
): "auto" | "ltr" => {
  if (
    type === "number" ||
    field.type === "color" ||
    LTR_INPUT_KEYS.has(field.key)
  ) {
    return "ltr";
  }
  return "auto";
};

/**
 * Shared text or number `<input>` for both Settings panels and the Selection bar.
 */
export const renderTextInput = ({
  action,
  ariaLabel,
  field,
  id,
  idlePlace,
  limits,
  placeholder,
  state,
  tabIndex,
  type,
}: {
  action?: string;
  ariaLabel?: string;
  field: SettingsField;
  id: string;
  idlePlace?: Place;
  limits?: { max?: number; min: number };
  placeholder?: string;
  state: ReturnType<typeof textFieldState>;
  tabIndex?: "0" | "-1";
  type: "number" | "text";
}) => {
  const idle = idlePlace ? place(idlePlace) : nothing;
  const inputDir = inputDirFor(type, field);
  return html`
    <input
      aria-activedescendant=${state.tags.activeDescendant}
      aria-controls=${state.tags.controls}
      aria-describedby=${state.describedBy || nothing}
      aria-invalid=${state.refused ? "true" : "false"}
      aria-label=${ariaLabel ?? nothing}
      autocomplete="off"
      data-action=${action ?? nothing}
      data-draft-key=${state.key}
      ?data-merge-tags=${state.tags.takesTags}
      data-place=${state.draft ? place("settingsDraft") : idle}
      dir=${inputDir}
      ?disabled=${field.disabled ?? false}
      id=${id}
      max=${limits?.max ?? nothing}
      min=${limits?.min ?? nothing}
      placeholder=${placeholder ?? nothing}
      spellcheck="false"
      step=${limits ? "1" : nothing}
      tabindex=${tabIndex ?? nothing}
      type=${type}
      .value=${live(state.draft?.text ?? state.text)}
      @change=${state.onCommit}
      @input=${state.onInput}
    />
  `;
};

/**
 * Shared `<input role="switch">` for both Settings panels and the Selection bar.
 */
export const renderSwitchInput = ({
  action,
  checked,
  describedBy,
  draft,
  draftKeyValue,
  draftPlace,
  field,
  id,
  onCommit,
  refused,
  tabIndex,
}: {
  action?: string;
  checked: boolean;
  describedBy?: string;
  draft: boolean;
  draftKeyValue: string;
  draftPlace: Place;
  field: SettingsField;
  id: string;
  onCommit: (checked: boolean) => void;
  refused: boolean;
  tabIndex?: "0" | "-1";
}) => html`
  <input
    aria-describedby=${describedBy || nothing}
    aria-invalid=${refused ? "true" : "false"}
    data-action=${action ?? nothing}
    data-draft-key=${draftKeyValue}
    data-place=${draft ? place(draftPlace) : nothing}
    ?disabled=${field.disabled ?? false}
    id=${id}
    role="switch"
    tabindex=${tabIndex ?? nothing}
    type="checkbox"
    .checked=${live(checked)}
    @change=${({ currentTarget }: Event) =>
      onCommit((currentTarget as HTMLInputElement).checked)}
  />
`;
