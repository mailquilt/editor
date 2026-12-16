import { sanitizeEmailHtmlWithReport } from "@mailquilt/core/internal";
import type { SanitizeEmailHtmlReport } from "@mailquilt/core/internal";

import { closestPlace } from "./editor-places.js";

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
  if (target instanceof Element && target.closest("a")) {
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
 * - `click` and `auxclick` on `<a>` elements call `preventDefault()` without
 *   stopping propagation so clicking still selects the Block.
 */
let isolatedHtmlDefined = false;

let isolatedHtmlSheet: CSSStyleSheet | undefined;

const getIsolatedHtmlSheet = (): CSSStyleSheet | undefined => {
  if (isolatedHtmlSheet) {
    return isolatedHtmlSheet;
  }
  if (
    typeof CSSStyleSheet === "undefined" ||
    typeof CSSStyleSheet.prototype.replaceSync !== "function"
  ) {
    return undefined;
  }
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(ISOLATED_HTML_STYLES);
    isolatedHtmlSheet = sheet;
    return sheet;
  } catch {
    return undefined;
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
      readonly #body: HTMLDivElement;
      #markup = "";

      constructor() {
        super();
        const root = this.attachShadow({ mode: "open" });
        const sheet = getIsolatedHtmlSheet();
        this.#body = this.ownerDocument.createElement("div");
        this.#body.className = "isolated-body";
        let adopted = false;
        if (sheet && "adoptedStyleSheets" in root) {
          try {
            root.adoptedStyleSheets = [sheet];
            adopted = true;
          } catch {
            adopted = false;
          }
        }
        if (adopted) {
          root.append(this.#body);
        } else {
          const style = this.ownerDocument.createElement("style");
          style.textContent = ISOLATED_HTML_STYLES;
          root.append(style, this.#body);
        }
        root.addEventListener("click", blockShadowLinkNavigation);
        root.addEventListener("auxclick", blockShadowLinkNavigation);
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
        this.#body.innerHTML = next;
      }
    }

    customElements.define("mq-isolated-html", MqIsolatedHtml);
  }
  isolatedHtmlDefined = true;
};

ensureIsolatedHtmlDefined();
