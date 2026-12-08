import type { TextDirection } from "@mailquilt/core";

import { applyDynamicWrappers } from "./dynamic-render.js";
import type { DynamicWrapperPair } from "./dynamic-render.js";
import { escapeAttribute } from "./escape.js";

// The pass over MJML's HTML: what MJML can't be told to do while it renders.

/** Marks a Column that shares its Row, for `limitColumnWidths`. */
export const SHARED_COLUMN = "mq-column";

/** Marks a Column holding a Block with rounded corners, for `roundBoxes`. */
export const ROUNDED_COLUMN = "mq-round";

/** Marks a Column with a background image, for `addColumnBackgrounds`. */
export const COLUMN_BG = "mq-col-bg";

/** A Column's background image and VML fallback, for `addColumnBackgrounds`. */
export interface ColumnBackground {
  fallbackColor?: string | undefined;
  position: string;
  repeat: string;
  size: string;
  url: string;
  /** Column's desktop width in pixels, for Classic Outlook VML `<v:rect>`. */
  widthPx: number;
}

/** Hides a Row or Block below the phone width, where the email keeps its `<style>`. */
export const HIDDEN_ON_PHONES = "mq-hide-phone";

/** What shows a Row, or a Block's row of the table, only below the phone width. */
export const SHOWN_ON_PHONES = "mq-show-phone";
export const SHOWN_ON_PHONES_BLOCK = "mq-show-phone-block";

/**
 * The start of each class that gives something its Phone values, numbered in
 * the order they're written.
 */
export const PHONE_VALUES = "mq-phone-";

/** The start of the markers around what only phones show, for `showOnPhonesOnly`. */
export const PHONE_ONLY = "mq-phone-only-";

/** A Column's optional background-image marker class. */
const COLUMN_BG_CLASS = String.raw`(?: ${COLUMN_BG})?`;

/** A Column's classes after `mq-column`, which the passes below don't need. */
const PHONE_CLASS = String.raw`(?: ${PHONE_VALUES}\d+)?`;

/**
 * The start of a marked Column's tag, up to its `width:100%`. It starts at the
 * `<`, which text never has unescaped, so a label or preheader that reads the
 * same is left alone.
 */
const SHARED_COLUMN_WIDTH = new RegExp(
  String.raw`(<div class="mj-column-per-(\d+)(?:-(\d+))? mj-outlook-group-fix (?:${ROUNDED_COLUMN} )?${SHARED_COLUMN}${COLUMN_BG_CLASS}${PHONE_CLASS}" style="[^"]*)width:100%;`,
  "gu"
);

/**
 * MJML gives a Column its desktop width only inside a media query, and
 * `width:100%` inline. GMX, Web.de, T-Online and Libero drop the media query,
 * so Columns that share a Row stacked on a desktop. Each one gets its desktop
 * width inline as a `max-width` in pixels, which a phone media query lifts so
 * they still stack there (ADR 0005). It's a share of the room its Row leaves
 * inside its padding, given for each marked Column in the order MJML writes
 * them. Rounded down, so the Columns never add up to more than that and wrap.
 * It reads MJML's exact class and style text, which is why `mjml-browser` is
 * pinned to one version.
 */
const limitColumnWidths = (html: string, rowWidths: readonly number[]) => {
  let index = 0;
  return html.replaceAll(
    SHARED_COLUMN_WIDTH,
    (_match, start: string, whole: string, fraction = "") => {
      const rowWidth = rowWidths[index] as number;
      index += 1;
      return `${start}width:100%;max-width:${Math.floor(rowWidth * Number(`${whole}.${fraction}`)) / 100}px;`;
    }
  );
};

/** Marks a Block whose Box has a border or corners, for `addBoxes`. */
export const BOXED_BLOCK = "mq-box";

/**
 * The table a marked Column's Blocks are in: the first in it, or inside the
 * cell its padding or border adds, up to its style's first property.
 */
const ROUNDED_COLUMN_TABLE = new RegExp(
  String.raw`(<div class="mj-column-per-[\d-]+ mj-outlook-group-fix ${ROUNDED_COLUMN}(?: ${SHARED_COLUMN})?${COLUMN_BG_CLASS}${PHONE_CLASS}" style="[^"]*" >(?:<table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" ><tbody><tr><td  style="[^"]*">)?<table border="0" cellpadding="0" cellspacing="0" role="presentation" style=")`,
  "gu"
);

/**
 * A cell's rounded corners only show in a table whose borders are separate,
 * and the email's styles collapse every table's, so the table holding a
 * rounded Box's cell keeps them separate. With no spacing between cells, it
 * looks the same.
 */
