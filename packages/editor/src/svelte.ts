// Svelte's markup types `<mailquilt-editor>` and `<mailquilt-shell>` from this,
// which a Svelte app adds with `/// <reference types="@mailquilt/editor/svelte" />`.
// Only types, as `svelte` is the app's own.
import type { HTMLAttributes } from "svelte/elements";

import type {
  MailquiltShellTemplateProps,
  MailquiltTemplateProps,
} from "./element-props.js";
import type {
  MailquiltChangeEvent,
  MailquiltEditor,
  MailquiltErrorEvent,
  MailquiltPresenceEvent,
  MailquiltSelectionChangeEvent,
  MailquiltViewChangeEvent,
} from "./mailquilt-editor.js";
import type { MailquiltShell } from "./mailquilt-shell.js";

/**
 * An element's attributes in Svelte's markup: its properties, which Svelte sets
 * as properties because the element has them, and the events both elements fire.
 */
type SvelteElement<Element extends EventTarget, Props> = Omit<
  HTMLAttributes<Element>,
  keyof Props
> &
  Props & {
    "hide-email-style"?: boolean | null | undefined;
    "hide-locale-switcher"?: boolean | null | undefined;
    "hide-top-bar"?: boolean | null | undefined;
    "onmq-change"?: ((event: MailquiltChangeEvent) => void) | null | undefined;
    "onmq-error"?: ((event: MailquiltErrorEvent) => void) | null | undefined;
    "onmq-presence"?:
      | ((event: MailquiltPresenceEvent) => void)
      | null
      | undefined;
    "onmq-selection-change"?:
      | ((event: MailquiltSelectionChangeEvent) => void)
      | null
      | undefined;
    "onmq-view-change"?:
      | ((event: MailquiltViewChangeEvent) => void)
      | null
      | undefined;
    "read-only"?: boolean | null | undefined;
  };

declare module "svelte/elements" {
  interface SvelteHTMLElements {
    "mailquilt-editor": SvelteElement<
      MailquiltEditor,
      MailquiltTemplateProps & {
        "not-on-device"?: MailquiltEditor["notOnDevice"] | undefined;
      }
    >;
    "mailquilt-shell": SvelteElement<
      MailquiltShell,
      MailquiltShellTemplateProps & {
        "save-key"?: MailquiltShell["saveKey"] | undefined;
      }
    >;
  }
}
