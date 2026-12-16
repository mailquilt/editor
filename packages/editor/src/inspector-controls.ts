import { ROW_LAYOUTS } from "@mailquilt/core";
import type { Row } from "@mailquilt/core";
import { MAX_CORNERS, rowLayoutOf } from "@mailquilt/core/internal";
import type { SettingsField } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";
import { live } from "lit/directives/live.js";

import { renderUpload } from "./bar-control-views.js";
import { BORDER_KEYS, PADDING_KEYS } from "./bar-controls.js";
import type { Target } from "./bar-sections.js";
import { renderColorSwatchButton } from "./color-picker.js";
import {
  renderRefusalAlert,
  renderTextInput,
  settingsPhoneMark,
  textFieldState,
} from "./field-controls.js";
import { ICONS } from "./icons.js";
import type { MediaPickKind } from "./media-library.js";
import { fieldTags } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import { renderThumbnail } from "./row-thumbnail.js";
import { draftKey, fieldId, fieldText, fieldWords } from "./settings-drafts.js";
import type { SettingsSection } from "./settings-drafts.js";
import { renderField, renderFieldInfoTip } from "./settings-panel.js";

const PADDING_TICKS = [0, 8, 16, 24] as const;

const BORDER_STYLE_ICONS: Readonly<Record<string, TemplateResult>> = {
  dashed: ICONS.borderDashed,
  dotted: ICONS.borderDotted,
  solid: ICONS.borderSolid,
};

const CORNER_PRESETS_BUTTON = [
  { icon: ICONS.cornerSharp, pill: false, value: 0 },
  { icon: ICONS.cornerRounded, pill: false, value: 6 },
  { icon: ICONS.cornerLarge, pill: false, value: 12 },
  { icon: ICONS.cornerPill, pill: true, value: MAX_CORNERS },
] as const;

const CORNER_PRESETS_BOX = [
  { icon: ICONS.cornerSharp, pill: false, value: 0 },
  { icon: ICONS.cornerRounded, pill: false, value: 8 },
  { icon: ICONS.cornerLarge, pill: false, value: 16 },
] as const;

const EVERY_SIDE = "paddingEverySide";
/** Space above/below a section divider. */

