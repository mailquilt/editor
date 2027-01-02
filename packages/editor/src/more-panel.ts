import type { SettingsField } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { renderBackgroundImageControl } from "./background-image-control.js";
import type { BackgroundTarget } from "./background-image-control.js";
import { actionsOf, BORDER_KEYS, PADDING_KEYS } from "./bar-controls.js";
import { boxSection, sectionOf, targetOf } from "./bar-sections.js";
import type { Target } from "./bar-sections.js";
import { renderCustomBlockInspector } from "./custom-block-view.js";
import { place } from "./editor-places.js";
import type { EmailField } from "./host-app.js";
import { renderHtmlInspector } from "./html-block-view.js";
import { ICONS } from "./icons.js";
import {
  inspectorControlStyles,
  renderCornerControl,
  renderInlineBorder,
  renderInlineChoiceField,
  renderInlinePadding,
  renderInspectorPlay,
  renderRowLayoutControl,
  renderSingleField,
} from "./inspector-controls.js";
import {
  inspectorDynamicStyles,
  renderDynamicInspectorSections,
} from "./inspector-dynamic.js";
import type { PanelApi } from "./panel-api.js";
import { columnPlace } from "./positions.js";
import type { BlockPosition } from "./positions.js";
import { fieldText } from "./settings-drafts.js";
import type { SettingsSection } from "./settings-drafts.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { renderTableInspector } from "./table-block-view.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/*
 * Unified Studio v2 Right Inspector (and Phone Inspector Sheet): shows every
 * setting of the selected Block, Column, Row, or Email in one calm surface,
 * with inline architectural Padding and progressive inline Border (zero
 * popovers).
 */

const ALIGN_ICONS: Readonly<Record<string, TemplateResult>> = {
  center: ICONS.alignCenter,
  left: ICONS.alignLeft,
  right: ICONS.alignRight,
};

const VERTICAL_ALIGN_ICONS: Readonly<Record<string, TemplateResult>> = {
  bottom: ICONS.alignBottom,
  middle: ICONS.alignMiddle,
  top: ICONS.alignTop,
};

const PADDING_SET = new Set<string>(PADDING_KEYS);
const BORDER_SET = new Set<string>(BORDER_KEYS);

