import { sanitizeEmailHtmlWithReport } from "@mailquilt/core/internal";
import type { SanitizeEmailHtmlReport } from "@mailquilt/core/internal";

import { closestPlace } from "./editor-places.js";
import { STYLE, withoutStyles } from "./pasted-html.js";

/**
 * Bounded LRU-ish cache for sanitized canvas preview HTML so repeated Lit
 * renders of unchanged HTML or Custom Blocks don't re-run the sanitizer.
 */
const SANITIZE_CACHE_MAX = 100;
const sanitizeCache = new Map<string, SanitizeEmailHtmlReport>();

export const sanitizePreviewHtml = (
  rawHtml: string
): SanitizeEmailHtmlReport => {
  const cached = sanitizeCache.get(rawHtml);
  if (cached !== undefined) {
    return cached;
  }
  const report = sanitizeEmailHtmlWithReport(rawHtml, {
    allowMsoConditionals: false,
  });
  if (sanitizeCache.size >= SANITIZE_CACHE_MAX) {
    const oldest = sanitizeCache.keys().next().value;
    if (oldest !== undefined) {
      sanitizeCache.delete(oldest);
    }
  }
  sanitizeCache.set(rawHtml, report);
  return report;
};

/**
 * Prevents `<a>` navigation inside HTML & Custom Block canvas previews while
 * focusing the enclosing Block so clicking a link still selects the Block in
 * every browser (Chromium/Firefox otherwise focus the `<a>` inside the shadow root).
 */
export const preventPreviewLinkNavigation = (event: MouseEvent) => {
  for (const node of event.composedPath()) {
    if (node instanceof Element && node.tagName === "A") {
      event.preventDefault();
      if (event.type === "click" && event.currentTarget instanceof Element) {
        const block = closestPlace(event.currentTarget, "block");
        block?.focus({ focusVisible: false });
      }
      return;
    }
  }
};

const ISOLATED_HTML_STYLES = `
  :host {
    contain: layout paint;
    display: block;
    overflow: clip;
  }
  .isolated-body {
    box-sizing: border-box;
    margin: 0;
    overflow-wrap: break-word;
  }
  .isolated-body :where(img) {
    max-width: 100%;
  }
  .isolated-body :where(a) {
    cursor: default;
  }
`;

const blockShadowLinkNavigation = (event: Event) => {
  const { target } = event;
  // Compare structurally so targets from same-origin iframes match across realms.
  const element =
    target && typeof target === "object" && "closest" in target
      ? (target as Element)
      : (target as Node | null)?.parentElement;
  if (
    element &&
    typeof element.closest === "function" &&
    element.closest("a")
  ) {
    event.preventDefault();
  }
};

/**
 * Lightweight isolated preview host (`<mq-isolated-html>`) that renders
 * sanitized HTML inside its own nested ShadowRoot:
 * - Editor CSS (`.tooltip`, `.format-bar`, etc.) cannot style user HTML.
 * - Duplicate `id`s cannot collide with `<mailquilt-editor>`'s ShadowRoot.
 * - `contain: layout paint; overflow: clip` traps any positioning or overflow
 *   strictly within the Block's bounding box.
 * - Inline styles are parsed via `withoutStyles()` and applied through CSSOM so
 *   strict `style-src 'self'` CSPs never report `style-src-attr` violations.
 * - `click` and `auxclick` on `<a>` elements call `preventDefault()` without
 *   stopping propagation so clicking still selects the Block.
 */
let isolatedHtmlDefined = false;

const isolatedHtmlSheets = new WeakMap<Document, CSSStyleSheet>();

const getIsolatedHtmlSheet = (doc: Document): CSSStyleSheet | undefined => {
  const cached = isolatedHtmlSheets.get(doc);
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
    sheet.replaceSync(ISOLATED_HTML_STYLES);
    isolatedHtmlSheets.set(doc, sheet);
    return sheet;
  } catch {
    return undefined;
  }
};

const hydrateIsolatedInlineStyles = (container: HTMLElement) => {
  for (const element of container.querySelectorAll(`[${STYLE}]`)) {
    const css = element.getAttribute(STYLE) ?? "";
    element.removeAttribute(STYLE);
    if (
      "style" in element &&
      element.style !== null &&
      typeof element.style === "object"
    ) {
      (element as HTMLElement).style.cssText = css;
    }
  }
  // Drop any style-sheet placeholder templates if unsanitized `<style>` was set directly.
  for (const holder of container.querySelectorAll(
    "template[data-mailquilt-style-sheet]"
  )) {
    holder.remove();
  }
};

/** Registers `<mq-isolated-html>` once in browsers without relying on module side effects. */
export const ensureIsolatedHtmlDefined = () => {
  if (
    isolatedHtmlDefined ||
    typeof HTMLElement === "undefined" ||
    typeof customElements === "undefined"
  ) {
    return;
  }
  if (!customElements.get("mq-isolated-html")) {
    class MqIsolatedHtml extends HTMLElement {
      readonly #root: ShadowRoot;
      readonly #body: HTMLDivElement;
      #fallbackStyle: HTMLStyleElement | undefined;
      #markup = "";

      constructor() {
        super();
        const root = this.attachShadow({ mode: "open" });
        this.#root = root;
        this.#body = this.ownerDocument.createElement("div");
        this.#body.className = "isolated-body";
        root.append(this.#body);
        this.#syncStylesheet();
        root.addEventListener("click", blockShadowLinkNavigation);
        root.addEventListener("auxclick", blockShadowLinkNavigation);
      }

      adoptedCallback() {
        this.#syncStylesheet();
      }

      #syncStylesheet() {
        const sheet = getIsolatedHtmlSheet(this.ownerDocument);
        let adopted = false;
        if (sheet && "adoptedStyleSheets" in this.#root) {
          try {
            this.#root.adoptedStyleSheets = [sheet];
            adopted = true;
          } catch {
            adopted = false;
          }
        }
        if (adopted) {
          this.#fallbackStyle?.remove();
          this.#fallbackStyle = undefined;
          return;
        }
        if (!this.#fallbackStyle) {
          const style = this.ownerDocument.createElement("style");
          style.textContent = ISOLATED_HTML_STYLES;
          this.#root.prepend(style);
          this.#fallbackStyle = style;
        }
      }

      get markup(): string {
        return this.#markup;
      }

      set markup(value: string) {
        const next = typeof value === "string" ? value : "";
        if (next === this.#markup) {
          return;
        }
        this.#markup = next;
        this.#body.innerHTML = withoutStyles(next);
        hydrateIsolatedInlineStyles(this.#body);
      }
    }

    customElements.define("mq-isolated-html", MqIsolatedHtml);
  }
  isolatedHtmlDefined = true;
};

ensureIsolatedHtmlDefined();
