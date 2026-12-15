import { css } from "lit";

/** What `theme` takes. Without it, or with any other value, the theme is light. */
export type MailquiltTheme = "light" | "dark" | "auto";

/** What `chrome` takes: floating Studio cards (default) or flush docked rails. */
export type MailquiltChrome = "docked" | "floating";

/** What `preset` takes: full Studio layout (default) or distraction-free Simple writing sheet. */
export type MailquiltPreset = "simple" | "studio";

/**
 * The built-in dark theme: the color tokens, and the shadows, which a light
 * theme's would lose on a dark workspace. From the picked 0.4.0 frames
 * (`docs/design/0.4.0`), apart from the danger color, which stays a red as
 * the light theme's is, and a field's edge, which is lighter for 3:1.
 *
 * The `--_mq-…` values aren't tokens. They're what the dark theme uses a
 * token differently for: a color swatch's edge, light so a dark color still
 * shows on a dark field; a Block's keyboard focus, which is on the email,
 * mostly white, where the light accent-strong would be faint; and a switch
 * whose chosen one is lighter than its track, as the frames draw it.
 */
const darkTheme = css`
  --mq-color-workspace: #101113;
  --mq-color-surface: #161719;
  --mq-color-surface-muted: #212226;
  --mq-color-surface-hover: #2a2b30;
  --mq-color-text: #ededef;
  --mq-color-text-muted: #a8a8b1;
  --mq-color-border: rgb(255 255 255 / 8%);
  --mq-color-border-strong: #6f7179;
  --mq-color-accent: var(--mq-accent, #4f68f5);
  --mq-color-accent-strong: color-mix(
    in srgb,
    var(--mq-color-accent) 68%,
    white
  );
  --mq-color-accent-soft: color-mix(
    in srgb,
    var(--mq-color-accent) 16%,
    transparent
  );
  --mq-color-outline-hover: color-mix(
    in srgb,
    var(--mq-color-accent) 45%,
    transparent
  );
  --mq-color-on-accent: #ffffff;
  --mq-color-danger: #ff7a6e;
  --mq-color-tooltip: #ededef;
  --mq-color-on-tooltip: #0d0e10;
  --mq-color-warning: #ff9b5e;
  --mq-color-on-warning: #101113;
  --mq-color-success: #4ade80;
  /* On the email, which keeps its own light colors, so as the light theme. */
  --mq-color-stand-in: #e8eaee;
  --mq-color-on-stand-in: #52525b;
  --mq-color-scheme: dark;
  --mq-color-scrim: rgb(0 0 0 / 60%);
  --mq-shadow-small: 0 1px 2px rgb(0 0 0 / 40%);
  --mq-shadow:
    0 0 0 1px rgb(255 255 255 / 9%), 0 14px 36px -8px rgb(0 0 0 / 72%);
  --_mq-desk-grid: rgb(255 255 255 / 4.5%);
  --_mq-surface-card: var(--mq-color-surface);
  --_mq-surface-card-head: var(--mq-color-surface);
  --_mq-surface-well: var(--mq-color-surface-muted);
  --_mq-hairline: var(--mq-color-border);
  --_mq-ctrl-border: var(--mq-color-border-strong);
  --_mq-ctrl-shadow: var(--mq-shadow-small);
  --_mq-float-shadow: var(--mq-shadow);
  --_mq-paper-shadow: var(--mq-shadow);
  --_mq-swatch-edge: inset 0 0 0 1px var(--mq-color-border-strong);
  --_mq-block-focus: var(--mq-color-accent);
  --_mq-segments-track: var(--mq-color-surface-muted);
  --_mq-segment-chosen: var(--mq-color-surface-hover);
  --_mq-cm-bg: #161719;
  --_mq-cm-gutter: #131416;
  --_mq-cm-gutter-text: #8b8f9c;
  --_mq-cm-active-line: rgb(255 255 255 / 3.5%);
  --_mq-cm-tag: #93b4ff;
  --_mq-cm-attr: #b4b6c0;
  --_mq-cm-str: #7bdba8;
  --_mq-cm-cmt: #8e929f;
  --_mq-cm-punct: #979ba8;
  --_mq-cm-merge-bg: rgb(79 104 245 / 22%);
  --_mq-cm-merge-fg: #b8c5ff;
`;

