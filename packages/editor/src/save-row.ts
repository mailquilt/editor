import { stripSyncedRowIdentity } from "@mailquilt/core";
import type {
  BlocksDocument,
  RichTextDocument,
  RichTextHeadingDocument,
  RichTextParagraph,
  Row,
} from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import type { Announcements } from "./announcements.js";
import { closestPlace, findPlace, place } from "./editor-places.js";
import { renderRefusalAlert } from "./field-controls.js";
import type { EditorFocus, FocusTarget } from "./focus.js";
import { roomFor, shadowRootsUpFrom } from "./geometry.js";
import type { HostAppProperties } from "./host-app.js";
import { ICONS } from "./icons.js";
import { locateRow } from "./positions.js";
import type { SavedRow } from "./saved-rows.js";
import { renderSheet } from "./sheet.js";
import type { Text } from "./text.js";

/**
 * Save Row popover (desktop `>= 640px`) and bottom sheet (phone `< 640px`) for
 * saving a Row back to the Host app's Saved Rows library via `saveRow`.
 * Follows Direction A — Quiet Studio Extensions.
 */

const MAX_SUGGESTED_NAME_LENGTH = 40;
const POPOVER_GAP_PX = 6;
const POPOVER_SIDE_GAP_PX = 8;
const VIEWPORT_MARGIN_PX = 8;

export type SaveRowSource = "inspector" | "rowsList" | "rowsSheet";

export interface SaveRowState {
  readonly busy: boolean;
  readonly hostError:
    | { readonly id: number; readonly message: string }
    | undefined;
  readonly name: string;
  readonly rowId: string;
  readonly source: SaveRowSource;
  readonly validationRefusals: number;
}

export interface SaveRowPanelApi {
  readonly open: (
    rowId: string,
    source: SaveRowSource,
    fromKeyboard: boolean
  ) => void;
  readonly state: SaveRowState | undefined;
}

interface SaveRowHost {
  announcements: Pick<Announcements, "say">;
  email: () => BlocksDocument | undefined;
  focus: Pick<EditorFocus, "focusWhenRendered">;
  isPhone: () => boolean;
  saveRow: () => HostAppProperties["saveRow"];
  requestUpdate: () => void;
  text: Text;
}

const paragraphPlainText = (paragraph: RichTextParagraph): string =>
  (paragraph.content ?? [])
    .map((node) => {
      switch (node.type) {
        case "text": {
          return node.text;
        }
        case "hardBreak": {
          return " ";
        }
        case "mergeTag": {
          return `{{${node.attrs.name}}}`;
        }
        default: {
          return "";
        }
      }
    })
    .join("");

const richTextPlainText = (
  content: RichTextDocument | RichTextHeadingDocument
): string =>
  content.content
    .map((node) => {
      if (node.type === "paragraph") {
        return paragraphPlainText(node);
      }
      return node.content
        .map((item) => paragraphPlainText(item.content[0]))
        .join(" ");
    })
    .join(" ");

/**
 * Suggests a clean default Saved Row name from the Row's first Heading or Text
 * Block with non-empty plain text (whitespace collapsed, capped at 40 chars),
 * falling back to `fallback` (e.g. `Row 1`).
 */
export const suggestRowName = (row: Row, fallback: string): string => {
  for (const column of row.columns) {
    for (const block of column.blocks) {
      if (block.type !== "heading" && block.type !== "text") {
        continue;
      }
      const collapsed = richTextPlainText(block.props.content)
        .replaceAll(/\s+/gu, " ")
        .trim();
      if (collapsed.length === 0) {
        continue;
      }
      const chars = [...collapsed];
      if (chars.length <= MAX_SUGGESTED_NAME_LENGTH) {
        return collapsed;
      }
      return chars.slice(0, MAX_SUGGESTED_NAME_LENGTH).join("").trimEnd();
    }
  }
  return fallback;
};

const triggerTargetFor = (
  source: SaveRowSource,
  rowId: string
): FocusTarget => {
  switch (source) {
    case "inspector": {
      return { action: "more-save-row", on: "more" };
    }
    case "rowsList": {
      return { action: "rows-save-row", on: "rowsList", rowId };
    }
    default: {
      return { action: "rows-save-row", on: "rowsSheet", rowId };
    }
  }
};

const findTrigger = (
  root: ShadowRoot,
  source: SaveRowSource,
  rowId: string
): HTMLElement | null => {
  if (source === "inspector") {
    return (
      findPlace(root, "morePanel")?.querySelector<HTMLElement>(
        '[data-action="more-save-row"]'
      ) ?? null
    );
  }
  if (source === "rowsList") {
    return (
      findPlace(root, "rowsList")?.querySelector<HTMLElement>(
        `[data-action="rows-save-row"][data-save-row-id="${CSS.escape(rowId)}"]`
      ) ?? null
    );
  }
  return null;
};

