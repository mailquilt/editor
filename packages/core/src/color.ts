/** Linearizes one sRGB channel normalized to [0, 1]. */
const linear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/**
 * WCAG 2.2 relative luminance from sRGB channels normalized to [0, 1].
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const relativeLuminance = (red: number, green: number, blue: number) =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

/** WCAG 2.2's relative luminance of a `#rrggbb` color. */
export const hexLuminance = (hex: string) => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255
  );
  return relativeLuminance(red, green, blue);
};
