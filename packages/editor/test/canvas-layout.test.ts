import type { EmailSettings } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  CANVAS_GUTTER_PX,
  createCanvasLayout,
  PHONE_LAYOUT_WIDTH,
} from "../src/canvas-layout.js";
import { PHONE_WIDTH } from "../src/top-bar.js";
import type { Device } from "../src/top-bar.js";

const makeSettings = (width = 600): EmailSettings => ({
  backgroundColor: "#ffffff",
  fontFamily: "Arial, sans-serif",
  width,
});

const noValue = (): undefined => {
  // Returns undefined implicitly for unset host/layout state.
};

const makeLayout = (
  options: {
    addOpen?: boolean;
    device?: Device;
    rowsListExpanded?: boolean;
    width?: number;
  } = {}
) => {
  const {
    addOpen = false,
    device = "desktop",
    rowsListExpanded,
    width = 600,
  } = options;
  return createCanvasLayout({
    addOpen: () => addOpen,
    device: () => device,
    rowsListExpanded: () => rowsListExpanded,
    settings: () => makeSettings(width),
  });
};

describe("canvas layout docking and thresholds", () => {
  it("docks the Add panel at 968px (email + gutters + Add width) only while open", () => {
    const open = makeLayout({ addOpen: true });
    const closed = makeLayout({ addOpen: false });

    expect([open.docksAdd(967), open.docksAdd(968)]).toStrictEqual([
      false,
      true,
    ]);
    expect(closed.docksAdd(1400)).toBe(false);
  });

  it("docks the Style panel at 1000px (email + gutters + Style width)", () => {
    const layout = makeLayout();

    expect([layout.docksStyle(999), layout.docksStyle(1000)]).toStrictEqual([
      false,
      true,
    ]);
  });

  it("docks More at exact thresholds for collapsed list (1052px), expanded list (1232px), and docked Add panel (1288px)", () => {
    const collapsed = makeLayout({ rowsListExpanded: false });
    const expanded = makeLayout({ rowsListExpanded: true });
    const withAdd = makeLayout({ addOpen: true });

    expect({
      add: [withAdd.docksMore(1287), withAdd.docksMore(1288)],
      collapsed: [collapsed.docksMore(1051), collapsed.docksMore(1052)],
      expanded: [expanded.docksMore(1231), expanded.docksMore(1232)],
    }).toStrictEqual({
      add: [false, true],
      collapsed: [false, true],
      expanded: [false, true],
    });
  });

  it("expands the Rows list automatically from 1232px, floats when user-expanded below 912px, and collapses while Add floats over the start", () => {
    const auto = makeLayout();
    const userExpanded = makeLayout({ rowsListExpanded: true });
    const floatingWithAdd = makeLayout({
      addOpen: true,
      rowsListExpanded: true,
    });

    expect([auto.shownRowsList(1231), auto.shownRowsList(1232)]).toStrictEqual([
      { expanded: false, floating: false },
      { expanded: true, floating: false },
    ]);
    expect([
      userExpanded.shownRowsList(911),
      userExpanded.shownRowsList(912),
      floatingWithAdd.shownRowsList(911),
    ]).toStrictEqual([
      { expanded: true, floating: true },
      { expanded: true, floating: false },
      { expanded: false, floating: false },
    ]);
  });

  it("clamps email width to PHONE_WIDTH in phone view and reports undefined without settings", () => {
    const phone = makeLayout({ device: "phone", width: 600 });
    const narrow = makeLayout({ device: "phone", width: 320 });
    const empty = createCanvasLayout({
      addOpen: () => true,
      device: () => "desktop",
      rowsListExpanded: noValue,
      settings: noValue,
    });

    expect(phone.canvasWidths()).toStrictEqual({
      email: PHONE_WIDTH,
      withGutters: PHONE_WIDTH + 2 * CANVAS_GUTTER_PX,
    });
    expect(narrow.canvasWidths()?.email).toBe(320);
    expect([
      empty.canvasWidths(),
      empty.docksAdd(1400),
      empty.docksMore(1400),
      empty.docksStyle(1400),
    ]).toStrictEqual([undefined, false, false, false]);
  });

  it("reports fitChanged across a docking threshold and false inside the same band", () => {
    const layout = makeLayout({ addOpen: true });

    expect([
      layout.fitChanged(967, 968),
      layout.fitChanged(968, 999),
      layout.fitChanged(999, 1000),
    ]).toStrictEqual([true, false, true]);
  });

  it("never docks Add, More, or Style below PHONE_LAYOUT_WIDTH even for narrow emails", () => {
    const narrowWithAdd = makeLayout({
      addOpen: true,
      rowsListExpanded: false,
      width: 150,
    });
    const narrowCollapsed = makeLayout({
      addOpen: false,
      rowsListExpanded: false,
      width: 150,
    });

    expect([
      narrowWithAdd.docksAdd(PHONE_LAYOUT_WIDTH - 1),
      narrowCollapsed.docksMore(PHONE_LAYOUT_WIDTH - 1),
      narrowWithAdd.docksStyle(PHONE_LAYOUT_WIDTH - 1),
    ]).toStrictEqual([false, false, false]);
    expect([
      narrowWithAdd.docksAdd(PHONE_LAYOUT_WIDTH),
      narrowCollapsed.docksMore(PHONE_LAYOUT_WIDTH),
      narrowWithAdd.docksStyle(PHONE_LAYOUT_WIDTH),
    ]).toStrictEqual([true, true, true]);
  });
});
