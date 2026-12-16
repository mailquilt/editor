import type { BlocksDocument } from "@mailquilt/core";
import {
  hexColor,
  isSolidColor,
  parseColor,
  sameColor,
} from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import { closestPlace, findPlace, place } from "./editor-places.js";
import { hexOfHsv, hsvOf } from "./email-style.js";
import type { Hsv } from "./email-style.js";
import { renderRefusalAlert } from "./field-controls.js";
import { roomFor, scaleOf, shadowRootsUpFrom } from "./geometry.js";
import { ICONS } from "./icons.js";
import type { Direction } from "./positions.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";

const VIEWPORT_MARGIN_PX = 12;
const POPOVER_GAP_PX = 8;
const POPOVER_WIDTH_PX = 224;
const POPOVER_ESTIMATED_HEIGHT_PX = 280;
const FALLBACK_COLOR = "#000000";

const clamp = (n: number) => Math.min(1, Math.max(0, n));

const shadeAt = (element: HTMLElement, { clientX, clientY }: PointerEvent) => {
  const box = element.getBoundingClientRect();
  return {
    s: clamp((clientX - box.left) / box.width),
    v: 1 - clamp((clientY - box.top) / box.height),
  };
};

/** Formats a stored color cleanly: uppercase hex, or trimmed RGBA when translucent. */
export const formatColorLabel = (value: string) => {
  const parsed = parseColor(value);
  if (parsed && parsed[3] < 1) {
    return value.trim();
  }
  return (hexColor(value) ?? value).toUpperCase();
};

/** Each color the email uses, once, preserving RGBA alpha. */
export const colorsInEmail = (email: BlocksDocument) => {
  const found: string[] = [];
  const add = (color: unknown) => {
    if (typeof color !== "string") {
      return;
    }
    const parsed = parseColor(color);
    if (!parsed) {
      return;
    }
    const canonical = parsed[3] < 1 ? color.trim() : (hexColor(color) ?? color);
    if (!found.some((existing) => sameColor(existing, canonical))) {
      found.push(canonical);
    }
  };
  add(email.settings.backgroundColor);
  for (const value of Object.values(email.settings.style ?? {})) {
    add(value);
  }
  for (const row of email.rows) {
    const rowProps = row.props as Record<string, unknown>;
    add(rowProps.backgroundColor);
    add(rowProps.borderColor);
    for (const column of row.columns) {
      const colProps = column.props as Record<string, unknown>;
      add(colProps.backgroundColor);
      add(colProps.borderColor);
      for (const block of column.blocks) {
        const props = block.props as Record<string, unknown>;
        add(props.color);
        add(props.backgroundColor);
        add(props.boxBackgroundColor);
        add(props.borderColor);
      }
    }
  }
  return found;
};

export interface ColorPickerOpenOptions {
  allowEmpty?: boolean;
  /** Custom label for the reset/clear button (defaults to "None"). */
  clearLabel?: string | undefined;
  fromKeyboard: boolean;
  id: string;
  label: string;
  /** Called when the picker closes (pointer outside, Escape, or clear). */
  onClose?: (() => void) | undefined;
  onCommit: (value: string, mergeKey?: string) => void;
  opener: HTMLElement;
  /** Show a Back button in the phone sub-sheet header alongside Done. */
  showBackOnPhone?: boolean | undefined;
  solid?: boolean;
  unsetColor?: string | undefined;
  value: string;
}

interface OpenColorPicker extends ColorPickerOpenOptions {
  hsv?: Hsv | undefined;
  refusals: number;
  typed?: string | undefined;
}

export interface ColorPickerHost {
  isPhone: () => boolean;
  isReadOnly?: () => boolean;
  requestUpdate: () => void;
  root: () => ShadowRoot;
}

