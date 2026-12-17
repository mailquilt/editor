import { css, html, nothing } from "lit";

import { targetOf } from "./bar-sections.js";
import type { Target } from "./bar-sections.js";
import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { morePanelStyles, renderMore } from "./more-panel.js";
import type { PanelApi } from "./panel-api.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * Studio v2 Selection Dock:
 * - Desktop (docked Inspector): returns nothing (all settings live in the
 *   floating 312px dock / 300px Right Inspector and outer-margin actions).
 * - Desktop (narrow viewport where Inspector floats): renders a sleek
 *   top-right pill to toggle the floating Inspector.
 * - Phone (< 640px): renders the unified bottom dock (`+` button + selection
 *   pill opening the Inspector bottom sheet).
 */

const barStyles = css`
  .bar-dock {
    order: 1;
    position: sticky;
    z-index: var(--_mq-layer-selection-bar);
  }

  .app[data-phone] .bar-dock {
    bottom: 0;
    margin: auto 0 0;
    top: auto;
  }

  .phone-dock {
    align-items: center;
    background: var(--mq-color-surface);
    border-block-start: 1px solid var(--_mq-hairline);
    display: flex;
    gap: var(--mq-space-2);
    padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
  }

  .phone-dock-add {
    align-items: center;
    background: var(--_mq-cta-bg);
    border: 0;
    border-radius: var(--mq-radius);
    color: var(--_mq-cta-fg);
    cursor: pointer;
    display: flex;
    flex: none;
    height: 40px;
    justify-content: center;
    padding: 0;
    transition:
      background-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 40px;
  }

  .phone-dock-add:active {
    transform: scale(var(--_mq-press-scale));
  }

  .phone-dock-pill {
    align-items: center;
    background: var(--_mq-segments-track);
    border: 0;
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-segments-track-shadow);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    flex: 1;
    font-size: var(--mq-font-size);
    gap: var(--mq-space-2);
    height: 40px;
    justify-content: space-between;
    min-width: 0;
    padding: 0 12px;
    text-align: start;
    transition: background-color 140ms ease;
  }

  .phone-dock-pill:active {
    background: var(--mq-color-surface-hover);
  }

  .phone-dock-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .phone-dock-path .muted {
    color: var(--mq-color-text-muted);
  }

  .phone-dock-edit {
    color: var(--mq-color-accent-strong);
    flex: none;
    font-size: var(--mq-font-size-small);
    font-weight: 600;
  }

  /* Narrow desktop/tablet: sticky floating pill below top bar to toggle Inspector. */
  .inspector-fab-anchor {
    align-self: flex-end;
    display: flex;
    justify-content: flex-end;
    margin-block: -12px 0;
    margin-inline-end: calc(var(--_mq-float-gap) - var(--_mq-gutter));
    min-height: 34px;
    order: -1;
    pointer-events: none;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
    z-index: var(--_mq-layer-selection-bar);
  }

  .inspector-fab {
    align-items: center;
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    font-size: var(--mq-font-size);
    font-weight: 600;
    gap: var(--_mq-space-1-5);
    height: 34px;
    padding: 0 12px;
    pointer-events: auto;
    transition:
      background-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .inspector-fab .icon {
    color: var(--mq-color-text-muted);
    height: var(--_mq-icon-md);
    width: var(--_mq-icon-md);
  }

  @media (hover: hover) and (pointer: fine) {
    .inspector-fab:hover {
      background: var(--mq-color-surface-hover);
    }

    .inspector-fab:hover .icon {
      color: var(--mq-color-text);
    }
  }

  .inspector-fab:active {
    transform: scale(var(--_mq-press-scale));
  }

  .inspector-fab .muted {
    color: var(--mq-color-text-muted);
    font-weight: 400;
  }

  .more-panel.floating {
    background: var(--_mq-surface-raised);
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);

    @starting-style {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .app[data-simple] .more-panel.floating {
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-drawer),
      transform var(--_mq-dur-pop) var(--_mq-ease-drawer);

    @starting-style {
      opacity: 0;
      transform: translateX(calc(12px * var(--_mq-dir-sign, 1)));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .app[data-simple] .more-panel.floating {
      @starting-style {
        transform: none;
      }
    }
  }
`;

export const selectionBarStyles = [barStyles, ...morePanelStyles];

