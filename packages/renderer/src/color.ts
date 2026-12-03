import {
  parseColor as parseCoreColor,
  sameColor as sameCoreColor,
} from "@mailquilt/core/internal";
import type { Rgba as CoreRgba } from "@mailquilt/core/internal";

export type Rgba = CoreRgba;

export const WHITE: Rgba = [1, 1, 1, 1];

/** A color the schema accepts, with its alpha, if it's `rgba()`. */
export const parseColor = (color: string): Rgba =>
  parseCoreColor(color) as Rgba;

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
export const sameColor = (first: string, second: string) =>
  Boolean(sameCoreColor(first, second));
