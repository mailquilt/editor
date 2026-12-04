import type { EmailSettings } from "@mailquilt/core";

import {
  ROWS_LIST_COLLAPSED_WIDTH_PX,
  ROWS_LIST_WIDTH_PX,
} from "./rows-list.js";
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

/** Beside the email on the Canvas, each side. */
export const CANVAS_GUTTER_PX = 40;

/** More's width. */
export const PANEL_WIDTH_PX = 320;

/**
 * The Add panel's width: four tiles across, and narrower than More, so it
 * docks beside the usual email from 968px wide, on a small laptop too.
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

  /** Whether the Style panel docks beside the email at `width`. */
  const docksStyle = (width: number) => {
    if (width < PHONE_LAYOUT_WIDTH) {
      return false;
    }
    const widths = canvasWidths();
    return widths !== undefined && width >= widths.withGutters + PANEL_WIDTH_PX;
  };

  /**
   * Whether the Add panel, while it's open, docks beside the email at
   * `width`: where the email, its gutters and the panel fit side by side.
   * Below that, it floats over the Canvas's edge.
   */
  const docksAdd = (width: number) => {
    if (width < PHONE_LAYOUT_WIDTH) {
      return false;
    }
    const widths = canvasWidths();
    return (
      addOpen() &&
      widths !== undefined &&
      width >= widths.withGutters + ADD_WIDTH_PX
    );
  };

  /**
   * Whether the Rows list is expanded at `width`, and whether, expanded, it's
   * over the Canvas's start rather than beside the email. Until the person
   * expands or collapses it, it's expanded where it fits beside the email
   * with More docked too, and collapsed below that.
   */
  const rowsListShape = (width: number) => {
    const widths = canvasWidths();
    const room = (list: number) =>
      widths !== undefined && width >= widths.withGutters + list;
    const expanded =
      rowsListExpanded() ?? room(ROWS_LIST_WIDTH_PX + PANEL_WIDTH_PX);
    return { expanded, floating: expanded && !room(ROWS_LIST_WIDTH_PX) };
  };

  /** How wide the Add panel or the Rows list is beside the email at `width`. */
  const startWidth = (width: number) => {
    if (docksAdd(width)) {
      return ADD_WIDTH_PX;
    }
    const { expanded, floating } = rowsListShape(width);
    return expanded && !floating
      ? ROWS_LIST_WIDTH_PX
      : ROWS_LIST_COLLAPSED_WIDTH_PX;
  };

  /**
   * Whether More docks beside the email at `width`: where the email, its
   * gutters, More and the Rows list or a docked Add panel fit side by side.
   * Below that, it floats.
   */
  const docksMore = (width: number) => {
    if (width < PHONE_LAYOUT_WIDTH) {
      return false;
    }
    const widths = canvasWidths();
    return (
      widths !== undefined &&
      width >= widths.withGutters + PANEL_WIDTH_PX + startWidth(width)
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
