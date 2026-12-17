import { BUILTIN_CUSTOM_BLOCKS, countdownBlock } from "@mailquilt/core";
import type {
  ApplyResult,
  Block,
  BlocksDocument,
  Command,
  CountdownBlockProps,
  CustomBlockAction,
  CustomBlockDefinition,
  EmailSettings,
  EmailStyle,
  PublicSettingsField,
  PublicSettingsListItemField,
} from "@mailquilt/core";
import { isSolidColor, MERGE_TAG, parseColor } from "@mailquilt/core/internal";
import { css, html, nothing, svg } from "lit";
import type { TemplateResult } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";

import { renderColorSwatchButton } from "./color-picker.js";
import type { ColorPickerController } from "./color-picker.js";
import { ensureCountdownPreviewDefined } from "./countdown-preview.js";
import { place } from "./editor-places.js";
import { icon, ICONS } from "./icons.js";
import {
  ensureIsolatedHtmlDefined,
  preventPreviewLinkNavigation,
  sanitizePreviewHtml,
} from "./isolated-html.js";
import { isAllowedLinkEntry, linkToSave } from "./links.js";
import type { PanelApi } from "./panel-api.js";
import { locate } from "./positions.js";
import { renderFieldInfoTip } from "./settings-panel.js";
import type { Text } from "./text.js";
import type { Device } from "./top-bar.js";

export { computeCountdownParts } from "./countdown-preview.js";

/**
 * Direction A (First-Class Citizens) for Custom Blocks & the built-in Countdown Block:
 * - Live ticking tabular-numeral Countdown preview on the email paper (paused when
 *   document is hidden, reduced motion is requested, or target date has passed).
 * - Sanitized live canvas preview for any registered Custom Block.
 * - Calm dashed Mailquilt slot for unregistered Custom Blocks in saved emails.
 * - Auto-generated Studio v2 Right Inspector supporting all 10 `PublicSettingsField` types.
 */

export type CustomBlock = Extract<Block, { type: "custom" }>;

const SAFE_SVG_PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/u;
const EXACT_MERGE_TAG = new RegExp(`^${MERGE_TAG.source}$`, "u");

const CUSTOM_CUBE_ICON = ICONS.cube;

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

export interface CustomFieldDraft {
  error?: string | undefined;
  refusals: number;
  text: string;
}

export interface CustomBlockControllerHost {
  apply: (
    command: Command,
    options?: { mergeKey?: string }
  ) => ApplyResult | undefined;
  email?: () => BlocksDocument | undefined;
  requestUpdate: () => void;
  say: (words: string) => void;
  text: Text;
}

const actionKeyFor = (blockId: string, actionId: string) =>
  `${blockId}:action:${actionId}`;

