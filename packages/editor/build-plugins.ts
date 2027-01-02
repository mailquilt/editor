import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Rolldown } from "tsdown";

const LIT_TAGS = new Set(["css", "html", "svg"]);

const REGEX_PRECEDING_KEYWORDS = new Set([
  "await",
  "case",
  "delete",
  "do",
  "else",
  "in",
  "instanceof",
  "new",
  "of",
  "return",
  "throw",
  "typeof",
  "void",
  "yield",
]);

const REGEX_PRECEDING_PUNCT = new Set([
  "",
  "(",
  "[",
  "{",
  ",",
  ";",
  ":",
  "=",
  "!",
  "&",
  "|",
  "?",
  "~",
  "^",
  "%",
  "+",
  "-",
  "*",
  "<",
  ">",
]);

const CSS_TIGHT_AROUND = new Set(["{", "}", ";", ",", ">", "~"]);

const shortenCssHex = (raw: string, start: number): string | undefined => {
  if (raw[start] !== "#" || start + 7 > raw.length) {
    return undefined;
  }
  const next = raw[start + 7];
  if (next !== undefined && /[0-9A-Za-z_-]/u.test(next)) {
    return undefined;
  }
  const r1 = raw[start + 1] as string;
  const r2 = raw[start + 2] as string;
  const g1 = raw[start + 3] as string;
  const g2 = raw[start + 4] as string;
  const b1 = raw[start + 5] as string;
  const b2 = raw[start + 6] as string;
  const hex = /^[0-9a-fA-F]{6}$/u;
  if (
    !hex.test(raw.slice(start + 1, start + 7)) ||
    r1.toLowerCase() !== r2.toLowerCase() ||
    g1.toLowerCase() !== g2.toLowerCase() ||
    b1.toLowerCase() !== b2.toLowerCase()
  ) {
    return undefined;
  }
  return `#${r1}${g1}${b1}`;
};

