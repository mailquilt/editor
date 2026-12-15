// The editor's sizes and default accent, which the site states and lays its
// pages out by. The editor doesn't export them, so a browser test checks each
// one against the editor itself.

/**
 * Narrower than this, `<mailquilt-editor>` is laid out for a phone: the Selection
 * bar at the bottom, and its panels as sheets.
 */
export const EDITOR_PHONE_WIDTH = 640;

/**
 * The least height `<mailquilt-editor>` takes, however short the email, with its top
 * bar, which is also the Shell's header.
 */
export const EDITOR_MIN_HEIGHT = 600;

/** What the editor's accent tokens are when the host sets none. */
export const DEFAULT_ACCENT = {
  accent: "#2f54eb",
  strong: "color-mix(in srgb, #2f54eb 82%, black)",
};
