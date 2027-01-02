import type { MailquiltStrings } from "../strings.js";
import { ar } from "./ar.js";
import { de } from "./de.js";
import { en } from "./en.js";
import { es } from "./es.js";
import { fr } from "./fr.js";
import { he } from "./he.js";
import { it } from "./it.js";
import { ja } from "./ja.js";
import { ko } from "./ko.js";
import { nl } from "./nl.js";
import { pl } from "./pl.js";
import { ptBR } from "./pt-br.js";
import { sv } from "./sv.js";
import { tr } from "./tr.js";
import type { LocaleCode, MailquiltLocale } from "./types.js";
import { zhCN } from "./zh-cn.js";
import { zhTW } from "./zh-tw.js";

export { ar } from "./ar.js";
export { de } from "./de.js";
export { en } from "./en.js";
export { es } from "./es.js";
export { fr } from "./fr.js";
export { he } from "./he.js";
export { it } from "./it.js";
export { ja } from "./ja.js";
export { ko } from "./ko.js";
export { nl } from "./nl.js";
export { pl } from "./pl.js";
export { ptBR } from "./pt-br.js";
export { sv } from "./sv.js";
export { tr } from "./tr.js";
export type { LocaleCode, MailquiltLocale } from "./types.js";
export { zhCN } from "./zh-cn.js";
export { zhTW } from "./zh-tw.js";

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
  "it",
  "nl",
  "pl",
  "ko",
  "zh-CN",
  "zh-TW",
  "tr",
  "sv",
] as const;

/** Map of every shipped locale by its canonical BCP 47 code. */
export const LOCALES: Readonly<Record<LocaleCode, MailquiltLocale>> = {
  ar,
  de,
  en,
  es,
  fr,
  he,
  it,
  ja,
  ko,
  nl,
  pl,
  "pt-BR": ptBR,
  sv,
  tr,
  "zh-CN": zhCN,
  "zh-TW": zhTW,
};

const BY_LOWER = new Map<string, MailquiltLocale>([
  ["ar", ar],
  ["de", de],
  ["en", en],
  ["es", es],
  ["fr", fr],
  ["he", he],
  ["it", it],
  ["iw", he],
  ["ja", ja],
  ["ko", ko],
  ["nl", nl],
  ["pl", pl],
  ["pt", ptBR],
  ["pt-br", ptBR],
  ["sv", sv],
  ["tr", tr],
  ["zh", zhCN],
  ["zh-cn", zhCN],
  ["zh-hans", zhCN],
  ["zh-hans-cn", zhCN],
  ["zh-hans-sg", zhCN],
  ["zh-hant", zhTW],
  ["zh-hant-hk", zhTW],
  ["zh-hant-tw", zhTW],
  ["zh-hk", zhTW],
  ["zh-mo", zhTW],
  ["zh-sg", zhCN],
  ["zh-tw", zhTW],
]);

/**
 * Looks up a built-in locale by BCP 47 tag (case-insensitive, with script,
 * region, and base language fallback such as `"es-MX"` → `es`, `"pt-br"` →
 * `ptBR`, `"zh-Hans-US"` → `zhCN`, and `"zh-Hant-SG"` → `zhTW`). Returns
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
  const [base, ...subtags] = normalized.split("-");
  if (base === "zh") {
    for (const subtag of subtags) {
      if (subtag === "hans") {
        return zhCN;
      }
      if (subtag === "hant") {
        return zhTW;
      }
    }
    for (const subtag of subtags) {
      if (subtag === "tw" || subtag === "hk" || subtag === "mo") {
        return zhTW;
      }
    }
    return zhCN;
  }
  return base === undefined ? undefined : BY_LOWER.get(base);
};

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const assignDefinedStrings = (
  target: Record<string, string>,
  source: MailquiltStrings
): void => {
  for (const key of Object.keys(source)) {
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }
    const value = (source as Readonly<Record<string, unknown>>)[key];
    if (typeof value === "string") {
      target[key] = value;
    }
  }
};

/**
 * Merges a base locale (a BCP 47 code resolved via `getLocale()`, a locale or
 * partial strings object, or `undefined`) with optional partial overrides into
 * a fresh plain strings object. Unknown locale codes start from an empty base
 * so the editor keeps its English defaults. `undefined` values and prototype
 * keys (`__proto__`, `constructor`, `prototype`) are ignored so overrides
 * never erase base translations or mutate prototypes.
 */
export const mergeStrings = (
  base: MailquiltStrings | string | undefined,
  overrides?: MailquiltStrings
): MailquiltStrings => {
  const result: Record<string, string> = {};
  if (typeof base === "string") {
    const resolved = getLocale(base);
    if (resolved !== undefined) {
      assignDefinedStrings(result, resolved);
    }
  } else if (base !== undefined) {
    assignDefinedStrings(result, base);
  }
  if (overrides !== undefined) {
    assignDefinedStrings(result, overrides);
  }
  return result;
};
