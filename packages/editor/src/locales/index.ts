import { ar } from "./ar.js";
import { de } from "./de.js";
import { en } from "./en.js";
import { es } from "./es.js";
import { fr } from "./fr.js";
import { he } from "./he.js";
import { ja } from "./ja.js";
import { ptBR } from "./pt-br.js";
import type { LocaleCode, MailquiltLocale } from "./types.js";

export { ar } from "./ar.js";
export { de } from "./de.js";
export { en } from "./en.js";
export { es } from "./es.js";
export { fr } from "./fr.js";
export { he } from "./he.js";
export { ja } from "./ja.js";
export { ptBR } from "./pt-br.js";
export type { LocaleCode, MailquiltLocale } from "./types.js";

/** All built-in locale codes shipped in `@mailquilt/editor/locales`. */
export const LOCALE_CODES: readonly LocaleCode[] = [
  "en",
  "es",
  "fr",
  "de",
  "pt-BR",
  "ja",
  "ar",
  "he",
] as const;

/** Map of every shipped locale by its canonical BCP 47 code. */
export const LOCALES: Readonly<Record<LocaleCode, MailquiltLocale>> = {
  ar,
  de,
  en,
  es,
  fr,
  he,
  ja,
  "pt-BR": ptBR,
};

const BY_LOWER = new Map<string, MailquiltLocale>([
  ["ar", ar],
  ["de", de],
  ["en", en],
  ["es", es],
  ["fr", fr],
  ["he", he],
  ["iw", he],
  ["ja", ja],
  ["pt", ptBR],
  ["pt-br", ptBR],
]);

/**
 * Looks up a built-in locale by BCP 47 tag (case-insensitive, with base
 * language fallback such as `"es-MX"` → `es` and `"pt-br"` → `ptBR`). Returns
 * `undefined` when no shipped locale matches.
 */
export const getLocale = (code: string): MailquiltLocale | undefined => {
  const normalized = code.trim().replaceAll("_", "-").toLowerCase();
  if (normalized === "") {
    return undefined;
  }
  const exact = BY_LOWER.get(normalized);
  if (exact !== undefined) {
    return exact;
  }
  const [base] = normalized.split("-");
  return base === undefined ? undefined : BY_LOWER.get(base);
};
