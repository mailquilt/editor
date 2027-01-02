import type { EmailDocument } from "@mailquilt/core";

import type { HostAppProperties } from "./host-app.js";
import type { MailquiltEditor } from "./mailquilt-editor.js";
import type { MailquiltShell } from "./mailquilt-shell.js";

/**
 * The properties a framework's template can bind on `<mailquilt-editor>` or
 * `<mailquilt-shell>`: each optional, with `value` also taking `null` to
 * empty the editor, as the setter does.
 */
type TemplateProps<Element, Props extends keyof Element> = {
  [Name in Props]?: Element[Name] | undefined;
} & {
  value?: EmailDocument | null | undefined;
};

/** Public properties of `<mailquilt-editor>` for framework template types. */
export type MailquiltTemplateProps = TemplateProps<
  MailquiltEditor,
  | "chrome"
  | "locale"
  | "notOnDevice"
  | "preset"
  | "theme"
  | keyof HostAppProperties
>;

/** Public properties of `<mailquilt-shell>` for framework template types. */
export type MailquiltShellTemplateProps = TemplateProps<
  MailquiltShell,
  | "actions"
  | "chrome"
  | "heading"
  | "locale"
  | "preset"
  | "saveKey"
  | "theme"
  | keyof HostAppProperties
>;