export const colorPickerStyles = css`
  .color-popover {
    background: var(--_mq-surface-raised);
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    max-width: calc(100vw - 24px);
    overflow-y: auto;
    padding: 10px;
    position: fixed;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    width: 224px;
    z-index: var(--_mq-layer-popover);

    @starting-style {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .color-popover[data-instant] {
    transition-duration: 0ms;
  }

  .color-popover > * {
    flex-shrink: 0;
  }

  .color-popover .shade,
  dialog.sheet.color-sheet .shade {
    background:
      linear-gradient(to top, #000000, transparent),
      linear-gradient(to right, #ffffff, hsl(var(--_mq-hue) 100% 50%));
    border-radius: var(--mq-radius-small);
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 10%);
    cursor: crosshair;
    direction: ltr;
    height: 118px;
    position: relative;
    touch-action: none;
  }

  .color-popover .shade:focus-visible,
  dialog.sheet.color-sheet .shade:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  .color-popover .shade-thumb,
  dialog.sheet.color-sheet .shade-thumb {
    border-radius: 50%;
    box-shadow:
      0 0 0 1.5px #ffffff,
      0 0 0 2.5px rgb(0 0 0 / 35%);
    height: 12px;
    margin: -6px;
    pointer-events: none;
    position: absolute;
    width: 12px;
  }

  .color-popover .hex-field,
  dialog.sheet.color-sheet .hex-field {
    position: relative;
  }

  .color-popover .hex-field .hex-label,
  dialog.sheet.color-sheet .hex-field .hex-label {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    inset-block: 0;
    inset-inline-start: 9px;
    pointer-events: none;
    position: absolute;
  }

  .color-popover .swatch-label,
  dialog.sheet.color-sheet .swatch-label {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    margin: 8px 0 4px;
  }

  .color-popover .swatches,
  dialog.sheet.color-sheet .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    padding: 2px;
  }

  .color-popover .swatches button,
  dialog.sheet.color-sheet .swatches button {
    border: 0;
    border-radius: 50%;
    box-shadow: var(--_mq-swatch-edge);
    cursor: pointer;
    height: 24px;
    padding: 0;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 24px;
  }

  .color-popover .swatches button[aria-pressed="true"],
  dialog.sheet.color-sheet .swatches button[aria-pressed="true"] {
    box-shadow:
      var(--_mq-swatch-edge),
      0 0 0 2px var(--_mq-surface-raised),
      0 0 0 3.5px var(--mq-color-accent);
  }

  @media (forced-colors: active) {
    .color-popover .swatches button[aria-pressed="true"],
    dialog.sheet.color-sheet .swatches button[aria-pressed="true"] {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }
  }

  .color-popover .swatches button:active,
  dialog.sheet.color-sheet .swatches button:active {
    transform: scale(var(--_mq-press-scale));
  }

  .color-popover .error {
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    margin: var(--mq-space-1) 0 0;
  }

  .color-popover .color-clear-btn,
  dialog.sheet.color-sheet .color-clear-btn {
    align-items: center;
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    font: inherit;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    gap: 6px;
    justify-content: center;
    margin-block-start: 8px;
    min-height: 28px;
    padding: 4px 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 100%;
  }

  dialog.sheet.color-sheet .color-clear-btn {
    margin-block-start: var(--mq-space-3);
    min-height: 44px;
    padding: var(--mq-space-2) 12px;
  }

  .color-popover .color-clear-btn .icon,
  dialog.sheet.color-sheet .color-clear-btn .icon {
    height: 13px;
    width: 13px;
  }

  .color-popover .color-clear-btn:active,
  dialog.sheet.color-sheet .color-clear-btn:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .color-popover .color-clear-btn:hover,
    dialog.sheet.color-sheet .color-clear-btn:hover {
      background: var(--mq-color-surface-hover);
      border-color: var(--mq-color-border-strong);
      color: var(--mq-color-text);
    }
  }

  .settings .color-swatch-btn {
    background-color: transparent;
    border: 0;
    border-radius: 4px;
    box-shadow: var(--_mq-swatch-edge);
    cursor: pointer;
    height: 24px;
    inset-block-start: 3px;
    inset-inline-start: 3px;
    padding: 0;
    position: absolute;
    width: 24px;
    z-index: 1;
  }

  .settings .color-swatch-btn:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .settings .color-swatch-btn:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  .settings .color[data-empty] .color-swatch-btn {
    box-shadow: none;
  }

  .app[data-phone] .settings .color-swatch-btn {
    height: 32px;
    inset-block-start: 4px;
    inset-inline-start: 4px;
    width: 32px;
  }

  .color-popover input[type="text"],
  dialog.sheet.color-sheet input[type="text"] {
    background-color: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    font-size: var(--mq-font-size-small);
    font-variant-numeric: tabular-nums;
    height: 28px;
    min-width: 0;
    padding-block: 0;
    padding-inline: 40px 9px;
    width: 100%;
  }

  .color-popover input[type="text"]:focus-visible,
  dialog.sheet.color-sheet input[type="text"]:focus-visible {
    border-color: transparent;
    box-shadow: 0 0 0 3px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .color-popover input[type="range"].hue,
  dialog.sheet.color-sheet input[type="range"].hue {
    appearance: none;
    background: linear-gradient(
      to right,
      #ff0000,
      #ffff00,
      #00ff00,
      #00ffff,
      #0000ff,
      #ff00ff,
      #ff0000
    );
    border: 0;
    border-radius: var(--_mq-radius-pill);
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
    cursor: pointer;
    direction: ltr;
    display: block;
    height: 10px;
    margin: 8px 0;
    padding: 0;
    width: 100%;
  }

  .color-popover input[type="range"].hue:focus,
  dialog.sheet.color-sheet input[type="range"].hue:focus {
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
    outline-offset: 2px;
  }

  .color-popover .hue::-webkit-slider-thumb,
  dialog.sheet.color-sheet .hue::-webkit-slider-thumb {
    appearance: none;
    background: #ffffff;
    border-radius: 50%;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 25%),
      0 1px 3px rgb(0 0 0 / 25%);
    height: 14px;
    width: 14px;
  }

  .color-popover .hue::-moz-range-thumb,
  dialog.sheet.color-sheet .hue::-moz-range-thumb {
    background: #ffffff;
    border: 0;
    border-radius: 50%;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 25%),
      0 1px 3px rgb(0 0 0 / 25%);
    height: 14px;
    width: 14px;
  }

  dialog.sheet.color-sheet .shade {
    height: 172px;
    margin-block-start: 6px;
  }

  dialog.sheet.color-sheet input[type="range"].hue {
    height: 14px;
    margin: var(--mq-space-4) 0;
  }

  dialog.sheet.color-sheet .hue::-webkit-slider-thumb {
    height: 22px;
    width: 22px;
  }

  dialog.sheet.color-sheet .hue::-moz-range-thumb {
    height: 22px;
    width: 22px;
  }

  dialog.sheet.color-sheet .hex-field .hex-label {
    font-size: var(--mq-font-size);
    inset-inline-start: 10px;
  }

  dialog.sheet.color-sheet .hex-field input {
    font-size: 16px;
    height: 44px;
    padding-inline-start: 48px;
  }

  dialog.sheet.color-sheet .swatches {
    gap: var(--mq-space-2);
    padding: 4px;
  }

  dialog.sheet.color-sheet .swatches button {
    height: 36px;
    width: 36px;
  }
`;

