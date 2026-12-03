import type { SettingsField } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import {
  renderPlayControl,
  renderPopoverControl,
  PLAY_POPOVER,
} from "./bar-control-views.js";
import {
  actionsOf,
  barKeys,
  BORDER_KEYS,
  borderWords,
  moreFieldsOf,
  PADDING_KEYS,
  paddingWords,
} from "./bar-controls.js";
import type { NamedControl } from "./bar-controls.js";
import { IN_MORE } from "./bar-panels.js";
import {
  blockSection,
  boxSection,
  rowSection,
  sectionOf,
  targetOf,
} from "./bar-sections.js";
import type { Target } from "./bar-sections.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import type { KeyScope } from "./key-map.js";
import { fieldTags } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import { columnPlace } from "./positions.js";
import type { BlockPosition } from "./positions.js";
import {
  fieldText,
  renderField,
  renderSettingsPanel,
} from "./settings-panel.js";
import type { SettingsSection } from "./settings-panel.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/*
 * More: what's selected's settings that the Selection bar doesn't show, its
 * Box and where it shows, then its less common actions, under the bar's end,
 * docked beside the email, or on a phone, as a sheet.
 */

/** More, where it floats, where it's docked, and as a sheet. */
export const morePanelStyles = css`
  /* Show on's three choices, each on one line, sharing More's width. */
  .show-on .segment {
    flex: auto;
    padding-inline: var(--mq-space-2);
    white-space: nowrap;
  }
  .more-action[aria-disabled="true"] {
    color: var(--mq-color-text-muted);
    cursor: default;
  }

  .more-action[aria-disabled="true"] > * {
    opacity: 0.45;
  }

  .more-action kbd {
    color: var(--mq-color-text-muted);
    font: inherit;
    font-size: var(--mq-font-size-small);
  }

  .more-action.danger:hover {
    color: var(--mq-color-danger);
  }

  /*
   * More: under the bar's end, over the email, or docked beside it where it
   * fits, as tall as the editor, as the Add panel is.
   */
  .more-panel {
    background: var(--mq-color-surface);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    white-space: normal;
  }

  /*
   * Inside the window and the element both, as the element clips what's
   * past its edge: a short email leaves a short element.
   */
  .more-panel.floating {
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    inset-block-start: calc(100% + var(--mq-space-2));
    inset-inline-end: var(--mq-space-3);
    max-height: calc(
      min(
          var(--_mq-panel-height),
          var(--_mq-editor-height, 100dvh) - var(--_mq-top-bar-height)
        ) -
        var(--_mq-selection-bar-height) - var(--mq-space-5)
    );
    position: absolute;
    transform-origin: top right;
    width: var(--_mq-panel-width);
  }

  /* Docked, it's a column as tall as the editor, its panel in sight. */
  .more-dock {
    background: var(--mq-color-surface);
    border-inline-start: 1px solid var(--mq-color-border);
    flex: 0 0 var(--_mq-panel-width);
    min-width: 0;
  }

  .more-panel.docked {
    max-height: var(--_mq-panel-height);
    position: sticky;
    top: var(--_mq-top-bar-height);
  }

  .more-head {
    align-items: flex-start;
    display: flex;
    gap: var(--mq-space-2);
    justify-content: space-between;
    padding: var(--mq-space-3) var(--mq-space-2) var(--mq-space-2)
      var(--mq-space-4);
  }

  .more-title {
    font-size: var(--_mq-font-size-bar-title);
    font-weight: 600;
    margin: 0;
  }

  .more-subtitle {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    margin: 0;
  }

  .more-body {
    overflow-y: auto;
  }

  .more-body > * {
    border-block-start: 1px solid var(--mq-color-border);
  }

  .box .box-label {
    color: var(--mq-color-text-muted);
  }

  /*
   * In More, which reaches the editor's edge, a popover opens to the left,
   * from its button at the panel's end, as wide as the panel's fields.
   */
  .more-panel .bar-popover {
    inset-inline-end: 0;
    inset-inline-start: auto;
    transform-origin: top right;
    width: calc(var(--_mq-panel-width) - 2 * var(--mq-space-4));
  }
  .box .box-note {
    align-items: flex-start;
    display: flex;
    gap: var(--mq-space-2);
  }

  .box .box-note .icon {
    flex: none;
    height: 14px;
    margin-block-start: 1px;
    width: 14px;
  }
  .more-actions {
    display: flex;
    flex-direction: column;
    padding: var(--mq-space-2) var(--mq-space-2) var(--mq-space-3);
  }

  .more-actions h3 {
    font-size: var(--mq-font-size);
    font-weight: 600;
    margin: 0 var(--mq-space-2) var(--mq-space-2);
  }
  .more-action.narrow-only {
    display: none;
  }
  .more-panel[data-compact] .more-action.narrow-only {
    display: grid;
  }
  /* More and the bar's popovers, as sheets. */
  dialog.sheet.more-panel .more-body {
    margin-inline: calc(-1 * var(--mq-space-4));
  }
  /* On a phone, the bar's own actions, at the top of More. Frame q05a. */
  .more-tiles {
    display: grid;
    gap: var(--mq-space-2);
    grid-template-columns: repeat(4, minmax(0, 1fr));
    padding: var(--mq-space-3) var(--mq-space-4);
  }

  .more-tile {
    align-items: center;
    background: transparent;
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: var(--mq-space-1);
    justify-content: center;
    min-height: 60px;
    padding: var(--mq-space-2) var(--mq-space-1);
    text-align: center;
  }

  .more-tile.danger {
    color: var(--mq-color-danger);
  }

  .more-tile[aria-disabled="true"] {
    color: var(--mq-color-text-muted);
    cursor: default;
  }

  .more-tile:hover:not([aria-disabled="true"]) {
    background: var(--mq-color-surface-hover);
  }
`;

