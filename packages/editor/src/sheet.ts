import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { place } from "./editor-places.js";
import type { Place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";

/**
 * On a phone, a panel that opens over the email is a sheet from the bottom of
 * the screen, as frames `p02`, `p07`, `p09` and `p12` to `p17` of
 * `docs/design/0.4.0` draw it: a modal `<dialog>`, so the browser keeps focus
 * in it and makes the rest of the page inert, with the email dimmed behind.
 * The editor's own state says whether it's open, and its close methods return
 * focus, so the dialog is only ever opened here and taken away by an update.
 */

export const sheetStyles = css`
  /* After .ui, which takes every property back to its initial value. */
  dialog.sheet {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius-large) var(--mq-radius-large) 0 0;
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    inset: auto 0 var(--_mq-keyboard-inset, 0px);
    margin: 0;
    max-height: calc(var(--_mq-panel-height) - var(--_mq-keyboard-inset, 0px));
    max-width: none;
    overflow: hidden;
    padding: var(--mq-space-2) 0 env(safe-area-inset-bottom);
    position: fixed;
    transform: translateY(0);
    transition:
      opacity var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      transform var(--_mq-dur-sheet-in) var(--_mq-ease-drawer),
      overlay var(--_mq-dur-sheet-out) var(--_mq-ease-drawer) allow-discrete,
      display var(--_mq-dur-sheet-out) var(--_mq-ease-drawer) allow-discrete;
    width: 100%;
  }

  /*
   * It takes focus itself as it opens, so a touch leaves no ring on its first
   * control, and a screen reader starts at its name. From the keyboard, focus
   * goes on to what it's opened for.
   */
  dialog.sheet:focus {
    outline: none;
  }

  /* Opened in the update that draws it, and gone in the one that closes it. */
  dialog.sheet:not([open]) {
    display: none;
    opacity: 0;
    transform: translateY(var(--_mq-sheet-offset));
  }

  dialog.sheet::backdrop {
    background: var(--mq-color-scrim);
    opacity: 1;
    transition:
      opacity var(--_mq-dur-sheet-in) var(--_mq-ease-out),
      overlay var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete,
      display var(--_mq-dur-sheet-out) var(--_mq-ease-out) allow-discrete;
  }

  dialog.sheet:not([open])::backdrop {
    opacity: 0;
  }

  @starting-style {
    dialog.sheet[open] {
      opacity: 0;
      transform: translateY(var(--_mq-sheet-offset));
    }

    dialog.sheet[open]::backdrop {
      opacity: 0;
    }
  }

  /*
   * Dragged down, it closes the sheet, as on a phone's own sheets. It's
   * drawn small, in a strip as wide as the sheet that a finger finds.
   */
  .sheet-grab {
    cursor: grab;
    display: flex;
    flex: none;
    justify-content: center;
    margin-block: calc(-1 * var(--mq-space-2)) 0;
    padding: 10px 0;
    touch-action: none;
    width: 100%;
  }

  .sheet-grab::before {
    background: var(--mq-color-border-strong);
    border-radius: 3px;
    content: "";
    height: 5px;
    width: 36px;
  }

  /*
   * Its name at the start, or between a back arrow and Done in a sheet opened
   * from another, as the frames draw them.
   */
  .sheet-head {
    align-items: center;
    display: grid;
    flex: none;
    gap: var(--mq-space-2);
    grid-template-columns: minmax(0, 1fr) auto;
    padding: 0 var(--mq-space-4) var(--mq-space-3);
  }

  .sheet-head:has(> .sheet-back) {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    padding-inline-start: var(--mq-space-2);
    text-align: center;
  }

  .sheet-head:has(> .sheet-back) .sheet-back {
    justify-self: start;
  }

  .sheet-head:has(> .sheet-back) .sheet-done {
    justify-self: end;
  }

  .sheet-title {
    font-size: var(--_mq-font-size-sheet-title);
    font-weight: 600;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .sheet-subtitle {
    color: var(--mq-color-text-muted);
    margin: 0;
  }

  .sheet-head .sheet-back {
    height: 44px;
    width: 44px;
  }

  .sheet-head .sheet-done {
    border-color: var(--mq-color-border);
    box-shadow: none;
    height: 36px;
  }

  .sheet-head .sheet-done:not(.primary) {
    background: transparent;
    border-color: transparent;
    color: var(--mq-color-text);
    font-weight: 600;
    margin-inline-end: -10px;
    padding: 0 10px;
  }

  @media (hover: hover) and (pointer: fine) {
    .sheet-head .sheet-done:not(.primary):hover {
      background: var(--mq-color-surface-hover);
      border-color: transparent;
    }
  }

  .sheet-head .sheet-done:not(.primary):active {
    background: var(--mq-color-surface-hover);
    border-color: transparent;
  }

  /* What's in it scrolls under its head. */
  .sheet-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 0 var(--mq-space-4) var(--mq-space-4);
  }
`;

interface SheetHead {
  title: unknown;
  /** Under the title, such as where a Block is. */
  subtitle?: string;
  /**
   * In a sheet opened from another, back to that one. Done closes it too, as
   * the frames give both.
   */
  back?: () => void;
  /** Done, or the sheet's own action in its place, such as Apply. */
  done: (event: MouseEvent) => void;
  /** Done's words, where it does something else, such as "Apply". */
  doneLabel?: string;
  /** The ID of the title, which names the sheet. */
  titleId: string;
}

/** A sheet's name, and its back arrow and Done. */
export const renderSheetHead = (
  { back, done, doneLabel, subtitle, title, titleId }: SheetHead,
  text: Text
) => html`
  <div class="sheet-head">
    ${
      back
        ? html`<button
            aria-label=${text("sheet.back")}
            class="icon-button sheet-back"
            data-action="sheet-back"
            type="button"
            @click=${back}
          >
            ${ICONS.chevronLeft}
          </button>`
        : nothing
    }
    <div>
      <h2 class="sheet-title" id=${titleId}>${title}</h2>
      ${subtitle ? html`<p class="sheet-subtitle">${subtitle}</p>` : nothing}
    </div>
    <button
      class=${doneLabel ? "text-button primary sheet-done" : "text-button sheet-done"}
      data-action="sheet-done"
      type="button"
      @click=${done}
    >
      ${doneLabel ?? text("sheet.done")}
    </button>
  </div>
`;

/** How far a sheet is dragged down by its grab before it closes. */
const CLOSE_DRAG_PX = 80;
/** Minimum downward drag distance (px) before velocity flick dismissal applies. */
const MIN_FLICK_PX = 20;
/** Downward velocity (px/ms) that dismisses a sheet even before CLOSE_DRAG_PX. */
const FLICK_VELOCITY_PX_PER_MS = 0.11;
/** Window (ms) over which release velocity is sampled so a pause-then-flick dismisses cleanly. */
const VELOCITY_WINDOW_MS = 80;
/** Tracks active snap-back WAAPI animations so re-grabbing a sheet mid-return is interruptible. */
const activeSnapAnimations = new WeakMap<HTMLElement, Animation>();

const currentTranslateY = (sheet: HTMLElement): number => {
  const value = getComputedStyle(sheet).translate;
  if (!value || value === "none") {
    return 0;
  }
  const [, rawY = "0"] = value.trim().split(/\s+/u);
  const y = Number(rawY.replace(/px$/u, ""));
  return Number.isFinite(y) ? Math.max(0, y) : 0;
};

/**
 * Moves the sheet with a drag down from its grab, and closes it past
 * `CLOSE_DRAG_PX` or on a fast downward flick, or eases it smoothly back.
 * Done and Escape close it too.
 */
const dragToClose = (event: PointerEvent, onClose: () => void) => {
  if (!event.isPrimary || event.button !== 0) {
    return;
  }
  const grab = event.currentTarget as HTMLElement;
  const sheet = grab.closest("dialog");
  if (!sheet) {
    return;
  }
  // Interrupt an in-flight snap-back seamlessly from its current visual offset.
  const runningSnap = activeSnapAnimations.get(sheet);
  let initialOffset = 0;
  if (runningSnap) {
    initialOffset = currentTranslateY(sheet);
    runningSnap.cancel();
    activeSnapAnimations.delete(sheet);
    if (initialOffset > 0) {
      sheet.style.translate = `0 ${Math.round(initialOffset)}px`;
    }
  }
  const activePointerId = event.pointerId;
  const from = event.clientY;
  const samples: { t: number; y: number }[] = [
    { t: performance.now(), y: initialOffset },
  ];
  const trimSamples = (now: number) => {
    while (samples.length > 2) {
      const [head] = samples;
      if (!head || now - head.t <= VELOCITY_WINDOW_MS) {
        break;
      }
      samples.shift();
    }
  };
  let down = initialOffset;
  grab.setPointerCapture(activePointerId);
  const move = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId !== activePointerId) {
      return;
    }
    const now = performance.now();
    down = Math.max(0, initialOffset + moveEvent.clientY - from);
    sheet.style.translate = `0 ${Math.round(down)}px`;
    samples.push({ t: now, y: down });
    trimSamples(now);
  };
  const finish = (cancelled: boolean, endEvent: PointerEvent) => {
    if (!cancelled && endEvent.pointerId !== activePointerId) {
      return;
    }
    grab.removeEventListener("pointermove", move);
    grab.removeEventListener("pointerup", onUp);
    grab.removeEventListener("pointercancel", onCancel);
    const now = performance.now();
    trimSamples(now);
    const [oldest] = samples;
    const latest = samples.at(-1);
    const isRecent =
      latest !== undefined && now - latest.t <= VELOCITY_WINDOW_MS;
    const recentDelta = oldest ? down - oldest.y : down;
    const recentElapsed = Math.max(1, oldest ? now - oldest.t : 1);
    const velocity = recentDelta / recentElapsed;
    const flicked =
      isRecent &&
      down >= MIN_FLICK_PX &&
      recentDelta > 0 &&
      velocity > FLICK_VELOCITY_PX_PER_MS;
    if (!cancelled && (down > CLOSE_DRAG_PX || flicked)) {
      onClose();
      queueMicrotask(() => {
        if (sheet.isConnected && sheet.open) {
          sheet.style.removeProperty("translate");
        }
      });
      return;
    }
    sheet.style.removeProperty("translate");
    const reduced = globalThis.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (down > 0 && !reduced && typeof sheet.animate === "function") {
      const anim = sheet.animate(
        [{ translate: `0 ${down}px` }, { translate: "0 0px" }],
        {
          duration: 220,
          easing: "cubic-bezier(0.32, 0.72, 0, 1)",
        }
      );
      activeSnapAnimations.set(sheet, anim);
      const clear = () => {
        if (activeSnapAnimations.get(sheet) === anim) {
          activeSnapAnimations.delete(sheet);
        }
      };
      anim.addEventListener("finish", clear, { once: true });
      anim.addEventListener("cancel", clear, { once: true });
    }
  };
  const onUp = (endEvent: PointerEvent) => finish(false, endEvent);
  const onCancel = (endEvent: PointerEvent) => finish(true, endEvent);
  grab.addEventListener("pointermove", move);
  grab.addEventListener("pointerup", onUp);
  grab.addEventListener("pointercancel", onCancel);
};