const clampedOriginPx = (
  anchorCenter: number,
  edge: number,
  size: number,
  scale: number
) =>
  `${Math.round(Math.max(0, Math.min(size, anchorCenter - edge)) / scale)}px`;

interface PopoverGeometry {
  clampedHeight: number;
  fallbackLeft: number;
  gapX: number;
  gapY: number;
  isRtl: boolean;
  marginX: number;
  maxBottom: number;
  minTop: number;
  openerCenterX: number;
  openerCenterY: number;
  popWidth: number;
  rect: DOMRect;
  scaleX: number;
  scaleY: number;
}

const placeBesideInspector = (
  inspector: HTMLElement,
  g: PopoverGeometry
): { left: number; originX: string; originY: string; top: number } => {
  const panelRect = inspector.getBoundingClientRect();
  const besideLeft = g.isRtl
    ? panelRect.right + g.gapX
    : panelRect.left - g.gapX - g.popWidth;
  const placedBeside = g.isRtl
    ? besideLeft + g.popWidth <= window.innerWidth - g.marginX
    : besideLeft >= g.marginX;
  const left = placedBeside ? besideLeft : g.fallbackLeft;
  const top = Math.max(
    g.minTop,
    Math.min(g.rect.top - 12 * g.scaleY, g.maxBottom - g.clampedHeight)
  );
  let originX: string;
  if (placedBeside) {
    originX = g.isRtl ? "left" : "right";
  } else {
    originX = clampedOriginPx(g.openerCenterX, left, g.popWidth, g.scaleX);
  }
  const originY = clampedOriginPx(
    g.openerCenterY,
    top,
    g.clampedHeight,
    g.scaleY
  );
  return { left, originX, originY, top };
};

