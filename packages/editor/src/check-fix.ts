import type { Block, BlocksDocument } from "@mailquilt/core";
import { isHiddenOn, MERGE_TAG } from "@mailquilt/core/internal";
import type { Problem } from "@mailquilt/renderer";

import { BORDER_KEYS } from "./bar-controls.js";
import type { BarPanels } from "./bar-panels.js";
import {
  blockDraftKey,
  columnDraftKey,
  emailDraftKey,
  rowDraftKey,
} from "./bar-sections.js";
import type { NotOnDevice } from "./canvas.js";
import type { FixNote } from "./check-mode.js";
import type { EditorFocus, FocusTarget } from "./focus.js";
import type { EmailField } from "./host-app.js";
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
  /** Whether More currently overlays the canvas (phone or narrow desktop). */
  overlaysMore?: () => boolean;
  /** Opens Check's Plain text tab in Custom mode and focuses the editable textarea. */
  openPlainTextFix?: (() => void) | undefined;
  /** Opens Edit. */
  toEdit: () => void;
  /** Focuses an Email style or Direction control in the Email Inspector. */
  focusStyleSetting?: ((field: string) => void) | undefined;
  /** Specific Email Inspector fields hidden by the host (`hideEmailFields`). */
  hideEmailFields?: (() => readonly EmailField[] | undefined) | undefined;
  /** Whether Email style sections are hidden by the host (`hideEmailStyle`). */
  hideEmailStyle?: (() => boolean) | undefined;
  selection: Pick<EditorSelection, "select" | "selectColumn" | "selectRow">;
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

const mergeTagListPart = (
  block: Block,
  mergeTag: string
): ListPart | undefined => {
  if (block.type === "menu") {
    for (const [index, { label, url }] of block.props.links.entries()) {
      if (label === undefined || url === undefined) {
        continue;
      }
      if (hasMergeTag(label, mergeTag)) {
        return { item: String(index), key: "label" };
      }
      if (hasMergeTag(url, mergeTag)) {
        return { item: String(index), key: "url" };
      }
    }
    return undefined;
  }
  if (block.type === "social") {
    const entry = block.props.links.find(
      ({ url }) => url !== undefined && hasMergeTag(url, mergeTag)
    );
    return entry ? { item: entry.network, key: "url" } : undefined;
  }
  return undefined;
};

const urlMatchListPart = (
  block: Block,
  needle: string
): ListPart | undefined => {
  if (block.type === "menu") {
    const index = block.props.links.findIndex(
      ({ url }) => url !== undefined && url.toLowerCase().includes(needle)
    );
    return index === -1 ? undefined : { item: String(index), key: "url" };
  }
  if (block.type === "social") {
    const entry = block.props.links.find(
      ({ url }) => url !== undefined && url.toLowerCase().includes(needle)
    );
    return entry ? { item: entry.network, key: "url" } : undefined;
  }
  return undefined;
};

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
    return mergeTagListPart(block, problem.mergeTag);
  }
  if (
    (problem.code === "broken-link" && problem.link?.url !== undefined) ||
    (problem.code === "brand-link-domain" &&
      problem.brand?.actual !== undefined)
  ) {
    const needle = (
      problem.link?.url ??
      problem.brand?.actual ??
      ""
    ).toLowerCase();
    return urlMatchListPart(block, needle);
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
  return { showNote: false, target: { on: "more" } };
};

const isBorderCollapsed = (block: Block, field: string) => {
  if (!(BORDER_KEYS as readonly string[]).includes(field)) {
    return false;
  }
  const props = block.props as {
    borderColor?: string;
    borderStyle?: string;
    borderWidth?: number;
  };
  return !(
    Number(props.borderWidth ?? 0) > 0 ||
    props.borderColor !== undefined ||
    props.borderStyle !== undefined
  );
};

