import {
  BUILTIN_CUSTOM_BLOCKS,
  countdownBlock,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
  ApplyResult,
  Block,
  Command,
  CountdownBlockProps,
  CustomBlockDefinition,
  EmailSettings,
  EmailStyle,
  PublicSettingsField,
  PublicSettingsListItemField,
} from "@mailquilt/core";
import { hexColor, MERGE_TAG } from "@mailquilt/core/internal";
import { css, html, nothing, svg } from "lit";
import type { TemplateResult } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";

import { place } from "./editor-places.js";
import { icon, ICONS } from "./icons.js";
import { isAllowedLinkEntry, linkToSave } from "./links.js";
import type { PanelApi } from "./panel-api.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";
import type { Device } from "./top-bar.js";

/**
 * Direction A (First-Class Citizens) for Custom Blocks & the built-in Countdown Block:
 * - Live ticking tabular-numeral Countdown preview on the email paper (paused when
 *   document is hidden, reduced motion is requested, or target date has passed).
 * - Sanitized live canvas preview for any registered Custom Block.
 * - Calm dashed Mail Quilt slot for unregistered Custom Blocks in saved emails.
 * - Auto-generated Studio v2 Right Inspector supporting all 10 `PublicSettingsField` types.
 */

export type CustomBlock = Extract<Block, { type: "custom" }>;

const SAFE_SVG_PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/u;
const EXACT_MERGE_TAG = new RegExp(`^${MERGE_TAG.source}$`, "u");
const NO_COLOR = "#ffffff";

const CUSTOM_CUBE_ICON = icon(
  svg`<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" /><path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />`
);

const ICON_MAP: Readonly<Record<string, TemplateResult>> = {
  bookmark: ICONS.bookmark,
  clock: ICONS.clock,
  code: ICONS.code,
  file: ICONS.file,
  image: ICONS.image,
  info: ICONS.info,
  link: ICONS.link,
  mail: ICONS.mail,
  send: ICONS.send,
  sparkles: ICONS.sparkles,
};

/** Resolves a Custom Block's icon key or safe SVG path into a 16px line icon. */
export const customBlockIcon = (
  iconSpec: string | undefined
): TemplateResult => {
  if (!iconSpec) {
    return CUSTOM_CUBE_ICON;
  }
  const named = ICON_MAP[iconSpec];
  if (named) {
    return named;
  }
  const trimmed = iconSpec.trim();
  if (
    trimmed.length > 0 &&
    trimmed.length <= 512 &&
    SAFE_SVG_PATH.test(trimmed)
  ) {
    return icon(svg`<path d=${trimmed} />`);
  }
  return CUSTOM_CUBE_ICON;
};

/** Built-in Custom Block type identifiers (e.g. `"countdown"`). */
export const BUILTIN_CUSTOM_TYPE_SET: ReadonlySet<string> = new Set(
  BUILTIN_CUSTOM_BLOCKS.map(({ type }) => type)
);

const pad2 = (value: number) =>
  String(Math.max(0, Math.floor(value))).padStart(2, "0");

const draftKeyFor = (blockId: string, fieldKey: string) =>
  `${blockId}:${fieldKey}`;

const omitRecordKey = (
  record: Readonly<Record<string, unknown>>,
  keyToOmit: string
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(record).filter(([key]) => key !== keyToOmit)
  );