export const inspectorControlStyles = css`
  /* ==================== STUDIO V2 INSPECTOR CONTROLS ==================== */
  .ins-section {
    padding: 12px 14px 14px;
  }

  .ins-hd {
    align-items: center;
    display: flex;
    justify-content: space-between;
    margin-block-end: 8px;
  }

  .ins-hd.compact {
    margin-block-end: 6px;
  }

  .ins-border-remove {
    height: 24px;
    width: 24px;
  }

  .ins-phone-clears {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin-block-start: 6px;
  }

  .ins-phone-clear-item {
    align-items: center;
    color: var(--mq-color-accent-strong);
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    gap: 2px;
  }

  .ins-phone-clear-item .phone-clear {
    height: 24px;
    width: 24px;
  }

  .ins-play-group {
    border: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
  }

  .ins-play-group legend {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    margin-block-end: var(--mq-space-2);
    padding: 0;
  }

  .settings label.ins-play-choice,
  .ins-play-choice {
    align-items: flex-start;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: flex;
    gap: 8px;
    padding: 8px 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .settings label.ins-play-choice:hover:not(.off),
    .ins-play-choice:hover:not(.off) {
      background: var(--mq-color-surface-hover);
    }
  }

  .settings label.ins-play-choice:has(input:checked),
  .ins-play-choice:has(input:checked) {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
  }

  .settings label.ins-play-choice.off,
  .ins-play-choice.off {
    cursor: default;
    opacity: 0.68;
  }

  .ins-play-choice input[type="radio"] {
    accent-color: var(--mq-color-accent);
    flex: none;
    height: 15px;
    margin: 2px 0 0;
    width: 15px;
  }

  .ins-play-words {
    display: flex;
    flex-direction: column;
    font-size: var(--mq-font-size-small);
    gap: 2px;
    min-width: 0;
  }

  .ins-play-words strong {
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .ins-play-words .meaning {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    line-height: 1.35;
  }

  .ins-play-failed {
    background: color-mix(in srgb, var(--mq-color-danger) 10%, transparent);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-danger);
    display: flex;
    flex-direction: column;
    font-size: var(--mq-font-size-small);
    gap: 4px;
    margin-block-start: 8px;
    padding: 8px 10px;
  }

  .ins-prop-lbl-wrap {
    align-items: center;
    display: inline-flex;
    gap: 4px;
    min-width: 0;
  }

  .ins-choice-phone {
    align-items: center;
    display: flex;
    gap: 4px;
    width: 100%;
  }

  .ins-choice-phone > .segments {
    flex: 1;
    min-width: 0;
  }

  .ins-choice-phone[data-phone-value] .segments {
    box-shadow: inset 0 0 0 1px var(--mq-color-accent);
  }

  .ins-choice-phone[data-phone-value] .segment[aria-pressed="true"] {
    background: var(--mq-color-accent-soft);
    color: var(--mq-color-accent-strong);
  }

  .ins-hd-title {
    align-items: baseline;
    color: var(--mq-color-text);
    display: inline-flex;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    gap: 4px;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .ins-hd-unit {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
  }

  /* Recessed pill track matching segmented controls so active tick reads clearly. */
  .ins-ticks {
    align-items: center;
    background: var(--_mq-segments-track);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-segments-track-shadow);
    display: inline-flex;
    gap: 2px;
    height: var(--_mq-ctrl-h-input, 30px);
    padding: 2px;
  }

  .app[data-phone] .ins-ticks {
    height: 34px;
  }

  .ins-tick {
    background: transparent;
    border: 0;
    border-radius: calc(var(--mq-radius-small) - 2px);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    font-size: var(--_mq-font-size-tag);
    font-variant-numeric: tabular-nums;
    font-weight: 500;
    height: 100%;
    min-width: 26px;
    padding: 0 5px;
    transition:
      background-color 140ms ease,
      color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .ins-tick:hover:not([aria-pressed="true"]) {
      color: var(--mq-color-text);
    }
  }

  .ins-tick[aria-pressed="true"] {
    background: var(--_mq-segment-chosen);
    box-shadow: var(--_mq-segment-chosen-shadow);
    color: var(--mq-color-text);
    font-weight: 600;
  }

  /* Architectural Inline Box-Model Schematic (Zero Popovers!) */
  .ins-schematic {
    --_mq-surface-well: var(--_mq-surface-well-nested);
    align-items: center;
    background: color-mix(
      in srgb,
      var(--mq-color-surface-muted) 65%,
      var(--mq-color-surface)
    );
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    display: grid;
    gap: 5px;
    grid-template-columns: 54px minmax(52px, 1fr) 54px;
    grid-template-rows: 28px 34px 28px;
    justify-items: center;
    padding: 8px 10px;
  }

  .app[data-phone] .ins-schematic {
    gap: 8px;
    grid-template-columns: 64px 96px 64px;
    grid-template-rows: 38px 40px 38px;
    justify-content: center;
    padding: 12px;
  }

  .ins-sch-slot {
    align-items: center;
    display: inline-flex;
    position: relative;
  }

  .ins-sch-slot.top {
    grid-column: 2;
    grid-row: 1;
  }

  .ins-sch-slot.left {
    grid-column: 1;
    grid-row: 2;
  }

  .ins-sch-slot.right {
    grid-column: 3;
    grid-row: 2;
  }

  .ins-sch-slot.bottom {
    grid-column: 2;
    grid-row: 3;
  }

  .ins-sch-slot input {
    -moz-appearance: textfield;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
    font-weight: 500;
    height: 26px;
    padding: 0 5px;
    text-align: center;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 50px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ins-sch-slot input:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .app[data-phone] .ins-sch-slot input {
    height: 38px;
    width: 64px;
  }

  .ins-sch-slot input::-webkit-inner-spin-button,
  .ins-sch-slot input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .ins-sch-slot input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 3px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .ins-sch-slot[data-phone-value] input {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-accent-strong);
  }

  .ins-sch-slot[data-invalid] input {
    border-color: var(--mq-color-danger);
  }

  .ins-sch-core {
    align-items: center;
    background: transparent;
    border: 1px dashed
      color-mix(in srgb, var(--mq-color-border-strong) 55%, transparent);
    border-radius: 6px;
    display: flex;
    grid-column: 2;
    grid-row: 2;
    height: 100%;
    justify-content: center;
    max-width: 112px;
    width: 100%;
  }

  .ins-link-toggle {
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
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ins-link-toggle:hover:not([aria-checked="true"]) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .ins-link-toggle:active {
    transform: scale(var(--_mq-press-scale));
  }

  .ins-link-toggle .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  .app[data-phone] .ins-link-toggle {
    height: 34px;
    width: 34px;
  }

  .ins-link-toggle[aria-checked="true"] {
    background: var(--mq-color-accent-soft);
    box-shadow: none;
    color: var(--mq-color-accent-strong);
  }

  .ins-sch-errors {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-block-start: 6px;
  }

  .ins-sch-errors .error {
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    margin: 0;
  }

  /* Progressive Inline Border (Collapses to Ghost "None +" when unset) */
  .ins-add-ghost {
    align-items: center;
    background: transparent;
    border: 1px dashed var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    font-size: var(--mq-font-size-small);
    height: var(--_mq-ctrl-h-input, 30px);
    justify-content: space-between;
    padding: 0 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 100%;
  }

  .ins-add-ghost:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .ins-add-ghost:hover {
      background: var(--mq-color-surface-hover);
      border-color: var(--_mq-ctrl-border-hover);
      color: var(--mq-color-text);
    }
  }

  .ins-add-ghost .icon {
    height: 14px;
    width: 14px;
  }

  .ins-border-card {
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
    padding: 8px;
    transition: opacity var(--_mq-dur-pop) var(--_mq-ease-out);

    @starting-style {
      opacity: 0;
    }
  }

  .ins-border-row {
    align-items: center;
    display: grid;
    gap: 6px;
    grid-template-columns: 74px minmax(0, 1fr);
  }

  .app[data-phone] .ins-border-row,
  .app[data-phone] .ins-corners-row {
    grid-template-columns: 88px minmax(0, 1fr);
  }

  .ins-border-card .segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
  }

  .ins-border-card .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    height: calc(var(--_mq-ctrl-h-input, 30px) - 4px);
    padding: 0;
  }

  .ins-border-card .segment .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  /* Corner Radius Presets beside numeric input */
  .ins-corners-row {
    align-items: center;
    display: grid;
    gap: 6px;
    grid-template-columns: 74px minmax(0, 1fr);
  }

  .ins-corners-row .segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
  }

  .ins-corners-row .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    height: calc(var(--_mq-ctrl-h-input, 30px) - 4px);
    padding: 0;
  }

  .ins-corners-row .segment .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  /* Inline Row Layout Thumbnails inside Inspector (balanced 2x3 grid) */
  .ins-layouts {
    display: grid;
    gap: 6px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ins-layout-btn {
    align-items: center;
    background: var(--_mq-surface-well);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    height: 36px;
    justify-content: center;
    padding: 6px 8px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .app[data-phone] .ins-layout-btn {
    height: 44px;
  }

  .ins-layout-btn .thumbnail > span {
    background: color-mix(in srgb, currentColor 14%, transparent);
    border-color: var(--mq-color-border-strong);
  }

  .ins-layout-btn:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .ins-layout-btn:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .ins-layout-btn[aria-pressed="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-accent-strong);
  }

  @media (forced-colors: active) {
    .ins-tick[aria-pressed="true"],
    .ins-link-toggle[aria-checked="true"],
    .ins-layout-btn[aria-pressed="true"],
    .ins-play-choice:has(input:checked) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* Compact Segmented Choice Row inside Inspector (aligned with .field.inline) */
  .ins-prop-row {
    align-items: center;
    display: grid;
    gap: 6px var(--_mq-ins-col-gap);
    grid-template-columns: minmax(0, 1fr) var(--_mq-ins-ctrl-w);
  }

  .app[data-phone] .ins-prop-row {
    grid-template-columns: minmax(0, 1fr) minmax(156px, 54%);
  }

  .ins-prop-lbl {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  .ins-prop-row .segments {
    border-radius: var(--mq-radius-small);
    padding: 2px;
  }

  .ins-prop-row .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    height: calc(var(--_mq-ctrl-h-input, 30px) - 4px);
  }

  .ins-prop-row .segment .icon {
    height: var(--_mq-icon-sm);
    width: var(--_mq-icon-sm);
  }

  /* Ancestor breadcrumb inside Inspector headers */
  .ins-crumbs {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    flex-wrap: nowrap;
    font-size: var(--_mq-font-size-tag);
    gap: 1px;
    margin-block: -3px -2px;
    margin-inline-start: -5px;
    min-width: 0;
    overflow: hidden;
  }

  .app[data-phone] .ins-crumbs {
    font-size: var(--mq-font-size-small);
    margin-block: 0;
  }

  .ins-crumb-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 5px;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    font-size: inherit;
    min-height: 24px;
    padding: 0 5px;
    transition:
      background-color 120ms ease,
      color 120ms ease;
    white-space: nowrap;
  }

  .app[data-phone] .ins-crumb-btn {
    min-height: 32px;
    padding: 0 6px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ins-crumb-btn:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .ins-crumb-sep {
    opacity: 0.45;
    padding: 0 1px;
    user-select: none;
  }

  .ins-title-row {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
    min-height: 28px;
  }

  .ins-head-title {
    color: var(--mq-color-text);
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Play button section inline in Inspector */
  .ins-play-inline {
    padding: 0 14px 12px;
  }

  .app[data-phone] .ins-play-inline {
    padding: 0 var(--mq-space-4) var(--mq-space-3);
  }

  /* Media Library & Upload action buttons below Image/Thumbnail URL field */
  .ins-media-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ins-media-btn {
    align-items: center;
    display: inline-flex;
    flex: 1 1 auto;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    justify-content: center;
    padding: 0 10px;
    white-space: nowrap;
  }

  .ins-media-btn .icon {
    height: 14px;
    width: 14px;
  }

  .app[data-phone] .ins-media-btn {
    min-height: 40px;
  }
`;

