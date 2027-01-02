import { createEmail } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  buildLocaleOptions,
  normalizeLocale,
  resolveExportLocale,
} from "../src/locale-switcher.js";
import {
  ar,
  de,
  en,
  es,
  fr,
  getLocale,
  he,
  ja,
  LOCALE_CODES,
  LOCALES,
  ptBR,
} from "../src/locales/index.js";
import type { LocaleCode } from "../src/locales/index.js";
import { STRINGS } from "../src/strings.js";
import type { PluralStringId, StringId } from "../src/strings.js";
import { createText } from "../src/text.js";

const PLURAL_BASES = new Set<string>([
  "check.allPassed",
  "check.tabCount",
  "check.toFixMany",
  "more.columns",
  "said.itemAdded",
  "said.itemMoved",
  "said.savedRowAdded",
] satisfies readonly PluralStringId[]);

const PLURAL_CATEGORIES = new Set([
  "zero",
  "one",
  "two",
  "few",
  "many",
  "other",
]);

/** Single-brace `{placeholder}` names in a string, ignoring double-brace `{{merge_tag}}`. */
const placeholdersOf = (value: string): string[] => {
  const withoutMergeTags = value.replaceAll(/\{\{[^{}]*\}\}/gu, "");
  const names = Array.from(
    withoutMergeTags.matchAll(/\{(?<name>[a-zA-Z0-9_]+)\}/gu),
    (match) => match.groups?.name as string
  );
  return [...new Set(names)].toSorted();
};

const isAllowedPluralOverride = (key: string): boolean => {
  const lastDot = key.lastIndexOf(".");
  if (lastDot === -1) {
    return false;
  }
  return (
    PLURAL_BASES.has(key.slice(0, lastDot)) &&
    PLURAL_CATEGORIES.has(key.slice(lastDot + 1))
  );
};

const STRING_KEYS = Object.keys(STRINGS) as StringId[];

