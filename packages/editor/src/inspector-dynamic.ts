import type {
  Block,
  ConditionOperator,
  ConditionRule,
  DisplayCondition,
  LockConfig,
  Row,
  RowLoop,
} from "@mailquilt/core";
import { CONDITION_OPERATORS, effectiveLock } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";

import type { Target } from "./bar-sections.js";
import type { DynamicCapabilities } from "./host-app.js";
import { ICONS } from "./icons.js";
import type { PanelApi } from "./panel-api.js";
import { renderFieldInfoTip } from "./settings-panel.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

const OPERATOR_LABELS: Readonly<Record<ConditionOperator, StringId>> = {
  contains: "dynamic.opContains",
  equals: "dynamic.opEquals",
  exists: "dynamic.opExists",
  gt: "dynamic.opGt",
  lt: "dynamic.opLt",
  notContains: "dynamic.opNotContains",
  notEquals: "dynamic.opNotEquals",
  notExists: "dynamic.opNotExists",
};

const SYMBOL_BY_OPERATOR: Readonly<Record<ConditionOperator, string>> = {
  contains: "~",
  equals: "=",
  exists: "exists",
  gt: ">",
  lt: "<",
  notContains: "!~",
  notEquals: "!=",
  notExists: "empty",
};

const VALUELESS_OPERATORS = new Set<ConditionOperator>(["exists", "notExists"]);
const VALID_CONDITION_OPERATORS = new Set<string>(CONDITION_OPERATORS);

export interface ResolvedDynamicCapabilities {
  readonly allowedOperators: readonly ConditionOperator[];
  readonly canAddCondition: boolean;
  readonly canAddLoop: boolean;
}

/**
 * Resolves `DynamicCapabilities` against the editor's default dynamic flag
 * (`personas !== undefined || mergeTagSyntax !== undefined`).
 */
export const resolveDynamicCapabilities = (
  config: DynamicCapabilities | undefined,
  hasDefaultDynamic: boolean
): ResolvedDynamicCapabilities => {
  let allowedOperators: readonly ConditionOperator[];
  const conditions = config?.conditions;
  if (conditions === undefined || conditions === null) {
    allowedOperators = hasDefaultDynamic ? CONDITION_OPERATORS : [];
  } else if (conditions === false) {
    allowedOperators = [];
  } else if (conditions === true) {
    allowedOperators = CONDITION_OPERATORS;
  } else if (Array.isArray(conditions)) {
    const seen = new Set<ConditionOperator>();
    const filtered: ConditionOperator[] = [];
    for (const op of conditions) {
      if (VALID_CONDITION_OPERATORS.has(op) && !seen.has(op)) {
        seen.add(op);
        filtered.push(op);
      }
    }
    allowedOperators = filtered;
  } else {
    allowedOperators = [];
  }
  const loops = config?.loops;
  const canAddLoop =
    loops === undefined || loops === null ? hasDefaultDynamic : Boolean(loops);
  return {
    allowedOperators,
    canAddCondition: allowedOperators.length > 0,
    canAddLoop,
  };
};

const defaultConditionRule = (
  field: string,
  allowedOperators: readonly ConditionOperator[],
  initialValue: string
): ConditionRule => {
  const operator = allowedOperators[0] ?? "equals";
  return VALUELESS_OPERATORS.has(operator)
    ? { field, operator }
    : { field, operator, value: initialValue };
};

/** Compact label for the Canvas flush 21px architectural selection tab (e.g. `plan = pro | order.items`). */
export const formatDynamicTabLabel = (
  condition?: DisplayCondition,
  loop?: RowLoop
): string => {
  const parts: string[] = [];
  if (condition && condition.rules.length > 0) {
    const [first] = condition.rules;
    if (first) {
      const sym = SYMBOL_BY_OPERATOR[first.operator];
      const condLabel = VALUELESS_OPERATORS.has(first.operator)
        ? `${first.field} ${sym}`
        : `${first.field} ${sym} ${String(first.value ?? "")}`;
      parts.push(
        condition.rules.length > 1
          ? `${condLabel} +${condition.rules.length - 1}`
          : condLabel
      );
    }
  }
  if (loop) {
    parts.push(loop.collection);
  }
  return parts.join(" | ");
};

