import type { BlockType } from "@mailquilt/core";

import { STRINGS } from "./strings.js";
import type {
  MailquiltStrings,
  PluralOverrideId,
  PluralStringId,
  StringId,
} from "./strings.js";

/** The values a text's placeholders are filled with, by name. */
export type TextValues = Readonly<Record<string, number | string | undefined>>;

/** A text, in the Host app's words if it gives one, with its placeholders filled. */
export type Text = (id: StringId, values?: TextValues) => string;

/** A `{name}`, but not a `{{name}}`, which is a Merge Tag. */
const PLACEHOLDER = /(?<!\{)\{(?<name>\w+)\}(?!\})/gu;

/**
 * Fills each placeholder `values` has a value for. One it doesn't stays as
 * written, and what's filled in isn't read again.
 */
export const fill = (template: string, values: TextValues = {}) =>
  template.replaceAll(PLACEHOLDER, (placeholder, name: string) => {
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    return value === undefined ? placeholder : String(value);
  });

/** What a person calls a kind of Block. */
export const blockTypeName = (type: BlockType, text: Text) =>
  text(`block.${type}`);

/** The Host app's last `language` that isn't a language tag, said once. */
let refusedLanguage: string | undefined;

/**
 * Whether the Host app's `language` is a language tag, as Intl, which joins
 * lists and writes dates in it, throws on one that isn't, such as `en_US`. One
 * that isn't is said on the console once, by every editor on the page.
 */
const isLanguageTag = (language: string) => {
  try {
    Intl.getCanonicalLocales(language);
    return true;
  } catch {
    if (refusedLanguage !== language) {
      refusedLanguage = language;
      console.error(
        `<mailquilt-editor> left out strings.language, as it isn't a language tag such as en or pt-BR: ${JSON.stringify(language)}`
      );
    }
    return false;
  }
};

const PLURAL_BASE: Partial<Record<StringId, PluralStringId>> = {
  "check.allPassed": "check.allPassed",
  "check.tabCount": "check.tabCount",
  "check.toFixMany": "check.toFixMany",
  "check.toFixOne": "check.toFixMany",
  "more.columns": "more.columns",
  "more.oneColumn": "more.columns",
  "said.itemAdded": "said.itemAdded",
  "said.itemMoved": "said.itemMoved",
  "said.savedRowAdded": "said.savedRowAdded",
};

const pluralRules = new Map<string, Intl.PluralRules>();

const pluralCategory = (language: string, count: number) => {
  let rules = pluralRules.get(language);
  if (!rules) {
    rules = new Intl.PluralRules(language);
    pluralRules.set(language, rules);
  }
  return rules.select(count);
};

/**
 * Reads `strings()` each time, so a change to it shows on the next update.
 * Counted texts check an optional `<base>.<category>` CLDR plural override
 * first, then fall back to the base ID or English. A `language` that isn't a
 * language tag keeps English.
 */
export const createText =
  (strings: () => MailquiltStrings | undefined): Text =>
  (id, values) => {
    const given = strings();
    const pluralBase = PLURAL_BASE[id];
    if (pluralBase && typeof values?.count === "number" && given) {
      const givenLanguage = given.language;
      const language =
        typeof givenLanguage === "string" && isLanguageTag(givenLanguage)
          ? givenLanguage
          : STRINGS.language;
      const pluralId: PluralOverrideId = `${pluralBase}.${pluralCategory(language, values.count)}`;
      const pluralized = given[pluralId];
      if (typeof pluralized === "string") {
        return fill(pluralized, values);
      }
    }
    const replaced = given?.[id];
    const isUsable =
      typeof replaced === "string" &&
      (id !== "language" || isLanguageTag(replaced));
    return fill(isUsable ? replaced : STRINGS[id], values);
  };
