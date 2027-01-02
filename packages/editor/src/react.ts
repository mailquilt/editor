// React's JSX types `<mailquilt-editor>` and `<mailquilt-shell>` from this, which
// a React app adds with `/// <reference types="@mailquilt/editor/react" />`
// (or `import "@mailquilt/editor/react"`). Only types, as `react` is the app's own.
import type { DetailedHTMLProps, HTMLAttributes } from "react";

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
 * An element's props in React 19 JSX: HTML attributes, all custom-element
 * properties (including callbacks such as `uploadImage`, `saveRow`,
 * `updateSyncedRow`, and comment handlers, which React 19 sets directly as
 * properties), and the `mq-*` custom events both elements dispatch.
 */
export type MailquiltReactElementProps<
  Element extends HTMLElement,
  Props,
> = Omit<
  DetailedHTMLProps<HTMLAttributes<Element>, Element>,
  keyof Props | "onChange" | "onError"
> &
  Props & {
    "hide-email-style"?: boolean | undefined;
    "hide-locale-switcher"?: boolean | undefined;
    "hide-top-bar"?: boolean | undefined;
    "onmq-change"?: ((event: MailquiltChangeEvent) => void) | undefined;
    "onmq-error"?: ((event: MailquiltErrorEvent) => void) | undefined;
    "onmq-presence"?: ((event: MailquiltPresenceEvent) => void) | undefined;
    "onmq-selection-change"?:
      | ((event: MailquiltSelectionChangeEvent) => void)
      | undefined;
    "onmq-view-change"?:
      | ((event: MailquiltViewChangeEvent) => void)
      | undefined;
    "read-only"?: boolean | undefined;
  };

/** JSX props accepted by `<mailquilt-editor>` in React 19. */
export type MailquiltJsxProps = MailquiltReactElementProps<
  MailquiltEditor,
  MailquiltTemplateProps & {
    "not-on-device"?: MailquiltEditor["notOnDevice"] | undefined;
  }
>;

/** JSX props accepted by `<mailquilt-shell>` in React 19. */
export type MailquiltShellJsxProps = MailquiltReactElementProps<
  MailquiltShell,
  MailquiltShellTemplateProps & {
    "save-key"?: MailquiltShell["saveKey"] | undefined;
  }
>;

declare module "react" {
  // oxlint-disable-next-line typescript/no-namespace -- React declares JSX as a namespace, so only a namespace can extend it.
  namespace JSX {
    interface IntrinsicElements {
      "mailquilt-editor": MailquiltJsxProps;
      "mailquilt-shell": MailquiltShellJsxProps;
    }
  }
}