export const inspectorDynamicStyles = css`
  .dyn-section {
    padding: 12px 14px 14px;
  }

  dialog.sheet.more-panel .dyn-section {
    padding-inline: var(--mq-space-4);
  }

  .dyn-head {
    align-items: center;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
    min-height: 24px;
  }

  .dyn-head-title {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .dyn-toggle {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-grid;
    height: 24px;
    padding: 0;
    place-items: center;
    transition:
      background-color 140ms ease,
      color 140ms ease;
    width: 24px;
  }

  @media (hover: hover) and (pointer: fine) {
    .dyn-toggle:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .dyn-toggle:disabled {
    cursor: default;
    opacity: 0.45;
  }

  .dyn-toggle .icon {
    height: 14px;
    width: 14px;
  }

  .dyn-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-block-start: 10px;
  }

  .dyn-rule {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .dyn-rule + .dyn-rule {
    border-block-start: 1px solid var(--_mq-hairline);
    padding-block-start: 8px;
  }

  .dyn-rule-top {
    display: grid;
    gap: 6px;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .dyn-rule-bottom {
    display: flex;
    gap: 6px;
  }

  .dyn-input,
  .dyn-select {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font: inherit;
    font-size: var(--mq-font-size-small);
    height: var(--_mq-ctrl-h-input);
    min-width: 0;
    padding: 0 8px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .dyn-input:hover:not(:disabled, :focus),
    .dyn-select:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  dialog.sheet.more-panel .dyn-input,
  dialog.sheet.more-panel .dyn-select {
    font-size: 16px;
    height: 40px;
  }

  .dyn-input:focus,
  .dyn-select:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .dyn-input:disabled,
  .dyn-select:disabled {
    opacity: 0.55;
  }

  .dyn-field-row {
    align-items: center;
    display: grid;
    gap: 8px;
    grid-template-columns: 76px minmax(0, 1fr);
  }

  .dyn-field-row label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  .dyn-link-row {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: space-between;
  }

  .dyn-text-btn {
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-accent-strong);
    cursor: pointer;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    padding: 4px 2px;
  }

  .dyn-text-btn.muted {
    color: var(--mq-color-text-muted);
  }

  @media (hover: hover) and (pointer: fine) {
    .dyn-text-btn:hover:not(:disabled) {
      text-decoration: underline;
    }
  }

  .dyn-text-btn:disabled {
    cursor: default;
    opacity: 0.45;
  }

  .dyn-lock-segments {
    border-radius: var(--mq-radius-small);
    margin-block-start: 8px;
    padding: 2px;
    width: 100%;
  }

  .dyn-lock-segments > .segment {
    border-radius: calc(var(--mq-radius-small) - 2px);
    flex: 1 1 0;
    font-size: var(--mq-font-size-small);
    height: calc(var(--_mq-ctrl-h-input, 30px) - 4px);
    padding: 0 8px;
  }

  dialog.sheet.more-panel .dyn-lock-segments > .segment {
    height: 36px;
  }

  .dyn-note {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 8px 0 0;
  }

  .dyn-repeat-grid {
    display: grid;
    gap: 8px;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  }

  dialog.sheet.more-panel .dyn-repeat-grid {
    grid-template-columns: 1fr;
  }

  .dyn-synced-row {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    margin-block-start: 6px;
  }

  .dyn-synced-name {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dyn-synced-actions {
    align-items: center;
    display: inline-flex;
    gap: 10px;
  }
`;

const lockModeOf = (lock?: LockConfig): "all" | "none" | "style" => {
  const effective = effectiveLock(lock);
  if (effective.content) {
    return "all";
  }
  return effective.design ? "style" : "none";
};

const lockConfigForMode = (
  mode: "all" | "none" | "style"
): LockConfig | null => {
  if (mode === "all") {
    return { content: true, design: true };
  }
  if (mode === "style") {
    return { design: true };
  }
  return null;
};

