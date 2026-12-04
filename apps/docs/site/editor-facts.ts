// The editor's sizes and default accent, which the site states and lays its
// pages out by. The editor doesn't export them, so a browser test checks each
// one against the editor itself.

/**
 * Narrower than this, `<mail-quilt>` is laid out for a phone: the Selection
 * bar at the bottom, and its panels as sheets.
 */
export const EDITOR_PHONE_WIDTH = 640;

/**
 * The least height `<mail-quilt>` takes, however short the email, with its top
 * bar, which is also the Shell's header.
 */
export const EDITOR_MIN_HEIGHT = 600;

/** What the editor's accent tokens are when the host sets none. */
export const DEFAULT_ACCENT = {
  accent: "#2f54eb",
  strong: "color-mix(in srgb, #2f54eb 82%, black)",
};

/**
 * The four accent tokens for an accent and its pressed shade, as the site's
 * own editors set them. The two tints are mixed from the accent.
 */
export const accentTokens = (accent: string, strong: string) => {
  const tint = (percent: number) =>
    `color-mix(in srgb, ${accent} ${percent}%, transparent)`;
  return {
    "--mq-color-accent": accent,
    "--mq-color-accent-soft": tint(10),
    "--mq-color-accent-strong": strong,
    "--mq-color-outline-hover": tint(45),
  };
};
