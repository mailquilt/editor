import * as v from "valibot";

import { omitFromJsonSchema } from "./validation.js";

/**
 * An object JSON can hold, so not a list, a Date or a Map. A Proxy of one, as
 * Vue's reactive() makes, is one too.
 */
export const isPlainObject = (
  value: unknown
): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === "[object Object]";

/**
 * The object schemas let any object through, so props whose keys are all
 * optional would load a list, a Date or a Map as `{}`. Anything that isn't an
 * object is left for them to refuse.
 */
export const plainObject = v.check(
  (input: unknown) =>
    typeof input !== "object" || input === null || isPlainObject(input),
  "Expected an object, not a list or another kind of object"
);

/** Whether a plain object has no own prototype-polluting keys. */
export const hasSafeObjectKeys = (value: unknown): boolean =>
  !isPlainObject(value) ||
  !(
    Object.hasOwn(value, "__proto__") ||
    Object.hasOwn(value, "constructor") ||
    Object.hasOwn(value, "prototype")
  );

/** Refuses plain objects with own `__proto__`, `constructor`, or `prototype` keys. */
export const safeObjectKeys = omitFromJsonSchema(
  v.check(
    hasSafeObjectKeys,
    "Object keys cannot be __proto__, constructor, or prototype"
  )
);

const checkJsonValue = (value: unknown, seen: Set<object>): boolean => {
  if (
    value === null ||
    value === undefined ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value !== "object" || seen.has(value)) {
    return false;
  }
  if (Array.isArray(value)) {
    seen.add(value);
    const ok = value.every(
      (item) => item !== undefined && checkJsonValue(item, seen)
    );
    seen.delete(value);
    return ok;
  }
  if (!isPlainObject(value) || !hasSafeObjectKeys(value)) {
    return false;
  }
  seen.add(value);
  for (const item of Object.values(value)) {
    if (!checkJsonValue(item, seen)) {
      seen.delete(value);
      return false;
    }
  }
  seen.delete(value);
  return true;
};

/** Refuses non-JSON values (functions, Dates, Maps, NaN/Infinity, circular refs, or prototype keys). */
export const jsonObject = omitFromJsonSchema(
  v.check(
    (input: unknown) =>
      typeof input !== "object" ||
      input === null ||
      (isPlainObject(input) && checkJsonValue(input, new Set())),
    "Expected a JSON-serializable plain object without prototype keys"
  )
);

const caseInsensitive = (word: string) =>
  [...word]
    .map((character) =>
      /[a-z]/u.test(character)
        ? `[${character.toUpperCase()}${character}]`
        : character
    )
    .join("");

const RESERVED_FONT_KEYWORDS = [
  "revert-layer",
  "inherit",
  "initial",
  "unset",
  "revert",
  "default",
]
  .map(caseInsensitive)
  .join("|");

// Quoted names hold at least one word character (non-blank); unquoted names are
// space-separated CSS identifiers (not starting with a digit, -digit, or bare -)
// and never a CSS-wide keyword or `default`.
const SINGLE_QUOTED_FONT = String.raw`'[ ,"-]*\w[\w ,"-]*'`;
const DOUBLE_QUOTED_FONT = String.raw`"[ ,'-]*\w[\w ,'-]*"`;
const FONT_IDENT = String.raw`(?:[A-Za-z_]|-[A-Za-z_-])[\w-]*`;
const UNQUOTED_FONT = String.raw`(?!(?:${RESERVED_FONT_KEYWORDS})(?: *(?:,|$)))${FONT_IDENT}(?: +${FONT_IDENT})*`;
const FONT_ENTRY = String.raw` *(?:${SINGLE_QUOTED_FONT}|${DOUBLE_QUOTED_FONT}|${UNQUOTED_FONT}) *`;

/**
 * Valid CSS font family lists only, as both outputs put them in CSS, where a ;
 * or : would add rules of their own and a malformed entry makes CSS ignore the
 * whole declaration.
 */
