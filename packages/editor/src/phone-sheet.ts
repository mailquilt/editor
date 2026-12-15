import type { BlocksDocument } from "@mailquilt/core";
import { nothing } from "lit";

import type { EditorFocus } from "./focus.js";
import type { PanelApi } from "./panel-api.js";
import { renderRowsSheet } from "./rows-list.js";
import type { PictureContext } from "./rows-list.js";
import type { EditorSelection } from "./selection.js";
import { renderTopMenu } from "./top-bar.js";
import type { TopBarEvents, TopBarState } from "./top-bar.js";

/**
 * On a phone, the top bar's menu, and the Rows sheet from it: which is open,
 * how one leads to the other and back to ⋯, and what each shows.
 */

interface PhoneSheetHost {
  focus: Pick<EditorFocus, "focusWhenRendered" | "revealRow">;
  requestUpdate: () => void;
  selection: Pick<EditorSelection, "selectRow">;
  /** Opens Edit, which the Rows sheet leaves for. */
  toEdit: () => void;
  openAddPanel: (fromKeyboard: boolean) => void;
  moveRow: (rowId: string, direction: "down" | "up") => void;
  panelApi: (email: BlocksDocument) => PanelApi;
  /** The email's width on the Canvas, once it has been rendered. */
  emailWidth: () => number | undefined;
  /** What a Row's picture is drawn with, besides the Row. */
  pictures: () => Omit<PictureContext, "api">;
}

export const createPhoneSheet = ({
  emailWidth,
  focus,
  moveRow,
  openAddPanel,
  panelApi,
  pictures,
  requestUpdate,
  selection,
  toEdit,
}: PhoneSheetHost) => {
  let open: "menu" | "rows" | undefined;

  /** Closes the top bar's menu, or the Rows sheet from it, back to ⋯. */
  const close = () => {
    if (open === undefined) {
      return;
    }
    open = undefined;
    requestUpdate();
    focus.focusWhenRendered({ on: "topMenu" });
  };

  /** Returns from the Rows sheet back to the top bar's menu, on Rows. */
  const backToMenu = () => {
    open = "menu";
    requestUpdate();
    focus.focusWhenRendered({ action: "rows", on: "topMenu" });
  };

  /** From the Rows sheet to Edit, with nothing open. */
  const leaveForEdit = () => {
    open = undefined;
    toEdit();
  };

  const renderRows = (email: BlocksDocument) => {
    const { settings } = email;
    return renderRowsSheet(
      panelApi(email),
      {
        background: settings.backgroundColor,
        font: settings.fontFamily,
        width: emailWidth() ?? settings.width,
      },
      pictures(),
      {
        addRow: (fromKeyboard) => {
          leaveForEdit();
          openAddPanel(fromKeyboard);
        },
        close: backToMenu,
        move: (rowId, direction) => {
          moveRow(rowId, direction);
          focus.focusWhenRendered({
            move: direction,
            on: "rowsSheet",
            rowId,
          });
        },
        select: (rowId, fromKeyboard) => {
          leaveForEdit();
          selection.selectRow(rowId, fromKeyboard);
          focus.revealRow(rowId);
        },
      }
    );
  };

  return {
    /** Closes what's open with nothing else, as the phone layout ends. */
    forget: () => {
      open = undefined;
    },

    /** Which is open, a new dialog for each, so the one opening takes focus. */
    get open() {
      return open;
    },

    /**
     * Normalizes `open` for the current `email`: if `email` becomes undefined
     * while the Rows sheet is open, fall back to `"menu"` so `keyed()` mounts
     * the top menu cleanly and restoring `email` later doesn't flip back.
     */
    openFor: (email: BlocksDocument | undefined) => {
      if (open === "rows" && !email) {
        open = "menu";
      }
      return open;
    },

    render: (
      email: BlocksDocument | undefined,
      topBar: TopBarState,
      events: TopBarEvents
    ) => {
      if (open === "rows" && !email) {
        open = "menu";
      }
      if (open === "menu") {
        return renderTopMenu(
          { ...topBar, rowCount: email?.rows.length },
          {
            ...events,
            close,
            openRows: () => {
              if (!email) {
                return;
              }
              open = "rows";
              requestUpdate();
            },
          }
        );
      }
      return open === "rows" && email ? renderRows(email) : nothing;
    },

    /** Opens the Rows sheet directly on a phone (used by `editor.openRows()`). */
    openRows: () => {
      open = "rows";
      requestUpdate();
    },

    /** Opens the menu, or closes what's open. */
    toggle: (fromKeyboard: boolean) => {
      if (open) {
        close();
        return;
      }
      open = "menu";
      requestUpdate();
      if (fromKeyboard) {
        focus.focusWhenRendered({ action: "view-desktop", on: "topMenu" });
      }
    },
  };
};
