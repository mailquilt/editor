// Lightweight inline text tokenizer for trusted site data strings
// (supporting `code`, **strong**, and [label](href)) so Astro templates render
// native elements without raw HTML interpolation.

export type InlineCodeSegment =
  | { readonly text: string; readonly type: "text" }
  | { readonly text: string; readonly type: "code" };

export type InlineSegment =
  | InlineCodeSegment
  | {
      readonly children: readonly InlineCodeSegment[];
      readonly type: "strong";
    }
  | {
      readonly external: boolean;
      readonly href: string;
      readonly text: string;
      readonly type: "link";
    };

const CODE_PATTERN = /`(?<code>[^`]+)`/gu;

const parseCodeOnly = (input: string): InlineCodeSegment[] => {
  const segments: InlineCodeSegment[] = [];
  let cursor = 0;

  for (const match of input.matchAll(CODE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ text: input.slice(cursor, start), type: "text" });
    }
    const { code } = match.groups ?? {};
    if (code !== undefined) {
      segments.push({ text: code, type: "code" });
    }
    cursor = start + match[0].length;
  }

  if (cursor < input.length) {
    segments.push({ text: input.slice(cursor), type: "text" });
  }

  return segments;
};

const INLINE_PATTERN =
  /`(?<code>[^`]+)`|\*\*(?<strongText>[^*]+)\*\*|\[(?<label>[^\]]+)\]\((?<href>[^)]+)\)/gu;

export const parseInline = (input: string): InlineSegment[] => {
  const segments: InlineSegment[] = [];
  let cursor = 0;

  for (const match of input.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ text: input.slice(cursor, start), type: "text" });
    }
    const { code, href, label, strongText } = match.groups ?? {};
    if (code !== undefined) {
      segments.push({ text: code, type: "code" });
    } else if (strongText !== undefined) {
      segments.push({ children: parseCodeOnly(strongText), type: "strong" });
    } else if (label !== undefined && href !== undefined) {
      segments.push({
        external: href.startsWith("http://") || href.startsWith("https://"),
        href,
        text: label,
        type: "link",
      });
    }
    cursor = start + match[0].length;
  }

  if (cursor < input.length) {
    segments.push({ text: input.slice(cursor), type: "text" });
  }

  return segments;
};
