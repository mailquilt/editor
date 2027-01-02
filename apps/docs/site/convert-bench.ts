// Interactive Conversion Bench controller for /convert.
// Parses Unlayer JSON, Beefree JSON, MJML and raw HTML locally in the browser
// via @mailquilt/importers + @mailquilt/renderer, previews 600px / 375px
// renders in a sandboxed iframe, exposes pretty HTML and Mailquilt JSON
// copy/download actions, and hands off to /playground via sessionStorage.
import type { ImportFormat } from "@mailquilt/importers";

import {
  CONVERTER_SAMPLES,
  convertEmailInput,
  FORMAT_LABELS,
  MAX_IMPORT_BYTES,
} from "./converter";
import type {
  ConverterFormatChoice,
  ConvertFailure,
  ConvertSuccess,
} from "./converter";
import { wireCopyButton } from "./copy-button";
import { paintJson, paintPrettyHtml } from "./paint";
import { stagePlaygroundDocument } from "./playground-handoff";

type OutputTab = "html" | "json" | "preview";

interface ConvertDom {
  readonly clearBtn: HTMLButtonElement;
  readonly codeCopyBtn: HTMLButtonElement;
  readonly codeMeta: HTMLElement;
  readonly codePre: HTMLElement;
  readonly copyInstallButtons: readonly HTMLButtonElement[];
  readonly errorAlert: HTMLElement;
  readonly errorDetail: HTMLElement;
  readonly errorTitle: HTMLElement;
  readonly fileInput: HTMLInputElement;
  readonly formatSelect: HTMLSelectElement;
  readonly htmlDownloadBtn: HTMLButtonElement;
  readonly inputMeta: HTMLElement;
  readonly jsonDownloadBtn: HTMLButtonElement;
  readonly liveStatus: HTMLElement;
  readonly outputEmpty: HTMLElement;
  readonly outputEmptyBody: HTMLElement;
  readonly outputEmptyTitle: HTMLElement;
  readonly outputPane: HTMLElement;
  readonly panelCode: HTMLElement;
  readonly panelPreview: HTMLElement;
  readonly playgroundBtn: HTMLButtonElement;
  readonly previewFrame: HTMLIFrameElement;
  readonly previewSlot: HTMLElement;
  readonly root: HTMLElement;
  readonly sampleButtons: readonly HTMLButtonElement[];
  readonly split: HTMLElement;
  readonly tabButtons: readonly HTMLButtonElement[];
  readonly textarea: HTMLTextAreaElement;
  readonly uploadBtn: HTMLButtonElement;
  readonly verifyBar: HTMLElement;
  readonly verifyCheck: HTMLElement;
  readonly verifyShape: HTMLElement;
  readonly verifySize: HTMLElement;
  readonly verifyWarn: HTMLElement;
  readonly warnHead: HTMLElement;
  readonly warnList: HTMLElement;
  readonly warnStrip: HTMLElement;
  readonly widthButtons: readonly HTMLButtonElement[];
  readonly widthGroup: HTMLElement;
}

const requireEl = <El extends HTMLElement>(root: HTMLElement, attr: string) => {
  const el = root.querySelector<El>(`[${attr}]`);
  if (!el) {
    throw new Error(`Missing [${attr}]`);
  }
  return el;
};