const isIdentStart = (code: number | undefined): boolean =>
  code !== undefined &&
  ((code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 ||
    code === 36);

const isIdentChar = (code: number | undefined): boolean =>
  isIdentStart(code) || (code !== undefined && code >= 48 && code <= 57);

const isWhitespace = (ch: string): boolean =>
  ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

const readQuotedEnd = (text: string, start: number): number => {
  const quote = text[start] as string;
  let i = start + 1;
  while (i < text.length) {
    const cur = text[i] as string;
    i += 1;
    if (cur === "\\" && i < text.length) {
      i += 1;
      continue;
    }
    if (cur === quote) {
      break;
    }
  }
  return i;
};

const readRegexEnd = (text: string, start: number): number => {
  let i = start + 1;
  let inClass = false;
  while (i < text.length) {
    const cur = text[i] as string;
    i += 1;
    if (cur === "\\" && i < text.length) {
      i += 1;
      continue;
    }
    if (cur === "[") {
      inClass = true;
      continue;
    }
    if (cur === "]") {
      inClass = false;
      continue;
    }
    if (cur === "/" && !inClass) {
      while (i < text.length && isIdentStart(text.codePointAt(i))) {
        i += 1;
      }
      break;
    }
    if (cur === "\n" || cur === "\r") {
      break;
    }
  }
  return i;
};

const shouldKeepCssSpace = (
  out: string,
  nextChar: string,
  isFirst: boolean
): boolean => {
  if (out.length === 0) {
    return !isFirst;
  }
  const prev = out.at(-1) ?? "";
  if (
    CSS_TIGHT_AROUND.has(prev) ||
    prev === ":" ||
    prev === "(" ||
    out.endsWith("*/") ||
    CSS_TIGHT_AROUND.has(nextChar) ||
    nextChar === ")" ||
    nextChar === "!"
  ) {
    return false;
  }
  return true;
};

const isLeadingZeroDecimal = (raw: string, i: number, out: string): boolean => {
  if (raw[i] !== "0" || raw[i + 1] !== ".") {
    return false;
  }
  const digit = raw[i + 2];
  if (digit === undefined || digit < "0" || digit > "9") {
    return false;
  }
  const prev = out.at(-1) ?? "";
  return (
    prev === ":" || prev === " " || prev === "," || prev === "(" || prev === "-"
  );
};

const maybeShortenHexAt = (
  raw: string,
  index: number,
  out: string,
  inDeclValue: boolean
): string | undefined => {
  if (!inDeclValue || raw[index] !== "#" || out.endsWith("url(")) {
    return undefined;
  }
  const prev = out.at(-1) ?? "";
  if (prev !== ":" && prev !== " " && prev !== "," && prev !== "(") {
    return undefined;
  }
  return shortenCssHex(raw, index);
};

interface CssScanState {
  inDeclValue: boolean;
  parenDepth: number;
}

const updateCssDeclState = (
  raw: string,
  index: number,
  ch: string,
  state: CssScanState
): void => {
  if (ch === "(") {
    state.parenDepth += 1;
    return;
  }
  if (ch === ")" && state.parenDepth > 0) {
    state.parenDepth -= 1;
    return;
  }
  if (ch === "{" || ch === "}" || ch === ";") {
    state.inDeclValue = false;
    return;
  }
  if (ch === ":" && state.parenDepth === 0) {
    const next = raw[index + 1];
    if (next === undefined || isWhitespace(next) || next === "#") {
      state.inDeclValue = true;
    }
  }
};

const minifyCssChunk = (
  raw: string,
  isFirst: boolean,
  isLast: boolean,
  state: CssScanState
): string => {
  let out = "";
  let i = 0;
  let pendingSpace = false;

  const flushSpace = (nextChar: string) => {
    if (!pendingSpace) {
      return;
    }
    pendingSpace = false;
    if (shouldKeepCssSpace(out, nextChar, isFirst)) {
      out += " ";
    }
  };

  while (i < raw.length) {
    const ch = raw[i] as string;
    if (ch === '"' || ch === "'") {
      flushSpace(ch);
      const end = readQuotedEnd(raw, i);
      out += raw.slice(i, end);
      i = end;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "*") {
      const end = raw.indexOf("*/", i + 2);
      const closeIndex = end === -1 ? raw.length : end + 2;
      if (raw[i + 2] === "!") {
        flushSpace("/");
        out += raw.slice(i, closeIndex);
      }
      i = closeIndex;
      continue;
    }
    if (isWhitespace(ch)) {
      pendingSpace = true;
      i += 1;
      continue;
    }
    if (ch === "}" && out.endsWith(";")) {
      out = out.slice(0, -1);
      pendingSpace = false;
    }
    flushSpace(ch);
    const shortHex = maybeShortenHexAt(raw, i, out, state.inDeclValue);
    if (shortHex) {
      out += shortHex;
      i += 7;
      continue;
    }
    if (isLeadingZeroDecimal(raw, i, out)) {
      i += 1;
      continue;
    }
    updateCssDeclState(raw, i, ch, state);
    out += ch;
    i += 1;
  }

  if (pendingSpace && !isLast && shouldKeepCssSpace(out, "a", isFirst)) {
    out += " ";
  }
  return out;
};

/**
 * Minifies the static chunks of a Lit `css` tagged template literal while
 * preserving quoted strings, `/*!` comments, descendant-selector spaces before
 * `:`, spaces around `+`/`-` (for `calc()`), and spaces adjacent to `${...}`.
 */
export const minifyCssQuasis = (quasis: readonly string[]): string[] => {
  const state: CssScanState = { inDeclValue: false, parenDepth: 0 };
  return quasis.map((raw, index) =>
    minifyCssChunk(raw, index === 0, index === quasis.length - 1, state)
  );
};

interface HtmlScanState {
  inTag: boolean;
  isSvg: boolean;
  pendingRawTag: "pre" | "textarea" | null;
  quote: string;
  rawTag: "pre" | "textarea" | null;
}

const RAW_OPEN_TAG_RE = /^<(?<name>pre|textarea)(?=[\s/>]|$)/iu;
const RAW_CLOSE_TAG_RE = /^<\/(?<name>pre|textarea)\s*>/iu;

const scanWhitespaceRun = (
  raw: string,
  start: number
): { end: number; hasNewline: boolean } => {
  let end = start;
  let hasNewline = false;
  while (end < raw.length && isWhitespace(raw[end] as string)) {
    if (raw[end] === "\n" || raw[end] === "\r") {
      hasNewline = true;
    }
    end += 1;
  }
  return { end, hasNewline };
};

const stepInsideTag = (
  raw: string,
  index: number,
  state: HtmlScanState
): { nextIndex: number; text: string } => {
  const ch = raw[index] as string;
  if (ch === '"' || ch === "'") {
    state.quote = ch;
    return { nextIndex: index + 1, text: ch };
  }
  if (ch === ">") {
    state.inTag = false;
    if (state.pendingRawTag) {
      state.rawTag = state.pendingRawTag;
      state.pendingRawTag = null;
    }
    return { nextIndex: index + 1, text: ch };
  }
  if (isWhitespace(ch)) {
    const { end } = scanWhitespaceRun(raw, index);
    const next = raw[end] ?? "";
    const drop = next === ">" || raw.slice(end, end + 2) === "/>";
    return { nextIndex: end, text: drop ? "" : " " };
  }
  return { nextIndex: index + 1, text: ch };
};

const stepRawTag = (
  raw: string,
  index: number,
  state: HtmlScanState
): { nextIndex: number; text: string } => {
  if (raw[index] === "<") {
    const closeMatch = RAW_CLOSE_TAG_RE.exec(raw.slice(index));
    if (closeMatch?.groups?.name?.toLowerCase() === state.rawTag) {
      state.rawTag = null;
      return { nextIndex: index + closeMatch[0].length, text: closeMatch[0] };
    }
  }
  return { nextIndex: index + 1, text: raw[index] as string };
};

const stepHtmlWhitespace = (
  raw: string,
  index: number,
  out: string,
  isFirst: boolean,
  isLast: boolean,
  isSvg: boolean
): { nextIndex: number; text: string } => {
  const { end, hasNewline } = scanWhitespaceRun(raw, index);
  if (!hasNewline) {
    return { nextIndex: end, text: raw.slice(index, end) };
  }
  const dropLeading = isFirst && out.length === 0 && raw[end] === "<";
  const dropTrailing = isLast && end === raw.length && out.endsWith(">");
  const dropSvgGap = isSvg && out.endsWith(">") && raw[end] === "<";
  return {
    nextIndex: end,
    text: dropLeading || dropTrailing || dropSvgGap ? "" : " ",
  };
};

const isTagStart = (raw: string, i: number): boolean =>
  raw[i] === "<" &&
  i + 1 < raw.length &&
  (isIdentStart(raw.codePointAt(i + 1)) || raw[i + 1] === "/");

const minifyHtmlChunk = (
  raw: string,
  isFirst: boolean,
  isLast: boolean,
  state: HtmlScanState
): string => {
  let out = "";
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i] as string;

    if (state.quote !== "") {
      out += ch;
      i += 1;
      if (ch === state.quote) {
        state.quote = "";
      }
      continue;
    }
    if (state.inTag) {
      const step = stepInsideTag(raw, i, state);
      out += step.text;
      i = step.nextIndex;
      continue;
    }
    if (state.rawTag !== null) {
      const step = stepRawTag(raw, i, state);
      out += step.text;
      i = step.nextIndex;
      continue;
    }
    if (raw.startsWith("<!--", i)) {
      const end = raw.indexOf("-->", i + 4);
      i = end === -1 ? raw.length : end + 3;
      continue;
    }
    if (isTagStart(raw, i)) {
      const rawOpen = RAW_OPEN_TAG_RE.exec(raw.slice(i));
      if (rawOpen?.groups?.name) {
        state.pendingRawTag = rawOpen.groups.name.toLowerCase() as
          | "pre"
          | "textarea";
      }
      state.inTag = true;
      out += ch;
      i += 1;
      continue;
    }
    if (isWhitespace(ch)) {
      const step = stepHtmlWhitespace(
        raw,
        i,
        out,
        isFirst,
        isLast,
        state.isSvg
      );
      out += step.text;
      i = step.nextIndex;
      continue;
    }
    out += ch;
    i += 1;
  }

  return out;
};