export const createCheckFix = ({
  barPanels,
  device,
  email: current,
  fixNote,
  focus,
  focusStyleSetting,
  hideEmailFields,
  hideEmailStyle = () => false,
  notOnDevice,
  openPlainTextFix,
  overlaysMore = () => true,
  phone,
  say,
  selection,
  text,
  toEdit,
}: CheckFixHost) => {
  /**
   * Opens the floating/phone Inspector when it overlays the canvas; on wide
   * desktop where the Inspector is already permanently docked, leave `moreOpen`
   * untouched so a later viewport shrink doesn't unexpectedly pop it open.
   */
  const openFieldIn = () => {
    barPanels.closePopover(false);
    if (overlaysMore() && !barPanels.state.moreOpen) {
      barPanels.toggleMore(true);
    }
  };

  const closeChromeForCanvas = () => {
    barPanels.closePopover(false);
    if (phone()) {
      barPanels.closeMore(false);
    }
  };

  const resolveContainerFixTarget = (
    email: BlocksDocument,
    problem: Problem
  ): { handled: boolean; showNote: boolean; target?: FocusTarget } => {
    const { field } = problem;
    if (problem.columnId !== undefined) {
      selection.selectColumn(problem.columnId, true);
      openFieldIn();
      if (problem.rowId !== undefined) {
        focus.revealRow(problem.rowId);
      }
      return {
        handled: true,
        showNote: true,
        ...(field === undefined
          ? {}
          : {
              target: {
                draftKey: columnDraftKey(problem.columnId, field),
                on: "field" as const,
              },
            }),
      };
    }
    if (problem.rowId !== undefined) {
      selection.selectRow(problem.rowId, true);
      openFieldIn();
      focus.revealRow(problem.rowId);
      return {
        handled: true,
        showNote: true,
        ...(field === undefined
          ? {}
          : {
              target: {
                draftKey: rowDraftKey(problem.rowId, field),
                on: "field" as const,
              },
            }),
      };
    }
    if (field) {
      if (hideEmailFields?.()?.includes(field as EmailField)) {
        return { handled: false, showNote: false };
      }
      selection.select(undefined);
      openFieldIn();
      return {
        handled: true,
        showNote: true,
        target: { draftKey: emailDraftKey(field), on: "field" },
      };
    }
    if (problem.code === "no-unsubscribe-link") {
      closeChromeForCanvas();
      const last = email.rows.at(-1);
      if (last) {
        selection.selectRow(last.id, true);
        focus.revealRow(last.id);
        return { handled: true, showNote: true };
      }
    }
    return { handled: false, showNote: false };
  };

  const resolveFixTarget = (
    email: BlocksDocument,
    problem: Problem,
    position: ReturnType<typeof locate>
  ): { handled: boolean; showNote: boolean; target?: FocusTarget } => {
    const { blockId, field } = problem;
    if (position && field === "content") {
      closeChromeForCanvas();
      selection.select({ blockId: position.block.id });
      const resolved = contentFixTarget(position, device(), notOnDevice());
      if (resolved.target.on === "more" && !phone()) {
        openFieldIn();
      }
      return { ...resolved, handled: true };
    }
    if (position && field === "html" && position.block.type === "html") {
      closeChromeForCanvas();
      selection.select({ blockId: position.block.id });
      return {
        handled: true,
        showNote: true,
        target: { blockId: position.block.id, on: "block" },
      };
    }
    if (position && field) {
      selection.select({ blockId: position.block.id });
      openFieldIn();
      const { block } = position;
      const target: FocusTarget = isBorderCollapsed(block, field)
        ? { action: "add-border", on: "more" }
        : {
            draftKey: blockDraftKey(
              block.id,
              field,
              listPartForProblem(block, problem)
            ),
            on: "field",
          };
      return { handled: true, showNote: true, target };
    }
    if (blockId === undefined) {
      return resolveContainerFixTarget(email, problem);
    }
    return { handled: false, showNote: false };
  };

  const STYLE_FIELDS = new Set([
    "backgroundColor",
    "buttonBackgroundColor",
    "buttonBorderRadius",
    "direction",
    "emailBackgroundColor",
    "fontFamily",
    "heading1FontSize",
    "heading2FontSize",
    "heading3FontSize",
    "headingFontFamily",
    "linkColor",
    "textColor",
    "textFontSize",
  ]);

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
    const { blockId, field } = problem;
    if (field === "plainText" && blockId === undefined && openPlainTextFix) {
      openPlainTextFix();
      say(text("check.fixSaid", { ...note }));
      return;
    }
    if (
      blockId === undefined &&
      problem.rowId === undefined &&
      problem.columnId === undefined &&
      field !== undefined &&
      STYLE_FIELDS.has(field) &&
      focusStyleSetting
    ) {
      toEdit();
      selection.select(undefined);
      const isHidden =
        field === "direction"
          ? Boolean(hideEmailFields?.()?.includes("direction"))
          : hideEmailStyle();
      if (isHidden) {
        fixNote.close();
      } else {
        openFieldIn();
        focusStyleSetting(field);
        fixNote.open(note);
        say(text("check.fixSaid", { ...note }));
      }
      return;
    }
    toEdit();
    const position = blockId === undefined ? undefined : locate(email, blockId);
    const { handled, showNote, target } = resolveFixTarget(
      email,
      problem,
      position
    );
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
