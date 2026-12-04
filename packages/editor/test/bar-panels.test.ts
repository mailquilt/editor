import { createEmail } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import { openablePopovers } from "../src/bar-controls.js";
import { createBarPanels, IN_MORE } from "../src/bar-panels.js";

const setup = () => {
  const focus = { focusWhenRendered: vi.fn<() => void>() };
  const requestUpdate = vi.fn<() => void>();
  const panels = createBarPanels({ focus, requestUpdate });
  return { focus, panels, requestUpdate };
};

describe(createBarPanels, () => {
  it("prunes per-side padding IDs for deleted targets", () => {
    const { panels } = setup();
    panels.showPaddingBySide("row-1", true);
    panels.showPaddingBySide("col-1", true);
    panels.showPaddingBySide("block-1", true);

    panels.prunePaddingBySide(new Set(["col-1", "block-2"]));
    expect([...panels.state.paddingBySide]).toStrictEqual(["col-1"]);
  });

  it("closes an in-More popover when More closes", () => {
    const { panels } = setup();
    panels.toggleMore(false);
    panels.togglePopover(`${IN_MORE}popover-padding`);
    expect(panels.state.popover).toBe(`${IN_MORE}popover-padding`);

    panels.closeMore(false);
    expect(panels.state.moreOpen).toBeFalsy();
    expect(panels.state.popover).toBeUndefined();
  });

  it("clears an open popover when it is no longer openable", () => {
    const { panels } = setup();
    panels.togglePopover("popover-thumbnail");
    expect(panels.state.popover).toBe("popover-thumbnail");

    panels.beforeUpdate(new Set(["popover-play"]));
    expect(panels.state.popover).toBeUndefined();
  });

  it("excludes disabled popovers and layout-unavailable popovers from openablePopovers", () => {
    const email = createEmail();
    const [row] = email.rows;
    const column = row?.columns[0];
    if (!(row && column)) {
      throw new Error("Expected starter row and column");
    }
    const video = {
      id: "vid-1",
      props: { alt: "", play: "below" as const },
      type: "video" as const,
    };
    const target = {
      kind: "block" as const,
      position: {
        block: video,
        column,
        columnId: column.id,
        columnIndex: 0,
        index: 0,
        row,
        rowIndex: 0,
      },
    };
    const desktop = openablePopovers(target, false, false);
    expect(desktop.has("popover-thumbnail")).toBeFalsy();
    expect(desktop.has("popover-play")).toBeTruthy();

    const phone = openablePopovers(target, true, true);
    expect(phone.has("popover-play")).toBeFalsy();
    expect(phone.has(`${IN_MORE}popover-play`)).toBeTruthy();
  });
});
