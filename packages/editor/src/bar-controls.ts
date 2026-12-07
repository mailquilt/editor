import type { BlockType } from "@mailquilt/core";
import type { TemplateResult } from "lit";

import { IN_MORE } from "./bar-panels.js";
import type { Target } from "./bar-sections.js";
import { BLOCK_VIEWS } from "./block-types.js";
import { ICONS } from "./icons.js";
import { keyLabel } from "./key-map.js";
import type { PanelApi } from "./panel-api.js";
import type { Direction } from "./positions.js";
import type { SettingsSection } from "./settings-drafts.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

/*
 * What the Selection bar shows: each Block's, Row's, Column's and the email's
 * controls, which fields they show, and so which fields More has, and the
 * actions of what's selected.
 */

/**
 * One of the bar's settings. Its keys are the fields it shows; every field of
 * what's selected that no control shows is in More.
 */
export type Control =
  /** A field typed in, wide or narrow, with its name or an icon inside. */
  | {
      kind: "text";
      key: string;
      icon?: TemplateResult;
      label?: StringId;
      placeholder?: StringId;
      /** In its place where there's an Upload button before the field. */
      placeholderAfterUpload?: StringId;
      width: number;
    }
  /**
   * A number in px, with its name before it where the field doesn't say, or
   * an icon inside it, with its name as its tooltip.
   */
  | { kind: "number"; key: string; label?: StringId; icon?: TemplateResult }
  /** A color's swatch and name, which opens its field. */
  | { kind: "color"; key: string; label: StringId }
  /** A switch with its name, and while it's on, what that means. */
  | { kind: "toggle"; key: string; whenOn?: StringId }
  /** One of a few, as a track of buttons, each its icon or a short name. */
  | {
      kind: "choice";
      key: string;
      icons?: Readonly<Record<string, TemplateResult>>;
      short?: (value: number | string) => string;
    }
  /** A button that opens fields in a popover. */
  | {
      kind: "popover";
      id: string;
      keys: readonly string[];
      icon?: TemplateResult;
      /** What the button says. Without it, it's its icon and a tooltip. */
      label?: (values: Record<string, unknown>, text: Text) => string;
      name: StringId;
      grid?: boolean;
      /** Uses the shared per-side / all-sides padding popover. */
      padding?: true;
      /** Shows the item count beside the button's label. */
      showCount?: true;
      /** Wider than a popover of one field, for a list whose items are lines. */
      wide?: boolean;
      /**
       * While its list field, its one key, has no items, the button says
       * this and adds the first, opening the popover with it.
       */
      addFirst?: StringId;
      /** Why it can't open, which its tooltip says, as it stays reachable. */
      offWhy?: StringId;
    }
  /** A Row's layout, as its Columns. */
  | { kind: "layout" }
  /** Upload, for an Image, with the Host app's `uploadImage`. */
  | { kind: "upload" }
  /** A Video's play button: its choices, each with what it means. */
  | { kind: "play" };

/** A Column's settings each have their name before them, as frame `f02` draws. */
export type NamedControl = Control & {
  /** Shown before the control, which is named for it already. */
  lead?: StringId;
  /** A color shows its value, or "None", rather than its name. */
  showValue?: boolean;
};

export const PADDING_KEYS = [
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
] as const;

/**
 * Padding as few numbers as say it: one while every side is the same, two
 * while top and bottom are, and left and right are, or else all four.
 */
export const paddingWords = (
  values: Record<string, unknown>,
  fallback: number,
  text: Text
) => {
  const [top, right, bottom, left] = PADDING_KEYS.map((key) =>
    String(values[key] ?? fallback)
  );
  let sides = [top, right, bottom, left];
  if (top === bottom && right === left) {
    sides = top === right ? [top] : [top, right];
  }
  return text("bar.pixels", { value: sides.join(" · ") });
};

/** A border as its width and style, such as "1px solid", or "None". */
export const borderWords = (values: Record<string, unknown>, text: Text) => {
  const { borderStyle = "solid", borderWidth } = values;
  return borderWidth === undefined
    ? text("settings.none")
    : text(`bar.border.${borderStyle as "dashed" | "dotted" | "solid"}`, {
        width: String(borderWidth),
      });
};

/** The fields of a border: its width, style and color. */
export const BORDER_KEYS = [
  "borderWidth",
  "borderStyle",
  "borderColor",
] as const;

/** A Column's Blocks sit at its top, middle or bottom. */
const VERTICAL_ALIGN_ICONS = {
  bottom: ICONS.alignBottom,
  middle: ICONS.alignMiddle,
  top: ICONS.alignTop,
};

const ALIGN_ICONS = {
  center: ICONS.alignCenter,
  left: ICONS.alignLeft,
  right: ICONS.alignRight,
};

