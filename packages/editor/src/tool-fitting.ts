import {
  BAR_PLACES,
  closestPlace,
  findPlace,
  findPlaces,
  findSelectionBar,
} from "./editor-places.js";
import { scaleOf } from "./geometry.js";
import { PICKER_GAP_PX } from "./merge-tag-picker.js";

/** Space kept between a tool and the canvas's edge, its Block or the other tool. */
const GAP_PX = 6;

export interface ToolFitting {
  /** Fits the tools again after a re-render, which can add, move or resize them. */
  sync: () => void;
  destroy: () => void;
}

/** How far a span must move to lie within `min` to `max`, by the least. Its start wins. */
const shiftInto = (start: number, end: number, min: number, max: number) =>
  Math.max(min - start, Math.min(0, max - end));

/**
 * The vertical span inside `canvas` clear of the Selection bar: below the
 * sticky top bar on desktop, or above the bottom-docked bar (and any fixed
 * bottom `bottomLimit`, such as the phone format bar) on a phone.
 */
export const verticalRoom = (
  canvas: { bottom: number; top: number },
  selectionBar: { bottom: number; top: number } | undefined,
  gap: number,
  barAtBottom: boolean,
  bottomLimit?: number
) => {
  if (barAtBottom) {
    const limit = Math.min(
      canvas.bottom,
      selectionBar?.top ?? canvas.bottom,
      bottomLimit ?? canvas.bottom
    );
    return { bottom: limit - gap, top: canvas.top + gap };
  }
  return {
    bottom: canvas.bottom - gap,
    top: Math.max(canvas.top, selectionBar?.bottom ?? canvas.top) + gap,
  };
};

interface ToolFittingHost {
  onMove: () => void;
  root: ShadowRoot;
}

/**
 * The selected Block's format bar and Merge Tag picker, and the picker that
 * adds a Block, are put beside what they're for by CSS, which can't know how
 * much room is there. The editor clips what reaches
 * past the canvas, such as a format bar under a narrow first Column, and the
 * Selection bar covers the canvas's top or bottom. This moves each back in,
 * and keeps the format bar next to its text.
 *
 * They move again when the canvas, the email or the Block changes size, as
 * when the host resizes or the text gets another line. `onMove` follows that,
 * so a tooltip showing for one of them can move too.
 */
interface FitContext {
  barAtBottom: boolean;
  canvas: DOMRect;
  gap: number;
  scaleX: number;
  scaleY: number;
  selectionBar: DOMRect | undefined;
  workspaceWidth: number;
}

const applyAddPickerFit = (
  addPicker: HTMLElement,
  box: DOMRect,
  anchorTop: number,
  anchorBottom: number,
  { barAtBottom, canvas, gap, scaleX, scaleY, selectionBar }: FitContext
) => {
  const shift = shiftInto(
    box.left,
    box.right,
    canvas.left + GAP_PX * scaleX,
    canvas.right - GAP_PX * scaleX
  );
  if (shift !== 0) {
    addPicker.style.setProperty("--_mq-picker-shift", `${shift / scaleX}px`);
  }
  const room = verticalRoom(canvas, selectionBar, gap, barAtBottom);
  if (box.top >= room.top && box.bottom <= room.bottom) {
    addPicker.dataset.flipped = "false";
    return;
  }
  // Flip cleanly above its anchor (insert line or empty-column placeholder)
  // when overflowing the bottom, leaving clearance above the + circle.
  const gapToAnchor = Math.max(0, box.top - anchorBottom) + 8 * scaleY;
  const above = box.top - (anchorTop - gapToAnchor - box.height);
  const flipped =
    box.bottom > room.bottom &&
    box.top - above >= room.top &&
    box.bottom - above <= room.bottom;
  const lift = flipped
    ? above
    : -shiftInto(box.top, box.bottom, room.top, room.bottom);
  addPicker.dataset.flipped = flipped ? "true" : "false";
  addPicker.style.setProperty("--_mq-picker-lift", `${-lift / scaleY}px`);
};

