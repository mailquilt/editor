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
  selection: Pick<EditorSelection, "select">;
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

export type PhoneSheet = ReturnType<typeof createPhoneSheet>;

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
        back: () => {
          open = "menu";
          requestUpdate();
          focus.focusWhenRendered({ action: "rows", on: "topMenu" });
        },
        close,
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
          selection.select({ rowId });
          focus.revealRow(rowId);
          focus.focusWhenRendered(
            { action: "chip", on: "bar" },
            { focusVisible: fromKeyboard }
          );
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

    render: (
      email: BlocksDocument | undefined,
      topBar: TopBarState,
      events: TopBarEvents
    ) => {
      if (open === "menu" || (open && !email)) {
        return renderTopMenu(
          { ...topBar, rowCount: email?.rows.length ?? 0 },
          {
            ...events,
            close,
            openRows: () => {
              open = "rows";
              requestUpdate();
            },
          }
        );
      }
      return open === "rows" && email ? renderRows(email) : nothing;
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
