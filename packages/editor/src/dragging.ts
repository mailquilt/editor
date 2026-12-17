import { BLOCK_TYPES, ROW_LAYOUTS } from "@mailquilt/core";
import type { BlockType, RowLayout } from "@mailquilt/core";

import { createAutoScroll } from "./auto-scroll.js";
import type { AutoScroll } from "./auto-scroll.js";
import { createDragGhost } from "./drag-ghost.js";
import {
  BAR_PLACES,
  closestPlace,
  findPlace,
  findPlaces,
} from "./editor-places.js";
import { contains, scaleOf, shadowRootsUpFrom } from "./geometry.js";
import type { Point } from "./geometry.js";
import { claim, keyHeardFirst } from "./key-map.js";
import { isRowSource } from "./positions.js";
import type { DragSource, DropPosition } from "./positions.js";
import type { OfferedSavedRow } from "./saved-rows.js";

export interface Dragging {
  isDragging: () => boolean;
  destroy: () => void;
}

/** Where dropped files land: on an Image Block, or where a new Block would. */
export type FileDropTarget = DropPosition | { blockId: string };

/** A press alone stays a click, however long it lasts. */
const START_DISTANCE_PX = 5;

/** How far outside the editor a drop still counts, as space below the email. */
const DROP_MARGIN_PX = 40;

/** A Block or Row already in the email, rather than a new one. */
const isOnCanvas = (source: DragSource) =>
  "blockId" in source || "rowId" in source;

const midpointY = (element: Element) => {
  const { bottom, top } = element.getBoundingClientRect();
  return (top + bottom) / 2;
};

interface Grab {
  element: HTMLElement;
  /** What the copy that follows the pointer is of, if not `element`. */
  ghostOf?: HTMLElement;
  source: DragSource;
}

const BLOCK_TYPE_SET = new Set<string>(BLOCK_TYPES.map(({ type }) => type));
const ROW_LAYOUT_SET = new Set<string>(ROW_LAYOUTS);

const asBlockType = (value: string): BlockType | undefined =>
  BLOCK_TYPE_SET.has(value) ? (value as BlockType) : undefined;

const asRowLayout = (value: string): RowLayout | undefined =>
  ROW_LAYOUT_SET.has(value) ? (value as RowLayout) : undefined;

/**
 * What a press on `target` picks up: a Block by its handle, a Row by its tag
 * or its picture in the Rows list, or a tile in the Add panel.
 */
const grabAt = (
  target: Element,
  savedRowAt: (index: number) => OfferedSavedRow | undefined
): Grab | undefined => {
  const item =
    closestPlace(target, "rowsItems") &&
    target.closest<HTMLElement>("[data-row-id]");
  // Collapsed, the list has no pictures, and its numbers only select.
  const picture = item && findPlace(item, "rowPicture")?.parentElement;
  if (item && picture) {
    return {
      element: item,
      ghostOf: picture,
      source: { rowId: item.dataset.rowId as string },
    };
  }
  const tag = closestPlace(target, "rowTag");
  const row = tag && closestPlace(tag, "row");
  if (row) {
    return {
      element: row,
      source: { rowId: row.dataset.rowId as string },
    };
  }
  const handle = closestPlace(target, "dragHandle");
  const block = handle && closestPlace(handle, "block");
  if (handle && block) {
    return {
      element: block,
      source: { blockId: block.dataset.blockId as string },
    };
  }
  const tile = closestPlace(target, "paletteItem");
  if (tile) {
    const { blockType, customType, rowLayout, savedRow } = tile.dataset;
    if (customType !== undefined) {
      return {
        element: tile,
        source: { blockType: "custom", props: { customType, data: {} } },
      };
    }
    if (blockType !== undefined) {
      const valid = asBlockType(blockType);
      return valid
        ? { element: tile, source: { blockType: valid } }
        : undefined;
    }
    if (savedRow !== undefined) {
      const saved = savedRowAt(Number(savedRow));
      return saved ? { element: tile, source: { savedRow: saved } } : undefined;
    }
    if (rowLayout !== undefined) {
      const valid = asRowLayout(rowLayout);
      return valid
        ? { element: tile, source: { rowLayout: valid } }
        : undefined;
    }
  }
  return undefined;
};

/**
 * Shows the dragging cursor over the host page and the editor alike, whatever
 * cursor their own styles ask for, and inside any element the editor is in,
 * such as the Shell. An adopted style sheet, unlike a <style> element, works
 * under a Content Security Policy that blocks inline styles. Returns what puts
 * the usual cursors back.
 */