const mergeActionPatch = (
  base: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> => {
  const entries = new Map<string, unknown>(Object.entries(base));
  for (const [propKey, propValue] of Object.entries(patch)) {
    if (propValue === undefined) {
      entries.delete(propKey);
    } else {
      entries.set(propKey, propValue);
    }
  }
  return Object.fromEntries(entries);
};

export const createCustomBlockController = ({
  apply,
  email,
  requestUpdate,
  say,
  text,
}: CustomBlockControllerHost) => {
  const drafts = new Map<string, CustomFieldDraft>();
  const actionRunning = new Set<string>();
  const actionErrors = new Map<string, string>();
  let actionGeneration = 0;

  const commitActionPatch = (
    blockId: string,
    definition: CustomBlockDefinition,
    action: CustomBlockAction,
    patch: Record<string, unknown>
  ) => {
    const key = actionKeyFor(blockId, action.id);
    const liveDoc = email?.();
    const found = liveDoc ? locate(liveDoc, blockId)?.block : undefined;
    if (
      !found ||
      found.type !== "custom" ||
      found.props.customType !== definition.type
    ) {
      return;
    }
    const nextData = mergeActionPatch(found.props.data, patch);
    if (definition.validate) {
      const check = definition.validate(nextData);
      if (!check.ok) {
        actionErrors.set(key, check.reason);
        return;
      }
    }
    const result = apply({
      blockId: found.id,
      props: { data: nextData },
      type: "updateBlockProps",
    });
    if (result?.ok || result?.code === "unchanged") {
      for (const propKey of Object.keys(patch)) {
        drafts.delete(draftKeyFor(found.id, propKey));
      }
      say(action.label);
    } else {
      actionErrors.set(key, result?.reason ?? text("custom.invalidNumber"));
    }
  };

  const commitData = (
    block: CustomBlock,
    definition: CustomBlockDefinition,
    fieldKey: string,
    nextData: Record<string, unknown>,
    draftText: string,
    mergeKey?: string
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
    const command: Command = {
      blockId: block.id,
      props: { data: nextData },
      type: "updateBlockProps",
    };
    const result = mergeKey ? apply(command, { mergeKey }) : apply(command);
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
      actionGeneration += 1;
      if (drafts.size > 0) {
        drafts.clear();
      }
      actionRunning.clear();
      actionErrors.clear();
    },

    actionState(blockId: string, actionId: string) {
      const key = actionKeyFor(blockId, actionId);
      return {
        error: actionErrors.get(key),
        running: actionRunning.has(key),
      };
    },

    async runAction(
      block: CustomBlock,
      definition: CustomBlockDefinition,
      action: CustomBlockAction
    ) {
      const key = actionKeyFor(block.id, action.id);
      if (actionRunning.has(key)) {
        return;
      }
      const doc = email?.();
      if (!doc) {
        return;
      }
      actionRunning.add(key);
      actionErrors.delete(key);
      const gen = actionGeneration;
      requestUpdate();
      try {
        const patch = await action.run(structuredClone(block.props.data), {
          blockId: block.id,
          settings: doc.settings,
          style: doc.settings.style ?? {},
        });
        if (gen !== actionGeneration) {
          return;
        }
        if (patch && typeof patch === "object") {
          commitActionPatch(
            block.id,
            definition,
            action,
            patch as Record<string, unknown>
          );
        }
      } catch (error) {
        if (gen !== actionGeneration) {
          return;
        }
        actionErrors.set(
          key,
          error instanceof Error ? error.message : String(error)
        );
      } finally {
        if (gen === actionGeneration) {
          actionRunning.delete(key);
          requestUpdate();
        }
      }
    },

    clearDraft(blockId: string, fieldKey: string) {
      const key = draftKeyFor(blockId, fieldKey);
      if (drafts.delete(key)) {
        requestUpdate();
      }
    },

    clearDraftPrefix(blockId: string, prefix: string) {
      const fullPrefix = draftKeyFor(blockId, prefix);
      let removed = false;
      for (const key of drafts.keys()) {
        if (key.startsWith(fullPrefix)) {
          drafts.delete(key);
          removed = true;
        }
      }
      if (removed) {
        requestUpdate();
      }
    },

    commitField(
      block: CustomBlock,
      definition: CustomBlockDefinition,
      field: PublicSettingsField,
      rawValue: unknown,
      draftText = String(rawValue ?? ""),
      mergeKey?: string
    ): boolean {
      if (field.type === "color" && typeof rawValue === "string") {
        const trimmed = rawValue.trim();
        if (trimmed !== "") {
          const valid = field.solidOnly
            ? isSolidColor(trimmed)
            : parseColor(trimmed) !== undefined;
          if (!valid) {
            const key = draftKeyFor(block.id, field.key);
            const refusals = (drafts.get(key)?.refusals ?? 0) + 1;
            drafts.set(key, {
              error: text(
                field.solidOnly ? "invalid.solidColor" : "invalid.color"
              ),
              refusals,
              text: draftText,
            });
            requestUpdate();
            return false;
          }
        }
      }
      const nextData =
        rawValue === undefined || rawValue === ""
          ? omitRecordKey(block.props.data, field.key)
          : { ...block.props.data, [field.key]: rawValue };
      return commitData(
        block,
        definition,
        field.key,
        nextData,
        draftText,
        mergeKey
      );
    },

    /**
     * Commits a field update by reading the block's live props from the current
     * document, preventing async uploads or pickers from overwriting concurrent edits.
     */
    commitFieldById(
      blockId: string,
      definition: CustomBlockDefinition,
      field: PublicSettingsField,
      rawValue: unknown,
      draftText = String(rawValue ?? ""),
      mergeKey?: string
    ): boolean {
      const doc = email?.();
      const found = doc ? locate(doc, blockId)?.block : undefined;
      if (
        !found ||
        found.type !== "custom" ||
        found.props.customType !== definition.type
      ) {
        return false;
      }
      if (field.type === "color" && typeof rawValue === "string") {
        const trimmed = rawValue.trim();
        if (trimmed !== "") {
          const valid = field.solidOnly
            ? isSolidColor(trimmed)
            : parseColor(trimmed) !== undefined;
          if (!valid) {
            const key = draftKeyFor(found.id, field.key);
            const refusals = (drafts.get(key)?.refusals ?? 0) + 1;
            drafts.set(key, {
              error: text(
                field.solidOnly ? "invalid.solidColor" : "invalid.color"
              ),
              refusals,
              text: draftText,
            });
            requestUpdate();
            return false;
          }
        }
      }
      const nextData =
        rawValue === undefined || rawValue === ""
          ? omitRecordKey(found.props.data, field.key)
          : { ...found.props.data, [field.key]: rawValue };
      return commitData(
        found,
        definition,
        field.key,
        nextData,
        draftText,
        mergeKey
      );
    },

    /**
     * Commits a list item subfield update against the live document so async
     * pickers (like the Color Picker) never commit stale list snapshots.
     */
    commitListSubfieldById(
      blockId: string,
      definition: CustomBlockDefinition,
      listField: Extract<PublicSettingsField, { type: "list" }>,
      index: number,
      subKey: string,
      value: unknown,
      mergeKey?: string
    ): boolean {
      const doc = email?.();
      const found = doc ? locate(doc, blockId)?.block : undefined;
      if (
        !found ||
        found.type !== "custom" ||
        found.props.customType !== definition.type
      ) {
        return false;
      }
      const rawItems = found.props.data[listField.key];
      const liveItems: Record<string, unknown>[] = Array.isArray(rawItems)
        ? rawItems.filter(
            (entry): entry is Record<string, unknown> =>
              typeof entry === "object" && entry !== null
          )
        : [];
      if (index < 0 || index >= liveItems.length) {
        return false;
      }
      const nextItems = liveItems.map((item, idx) => {
        if (idx !== index) {
          return item;
        }
        return value === undefined
          ? omitRecordKey(item, subKey)
          : { ...item, [subKey]: value };
      });
      return commitData(
        found,
        definition,
        listField.key,
        { ...found.props.data, [listField.key]: nextItems },
        "",
        mergeKey
      );
    },

    draftOf(blockId: string, fieldKey: string): CustomFieldDraft | undefined {
      return drafts.get(draftKeyFor(blockId, fieldKey));
    },

    discardDraft(event: KeyboardEvent): boolean {
      const target = event.target as {
        dataset?: { customDraftKey?: string };
        validity?: { badInput?: boolean };
        value?: string;
      } | null;
      const key = target?.dataset?.customDraftKey;
      if (!key || !drafts.delete(key)) {
        return false;
      }
      if (target?.validity?.badInput) {
        target.value = "";
      }
      requestUpdate();
      return true;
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
      announcement?: string,
      mergeKey?: string
    ) {
      const nextData: Record<string, unknown> = {
        ...block.props.data,
        [field.key]: nextItems,
      };
      if (
        commitData(block, definition, field.key, nextData, "", mergeKey) &&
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
  /* Calm dashed Mailquilt slot for unregistered, empty, or errored Custom Blocks */
  .custom-unregistered-slot {
    align-items: center;
    background: color-mix(in srgb, var(--mq-color-stand-in) 22%, white);
    border: 1.5px dashed
      color-mix(in srgb, var(--mq-color-on-stand-in) 34%, transparent);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-on-stand-in);
    display: flex;
    flex-direction: column;
    font:
      400 var(--mq-font-size) / 1.45 var(--mq-font-family),
      sans-serif;
    gap: 4px;
    justify-content: center;
    padding: 18px 16px;
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }

  .custom-unregistered-slot .icon {
    color: var(--mq-color-on-stand-in);
    height: 22px;
    width: 22px;
  }

  .custom-unregistered-slot b {
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 45%, black);
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
  }

  .custom-unregistered-slot code {
    background: color-mix(in srgb, var(--mq-color-stand-in) 36%, white);
    border: 1px solid
      color-mix(in srgb, var(--mq-color-on-stand-in) 24%, transparent);
    border-radius: var(--_mq-radius-xs);
    color: color-mix(in srgb, var(--mq-color-on-stand-in) 45%, black);
    font-family: var(--_mq-font-family-code);
    font-size: var(--mq-font-size-small);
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
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .settings textarea.custom-textarea:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .settings textarea.custom-textarea:focus {
    background-color: var(--_mq-surface-raised);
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

  .custom-group-heading {
    border-block-start: 1px solid var(--_mq-hairline);
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 12px 0 4px;
    padding-block-start: 10px;
  }

  .custom-group-heading:first-of-type {
    border-block-start: 0;
    margin-block-start: 0;
    padding-block-start: 0;
  }

  .custom-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-block-end: 10px;
  }

  .custom-action-btn {
    align-items: center;
    display: inline-flex;
    gap: 6px;
    justify-content: center;
    width: 100%;
  }

  .custom-unregistered-ins code {
    align-self: flex-start;
    background: var(--mq-color-surface-hover);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--_mq-radius-xs);
    color: var(--mq-color-text);
    font-family: var(--_mq-font-family-code);
    font-size: var(--mq-font-size-small);
    padding: 1px 6px;
  }
`;

export interface CustomDrawContext {
  active?: boolean;
  block: CustomBlock;
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>;
  device: Device;
  lang: string;
  settings: EmailSettings;
  style: EmailStyle;
  text: Text;
}

const renderCountdownCanvas = (
  data: Partial<CountdownBlockProps>,
  settings: EmailSettings,
  style: EmailStyle,
  lang: string,
  active: boolean,
  text: Text
) => {
  ensureCountdownPreviewDefined();
  const visualStyle = data.style ?? "boxed";
  const bg = data.backgroundColor ?? "#14161a";
  const labelColor = data.labelColor ?? "#52525b";
  const fallbackDigit =
    visualStyle === "minimal" ? (style.textColor ?? "#14161a") : "#ffffff";
  const digitColor = data.digitColor ?? fallbackDigit;
  const trimmedLabel = data.label?.trim() ?? "";
  const targetDate = data.targetDate ?? "";
  const trimmedDate = targetDate.trim();
  const fallbackAlt = trimmedDate
    ? text("countdown.imageAlt", { date: trimmedDate })
    : text("countdown.imageAltNoDate");
  let imageAlt = fallbackAlt;
  if (trimmedLabel) {
    imageAlt = trimmedDate ? `${trimmedLabel} (${trimmedDate})` : trimmedLabel;
  }

  return html`
    <div class="padded-block">
      <mq-countdown-preview
        ?active=${active}
        .bg=${bg}
        .daysLabel=${text("countdown.days")}
        .digitColor=${digitColor}
        .expiredMessage=${data.expiredMessage ?? text("countdown.expiredDefault")}
        .fontFamily=${settings.fontFamily ?? ""}
        .hoursLabel=${text("countdown.hours")}
        .imageAlt=${imageAlt}
        .imageUrl=${data.imageUrl ?? ""}
        .label=${trimmedLabel}
        .labelColor=${labelColor}
        .langCode=${lang}
        .minLabel=${text("countdown.min")}
        .secLabel=${text("countdown.sec")}
        .targetDate=${targetDate}
        .visualStyle=${visualStyle}
      ></mq-countdown-preview>
    </div>
  `;
};

export const renderCustomCanvas = ({
  active = true,
  block,
  customBlocks,
  device,
  lang,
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
      lang,
      active,
      text
    );
  }

  if (definition) {
    try {
      const renderer = definition.renderCanvas ?? definition.renderHtml;
      const raw = renderer(data ?? {}, { device, settings, style });
      const { html: sanitized } = sanitizePreviewHtml(raw);
      if (sanitized.trim() !== "") {
        ensureIsolatedHtmlDefined();
        return html`
          <div
            class="padded-block"
            data-custom-type=${customType}
            data-testid="custom-block-canvas"
            lang=${lang}
            @auxclick=${preventPreviewLinkNavigation}
            @click=${preventPreviewLinkNavigation}
          >
            <mq-isolated-html .markup=${sanitized}></mq-isolated-html>
          </div>
        `;
      }
      return html`
        <div class="padded-block" data-testid="custom-empty-slot">
          <div class="ui custom-unregistered-slot" lang=${text("language")}>
            ${customBlockIcon(definition.icon)}
            <span
              >${text("custom.emptyPreview", { label: definition.label })}</span
            >
          </div>
        </div>
      `;
    } catch (error) {
      console.error(
        `<mailquilt-editor> failed rendering Custom Block "${customType}"`,
        error
      );
      return html`
        <div class="padded-block" data-testid="custom-error-slot">
          <div class="ui custom-unregistered-slot" lang=${text("language")}>
            ${ICONS.info}
            <b>${definition.label}</b>
            <span>${text("custom.renderError")}</span>
          </div>
        </div>
      `;
    }
  }

  return html`
    <div class="padded-block" data-testid="custom-unregistered-slot">
      <div class="ui custom-unregistered-slot" lang=${text("language")}>
        ${CUSTOM_CUBE_ICON}
        <b>${text("custom.unregistered", { type: customType })}</b>
        <code>${customType}</code>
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

const parseListSubfieldValue = (
  sub: PublicSettingsListItemField,
  raw: string,
  badInput: boolean,
  text: Text
): { error: string; ok: false } | { ok: true; value: unknown } => {
  if (sub.type === "number") {
    const trimmed = raw.trim();
    if (badInput) {
      return { error: text("custom.invalidNumber"), ok: false };
    }
    const parsed = trimmed === "" ? undefined : Number(trimmed);
    if (parsed !== undefined && Number.isNaN(parsed)) {
      return { error: text("custom.invalidNumber"), ok: false };
    }
    return { ok: true, value: parsed };
  }
  if (sub.type === "url") {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { ok: true, value: undefined };
    }
    const saved = linkToSave(trimmed);
    if (!isAllowedLinkEntry(saved)) {
      return { error: text("custom.invalidUrl"), ok: false };
    }
    return { ok: true, value: saved };
  }
  if (sub.type === "color") {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { ok: true, value: undefined };
    }
    if (parseColor(trimmed) === undefined) {
      return { error: text("invalid.color"), ok: false };
    }
    return { ok: true, value: trimmed };
  }
  return { ok: true, value: raw === "" ? undefined : raw };
};