const roundBoxes = (html: string) =>
  html.replaceAll(ROUNDED_COLUMN_TABLE, "$1border-collapse:separate;");

/**
 * The start of a marked Block's cell, up to its style's first property. Like
 * `SHARED_COLUMN_WIDTH`, it starts at the `<`, so text that reads the same is
 * left alone.
 */
const BOXED_BLOCK_STYLE = new RegExp(
  // A Spacer's cell has no align.
  String.raw`(<td(?: align="(?:left|center|right)")? class="${BOXED_BLOCK}(?: mq-[\w-]+)*" style=")`,
  "gu"
);

/**
 * A Block's border and corners, which MJML has no attribute for, go on the
 * cell that has its padding and background, given in the order MJML writes
 * the marked Blocks. Outlook on Windows draws the corners square.
 */
const addBoxes = (html: string, boxes: readonly string[]) => {
  let index = 0;
  return html.replaceAll(BOXED_BLOCK_STYLE, (start: string) => {
    const box = boxes[index] as string;
    index += 1;
    return `${start}${box}`;
  });
};

/** Marks a Video with a line under its picture, for `addVideoLines`. */
export const VIDEO_LINE = "mq-video";

/**
 * A marked Video's cell, up to the end of its picture's row of MJML's image
 * table. Like `SHARED_COLUMN_WIDTH`, it starts at the `<`, so text that reads
 * the same is left alone, and the picture's link is the first `</a>` in it.
 */
const VIDEO_PICTURE = new RegExp(
  String.raw`<td align="center" class="(?:${BOXED_BLOCK} )?${VIDEO_LINE}(?: mq-[\w-]+)*" style="[^"]*" >.*?</a></td></tr>`,
  "gsu"
);

/**
 * Each Video's line goes under its picture, in a row of its own in MJML's
 * image table, which is the picture's width, so the line is centred under
 * it. They're given in the order MJML writes the marked Blocks.
 */
const addVideoLines = (html: string, lines: readonly string[]) => {
  let index = 0;
  return html.replaceAll(VIDEO_PICTURE, (picture: string) => {
    const line = lines[index] as string;
    index += 1;
    return `${picture}${line}`;
  });
};

/** What's between the markers around something only phones show. */
const PHONE_ONLY_MARKED = new RegExp(
  String.raw`<!--${PHONE_ONLY}(?<kind>row|block)-->(?<inside>.*?)<!--/${PHONE_ONLY}\k<kind>-->`,
  "gsu"
);

/** Each of MJML's parts for Outlook on Windows. */
const FOR_OUTLOOK = /<!--\[if mso \| IE\]>.*?<!\[endif\]-->/gsu;

/**
 * What only phones show is hidden inline, and shown by the phone media query.
 * Outlook on Windows reads no media query, so it's left out there by a
 * conditional comment, which can't hold another, so MJML's parts for Outlook
 * inside it go. A Row is wrapped in a `<div>` of its own; a Block's row of
 * its Column's table is hidden itself. A Block that's in a Row only phones
 * show is already left out of Outlook. Like `SHARED_COLUMN_WIDTH`, the
 * markers start at `<`, so text that reads the same is left alone.
 */
const showOnPhonesOnly = (html: string, inOutlook = true): string =>
  html.replaceAll(PHONE_ONLY_MARKED, (...match) => {
    const { inside, kind } = match.at(-1) as { inside: string; kind: string };
    const shown =
      kind === "row"
        ? `<div class="${SHOWN_ON_PHONES}" style="display:none;max-height:0;overflow:hidden;">${showOnPhonesOnly(inside.replaceAll(FOR_OUTLOOK, ""), false)}</div>`
        : inside
            .replaceAll(FOR_OUTLOOK, "")
            .replace(
              /^<tr>/u,
              `<tr class="${SHOWN_ON_PHONES_BLOCK}" style="display:none;">`
            );
    return inOutlook ? `<!--[if !mso]><!-->${shown}<!--<![endif]-->` : shown;
  });

/**
 * MJML indents its HTML, which is over a quarter of an email's size. Gmail
 * cuts off an email it counts as over 102 KB. The email's own line breaks are
 * escaped, so whitespace with one is only MJML's layout: none between tags,
 * and a space elsewhere. Only HTML's own whitespace, as `\s` would take a
 * no-break space too. Each run is read once, however long.
 */
const withoutLayout = (html: string) =>
  html.replaceAll(/[\t\n\f\r ]+/gu, (space, offset: number) => {
    if (!space.includes("\n")) {
      return space;
    }
    return html[offset - 1] === ">" && html[offset + space.length] === "<"
      ? ""
      : " ";
  });

/**
 * The wrapper cell of a Column marked with `COLUMN_BG`, up to the end of its
 * opening `<td ... style="...">`.
 */
