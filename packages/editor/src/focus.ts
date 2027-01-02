import {
  BAR_PLACES,
  closestPlace,
  findBlock,
  findPlace,
  findPlaces,
  findRow,
  findSelectionBar,
  isOfText,
} from "./editor-places.js";
import type { ListFocus } from "./settings-drafts.js";
import type { TextBlockView } from "./text-block-view.js";

/**
 * Where focus is, where it goes, and what scrolls into view after an update.
 * Everything else in the editor asks this module to move focus across renders,
 * while local controls may move immediate focus directly within rendered DOM.
 */

/**
 * Somewhere focus can go, by what it's on rather than by its element, so that
 * it's found again after an update replaces the element. A Block is the
 * selected one unless it's named.
 */
export type FocusTarget =
  | { on: "block" | "text"; blockId?: string }
  /**
   * A control in the Selection bar, by its `data-action` while it works. Or
   * else the button that took its place, at `index` among those that work, or
   * the next after it, or the bar's last.
   */
  | { on: "bar"; action?: string; index?: number }
  /** The first field of the open popover from the Selection bar. */
  | { on: "barPopover" }
  /** The first item of the menu from the Selection bar's chip. */
  | { on: "barMenu" }
  /**
   * In the More panel: a control by its `data-action`, or else its first
   * field or control.
   */
  | { on: "more"; action?: string }
  /** The selected Block's format bar, at its first button that works. */
  | { on: "formatBar" }
  /** The link field, with its URL selected to type over. */
  | { on: "linkField" }
  /**
   * The Add panel's search, or the picker's, or in an empty Column, where it
   * has none, its first tile.
   */
  | { on: "adding"; in: "addPanel" | "addPicker" }
  /** An empty Column's button, which opens the picker there. */
  | { on: "emptyColumn"; columnId: string }
  /** Undo or Redo in the top bar while it's enabled, or else the other. */
  | { on: "history"; action: "redo" | "undo" }
  /** The first of the layouts on an email with no Rows. */
  | { on: "startLayouts" }
  /**
   * On a phone, a control in the top bar's menu by its `data-action`, or
   * with none, or once the menu is closed, the button that opens it.
   */
  | { on: "topMenu"; action?: string }
  /**
   * On a phone, a Row in the Rows sheet: its button that moves it that way
   * while it can, or else its other one, or the Row itself, or the nearest
   * Row left if it went, or another control such as Add a Row.
   */
  | {
      on: "rowsSheet";
      rowId?: string;
      move?: "down" | "up";
      index?: number;
      action?: string;
    }
  /**
   * In the Rows list: a Row, by its ID, or its toggle or a Row's Save Row
   * button, by their `data-action`, or else the toggle.
   */
  | {
      on: "rowsList";
      rowId?: string;
      action?: "rows-save-row" | "toggle-rows";
    }
  /** The Save Row popover or phone sheet name input. */
  | { on: "saveRowInput"; select?: boolean }
  /**
   * In the Style panel: a control by its `data-action`, or else the first
   * control of its open popover.
   */
  | { on: "style"; action?: string }
  /** A part of a list field in the settings, by the list's `id`. */
  | { on: "list"; listId: string; at: ListFocus }
  /**
   * A settings field, by its `data-draft-key`, wherever it's shown: in the
   * Selection bar, a popover from it, or More.
   */
  | { on: "field"; draftKey: string }
  /** Check's Copy button, to return focus to when its failure notice closes. */
  | { on: "checkCopy" }
  /** Check's Problems panel, after an AI auto-fix resolves a Problem. */
  | { on: "checkPanel" }
  /** Top bar Ask AI toggle button. */
  | { on: "aiToggle" }
  /** AI Composer drawer prompt textarea / extract style source field. */
  | { on: "aiPrompt" }
  /** Inline Text Rewrite popover input or first preset button. */
  | { on: "aiRewrite" }
  /** A pending Visual Canvas Diff entry's Accept/Reject control (or ribbon fallback). */
  | { on: "aiDiffEntry"; entryId?: string }
  /** The Media Library modal's search input. */
  | { on: "mediaSearch" }
  /** A specific image tile inside the Media Library modal grid. */
  | { itemId: string; on: "mediaTile" }
  /** The button that opened the Media Library or host image picker, or a fallback. */
  | {
      on: "mediaOpener";
      element?: HTMLElement | undefined;
      fallback: FocusTarget;
    }
  /**
   * The floating toolbar, which keeps keyboard undo working, or in Style and
   * Check, where it isn't shown, the Mode's tab.
   */
  | { on: "emailTools" };

/** A Block or a Row, to scroll into view. */
type Shown = { blockId: string } | { rowId: string };

interface Focusable {
  focus: (options?: FocusOptions) => void;
}

interface FocusHost {
  /**
   * Made once the element is connected. It holds every place, and no shadow
   * root of its own, so its active element is the one with focus.
   */
  root: () => ShadowRoot;
  requestUpdate: () => void;
  /** The selected Block, which a target is on unless it names one. */
  selectedBlockId: () => string | undefined;
  /** A Block's text, once its editor has been made. */
  textOf: (blockId: string) => TextBlockView | undefined;
}

/**
 * Where focus goes along a toolbar's buttons, or the tabs: to either end, one
 * button either way round, or to the toolbar's one Tab stop, for Tab to leave
 * from.
 */
export type ToolbarStep = "first" | "last" | "leave" | "next" | "previous";

/**
 * The Selection bar or Studio v2 action toolbar (`phoneDock`, `marginBlockActions`,
 * `marginRowActions`) that `element` is one of the controls of, if any.
 */
const ACTION_BAR_PLACES = [
  "phoneDock",
  "marginBlockActions",
  "marginRowActions",
  ...BAR_PLACES,
] as const;

const barOf = (element: Element) => {
  const owner = closestPlace(
    element,
    "barPopover",
    "barMenu",
    "morePanel",
    ...ACTION_BAR_PLACES
  );
  return owner &&
    (ACTION_BAR_PLACES as readonly string[]).includes(owner.dataset.place ?? "")
    ? owner
    : null;
};

/**
 * The Selection bar's (or margin/phone dock's) controls that work, in order:
 * each has a `data-action`.
 */