/** Whether a press is on the dialog's backdrop, outside the sheet. */
export const isOutside = (sheet: HTMLDialogElement, event: MouseEvent) => {
  if (event.target !== sheet) {
    return false;
  }
  const { bottom, left, right, top } = sheet.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x < left || x > right || y < top || y > bottom;
};

/**
 * A key the editor answered, such as Escape closing a popover inside the
 * sheet, stops the browser closing the sheet too, as the browser doesn't
 * close a dialog on an Escape whose keydown was cancelled. `onClose` closes
 * it otherwise, by the editor's state, as a press on the dimmed email does.
 */
export const renderSheet = ({
  body,
  canClose = true,
  className = "",
  footer,
  head,
  labelledBy,
  note,
  onClose,
  onKeydown,
  sheetPlace,
  style,
  testId,
}: {
  body: unknown;
  /** When false (e.g. during an in-flight save), drag-to-close is suppressed. */
  canClose?: boolean;
  className?: string;
  /** Optional sticky bottom action bar below the scrolling body. */
  footer?: unknown;
  head?: TemplateResult;
  /** The ID of what names it, which is its title. */
  labelledBy: string;
  /** Check's Problem fix note, mounted in flow above the scrolling body. */
  note?: unknown;
  onClose: () => void;
  onKeydown?: (event: KeyboardEvent) => void;
  sheetPlace?: Place;
  /** Custom properties for what's in it. */
  style?: Record<string, string | undefined>;
  testId?: string;
}) => html`
  <dialog
    aria-labelledby=${labelledBy}
    class=${`ui sheet ${className}`}
    data-place=${sheetPlace ? place(sheetPlace) : nothing}
    data-testid=${testId ?? nothing}
    style=${styleProperties(style ?? {})}
    tabindex="-1"
    @cancel=${(event: Event) => {
      if (event.target !== event.currentTarget) {
        return;
      }
      // The editor's state takes it away, rather than the browser.
      event.preventDefault();
      onClose();
    }}
    @keydown=${onKeydown ?? nothing}
    @pointerdown=${(event: PointerEvent) => {
      const sheet = event.currentTarget as HTMLDialogElement;
      sheet.toggleAttribute("data-pressed-outside", isOutside(sheet, event));
    }}
    @click=${(event: MouseEvent) => {
      const sheet = event.currentTarget as HTMLDialogElement;
      // A press on the dimmed email, which the dialog's backdrop is, from
      // start to end, not one that began in the sheet, such as a drag
      // across a field's text.
      if (
        Object.hasOwn(sheet.dataset, "pressedOutside") &&
        isOutside(sheet, event)
      ) {
        onClose();
      }
    }}
  >
    <span
      aria-hidden="true"
      class="sheet-grab"
      data-testid="sheet-grab"
      @pointerdown=${(event: PointerEvent) => {
        if (canClose) {
          dragToClose(event, onClose);
        }
      }}
    ></span>
    ${head ?? nothing} ${note ?? nothing}
    <div class="visually-hidden" data-sheet-status role="status"></div>
    <div class="sheet-body thin-scrollbar">${body}</div>
    ${footer ?? nothing}
  </dialog>
`;

