// Client controller for individual Starter email pages (/templates/<slug>).
// Drives Desktop 600px / Phone 375px preview width toggling, auto-sizing the
// sandboxed SSR srcdoc iframe, staging the template JSON into /playground via
// sessionStorage, and copying the TypeScript render snippet.
import { loadBlocksDocument } from "@mailquilt/core";

import { wireCopyButton } from "./copy-button";
import { stagePlaygroundDocument } from "./playground-handoff";

interface TemplateDetailDom {
  readonly copyBtn: HTMLButtonElement;
  readonly errorAlert: HTMLElement;
  readonly errorText: HTMLElement;
  readonly frame: HTMLIFrameElement;
  readonly liveRegion: HTMLElement;
  readonly playgroundBtn: HTMLButtonElement;
  readonly root: HTMLElement;
  readonly slot: HTMLElement;
  readonly widthBtns: readonly HTMLButtonElement[];
}

const requireEl = <El extends HTMLElement>(root: HTMLElement, attr: string) => {
  const el = root.querySelector<El>(`[${attr}]`);
  if (!el) {
    throw new Error(`Missing [${attr}]`);
  }
  return el;
};

const queryDom = (): TemplateDetailDom | null => {
  const root = document.querySelector<HTMLElement>("[data-tpl-root]");
  if (!root) {
    return null;
  }
  try {
    return {
      copyBtn: requireEl<HTMLButtonElement>(root, "data-tpl-copy"),
      errorAlert: requireEl<HTMLElement>(root, "data-tpl-error"),
      errorText: requireEl<HTMLElement>(root, "data-tpl-error-text"),
      frame: requireEl<HTMLIFrameElement>(root, "data-tpl-frame"),
      liveRegion: requireEl<HTMLElement>(root, "data-tpl-live"),
      playgroundBtn: requireEl<HTMLButtonElement>(root, "data-tpl-playground"),
      root,
      slot: requireEl<HTMLElement>(root, "data-tpl-slot"),
      widthBtns: [
        ...root.querySelectorAll<HTMLButtonElement>("[data-tpl-width]"),
      ],
    };
  } catch {
    return null;
  }
};

const preventPreviewLinkClick = (event: Event) => {
  const target = event.target as Node | null;
  const element =
    target instanceof Element ? target : (target?.parentElement ?? null);
  if (element?.closest("a, area")) {
    event.preventDefault();
  }
};

const fitDetailFrame = (frame: HTMLIFrameElement) => {
  try {
    const doc = frame.contentDocument;
    const root = doc?.documentElement;
    if (!doc || !root || doc.URL === "about:blank") {
      return;
    }
    const hasContent = (doc.body?.textContent?.trim().length ?? 0) > 0;
    if (!hasContent) {
      return;
    }
    root.style.overflow = "hidden";
    const measured = Math.ceil(root.getBoundingClientRect().height);
    const border = frame.offsetHeight - frame.clientHeight;
    frame.style.height = `${Math.max(420, measured) + border}px`;
  } catch {
    // Ignore cross-origin frame access if navigation ever escaped srcdoc.
  }
};

const neutralizePreviewLinks = (frame: HTMLIFrameElement) => {
  try {
    const doc = frame.contentDocument;
    if (!doc || doc.URL !== "about:srcdoc") {
      return;
    }
    if (doc.documentElement.dataset.linksNeutralized === "true") {
      return;
    }
    doc.documentElement.dataset.linksNeutralized = "true";
    doc.addEventListener("click", preventPreviewLinkClick);
    doc.addEventListener("auxclick", preventPreviewLinkClick);
  } catch {
    // Ignore cross-origin frame access if navigation ever escaped srcdoc.
  }
};

let activeController: AbortController | null = null;
let activeRoot: HTMLElement | null = null;