const barControls = (bar: Element) =>
  [...bar.querySelectorAll<HTMLElement>("[data-action]")].filter(
    (control) =>
      closestPlace(
        control,
        "barPopover",
        "barMenu",
        "morePanel",
        ...ACTION_BAR_PLACES
      ) === bar &&
      !control.matches(":disabled") &&
      control.getClientRects().length > 0
  );

const firstVisible = (
  root: Element | null | undefined,
  selector: string
): HTMLElement | undefined =>
  [...(root?.querySelectorAll<HTMLElement>(selector) ?? [])].find(
    (element) => element.getClientRects().length > 0
  );

/**
 * Where a popover from the bar takes focus: its first field to type in, as a
 * color's hex field rather than its picker, which opens a dialog, or else its
 * first control, such as a switch. Disabled and hidden inputs are skipped.
 */
const popoverStart = (popover: Element | null | undefined) =>
  // What it says to start at, such as the layout a Row has.
  firstVisible(popover, "[data-start]:not(:disabled)") ??
  // Of choices, the one chosen, as Tab reaches a group of them there. A
  // control that's off can't take focus, so it's passed over.
  firstVisible(popover, 'input[type="radio"]:checked:not(:disabled)') ??
  firstVisible(
    popover,
    'input:not([type="color"], [type="checkbox"], [type="radio"], [type="hidden"], :disabled), select:not(:disabled)'
  ) ??
  firstVisible(
    popover,
    'input:not([type="color"], [type="hidden"], :disabled), button:not(:disabled, [data-action^="sheet-"])'
  ) ??
  firstVisible(popover, "button:not(:disabled)") ??
  (popover instanceof HTMLElement ? popover : undefined);

/**
 * Goes along the Selection bar's controls from `from`. In a field, only from
 * the end of its text that way, as the arrow keys move the cursor otherwise.
 */
const focusBarControl = (
  bar: Element,
  from: HTMLElement,
  step: ToolbarStep
) => {
  const barRtl = getComputedStyle(bar).direction === "rtl";
  if (
    from instanceof HTMLInputElement &&
    from.selectionStart !== null &&
    (step === "previous" || step === "next")
  ) {
    const { selectionEnd, selectionStart, value } = from;
    const inputRtl = getComputedStyle(from).direction === "rtl";
    const towardStart =
      inputRtl === barRtl ? step === "previous" : step === "next";
    const atEdge =
      selectionStart === selectionEnd &&
      selectionStart === (towardStart ? 0 : value.length);
    if (!atEdge) {
      return;
    }
  }
  const controls = barControls(bar);
  const index = controls.indexOf(from);
  const last = controls.length - 1;
  const next: Record<ToolbarStep, HTMLElement | undefined> = {
    first: controls[0],
    last: controls[last],
    leave: controls.find(({ tabIndex }) => tabIndex === 0),
    next: controls[index === last ? 0 : index + 1],
    previous: controls[index <= 0 ? last : index - 1],
  };
  const to = next[step];
  to?.focus();
  if (!(to instanceof HTMLInputElement)) {
    return;
  }
  // Into a field from one side, the cursor is at that side, ready to go on.
  // A number has no cursor to place, so it's selected, to type over.
  if (to.selectionStart === null) {
    to.select();
  } else {
    const toRtl = getComputedStyle(to).direction === "rtl";
    const fromEnd =
      step === "last" ||
      (toRtl === barRtl ? step === "previous" : step === "next");
    const at = fromEnd ? to.value.length : 0;
    to.setSelectionRange(at, at);
  }
};

/**
 * Goes along the buttons of the toolbar, or the tabs, that `from` is in, or
 * along the Selection bar's controls. Tab leaves from its one stop, wherever
 * the arrow keys got to, so Shift+Tab doesn't land back on that stop.
 */
export const focusToolbarButton = (from: Element, step: ToolbarStep) => {
  // A toolbar in a popover from the bar, such as a link's, is its own.
  const bar = closestPlace(from, "listItemTools") ? null : barOf(from);
  if (bar) {
    focusBarControl(bar, from as HTMLElement, step);
    return;
  }
  const button = from as HTMLButtonElement;
  const rowsItems = closestPlace(from, "rowsItems");
  const buttons =
    rowsItems &&
    (button.matches('[data-testid="rows-item"]') ||
      button.matches('[data-action="rows-save-row"]'))
      ? [
          ...rowsItems.querySelectorAll<HTMLButtonElement>(
            '[data-testid="rows-item"]:not(:disabled), [data-action="rows-save-row"]:not(:disabled)'
          ),
        ]
      : [
          ...(button.parentElement?.querySelectorAll<HTMLButtonElement>(
            ":scope > button:not(:disabled)"
          ) ?? []),
        ];
  const index = buttons.indexOf(button);
  if (index === -1) {
    return;
  }
  const last = buttons.length - 1;
  const next: Record<ToolbarStep, HTMLButtonElement | undefined> = {
    first: buttons[0],
    last: buttons[last],
    // Focus moves on from there once this returns.
    leave: buttons.find(({ tabIndex }) => tabIndex === 0),
    next: buttons[index === last ? 0 : index + 1],
    previous: buttons[index === 0 ? last : index - 1],
  };
  next[step]?.focus();
};

/**
 * A button on a list field item's toolbar, as the same button of that item,
 * wherever the item goes.
 */
const listToolOf = (element: Element): FocusTarget | undefined => {
  const item =
    closestPlace(element, "listItemTools") &&
    element.closest<HTMLElement>("[data-item-key]");
  const listId = item?.closest('[role="group"]')?.id;
  const { action } = (element as HTMLElement).dataset;
  if (!(item?.dataset.itemKey && listId && action)) {
    return undefined;
  }
  return {
    at: {
      control: action as Exclude<ListFocus["control"], "add">,
      item: item.dataset.itemKey,
    },
    listId,
    on: "list",
  };
};

/** A Row in the Rows list, or one of the list's buttons, by what it is. */
const rowsListTargetOf = (element: Element): FocusTarget | undefined => {
  if (!closestPlace(element, "rowsList")) {
    return undefined;
  }
  const { action, rowId, saveRowId } = (element as HTMLElement).dataset;
  if (action === "rows-save-row" && saveRowId !== undefined) {
    return { action, on: "rowsList", rowId: saveRowId };
  }
  if (rowId !== undefined) {
    return { on: "rowsList", rowId };
  }
  if (action === "toggle-rows") {
    return { action, on: "rowsList" };
  }
  return { on: "rowsList" };
};

