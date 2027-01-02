// Interactive Email Checker controller for /tools/email-checker.
// Runs checkEmail() locally in the browser via @mailquilt/importers and
// @mailquilt/renderer, previews 600px/375px sandboxed renders with Light,
// Darken, and Invert simulation, and hands off to /playground via sessionStorage.
import { GMAIL_CLIP_BYTES } from "@mailquilt/renderer";

import { MAX_IMPORT_BYTES } from "./converter";
import { wireCopyButton } from "./copy-button";
import { buildPreviewSrcdoc, DARK_SIM_LEGENDS } from "./dark-sim";
import type { DarkSimMode } from "./dark-sim";
import {
  checkEmailHtmlInput,
  EMAIL_CHECKER_HANDOFF_KEY,
  EMAIL_CHECKER_SAMPLES,
} from "./email-checker";
import type {
  CheckerFinding,
  EmailCheckerSampleKey,
  EmailCheckFailure,
  EmailCheckSuccess,
} from "./email-checker";
import { stagePlaygroundDocument } from "./playground-handoff";

interface CheckerDom {
  readonly clearBtn: HTMLButtonElement;
  readonly copyButtons: readonly HTMLButtonElement[];
  readonly emptyState: HTMLElement;
  readonly errorAlert: HTMLElement;
  readonly errorDetail: HTMLElement;
  readonly errorTitle: HTMLElement;
  readonly fileInput: HTMLInputElement;
  readonly gaugeBar: HTMLElement;
  readonly gaugeBox: HTMLElement;
  readonly gaugeNote: HTMLElement;
  readonly gaugeSummary: HTMLElement;
  readonly idleNote: HTMLElement;
  readonly inputMeta: HTMLElement;
  readonly legendText: HTMLElement;
  readonly liveStatus: HTMLElement;
  readonly notesCount: HTMLElement;
  readonly notesDetails: HTMLDetailsElement;
  readonly notesList: HTMLElement;
  readonly outputPane: HTMLElement;
  readonly playgroundBtn: HTMLButtonElement;
  readonly previewFrame: HTMLIFrameElement;
  readonly previewMeta: HTMLElement;
  readonly previewSlot: HTMLElement;
  readonly previewWrap: HTMLElement;
  readonly problemsCount: HTMLElement;
  readonly problemsList: HTMLElement;
  readonly resultsWrap: HTMLElement;
  readonly root: HTMLElement;
  readonly sampleButtons: readonly HTMLButtonElement[];
  readonly simButtons: readonly HTMLButtonElement[];
  readonly split: HTMLElement;
  readonly textarea: HTMLTextAreaElement;
  readonly uploadBtn: HTMLButtonElement;
  readonly widthButtons: readonly HTMLButtonElement[];
  readonly widthLabel: HTMLElement;
}

const requireEl = <El extends HTMLElement>(root: HTMLElement, attr: string) => {
  const el = root.querySelector<El>(`[${attr}]`);
  if (!el) {
    throw new Error(`Missing [${attr}]`);
  }
  return el;
};