const showGrabbingCursor = (root: ShadowRoot) => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync("* { cursor: grabbing !important; }");
  const owners = [document, ...shadowRootsUpFrom(root)];
  for (const owner of owners) {
    owner.adoptedStyleSheets = [...owner.adoptedStyleSheets, sheet];
  }
  return () => {
    for (const owner of owners) {
      owner.adoptedStyleSheets = owner.adoptedStyleSheets.filter(
        (each) => each !== sheet
      );
    }
  };
};

/**
 * The release that ends a drag clicks the page's body, where the pointer is
 * captured, which isn't something the user pressed. Chromium, Firefox and
 * WebKit all do.
 */
const stopReleaseClick = (click: MouseEvent) => {
  if (click.target === document.body && click.detail > 0) {
    click.preventDefault();
    click.stopImmediatePropagation();
  }
};

/** Stops the click of a release that ends a drag, until the next task. */
const guardReleaseClick = () => {
  const guard = new AbortController();
  window.addEventListener("click", stopReleaseClick, {
    capture: true,
    signal: guard.signal,
  });
  setTimeout(() => guard.abort(), 0);
};

interface Press {
  grab: Grab;
  /** Where the press was, which the copy keeps under the pointer. */
  from: Point;
  listeners: AbortController;
}

interface Drag {
  autoScroll: AutoScroll;
  ghost: HTMLElement;
  pointer: Point;
  restoreCursor: () => void;
}

interface DraggingHost {
  /** Whether files can be dropped, as each needs the Host app to upload it. */
  acceptsFiles: () => boolean;
  /** Whether the editor is currently read-only, preventing canvas/row drags. */
  isReadOnly?: () => boolean;
  /** Document IDs in a Column (or Row IDs when `columnId` is omitted). */
  itemIds: (columnId?: string) => readonly string[];
  onDrop: (source: DragSource, position: DropPosition) => void;
  onDropFiles: (files: File[], target: FileDropTarget) => void;
  root: ShadowRoot;
  /** The offered Saved Row at `index` in the Add panel, captured at drag start. */
  savedRow: (index: number) => OfferedSavedRow | undefined;
  /** Whether a Block takes a file dropped on it, as an Image Block does. */
  takesFiles: (blockId: string) => boolean;
}

/**
 * Translates a visible DOM boundary (after `afterId` / before `beforeId`) into
 * a document index, counting any hidden items omitted in `hide` mode while
 * keeping a drop inside a moved item's own visible slot at its own document
 * index so intervening hidden items keep their order.
 */
export const resolveDropIndex = (
  documentIds: readonly string[],
  beforeId: string | undefined,
  afterId: string | undefined,
  movedId?: string
): number => {
  const ownIndex = movedId === undefined ? -1 : documentIds.indexOf(movedId);
  const ids =
    movedId === undefined
      ? documentIds
      : documentIds.filter((id) => id !== movedId);
  const afterIndex = afterId === undefined ? -1 : ids.indexOf(afterId);
  const beforeIndex = beforeId === undefined ? -1 : ids.indexOf(beforeId);
  if (ownIndex !== -1) {
    const minIndex = afterIndex === -1 ? 0 : afterIndex + 1;
    const maxIndex = beforeIndex === -1 ? ids.length : beforeIndex;
    if (ownIndex >= minIndex && ownIndex <= maxIndex) {
      return ownIndex;
    }
  }
  if (beforeIndex !== -1) {
    return beforeIndex;
  }
  if (afterIndex !== -1) {
    return afterIndex + 1;
  }
  return 0;
};

const resolveDropPosition = (
  column: HTMLElement | undefined,
  next: HTMLElement | undefined,
  previous: HTMLElement | undefined,
  source: DragSource,
  itemIds: (columnId?: string) => readonly string[]
): DropPosition => {
  if (column) {
    const columnId = column.dataset.columnId as string;
    return {
      columnId,
      index: resolveDropIndex(
        itemIds(columnId),
        next?.dataset.blockId,
        previous?.dataset.blockId,
        "blockId" in source ? source.blockId : undefined
      ),
    };
  }
  return {
    rowIndex: resolveDropIndex(
      itemIds(),
      next?.dataset.rowId,
      previous?.dataset.rowId,
      "rowId" in source ? source.rowId : undefined
    ),
  };
};