/** In Email style: the font popover, or a style control by its `data-action`. */
const styleTargetOf = (element: Element): FocusTarget | undefined => {
  if (closestPlace(element, "stylePopover")) {
    return { on: "style" };
  }
  const { action } = (element as HTMLElement).dataset;
  return action?.startsWith("style-") && closestPlace(element, "morePanel")
    ? { action, on: "style" }
    : undefined;
};

/** On a phone: the top bar's menu or the Rows sheet, by what focus is on. */
const phoneSheetTargetOf = (element: Element): FocusTarget | undefined => {
  const { action, move } = (element as HTMLElement).dataset;
  if (closestPlace(element, "topMenu")) {
    return { action, on: "topMenu" };
  }
  const rowsSheet = closestPlace(element, "rowsSheet");
  if (!rowsSheet) {
    return;
  }
  const row = element.closest<HTMLElement>("[data-row-id]");
  if (row?.dataset.rowId !== undefined) {
    const rows = [...rowsSheet.querySelectorAll<HTMLElement>("[data-row-id]")];
    return {
      action: action === "rows-save-row" ? action : undefined,
      index: rows.indexOf(row),
      move: move === "up" || move === "down" ? move : undefined,
      on: "rowsSheet",
      rowId: row.dataset.rowId,
    };
  }
  return { action, on: "rowsSheet" };
};

/** In a list field's item toolbar, the Rows list, the Style panel, Save Row or a phone sheet. */
const listTargetOf = (element: Element): FocusTarget | undefined =>
  closestPlace(element, "saveRowPopover")
    ? { on: "saveRowInput", select: false }
    : (listToolOf(element) ??
      rowsListTargetOf(element) ??
      styleTargetOf(element) ??
      phoneSheetTargetOf(element));

const placeTargetOf = (
  element: Element,
  action: string | undefined
): FocusTarget => {
  const found = closestPlace(
    element,
    "aiRewrite",
    "aiDrawer",
    "checkPanel",
    "text",
    "block",
    "history"
  );
  switch (found?.dataset.place) {
    case "aiRewrite": {
      return { on: "aiRewrite" };
    }
    case "aiDrawer": {
      return { on: "aiPrompt" };
    }
    case "checkPanel": {
      return { on: "checkPanel" };
    }
    case "text": {
      return {
        blockId: closestPlace(element, "block")?.dataset.blockId,
        on: "text",
      };
    }
    case "history": {
      return action === "redo" || action === "undo"
        ? { action, on: "history" }
        : { on: "emailTools" };
    }
    case "block": {
      return element === found
        ? { blockId: found.dataset.blockId, on: "block" }
        : { on: "emailTools" };
    }
    default: {
      return { on: "emailTools" };
    }
  }
};

/**
 * What focus on an element in the editor is on, or else the floating toolbar.
 * In a place that belongs to the text being edited, it's on that text, which
 * stays when the place closes.
 */
const targetOf = (element: Element): FocusTarget => {
  if (closestPlace(element, "aiRewrite")) {
    return { on: "aiRewrite" };
  }
  if (isOfText(element)) {
    return { on: "text" };
  }
  const inAList = listTargetOf(element);
  if (inAList) {
    return inAList;
  }
  const { action } = (element as HTMLElement).dataset;
  if (closestPlace(element, "addPicker")) {
    return { in: "addPicker", on: "adding" };
  }
  if (closestPlace(element, "addPanel")) {
    return { in: "addPanel", on: "adding" };
  }
  const columnId =
    closestPlace(element, "addBlocks") &&
    closestPlace(element, "column")?.dataset.columnId;
  if (columnId) {
    return { columnId, on: "emptyColumn" };
  }
  // A popover from More sits inside More in the DOM, so check it first.
  if (closestPlace(element, "barPopover")) {
    return { on: "barPopover" };
  }
  if (closestPlace(element, "morePanel")) {
    return { action, on: "more" };
  }
  if (closestPlace(element, "barMenu")) {
    return { on: "barMenu" };
  }
  const bar = barOf(element);
  if (bar) {
    return {
      action,
      index: barControls(bar).indexOf(element as HTMLElement),
      on: "bar",
    };
  }
  return placeTargetOf(element, action);
};

/**
 * In the list field with the `id` `listId`: the way to add an item, an item's
 * text, or a button on its toolbar while it's enabled, or else its first that
 * is.
 */
const inList = (root: ShadowRoot, listId: string, at: ListFocus) => {
  const list = root.querySelector(`#${CSS.escape(listId)}`);
  if (at.control === "add") {
    return list?.querySelector<HTMLElement>('select, [data-action="add-item"]');
  }
  const item = list?.querySelector(`[data-item-key="${CSS.escape(at.item)}"]`);
  if (at.control === "text") {
    return item?.querySelector("input");
  }
  const tools = [
    ...(item?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ??
      []),
  ];
  return tools.find((tool) => tool.dataset.action === at.control) ?? tools[0];
};

const visibleMoreControls = (scope: Element | null | undefined) =>
  [
    ...(scope?.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"], :disabled), select:not(:disabled), button:not(:disabled)'
    ) ?? []),
  ].filter((control) => control.getClientRects().length > 0);

const liveOpener = (element: HTMLElement | undefined) =>
  element?.isConnected &&
  element.getClientRects().length > 0 &&
  !element.matches(":disabled")
    ? element
    : undefined;

export type EditorFocus = ReturnType<typeof createFocus>;

