import type { PluralOverrideId, StringId } from "../strings.js";

/**
 * A complete UI translation bundle for `@mailquilt/editor`, covering every
 * `StringId` in `STRINGS` plus optional CLDR plural overrides (`<id>.one`,
 * `.few`, `.many`, `.other`).
 *
 * Kept free of custom-element definitions so servers and SSR frameworks can
 * import locales safely.
 */
export type MailQuiltLocale = Readonly<
  Record<StringId, string> & Partial<Record<PluralOverrideId, string>>
>;

/** Built-in locale codes shipped in `@mailquilt/editor/locales`. */
export type LocaleCode =
  | "ar"
  | "de"
  | "en"
  | "es"
  | "fr"
  | "he"
  | "ja"
  | "pt-BR";