/** What's under a drop, and the line that shows where it lands, if any. */
interface Shown {
  line?: { left: number; width: number; y: number };
  /** The line is in the Rows list, rather than on the email. */
  inList?: boolean;
  /** The Column it lands in, or the Block that takes it. */
  over?: HTMLElement;
}

/**
 * Whether `element` is the Row being moved, on the email or in the Rows list,
 * which a move's index doesn't count, wherever the drag started.
 */
const isMoved = (element: HTMLElement, source: DragSource) =>
  "rowId" in source && element.dataset.rowId === source.rowId;

/** Where a Row dropped on the Rows list would land, among its Rows. */
const listLanding = (
  list: HTMLElement,
  pointer: Point,
  source: DragSource
): Shown & { position: DropPosition } => {
  const items = [...list.querySelectorAll<HTMLElement>("[data-row-id]")].filter(
    (each) => !isMoved(each, source)
  );
  const index = items.filter((each) => midpointY(each) < pointer.y).length;
  const next = items[index];
  const previous = items[index - 1];
  const box = list.getBoundingClientRect();
  // Halfway across the gap between two Rows.
  const y =
    next && previous
      ? (previous.getBoundingClientRect().bottom +
          next.getBoundingClientRect().top) /
        2
      : (next?.getBoundingClientRect().top ??
        previous?.getBoundingClientRect().bottom ??
        box.top);
  return {
    inList: true,
    line: { left: box.left, width: box.width, y },
    position: { rowIndex: index },
  };
};

/**
 * Drags Blocks, Rows, from the Canvas or the Rows list, and the Add panel's
 * tiles with pointer events, and takes files
 * dragged in from outside. The drop position comes from the pointer when the
 * drag ends, so nothing moves until then, and the indicator shows the same
 * answer on the way there. The keyboard has its own way to move each one,
 * through the same Commands.
 */