export const createFocus = ({
  requestUpdate,
  root,
  selectedBlockId,
  textOf,
}: FocusHost) => {
  /** Where focus was when the current update began. */
  let focusedBeforeUpdate: FocusTarget | undefined;
  /** Caret/selection in the Add picker's search input across an update. */
  let pickerSelection:
    | {
        direction?: "backward" | "forward" | "none";
        end: number;
        start: number;
      }
    | undefined;
  /** Set while focus goes back after an update, which selects nothing new. */
  let restoring = false;
  /** Where the update that's due is to put focus, as a change named it. */
  let focusAfterUpdate:
    | { options?: FocusOptions; target: FocusTarget }
    | undefined;
  /** What the update that's due is to scroll into view, as a change named it. */
  let revealAfterUpdate: Shown | undefined;

  const focused = () => root().activeElement;

  const blockElement = (blockId: string) => findBlock(root(), blockId);

  const rowFrame = (rowId: string) => findRow(root(), rowId);

  /** The control that takes a bar target's focus. */
  const barControl = ({
    action,
    index = 0,
  }: {
    action?: string;
    index?: number;
  }) => {
    const bar =
      findPlace(root(), "phoneDock") ??
      findPlace(root(), "marginBlockActions") ??
      findPlace(root(), "marginRowActions") ??
      findSelectionBar(root());
    const controls = bar ? barControls(bar) : [];
    const wanted =
      bar?.dataset.place === "phoneDock" && action === "chip" ? "more" : action;
    const exact = controls.find((control) => control.dataset.action === wanted);
    if (exact) {
      return exact;
    }
    if (action === "more") {
      const fab =
        findPlace(root(), "barDock")?.querySelector<HTMLElement>(
          '[data-action="more"]:not(:disabled)'
        ) ?? findPlace(root(), "inspectorToggle");
      if (fab && !fab.matches(":disabled")) {
        return fab;
      }
    }
    if (action === "field-preheader") {
      return moreControl("field-preheader");
    }
    if (controls.length > 0) {
      return controls[Math.min(index, controls.length - 1)] ?? controls[0];
    }
    if (action === "chip") {
      return moreControl(undefined);
    }
  };

  /** What takes a More panel target's focus. */
  const moreControl = (action: string | undefined) => {
    const panel = findPlace(root(), "morePanel");
    const controls = visibleMoreControls(panel);
    if (action !== undefined) {
      const exact = controls.find(
        (control) =>
          control.dataset.action === action ||
          (action === "field-preheader" &&
            control.dataset.draftKey === "email::preheader")
      );
      if (exact) {
        return exact;
      }
    }
    const bodyControls = visibleMoreControls(
      panel?.querySelector(".phone-crumbs, .more-body")
    );
    const firstBody = bodyControls.find(
      ({ dataset }) =>
        dataset.action !== "close-more" &&
        dataset.action !== "sheet-done" &&
        dataset.action !== "close-refusal"
    );
    return (
      firstBody ??
      controls.find(
        ({ dataset }) =>
          dataset.action !== "close-more" &&
          dataset.action !== "sheet-done" &&
          dataset.action !== "close-refusal" &&
          !dataset.action?.startsWith("crumb-")
      ) ??
      controls[0] ??
      (panel instanceof HTMLElement ? panel : undefined)
    );
  };

  /** Undo or Redo while it's enabled, or else the other. */
  const historyStep = (action: "redo" | "undo") => {
    const steps = [
      ...(findPlace(root(), "history")?.querySelectorAll<HTMLElement>(
        "button:not(:disabled)"
      ) ?? []),
    ];
    return steps.find((step) => step.dataset.action === action) ?? steps[0];
  };

  /**
   * The Edit workspace on desktop, or in Check, or on a phone,
   * where it isn't shown, the Mode's tab (or top menu button when Modes are hidden).
   */
  const emailTools = (): Focusable | null | undefined => {
    const toolbar =
      findPlace(root(), "emailTools") ?? findPlace(root(), "workspace");
    if (!toolbar || toolbar.closest("[hidden], [data-phone]")) {
      return (
        findPlace(root(), "modes")?.querySelector<HTMLElement>(
          '[aria-selected="true"]'
        ) ??
        findPlace(root(), "topMenuButton") ??
        (toolbar && !toolbar.closest("[hidden]")
          ? {
              focus: (options) =>
                toolbar.focus({ ...options, preventScroll: true }),
            }
          : findPlace(root(), "editor"))
      );
    }
    // Without scrolling the page to it: in a Shell whose bottom is below the
    // window, the toolbar is out of view.
    return {
      focus: (options) => toolbar.focus({ ...options, preventScroll: true }),
    };
  };

  /**
   * The Add panel's search, the picker's search or else its first tile, or an
   * empty Column's button.
   */
  const addingControl = (
    target: Extract<FocusTarget, { on: "adding" | "emptyColumn" }>
  ) => {
    if (target.on === "emptyColumn") {
      const column = findPlaces(root(), "column").find(
        ({ dataset }) => dataset.columnId === target.columnId
      );
      return column && findPlace(column, "addBlocks");
    }
    const container = findPlace(root(), target.in);
    return (
      container?.querySelector("input") ??
      container?.querySelector<HTMLElement>("button")
    );
  };

  /** A Row in the Rows list, or one of its buttons, or else its toggle (or left rail Rows button). */
  const rowsListControl = ({
    action,
    rowId,
  }: Extract<FocusTarget, { on: "rowsList" }>) => {
    const list = findPlace(root(), "rowsList");
    const items = list && findPlace(list, "rowsItems");
    if (action === "rows-save-row" && rowId !== undefined) {
      const saveButton = items?.querySelector<HTMLElement>(
        `[data-action="rows-save-row"][data-save-row-id="${CSS.escape(rowId)}"]`
      );
      if (saveButton) {
        return saveButton;
      }
    }
    const row =
      rowId === undefined
        ? undefined
        : items?.querySelector<HTMLElement>(
            `[data-row-id="${CSS.escape(rowId)}"]`
          );
    return (
      row ??
      (action === undefined
        ? undefined
        : list?.querySelector<HTMLElement>(
            `[data-action="${CSS.escape(action)}"]`
          )) ??
      list?.querySelector<HTMLElement>('[data-action="toggle-rows"]') ??
      findPlace(root(), "leftRail")?.querySelector<HTMLElement>(
        '[data-action="rail-rows"]'
      )
    );
  };

  /** On a phone, a control in the top bar's menu, or else its ⋯ button. */
  const topMenuControl = ({
    action,
  }: Extract<FocusTarget, { on: "topMenu" }>) => {
    const menu = findPlace(root(), "topMenu");
    if (menu) {
      return (
        (action === undefined
          ? undefined
          : menu.querySelector<HTMLElement>(
              `[data-action="${CSS.escape(action)}"]:not(:disabled)`
            )) ??
        menu.querySelector<HTMLElement>(
          '[data-action="rows"]:not(:disabled)'
        ) ??
        menu.querySelector<HTMLElement>(
          'button:not(:disabled):not([data-action="sheet-done"])'
        ) ??
        menu.querySelector<HTMLElement>("button:not(:disabled)") ??
        menu
      );
    }
    return findPlace(root(), "topMenuButton");
  };

  /** On a phone, a Row's button in the Rows sheet, or another control in it. */
  const rowsSheetControl = ({
    action,
    index,
    move,
    rowId,
  }: Extract<FocusTarget, { on: "rowsSheet" }>) => {
    const sheet = findPlace(root(), "rowsSheet");
    if (!sheet) {
      return;
    }
    if (rowId !== undefined) {
      const row = sheet.querySelector<HTMLElement>(
        `[data-row-id="${CSS.escape(rowId)}"]`
      );
      if (row) {
        if (action === "rows-save-row") {
          const saveButton = row.querySelector<HTMLElement>(
            '[data-action="rows-save-row"]:not(:disabled)'
          );
          if (saveButton) {
            return saveButton;
          }
        }
        const ways =
          move === undefined ? [] : [move, move === "up" ? "down" : "up"];
        return (
          ways
            .map((way) =>
              row.querySelector<HTMLElement>(
                `[data-move="${way}"]:not(:disabled)`
              )
            )
            .find(Boolean) ??
          row.querySelector<HTMLElement>('[data-action="select-row"]')
        );
      }
      const rows = [...sheet.querySelectorAll<HTMLElement>("[data-row-id]")];
      const neighbour =
        rows.length > 0
          ? rows[Math.min(index ?? 0, rows.length - 1)]
          : undefined;
      const selectNeighbour = neighbour?.querySelector<HTMLElement>(
        '[data-action="select-row"]'
      );
      if (selectNeighbour) {
        return selectNeighbour;
      }
    } else if (action !== undefined) {
      const control = sheet.querySelector<HTMLElement>(
        `[data-action="${CSS.escape(action)}"]:not(:disabled)`
      );
      if (control) {
        return control;
      }
    }
    return (
      sheet.querySelector<HTMLElement>(
        '[data-action="add-row"]:not(:disabled)'
      ) ??
      sheet.querySelector<HTMLElement>("button:not(:disabled)") ??
      sheet
    );
  };

  /** Its first item, rather than a sheet's Done, on a phone. */
  const barMenuControl = () => {
    const menu = findPlace(root(), "barMenu");
    return (
      menu?.querySelector<HTMLElement>("[role^='menuitem']:not(:disabled)") ??
      menu?.querySelector<HTMLElement>("button:not(:disabled)")
    );
  };

  /** The Save Row input (or popover container while saving disables the input). */
  const saveRowControl = (select?: boolean): Focusable | null | undefined => {
    const container = findPlace(root(), "saveRowPopover");
    const field = container?.querySelector<HTMLInputElement>(
      'input[data-action="save-row-name"]:not(:disabled)'
    );
    if (!field) {
      return container;
    }
    return {
      focus: (options) => {
        field.focus(options);
        if (select !== false) {
          field.select();
        }
      },
    };
  };

  const blockOrTextControl = (
    target: Extract<FocusTarget, { on: "block" | "text" }>
  ) => {
    const blockId = target.blockId ?? selectedBlockId();
    if (blockId === undefined) {
      return;
    }
    return target.on === "text" ? textOf(blockId) : blockElement(blockId);
  };

  const mediaSearchControl = () =>
    findPlace(root(), "mediaLibrary")?.querySelector<HTMLElement>(
      '[data-action="media-search"]'
    ) ?? findPlace(root(), "mediaLibrary");

  const mediaControl = (
    target: Extract<FocusTarget, { on: "mediaSearch" | "mediaTile" }>
  ) =>
    target.on === "mediaTile"
      ? (findPlace(root(), "mediaLibrary")?.querySelector<HTMLElement>(
          `[data-media-id="${CSS.escape(target.itemId)}"]`
        ) ?? mediaSearchControl())
      : mediaSearchControl();
  const aiDiffControl = (entryId?: string): Focusable | null | undefined => {
    if (entryId !== undefined) {
      const entryButton = root().querySelector<HTMLElement>(
        `[data-ai-entry-id="${CSS.escape(entryId)}"] [data-action="ai-accept-entry"]:not(:disabled)`
      );
      if (entryButton) {
        return entryButton;
      }
    }
    return (
      root().querySelector<HTMLElement>(
        '[data-action="ai-accept-entry"]:not(:disabled)'
      ) ??
      findPlace(root(), "aiDiffBar")?.querySelector<HTMLElement>(
        '[data-action="ai-accept-all"]:not(:disabled)'
      ) ??
      findPlace(root(), "aiDrawer")?.querySelector<HTMLElement>(
        '[data-action="ai-prompt"]:not(:disabled)'
      )
    );
  };

  const aiOrCheckControl = (
    target: FocusTarget
  ): Focusable | null | undefined => {
    switch (target.on) {
      case "checkCopy": {
        return findPlace(root(), "checkCopy");
      }
      case "checkPanel": {
        const panel = findPlace(root(), "checkPanel");
        return (
          panel?.querySelector<HTMLElement>(
            'button:not(:disabled):not([aria-disabled="true"])'
          ) ?? panel
        );
      }
      case "aiToggle": {
        return findPlace(root(), "aiToggle");
      }
      case "aiPrompt": {
        const drawer = findPlace(root(), "aiDrawer");
        return (
          drawer?.querySelector<HTMLElement>(
            '[data-action="ai-prompt"]:not(:disabled)'
          ) ?? drawer
        );
      }
      case "aiRewrite": {
        const pop = findPlace(root(), "aiRewrite");
        return (
          pop?.querySelector<HTMLElement>(
            '[data-action="ai-rewrite-input"]:not(:disabled), button:not(:disabled)'
          ) ?? pop
        );
      }
      case "aiDiffEntry": {
        return aiDiffControl(target.entryId);
      }
      default: {
        return undefined;
      }
    }
  };

  /** What takes focus for a target, if it's there. */
  const focusableFor = (target: FocusTarget): Focusable | null | undefined => {
    switch (target.on) {
      case "block":
      case "text": {
        return blockOrTextControl(target);
      }
      case "bar": {
        return barControl(target);
      }
      case "barPopover": {
        return popoverStart(findPlace(root(), "barPopover"));
      }
      case "barMenu": {
        return barMenuControl();
      }
      case "more": {
        return moreControl(target.action);
      }
      case "formatBar": {
        return findPlace(root(), "formatBar")?.querySelector<HTMLElement>(
          ":scope > button:not(:disabled)"
        );
      }
      case "linkField": {
        const field = findPlace(root(), "linkField")?.querySelector("input");
        return (
          field && {
            focus: (options) => {
              field.focus(options);
              field.select();
            },
          }
        );
      }
      case "adding":
      case "emptyColumn": {
        return addingControl(target);
      }
      case "history": {
        return historyStep(target.action);
      }
      case "mediaSearch":
      case "mediaTile": {
        return mediaControl(target);
      }
      case "emailTools": {
        return emailTools();
      }
      case "saveRowInput": {
        return saveRowControl(target.select);
      }

      default: {
        return aiOrCheckControl(target);
      }
    }
  };

  /**
   * In Email style (inside the Email Inspector): a control by its `data-action`,
   * or else the search field its open font popover starts in.
   */
  const styleControl = (
    action: string | undefined
  ): Focusable | null | undefined => {
    if (action !== undefined) {
      return findPlace(root(), "morePanel")?.querySelector<HTMLElement>(
        `[data-action="${CSS.escape(action)}"]:not(:disabled)`
      );
    }
    const field = findPlace(
      root(),
      "stylePopover"
    )?.querySelector<HTMLInputElement>("input[data-start]");
    return (
      field && {
        focus: (options) => {
          field.focus(options);
          field.select();
        },
      }
    );
  };

  /**
   * What takes focus for a target, or else for the nearest one that's there:
   * a Block's text gives way to the Block itself, and a control in the More
   * panel, once it's closed, to the bar's More button.
   */
  const find = (target: FocusTarget): Focusable | undefined => {
    let found: Focusable | null | undefined;
    if (target.on === "mediaOpener") {
      return liveOpener(target.element) ?? find(target.fallback);
    }
    if (target.on === "list") {
      found = inList(root(), target.listId, target.at);
    } else if (target.on === "rowsList") {
      found = rowsListControl(target);
    } else if (target.on === "rowsSheet") {
      found = rowsSheetControl(target);
    } else if (target.on === "topMenu") {
      found = topMenuControl(target);
    } else if (target.on === "style") {
      found = styleControl(target.action);
    } else if (target.on === "startLayouts") {
      found = findPlace(root(), "startLayouts")?.querySelector("button");
    } else if (target.on === "field") {
      // A list field's items are keyed after it, so its first item.
      const key = CSS.escape(target.draftKey);
      found = root().querySelector<HTMLElement>(
        `[data-draft-key="${key}"], [data-draft-key^="${key}:"]`
      );
    } else {
      found = focusableFor(target);
    }
    if (found) {
      return found;
    }
    if (target.on === "barMenu") {
      return find({ action: "chip", on: "bar" });
    }
    if (target.on === "more" || target.on === "field") {
      return target.on === "field"
        ? find({ on: "more" })
        : find({ action: "more", on: "bar" });
    }
    if (target.on === "text") {
      return find({ blockId: target.blockId, on: "block" });
    }
    return undefined;
  };

  /** The topmost open modal sheet on a phone, if one is open. */
  const topmostSheet = () =>
    [...root().querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1);

  /**
   * Once the next update has rendered a Block's or Row's tools. Focus alone
   * doesn't scroll to it: a Block keeps focus if its neighbour is what moves in
   * the DOM, and focusing its text doesn't scroll.
   */
  const revealWhenRendered = (target: Shown) => {
    revealAfterUpdate = target;
    requestUpdate();
  };

  const reveal = (target: Shown) => {
    // Where the page scrolls around a Shell, which scrolls too, the Selection
    // bar keeps to the Shell's top and the page can take it out of sight. It
    // comes first, so the Block or Row wins where both don't fit, and at once,
    // as a page that scrolls smoothly would otherwise go only to the second.
    (
      findPlace(root(), "barDock") ??
      findPlace(root(), "morePanel")?.firstElementChild
    )?.scrollIntoView({
      behavior: "instant",
      block: "nearest",
    });
    if ("rowId" in target) {
      rowFrame(target.rowId)?.scrollIntoView({ block: "nearest" });
      return;
    }
    blockElement(target.blockId)?.scrollIntoView({ block: "nearest" });
  };

  const restoreFocus = (
    target: FocusTarget,
    savedPickerSelection: typeof pickerSelection
  ) => {
    restoring = true;
    const sheet = topmostSheet();
    find(target)?.focus();
    const landed = focused();
    const usable = landed && !landed.matches(":disabled");
    if (sheet) {
      if (!(usable && sheet.contains(landed))) {
        (
          sheet.querySelector<HTMLElement>(
            'input:not(:disabled), select:not(:disabled), button:not(:disabled):not([data-action^="sheet-"], [data-action="close-refusal"])'
          ) ??
          sheet.querySelector<HTMLElement>("button:not(:disabled)") ??
          sheet
        ).focus();
      }
    } else if (!usable) {
      focusableFor({ on: "emailTools" })?.focus();
    }
    const restored = focused();
    if (
      target.on === "adding" &&
      target.in === "addPicker" &&
      savedPickerSelection &&
      restored instanceof HTMLInputElement &&
      restored.selectionStart !== null
    ) {
      restored.setSelectionRange(
        savedPickerSelection.start,
        savedPickerSelection.end,
        savedPickerSelection.direction
      );
    }
    restoring = false;
  };

  return {
    /**
     * After an update: focus goes where a change named, if it's there. Otherwise a
     * change can remove the element with focus, or disable it. Focus stays on
     * what it was on, such as a Block that moved, or the same tool of a Row that
     * moved. Otherwise the floating toolbar takes it, so it stays in the editor,
     * where undo still works, and a key that activated a button does nothing
     * when it's pressed again or held down. Then what a change named scrolls
     * into view. What focus asks for on the way waits for the next update.
     */
    afterUpdate() {
      const target = focusedBeforeUpdate;
      focusedBeforeUpdate = undefined;
      const savedPickerSelection = pickerSelection;
      pickerSelection = undefined;
      const named = focusAfterUpdate;
      focusAfterUpdate = undefined;
      const shown = revealAfterUpdate;
      revealAfterUpdate = undefined;
      const found = named && find(named.target);
      const element = focused();
      // Leave focus untouched when the user is interacting with a host-slotted
      // light-DOM control inside the editor (e.g. `slot="inspector-end"`).
      const { host } = root();
      const docActive = host.ownerDocument.activeElement;
      const inLightDomSlot =
        !element &&
        docActive instanceof Element &&
        docActive !== host &&
        host.contains(docActive);
      if (found) {
        found.focus(named.options);
      } else if (
        target &&
        !inLightDomSlot &&
        (!element || element.matches(":disabled"))
      ) {
        restoreFocus(target, savedPickerSelection);
      }
      if (shown) {
        reveal(shown);
      }
    },

    /** What focus is on now, to come back to, if it's in the editor. */
    current(): FocusTarget | undefined {
      const element = focused();
      return element ? targetOf(element) : undefined;
    },

    /** Before an update: notes where focus is. */
    beforeUpdate() {
      const element = focused();
      focusedBeforeUpdate = element ? targetOf(element) : undefined;
      pickerSelection =
        element instanceof HTMLInputElement &&
        closestPlace(element, "addPicker") &&
        element.selectionStart !== null
          ? {
              direction: element.selectionDirection ?? undefined,
              end: element.selectionEnd ?? element.selectionStart,
              start: element.selectionStart,
            }
          : undefined;
    },

    /** Moves focus to a target, or the nearest one that's there. */
    focus(target: FocusTarget, options?: FocusOptions) {
      const element = find(target);
      if (!element) {
        return false;
      }
      element.focus(options);
      return true;
    },

    /**
     * Whether focus is in the editor but not in a Block's text, such as on a
     * control, the link field or a Block itself.
     */
    get focusIsOutsideText() {
      const element = focused();
      return element !== null && !closestPlace(element, "text");
    },

    /**
     * For a target that the next update will render. The update moves focus there
     * itself, so focus doesn't stop on the way, such as on the floating toolbar
     * when the element with focus is removed.
     */
    focusWhenRendered(target: FocusTarget, options?: FocusOptions) {
      focusAfterUpdate = { options, target };
      requestUpdate();
    },

    /** The element in the editor with focus, if any. */
    focused,

    /** Whether focus is going back after an update, rather than moving. */
    get restoring() {
      return restoring;
    },

    revealBlock: (blockId: string) => revealWhenRendered({ blockId }),

    revealRow: (rowId: string) => revealWhenRendered({ rowId }),
  };
};

