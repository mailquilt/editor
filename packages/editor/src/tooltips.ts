import { contains, shadowRootsUpFrom } from "./geometry.js";
import { claim, keyHeardFirst } from "./key-map.js";

/** What has a tooltip: the attribute holds its words. */
const TOOLTIP_TRIGGERS = "[data-tooltip]";

/**
 * Space between a control and its tooltip, which the pointer can cross to reach
 * the tooltip and keep it open.
 */
const OFFSET_PX = 6;

/** The least space between the tooltip and the window's edge. */
const EDGE_PX = 6;

/** Cold hover delay before the first tooltip opens, preventing cursor-sweep flashes. */
const HOVER_DELAY_MS = 380;

/** Warm window after a tooltip closes during which adjacent tooltips open instantly. */
const WARM_WINDOW_MS = 300;

export interface Tooltips {
  /** Moves or closes the tooltip after a re-render, which can move or remove its control. */
  sync: () => void;
  destroy: () => void;
}

const triggerOf = (target: EventTarget | null) =>
  target instanceof Element
    ? (target.closest<HTMLElement>(TOOLTIP_TRIGGERS) ?? undefined)
    : undefined;

/**
 * Where a scroll that moves a control can be heard. A scroll isn't composed, so
 * one inside a shadow root, such as the Shell's, never reaches the window.
 */
const scrollTargetsOf = (root: ShadowRoot): EventTarget[] => [
  window,
  ...shadowRootsUpFrom(root),
];

interface TooltipsHost {
  root: ShadowRoot;
  /** The element that shows the tooltip's words. */
  tooltip: HTMLElement;
}

/**
 * One tooltip for every control under `root` with `data-tooltip`, meeting WCAG
 * 2.2 SC 1.4.13: it opens on hover and on keyboard focus, stays while the
 * pointer is over it, and Escape closes it without moving focus or the pointer.
 * It only repeats a name the control already has, so nothing points to it.
 * A control with `data-tooltip-on="focus"` shows its tooltip only for keyboard
 * focus, and one with `data-tooltip-side="end"` shows it after itself.
 *
 * It takes no pointer events, so it can never cover a control that's pressed.
 * Whether the pointer is over it comes from where the pointer is instead.
 *
 * Where the browser has popovers, it's in the top layer, like the copy that a
 * drag shows, so that a host page that transforms the editor can't move it
 * away from its control.
 */
