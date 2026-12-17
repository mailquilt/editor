export interface MountHtmlCodeEditorOptions {
  ariaLabel?: string | undefined;
  onChange: (nextHtml: string) => void;
  onStepHistory?: ((step: "redo" | "undo") => boolean) | undefined;
  parent: HTMLElement;
  placeholder?: string | undefined;
  value: string;
  wrap: boolean;
}

export interface HtmlCodeEditorHandle {
  readonly destroy: () => void;
  readonly focus: () => void;
  readonly setValue: (next: string) => void;
  readonly setWrap: (wrap: boolean) => void;
}

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "command",
  "embed",
  "frame",
  "hr",
  "img",
  "input",
  "keygen",
  "link",
  "menuitem",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const MERGE_TAG_RE = /\{\{[^}\n]+\}\}|\*\|[^|\n]+\|\*/gu;
const TAG_NAME_RE = /^[A-Za-z][A-Za-z0-9:-]*/u;
const ATTR_NAME_RE = /^[^\s"'=<>`/]+/u;
const OPEN_TAG_BEFORE_GT_RE =
  /<(?<name>[A-Za-z][A-Za-z0-9:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^<>"'])*?)?$/u;
const STYLE_CLOSE_RE = /<\/style\b/iu;
const CSS_IDENT_RE = /^[@.#]?[A-Za-z_-][A-Za-z0-9_-]*/u;
const CSS_NUMBER_OR_COLOR_RE =
  /^(?:#[0-9A-Fa-f]{3,8}\b|-?\d+(?:\.\d+)?(?:%|px|em|rem|vh|vw|pt|s|ms)?)/u;

const EDITOR_CSS = `.mq-ce{background:var(--_mq-cm-bg);color:var(--mq-color-text);direction:ltr;display:flex;font-family:var(--_mq-font-family-code);font-size:var(--_mq-cm-font-size,12.5px);height:100%;line-height:1.7;overflow:hidden;position:relative;width:100%}.mq-ce-gutter{background:var(--_mq-cm-gutter);border-inline-end:1px solid var(--mq-color-border);box-sizing:border-box;color:var(--_mq-cm-gutter-text);flex:none;font-variant-numeric:tabular-nums;min-width:40px;overflow:hidden;padding:12px 10px 12px 8px;text-align:end;user-select:none}.mq-ce-ln{box-sizing:border-box;line-height:1.7;margin:0 -10px 0 -8px;min-height:1.7em;padding:0 10px 0 8px}.mq-ce-ln[data-active]{background:var(--_mq-cm-active-line);color:var(--mq-color-text-muted)}.mq-ce-pane{flex:1 1 auto;height:100%;min-width:0;overflow:hidden;position:relative}.mq-ce-pre,.mq-ce-input{border:0;box-sizing:border-box;font:inherit;letter-spacing:normal;line-height:1.7;margin:0;padding:12px 14px;tab-size:2;word-spacing:normal}.mq-ce[data-wrap="true"] .mq-ce-pre,.mq-ce[data-wrap="true"] .mq-ce-input{overflow-wrap:anywhere;white-space:pre-wrap;word-break:normal}.mq-ce[data-wrap="false"] .mq-ce-pre,.mq-ce[data-wrap="false"] .mq-ce-input{overflow-wrap:normal;white-space:pre}.mq-ce-pre{height:100%;inset:0;overflow:hidden;pointer-events:none;position:absolute;width:100%}.mq-ce-line{margin:0 -14px;min-height:1.7em;padding:0 14px}.mq-ce-line[data-active]{background:var(--_mq-cm-active-line)}.mq-ce-input{background:transparent;caret-color:var(--mq-color-text);color:var(--mq-color-text);display:block;height:100%;outline:none;overflow:auto;position:relative;resize:none;-webkit-text-fill-color:transparent;width:100%}.mq-ce-input::selection{background:color-mix(in srgb,var(--mq-color-accent) 26%,transparent);-webkit-text-fill-color:transparent}.mq-ce-input::placeholder{color:var(--mq-color-text-muted);opacity:1;-webkit-text-fill-color:var(--mq-color-text-muted)}.mq-hl-t{color:var(--_mq-cm-tag)}.mq-hl-a{color:var(--_mq-cm-attr)}.mq-hl-s{color:var(--_mq-cm-str)}.mq-hl-c{color:var(--_mq-cm-cmt);font-style:italic}.mq-hl-p{color:var(--_mq-cm-punct)}.mq-hl-m{background:var(--_mq-cm-merge-bg);border-radius:3px;color:var(--_mq-cm-merge-fg)}`;

const adoptedRoots = new WeakSet<Document | ShadowRoot>();
const sharedSheets = new WeakMap<Document, CSSStyleSheet>();

const getSharedSheet = (doc: Document): CSSStyleSheet | undefined => {
  const cached = sharedSheets.get(doc);
  if (cached) {
    return cached;
  }
  const SheetCtor =
    doc.defaultView?.CSSStyleSheet ??
    (typeof CSSStyleSheet === "undefined" ? undefined : CSSStyleSheet);
  if (
    typeof SheetCtor !== "function" ||
    typeof SheetCtor.prototype.replaceSync !== "function"
  ) {
    return undefined;
  }
  try {
    const sheet = new SheetCtor();
    sheet.replaceSync(EDITOR_CSS);
    sharedSheets.set(doc, sheet);
    return sheet;
  } catch {
    return undefined;
  }
};

const ensureStylesheet = (parent: HTMLElement) => {
  const root = parent.getRootNode();
  const doc = parent.ownerDocument;
  // Match structurally so ShadowRoots and Documents inside same-origin iframes work.
  const isDocOrShadow =
    root === doc ||
    (typeof root === "object" &&
      root !== null &&
      "host" in root &&
      (root as Node).nodeType === 11);
  if (!isDocOrShadow || adoptedRoots.has(root as Document | ShadowRoot)) {
    return;
  }
  const targetRoot = root as Document | ShadowRoot;
  const sheet = getSharedSheet(doc);
  if (sheet && "adoptedStyleSheets" in targetRoot) {
    try {
      targetRoot.adoptedStyleSheets = [...targetRoot.adoptedStyleSheets, sheet];
      adoptedRoots.add(targetRoot);
      return;
    } catch {
      // Fall back to an inline <style> element if adoption is rejected.
    }
  }
  const style = doc.createElement("style");
  style.textContent = EDITOR_CSS;
  if (targetRoot === doc) {
    doc.head?.append(style);
  } else if (
    "append" in targetRoot &&
    typeof targetRoot.append === "function"
  ) {
    targetRoot.append(style);
  }
  adoptedRoots.add(targetRoot);
};

const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

interface LineBuilder {
  emit: (cls: string | null, text: string) => void;
  emitWithMergeTags: (baseCls: string | null, text: string) => void;
  lines: string[];
}

const createLineBuilder = (): LineBuilder => {
  const lines: string[] = [""];

  const emit = (cls: string | null, text: string) => {
    if (text.length === 0) {
      return;
    }
    const parts = text.split("\n");
    for (let p = 0; p < parts.length; p += 1) {
      if (p > 0) {
        lines.push("");
      }
      const segment = parts[p] as string;
      if (segment.length === 0) {
        continue;
      }
      const escaped = escapeHtml(segment);
      const last = lines.length - 1;
      lines[last] += cls ? `<span class="${cls}">${escaped}</span>` : escaped;
    }
  };

  const emitWithMergeTags = (baseCls: string | null, text: string) => {
    if (!text.includes("{{") && !text.includes("*|")) {
      emit(baseCls, text);
      return;
    }
    MERGE_TAG_RE.lastIndex = 0;
    let cursor = 0;
    for (const match of text.matchAll(MERGE_TAG_RE)) {
      const start = match.index;
      if (start > cursor) {
        emit(baseCls, text.slice(cursor, start));
      }
      emit("mq-hl-m", match[0]);
      cursor = start + match[0].length;
    }
    if (cursor < text.length) {
      emit(baseCls, text.slice(cursor));
    }
  };

  return { emit, emitWithMergeTags, lines };
};

const scanQuotedCssEnd = (cssText: string, start: number, quote: string) => {
  let end = start + 1;
  while (end < cssText.length) {
    if (cssText[end] === "\\" && end + 1 < cssText.length) {
      end += 2;
      continue;
    }
    end += 1;
    if (cssText[end - 1] === quote) {
      break;
    }
  }
  return end;
};

const cssIdentClass = (inBraces: boolean, expectingValue: boolean) => {
  if (!inBraces) {
    return "mq-hl-t";
  }
  return expectingValue ? "mq-hl-s" : "mq-hl-a";
};

const matchMergeTagAt = (text: string, index: number): string | undefined => {
  const ch = text[index];
  const next = text[index + 1];
  if (!((ch === "{" && next === "{") || (ch === "*" && next === "|"))) {
    return undefined;
  }
  MERGE_TAG_RE.lastIndex = index;
  const match = MERGE_TAG_RE.exec(text);
  return match && match.index === index ? match[0] : undefined;
};

const CSS_PUNCT = new Set(["{", "}", ":", ";", ","]);

const highlightCssBlock = (cssText: string, out: LineBuilder) => {
  let i = 0;
  let inBraces = false;
  let expectingValue = false;

  while (i < cssText.length) {
    const ch = cssText[i] as string;
    if (ch === "/" && cssText[i + 1] === "*") {
      const end = cssText.indexOf("*/", i + 2);
      const close = end === -1 ? cssText.length : end + 2;
      out.emit("mq-hl-c", cssText.slice(i, close));
      i = close;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const end = scanQuotedCssEnd(cssText, i, ch);
      out.emitWithMergeTags("mq-hl-s", cssText.slice(i, end));
      i = end;
      continue;
    }
    const mergeTag = matchMergeTagAt(cssText, i);
    if (mergeTag) {
      out.emit("mq-hl-m", mergeTag);
      i += mergeTag.length;
      continue;
    }
    if (CSS_PUNCT.has(ch)) {
      out.emit("mq-hl-p", ch);
      if (ch === "{") {
        inBraces = true;
        expectingValue = false;
      } else if (ch === "}") {
        inBraces = false;
        expectingValue = false;
      } else if (ch === ":" && inBraces) {
        expectingValue = true;
      } else if (ch === ";") {
        expectingValue = false;
      }
      i += 1;
      continue;
    }
    const tail = cssText.slice(i);
    const numMatch = CSS_NUMBER_OR_COLOR_RE.exec(tail);
    if (numMatch) {
      out.emit("mq-hl-s", numMatch[0]);
      i += numMatch[0].length;
      continue;
    }
    const idMatch = CSS_IDENT_RE.exec(tail);
    if (idMatch) {
      out.emit(cssIdentClass(inBraces, expectingValue), idMatch[0]);
      i += idMatch[0].length;
      continue;
    }
    out.emit(null, ch);
    i += 1;
  }
};

const scanTagAttributes = (
  source: string,
  start: number,
  out: LineBuilder
): { end: number; selfClosing: boolean } => {
  let i = start;
  while (i < source.length) {
    const ch = source[i] as string;
    if (ch === ">") {
      out.emit("mq-hl-p", ">");
      return { end: i + 1, selfClosing: false };
    }
    if (ch === "/" && source[i + 1] === ">") {
      out.emit("mq-hl-p", "/>");
      return { end: i + 2, selfClosing: true };
    }
    if (/\s/u.test(ch)) {
      let wsEnd = i + 1;
      while (wsEnd < source.length && /\s/u.test(source[wsEnd] as string)) {
        wsEnd += 1;
      }
      out.emit(null, source.slice(i, wsEnd));
      i = wsEnd;
      continue;
    }
    if (ch === "=") {
      out.emit("mq-hl-p", "=");
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const close = source.indexOf(ch, i + 1);
      const end = close === -1 ? source.length : close + 1;
      out.emitWithMergeTags("mq-hl-s", source.slice(i, end));
      i = end;
      continue;
    }
    const attrMatch = ATTR_NAME_RE.exec(source.slice(i));
    if (attrMatch) {
      out.emitWithMergeTags("mq-hl-a", attrMatch[0]);
      i += attrMatch[0].length;
      continue;
    }
    out.emit(null, ch);
    i += 1;
  }
  return { end: i, selfClosing: false };
};

/**
 * Tokenizes email HTML (plus embedded `<style>` CSS and `{{...}}` / `*|...|*`
 * merge tags) into one escaped, syntax-highlighted HTML string per line.
 */
export const highlightEmailHtmlLines = (source: string): string[] => {
  const out = createLineBuilder();
  let i = 0;

  while (i < source.length) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      out.emitWithMergeTags(null, source.slice(i));
      break;
    }
    if (lt > i) {
      out.emitWithMergeTags(null, source.slice(i, lt));
    }

    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      const close = end === -1 ? source.length : end + 3;
      out.emit("mq-hl-c", source.slice(lt, close));
      i = close;
      continue;
    }

    if (source[lt + 1] === "!" || source[lt + 1] === "?") {
      const end = source.indexOf(">", lt + 2);
      const close = end === -1 ? source.length : end + 1;
      out.emit("mq-hl-c", source.slice(lt, close));
      i = close;
      continue;
    }

    const isClose = source[lt + 1] === "/";
    const nameStart = lt + (isClose ? 2 : 1);
    const nameMatch = TAG_NAME_RE.exec(source.slice(nameStart));
    if (!nameMatch) {
      out.emit(null, "<");
      i = lt + 1;
      continue;
    }

    const [tagName] = nameMatch;
    out.emit("mq-hl-p", isClose ? "</" : "<");
    out.emit("mq-hl-t", tagName);
    const afterTag = scanTagAttributes(source, nameStart + tagName.length, out);
    i = afterTag.end;

    if (
      !isClose &&
      !afterTag.selfClosing &&
      tagName.toLowerCase() === "style"
    ) {
      const closeMatch = STYLE_CLOSE_RE.exec(source.slice(i));
      const cssEnd = closeMatch ? i + closeMatch.index : source.length;
      highlightCssBlock(source.slice(i, cssEnd), out);
      i = cssEnd;
    }
  }

  return out.lines;
};

const findLastUnclosedTag = (before: string): string | undefined => {
  const stack: string[] = [];
  const tagRe =
    /<!--[\s\S]*?-->|<(?<slash>\/)?(?<name>[A-Za-z][A-Za-z0-9:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^<>"'])*?)?(?<self>\/)?>/gu;
  for (const match of before.matchAll(tagRe)) {
    const name = match.groups?.name;
    if (!name) {
      continue;
    }
    const lower = name.toLowerCase();
    if (match.groups?.self || VOID_TAGS.has(lower)) {
      continue;
    }
    if (match.groups?.slash) {
      for (let idx = stack.length - 1; idx >= 0; idx -= 1) {
        if ((stack[idx] as string).toLowerCase() === lower) {
          stack.splice(idx);
          break;
        }
      }
    } else {
      stack.push(name);
    }
  }
  return stack.at(-1);
};

export interface AutoCloseEdit {
  readonly cursorOffset: number;
  readonly insert: string;
  readonly replaceTo: number;
}

/**
 * Computes an HTML auto-closing insertion when the user types `>` or `/`.
 * Returns `undefined` when no closing tag should be inserted.
 */
export const computeAutoClose = (
  value: string,
  cursor: number,
  char: ">" | "/"
): AutoCloseEdit | undefined => {
  const before = value.slice(0, cursor);
  if (char === ">") {
    if (before.endsWith("--") || before.endsWith("/")) {
      return undefined;
    }
    const lastLt = before.lastIndexOf("<");
    const lastGt = before.lastIndexOf(">");
    if (lastLt === -1 || lastLt < lastGt) {
      return undefined;
    }
    const fragment = before.slice(lastLt);
    if (fragment.startsWith("</") || fragment.startsWith("<!")) {
      return undefined;
    }
    const match = OPEN_TAG_BEFORE_GT_RE.exec(fragment);
    const name = match?.groups?.name;
    if (!name || VOID_TAGS.has(name.toLowerCase())) {
      return undefined;
    }
    const nextChar = value[cursor];
    const replaceTo = cursor + (nextChar === ">" ? 1 : 0);
    return {
      cursorOffset: 1,
      insert: `></${name}>`,
      replaceTo,
    };
  }

  if (!before.endsWith("<")) {
    return undefined;
  }
  const openTag = findLastUnclosedTag(before.slice(0, -1));
  if (!openTag) {
    return undefined;
  }
  const replaceTo = cursor + (value[cursor] === ">" ? 1 : 0);
  const insert = `/${openTag}>`;
  return {
    cursorOffset: insert.length,
    insert,
    replaceTo,
  };
};

const lineIndexAt = (value: string, offset: number): number => {
  let line = 0;
  const limit = Math.min(offset, value.length);
  for (let i = 0; i < limit; i += 1) {
    if (value.codePointAt(i) === 10) {
      line += 1;
    }
  }
  return line;
};

export const mountHtmlCodeEditor = ({
  ariaLabel,
  onChange,
  onStepHistory,
  parent,
  placeholder,
  value,
  wrap,
}: MountHtmlCodeEditorOptions): HtmlCodeEditorHandle => {
  ensureStylesheet(parent);

  const isApple =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad|iPod/iu.test(navigator.platform);

  const root = document.createElement("div");
  root.className = "mq-ce";
  root.dataset.wrap = wrap ? "true" : "false";

  const gutter = document.createElement("div");
  gutter.className = "mq-ce-gutter";
  gutter.setAttribute("aria-hidden", "true");

  const pane = document.createElement("div");
  pane.className = "mq-ce-pane";

  const pre = document.createElement("pre");
  pre.className = "mq-ce-pre";
  pre.setAttribute("aria-hidden", "true");

  const textarea = document.createElement("textarea");
  textarea.className = "mq-ce-input";
  textarea.dataset.testid = "html-code-editor";
  textarea.spellcheck = false;
  textarea.autocomplete = "off";
  textarea.setAttribute("autocorrect", "off");
  textarea.setAttribute("autocapitalize", "off");
  if (ariaLabel) {
    textarea.setAttribute("aria-label", ariaLabel);
  }
  if (placeholder) {
    textarea.placeholder = placeholder;
  }
  textarea.value = value;

  pane.append(pre, textarea);
  root.append(gutter, pane);
  parent.replaceChildren(root);

  let currentWrap = wrap;
  let activeLine = -1;
  let lineNodes: HTMLDivElement[] = [];
  let gutterNodes: HTMLDivElement[] = [];
  let layoutFrame: number | undefined;
  let destroyed = false;

  const syncScroll = () => {
    pre.scrollTop = textarea.scrollTop;
    pre.scrollLeft = textarea.scrollLeft;
    gutter.scrollTop = textarea.scrollTop;
  };

  const syncWrappedGutterHeights = () => {
    if (destroyed) {
      return;
    }
    const { clientHeight, clientWidth } = textarea;
    if (clientWidth > 0) {
      pre.style.setProperty("width", `${clientWidth}px`);
    }
    if (clientHeight > 0) {
      pre.style.setProperty("height", `${clientHeight}px`);
      gutter.style.setProperty("height", `${clientHeight}px`);
    }
    if (!currentWrap) {
      for (const ln of gutterNodes) {
        ln.style.removeProperty("height");
      }
      syncScroll();
      return;
    }
    const heights = lineNodes.map((node) => node.offsetHeight);
    for (let idx = 0; idx < gutterNodes.length; idx += 1) {
      const height = heights[idx] ?? 0;
      const ln = gutterNodes[idx] as HTMLDivElement;
      if (height > 0) {
        ln.style.setProperty("height", `${height}px`);
      }
    }
    syncScroll();
  };

  const scheduleLayoutSync = () => {
    if (
      layoutFrame !== undefined ||
      typeof requestAnimationFrame !== "function"
    ) {
      return;
    }
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = undefined;
      syncWrappedGutterHeights();
    });
  };

  const updateActiveLine = () => {
    const nextLine = lineIndexAt(textarea.value, textarea.selectionStart ?? 0);
    if (nextLine === activeLine) {
      return;
    }
    if (activeLine >= 0) {
      const prevLine = lineNodes[activeLine];
      const prevGutter = gutterNodes[activeLine];
      if (prevLine) {
        delete prevLine.dataset.active;
      }
      if (prevGutter) {
        delete prevGutter.dataset.active;
      }
    }
    activeLine = nextLine;
    const nextLineEl = lineNodes[activeLine];
    const nextGutterEl = gutterNodes[activeLine];
    if (nextLineEl) {
      nextLineEl.dataset.active = "";
    }
    if (nextGutterEl) {
      nextGutterEl.dataset.active = "";
    }
  };

  const renderHighlight = (nextValue: string) => {
    const lines = highlightEmailHtmlLines(nextValue);
    const preFrag = document.createDocumentFragment();
    const nextLines: HTMLDivElement[] = [];
    for (const lineHtml of lines) {
      const div = document.createElement("div");
      div.className = "mq-ce-line";
      div.innerHTML = lineHtml.length > 0 ? lineHtml : "<br>";
      preFrag.append(div);
      nextLines.push(div);
    }
    pre.replaceChildren(preFrag);
    lineNodes = nextLines;

    if (gutterNodes.length !== lines.length) {
      const gFrag = document.createDocumentFragment();
      const nextGutter: HTMLDivElement[] = [];
      for (let n = 1; n <= lines.length; n += 1) {
        const div = document.createElement("div");
        div.className = "mq-ce-ln";
        div.textContent = String(n);
        gFrag.append(div);
        nextGutter.push(div);
      }
      gutter.replaceChildren(gFrag);
      gutterNodes = nextGutter;
    }

    activeLine = -1;
    updateActiveLine();
    scheduleLayoutSync();
  };

  const handleInput = () => {
    const next = textarea.value;
    renderHighlight(next);
    onChange(next);
  };

  const historyStepFor = (
    event: KeyboardEvent
  ): "redo" | "undo" | undefined => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) {
      return undefined;
    }
    const key = event.key.toLowerCase();
    if (key === "z") {
      return event.shiftKey ? "redo" : "undo";
    }
    if (!isApple && key === "y" && !event.shiftKey) {
      return "redo";
    }
    return undefined;
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) {
      return;
    }
    const step = historyStepFor(event);
    if (step) {
      if (onStepHistory?.(step)) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }

    if (
      !(event.metaKey || event.ctrlKey || event.altKey) &&
      (event.key === ">" || event.key === "/") &&
      textarea.selectionStart === textarea.selectionEnd
    ) {
      const pos = textarea.selectionStart;
      const edit = computeAutoClose(textarea.value, pos, event.key);
      if (edit) {
        event.preventDefault();
        textarea.setRangeText(edit.insert, pos, edit.replaceTo, "end");
        const nextCursor = pos + edit.cursorOffset;
        textarea.setSelectionRange(nextCursor, nextCursor);
        handleInput();
      }
    }
  };

  textarea.addEventListener("input", handleInput);
  textarea.addEventListener("keydown", handleKeyDown);
  textarea.addEventListener("scroll", syncScroll);
  textarea.addEventListener("keyup", updateActiveLine);
  textarea.addEventListener("click", updateActiveLine);
  textarea.addEventListener("focus", updateActiveLine);

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          scheduleLayoutSync();
        })
      : undefined;
  resizeObserver?.observe(textarea);

  renderHighlight(value);

  return {
    destroy: () => {
      destroyed = true;
      if (layoutFrame !== undefined) {
        cancelAnimationFrame(layoutFrame);
        layoutFrame = undefined;
      }
      resizeObserver?.disconnect();
      textarea.removeEventListener("input", handleInput);
      textarea.removeEventListener("keydown", handleKeyDown);
      textarea.removeEventListener("scroll", syncScroll);
      textarea.removeEventListener("keyup", updateActiveLine);
      textarea.removeEventListener("click", updateActiveLine);
      textarea.removeEventListener("focus", updateActiveLine);
      root.remove();
    },
    focus: () => {
      textarea.focus();
    },
    setValue: (next) => {
      if (textarea.value === next) {
        return;
      }
      const start = Math.min(textarea.selectionStart ?? 0, next.length);
      const end = Math.min(textarea.selectionEnd ?? 0, next.length);
      const focused =
        (parent.getRootNode() as Document | ShadowRoot).activeElement ===
        textarea;
      textarea.value = next;
      if (focused) {
        textarea.setSelectionRange(start, end);
      }
      renderHighlight(next);
    },
    setWrap: (nextWrap) => {
      if (currentWrap === nextWrap) {
        return;
      }
      currentWrap = nextWrap;
      root.dataset.wrap = nextWrap ? "true" : "false";
      scheduleLayoutSync();
    },
  };
};