const nameOf = (target: Target, api: PanelApi) => {
  const { text } = api;
  switch (target.kind) {
    case "block": {
      const { block } = target.position;
      if (block.type === "custom") {
        return (
          api.customBlocks?.get(block.props.customType)?.label ??
          blockTypeName(block.type, text)
        );
      }
      return blockTypeName(block.type, text);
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

const rowPrefixOf = (target: Target, text: Text) => {
  if (target.kind === "block" || target.kind === "column") {
    return `${text("canvas.row", { row: target.position.rowIndex + 1 })} / `;
  }
  return "";
};

const showOnLabelOf = (target: Target, text: Text) => {
  let showOn: "desktop" | "phone" | undefined;
  if (target.kind === "block") {
    ({ showOn } = target.position.block.props as {
      showOn?: "desktop" | "phone";
    });
  } else if (target.kind === "row") {
    ({ showOn } = target.position.row.props);
  }
  if (showOn === "desktop") {
    return text("device.desktopOnly");
  }
  if (showOn === "phone") {
    return text("device.phonesOnly");
  }
};

const renderPhonePillBody = (
  api: PanelApi,
  target: Target,
  name: string,
  rowPrefix: string
) => {
  const { text } = api;
  if (api.simple) {
    if (target.kind === "block") {
      return html`
        <span class="phone-dock-path">
          <strong>${name}</strong>
        </span>
        <span class="phone-dock-edit">${text("topBar.edit")}</span>
      `;
    }
    return html`
      <span class="phone-dock-path">
        <span class="muted">${text("simple.phoneHint")}</span>
      </span>
      <span class="phone-dock-edit">${text("topBar.edit")}</span>
    `;
  }
  return html`
    <span class="phone-dock-path">
      ${rowPrefix ? html`<span class="muted">${rowPrefix}</span>` : nothing}
      <strong>${name}</strong>
    </span>
    <span class="phone-dock-edit">${text("topBar.edit")}</span>
  `;
};

export const renderSelectionBar = (api: PanelApi) => {
  const { text } = api;
  const target = targetOf(api);
  const name = nameOf(target, api);
  const rowPrefix = rowPrefixOf(target, text);

  if (api.phone) {
    const showOnText = showOnLabelOf(target, text);
    return html`
      <div class="bar-dock" data-place=${place("barDock")}>
        <div
          aria-describedby=${showOnText ? "phone-dock-desc" : nothing}
          aria-label=${text("bar.of", { name })}
          class="ui phone-dock"
          data-place=${place("phoneDock")}
          data-testid="selection-bar"
          role="toolbar"
        >
          ${
            showOnText
              ? html`<span class="visually-hidden" id="phone-dock-desc"
                  >${showOnText}</span
                >`
              : nothing
          }
          ${
            api.readOnly
              ? nothing
              : html`<button
                  aria-expanded=${api.adding.panel ? "true" : "false"}
                  aria-haspopup="dialog"
                  aria-label=${text("add.add")}
                  class="phone-dock-add"
                  data-action="add"
                  tabindex="0"
                  type="button"
                  @click=${({ detail }: MouseEvent) =>
                    api.openAddPanel(detail === 0)}
                >
                  ${ICONS.plus}
                </button>`
          }
          <button
            aria-expanded=${api.bar.moreOpen ? "true" : "false"}
            aria-haspopup="dialog"
            class="phone-dock-pill"
            data-action="more"
            tabindex=${api.readOnly ? "0" : "-1"}
            type="button"
            @click=${({ detail }: MouseEvent) => api.toggleMore(detail === 0)}
          >
            ${renderPhonePillBody(api, target, name, rowPrefix)}
          </button>
        </div>
        ${api.bar.moreOpen ? renderMore(api) : nothing}
      </div>
    `;
  }

  // On desktop when the Inspector is docked beside the canvas, no top bar is needed.
  if (api.bar.docked) {
    return nothing;
  }

  // On narrow desktop/tablet widths where the Inspector floats over the canvas.
  // Keep an empty anchor slot in Studio mode so opening/closing the floating
  // Inspector never shifts the email canvas vertically.
  if (api.bar.moreOpen) {
    return api.simple
      ? renderMore(api)
      : html`<div aria-hidden="true" class="inspector-fab-anchor"></div>
          ${renderMore(api)}`;
  }

  // In Simple writing mode, the top bar has the on-demand Inspector toggle.
  if (api.simple) {
    return nothing;
  }

  return html`
    <div class="inspector-fab-anchor" data-place=${place("barDock")}>
      <button
        aria-expanded="false"
        class="ui inspector-fab"
        data-action="more"
        data-testid="inspector-fab"
        type="button"
        @click=${({ detail }: MouseEvent) => api.toggleMore(detail === 0)}
      >
        ${ICONS.panelRight}
        ${rowPrefix ? html`<span class="muted">${rowPrefix}</span>` : nothing}
        <span>${name}</span>
      </button>
    </div>
  `;
};
