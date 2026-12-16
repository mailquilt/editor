import type { EmailSettings } from "@mailquilt/core";

import { ROWS_LIST_WIDTH_PX } from "./rows-list.js";
import { PHONE_WIDTH } from "./top-bar.js";
import type { Device } from "./top-bar.js";

/**
 * Where the Canvas's panels go at the element's width: whether the Add panel,
 * More and the Style panel dock beside the email or float over it, and how the
 * Rows list is shown. The element observes its width, and draws what this
 * says.
 */

/** Narrower than this, the editor is laid out for a phone. */
export const PHONE_LAYOUT_WIDTH = 640;

/** Beside the email on the Canvas, each side (room for outer-margin handles). */
export const CANVAS_GUTTER_PX = 36;

/** Unified Right Inspector, Style & Check panel dock width (300px card + 12px gap). */
export const PANEL_WIDTH_PX = 312;

/** Left icon-only floating rail width including its 12px outer margin. */
export const LEFT_RAIL_DOCK_PX = 56;

/**
 * The Add panel's width: four tiles across, and narrower than the Inspector.
 */
export const ADD_WIDTH_PX = 288;

interface CanvasLayoutHost {
  /**
   * The email's settings as last rendered, as a copy of the whole email for
   * its width alone costs more than a resize or a keystroke should.
   */
  settings: () => EmailSettings | undefined;
  device: () => Device;
  /** Whether the Add panel is open. */
  addOpen: () => boolean;
  /** Whether the person expanded the Rows list, or collapsed it, once they have. */
  rowsListExpanded: () => boolean | undefined;
}

export const createCanvasLayout = ({
  addOpen,
  device,
  rowsListExpanded,
  settings: settingsOf,
}: CanvasLayoutHost) => {
  /** The email's width on the Canvas, and with its gutters. */
  const canvasWidths = () => {
    const settings = settingsOf();
    if (!settings) {
      return;
    }
    const email =
      device() === "phone"
        ? Math.min(settings.width, PHONE_WIDTH)
        : settings.width;
    return { email, withGutters: email + 2 * CANVAS_GUTTER_PX };
  };

  /**
   * Whether the Style panel docks beside the email at `width`: uses the same
   * threshold as the Right Inspector so switching Edit ↔ Style never shifts
   * the email or toggles between floating and docked at the same width.
   */
  const docksStyle = (width: number) => {
    if (width < PHONE_LAYOUT_WIDTH) {
      return false;
    }
    const widths = canvasWidths();
    return (
      widths !== undefined &&
      width >= widths.withGutters + PANEL_WIDTH_PX + LEFT_RAIL_DOCK_PX
    );
  };

  /**
   * Whether the Add panel, while it's open, docks beside the email at
   * `width`: only where the left rail, Add panel, email with gutters, and the
   * docked Right Inspector all fit side by side without squeezing the email.
   * Below that, Add floats cleanly over the Canvas's left edge.
   */
  const docksAdd = (width: number) => {
    if (width < PHONE_LAYOUT_WIDTH) {
      return false;
    }
    const widths = canvasWidths();
    return (
      addOpen() &&
      widths !== undefined &&
      width >=
        widths.withGutters + LEFT_RAIL_DOCK_PX + ADD_WIDTH_PX + PANEL_WIDTH_PX
    );
  };

  /**
   * Studio v2: the Rows drawer starts closed behind the floating left rail's
   * Rows icon until the user opens it, and floats neatly beside the left rail
   * when space is tight or docks beside it on wide viewports.
   */
  const rowsListShape = (width: number) => {
    const widths = canvasWidths();
    const room = (list: number) =>
      widths !== undefined &&
      width >= widths.withGutters + LEFT_RAIL_DOCK_PX + list;
    const expanded = rowsListExpanded() ?? false;
    return {
      expanded,
      floating: expanded && !room(ROWS_LIST_WIDTH_PX + PANEL_WIDTH_PX),
    };
  };

  /**
   * Whether the Unified Right Inspector docks beside the email at `width`:
   * where the email, its gutters, the left rail, and the Inspector fit side
   * by side. Below that, it floats over the right edge.
   */
  const docksMore = (width: number) => {
    if (width < PHONE_LAYOUT_WIDTH) {
      return false;
    }
    const widths = canvasWidths();
    return (
      widths !== undefined &&
      width >= widths.withGutters + PANEL_WIDTH_PX + LEFT_RAIL_DOCK_PX
    );
  };

  return {
    canvasWidths,
    docksAdd,
    docksMore,
    docksStyle,

    /** Whether any panel docks, floats or shows differently at `to` than at `from`. */
    fitChanged: (from: number, to: number) => {
      const fromList = rowsListShape(from);
      const toList = rowsListShape(to);
      return (
        docksMore(to) !== docksMore(from) ||
        toList.expanded !== fromList.expanded ||
        toList.floating !== fromList.floating ||
        docksAdd(to) !== docksAdd(from) ||
        docksStyle(to) !== docksStyle(from)
      );
    },

    /**
     * The Rows list as it's drawn at `width`. Where it would open over the
     * Canvas, it stays collapsed while the Add panel is open over the Canvas
     * there too.
     */
    shownRowsList: (width: number) => {
      const shape = rowsListShape(width);
      return shape.floating && addOpen()
        ? { expanded: false, floating: false }
        : shape;
    },
  };
};