const queryDom = (): CheckerDom | null => {
  const root = document.querySelector<HTMLElement>("[data-checker-root]");
  if (!root) {
    return null;
  }
  const allByAttr = <El extends HTMLElement>(attr: string) => [
    ...root.querySelectorAll<El>(`[${attr}]`),
  ];

  try {
    return {
      clearBtn: requireEl<HTMLButtonElement>(root, "data-checker-clear"),
      copyButtons: [
        ...document.querySelectorAll<HTMLButtonElement>("[data-copy]"),
      ],
      emptyState: requireEl<HTMLElement>(root, "data-checker-empty"),
      errorAlert: requireEl<HTMLElement>(root, "data-checker-error"),
      errorDetail: requireEl<HTMLElement>(root, "data-checker-error-detail"),
      errorTitle: requireEl<HTMLElement>(root, "data-checker-error-title"),
      fileInput: requireEl<HTMLInputElement>(root, "data-checker-file"),
      gaugeBar: requireEl<HTMLElement>(root, "data-checker-gauge-bar"),
      gaugeBox: requireEl<HTMLElement>(root, "data-checker-gauge"),
      gaugeNote: requireEl<HTMLElement>(root, "data-checker-gauge-note"),
      gaugeSummary: requireEl<HTMLElement>(root, "data-checker-gauge-summary"),
      idleNote: requireEl<HTMLElement>(root, "data-checker-idle-note"),
      inputMeta: requireEl<HTMLElement>(root, "data-checker-input-meta"),
      legendText: requireEl<HTMLElement>(root, "data-checker-legend"),
      liveStatus: requireEl<HTMLElement>(root, "data-checker-live"),
      notesCount: requireEl<HTMLElement>(root, "data-checker-notes-count"),
      notesDetails: requireEl<HTMLDetailsElement>(
        root,
        "data-checker-notes-details"
      ),
      notesList: requireEl<HTMLElement>(root, "data-checker-notes-list"),
      outputPane: requireEl<HTMLElement>(root, "data-checker-output-pane"),
      playgroundBtn: requireEl<HTMLButtonElement>(
        root,
        "data-checker-playground"
      ),
      previewFrame: requireEl<HTMLIFrameElement>(root, "data-checker-frame"),
      previewMeta: requireEl<HTMLElement>(root, "data-checker-preview-meta"),
      previewSlot: requireEl<HTMLElement>(root, "data-checker-slot"),
      previewWrap: requireEl<HTMLElement>(root, "data-checker-preview-wrap"),
      problemsCount: requireEl<HTMLElement>(
        root,
        "data-checker-problems-count"
      ),
      problemsList: requireEl<HTMLElement>(root, "data-checker-problems-list"),
      resultsWrap: requireEl<HTMLElement>(root, "data-checker-results"),
      root,
      sampleButtons: allByAttr<HTMLButtonElement>("data-checker-sample"),
      simButtons: allByAttr<HTMLButtonElement>("data-checker-sim"),
      split: requireEl<HTMLElement>(root, "data-checker-split"),
      textarea: requireEl<HTMLTextAreaElement>(root, "data-checker-input"),
      uploadBtn: requireEl<HTMLButtonElement>(root, "data-checker-upload"),
      widthButtons: allByAttr<HTMLButtonElement>("data-checker-width"),
      widthLabel: requireEl<HTMLElement>(root, "data-checker-width-label"),
    };
  } catch {
    return null;
  }
};

const formatMegabytesCeil = (bytes: number) =>
  (Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toFixed(1);

const formatInputSummary = (text: string): string => {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes === 0) {
    return "0 bytes";
  }
  const lines = text.split("\n").length;
  const size =
    bytes < 1024 ? `${bytes} B UTF-8` : `${(bytes / 1024).toFixed(1)} KB UTF-8`;
  return `${size} · ${lines.toLocaleString("en-US")} ${lines === 1 ? "line" : "lines"}`;
};