/** One of More's actions: a row with its name, and its keys where it has them. */
const renderMoreAction = ({
  action,
  danger = false,
  disabledWhy,
  icon,
  keys,
  label,
  narrowOnly = false,
  onClick,
  tile = false,
}: {
  action: string;
  danger?: boolean;
  /** Why it can't be done, which its tooltip says, as it stays reachable. */
  disabledWhy?: string;
  icon: TemplateResult;
  keys?: { keys: string; shortcuts: string };
  label: string;
  narrowOnly?: boolean;
  onClick: (event: MouseEvent) => void;
  /** On a phone, as a tile that has no shortcut to show. */
  tile?: boolean;
}) => {
  const whyId = `more-${action}-off`;
  return html`
    <button
      aria-describedby=${disabledWhy ? whyId : nothing}
      aria-disabled=${disabledWhy ? "true" : nothing}
      aria-keyshortcuts=${keys?.shortcuts ?? nothing}
      class=${[
        tile ? "more-tile" : "more-action",
        danger ? "danger" : "",
        narrowOnly ? "narrow-only" : "",
      ]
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
      ${icon}<span>${label}</span>${tile ? nothing : html`<kbd aria-hidden="true">${keys?.keys ?? ""}</kbd>`}
    </button>
    ${
      disabledWhy
        ? html`<span class="visually-hidden" id=${whyId}>${disabledWhy}</span>`
        : nothing
    }
  `;
};

/** On a phone, a short name for each of the bar's actions, as a tile in More. */
const TILE_LABELS: Readonly<Record<string, StringId>> = {
  delete: "more.delete",
  duplicate: "more.duplicate",
  "move-down": "more.moveDown",
  "move-up": "more.moveUp",
};

/**
 * On a phone, the bar's own actions at the top of More, as four tiles, as
 * frame q05a-button-more draws them, as the bar keeps only what it shows.
 */
const renderActionTiles = (
  target: Extract<Target, { kind: "block" | "row" }>,
  api: PanelApi
) => html`
  <div class="more-tiles">
    ${actionsOf(target, api).map((button) => {
      const short = TILE_LABELS[button.action];
      return renderMoreAction({
        ...button,
        label: short ? api.text(short) : button.label,
        tile: true,
      });
    })}
  </div>
`;

