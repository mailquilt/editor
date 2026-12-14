import * as v from "valibot";

import {
  ALT_TEXT_FIELD,
  lineHeightFor,
  linkColor,
  TEXT_LOOK,
} from "./block-look.js";
import type { BlockDefinition } from "./block-look.js";
import type { BlockBoxProps, PaddingProps } from "./box-settings.js";
import { blockBoxEntries } from "./box-settings.js";
import { contrastRatio, parseColor, relativeLuminance } from "./color.js";
import type { ShowOn } from "./device-settings.js";
import { deviceEntries } from "./device-settings.js";
import type { EmailStyle } from "./document.js";
import { imageSrcSchema, linkHrefSchema } from "./rich-text.js";
import { colorField } from "./settings-fields.js";
import type { SettingsField } from "./settings-fields.js";
import { colorSchema, fontSizeSchema } from "./value-schemas.js";

/** What a Video's line under its picture looks like until a person changes it. */
const VIDEO_LOOK = { color: "#000000", label: "Watch the video" } as const;

/** The play button's choices, each with what it means, as the bar shows them. */
const PLAY_OPTIONS = [
  {
    descriptionId: "play.below.description",
    labelId: "play.below",
    value: "below",
  },
  { descriptionId: "play.on.description", labelId: "play.on", value: "on" },
  {
    descriptionId: "play.none.description",
    labelId: "play.none",
    value: "none",
  },
] as const;

/** How a Video Block renders its play affordance (`"below"`, `"on"`, or `"none"`). */
export type VideoPlayMode = (typeof PLAY_OPTIONS)[number]["value"];

/** Properties of a Video Block (`type: "video"`). */
export interface VideoBlockProps extends BlockBoxProps {
  /** Accessible alt text describing the video thumbnail link. */
  alt?: string;
  /** Text and play-badge color for the line below the thumbnail. */
  color?: string;
  /** Label shown on the line below the thumbnail. Defaults to `"Watch the video"`. */
  label?: string;
  /** Optional Phone-only overrides (`padding*` and `fontSize`). */
  phone?: PaddingProps & { fontSize?: number };
  /** Where the play affordance appears (`"below"`, `"on"`, or `"none"`). */
  play?: VideoPlayMode;
  /**
   * Copy of the thumbnail with a play button composited onto it, uploaded by
   * the editor and displayed when `play` is `"on"`.
   */
  playThumbnail?: string;
  /** Restricts the Block to `"desktop"` or `"phone"`. */
  showOn?: ShowOn;
  /** Thumbnail image URL (`http:`, `https:`, or Merge Tag). */
  thumbnail?: string;
  /** Destination video URL (`http:`, `https:`, `mailto:`, `tel:`, or Merge Tag). */
  url?: string;
}

export const videoBlockSchema: v.GenericSchema<unknown, VideoBlockProps> =
  v.strictObject({
    ...blockBoxEntries,
    ...deviceEntries({ fontSize: v.optional(fontSizeSchema) }),
    alt: v.optional(v.string()),
    /** The line's color. */
    color: v.optional(colorSchema),
    /** The line's words. Plain text, as the whole line is the link. Not blank. */
    label: v.optional(
      v.pipe(v.string(), v.regex(/\S/u, "A Video's line can't be blank"))
    ),
    play: v.optional(v.picklist(PLAY_OPTIONS.map(({ value }) => value))),
    /**
     * A copy of the thumbnail with a play button drawn on it, which the editor
     * uploads. Shown in its place while `play` is `"on"`.
     */
    playThumbnail: v.optional(imageSrcSchema),
    // Optional, as a new Video has neither until a person gives them.
    thumbnail: v.optional(imageSrcSchema),
    url: v.optional(linkHrefSchema),
  });

/** The line's fields are there only while the line shows. */
const videoFields = (
  line: boolean,
  style: EmailStyle
): readonly SettingsField[] => [
  {
    descriptionId: "field.videoUrl.description",
    invalidMessageId: "invalid.link",
    key: "url",
    labelId: "field.videoUrl",
    type: "text",
  },
  {
    descriptionId: "field.thumbnail.description",
    invalidMessageId: "invalid.imageUrl",
    key: "thumbnail",
    labelId: "field.thumbnail",
    type: "text",
  },
  { ...ALT_TEXT_FIELD, descriptionId: "field.videoAlt.description" },
  {
    default: "below",
    invalidMessageId: "invalid.play",
    key: "play",
    labelId: "field.play",
    options: PLAY_OPTIONS,
    type: "select",
  },
  ...(line
    ? [
        {
          default: VIDEO_LOOK.label,
          invalidMessageId: "invalid.videoLabel",
          key: "label",
          labelId: "field.videoLabel",
          type: "text",
        } satisfies SettingsField,
        colorField({
          fallback: style.linkColor ?? style.textColor ?? VIDEO_LOOK.color,
          labelId: "field.lineColor",
        }),
      ]
    : []),
];

