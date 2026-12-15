import path from "node:path";

import type { Rolldown } from "tsdown";

const CSS_TIGHT_AROUND = new Set(["{", "}", ";", ",", ">", "~"]);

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

const minifyStyleBlock = (css: string): string => {
  let out = "";
  let i = 0;
  let pendingSpace = false;

  const flushSpace = (nextChar: string) => {
    if (!pendingSpace) {
      return;
    }
    pendingSpace = false;
    const prev = out.at(-1) ?? "";
    if (
      out.length === 0 ||
      CSS_TIGHT_AROUND.has(prev) ||
      prev === ":" ||
      CSS_TIGHT_AROUND.has(nextChar)
    ) {
      return;
    }
    out += " ";
  };

  while (i < css.length) {
    const ch = css[i] as string;
    if (ch === '"' || ch === "'") {
      flushSpace(ch);
      const end = readQuotedEnd(css, i);
      out += css.slice(i, end);
      i = end;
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
    out += ch;
    i += 1;
  }

  return out;
};

const scanWhitespace = (
  text: string,
  start: number
): { end: number; hasNewline: boolean } => {
  let end = start;
  let hasNewline = false;
  while (end < text.length && isWhitespace(text[end] as string)) {
    if (text[end] === "\n" || text[end] === "\r") {
      hasNewline = true;
    }
    end += 1;
  }
  return { end, hasNewline };
};

const minifyHtmlMarkup = (html: string): string => {
  let out = "";
  let quote = "";
  let inTag = false;
  let i = 0;

  while (i < html.length) {
    const ch = html[i] as string;
    if (quote !== "") {
      out += ch;
      i += 1;
      if (ch === quote) {
        quote = "";
      }
      continue;
    }
    if (inTag) {
      if (ch === '"' || ch === "'") {
        quote = ch;
        out += ch;
        i += 1;
      } else if (ch === ">") {
        inTag = false;
        out += ch;
        i += 1;
      } else if (isWhitespace(ch)) {
        const { end } = scanWhitespace(html, i);
        const drop = html[end] === ">" || html.slice(end, end + 2) === "/>";
        if (!drop) {
          out += " ";
        }
        i = end;
      } else {
        out += ch;
        i += 1;
      }
      continue;
    }
    if (ch === "<") {
      inTag = true;
      out += ch;
      i += 1;
      continue;
    }
    if (isWhitespace(ch)) {
      const { end, hasNewline } = scanWhitespace(html, i);
      if (!hasNewline) {
        out += html.slice(i, end);
      } else if (
        !(out.endsWith(">") && html[end] === "<") &&
        out.length > 0 &&
        end < html.length
      ) {
        out += " ";
      }
      i = end;
      continue;
    }
    out += ch;
    i += 1;
  }

  return out;
};

const minifyInlineScript = (script: string): string =>
  script
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("//"))
    .join("\n");

/**
 * Compacts the static HTML, CSS, and script indentation inside `src/dev/html.ts`
 * without changing rendered markup, `${...}` interpolations, or script semantics.
 */
export const minifyDevHtmlTemplate = (template: string): string => {
  const styleMatch = /<style>(?<css>[\s\S]*?)<\/style>/u.exec(template);
  const scriptMatch = /<script type="module">(?<js>[\s\S]*?)<\/script>/u.exec(
    template
  );

  const styleMin = styleMatch?.groups?.css
    ? `<style>${minifyStyleBlock(styleMatch.groups.css)}</style>`
    : undefined;
  const scriptMin = scriptMatch?.groups?.js
    ? `<script type="module">${minifyInlineScript(scriptMatch.groups.js)}</script>`
    : undefined;

  let html = template;
  if (styleMatch && styleMin) {
    html = html.replace(styleMatch[0], "__MQ_STYLE__");
  }
  if (scriptMatch && scriptMin) {
    html = html.replace(scriptMatch[0], "__MQ_SCRIPT__");
  }

  let out = minifyHtmlMarkup(html);
  if (styleMin) {
    out = out.replace("__MQ_STYLE__", () => styleMin);
  }
  if (scriptMin) {
    out = out.replace("__MQ_SCRIPT__", () => scriptMin);
  }
  return out;
};

/** Rolldown plugin that compacts the embedded dev-server HTML template. */
export const minifyDevHtmlPlugin = (packageDir: string): Rolldown.Plugin => {
  const htmlPath = path.resolve(packageDir, "src/dev/html.ts");
  return {
    name: "minify-dev-html",
    transform(code, id) {
      if (id.endsWith(".d.ts") || path.resolve(id) !== htmlPath) {
        return null;
      }
      const start = code.indexOf("return `<!doctype html>");
      if (start === -1) {
        return null;
      }
      const openTick = code.indexOf("`", start);
      const htmlClose = code.indexOf("</html>\n`;", openTick);
      const closeTick =
        htmlClose === -1
          ? code.lastIndexOf("`")
          : htmlClose + "</html>\n".length;
      if (openTick === -1 || closeTick <= openTick) {
        return null;
      }
      const inner = code.slice(openTick + 1, closeTick);
      const minified = minifyDevHtmlTemplate(inner);
      return {
        code: `${code.slice(0, openTick + 1)}${minified}${code.slice(closeTick)}`,
        map: null,
      };
    },
  };
};