const SIDE_CLASSES = ["top", "right", "bottom", "left"] as const;

/**
 * Architectural inline Padding schematic: 4 numeric inputs around a dashed
 * inner content core holding the Link ("Same on every side") toggle, plus
 * quick 0 / 8 / 16 / 24 ticks. Zero popovers.
 */
export const renderInlinePadding = (
  section: SettingsSection,
  api: PanelApi
) => {
  const { drafts, text } = api;
  const sides = PADDING_KEYS.map((key) =>
    section.fields.find((field) => field.key === key)
  ).filter(
    (field): field is Extract<SettingsField, { type: "number" }> =>
      field?.type === "number"
  );
  const [top] = sides;
  if (sides.length !== 4 || !top) {
    return nothing;
  }

  const texts = sides.map((side) => fieldText(side, section.values));
  const set = section.phone?.set;
  const equal =
    texts.every((value) => value === texts[0]) &&
    (set === undefined ||
      sides.every(
        ({ key }) => (set[key] === undefined) === (set[top.key] === undefined)
      ));
  const same = equal && !api.bar.paddingBySide.has(section.targetId);

  const everySideField: SettingsField = {
    ...top,
    key: EVERY_SIDE,
    labelId: "bar.everySide",
  };
  const everySection: SettingsSection = {
    ...section,
    command: (changes) =>
      section.command(
        Object.fromEntries(sides.map(({ key }) => [key, changes[EVERY_SIDE]]))
      ),
    fields: [everySideField],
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
  const everyState = textFieldState(
    everySection,
    everySideField,
    drafts,
    fieldTags(api),
    text,
    { id: fieldId(section, everySideField) }
  );

  const commitAll = (value: string) => {
    drafts.drop(section, [...sides, everySideField]);
    drafts.onCommit(everySection, everySideField, {
      badInput: false,
      text: value,
    });
  };

  const toggleSame = () => {
    const nextSame = !same;
    drafts.drop(section, [...sides, everySideField]);
    api.showPaddingBySide(section.targetId, !nextSame);
    if (nextSame && !equal) {
      commitAll(texts[0] ?? "0");
    }
  };

  const bySideSection: SettingsSection = {
    ...section,
    onApplied: (changes) => {
      section.onApplied?.(changes);
      api.showPaddingBySide(section.targetId, true);
    },
  };

  const allSameNum = equal ? Number(texts[0]) : Number.NaN;
  const sideStates = sides.map((side, index) => {
    const activeSection = same
      ? {
          ...section,
          command: (changes: Record<string, unknown>) =>
            section.command(
              Object.fromEntries(
                sides.map(({ key }) => [key, changes[side.key]])
              )
            ),
        }
      : bySideSection;
    const id = fieldId(section, side);
    const mark = settingsPhoneMark(section, side, drafts, text, id);
    const state = textFieldState(
      activeSection,
      side,
      drafts,
      fieldTags(api),
      text,
      {
        describedByMore: mark.descriptionId,
        id,
      }
    );
    return { className: SIDE_CLASSES[index] ?? "top", id, mark, side, state };
  });

  return html`
    <div class="ins-section" data-testid="inline-padding">
      <div class="ins-hd">
        <span class="ins-hd-title"
          >${text("bar.padding")}<span aria-hidden="true" class="ins-hd-unit"
            >px</span
          ></span
        >
        <div class="ins-ticks" role="group" aria-label=${text("bar.padding")}>
          ${PADDING_TICKS.map(
            (tick) => html`
              <button
                aria-pressed=${allSameNum === tick ? "true" : "false"}
                class="ins-tick"
                data-action=${`padding-tick-${tick}`}
                type="button"
                @click=${() => {
                  api.showPaddingBySide(section.targetId, false);
                  commitAll(String(tick));
                }}
              >
                ${tick}
              </button>
            `
          )}
        </div>
      </div>
      <div class="ins-schematic">
        ${sideStates.map(({ className, id, mark, side, state }) => {
          const unit = text(`unit.${side.unit}`);
          return html`
            <div
              class=${`ins-sch-slot ${className}`}
              ?data-invalid=${state.refused}
              ?data-phone-value=${mark.marked}
              data-tooltip=${api.phone ? nothing : fieldWords(side.labelId, text)}
            >
              ${renderTextInput({
                ariaLabel: text("settings.numberLabel", {
                  label: fieldWords(side.labelId, text),
                  unit,
                }),
                field: side,
                id,
                limits: side,
                state,
                type: "number",
              })}
              ${mark.description}
            </div>
          `;
        })}
        <div class="ins-sch-core">
          <button
            aria-checked=${same ? "true" : "false"}
            aria-label=${text("bar.sameOnEverySide")}
            class="ins-link-toggle"
            data-action="padding-link"
            data-tooltip=${text("bar.sameOnEverySide")}
            role="switch"
            type="button"
            @click=${toggleSame}
          >
            ${ICONS.link}
          </button>
        </div>
      </div>
      ${
        sideStates.some(({ mark }) => mark.marked)
          ? html`<div class="ins-phone-clears">
              ${sideStates.map(({ mark, side }) =>
                mark.marked
                  ? html`<span class="ins-phone-clear-item">
                      ${mark.icon}
                      <span>${fieldWords(side.labelId, text)}</span>
                      ${mark.clear}
                    </span>`
                  : nothing
              )}
            </div>`
          : nothing
      }
      ${
        everyState.refused || sideStates.some(({ state }) => state.refused)
          ? html`<div class="ins-sch-errors">
              ${renderRefusalAlert(
                everyState.errorId,
                everyState.refusals,
                fieldWords(top.invalidMessageId, text, {
                  max: top.max,
                  min: top.min,
                }),
                "error"
              )}
              ${sideStates.map(({ side, state }) =>
                renderRefusalAlert(
                  state.errorId,
                  state.refusals,
                  fieldWords(side.invalidMessageId, text, {
                    max: side.max,
                    min: side.min,
                  }),
                  "error"
                )
              )}
            </div>`
          : nothing
      }
    </div>
  `;
};

/**
 * Progressive Inline Border: collapses to a quiet ghost "None +" button when
 * unset, and expands inline into width (px), line style (solid/dashed/dotted
 * SVGs), and color swatch + hex once added. Zero popovers.
 */
export const renderInlineBorder = (section: SettingsSection, api: PanelApi) => {
  const { drafts, text } = api;
  const widthField = section.fields.find(
    (field): field is Extract<SettingsField, { type: "number" }> =>
      field.key === "borderWidth" && field.type === "number"
  );
  const styleField = section.fields.find(
    (field): field is Extract<SettingsField, { type: "select" }> =>
      field.key === "borderStyle" && field.type === "select"
  );
  const colorField = section.fields.find(
    (field): field is Extract<SettingsField, { type: "color" }> =>
      field.key === "borderColor" && field.type === "color"
  );
  if (!(widthField && styleField && colorField)) {
    return nothing;
  }

  const widthValue = section.values.borderWidth;
  const widthKey = draftKey(section, widthField);
  const widthDraft = drafts.draftOf(widthKey);
  const hasBorder =
    (widthValue !== undefined && Number(widthValue) > 0) ||
    (widthDraft !== undefined && widthDraft.text.trim() !== "") ||
    section.values.borderColor !== undefined ||
    section.values.borderStyle !== undefined;

  if (!hasBorder) {
    return html`
      <div class="ins-prop-row" data-testid="inline-border">
        <span class="ins-prop-lbl">${text("bar.border")}</span>
        <button
          aria-label=${text("bar.valueOf", {
            label: text("bar.border"),
            value: text("settings.none"),
          })}
          class="ins-add-ghost"
          data-action="add-border"
          type="button"
          @click=${() => {
            drafts.onCommit(section, widthField, {
              badInput: false,
              text: "1",
            });
            api.focusMore({ draftKey: widthKey });
          }}
        >
          <span>${text("settings.none")}</span>${ICONS.plus}
        </button>
      </div>
    `;
  }

  const currentStyle = fieldText(styleField, section.values) || "solid";
  const widthId = fieldId(section, widthField);
  const widthSection: SettingsSection = {
    ...section,
    onApplied: (changes) => {
      section.onApplied?.(changes);
      const nextWidth = changes.borderWidth;
      if (
        (nextWidth === undefined || Number(nextWidth) <= 0) &&
        section.values.borderColor === undefined &&
        section.values.borderStyle === undefined
      ) {
        api.focusMore({ action: "add-border" });
      }
    },
  };
  const widthState = textFieldState(
    widthSection,
    widthField,
    drafts,
    fieldTags(api),
    text,
    { id: widthId }
  );
  const colorId = fieldId(section, colorField);
  const colorState = textFieldState(
    section,
    colorField,
    drafts,
    fieldTags(api),
    text,
    { id: colorId }
  );
  const colorEmpty = colorState.text.trim() === "";

  return html`
    <div data-testid="inline-border">
      <div class="ins-hd compact">
        <span class="ins-prop-lbl">${text("bar.border")}</span>
        <button
          aria-label=${text("settings.remove", { name: text("bar.border") })}
          class="icon-button ins-border-remove"
          data-action="remove-border"
          data-tooltip=${text("settings.remove", { name: text("bar.border") })}
          type="button"
          @click=${() => {
            const borderFields = section.fields.filter((f) =>
              (BORDER_KEYS as readonly string[]).includes(f.key)
            );
            drafts.drop(section, borderFields);
            const clearSection: SettingsSection = {
              ...section,
              command: () =>
                section.command({
                  borderColor: null,
                  borderStyle: null,
                  borderWidth: null,
                }),
            };
            drafts.onCommit(clearSection, widthField, {
              badInput: false,
              text: "",
            });
            api.focusMore({ action: "add-border" });
          }}
        >
          ${ICONS.minus}
        </button>
      </div>
      <div class="ins-border-card">
        <div class="ins-border-row">
          <div class="unit-field">
            ${renderTextInput({
              ariaLabel: text("settings.numberLabel", {
                label: fieldWords(widthField.labelId, text),
                unit: text(`unit.${widthField.unit}`),
              }),
              field: widthField,
              id: widthId,
              limits: widthField,
              state: widthState,
              type: "number",
            })}
            <span aria-hidden="true" class="unit"
              >${text(`unit.${widthField.unit}`)}</span
            >
          </div>
          <span
            aria-label=${fieldWords(styleField.labelId, text)}
            class="segments"
            role="group"
          >
            ${styleField.options.map(({ labelId, value }) => {
              const label = fieldWords(labelId, text);
              const icon = BORDER_STYLE_ICONS[String(value)];
              return html`
                <button
                  aria-label=${label}
                  aria-pressed=${String(value) === currentStyle ? "true" : "false"}
                  class="segment"
                  data-action=${`border-style-${value}`}
                  data-tooltip=${label}
                  type="button"
                  @click=${() =>
                    drafts.onCommit(section, styleField, {
                      badInput: false,
                      text: String(value),
                    })}
                >
                  ${icon ?? label}
                </button>
              `;
            })}
          </span>
        </div>
        <div class="color" ?data-empty=${colorEmpty}>
          ${renderColorSwatchButton(
            {
              allowEmpty: true,
              colorPicker: api.colorPicker,
              describedBy: colorState.describedBy,
              id: colorId,
              label: fieldWords(colorField.labelId, text),
              onCommit: (nextColor, mergeKey) =>
                drafts.onCommit(
                  section,
                  colorField,
                  {
                    badInput: false,
                    text: nextColor,
                  },
                  undefined,
                  mergeKey
                ),
              unsetColor: section.unsetColor,
              value: colorState.text,
            },
            text
          )}
          ${renderTextInput({
            ariaLabel: fieldWords(colorField.labelId, text),
            field: colorField,
            id: colorId,
            placeholder: text("settings.none"),
            state: colorState,
            type: "text",
          })}
        </div>
        ${renderRefusalAlert(
          widthState.errorId,
          widthState.refusals,
          fieldWords(widthField.invalidMessageId, text, {
            max: widthField.max,
            min: widthField.min,
          }),
          "error"
        )}
        ${renderRefusalAlert(
          colorState.errorId,
          colorState.refusals,
          fieldWords(colorField.invalidMessageId, text),
          "error"
        )}
      </div>
    </div>
  `;
};

/**
 * Corner radius input paired with crisp SVG corner-arc preset buttons.
 */
export const renderCornerControl = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "number" }>,
  api: PanelApi,
  includePill: boolean,
  infoNote?: string
) => {
  const { drafts, text } = api;
  const presets = includePill ? CORNER_PRESETS_BUTTON : CORNER_PRESETS_BOX;
  const id = fieldId(section, field);
  const noteId = infoNote ? `${id}-note` : undefined;
  const state = textFieldState(section, field, drafts, fieldTags(api), text, {
    describedByMore: noteId,
    id,
  });
  const currentNum = Number(state.text || field.default || 0);
  const unit = text(`unit.${field.unit}`);
  const fieldLabel = fieldWords(field.labelId, text);
  return html`
    <div class="field">
      <div class="field-label-row">
        <label for=${id}>${fieldLabel}</label>
        ${renderFieldInfoTip(fieldLabel, infoNote ?? "", false, text)}
      </div>
      ${
        infoNote && noteId
          ? html`<span class="visually-hidden" id=${noteId}>${infoNote}</span>`
          : nothing
      }
      <div class="ins-corners-row">
        <div class="unit-field">
          ${renderTextInput({
            ariaLabel: text("settings.numberLabel", {
              label: fieldWords(field.labelId, text),
              unit,
            }),
            field,
            id,
            limits: field,
            state,
            type: "number",
          })}
          <span aria-hidden="true" class="unit">${unit}</span>
        </div>
        <span
          aria-label=${fieldWords(field.labelId, text)}
          class="segments"
          role="group"
        >
          ${presets.map(({ icon, pill, value }) => {
            const label = pill
              ? text("style.pill")
              : text("style.pixels", { value });
            return html`
              <button
                aria-label=${label}
                aria-pressed=${currentNum === value ? "true" : "false"}
                class="segment"
                data-action=${`corner-${value}`}
                data-tooltip=${label}
                type="button"
                @click=${() =>
                  drafts.onCommit(section, field, {
                    badInput: false,
                    text: String(value),
                  })}
              >
                ${icon}
              </button>
            `;
          })}
        </span>
      </div>
      ${renderRefusalAlert(
        state.errorId,
        state.refusals,
        fieldWords(field.invalidMessageId, text, {
          max: field.max,
          min: field.min,
        }),
        "error"
      )}
    </div>
  `;
};