const fitPreviewFrame = (frame: HTMLIFrameElement) => {
  try {
    const doc = frame.contentDocument;
    const root = doc?.documentElement;
    if (!doc || !root || doc.URL !== "about:srcdoc") {
      return;
    }
    root.style.overflow = "hidden";
    const measured = Math.ceil(root.getBoundingClientRect().height);
    const border = frame.offsetHeight - frame.clientHeight;
    frame.style.height = `${Math.max(360, Math.min(measured, 1400)) + border}px`;
  } catch {
    // Ignore cross-origin frame access if navigation ever escaped srcdoc.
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

const isSampleKey = (value: string): value is EmailCheckerSampleKey =>
  value === "clean" || value === "clipped" || value === "outlook";

const isDarkSimMode = (value: string): value is DarkSimMode =>
  value === "light" || value === "darken" || value === "invert";

const isFileDrag = (event: DragEvent): boolean =>
  [...(event.dataTransfer?.types ?? [])].includes("Files");

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable);

const consumeHandoffHtml = (): string | null => {
  try {
    const value = sessionStorage.getItem(EMAIL_CHECKER_HANDOFF_KEY);
    if (value) {
      sessionStorage.removeItem(EMAIL_CHECKER_HANDOFF_KEY);
      return value;
    }
  } catch {
    // Ignore restricted sessionStorage environments.
  }
  return null;
};

const renderFindingRows = (
  container: HTMLElement,
  findings: readonly CheckerFinding[],
  emptyText?: string
) => {
  container.replaceChildren();
  if (findings.length === 0) {
    if (emptyText) {
      const li = document.createElement("li");
      li.className = "checker-finding is-ok";
      li.textContent = emptyText;
      container.append(li);
    }
    return;
  }
  for (const finding of findings) {
    const li = document.createElement("li");
    li.className = "checker-finding";

    const head = document.createElement("div");
    head.className = "checker-finding-head";

    const title = document.createElement("strong");
    title.className = "checker-finding-title";
    title.textContent = finding.title;

    const category = document.createElement("span");
    category.className = "checker-finding-meta";
    category.textContent = finding.category;

    head.append(title, category);

    const detail = document.createElement("p");
    detail.className = "checker-finding-detail";
    detail.textContent = finding.detail;

    li.append(head, detail);
    container.append(li);
  }
};

let activeController: AbortController | null = null;
let activeRoot: HTMLElement | null = null;

const initEmailChecker = () => {
  const dom = queryDom();
  if (!dom || dom.root.dataset.checkerReady === "true") {
    return;
  }
  dom.root.dataset.checkerReady = "true";
  activeRoot = dom.root;

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;

  let activeSample: EmailCheckerSampleKey | null = null;
  let previewWidth: "desktop" | "phone" = "desktop";
  let darkSim: DarkSimMode = "light";
  let lastResult: EmailCheckSuccess | null = null;
  let checkSeq = 0;
  let debounceTimer: number | undefined;
  let busyTimer: number | undefined;
  let pasteResetTimer: number | undefined;
  let pendingImmediatePaste = false;
  let fitRaf = 0;
  let alertRaf = 0;

  signal.addEventListener("abort", () => {
    clearTimeout(debounceTimer);
    clearTimeout(busyTimer);
    clearTimeout(pasteResetTimer);
    cancelAnimationFrame(fitRaf);
    cancelAnimationFrame(alertRaf);
  });

  const syncSampleHighlight = () => {
    for (const btn of dom.sampleButtons) {
      btn.dataset.active = String(
        activeSample !== null && btn.dataset.checkerSample === activeSample
      );
    }
  };

  const syncPreviewMeta = () => {
    dom.legendText.textContent = DARK_SIM_LEGENDS[darkSim];
    const isPhoneViewport = window.matchMedia("(max-width: 47.99rem)").matches;
    if (isPhoneViewport) {
      dom.widthLabel.textContent = "Phone width · sandboxed";
    } else {
      dom.widthLabel.textContent =
        previewWidth === "phone" ? "375px · sandboxed" : "600px · sandboxed";
    }
    dom.previewSlot.dataset.width = previewWidth;
    dom.previewSlot.dataset.sim = darkSim;
  };

  const syncControls = () => {
    const hasResult = lastResult !== null;
    dom.clearBtn.hidden =
      dom.textarea.value.length === 0 && dom.errorAlert.hidden;
    dom.inputMeta.textContent = formatInputSummary(dom.textarea.value);
    syncSampleHighlight();

    for (const btn of dom.widthButtons) {
      btn.disabled = !hasResult;
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.checkerWidth === previewWidth)
      );
    }
    for (const btn of dom.simButtons) {
      btn.disabled = !hasResult;
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.checkerSim === darkSim)
      );
    }
    dom.playgroundBtn.disabled = !hasResult || lastResult?.document === null;

    dom.emptyState.hidden = hasResult;
    dom.previewMeta.hidden = !hasResult;
    dom.previewWrap.hidden = !hasResult;
    dom.resultsWrap.hidden = !hasResult;
    dom.idleNote.hidden = hasResult;
    if (hasResult) {
      syncPreviewMeta();
    }
  };

  const clearBusy = () => {
    clearTimeout(busyTimer);
    dom.outputPane.removeAttribute("aria-busy");
    delete dom.outputPane.dataset.busy;
  };

  const clearTextareaError = () => {
    dom.textarea.removeAttribute("aria-invalid");
    dom.textarea.removeAttribute("aria-describedby");
  };

  const showErrorBanner = (title: string, detail: string) => {
    cancelAnimationFrame(alertRaf);
    dom.errorAlert.hidden = false;
    dom.errorTitle.textContent = "";
    dom.errorDetail.textContent = "";
    alertRaf = requestAnimationFrame(() => {
      if (signal.aborted) {
        return;
      }
      dom.errorTitle.textContent = title;
      dom.errorDetail.textContent = detail;
    });
  };

  const showEmpty = () => {
    cancelAnimationFrame(alertRaf);
    lastResult = null;
    dom.errorAlert.hidden = true;
    clearTextareaError();
    dom.previewFrame.srcdoc = "";
    dom.liveStatus.textContent = "";
    syncControls();
  };

  const showFailure = (
    failure: EmailCheckFailure,
    options: { markTextareaInvalid?: boolean } = {}
  ) => {
    lastResult = null;
    dom.previewFrame.srcdoc = "";
    showErrorBanner(failure.title, failure.detail);
    if (options.markTextareaInvalid ?? true) {
      dom.textarea.setAttribute("aria-invalid", "true");
      dom.textarea.setAttribute("aria-describedby", "checker-error");
    } else {
      clearTextareaError();
    }
    syncControls();
  };

  const updatePreviewFrame = () => {
    if (!lastResult) {
      return;
    }
    syncPreviewMeta();
    dom.previewFrame.srcdoc = buildPreviewSrcdoc(lastResult.html, darkSim);
  };

  const showSuccess = (result: EmailCheckSuccess) => {
    cancelAnimationFrame(alertRaf);
    lastResult = result;
    dom.errorAlert.hidden = true;
    clearTextareaError();

    // Gmail 102 KB 2px hairline gauge (tick sits at 102 / 116 = 87.9% so >102 KB visibly crosses the tick).
    dom.gaugeBox.dataset.state = result.gmailState;
    const kb = result.gmailKb.toFixed(1);
    const overKb = (result.gmailKb - 102).toFixed(1);
    if (result.gmailState === "over") {
      dom.gaugeSummary.textContent = `${kb} KB / 102 KB (+${overKb} KB — Gmail clips)`;
      dom.gaugeNote.textContent =
        'Gmail clips messages above 102 KB and hides the footer and unsubscribe link behind "[Message clipped]".';
    } else if (result.gmailState === "warn") {
      dom.gaugeSummary.textContent = `${kb} KB / 102 KB (close to clip limit)`;
      dom.gaugeNote.textContent =
        "Sending services add tracking links and headers on top of exported HTML. Keep headroom under 102 KB.";
    } else {
      dom.gaugeSummary.textContent = `${kb} KB / 102 KB — within Gmail limit`;
      dom.gaugeNote.textContent =
        "Under Gmail's 102 KB clip threshold, leaving room for ESP click-tracking rewrites.";
    }
    const maxGaugeBytes = GMAIL_CLIP_BYTES * 1.15;
    const ratio = Math.max(0.01, Math.min(1, result.bytes / maxGaugeBytes));
    dom.gaugeBar.style.transform = `scaleX(${ratio.toFixed(3)})`;

    dom.problemsCount.textContent = String(result.blocking.length);
    renderFindingRows(
      dom.problemsList,
      result.blocking,
      "Ready to send — 0 blocking Problems found."
    );

    dom.notesCount.textContent = String(result.clientNotes.length);
    renderFindingRows(
      dom.notesList,
      result.clientNotes,
      "No email-client compatibility notes."
    );
    dom.notesDetails.open = result.clientNotes.length > 0;

    syncControls();
    updatePreviewFrame();

    const pCount = result.blocking.length;
    const nCount = result.clientNotes.length;
    dom.liveStatus.textContent = "";
    dom.liveStatus.textContent = `Checked email: ${kb} KB, ${pCount} ${pCount === 1 ? "Problem" : "Problems"} to fix, ${nCount} client ${nCount === 1 ? "note" : "notes"}.`;
  };

  const runCheck = async (seq: number) => {
    const raw = dom.textarea.value;
    syncControls();
    clearTimeout(busyTimer);
    if (raw.trim() === "") {
      clearBusy();
      showEmpty();
      return;
    }
    dom.outputPane.setAttribute("aria-busy", "true");
    busyTimer = window.setTimeout(() => {
      if (seq === checkSeq && !signal.aborted) {
        dom.outputPane.dataset.busy = "true";
      }
    }, 150);
    try {
      const outcome = await checkEmailHtmlInput(raw);
      if (seq !== checkSeq || signal.aborted) {
        return;
      }
      if (outcome.ok) {
        showSuccess(outcome);
      } else {
        showFailure(outcome);
      }
    } catch (error) {
      if (seq !== checkSeq || signal.aborted) {
        return;
      }
      showFailure({
        code: "invalid-input",
        detail: error instanceof Error ? error.message : String(error),
        ok: false,
        title: "Couldn't check this HTML",
      });
    } finally {
      if (seq === checkSeq) {
        clearBusy();
      }
    }
  };

  const scheduleCheck = (delayMs: number) => {
    clearTimeout(debounceTimer);
    checkSeq += 1;
    const seq = checkSeq;
    if (delayMs <= 0) {
      void runCheck(seq);
      return;
    }
    debounceTimer = window.setTimeout(() => {
      void runCheck(seq);
    }, delayMs);
  };

  const loadHtmlText = (
    text: string,
    sampleKey: EmailCheckerSampleKey | null = null
  ) => {
    activeSample = sampleKey;
    dom.textarea.value = text;
    dom.textarea.scrollTop = 0;
    if (document.activeElement === dom.textarea) {
      dom.textarea.setSelectionRange(0, 0);
    }
    scheduleCheck(0);
  };

  const handleFile = async (file: File) => {
    clearTimeout(debounceTimer);
    clearBusy();
    checkSeq += 1;
    const seq = checkSeq;

    if (file.size > MAX_IMPORT_BYTES) {
      showErrorBanner(
        "File exceeds the 2 MB browser limit",
        `${file.name} is ${formatMegabytesCeil(file.size)} MB. Keep browser checks under 2 MB, or run npx @mailquilt/editor-cli check locally.`
      );
      syncControls();
      return;
    }
    try {
      const text = await file.text();
      if (seq !== checkSeq || signal.aborted) {
        return;
      }
      if (text.trim() === "") {
        showErrorBanner(
          "This file is empty",
          `${file.name} contains no email HTML to check.`
        );
        syncControls();
        return;
      }
      loadHtmlText(text, null);
    } catch (error) {
      if (seq !== checkSeq || signal.aborted) {
        return;
      }
      showErrorBanner(
        "Couldn't read file",
        error instanceof Error
          ? `Couldn't read ${file.name}: ${error.message}`
          : `Couldn't read ${file.name}.`
      );
      syncControls();
    }
  };

  for (const btn of dom.copyButtons) {
    wireCopyButton(btn, () => btn.dataset.copy ?? "", signal);
  }

  dom.playgroundBtn.addEventListener(
    "click",
    () => {
      if (!lastResult?.document) {
        return;
      }
      const staged = stagePlaygroundDocument(lastResult.document);
      if (!staged) {
        showErrorBanner(
          "Browser storage is blocked",
          "Copy the HTML and import it directly inside the Playground instead."
        );
        dom.errorAlert.scrollIntoView({ block: "nearest" });
        return;
      }
      const target = dom.playgroundBtn.dataset.playgroundHref || "/playground";
      window.location.assign(target);
    },
    { signal }
  );

  dom.textarea.addEventListener(
    "input",
    () => {
      if (activeSample !== null) {
        activeSample = null;
      }
      syncControls();
      const delay = pendingImmediatePaste ? 0 : 180;
      pendingImmediatePaste = false;
      clearTimeout(pasteResetTimer);
      scheduleCheck(delay);
    },
    { signal }
  );

  dom.textarea.addEventListener(
    "paste",
    () => {
      pendingImmediatePaste = true;
      clearTimeout(pasteResetTimer);
      pasteResetTimer = window.setTimeout(() => {
        pendingImmediatePaste = false;
      }, 0);
    },
    { signal }
  );

  document.addEventListener(
    "paste",
    (event) => {
      const innermost = event.composedPath()[0] ?? document.activeElement;
      if (
        dom.textarea.value === "" &&
        !isEditableTarget(innermost) &&
        !isEditableTarget(document.activeElement)
      ) {
        const text = event.clipboardData?.getData("text");
        if (text && text.trim() !== "") {
          event.preventDefault();
          loadHtmlText(text, null);
        }
      }
    },
    { signal }
  );

  for (const btn of dom.sampleButtons) {
    btn.addEventListener(
      "click",
      () => {
        const key = btn.dataset.checkerSample ?? "";
        if (!isSampleKey(key)) {
          return;
        }
        loadHtmlText(EMAIL_CHECKER_SAMPLES[key].html, key);
      },
      { signal }
    );
  }

  dom.uploadBtn.addEventListener("click", () => dom.fileInput.click(), {
    signal,
  });

  dom.fileInput.addEventListener(
    "change",
    () => {
      const [file] = dom.fileInput.files ?? [];
      dom.fileInput.value = "";
      if (file) {
        void handleFile(file);
      }
    },
    { signal }
  );

  let dragDepth = 0;
  dom.split.addEventListener(
    "dragenter",
    (event) => {
      if (!isFileDrag(event)) {
        return;
      }
      event.preventDefault();
      dragDepth += 1;
      dom.split.dataset.dragging = "true";
    },
    { signal }
  );
  dom.split.addEventListener(
    "dragover",
    (event) => {
      if (!isFileDrag(event)) {
        return;
      }
      event.preventDefault();
    },
    { signal }
  );
  dom.split.addEventListener(
    "dragleave",
    (event) => {
      if (!isFileDrag(event)) {
        return;
      }
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        delete dom.split.dataset.dragging;
      }
    },
    { signal }
  );
  dom.split.addEventListener(
    "drop",
    (event) => {
      if (!isFileDrag(event)) {
        return;
      }
      event.preventDefault();
      dragDepth = 0;
      delete dom.split.dataset.dragging;
      const [file] = event.dataTransfer?.files ?? [];
      if (file) {
        void handleFile(file);
      }
    },
    { signal }
  );

  dom.clearBtn.addEventListener(
    "click",
    () => {
      clearTimeout(debounceTimer);
      clearBusy();
      checkSeq += 1;
      activeSample = null;
      dom.textarea.value = "";
      showEmpty();
      dom.textarea.focus();
    },
    { signal }
  );

  const handleWidthClick = (btn: HTMLButtonElement) => {
    const nextWidth =
      btn.dataset.checkerWidth === "phone" ? "phone" : "desktop";
    if (nextWidth === previewWidth || !lastResult) {
      return;
    }
    previewWidth = nextWidth;
    syncControls();
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => fitPreviewFrame(dom.previewFrame));
  };
  for (const btn of dom.widthButtons) {
    btn.addEventListener("click", () => handleWidthClick(btn), { signal });
  }

  const handleSimClick = (btn: HTMLButtonElement) => {
    const nextSim = btn.dataset.checkerSim ?? "";
    if (!isDarkSimMode(nextSim) || nextSim === darkSim || !lastResult) {
      return;
    }
    darkSim = nextSim;
    syncControls();
    updatePreviewFrame();
  };
  for (const btn of dom.simButtons) {
    btn.addEventListener("click", () => handleSimClick(btn), { signal });
  }

  dom.previewFrame.addEventListener(
    "load",
    () => {
      fitPreviewFrame(dom.previewFrame);
      try {
        const doc = dom.previewFrame.contentDocument;
        if (!doc || doc.URL !== "about:srcdoc") {
          return;
        }
        for (const link of doc.querySelectorAll("a[href], area[href]")) {
          link.setAttribute("target", "_blank");
        }
        doc.addEventListener("click", preventPreviewLinkClick);
        doc.addEventListener("auxclick", preventPreviewLinkClick);
        doc.addEventListener("dragover", (event) => {
          if (isFileDrag(event)) {
            event.preventDefault();
          }
        });
        doc.addEventListener("drop", (event) => {
          if (!isFileDrag(event)) {
            return;
          }
          event.preventDefault();
          dragDepth = 0;
          delete dom.split.dataset.dragging;
          const [file] = event.dataTransfer?.files ?? [];
          if (file) {
            void handleFile(file);
          }
        });
      } catch {
        // Ignore cross-origin frame access if navigation ever escaped srcdoc.
      }
    },
    { signal }
  );

  window.addEventListener(
    "resize",
    () => {
      if (!lastResult) {
        return;
      }
      syncPreviewMeta();
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(() => fitPreviewFrame(dom.previewFrame));
    },
    { signal }
  );

  const handedOff = consumeHandoffHtml();
  if (handedOff) {
    loadHtmlText(handedOff, null);
  } else if (dom.textarea.value.trim() === "") {
    showEmpty();
  } else {
    scheduleCheck(0);
  }
};

document.addEventListener("astro:before-swap", () => {
  activeController?.abort();
  activeController = null;
  if (activeRoot) {
    delete activeRoot.dataset.checkerReady;
    activeRoot = null;
  }
});
document.addEventListener("astro:page-load", initEmailChecker);
if (document.readyState !== "loading") {
  initEmailChecker();
}