describe("@mailquilt/editor/locales", () => {
  it("exports every declared locale code with a valid BCP 47 language tag", () => {
    expect(LOCALE_CODES).toStrictEqual([
      "en",
      "es",
      "fr",
      "de",
      "pt-BR",
      "ja",
      "ar",
      "he",
    ]);
    expect(Object.keys(LOCALES).toSorted()).toStrictEqual(
      [...LOCALE_CODES].toSorted()
    );
    for (const code of LOCALE_CODES) {
      const locale = LOCALES[code];
      expect(locale.language).toBe(code);
      expect(() => new Intl.PluralRules(locale.language)).not.toThrow();
    }
  });

  it.each(LOCALE_CODES)(
    "locale %s covers 100% of STRINGS keys with matching placeholders and valid plural overrides",
    (code: LocaleCode) => {
      const locale = LOCALES[code] as Record<string, string>;
      const missing: string[] = [];
      const empty: string[] = [];
      const badPlaceholders: string[] = [];
      const unexpectedKeys: string[] = [];

      for (const key of STRING_KEYS) {
        if (!Object.hasOwn(locale, key)) {
          missing.push(key);
          continue;
        }
        const value = locale[key];
        if (typeof value !== "string" || value.trim() === "") {
          empty.push(key);
          continue;
        }
        const expectedPh = placeholdersOf(STRINGS[key]);
        const actualPh = placeholdersOf(value);
        if (JSON.stringify(actualPh) !== JSON.stringify(expectedPh)) {
          badPlaceholders.push(
            `${key}: expected [${expectedPh.join(",")}], got [${actualPh.join(",")}]`
          );
        }
      }

      for (const key of Object.keys(locale)) {
        if (Object.hasOwn(STRINGS, key)) {
          continue;
        }
        if (!isAllowedPluralOverride(key)) {
          unexpectedKeys.push(key);
          continue;
        }
        const baseKey = key.slice(0, key.lastIndexOf(".")) as StringId;
        const expectedPh = placeholdersOf(STRINGS[baseKey]);
        const actualPh = placeholdersOf(locale[key] ?? "");
        if (JSON.stringify(actualPh) !== JSON.stringify(expectedPh)) {
          badPlaceholders.push(
            `${key}: expected [${expectedPh.join(",")}], got [${actualPh.join(",")}]`
          );
        }
      }

      expect({
        badPlaceholders,
        empty,
        missing,
        unexpectedKeys,
      }).toStrictEqual({
        badPlaceholders: [],
        empty: [],
        missing: [],
        unexpectedKeys: [],
      });
    }
  );

  it("resolves locales case-insensitively and with base language fallback via getLocale()", () => {
    expect({
      arRegion: getLocale("ar-EG") === ar,
      deExact: getLocale("de") === de,
      enRegion: getLocale("en-US") === en,
      esRegion: getLocale("es-MX") === es,
      frUnderscore: getLocale("fr_CA") === fr,
      heAlias: getLocale("iw") === he,
      heRegion: getLocale("he-IL") === he,
      jaRegion: getLocale("ja-JP") === ja,
      ptBase: getLocale("pt") === ptBR,
      ptLower: getLocale("pt-br") === ptBR,
      protoCtor: getLocale("constructor"),
      protoToString: getLocale("toString"),
      unknown: getLocale("tlh"),
    }).toStrictEqual({
      arRegion: true,
      deExact: true,
      enRegion: true,
      esRegion: true,
      frUnderscore: true,
      heAlias: true,
      heRegion: true,
      jaRegion: true,
      protoCtor: undefined,
      protoToString: undefined,
      ptBase: true,
      ptLower: true,
      unknown: undefined,
    });
  });

  it("formats counted strings cleanly via createText() for every shipped locale", () => {
    for (const code of LOCALE_CODES) {
      const text = createText(() => LOCALES[code]);
      const one = text("check.toFixOne", { count: 1 });
      const many = text("check.toFixMany", { count: 3 });
      const passed = text("check.allPassed", { count: 5 });
      expect(one).toContain("1");
      expect(many).toContain("3");
      expect(passed).toContain("5");
    }
    // `more.oneColumn` renders cleanly without being shadowed by `more.columns.one`.
    expect(createText(() => ar)("more.oneColumn", { count: 1 })).toBe(
      ar["more.oneColumn"]
    );
    expect(createText(() => he)("more.oneColumn", { count: 1 })).toBe(
      he["more.oneColumn"]
    );
    // Hebrew defines CLDR `two` dual plurals.
    expect(createText(() => he)("more.columns", { count: 2 })).toBe(
      he["more.columns.two"]?.replace("{count}", "2")
    );
    expect(createText(() => he)("check.toFixMany", { count: 2 })).toBe(
      he["check.toFixMany.two"]?.replace("{count}", "2")
    );
  });

  it("normalizes locale values and resolves export locales including explicit null for the base email", () => {
    expect({
      empty: normalizeLocale(""),
      nullValue: normalizeLocale(null),
      padded: normalizeLocale(" fr "),
      undefinedValue: normalizeLocale(undefined),
      whitespace: normalizeLocale("   "),
    }).toStrictEqual({
      empty: undefined,
      nullValue: undefined,
      padded: "fr",
      undefinedValue: undefined,
      whitespace: undefined,
    });

    expect({
      activeFallback: resolveExportLocale(undefined, "fr"),
      baseWhenUnset: resolveExportLocale(undefined, undefined),
      emptyStringPreserved: resolveExportLocale("", "fr"),
      explicitBaseNull: resolveExportLocale(null, "fr"),
      explicitBaseNullWhenUnset: resolveExportLocale(null, undefined),
      explicitLocale: resolveExportLocale("de", "fr"),
    }).toStrictEqual({
      activeFallback: "fr",
      baseWhenUnset: undefined,
      emptyStringPreserved: "",
      explicitBaseNull: undefined,
      explicitBaseNullWhenUnset: undefined,
      explicitLocale: "de",
    });
  });

  it("deduplicates default and repeated translation locales in buildLocaleOptions()", () => {
    const text = createText(() => en);
    const base = createEmail();
    const doc = {
      ...base,
      settings: {
        ...base.settings,
        direction: "ltr" as const,
        language: "en-US",
      },
    };

    // 1. Explicit isDefault adopts label and direction, and avoids duplicating the entry.
    const withExplicitDefault = buildLocaleOptions(
      doc,
      [
        { code: "en", direction: "rtl", isDefault: true, label: "Primary EN" },
        { code: "fr", label: "Français" },
        { code: "ar", direction: "rtl", label: "العربية" },
      ],
      text
    );
    expect(
      withExplicitDefault.map(({ code, direction, label }) => ({
        code,
        direction,
        label,
      }))
    ).toStrictEqual([
      { code: undefined, direction: "rtl", label: "Primary EN" },
      { code: "fr", direction: "ltr", label: "Français" },
      { code: "ar", direction: "rtl", label: "العربية" },
    ]);

    // 2. Case-insensitive, trimmed document.settings.language match adopts custom label/direction.
    const withLanguageMatch = buildLocaleOptions(
      doc,
      [
        { code: " EN-us ", label: "English (US)" },
        { code: "fr", label: "Français" },
      ],
      text
    );
    expect(
      withLanguageMatch.map(({ code, direction, label }) => ({
        code,
        direction,
        label,
      }))
    ).toStrictEqual([
      { code: undefined, direction: "ltr", label: "English (US)" },
      { code: "fr", direction: "ltr", label: "Français" },
    ]);

    // 3. Multiple isDefault entries (first wins), duplicate codes dedupe, and stored casing is preserved.
    const withDuplicates = buildLocaleOptions(
      {
        ...doc,
        settings: { ...doc.settings, preheader: "Hello" },
        translations: {
          "en-US": { preheader: "Legacy copy" },
          FR: { preheader: "Bonjour" },
        },
      },
      [
        { code: "en-US", isDefault: true, label: "English Primary" },
        { code: "en-GB", isDefault: true, label: "English UK" },
        { code: "fr", label: "Français" },
        { code: "FR", label: "French duplicate" },
      ],
      text
    );
    expect(
      withDuplicates.map(({ code, label, progress }) => ({
        code,
        label,
        translated: progress?.translated,
      }))
    ).toStrictEqual([
      { code: undefined, label: "English Primary", translated: undefined },
      { code: "FR", label: "Français", translated: 1 },
    ]);

    // 4. Only the default entry returns a single option (so the switcher stays hidden).
    const onlyDefault = buildLocaleOptions(
      doc,
      [{ code: "en-US", isDefault: true, label: "English" }],
      text
    );
    expect(onlyDefault).toStrictEqual([
      { code: undefined, direction: "ltr", label: "English" },
    ]);

    // 5. Explicit isDefault with a different code infers direction from its code and keeps settings.language selectable.
    const docWithoutDir = {
      ...base,
      settings: { ...base.settings, language: "en-US" },
    };
    const explicitRtlDefault = buildLocaleOptions(
      docWithoutDir,
      [
        { code: "en-US", label: "English (US)" },
        { code: "ar", isDefault: true, label: "   " },
        { code: "de", label: "Deutsch" },
      ],
      text
    );
    expect(
      explicitRtlDefault.map(({ code, direction, label }) => ({
        code,
        direction,
        label,
      }))
    ).toStrictEqual([
      { code: undefined, direction: "rtl", label: "Default (EN-US)" },
      { code: "en-US", direction: "ltr", label: "English (US)" },
      { code: "de", direction: "ltr", label: "Deutsch" },
    ]);
  });
});