/**
 * Opens each sheet an update drew, before focus moves, so the place the
 * editor sends focus to is in an open dialog. One drawn inside another opens
 * after it, so it's in front.
 */
export const openSheets = (root: ParentNode) => {
  for (const sheet of root.querySelectorAll<HTMLDialogElement>(
    "dialog:is(.sheet, .media-dialog):not([open])"
  )) {
    // Not one in a Mode that's hidden, such as More left open in Edit while
    // Check shows, which would make the page inert with nothing to see.
    if (sheet.isConnected && !sheet.parentElement?.closest("[hidden]")) {
      sheet.style.removeProperty("translate");
      sheet.showModal();
      // Rather than its first control, as the browser would.
      sheet.focus({ preventScroll: true });
    }
  }
  // Keep every open sheet behind the topmost modal sheet inert so WebKit
  // cannot Tab out of a stacked sub-sheet into the sheet underneath it.
  const open = [
    ...root.querySelectorAll<HTMLDialogElement>(
      "dialog:is(.sheet, .media-dialog)[open]"
    ),
  ];
  const top = open.at(-1);
  for (const sheet of open) {
    sheet.inert = sheet !== top;
  }
};

/**
 * Delivers a pending announcement into the topmost open modal dialog's
 * pre-mounted `role="status"` region so `showModal()` never makes it inert.
 */
export const syncSheetStatus = (
  root: ParentNode,
  pending: { id: number; text: string } | undefined,
  lang: string
) => {
  if (!pending) {
    return;
  }
  const sheets = [
    ...root.querySelectorAll<HTMLDialogElement>(
      "dialog:is(.sheet, .media-dialog)[open]"
    ),
  ];
  const top = sheets.at(-1);
  if (!top) {
    return;
  }
  for (const sheet of sheets) {
    const status = sheet.querySelector<HTMLElement>("[data-sheet-status]");
    if (!status) {
      continue;
    }
    if (sheet !== top || !pending.text) {
      status.replaceChildren();
      delete status.dataset.announcementId;
      continue;
    }
    status.lang = lang;
    if (status.dataset.announcementId !== String(pending.id)) {
      status.dataset.announcementId = String(pending.id);
      const span = document.createElement("span");
      span.textContent = pending.text;
      status.replaceChildren(span);
    }
  }
};
