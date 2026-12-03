import * as v from "valibot";

import { hexColor, solidColorSchema } from "./value-schemas.js";

/** A color's red, green, blue and alpha, each from 0 to 1. */
export type Rgba = readonly [number, number, number, number];

/**
 * A color the schema accepts, with its alpha if it's `rgba()`.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const parseColor = (color: string): Rgba | undefined => {
  const hex = hexColor(color);
  if (hex === undefined) {
    return undefined;
  }
  const channel = (at: number) =>
    Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  // An alpha over 1 is drawn as 1.
  const alpha = /^rgba/iu.test(color)
    ? Math.min(Number(color.slice(color.lastIndexOf(",") + 1, -1)), 1)
    : 1;
  return [channel(1), channel(3), channel(5), alpha];
};

/**
 * Whether two accepted colors draw the same RGBA channels, or undefined if
 * either isn't a color the schema accepts.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const sameColor = (first: string, second: string) => {
  const a = parseColor(first);
  const b = parseColor(second);
  if (!(a && b)) {
    return;
  }
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
};

/**
 * Whether a color is solid (not `rgba()`), as two-layer button colors require.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const isSolidColor = (color: string) => v.is(solidColorSchema, color);

/** Linearizes one sRGB channel normalized to [0, 1]. */
const linear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/**
 * WCAG 2.2 relative luminance from sRGB channels normalized to [0, 1].
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const relativeLuminance = (red: number, green: number, blue: number) =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

/**
 * WCAG 2.2 contrast ratio between two relative luminances in [0, 1].
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const contrastRatio = (first: number, second: number) =>
  (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);

/** WCAG 2.2's relative luminance of a `#rrggbb` color. */
export const hexLuminance = (hex: string) => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255
  );
  return relativeLuminance(red, green, blue);
};
