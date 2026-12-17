import { describe, expect, it, vi } from "vitest";

import { createSelection } from "../src/selection.js";

describe(createSelection, () => {
  it("cancels pending focus-sync timers when cleared on disconnect", async () => {
    vi.useFakeTimers();
    try {
      const requestUpdate = vi.fn<() => void>();
      const selection = createSelection({
        focus: {
          focusWhenRendered: vi.fn<() => void>(),
          focused: () => null,
          restoring: false,
          revealBlock: vi.fn<() => void>(),
        },
        hasDocumentFocus: () => true,
        onSelect: vi.fn<() => void>(),
        requestUpdate,
        textOf: () => {},
      });

      selection.onTextFocus("block-1");
      requestUpdate.mockClear();

      selection.onBlockFocusout();
      selection.onWindowFocus();
      selection.clear();

      await vi.advanceTimersByTimeAsync(10);
      expect(requestUpdate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears editingText when selecting another Block, while onTextFocus enables it", () => {
    const selection = createSelection({
      focus: {
        focusWhenRendered: vi.fn<() => void>(),
        focused: () => null,
        restoring: false,
        revealBlock: vi.fn<() => void>(),
      },
      hasDocumentFocus: () => true,
      onSelect: vi.fn<() => void>(),
      requestUpdate: vi.fn<() => void>(),
      textOf: () => {},
    });

    selection.onTextFocus("block-1");
    expect(selection.blockId).toBe("block-1");
    expect(selection.editingText).toBe(true);

    selection.select({ blockId: "block-2" });
    expect(selection.blockId).toBe("block-2");
    expect(selection.editingText).toBe(false);

    selection.onTextFocus("block-2");
    expect(selection.editingText).toBe(true);
  });

  it("clears editingText via exitTextEditing() without dropping selection", () => {
    const requestUpdate = vi.fn<() => void>();
    const selection = createSelection({
      focus: {
        focusWhenRendered: vi.fn<() => void>(),
        focused: () => null,
        restoring: false,
        revealBlock: vi.fn<() => void>(),
      },
      hasDocumentFocus: () => true,
      onSelect: vi.fn<() => void>(),
      requestUpdate,
      textOf: () => {},
    });

    selection.onTextFocus("block-1");
    requestUpdate.mockClear();

    selection.exitTextEditing();
    expect(selection.blockId).toBe("block-1");
    expect(selection.editingText).toBe(false);
    expect(requestUpdate).toHaveBeenCalledOnce();

    selection.exitTextEditing();
    expect(requestUpdate).toHaveBeenCalledOnce();
  });
});
