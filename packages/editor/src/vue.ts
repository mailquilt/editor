// Vue's templates type `<mailquilt-editor>` and `<mailquilt-shell>` from this, which
// a Vue app adds with `/// <reference types="@mailquilt/editor/vue" />`. Only
// types, as `vue` is the app's own.
// Each of these is exported by every Vue 3. Vue's own `PublicProps` and `EmitFn`,
// which these spell out, aren't exported before 3.4 and 3.5.
import type {
  AllowedComponentProps,
  ComponentCustomProps,
  HTMLAttributes,
  VNodeProps,
} from "vue";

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
 * An element as Vue's templates read a component: its properties as props, and
 * the events both elements fire, as Vue's guide to Web Components types them.
 */
type VueElement<Element, Props> = new () => Element & {
  /** @deprecated Not on the element. Vue's templates read its props from here. */
  $props: Omit<HTMLAttributes, keyof Props> &
    Props &
    VNodeProps &
    AllowedComponentProps &
    ComponentCustomProps;
  /** @deprecated Not on the element. Vue's templates read its events from here. */
  $emit: ((name: "mq-change", event: MailquiltChangeEvent) => void) &
    ((name: "mq-error", event: MailquiltErrorEvent) => void) &
    ((name: "mq-presence", event: MailquiltPresenceEvent) => void) &
    ((
      name: "mq-selection-change",
      event: MailquiltSelectionChangeEvent
    ) => void) &
    ((name: "mq-view-change", event: MailquiltViewChangeEvent) => void);
};

declare module "vue" {
  interface GlobalComponents {
    "mailquilt-editor": VueElement<MailquiltEditor, MailquiltTemplateProps>;
    "mailquilt-shell": VueElement<MailquiltShell, MailquiltShellTemplateProps>;
  }
}
