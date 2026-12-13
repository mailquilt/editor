import type { EmailDocument } from "@mailquilt/core";

import type { HostAppProperties } from "./host-app.js";
import type { MailQuiltShell } from "./mail-quilt-shell.js";
import type { MailQuilt } from "./mail-quilt.js";

/**
 * The properties a framework's template can bind on `<mail-quilt>` or
 * `<mail-quilt-shell>`: each optional, with `value` also taking `null` to
 * empty the editor, as the setter does.
 */
type TemplateProps<Element, Props extends keyof Element> = {
  [Name in Props]?: Element[Name] | undefined;
} & {
  value?: EmailDocument | null | undefined;
};

/** Public properties of `<mail-quilt>` for framework template types. */
export type MailQuiltTemplateProps = TemplateProps<
  MailQuilt,
  "chrome" | "preset" | "theme" | keyof HostAppProperties
>;

/** Public properties of `<mail-quilt-shell>` for framework template types. */
export type MailQuiltShellTemplateProps = TemplateProps<
  MailQuiltShell,
  | "actions"
  | "chrome"
  | "heading"
  | "importEmail"
  | "preset"
  | "saveKey"
  | "theme"
  | keyof HostAppProperties
>;