/**
 * Minifies the static chunks of a Lit `html` or `svg` tagged template literal.
 * Preserves whitespace inside `<pre>` and `<textarea>` elements, quoted
 * attribute values, and single-line inline spaces; strips HTML comments; and
 * collapses multi-line indentation without altering DOM text semantics.
 */
export const minifyHtmlQuasis = (
  quasis: readonly string[],
  isSvg = false
): string[] => {
  const state: HtmlScanState = {
    inTag: false,
    isSvg,
    pendingRawTag: null,
    quote: "",
    rawTag: null,
  };
  return quasis.map((raw, index) =>
    minifyHtmlChunk(raw, index === 0, index === quasis.length - 1, state)
  );
};

const skipCommentOrLiteral = (
  code: string,
  index: number,
  canBeRegex: boolean
): number => {
  const ch = code[index] as string;
  const next = code[index + 1] ?? "";

  if (ch === "/" && next === "/") {
    const nl = code.indexOf("\n", index + 2);
    return nl === -1 ? code.length : nl + 1;
  }
  if (ch === "/" && next === "*") {
    const end = code.indexOf("*/", index + 2);
    return end === -1 ? code.length : end + 2;
  }
  if (ch === '"' || ch === "'") {
    return readQuotedEnd(code, index);
  }
  if (ch === "/" && canBeRegex) {
    return readRegexEnd(code, index);
  }
  return -1;
};

const canStartRegexAfter = (lastToken: string): boolean =>
  REGEX_PRECEDING_PUNCT.has(lastToken) ||
  REGEX_PRECEDING_KEYWORDS.has(lastToken) ||
  lastToken === "=>";

const readIdentifierEnd = (code: string, start: number): number => {
  let end = start + 1;
  while (end < code.length && isIdentChar(code.codePointAt(end))) {
    end += 1;
  }
  return end;
};

const rebuildTemplate = (
  quasis: readonly string[],
  expressions: readonly string[],
  tag: string | null
): string => {
  let finalQuasis = quasis;
  if (tag === "css") {
    finalQuasis = minifyCssQuasis(quasis);
  } else if (tag === "html" || tag === "svg") {
    finalQuasis = minifyHtmlQuasis(quasis, tag === "svg");
  }

  let rebuilt = "`";
  for (let k = 0; k < finalQuasis.length; k += 1) {
    rebuilt += finalQuasis[k] as string;
    if (k < expressions.length) {
      rebuilt += `\${${expressions[k] as string}}`;
    }
  }
  return `${rebuilt}\``;
};

const isTaggedLitStart = (
  code: string,
  ident: string,
  afterIdent: number,
  lastNonSpaceChar: string
): boolean =>
  lastNonSpaceChar !== "." && LIT_TAGS.has(ident) && code[afterIdent] === "`";

const isCommentStart = (code: string, index: number): boolean =>
  code[index] === "/" && (code[index + 1] === "/" || code[index + 1] === "*");

/**
 * Minifies all Lit `css`, `html`, and `svg` tagged template literals in a JS/TS
 * source string without altering comments, strings, regexes, or `${...}` logic.
 */