const ALIGN: Control = { icons: ALIGN_ICONS, key: "align", kind: "choice" };

/** The keys a control shows. */
const keysOf = (control: Control): readonly string[] => {
  switch (control.kind) {
    case "popover": {
      return control.keys;
    }
    case "layout":
    case "upload": {
      return [];
    }
    case "play": {
      return ["play"];
    }
    default: {
      return [control.key];
    }
  }
};

/**
 * Each Block's two to four most-used settings, and a Row's and the email's,
 * as the picked frames draw them. An Image's depend on whether it has one.
 */
const CONTROLS: Readonly<
  Record<BlockType, (values: Record<string, unknown>) => readonly Control[]>
> & {
  readonly column: readonly NamedControl[];
  readonly email: readonly Control[];
  readonly row: (columns: number) => readonly Control[];
} = {
  column: [
    {
      key: "backgroundColor",
      kind: "color",
      label: "bar.background",
      lead: "bar.background",
      showValue: true,
    },
    {
      grid: true,
      id: "popover-padding",
      keys: PADDING_KEYS,
      kind: "popover",
      label: (values, text) => paddingWords(values, 0, text),
      lead: "bar.padding",
      name: "bar.padding",
      padding: true,
    },
    {
      icons: VERTICAL_ALIGN_ICONS,
      key: "verticalAlign",
      kind: "choice",
      lead: "bar.align",
    },
    {
      id: "popover-border",
      keys: BORDER_KEYS,
      kind: "popover",
      label: (values, text) => borderWords(values, text),
      lead: "bar.border",
      name: "bar.border",
    },
  ],
  button: () => [
    {
      icon: ICONS.link,
      key: "href",
      kind: "text",
      placeholder: "bar.addLink",
      width: 250,
    },
    { key: "backgroundColor", kind: "color", label: "bar.fill" },
    { key: "color", kind: "color", label: "bar.textColor" },
    ALIGN,
  ],
  custom: () => [],
  divider: () => [
    { key: "color", kind: "color", label: "bar.color" },
    { key: "thickness", kind: "number", label: "bar.thickness" },
  ],
  email: [
    { key: "preheader", kind: "text", label: "bar.preheader", width: 300 },
    { key: "language", kind: "text", label: "bar.language", width: 130 },
    { key: "width", kind: "number", label: "bar.width" },
  ],
  heading: () => [
    {
      key: "level",
      kind: "choice",
      short: (level) => `H${level}`,
    },
    { key: "fontSize", kind: "number" },
    { key: "color", kind: "color", label: "bar.color" },
    ALIGN,
  ],
  html: () => [],
  menu: () => [
    {
      addFirst: "field.menuLinks.add",
      icon: ICONS.link,
      id: "popover-links",
      keys: ["links"],
      kind: "popover",
      label: (_values, text) => text("bar.links"),
      name: "field.menuLinks",
      showCount: true,
      wide: true,
    },
    ALIGN,
    { key: "color", kind: "color", label: "bar.textColor" },
    { key: "fontSize", kind: "number" },
    { icon: ICONS.width, key: "gap", kind: "number" },
  ],
  image: ({ decorative, src }) =>
    src === undefined
      ? [
          { kind: "upload" },
          {
            icon: ICONS.link,
            key: "src",
            kind: "text",
            placeholder: "bar.imageUrl",
            placeholderAfterUpload: "bar.pasteImageUrl",
            width: 230,
          },
          { key: "alt", kind: "text", label: "bar.alt", width: 190 },
        ]
      : [
          { kind: "upload" },
          // While it's on, what it means takes the place of the alt text,
          // which a decorative Image doesn't have, as frame `d01` draws it.
          { key: "decorative", kind: "toggle", whenOn: "bar.decorative" },
          { key: "alt", kind: "text", label: "bar.alt", width: 230 },
          {
            icon: ICONS.width,
            id: "popover-width",
            keys: ["width"],
            kind: "popover",
            label: ({ width }, text) =>
              width === undefined
                ? text("bar.widthFill")
                : text("bar.widthOf", { width: String(width) }),
            name: "field.width",
          },
          {
            icon: ICONS.link,
            id: "popover-link",
            keys: ["href"],
            kind: "popover",
            name: "field.link",
            offWhy: decorative ? "field.link.decorative" : undefined,
          },
        ],
  row: (columns) => [
    { kind: "layout" },
    {
      grid: true,
      icon: ICONS.padding,
      id: "popover-padding",
      keys: PADDING_KEYS,
      kind: "popover",
      label: (_values, text) => text("bar.padding"),
      name: "bar.padding",
      padding: true,
    },
    ...(columns > 1
      ? [
          {
            icon: ICONS.phone,
            id: "popover-stack",
            keys: ["stackOnPhone"],
            kind: "popover",
            label: (_values: Record<string, unknown>, text: Text) =>
              text("bar.stackOnPhones"),
            name: "field.stackOnPhone",
          } satisfies Control,
        ]
      : []),
  ],
  social: () => [
    {
      icon: ICONS.link,
      id: "popover-links",
      keys: ["links"],
      kind: "popover",
      label: (_values, text) => text("bar.links"),
      name: "field.socialLinks",
      showCount: true,
    },
    { key: "iconStyle", kind: "choice" },
    { key: "iconSize", kind: "choice", short: String },
    ALIGN,
  ],
  spacer: () => [{ key: "height", kind: "number", label: "bar.height" }],
  table: () => [],
  text: () => [
    { key: "fontSize", kind: "number" },
    { key: "color", kind: "color", label: "bar.color" },
    ALIGN,
  ],
  // As frames k04 and k05 draw it. A thumbnail waits for the link, which a
  // YouTube one fills it in from.
  video: ({ thumbnail, url }) => [
    {
      icon: ICONS.link,
      key: "url",
      kind: "text",
      placeholder: "bar.videoUrl",
      width: 220,
    },
    {
      icon: BLOCK_VIEWS.image.icon,
      id: "popover-thumbnail",
      keys: ["thumbnail"],
      kind: "popover",
      label: (values, text) =>
        text(
          values.thumbnail === undefined ? "bar.addThumbnail" : "bar.thumbnail"
        ),
      name: "field.thumbnail",
      offWhy:
        url === undefined && thumbnail === undefined
          ? "bar.thumbnailWaits"
          : undefined,
    },
    {
      key: "alt",
      kind: "text",
      label: "bar.alt",
      placeholder: "bar.describeThumbnail",
      width: 230,
    },
    { kind: "play" },
  ],
};