const renderConditionRule = (
  rule: ConditionRule,
  index: number,
  condition: DisplayCondition,
  allowedOperators: readonly ConditionOperator[],
  disabled: boolean,
  onChange: (next: DisplayCondition) => void,
  text: Text
) => {
  const ruleOperators = allowedOperators.includes(rule.operator)
    ? allowedOperators
    : [rule.operator, ...allowedOperators];
  const updateRule = (patch: Partial<ConditionRule>) => {
    const nextRules = condition.rules.map((item, idx) => {
      if (idx !== index) {
        return item;
      }
      const merged = { ...item, ...patch };
      if (VALUELESS_OPERATORS.has(merged.operator)) {
        return { field: merged.field, operator: merged.operator };
      }
      return {
        field: merged.field,
        operator: merged.operator,
        value: merged.value ?? "",
      };
    });
    onChange({ ...condition, rules: nextRules });
  };
  const removeRule = () => {
    const nextRules = condition.rules.filter((_, idx) => idx !== index);
    if (nextRules.length > 0) {
      onChange({ ...condition, rules: nextRules });
    }
  };
  const needsValue = !VALUELESS_OPERATORS.has(rule.operator);
  return html`
    <div class="dyn-rule">
      <div class="dyn-rule-top">
        <input
          aria-label=${text("dynamic.field")}
          class="dyn-input"
          ?disabled=${disabled}
          placeholder="plan"
          type="text"
          .value=${rule.field}
          @change=${({ currentTarget }: Event) => {
            const val = (currentTarget as HTMLInputElement).value.trim();
            if (val) {
              updateRule({ field: val });
            }
          }}
        />
        <select
          aria-label=${text("dynamic.condition")}
          class="dyn-select"
          ?disabled=${disabled}
          .value=${live(rule.operator)}
          @change=${({ currentTarget }: Event) =>
            updateRule({
              operator: (currentTarget as HTMLSelectElement)
                .value as ConditionOperator,
            })}
        >
          ${repeat(
            ruleOperators,
            (op) => op,
            (op) => html`
              <option .selected=${live(rule.operator === op)} value=${op}>
                ${text(OPERATOR_LABELS[op])}
              </option>
            `
          )}
        </select>
      </div>
      ${
        needsValue || condition.rules.length > 1
          ? html`
              <div class="dyn-rule-bottom">
                ${
                  needsValue
                    ? html`
                        <input
                          aria-label=${text("dynamic.value")}
                          class="dyn-input"
                          ?disabled=${disabled}
                          placeholder="pro"
                          type="text"
                          .value=${String(rule.value ?? "")}
                          @change=${({ currentTarget }: Event) =>
                            updateRule({
                              value: (currentTarget as HTMLInputElement).value,
                            })}
                        />
                      `
                    : nothing
                }
                ${
                  condition.rules.length > 1
                    ? html`
                        <button
                          aria-label=${text("dynamic.removeRule")}
                          class="dyn-toggle"
                          ?disabled=${disabled}
                          type="button"
                          @click=${removeRule}
                        >
                          ${ICONS.close}
                        </button>
                      `
                    : nothing
                }
              </div>
            `
          : nothing
      }
    </div>
  `;
};

const renderConditionSection = (
  condition: DisplayCondition | undefined,
  options: {
    readonly allowedOperators: readonly ConditionOperator[];
    readonly canAdd: boolean;
    readonly disabled: boolean;
  },
  onSet: (next: DisplayCondition | null) => void,
  text: Text
) => {
  const { allowedOperators, canAdd, disabled } = options;
  return html`
    <div class="dyn-section" data-testid="inspector-condition">
      <div class="dyn-head">
        <h3 class="dyn-head-title">${text("dynamic.condition")}</h3>
        <button
          aria-expanded=${condition ? "true" : "false"}
          aria-label=${text(
            condition ? "dynamic.removeCondition" : "dynamic.addCondition"
          )}
          class="dyn-toggle"
          data-action=${condition ? "remove-condition" : "add-condition"}
          ?disabled=${disabled}
          type="button"
          @click=${() =>
            onSet(
              condition
                ? null
                : {
                    match: "all",
                    rules: [
                      defaultConditionRule("plan", allowedOperators, "pro"),
                    ],
                  }
            )}
        >
          ${condition ? ICONS.minus : ICONS.plus}
        </button>
      </div>
      ${
        condition
          ? html`
              <div class="dyn-body">
                ${condition.rules.map((rule, index) =>
                  renderConditionRule(
                    rule,
                    index,
                    condition,
                    allowedOperators,
                    disabled,
                    onSet,
                    text
                  )
                )}
                ${
                  canAdd || condition.rules.length > 1
                    ? html`
                        <div class="dyn-link-row">
                          ${
                            canAdd
                              ? html`
                                  <button
                                    class="dyn-text-btn"
                                    data-action="add-condition-rule"
                                    ?disabled=${disabled}
                                    type="button"
                                    @click=${() =>
                                      onSet({
                                        ...condition,
                                        rules: [
                                          ...condition.rules,
                                          defaultConditionRule(
                                            "tier",
                                            allowedOperators,
                                            ""
                                          ),
                                        ],
                                      })}
                                  >
                                    + ${text("dynamic.addRule")}
                                  </button>
                                `
                              : nothing
                          }
                          ${
                            condition.rules.length > 1
                              ? html`
                                  <button
                                    class="dyn-text-btn muted"
                                    data-action="toggle-condition-match"
                                    ?disabled=${disabled}
                                    type="button"
                                    @click=${() =>
                                      onSet({
                                        ...condition,
                                        match:
                                          condition.match === "all"
                                            ? "any"
                                            : "all",
                                      })}
                                  >
                                    ${text(
                                      condition.match === "all"
                                        ? "dynamic.matchAll"
                                        : "dynamic.matchAny"
                                    )}
                                  </button>
                                `
                              : nothing
                          }
                        </div>
                      `
                    : nothing
                }
              </div>
            `
          : nothing
      }
    </div>
  `;
};