const renderListSubfield = (
  block: CustomBlock,
  definition: CustomBlockDefinition,
  listField: Extract<PublicSettingsField, { type: "list" }>,
  items: readonly Record<string, unknown>[],
  index: number,
  sub: PublicSettingsListItemField,
  itemName: string,
  controller: CustomBlockController,
  text: Text,
  colorPicker?: ColorPickerController
) => {
  const entry = items[index] ?? {};
  const value = entry[sub.key];
  const baseValue = value === undefined || value === null ? "" : String(value);
  const subKey = `${listField.key}:${index}:${sub.key}`;
  const subDraft = controller.draftOf(block.id, subKey);
  const strValue = subDraft?.text ?? baseValue;
  const subId = `custom-${block.id}-${listField.key}-${index}-${sub.key}`;
  const subErrorId = `${subId}-error`;
  const subError = renderCustomFieldError(subErrorId, subDraft);
  const hasError = Boolean(subDraft?.error);
  const describedBy = hasError ? subErrorId : nothing;
  const invalidAttr = hasError ? "true" : "false";
  const itemFieldLabel = text("settings.listItem", {
    label: sub.label,
    name: itemName,
  });

  const commitSub = (
    raw: string,
    badInput = false,
    mergeKey?: string,
    fromLiveDoc = false
  ) => {
    const parsed = parseListSubfieldValue(sub, raw, badInput, text);
    if (!parsed.ok) {
      controller.failField(block.id, subKey, raw, parsed.error);
      return;
    }
    controller.clearDraft(block.id, subKey);
    if (fromLiveDoc) {
      controller.commitListSubfieldById(
        block.id,
        definition,
        listField,
        index,
        sub.key,
        parsed.value,
        mergeKey
      );
      return;
    }
    const nextItems = items.map((item, idx) => {
      if (idx !== index) {
        return item;
      }
      return parsed.value === undefined
        ? omitRecordKey(item, sub.key)
        : { ...item, [sub.key]: parsed.value };
    });
    controller.onListChange(
      block,
      definition,
      listField,
      nextItems,
      undefined,
      mergeKey
    );
  };

  if (sub.type === "color") {
    const empty = strValue.trim() === "";
    return html`
      <div class="custom-list-subfield">
        <label for=${subId}>${sub.label}</label>
        <div class="color" ?data-empty=${empty}>
          ${renderColorSwatchButton(
            {
              allowEmpty: true,
              colorPicker,
              id: subId,
              label: `${itemName} ${sub.label}`,
              onCommit: (nextColor, mergeKey) =>
                commitSub(nextColor, false, mergeKey, true),
              value: strValue,
            },
            text
          )}
          <input
            aria-describedby=${describedBy}
            aria-invalid=${invalidAttr}
            aria-label=${itemFieldLabel}
            data-custom-draft-key=${subDraft ? draftKeyFor(block.id, subKey) : nothing}
            data-place=${subDraft ? place("settingsDraft") : nothing}
            id=${subId}
            placeholder=${sub.placeholder ?? text("settings.none")}
            type="text"
            .value=${live(strValue)}
            @change=${(event: Event) =>
              commitSub((event.currentTarget as HTMLInputElement).value)}
            @input=${(event: InputEvent) =>
              controller.setDraft(
                block.id,
                subKey,
                (event.currentTarget as HTMLInputElement).value
              )}
          />
        </div>
        ${subError}
      </div>
    `;
  }

  const isNumber = sub.type === "number";
  const defaultPlaceholder =
    sub.type === "url" ? text("custom.urlPlaceholder") : nothing;
  return html`
    <div class="custom-list-subfield">
      <label for=${subId}>${sub.label}</label>
      <input
        aria-describedby=${describedBy}
        aria-invalid=${invalidAttr}
        aria-label=${itemFieldLabel}
        data-custom-draft-key=${subDraft ? draftKeyFor(block.id, subKey) : nothing}
        data-place=${subDraft ? place("settingsDraft") : nothing}
        id=${subId}
        placeholder=${sub.placeholder ?? defaultPlaceholder}
        step=${isNumber ? "any" : nothing}
        type=${isNumber ? "number" : "text"}
        .value=${live(strValue)}
        @change=${(event: Event) => {
          const input = event.currentTarget as HTMLInputElement;
          commitSub(input.value, input.validity.badInput);
        }}
        @input=${(event: InputEvent) =>
          controller.setDraft(
            block.id,
            subKey,
            (event.currentTarget as HTMLInputElement).value
          )}
      />
      ${subError}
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
  labelRow: TemplateResult;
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const current = raw === undefined ? "" : String(raw);
  if (isSegmentedSelect(field)) {
    return html`
      <div class="field">
        ${labelRow}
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
      ${labelRow}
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
    let message: string;
    if (field.min !== undefined && field.max !== undefined) {
      message = text("custom.numberBetween", {
        max: field.max,
        min: field.min,
      });
    } else if (field.min !== undefined) {
      message = text("custom.numberAtLeast", { min: field.min });
    } else if (field.max === undefined) {
      message = text("custom.invalidNumber");
    } else {
      message = text("custom.numberAtMost", { max: field.max });
    }
    controller.failField(block.id, field.key, trimmed, message);
    return;
  }
  controller.commitField(block, definition, field, num, trimmed);
};

