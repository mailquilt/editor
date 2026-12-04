import { closestPlace } from "./editor-places.js";
import type { Place } from "./editor-places.js";
import type { EditorFocus } from "./focus.js";

/** The start of the `data-action` of a popover's button in More. */
export const IN_MORE = "more-";

/** The popover, menu or panel the Selection bar has open. */
export interface BarPanelsState {
  /** The bar's popover that's open, by its button's `data-action`. */
  popover: string | undefined;
  /** Whether the chip's menu is open. */
  menuOpen: boolean;
  /** Whether More is open. It stays open as the selection changes. */
  moreOpen: boolean;
  /**
   * Rows, Columns, and Blocks whose padding shows each side because "Same on
   * every side" was turned off, even when every side holds the same value.
   */
  paddingBySide: ReadonlySet<string>;
}

interface BarPanelsHost {
  focus: Pick<EditorFocus, "focusWhenRendered">;
  requestUpdate: () => void;
}

export type BarPanels = ReturnType<typeof createBarPanels>;

/** Whether `element` is in what's open from the bar, or its button. */
const isInOpen = (element: Element, opened: Place, button: string) =>
  closestPlace(element, opened) !== null ||
  element.closest(`[data-action="${CSS.escape(button)}"]`) !== null;

/**
 * What the Selection bar has open. A popover and the chip's menu close when
 * the selection changes, a press lands outside them, or focus leaves them, and
 * Escape closes them back to their button. More stays open until it's closed.
 */
export const createBarPanels = ({ focus, requestUpdate }: BarPanelsHost) => {
  const paddingBySide = new Set<string>();
  const state: BarPanelsState = {
    menuOpen: false,
    moreOpen: false,
    paddingBySide,
    popover: undefined,
  };

  const closePopover = (returnFocus: boolean) => {
    const { popover } = state;
    if (popover === undefined) {
      return;
    }
    state.popover = undefined;
    requestUpdate();
    if (returnFocus) {
      focus.focusWhenRendered({
        action: popover,
        on: popover.startsWith(IN_MORE) ? "more" : "bar",
      });
    }
  };

  const closeMenu = (returnFocus: boolean) => {
    if (!state.menuOpen) {
      return;
    }
    state.menuOpen = false;
    requestUpdate();
    if (returnFocus) {
      focus.focusWhenRendered({ action: "chip", on: "bar" });
    }
  };

  return {
    /** Clears an open popover if its button is no longer openable. */
    beforeUpdate(openable: ReadonlySet<string>) {
      if (state.popover !== undefined && !openable.has(state.popover)) {
        state.popover = undefined;
      }
    },

    closeMenu,

    closeMore: (returnFocus: boolean) => {
      if (!state.moreOpen) {
        return;
      }
      state.moreOpen = false;
      if (state.popover?.startsWith(IN_MORE)) {
        state.popover = undefined;
      }
      requestUpdate();
      if (returnFocus) {
        focus.focusWhenRendered({ action: "more", on: "bar" });
      }
    },

    closePopover,

    /** Focus that leaves a popover or the menu, and its button, closes it. */
    onFocusout({ relatedTarget }: FocusEvent) {
      if (!(relatedTarget instanceof Element)) {
        return;
      }
      const { popover } = state;
      if (
        popover !== undefined &&
        !isInOpen(relatedTarget, "barPopover", popover)
      ) {
        closePopover(false);
      }
      if (
        state.menuOpen &&
        !isInOpen(relatedTarget, "barMenu", "chip") &&
        relatedTarget.closest("dialog.bar-menu-sheet") === null
      ) {
        closeMenu(false);
      }
    },

    /** A press outside a popover or the menu, and its button, closes it. */
    onPointerdown({ target }: PointerEvent) {
      if (!(target instanceof Element)) {
        return;
      }
      const { popover } = state;
      if (popover !== undefined && !isInOpen(target, "barPopover", popover)) {
        closePopover(false);
      }
      if (
        state.menuOpen &&
        !isInOpen(target, "barMenu", "chip") &&
        target.closest("dialog.bar-menu-sheet") === null
      ) {
        closeMenu(false);
      }
    },

    /** Removes per-side padding tracking for targets no longer in the email. */
    prunePaddingBySide: (liveIds: ReadonlySet<string>) => {
      for (const id of paddingBySide) {
        if (!liveIds.has(id)) {
          paddingBySide.delete(id);
        }
      }
    },

    /** Shows a target's padding by side, or as one value while it's the same. */
    showPaddingBySide(targetId: string, bySide: boolean) {
      if (bySide) {
        paddingBySide.add(targetId);
      } else {
        paddingBySide.delete(targetId);
      }
      requestUpdate();
    },

    /** A new selection has its own bar, with nothing of the last one's open. */
    onSelect() {
      state.popover = undefined;
      state.menuOpen = false;
    },

    state,

    /** Opens the chip's menu with focus on its first item, or closes it. */
    toggleMenu() {
      state.menuOpen = !state.menuOpen;
      state.popover = undefined;
      requestUpdate();
      if (state.menuOpen) {
        focus.focusWhenRendered({ on: "barMenu" });
      }
    },

    /** Opens More, with focus in it from the keyboard, or closes it. */
    toggleMore(fromKeyboard: boolean) {
      state.moreOpen = !state.moreOpen;
      state.popover = undefined;
      state.menuOpen = false;
      requestUpdate();
      if (state.moreOpen && fromKeyboard) {
        focus.focusWhenRendered({ on: "more" });
      }
    },

    /** Opens a popover with focus on its first field, or closes it. */
    togglePopover(id: string) {
      state.popover = state.popover === id ? undefined : id;
      state.menuOpen = false;
      requestUpdate();
      if (state.popover !== undefined) {
        focus.focusWhenRendered({ on: "barPopover" });
      }
    },
  };
};