export const fontFamilySchema = v.pipe(
  v.string(),
  v.regex(
    new RegExp(`^${FONT_ENTRY}(?:,${FONT_ENTRY})*$`, "u"),
    "Must be a list of font names"
  )
);

const LEGACY_FONT_FAMILY = /^(?=.*\w)(?:[\w ,-]|'[\w ,"-]*'|"[\w ,'-]*")*$/u;
const FONT_ENTRY_PATTERN = new RegExp(`^${FONT_ENTRY}$`, "u");

const splitUnquotedCommas = (value: string) => {
  const segments: string[] = [];
  let quote: string | undefined;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (quote !== undefined) {
      if (character === quote) {
        quote = undefined;
      }
    } else if (character === "'" || character === '"') {
      quote = character;
    } else if (character === ",") {
      segments.push(value.slice(start, index));
      start = index + 1;
    }
  }
  segments.push(value.slice(start));
  return segments;
};

const normalizeFontEntry = (raw: string): string[] => {
  const trimmed = raw.trim();
  if (!/\w/u.test(trimmed)) {
    return [];
  }
  if (FONT_ENTRY_PATTERN.test(trimmed)) {
    return [trimmed];
  }
  const unquoted = trimmed
    .replaceAll(/'(?<single>[^']*)'|"(?<double>[^"]*)"/gu, "$<single>$<double>")
    .trim();
  if (!unquoted.includes("'")) {
    return [`'${unquoted}'`];
  }
  if (!unquoted.includes('"')) {
    return [`"${unquoted}"`];
  }
  return [`'${unquoted.replaceAll("'", "")}'`];
};

/**
 * Rewrites a `fontFamily` saved under 0.3.0 into one `fontFamilySchema`
 * accepts, dropping blank entries and quoting legacy entries that don't match
 * CSS font syntax. Values outside what 0.3.0 accepted stay untouched for the
 * schema to refuse.
 */
export const migrateFontFamily = (value: string) => {
  if (v.is(fontFamilySchema, value) || !LEGACY_FONT_FAMILY.test(value)) {
    return value;
  }
  return splitUnquotedCommas(value).flatMap(normalizeFontEntry).join(", ");
};

/**
 * The families a font family names, in order, without their quotes, which
 * `fontFamilySchema` has checked close. A comma inside quotes is part of a name.
 * An unquoted name's spaces are one, as CSS reads them.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const fontFamilyNames = (fontFamily: string) =>
  (fontFamily.match(/\s*(?:'[^']*'|"[^"]*"|[^,]+)/gu) ?? [])
    .map((name) => name.trim())
    .map((name) =>
      /^["']/u.test(name) ? name.slice(1, -1) : name.replaceAll(/\s+/gu, " ")
    )
    .filter(Boolean);

/**
 * A web font's name, which the font families name it by when matching a font to
 * load. It can't hold a comma, a quote or anything else CSS would read as its own.
 */
export const webFontNameSchema = v.pipe(
  v.string(),
  v.regex(
    /^\w(?:[\w -]*\w)?$/u,
    "Must be one font name, of letters, digits, spaces and hyphens"
  )
);

const HOST_LABEL = String.raw`[\dA-Za-z]+(?:-+[\dA-Za-z]+)*`;
const WEB_FONT_PORT = String.raw`(?:6553[0-5]|655[0-2]\d|65[0-4]\d{2}|6[0-4]\d{3}|[0-5]\d{4}|\d{1,4})`;
const WEB_FONT_URL_PATTERN = new RegExp(
  `^[Hh][Tt][Tt][Pp][Ss]:\\/\\/${HOST_LABEL}(?:\\.${HOST_LABEL})*(?::${WEB_FONT_PORT})?(?:[#/?][\\w!#$%&*+,./:;=?@~-]*)?$`,
  "u"
);