export const minifyLitTemplatesInCode = (code: string): string => {
  const scanRange = (
    start: number,
    stopAtClosingBrace: boolean
  ): { end: number; output: string } => {
    let out = "";
    let i = start;
    let braceDepth = 0;
    let lastToken = "";
    let lastNonSpaceChar = "";

    while (i < code.length) {
      const ch = code[i] as string;
      if (stopAtClosingBrace && ch === "}" && braceDepth === 0) {
        return { end: i, output: out };
      }
      if (isWhitespace(ch)) {
        out += ch;
        i += 1;
        continue;
      }
      const skipped = skipCommentOrLiteral(
        code,
        i,
        canStartRegexAfter(lastToken)
      );
      if (skipped !== -1) {
        out += code.slice(i, skipped);
        if (!isCommentStart(code, i)) {
          lastToken = "literal";
          lastNonSpaceChar = code[skipped - 1] ?? "";
        }
        i = skipped;
        continue;
      }
      if (isIdentStart(code.codePointAt(i))) {
        const j = readIdentifierEnd(code, i);
        const ident = code.slice(i, j);
        if (isTaggedLitStart(code, ident, j, lastNonSpaceChar)) {
          const parsed = scanTemplate(j, ident);
          out += `${ident}${parsed.output}`;
          i = parsed.end;
          lastToken = "literal";
          lastNonSpaceChar = "`";
        } else {
          out += ident;
          lastToken = ident;
          lastNonSpaceChar = ident.at(-1) ?? "";
          i = j;
        }
        continue;
      }
      if (ch === "`") {
        const parsed = scanTemplate(i, null);
        out += parsed.output;
        i = parsed.end;
        lastToken = "literal";
        lastNonSpaceChar = "`";
        continue;
      }
      if (ch === "{") {
        braceDepth += 1;
      } else if (ch === "}" && braceDepth > 0) {
        braceDepth -= 1;
      }
      const token = ch === "=" && code[i + 1] === ">" ? "=>" : ch;
      out += token;
      lastToken = token;
      lastNonSpaceChar = token.at(-1) ?? "";
      i += token.length;
    }

    return { end: i, output: out };
  };

  const scanTemplate = (
    openBacktick: number,
    tag: string | null
  ): { end: number; output: string } => {
    const quasis: string[] = [];
    const expressions: string[] = [];
    let i = openBacktick + 1;
    let chunkStart = i;

    while (i < code.length) {
      const ch = code[i] as string;
      if (ch === "\\" && i + 1 < code.length) {
        i += 2;
        continue;
      }
      if (ch === "`") {
        quasis.push(code.slice(chunkStart, i));
        i += 1;
        break;
      }
      if (ch === "$" && code[i + 1] === "{") {
        quasis.push(code.slice(chunkStart, i));
        const expr = scanRange(i + 2, true);
        expressions.push(expr.output);
        i = expr.end + 1;
        chunkStart = i;
        continue;
      }
      i += 1;
    }

    return { end: i, output: rebuildTemplate(quasis, expressions, tag) };
  };

  return scanRange(0, false).output;
};

/** Rolldown plugin that minifies Lit `css`, `html`, and `svg` template literals. */
export const minifyLitTemplatesPlugin = (): Rolldown.Plugin => ({
  name: "minify-lit-templates",
  transform(code, id) {
    if (
      id.includes("node_modules") ||
      id.endsWith(".d.ts") ||
      !id.endsWith(".ts")
    ) {
      return null;
    }
    if (
      !code.includes("css`") &&
      !code.includes("html`") &&
      !code.includes("svg`")
    ) {
      return null;
    }
    const transformed = minifyLitTemplatesInCode(code);
    if (transformed === code) {
      return null;
    }
    return { code: transformed, map: null };
  },
});

const VIRTUAL_KEYS_ID = "\0mailquilt-string-keys";

const NON_ENGLISH_LOCALES: Readonly<Record<string, string>> = {
  "ar.ts": "ar",
  "de.ts": "de",
  "es.ts": "es",
  "fr.ts": "fr",
  "he.ts": "he",
  "it.ts": "it",
  "ja.ts": "ja",
  "ko.ts": "ko",
  "nl.ts": "nl",
  "pl.ts": "pl",
  "pt-br.ts": "ptBR",
  "sv.ts": "sv",
  "tr.ts": "tr",
  "zh-cn.ts": "zhCN",
  "zh-tw.ts": "zhTW",
};

/**
 * Packs a locale or strings map against the canonical `STRINGS` key order so
 * the string IDs are emitted once in a shared chunk instead of repeated across
 * `strings.js` and all non-English locale bundles.
 */
export const packStringsModule = (
  keys: readonly string[],
  exportName: string,
  entries: Readonly<Record<string, string>>,
  includeDefaultExport: boolean
): string => {
  const values: string[] = [];
  const keySet = new Set(keys);
  for (const key of keys) {
    if (!Object.hasOwn(entries, key)) {
      throw new Error(
        `Locale "${exportName}" is missing required key "${key}".`
      );
    }
    values.push(entries[key] as string);
  }
  const extra: Record<string, string> = {};
  for (const [key, value] of Object.entries(entries)) {
    if (!keySet.has(key)) {
      extra[key] = value;
    }
  }
  const hasExtra = Object.keys(extra).length > 0;
  const call = hasExtra
    ? `_u(${JSON.stringify(values)},${JSON.stringify(extra)})`
    : `_u(${JSON.stringify(values)})`;
  const lines = [
    `import{_u}from${JSON.stringify(VIRTUAL_KEYS_ID)};`,
    `export const ${exportName}=/*@__PURE__*/${call};`,
  ];
  if (includeDefaultExport) {
    lines.push(`export default ${exportName};`);
  }
  return lines.join("");
};

