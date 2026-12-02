import { hexColor } from "@mailquilt/core/internal";

/** A color's red, green, blue and alpha, each from 0 to 1. */
export type Rgba = readonly [number, number, number, number];

export const WHITE: Rgba = [1, 1, 1, 1];

/** A color the schema accepts, with its alpha, if it's `rgba()`. */
export const parseColor = (color: string): Rgba => {
  const hex = hexColor(color) as string;
  const channel = (at: number) =>
    Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  // An alpha over 1 is drawn as 1.
  const alpha = /^rgba/iu.test(color)
    ? Math.min(Number(color.slice(color.lastIndexOf(",") + 1, -1)), 1)
    : 1;
  return [channel(1), channel(3), channel(5), alpha];
};

/** `color` drawn over `behind`, or `behind` alone where there's no color. */
export const over = (color: string | undefined, behind: Rgba): Rgba => {
  if (color === undefined) {
    return behind;
  }
  const [red, green, blue, alpha] = parseColor(color);
  // Each channel is the 8-bit value the screen draws, so the hex and the ratio
  // are of the same color.
  const mix = (channel: number, under: number) =>
    Math.round((channel * alpha + under * (1 - alpha)) * 255) / 255;
  return [mix(red, behind[0]), mix(green, behind[1]), mix(blue, behind[2]), 1];
};

/** A solid color as `#rrggbb`. */
export const hexOf = (rgba: Rgba) =>
  `#${rgba
    .slice(0, 3)
    .map((channel) =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

/**
 * A background color as MJML can paint it on nested wrappers and Outlook's
 * `bgcolor`: an `rgba()` color is mixed once over what's behind it into
 * `#rrggbb`; solid colors stay as written.
 */
export const solidBackground = (color: string, behind: Rgba) =>
  /^rgba/iu.test(color) ? hexOf(over(color, behind)) : color;

/** Whether two accepted colors draw the same RGBA channels. */
export const sameColor = (first: string, second: string) => {
  const a = parseColor(first);
  const b = parseColor(second);
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
};