/** Unified Inspector styles: floating studio card, docked rail, and phone sheet. */
export const morePanelStyles = [
  inspectorControlStyles,
  inspectorDynamicStyles,
  css`
    .ins-readonly-group {
      border: 0;
      margin: 0;
      min-width: 0;
      padding: 0;
    }

    /* Show on's three choices, sharing the Inspector's width without overflowing. */
    .show-on .segments {
      border-radius: var(--mq-radius-small);
      max-width: 100%;
      min-width: 0;
      padding: 2px;
    }

    .show-on .segment {
      border-radius: calc(var(--mq-radius-small) - 2px);
      flex: 1 1 auto;
      font-size: var(--mq-font-size-small);
      height: auto;
      line-height: 1.25;
      min-height: 26px;
      min-width: 0;
      padding: 4px 6px;
      text-align: center;
    }

    .app[data-phone] .show-on .segment {
      min-height: 36px;
    }

    .more-action {
      align-items: center;
      background: transparent;
      border: 0;
      border-radius: var(--mq-radius-small);
      color: var(--mq-color-text);
      cursor: pointer;
      display: grid;
      gap: var(--mq-space-3);
      grid-template-columns: 16px 1fr auto;
      height: 32px;
      padding: 0 var(--mq-space-2);
      text-align: start;
      transition:
        background-color 140ms ease,
        color 140ms ease;
    }

    @media (hover: hover) and (pointer: fine) {
      .more-action:hover:not([aria-disabled="true"]) {
        background: var(--mq-color-surface-hover);
      }
    }

    .more-action[aria-disabled="true"] {
      cursor: default;
    }

    .more-action[aria-disabled="true"] > * {
      opacity: 0.5;
    }

    .more-action[aria-expanded="true"] {
      background: var(--mq-color-accent-soft);
      color: var(--mq-color-accent-strong);
      font-weight: 500;
    }

    @media (hover: hover) and (pointer: fine) {
      .more-action.danger:hover:not([aria-disabled="true"]) {
        color: var(--mq-color-danger);
      }
    }

    /*
     * Studio v2 Right Inspector: floating 312px dock / 300px card beside the
     * canvas in default floating chrome, or flush rail in chrome="docked".
     */
    .more-panel {
      background: var(--_mq-surface-card);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      white-space: normal;
    }

    .more-float {
      inset-block: 0;
      inset-inline-end: 0;
      padding-block: var(--_mq-float-gap);
      padding-inline: 0 var(--_mq-float-gap);
      pointer-events: none;
      position: absolute;
      z-index: var(--_mq-layer-selection-bar);
    }

    .more-panel.floating {
      border-radius: var(--mq-radius-large);
      box-shadow: var(--_mq-float-shadow);
      max-height: calc(
        min(
            var(--_mq-panel-height),
            var(--_mq-editor-height, 100dvh) - var(--_mq-top-bar-height)
          ) -
          2 * var(--_mq-float-gap)
      );
      pointer-events: auto;
      position: sticky;
      top: calc(
        var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
      );
      transform-origin: top var(--_mq-origin-end, right);
      width: calc(var(--_mq-panel-width) - var(--_mq-float-gap));
    }

    .more-dock {
      flex: 0 0 var(--_mq-panel-width);
      min-width: 0;
      padding-block: var(--_mq-float-gap);
      padding-inline: 0 var(--_mq-float-gap);
    }

    .more-panel.docked {
      background: var(--_mq-surface-card);
      border-radius: var(--mq-radius-large);
      box-shadow: var(--_mq-float-shadow);
      max-height: calc(var(--_mq-panel-height) - 2 * var(--_mq-float-gap));
      position: sticky;
      top: calc(
        var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
      );
    }

    /* Docked chrome: flush right inspector rail. */
    :host([chrome="docked"]) .more-dock {
      background: var(--_mq-surface-card);
      border-inline-start: 1px solid var(--mq-color-border);
      flex: 0 0 calc(var(--_mq-panel-width) - var(--_mq-float-gap));
      padding: 0;
    }

    :host([chrome="docked"]) .more-panel.docked {
      border-radius: 0;
      box-shadow: none;
      max-height: var(--_mq-panel-height);
      top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
    }

    .more-head {
      background: var(--_mq-surface-card-head);
      border-block-end: 1px solid var(--_mq-hairline);
      display: flex;
      flex: none;
      flex-direction: column;
      gap: 2px;
      justify-content: center;
      min-height: 44px;
      padding-block: 8px;
      padding-inline: 14px 10px;
    }

    .more-head-acts {
      align-items: center;
      display: inline-flex;
      flex: none;
      gap: 2px;
    }

    .more-body {
      flex: 1;
      min-height: 0;
      overflow-x: hidden;
      overflow-y: auto;
    }

    .more-body > * + * {
      border-block-start: 1px solid var(--_mq-hairline);
    }

    .more-panel .settings .section {
      padding: 12px 14px 14px;
    }

    .more-panel .settings fieldset {
      gap: 14px;
    }

    .more-panel .settings .field {
      gap: 4px;
    }

    .more-panel .settings legend {
      font-size: var(--mq-font-size-small);
      letter-spacing: -0.01em;
      padding: 0;
    }

    .more-panel .settings label,
    .more-panel .settings .list-label {
      font-size: var(--mq-font-size-small);
      line-height: 1.25;
    }

    .more-panel .settings .field.inline {
      column-gap: var(--_mq-ins-col-gap);
      grid-template-columns: minmax(0, 1fr) var(--_mq-ins-ctrl-w);
    }

    .app[data-phone] .more-panel {
      --_mq-ctrl-h-input: 40px;
      --_mq-ctrl-px-input: 11px;
    }

    .app[data-phone] .more-panel .settings .field.inline {
      grid-template-columns: minmax(0, 1fr) minmax(156px, 54%);
    }

    .more-panel .settings .field.inline:has(> input[role="switch"]),
    .app[data-phone]
      .more-panel
      .settings
      .field.inline:has(> input[role="switch"]) {
      grid-template-columns: minmax(0, 1fr) auto;
    }

    /* Stack inline multi-field list items (e.g. Menu links) inside the 300px Inspector. */
    .more-panel .settings .list-item.in-line {
      border: 1px solid var(--mq-color-border);
      border-radius: var(--mq-radius);
      gap: 6px;
      padding: 8px 10px 10px;
    }

    .more-panel .settings .list-item-line {
      gap: 6px;
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .more-panel .settings .list-item-line > .list-part:nth-child(2) {
      grid-column: 1 / -1;
      grid-row: 2;
    }

    .more-panel .settings .list-item-line > .list-item-tools {
      grid-column: 2;
      grid-row: 1;
    }

    .more-actions {
      display: flex;
      flex-direction: column;
      padding: 12px 14px 14px;
    }

    .more-actions h3 {
      color: var(--mq-color-text);
      font-size: var(--mq-font-size-small);
      font-weight: 600;
      letter-spacing: -0.01em;
      margin: 0 0 var(--_mq-space-1-5);
    }

    .more-actions .more-action {
      margin-inline: -8px;
      padding: 0 8px;
      width: calc(100% + 16px);
    }

    /* On a phone, the sheet wraps the Inspector body cleanly with balanced padding. */
    dialog.sheet.more-panel .more-body {
      margin-inline: calc(-1 * var(--mq-space-4));
    }

    dialog.sheet.more-panel > .sheet-head {
      padding-block-end: 4px;
    }

    .phone-crumbs {
      border-block-end: 1px solid var(--_mq-hairline);
      padding: 0 var(--mq-space-4) 10px;
    }

    .ins-row-cols {
      display: grid;
      gap: 6px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin-block-start: 10px;
      padding: 0;
    }

    .ins-row-cols:has(> :only-child) {
      grid-template-columns: minmax(0, 1fr);
    }

    .ins-col-chip {
      align-items: center;
      background: var(--mq-color-surface-muted);
      border: 1px solid var(--mq-color-border);
      border-radius: var(--mq-radius-small);
      color: var(--mq-color-text);
      cursor: pointer;
      display: flex;
      font-size: var(--mq-font-size-small);
      font-weight: 500;
      gap: 4px;
      height: 28px;
      justify-content: space-between;
      min-width: 0;
      padding-block: 0;
      padding-inline: 10px 8px;
      transition:
        background-color 140ms ease,
        border-color 140ms ease,
        transform var(--_mq-dur-press) var(--_mq-ease-out);
      width: 100%;
    }

    .ins-col-chip:active {
      transform: scale(var(--_mq-press-scale));
    }

    .app[data-phone] .ins-col-chip {
      height: 38px;
      padding-block: 0;
      padding-inline: 12px 10px;
    }

    .ins-col-chip .icon {
      color: var(--mq-color-text-muted);
      height: var(--_mq-icon-xs);
      width: var(--_mq-icon-xs);
    }

    @media (hover: hover) and (pointer: fine) {
      .ins-col-chip:hover {
        background: var(--mq-color-surface-hover);
      }
    }

    dialog.sheet.more-panel .settings .section,
    dialog.sheet.more-panel .ins-section,
    dialog.sheet.more-panel .style-section {
      padding-inline: var(--mq-space-4);
    }

    dialog.sheet.more-panel .more-actions {
      padding-inline: var(--mq-space-4);
    }

    .more-tiles {
      display: grid;
      gap: var(--mq-space-2);
      grid-template-columns: repeat(4, minmax(0, 1fr));
      padding: var(--mq-space-3) var(--mq-space-4);
    }

    .more-tile {
      align-items: center;
      background: var(--_mq-surface-well);
      border: 1px solid var(--_mq-ctrl-border);
      border-radius: var(--mq-radius);
      box-shadow: var(--_mq-ctrl-shadow);
      color: var(--mq-color-text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      font-size: var(--mq-font-size-small);
      gap: var(--mq-space-1);
      justify-content: center;
      min-height: 58px;
      padding: var(--mq-space-2) 2px;
      text-align: center;
      transition:
        background-color 140ms ease,
        transform var(--_mq-dur-press) var(--_mq-ease-out);
      white-space: nowrap;
    }

    .more-tile:active:not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
      transform: scale(var(--_mq-press-scale));
    }

    @media (max-width: 360px) {
      .more-tiles {
        gap: 6px;
        padding: var(--mq-space-3);
      }

      .more-tile {
        font-size: var(--_mq-font-size-tag);
        padding: 8px 2px;
        white-space: nowrap;
      }
    }

    .more-tile.danger {
      color: var(--mq-color-danger);
    }

    .more-tile[aria-disabled="true"] {
      color: var(--mq-color-text-muted);
      cursor: default;
    }

    @media (hover: hover) and (pointer: fine) {
      .more-tile:hover:not([aria-disabled="true"]) {
        background: var(--mq-color-surface-hover);
      }
    }
  `,
];