/** Why a Block can't move into the Column that way, if it can't. */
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
  const isBlock = target.kind === "block";
  const scope: KeyScope = isBlock ? "block" : "rowBar";
  return html`
    <div class="more-actions">
      <h3>${text("more.actions")}</h3>
      ${
        api.phone
          ? nothing
          : actionsOf(target, api).map((button) =>
              renderMoreAction({ ...button, narrowOnly: true })
            )
      }
      ${renderMoreAction({
        action: "copy",
        icon: ICONS.duplicate,
        keys: barKeys(scope, isBlock ? "copyBlock" : "copyRow"),
        label: text("more.copy"),
        onClick: () => api.copySelected(),
      })}
      ${renderMoreAction({
        action: "cut",
        icon: ICONS.cut,
        keys: barKeys(scope, isBlock ? "cutBlock" : "cutRow"),
        label: text("more.cut"),
        onClick: ({ detail }) => api.cutSelected(detail === 0),
      })}
      ${renderMoreAction({
        action: "paste",
        icon: ICONS.down,
        keys: barKeys(scope, isBlock ? "paste" : "pasteAfterRow"),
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
                  keys: barKeys("block", "moveBlock", direction),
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

/** What More is titled, and what's under its title. */
const headingOf = (target: Target, text: Text) => {
  switch (target.kind) {
    case "block": {
      const { block, columnIndex, rowIndex } = target.position;
      return {
        subtitle: text("more.blockPlace", columnPlace(rowIndex, columnIndex)),
        title: blockTypeName(block.type, text),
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
            ? text("more.oneColumn")
            : text("more.columns", { count }),
        title: text("canvas.row", { row: rowIndex + 1 }),
      };
    }
    default: {
      return { subtitle: undefined, title: text("bar.email") };
    }
  }
};

/** On a phone, a Video's play button in More, as the bar has it elsewhere. */
const renderPlayMore = (
  target: Target,
  section: SettingsSection,
  api: PanelApi
) => html`
  <div class="settings box" data-place=${place("settings")}>
    <div class="section">
      <div class="field inline" data-place=${place("boxOpener")}>
        ${renderPlayControl(
          target,
          section,
          api,
          api.bar.popover === `${IN_MORE}${PLAY_POPOVER}`,
          true
        )}
      </div>
    </div>
  </div>
`;

/** A popover's button in More, with its name, as the Box and a Column's have it. */
const renderBoxOpener = (
  section: SettingsSection,
  api: PanelApi,
  control: Extract<NamedControl, { kind: "popover" }>,
  label: string
) => html`
  <div class="field inline" data-place=${place("boxOpener")}>
    <span aria-hidden="true" class="box-label">${label}</span>
    ${renderPopoverControl(
      section,
      control,
      api,
      api.bar.popover === control.id,
      true
    )}
  </div>
`;

/**
 * On a phone, a Column's padding, alignment and border in More, which its bar
 * has no room for, as a Block's Box has them there: padding and border each
 * open their own sheet.
 */
const renderColumnMore = (
  target: Extract<Target, { kind: "column" }>,
  api: PanelApi
) => {
  const { text } = api;
  const section = sectionOf(target, api);
  return html`
    <div class="settings box" data-place=${place("settings")}>
      <div class="section">
        <fieldset>
          <legend>${section.legend}</legend>
          ${renderBoxOpener(
            section,
            api,
            {
              grid: true,
              id: `${IN_MORE}popover-padding`,
              keys: PADDING_KEYS,
              kind: "popover",
              label: (values) => paddingWords(values, 0, text),
              name: "bar.padding",
            },
            text("bar.padding")
          )}
          ${section.fields
            .filter(({ key }) => key === "verticalAlign")
            .map((each) =>
              renderField(section, each, api.drafts, fieldTags(api), text)
            )}
          ${renderBoxOpener(
            section,
            api,
            {
              id: `${IN_MORE}popover-border`,
              keys: BORDER_KEYS,
              kind: "popover",
              label: (values) => borderWords(values, text),
              name: "bar.border",
            },
            text("bar.border")
          )}
        </fieldset>
      </div>
    </div>
  `;
};

/**
 * A Block's Box, in More: padding and its border each from a button that
 * opens their fields, as the bar's settings do, and its background and
 * corners as fields.
 */
const renderBox = (position: BlockPosition, api: PanelApi) => {
  const { text } = api;
  const section = boxSection(position, api);
  const field = (key: string) =>
    section.fields.filter((each) => each.key === key);
  const fallback = Number(field("paddingTop")[0]?.default ?? 0);
  return html`
    <div class="settings box" data-place=${place("settings")}>
      <div class="section">
        <fieldset>
          <legend>${section.legend}</legend>
          ${renderBoxOpener(
            section,
            api,
            {
              grid: true,
              id: `${IN_MORE}popover-padding`,
              keys: PADDING_KEYS,
              kind: "popover",
              label: (values) => paddingWords(values, fallback, text),
              name: "bar.padding",
            },
            text("bar.padding")
          )}
          ${field("boxBackgroundColor").map((each) =>
            renderField(section, each, api.drafts, fieldTags(api), text)
          )}
          ${renderBoxOpener(
            section,
            api,
            {
              id: `${IN_MORE}popover-border`,
              keys: BORDER_KEYS,
              kind: "popover",
              label: (values) => borderWords(values, text),
              name: "bar.border",
            },
            text("bar.border")
          )}
          ${field("borderRadius").map((each) =>
            renderField(section, each, api.drafts, fieldTags(api), text)
          )}
          <p class="description box-note">
            ${ICONS.info}${text("more.squareInOutlook")}
          </p>
        </fieldset>
      </div>
    </div>
  `;
};

/** The devices a Block or Row can show on, as More offers them. Unset is all. */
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

/**
 * Where a Block or Row shows, in More: a choice of all devices, desktop only
 * or phones only, each a button that's pressed while it's the choice.
 */
const renderShowOn = (
  target: Extract<Target, { kind: "block" | "row" }>,
  api: PanelApi
) => {
  const { drafts, text } = api;
  const section =
    target.kind === "block"
      ? blockSection(target.position, api)
      : rowSection(target.position, api);
  const current = fieldText(SHOW_ON_FIELD, section.values);
  const legend = text("more.showOn");
  return html`
    <div class="settings show-on" data-place=${place("settings")}>
      <div class="section">
        <fieldset>
          <legend>${legend}</legend>
          <span aria-label=${legend} class="segments" role="group">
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