const EDITOR_TAG_NAMES = new Set(["MAILQUILT-EDITOR", "MAILQUILT-SHELL"]);
const FORM_CONTROL_TAGS = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA"]);

const isEditorHost = (node: unknown): boolean => {
  if (!node || typeof node !== "object") {
    return false;
  }
  const { tagName } = node as { tagName?: unknown };
  return (
    typeof tagName === "string" && EDITOR_TAG_NAMES.has(tagName.toUpperCase())
  );
};

/**
 * Returns `true` when `event` originated inside a `<mailquilt-editor>` or
 * `<mailquilt-shell>` element (including its Shadow DOM, nested shadow roots,
 * and slotted light-DOM controls).
 *
 * Checks `event.composedPath()` first and falls back to walking `event.target`
 * through `parentNode` and `ShadowRoot.host` links so non-composed and
 * synthetic events dispatched inside an editor shadow tree are also detected.
 * Events targeting elements outside the editor (such as clicks outside while
 * focus was previously inside) return `false`.
 */
export const isEventInsideEditor = (event: Event): boolean => {
  if (typeof event.composedPath === "function") {
    for (const node of event.composedPath()) {
      if (isEditorHost(node)) {
        return true;
      }
    }
  }
  let current: unknown = event.target;
  while (current && typeof current === "object") {
    if (isEditorHost(current)) {
      return true;
    }
    const asNode = current as { host?: unknown; parentNode?: unknown };
    current = asNode.parentNode ?? asNode.host;
  }
  return false;
};