const isTriggerElement = (
  element: Element,
  source: SaveRowSource,
  rowId: string
): boolean => {
  if (source === "inspector") {
    return element.closest('[data-action="more-save-row"]') !== null;
  }
  if (source === "rowsList") {
    const button = element.closest<HTMLElement>(
      '[data-action="rows-save-row"]'
    );
    return button?.dataset.saveRowId === rowId;
  }
  return false;
};

type PopoverSide = "above" | "below";

/**
 * Anchors the desktop Save Row popover cleanly beside or above/beneath its
 * trigger, clamping within the visible editor/viewport room and setting
 * transform-origin toward the trigger for crisp scale/fade entrance.
 * Returns the chosen vertical side so callers can lock it for the open session.
 */
const positionDesktopPopover = (
  root: ShadowRoot,
  source: SaveRowSource,
  rowId: string,
  lockedSide?: PopoverSide
): PopoverSide | undefined => {
  const popover = findPlace(root, "saveRowPopover");
  if (!popover || popover.tagName === "DIALOG") {
    return lockedSide;
  }
  const trigger = findTrigger(root, source, rowId);
  if (!trigger || trigger.getClientRects().length === 0) {
    return lockedSide;
  }
  const rect = trigger.getBoundingClientRect();
  const room = roomFor(trigger);
  const popWidth = popover.offsetWidth || 276;
  const popHeight = popover.offsetHeight || 168;
  const maxWidth = Math.max(200, window.innerWidth - 2 * VIEWPORT_MARGIN_PX);
  const clampedWidth = Math.min(popWidth, maxWidth);
  const minTop = Math.max(VIEWPORT_MARGIN_PX, room.top + VIEWPORT_MARGIN_PX);
  const maxBottom = Math.min(
    window.innerHeight - VIEWPORT_MARGIN_PX,
    room.bottom - VIEWPORT_MARGIN_PX
  );

  const isRtl = getComputedStyle(trigger).direction === "rtl";
  let left: number;
  let top: number;
  let originX: "left" | "right";
  let originY: "bottom" | "top";
  let chosenSide: PopoverSide | undefined = lockedSide;

  if (source === "rowsList") {
    const rightSpace = window.innerWidth - rect.right - POPOVER_SIDE_GAP_PX;
    const leftSpace = rect.left - POPOVER_SIDE_GAP_PX;
    const openRight = isRtl
      ? leftSpace < clampedWidth + VIEWPORT_MARGIN_PX && rightSpace > leftSpace
      : rightSpace >= clampedWidth + VIEWPORT_MARGIN_PX;
    if (openRight) {
      left = rect.right + POPOVER_SIDE_GAP_PX;
      originX = "left";
    } else {
      left = Math.max(
        VIEWPORT_MARGIN_PX,
        rect.left - POPOVER_SIDE_GAP_PX - clampedWidth
      );
      originX = "right";
    }
    const preferredTop = rect.top;
    if (preferredTop + popHeight <= maxBottom) {
      top = Math.max(minTop, preferredTop);
      originY = "top";
    } else {
      top = Math.max(minTop, maxBottom - popHeight);
      originY = "bottom";
    }
  } else {
    const preferredLeft = isRtl ? rect.left : rect.right - clampedWidth;
    left = Math.min(
      window.innerWidth - clampedWidth - VIEWPORT_MARGIN_PX,
      Math.max(VIEWPORT_MARGIN_PX, preferredLeft)
    );
    originX = isRtl ? "left" : "right";
    const belowTop = rect.bottom + POPOVER_GAP_PX;
    const aboveTop = rect.top - POPOVER_GAP_PX - popHeight;
    if (!chosenSide) {
      // Prefer opening above the Inspector action when room permits so it
      // stays inside the Inspector card and doesn't flip upward on errors.
      chosenSide = aboveTop >= minTop ? "above" : "below";
    }
    if (chosenSide === "above") {
      top = Math.max(minTop, aboveTop);
      originY = "bottom";
    } else {
      top = Math.max(minTop, Math.min(belowTop, maxBottom - popHeight));
      originY = "top";
    }
  }

  popover.style.top = `${Math.round(top)}px`;
  popover.style.left = `${Math.round(left)}px`;
  popover.style.transformOrigin = `${originY} ${originX}`;
  return chosenSide;
};