/**
 * An allowlist, because the renderer writes the URL into a stylesheet `<link>`'s
 * `href` attribute and unescaped into an `@import`'s `url()`, so a quote, a
 * bracket, a space or a backslash would end it there. Only `https:`, which a
 * secure page loads. The host uses nonempty ASCII labels without edge hyphens,
 * as punycode writes any other, with no user name in front to hide it, and a
 * port from 0 through 65535. Either case of the scheme is spelled out, as the
 * JSON Schema's patterns can't have the i flag. After the pattern matches, a
 * runtime `new URL()` check rejects hosts like out-of-range IPv4 addresses that
 * JSON Schema's regex alone cannot express.
 */
export const webFontUrlSchema = v.pipe(
  v.string(),
  v.regex(
    WEB_FONT_URL_PATTERN,
    "Must be an https: URL with no quotes, brackets, spaces or backslashes"
  ),
  omitFromJsonSchema(
    v.check((value) => {
      try {
        return Boolean(new URL(value));
      } catch {
        return false;
      }
    }, "Must be a valid https: URL")
  )
);

/** A whole number of pixels, 1 or more. */
export const wholePixelsSchema = v.pipe(
  v.number(),
  v.safeInteger(),
  v.minValue(1)
);

/** A whole number of pixels from 0 to `max`. */
export const nonNegativePixelSchema = (max: number) =>
  v.pipe(v.number(), v.safeInteger(), v.minValue(0), v.maxValue(max));

export const pixelSchema = (max: number) =>
  v.pipe(wholePixelsSchema, v.maxValue(max));

export const MAX_FONT_SIZE = 200;

/** A font size, in whole pixels. */
export const fontSizeSchema = pixelSchema(MAX_FONT_SIZE);

/**
 * The colors MJML's strict check takes, which the export runs, so that an email
 * that loads can also be exported. So an alpha is written as 0.5, not .5, and a
 * channel can be up to 999, which CSS reads as 255. Either case is spelled out,
 * as the JSON Schema's patterns can't have the i flag.
 */
const HEX = String.raw`#[\dA-Fa-f]{3}(?:[\dA-Fa-f]{3})?`;
const CHANNELS = String.raw`\(\d{1,3}, ?\d{1,3}, ?\d{1,3}`;
const RGB = String.raw`[Rr][Gg][Bb]${CHANNELS}\)`;
const RGBA = String.raw`[Rr][Gg][Bb][Aa]${CHANNELS}, ?\d(?:\.\d{1,3})?\)`;

export const colorSchema = v.pipe(
  v.string(),
  v.regex(
    new RegExp(`^(?:${HEX}|${RGB}|${RGBA})$`, "u"),
    "Must be a color written as #rgb, #rrggbb, rgb(255, 0, 0) or rgba(255, 0, 0, 0.5), with at most one space after each comma"
  )
);

/**
 * A color as #rrggbb, which a color input takes, from one in a format above.
 * Its alpha is dropped. Nothing for text that isn't a color the schema accepts.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const hexColor = (color: string) => {
  if (!v.is(colorSchema, color)) {
    return;
  }
  if (/^#[\da-f]{3}$/iu.test(color)) {
    return color.replaceAll(/[\da-f]/giu, "$&$&").toLowerCase();
  }
  if (color.startsWith("#")) {
    return color.toLowerCase();
  }
  const channels = color.match(/\d{1,3}/gu)?.slice(0, 3);
  return (
    channels &&
    `#${channels
      .map((channel) =>
        Math.min(Number(channel), 255).toString(16).padStart(2, "0")
      )
      .join("")}`
  );
};

/**
 * For a color MJML paints in two layers, as on both parts of a button, where a
 * see-through one would come out darker than it should.
 */
export const solidColorSchema = v.pipe(
  v.string(),
  v.regex(
    new RegExp(`^(?:${HEX}|${RGB})$`, "u"),
    "Must be a solid color written as #rgb, #rrggbb or rgb(255, 0, 0), not rgba(), with at most one space after each comma"
  )
);