/**
 * The editor's theme tokens: a light theme, and a dark one with `theme`. A host
 * overrides any of them on the element itself, which wins over `:host` in
 * either theme. The email card doesn't use them, because it shows the email's
 * own settings. A custom property of the editor's own that isn't a token is
 * named `--_mq-…`, so it's kept apart from these.
 */
export const themeTokens = css`
  :host {
    --mq-font-family:
      system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    --mq-font-size: 13px;
    --mq-font-size-small: 12px;

    --mq-color-workspace: #eeeff1;
    --mq-color-surface: #ffffff;
    --mq-color-surface-muted: #f5f6f8;
    --mq-color-surface-hover: #ebedf2;
    --mq-color-text: #14161a;
    --mq-color-text-muted: #5b6270;
    --mq-color-border: rgb(15 23 42 / 8%);
    --mq-color-border-strong: #8b919b;
    --mq-color-accent: var(--mq-accent, #2f54eb);
    --mq-color-accent-strong: color-mix(
      in srgb,
      var(--mq-color-accent) 82%,
      black
    );
    --mq-color-accent-soft: color-mix(
      in srgb,
      var(--mq-color-accent) 10%,
      transparent
    );
    --mq-color-outline-hover: color-mix(
      in srgb,
      var(--mq-color-accent) 45%,
      transparent
    );
    --mq-color-on-accent: #ffffff;
    --mq-color-danger: #c42b1c;
    --mq-color-tooltip: #14161a;
    --mq-color-on-tooltip: #f7f7f8;
    --mq-color-warning: #c2410c;
    --mq-color-on-warning: #ffffff;
    --mq-color-success: #15803d;
    --mq-color-stand-in: #e8eaee;
    --mq-color-on-stand-in: #52525b;
    /* Over the email behind a sheet on a phone. */
    --mq-color-scrim: rgb(15 23 42 / 32%);
    /* For what the browser draws itself, such as a dropdown's open list. */
    --mq-color-scheme: light;

    --mq-space-1: 4px;
    --mq-space-2: 8px;
    --mq-space-3: 12px;
    --mq-space-4: 16px;
    --mq-space-5: 24px;
    /* Offset for sticky chrome when embedded on a page with a sticky header. */
    --mq-sticky-top: 0px;

    --mq-radius-small: 7px;
    --mq-radius: 10px;
    --mq-radius-large: 14px;
    --mq-shadow-small: 0 1px 2px rgb(15 23 42 / 7%);
    --mq-shadow:
      0 0 0 1px rgb(15 23 42 / 7%), 0 2px 6px -1px rgb(15 23 42 / 5%),
      0 14px 32px -12px rgb(15 23 42 / 10%);
    --_mq-desk-grid: rgb(15 23 42 / 5.5%);
    --_mq-surface-card: var(--mq-color-surface);
    --_mq-surface-card-head: var(--mq-color-surface);
    --_mq-surface-well: var(--mq-color-surface);
    --_mq-hairline: var(--mq-color-border);
    --_mq-ctrl-border: var(--mq-color-border-strong);
    --_mq-ctrl-shadow: var(--mq-shadow-small);
    --_mq-float-shadow: var(--mq-shadow);
    --_mq-paper-shadow: var(--mq-shadow);
    --_mq-swatch-edge: inset 0 0 0 1px rgb(0 0 0 / 14%);
    --_mq-block-focus: var(--mq-color-accent-strong);
    --_mq-segments-track: var(--mq-color-surface-hover);
    --_mq-segment-chosen: var(--mq-color-surface);
    --_mq-cm-bg: #ffffff;
    --_mq-cm-gutter: #fafbfc;
    --_mq-cm-gutter-text: #656c78;
    --_mq-cm-active-line: rgb(15 23 42 / 3%);
    --_mq-cm-tag: #1e3a8a;
    --_mq-cm-attr: #4c525f;
    --_mq-cm-str: #0f6b4b;
    --_mq-cm-cmt: #636a76;
    --_mq-cm-punct: #5d6470;
    --_mq-cm-merge-bg: rgb(47 84 235 / 9%);
    --_mq-cm-merge-fg: #2645c1;
  }

  :host([theme="dark"]) {
    ${darkTheme}
  }

  @media (prefers-color-scheme: dark) {
    :host([theme="auto"]) {
      ${darkTheme}
    }
  }
`;