const renderNumberPublicField = (
  field: Extract<PublicSettingsField, { type: "number" }>,
  ctx: PublicFieldContext
) => {
  const {
    block,
    controller,
    describedBy,
    description,
    draft,
    error,
    id,
    labelRow,
    raw,
  } = ctx;
  const str =
    draft?.text ??
    (typeof raw === "number" && Number.isFinite(raw) ? String(raw) : "");
  return html`
    <div class="field inline">
      ${labelRow}
      <div class=${field.unit ? "unit-field" : ""}>
        <input
          aria-describedby=${describedBy || nothing}
          aria-invalid=${draft?.error ? "true" : "false"}
          data-custom-draft-key=${draft ? draftKeyFor(block.id, field.key) : nothing}
          data-place=${draft ? place("settingsDraft") : nothing}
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const { text } = api;
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  const hasMedia = Boolean(api.pickImageAsset);
  const hasUpload = Boolean(api.uploadAsset);
  return html`
    <div class="field">
      ${labelRow}
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        data-custom-draft-key=${draft ? draftKeyFor(block.id, field.key) : nothing}
        data-place=${draft ? place("settingsDraft") : nothing}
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
                          onPicked: (url) =>
                            controller.commitFieldById(
                              block.id,
                              definition,
                              field,
                              url,
                              url
                            ),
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
                            const { id: targetBlockId } = block;
                            const fallbackDraft = draft?.text ?? str;
                            api.uploadAsset?.(
                              file,
                              (url) => {
                                controller.commitFieldById(
                                  targetBlockId,
                                  definition,
                                  field,
                                  url,
                                  url
                                );
                              },
                              (message) => {
                                controller.failField(
                                  targetBlockId,
                                  field.key,
                                  fallbackDraft,
                                  message
                                );
                              }
                            );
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
    controller.clearDraftPrefix(block.id, `${field.key}:`);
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
                          data-tooltip=${text("settings.moveUp", {
                            name: itemName,
                          })}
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
                          data-tooltip=${text("settings.moveDown", {
                            name: itemName,
                          })}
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
                          data-tooltip=${text("settings.remove", {
                            name: itemName,
                          })}
                          type="button"
                          @click=${() => {
                            controller.clearDraftPrefix(
                              block.id,
                              `${field.key}:`
                            );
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
                          text,
                          api.colorPicker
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const { text } = api;
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  const empty = str.trim() === "";
  return html`
    <div class="field inline">
      ${labelRow}
      <div class="color" ?data-empty=${empty}>
        ${renderColorSwatchButton(
          {
            allowEmpty: true,
            colorPicker: api.colorPicker,
            describedBy: describedBy || undefined,
            id,
            label: field.label,
            onCommit: (nextColor, mergeKey) =>
              controller.commitFieldById(
                block.id,
                definition,
                field,
                nextColor === "" ? undefined : nextColor,
                nextColor,
                mergeKey
              ),
            solid: Boolean(field.solidOnly),
            value: str,
          },
          text
        )}
        <input
          aria-describedby=${describedBy || nothing}
          aria-invalid=${draft?.error ? "true" : "false"}
          data-custom-draft-key=${draft ? draftKeyFor(block.id, field.key) : nothing}
          data-place=${draft ? place("settingsDraft") : nothing}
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  return html`
    <div class="field">
      ${labelRow}
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        data-custom-draft-key=${draft ? draftKeyFor(block.id, field.key) : nothing}
        data-place=${draft ? place("settingsDraft") : nothing}
        id=${id}
        placeholder=${field.placeholder ?? api.text("custom.urlPlaceholder")}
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
    labelRow,
    raw,
  }: PublicFieldContext
) => html`
  <div class="field inline">
    ${labelRow}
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  return html`
    <div class="field">
      ${labelRow}
      <textarea
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        class="custom-textarea thin-scrollbar"
        data-custom-draft-key=${draft ? draftKeyFor(block.id, field.key) : nothing}
        data-place=${draft ? place("settingsDraft") : nothing}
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const str = typeof raw === "string" ? raw : "";
  return html`
    <div class="field">
      ${labelRow}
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
    labelRow,
    raw,
  }: PublicFieldContext
) => {
  const str = draft?.text ?? (typeof raw === "string" ? raw : "");
  return html`
    <div class="field">
      ${labelRow}
      <input
        aria-describedby=${describedBy || nothing}
        aria-invalid=${draft?.error ? "true" : "false"}
        data-custom-draft-key=${draft ? draftKeyFor(block.id, field.key) : nothing}
        data-place=${draft ? place("settingsDraft") : nothing}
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
      ? html`<span class="visually-hidden" id=${descId}>
          ${field.description}
        </span>`
      : nothing,
    draft,
    error: renderCustomFieldError(errorId, draft),
    id,
    labelRow: html`<div class="field-label-row">
      <label for=${id}>${field.label}</label>
      ${renderFieldInfoTip(
        field.label,
        field.description ?? "",
        false,
        api.text
      )}
    </div>`,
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

const isFieldVisible = (
  field: PublicSettingsField,
  data: Record<string, unknown>
): boolean => {
  if (!field.when) {
    return true;
  }
  try {
    return Boolean(field.when(data));
  } catch {
    return true;
  }
};

const isActionVisible = (
  action: CustomBlockAction,
  data: Record<string, unknown>
): boolean => {
  if (!action.when) {
    return true;
  }
  try {
    return Boolean(action.when(data));
  } catch {
    return true;
  }
};

/** Renders the auto-generated Studio v2 Inspector for a Custom Block. */
export const renderCustomBlockInspector = (
  block: CustomBlock,
  api: PanelApi
) => {
  const { customBlock: controller, customBlocks, text } = api;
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
  const visibleFields = definition.fields.filter((field) =>
    isFieldVisible(field, block.props.data)
  );
  const visibleActions = api.readOnly
    ? []
    : (definition.actions ?? []).filter((action) =>
        isActionVisible(action, block.props.data)
      );

  // Preserve declaration order while emitting a section heading whenever `group` changes.
  let activeGroup: string | undefined;
  const fieldTemplates = visibleFields.map((field) => {
    const showHeading =
      field.group !== undefined && field.group !== activeGroup;
    if (field.group !== undefined) {
      activeGroup = field.group;
    }
    return html`
      ${
        showHeading
          ? html`<h3 class="custom-group-heading">${field.group}</h3>`
          : nothing
      }
      ${renderPublicField(block, definition, field, api)}
    `;
  });

  return html`
    <div
      class="settings"
      data-place=${place("settings")}
      data-testid="custom-block-inspector"
    >
      <div class="section">
        ${
          visibleActions.length > 0 && controller
            ? html`<div
                class="custom-actions"
                data-testid="custom-block-actions"
              >
                ${visibleActions.map((action) => {
                  const state = controller.actionState(block.id, action.id);
                  return html`
                    <div class="field">
                      <button
                        class="text-button custom-action-btn"
                        data-action=${`custom-action-${action.id}`}
                        ?disabled=${state.running}
                        type="button"
                        @click=${() => {
                          void controller.runAction(block, definition, action);
                        }}
                      >
                        ${state.running ? html`<span class="spinner" aria-hidden="true"></span>` : nothing}
                        <span>${action.label}</span>
                      </button>
                      ${
                        action.description
                          ? html`<p class="description">
                              ${action.description}
                            </p>`
                          : nothing
                      }
                      ${
                        state.error
                          ? html`<p class="error" role="alert">
                              ${state.error}
                            </p>`
                          : nothing
                      }
                    </div>
                  `;
                })}
              </div>`
            : nothing
        }
        <fieldset>
          <legend class="visually-hidden">${definition.label}</legend>
          ${fieldTemplates}
        </fieldset>
      </div>
    </div>
  `;
};
