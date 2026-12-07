import * as v from "valibot";

import { imageSrcSchema } from "./rich-text.js";
import { plainObject } from "./value-schemas.js";

const BACKGROUND_SIZES = ["cover", "contain", "auto"] as const;

const BACKGROUND_POSITIONS = [
  "top left",
  "top center",
  "top right",
  "center left",
  "center",
  "center right",
  "bottom left",
  "bottom center",
  "bottom right",
] as const;

const BACKGROUND_REPEATS = [
  "no-repeat",
  "repeat",
  "repeat-x",
  "repeat-y",
] as const;

export type BackgroundImageSize = (typeof BACKGROUND_SIZES)[number];
export type BackgroundImagePosition = (typeof BACKGROUND_POSITIONS)[number];
export type BackgroundImageRepeat = (typeof BACKGROUND_REPEATS)[number];

/** A background image on a Row or Column, rendered with CSS and Outlook VML. */
export interface BackgroundImage {
  /** An `https:`, `http:`, or Merge Tag image URL. */
  url: string;
  size?: BackgroundImageSize;
  position?: BackgroundImagePosition;
  repeat?: BackgroundImageRepeat;
}

/**
 * Defaults applied when a background image omits `size`, `position`, or
 * `repeat`, shared by the canvas styles and email renderer.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const BACKGROUND_IMAGE_DEFAULTS = {
  position: "center",
  repeat: "no-repeat",
  size: "cover",
} as const;

export const backgroundImageSchema: v.GenericSchema<unknown, BackgroundImage> =
  v.pipe(
    v.unknown(),
    plainObject,
    v.strictObject({
      position: v.optional(v.picklist(BACKGROUND_POSITIONS)),
      repeat: v.optional(v.picklist(BACKGROUND_REPEATS)),
      size: v.optional(v.picklist(BACKGROUND_SIZES)),
      url: imageSrcSchema,
    })
  );

/** Escapes a URL for safe inclusion inside a CSS double-quoted `url("...")`. */
const cssBackgroundUrl = (url: string) =>
  `url("${url
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\a ")
    .replaceAll("\r", "\\d ")
    .replaceAll("\f", "\\c ")}")`;

/**
 * CSS declarations for a Row's or Column's background image.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const backgroundImageStyles = (
  backgroundImage: BackgroundImage | undefined
): Record<string, string> => {
  if (backgroundImage === undefined) {
    return {};
  }
  const {
    position = BACKGROUND_IMAGE_DEFAULTS.position,
    repeat = BACKGROUND_IMAGE_DEFAULTS.repeat,
    size = BACKGROUND_IMAGE_DEFAULTS.size,
    url,
  } = backgroundImage;
  return {
    "background-image": cssBackgroundUrl(url),
    "background-position": position,
    "background-repeat": repeat,
    "background-size": size,
  };
};