const computedStyleOf = (element: Element): CSSStyleDeclaration | undefined =>
  typeof getComputedStyle === "function"
    ? getComputedStyle(element)
    : undefined;

const isSubtreeHidden = (element: Element): boolean => {
  if (
    element.hasAttribute("hidden") ||
    element.hasAttribute("inert") ||
    element.getAttribute("aria-hidden") === "true"
  ) {
    return true;
  }
  if (
    element.tagName.toUpperCase() === "DIALOG" &&
    !element.hasAttribute("open")
  ) {
    return true;
  }
  const style = computedStyleOf(element);
  return style?.display === "none";
};

const ALWAYS_TABBABLE_TAGS = new Set([
  "BUTTON",
  "IFRAME",
  "INPUT",
  "SELECT",
  "TEXTAREA",
]);

const isFirstSummaryOfDetails = (element: Element): boolean => {
  const parent = element.parentElement;
  if (!parent || parent.tagName.toUpperCase() !== "DETAILS") {
    return false;
  }
  for (const child of parent.children) {
    if (child.tagName.toUpperCase() === "SUMMARY") {
      return child === element;
    }
  }
  return false;
};

const isElementDisabled = (
  element: Element,
  inDisabledFieldset: boolean
): boolean => {
  const tag = element.tagName.toUpperCase();
  if (
    FORM_CONTROL_TAGS.has(tag) &&
    (inDisabledFieldset || element.hasAttribute("disabled"))
  ) {
    return true;
  }
  try {
    return element.matches(":disabled");
  } catch {
    return false;
  }
};

