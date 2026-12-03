import { describe, expect, it, vi } from "vitest";

import { createBarPanels, IN_MORE } from "../src/bar-panels.js";

const setup = () => {
  const focus = { focusWhenRendered: vi.fn<() => void>() };
  const requestUpdate = vi.fn<() => void>();
  const panels = createBarPanels({ focus, requestUpdate });
  return { focus, panels, requestUpdate };
};

describe(createBarPanels, () => {
  it("prunes and clears per-side padding IDs for deleted targets or replaced emails", () => {
    const { panels } = setup();
    panels.showPaddingBySide("row-1", true);
    panels.showPaddingBySide("col-1", true);
    panels.showPaddingBySide("block-1", true);

    panels.prunePaddingBySide(new Set(["col-1", "block-2"]));
    expect([...panels.state.paddingBySide]).toStrictEqual(["col-1"]);

    panels.clearPaddingBySide();
    expect(panels.state.paddingBySide.size).toBe(0);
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
});
