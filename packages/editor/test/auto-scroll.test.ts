import { afterEach, describe, expect, it, vi } from "vitest";

import { createAutoScroll } from "../src/auto-scroll.js";

class FakeShadowRoot {
  readonly host: FakeElement | null = null;
}

interface FakeElement {
  assignedSlot: FakeElement | null;
  getBoundingClientRect: () => {
    bottom: number;
    left: number;
    right: number;
    top: number;
  };
  getRootNode: () => object;
  parentElement: FakeElement | null;
  scrollLeft: number;
  scrollTop: number;
}

const makeElement = (overrides: Partial<FakeElement> = {}): FakeElement => ({
  assignedSlot: null,
  getBoundingClientRect: () => ({ bottom: 600, left: 0, right: 1280, top: 0 }),
  getRootNode: () => fakeDocument,
  parentElement: null,
  scrollLeft: 0,
  scrollTop: 0,
  ...overrides,
});

let fakeDocument: {
  body: FakeElement;
  documentElement: FakeElement;
  scrollingElement: FakeElement;
};

const setupViewport = (initialScrollTop: number) => {
  const html = makeElement({ scrollTop: initialScrollTop });
  const body = makeElement({ parentElement: html });
  const host = makeElement({ parentElement: body });
  fakeDocument = {
    body,
    documentElement: html,
    scrollingElement: html,
  };
  vi.stubGlobal("ShadowRoot", FakeShadowRoot);
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("getComputedStyle", () => ({
    overflowX: "visible",
    overflowY: "visible",
  }));
  vi.stubGlobal("innerHeight", 600);
  vi.stubGlobal("innerWidth", 1280);
  return { host, scroller: html };
};

describe(createAutoScroll, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clamps a late frame to a tenth of a second of scrolling instead of jumping", () => {
    const { host, scroller } = setupViewport(500);
    const autoScroll = createAutoScroll(host as unknown as Element);

    // Pointer 10px from the top of a 600px viewport: 50px into the 60px edge,
    // so scrollSpeed is -1500 * (50 / 60) = -1250 px/s.
    // First frame uses 1/60s (~20.83px).
    autoScroll.frame({ x: 640, y: 10 }, 1000);
    const afterFirst = scroller.scrollTop;
    expect(500 - afterFirst).toBeCloseTo(1250 / 60, 5);

    // 300ms gap (as after a background tab or busy main thread): clamped to
    // 0.1s -> 125px rather than 375px.
    autoScroll.frame({ x: 640, y: 10 }, 1300);
    expect(afterFirst - scroller.scrollTop).toBeCloseTo(125, 5);

    // A 16ms normal frame scrolls proportionally (1250 * 0.016 = 20px).
    const afterLate = scroller.scrollTop;
    autoScroll.frame({ x: 640, y: 10 }, 1316);
    expect(afterLate - scroller.scrollTop).toBeCloseTo(20, 5);

    // A frame timestamp earlier than the last frame does not scroll backwards.
    const afterNormal = scroller.scrollTop;
    autoScroll.frame({ x: 640, y: 10 }, 1300);
    expect(scroller.scrollTop).toBe(afterNormal);
  });
});