const isNativeFocusable = (tag: string, element: Element): boolean => {
  if (ALWAYS_TABBABLE_TAGS.has(tag)) {
    return true;
  }
  if (tag === "SUMMARY") {
    return isFirstSummaryOfDetails(element);
  }
  if ((tag === "A" || tag === "AREA") && element.hasAttribute("href")) {
    return true;
  }
  const contentEditable = element.getAttribute("contenteditable");
  if (contentEditable === null) {
    return false;
  }
  const normalized = contentEditable.toLowerCase();
  return (
    normalized === "" ||
    normalized === "true" ||
    normalized === "plaintext-only"
  );
};

const isTabbableElement = (
  element: Element,
  inDisabledFieldset: boolean
): boolean => {
  if (isElementDisabled(element, inDisabledFieldset)) {
    return false;
  }
  const tag = element.tagName.toUpperCase();
  if (
    tag === "INPUT" &&
    element.getAttribute("type")?.toLowerCase() === "hidden"
  ) {
    return false;
  }
  if (element.hasAttribute("tabindex")) {
    const raw = element.getAttribute("tabindex")?.trim() ?? "";
    if (raw === "") {
      return false;
    }
    const parsed = Math.trunc(Number(raw));
    return Number.isFinite(parsed) && parsed >= 0;
  }
  return isNativeFocusable(tag, element);
};