const applyBarPopoverFit = (
  popover: HTMLElement,
  box: DOMRect,
  width: number,
  { canvas, scaleX, workspaceWidth }: FitContext
) => {
  // No wider than the Canvas, which a docked panel beside it can narrow.
  const maxPx = Math.max(0, workspaceWidth - 2 * GAP_PX);
  popover.style.maxWidth = `${maxPx}px`;
  const effectiveWidth = Math.min(width, maxPx);
  // Its own width, as it may still be growing in from its start.
  const shift = shiftInto(
    box.left,
    box.left + effectiveWidth * scaleX,
    canvas.left + GAP_PX * scaleX,
    canvas.right - GAP_PX * scaleX
  );
  if (shift !== 0) {
    popover.style.translate = `${shift / scaleX}px 0`;
  }
};

interface RectBox {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

interface BarBounds {
  area: { bottom: number; left: number; right: number; top: number };
  aboveTop: number;
  fromTop: number;
  gap: number;
  gapX: number;
  height: number;
  width: number;
}

const avoidMarginOverlap = (
  left: number,
  top: number,
  marginRect: RectBox | undefined,
  { aboveTop, area, fromTop, gap, gapX, height, width }: BarBounds
) => {
  if (!marginRect) {
    return { left, top };
  }
  const hits = (barLeft: number, barTop: number) =>
    barLeft < marginRect.right + gapX &&
    barLeft + width > marginRect.left - gapX &&
    barTop < marginRect.bottom + gap &&
    barTop + height > marginRect.top - gap;
  if (!hits(left, top)) {
    return { left, top };
  }
  const leftOfMargin = marginRect.left - gapX - width;
  if (leftOfMargin >= area.left && !hits(leftOfMargin, top)) {
    return { left: leftOfMargin, top };
  }
  const rightOfMargin = marginRect.right + gapX;
  if (rightOfMargin + width <= area.right && !hits(rightOfMargin, top)) {
    return { left: rightOfMargin, top };
  }
  const otherTop = top === aboveTop ? fromTop : aboveTop;
  if (
    otherTop >= area.top &&
    otherTop + height <= area.bottom &&
    !hits(left, otherTop)
  ) {
    return { left, top: otherTop };
  }
  return { left, top };
};

const applyBlockToolsFit = (
  {
    bar,
    blockBox,
    from,
    listed,
    picker,
    quickBar,
    quickBox,
  }: {
    bar: HTMLElement | null;
    blockBox: DOMRect;
    from: DOMRect | undefined;
    listed: DOMRect | undefined;
    picker: HTMLElement | null;
    quickBar: HTMLElement | null;
    quickBox: DOMRect | undefined;
  },
  marginRect: RectBox | undefined,
  { barAtBottom, canvas, gap, scaleX, scaleY, selectionBar }: FitContext
) => {
  const area = {
    ...verticalRoom(
      canvas,
      selectionBar,
      gap,
      barAtBottom,
      barAtBottom ? from?.top : undefined
    ),
    left: canvas.left + GAP_PX * scaleX,
    right: canvas.right - GAP_PX * scaleX,
  };

  // Below its line, as CSS puts it, or else above it, or else as far in as
  // it goes. It's over the format bar while it's open.
  if (picker && listed) {
    const line = Number(picker.dataset.lineHeight) * scaleY;
    const gapY = PICKER_GAP_PX * scaleY;
    const above = listed.top - gapY - line - gapY - listed.height;
    let pickerY = 0;
    if (listed.bottom > area.bottom) {
      pickerY =
        above >= area.top
          ? above - listed.top
          : shiftInto(listed.top, listed.bottom, area.top, area.bottom);
    } else if (listed.top < area.top) {
      pickerY = shiftInto(listed.top, listed.bottom, area.top, area.bottom);
    }
    const pickerX = shiftInto(listed.left, listed.right, area.left, area.right);
    picker.style.translate = `${pickerX / scaleX}px ${pickerY / scaleY}px`;
  }
  if (quickBar && quickBox && !barAtBottom) {
    const qx = shiftInto(quickBox.left, quickBox.right, area.left, area.right);
    let qy = 0;
    let flipped = false;
    if (quickBox.top < area.top) {
      const belowTop = blockBox.bottom + gap;
      if (belowTop + quickBox.height <= area.bottom) {
        qy = belowTop - quickBox.top;
        flipped = true;
      } else {
        qy = shiftInto(quickBox.top, quickBox.bottom, area.top, area.bottom);
      }
    } else if (quickBox.bottom > area.bottom) {
      qy = shiftInto(quickBox.top, quickBox.bottom, area.top, area.bottom);
    }
    quickBar.dataset.flipped = flipped ? "true" : "false";
    quickBar.style.translate = `${qx / scaleX}px ${qy / scaleY}px`;
  }
  if (!(bar && from) || barAtBottom) {
    return;
  }

  const { height, width } = from;
  // At the Block's end, as CSS puts it. Wider than the Block, it starts where
  // the Block does instead.
  let left = Math.max(from.left, blockBox.left);
  left += shiftInto(left, left + width, area.left, area.right);
  const fits = (top: number) => top >= area.top && top + height <= area.bottom;
  // Below the text, as CSS puts it, then above the Block. With room for
  // neither, it stays inside the canvas.
  const aboveTop = blockBox.top - gap - height;
  const initialTop =
    [from.top, aboveTop].find(fits) ??
    from.top + shiftInto(from.top, from.bottom, area.top, area.bottom);
  const placed = avoidMarginOverlap(left, initialTop, marginRect, {
    aboveTop,
    area,
    fromTop: from.top,
    gap,
    gapX: GAP_PX * scaleX,
    height,
    width,
  });
  bar.dataset.flipped = placed.top === aboveTop ? "true" : "false";
  bar.style.translate = `${(placed.left - from.left) / scaleX}px ${(placed.top - from.top) / scaleY}px`;
};

interface ReadMarginActions {
  afterWidth: number;
  blockBox: DOMRect | undefined;
  box: DOMRect;
  dynTabBox: DOMRect | undefined;
  element: HTMLElement;
  rtl: boolean;
}

const applyMarginActionsFit = (
  { afterWidth, blockBox, box, dynTabBox, element, rtl }: ReadMarginActions,
  { barAtBottom, canvas, gap, scaleX, scaleY, selectionBar }: FitContext
): RectBox | undefined => {
  if (barAtBottom) {
    return undefined;
  }
  const room = verticalRoom(canvas, selectionBar, gap, false);
  // Only lift upward when a bottom-edge Block's vertical gutter actions would
  // clip below the canvas; never push top-edge or inner-column bars down onto text.
  let shiftY = 0;
  if (box.bottom > room.bottom) {
    shiftY = Math.min(
      0,
      Math.max(room.top - box.top, room.bottom - box.bottom)
    );
  }
  // Keep horizontal inner-column actions clear of the Block's leading label pill.
  let shiftX = 0;
  if (box.width > box.height && blockBox) {
    const clearance = 4 * scaleX;
    const tagWidth = dynTabBox ? dynTabBox.width : afterWidth * scaleX;
    if (tagWidth > 0) {
      if (rtl) {
        const tagLeft = dynTabBox ? dynTabBox.left : blockBox.right - tagWidth;
        if (box.right > tagLeft - clearance) {
          const desired = tagLeft - clearance - box.right;
          const minLeft = Math.min(0, canvas.left + GAP_PX * scaleX - box.left);
          shiftX = Math.max(desired, minLeft);
        }
      } else {
        const tagRight = dynTabBox ? dynTabBox.right : blockBox.left + tagWidth;
        if (box.left < tagRight + clearance) {
          const desired = tagRight + clearance - box.left;
          const maxRight = Math.max(
            0,
            canvas.right - GAP_PX * scaleX - box.right
          );
          shiftX = Math.min(desired, maxRight);
        }
      }
    }
  }
  if (shiftX !== 0 || shiftY !== 0) {
    element.style.translate = `${shiftX / scaleX}px ${shiftY / scaleY}px`;
  }
  return {
    bottom: box.bottom + shiftY,
    left: box.left + shiftX,
    right: box.right + shiftX,
    top: box.top + shiftY,
  };
};

const findFitElements = (root: ShadowRoot) => {
  // Fit both insert-point pickers and floating empty-column pickers inside the canvas.
  const addPicker = findPlace(root, "addPicker");
  const foundPopover = findPlace(root, "barPopover");
  const barPopover =
    foundPopover && BAR_PLACES.some((name) => closestPlace(foundPopover, name))
      ? foundPopover
      : null;
  const bar = findPlace(root, "formatBar");
  const picker =
    findPlace(root, "mergeTagPicker") ?? findPlace(root, "slashMenu");
  const quickBar = findPlace(root, "simpleQuickBar");
  const marginActions = root.querySelector<HTMLElement>(
    '[data-testid="margin-actions"]'
  );
  const block =
    (bar ?? picker ?? quickBar)?.closest<HTMLElement>("[data-block-id]") ??
    null;
  return {
    addPicker,
    bar,
    barPopover,
    block,
    marginActions,
    picker,
    quickBar,
  };
};

const resetFitElements = ({
  addPicker,
  bar,
  barPopover,
  marginActions,
  picker,
  quickBar,
}: ReturnType<typeof findFitElements>) => {
  addPicker?.style.removeProperty("--_mq-picker-shift");
  addPicker?.style.removeProperty("--_mq-picker-lift");
  barPopover?.style.removeProperty("translate");
  barPopover?.style.removeProperty("max-width");
  bar?.style.removeProperty("translate");
  marginActions?.style.removeProperty("translate");
  picker?.style.removeProperty("translate");
  quickBar?.style.removeProperty("translate");
};

const readAddPicker = (addPicker: HTMLElement | null) => {
  if (!addPicker) {
    return;
  }
  const box = addPicker.getBoundingClientRect();
  const anchor = addPicker.parentElement?.getBoundingClientRect() ?? box;
  return {
    anchorBottom: anchor.bottom,
    anchorTop: anchor.top,
    box,
    element: addPicker,
  };
};

const readBarPopover = (barPopover: HTMLElement | null) =>
  barPopover
    ? {
        box: barPopover.getBoundingClientRect(),
        element: barPopover,
        width: barPopover.offsetWidth,
      }
    : undefined;

const readMarginActions = (
  marginActions: HTMLElement | null
): ReadMarginActions | undefined => {
  if (!marginActions) {
    return undefined;
  }
  const box = marginActions.getBoundingClientRect();
  const parent = marginActions.parentElement;
  const parentBlock = parent?.matches("[data-block-id]") ? parent : null;
  if (!parentBlock) {
    return {
      afterWidth: 0,
      blockBox: undefined,
      box,
      dynTabBox: undefined,
      element: marginActions,
      rtl: false,
    };
  }
  const dynTab = parentBlock.querySelector<HTMLElement>(":scope > .dyn-tab");
  const dynTabBox = dynTab?.getBoundingClientRect();
  const rawAfterWidth = dynTabBox
    ? ""
    : getComputedStyle(parentBlock, "::after").width;
  const afterWidth = rawAfterWidth.endsWith("px")
    ? Number(rawAfterWidth.slice(0, -2)) || 0
    : 0;
  return {
    afterWidth,
    blockBox: parentBlock.getBoundingClientRect(),
    box,
    dynTabBox,
    element: marginActions,
    rtl: getComputedStyle(parentBlock).direction === "rtl",
  };
};

const readBlockTools = ({
  bar,
  block,
  picker,
  quickBar,
}: Pick<
  ReturnType<typeof findFitElements>,
  "bar" | "block" | "picker" | "quickBar"
>) =>
  block
    ? {
        bar,
        blockBox: block.getBoundingClientRect(),
        from: bar?.getBoundingClientRect(),
        listed: picker?.getBoundingClientRect(),
        picker,
        quickBar,
        quickBox: quickBar?.getBoundingClientRect(),
      }
    : undefined;

export const createToolFitting = ({
  onMove,
  root,
}: ToolFittingHost): ToolFitting => {
  let observed: Element[] = [];

  const fit = () => {
    const workspace = findPlace(root, "workspace");
    if (!workspace) {
      return;
    }
    const barAtBottom = findPlace(root, "editor")?.dataset.phone !== undefined;
    const phoneBar = barAtBottom
      ? (findPlace(root, "phoneDock") ?? findSelectionBar(root))
      : null;
    if (barAtBottom && phoneBar) {
      workspace.style.setProperty(
        "--_mq-phone-bar-shown",
        `${Math.ceil(phoneBar.offsetHeight)}px`
      );
    } else {
      workspace.style.removeProperty("--_mq-phone-bar-shown");
    }
    const found = findFitElements(root);
    if (!(
      found.addPicker ||
      found.barPopover ||
      found.block ||
      found.marginActions
    )) {
      return;
    }

    // 1. Reset every fitting property before any geometry read.
    resetFitElements(found);

    // 2. Read every box in one batch so the page is laid out at most once.
    const canvas = workspace.getBoundingClientRect();
    const workspaceWidth = workspace.offsetWidth;
    const workspaceHeight = workspace.offsetHeight;
    const selectionBar = (
      barAtBottom ? phoneBar : findSelectionBar(root)
    )?.getBoundingClientRect();
    const add = readAddPicker(found.addPicker);
    const popover = readBarPopover(found.barPopover);
    const tools = readBlockTools(found);
    const margin = readMarginActions(found.marginActions);

    // 3. Compute & apply every adjustment without reading layout again.
    // Boxes are on screen, and a translate isn't, where a host page scales
    // the editor.
    const scaleX = scaleOf(canvas.width, workspaceWidth);
    const scaleY = scaleOf(canvas.height, workspaceHeight);
    const context: FitContext = {
      barAtBottom,
      canvas,
      gap: GAP_PX * scaleY,
      scaleX,
      scaleY,
      selectionBar,
      workspaceWidth,
    };

    if (add) {
      applyAddPickerFit(
        add.element,
        add.box,
        add.anchorTop,
        add.anchorBottom,
        context
      );
    }
    if (popover) {
      applyBarPopoverFit(popover.element, popover.box, popover.width, context);
    }
    const marginRect = margin
      ? applyMarginActionsFit(margin, context)
      : undefined;
    if (tools) {
      applyBlockToolsFit(tools, marginRect, context);
    }
  };

  const observer = new ResizeObserver(() => {
    fit();
    onMove();
  });

  return {
    destroy: () => {
      observer.disconnect();
    },
    sync: () => {
      const targets = [
        findPlace(root, "workspace"),
        findPlace(root, "email"),
        findPlace(root, "phoneDock") ?? findSelectionBar(root),
        ...findPlaces(root, "block").filter(
          (block) => block.getAttribute("aria-current") === "true"
        ),
      ].filter((target) => target !== null);
      if (
        targets.length !== observed.length ||
        targets.some((target, index) => target !== observed[index])
      ) {
        observer.disconnect();
        for (const target of targets) {
          observer.observe(target);
        }
        observed = targets;
      }
      fit();
    },
  };
};