export const createTooltips = ({ root, tooltip }: TooltipsHost): Tooltips => {
  let hovered: HTMLElement | undefined;
  let tapped: HTMLElement | undefined;
  /** Pointer is resting on a trigger waiting for the initial hover delay. */
  let pendingHover: HTMLElement | undefined;
  let hoverTimer: number | undefined;
  /** Timestamp when a tooltip was last visible, enabling instant adjacent opens. */
  let warmUntil = 0;
  /** Escape or a press closed it, until hover or focus moves to another control. */
  let dismissed: HTMLElement | undefined;
  /** Pointer coordinates where Escape dismissed a hover tooltip, so a focus scroll under a stationary pointer doesn't pop up a new one. */
  let dismissedAt: { x: number; y: number } | undefined;
  let lastPointer: { x: number; y: number } | undefined;
  const isPopover = typeof tooltip.showPopover === "function";
  if (isPopover) {
    tooltip.popover = "manual";
  }

  const clearHoverTimer = () => {
    if (hoverTimer !== undefined) {
      window.clearTimeout(hoverTimer);
      hoverTimer = undefined;
    }
    pendingHover = undefined;
  };

  const show = (open: boolean) => {
    if (!open && !tooltip.hidden) {
      warmUntil = Date.now() + WARM_WINDOW_MS;
    }
    tooltip.hidden = !open;
    if (isPopover && tooltip.isConnected) {
      tooltip.togglePopover(open);
    }
  };

  const moveBeside = (trigger: HTMLElement) => {
    const box = trigger.getBoundingClientRect();
    const { height, width } = tooltip.getBoundingClientRect();
    const viewHeight = document.documentElement.clientHeight;
    const viewWidth = document.documentElement.clientWidth;
    // After its control in inline-end direction (right in LTR, left in RTL),
    // where that's asked for and there's room, as in a list or vertical rail.
    const isRtl = getComputedStyle(trigger).direction === "rtl";
    const after = isRtl ? box.left - OFFSET_PX - width : box.right + OFFSET_PX;
    const fitsAfter = isRtl
      ? after >= EDGE_PX
      : after + width <= viewWidth - EDGE_PX;
    if (trigger.dataset.tooltipSide === "end" && fitsAfter) {
      const middle = box.top + box.height / 2 - height / 2;
      const lowest = viewHeight - height - EDGE_PX;
      tooltip.dataset.side = "end";
      tooltip.style.left = `${after}px`;
      tooltip.style.top = `${Math.max(EDGE_PX, Math.min(middle, lowest))}px`;
      return;
    }
    const below = box.bottom + OFFSET_PX;
    const above = box.top - OFFSET_PX - height;
    // Top-bar triggers prefer below so tooltips stay inside the editor frame
    // instead of covering host-page chrome above the bar.
    const preferBottom =
      trigger.dataset.tooltipSide === "bottom" ||
      Boolean(trigger.closest(".top-bar"));
    let top: number;
    if (preferBottom) {
      const fitsBelow = below + height <= viewHeight - EDGE_PX;
      top = fitsBelow || above < EDGE_PX ? below : above;
      tooltip.dataset.side = top === below ? "bottom" : "top";
    } else {
      top = above >= EDGE_PX ? above : below;
      tooltip.dataset.side = top === above ? "top" : "bottom";
    }
    const left = Math.min(
      Math.max(EDGE_PX, box.left + box.width / 2 - width / 2),
      viewWidth - width - EDGE_PX
    );
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  };

  /**
   * The control with focus from the keyboard, read when it's needed: one of
   * the editor's own, or one the Shell put in its slots, whose focus the
   * editor's root doesn't report.
   */
  const focused = () => {
    const around = root.host.getRootNode();
    const outside =
      around instanceof Document || around instanceof ShadowRoot
        ? around.activeElement
        : null;
    const element =
      root.activeElement ??
      (outside && root.host.contains(outside) ? outside : null);
    const trigger = triggerOf(element);
    return trigger === element && trigger?.matches(":focus-visible")
      ? trigger
      : undefined;
  };

  const activeTrigger = () => {
    if (tapped && !tapped.isConnected) {
      tapped = undefined;
    }
    if (hovered && !hovered.isConnected) {
      hovered = undefined;
    }
    return tapped ?? hovered ?? focused();
  };

  const update = (instant = false) => {
    const trigger = activeTrigger();
    // Don't stamp a focus tooltip over an open Check fix note on the same target.
    if (
      !trigger?.isConnected ||
      trigger === dismissed ||
      (trigger !== hovered &&
        trigger !== tapped &&
        root.querySelector(".fix-note:not([hidden])"))
    ) {
      show(false);
      return;
    }
    // Clear prior coordinates before measuring so a previous edge placement
    // doesn't narrow wrapping for the next tooltip.
    tooltip.style.removeProperty("left");
    tooltip.style.removeProperty("top");
    if (instant) {
      tooltip.dataset.instant = "";
    } else {
      delete tooltip.dataset.instant;
    }
    tooltip.textContent = trigger.dataset.tooltip ?? "";
    show(true);
    moveBeside(trigger);
  };

  /** Heard on the root, which types each event as only an `Event`. */
  const onPointerOver = (event: Event) => {
    if (!(event instanceof PointerEvent) || event.pointerType === "touch") {
      return;
    }
    const pointer = { x: event.clientX, y: event.clientY };
    lastPointer = pointer;
    if (
      dismissedAt &&
      dismissedAt.x === pointer.x &&
      dismissedAt.y === pointer.y
    ) {
      return;
    }
    dismissedAt = undefined;
    const trigger = triggerOf(event.target);
    // Pressed, as in a drag, nothing opens, and one that's only for keyboard
    // focus doesn't open on hover.
    if (
      trigger &&
      trigger !== hovered &&
      trigger !== pendingHover &&
      event.buttons === 0 &&
      trigger.dataset.tooltipOn !== "focus"
    ) {
      const wasOpen = !tooltip.hidden;
      const isWarm = wasOpen || Date.now() < warmUntil;
      clearHoverTimer();
      dismissed = undefined;
      if (isWarm) {
        if (tapped && tapped !== trigger) {
          tapped = undefined;
        }
        hovered = trigger;
        update(true);
      } else {
        pendingHover = trigger;
        hoverTimer = window.setTimeout(() => {
          const target = pendingHover;
          clearHoverTimer();
          if (target?.isConnected) {
            if (tapped && tapped !== target) {
              tapped = undefined;
            }
            hovered = target;
            update(false);
          }
        }, HOVER_DELAY_MS);
      }
    }
  };

  /** Over the control, or over the tooltip and the gap that leads to it. */
  const onPointerMove = ({ clientX, clientY }: PointerEvent) => {
    const pointer = { x: clientX, y: clientY };
    lastPointer = pointer;
    if (
      dismissedAt &&
      (dismissedAt.x !== pointer.x || dismissedAt.y !== pointer.y)
    ) {
      dismissedAt = undefined;
    }
    if (pendingHover && !contains(pendingHover, pointer)) {
      clearHoverTimer();
    }
    if (!hovered) {
      return;
    }
    const overTooltip =
      !tooltip.hidden && contains(tooltip, pointer, OFFSET_PX);
    if (!(contains(hovered, pointer) || overTooltip)) {
      hovered = undefined;
      update();
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    const trigger = triggerOf(event.composedPath()[0] ?? event.target);
    if (trigger?.dataset.tooltipTap !== undefined) {
      return;
    }
    clearHoverTimer();
    const hadTapped = tapped !== undefined;
    tapped = undefined;
    if (!tooltip.hidden || hadTapped) {
      dismissed = activeTrigger();
      update();
    }
  };

  const onClick = (event: Event) => {
    const trigger = triggerOf(event.target);
    if (trigger?.dataset.tooltipTap === undefined) {
      return;
    }
    clearHoverTimer();
    if (!tooltip.hidden && tapped === trigger) {
      tapped = undefined;
      hovered = undefined;
      dismissed = trigger;
    } else {
      dismissed = undefined;
      hovered = undefined;
      tapped = trigger;
    }
    update(true);
  };

  /** Focus from the keyboard on a control clears hover and opens its tooltip. */
  const onFocusIn = () => {
    const nextFocused = focused();
    if (tapped && nextFocused !== tapped) {
      tapped = undefined;
    }
    if (nextFocused) {
      clearHoverTimer();
      hovered = undefined;
      dismissed = undefined;
    }
    update(true);
  };

  /**
   * Heard on the window, as a hovered control's tooltip shows with focus
   * anywhere on the page.
   */
  const onKeydown = (event: KeyboardEvent) => {
    if (tooltip.hidden) {
      return;
    }
    const shown = activeTrigger();
    if (!shown) {
      show(false);
      return;
    }
    const binding = keyHeardFirst(
      shown === focused() || shown === tapped
        ? "focusedTooltip"
        : "hoveredTooltip",
      event
    );
    if (binding) {
      dismissed = shown;
      if (shown === tapped) {
        tapped = undefined;
      }
      if (shown === hovered && lastPointer) {
        dismissedAt = { ...lastPointer };
      }
      claim(event, binding);
      update();
    }
  };

  const onScroll = () => {
    if (!tooltip.hidden) {
      update();
    }
  };

  const listeners = new AbortController();
  const { signal } = listeners;
  const onFocusOut = (event: Event) => {
    if (tapped && triggerOf(event.target) === tapped) {
      tapped = undefined;
    }
    update();
  };
  root.addEventListener("pointerover", onPointerOver, { signal });
  root.addEventListener("click", onClick, { signal });
  root.addEventListener("focusin", onFocusIn, { signal });
  root.addEventListener("focusout", onFocusOut, { signal });
  window.addEventListener("keydown", onKeydown, { capture: true, signal });
  window.addEventListener("pointermove", onPointerMove, {
    passive: true,
    signal,
  });
  window.addEventListener("pointerdown", onPointerDown, {
    capture: true,
    signal,
  });
  for (const target of scrollTargetsOf(root)) {
    target.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
      signal,
    });
  }

  return {
    destroy: () => {
      clearHoverTimer();
      listeners.abort();
    },
    sync: () => update(!tooltip.hidden),
  };
};
