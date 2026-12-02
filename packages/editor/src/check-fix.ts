import type { BlocksDocument } from "@mailquilt/core";
import type { Problem } from "@mailquilt/renderer";

import { fieldShownIn } from "./bar-controls.js";
import type { BarPanels } from "./bar-panels.js";
import { blockDraftKey } from "./bar-sections.js";
import type { FixNote } from "./check-mode.js";
import type { EditorFocus, FocusTarget } from "./focus.js";
import { locate } from "./positions.js";
import type { EditorSelection } from "./selection.js";
import { draftKey } from "./settings-panel.js";
import type { Text } from "./text.js";

/**
 * What a Problem's fix button in Check does: opens Edit with what the Problem
 * is about selected and focus in the field that fixes it.
 */

interface CheckFixHost {
  /** The email as it is now. */
  email: () => BlocksDocument | undefined;
  /** Laid out for a phone, where the bar shows fewer fields. */
  phone: () => boolean;
  /** Opens Edit. */
  toEdit: () => void;
  selection: Pick<EditorSelection, "select" | "selectRow">;
  barPanels: Pick<
    BarPanels,
    "closeMore" | "closePopover" | "state" | "toggleMore" | "togglePopover"
  >;
  focus: Pick<EditorFocus, "focusWhenRendered" | "revealBlock" | "revealRow">;
  fixNote: { open: (note: FixNote) => void };
  say: (words: string) => void;
  text: Text;
}

export const createCheckFix = ({
  barPanels,
  email: current,
  fixNote,
  focus,
  phone,
  say,
  selection,
  text,
  toEdit,
}: CheckFixHost) => {
  /** Opens the popover or More a field is shown in, if it's in one. */
  const openFieldIn = (shownIn: ReturnType<typeof fieldShownIn>) => {
    const { state } = barPanels;
    if (shownIn.in === "popover") {
      if (phone()) {
        barPanels.closeMore(false);
      }
      if (state.popover !== shownIn.id) {
        barPanels.togglePopover(shownIn.id);
      }
    } else if (shownIn.in === "more") {
      barPanels.closePopover(false);
      if (!state.moreOpen) {
        barPanels.toggleMore(true);
      }
    } else {
      barPanels.closePopover(false);
      if (phone()) {
        barPanels.closeMore(false);
      }
    }
  };

  /**
   * Opens Edit with what a Problem is about selected and focus in the field
   * that fixes it, opening the popover or More it's in, with the Problem
   * under it. An unsubscribe link has no field, so it selects the last Row,
   * where an email's footer is.
   */
  const fix = (problem: Problem, note: FixNote) => {
    const email = current();
    if (!email) {
      return;
    }
    toEdit();
    const { blockId, field } = problem;
    const position = blockId === undefined ? undefined : locate(email, blockId);
    let target: FocusTarget | undefined;
    if (position && field === "content") {
      barPanels.closePopover(false);
      if (phone()) {
        barPanels.closeMore(false);
      }
      selection.select({ blockId: position.block.id });
      target = { blockId: position.block.id, on: "text" };
    } else if (position && field) {
      selection.select({ blockId: position.block.id });
      openFieldIn(fieldShownIn(position.block, field, phone()));
      // A Menu's link that says too little is the one with those words, of
      // those the email shows, as only they're checked.
      const { block } = position;
      const item =
        block.type === "menu" && problem.linkText !== undefined
          ? block.props.links.findIndex(
              ({ label, url }) =>
                url !== undefined && label?.trim() === problem.linkText
            )
          : -1;
      target = {
        draftKey: blockDraftKey(
          block.id,
          field,
          item === -1 ? undefined : { item: String(item), key: "label" }
        ),
        on: "field",
      };
    } else if (field && blockId === undefined) {
      selection.select(undefined);
      openFieldIn(fieldShownIn("email", field, phone()));
      target = {
        draftKey: draftKey({ id: "email", targetId: "" }, { key: field }),
        on: "field",
      };
    } else if (problem.code === "no-unsubscribe-link") {
      barPanels.closePopover(false);
      if (phone()) {
        barPanels.closeMore(false);
      }
      const last = email.rows.at(-1);
      if (last) {
        selection.selectRow(last.id, true);
        focus.revealRow(last.id);
      }
    }
    if (position) {
      focus.revealBlock(position.block.id);
    }
    if (target) {
      focus.focusWhenRendered(target, { focusVisible: true });
    }
    fixNote.open(note);
    // The field's own name is heard as focus reaches it, and this after.
    say(text("check.fixSaid", { ...note }));
  };

  return { fix };
};