const queryDom = (): ConvertDom | null => {
  const root = document.querySelector<HTMLElement>("[data-convert-root]");
  if (!root) {
    return null;
  }
  const allByAttr = <El extends HTMLElement>(attr: string) => [
    ...root.querySelectorAll<El>(`[${attr}]`),
  ];

  try {
    return {
      clearBtn: requireEl<HTMLButtonElement>(root, "data-convert-clear"),
      codeCopyBtn: requireEl<HTMLButtonElement>(root, "data-convert-code-copy"),
      codeMeta: requireEl<HTMLElement>(root, "data-convert-code-meta"),
      codePre: requireEl<HTMLElement>(root, "data-convert-code-pre"),
      copyInstallButtons: [
        ...document.querySelectorAll<HTMLButtonElement>("[data-copy]"),
      ],
      errorAlert: requireEl<HTMLElement>(root, "data-convert-error"),
      errorDetail: requireEl<HTMLElement>(root, "data-convert-error-detail"),
      errorTitle: requireEl<HTMLElement>(root, "data-convert-error-title"),
      fileInput: requireEl<HTMLInputElement>(root, "data-convert-file"),
      formatSelect: requireEl<HTMLSelectElement>(root, "data-convert-format"),
      htmlDownloadBtn: requireEl<HTMLButtonElement>(
        root,
        "data-convert-dl-html"
      ),
      inputMeta: requireEl<HTMLElement>(root, "data-convert-input-meta"),
      jsonDownloadBtn: requireEl<HTMLButtonElement>(
        root,
        "data-convert-dl-json"
      ),
      liveStatus: requireEl<HTMLElement>(root, "data-convert-live"),
      outputEmpty: requireEl<HTMLElement>(root, "data-convert-output-empty"),
      outputEmptyBody: requireEl<HTMLElement>(
        root,
        "data-convert-output-empty-body"
      ),
      outputEmptyTitle: requireEl<HTMLElement>(
        root,
        "data-convert-output-empty-title"
      ),
      outputPane: requireEl<HTMLElement>(root, "data-convert-output-pane"),
      panelCode: requireEl<HTMLElement>(root, "data-convert-panel-code"),
      panelPreview: requireEl<HTMLElement>(root, "data-convert-panel-preview"),
      playgroundBtn: requireEl<HTMLButtonElement>(
        root,
        "data-convert-playground"
      ),
      previewFrame: requireEl<HTMLIFrameElement>(root, "data-convert-frame"),
      previewSlot: requireEl<HTMLElement>(root, "data-convert-slot"),
      root,
      sampleButtons: allByAttr<HTMLButtonElement>("data-convert-sample"),
      split: requireEl<HTMLElement>(root, "data-convert-split"),
      tabButtons: allByAttr<HTMLButtonElement>("data-convert-tab"),
      textarea: requireEl<HTMLTextAreaElement>(root, "data-convert-input"),
      uploadBtn: requireEl<HTMLButtonElement>(root, "data-convert-upload"),
      verifyBar: requireEl<HTMLElement>(root, "data-convert-verify"),
      verifyCheck: requireEl<HTMLElement>(root, "data-convert-verify-check"),
      verifyShape: requireEl<HTMLElement>(root, "data-convert-verify-shape"),
      verifySize: requireEl<HTMLElement>(root, "data-convert-verify-size"),
      verifyWarn: requireEl<HTMLElement>(root, "data-convert-verify-warn"),
      warnHead: requireEl<HTMLElement>(root, "data-convert-warn-head"),
      warnList: requireEl<HTMLElement>(root, "data-convert-warn-list"),
      warnStrip: requireEl<HTMLElement>(root, "data-convert-warnings"),
      widthButtons: allByAttr<HTMLButtonElement>("data-convert-width"),
      widthGroup: requireEl<HTMLElement>(root, "data-convert-width-group"),
    };
  } catch {
    return null;
  }
};

const triggerBlobDownload = (
  content: string,
  filename: string,
  mime: string
) => {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Keep alive long enough for Save As dialogs in Safari and Firefox.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

const stemOf = (filename: string) =>
  filename
    .replace(/\.[^.]+$/u, "")
    .replaceAll(/[^\w-]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "") || "mailquilt-email";

const formatBytes = (text: string) => {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes === 0) {
    return "0 bytes";
  }
  const lines = text.split("\n").length;
  const size = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
  return `${size}, ${lines} ${lines === 1 ? "line" : "lines"}`;
};