const COLUMN_BG_CELL = new RegExp(
  String.raw`(<div class="mj-column-per-[\d-]+ mj-outlook-group-fix (?:${ROUNDED_COLUMN} )?(?:${SHARED_COLUMN} )?${COLUMN_BG}${PHONE_CLASS}" style="[^"]*" ><table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" ><tbody><tr><td)(  style="[^"]*")(>)`,
  "gu"
);

/** Escapes a URL for safe single-quoted CSS `url('...')` inside a double-quoted `style` attribute. */
const escapeCssSingleUrl = (url: string) =>
  escapeAttribute(
    url
      .replaceAll("\\", "\\\\")
      .replaceAll("'", "\\'")
      .replaceAll(")", "\\)")
      .replaceAll("\n", "\\a ")
      .replaceAll("\r", "\\d ")
      .replaceAll("\f", "\\c ")
  );

/** Finds the index right after the `</table>` closing the `<table` at `start`. */
const findClosingTableEnd = (html: string, start: number) => {
  const tag = /<(?<close>\/?)table(?=[\s>])/giu;
  tag.lastIndex = start;
  let depth = 0;
  for (let match = tag.exec(html); match !== null; match = tag.exec(html)) {
    if (match.groups?.close === "/") {
      depth -= 1;
      if (depth === 0) {
        const end = html.indexOf(">", match.index);
        return end === -1 ? -1 : end + 1;
      }
    } else {
      depth += 1;
    }
  }
  return -1;
};

const COLUMN_WRAPPER_CLOSE = "</td></tr></tbody></table></div>";

/**
 * Adds CSS background-image styles and Outlook VML `<v:rect>` / `<v:fill>` to
 * each marked Column, as MJML's `<mj-column>` has no `background-url` attribute.
 * Mirrors MJML's own `<mj-section background-url>` pattern: exact pixel width on
 * `<v:rect>` wrapping the Column `<div>` inside its zero-padded Outlook cell, and
 * `background:` shorthand (without a separate `background-color`) so Classic Outlook
 * does not paint a solid color over the VML image while modern clients and T-Online
 * render the CSS background image and solid fallback cleanly.
 */
