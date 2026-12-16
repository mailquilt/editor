import { closestPlace } from "./editor-places.js";

/** A point in the window, as a pointer event gives it. */
export interface Point {
  x: number;
  y: number;
}

/** Whether a point in the window is over an element or a box, or within `margin` of it. */
export const contains = (
  area: Element | DOMRect,
  { x, y }: Point,
  margin = 0
) => {
  const { bottom, left, right, top } =
    area instanceof Element ? area.getBoundingClientRect() : area;
  return (
    x >= left - margin &&
    x <= right + margin &&
    y >= top - margin &&
    y <= bottom + margin
  );
};

/** Lengths this close are the same, as one is rounded and the other isn't. */
const ROUNDING_PX = 1;

/** How much the host page scales a length, such as with a CSS transform. */
export const scaleOf = (onScreen: number, laidOut: number) =>
  Number.isFinite(onScreen) &&
  Number.isFinite(laidOut) &&
  onScreen > 0 &&
  laidOut > 0 &&
  Math.abs(onScreen - laidOut) > ROUNDING_PX
    ? onScreen / laidOut
    : 1;

/**
 * `root` and each shadow root around it, up to the page. What the page has, such
 * as a scroll event or a style sheet, doesn't reach inside them.
 */
export const shadowRootsUpFrom = (root: ShadowRoot) => {
  const roots: ShadowRoot[] = [];
  for (
    let node: Node = root;
    node instanceof ShadowRoot;
    node = node.host.getRootNode()
  ) {
    roots.push(node);
  }
  return roots;
};

const CLIPPING_OVERFLOW = new Set(["auto", "clip", "hidden", "scroll"]);

const parentAcrossShadow = (node: Node): Element | null => {
  if (
    typeof Element !== "undefined" &&
    node instanceof Element &&
    node.parentElement
  ) {
    return node.parentElement;
  }
  const root =
    typeof node.getRootNode === "function" ? node.getRootNode() : null;
  if (typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot) {
    return root.host;
  }
  return null;
};

const clippingBottom = (anchor: Element, initialBottom: number): number => {
  if (
    typeof document === "undefined" ||
    typeof getComputedStyle !== "function"
  ) {
    return initialBottom;
  }
  let bottom = initialBottom;
  let ancestor = parentAcrossShadow(anchor);
  while (
    ancestor &&
    ancestor !== document.documentElement &&
    ancestor !== document.body
  ) {
    if (CLIPPING_OVERFLOW.has(getComputedStyle(ancestor).overflowY)) {
      const rect = ancestor.getBoundingClientRect();
      if (rect.height > 0) {
        bottom = Math.min(bottom, rect.bottom);
      }
    }
    ancestor = parentAcrossShadow(ancestor);
  }
  return bottom;
};

/**
 * The room a popover has: the editor, which clips it, below its top bar, which
 * stays in sight as the page scrolls, and in the window.
 */
export const roomFor = (anchor: Element, scale = 1) => {
  const editorEl = closestPlace(anchor, "editor");
  const editor = editorEl?.getBoundingClientRect();
  const topBarBottom =
    typeof editorEl?.querySelector === "function"
      ? editorEl.querySelector(".top-bar")?.getBoundingClientRect().bottom
      : undefined;
  // Such as "52px".
  const topBar = Number(
    getComputedStyle(anchor)
      .getPropertyValue("--_mq-top-bar-height")
      .trim()
      .slice(0, -2)
  );
  const top =
    topBarBottom !== undefined && topBarBottom > 0
      ? Math.max(topBarBottom, 0)
      : Math.max(editor?.top ?? 0, 0) + (topBar || 0) * scale;
  const baseBottom = Math.min(editor?.bottom ?? innerHeight, innerHeight);
  return {
    bottom: clippingBottom(anchor, baseBottom),
    top,
  };
};
