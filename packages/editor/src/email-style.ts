import type { Block, EmailStyle } from "@mailquilt/core";
import {
  blockStyles,
  BUTTON_CORNERS,
  hexColor,
} from "@mailquilt/core/internal";

// Color-picker HSV conversion and built-in Email Inspector defaults.

/** A color as the picker shows it: hue in degrees, saturation and brightness from 0 to 1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

/** A color core takes, as the picker shows it, or nothing for one it doesn't. */
export const hsvOf = (color: string): Hsv | undefined => {
  const hex = hexColor(color);
  if (hex === undefined) {
    return;
  }
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
    (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255
  );
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  let h = 0;
  if (range > 0) {
    if (max === r) {
      h = ((g - b) / range) % 6;
    } else if (max === g) {
      h = (b - r) / range + 2;
    } else {
      h = (r - g) / range + 4;
    }
  }
  return {
    h: (h * 60 + 360) % 360,
    s: max === 0 ? 0 : range / max,
    v: max,
  };
};

/** The picker's color, as #rrggbb. */
export const hexOfHsv = ({ h, s, v }: Hsv) => {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    const value = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
};

/** What a person sets in the Email Inspector: the email's page color and body font, and its Email style. */
export type StyleKey = keyof EmailStyle | "backgroundColor" | "fontFamily";

const HEADING_LEVELS = {
  heading1FontSize: 1,
  heading2FontSize: 2,
  heading3FontSize: 3,
} as const;

const emptyText = () => ({
  content: [{ type: "paragraph" as const }],
  type: "doc" as const,
});

/** A size core writes in pixels, such as "32px", as a number. */
const pixels = (css: string | undefined) => Number((css ?? "").slice(0, -2));

const styleOf = (block: Pick<Block, "props" | "type">) =>
  blockStyles(block, {});

/**
 * What a setting is until it's set: the built-in look, read from core's own
 * styles, or nothing where it falls back to another setting, as the email's
 * color does to the page, links to text, and Headings to the body font.
 */
export const builtInOf = (key: StyleKey): number | string | undefined => {
  switch (key) {
    case "textColor": {
      return styleOf({ props: { content: emptyText() }, type: "text" }).color;
    }
    case "textFontSize": {
      return pixels(
        styleOf({ props: { content: emptyText() }, type: "text" })["font-size"]
      );
    }
    case "heading1FontSize":
    case "heading2FontSize":
    case "heading3FontSize": {
      return pixels(
        styleOf({
          props: { content: emptyText(), level: HEADING_LEVELS[key] },
          type: "heading",
        })["font-size"]
      );
    }
    case "buttonBackgroundColor": {
      return styleOf({ props: { label: "Button" }, type: "button" })[
        "background-color"
      ];
    }
    case "buttonBorderRadius": {
      return BUTTON_CORNERS;
    }
    default: {
      return undefined;
    }
  }
};