/** Converts an ISO 8601 date string to `<input type="datetime-local">` value (`YYYY-MM-DDTHH:mm`). */
export const isoToDatetimeLocal = (iso: string): string => {
  const trimmed = iso.trim();
  if (!trimmed || EXACT_MERGE_TAG.test(trimmed)) {
    return "";
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return "";
  }
  const date = new Date(parsed);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

/** Converts a `<input type="datetime-local">` value back to a clean UTC ISO 8601 string. */
export const datetimeLocalToIso = (localValue: string): string | undefined => {
  const trimmed = localValue.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  return parsed.toISOString().replace(/\.\d{3}Z$/u, "Z");
};

export const computeCountdownParts = (targetDate: string, nowMs: number) => {
  const trimmed = targetDate.trim();
  if (EXACT_MERGE_TAG.test(trimmed)) {
    return {
      expired: false,
      isTag: true,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isNaN(targetMs)) {
    return {
      expired: false,
      isTag: false,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return {
      expired: true,
      isTag: false,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  return {
    expired: false,
    isTag: false,
    parts: {
      days: Math.floor(totalSeconds / 86_400),
      hours: Math.floor((totalSeconds % 86_400) / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
      seconds: totalSeconds % 60,
    },
  };
};

export interface CustomFieldDraft {
  error?: string | undefined;
  refusals: number;
  text: string;
}

export interface CustomBlockControllerHost {
  apply: (command: Command) => ApplyResult | undefined;
  requestUpdate: () => void;
  say: (words: string) => void;
  text: Text;
}

export const createCustomBlockController = ({
  apply,
  requestUpdate,
  say,
  text,
}: CustomBlockControllerHost) => {
  const drafts = new Map<string, CustomFieldDraft>();

  const commitData = (
    block: CustomBlock,
    definition: CustomBlockDefinition,
    fieldKey: string,
    nextData: Record<string, unknown>,
    draftText: string
  ): boolean => {
    const key = draftKeyFor(block.id, fieldKey);
    if (definition.validate) {
      const check = definition.validate(nextData);
      if (!check.ok) {
        const refusals = (drafts.get(key)?.refusals ?? 0) + 1;
        drafts.set(key, { error: check.reason, refusals, text: draftText });
        requestUpdate();
        return false;
      }
    }
    const result = apply({
      blockId: block.id,
      props: { data: nextData },
      type: "updateBlockProps",
    });
    if (result?.ok || result?.code === "unchanged") {
      drafts.delete(key);
      requestUpdate();
      return true;
    }
    const refusals = (drafts.get(key)?.refusals ?? 0) + 1;
    drafts.set(key, {
      error: result?.reason ?? text("custom.invalidNumber"),
      refusals,
      text: draftText,
    });
    requestUpdate();
    return false;
  };

  return {
    clear() {
      if (drafts.size > 0) {
        drafts.clear();
      }
    },

    commitField(
      block: CustomBlock,
      definition: CustomBlockDefinition,
      field: PublicSettingsField,
      rawValue: unknown,
      draftText = String(rawValue ?? "")
    ): boolean {
      const nextData =
        rawValue === undefined || rawValue === ""
          ? omitRecordKey(block.props.data, field.key)
          : { ...block.props.data, [field.key]: rawValue };
      return commitData(block, definition, field.key, nextData, draftText);
    },

    draftOf(blockId: string, fieldKey: string): CustomFieldDraft | undefined {
      return drafts.get(draftKeyFor(blockId, fieldKey));
    },

    failField(
      blockId: string,
      fieldKey: string,
      draftText: string,
      error: string
    ) {
      const key = draftKeyFor(blockId, fieldKey);
      const refusals = (drafts.get(key)?.refusals ?? 0) + 1;
      drafts.set(key, { error, refusals, text: draftText });
      requestUpdate();
    },

    onListChange(
      block: CustomBlock,
      definition: CustomBlockDefinition,
      field: Extract<PublicSettingsField, { type: "list" }>,
      nextItems: readonly Record<string, unknown>[],
      announcement?: string
    ) {
      const nextData: Record<string, unknown> = {
        ...block.props.data,
        [field.key]: nextItems,
      };
      if (
        commitData(block, definition, field.key, nextData, "") &&
        announcement
      ) {
        say(announcement);
      }
    },

    setDraft(blockId: string, fieldKey: string, value: string) {
      const key = draftKeyFor(blockId, fieldKey);
      const prev = drafts.get(key);
      drafts.set(key, {
        error: prev?.error,
        refusals: prev?.refusals ?? 0,
        text: value,
      });
      requestUpdate();
    },
  };
};

export type CustomBlockController = ReturnType<
  typeof createCustomBlockController
>;

export const customBlockStyles = css`
  /* Live tabular-numeral Countdown on the email paper */
  .countdown-wrap {
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }

  .countdown-label {
    font-size: 13px;
    font-weight: 600;
    line-height: 18px;
    margin: 0 0 10px;
  }

  .countdown-expired {
    font-size: 16px;
    font-weight: 600;
    line-height: 24px;
    margin: 0;
  }

  .countdown-tiles {
    display: inline-flex;
    flex-wrap: wrap;
    font-variant-numeric: tabular-nums;
    gap: 10px;
    justify-content: center;
  }

  .countdown-unit {
    align-items: center;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .countdown-digit-box {
    border-radius: 6px;
    font-size: 24px;
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    line-height: 28px;
    min-width: 52px;
    padding: 10px 14px;
    text-align: center;
  }

  .countdown-unit-label {
    font-size: 11px;
    letter-spacing: 0.06em;
    line-height: 14px;
    text-transform: uppercase;
  }

  .countdown-minimal {
    align-items: flex-start;
    display: inline-flex;
    font-variant-numeric: tabular-nums;
    gap: 8px;
    justify-content: center;
  }

  .countdown-minimal-digit {
    font-size: 24px;
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    line-height: 28px;
  }

  .countdown-colon {
    font-size: 22px;
    font-weight: 700;
    line-height: 28px;
  }

  .countdown-pill {
    border-radius: 999px;
    display: inline-block;
    font-size: 18px;
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 24px;
    padding: 10px 20px;
  }

  .countdown-img {
    display: block;
    height: auto;
    margin: 0 auto;
    max-width: 100%;
  }

  /* Calm dashed Mail Quilt slot for unregistered Custom Blocks */
  .custom-unregistered-slot {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1.5px dashed var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    display: flex;
    flex-direction: column;
    font:
      400 13px / 1.45 var(--mq-font-family),
      sans-serif;
    gap: 4px;
    justify-content: center;
    padding: 18px 16px;
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }

  .custom-unregistered-slot .icon {
    color: var(--mq-color-text-muted);
    height: 22px;
    width: 22px;
  }

  .custom-unregistered-slot b {
    color: var(--mq-color-text);
    font-size: 14px;
    font-weight: 600;
  }

  .custom-unregistered-slot code {
    background: var(--mq-color-surface-hover);
    border: 1px solid var(--mq-color-border);
    border-radius: 4px;
    color: var(--mq-color-text);
    font-family: var(--_mq-font-family-code);
    font-size: 12px;
    padding: 1px 6px;
  }

  /* Custom Block Inspector textarea & datetime & list inputs */
  .settings textarea.custom-textarea {
    background-color: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    color-scheme: var(--mq-color-scheme);
    font: inherit;
    line-height: 1.45;
    min-height: 76px;
    padding: 7px 9px;
    resize: none;
    transition:
      border-color 120ms ease,
      box-shadow 120ms ease;
    width: 100%;
  }

  .settings textarea.custom-textarea:focus {
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .settings input[type="datetime-local"] {
    color-scheme: var(--mq-color-scheme);
  }

  .app[data-phone] .settings input[type="datetime-local"],
  .app[data-phone] .settings textarea.custom-textarea {
    font-size: 16px;
  }

  .custom-list-item-fields {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .custom-list-subfield {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .custom-list-subfield label {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-weight: 500;
  }

  .custom-unregistered-ins {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    display: flex;
    flex-direction: column;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    line-height: 1.45;
    padding: 10px 12px;
  }

  .custom-unregistered-ins code {
    align-self: flex-start;
    background: var(--mq-color-surface-hover);
    border: 1px solid var(--mq-color-border);
    border-radius: 4px;
    color: var(--mq-color-text);
    font-family: var(--_mq-font-family-code);
    font-size: 12px;
    padding: 1px 6px;
  }
`;

export interface CustomDrawContext {
  block: CustomBlock;
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>;
  device: Device;
  lang: string;
  nowMs: number;
  settings: EmailSettings;
  style: EmailStyle;
  text: Text;
}

const renderCountdownDigits = (
  visualStyle: "boxed" | "minimal" | "pill",
  units: readonly { label: string; value: string }[],
  colors: { bg: string; digitColor: string; labelColor: string }
): TemplateResult => {
  if (visualStyle === "minimal") {
    return html`<div class="countdown-minimal" data-style="minimal">
      ${units.map(
        ({ label, value }, index) => html`
          ${
            index > 0
              ? html`<span
                  aria-hidden="true"
                  class="countdown-colon"
                  style=${styleProperties({ color: colors.labelColor })}
                  >:</span
                >`
              : nothing
          }
          <div class="countdown-unit">
            <span
              class="countdown-minimal-digit"
              style=${styleProperties({ color: colors.digitColor })}
              >${value}</span
            >
            <span
              class="countdown-unit-label"
              style=${styleProperties({ color: colors.labelColor })}
              >${label}</span
            >
          </div>
        `
      )}
    </div>`;
  }
  if (visualStyle === "pill") {
    const summary = units
      .map(({ label, value }) => `${value}${label.charAt(0).toLowerCase()}`)
      .join(" : ");
    return html`<span
      class="countdown-pill"
      data-style="pill"
      style=${styleProperties({
        "background-color": colors.bg,
        color: colors.digitColor,
      })}
      >${summary}</span
    >`;
  }
  return html`<div class="countdown-tiles" data-style="boxed">
    ${units.map(
      ({ label, value }) => html`
        <div class="countdown-unit">
          <span
            class="countdown-digit-box"
            style=${styleProperties({
              "background-color": colors.bg,
              color: colors.digitColor,
            })}
            >${value}</span
          >
          <span
            class="countdown-unit-label"
            style=${styleProperties({ color: colors.labelColor })}
            >${label}</span
          >
        </div>
      `
    )}
  </div>`;
};

const renderCountdownLabel = (trimmedLabel: string, labelColor: string) =>
  trimmedLabel
    ? html`<p
        class="countdown-label"
        style=${styleProperties({ color: labelColor })}
      >
        ${trimmedLabel}
      </p>`
    : nothing;

const renderCountdownCanvas = (
  data: Partial<CountdownBlockProps>,
  settings: EmailSettings,
  style: EmailStyle,
  nowMs: number,
  lang: string,
  text: Text
) => {
  const visualStyle = data.style ?? "boxed";
  const bg = data.backgroundColor ?? "#14161a";
  const labelColor = data.labelColor ?? "#52525b";
  const fallbackDigit =
    visualStyle === "minimal" ? (style.textColor ?? "#14161a") : "#ffffff";
  const digitColor = data.digitColor ?? fallbackDigit;
  const { fontFamily } = settings;
  const trimmedLabel = data.label?.trim() ?? "";

  if (data.imageUrl?.trim()) {
    const alt = trimmedLabel
      ? `${trimmedLabel} (${data.targetDate ?? ""})`
      : `Countdown ending ${data.targetDate ?? ""}`;
    return html`
      <div
        class="padded-block countdown-wrap"
        data-testid="countdown-block"
        lang=${lang}
        style=${styleProperties({ "font-family": fontFamily })}
      >
        ${renderCountdownLabel(trimmedLabel, labelColor)}
        <img
          alt=${alt}
          class="countdown-img"
          draggable="false"
          src=${data.imageUrl}
        />
      </div>
    `;
  }

  const { expired, isTag, parts } = computeCountdownParts(
    data.targetDate ?? "",
    nowMs
  );

  if (expired) {
    return html`
      <div
        class="padded-block countdown-wrap"
        data-testid="countdown-block"
        data-expired="true"
        lang=${lang}
        style=${styleProperties({ "font-family": fontFamily })}
      >
        <p
          class="countdown-expired"
          style=${styleProperties({ color: labelColor })}
        >
          ${data.expiredMessage ?? "Offer ended"}
        </p>
      </div>
    `;
  }

  const fmt = (n: number) => (isTag ? "--" : pad2(n));
  const units = [
    { label: text("countdown.days"), value: fmt(parts.days) },
    { label: text("countdown.hours"), value: fmt(parts.hours) },
    { label: text("countdown.min"), value: fmt(parts.minutes) },
    { label: text("countdown.sec"), value: fmt(parts.seconds) },
  ];

  return html`
    <div
      class="padded-block countdown-wrap"
      data-testid="countdown-block"
      lang=${lang}
      style=${styleProperties({ "font-family": fontFamily })}
    >
      ${renderCountdownLabel(trimmedLabel, labelColor)}
      ${renderCountdownDigits(visualStyle, units, { bg, digitColor, labelColor })}
    </div>
  `;
};

export const renderCustomCanvas = ({
  block,
  customBlocks,
  device,
  lang,
  nowMs,
  settings,
  style,
  text,
}: CustomDrawContext) => {
  const { customType, data } = block.props;
  const definition = customBlocks.get(customType);

  if (definition === countdownBlock) {
    return renderCountdownCanvas(
      data as Partial<CountdownBlockProps>,
      settings,
      style,
      nowMs,
      lang,
      text
    );
  }

  if (definition) {
    try {
      const renderer = definition.renderCanvas ?? definition.renderHtml;
      const raw = renderer(data ?? {}, { device, settings, style });
      const sanitized = sanitizeEmailHtml(raw, { allowMsoConditionals: false });
      if (sanitized.trim() !== "") {
        return html`
          <div
            class="padded-block"
            data-custom-type=${customType}
            data-testid="custom-block-canvas"
            lang=${lang}
          >
            ${unsafeHTML(sanitized)}
          </div>
        `;
      }
    } catch (error) {
      console.error(
        `<mail-quilt> failed rendering Custom Block "${customType}"`,
        error
      );
    }
  }

  return html`
    <div class="padded-block" data-testid="custom-unregistered-slot">
      <div class="ui custom-unregistered-slot" lang=${text("language")}>
        ${CUSTOM_CUBE_ICON}
        <b
          >${definition ? definition.label : text("custom.unregistered", { type: customType })}</b
        >
        ${definition ? nothing : html`<code>${customType}</code>`}
        <span>${text("custom.unregisteredBody")}</span>
      </div>
    </div>
  `;
};

/** Whether a `select` field is compact enough to render as a segmented control. */
const isSegmentedSelect = (
  field: Extract<PublicSettingsField, { type: "select" }>
) =>
  field.options.length > 0 &&
  field.options.length <= 3 &&
  field.options.every(({ label }) => label.length <= 12);

const renderCustomFieldError = (
  errorId: string,
  draft: CustomFieldDraft | undefined
) =>
  draft?.error && draft.refusals > 0
    ? keyed(
        draft.refusals,
        html`<p class="error" id=${errorId} role="alert">${draft.error}</p>`
      )
    : nothing;

const renderListSubfield = (
  block: CustomBlock,
  definition: CustomBlockDefinition,
  listField: Extract<PublicSettingsField, { type: "list" }>,
  items: readonly Record<string, unknown>[],
  index: number,
  sub: PublicSettingsListItemField,
  itemName: string,
  controller: CustomBlockController,
  text: Text
) => {
  const entry = items[index] ?? {};
  const value = entry[sub.key];
  const strValue = value === undefined || value === null ? "" : String(value);
  const subId = `custom-${block.id}-${listField.key}-${index}-${sub.key}`;

  const commitSub = (raw: string) => {
    let parsed: unknown = raw;
    if (sub.type === "number") {
      const trimmed = raw.trim();
      parsed = trimmed === "" ? undefined : Number(trimmed);
      if (parsed !== undefined && Number.isNaN(parsed)) {
        return;
      }
    } else if (sub.type === "url") {
      const trimmed = raw.trim();
      if (trimmed === "") {
        parsed = undefined;
      } else {
        const saved = linkToSave(trimmed);
        if (!isAllowedLinkEntry(saved)) {
          return;
        }
        parsed = saved;
      }
    } else if (raw === "") {
      parsed = undefined;
    }
    const nextItems = items.map((item, idx) => {
      if (idx !== index) {
        return item;
      }
      return parsed === undefined
        ? omitRecordKey(item, sub.key)
        : { ...item, [sub.key]: parsed };
    });
    controller.onListChange(block, definition, listField, nextItems);
  };

  if (sub.type === "color") {
    const empty = strValue.trim() === "";
    return html`
      <div class="custom-list-subfield">
        <label for=${subId}>${sub.label}</label>
        <div class="color" ?data-empty=${empty}>
          <input
            aria-label=${text("settings.picker", { label: `${itemName} ${sub.label}` })}
            type="color"
            .value=${live(hexColor(strValue) ?? NO_COLOR)}
            @change=${(event: Event) =>
              commitSub((event.currentTarget as HTMLInputElement).value)}
          />
          <input
            aria-label=${text("settings.listItem", {
              label: sub.label,
              name: itemName,
            })}
            id=${subId}
            placeholder=${sub.placeholder ?? text("settings.none")}
            type="text"
            .value=${live(strValue)}
            @change=${(event: Event) =>
              commitSub((event.currentTarget as HTMLInputElement).value)}
          />
        </div>
      </div>
    `;
  }

  return html`
    <div class="custom-list-subfield">
      <label for=${subId}>${sub.label}</label>
      <input
        aria-label=${text("settings.listItem", {
          label: sub.label,
          name: itemName,
        })}
        id=${subId}
        placeholder=${sub.placeholder ?? nothing}
        type=${sub.type === "number" ? "number" : "text"}
        .value=${live(strValue)}
        @change=${(event: Event) =>
          commitSub((event.currentTarget as HTMLInputElement).value)}
      />
    </div>
  `;
};

interface PublicFieldContext {
  api: PanelApi;
  block: CustomBlock;
  controller: CustomBlockController;
  definition: CustomBlockDefinition;
  describedBy: string;
  description: TemplateResult | typeof nothing;
  draft: CustomFieldDraft | undefined;
  error: ReturnType<typeof renderCustomFieldError>;
  id: string;
  raw: unknown;
}

const renderSelectPublicField = (
  field: Extract<PublicSettingsField, { type: "select" }>,
  {
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const current = raw === undefined ? "" : String(raw);
  if (isSegmentedSelect(field)) {
    return html`
      <div class="field">
        <label for=${id}>${field.label}</label>
        <div
          aria-label=${field.label}
          class="segments"
          data-testid=${`custom-field-${field.key}`}
          id=${id}
          role="group"
        >
          ${field.options.map(
            (opt) => html`
              <button
                aria-pressed=${String(opt.value) === current ? "true" : "false"}
                class="segment"
                data-action=${`custom-${field.key}-${opt.value}`}
                type="button"
                @click=${() =>
                  controller.commitField(
                    block,
                    definition,
                    field,
                    opt.value,
                    String(opt.value)
                  )}
              >
                ${opt.label}
              </button>
            `
          )}
        </div>
        ${description} ${error}
      </div>
    `;
  }
  return html`
    <div class="field inline">
      <label for=${id}>${field.label}</label>
      <div class="select-field">
        <select
          aria-describedby=${describedBy || nothing}
          aria-invalid=${draft?.error ? "true" : "false"}
          id=${id}
          .value=${live(current)}
          @change=${(event: Event) => {
            const { value: selectedStr } =
              event.currentTarget as HTMLSelectElement;
            const matched = field.options.find(
              (opt) => String(opt.value) === selectedStr
            );
            controller.commitField(
              block,
              definition,
              field,
              matched ? matched.value : selectedStr,
              selectedStr
            );
          }}
        >
          ${field.options.map(
            (opt) => html`
              <option
                ?selected=${String(opt.value) === current}
                value=${String(opt.value)}
              >
                ${opt.label}
              </option>
            `
          )}
        </select>
        ${ICONS.chevronDown}
      </div>
      ${description} ${error}
    </div>
  `;
};

const commitNumberPublicField = (
  field: Extract<PublicSettingsField, { type: "number" }>,
  input: HTMLInputElement,
  { api, block, controller, definition }: PublicFieldContext
) => {
  const { text } = api;
  const trimmed = input.value.trim();
  if (input.validity.badInput) {
    controller.failField(
      block.id,
      field.key,
      trimmed,
      text("custom.invalidNumber")
    );
    return;
  }
  if (trimmed === "") {
    controller.commitField(block, definition, field, undefined, "");
    return;
  }
  const num = Number(trimmed);
  if (Number.isNaN(num)) {
    controller.failField(
      block.id,
      field.key,
      trimmed,
      text("custom.invalidNumber")
    );
    return;
  }
  const outOfRange =
    (field.min !== undefined && num < field.min) ||
    (field.max !== undefined && num > field.max);
  if (outOfRange) {
    const message =
      field.max !== undefined && field.min !== undefined
        ? text("invalid.pixelsBetween", { max: field.max, min: field.min })
        : text("custom.invalidNumber");
    controller.failField(block.id, field.key, trimmed, message);
    return;
  }
  controller.commitField(block, definition, field, num, trimmed);
};

const renderNumberPublicField = (
  field: Extract<PublicSettingsField, { type: "number" }>,
  ctx: PublicFieldContext
) => {
  const { block, controller, describedBy, description, draft, error, id, raw } =
    ctx;
  const str =
    draft?.text ??
    (typeof raw === "number" && Number.isFinite(raw) ? String(raw) : "");
  return html`
    <div class="field inline">
      <label for=${id}>${field.label}</label>
      <div class=${field.unit ? "unit-field" : ""}>
        <input
          aria-describedby=${describedBy || nothing}
          aria-invalid=${draft?.error ? "true" : "false"}
          id=${id}
          max=${field.max ?? nothing}
          min=${field.min ?? nothing}
          step="any"
          type="number"
          .value=${live(str)}
          @change=${(event: Event) =>
            commitNumberPublicField(
              field,
              event.currentTarget as HTMLInputElement,
              ctx
            )}
          @input=${(event: InputEvent) =>
            controller.setDraft(
              block.id,
              field.key,
              (event.currentTarget as HTMLInputElement).value
            )}
        />
        ${
          field.unit
            ? html`<span aria-hidden="true" class="unit">${field.unit}</span>`
            : nothing
        }
      </div>
      ${description} ${error}
    </div>
  `;
};

const renderImagePublicField = (
  field: Extract<PublicSettingsField, { type: "image" }>,
  {
    api,
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const { text } = api;
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  const hasMedia = Boolean(api.pickImageAsset);
  const hasUpload = Boolean(api.uploadAsset);
  return html`
    <div class="field">
      <label for=${id}>${field.label}</label>
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        id=${id}
        placeholder=${text("bar.imageUrl")}
        spellcheck="false"
        type="text"
        .value=${live(str)}
        @change=${(event: Event) => {
          const value = (event.currentTarget as HTMLInputElement).value.trim();
          controller.commitField(
            block,
            definition,
            field,
            value === "" ? undefined : value,
            value
          );
        }}
        @input=${(event: InputEvent) =>
          controller.setDraft(
            block.id,
            field.key,
            (event.currentTarget as HTMLInputElement).value
          )}
      />
      ${
        hasMedia || hasUpload
          ? html`<div class="ins-media-actions">
              ${
                hasMedia
                  ? html`<button
                      aria-haspopup=${api.mediaPickerMode === "library" ? "dialog" : nothing}
                      class="text-button ins-media-btn"
                      data-action=${`custom-pick-image-${field.key}`}
                      type="button"
                      @click=${(event: MouseEvent) =>
                        api.pickImageAsset?.({
                          currentSrc: str || undefined,
                          fromKeyboard: event.detail === 0,
                          onPicked: (url) => {
                            controller.commitField(
                              block,
                              definition,
                              field,
                              url,
                              url
                            );
                          },
                          opener: event.currentTarget as HTMLElement,
                          targetId: block.id,
                        })}
                    >
                      ${ICONS.image}<span
                        >${text(
                          api.mediaPickerMode === "pick"
                            ? "media.chooseImage"
                            : "media.chooseFromLibrary"
                        )}</span
                      >
                    </button>`
                  : nothing
              }
              ${
                hasUpload
                  ? html`<button
                        class="text-button ins-media-btn"
                        data-action=${`custom-upload-image-${field.key}`}
                        type="button"
                        @click=${(event: MouseEvent) => {
                          const button = event.currentTarget as HTMLElement;
                          const input = button.nextElementSibling;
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
                            api.uploadAsset?.(file, (url) => {
                              controller.commitField(
                                block,
                                definition,
                                field,
                                url,
                                url
                              );
                            });
                          }
                        }}
                      />`
                  : nothing
              }
            </div>`
          : nothing
      }
      ${description} ${error}
    </div>
  `;
};

const renderListPublicField = (
  field: Extract<PublicSettingsField, { type: "list" }>,
  {
    api,
    block,
    controller,
    definition,
    description,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const { text } = api;
  const items = Array.isArray(raw)
    ? (raw as readonly Record<string, unknown>[])
    : [];
  const addLabel =
    field.addLabel ?? text("custom.addItem", { item: field.itemLabel });
  const moveItem = (from: number, to: number) => {
    const next = items.toSpliced(from, 1).toSpliced(to, 0, items[from] ?? {});
    controller.onListChange(block, definition, field, next);
  };
  return html`
    <div
      aria-label=${field.label}
      class="field list-field"
      id=${id}
      role="group"
    >
      <span aria-hidden="true" class="list-label">${field.label}</span>
      ${description}
      ${
        items.length > 0
          ? html`<ul class="list-items">
              ${items.map((_, index) => {
                const itemName = text("custom.itemName", {
                  item: field.itemLabel,
                  position: index + 1,
                });
                return html`
                  <li class="list-item">
                    <div class="list-item-head">
                      <label>${itemName}</label>
                      <div
                        aria-label=${itemName}
                        class="list-item-tools"
                        role="toolbar"
                      >
                        <button
                          aria-label=${text("settings.moveUp", {
                            name: itemName,
                          })}
                          class="icon-button"
                          ?disabled=${index === 0}
                          type="button"
                          @click=${() => {
                            if (index > 0) {
                              moveItem(index, index - 1);
                            }
                          }}
                        >
                          ${ICONS.up}
                        </button>
                        <button
                          aria-label=${text("settings.moveDown", {
                            name: itemName,
                          })}
                          class="icon-button"
                          ?disabled=${index === items.length - 1}
                          type="button"
                          @click=${() => {
                            if (index < items.length - 1) {
                              moveItem(index, index + 1);
                            }
                          }}
                        >
                          ${ICONS.down}
                        </button>
                        <button
                          aria-label=${text("settings.remove", {
                            name: itemName,
                          })}
                          class="icon-button danger"
                          type="button"
                          @click=${() => {
                            const next = items.toSpliced(index, 1);
                            controller.onListChange(
                              block,
                              definition,
                              field,
                              next,
                              text("said.itemRemoved", { name: itemName })
                            );
                          }}
                        >
                          ${ICONS.delete}
                        </button>
                      </div>
                    </div>
                    <div class="custom-list-item-fields">
                      ${field.itemFields.map((sub) =>
                        renderListSubfield(
                          block,
                          definition,
                          field,
                          items,
                          index,
                          sub,
                          itemName,
                          controller,
                          text
                        )
                      )}
                    </div>
                  </li>
                `;
              })}
            </ul>`
          : nothing
      }
      <button
        class="text-button add-item"
        data-action=${`custom-list-add-${field.key}`}
        type="button"
        @click=${() => {
          const next = [...items, {}];
          controller.onListChange(
            block,
            definition,
            field,
            next,
            text("said.itemAdded", {
              count: next.length,
              name: field.itemLabel,
              position: next.length,
            })
          );
        }}
      >
        ${ICONS.plus}${addLabel}
      </button>
      ${error}
    </div>
  `;
};

const renderColorPublicField = (
  field: Extract<PublicSettingsField, { type: "color" }>,
  {
    api,
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const { text } = api;
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  const empty = str.trim() === "";
  return html`
    <div class="field inline">
      <label for=${id}>${field.label}</label>
      <div class="color" ?data-empty=${empty}>
        <input
          aria-describedby=${describedBy || nothing}
          aria-label=${text("settings.picker", { label: field.label })}
          type="color"
          .value=${live(hexColor(str) ?? NO_COLOR)}
          @change=${(event: Event) => {
            const { value } = event.currentTarget as HTMLInputElement;
            controller.commitField(block, definition, field, value, value);
          }}
        />
        <input
          aria-describedby=${describedBy || nothing}
          aria-invalid=${draft?.error ? "true" : "false"}
          id=${id}
          placeholder=${text("settings.none")}
          type="text"
          .value=${live(str)}
          @change=${(event: Event) => {
            const value = (
              event.currentTarget as HTMLInputElement
            ).value.trim();
            controller.commitField(
              block,
              definition,
              field,
              value === "" ? undefined : value,
              value
            );
          }}
          @input=${(event: InputEvent) =>
            controller.setDraft(
              block.id,
              field.key,
              (event.currentTarget as HTMLInputElement).value
            )}
        />
      </div>
      ${description} ${error}
    </div>
  `;
};

const renderUrlPublicField = (
  field: Extract<PublicSettingsField, { type: "url" }>,
  {
    api,
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  return html`
    <div class="field">
      <label for=${id}>${field.label}</label>
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        id=${id}
        placeholder=${field.placeholder ?? "https://example.com"}
        spellcheck="false"
        type="text"
        .value=${live(str)}
        @change=${(event: Event) => {
          const value = (event.currentTarget as HTMLInputElement).value.trim();
          if (value === "") {
            controller.commitField(block, definition, field, undefined, "");
            return;
          }
          const normalized = linkToSave(value);
          if (!isAllowedLinkEntry(normalized)) {
            controller.failField(
              block.id,
              field.key,
              value,
              api.text("custom.invalidUrl")
            );
            return;
          }
          controller.commitField(
            block,
            definition,
            field,
            normalized,
            normalized
          );
        }}
        @input=${(event: InputEvent) =>
          controller.setDraft(
            block.id,
            field.key,
            (event.currentTarget as HTMLInputElement).value
          )}
      />
      ${description} ${error}
    </div>
  `;
};

const renderTogglePublicField = (
  field: Extract<PublicSettingsField, { type: "toggle" }>,
  {
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => html`
  <div class="field inline">
    <label for=${id}>${field.label}</label>
    <input
      aria-describedby=${describedBy || nothing}
      aria-invalid=${draft?.error ? "true" : "false"}
      id=${id}
      role="switch"
      type="checkbox"
      .checked=${live(Boolean(raw))}
      @change=${(event: Event) =>
        controller.commitField(
          block,
          definition,
          field,
          (event.currentTarget as HTMLInputElement).checked
        )}
    />
    ${description} ${error}
  </div>
`;

const renderTextareaPublicField = (
  field: Extract<PublicSettingsField, { type: "textarea" }>,
  {
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  return html`
    <div class="field">
      <label for=${id}>${field.label}</label>
      <textarea
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        class="custom-textarea thin-scrollbar"
        id=${id}
        placeholder=${field.placeholder ?? nothing}
        rows=${field.rows ?? 3}
        .value=${live(str)}
        @change=${(event: Event) => {
          const { value } = event.currentTarget as HTMLTextAreaElement;
          controller.commitField(
            block,
            definition,
            field,
            value === "" ? undefined : value,
            value
          );
        }}
        @input=${(event: InputEvent) =>
          controller.setDraft(
            block.id,
            field.key,
            (event.currentTarget as HTMLTextAreaElement).value
          )}
      ></textarea>
      ${description} ${error}
    </div>
  `;
};

const renderDatetimePublicField = (
  field: Extract<PublicSettingsField, { type: "datetime" }>,
  {
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const str = typeof raw === "string" ? raw : "";
  return html`
    <div class="field">
      <label for=${id}>${field.label}</label>
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        data-testid=${`custom-field-${field.key}`}
        id=${id}
        type="datetime-local"
        .value=${live(isoToDatetimeLocal(str))}
        @change=${(event: Event) => {
          const { value: val } = event.currentTarget as HTMLInputElement;
          const iso = datetimeLocalToIso(val);
          controller.commitField(
            block,
            definition,
            field,
            iso ?? val,
            iso ?? val
          );
        }}
      />
      ${description} ${error}
    </div>
  `;
};

const renderTextPublicField = (
  field: Extract<PublicSettingsField, { type: "text" }>,
  {
    block,
    controller,
    definition,
    describedBy,
    description,
    draft,
    error,
    id,
    raw,
  }: PublicFieldContext
) => {
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  return html`
    <div class="field">
      <label for=${id}>${field.label}</label>
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        id=${id}
        placeholder=${field.placeholder ?? nothing}
        type="text"
        .value=${live(str)}
        @change=${(event: Event) => {
          const { value } = event.currentTarget as HTMLInputElement;
          controller.commitField(
            block,
            definition,
            field,
            value === "" ? undefined : value,
            value
          );
        }}
        @input=${(event: InputEvent) =>
          controller.setDraft(
            block.id,
            field.key,
            (event.currentTarget as HTMLInputElement).value
          )}
      />
      ${description} ${error}
    </div>
  `;
};

const renderTextualPublicField = (
  field: Extract<
    PublicSettingsField,
    { type: "datetime" | "text" | "textarea" | "toggle" }
  >,
  ctx: PublicFieldContext
) => {
  if (field.type === "toggle") {
    return renderTogglePublicField(field, ctx);
  }
  if (field.type === "textarea") {
    return renderTextareaPublicField(field, ctx);
  }
  if (field.type === "datetime") {
    return renderDatetimePublicField(field, ctx);
  }
  return renderTextPublicField(field, ctx);
};

const renderPublicField = (
  block: CustomBlock,
  definition: CustomBlockDefinition,
  field: PublicSettingsField,
  api: PanelApi
) => {
  const controller = api.customBlock;
  if (!controller) {
    return nothing;
  }
  const { data } = block.props;
  const raw = data[field.key] ?? field.default;
  const draft = controller.draftOf(block.id, field.key);
  const id = `custom-${block.id}-${field.key}`;
  const errorId = `${id}-error`;
  const descId = `${id}-desc`;
  const describedBy = [
    field.description ? descId : "",
    draft?.error ? errorId : "",
  ]
    .filter(Boolean)
    .join(" ");

  const ctx: PublicFieldContext = {
    api,
    block,
    controller,
    definition,
    describedBy,
    description: field.description
      ? html`<p class="description" id=${descId}>${field.description}</p>`
      : nothing,
    draft,
    error: renderCustomFieldError(errorId, draft),
    id,
    raw,
  };

  switch (field.type) {
    case "select": {
      return renderSelectPublicField(field, ctx);
    }
    case "color": {
      return renderColorPublicField(field, ctx);
    }
    case "number": {
      return renderNumberPublicField(field, ctx);
    }
    case "url": {
      return renderUrlPublicField(field, ctx);
    }
    case "image": {
      return renderImagePublicField(field, ctx);
    }
    case "list": {
      return renderListPublicField(field, ctx);
    }
    default: {
      return renderTextualPublicField(field, ctx);
    }
  }
};

/** Renders the auto-generated Studio v2 Inspector for a Custom Block. */
export const renderCustomBlockInspector = (
  block: CustomBlock,
  api: PanelApi
) => {
  const { customBlocks, text } = api;
  const definition = customBlocks?.get(block.props.customType);
  if (!definition) {
    return html`
      <div class="ins-section" data-testid="custom-unregistered-inspector">
        <div class="custom-unregistered-ins">
          <code>${block.props.customType}</code>
          <span>${text("custom.unregisteredBody")}</span>
        </div>
      </div>
    `;
  }
  return html`
    <div
      class="settings"
      data-place=${place("settings")}
      data-testid="custom-block-inspector"
    >
      <div class="section">
        <fieldset>
          <legend class="visually-hidden">${definition.label}</legend>
          ${definition.fields.map((field) =>
            renderPublicField(block, definition, field, api)
          )}
        </fieldset>
      </div>
    </div>
  `;
};
