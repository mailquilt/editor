// React's JSX types `<mail-quilt>` and `<mail-quilt-shell>` from this, which
// a React app adds with `/// <reference types="@mailquilt/editor/react" />`.
// Only types, as `react` is the app's own.
import type { DetailedHTMLProps, HTMLAttributes } from "react";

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
 * React 19 turns any custom-element prop starting with `on` whose value is a
 * function into `addEventListener(name.slice(2), fn)` rather than a property
 * write, so these callback properties are set on the element via a `ref`.
 */
type RefOnlyCallbackProp =
  | "onCreateComment"
  | "onDeleteComment"
  | "onReplyComment"
  | "onResolveComment"
  | "onSaveRow"
  | "onSyncedRowChange";

/**
 * An element's props in React 19 JSX: HTML attributes, its non-`on*`
 * properties (which React 19 sets as properties once the element is defined),
 * and the custom events both elements dispatch.
 */
export type MailQuiltReactElementProps<
  Element extends HTMLElement,
  Props,
> = Omit<
  DetailedHTMLProps<HTMLAttributes<Element>, Element>,
  keyof Props | "onChange" | "onError"
> &
  Omit<Props, RefOnlyCallbackProp> & {
    "onmq-change"?: ((event: MailQuiltChangeEvent) => void) | undefined;
    "onmq-error"?: ((event: MailQuiltErrorEvent) => void) | undefined;
    "onmq-presence"?: ((event: MailQuiltPresenceEvent) => void) | undefined;
  };

/** JSX props accepted by `<mail-quilt>` in React 19. */
export type MailQuiltJsxProps = MailQuiltReactElementProps<
  MailQuilt,
  MailQuiltTemplateProps
>;

/** JSX props accepted by `<mail-quilt-shell>` in React 19. */
export type MailQuiltShellJsxProps = MailQuiltReactElementProps<
  MailQuiltShell,
  MailQuiltShellTemplateProps & {
    "save-key"?: MailQuiltShell["saveKey"] | undefined;
  }
>;

declare module "react" {
  // oxlint-disable-next-line typescript/no-namespace -- React declares JSX as a namespace, so only a namespace can extend it.
  namespace JSX {
    interface IntrinsicElements {
      "mail-quilt": MailQuiltJsxProps;
      "mail-quilt-shell": MailQuiltShellJsxProps;
    }
  }
}