const initTemplateDetail = () => {
  const dom = queryDom();
  if (!dom || dom.root.dataset.tplReady === "true") {
    return;
  }
  dom.root.dataset.tplReady = "true";

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  activeRoot = dom.root;
  const { signal } = controller;

  let previewWidth: "desktop" | "phone" = "desktop";
  let fitRaf = 0;
  let openingPlayground = false;

  signal.addEventListener("abort", () => {
    cancelAnimationFrame(fitRaf);
  });

  const scheduleFit = () => {
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => fitDetailFrame(dom.frame));
  };

  // Auto-size SSR srcdoc iframe on load, immediately if already loaded, and on resize.
  const handleFrameReady = () => {
    fitDetailFrame(dom.frame);
    neutralizePreviewLinks(dom.frame);
  };
  dom.frame.addEventListener("load", handleFrameReady, { signal });
  if (dom.frame.contentDocument?.readyState === "complete") {
    handleFrameReady();
  }
  window.addEventListener("resize", scheduleFit, { signal });

  // Desktop 600px / Phone 375px width toggle.
  const handleWidthClick = (btn: HTMLButtonElement) => {
    const nextWidth = btn.dataset.tplWidth === "phone" ? "phone" : "desktop";
    if (nextWidth === previewWidth) {
      return;
    }
    previewWidth = nextWidth;
    dom.slot.dataset.width = previewWidth;
    for (const other of dom.widthBtns) {
      other.setAttribute("aria-pressed", String(other === btn));
    }
    dom.liveRegion.textContent = "";
    dom.liveRegion.textContent =
      previewWidth === "phone"
        ? "Showing Phone 375px preview"
        : "Showing Desktop 600px preview";
    scheduleFit();
  };
  for (const btn of dom.widthBtns) {
    btn.addEventListener("click", () => handleWidthClick(btn), { signal });
  }

  // Copy button for the TypeScript code snippet.
  wireCopyButton(dom.copyBtn, () => dom.copyBtn.dataset.copyCode ?? "", signal);

  // Edit in Playground: fetch the static Format v7 JSON, stage via sessionStorage, and navigate.
  const showError = (message: string) => {
    dom.errorText.textContent = message;
    dom.errorAlert.hidden = false;
  };

  const clearError = () => {
    dom.errorAlert.hidden = true;
    dom.errorText.textContent = "";
  };

  dom.playgroundBtn.addEventListener(
    "click",
    () => {
      if (openingPlayground) {
        return;
      }
      const { jsonUrl, playgroundHref } = dom.playgroundBtn.dataset;
      if (!jsonUrl) {
        return;
      }
      openingPlayground = true;
      clearError();
      dom.playgroundBtn.setAttribute("aria-busy", "true");

      const handoff = async () => {
        try {
          const response = await fetch(jsonUrl, { signal });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const raw: unknown = await response.json();
          if (signal.aborted) {
            return;
          }
          const loaded = loadBlocksDocument(raw);
          if (!loaded.ok) {
            throw new Error(loaded.reason);
          }
          const staged = stagePlaygroundDocument(loaded.document);
          if (!staged) {
            showError(
              "Browser storage is blocked. Download the JSON instead and open it from the Playground's ⋯ menu."
            );
            return;
          }
          window.location.assign(playgroundHref || "/playground");
        } catch (error: unknown) {
          if (
            signal.aborted ||
            (error instanceof DOMException && error.name === "AbortError")
          ) {
            return;
          }
          showError(
            "Couldn't load this Starter email into the Playground. Download the JSON instead and open it from the Playground's ⋯ menu."
          );
        } finally {
          openingPlayground = false;
          dom.playgroundBtn.removeAttribute("aria-busy");
        }
      };

      // oxlint-disable-next-line typescript/no-floating-promises -- Handled inside handoff().
      handoff();
    },
    { signal }
  );
};

document.addEventListener("astro:before-swap", () => {
  activeController?.abort();
  activeController = null;
  if (activeRoot) {
    delete activeRoot.dataset.tplReady;
    activeRoot = null;
  }
});
document.addEventListener("astro:page-load", initTemplateDetail);
if (document.readyState !== "loading") {
  initTemplateDetail();
}