export const createSaveRow = ({
  announcements,
  email,
  focus,
  isPhone,
  requestUpdate,
  saveRow,
  text,
}: SaveRowHost) => {
  let state: SaveRowState | undefined;
  let sessionId = 0;
  let validationSeq = 0;
  let errorSeq = 0;
  let lockedSide: PopoverSide | undefined;
  let positionCleanup: (() => void) | undefined;

  const stopPositionTracking = () => {
    positionCleanup?.();
    positionCleanup = undefined;
  };

  const reset = () => {
    sessionId += 1;
    lockedSide = undefined;
    stopPositionTracking();
    if (state === undefined) {
      return;
    }
    state = undefined;
    requestUpdate();
  };

  const close = (returnFocus: boolean, fromKeyboard = false) => {
    if (!state || state.busy) {
      return;
    }
    const { rowId, source } = state;
    sessionId += 1;
    lockedSide = undefined;
    state = undefined;
    stopPositionTracking();
    if (returnFocus) {
      focus.focusWhenRendered(triggerTargetFor(source, rowId), {
        focusVisible: fromKeyboard,
      });
    }
    requestUpdate();
  };

  const open = (
    rowId: string,
    source: SaveRowSource,
    fromKeyboard: boolean
  ) => {
    if (!saveRow()) {
      return;
    }
    if (state?.busy) {
      return;
    }
    if (state && state.rowId === rowId && state.source === source) {
      close(true, fromKeyboard);
      return;
    }
    const doc = email();
    const located = doc && locateRow(doc, rowId);
    if (!located) {
      return;
    }
    sessionId += 1;
    lockedSide = undefined;
    stopPositionTracking();
    const fallback = text("canvas.row", { row: located.rowIndex + 1 });
    state = {
      busy: false,
      hostError: undefined,
      name: suggestRowName(located.row, fallback),
      rowId,
      source,
      validationRefusals: 0,
    };
    focus.focusWhenRendered(
      { on: "saveRowInput", select: true },
      { focusVisible: fromKeyboard }
    );
    requestUpdate();
  };

  const setName = (value: string) => {
    if (!state || state.busy) {
      return;
    }
    state = {
      ...state,
      hostError: undefined,
      name: value,
      validationRefusals:
        value.trim().length > 0 ? 0 : state.validationRefusals,
    };
    requestUpdate();
  };

  const submit = async (fromKeyboard = false) => {
    if (!state || state.busy) {
      return;
    }
    const save = saveRow();
    if (!save) {
      close(false);
      return;
    }
    const trimmed = state.name.trim();
    if (trimmed.length === 0) {
      validationSeq += 1;
      state = {
        ...state,
        hostError: undefined,
        validationRefusals: validationSeq,
      };
      focus.focusWhenRendered(
        { on: "saveRowInput", select: false },
        { focusVisible: fromKeyboard }
      );
      requestUpdate();
      return;
    }
    const doc = email();
    const located = doc && locateRow(doc, state.rowId);
    if (!(doc && located)) {
      close(false);
      return;
    }
    const savedRow: SavedRow = {
      name: trimmed,
      row: stripSyncedRowIdentity(located.row),
      version: doc.version,
    };
    const activeSession = sessionId;
    const { rowId, source } = state;
    state = {
      ...state,
      busy: true,
      hostError: undefined,
      validationRefusals: 0,
    };
    requestUpdate();

    try {
      await save(savedRow);
    } catch (error) {
      if (sessionId !== activeSession || !state) {
        return;
      }
      const rawMessage = error instanceof Error ? error.message.trim() : "";
      const message = rawMessage || text("saveRow.failed");
      const currentDoc = email();
      if (!(currentDoc && locateRow(currentDoc, rowId))) {
        state = undefined;
        lockedSide = undefined;
        stopPositionTracking();
        announcements.say(message);
        requestUpdate();
        return;
      }
      errorSeq += 1;
      state = {
        ...state,
        busy: false,
        hostError: {
          id: errorSeq,
          message,
        },
      };
      focus.focusWhenRendered(
        { on: "saveRowInput", select: false },
        { focusVisible: fromKeyboard }
      );
      requestUpdate();
      return;
    }

    if (sessionId !== activeSession) {
      return;
    }
    state = undefined;
    lockedSide = undefined;
    stopPositionTracking();
    announcements.say(text("saveRow.saved", { name: trimmed }));
    focus.focusWhenRendered(triggerTargetFor(source, rowId), {
      focusVisible: fromKeyboard,
    });
    requestUpdate();
  };

  return {
    close,

    destroy() {
      sessionId += 1;
      lockedSide = undefined;
      stopPositionTracking();
      state = undefined;
    },

    onFocusout({ relatedTarget, target }: FocusEvent) {
      if (!state || state.busy || isPhone() || !(target instanceof Element)) {
        return;
      }
      if (closestPlace(target, "saveRowPopover") === null) {
        return;
      }
      if (
        relatedTarget instanceof Element &&
        (closestPlace(relatedTarget, "saveRowPopover") !== null ||
          isTriggerElement(relatedTarget, state.source, state.rowId))
      ) {
        return;
      }
      // Keep open only when the browser window itself lost focus; if focus
      // tabbed outside the shadow root while the window stays focused, close.
      if (relatedTarget === null && !target.ownerDocument.hasFocus()) {
        return;
      }
      close(false);
    },

    onPointerdown({ target }: PointerEvent) {
      if (!state || state.busy || isPhone() || !(target instanceof Element)) {
        return;
      }
      if (
        closestPlace(target, "saveRowPopover") !== null ||
        isTriggerElement(target, state.source, state.rowId)
      ) {
        return;
      }
      close(false);
    },

    open,

    place(root: ShadowRoot) {
      if (!state || isPhone()) {
        stopPositionTracking();
        return;
      }
      const { rowId, source } = state;
      lockedSide = positionDesktopPopover(root, source, rowId, lockedSide);
      if (positionCleanup) {
        return;
      }
      const sync = () => {
        if (!state || isPhone()) {
          stopPositionTracking();
          return;
        }
        lockedSide = positionDesktopPopover(
          root,
          state.source,
          state.rowId,
          lockedSide
        );
      };
      const scrollRoots: EventTarget[] = [window, ...shadowRootsUpFrom(root)];
      for (const target of scrollRoots) {
        target.addEventListener("scroll", sync, {
          capture: true,
          passive: true,
        });
      }
      window.addEventListener("resize", sync, { passive: true });
      positionCleanup = () => {
        for (const target of scrollRoots) {
          target.removeEventListener("scroll", sync, { capture: true });
        }
        window.removeEventListener("resize", sync);
      };
    },

    prune(liveRowIds: ReadonlySet<string>) {
      if (state && !state.busy && !liveRowIds.has(state.rowId)) {
        state = undefined;
        lockedSide = undefined;
        sessionId += 1;
        stopPositionTracking();
      }
    },

    reset,
    setName,

    get state(): SaveRowState | undefined {
      return state;
    },

    submit,
  };
};