/** One of the Inspector's actions: a row with its name, or a tile on a phone. */
const renderMoreAction = ({
  action,
  danger = false,
  disabledWhy,
  expanded,
  hasPopup,
  icon,
  label,
  onClick,
  tile = false,
}: {
  action: string;
  danger?: boolean;
  disabledWhy?: string;
  expanded?: boolean;
  hasPopup?: "dialog";
  icon: TemplateResult;
  label: string;
  onClick: (event: MouseEvent) => void;
  tile?: boolean;
}) => {
  const whyId = `more-${action}-off`;
  return html`
    <button
      aria-describedby=${disabledWhy ? whyId : nothing}
      aria-disabled=${disabledWhy ? "true" : nothing}
      aria-expanded=${expanded === undefined ? nothing : String(expanded)}
      aria-haspopup=${hasPopup ?? nothing}
      class=${[tile ? "more-tile" : "more-action", danger ? "danger" : ""]
        .filter(Boolean)
        .join(" ")}
      data-action=${`more-${action}`}
      data-tooltip=${disabledWhy ?? nothing}
      type="button"
      @click=${(event: MouseEvent) => {
        if (!disabledWhy) {
          onClick(event);
        }
      }}
    >
      ${icon}<span>${label}</span>
    </button>
    ${
      disabledWhy
        ? html`<span class="visually-hidden" id=${whyId}>${disabledWhy}</span>`
        : nothing
    }
  `;
};