/**
 * Inline Row column layout selector inside the Inspector.
 */
export const renderRowLayoutControl = (row: Row, api: PanelApi) => {
  const { text } = api;
  const current = rowLayoutOf(row);
  return html`
    <div class="ins-hd">
      <span class="ins-hd-title">${text("bar.columns")}</span>
    </div>
    <div aria-label=${text("bar.columns")} class="ins-layouts" role="group">
      ${ROW_LAYOUTS.map(
        (layout) => html`
          <button
            aria-label=${text("bar.layout", { layout })}
            aria-pressed=${layout === current ? "true" : "false"}
            class="ins-layout-btn"
            data-action=${`layout-${layout}`}
            data-tooltip=${text("bar.layout", { layout })}
            type="button"
            @click=${() => api.setRowLayout(row.id, layout)}
          >
            ${renderThumbnail(layout)}
          </button>
        `
      )}
    </div>
  `;
};

/**
 * Inline segmented icon/label strip for select fields like Align, Heading Level,
 * or Vertical Align right inside the Inspector.
 */
export const renderInlineChoiceField = (
  section: SettingsSection,
  field: Extract<SettingsField, { type: "select" }>,
  api: PanelApi,
  options: {
    icons?: Readonly<Record<string, TemplateResult>>;
    short?: (value: number | string) => string;
  } = {}
) => {
  const { drafts, text } = api;
  const current = fieldText(field, section.values);
  const label = fieldWords(field.labelId, text);
  const id = fieldId(section, field);
  const mark = settingsPhoneMark(section, field, drafts, text, id);
  return html`
    <div class="ins-prop-row" ?data-phone-value=${mark.marked}>
      <span class="ins-prop-lbl-wrap">
        <span class="ins-prop-lbl">${label}</span>
        ${mark.icon}
      </span>
      <span class="ins-choice-phone" ?data-phone-value=${mark.marked}>
        <span
          aria-describedby=${mark.descriptionId ?? nothing}
          aria-label=${label}
          class="segments"
          role="group"
        >
          ${field.options.map(({ labelId, value }) => {
            const optionLabel = fieldWords(labelId, text);
            const icon = options.icons?.[String(value)];
            const shown = icon ?? options.short?.(value) ?? optionLabel;
            return html`
              <button
                aria-label=${icon ? optionLabel : nothing}
                aria-pressed=${String(value) === current ? "true" : "false"}
                class="segment"
                data-action=${`choice-${field.key}-${value}`}
                data-tooltip=${icon || options.short ? optionLabel : nothing}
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
        ${mark.clear} ${mark.description}
      </span>
    </div>
  `;
};

/**
 * Renders the Video block's Play button choices inline as a radio group inside
 * the Inspector (zero popovers, works identically on desktop and phone).
 */
export const renderInspectorPlay = (
  section: SettingsSection,
  target: Target,
  api: PanelApi
) => {
  const field = section.fields.find(({ key }) => key === "play");
  if (target.kind !== "block" || field?.type !== "select") {
    return nothing;
  }
  const { block } = target.position;
  const { text, uploadImage, videos } = api;
  const name = text("bar.playButton");
  const chosen = videos.isAdding(block.id)
    ? "on"
    : String(section.values.play ?? field.default);
  const failure = videos.failureOf(block.id);
  const failureId = `ins-${section.id}-play-failed`;
  return html`
    <div class="ins-play-inline" data-testid="inline-play">
      <fieldset class="ins-play-group">
        <legend>${name}</legend>
        ${field.options.map(({ descriptionId, labelId, value }) => {
          const optionId = `ins-play-${value}`;
          const off =
            value === "on" &&
            !uploadImage &&
            section.values.playThumbnail === undefined;
          const meaning = off ? "play.on.noUploads" : descriptionId;
          return html`
            <label
              class=${off ? "ins-play-choice off" : "ins-play-choice"}
              for=${optionId}
            >
              <input
                aria-describedby=${meaning ? `${optionId}-meaning` : nothing}
                ?disabled=${off}
                id=${optionId}
                name="ins-play"
                type="radio"
                .checked=${live(value === chosen)}
                .value=${String(value)}
                @change=${() =>
                  videos.choosePlay(block.id, value as "below" | "none" | "on")}
              />
              <span class="ins-play-words">
                <strong>${fieldWords(labelId, text)}</strong>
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
      ${
        failure
          ? html`<div
              class="ins-play-failed"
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
    </div>
  `;
};

/**
 * Action row below Image URL / Thumbnail URL when `media` or `pickImage` is
 * provided: "Choose from library" (or "Choose image") right beside "Upload image"
 * when `uploadImage` is also supplied.
 */
export const renderMediaInspectorActions = (
  blockId: string,
  kind: MediaPickKind,
  api: PanelApi
) => {
  if (!(api.openMedia && api.mediaPickerMode)) {
    return nothing;
  }
  const { mediaPickerMode, openMedia, text, uploadImage } = api;
  const label = text(
    mediaPickerMode === "pick" ? "media.chooseImage" : "media.chooseFromLibrary"
  );
  return html`
    <div class="ins-media-actions" data-testid="inspector-media-actions">
      <button
        aria-haspopup=${mediaPickerMode === "library" ? "dialog" : nothing}
        class="text-button ins-media-btn"
        data-action="choose-image"
        type="button"
        @click=${(event: MouseEvent) =>
          openMedia(
            blockId,
            kind,
            event.currentTarget as HTMLElement,
            event.detail === 0
          )}
      >
        ${ICONS.image}<span>${label}</span>
      </button>
      ${
        uploadImage
          ? renderUpload(blockId, uploadImage, text("bar.uploadImage"), {
              className: "text-button ins-media-btn",
              icon: ICONS.export,
            })
          : nothing
      }
    </div>
  `;
};

export const renderSingleField = (
  section: SettingsSection,
  field: SettingsField,
  api: PanelApi
) =>
  renderField(
    section,
    field,
    api.drafts,
    fieldTags(api),
    api.text,
    api.colorPicker
  );