/** What tells a control apart in `PHONE_BAR`: its field, its popover, or its kind. */
const controlId = (control: Control) => {
  if ("key" in control) {
    return control.key;
  }
  return "id" in control ? control.id : control.kind;
};

/**
 * On a phone, the controls a Block's bar keeps: its main one and, where it has
 * one, a color, as frame q05a draws them. The rest are in More, so the bar
 * never scrolls.
 */
const PHONE_BAR: Readonly<Record<BlockType, readonly string[]>> = {
  button: ["href", "backgroundColor"],
  custom: [],
  divider: ["color", "thickness"],
  heading: ["level", "color"],
  html: [],
  image: ["upload", "src", "popover-link"],
  menu: ["popover-links", "color"],
  social: ["popover-links"],
  spacer: ["height"],
  table: [],
  text: ["fontSize", "color"],
  video: ["url", "popover-thumbnail"],
};

const PHONE_COLUMN_BAR: ReadonlySet<string> = new Set(["backgroundColor"]);

const blockControls = (
  { props, type }: { props: unknown; type: BlockType },
  phone: boolean
) => {
  const controls = CONTROLS[type](props as Record<string, unknown>);
  return phone
    ? controls.filter((control) => PHONE_BAR[type].includes(controlId(control)))
    : controls;
};

export const controlsOf = (target: Target, phone: boolean) => {
  switch (target.kind) {
    case "block": {
      return blockControls(target.position.block, phone);
    }
    case "row": {
      return CONTROLS.row(target.position.row.columns.length);
    }
    // On a phone, its background, as a Block's bar keeps its main controls,
    // and More has the rest.
    case "column": {
      return phone
        ? CONTROLS.column.filter((control) =>
            PHONE_COLUMN_BAR.has(controlId(control))
          )
        : CONTROLS.column;
    }
    default: {
      return CONTROLS.email;
    }
  }
};

/** Every popover ID currently openable for `target` in the current layout. */
export const openablePopovers = (
  target: Target,
  phone: boolean,
  moreOpen: boolean
): ReadonlySet<string> => {
  const ids = new Set<string>();
  if (!(target.kind === "email" && phone)) {
    for (const control of controlsOf(target, phone)) {
      if (control.kind === "popover" && !control.offWhy) {
        ids.add(control.id);
      } else if (control.kind === "color") {
        ids.add(`popover-${control.key}`);
      } else if (control.kind === "layout" && phone) {
        ids.add("popover-layout");
      } else if (control.kind === "play") {
        ids.add("popover-play");
      }
    }
  }
  if (moreOpen) {
    if (target.kind === "block" || (phone && target.kind === "column")) {
      ids.add(`${IN_MORE}popover-padding`);
      ids.add(`${IN_MORE}popover-border`);
    }
    if (
      phone &&
      target.kind === "block" &&
      target.position.block.type === "video"
    ) {
      ids.add(`${IN_MORE}popover-play`);
    }
  }
  return ids;
};