const positionPopover = (
  root: ShadowRoot,
  opener: HTMLElement,
  containingBlock: { left: number; top: number }
) => {
  const popover = findPlace(root, "colorPopover");
  if (
    !popover ||
    popover.tagName === "DIALOG" ||
    !opener.isConnected ||
    opener.getClientRects().length === 0
  ) {
    return;
  }
  const rect = opener.getBoundingClientRect();
  const editor = closestPlace(opener, "editor");
  const scaleX =
    editor instanceof HTMLElement
      ? scaleOf(editor.getBoundingClientRect().width, editor.offsetWidth)
      : 1;
  const scaleY =
    editor instanceof HTMLElement
      ? scaleOf(editor.getBoundingClientRect().height, editor.offsetHeight)
      : 1;
  // Refresh the fixed-position containing-block offset only when the popover
  // is not mid-scale transition, so scale(0.97) never shifts the anchor.
  if (popover.style.left && getComputedStyle(popover).transform === "none") {
    const prevLeft = Number(popover.style.left.replace("px", "")) || 0;
    const prevTop = Number(popover.style.top.replace("px", "")) || 0;
    const prevRect = popover.getBoundingClientRect();
    containingBlock.left = prevRect.left - prevLeft * scaleX;
    containingBlock.top = prevRect.top - prevTop * scaleY;
  }

  const room = roomFor(opener, scaleY);
  const marginX = VIEWPORT_MARGIN_PX * scaleX;
  const marginY = VIEWPORT_MARGIN_PX * scaleY;
  const gapX = POPOVER_GAP_PX * scaleX;
  const gapY = POPOVER_GAP_PX * scaleY;
  const popWidth = (popover.offsetWidth || POPOVER_WIDTH_PX) * scaleX;
  const popHeight =
    (popover.offsetHeight || POPOVER_ESTIMATED_HEIGHT_PX) * scaleY;
  const minTop = Math.max(marginY, room.top + marginY);
  const maxBottom = Math.min(
    window.innerHeight - marginY,
    room.bottom - marginY
  );
  const maxHeight = Math.max(180 * scaleY, maxBottom - minTop);
  const clampedHeight = Math.min(popHeight, maxHeight);
  const openerCenterX = rect.left + rect.width / 2;
  const openerCenterY = rect.top + rect.height / 2;
  const fallbackLeft = Math.max(
    marginX,
    Math.min(rect.left, window.innerWidth - marginX - popWidth)
  );
  const inspector = findPlace(root, "morePanel");
  const isRtl = getComputedStyle(opener).direction === "rtl";

  let placed: { left: number; originX: string; originY: string; top: number };
  if (inspector?.contains(opener)) {
    placed = placeBesideInspector(inspector, {
      clampedHeight,
      fallbackLeft,
      gapX,
      gapY,
      isRtl,
      marginX,
      maxBottom,
      minTop,
      openerCenterX,
      openerCenterY,
      popWidth,
      rect,
      scaleX,
      scaleY,
    });
  } else {
    const below = rect.bottom + gapY;
    const placedBelow = below + clampedHeight <= maxBottom;
    placed = {
      left: fallbackLeft,
      originX: clampedOriginPx(openerCenterX, fallbackLeft, popWidth, scaleX),
      originY: placedBelow ? "top" : "bottom",
      top: placedBelow
        ? below
        : Math.max(minTop, rect.top - gapY - clampedHeight),
    };
  }
  popover.style.transformOrigin = `${placed.originX} ${placed.originY}`;
  popover.style.left = `${Math.round((placed.left - containingBlock.left) / scaleX)}px`;
  popover.style.top = `${Math.round((placed.top - containingBlock.top) / scaleY)}px`;
  popover.style.maxHeight = `${Math.round(maxHeight / scaleY)}px`;
};