const PRIVATE_CSS_VAR_RE = /--_mq-[a-z0-9-]+/gu;

/** Private CSS custom properties preserved verbatim (read by browser tests). */
const PRESERVED_PRIVATE_CSS_VARS = new Set(["--_mq-hue"]);

const collectTsFiles = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectTsFiles(full, out);
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      out.push(full);
    }
  }
  return out;
};

/**
 * Builds a deterministic mapping from private `--_mq-*` CSS custom properties
 * (sorted by descending frequency, then alphabetically) to short `--_<base36>`
 * tokens, skipping preserved names.
 */
export const buildPrivateCssVarMap = (
  sources: readonly string[]
): Map<string, string> => {
  const counts = new Map<string, number>();
  for (const src of sources) {
    for (const [name] of src.matchAll(PRIVATE_CSS_VAR_RE)) {
      if (PRESERVED_PRIVATE_CSS_VARS.has(name)) {
        continue;
      }
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const sorted = [...counts.entries()].toSorted(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  );
  const map = new Map<string, string>();
  for (const [index, [name]] of sorted.entries()) {
    map.set(name, `--_${index.toString(36)}`);
  }
  return map;
};

/** Rewrites private `--_mq-*` custom property names using `varMap`. */
export const manglePrivateCssVarsInCode = (
  code: string,
  varMap: ReadonlyMap<string, string>
): string => {
  if (!code.includes("--_mq-")) {
    return code;
  }
  return code.replaceAll(
    PRIVATE_CSS_VAR_RE,
    (match) => varMap.get(match) ?? match
  );
};

/**
 * Rolldown plugin that shortens private `--_mq-*` custom properties consistently
 * across every chunk of `@mailquilt/editor` while leaving public `--mq-*`
 * theme tokens untouched.
 */
export const manglePrivateCssVarsPlugin = (
  packageDir: string
): Rolldown.Plugin => {
  const srcDir = path.resolve(packageDir, "src");
  let varMap: Map<string, string> | undefined;

  const getMap = () => {
    if (!varMap) {
      const files = collectTsFiles(srcDir);
      varMap = buildPrivateCssVarMap(
        files.map((file) => readFileSync(file, "utf-8"))
      );
    }
    return varMap;
  };

  return {
    name: "mangle-private-css-vars",
    transform(code, id) {
      if (
        id.includes("node_modules") ||
        id.endsWith(".d.ts") ||
        !id.endsWith(".ts") ||
        !code.includes("--_mq-")
      ) {
        return null;
      }
      const transformed = manglePrivateCssVarsInCode(code, getMap());
      return transformed === code ? null : { code: transformed, map: null };
    },
  };
};

/**
 * Rolldown plugin that deduplicates the 1,095 UI string keys across
 * `dist/strings.js` and `dist/locales/*.js` without touching `src/` or `.d.ts`.
 */
export const compactLocalesPlugin = (packageDir: string): Rolldown.Plugin => {
  const stringsPath = path.resolve(packageDir, "src/strings.ts");
  const localesDir = path.resolve(packageDir, "src/locales");
  let cachedKeys: readonly string[] | undefined;
  let cachedStrings: Readonly<Record<string, string>> | undefined;
  let importCounter = 0;

  const loadBaseStrings = async () => {
    if (cachedKeys && cachedStrings) {
      return { keys: cachedKeys, strings: cachedStrings };
    }
    importCounter += 1;
    const url = pathToFileURL(stringsPath);
    url.searchParams.set("v", `${Date.now()}-${importCounter}`);
    const mod = (await import(url.href)) as {
      STRINGS: Readonly<Record<string, string>>;
    };
    cachedStrings = mod.STRINGS;
    cachedKeys = Object.keys(mod.STRINGS);
    return { keys: cachedKeys, strings: cachedStrings };
  };

  return {
    async load(id) {
      if (id !== VIRTUAL_KEYS_ID) {
        return null;
      }
      const { keys } = await loadBaseStrings();
      return `const K=${JSON.stringify(keys)};export const _u=(v,e)=>{const o={};for(let i=0;i<K.length;i++)o[K[i]]=v[i];return e?Object.assign(o,e):o};`;
    },
    name: "compact-locales",
    resolveId(source) {
      if (source === VIRTUAL_KEYS_ID) {
        return VIRTUAL_KEYS_ID;
      }
      return null;
    },
    async transform(code, id) {
      if (id.endsWith(".d.ts") || code.startsWith("declare ")) {
        return null;
      }
      const resolved = path.resolve(id);
      if (resolved === stringsPath) {
        const { keys, strings } = await loadBaseStrings();
        return {
          code: packStringsModule(keys, "STRINGS", strings, false),
          map: null,
        };
      }
      if (path.dirname(resolved) === localesDir) {
        const baseName = path.basename(resolved);
        const exportName = NON_ENGLISH_LOCALES[baseName];
        if (!exportName) {
          return null;
        }
        const { keys } = await loadBaseStrings();
        importCounter += 1;
        const url = pathToFileURL(resolved);
        url.searchParams.set("v", `${Date.now()}-${importCounter}`);
        const mod = (await import(url.href)) as Record<
          string,
          Readonly<Record<string, string>>
        >;
        const entries = mod[exportName];
        if (!entries) {
          throw new Error(
            `Expected export "${exportName}" in ${resolved} while packing locales.`
          );
        }
        return {
          code: packStringsModule(keys, exportName, entries, true),
          map: null,
        };
      }
      return null;
    },
  };
};

const EXTERNAL_IMPORT_EXPORT_RE =
  /^(?:import|export)\s+(?!type\b)(?<clause>[\s\S]*?)\s+from\s+["'](?<spec>[^"']+)["'];/gmu;
const PUBLIC_VALUE_EXPORT_RE =
  /^export\s+\{(?<names>[\s\S]*?)\}\s+from\s+["'][^"']+["'];/gmu;

const BRIDGE_IGNORED_FILES = new Set([
  "react.ts",
  "strings.ts",
  "svelte.ts",
  "vue.ts",
]);

const parseNamedSpecifiers = (clause: string): string[] => {
  const open = clause.indexOf("{");
  const close = clause.lastIndexOf("}");
  if (open === -1 || close <= open) {
    return [];
  }
  const out: string[] = [];
  for (const rawPart of clause.slice(open + 1, close).split(",")) {
    const part = rawPart.trim();
    if (!part || part.startsWith("type ")) {
      continue;
    }
    const [orig] = part.split(/\s+as\s+/u);
    if (orig) {
      out.push(orig.trim());
    }
  }
  return out;
};

const parseExportedNames = (namesBlock: string): string[] => {
  const out: string[] = [];
  for (const rawPart of namesBlock.split(",")) {
    const part = rawPart.trim();
    if (!part || part.startsWith("type ")) {
      continue;
    }
    const parts = part.split(/\s+as\s+/u);
    const exported = (parts[1] ?? parts[0] ?? "").trim();
    if (exported) {
      out.push(exported);
    }
  }
  return out;
};

export interface EditorExternalMap {
  readonly externals: ReadonlyMap<string, readonly string[]>;
  readonly publicExports: readonly string[];
}

/**
 * Scans `packages/editor/src` to collect every non-type external module import
 * (plus `./strings.js`) and every value re-export from `src/index.ts`, so the
 * shared editor core in `dist/cdn/_editor.js` can be driven by either the
 * bundler bridge (`dist/_bridge-bundler.js`) or the CDN bridge
 * (`dist/cdn/_bridge.js`) with zero duplicated editor code.
 */
export const collectEditorExternals = (
  packageDir: string
): EditorExternalMap => {
  const srcDir = path.resolve(packageDir, "src");
  const localesDir = path.resolve(srcDir, "locales");
  const files = collectTsFiles(srcDir).filter(
    (file) =>
      !file.startsWith(`${localesDir}${path.sep}`) &&
      !BRIDGE_IGNORED_FILES.has(path.basename(file))
  );

  const collected = new Map<string, Set<string>>();
  for (const file of files) {
    const src = readFileSync(file, "utf-8");
    for (const match of src.matchAll(EXTERNAL_IMPORT_EXPORT_RE)) {
      const spec = match.groups?.spec;
      const clause = match.groups?.clause;
      if (!(spec && clause)) {
        continue;
      }
      if (spec.startsWith(".") && spec !== "./strings.js") {
        continue;
      }
      const names = parseNamedSpecifiers(clause);
      if (names.length === 0) {
        continue;
      }
      let set = collected.get(spec);
      if (!set) {
        set = new Set<string>();
        collected.set(spec, set);
      }
      for (const name of names) {
        set.add(name);
      }
    }
  }

  const indexSrc = readFileSync(path.join(srcDir, "index.ts"), "utf-8");
  const publicExports = new Set<string>();
  for (const match of indexSrc.matchAll(PUBLIC_VALUE_EXPORT_RE)) {
    const block = match.groups?.names;
    if (!block) {
      continue;
    }
    for (const name of parseExportedNames(block)) {
      publicExports.add(name);
    }
  }

  const externals = new Map<string, readonly string[]>();
  for (const [spec, set] of [...collected.entries()].toSorted(([a], [b]) =>
    a.localeCompare(b)
  )) {
    externals.set(spec, [...set].toSorted());
  }
  return {
    externals,
    publicExports: [...publicExports].toSorted(),
  };
};

export const MQ_DEPS_VIRTUAL_ID = "\0mq-deps";
export const MQ_CDN_ENTRY_VIRTUAL_ID = "\0mq-cdn-entry";
const MQ_EXT_PREFIX = "\0mq-ext:";

/** Editor source files that load lazily via dynamic `import()` and must stay out of `_editor.js`. */
const LAZY_ONLY_EDITOR_FILES = new Set([
  "ai-check-fix.ts",
  "ai-controller.ts",
  "ai-diff-canvas.ts",
  "ai-diff-plan.ts",
  "ai-drawer.ts",
  "ai-rewrite.ts",
  "check-dark-sim.ts",
  "check-fix.ts",
  "check-mode.ts",
  "collaboration-ui.ts",
  "html-code-editor.ts",
  "html-mode.ts",
  "lazy-ai.ts",
  "lazy-check.ts",
  "media-library.ts",
]);

/** Returns true for modules that belong in the eager shared `_editor.js` chunk. */
export const isEagerEditorModule = (
  packageDir: string,
  moduleId: string
): boolean => {
  if (moduleId === MQ_DEPS_VIRTUAL_ID || moduleId.startsWith(MQ_EXT_PREFIX)) {
    return true;
  }
  const srcDir = path.resolve(packageDir, "src");
  const resolved = path.resolve(moduleId);
  if (!resolved.startsWith(`${srcDir}${path.sep}`)) {
    return false;
  }
  const base = path.basename(resolved);
  return base !== "strings.ts" && !LAZY_ONLY_EDITOR_FILES.has(base);
};

/** Emits a standalone entry module that imports dependencies, boots `_editor.js`, and re-exports the public API. */
export const generateBootEntrySource = (
  externals: ReadonlyMap<string, readonly string[]>,
  publicExports: readonly string[],
  options: {
    readonly editorImport: string;
    readonly stringsImport: string;
  }
): string => {
  const lines: string[] = [
    `import{__boot}from${JSON.stringify(options.editorImport)};`,
  ];
  const entries: string[] = [];
  let symIndex = 0;

  for (const [spec, names] of externals) {
    const resolvedSpec = spec === "./strings.js" ? options.stringsImport : spec;
    const aliases: string[] = [];
    const props: string[] = [];
    for (const name of names) {
      const alias = `_e${symIndex}`;
      symIndex += 1;
      aliases.push(`${name} as ${alias}`);
      props.push(`${name}:${alias}`);
    }
    if (aliases.length > 0) {
      lines.push(
        `import{${aliases.join(",")}}from${JSON.stringify(resolvedSpec)};`
      );
    }
    entries.push(`${JSON.stringify(spec)}:{${props.join(",")}}`);
  }

  lines.push(`const _m=__boot({${entries.join(",")}});`);
  for (const name of publicExports) {
    lines.push(`export const ${name}=_m.${name};`);
  }
  return lines.join("\n");
};

const TRAILING_EXPORT_RE = /export\s*\{(?<spec>[^}]+)\}\s*;?\s*$/u;
const LEADING_BANNER_RE = /^(?<banner>\/\*![\s\S]*?\*\/\s*)/u;

const REEXPORT_FROM_RE =
  /export\s*\{(?<spec>[^}]+)\}\s*from\s*["'](?<target>[^"']+)["']\s*;?\s*$/u;