/** What every surface of the editor's own shares. */
export const uiStyles = css`
  /* Not tokens, so a host doesn't set them: values the styles share. */
  :host {
    /* Font sizes the tokens don't cover. */
    --_mq-font-size-tag: 11px;
    --_mq-font-size-bar-title: 14px;
    --_mq-font-size-panel-title: 15px;
    --_mq-font-size-sheet-title: 16px;
    --_mq-font-size-page-title: 20px;
    /* Check's plain text and HTML, in the system's fixed-width font. */
    --_mq-font-size-code: 13px;
    --_mq-font-family-code:
      ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono",
      monospace;

    /* The top bar's height, which what sticks below it stays clear of. */
    --_mq-top-bar-height: 52px;
    --_mq-sticky-top: var(--mq-sticky-top, 0px);
    /* The room below the top bar, capped by the Shell's visible height. */
    --_mq-panel-height: calc(
      min(100dvh - var(--_mq-sticky-top), var(--_mq-visible-height, 100dvh)) -
        var(--_mq-top-bar-height)
    );
    /* On a phone, the Selection bar's, docked at the bottom. */
    --_mq-phone-bar-height: 60px;

    /* Shared interaction curve and accent CTA derived from theme tokens. */
    --_mq-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
    --_mq-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
    --_mq-cta-bg: var(--mq-color-text);
    --_mq-cta-fg: var(--mq-color-surface);
    --_mq-rail-width: 44px;
    --_mq-float-gap: 12px;
    --_mq-left-rail-dock: calc(var(--_mq-rail-width) + var(--_mq-float-gap));

    /* What's in front of what on the canvas, from the back. */
    --_mq-layer-handle: 1;
    --_mq-layer-shown-handle: 2;
    --_mq-layer-tags: 4;
    --_mq-layer-drop-indicator: 6;
    --_mq-layer-floating-toolbar: 7;
    --_mq-layer-block-tools: 8;
    --_mq-layer-selection-bar: 9;
    --_mq-layer-top-bar: 10;
    --_mq-layer-popover: 15;
    --_mq-layer-tooltip: 20;
  }

  /* Author styles below can set display, which would otherwise show these. */
  [hidden] {
    display: none !important;
  }

  /*
   * Inherited properties cross the Shadow DOM boundary, and the email's own
   * settings reach the controls on the canvas, so each surface starts again here.
   * Two aren't reset by all: direction, controlled by --_mq-ui-dir so the editor
   * follows its own UI locale (LTR by default, RTL for Arabic/Hebrew) regardless
   * of the host page's direction, and custom properties, so host tokens reach it.
   */
  .ui {
    all: initial;
    direction: var(--_mq-ui-dir, ltr);
    -webkit-font-smoothing: antialiased;
    box-sizing: border-box;
    color: var(--mq-color-text);
    color-scheme: var(--mq-color-scheme);
    font-family: var(--mq-font-family);
    font-size: var(--mq-font-size);
    line-height: 1.5;
  }

  :is(.app, .shell)[dir="rtl"] {
    --_mq-ui-dir: rtl;
    --_mq-dir-sign: -1;
    --_mq-origin-start: right;
    --_mq-origin-end: left;
  }

  .ui *,
  .ui *::before,
  .ui *::after {
    box-sizing: border-box;
  }

  /*
   * Around the editor and the Shell, so each reads as one
   * component on the host's page. A ring rather than a border, so it takes no
   * room from what's inside.
   */
  .frame {
    background: var(--mq-color-workspace);
    border-radius: var(--mq-radius);
    box-shadow: 0 0 0 1px var(--mq-color-border);
  }

  /* Without weight, so each control's own color and font win over these. */
  :where(.ui) :where(button, input, select) {
    color: inherit;
    font: inherit;
  }

  .visually-hidden {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  .icon {
    display: block;
    flex: none;
    height: 16px;
    width: 16px;
  }

  .icon-dir {
    transform: scaleX(var(--_mq-dir-sign, 1));
  }

  .icon-button {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    height: 28px;
    justify-content: center;
    padding: 0;
    transition: transform 140ms var(--_mq-ease-out);
    width: 28px;
  }

  .icon-button:active:not(:disabled, [aria-disabled="true"]) {
    transform: scale(0.97);
  }

  @media (hover: hover) and (pointer: fine) {
    .icon-button:hover:not(:disabled, [aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  /* An edge too, so "on" doesn't rest on color alone. */
  .icon-button[aria-pressed="true"],
  .icon-button[aria-expanded="true"],
  .icon-button[data-active] {
    background: var(--mq-color-accent-soft);
    box-shadow: inset 0 0 0 1px var(--mq-color-accent-strong);
    color: var(--mq-color-accent-strong);
  }

  .icon-button:disabled {
    cursor: default;
    opacity: 0.45;
  }

  /*
   * Off with aria-disabled, it stays reachable, so its tooltip says why. Only
   * its icon fades, so its focus ring stays at full strength.
   */
  .icon-button[aria-disabled="true"] {
    cursor: default;
  }

  .icon-button[aria-disabled="true"] > .icon {
    opacity: 0.45;
  }

  /*
   * Forced colors, such as Windows High Contrast, drop backgrounds and shadows,
   * which are all that show what's selected or on. An outline stays.
   */
  @media (forced-colors: active) {
    .icon-button[aria-pressed="true"],
    .icon-button[aria-expanded="true"],
    .icon-button[data-active] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  @media (hover: hover) and (pointer: fine) {
    .icon-button.danger:hover:not(:disabled, [aria-disabled="true"]) {
      color: var(--mq-color-danger);
    }
  }

  /* A button with words on it, which need no tooltip. */
  .text-button {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    cursor: pointer;
    font-weight: 500;
    height: 30px;
    padding: 0 var(--mq-space-3);
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .text-button:active:not(:disabled, [aria-disabled="true"]) {
    transform: scale(0.97);
  }

  @media (hover: hover) and (pointer: fine) {
    .text-button:hover:not(:disabled, [aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
    }
  }

  .text-button.primary {
    background: var(--mq-color-accent);
    border-color: var(--mq-color-accent);
    color: var(--mq-color-on-accent);
  }

  @media (hover: hover) and (pointer: fine) {
    .text-button.primary:hover:not(:disabled, [aria-disabled="true"]) {
      background: var(--mq-color-accent-strong);
    }
  }

  .text-button.ink {
    background: var(--_mq-cta-bg);
    border-color: var(--_mq-cta-bg);
    color: var(--_mq-cta-fg);
    font-weight: 600;
  }

  @media (hover: hover) and (pointer: fine) {
    .text-button.ink:hover:not(:disabled, [aria-disabled="true"]) {
      background: color-mix(in srgb, var(--_mq-cta-bg) 88%, var(--_mq-cta-fg));
      border-color: color-mix(
        in srgb,
        var(--_mq-cta-bg) 88%,
        var(--_mq-cta-fg)
      );
    }
  }

  .text-button:disabled {
    cursor: default;
    opacity: 0.45;
  }

  .ui button:focus-visible,
  .ui input:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 1px;
  }

  /*
   * A switch: a track, with a knob at its end while it's on, in settings,
   * the Selection bar, and Check's sample toggle.
   */
  .ui input[role="switch"] {
    appearance: none;
    background-color: var(--mq-color-border-strong);
    border: 0;
    border-radius: 10px;
    box-shadow: none;
    cursor: pointer;
    flex: none;
    height: 20px;
    justify-self: end;
    margin: 0;
    padding: 0;
    position: relative;
    transition: background-color 140ms ease;
    width: 36px;
  }

  .ui input[role="switch"]::before {
    background-color: var(--mq-color-on-accent);
    border-radius: 50%;
    box-shadow: var(--mq-shadow-small);
    content: "";
    height: 16px;
    inset-block-start: 2px;
    inset-inline-start: 2px;
    position: absolute;
    transition: transform 160ms var(--_mq-ease-out);
    width: 16px;
  }

  .ui input[role="switch"]:checked {
    background-color: var(--mq-color-accent);
  }

  .ui input[role="switch"]:checked::before {
    transform: translateX(calc(16px * var(--_mq-dir-sign, 1)));
  }

  .ui input[role="switch"]:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .ui input[role="switch"]:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  /*
   * Forced colors drop the track's and the knob's backgrounds, so an edge and
   * the knob are drawn in the system's colors, which stay where it is.
   */
  @media (forced-colors: active) {
    .ui input[role="switch"] {
      border: 1px solid CanvasText;
    }

    .ui input[role="switch"]::before {
      background-color: CanvasText;
      forced-color-adjust: none;
      inset-block-start: 1px;
      inset-inline-start: 1px;
    }

    .ui input[role="switch"]:checked {
      background-color: Highlight;
      forced-color-adjust: none;
    }

    .ui input[role="switch"]:checked::before {
      background-color: HighlightText;
    }
  }

  /* Something under way, such as a test sending or a web font loading. */
  .spinner {
    border: 2px solid
      color-mix(in srgb, var(--mq-color-text-muted) 35%, transparent);
    border-radius: 50%;
    border-top-color: var(--mq-color-text-muted);
    flex: none;
    height: 12px;
    width: 12px;
  }

  @media (prefers-reduced-motion: no-preference) {
    .spinner {
      animation: spin 650ms linear infinite;
    }
  }

  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }

  /* An area that scrolls, with a quiet yet legible scrollbar. */
  .thin-scrollbar {
    scrollbar-color: color-mix(
        in srgb,
        var(--mq-color-border-strong) 55%,
        transparent
      )
      transparent;
    scrollbar-width: thin;
  }

  /*
   * A segmented control, such as the Modes or the Preview's width:
   * the chosen one is a raised chip in the track.
   */
  .segments {
    background: var(--_mq-segments-track);
    border-radius: 9px;
    display: flex;
    gap: 2px;
    padding: 3px;
  }

  .segment {
    align-items: center;
    background: transparent;
    border: 0;
    /* Concentric inside the track's 3px padding (R_inner = R_outer - pad). */
    border-radius: 6px;
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: flex;
    flex: 1;
    font-weight: 500;
    gap: 6px;
    height: 30px;
    justify-content: center;
    padding: 0 var(--mq-space-2);
    transition:
      background-color 140ms ease,
      color 140ms ease,
      box-shadow 140ms ease,
      transform 140ms var(--_mq-ease-out);
  }

  .segment:active:not(:disabled, [aria-disabled="true"]) {
    transform: scale(0.97);
  }

  @media (hover: hover) and (pointer: fine) {
    .segment:hover:not(:disabled, [aria-disabled="true"]) {
      color: var(--mq-color-text);
    }
  }

  /* Soft architectural elevation on the active chip without harsh dark borders. */
  .segment:is([aria-selected="true"], [aria-pressed="true"]) {
    background: var(--_mq-segment-chosen);
    box-shadow: var(--mq-shadow-small);
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .segment:is([aria-selected="true"], [aria-pressed="true"]) .icon {
    color: var(--mq-color-accent-strong);
  }

  /* Forced colors drop the background and shadow that show which is chosen. */
  @media (forced-colors: active) {
    .segment:is([aria-selected="true"], [aria-pressed="true"]) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* A raised bar of tools, on the canvas or above it. */
  .bar {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    box-shadow: var(--mq-shadow);
    display: flex;
    gap: 2px;
    padding: 3px;
  }

  .bar .separator {
    align-self: stretch;
    background: var(--mq-color-border);
    flex: none;
    margin: 4px 2px;
    width: 1px;
  }

  /*
   * On a phone, in a sheet's menu, the editor's and the Shell's: a line with
   * its icon and name, as tall as a fingertip, and a choice of a few.
   */
  .sheet-item {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: flex;
    font-size: var(--_mq-font-size-sheet-title);
    gap: var(--mq-space-3);
    height: 44px;
    margin-inline: calc(-1 * var(--mq-space-2));
    padding: 0 var(--mq-space-2);
    text-align: start;
    width: calc(100% + 2 * var(--mq-space-2));
  }

  @media (hover: hover) and (pointer: fine) {
    .sheet-item:hover:not(:disabled, [aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
    }
  }

  .sheet-item:is(:disabled, [aria-disabled="true"]) {
    color: var(--mq-color-text-muted);
    cursor: default;
  }

  .sheet-item:is(:disabled, [aria-disabled="true"]) > * {
    opacity: 0.45;
  }

  .sheet-item > span {
    flex: 1;
  }

  .sheet-choices > .segment {
    height: 34px;
  }

  /* Over a popover's own styles too. See tooltips.ts. */
  .tooltip {
    background: var(--mq-color-tooltip);
    border: 0;
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow);
    color: var(--mq-color-on-tooltip);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
    inset: 0 auto auto 0;
    margin: 0;
    max-width: 240px;
    overflow-wrap: anywhere;
    padding: 5px 8px;
    /* So it never covers a control that's pressed. See tooltips.ts. */
    pointer-events: none;
    position: fixed;
    white-space: normal;
    z-index: var(--_mq-layer-tooltip);
  }
`;
