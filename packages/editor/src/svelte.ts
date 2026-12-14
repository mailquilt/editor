// Svelte's markup types `<mail-quilt>` and `<mail-quilt-shell>` from this,
// which a Svelte app adds with `/// <reference types="@mailquilt/editor/svelte" />`.
// Only types, as `svelte` is the app's own.
import type { HTMLAttributes } from "svelte/elements";

import type {
  MailQuiltShellTemplateProps,
  MailQuiltTemplateProps,
} from "./element-props.js";
import type { MailQuiltShell } from "./mail-quilt-shell.js";
import type {
  MailQuilt,
  MailQuiltChangeEvent,
  MailQuiltErrorEvent,
  MailQuiltPresenceEvent,
} from "./mail-quilt.js";

/**
 * An element's attributes in Svelte's markup: its properties, which Svelte sets
 * as properties because the element has them, and the events both elements fire.
 */
type SvelteElement<Element extends EventTarget, Props> = Omit<
  HTMLAttributes<Element>,
  keyof Props
> &
  Props & {
    "onmq-change"?: ((event: MailQuiltChangeEvent) => void) | null | undefined;
    "onmq-error"?: ((event: MailQuiltErrorEvent) => void) | null | undefined;
    "onmq-presence"?:
      | ((event: MailQuiltPresenceEvent) => void)
      | null
      | undefined;
  };

declare module "svelte/elements" {
  interface SvelteHTMLElements {
    "mail-quilt": SvelteElement<MailQuilt, MailQuiltTemplateProps>;
    "mail-quilt-shell": SvelteElement<
      MailQuiltShell,
      MailQuiltShellTemplateProps & {
        "save-key"?: MailQuiltShell["saveKey"] | undefined;
      }
    >;
  }
}
