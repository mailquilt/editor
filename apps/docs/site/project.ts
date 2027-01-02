// Facts about the project that more than one page states.
import { capitalized, COUNTS } from "./package-facts";

export const DESCRIPTION =
  "MIT-licensed Web Component email editor for any web app, backed by a direct email HTML compiler (no MJML), verified WCAG 2.2 AA accessibility, and built-in Unlayer and Beefree JSON importers.";

/** Where the site is served. Canonical links, the sitemap and shared images use it. */
export const SITE_URL = "https://editor.mailquilt.com";

export const REPO = "https://github.com/mailquilt/editor";

export const ISSUES = `${REPO}/issues`;

/** Who builds Mailquilt, and the page their name links to. */
export const AUTHOR = {
  name: "Vishal Lohar",
  url: "https://x.com/yourcodebuddy",
};

export const NPM = "https://www.npmjs.com/org/mailquilt";

/** The day the compare page's lines about other editors were read from their own pages. */
export const COMPARED = "2 January 2027";

/** The logo kit's card, for links shared on social sites. */
export const SOCIAL_IMAGE = {
  alt: "Mailquilt Editor. MIT-licensed Web Component email editor with a direct email HTML compiler.",
  path: "/social-preview.png",
  size: { height: 640, width: 1280 },
};

/**
 * Mailquilt's side of the compare pages: its column in each table, and the
 * reasons to choose it that more than one page gives. A fact about Mailquilt
 * changes here, once, for every page.
 */
export const MAILQUILT = {
  account: "None.",
  blocks: `${capitalized(COUNTS.blocks)} built-in Blocks plus 1-file Custom Blocks, Studio & Simple (/) presets, opt-in Full HTML mode, 24 MIT Starter emails and 20 Saved Rows (@mailquilt/templates), Check Studio, pluggable Media Library, and opt-in collaboration primitives.`,
  browsers:
    "Playwright tests run in Chromium, Firefox and WebKit (Safari's engine), with automated axe-core WCAG 2.2 AA scans in Chromium and 320 px phone Reflow.",
  build: `Nothing: <mailquilt-editor> and <mailquilt-shell> come ready with Studio and Simple presets, top bar, left rail, Rows list, Right Inspector, Check Studio and ${COUNTS.blocks} Blocks.`,
  cost: "MIT across all 7 packages. Free, with no paid tier and no dependency on the separate AGPL-3.0 Mailquilt sending platform.",
  frameworks:
    "Any framework or plain HTML, as a Shadow-DOM Web Component, with TypeScript bindings for React 19, Vue and Svelte.",
  migration:
    "Built-in MIT importers (@mailquilt/importers and the browser-local /convert tool) convert Unlayer JSON, Beefree JSON, MJML and raw HTML into editable JSON.",
  outlook:
    "Checked in Email on Acid across Gmail, Apple Mail, Yahoo, European webmail and classic Outlook 2016–365 (with documented limits: B&W emoji, square corners, dark-mode color inversion).",
  saved:
    "A schema-validated JSON document of Rows, Columns and Blocks (or full HTML). Compiled directly to email HTML (no MJML) by @mailquilt/renderer in the browser or on Node 22+.",
  source:
    "Installed from npm and bundled with your app, or loaded from a pinned CDN build with no build step.",
  support:
    "One maintainer and a public GitHub issue tracker, backed by readable MIT code, a published JSON Schema and a direct HTML compiler you can inspect or fork.",
  what: "MIT-licensed Web Component email editor, ready-made Shell page, strict JSON document model and direct email HTML compiler (no MJML). Makes emails only.",
};

/** A row of a compare page's table: which of Mailquilt's facts, and the other editor's. */
export interface CompareRow {
  label: string;
  ours: keyof typeof MAILQUILT;
  theirs: string;
}

export const REASONS = {
  fewBlocks: `${capitalized(COUNTS.blocks)} built-in Blocks plus 1-file Custom Blocks, 24 MIT Starter emails, Studio & Simple presets, and opt-in Full HTML mode cover the emails you send.`,
  importers:
    "You have existing Unlayer, Beefree, MJML, or HTML templates and want to convert and proof them locally in /convert or with @mailquilt/importers.",
  keyboard:
    "You need verified WCAG 2.2 AA accessibility — including 320 px phone Reflow and full keyboard + screen-reader parity for every drag action.",
  noFee:
    "You want a white-label email editor inside your product with pure MIT licensing, zero monthly SDK fees, and zero external vendor servers.",
  saved:
    "You want strict, schema-validated JSON compiled directly to email HTML (no MJML runtime) in the browser or on Node 22+.",
};
