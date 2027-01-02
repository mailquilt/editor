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
  it as itLocale,
  ja,
  ko,
  LOCALE_CODES,
  LOCALES,
  mergeStrings,
  nl,
  pl,
  ptBR,
  sv,
  tr,
  zhCN,
  zhTW,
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
      "it",
      "nl",
      "pl",
      "ko",
      "zh-CN",
      "zh-TW",
      "tr",
      "sv",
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

  it("resolves locales case-insensitively and with script, region, and base language fallback via getLocale()", () => {
    expect({
      arRegion: getLocale("ar-EG") === ar,
      blank: getLocale("   "),
      deExact: getLocale("de") === de,
      empty: getLocale(""),
      enHans: getLocale("en-Hans") === en,
      enHk: getLocale("en-HK") === en,
      enRegion: getLocale("en-US") === en,
      esRegion: getLocale("es-MX") === es,
      frUnderscore: getLocale("fr_CA") === fr,
      heAlias: getLocale("iw") === he,
      heRegion: getLocale("he-IL") === he,
      itRegion: getLocale("it-CH") === itLocale,
      jaRegion: getLocale("ja-JP") === ja,
      koRegion: getLocale("ko-KR") === ko,
      nlRegion: getLocale("nl-BE") === nl,
      plRegion: getLocale("pl-PL") === pl,
      protoCtor: getLocale("constructor"),
      protoToString: getLocale("toString"),
      ptBase: getLocale("pt") === ptBR,
      ptLower: getLocale("pt-br") === ptBR,
      ptPortugal: getLocale("pt-PT") === ptBR,
      svRegion: getLocale("sv-FI") === sv,
      trRegion: getLocale("tr-TR") === tr,
      unknown: getLocale("tlh"),
      zhBase: getLocale("zh") === zhCN,
      zhCn: getLocale("zh-CN") === zhCN,
      zhHans: getLocale("zh-Hans") === zhCN,
      zhHansTw: getLocale("zh-Hans-TW") === zhCN,
      zhHansUs: getLocale("zh-Hans-US") === zhCN,
      zhHant: getLocale("zh-Hant") === zhTW,
      zhHantCn: getLocale("zh-Hant-CN") === zhTW,
      zhHantHkUnderscore: getLocale("zh_Hant_HK") === zhTW,
      zhHantSg: getLocale("zh-Hant-SG") === zhTW,
      zhHk: getLocale("zh-HK") === zhTW,
      zhMo: getLocale("zh-MO") === zhTW,
      zhSg: getLocale("zh-SG") === zhCN,
      zhTw: getLocale("zh-TW") === zhTW,
    }).toStrictEqual({
      arRegion: true,
      blank: undefined,
      deExact: true,
      empty: undefined,
      enHans: true,
      enHk: true,
      enRegion: true,
      esRegion: true,
      frUnderscore: true,
      heAlias: true,
      heRegion: true,
      itRegion: true,
      jaRegion: true,
      koRegion: true,
      nlRegion: true,
      plRegion: true,
      protoCtor: undefined,
      protoToString: undefined,
      ptBase: true,
      ptLower: true,
      ptPortugal: true,
      svRegion: true,
      trRegion: true,
      unknown: undefined,
      zhBase: true,
      zhCn: true,
      zhHans: true,
      zhHansTw: true,
      zhHansUs: true,
      zhHant: true,
      zhHantCn: true,
      zhHantHkUnderscore: true,
      zhHantSg: true,
      zhHk: true,
      zhMo: true,
      zhSg: true,
      zhTw: true,
    });
  });

  it("formats Polish CLDR plural categories (one, few, many) via createText()", () => {
    const text = createText(() => pl);
    expect({
      colsFew: text("more.columns", { count: 3 }),
      colsFew22: text("more.columns", { count: 22 }),
      colsMany: text("more.columns", { count: 5 }),
      colsMany0: text("more.columns", { count: 0 }),
      colsMany12: text("more.columns", { count: 12 }),
      colsMany25: text("more.columns", { count: 25 }),
      colsOne: text("more.columns", { count: 1 }),
      fixFew2: text("check.toFixMany", { count: 2 }),
      fixFew4: text("check.toFixMany", { count: 4 }),
      fixMany5: text("check.toFixMany", { count: 5 }),
      fixOne: text("check.toFixMany", { count: 1 }),
      passedFew: text("check.allPassed", { count: 2 }),
      passedMany: text("check.allPassed", { count: 5 }),
      passedOne: text("check.allPassed", { count: 1 }),
      tabFew: text("check.tabCount", { count: 3 }),
      tabMany: text("check.tabCount", { count: 5 }),
      tabOne: text("check.tabCount", { count: 1 }),
    }).toStrictEqual({
      colsFew: pl["more.columns.few"]?.replace("{count}", "3"),
      colsFew22: pl["more.columns.few"]?.replace("{count}", "22"),
      colsMany: pl["more.columns.many"]?.replace("{count}", "5"),
      colsMany0: pl["more.columns.many"]?.replace("{count}", "0"),
      colsMany12: pl["more.columns.many"]?.replace("{count}", "12"),
      colsMany25: pl["more.columns.many"]?.replace("{count}", "25"),
      colsOne: pl["more.columns.one"]?.replace("{count}", "1"),
      fixFew2: pl["check.toFixMany.few"]?.replace("{count}", "2"),
      fixFew4: pl["check.toFixMany.few"]?.replace("{count}", "4"),
      fixMany5: pl["check.toFixMany.many"]?.replace("{count}", "5"),
      fixOne: pl["check.toFixMany.one"]?.replace("{count}", "1"),
      passedFew: pl["check.allPassed.few"]?.replace("{count}", "2"),
      passedMany: pl["check.allPassed.many"]?.replace("{count}", "5"),
      passedOne: pl["check.allPassed.one"]?.replace("{count}", "1"),
      tabFew: pl["check.tabCount.few"]?.replace("{count}", "3"),
      tabMany: pl["check.tabCount.many"]?.replace("{count}", "5"),
      tabOne: pl["check.tabCount.one"]?.replace("{count}", "1"),
    });
  });

  it("merges locale codes, objects, and partial overrides safely via mergeStrings()", () => {
    const fromCode = mergeStrings("fr", { "topBar.undo": "Retour" });
    const fromRegionCode = mergeStrings("zh-Hant-SG", {
      "topBar.check": "檢查一下",
    });
    const fromObject = mergeStrings(itLocale, { "check.title": "Controlla" });
    const keepBase = mergeStrings("de", {
      "check.title": undefined,
      "topBar.undo": "Zurück",
    });
    const emptyOverride = mergeStrings("fr", { "check.title": "" });

    expect({
      codeRedo: fromCode["topBar.redo"],
      codeUndo: fromCode["topBar.undo"],
      emptyOverrideTitle: emptyOverride["check.title"],
      frUntouched: fr["topBar.undo"],
      keepBaseCheck: keepBase["check.title"],
      keepBaseUndo: keepBase["topBar.undo"],
      objectCheck: fromObject["check.title"],
      objectIsFresh: fromObject !== itLocale,
      objectUndo: fromObject["topBar.undo"],
      regionCheck: fromRegionCode["topBar.check"],
      regionLang: fromRegionCode.language,
      undefinedBase: mergeStrings(undefined, { "topBar.undo": "Custom" }),
      undefinedBoth: mergeStrings(undefined),
      unknownWithOverrides: mergeStrings("tlh", { "topBar.undo": "Undo!" }),
    }).toStrictEqual({
      codeRedo: fr["topBar.redo"],
      codeUndo: "Retour",
      emptyOverrideTitle: "",
      frUntouched: "Annuler",
      keepBaseCheck: de["check.title"],
      keepBaseUndo: "Zurück",
      objectCheck: "Controlla",
      objectIsFresh: true,
      objectUndo: itLocale["topBar.undo"],
      regionCheck: "檢查一下",
      regionLang: "zh-TW",
      undefinedBase: { "topBar.undo": "Custom" },
      undefinedBoth: {},
      unknownWithOverrides: { "topBar.undo": "Undo!" },
    });
  });

  it("ignores unsafe prototype keys, preserves immutability, and integrates with createText() in mergeStrings()", () => {
    const malicious = JSON.parse(
      '{"__proto__":{"polluted":"yes"},"constructor":"bad","prototype":"bad","topBar.undo":"Safe"}'
    ) as Record<string, string>;
    const safeMerged = mergeStrings(malicious, {
      ...JSON.parse('{"__proto__":{"polluted2":"yes"}}'),
      "topBar.redo": "Safe redo",
    });

    const baseObj = { "topBar.undo": "Before" };
    const overridesObj = { "topBar.redo": "After" };
    const mergedObj = mergeStrings(baseObj, overridesObj);

    const text = createText(() =>
      mergeStrings("es", { "topBar.undo": "Deshacer cambio" })
    );
    const fallbackText = createText(() =>
      mergeStrings("unknown-locale", { "topBar.undo": "Undo override" })
    );

    expect({
      baseUntouched: baseObj,
      fallbackRedo: fallbackText("topBar.redo"),
      fallbackUndo: fallbackText("topBar.undo"),
      hasCtor: Object.hasOwn(safeMerged, "constructor"),
      hasProto: Object.hasOwn(safeMerged, "__proto__"),
      hasPrototype: Object.hasOwn(safeMerged, "prototype"),
      mergedObj,
      overridesUntouched: overridesObj,
      polluted: ({} as Record<string, unknown>).polluted,
      polluted2: ({} as Record<string, unknown>).polluted2,
      safeRedo: safeMerged["topBar.redo"],
      safeUndo: safeMerged["topBar.undo"],
      textRedo: text("topBar.redo"),
      textUndo: text("topBar.undo"),
    }).toStrictEqual({
      baseUntouched: { "topBar.undo": "Before" },
      fallbackRedo: STRINGS["topBar.redo"],
      fallbackUndo: "Undo override",
      hasCtor: false,
      hasProto: false,
      hasPrototype: false,
      mergedObj: { "topBar.redo": "After", "topBar.undo": "Before" },
      overridesUntouched: { "topBar.redo": "After" },
      polluted: undefined,
      polluted2: undefined,
      safeRedo: "Safe redo",
      safeUndo: "Safe",
      textRedo: es["topBar.redo"],
      textUndo: "Deshacer cambio",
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