const addColumnBackgrounds = (
  html: string,
  backgrounds: readonly ColumnBackground[]
) => {
  if (backgrounds.length === 0) {
    return html;
  }
  let result = "";
  let cursor = 0;
  let index = 0;
  COLUMN_BG_CELL.lastIndex = 0;

  for (
    let match = COLUMN_BG_CELL.exec(html);
    match !== null && index < backgrounds.length;
    match = COLUMN_BG_CELL.exec(html)
  ) {
    const bg = backgrounds[index] as ColumnBackground;
    index += 1;
    const prefix = match[1] as string;
    const styleAttr = match[2] as string;
    const closeBracket = match[3] as string;
    const innerStart = match.index + match[0].length;
    const innerEnd = findClosingTableEnd(html, innerStart);
    if (innerEnd === -1 || !html.startsWith(COLUMN_WRAPPER_CLOSE, innerEnd)) {
      continue;
    }
    const divEnd = innerEnd + COLUMN_WRAPPER_CLOSE.length;

    const escapedUrl = escapeAttribute(bg.url);
    const cssUrl = escapeCssSingleUrl(bg.url);
    const colorPrefix =
      bg.fallbackColor === undefined ? "" : `${bg.fallbackColor} `;
    const cssBg = `background:${colorPrefix}url('${cssUrl}') ${bg.position} / ${bg.size} ${bg.repeat};background-position:${bg.position};background-repeat:${bg.repeat};background-size:${bg.size};`;
    // Fold any solid `background-color` into the `background:` shorthand so
    // Classic Outlook does not paint an opaque cell color over `<v:rect>`.
    const cleanedStyle = styleAttr.replaceAll(
      /background-color:[^;"]+;?/gu,
      ""
    );
    const updatedStyle = `${cleanedStyle.slice(0, -1)}${cssBg}"`;

    const vmlType = bg.repeat === "no-repeat" ? "frame" : "tile";
    let vmlAspect = "";
    if (bg.repeat === "no-repeat") {
      if (bg.size === "cover") {
        vmlAspect = ' size="1,1" aspect="atleast"';
      } else if (bg.size === "contain") {
        vmlAspect = ' size="1,1" aspect="atmost"';
      }
    }
    const colorAttr =
      bg.fallbackColor === undefined
        ? ""
        : ` color="${escapeAttribute(bg.fallbackColor)}"`;
    const vmlOpen = `<!--[if mso | IE]><v:rect style="width:${bg.widthPx}px;" xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false"><v:fill origin="0, 0" position="0, 0" src="${escapedUrl}"${colorAttr} type="${vmlType}"${vmlAspect} /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->`;
    const vmlClose = "<!--[if mso | IE]></v:textbox></v:rect><![endif]-->";

    result += `${html.slice(cursor, match.index)}${vmlOpen}${prefix} background="${escapedUrl}"${updatedStyle}${closeBracket}${html.slice(
      innerStart,
      divEnd
    )}${vmlClose}`;
    cursor = divEnd;
    COLUMN_BG_CELL.lastIndex = divEnd;
  }

  return result + html.slice(cursor);
};

/**
 * Adds `dir="rtl"` to the Outlook MSO wrapper table of each `direction:rtl`
 * section (emitted for `reverseOnPhone`) and `dir="ltr"` to its column cells,
 * so classic Outlook for Windows lays out the reversed DOM columns in desktop
 * left-to-right visual order while keeping cell text LTR.
 */
const reverseOutlookColumns = (html: string, direction?: TextDirection) => {
  const marker = '<td style="direction:rtl;';
  if (!html.includes(marker)) {
    return html;
  }
  const cellDir = direction === "rtl" ? "rtl" : "ltr";
  return html.replaceAll(
    /(?<openTable><td style="direction:rtl;[^"]*" ?><!--\[if mso \| IE\]><table )(?<firstCell>role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td )(?<middle>[\s\S]*?)(?<closeTable><!--\[if mso \| IE\]><\/td><\/tr><\/table><!\[endif\]--><\/td><\/tr><\/tbody><\/table><\/div>)/gu,
    (_match, ...args) => {
      const { closeTable, firstCell, middle, openTable } = args.at(-1) as {
        closeTable: string;
        firstCell: string;
        middle: string;
        openTable: string;
      };
      const updatedMiddle = middle.replaceAll(
        '<!--[if mso | IE]></td><td class="',
        `<!--[if mso | IE]></td><td dir="${cellDir}" class="`
      );
      return `${openTable}dir="rtl" ${firstCell.replace(/<td $/u, `<td dir="${cellDir}" `)}${updatedMiddle}${closeTable}`;
    }
  );
};

/**
 * Ensures `<html ... dir="rtl">`, `<body ... dir="rtl">`, and RTL column
 * wrappers when an email is RTL. MJML hardcodes `text-align:left;direction:ltr;`
 * on every `.mj-column-*` wrapper, which overrides `<body dir="rtl">` in email
 * clients and flips list markers, tables, and bidi punctuation back to LTR.
 */
const applyDocumentDirection = (html: string, direction?: TextDirection) => {
  if (direction !== "rtl") {
    return html;
  }
  let output = html;
  output = output.replace(
    /<html(?<attrs>[^>]*?)\sdir="auto"/iu,
    '<html$<attrs> dir="rtl"'
  );
  output = output.replace(/<html(?![^>]*\bdir=)/iu, '<html dir="rtl"');
  output = output.replace(/<body(?![^>]*\bdir=)/iu, '<body dir="rtl"');
  output = output.replaceAll(
    /<div class="(?<classes>mj-column-[^"]+)" style="(?<style>[^"]+)"(?<tail>\s*>)/gu,
    (_match, ...args) => {
      const { classes, style, tail } = args.at(-1) as {
        classes: string;
        style: string;
        tail: string;
      };
      const rtlStyle = style
        .replaceAll(/\bdirection:ltr\b/gu, "direction:rtl")
        .replaceAll(/\btext-align:left\b/gu, "text-align:right");
      return `<div dir="rtl" class="${classes}" style="${rtlStyle}"${tail}`;
    }
  );
  return output;
};

/**
 * MJML's HTML, made small, with each shared Column's desktop width, each
 * Video's line, each Block's border and corners, each Column's background
 * image, Outlook RTL direction, document `dir="rtl"`, and ESP dynamic wrappers.
 */
export const finishHtml = (
  html: string,
  sharedRowWidths: readonly number[],
  boxes: readonly string[] = [],
  videoLines: readonly string[] = [],
  columnBackgrounds: readonly ColumnBackground[] = [],
  dynamicWrappers: readonly DynamicWrapperPair[] = [],
  direction?: TextDirection
) =>
  applyDynamicWrappers(
    applyDocumentDirection(
      showOnPhonesOnly(
        reverseOutlookColumns(
          addColumnBackgrounds(
            roundBoxes(
              addBoxes(
                addVideoLines(
                  limitColumnWidths(withoutLayout(html), sharedRowWidths),
                  videoLines
                ),
                boxes
              )
            ),
            columnBackgrounds
          ),
          direction
        )
      ),
      direction
    ),
    dynamicWrappers
  );
