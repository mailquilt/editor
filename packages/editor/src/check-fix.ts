import type { Block, BlocksDocument } from "@mailquilt/core";
import { isHiddenOn, MERGE_TAG } from "@mailquilt/core/internal";
import type { Problem } from "@mailquilt/renderer";

import { fieldShownIn } from "./bar-controls.js";
import type { BarPanels } from "./bar-panels.js";
import { blockDraftKey, emailDraftKey } from "./bar-sections.js";
import type { NotOnDevice } from "./canvas.js";
import type { FixNote } from "./check-mode.js";
import type { EditorFocus, FocusTarget } from "./focus.js";
import { locate } from "./positions.js";
import type { EditorSelection } from "./selection.js";
import type { ListPart } from "./settings-drafts.js";
import type { Text } from "./text.js";
import type { Device } from "./top-bar.js";

/*
 * What a Problem's fix button in Check does: opens Edit with what the Problem
 * is about selected and focus in the field that fixes it.
 */

interface CheckFixHost {
  /** The device the Canvas shows the email on. */
  device: () => Device;
  /** The email as it is now. */
  email: () => BlocksDocument | undefined;
  /** How the Canvas shows what isn't on the viewed device. */
  notOnDevice: () => NotOnDevice;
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
  fixNote: { close: () => void; open: (note: FixNote) => void };
  say: (words: string) => void;
  text: Text;
}

const MERGE_TAGS = new RegExp(MERGE_TAG.source, "gu");

const hasMergeTag = (value: string, name: string) =>
  Array.from(value.matchAll(MERGE_TAGS), ([tag]) =>
    tag.slice(2, -2).trim()
  ).includes(name);

/** Which item subfield in a list field holds a Problem, if any. */
const listPartForProblem = (
  block: Block,
  problem: Problem
): ListPart | undefined => {
  if (block.type === "menu" && problem.linkText !== undefined) {
    // Only links with both label and URL appear in the email.
    const index = block.props.links.findIndex(
      ({ label, url }) =>
        url !== undefined && label?.trim() === problem.linkText
    );
    return index === -1 ? undefined : { item: String(index), key: "label" };
  }
  if (problem.code === "unknown-merge-tag" && problem.mergeTag !== undefined) {
    if (block.type === "menu") {
      for (const [index, { label, url }] of block.props.links.entries()) {
        if (label === undefined || url === undefined) {
          continue;
        }
        if (hasMergeTag(label, problem.mergeTag)) {
          return { item: String(index), key: "label" };
        }
        if (hasMergeTag(url, problem.mergeTag)) {
          return { item: String(index), key: "url" };
        }
      }
      return undefined;
    }
    if (block.type === "social") {
      const entry = block.props.links.find(
        ({ url }) =>
          url !== undefined && hasMergeTag(url, problem.mergeTag ?? "")
      );
      return entry ? { item: entry.network, key: "url" } : undefined;
    }
  }
  return undefined;
};

const contentFixTarget = (
  position: NonNullable<ReturnType<typeof locate>>,
  activeDevice: Device,
  mode: NotOnDevice
): { showNote: boolean; target: FocusTarget } => {
  const rowDrawn = mode === "fade" || !isHiddenOn(position.row, activeDevice);
  const blockShown = !isHiddenOn(position.block, activeDevice);
  if (rowDrawn && (mode === "fade" || blockShown)) {
    return {
      showNote: true,
      target: { blockId: position.block.id, on: "text" },
    };
  }
  if (rowDrawn && mode === "fold") {
    return {
      showNote: false,
      target: { blockId: position.block.id, on: "block" },
    };
  }
  return { showNote: false, target: { action: "chip", on: "bar" } };
};

export const createCheckFix = ({
  barPanels,
  device,
  email: current,
  fixNote,
  focus,
  notOnDevice,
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
    let showNote = false;
    let handled = false;
    if (position && field === "content") {
      barPanels.closePopover(false);
      if (phone()) {
        barPanels.closeMore(false);
      }
      selection.select({ blockId: position.block.id });
      ({ showNote, target } = contentFixTarget(
        position,
        device(),
        notOnDevice()
      ));
      handled = true;
    } else if (position && field) {
      selection.select({ blockId: position.block.id });
      openFieldIn(fieldShownIn(position.block, field, phone()));
      const { block } = position;
      target = {
        draftKey: blockDraftKey(
          block.id,
          field,
          listPartForProblem(block, problem)
        ),
        on: "field",
      };
      showNote = true;
      handled = true;
    } else if (field && blockId === undefined) {
      selection.select(undefined);
      openFieldIn(fieldShownIn("email", field, phone()));
      target = {
        draftKey: emailDraftKey(field),
        on: "field",
      };
      showNote = true;
      handled = true;
    } else if (problem.code === "no-unsubscribe-link") {
      barPanels.closePopover(false);
      if (phone()) {
        barPanels.closeMore(false);
      }
      const last = email.rows.at(-1);
      if (last) {
        selection.selectRow(last.id, true);
        focus.revealRow(last.id);
        showNote = true;
        handled = true;
      }
    }
    if (!handled) {
      fixNote.close();
      return;
    }
    if (position) {
      focus.revealBlock(position.block.id);
    }
    if (target) {
      focus.focusWhenRendered(target, { focusVisible: true });
    }
    if (showNote) {
      fixNote.open(note);
    } else {
      fixNote.close();
    }
    // The field's own name is heard as focus reaches it, and this after.
    say(text("check.fixSaid", { ...note }));
  };

  return { fix };
};