const formatMegabytesCeil = (bytes: number) =>
  (Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toFixed(1);

/**
 * Injects `<meta name="referrer" content="no-referrer">` into the preview-only
 * `srcdoc` so external images and webfonts inside pasted untrusted emails never
 * receive the host page's `Referer` header. Exported HTML is never modified.
 */
const previewSrcdoc = (html: string): string => {
  const meta = '<meta name="referrer" content="no-referrer">';
  if (/<head\b[^>]*>/iu.test(html)) {
    return html.replace(/<head\b[^>]*>/iu, (match) => `${match}${meta}`);
  }
  return `${meta}${html}`;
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
    frame.style.height = `${Math.max(360, measured) + border}px`;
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

const isFormatChoice = (value: string): value is ConverterFormatChoice =>
  value === "auto" ||
  value === "unlayer" ||
  value === "beefree" ||
  value === "mjml" ||
  value === "html";

const isSampleKey = (
  value: string
): value is Exclude<ImportFormat, "markdown"> =>
  value === "unlayer" ||
  value === "beefree" ||
  value === "mjml" ||
  value === "html";

const isFileDrag = (event: DragEvent): boolean =>
  [...(event.dataTransfer?.types ?? [])].includes("Files");

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable);

let activeController: AbortController | null = null;
let activeRoot: HTMLElement | null = null;

const initConvertBench = () => {
  const dom = queryDom();
  if (!dom || dom.root.dataset.convertReady === "true") {
    return;
  }
  dom.root.dataset.convertReady = "true";
  activeRoot = dom.root;

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;

  const initialFormatAttr = dom.root.dataset.initialFormat ?? "auto";
  const initialFormat: ConverterFormatChoice = isFormatChoice(initialFormatAttr)
    ? initialFormatAttr
    : "auto";
  if (dom.formatSelect.value !== initialFormat && dom.textarea.value === "") {
    dom.formatSelect.value = initialFormat;
  }

  let activeTab: OutputTab = "preview";
  let previewWidth: "desktop" | "phone" = "desktop";
  let selectedFormat: ConverterFormatChoice = isFormatChoice(
    dom.formatSelect.value
  )
    ? dom.formatSelect.value
    : initialFormat;
  let activeSampleKey: Exclude<ImportFormat, "markdown"> | null = null;
  let currentFileStem = "mailquilt-email";
  let detectedSummary = "";
  let lastSuccess: ConvertSuccess | null = null;
  let conversionSeq = 0;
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
        activeSampleKey !== null &&
          btn.dataset.convertSample === activeSampleKey
      );
    }
  };

  const renderCodePanel = () => {
    if (!lastSuccess) {
      return;
    }
    const isJson = activeTab === "json";
    dom.panelCode.setAttribute(
      "aria-labelledby",
      isJson ? "convert-tab-json" : "convert-tab-html"
    );
    dom.codeMeta.textContent = isJson
      ? `${currentFileStem}.json, Mailquilt JSON`
      : `${currentFileStem}.html, ${lastSuccess.size}`;
    dom.codeCopyBtn.dataset.copyLabel = isJson ? "Copy JSON" : "Copy HTML";
    dom.codeCopyBtn.textContent = dom.codeCopyBtn.dataset.copyLabel;
    dom.codePre.dataset.lang = isJson ? "json" : "html";
    dom.codePre.innerHTML = isJson
      ? paintJson(lastSuccess.document)
      : paintPrettyHtml(lastSuccess.html);
  };

  const syncOutputPanels = () => {
    const currentResult = lastSuccess;
    const hasResult = currentResult !== null;
    dom.outputEmpty.hidden = hasResult;
    dom.verifyBar.hidden = !hasResult;
    dom.playgroundBtn.disabled = !hasResult;

    for (const tab of dom.tabButtons) {
      const selected = tab.dataset.convertTab === activeTab;
      tab.disabled = !hasResult;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = hasResult && selected ? 0 : -1;
    }

    if (!currentResult) {
      dom.panelPreview.hidden = true;
      dom.panelCode.hidden = true;
      dom.widthGroup.hidden = true;
      dom.warnStrip.hidden = true;
      return;
    }

    const showPreview = activeTab === "preview";
    dom.panelPreview.hidden = !showPreview;
    dom.panelCode.hidden = showPreview;
    dom.widthGroup.hidden = !showPreview;
    dom.warnStrip.hidden = currentResult.warnings.length === 0;

    if (showPreview) {
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(() => fitPreviewFrame(dom.previewFrame));
    } else {
      renderCodePanel();
    }
  };

  const syncInputChrome = () => {
    const hasText = dom.textarea.value.length > 0;
    dom.clearBtn.hidden = !hasText && dom.errorAlert.hidden;
    const sizeSummary = formatBytes(dom.textarea.value);
    dom.inputMeta.textContent =
      detectedSummary && hasText
        ? `${detectedSummary}, ${sizeSummary}`
        : sizeSummary;
    syncSampleHighlight();
  };

  const clearBusy = () => {
    clearTimeout(busyTimer);
    dom.outputPane.removeAttribute("aria-busy");
    delete dom.outputPane.dataset.busy;
  };

  const clearTextareaErrorState = () => {
    dom.textarea.removeAttribute("aria-invalid");
    dom.textarea.removeAttribute("aria-describedby");
  };

  const scrubOutputDom = () => {
    dom.previewFrame.srcdoc = "";
    dom.codePre.replaceChildren();
    dom.liveStatus.textContent = "";
  };

  const showErrorBanner = (title: string, detail: string) => {
    cancelAnimationFrame(alertRaf);
    dom.errorAlert.hidden = false;
    // Clear then repopulate on the next frame so screen readers reliably announce
    // alerts transitioning from hidden and repeated identical errors.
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
    lastSuccess = null;
    detectedSummary = "";
    currentFileStem = "mailquilt-email";
    dom.errorAlert.hidden = true;
    clearTextareaErrorState();
    scrubOutputDom();
    dom.outputEmptyTitle.textContent = "The rendered email appears here.";
    dom.outputEmptyBody.textContent =
      "Paste or drop a file, or load an example, to inspect the preview, HTML and JSON.";
    syncInputChrome();
    syncOutputPanels();
  };

  const showFailure = (
    failure: ConvertFailure,
    options: { markTextareaInvalid?: boolean } = {}
  ) => {
    lastSuccess = null;
    detectedSummary = "";
    scrubOutputDom();
    showErrorBanner(failure.title, failure.detail);
    if (options.markTextareaInvalid ?? true) {
      dom.textarea.setAttribute("aria-invalid", "true");
      dom.textarea.setAttribute("aria-describedby", "convert-error");
    } else {
      clearTextareaErrorState();
    }
    dom.outputEmptyTitle.textContent = "Couldn't convert this input.";
    dom.outputEmptyBody.textContent =
      "Fix the source input, switch the Format menu, or load an example.";
    syncInputChrome();
    syncOutputPanels();
  };

  const showSuccess = (result: ConvertSuccess) => {
    cancelAnimationFrame(alertRaf);
    lastSuccess = result;
    dom.errorAlert.hidden = true;
    clearTextareaErrorState();

    const warnCount = result.warnings.length;
    const label = FORMAT_LABELS[result.format];
    detectedSummary = selectedFormat === "auto" ? label : "";

    dom.verifyShape.textContent = result.shape;
    dom.verifySize.textContent = result.overGmailLimit
      ? `${result.size} HTML (over Gmail 102 KB clip)`
      : `${result.size} HTML`;
    dom.verifySize.dataset.over = String(result.overGmailLimit);

    const problems = result.blockingProblems.length;
    dom.verifyCheck.textContent =
      problems === 0
        ? "0 Check Problems"
        : `${problems} Check ${problems === 1 ? "Problem" : "Problems"}`;
    dom.verifyCheck.dataset.tone = problems === 0 ? "ok" : "warn";

    dom.verifyWarn.hidden = warnCount === 0;
    dom.verifyWarn.textContent =
      warnCount === 1 ? "1 import note" : `${warnCount} import notes`;

    dom.warnList.replaceChildren();
    if (warnCount > 0) {
      dom.warnHead.textContent =
        warnCount === 1 ? "1 import note" : `${warnCount} import notes`;
      for (const warning of result.warnings) {
        const li = document.createElement("li");
        const code = document.createElement("span");
        code.className = "convert-warn-code";
        code.textContent = warning.code;
        const text = document.createElement("span");
        text.textContent = warning.path
          ? `${warning.message} (${warning.path})`
          : warning.message;
        li.append(code, text);
        dom.warnList.append(li);
      }
    }

    dom.previewFrame.srcdoc = previewSrcdoc(result.html);
    const warnNote =
      warnCount === 0
        ? ""
        : `, ${warnCount} import ${warnCount === 1 ? "note" : "notes"}`;
    const statusLine = `Converted ${label}: ${result.shape}, ${result.size} HTML, ${problems} Check ${problems === 1 ? "Problem" : "Problems"}${warnNote}.`;
    dom.liveStatus.textContent = "";
    dom.liveStatus.textContent = statusLine;
    syncInputChrome();
    syncOutputPanels();
  };

  const runConversion = async (seq: number) => {
    const raw = dom.textarea.value;
    syncInputChrome();
    clearTimeout(busyTimer);
    if (raw.trim() === "") {
      clearBusy();
      showEmpty();
      return;
    }
    dom.outputPane.setAttribute("aria-busy", "true");
    busyTimer = window.setTimeout(() => {
      if (seq === conversionSeq && !signal.aborted) {
        dom.outputPane.dataset.busy = "true";
      }
    }, 150);
    try {
      const outcome = await convertEmailInput(raw, selectedFormat);
      if (seq !== conversionSeq || signal.aborted) {
        return;
      }
      if (outcome.ok) {
        showSuccess(outcome);
      } else {
        showFailure(outcome);
      }
    } catch (error) {
      if (seq !== conversionSeq || signal.aborted) {
        return;
      }
      showFailure({
        code: "invalid-input",
        detail: error instanceof Error ? error.message : String(error),
        ok: false,
        title: "Couldn't convert this email",
      });
    } finally {
      if (seq === conversionSeq) {
        clearBusy();
      }
    }
  };

  const scheduleConversion = (delayMs: number) => {
    clearTimeout(debounceTimer);
    // Increment sequence immediately so any in-flight file read or conversion
    // started before this keystroke cannot overwrite newer user input.
    conversionSeq += 1;
    const seq = conversionSeq;
    if (delayMs <= 0) {
      void runConversion(seq);
      return;
    }
    debounceTimer = window.setTimeout(() => {
      void runConversion(seq);
    }, delayMs);
  };

  const loadInputText = (
    text: string,
    options: {
      filename?: string;
      format?: ConverterFormatChoice;
      sampleKey?: Exclude<ImportFormat, "markdown"> | null;
    } = {}
  ) => {
    activeSampleKey = options.sampleKey ?? null;
    currentFileStem = options.filename
      ? stemOf(options.filename)
      : "mailquilt-email";
    if (options.format) {
      selectedFormat = options.format;
      dom.formatSelect.value = options.format;
    }
    dom.textarea.value = text;
    dom.textarea.scrollTop = 0;
    // Avoid calling setSelectionRange on an unfocused textarea, which steals
    // keyboard focus from the activated button in WebKit/Safari.
    if (document.activeElement === dom.textarea) {
      dom.textarea.setSelectionRange(0, 0);
    }
    scheduleConversion(0);
  };

  const handleFile = async (file: File) => {
    clearTimeout(debounceTimer);
    clearBusy();
    conversionSeq += 1;
    const seq = conversionSeq;

    if (file.size > MAX_IMPORT_BYTES) {
      showErrorBanner(
        "File exceeds the 2 MB browser limit",
        `${file.name} is ${formatMegabytesCeil(file.size)} MB. Keep browser conversions under 2 MB, or run npx @mailquilt/editor-cli import locally.`
      );
      syncInputChrome();
      return;
    }
    try {
      const text = await file.text();
      if (seq !== conversionSeq || signal.aborted) {
        return;
      }
      if (text.trim() === "") {
        showErrorBanner(
          "This file is empty",
          `${file.name} contains no email markup or JSON to convert.`
        );
        syncInputChrome();
        return;
      }
      loadInputText(text, {
        filename: file.name,
        format: selectedFormat,
        sampleKey: null,
      });
    } catch (error) {
      if (seq !== conversionSeq || signal.aborted) {
        return;
      }
      clearBusy();
      showErrorBanner(
        "Couldn't read file",
        error instanceof Error
          ? `Couldn't read ${file.name}: ${error.message}`
          : `Couldn't read ${file.name}.`
      );
      syncInputChrome();
    }
  };

  // Copy buttons (install snippet + code viewer).
  for (const btn of dom.copyInstallButtons) {
    wireCopyButton(btn, () => btn.dataset.copy ?? "", signal);
  }
  wireCopyButton(
    dom.codeCopyBtn,
    () => {
      if (!lastSuccess) {
        return "";
      }
      return activeTab === "json" ? lastSuccess.json : lastSuccess.html;
    },
    signal
  );

  // Download buttons.
  const downloadHtml = () => {
    if (!lastSuccess) {
      return;
    }
    triggerBlobDownload(
      lastSuccess.html,
      `${currentFileStem}.html`,
      "text/html;charset=utf-8"
    );
  };
  const downloadJson = () => {
    if (!lastSuccess) {
      return;
    }
    triggerBlobDownload(
      lastSuccess.json,
      `${currentFileStem}.json`,
      "application/json;charset=utf-8"
    );
  };
  dom.htmlDownloadBtn.addEventListener("click", downloadHtml, { signal });
  dom.jsonDownloadBtn.addEventListener("click", downloadJson, { signal });

  // Edit in Playground handoff via sessionStorage.
  dom.playgroundBtn.addEventListener(
    "click",
    () => {
      if (!lastSuccess) {
        return;
      }
      const staged = stagePlaygroundDocument(lastSuccess.document);
      if (!staged) {
        showErrorBanner(
          "Browser storage is blocked",
          "Download the JSON instead and import it from the Playground's ⋯ menu."
        );
        dom.errorAlert.scrollIntoView({ block: "nearest" });
        return;
      }
      const target = dom.playgroundBtn.dataset.playgroundHref || "/playground";
      window.location.assign(target);
    },
    { signal }
  );

  // Source format select.
  dom.formatSelect.addEventListener(
    "change",
    () => {
      const next = dom.formatSelect.value;
      if (isFormatChoice(next)) {
        selectedFormat = next;
        scheduleConversion(0);
      }
    },
    { signal }
  );

  // Live textarea typing and instant paste.
  dom.textarea.addEventListener(
    "input",
    () => {
      if (activeSampleKey !== null) {
        activeSampleKey = null;
        currentFileStem = "mailquilt-email";
      }
      if (dom.textarea.value.trim() === "") {
        currentFileStem = "mailquilt-email";
      }
      syncInputChrome();
      const delay = pendingImmediatePaste ? 0 : 180;
      pendingImmediatePaste = false;
      clearTimeout(pasteResetTimer);
      scheduleConversion(delay);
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

  // Allow direct Cmd/Ctrl+V anywhere on the page when the editor is empty,
  // skipping other form inputs, contenteditable regions, and Shadow DOM fields.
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
          loadInputText(text);
        }
      }
    },
    { signal }
  );

  // Example loaders (stay in place in the strip — no hidden-focus loss).
  for (const btn of dom.sampleButtons) {
    btn.addEventListener(
      "click",
      () => {
        const key = btn.dataset.convertSample ?? "";
        if (!isSampleKey(key)) {
          return;
        }
        const sample = CONVERTER_SAMPLES[key];
        loadInputText(sample.source, {
          filename: sample.filename,
          format: key === initialFormat ? initialFormat : "auto",
          sampleKey: key,
        });
      },
      { signal }
    );
  }

  // File upload + drag-and-drop across the entire workbench.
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

  // Clear button (ADR 0011: move focus deliberately to the live editor when Clear hides).
  dom.clearBtn.addEventListener(
    "click",
    () => {
      clearTimeout(debounceTimer);
      clearBusy();
      conversionSeq += 1;
      activeSampleKey = null;
      currentFileStem = "mailquilt-email";
      selectedFormat = initialFormat;
      dom.formatSelect.value = initialFormat;
      dom.textarea.value = "";
      showEmpty();
      dom.textarea.focus();
    },
    { signal }
  );

  // Output view tabs (click + ArrowLeft/ArrowRight/Home/End keyboard navigation).
  const selectTab = (next: OutputTab) => {
    if (next === activeTab || !lastSuccess) {
      return;
    }
    activeTab = next;
    syncOutputPanels();
  };
  const handleTabKeydown = (tab: HTMLButtonElement, event: KeyboardEvent) => {
    if (!lastSuccess) {
      return;
    }
    const idx = dom.tabButtons.indexOf(tab);
    let nextIdx = -1;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % dom.tabButtons.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + dom.tabButtons.length) % dom.tabButtons.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = dom.tabButtons.length - 1;
    }
    if (nextIdx >= 0) {
      event.preventDefault();
      const nextTab = dom.tabButtons[nextIdx];
      const target = nextTab?.dataset.convertTab;
      if (
        nextTab &&
        (target === "preview" || target === "html" || target === "json")
      ) {
        selectTab(target);
        nextTab.focus();
      }
    }
  };
  for (const tab of dom.tabButtons) {
    tab.addEventListener(
      "click",
      () => {
        const target = tab.dataset.convertTab;
        if (target === "preview" || target === "html" || target === "json") {
          selectTab(target);
        }
      },
      { signal }
    );
    tab.addEventListener("keydown", (event) => handleTabKeydown(tab, event), {
      signal,
    });
  }

  // Desktop 600px / Phone 375px toggle.
  const handleWidthClick = (btn: HTMLButtonElement) => {
    const nextWidth =
      btn.dataset.convertWidth === "phone" ? "phone" : "desktop";
    if (nextWidth === previewWidth) {
      return;
    }
    previewWidth = nextWidth;
    dom.previewSlot.dataset.width = previewWidth;
    for (const other of dom.widthButtons) {
      other.setAttribute("aria-pressed", String(other === btn));
    }
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => fitPreviewFrame(dom.previewFrame));
  };
  for (const btn of dom.widthButtons) {
    btn.addEventListener("click", () => handleWidthClick(btn), { signal });
  }

  // Auto-fit preview iframe, neutralize link navigation (Chromium/Firefox/WebKit),
  // and forward file drops landed inside the iframe to handleFile().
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
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(() => {
        if (activeTab === "preview" && lastSuccess) {
          fitPreviewFrame(dom.previewFrame);
        }
      });
    },
    { signal }
  );

  // Convert browser-restored form input (Back/reload) or start cleanly empty.
  if (dom.textarea.value.trim() === "") {
    showEmpty();
  } else {
    scheduleConversion(0);
  }
};

document.addEventListener("astro:before-swap", () => {
  activeController?.abort();
  activeController = null;
  if (activeRoot) {
    delete activeRoot.dataset.convertReady;
    activeRoot = null;
  }
});
document.addEventListener("astro:page-load", initConvertBench);
if (document.readyState !== "loading") {
  initConvertBench();
}