const parseExportPairs = (
  spec: string
): readonly { readonly exported: string; readonly local: string }[] => {
  const pairs: { exported: string; local: string }[] = [];
  for (const rawPart of spec.split(",")) {
    const part = rawPart.trim();
    if (!part) {
      continue;
    }
    const pieces = part.split(/\s+as\s+/u);
    const local = (pieces[0] ?? "").trim();
    const exported = (pieces[1] ?? pieces[0] ?? "").trim();
    if (local && exported) {
      pairs.push({ exported, local });
    }
  }
  return pairs;
};

/**
 * Wraps the minified eager editor chunk inside an idempotent `export function
 * __boot(deps)` initializer so top-level editor code never evaluates before
 * its dependencies are supplied, regardless of bundler chunk-hoisting order,
 * while keeping `export let` live bindings intact for lazy chunks.
 */
export const wrapEditorBootChunk = (
  code: string,
  publicExportMap: Readonly<Record<string, string>>
): string => {
  const bannerMatch = LEADING_BANNER_RE.exec(code);
  const banner = bannerMatch?.groups?.banner ?? "";
  const withoutBanner = code.slice(banner.length);
  const exportMatch = TRAILING_EXPORT_RE.exec(withoutBanner);
  if (!exportMatch?.groups?.spec) {
    throw new Error("Expected trailing export{...} block in _editor chunk.");
  }
  const body = withoutBanner.slice(0, exportMatch.index);
  const pairs = parseExportPairs(exportMatch.groups.spec);
  const locals = pairs.map((pair) => pair.local);
  const exported = pairs.map((pair) => pair.exported);
  const publicProps = Object.entries(publicExportMap)
    .map(([pub, target]) => (pub === target ? pub : `${pub}:${target}`))
    .join(",");
  return `${banner}const __MQ_BOOT_DEPS__={};let _mqBooted;export let ${exported.join(",")};export function __boot(_d){if(_mqBooted)return _mqBooted;Object.assign(__MQ_BOOT_DEPS__,_d);[${exported.join(",")}]=((()=>{${body};return[${locals.join(",")}]})());return _mqBooted={${publicProps}};}\n`;
};

