import type { EmailSettings } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  ADD_WIDTH_PX,
  CANVAS_GUTTER_PX,
  createCanvasLayout,
  LEFT_RAIL_DOCK_PX,
  PANEL_WIDTH_PX,
  PHONE_LAYOUT_WIDTH,
} from "../src/canvas-layout.js";
import { ROWS_LIST_WIDTH_PX } from "../src/rows-list.js";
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
  const WITH_GUTTERS = 600 + 2 * CANVAS_GUTTER_PX;

  it("docks the Add panel at email + gutters + Add width only while open", () => {
    const threshold = WITH_GUTTERS + ADD_WIDTH_PX;
    const open = makeLayout({ addOpen: true });
    const closed = makeLayout({ addOpen: false });

    expect([
      open.docksAdd(threshold - 1),
      open.docksAdd(threshold),
    ]).toStrictEqual([false, true]);
    expect(closed.docksAdd(1400)).toBe(false);
  });

  it("docks the Style panel at email + gutters + Style width", () => {
    const threshold = WITH_GUTTERS + PANEL_WIDTH_PX;
    const layout = makeLayout();

    expect([
      layout.docksStyle(threshold - 1),
      layout.docksStyle(threshold),
    ]).toStrictEqual([false, true]);
  });

  it("docks the Right Inspector at email + gutters + left rail + Inspector width", () => {
    const threshold = WITH_GUTTERS + PANEL_WIDTH_PX + LEFT_RAIL_DOCK_PX;
    const layout = makeLayout();

    expect([
      layout.docksMore(threshold - 1),
      layout.docksMore(threshold),
    ]).toStrictEqual([false, true]);
  });

  it("keeps the Rows drawer closed until opened, and floats it until space fits with the Inspector", () => {
    const auto = makeLayout();
    const userExpanded = makeLayout({ rowsListExpanded: true });
    const floatingWithAdd = makeLayout({
      addOpen: true,
      rowsListExpanded: true,
    });
    const dockRowsThreshold =
      WITH_GUTTERS + LEFT_RAIL_DOCK_PX + ROWS_LIST_WIDTH_PX + PANEL_WIDTH_PX;

    expect(auto.shownRowsList(1440)).toStrictEqual({
      expanded: false,
      floating: false,
    });
    expect([
      userExpanded.shownRowsList(dockRowsThreshold - 1),
      userExpanded.shownRowsList(dockRowsThreshold),
      floatingWithAdd.shownRowsList(dockRowsThreshold - 1),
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
    const addThreshold = WITH_GUTTERS + ADD_WIDTH_PX;
    const styleThreshold = WITH_GUTTERS + PANEL_WIDTH_PX;
    const layout = makeLayout({ addOpen: true });

    expect([
      layout.fitChanged(addThreshold - 1, addThreshold),
      layout.fitChanged(addThreshold, styleThreshold - 1),
      layout.fitChanged(styleThreshold - 1, styleThreshold),
    ]).toStrictEqual([true, false, true]);
  });

  it("never docks Add, More, or Style below PHONE_LAYOUT_WIDTH even for narrow emails", () => {
    const narrowWithAdd = makeLayout({
      addOpen: true,
      rowsListExpanded: false,
      width: 140,
    });
    const narrowCollapsed = makeLayout({
      addOpen: false,
      rowsListExpanded: false,
      width: 140,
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