/** More where it docks beside the email: a column as tall as the editor. */
export const renderMoreDock = (api: PanelApi) =>
  html`<div class="more-dock">${renderMore(api)}</div>`;

const renderMoreBody = (
  target: Target,
  section: SettingsSection,
  api: PanelApi
) => {
  // On a phone, a Video's play button is in More, as frame p20 draws it,
  // with the bar's own control, which draws it on the picture.
  const playInMore =
    api.phone &&
    target.kind === "block" &&
    target.position.block.type === "video";
  const fields = moreFieldsOf(target, section, api).filter(
    ({ key }) => !(playInMore && key === "play")
  );
  return html`
    ${
      api.phone && (target.kind === "block" || target.kind === "row")
        ? renderActionTiles(target, api)
        : nothing
    }
    ${
      api.phone && target.kind === "column"
        ? renderColumnMore(target, api)
        : nothing
    }
    ${playInMore ? renderPlayMore(target, section, api) : nothing}
    ${
      fields.length > 0 && !(api.phone && target.kind === "column")
        ? renderSettingsPanel(
            section,
            api.drafts,
            fieldTags(api),
            api.text,
            fields
          )
        : nothing
    }
    ${target.kind === "block" ? renderBox(target.position, api) : nothing}
    ${
      target.kind === "block" || target.kind === "row"
        ? renderShowOn(target, api)
        : nothing
    }
    ${target.kind === "email" ? nothing : renderMoreActions(target, api)}
  `;
};

/**
 * More: the settings of what's selected that the bar doesn't show, then its
 * less common actions. It shows whatever is selected while it's open.
 */
export const renderMore = (api: PanelApi) => {
  const { text } = api;
  const target = targetOf(api);
  const section = sectionOf(target, api);
  const { subtitle, title } = headingOf(target, text);
  const body = renderMoreBody(target, section, api);
  if (api.phone) {
    return renderSheet({
      body: html`<div class="more-body">${body}</div>`,
      className: "more-panel",
      head: renderSheetHead(
        {
          done: () => api.closeMore(true),
          subtitle,
          title,
          titleId: "more-title",
        },
        text
      ),
      labelledBy: "more-title",
      note: html`${api.refusalStatus}${
        api.bar.popover === undefined
          ? html`${api.fixNote}${api.refusalNotice}`
          : nothing
      }`,
      onClose: () => api.closeMore(true),
      sheetPlace: "morePanel",
      testId: "more-panel",
    });
  }
  return html`
    <section
      aria-label=${title}
      class=${api.bar.docked ? "ui more-panel docked" : "ui more-panel floating"}
      data-place=${place("morePanel")}
      data-testid="more-panel"
    >
      <div class="more-head">
        <div>
          <h2 class="more-title">${title}</h2>
          ${subtitle ? html`<p class="more-subtitle">${subtitle}</p>` : nothing}
        </div>
        <button
          aria-label=${text("bar.close")}
          class="icon-button"
          data-action="close-more"
          data-tooltip=${text("bar.close")}
          type="button"
          @click=${() => api.closeMore(true)}
        >
          ${ICONS.close}
        </button>
      </div>
      ${
        !api.bar.docked && api.bar.popover === undefined
          ? api.refusalNotice
          : nothing
      }
      <div class="more-body thin-scrollbar">${body}</div>
    </section>
  `;
};