export const createDragging = ({
  acceptsFiles,
  isReadOnly,
  itemIds,
  onDrop,
  onDropFiles,
  root,
  savedRow,
  takesFiles,
}: DraggingHost): Dragging => {
  /** A press that may still turn into a drag, and the drag once it has. */
  let press: Press | undefined;
  let drag: Drag | undefined;
  let frame = 0;

  /**
   * Where a drop of `source` would land now, and the line that shows it. Blocks
   * are counted without the `dragged` one, as a move's index is. A Row lands
   * among the Rows list's Rows over it. There's no landing far from the
   * editor, which is how to abandon a drag, or elsewhere on the Rows list, or
   * on the Add panel or the picker, so that letting go of a tile that barely moved adds
   * nothing, or on the Selection bar, its popovers, menu and More panel or the floating
   * toolbar, which are over the email or beside it. Nor is there outside a
   * scroll container the editor is in, such as the Shell's, where what's under
   * the pointer is scrolled out of sight.
   */
  const landing = (
    source: DragSource,
    pointer: Point,
    autoScroll: AutoScroll,
    dragged?: Element
  ): (Shown & { position: DropPosition }) | undefined => {
    const email = findPlace(root, "email");
    const list = findPlace(root, "rowsItems");
    const overlays = [
      ...findPlaces(root, "addPanel"),
      // The picker between Blocks, over the email. One in an empty Column is
      // that Column, which still takes a drop.
      ...findPlaces(root, "addPicker").filter((picker) =>
        closestPlace(picker, "insertPoint")
      ),
      ...findPlaces(root, "emailTools"),
      ...findPlaces(root, "leftRail"),
      ...findPlaces(root, "barDock"),
      ...findPlaces(root, "phoneDock"),
      ...findPlaces(root, "marginBlockActions"),
      ...findPlaces(root, "marginRowActions"),
      ...BAR_PLACES.flatMap((name) => findPlaces(root, name)),
      // Hanging from the bar over the email, outside the bar's own box.
      ...findPlaces(root, "barPopover"),
      ...findPlaces(root, "barMenu"),
      ...findPlaces(root, "morePanel"),
      ...findPlaces(root, "refusalNotice"),
      ...findPlaces(root, "formatBar"),
      ...findPlaces(root, "linkField"),
      ...findPlaces(root, "mergeTagPicker"),
      ...findPlaces(root, "saveRowPopover"),
      ...findPlaces(root, "commentsPanel"),
      ...findPlaces(root, "aiDrawer"),
      ...findPlaces(root, "aiDiffBar"),
      ...findPlaces(root, "aiRewrite"),
      ...findPlaces(root, "colorPopover"),
      ...findPlaces(root, "stylePopover"),
      ...findPlaces(root, "htmlSettingsPopover"),
    ];
    if (overlays.some((overlay) => contains(overlay, pointer))) {
      return;
    }
    // A Row over the Rows list's Rows lands among them there, and nothing
    // else lands on the list. Its Rows scroll inside it, under its head.
    if (
      list?.parentElement &&
      contains(list.parentElement, pointer) &&
      contains(list, pointer) &&
      autoScroll.shows(pointer)
    ) {
      return isRowSource(source)
        ? listLanding(list, pointer, source)
        : undefined;
    }
    if (
      !email ||
      findPlaces(root, "rowsList").some((panel) => contains(panel, pointer)) ||
      !contains(root.host, pointer, DROP_MARGIN_PX) ||
      !autoScroll.shows(pointer)
    ) {
      return;
    }
    const column = isRowSource(source)
      ? undefined
      : findPlaces(email, "column").find((each) => contains(each, pointer));
    const parent = column ?? email;
    const items = findPlaces(parent, column ? "block" : "row").filter(
      (each) => each !== dragged && !isMoved(each, source)
    );
    const visibleIndex = items.filter(
      (each) => midpointY(each) < pointer.y
    ).length;
    const next = items[visibleIndex];
    const previous = items[visibleIndex - 1];
    const box = parent.getBoundingClientRect();
    return {
      line: {
        left: box.left,
        width: box.width,
        y:
          next?.getBoundingClientRect().top ??
          items.at(-1)?.getBoundingClientRect().bottom ??
          box.top,
      },
      over: column,
      position: resolveDropPosition(column, next, previous, source, itemIds),
    };
  };

  /** The line in the Rows list, which the list's own styles place across it. */
  const showListIndicator = (target?: Shown) => {
    const list = findPlace(root, "rowsItems");
    const indicator = list && findPlace(list, "rowsDropIndicator");
    if (!(list && indicator)) {
      return;
    }
    const line = target?.inList ? target.line : undefined;
    indicator.hidden = !line;
    if (line) {
      const origin = list.getBoundingClientRect();
      const scaleY = scaleOf(origin.height, list.offsetHeight);
      indicator.style.top = `${(line.y - origin.top) / scaleY}px`;
    }
  };

  /** The line where a drop would land, and the Column or Block it lands in. */
  const showIndicator = (target?: Shown) => {
    showListIndicator(target);
    const email = findPlace(root, "email");
    const indicator = findPlace(root, "dropIndicator");
    if (!(email && indicator)) {
      return;
    }
    const landsIn = target?.over;
    for (const each of email.querySelectorAll<HTMLElement>(
      "[data-drop-target]"
    )) {
      if (each !== landsIn) {
        delete each.dataset.dropTarget;
      }
    }
    if (landsIn) {
      landsIn.dataset.dropTarget = "";
    }
    const line = target?.inList ? undefined : target?.line;
    indicator.hidden = !line;
    if (line) {
      const origin = email.getBoundingClientRect();
      // The line is on screen, and its offset in the email isn't, where a host
      // page scales the editor.
      const scaleX = scaleOf(origin.width, email.offsetWidth);
      const scaleY = scaleOf(origin.height, email.offsetHeight);
      indicator.style.left = `${(line.left - origin.left) / scaleX}px`;
      indicator.style.top = `${(line.y - origin.top) / scaleY}px`;
      indicator.style.width = `${line.width / scaleX}px`;
    }
  };

  /**
   * Lets go of a press. If it had become a drag, that ends, and if `drop`, what
   * it brought lands where the pointer is.
   */
  const release = (drop: boolean) => {
    const ended = press;
    const dragged = drag;
    press = undefined;
    drag = undefined;
    ended?.listeners.abort();
    if (!(ended && dragged)) {
      return;
    }
    cancelAnimationFrame(frame);
    const { grab } = ended;
    // An undo during the drag can take away the Block being dragged.
    const position =
      drop && grab.element.isConnected
        ? landing(
            grab.source,
            dragged.pointer,
            dragged.autoScroll,
            grab.element
          )?.position
        : undefined;
    dragged.ghost.remove();
    delete grab.element.dataset.dragSource;
    dragged.restoreCursor();
    showIndicator();
    const email = findPlace(root, "email");
    if (email) {
      delete email.dataset.dragging;
    }
    if (position) {
      onDrop(grab.source, position);
    }
  };

  // Every frame, because scrolling moves what's under a pointer that keeps still.
  const onFrame = (time: number) => {
    if (!(press && drag)) {
      return;
    }
    const { from, grab } = press;
    const { autoScroll, ghost, pointer } = drag;
    // An undo, or a new email, can take away what's being dragged.
    if (!grab.element.isConnected) {
      release(false);
      return;
    }
    ghost.style.translate = `${pointer.x - from.x}px ${pointer.y - from.y}px`;
    autoScroll.frame(pointer, time);
    showIndicator(landing(grab.source, pointer, autoScroll, grab.element));
    frame = requestAnimationFrame(onFrame);
  };

  /** Guards the trailing click after an Escape-cancelled drag until that pointer ends. */
  let cancelGuard: AbortController | undefined;
  const clearCancelGuard = () => {
    cancelGuard?.abort();
    cancelGuard = undefined;
  };

  const start = ({ grab, listeners }: Press, event: PointerEvent) => {
    // An undo or a new host value can disconnect the element before threshold.
    if (
      !grab.element.isConnected ||
      (grab.ghostOf && !grab.ghostOf.isConnected)
    ) {
      release(false);
      return;
    }
    try {
      // So that the drag goes on outside the editor, and even the window.
      document.body.setPointerCapture(event.pointerId);
    } catch {
      release(false);
      return;
    }
    drag = {
      // A Row's drag scrolls the Rows list too, to land in a long one.
      autoScroll: createAutoScroll(
        root.host,
        isRowSource(grab.source)
          ? (findPlace(root, "rowsItems")?.parentElement ?? undefined)
          : undefined
      ),
      ghost: createDragGhost(grab.ghostOf ?? grab.element),
      pointer: { x: event.clientX, y: event.clientY },
      restoreCursor: showGrabbingCursor(root),
    };
    // A Block or Row stays where it was, unseen, so that its text keeps its
    // editor, focus and cursor. The Add panel keeps its tile.
    if (isOnCanvas(grab.source)) {
      grab.element.dataset.dragSource = "";
    }
    const email = findPlace(root, "email");
    if (email) {
      // Which, so that only a Block's drag highlights the Columns.
      email.dataset.dragging = isRowSource(grab.source) ? "row" : "block";
    }
    const { signal } = listeners;
    // Heard first, before the editor's own places hear the key.
    window.addEventListener(
      "keydown",
      (keydown) => {
        const binding = keyHeardFirst("drag", keydown);
        if (binding) {
          claim(keydown, binding);
          release(false);
          // The button is still down, and the body still has the pointer. A
          // cancelled pointer has no release to guard.
          clearCancelGuard();
          const guard = new AbortController();
          cancelGuard = guard;
          const { pointerId } = event;
          const options = { capture: true, signal: guard.signal };
          window.addEventListener(
            "pointerup",
            (up) => {
              if (up.pointerId !== pointerId) {
                return;
              }
              clearCancelGuard();
              guardReleaseClick();
            },
            options
          );
          window.addEventListener(
            "pointercancel",
            (cancel) => {
              if (cancel.pointerId !== pointerId) {
                return;
              }
              clearCancelGuard();
            },
            options
          );
        }
      },
      { capture: true, signal }
    );
    onFrame(performance.now());
  };

  /** Heard on the root, which types each event as only an `Event`. */
  const onPointerdown = (event: Event) => {
    if (
      isReadOnly?.() ||
      press ||
      !(event instanceof PointerEvent) ||
      !event.isPrimary ||
      event.button !== 0 ||
      !(event.target instanceof Element)
    ) {
      return;
    }
    const grab = grabAt(event.target, savedRow);
    if (!grab) {
      return;
    }
    clearCancelGuard();
    const { pointerId } = event;
    const listeners = new AbortController();
    const { signal } = listeners;
    press = { from: { x: event.clientX, y: event.clientY }, grab, listeners };
    window.addEventListener(
      "pointermove",
      (move) => {
        if (move.pointerId !== pointerId || !press) {
          return;
        }
        // The button was let go where the window didn't hear it.
        if (move.buttons === 0) {
          release(false);
          return;
        }
        const pointer = { x: move.clientX, y: move.clientY };
        if (drag) {
          move.preventDefault();
          drag.pointer = pointer;
        } else if (
          Math.hypot(pointer.x - press.from.x, pointer.y - press.from.y) >
          START_DISTANCE_PX
        ) {
          start(press, move);
        }
      },
      { signal }
    );
    window.addEventListener(
      "pointerup",
      (up) => {
        if (up.pointerId !== pointerId) {
          return;
        }
        if (drag) {
          up.preventDefault();
          up.stopPropagation();
          // Where it was let go, which may be ahead of the last frame.
          drag.pointer = { x: up.clientX, y: up.clientY };
          guardReleaseClick();
        }
        release(true);
      },
      { capture: true, signal }
    );
    window.addEventListener(
      "pointercancel",
      (cancel) => {
        if (cancel.pointerId === pointerId) {
          release(false);
        }
      },
      { signal }
    );
    // The browser's own dragging of a picture or a link would take over.
    window.addEventListener(
      "dragstart",
      (dragstart) => dragstart.preventDefault(),
      { capture: true, signal }
    );
    // From the press, as a touch screen opens its menu for a long press that
    // hasn't moved yet, and then cancels the pointer.
    document.addEventListener(
      "contextmenu",
      (contextmenu) => contextmenu.preventDefault(),
      { signal }
    );
  };

  /** The scrolling containers of a file drag, found once, as they don't change during it. */
  let fileScroll: AutoScroll | undefined;

  /**
   * Where files dragged in from outside would land: only in Edit over the
   * Canvas (not over overlays, Style or Check), on a Block that takes them or
   * else between Blocks, without running auto-scroll.
   */
  const fileLanding = (
    event: DragEvent
  ): (Shown & { position: FileDropTarget }) | undefined => {
    const [target] = event.composedPath();
    let under: Element | null = null;
    if (target instanceof Element) {
      under = target;
    } else if (target instanceof Node) {
      under = target.parentElement;
    }
    const email = findPlace(root, "email");
    if (
      drag ||
      !acceptsFiles() ||
      !email ||
      !under ||
      !closestPlace(under, "workspace")
    ) {
      return undefined;
    }
    const pointer = { x: event.clientX, y: event.clientY };
    fileScroll ??= createAutoScroll(root.host);
    const landed = landing({ blockType: "image" }, pointer, fileScroll);
    const block =
      landed &&
      findPlaces(email, "block").find((each) => contains(each, pointer));
    const blockId = block?.dataset.blockId;
    if (block && blockId !== undefined && takesFiles(blockId)) {
      return { over: block, position: { blockId } };
    }
    return landed;
  };

  /** Shows where files would land, as a Block's drag does, or stops. */
  const showFileDrag = (target?: Shown) => {
    const email = findPlace(root, "email");
    if (email && target) {
      email.dataset.dragging = "block";
    } else if (email) {
      delete email.dataset.dragging;
    }
    showIndicator(target);
  };

  const staysInside = (target: EventTarget | null) =>
    target instanceof Node &&
    (root.contains(target) || root.host.contains(target));

  /**
   * Files dragged in from outside come as the browser's own drag events, which
   * pointer events don't see. Heard on their way in, before a Block's text, which
   * would take them itself. Anywhere they can't land, they're refused, so that
   * the browser doesn't open them in place of the page.
   */
  const onFileDrag = (event: DragEvent) => {
    const { dataTransfer } = event;
    if (!dataTransfer?.types.includes("Files")) {
      return;
    }
    // Leaving one child for another inside the editor keeps the cached
    // scrollers until the pointer leaves the editor.
    if (event.type === "dragleave") {
      if (staysInside(event.relatedTarget)) {
        return;
      }
      fileScroll = undefined;
      if (!drag) {
        showFileDrag();
      }
      return;
    }
    const target = fileLanding(event);
    event.preventDefault();
    dataTransfer.dropEffect = target ? "copy" : "none";
    if (event.type !== "drop") {
      if (!drag) {
        showFileDrag(target);
      }
      return;
    }
    fileScroll = undefined;
    if (!drag) {
      showFileDrag();
    }
    if (target) {
      onDropFiles([...dataTransfer.files], target.position);
    }
  };

  const presses = new AbortController();
  root.addEventListener("pointerdown", onPointerdown, {
    signal: presses.signal,
  });
  for (const type of ["dragover", "dragleave", "drop"]) {
    root.host.addEventListener(type, onFileDrag as EventListener, {
      capture: true,
      signal: presses.signal,
    });
  }

  return {
    destroy: () => {
      presses.abort();
      clearCancelGuard();
      fileScroll = undefined;
      release(false);
    },
    isDragging: () => drag !== undefined,
  };
};