const TILE_LABELS: Readonly<Record<string, StringId>> = {
  delete: "more.delete",
  duplicate: "more.duplicate",
  "move-down": "more.moveDown",
  "move-up": "more.moveUp",
};

const renderActionTiles = (
  target: Extract<Target, { kind: "block" | "row" }>,
  api: PanelApi
) => html`
  <div class="more-tiles">
    ${actionsOf(target, api).map((button) => {
      const short = TILE_LABELS[button.action];
      return renderMoreAction({
        action: button.action,
        danger: button.danger,
        disabledWhy: button.disabledWhy,
        icon: button.icon,
        label: short ? api.text(short) : button.label,
        onClick: button.onClick,
        tile: true,
      });
    })}
  </div>
`;

const cantMoveWhy = (
  { columnIndex, row }: BlockPosition,
  direction: "left" | "right",
  text: Text
) => {
  if (row.columns.length === 1) {
    return text("more.onlyColumn");
  }
  if (direction === "left" && columnIndex === 0) {
    return text("more.firstColumn");
  }
  return direction === "right" && columnIndex === row.columns.length - 1
    ? text("more.lastColumn")
    : undefined;
};

const renderMoreActions = (
  target: Exclude<Target, { kind: "email" }>,
  api: PanelApi
) => {
  const { text } = api;
  if (target.kind === "column") {
    const { row, rowIndex } = target.position;
    return html`
      <div class="more-actions">
        <h3>${text("more.actions")}</h3>
        ${renderMoreAction({
          action: "select-row",
          icon: ICONS.rows,
          label: text("more.selectRow", { row: rowIndex + 1 }),
          onClick: ({ detail }) => api.selectRow(row.id, detail === 0),
        })}
      </div>
    `;
  }
  return html`
    <div class="more-actions">
      <h3>${text("more.actions")}</h3>
      ${
        target.kind === "row" && api.saveRow
          ? renderMoreAction({
              action: "save-row",
              expanded:
                api.saveRow.state?.source === "inspector" &&
                api.saveRow.state.rowId === target.position.row.id,
              hasPopup: "dialog",
              icon: ICONS.bookmark,
              label: text("saveRow.action"),
              onClick: ({ detail }) =>
                api.saveRow?.open(
                  target.position.row.id,
                  "inspector",
                  detail === 0
                ),
            })
          : nothing
      }
      ${renderMoreAction({
        action: "copy",
        icon: ICONS.duplicate,
        label: text("more.copy"),
        onClick: () => api.copySelected(),
      })}
      ${renderMoreAction({
        action: "cut",
        icon: ICONS.cut,
        label: text("more.cut"),
        onClick: ({ detail }) => api.cutSelected(detail === 0),
      })}
      ${renderMoreAction({
        action: "paste",
        icon: ICONS.down,
        label: text("more.paste"),
        onClick: ({ detail }) => api.pasteBelow(detail === 0),
      })}
      ${
        target.kind === "block"
          ? html`
              ${(
                [
                  ["left", "more.moveLeft"],
                  ["right", "more.moveRight"],
                ] as const
              ).map(([direction, label]) =>
                renderMoreAction({
                  action: `move-${direction}`,
                  disabledWhy: cantMoveWhy(target.position, direction, text),
                  icon: ICONS[direction],
                  label: text(label),
                  onClick: () => api.moveBlock(direction),
                })
              )}
              ${renderMoreAction({
                action: "select-row",
                icon: ICONS.rows,
                label: text("more.selectRow", {
                  row: target.position.rowIndex + 1,
                }),
                onClick: ({ detail }) =>
                  api.selectRow(target.position.row.id, detail === 0),
              })}
            `
          : nothing
      }
    </div>
  `;
};