export const saveRowStyles = css`
  .save-row-popover {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--_mq-float-shadow);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: calc(100vw - 16px);
    padding: var(--mq-space-3);
    position: fixed;
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    width: 276px;
    z-index: var(--_mq-layer-popover);
  }

  .save-row-popover:focus {
    outline: none;
  }

  @starting-style {
    .save-row-popover {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .save-row-title {
    color: var(--mq-color-text);
    font-size: var(--mq-font-size);
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .save-row-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
  }

  .save-row-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .save-row-label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .save-row-input {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    height: var(--_mq-ctrl-h-input);
    padding: 0 10px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  .save-row-input::placeholder {
    color: var(--mq-color-text-muted);
    opacity: 1;
  }

  @media (hover: hover) and (pointer: fine) {
    .save-row-input:hover:not(:disabled, :focus, [aria-invalid="true"]) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .save-row-input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .save-row-input[aria-invalid="true"] {
    border-color: var(--mq-color-danger);
  }

  .save-row-input[aria-invalid="true"]:focus {
    border-color: transparent;
    box-shadow: 0 0 0 4px
      color-mix(in srgb, var(--mq-color-danger) 14%, transparent);
    outline: 2px solid var(--mq-color-danger);
    outline-offset: -1px;
  }

  .save-row-input:disabled {
    cursor: default;
    opacity: 0.6;
  }

  .save-row-error {
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
  }

  .save-row-alert {
    background: color-mix(in srgb, var(--mq-color-danger) 10%, transparent);
    border: 1px solid
      color-mix(in srgb, var(--mq-color-danger) 28%, transparent);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-danger);
    font-size: var(--mq-font-size-small);
    line-height: 1.4;
    margin: 0;
    overflow-wrap: anywhere;
    padding: 8px 10px;
  }

  .save-row-actions {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  .save-row-submit {
    align-items: center;
    display: inline-flex;
    gap: 6px;
    justify-content: center;
  }

  .save-row-actions .text-button:not(.primary):disabled {
    cursor: default;
    opacity: 0.65;
  }

  .save-row-actions .text-button.primary:disabled {
    cursor: default;
  }

  .save-row-spinner {
    border-color: color-mix(
      in srgb,
      var(--mq-color-on-accent) 35%,
      transparent
    );
    border-top-color: var(--mq-color-on-accent);
  }

  /* Phone sheet sizing: 16px input (no iOS zoom) and >= 44px touch targets. */
  dialog.sheet.save-row-sheet .save-row-sheet-close {
    height: 44px;
    margin-inline-end: -10px;
    width: 44px;
  }

  dialog.sheet.save-row-sheet .save-row-input {
    font-size: 16px;
    min-height: 44px;
    padding: 0 12px;
  }

  dialog.sheet.save-row-sheet .save-row-actions {
    gap: var(--mq-space-2);
    margin-block-start: var(--mq-space-1);
  }

  dialog.sheet.save-row-sheet .save-row-actions .text-button {
    flex: 1;
    font-size: var(--_mq-font-size-bar-title);
    min-height: 44px;
  }
`;

