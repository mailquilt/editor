import { css, html } from "lit";

import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import type { Text } from "./text.js";

/** Why a paste was refused, as `strings.ts` names each refusal. */
export type PasteRefusal =
  | "paste.invalid"
  | "paste.newerVersion"
  | "paste.noUploads"
  | "paste.notAllowed"
  | "paste.notCopied"
  | "paste.nothing";

/** Why an Edit action (clipboard paste, non-image file drop, or image pick) was refused. */
export type RefusalReason =
  | PasteRefusal
  | { readonly files: readonly string[] }
  | { readonly message: string };

/** The plain sentence shown for `reason`, in the Host app's current strings. */
export const refusalMessage = (reason: RefusalReason, text: Text) => {
  if (typeof reason === "string") {
    return text(reason);
  }
  if ("message" in reason) {
    return reason.message;
  }
  const files = new Intl.ListFormat(text("language")).format(reason.files);
  return text("upload.ofFiles", {
    files,
    message: text("upload.wrongType"),
  });
};

export const refusalNoticeStyles = css`
  /* Floats over the Canvas bottom without shifting rows or covering Check. */
  .refusal-dock {
    align-items: flex-end;
    display: flex;
    inset: 0;
    justify-content: center;
    padding: 0 64px var(--mq-space-4);
    pointer-events: none;
    position: absolute;
    z-index: var(--_mq-layer-block-tools);
  }

  .app[data-phone] .refusal-dock {
    padding-block-end: calc(
      var(--_mq-phone-bar-shown, var(--_mq-phone-bar-height)) + 2 *
        var(--mq-space-2) + var(--_mq-keyboard-inset, 0px)
    );
    padding-inline: var(--mq-space-2);
  }

  .refusal-notice {
    --_mq-danger-surface: color-mix(
      in srgb,
      var(--mq-color-danger) 8%,
      var(--mq-color-surface)
    );
    --_mq-danger-border: color-mix(
      in srgb,
      var(--mq-color-danger) 28%,
      var(--mq-color-border)
    );
    align-items: flex-start;
    color: var(--mq-color-text);
    display: flex;
    gap: var(--mq-space-2);
    line-height: 1.45;
  }

  .refusal-notice.card {
    background: var(--_mq-surface-raised);
    border: 1px solid var(--_mq-danger-border);
    border-radius: var(--mq-radius);
    bottom: var(--mq-space-4);
    box-shadow: var(--mq-shadow);
    max-width: min(460px, 100%);
    padding-block: 10px;
    padding-inline: 14px 10px;
    pointer-events: auto;
    position: sticky;
    width: max-content;
  }

  .app[data-phone] .refusal-notice.card {
    bottom: calc(
      var(--_mq-phone-bar-shown, var(--_mq-phone-bar-height)) + 2 *
        var(--mq-space-2) + var(--_mq-keyboard-inset, 0px)
    );
    max-width: none;
    width: 100%;
  }

  .refusal-notice.inline {
    background: var(--_mq-danger-surface);
    border-block-end: 1px solid var(--_mq-danger-border);
    flex: none;
    font-size: var(--mq-font-size-small);
    padding-block: var(--mq-space-2);
    padding-inline: var(--mq-space-4) var(--mq-space-2);
  }

  :is(dialog.sheet, .more-panel) > .refusal-notice.inline {
    border: 1px solid var(--_mq-danger-border);
    border-radius: var(--mq-radius-small);
    margin: var(--mq-space-3) 14px var(--mq-space-2);
    padding-block: var(--mq-space-2);
    padding-inline: var(--mq-space-3) var(--mq-space-2);
  }

  dialog.sheet > .refusal-notice.inline {
    margin-inline: var(--mq-space-4);
  }

  :is(dialog.sheet, .more-panel)
    > .refusal-notice.inline
    + :is(.sheet-body, .more-body) {
    border-block-start: 1px solid var(--mq-color-border);
  }

  .more-panel > .refusal-notice.inline + .more-body > :first-child,
  dialog.sheet
    > .refusal-notice.inline
    + .sheet-body
    > .more-body
    > :first-child {
    border-block-start: 0;
  }

  .refusal-notice > .icon {
    color: var(--mq-color-danger);
    margin-block-start: 2px;
  }

  .refusal-text {
    flex: 1 1 auto;
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .refusal-close {
    margin-block: -3px;
    margin-inline: 0 -2px;
  }

  .refusal-notice.card {
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
  }

  @starting-style {
    .refusal-notice.card {
      opacity: 0;
      transform: translateY(8px) scale(var(--_mq-pop-scale));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    @starting-style {
      .refusal-notice.card {
        transform: none;
      }
    }
  }

  @media (forced-colors: active) {
    .refusal-notice.inline {
      border-block-end: 1px solid CanvasText;
    }

    .refusal-notice.card,
    :is(dialog.sheet, .more-panel) > .refusal-notice.inline {
      border: 1px solid CanvasText;
    }
  }
`;

/**
 * Visible refusal notice, paired with `announcements.say` on non-modal
 * surfaces or with the pre-mounted `role="status"` region inside a modal
 * phone `<dialog.sheet>`.
 */
export const renderRefusalNotice = ({
  message,
  onClose,
  text,
  variant,
}: {
  message: string;
  onClose: (event: MouseEvent) => void;
  text: Text;
  variant: "card" | "inline";
}) => html`
  <div
    class=${`ui refusal-notice ${variant}`}
    data-place=${place("refusalNotice")}
    data-testid="refusal-notice"
  >
    ${ICONS.alert}
    <p class="refusal-text">${message}</p>
    <button
      aria-label=${text("bar.close")}
      class="icon-button refusal-close"
      data-action="close-refusal"
      data-tooltip=${text("bar.close")}
      type="button"
      @click=${onClose}
    >
      ${ICONS.close}
    </button>
  </div>
`;