const headingOf = (target: Target, api: PanelApi) => {
  const { text } = api;
  switch (target.kind) {
    case "block": {
      const { block, columnIndex, rowIndex } = target.position;
      const title =
        block.type === "custom"
          ? (api.customBlocks?.get(block.props.customType)?.label ??
            blockTypeName(block.type, text))
          : blockTypeName(block.type, text);
      return {
        subtitle: text("more.blockPlace", columnPlace(rowIndex, columnIndex)),
        title,
      };
    }
    case "column": {
      const { columnIndex, rowIndex } = target.position;
      return {
        subtitle: text("more.columnOf", { row: rowIndex + 1 }),
        title: text("canvas.column", { column: columnIndex + 1 }),
      };
    }
    case "row": {
      const { row, rowIndex } = target.position;
      const count = row.columns.length;
      return {
        subtitle:
          count === 1
            ? text("more.oneColumn", { count })
            : text("more.columns", { count }),
        title: text("canvas.row", { row: rowIndex + 1 }),
      };
    }
    default: {
      return { subtitle: undefined, title: text("bar.email") };
    }
  }
};

/**
 * Clickable ancestor trail above the bold target title: Email / Row 1 / Column 1.
 * No trailing slash and never wraps onto a second line.
 */
const renderBreadcrumbs = (target: Target, api: PanelApi) => {
  if (target.kind === "email") {
    return nothing;
  }
  const { text } = api;
  const emailBtn = html`<button
    class="ins-crumb-btn"
    data-action="crumb-email"
    type="button"
    @click=${({ detail }: MouseEvent) => api.selectEmail(detail === 0)}
  >
    ${text("bar.email")}
  </button>`;
  if (target.kind === "row") {
    return html`<nav aria-label=${text("bar.around")} class="ins-crumbs">
      ${emailBtn}
    </nav>`;
  }
  if (target.kind === "column") {
    const { row, rowIndex } = target.position;
    return html`<nav aria-label=${text("bar.around")} class="ins-crumbs">
      ${emailBtn}<span aria-hidden="true" class="ins-crumb-sep">/</span
      ><button
        class="ins-crumb-btn"
        data-action="crumb-row"
        type="button"
        @click=${({ detail }: MouseEvent) =>
          api.selectRow(row.id, detail === 0)}
      >
        ${text("canvas.row", { row: rowIndex + 1 })}
      </button>
    </nav>`;
  }
  const { column, columnIndex, row, rowIndex } = target.position;
  return html`<nav aria-label=${text("bar.around")} class="ins-crumbs">
    ${emailBtn}<span aria-hidden="true" class="ins-crumb-sep">/</span
    ><button
      class="ins-crumb-btn"
      data-action="crumb-row"
      type="button"
      @click=${({ detail }: MouseEvent) => api.selectRow(row.id, detail === 0)}
    >
      ${text("canvas.row", { row: rowIndex + 1 })}</button
    ><span aria-hidden="true" class="ins-crumb-sep">/</span
    ><button
      class="ins-crumb-btn"
      data-action="crumb-column"
      type="button"
      @click=${({ detail }: MouseEvent) =>
        api.selectColumn(column.id, detail === 0)}
    >
      ${text("canvas.column", { column: columnIndex + 1 })}
    </button>
  </nav>`;
};

/** Renders a single field using Studio v2's specialized inline controls where suited. */
const renderSmartField = (
  target: Target,
  section: SettingsSection,
  field: SettingsField,
  api: PanelApi
) => {
  if (field.key === "align" && field.type === "select") {
    return renderInlineChoiceField(section, field, api, { icons: ALIGN_ICONS });
  }
  if (field.key === "verticalAlign" && field.type === "select") {
    return renderInlineChoiceField(section, field, api, {
      icons: VERTICAL_ALIGN_ICONS,
    });
  }
  if (
    target.kind === "block" &&
    target.position.block.type === "heading" &&
    field.key === "level" &&
    field.type === "select"
  ) {
    return renderInlineChoiceField(section, field, api, {
      short: (value) => `H${value}`,
    });
  }
  return renderSingleField(section, field, api);
};