const isElementVisible = (element: Element, hasLayout: boolean): boolean => {
  const style = computedStyleOf(element);
  if (style?.visibility === "hidden" || style?.visibility === "collapse") {
    return false;
  }
  if (hasLayout && element.getClientRects().length === 0) {
    return false;
  }
  return true;
};

const collectFocusableElements = (
  root: ShadowRoot | Element,
  hasLayout: boolean,
  visited: Set<Element>,
  result: HTMLElement[],
  inDisabledFieldset = false
) => {
  const visitChildren = (
    children: HTMLCollection | readonly Element[],
    fieldsetDisabled: boolean
  ) => {
    for (const child of children) {
      visit(child, fieldsetDisabled);
    }
  };

  const visit = (element: Element, fieldsetDisabled: boolean) => {
    if (visited.has(element)) {
      return;
    }
    visited.add(element);
    const tag = element.tagName.toUpperCase();
    if (tag === "SLOT") {
      const slot = element as HTMLSlotElement;
      const assigned =
        typeof slot.assignedElements === "function"
          ? slot.assignedElements({ flatten: true })
          : [];
      visitChildren(
        assigned.length > 0 ? assigned : slot.children,
        fieldsetDisabled
      );
      return;
    }
    if (isSubtreeHidden(element)) {
      return;
    }
    if (
      isTabbableElement(element, fieldsetDisabled) &&
      isElementVisible(element, hasLayout) &&
      typeof (element as HTMLElement).focus === "function"
    ) {
      result.push(element as HTMLElement);
    }
    const nextFieldsetDisabled =
      fieldsetDisabled ||
      (tag === "FIELDSET" && element.hasAttribute("disabled"));
    if (tag === "DETAILS" && !element.hasAttribute("open")) {
      const summary = [...element.children].find(
        (child) => child.tagName.toUpperCase() === "SUMMARY"
      );
      if (summary) {
        visit(summary, nextFieldsetDisabled);
      }
      return;
    }
    if (element.shadowRoot) {
      visitChildren(element.shadowRoot.children, nextFieldsetDisabled);
      return;
    }
    if (tag === "FIELDSET" && element.hasAttribute("disabled")) {
      const firstLegend = [...element.children].find(
        (child) => child.tagName.toUpperCase() === "LEGEND"
      );
      for (const child of element.children) {
        visit(child, child === firstLegend ? fieldsetDisabled : true);
      }
      return;
    }
    visitChildren(element.children, nextFieldsetDisabled);
  };

  visitChildren(root.children, inDisabledFieldset);
};

const isModalDialog = (element: Element): boolean => {
  if (
    element.tagName.toUpperCase() !== "DIALOG" ||
    !element.hasAttribute("open")
  ) {
    return false;
  }
  try {
    return element.matches(":modal");
  } catch {
    return false;
  }
};

const findTopModalDialog = (
  root: ShadowRoot | Element
): HTMLElement | undefined => {
  const visited = new Set<Element>();
  let topModal: HTMLElement | undefined;

  const visitChildren = (children: HTMLCollection | readonly Element[]) => {
    for (const child of children) {
      visit(child);
    }
  };

  const visit = (element: Element) => {
    if (visited.has(element)) {
      return;
    }
    visited.add(element);
    const tag = element.tagName.toUpperCase();
    if (tag === "SLOT") {
      const slot = element as HTMLSlotElement;
      const assigned =
        typeof slot.assignedElements === "function"
          ? slot.assignedElements({ flatten: true })
          : [];
      visitChildren(assigned.length > 0 ? assigned : slot.children);
      return;
    }
    if (isSubtreeHidden(element)) {
      return;
    }
    if (isModalDialog(element)) {
      topModal = element as HTMLElement;
    }
    if (element.shadowRoot) {
      visitChildren(element.shadowRoot.children);
      return;
    }
    visitChildren(element.children);
  };

  visitChildren(root.children);
  return topModal;
};

const hasFocus = (
  ownerDoc: Document | undefined,
  candidate: HTMLElement
): boolean => {
  let current: Element | null | undefined = ownerDoc?.activeElement;
  while (current) {
    if (current === candidate) {
      return true;
    }
    current = current.shadowRoot?.activeElement;
  }
  return false;
};

/**
 * Focuses the first or last visible, enabled, tabbable control inside `root`
 * (descending through nested shadow roots and assigned `<slot>` elements).
 * When an open modal `<dialog>` is present inside `root`, scopes traversal to
 * the topmost open modal dialog. Verifies focus actually moved to a candidate
 * and returns `false` if none accepts focus.
 */
export const focusBoundaryElement = (
  root: ShadowRoot | Element,
  edge: "first" | "last"
): boolean => {
  const ownerDoc =
    "ownerDocument" in root && root.ownerDocument
      ? root.ownerDocument
      : (root as ShadowRoot).host?.ownerDocument;
  const hasLayout = Boolean(
    ownerDoc?.documentElement &&
    ownerDoc.documentElement.getClientRects().length > 0
  );
  const scope = findTopModalDialog(root) ?? root;
  const focusables: HTMLElement[] = [];
  collectFocusableElements(scope, hasLayout, new Set(), focusables);
  const start = edge === "first" ? 0 : focusables.length - 1;
  const step = edge === "first" ? 1 : -1;
  for (let i = start; i >= 0 && i < focusables.length; i += step) {
    const candidate = focusables[i];
    if (!candidate) {
      continue;
    }
    candidate.focus();
    if (hasFocus(ownerDoc, candidate)) {
      return true;
    }
  }
  return false;
};