export const renderSaveRow = (
  state: SaveRowState,
  {
    onCancel,
    onInput,
    onSubmit,
    phone,
    text,
  }: {
    onCancel: (fromKeyboard: boolean) => void;
    onInput: (value: string) => void;
    onSubmit: () => void;
    phone: boolean;
    text: Text;
  }
) => {
  const hasValidationError = state.validationRefusals > 0;
  const hasHostError = state.hostError !== undefined;
  const describedBy = [
    hasValidationError ? "save-row-error" : "",
    hasHostError ? "save-row-host-error" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const form = html`
    <form
      class="save-row-form"
      novalidate
      @submit=${(event: SubmitEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div class="save-row-field">
        <label class="save-row-label" for="save-row-name">
          ${text("saveRow.nameLabel")}
        </label>
        <input
          aria-describedby=${describedBy || nothing}
          aria-invalid=${hasValidationError ? "true" : "false"}
          autocomplete="off"
          class="save-row-input"
          data-action="save-row-name"
          data-testid="save-row-name"
          ?disabled=${state.busy}
          id="save-row-name"
          placeholder=${text("saveRow.placeholder")}
          type="text"
          .value=${live(state.name)}
          @input=${({ currentTarget }: Event) =>
            onInput((currentTarget as HTMLInputElement).value)}
        />
      </div>
      ${renderRefusalAlert(
        "save-row-error",
        state.validationRefusals,
        text("saveRow.emptyName"),
        "save-row-error"
      )}
      ${
        state.hostError
          ? renderRefusalAlert(
              "save-row-host-error",
              state.hostError.id,
              state.hostError.message,
              "save-row-alert"
            )
          : nothing
      }
      <div class="save-row-actions">
        <button
          class="text-button"
          data-action="save-row-cancel"
          ?disabled=${state.busy}
          type="button"
          @click=${({ detail }: MouseEvent) => onCancel(detail === 0)}
        >
          ${text("saveRow.cancel")}
        </button>
        <button
          aria-busy=${state.busy ? "true" : nothing}
          class="text-button primary save-row-submit"
          data-action="save-row-submit"
          ?disabled=${state.busy}
          type="submit"
        >
          ${
            state.busy
              ? html`<span
                    aria-hidden="true"
                    class="spinner save-row-spinner"
                  ></span
                  ><span>${text("saveRow.saving")}</span>`
              : text("saveRow.action")
          }
        </button>
      </div>
    </form>
  `;

  if (phone) {
    return renderSheet({
      body: form,
      canClose: !state.busy,
      className: "save-row-sheet",
      head: html`
        <div class="sheet-head">
          <h2 class="sheet-title" id="save-row-title">
            ${text("saveRow.title")}
          </h2>
          <button
            aria-label=${text("bar.close")}
            class="icon-button save-row-sheet-close"
            data-action="sheet-done"
            ?disabled=${state.busy}
            type="button"
            @click=${({ detail }: MouseEvent) => onCancel(detail === 0)}
          >
            ${ICONS.close}
          </button>
        </div>
      `,
      labelledBy: "save-row-title",
      onClose: () => onCancel(true),
      sheetPlace: "saveRowPopover",
      testId: "save-row-sheet",
    });
  }

  return html`
    <div
      aria-labelledby="save-row-title"
      class="ui save-row-popover"
      data-place=${place("saveRowPopover")}
      data-testid="save-row-popover"
      role="dialog"
      tabindex="-1"
    >
      <h3 class="save-row-title" id="save-row-title">
        ${text("saveRow.title")}
      </h3>
      ${form}
    </div>
  `;
};