const backgroundTargetOf = (target: Target): BackgroundTarget | undefined => {
  if (target.kind === "row") {
    return {
      backgroundImage: target.position.row.props.backgroundImage,
      id: target.position.row.id,
      kind: "row",
    };
  }
  if (target.kind === "column") {
    return {
      backgroundImage: target.position.column.props.backgroundImage,
      id: target.position.column.id,
      kind: "column",
    };
  }
  return undefined;
};

const renderEmailPrimaryFields = (
  target: Target,
  section: SettingsSection,
  api: PanelApi,
  skip: ReadonlySet<string>
) => {
  const hiddenEmailFields = new Set<EmailField>(api.hideEmailFields);
  const visible = section.fields.filter(
    ({ key }) => !skip.has(key) && !hiddenEmailFields.has(key as EmailField)
  );
  const directionControl =
    api.emailStyle && !hiddenEmailFields.has("direction")
      ? api.emailStyle.renderDirection(api.email, Boolean(api.readOnly))
      : undefined;
  if (visible.length === 0 && !directionControl) {
    return nothing;
  }
  const directionAfterLanguage =
    directionControl !== undefined &&
    visible.some((field) => field.key === "language");
  return html`
    <div class="settings" data-place=${place("settings")}>
      <div class="section">
        <fieldset ?disabled=${Boolean(api.readOnly)}>
          <legend>${api.text("style.layoutAndInbox")}</legend>
          ${visible.map(
            (field) => html`
              ${renderSmartField(target, section, field, api)}
              ${
                directionAfterLanguage && field.key === "language"
                  ? directionControl
                  : nothing
              }
            `
          )}
          ${
            directionControl && !directionAfterLanguage
              ? directionControl
              : nothing
          }
        </fieldset>
      </div>
    </div>
  `;
};

/** Renders the target's primary settings fields directly inside the Inspector. */
const renderPrimaryFields = (
  target: Target,
  section: SettingsSection,
  api: PanelApi
) => {
  if (target.kind === "block") {
    const { block } = target.position;
    if (block.type === "table") {
      return html`<fieldset
        class="ins-readonly-group"
        ?disabled=${Boolean(api.readOnly)}
      >
        ${renderTableInspector(block, section, api)}
      </fieldset>`;
    }
    if (block.type === "html") {
      return html`<fieldset
        class="ins-readonly-group"
        ?disabled=${Boolean(api.readOnly)}
      >
        ${renderHtmlInspector(block, api)}
      </fieldset>`;
    }
    if (block.type === "custom") {
      return html`<fieldset
        class="ins-readonly-group"
        ?disabled=${Boolean(api.readOnly)}
      >
        ${renderCustomBlockInspector(block, api)}
      </fieldset>`;
    }
  }
  const isVideo =
    target.kind === "block" && target.position.block.type === "video";
  const skip = new Set<string>([
    ...PADDING_SET,
    ...BORDER_SET,
    ...(isVideo ? ["play"] : []),
  ]);
  if (target.kind === "email") {
    return renderEmailPrimaryFields(target, section, api, skip);
  }
  const visible = section.fields.filter(({ key }) => !skip.has(key));
  const bgTarget = backgroundTargetOf(target);
  if (visible.length === 0 && !isVideo && !bgTarget) {
    return nothing;
  }
  return html`
    <div class="settings" data-place=${place("settings")}>
      ${
        visible.length > 0 || bgTarget
          ? html`
              <div class="section">
                <fieldset ?disabled=${Boolean(api.readOnly)}>
                  <legend class="visually-hidden">${section.legend}</legend>
                  ${visible.map(
                    (field) => html`
                      ${renderSmartField(target, section, field, api)}
                      ${
                        bgTarget && field.key === "backgroundColor"
                          ? renderBackgroundImageControl(bgTarget, api)
                          : nothing
                      }
                    `
                  )}
                </fieldset>
              </div>
            `
          : nothing
      }
      ${
        isVideo
          ? html`<fieldset
              class="ins-readonly-group"
              ?disabled=${Boolean(api.readOnly)}
            >
              ${renderInspectorPlay(section, target, api)}
            </fieldset>`
          : nothing
      }
    </div>
  `;
};

/**
 * A Block's Box section, rendered 100% inline (zero popovers!):
 * Inline Padding schematic + Surface color + Progressive Inline Border + Corners.
 */