/**
 * Which picture a Video shows, and whether the line shows under it, whether
 * or not it has a link yet, as the canvas draws it.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const videoLook = ({
  play,
  playThumbnail,
  thumbnail,
}: VideoBlockProps) => {
  const drawn =
    play === "on" && thumbnail !== undefined && playThumbnail !== undefined;
  return {
    line: play !== "none" && !drawn,
    picture: drawn ? playThumbnail : thumbnail,
  };
};

export const videoBlock = {
  // A new thumbnail forgets the copy drawn on the old one, unless a non-null
  // copy comes with it. While the play button was on the picture, the line
  // shows until one is drawn on the new thumbnail, so the email never shows
  // the old picture, nor a video with no sign it's one.
  changes: (props, changes) =>
    !("thumbnail" in changes) ||
    (changes.thumbnail ?? undefined) === props.thumbnail ||
    (changes.playThumbnail !== undefined && changes.playThumbnail !== null)
      ? changes
      : {
          ...changes,
          ...(props.play === "on" && !("play" in changes)
            ? { play: "below" }
            : {}),
          playThumbnail: null,
        },
  defaults: {} satisfies VideoBlockProps,
  fields: (props, style) => videoFields(videoLook(props).line, style),
  label: "Video",
  schema: videoBlockSchema,
  // The line's look: its own color, or else the email's links', and the
  // email's text size (or a Phone font size).
  styles: (props, style) => {
    const fontSize =
      (props as { fontSize?: number }).fontSize ??
      style.textFontSize ??
      TEXT_LOOK.fontSize;
    return {
      color: linkColor(
        props,
        style,
        props.color ?? style.textColor ?? VIDEO_LOOK.color
      ),
      "font-size": `${fontSize}px`,
      "line-height": lineHeightFor(fontSize),
    };
  },
} satisfies BlockDefinition<VideoBlockProps>;

/**
 * What the email shows of a Video: its picture, the drawn copy if it has one
 * and the play button is on the picture, and whether the line shows under it,
 * which it does too while the play button is meant to be on the picture but
 * no copy is drawn. Nothing for a Video without a link or a thumbnail, which
 * the email leaves out.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const videoShown = (props: VideoBlockProps) => {
  const { url } = props;
  const { line, picture } = videoLook(props);
  return url === undefined || props.thumbnail === undefined
    ? undefined
    : { line, picture: picture as string, url };
};

/** Composites an RGBA foreground color over an opaque RGB backdrop. */
const composite = (
  [red, green, blue, alpha]: readonly [number, number, number, number],
  [bgRed, bgGreen, bgBlue]: readonly [number, number, number]
): readonly [number, number, number] => [
  Math.round((red * alpha + bgRed * (1 - alpha)) * 255) / 255,
  Math.round((green * alpha + bgGreen * (1 - alpha)) * 255) / 255,
  Math.round((blue * alpha + bgBlue * (1 - alpha)) * 255) / 255,
];

/**
 * The color of the ▶ on a Video's line, white or black, whichever has more
 * contrast with the circle it's on, which is the line's color.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const playMarkColor = (lineColor: string, backdrop = "#ffffff") => {
  const base = composite(parseColor(backdrop) ?? [1, 1, 1, 1], [1, 1, 1]);
  const [red, green, blue] = composite(
    parseColor(lineColor) ?? [0, 0, 0, 1],
    base
  );
  const light = relativeLuminance(red, green, blue);
  return contrastRatio(1, light) >= contrastRatio(light, 0)
    ? "#ffffff"
    : "#000000";
};

/**
 * The words of a Video's line.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const videoLabel = ({ label = VIDEO_LOOK.label }: VideoBlockProps) =>
  label;

/**
 * Accessible name for a Video's linked thumbnail: explicit non-blank alt,
 * falling back to the Video's label (or the built-in default) so the link
 * around the picture is never unnamed.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const videoAlt = (props: VideoBlockProps) =>
  props.alt?.trim() ? props.alt : videoLabel(props);