export const createColorPicker = (host: ColorPickerHost) => {
  let state: OpenColorPicker | undefined;
  let focusoutTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingFocus: "open" | undefined;
  let returnFocusTo: HTMLElement | undefined;
  let positionCleanup: (() => void) | undefined;
  let session = 0;
  let containingBlock = { left: 0, top: 0 };

  const stopPositionTracking = () => {
    positionCleanup?.();
    positionCleanup = undefined;
  };

  const startPositionTracking = () => {
    if (positionCleanup || !state || host.isPhone()) {
      return;
    }
    const sync = () => {
      if (!state || host.isPhone()) {
        stopPositionTracking();
        return;
      }
      if (
        !state.opener.isConnected ||
        state.opener.getClientRects().length === 0
      ) {
        close(false);
        return;
      }
      positionPopover(host.root(), state.opener, containingBlock);
    };
    const scrollRoots: EventTarget[] = [
      window,
      ...shadowRootsUpFrom(host.root()),
    ];
    for (const target of scrollRoots) {
      target.addEventListener("scroll", sync, {
        capture: true,
        passive: true,
      });
    }
    window.addEventListener("resize", sync, { passive: true });
    positionCleanup = () => {
      for (const target of scrollRoots) {
        target.removeEventListener("scroll", sync, { capture: true });
      }
      window.removeEventListener("resize", sync);
    };
  };

  const hsvOfState = (current: OpenColorPicker): Hsv => {
    if (current.hsv) {
      return current.hsv;
    }
    const candidate =
      hexColor(current.value) ??
      hexColor(current.unsetColor ?? "") ??
      FALLBACK_COLOR;
    return hsvOf(candidate) ?? { h: 0, s: 0, v: 0 };
  };

  const close = (returnFocus: boolean) => {
    const previous = state;
    if (!previous) {
      return;
    }
    clearTimeout(focusoutTimer);
    focusoutTimer = undefined;
    stopPositionTracking();
    state = undefined;
    pendingFocus = undefined;
    returnFocusTo =
      returnFocus && previous.opener.isConnected ? previous.opener : undefined;
    previous.onClose?.();
    host.requestUpdate();
  };

  const open = (options: ColorPickerOpenOptions) => {
    if (host.isReadOnly?.()) {
      return;
    }
    if (state?.id === options.id) {
      close(options.fromKeyboard);
      return;
    }
    clearTimeout(focusoutTimer);
    focusoutTimer = undefined;
    stopPositionTracking();
    session += 1;
    state = { ...options, refusals: 0 };
    pendingFocus = "open";
    returnFocusTo = undefined;
    host.requestUpdate();
  };

  const applyHsv = (next: Hsv) => {
    if (!state) {
      return;
    }
    const hex = hexOfHsv(next);
    state.hsv = next;
    state.value = hex;
    state.typed = undefined;
    state.refusals = 0;
    state.onCommit(hex, `color-picker:${state.id}:${session}`);
    host.requestUpdate();
  };

  const renderContent = (
    current: OpenColorPicker,
    email: BlocksDocument,
    text: Text
  ) => {
    const hsv = hsvOfState(current);
    const errorId = "color-picker-hex-error";
    const swatches = colorsInEmail(email).filter(
      (color) => !current.solid || isSolidColor(color)
    );
    const displayValue = current.value.trim();
    const hexShown =
      current.typed ??
      (displayValue && !current.hsv && !isSolidColor(displayValue)
        ? formatColorLabel(displayValue)
        : hexOfHsv(hsv).toUpperCase());

    return html`
      <div
        aria-label=${text("style.shade", { label: current.label })}
        aria-valuemax="100"
        aria-valuemin="0"
        aria-valuenow=${Math.round(hsv.s * 100)}
        aria-valuetext=${text("style.shadeValue", {
          brightness: String(Math.round(hsv.v * 100)),
          saturation: String(Math.round(hsv.s * 100)),
        })}
        class="shade"
        data-place=${place("colorArea")}
        role="slider"
        style=${styleProperties({ "--_mq-hue": String(hsv.h) })}
        tabindex="0"
        @blur=${() => {
          session += 1;
        }}
        @pointercancel=${() => {
          session += 1;
        }}
        @pointerdown=${(event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) {
            return;
          }
          session += 1;
          const element = event.currentTarget as HTMLElement;
          element.setPointerCapture(event.pointerId);
          element.focus({ preventScroll: true });
          applyHsv({ ...hsvOfState(current), ...shadeAt(element, event) });
        }}
        @pointermove=${(event: PointerEvent) => {
          const element = event.currentTarget as HTMLElement;
          if (element.hasPointerCapture(event.pointerId)) {
            applyHsv({ ...hsvOfState(current), ...shadeAt(element, event) });
          }
        }}
        @pointerup=${() => {
          session += 1;
        }}
      >
        <span
          class="shade-thumb"
          style=${styleProperties({
            "background-color": hexOfHsv(hsv),
            left: `calc(7px + ${hsv.s} * (100% - 14px))`,
            top: `calc(7px + ${1 - hsv.v} * (100% - 14px))`,
          })}
        ></span>
      </div>
      <input
        aria-label=${text("style.hue")}
        class="hue"
        max="359"
        min="0"
        step="1"
        type="range"
        .value=${live(String(Math.round(hsv.h)))}
        @blur=${() => {
          session += 1;
        }}
        @input=${({ currentTarget }: Event) =>
          applyHsv({
            ...hsvOfState(current),
            h: Number((currentTarget as HTMLInputElement).value),
          })}
        @pointerdown=${() => {
          session += 1;
        }}
      />
      <div class="hex-field">
        <span aria-hidden="true" class="hex-label">${text("style.hex")}</span>
        <input
          aria-describedby=${current.refusals > 0 ? errorId : nothing}
          aria-invalid=${current.refusals > 0 ? "true" : "false"}
          aria-label=${text("style.hex")}
          autocomplete="off"
          data-start
          spellcheck="false"
          type="text"
          .value=${live(hexShown)}
          @change=${({ currentTarget }: Event) => {
            const typed = (currentTarget as HTMLInputElement).value.trim();
            if (!typed) {
              if (current.allowEmpty) {
                current.value = "";
                current.typed = undefined;
                current.hsv = undefined;
                current.refusals = 0;
                current.onCommit("");
              } else {
                current.typed = undefined;
                current.refusals = 0;
              }
              host.requestUpdate();
              return;
            }
            const valid = current.solid
              ? isSolidColor(typed)
              : Boolean(parseColor(typed));
            if (valid) {
              current.value = typed;
              current.typed = undefined;
              current.hsv = undefined;
              current.refusals = 0;
              current.onCommit(typed);
            } else {
              current.typed = typed;
              current.refusals += 1;
            }
            host.requestUpdate();
          }}
          @input=${({ currentTarget }: Event) => {
            current.typed = (currentTarget as HTMLInputElement).value;
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter" && !event.isComposing) {
              (event.currentTarget as HTMLInputElement).dispatchEvent(
                new Event("change", { bubbles: true })
              );
              if (current.refusals === 0) {
                close(true);
              }
            }
          }}
        />
      </div>
      ${renderRefusalAlert(
        errorId,
        current.refusals,
        text(current.solid ? "invalid.solidColor" : "invalid.color"),
        "error"
      )}
      ${
        swatches.length > 0
          ? html`
              <p class="swatch-label" id="color-picker-swatches">
                ${text("style.inThisEmail")}
              </p>
              <div
                aria-labelledby="color-picker-swatches"
                class="swatches"
                role="group"
              >
                ${swatches.map(
                  (color) => html`
                    <button
                      aria-label=${formatColorLabel(color)}
                      aria-pressed=${
                        displayValue && sameColor(color, displayValue)
                          ? "true"
                          : "false"
                      }
                      style=${styleProperties({ "background-color": color })}
                      type="button"
                      @click=${() => {
                        current.value = color;
                        current.hsv = undefined;
                        current.typed = undefined;
                        current.refusals = 0;
                        current.onCommit(color);
                        host.requestUpdate();
                      }}
                    ></button>
                  `
                )}
              </div>
            `
          : nothing
      }
      ${
        current.allowEmpty && displayValue !== ""
          ? html`
              <button
                class="color-clear-btn"
                type="button"
                @click=${() => {
                  current.value = "";
                  current.hsv = undefined;
                  current.typed = undefined;
                  current.refusals = 0;
                  current.onCommit("");
                  close(true);
                }}
              >
                ${ICONS.close}${current.clearLabel ?? text("settings.none")}
              </button>
            `
          : nothing
      }
    `;
  };

  return {
    close,

    destroy() {
      clearTimeout(focusoutTimer);
      focusoutTimer = undefined;
      stopPositionTracking();
      pendingFocus = undefined;
      returnFocusTo = undefined;
      state = undefined;
    },

    isOpenFor(id: string) {
      return state?.id === id;
    },

    nudgeColor(direction: Direction, far: boolean) {
      if (!state) {
        return;
      }
      const step = far ? 0.1 : 0.01;
      const hsv = hsvOfState(state);
      const change = {
        down: { v: clamp(hsv.v - step) },
        left: { s: clamp(hsv.s - step) },
        right: { s: clamp(hsv.s + step) },
        up: { v: clamp(hsv.v + step) },
      }[direction];
      applyHsv({ ...hsv, ...change });
    },

    get openId() {
      return state?.id;
    },

    onFocusout(event: FocusEvent) {
      if (!state || host.isPhone()) {
        return;
      }
      const popover = findPlace(host.root(), "colorPopover");
      if (!popover) {
        return;
      }
      const related = event.relatedTarget as Node | null;
      if (
        related &&
        (popover.contains(related) || state.opener.contains(related))
      ) {
        return;
      }
      const wasOpen = state;
      clearTimeout(focusoutTimer);
      focusoutTimer = setTimeout(() => {
        focusoutTimer = undefined;
        const active = host.root().activeElement;
        if (
          state === wasOpen &&
          !(
            active &&
            (popover.contains(active) || state.opener.contains(active))
          )
        ) {
          close(false);
        }
      }, 0);
    },

    onPointerdown(event: PointerEvent) {
      if (!state || host.isPhone()) {
        return;
      }
      const popover = findPlace(host.root(), "colorPopover");
      if (!popover) {
        return;
      }
      const path = event.composedPath();
      if (path.includes(state.opener) || path.includes(popover)) {
        return;
      }
      const active = host.root().activeElement;
      if (active instanceof HTMLInputElement && popover.contains(active)) {
        active.blur();
      }
      close(false);
    },

    open,

    place() {
      if (!state) {
        stopPositionTracking();
        containingBlock = { left: 0, top: 0 };
        const target = returnFocusTo;
        returnFocusTo = undefined;
        if (target?.isConnected) {
          target.focus();
        }
        return;
      }
      if (host.isPhone()) {
        stopPositionTracking();
      } else {
        positionPopover(host.root(), state.opener, containingBlock);
        startPositionTracking();
      }
      if (pendingFocus === "open") {
        pendingFocus = undefined;
        const popover = findPlace(host.root(), "colorPopover");
        if (popover && (!host.isPhone() || state.fromKeyboard)) {
          const hexInput = popover.querySelector<HTMLElement>("[data-start]");
          (hexInput ?? popover).focus({ preventScroll: true });
          if (hexInput instanceof HTMLInputElement && !host.isPhone()) {
            hexInput.select();
          }
        }
      }
    },

    render(email: BlocksDocument, phone: boolean, text: Text) {
      if (!state) {
        return nothing;
      }
      const current = state;
      const body = renderContent(current, email, text);
      if (phone) {
        const done = () => close(true);
        return renderSheet({
          body,
          className: "settings color-sheet",
          head: renderSheetHead(
            {
              back: current.showBackOnPhone ? done : undefined,
              done,
              title: current.label,
              titleId: "color-picker-sheet-title",
            },
            text
          ),
          labelledBy: "color-picker-sheet-title",
          onClose: done,
          sheetPlace: "colorPopover",
          testId: "color-picker-sheet",
        });
      }
      return html`
        <div
          aria-label=${current.label}
          class="ui color-popover thin-scrollbar"
          ?data-instant=${current.fromKeyboard}
          data-place=${place("colorPopover")}
          data-testid="color-picker-popover"
          role="dialog"
          tabindex="-1"
          @keydown=${(event: KeyboardEvent) => {
            if (event.isComposing) {
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close(true);
              return;
            }
            if (event.key === "Tab") {
              const popover = event.currentTarget as HTMLElement;
              const stops = [
                ...popover.querySelectorAll<HTMLElement>(
                  'button:not([disabled]), input:not([disabled]), [tabindex="0"]'
                ),
              ];
              const [first] = stops;
              const last = stops.at(-1);
              const active = host.root().activeElement;
              if (
                (event.shiftKey && active === first) ||
                (!event.shiftKey && active === last)
              ) {
                event.preventDefault();
                close(true);
              }
            }
          }}
        >
          ${body}
        </div>
      `;
    },

    get state() {
      return state;
    },
  };
};

