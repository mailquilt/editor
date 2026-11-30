import type { Column } from "@mailquilt/core";
import type { ShowOn } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { controlViewStyles, renderControl } from "./bar-control-views.js";
import { actionsOf, controlsOf } from "./bar-controls.js";
import type { ActionButton } from "./bar-controls.js";
import { sectionOf, targetOf } from "./bar-sections.js";
import type { Target } from "./bar-sections.js";
import { BLOCK_VIEWS } from "./block-types.js";
import { findPlace, place } from "./editor-places.js";
import type { Place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { keyLabel, withKeys } from "./key-map.js";
import { morePanelStyles, renderMore } from "./more-panel.js";
import type { PanelApi } from "./panel-api.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * The Selection bar above the Canvas: the selected Block's or Row's main
 * settings and its actions, or the email's settings with nothing selected.
 * What doesn't fit is one press away under More, in a panel docked beside the
 * email where it fits, and floating under the bar where it doesn't. A bar
 * setting with more than one field, such as a Row's padding, opens in a
 * popover from its button.
 */

/** The bar itself: its dock, chip, actions, and how it fits and shows on a phone. */
const barStyles = css`
  /*
   * Across the top of the Canvas, under the top bar, and in sight while the
   * email scrolls. Its controls are in the middle, as the email is.
   */
  .bar-dock {
    margin: 0 calc(-1 * var(--_mq-gutter)) var(--mq-space-3);
    order: -1;
    position: sticky;
    top: var(--_mq-top-bar-height);
    z-index: var(--_mq-layer-selection-bar);
  }

  .selection-bar {
    align-items: center;
    background: var(--mq-color-surface);
    border-block-end: 1px solid var(--mq-color-border);
    display: flex;
    gap: var(--mq-space-1);
    justify-content: center;
    min-height: var(--_mq-selection-bar-height);
    padding: 0 var(--mq-space-3);
    white-space: nowrap;
  }

  /* Groups are set apart by space, as the picked frames have them. */
  .selection-bar .bar-separator {
    flex: none;
    width: var(--mq-space-3);
  }

  /* As wide as what's in it, which fitSelectionBar compares with the bar's. */
  .bar-content {
    align-items: center;
    display: flex;
    flex: none;
    gap: var(--mq-space-1);
    max-width: 100%;
  }

  .selection-bar :is(button, input):focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  .selection-bar button:active:not(:disabled, [aria-disabled="true"]) {
    transform: scale(0.97);
  }

  .selection-bar button {
    transition:
      background-color 120ms,
      color 120ms,
      transform 100ms;
  }

  /* What's selected and where: "Row 3 / Button". */
  .bar-chip {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font-weight: 600;
    gap: var(--mq-space-2);
    height: 32px;
    padding: 0 var(--mq-space-2) 0 var(--mq-space-1);
  }

  .bar-chip:hover,
  .bar-chip[aria-expanded="true"] {
    background: var(--mq-color-surface-hover);
  }

  /* The email's has no menu, as there's nothing around it to select. */
  span.bar-chip {
    cursor: default;
  }

  span.bar-chip:hover {
    background: transparent;
  }

  .bar-chip .chip-icon {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    height: 20px;
    justify-content: center;
    width: 20px;
  }

  .bar-chip .chip-icon .icon {
    height: 13px;
    width: 13px;
  }

  .bar-chip .chip-path {
    color: var(--mq-color-text-muted);
    font-weight: 400;
  }

  .bar-chip > .icon,
  .bar-button > .chevron {
    color: var(--mq-color-text-muted);
    height: 14px;
    width: 14px;
  }
  .bar-actions {
    align-items: center;
    display: flex;
    gap: var(--mq-space-1);
  }

  /* Forced colors drop the background that shows an open menu's button. */
  @media (forced-colors: active) {
    .bar-chip[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .bar-menu {
    display: flex;
    flex-direction: column;
    min-width: 180px;
    padding: var(--mq-space-1);
  }

  .bar-menu > button,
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
  }

  .bar-menu > button:hover,
  .more-action:hover:not([aria-disabled="true"]) {
    background: var(--mq-color-surface-hover);
  }
  /*
   * A Column's settings are named beside them, so their buttons' words are
   * their values, which stay where the bar is short of room, and the names
   * go, as each control's own name says it.
   */
  .selection-bar[data-place="columnBar"][data-compact="words"]
    .bar-content
    > .bar-name {
    display: none;
  }

  .selection-bar[data-place="columnBar"][data-compact="words"]
    .bar-button[aria-haspopup]
    > .words {
    clip-path: none;
    height: auto;
    overflow: visible;
    position: static;
    width: auto;
  }

  /* As a Column's: a Video's Play button keeps its value, and its name goes. */
  .selection-bar[data-compact="words"] .bar-name:has(+ .bar-anchor.play) {
    display: none;
  }

  .selection-bar[data-compact="words"] .bar-anchor.play > .bar-button > .words {
    clip-path: none;
    height: auto;
    overflow: visible;
    position: static;
    width: auto;
  }
  /*
   * Where the bar is short of room, its own actions are in More instead, and
   * only there, then a switch's meaning goes, and then a button with words
   * shows its icon. Each is kept for screen readers. fitSelectionBar says
   * which.
   */
  .selection-bar[data-compact] .bar-actions {
    display: none;
  }
  .selection-bar:is([data-compact="means"], [data-compact="words"])
    .bar-switch
    > .means,
  .selection-bar[data-compact="words"] .bar-button[aria-haspopup] > .words {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  @media (prefers-reduced-motion: no-preference) {
    .bar-popover,
    .bar-menu,
    .more-panel.floating {
      animation: bar-pop-in 140ms cubic-bezier(0.2, 0, 0, 1);
    }
  }

  @keyframes bar-pop-in {
    from {
      opacity: 0;
      transform: scale(0.97);
    }
  }
  /*
   * On a phone, the bar is docked at the bottom, over the email, as frames
   * 8-phone and p08 draw it, and its controls are as tall as a fingertip.
   * What doesn't fit scrolls along it, as at 320px.
   */
  .app[data-phone] .bar-dock {
    bottom: var(--mq-space-2);
    margin: auto var(--mq-space-2) var(--mq-space-2);
    order: 1;
    top: auto;
  }

  .app[data-phone] .selection-bar {
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--mq-shadow);
    gap: var(--mq-space-1);
    justify-content: flex-start;
    min-height: var(--_mq-phone-bar-height);
    overflow-x: auto;
    padding: 0 var(--mq-space-2);
    scrollbar-width: none;
  }

  /*
   * As wide as the bar, so a field shrinks to fit, as frame q05a draws it,
   * and More is at the end.
   */
  .app[data-phone] .selection-bar .bar-content {
    flex: 1 1 auto;
    margin-inline: 0;
    max-width: none;
    min-width: 0;
  }

  /* Its own width while fitSelectionBar measures it, rather than the bar's. */
  .app[data-phone] .selection-bar .bar-content[data-measuring] {
    flex: none;
  }

  .app[data-phone] .selection-bar .bar-content > .bar-anchor:has(> .bar-field),
  .app[data-phone] .selection-bar .bar-content > .bar-field {
    flex: 0 1 auto;
    min-width: 0;
  }

  .app[data-phone]
    .selection-bar
    .bar-content
    > [data-action="more"]:last-child {
    margin-inline-start: auto;
  }

  /*
   * Where it still doesn't fit, as in a part of a page narrower than a phone,
   * what doesn't scrolls under More, which stays at the end, over the bar's
   * own padding there too, so nothing shows past it.
   */
  .app[data-phone] .selection-bar:has([data-action="more"]:last-child) {
    padding-inline-end: 0;
  }

  .app[data-phone] .selection-bar [data-action="more"]:last-child {
    background: var(--mq-color-surface);
    border-radius: 0;
    box-shadow: -8px 0 8px var(--mq-color-surface);
    box-sizing: content-box;
    inset-inline-end: 0;
    padding-inline-end: var(--mq-space-2);
    position: sticky;
  }

  .app[data-phone] .selection-bar :is(.icon-button, .bar-button, .bar-chip) {
    height: 44px;
    min-width: 44px;
  }

  .app[data-phone] .selection-bar .bar-field {
    height: 44px;
    /* So what floats from it is placed by the dock, outside the scrolling. */
    position: static;
  }

  /*
   * The bar scrolls along, which would cut off what shows under a field. So
   * its error, the link it will save and its Merge Tags show above the bar,
   * as wide as it.
   */
  .app[data-phone]
    .selection-bar
    .bar-field
    :is(.bar-error, .link-saves, .field-merge-tag-picker) {
    inset-block-end: calc(100% + var(--mq-space-2));
    inset-block-start: auto;
    inset-inline: 0;
    width: auto;
  }

  /* Inputs under 16px make Safari on a phone zoom the page. */
  .app[data-phone] :is(input, select, textarea) {
    font-size: max(16px, 1em);
  }

  /* What's selected is its icon, in the accent, and a Row or Column its name. */
  .app[data-phone] .bar-chip {
    padding: 0 var(--mq-space-2) 0 0;
  }

  .app[data-phone] .bar-chip .chip-icon {
    background: var(--mq-color-accent-soft);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-accent-strong);
    height: 44px;
    width: 44px;
  }

  .app[data-phone] .bar-chip .chip-icon .icon {
    height: 18px;
    width: 18px;
  }

  .app[data-phone] .bar-chip:has(.chip-name) {
    padding: 0;
  }

  .app[data-phone] .bar-chip > .icon,
  .app[data-phone] .bar-chip :is(.chip-path, .chip-name) {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  /*
   * With nothing selected, the email's chip, which opens its settings, in the
   * accent with its name and chevron, as frame q01c draws it.
   */
  .app[data-phone] .bar-chip.email-chip {
    background: var(--mq-color-accent-soft);
    border-radius: var(--mq-radius);
    color: var(--mq-color-accent-strong);
    flex: none;
    font-weight: 600;
    gap: var(--mq-space-1);
    padding-inline-end: var(--mq-space-3);
  }

  /* One color across it, rather than an icon in a tile of its own. */
  .app[data-phone] .bar-chip.email-chip .chip-icon {
    background: none;
    padding-inline-start: var(--mq-space-3);
    width: auto;
  }

  .app[data-phone] .bar-chip.email-chip > .icon {
    clip-path: none;
    height: 16px;
    position: static;
    width: 16px;
  }

  /* With nothing selected: the email's chip, what to do, then Add. */
  .bar-hint {
    color: var(--mq-color-text-muted);
    flex: 1;
    font-size: var(--_mq-font-size-bar-title);
    line-height: 1.3;
    min-width: 0;
    overflow-wrap: anywhere;
    padding-inline: var(--mq-space-2);
    text-wrap: balance;
    /* On two lines where one doesn't fit, rather than cut off. */
    white-space: normal;
  }

  .app[data-phone] .bar-content:has(> .bar-hint) {
    width: 100%;
  }

  .app[data-phone] .bar-button.primary {
    background: var(--mq-color-accent);
    border-radius: var(--mq-radius);
    color: var(--mq-color-on-accent);
    padding-inline: var(--mq-space-3) var(--mq-space-4);
  }

  .app[data-phone] .bar-button.primary .icon {
    color: inherit;
  }

  .app[data-phone] .bar-button.primary kbd {
    display: none;
  }
  /* Room inside its edge for an item's focus ring. */
  dialog.sheet .bar-menu {
    background: none;
    box-shadow: none;
    min-width: 0;
    padding: var(--mq-space-1) 0;
    position: static;
  }
  /* What's selected, marked, at the top of the chip's menu. Frame q02b. */
  dialog.sheet .bar-menu > [aria-checked="true"] {
    background: var(--mq-color-accent-soft);
    color: var(--mq-color-accent-strong);
  }

  dialog.sheet .bar-menu > button > .icon:last-child:not(:first-child) {
    justify-self: end;
  }

  dialog.sheet :is(.more-action, .bar-menu > button) {
    min-height: 44px;
  }
`;

/**
 * The bar's styles, with its controls' and More's. The order matters: the
 * bar's rules for a phone and for a short bar are written over its controls'
 * at the same weight, and More's over both.
 */
export const selectionBarStyles = [
  controlViewStyles,
  barStyles,
  morePanelStyles,
];

const renderSeparator = () =>
  html`<span aria-hidden="true" class="bar-separator"></span>`;

/** What's selected, and where: the chip, with its menu of what's around it. */
const renderChip = (target: Target, api: PanelApi) => {
  const { text } = api;
  if (target.kind === "email") {
    // On a phone, it opens the email's settings, which its bar has no room
    // for, as frame q01c draws it.
    return api.phone
      ? html`
          <button
            aria-expanded=${api.bar.moreOpen ? "true" : "false"}
            aria-haspopup="dialog"
            class="bar-chip email-chip"
            data-action="more"
            tabindex="0"
            type="button"
            @click=${({ detail }: MouseEvent) => api.toggleMore(detail === 0)}
          >
            <span class="chip-icon">${ICONS.mail}</span
            ><span>${text("bar.email")}</span>${ICONS.chevronDown}
          </button>
        `
      : html`
          <span class="bar-chip">
            <span class="chip-icon">${ICONS.mail}</span>${text("bar.email")}
          </span>
        `;
  }
  const { rowIndex } = target.position;
  const row = text("canvas.row", { row: rowIndex + 1 });
  /** A menu item's click: its menu closes, and from the keyboard, `detail` is 0. */
  const select =
    (then: (fromKeyboard: boolean) => void) =>
    ({ detail }: MouseEvent) => {
      api.closeMenu(false);
      then(detail === 0);
    };
  /**
   * The Columns the menu offers: a Block's own, or a Row's every one, so an
   * empty Column, which has no Block to start from, is reached too.
   */
  const { row: owner } = target.position;
  let offered: readonly Column[] = [];
  if (target.kind === "block") {
    offered = [target.position.column];
  } else if (target.kind === "row") {
    offered = owner.columns;
  }
  const columns = offered.map((each) => ({
    id: each.id,
    name: text("canvas.column", { column: owner.columns.indexOf(each) + 1 }),
  }));
  const menuItem = (
    icon: TemplateResult,
    words: string,
    then: (fromKeyboard: boolean) => void
  ) => html`
    <button role="menuitem" tabindex="-1" type="button" @click=${select(then)}>
      ${icon}<span>${words}</span>
    </button>
  `;
  const chipIcon = () => {
    switch (target.kind) {
      case "block": {
        return BLOCK_VIEWS[target.position.block.type].icon;
      }
      case "column": {
        return ICONS.column;
      }
      default: {
        return ICONS.rows;
      }
    }
  };
  const chipWords = () => {
    switch (target.kind) {
      case "block": {
        return html`<span class="chip-path">${text("bar.path", { row })}</span>
          <span class="chip-name"
            >${blockTypeName(target.position.block.type, text)}</span
          >`;
      }
      case "column": {
        return html`<span class="chip-path">${text("bar.path", { row })}</span>
          <span>
            ${text("canvas.column", {
              column: target.position.columnIndex + 1,
            })}
          </span>`;
      }
      default: {
        return html`<span>${row}</span>`;
      }
    }
  };
  const menuItems = () => html`
    ${
      target.kind === "row"
        ? nothing
        : menuItem(ICONS.rows, row, (fromKeyboard) =>
            api.selectRow(target.position.row.id, fromKeyboard)
          )
    }
    ${columns.map(({ id, name }) =>
      menuItem(ICONS.column, name, (fromKeyboard) =>
        api.selectColumn(id, fromKeyboard)
      )
    )}
    ${menuItem(ICONS.mail, text("bar.email"), (fromKeyboard) =>
      api.selectEmail(fromKeyboard)
    )}
  `;
  /** On a phone, an item of the chip's menu, checked where it's what's selected. */
  const radio = (
    icon: TemplateResult,
    words: string,
    then: ((fromKeyboard: boolean) => void) | undefined
  ) => html`
    <button
      aria-checked=${then ? "false" : "true"}
      role="menuitemradio"
      tabindex="-1"
      type="button"
      @click=${then ? select(then) : () => api.closeMenu(true)}
    >
      ${icon}<span>${words}</span>${then ? nothing : ICONS.check}
    </button>
  `;

  /**
   * On a phone, a sheet, as the bar it would open from scrolls sideways and
   * would cut it off. As frame q02b draws it, it starts at what's selected,
   * marked, and goes out from there: its Column, its Row, the email.
   */
  const renderPhoneChipMenu = () => {
    let current = row;
    if (target.kind === "block") {
      current = blockTypeName(target.position.block.type, text);
    } else if (target.kind === "column") {
      current = text("canvas.column", {
        column: target.position.columnIndex + 1,
      });
    }
    let subtitle: string | undefined;
    if (target.kind === "block") {
      subtitle = text("bar.aroundBlock", { block: current });
    } else if (target.kind === "column") {
      subtitle = text("bar.aroundColumn", { column: current });
    }
    return renderSheet({
      body: html`<div
        aria-label=${text("bar.around")}
        class="bar-menu"
        role="menu"
      >
        ${radio(chipIcon(), current, undefined)}
        ${
          target.kind === "block"
            ? columns.map(({ id, name }) =>
                radio(ICONS.column, name, (fromKeyboard) =>
                  api.selectColumn(id, fromKeyboard)
                )
              )
            : nothing
        }
        ${
          target.kind === "row"
            ? columns.map(({ id, name }) =>
                radio(ICONS.column, name, (fromKeyboard) =>
                  api.selectColumn(id, fromKeyboard)
                )
              )
            : radio(ICONS.rows, row, (fromKeyboard) =>
                api.selectRow(target.position.row.id, fromKeyboard)
              )
        }
        ${radio(ICONS.mail, text("bar.email"), (fromKeyboard) =>
          api.selectEmail(fromKeyboard)
        )}
      </div>`,
      className: "bar-menu-sheet",
      head: renderSheetHead(
        {
          done: () => api.closeMenu(true),
          subtitle,
          title: text("bar.around"),
          titleId: "bar-menu-title",
        },
        text
      ),
      labelledBy: "bar-menu-title",
      onClose: () => api.closeMenu(true),
      sheetPlace: "barMenu",
    });
  };
  const renderChipMenu = () =>
    api.phone
      ? renderPhoneChipMenu()
      : html`<div
          aria-label=${text("bar.around")}
          class="ui bar-menu"
          data-place=${place("barMenu")}
          role="menu"
        >
          ${menuItems()}
        </div>`;
  return html`
    <span class="bar-anchor">
      <button
        aria-expanded=${api.bar.menuOpen ? "true" : "false"}
        aria-haspopup="menu"
        class="bar-chip"
        data-action="chip"
        tabindex="0"
        type="button"
        @click=${() => api.toggleMenu()}
      >
        <span class="chip-icon">${chipIcon()}</span>
        ${chipWords()} ${ICONS.chevronDown}
      </button>
      ${api.bar.menuOpen ? renderChipMenu() : nothing}
    </span>
  `;
};

/**
 * A button with its keys in its tooltip and `aria-keyshortcuts`. While it
 * can't be used, it's off with `aria-disabled`, so the arrow keys still reach
 * it, and its tooltip and description say why.
 */
const renderKeyedButton = (
  {
    action,
    danger = false,
    disabledWhy,
    icon,
    keys,
    label,
    onClick,
  }: ActionButton,
  text: Text
) => {
  const whyId = `bar-${action}-off`;
  return html`
    <button
      aria-describedby=${disabledWhy ? whyId : nothing}
      aria-disabled=${disabledWhy ? "true" : nothing}
      aria-keyshortcuts=${keys?.shortcuts ?? nothing}
      aria-label=${label}
      class=${danger ? "icon-button danger" : "icon-button"}
      data-action=${action}
      data-tooltip=${disabledWhy ?? (keys ? withKeys(label, keys.keys, text) : label)}
      tabindex="-1"
      type="button"
      @click=${(event: MouseEvent) => {
        if (!disabledWhy) {
          onClick(event);
        }
      }}
    >
      ${icon}
    </button>
    ${
      disabledWhy
        ? html`<span class="visually-hidden" id=${whyId}>${disabledWhy}</span>`
        : nothing
    }
  `;
};

/**
 * With nothing selected, at the bar's end, the Add button, which opens the
 * Add panel, as `/` does.
 */
const renderAddButton = (api: PanelApi) => {
  const { text } = api;
  const keys = keyLabel("emailBar", "openAddPanel");
  return html`
    <button
      aria-expanded=${api.adding.panel ? "true" : "false"}
      aria-keyshortcuts=${keys.shortcuts}
      class=${api.phone ? "bar-button primary" : "bar-button"}
      data-action="add"
      data-tooltip=${withKeys(text("add.add"), keys.keys, text)}
      tabindex="-1"
      type="button"
      @click=${({ detail }: MouseEvent) => api.openAddPanel(detail === 0)}
    >
      ${ICONS.plus}<span>${text("add.add")}</span
      ><kbd aria-hidden="true">${keys.keys}</kbd>
    </button>
  `;
};

/** The Block's or Row's own actions, and More, at the bar's end. */
const renderActions = (target: Target, api: PanelApi) => {
  const { text } = api;
  const more = html`
    <button
      aria-expanded=${api.bar.moreOpen ? "true" : "false"}
      aria-label=${text("bar.more")}
      class="icon-button"
      data-action="more"
      data-tooltip=${text("bar.more")}
      tabindex="-1"
      type="button"
      @click=${({ detail }: MouseEvent) => api.toggleMore(detail === 0)}
    >
      ${ICONS.more}
    </button>
  `;
  // The email's settings all fit the bar, so it has no More, and on a phone
  // its chip opens them.
  if (target.kind === "email") {
    return renderAddButton(api);
  }
  // On a phone, they're at the top of More, so the bar never scrolls.
  if (api.phone) {
    return more;
  }
  const own = actionsOf(target, api);
  return html`
    <span class="bar-actions">
      ${own.map((action) => renderKeyedButton(action, text))}
    </span>
    ${more}
  `;
};

/** What a screen reader calls the bar: what it's the settings of. */
const nameOf = (target: Target, text: Text) => {
  switch (target.kind) {
    case "block": {
      return blockTypeName(target.position.block.type, text);
    }
    case "column": {
      return text("canvas.column", {
        column: target.position.columnIndex + 1,
      });
    }
    case "row": {
      return text("canvas.row", { row: target.position.rowIndex + 1 });
    }
    default: {
      return text("bar.email");
    }
  }
};

const BAR_PLACE: Record<Target["kind"], Place> = {
  block: "blockBar",
  column: "columnBar",
  email: "emailBar",
  row: "rowBar",
};

/**
 * The Selection bar. One stop for Tab, at its chip, or with nothing selected
 * its first field, and the arrow keys go along its controls. More, where it
 * floats, hangs below it, in the same sticky dock, so it stays in sight as the
 * email scrolls, and isn't one of the bar's controls.
 */
export const renderSelectionBar = (api: PanelApi) => {
  const { text } = api;
  const target = targetOf(api);
  const section = sectionOf(target, api);
  const controls = controlsOf(target, api.phone);
  // Said, as the marks on the Canvas aren't read.
  const showOn =
    target.kind === "row" || target.kind === "block"
      ? (
          (target.kind === "row"
            ? target.position.row.props
            : target.position.block.props) as { showOn?: ShowOn }
        ).showOn
      : undefined;
  return html`
    <div class="bar-dock">
      <div
        aria-describedby=${showOn ? "bar-shown-on" : nothing}
        aria-label=${text("bar.of", { name: nameOf(target, text) })}
        class="ui selection-bar"
        data-place=${place(BAR_PLACE[target.kind])}
        data-testid="selection-bar"
        role="toolbar"
      >
        <div class="bar-content">
          ${
            api.phone && target.kind === "email"
              ? html`${renderChip(target, api)}
                  <span class="bar-hint">${text("canvas.tapBlock")}</span>`
              : html`
                  ${renderChip(target, api)} ${renderSeparator()}
                  ${controls.map((control, index) =>
                    renderControl(
                      target,
                      section,
                      control,
                      api,
                      target.kind === "email" && index === 0
                    )
                  )}
                  ${renderSeparator()}
                `
          }
          ${renderActions(target, api)}
        </div>
        ${
          showOn
            ? html`<span class="visually-hidden" id="bar-shown-on">
                ${text(showOn === "phone" ? "device.phonesOnly" : "device.desktopOnly")}
              </span>`
            : nothing
        }
      </div>
      ${api.bar.moreOpen && !api.bar.docked ? renderMore(api) : nothing}
    </div>
  `;
};

/**
 * Where the Selection bar is short of room for what it shows, it puts its own
 * actions in More, and then, if it's still short, leaves out what a switch
 * that's on means, and then shows its buttons' icons without their words.
 * Measured after each update and as the Canvas changes size, before the page
 * is drawn, so the bar never shows a step on the way.
 */
export const fitSelectionBar = (root: ParentNode) => {
  const bar = [
    findPlace(root, "blockBar"),
    findPlace(root, "rowBar"),
    findPlace(root, "columnBar"),
    findPlace(root, "emailBar"),
  ].find(Boolean);
  const content = bar?.firstElementChild;
  if (!(bar && content instanceof HTMLElement)) {
    return;
  }
  // The room the bar has, as wide as its content can be.
  content.style.setProperty("width", "100%");
  const room = content.getBoundingClientRect().width;
  // Fields shrink to their least, so each step measures what's left at that.
  content.style.setProperty("max-width", "none");
  content.style.setProperty("width", "min-content");
  content.dataset.measuring = "";
  let compact: string | undefined;
  delete bar.dataset.compact;
  for (const step of ["actions", "means", "words"]) {
    if (content.getBoundingClientRect().width <= room) {
      break;
    }
    compact = step;
    bar.dataset.compact = step;
  }
  delete content.dataset.measuring;
  content.style.removeProperty("max-width");
  content.style.removeProperty("width");
  findPlace(root, "morePanel")?.toggleAttribute(
    "data-compact",
    compact !== undefined
  );
  // Focus on an action the bar now leaves to More goes to More's button, so
  // it stays in the editor.
  const focused = (bar.getRootNode() as ShadowRoot).activeElement;
  if (
    focused &&
    bar.contains(focused) &&
    focused.getClientRects().length === 0
  ) {
    bar.querySelector<HTMLElement>('[data-action="more"]')?.focus();
  }
};