const renderBox = (position: BlockPosition, api: PanelApi) => {
  const { text } = api;
  const section = boxSection(position, api);
  const bgField = section.fields.find((f) => f.key === "boxBackgroundColor");
  const radiusField = section.fields.find(
    (f): f is Extract<SettingsField, { type: "number" }> =>
      f.key === "borderRadius" && f.type === "number"
  );
  return html`
    <fieldset class="ins-readonly-group" ?disabled=${Boolean(api.readOnly)}>
      ${renderInlinePadding(section, api)}
      <div class="settings box" data-place=${place("settings")}>
        <div class="section">
          <fieldset ?disabled=${Boolean(api.readOnly)}>
            <legend>${section.legend}</legend>
            ${bgField ? renderSingleField(section, bgField, api) : nothing}
            ${renderInlineBorder(section, api)}
            ${
              radiusField
                ? renderCornerControl(
                    section,
                    radiusField,
                    api,
                    position.block.type === "button",
                    Number(
                      section.values.borderRadius ?? radiusField.default ?? 0
                    ) > 0
                      ? text("more.squareInOutlook")
                      : undefined
                  )
                : nothing
            }
          </fieldset>
        </div>
      </div>
    </fieldset>
  `;
};

const SHOW_ON_FIELD = {
  default: "",
  invalidMessageId: "invalid.showOn",
  key: "showOn",
  labelId: "more.showOn",
  options: [
    { labelId: "showOn.all", value: "" },
    { labelId: "device.desktopOnly", value: "desktop" },
    { labelId: "device.phonesOnly", value: "phone" },
  ],
  type: "select",
} as const satisfies SettingsField;

const renderShowOn = (section: SettingsSection, api: PanelApi) => {
  const { drafts, text } = api;
  const current = fieldText(SHOW_ON_FIELD, section.values);
  const legend = text("more.showOn");
  return html`
    <div class="settings show-on" data-place=${place("settings")}>
      <div class="section">
        <fieldset ?disabled=${Boolean(api.readOnly)}>
          <legend>${legend}</legend>
          <span class="segments">
            ${SHOW_ON_FIELD.options.map(
              ({ labelId, value }) => html`
                <button
                  aria-pressed=${value === current ? "true" : "false"}
                  class="segment"
                  data-action=${`show-on-${value || "all"}`}
                  type="button"
                  @click=${() =>
                    drafts.onCommit(section, SHOW_ON_FIELD, {
                      badInput: false,
                      text: value,
                    })}
                >
                  ${text(labelId)}
                </button>
              `
            )}
          </span>
        </fieldset>
      </div>
    </div>
  `;
};

/** Unified Inspector docked beside the email (floating card in default chrome). */
export const renderMoreDock = (api: PanelApi) =>
  html`<div class="more-dock" data-testid="more-dock">${renderMore(api)}</div>`;

const renderMoreBody = (
  target: Target,
  section: SettingsSection,
  api: PanelApi
) => html`
  <slot name="inspector-start"></slot>
  ${
    !api.readOnly &&
    api.phone &&
    (target.kind === "block" || target.kind === "row")
      ? renderActionTiles(target, api)
      : nothing
  }
  ${
    target.kind === "row"
      ? html`
          <div class="ins-section">
            <fieldset
              class="ins-readonly-group"
              ?disabled=${Boolean(api.readOnly)}
            >
              ${renderRowLayoutControl(target.position.row, api)}
            </fieldset>
            <div
              aria-label=${api.text("bar.around")}
              class="ins-row-cols"
              role="group"
            >
              ${target.position.row.columns.map(
                (column, columnIndex) => html`
                  <button
                    class="ins-col-chip"
                    data-action=${`select-column-${columnIndex}`}
                    type="button"
                    @click=${({ detail }: MouseEvent) =>
                      api.selectColumn(column.id, detail === 0)}
                  >
                    <span>
                      ${api.text("canvas.column", { column: columnIndex + 1 })}
                    </span>
                    ${ICONS.chevronRight}
                  </button>
                `
              )}
            </div>
          </div>
        `
      : nothing
  }
  ${
    target.kind === "email" && !api.hideEmailStyle && api.emailStyle
      ? api.emailStyle.renderSections({
          email: api.email,
          phone: api.phone,
          readOnly: api.readOnly,
        })
      : nothing
  }
  ${renderPrimaryFields(target, section, api)}
  ${
    target.kind === "row" || target.kind === "column"
      ? html`<fieldset
          class="ins-readonly-group"
          ?disabled=${Boolean(api.readOnly)}
        >
          ${renderInlinePadding(section, api)}
        </fieldset>`
      : nothing
  }
  ${
    target.kind === "column"
      ? html`<fieldset
          class="ins-readonly-group"
          ?disabled=${Boolean(api.readOnly)}
        >
          <div class="settings ins-section" data-place=${place("settings")}>
            ${renderInlineBorder(section, api)}
          </div>
        </fieldset>`
      : nothing
  }
  ${target.kind === "block" ? renderBox(target.position, api) : nothing}
  ${
    target.kind === "block" || target.kind === "row"
      ? renderShowOn(section, api)
      : nothing
  }
  ${renderDynamicInspectorSections(target, api)}
  ${target.kind === "email" || api.readOnly ? nothing : renderMoreActions(target, api)}
  <slot name="inspector-end"></slot>
`;