/**
 * Rolldown plugin for `dist/cdn/` that builds:
 * - `_editor.js` (+ lazy chunks): zero-bare-import editor runtime wrapped in
 *   `__boot(deps)`, shared by both `dist/index.js` and `dist/cdn/index.js`
 * - `index.js` (+ lazy `compile-html` and `check-email`): bundled CDN deps that
 *   call `__boot(deps)` on `./_editor.js`
 */
export const sharedCdnCorePlugin = (packageDir: string): Rolldown.Plugin => {
  const srcDir = path.resolve(packageDir, "src");
  const stringsPath = path.resolve(srcDir, "strings.ts");
  let cached: EditorExternalMap | undefined;
  const getMap = () => {
    cached ??= collectEditorExternals(packageDir);
    return cached;
  };

  return {
    generateBundle(_options, bundle) {
      const entryChunk = bundle["_editor.js"];
      if (!entryChunk || entryChunk.type !== "chunk") {
        throw new Error("Expected _editor.js chunk in dist/cdn bundle.");
      }
      if (entryChunk.imports.length === 0) {
        const publicMap = Object.fromEntries(
          getMap().publicExports.map((name) => [name, name])
        );
        entryChunk.code = wrapEditorBootChunk(entryChunk.code, publicMap);
        return;
      }
      if (entryChunk.imports.length !== 1) {
        throw new Error(
          `_editor.js must depend on at most one eager group chunk; found: ${entryChunk.imports.join(", ")}`
        );
      }
      const [groupName] = entryChunk.imports;
      const groupChunk = groupName ? bundle[groupName] : undefined;
      if (!groupChunk || groupChunk.type !== "chunk") {
        throw new Error(`Expected eager group chunk ${groupName}.`);
      }
      if (groupChunk.imports.length > 0) {
        throw new Error(
          `${groupName} must have zero static chunk imports so __boot(deps) is order-independent; found: ${groupChunk.imports.join(", ")}`
        );
      }
      const reexportMatch = REEXPORT_FROM_RE.exec(entryChunk.code);
      if (!reexportMatch?.groups?.spec) {
        throw new Error("Expected re-export statement in _editor.js.");
      }
      const publicMap: Record<string, string> = {};
      for (const pair of parseExportPairs(reexportMatch.groups.spec)) {
        publicMap[pair.exported] = pair.local;
      }
      groupChunk.code = wrapEditorBootChunk(groupChunk.code, publicMap);
      const bannerMatch = LEADING_BANNER_RE.exec(entryChunk.code);
      const banner = bannerMatch?.groups?.banner ?? "";
      entryChunk.code = `${banner}export{__boot}from${JSON.stringify(`./${groupName}`)};\n`;
    },
    load(id) {
      if (id === MQ_DEPS_VIRTUAL_ID) {
        return "export const _d=__MQ_BOOT_DEPS__;";
      }
      if (id === MQ_CDN_ENTRY_VIRTUAL_ID) {
        const { externals, publicExports } = getMap();
        return generateBootEntrySource(externals, publicExports, {
          editorImport: "./_editor.js",
          stringsImport: stringsPath,
        });
      }
      if (id.startsWith(MQ_EXT_PREFIX)) {
        const spec = id.slice(MQ_EXT_PREFIX.length);
        const names = getMap().externals.get(spec) ?? [];
        const exportsCode = names
          .map((name) => `export const ${name}=_m.${name};`)
          .join("");
        return `import{_d}from${JSON.stringify(MQ_DEPS_VIRTUAL_ID)};const _m=_d[${JSON.stringify(spec)}];${exportsCode}`;
      }
      return null;
    },
    name: "shared-cdn-core",
    resolveId(source, importer) {
      if (source === MQ_DEPS_VIRTUAL_ID || source === MQ_CDN_ENTRY_VIRTUAL_ID) {
        return source;
      }
      if (importer === MQ_CDN_ENTRY_VIRTUAL_ID && source === "./_editor.js") {
        return { external: true, id: source };
      }
      if (
        !importer ||
        importer.startsWith("\0") ||
        !path.resolve(importer).startsWith(`${srcDir}${path.sep}`)
      ) {
        return null;
      }
      const { externals } = getMap();
      if (externals.has(source)) {
        return `${MQ_EXT_PREFIX}${source}`;
      }
      if (source.startsWith(".")) {
        const candidate = path.resolve(
          path.dirname(importer),
          source.replace(/\.js$/u, ".ts")
        );
        if (candidate === stringsPath) {
          return `${MQ_EXT_PREFIX}./strings.js`;
        }
      }
      return null;
    },
  };
};

