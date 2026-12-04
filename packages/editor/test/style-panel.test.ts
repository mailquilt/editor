import { describe, expect, it, vi } from "vitest";

import {
  cornerChoices,
  createStylePanel,
  settingAction,
} from "../src/style-panel.js";

describe(cornerChoices, () => {
  it("keeps the three presets when corners are unset or match a preset", () => {
    expect(cornerChoices(undefined).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
    expect(cornerChoices(0).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
    expect(cornerChoices(8).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
    expect(cornerChoices(100).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
  });

  it("adds a fourth custom choice with a preview capped at 8px for any other radius", () => {
    expect(cornerChoices(12)).toStrictEqual([
      { drawn: 0, label: "style.square", radius: 0 },
      { drawn: 4, label: "style.rounded", radius: 8 },
      { drawn: 8, label: "style.pill", radius: 100 },
      { custom: true, drawn: 6, label: undefined, radius: 12 },
    ]);
    expect(cornerChoices(3).at(-1)).toStrictEqual({
      custom: true,
      drawn: 2,
      label: undefined,
      radius: 3,
    });
    expect(cornerChoices(1).at(-1)).toStrictEqual({
      custom: true,
      drawn: 1,
      label: undefined,
      radius: 1,
    });
    expect(cornerChoices(20).at(-1)).toStrictEqual({
      custom: true,
      drawn: 8,
      label: undefined,
      radius: 20,
    });
  });
});

describe(settingAction, () => {
  it("focuses the matching corner radio, including a custom value, or Square when unset", () => {
    expect(settingAction("buttonBorderRadius", undefined)).toBe(
      "style-corner-0"
    );
    expect(settingAction("buttonBorderRadius", 8)).toBe("style-corner-8");
    expect(settingAction("buttonBorderRadius", 12)).toBe("style-corner-12");
    expect(settingAction("textColor", "#112233")).toBe("style-textColor");
  });
});

const FakeInput = () => {
  // Minimal constructor stub for instanceof checks in Node.
};

const noop = () => {
  // Intentional no-op.
};

const none = (): undefined => {
  // Intentional no-op returning undefined.
};

describe("Style panel sync", () => {
  it("defers closing a popover in sync() when its anchor is missing instead of updating synchronously", async () => {
    vi.stubGlobal("HTMLInputElement", FakeInput);
    vi.stubGlobal("window", { innerHeight: 800 });
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("getComputedStyle", () => ({
      getPropertyValue: () => "52px",
    }));
    try {
      const requestUpdate = vi.fn<() => void>();
      const panel = createStylePanel({
        apply: none,
        focus: { focusWhenRendered: noop },
        fonts: () => [],
        requestUpdate,
        text: (id) => id,
        webFonts: { load: none, retry: none },
      });

      const doc = {
        kind: "blocks" as const,
        rows: [],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, sans-serif",
          language: "en",
          width: 600,
        },
        version: 4,
      };
      const template = panel.render({
        device: "desktop",
        email: doc,
        floating: false,
        phone: undefined,
        selected: undefined,
      });
      const findClick = (
        value: unknown
      ): ((e: unknown) => void) | undefined => {
        if (
          typeof value === "function" &&
          value.toString().includes("toggle(")
        ) {
          return value as (e: unknown) => void;
        }
        if (Array.isArray(value)) {
          for (const item of value) {
            const found = findClick(item);
            if (found) {
              return found;
            }
          }
        } else if (value && typeof value === "object" && "values" in value) {
          return findClick((value as { values: unknown[] }).values);
        }
        return undefined;
      };
      const onClick = findClick(template);
      expect(onClick).toBeDefined();
      onClick?.({
        currentTarget: {
          closest: () => ({
            getBoundingClientRect: () => ({
              bottom: 800,
              height: 800,
              left: 0,
              right: 320,
              top: 0,
              width: 320,
            }),
          }),
          getBoundingClientRect: () => ({
            bottom: 140,
            height: 40,
            left: 0,
            right: 300,
            top: 100,
            width: 300,
          }),
          getRootNode: () => ({ activeElement: null }),
        },
      });
      expect(panel.popoverOpen).toBeTruthy();
      requestUpdate.mockClear();

      const emptyBody = { querySelector: () => null };
      const fakeRoot = {
        querySelector: (selector: string) =>
          selector.includes("styleBody") ? emptyBody : null,
      } as unknown as ParentNode;

      panel.sync(fakeRoot);
      // Must not call requestUpdate() synchronously inside updated().
      expect(requestUpdate).toHaveBeenCalledTimes(0);

      await Promise.resolve();
      expect(panel.popoverOpen).toBeFalsy();
      expect(requestUpdate).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