export type ColorPickerController = ReturnType<typeof createColorPicker>;

export interface ColorSwatchButtonOptions {
  allowEmpty?: boolean;
  className?: string;
  colorPicker?: ColorPickerController | undefined;
  dataAction?: string;
  describedBy?: string;
  disabled?: boolean;
  id: string;
  label: string;
  onCommit: (value: string, mergeKey?: string) => void;
  solid?: boolean;
  tooltip?: string;
  unsetColor?: string | undefined;
  value: string;
}

/** Shared swatch trigger button opening Mailquilt's custom color picker. */
export const renderColorSwatchButton = (
  {
    allowEmpty = true,
    className = "color-swatch-btn",
    colorPicker,
    dataAction,
    describedBy,
    disabled = false,
    id,
    label,
    onCommit,
    solid = false,
    tooltip,
    unsetColor,
    value,
  }: ColorSwatchButtonOptions,
  text: Text
) => {
  const empty = value.trim() === "";
  const shownColor = empty ? undefined : (hexColor(value) ?? value);
  const open = colorPicker?.isOpenFor(id) ?? false;
  const pickerLabel = text("settings.picker", { label });
  return html`
    <button
      aria-describedby=${describedBy || nothing}
      aria-expanded=${open ? "true" : "false"}
      aria-haspopup="dialog"
      aria-label=${pickerLabel}
      class=${className}
      data-action=${dataAction ?? nothing}
      data-tooltip=${tooltip ?? pickerLabel}
      ?disabled=${disabled}
      style=${styleProperties({
        "background-color": shownColor,
      })}
      type="button"
      @click=${(event: MouseEvent) => {
        if (disabled) {
          return;
        }
        event.stopPropagation();
        colorPicker?.open({
          allowEmpty,
          fromKeyboard: event.detail === 0,
          id,
          label,
          onCommit,
          opener: event.currentTarget as HTMLElement,
          solid,
          unsetColor,
          value,
        });
      }}
    ></button>
  `;
};