/**
 * Rolldown plugin for `dist/` that replaces `src/index.ts`'s JS output (while
 * leaving `.d.ts` generation untouched) with a tiny bundler entry that imports
 * bare dependencies, calls `__boot(deps)` on `./cdn/_editor.js`, and exports
 * the public API.
 */
export const bundlerEntryBridgePlugin = (
  packageDir: string
): Rolldown.Plugin => {
  const indexPath = path.resolve(packageDir, "src/index.ts");
  let cached: EditorExternalMap | undefined;
  const getMap = () => {
    cached ??= collectEditorExternals(packageDir);
    return cached;
  };

  return {
    name: "bundler-entry-bridge",
    resolveId(source, importer) {
      if (
        importer &&
        path.resolve(importer) === indexPath &&
        source === "./cdn/_editor.js"
      ) {
        return { external: true, id: source };
      }
      return null;
    },
    transform(code, id) {
      if (id.endsWith(".d.ts") || code.startsWith("declare ")) {
        return null;
      }
      if (path.resolve(id) !== indexPath) {
        return null;
      }
      const { externals, publicExports } = getMap();
      return {
        code: generateBootEntrySource(externals, publicExports, {
          editorImport: "./cdn/_editor.js",
          stringsImport: "./strings.js",
        }),
        map: null,
      };
    },
  };
};
