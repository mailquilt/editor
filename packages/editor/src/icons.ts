import { html, svg } from "lit";
import type { SVGTemplateResult } from "lit";

/** A 16px line icon in the current text color, hidden from assistive technology. */
export const icon = (content: SVGTemplateResult, directional = false) => html`
  <svg
    aria-hidden="true"
    class=${directional ? "icon icon-dir" : "icon"}
    fill="none"
    focusable="false"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
  >
    ${content}
  </svg>
`;

export const ICONS = {
  /** Lines lined up at the start, the middle or the end, for alignment. */
  alignCenter: icon(svg`<path d="M3 6h18M6 12h12M4 18h16" />`),
  alignLeft: icon(svg`<path d="M3 6h18M3 12h12M3 18h16" />`),
  alignRight: icon(svg`<path d="M3 6h18M9 12h12M5 18h16" />`),
  /** A warning triangle, before a message. */
  alert: icon(
    svg`<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" />`
  ),
  bold: icon(
    svg`<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" stroke-width="2.25" />`
  ),
  /** A bookmark, for saving a Row to Saved Rows. */
  bookmark: icon(
    svg`<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />`
  ),
  /** Three bullets, each before a line. */
  bulletList: icon(
    svg`<path d="M10 6h10M10 12h10M10 18h10" /><g fill="currentColor" stroke="none"><circle cx="5" cy="6" r="1.5" /><circle cx="5" cy="12" r="1.5" /><circle cx="5" cy="18" r="1.5" /></g>`
  ),
  /** A dropdown's arrow. */
  chevronDown: icon(svg`<path d="m7 10 5 5 5-5" />`),
  chevronLeft: icon(svg`<path d="m15 18-6-6 6-6" />`, true),
  chevronRight: icon(svg`<path d="m9 18 6-6-6-6" />`, true),
  delete: icon(
    svg`<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />`
  ),
  down: icon(svg`<path d="M12 5v14M6 13l6 6 6-6" />`),
  /** One square over another, as a copy over what it's a copy of. */
  duplicate: icon(
    svg`<rect height="12" rx="2" width="12" x="8" y="8" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />`
  ),
  /** An arrow up out of a tray. */
  export: icon(
    svg`<path d="M12 15V3M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />`
  ),
  /** A page with its corner folded. */
  file: icon(
    svg`<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" />`
  ),
  grip: icon(
    svg`<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" /><circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" /><circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" /></g>`
  ),
  /** A picture frame with hills and sun, for images and the media library. */
  image: icon(
    svg`<rect height="16" rx="2" width="18" x="3" y="4" /><circle cx="9" cy="10" r="2" /><path d="m21 17-5-5-9 8" />`
  ),
  /** An arrow down into a tray. */
  import: icon(
    svg`<path d="M12 3v12M7 10l5 5 5-5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />`
  ),
  /** A tick, beside what's chosen in a list. */
  check: icon(svg`<path d="m5 12.5 4.5 4.5L19 7.5" />`),
  /** A tick inside a circle, for resolving a review thread. */
  checkCircle: icon(
    svg`<circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" />`
  ),
  /** A cross, to close a panel. */
  close: icon(svg`<path d="M18 6 6 18M6 6l12 12" />`),
  /** A clean speech bubble, for review comment pins and the Comments panel. */
  comment: icon(
    svg`<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />`
  ),
  /** Scissors. */
  cut: icon(
    svg`<circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" />`
  ),
  italic: icon(svg`<path d="M10 5h8M6 19h8M14 5l-4 14" />`),
  left: icon(svg`<path d="M19 12H5M11 6l-6 6 6 6" />`),
  lineBreak: icon(svg`<path d="M20 5v7a4 4 0 0 1-4 4H5M9 12l-4 4 4 4" />`),
  link: icon(
    svg`<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />`
  ),
  /** An envelope, for the email itself. */
  mail: icon(
    svg`<rect height="15" rx="2.5" width="19" x="2.5" y="4.5" /><path d="m3 7 9 6 9-6" />`
  ),
  /** A pair of braces, as a Merge Tag is written. */
  mergeTag: icon(
    svg`<path d="M9 4H8a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1M15 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1" />`
  ),
  monitor: icon(
    svg`<rect height="13" rx="2" width="18" x="3" y="4" /><path d="M8 21h8M12 17v4" />`
  ),
  /** A crescent moon, for Check's dark-mode inbox simulator. */
  moon: icon(svg`<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />`),
  /** Three dots in a row, for a menu of what else there is. */
  more: icon(
    svg`<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></g>`
  ),
  /** A 1 and a 2, each before a line, and a third line. */
  orderedList: icon(
    svg`<path d="M11 6h9M11 12h9M11 18h9M4 4.5 5.5 3.5V9M4 9h3M4 13a1.5 1.5 0 0 1 3 .25c0 1.25-3 2-3 3.75h3" />`
  ),
  /** A box inside a dashed one, for the space around it. */
  padding: icon(
    svg`<rect height="18" rx="2.5" stroke-dasharray="2.5 2.5" width="18" x="3" y="3" /><rect height="8" rx="1" width="8" x="8" y="8" />`
  ),
  /** A panel docked on the right, for toggling the Inspector drawer. */
  panelRight: icon(
    svg`<rect height="18" rx="2.5" width="18" x="3" y="3" /><path d="M15 3v18" />`
  ),
  phone: icon(
    svg`<rect height="18" rx="2.5" width="12" x="6" y="3" /><path d="M11 17.5h2" />`
  ),
  /** A phone, struck through. */
  phoneOff: icon(
    svg`<rect height="18" rx="2.5" width="12" x="6" y="3" /><path d="M11 17.5h2M3 3l18 18" />`
  ),
  plus: icon(svg`<path d="M12 5v14M5 12h14" />`),
  /** A box under a line, for what sits at the top. */
  alignTop: icon(
    svg`<path d="M4 4h16" /><rect height="9" rx="1.5" width="8" x="8" y="7" />`
  ),
  /** A box between two lines, for what sits in the middle. */
  alignMiddle: icon(
    svg`<path d="M3 12h4M17 12h4" /><rect height="10" rx="1.5" width="8" x="8" y="7" />`
  ),
  /** A box on a line, for what sits at the bottom. */
  alignBottom: icon(
    svg`<path d="M4 20h16" /><rect height="9" rx="1.5" width="8" x="8" y="8" />`
  ),
  /** An i in a circle, for a note. */
  info: icon(
    svg`<circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />`
  ),
  /** A square split down the middle, for a Column. */
  column: icon(
    svg`<rect height="18" rx="2" width="18" x="3" y="3" /><path d="M12 3v18" />`
  ),
  redo: icon(
    svg`<path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />`,
    true
  ),
  right: icon(svg`<path d="M5 12h14M13 6l6 6-6 6" />`),
  rows: icon(
    svg`<rect height="6" rx="1.5" width="18" x="3" y="4" /><rect height="6" rx="1.5" width="18" x="3" y="14" />`
  ),
  /** A paper plane, for sending a test. */
  send: icon(svg`<path d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5z" />`),
  /** A magnifying glass, for a search field. */
  search: icon(
    svg`<circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" />`
  ),
  /** Four-point sparkle, for opt-in AI controls. */
  sparkles: icon(
    svg`<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" /><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />`
  ),
  underline: icon(svg`<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14" />`),
  undo: icon(
    svg`<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />`,
    true
  ),
  up: icon(svg`<path d="M12 19V5M6 11l6-6 6 6" />`),
  /** Border line styles for the inline Border control. */
  borderDashed: icon(
    svg`<path d="M4 12h4M10 12h4M16 12h4" stroke-width="2" />`
  ),
  borderDotted: icon(
    svg`<g fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.25" /><circle cx="9.8" cy="12" r="1.25" /><circle cx="14.2" cy="12" r="1.25" /><circle cx="18.5" cy="12" r="1.25" /></g>`
  ),
  borderSolid: icon(svg`<path d="M4 12h16" stroke-width="2" />`),
  /** Corner-radius vector arcs for Button/Box corners and Style mode. */
  cornerLarge: icon(svg`<path d="M6 18v-4a8 8 0 0 1 8-8h4" />`),
  cornerPill: icon(svg`<rect height="8" rx="4" width="16" x="4" y="8" />`),
  cornerRounded: icon(svg`<path d="M6 18V10a4 4 0 0 1 4-4h8" />`),
  cornerSharp: icon(svg`<path d="M6 18V6h12" />`),
  /** A minus line, to remove an active border. */
  minus: icon(svg`<path d="M5 12h14" />`),
  /** A clock face, for the Countdown Block. */
  clock: icon(svg`<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />`),
  /** Code brackets, for HTML Block Code mode. */
  code: icon(svg`<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16" />`),
  /** An eye, for HTML Block Preview mode. */
  eye: icon(
    svg`<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" />`
  ),
  /** A counter-clockwise arrow, to reset to auto. */
  rotateCcw: icon(
    svg`<path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" />`
  ),
  /** Two people silhouettes, for the Collaborators list on phones. */
  users: icon(
    svg`<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />`
  ),
  /** Arrows out to either side, for a width. */
  width: icon(svg`<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />`),
};