/**
 * Unified Studio v2 Right Inspector (desktop) and Inspector Bottom Sheet (phone).
 */
export const renderMore = (api: PanelApi) => {
  const { text } = api;
  const target = targetOf(api);
  const section = sectionOf(target, api);
  const { title } = headingOf(target, api);
  const body = renderMoreBody(target, section, api);
  if (api.phone) {
    return renderSheet({
      body: html`<div class="more-body" data-place=${place("styleBody")}>
        ${body}
      </div>`,
      className: "more-panel",
      head: html`${renderSheetHead(
        {
          done: () => api.closeMore(true),
          title,
          titleId: "more-title",
        },
        text
      )}
      ${
        target.kind === "email"
          ? nothing
          : html`<div class="phone-crumbs">
              ${renderBreadcrumbs(target, api)}
            </div>`
      }`,
      labelledBy: "more-title",
      note:
        api.bar.popover === undefined
          ? html`${api.fixNote}${api.refusalNotice}`
          : nothing,
      onClose: () => api.closeMore(true),
      sheetPlace: "morePanel",
      testId: "more-panel",
    });
  }
  const quickActions =
    !api.readOnly && (target.kind === "block" || target.kind === "row")
      ? actionsOf(target, api).filter(
          ({ action }) => action === "duplicate" || action === "delete"
        )
      : [];
  let showOn: "desktop" | "phone" | undefined;
  if (target.kind === "block") {
    ({ showOn } = target.position.block.props as {
      showOn?: "desktop" | "phone";
    });
  } else if (target.kind === "row") {
    ({ showOn } = target.position.row.props);
  }
  let description: string | undefined;
  if (showOn === "desktop") {
    description = text("device.desktopOnly");
  } else if (showOn === "phone") {
    description = text("device.phonesOnly");
  }
  const panel = html`
    <section
      aria-describedby=${description ? "more-desc" : nothing}
      aria-label=${text("bar.of", { name: title })}
      class=${api.bar.docked ? "ui more-panel docked" : "ui more-panel floating"}
      data-place=${place("morePanel")}
      data-testid="more-panel"
      part="inspector"
    >
      ${
        description
          ? html`<span class="visually-hidden" id="more-desc"
              >${description}</span
            >`
          : nothing
      }
      <div class="more-head" part="inspector-head">
        ${renderBreadcrumbs(target, api)}
        <div class="ins-title-row">
          <h2 class="ins-head-title">${title}</h2>
          <div class="more-head-acts">
            ${quickActions.map(
              (button) => html`
                <button
                  aria-label=${button.label}
                  class=${button.danger ? "icon-button danger" : "icon-button"}
                  data-action=${button.action}
                  data-tooltip=${button.label}
                  data-tooltip-side="bottom"
                  type="button"
                  @click=${button.onClick}
                >
                  ${button.icon}
                </button>
              `
            )}
            ${
              api.bar.docked
                ? nothing
                : html`
                    <button
                      aria-label=${text("bar.close")}
                      class="icon-button"
                      data-action="close-more"
                      data-tooltip=${text("bar.close")}
                      data-tooltip-side="bottom"
                      type="button"
                      @click=${() => api.closeMore(true)}
                    >
                      ${ICONS.close}
                    </button>
                  `
            }
          </div>
        </div>
      </div>
      ${
        !api.bar.docked && api.bar.popover === undefined
          ? api.refusalNotice
          : nothing
      }
      <div
        class="more-body thin-scrollbar"
        data-place=${place("styleBody")}
        part="inspector-body"
        @scroll=${({ currentTarget }: Event) => {
          api.emailStyle?.onScroll(currentTarget as Element);
        }}
      >
        ${body}
      </div>
    </section>
  `;
  return api.bar.docked ? panel : html`<div class="more-float">${panel}</div>`;
};