const renderRepeatSection = (
  loop: RowLoop | undefined,
  disabled: boolean,
  onSet: (next: RowLoop | null) => void,
  text: Text
) => html`
  <div class="dyn-section" data-testid="inspector-repeat">
    <div class="dyn-head">
      <h3 class="dyn-head-title">${text("dynamic.repeat")}</h3>
      <button
        aria-expanded=${loop ? "true" : "false"}
        aria-label=${text(loop ? "dynamic.removeRepeat" : "dynamic.addRepeat")}
        class="dyn-toggle"
        data-action=${loop ? "remove-repeat" : "add-repeat"}
        ?disabled=${disabled}
        type="button"
        @click=${() =>
          onSet(loop ? null : { collection: "order.items", itemAlias: "item" })}
      >
        ${loop ? ICONS.minus : ICONS.plus}
      </button>
    </div>
    ${
      loop
        ? html`
            <div class="dyn-body">
              <div class="dyn-repeat-grid">
                <div class="dyn-field-row">
                  <label for="dyn-loop-collection"
                    >${text("dynamic.collection")}</label
                  >
                  <input
                    class="dyn-input"
                    ?disabled=${disabled}
                    id="dyn-loop-collection"
                    type="text"
                    .value=${loop.collection}
                    @change=${({ currentTarget }: Event) => {
                      const val = (
                        currentTarget as HTMLInputElement
                      ).value.trim();
                      if (val) {
                        onSet({ ...loop, collection: val });
                      }
                    }}
                  />
                </div>
                <div class="dyn-field-row">
                  <label for="dyn-loop-alias"
                    >${text("dynamic.itemName")}</label
                  >
                  <input
                    class="dyn-input"
                    ?disabled=${disabled}
                    id="dyn-loop-alias"
                    type="text"
                    .value=${loop.itemAlias}
                    @change=${({ currentTarget }: Event) => {
                      const val = (
                        currentTarget as HTMLInputElement
                      ).value.trim();
                      if (val) {
                        onSet({ ...loop, itemAlias: val });
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          `
        : nothing
    }
  </div>
`;

const LOCK_MODES = [
  { label: "dynamic.lockOpen", mode: "none" },
  { label: "dynamic.lockDesign", mode: "style" },
  { label: "dynamic.lockAll", mode: "all" },
] as const;

const renderProtectionSection = (
  lock: LockConfig | undefined,
  canEditLock: boolean,
  onSet: (next: LockConfig | null) => void,
  text: Text
) => {
  const mode = lockModeOf(lock);
  let note = "";
  if (mode === "all") {
    note = text("dynamic.lockAllNote");
  } else if (mode === "style") {
    note = text("dynamic.lockDesignNote");
  }
  const title = text("dynamic.protection");
  return html`
    <div class="dyn-section" data-testid="inspector-protection">
      <div class="dyn-head">
        <h3 class="dyn-head-title">${title}</h3>
        ${renderFieldInfoTip(title, note, false, text)}
      </div>
      ${
        note
          ? html`<span class="visually-hidden" id="inspector-protection-note"
              >${note}</span
            >`
          : nothing
      }
      <div
        aria-describedby=${note ? "inspector-protection-note" : nothing}
        aria-label=${title}
        class="segments dyn-lock-segments"
        role="group"
      >
        ${LOCK_MODES.map(
          ({ label, mode: choice }) => html`
            <button
              aria-pressed=${mode === choice ? "true" : "false"}
              class="segment"
              data-action=${`lock-${choice}`}
              ?disabled=${!canEditLock}
              type="button"
              @click=${() => onSet(lockConfigForMode(choice))}
            >
              ${text(label)}
            </button>
          `
        )}
      </div>
    </div>
  `;
};

const renderSyncedRowSection = (row: Row, api: PanelApi) => {
  const { dynamic, text } = api;
  if (!(row.props.syncedRowId && dynamic)) {
    return nothing;
  }
  const readOnly = Boolean(api.readOnly);
  const label = row.props.syncedRowName || row.props.syncedRowId;
  return html`
    <div class="dyn-section" data-testid="inspector-synced-row">
      <div class="dyn-head">
        <h3 class="dyn-head-title">${text("dynamic.syncedRow")}</h3>
      </div>
      <div class="dyn-synced-row">
        <span class="dyn-synced-name">${label}</span>
        <div class="dyn-synced-actions">
          ${
            dynamic.canUpdateSyncedRow
              ? html`
                  <button
                    class="dyn-text-btn"
                    data-action="synced-update-all"
                    ?disabled=${readOnly}
                    type="button"
                    @click=${() => dynamic.updateSyncedRow(row.id)}
                  >
                    ${text("dynamic.updateAll")}
                  </button>
                `
              : nothing
          }
          <button
            class="dyn-text-btn muted"
            data-action="synced-detach"
            ?disabled=${readOnly}
            type="button"
            @click=${() => dynamic.detachSyncedRow(row.id)}
          >
            ${text("dynamic.detachCopy")}
          </button>
        </div>
      </div>
    </div>
  `;
};

/**
 * Renders the Direction A (Refined) Right Inspector dynamic & governance
 * sections for a selected Row or Block. Emits `nothing` when no dynamic or
 * governance props are configured and the item carries no v6 metadata.
 */
const resolveDynamicSectionFlags = (
  target: Extract<Target, { kind: "block" | "row" }>,
  dynamic: NonNullable<PanelApi["dynamic"]>,
  readOnly: boolean
) => {
  const item: Row | Block =
    target.kind === "row" ? target.position.row : target.position.block;
  const { condition, lock } = item.props;
  const effective =
    target.kind === "block"
      ? effectiveLock(target.position.row.props.lock, lock)
      : effectiveLock(lock);
  const loop =
    target.kind === "row" ? target.position.row.props.loop : undefined;
  const isLocked = effective.content || effective.design;
  const isAllLocked =
    readOnly || (effective.content && effective.design && !dynamic.canUnlock);
  return {
    canEditLock: !readOnly && (isLocked ? dynamic.canUnlock : dynamic.canLock),
    condition,
    effective,
    isAllLocked,
    item,
    loop,
    showCondition: dynamic.canAddCondition || condition !== undefined,
    showProtection: dynamic.canLock || dynamic.canUnlock || isLocked,
    showRepeat:
      target.kind === "row" && (dynamic.canAddLoop || loop !== undefined),
  };
};

export const renderDynamicInspectorSections = (
  target: Target,
  api: PanelApi
) => {
  const { dynamic, text } = api;
  if (!dynamic || (target.kind !== "row" && target.kind !== "block")) {
    return nothing;
  }
  const {
    canEditLock,
    condition,
    effective,
    isAllLocked,
    item,
    loop,
    showCondition,
    showProtection,
    showRepeat,
  } = resolveDynamicSectionFlags(target, dynamic, Boolean(api.readOnly));

  return html`
    ${
      showCondition
        ? renderConditionSection(
            condition,
            {
              allowedOperators: dynamic.allowedOperators,
              canAdd: dynamic.canAddCondition,
              disabled: isAllLocked,
            },
            (next) => dynamic.setCondition(target.kind, item.id, next),
            text
          )
        : nothing
    }
    ${
      showRepeat
        ? renderRepeatSection(
            loop,
            isAllLocked,
            (next) => dynamic.setLoop(item.id, next),
            text
          )
        : nothing
    }
    ${
      showProtection
        ? renderProtectionSection(
            effective,
            canEditLock,
            (next) => dynamic.setLock(target.kind, item.id, next),
            text
          )
        : nothing
    }
    ${target.kind === "row" ? renderSyncedRowSection(target.position.row, api) : nothing}
  `;
};
