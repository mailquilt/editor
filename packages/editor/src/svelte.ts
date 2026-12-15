// Svelte's markup types `<mailquilt-editor>` and `<mailquilt-shell>` from this,
// which a Svelte app adds with `/// <reference types="@mailquilt/editor/svelte" />`.
// Only types, as `svelte` is the app's own.
import type { HTMLAttributes } from "svelte/elements";

import type {
  MailquiltShellTemplateProps,
  MailquiltTemplateProps,
} from "./element-props.js";
import type {
  MailquiltEditor,
  MailquiltChangeEvent,
  MailquiltErrorEvent,
  MailquiltPresenceEvent,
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
    "onmq-change"?: ((event: MailquiltChangeEvent) => void) | null | undefined;
    "onmq-error"?: ((event: MailquiltErrorEvent) => void) | null | undefined;
    "onmq-presence"?:
      | ((event: MailquiltPresenceEvent) => void)
      | null
      | undefined;
  };

declare module "svelte/elements" {
  interface SvelteHTMLElements {
    "mailquilt-editor": SvelteElement<MailquiltEditor, MailquiltTemplateProps>;
    "mailquilt-shell": SvelteElement<
      MailquiltShell,
      MailquiltShellTemplateProps & {
        "save-key"?: MailquiltShell["saveKey"] | undefined;
      }
    >;
  }
}