/**
 * Where the bar shows a Block's field, or the email's: in the bar itself, in
 * a popover from the button with `data-action` `id`, or in More.
 */
export const fieldShownIn = (
  of: { type: BlockType; props: Record<string, unknown> } | "email",
  key: string,
  phone: boolean
): { in: "bar" } | { in: "more" } | { in: "popover"; id: string } => {
  // On a phone, the email's bar has no room for its fields, so More has them.
  if (of === "email" && phone) {
    return { in: "more" };
  }
  const controls = of === "email" ? CONTROLS.email : blockControls(of, phone);
  const control = controls.find((each) => keysOf(each).includes(key));
  switch (control?.kind) {
    case undefined: {
      return { in: "more" };
    }
    case "popover": {
      return { id: control.id, in: "popover" };
    }
    case "color":
    case "play": {
      return { id: `popover-${key}`, in: "popover" };
    }
    default: {
      return { in: "bar" };
    }
  }
};

/** The fields of what's selected that the bar doesn't show, for More. */
export const moreFieldsOf = (
  target: Target,
  section: SettingsSection,
  api: PanelApi
) => {
  // On a phone, the email's bar has no room for its settings, so More has them.
  const shown = new Set(
    api.phone && target.kind === "email"
      ? []
      : controlsOf(target, api.phone).flatMap(keysOf)
  );
  return section.fields.filter(({ key }) => !shown.has(key));
};

export interface ActionButton {
  action: string;
  danger?: boolean;
  /** Why it can't be done, if it can't. */
  disabledWhy?: string;
  icon: TemplateResult;
  keys?: { keys: string; shortcuts: string };
  label: string;
  onClick: (event: MouseEvent) => void;
}

const BLOCK_MOVES = [
  ["up", "canvas.moveBlockUp"],
  ["down", "canvas.moveBlockDown"],
] as const satisfies readonly [Direction, StringId][];

const ROW_MOVES = [
  ["up", "canvas.moveRowUp"],
  ["down", "canvas.moveRowDown"],
] as const satisfies readonly ["down" | "up", StringId][];

/** Why a Row can't move that way, at the top or the bottom, if it can't. */
const cantMoveRowWhy = (
  rowIndex: number,
  count: number,
  direction: "down" | "up",
  text: Text
) => {
  if (direction === "up") {
    return rowIndex === 0 ? text("more.firstRow") : undefined;
  }
  return rowIndex === count - 1 ? text("more.lastRow") : undefined;
};

/**
 * Move up, move down, duplicate and delete, as the Block's and Row's toolbars
 * had them. From the keyboard, a click has a `detail` of 0.
 */
export const actionsOf = (
  target: Exclude<Target, { kind: "email" }>,
  api: PanelApi
): ActionButton[] => {
  const { text } = api;
  // A Column moves, copies and goes only with its Row.
  if (target.kind === "column") {
    return [];
  }
  if (target.kind === "block") {
    return [
      ...BLOCK_MOVES.map(([direction, label]) => ({
        action: `move-${direction}`,
        icon: ICONS[direction],
        keys: keyLabel("blockBar", "moveBlock", { direction }),
        label: text(label),
        onClick: () => api.moveBlock(direction),
      })),
      {
        action: "duplicate",
        icon: ICONS.duplicate,
        keys: keyLabel("blockBar", "duplicateBlock"),
        label: text("canvas.duplicateBlock"),
        onClick: ({ detail }: MouseEvent) => api.duplicateBlock(detail === 0),
      },
      {
        action: "delete",
        danger: true,
        icon: ICONS.delete,
        label: text("canvas.deleteBlock"),
        onClick: ({ detail }: MouseEvent) => api.deleteBlock(detail === 0),
      },
    ];
  }
  const { row, rowIndex } = target.position;
  const count = api.email.rows.length;
  return [
    ...ROW_MOVES.map(([direction, label]) => ({
      action: `move-${direction}`,
      disabledWhy: cantMoveRowWhy(rowIndex, count, direction, text),
      icon: ICONS[direction],
      keys: keyLabel("rowBar", "moveRow", { direction }),
      label: text(label),
      onClick: () => api.moveRow(row.id, direction),
    })),
    {
      action: "duplicate",
      icon: ICONS.duplicate,
      keys: keyLabel("rowBar", "duplicateRow"),
      label: text("canvas.duplicateRow"),
      onClick: () => api.duplicateRow(row.id),
    },
    {
      action: "delete",
      danger: true,
      icon: ICONS.delete,
      keys: keyLabel("rowBar", "deleteRow"),
      label: text("canvas.deleteRow"),
      onClick: ({ detail }: MouseEvent) => api.deleteRow(row.id, detail === 0),
    },
  ];
};
