import type { BlockType } from "@mailquilt/core";
import { css, html, nothing } from "lit";

import { BLOCK_VIEWS } from "./block-types.js";
import { customBlockIcon } from "./custom-block-view.js";
import { place } from "./editor-places.js";
import type { AllowedBlockEntry } from "./host-app.js";
import { ICONS } from "./icons.js";
import { keyLabel, withKeys } from "./key-map.js";
import type { PanelApi } from "./panel-api.js";
import { blockTypeName } from "./text.js";

/** Width of the floating icon-only left rail + its left margin. */
export const LEFT_RAIL_WIDTH_PX = 44;

export const leftRailStyles = css`
  /* Studio v2 Floating Icon-Only Left Capsules (44px + 12px outer gap) */
  .left-rail-dock {
    align-items: flex-start;
    display: flex;
    flex: 0 0 var(--_mq-left-rail-dock);
    justify-content: flex-end;
    padding-block: var(--_mq-float-gap);
    padding-inline: var(--_mq-float-gap) 0;
    pointer-events: none;
    position: relative;
    z-index: var(--_mq-layer-selection-bar);
  }

  .left-rails {
    display: flex;
    flex-direction: column;
    gap: 8px;
    position: sticky;
    top: calc(
      var(--_mq-sticky-top) + var(--_mq-top-bar-height) + var(--_mq-float-gap)
    );
  }

  /* Only enable rail scrolling on short viewports so shadows never clip at normal heights. */
  @media (max-height: 680px) {
    .left-rails {
      margin: -12px;
      max-height: calc(
        100dvh - var(--_mq-sticky-top) - var(--_mq-top-bar-height)
      );
      overflow-y: auto;
      padding: 12px;
      scrollbar-width: none;
      top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height));
    }

    .left-rails::-webkit-scrollbar {
      display: none;
    }
  }

  .rail-capsule {
    align-items: center;
    background: var(--_mq-surface-card-head);
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--mq-space-1);
    pointer-events: auto;
    width: var(--_mq-rail-width);
  }

  .rail-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: calc(var(--mq-radius-large) - var(--mq-space-1));
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    height: 36px;
    justify-content: center;
    padding: 0;
    position: relative;
    touch-action: none;
    transition:
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 36px;
  }

  .rail-btn .icon {
    height: var(--_mq-icon-md);
    width: var(--_mq-icon-md);
  }

  .rail-btn:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .rail-btn:hover {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .rail-btn[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--mq-color-accent) 45%, transparent);
    color: var(--mq-color-accent-strong);
  }

  @media (forced-colors: active) {
    .rail-btn[aria-expanded="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .rail-btn[data-block-type] {
    cursor: grab;
  }

  /* Docked chrome: flush vertical strip along the editor's left edge. */
  :host([chrome="docked"]) .left-rail-dock {
    background: var(--_mq-surface-card-head);
    border-inline-end: 1px solid var(--mq-color-border);
    flex: 0 0 var(--_mq-left-rail-dock);
    justify-content: center;
    padding: 8px 0;
    pointer-events: auto;
  }

  :host([chrome="docked"]) .left-rails {
    gap: 6px;
    top: calc(var(--_mq-sticky-top) + var(--_mq-top-bar-height) + 8px);
  }

  :host([chrome="docked"]) .rail-capsule {
    background: transparent;
    border-radius: 0;
    box-shadow: none;
    padding: 2px 4px;
  }

  :host([chrome="docked"]) .rail-capsule + .rail-capsule {
    border-block-start: 1px solid var(--mq-color-border);
    padding-block-start: 8px;
  }
`;

export const renderLeftRail = (
  api: PanelApi,
  {
    addOpen,
    blocks,
    rowsExpanded,
  }: {
    addOpen: boolean;
    blocks: readonly AllowedBlockEntry[];
    rowsExpanded: boolean;
  }
) => {
  const { text } = api;
  const openAddKey = keyLabel("workspace", "openAddPanel");
  const railEntries = blocks.filter((entry) => {
    if (entry.startsWith("custom:")) {
      return Boolean(api.customBlocks?.has(entry.slice("custom:".length)));
    }
    return true;
  });
  return html`
    <aside
      aria-label=${text("add.panel")}
      class="ui left-rail-dock"
      data-place=${place("leftRail")}
      data-testid="left-rail"
      part="left-rail"
    >
      <div class="left-rails">
        <div class="rail-capsule" role="group" aria-label=${text("rows.list")}>
          <button
            aria-expanded=${rowsExpanded ? "true" : "false"}
            aria-label=${text("rows.list")}
            class="rail-btn"
            data-action="rail-rows"
            data-tooltip=${rowsExpanded ? nothing : text("rows.list")}
            data-tooltip-side="end"
            type="button"
            @click=${({ detail }: MouseEvent) => {
              if (!rowsExpanded && addOpen) {
                api.closeAddPanel(false);
              }
              api.toggleRowsList(rowsExpanded, detail === 0);
            }}
          >
            ${ICONS.rows}
          </button>
          <button
            aria-expanded=${addOpen ? "true" : "false"}
            aria-keyshortcuts=${openAddKey.shortcuts}
            aria-label=${text("add.panel")}
            class="rail-btn"
            data-action="rail-add"
            data-tooltip=${
              addOpen
                ? nothing
                : withKeys(text("add.panel"), openAddKey.keys, text)
            }
            data-tooltip-side="end"
            type="button"
            @click=${({ detail }: MouseEvent) => {
              if (addOpen) {
                api.closeAddPanel(detail === 0);
              } else {
                if (rowsExpanded) {
                  api.toggleRowsList(true, false);
                }
                api.openAddPanel(detail === 0);
              }
            }}
          >
            ${ICONS.plus}
          </button>
        </div>

        ${
          railEntries.length > 0
            ? html`<div
                class="rail-capsule"
                data-place=${place("leftRailBlocks")}
                role="toolbar"
                aria-label=${text("add.blocks")}
              >
                ${railEntries.map((entry, index) => {
                  if (entry.startsWith("custom:")) {
                    const customType = entry.slice("custom:".length);
                    const def = api.customBlocks?.get(customType);
                    if (!def) {
                      return nothing;
                    }
                    const label = text("add.addBlock", { type: def.label });
                    return html`
                      <button
                        aria-label=${label}
                        class="rail-btn"
                        data-block-type="custom"
                        data-custom-type=${customType}
                        data-place=${place("paletteItem")}
                        data-tooltip=${label}
                        data-tooltip-side="end"
                        tabindex=${index === 0 ? "0" : "-1"}
                        type="button"
                        @click=${() => api.addCustomBlock?.(customType)}
                      >
                        ${customBlockIcon(def.icon)}
                      </button>
                    `;
                  }
                  const type = entry as BlockType;
                  const name = blockTypeName(type, text);
                  const label = text("add.addBlock", { type: name });
                  return html`
                    <button
                      aria-label=${label}
                      class="rail-btn"
                      data-block-type=${type}
                      data-place=${place("paletteItem")}
                      data-tooltip=${label}
                      data-tooltip-side="end"
                      tabindex=${index === 0 ? "0" : "-1"}
                      type="button"
                      @click=${() => api.addBlock(type)}
                    >
                      ${BLOCK_VIEWS[type].icon}
                    </button>
                  `;
                })}
              </div>`
            : nothing
        }
        <slot name="left-rail-end"></slot>
      </div>
    </aside>
  `;
};
