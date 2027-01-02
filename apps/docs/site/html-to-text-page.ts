// Interactive HTML-to-plain-text controller for /tools/html-to-text.
// Runs locally in the browser via @mailquilt/renderer + @mailquilt/core,
// preserves Merge Tags, toggles link URLs, copies/downloads .txt, and hands
// off HTML cleanly to /tools/email-checker via sessionStorage.
import { MAX_IMPORT_BYTES } from "./converter";
import { wireCopyButton } from "./copy-button";
import { EMAIL_CHECKER_HANDOFF_KEY } from "./email-checker";
import { convertHtmlToPlainText, HTML_TO_TEXT_SAMPLES } from "./html-to-text";
import type { HtmlToTextSampleKey, HtmlToTextSuccess } from "./html-to-text";

interface HtmlToTextDom {
  readonly checkerLink: HTMLAnchorElement;
  readonly clearBtn: HTMLButtonElement;
  readonly copyInstallButtons: readonly HTMLButtonElement[];
  readonly copyTextBtn: HTMLButtonElement;
  readonly downloadBtn: HTMLButtonElement;
  readonly errorAlert: HTMLElement;
  readonly errorDetail: HTMLElement;
  readonly errorTitle: HTMLElement;
  readonly fileInput: HTMLInputElement;
  readonly includeLinksCheckbox: HTMLInputElement;
  readonly inputMeta: HTMLElement;
  readonly inputTags: HTMLElement;
  readonly liveStatus: HTMLElement;
  readonly outputEmpty: HTMLElement;
  readonly outputMeta: HTMLElement;
  readonly outputPre: HTMLElement;
  readonly root: HTMLElement;
  readonly sampleButtons: readonly HTMLButtonElement[];
  readonly split: HTMLElement;
  readonly textarea: HTMLTextAreaElement;
  readonly uploadBtn: HTMLButtonElement;
}

const requireEl = <El extends HTMLElement>(root: HTMLElement, attr: string) => {
  const el = root.querySelector<El>(`[${attr}]`);
  if (!el) {
    throw new Error(`Missing [${attr}]`);
  }
  return el;
};

const queryDom = (): HtmlToTextDom | null => {
  const root = document.querySelector<HTMLElement>("[data-h2t-root]");
  if (!root) {
    return null;
  }
  const allByAttr = <El extends HTMLElement>(attr: string) => [
    ...root.querySelectorAll<El>(`[${attr}]`),
  ];

  try {
    return {
      checkerLink: requireEl<HTMLAnchorElement>(root, "data-h2t-checker-link"),
      clearBtn: requireEl<HTMLButtonElement>(root, "data-h2t-clear"),
      copyInstallButtons: [
        ...document.querySelectorAll<HTMLButtonElement>("[data-copy]"),
      ],
      copyTextBtn: requireEl<HTMLButtonElement>(root, "data-h2t-copy"),
      downloadBtn: requireEl<HTMLButtonElement>(root, "data-h2t-download"),
      errorAlert: requireEl<HTMLElement>(root, "data-h2t-error"),
      errorDetail: requireEl<HTMLElement>(root, "data-h2t-error-detail"),
      errorTitle: requireEl<HTMLElement>(root, "data-h2t-error-title"),
      fileInput: requireEl<HTMLInputElement>(root, "data-h2t-file"),
      includeLinksCheckbox: requireEl<HTMLInputElement>(
        root,
        "data-h2t-include-links"
      ),
      inputMeta: requireEl<HTMLElement>(root, "data-h2t-input-meta"),
      inputTags: requireEl<HTMLElement>(root, "data-h2t-input-tags"),
      liveStatus: requireEl<HTMLElement>(root, "data-h2t-live"),
      outputEmpty: requireEl<HTMLElement>(root, "data-h2t-empty"),
      outputMeta: requireEl<HTMLElement>(root, "data-h2t-output-meta"),
      outputPre: requireEl<HTMLElement>(root, "data-h2t-output"),
      root,
      sampleButtons: allByAttr<HTMLButtonElement>("data-h2t-sample"),
      split: requireEl<HTMLElement>(root, "data-h2t-split"),
      textarea: requireEl<HTMLTextAreaElement>(root, "data-h2t-input"),
      uploadBtn: requireEl<HTMLButtonElement>(root, "data-h2t-upload"),
    };
  } catch {
    return null;
  }
};

const formatSize = (bytes: number): string =>
  bytes < 1024 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`;

const formatMegabytesCeil = (bytes: number) =>
  (Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toFixed(1);

const stemOf = (filename: string) =>
  filename
    .replace(/\.[^.]+$/u, "")
    .replaceAll(/[^\w-]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "") || "email-plain-text";

const triggerBlobDownload = (content: string, filename: string) => {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

const isSampleKey = (value: string): value is HtmlToTextSampleKey =>
  value === "password-reset" || value === "newsletter";

const isFileDrag = (event: DragEvent): boolean =>
  [...(event.dataTransfer?.types ?? [])].includes("Files");

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable);

let activeController: AbortController | null = null;
let activeRoot: HTMLElement | null = null;

const initHtmlToText = () => {
  const dom = queryDom();
  if (!dom || dom.root.dataset.h2tReady === "true") {
    return;
  }
  dom.root.dataset.h2tReady = "true";
  activeRoot = dom.root;

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;

  let activeSample: HtmlToTextSampleKey | null = null;
  let currentFileStem = "password-reset";
  let lastResult: HtmlToTextSuccess | null = null;
  let loadSeq = 0;
  let alertRaf = 0;

  signal.addEventListener("abort", () => {
    cancelAnimationFrame(alertRaf);
  });

  const syncSampleHighlight = () => {
    for (const btn of dom.sampleButtons) {
      btn.dataset.active = String(
        activeSample !== null && btn.dataset.h2tSample === activeSample
      );
    }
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

  const syncEmpty = () => {
    lastResult = null;
    dom.clearBtn.hidden = dom.errorAlert.hidden;
    dom.copyTextBtn.disabled = true;
    dom.downloadBtn.disabled = true;
    dom.inputMeta.textContent = "0 bytes";
    dom.inputTags.textContent = "";
    dom.outputPre.textContent = "";
    dom.outputPre.hidden = true;
    dom.outputEmpty.hidden = false;
    dom.outputMeta.textContent = "0 bytes";
    syncSampleHighlight();
  };

  const convertNow = (announce = false) => {
    const raw = dom.textarea.value;
    syncSampleHighlight();
    if (raw.trim() === "") {
      dom.errorAlert.hidden = true;
      clearTextareaError();
      syncEmpty();
      return;
    }
    const outcome = convertHtmlToPlainText(raw, {
      includeLinks: dom.includeLinksCheckbox.checked,
    });
    if (!outcome.ok) {
      showErrorBanner(outcome.title, outcome.detail);
      dom.textarea.setAttribute("aria-invalid", "true");
      dom.textarea.setAttribute("aria-describedby", "h2t-error");
      syncEmpty();
      return;
    }
    dom.errorAlert.hidden = true;
    clearTextareaError();
    lastResult = outcome;
    dom.clearBtn.hidden = false;
    dom.copyTextBtn.disabled = outcome.text.length === 0;
    dom.downloadBtn.disabled = outcome.text.length === 0;

    dom.inputMeta.textContent = `${formatSize(outcome.inputBytes)} HTML · ${outcome.inputLines} ${outcome.inputLines === 1 ? "line" : "lines"}`;
    dom.inputTags.textContent =
      outcome.inputMergeTags > 0
        ? `${outcome.inputMergeTags} ${outcome.inputMergeTags === 1 ? "Merge Tag" : "Merge Tags"}`
        : "";

    dom.outputPre.textContent = outcome.text;
    dom.outputPre.hidden = false;
    dom.outputEmpty.hidden = true;

    const tagPart =
      outcome.outputMergeTags > 0
        ? ` · ${outcome.outputMergeTags} ${outcome.outputMergeTags === 1 ? "Merge Tag" : "Merge Tags"} intact`
        : "";
    dom.outputMeta.textContent = `${formatSize(outcome.outputBytes)} · ${outcome.outputLines} ${outcome.outputLines === 1 ? "line" : "lines"}${tagPart}`;

    if (announce) {
      dom.liveStatus.textContent = "";
      dom.liveStatus.textContent = `Converted to ${outcome.outputLines} ${outcome.outputLines === 1 ? "line" : "lines"} of plain text.`;
    }
  };

  const loadHtml = (
    html: string,
    options: { filename?: string; sample?: HtmlToTextSampleKey | null } = {}
  ) => {
    loadSeq += 1;
    activeSample = options.sample ?? null;
    currentFileStem = options.filename
      ? stemOf(options.filename)
      : "email-plain-text";
    dom.textarea.value = html;
    dom.textarea.scrollTop = 0;
    if (document.activeElement === dom.textarea) {
      dom.textarea.setSelectionRange(0, 0);
    }
    convertNow(true);
  };

  const handleFile = async (file: File) => {
    loadSeq += 1;
    const seq = loadSeq;
    if (file.size > MAX_IMPORT_BYTES) {
      showErrorBanner(
        "File exceeds the 2 MB browser limit",
        `${file.name} is ${formatMegabytesCeil(file.size)} MB. Keep browser conversions under 2 MB, or use @mailquilt/renderer in Node 22+.`
      );
      dom.clearBtn.hidden = false;
      return;
    }
    try {
      const text = await file.text();
      if (seq !== loadSeq || signal.aborted) {
        return;
      }
      if (text.trim() === "") {
        showErrorBanner(
          "This file is empty",
          `${file.name} contains no HTML to convert.`
        );
        dom.clearBtn.hidden = false;
        return;
      }
      loadHtml(text, { filename: file.name, sample: null });
    } catch (error) {
      if (seq !== loadSeq || signal.aborted) {
        return;
      }
      showErrorBanner(
        "Couldn't read file",
        error instanceof Error
          ? `Couldn't read ${file.name}: ${error.message}`
          : `Couldn't read ${file.name}.`
      );
      dom.clearBtn.hidden = false;
    }
  };

  for (const btn of dom.copyInstallButtons) {
    wireCopyButton(btn, () => btn.dataset.copy ?? "", signal);
  }
  wireCopyButton(dom.copyTextBtn, () => lastResult?.text ?? "", signal);

  dom.downloadBtn.addEventListener(
    "click",
    () => {
      if (!lastResult || !lastResult.text) {
        return;
      }
      triggerBlobDownload(`${lastResult.text}\n`, `${currentFileStem}.txt`);
    },
    { signal }
  );

  dom.checkerLink.addEventListener(
    "click",
    () => {
      const raw = dom.textarea.value.trim();
      if (!raw) {
        return;
      }
      try {
        sessionStorage.setItem(EMAIL_CHECKER_HANDOFF_KEY, dom.textarea.value);
      } catch {
        // Ignore restricted sessionStorage environments.
      }
    },
    { signal }
  );

  dom.includeLinksCheckbox.addEventListener(
    "change",
    () => {
      convertNow(true);
    },
    { signal }
  );

  dom.textarea.addEventListener(
    "input",
    () => {
      loadSeq += 1;
      if (activeSample !== null) {
        activeSample = null;
        currentFileStem = "email-plain-text";
      }
      convertNow(false);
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
          loadHtml(text, { sample: null });
        }
      }
    },
    { signal }
  );

  for (const btn of dom.sampleButtons) {
    btn.addEventListener(
      "click",
      () => {
        const key = btn.dataset.h2tSample ?? "";
        if (!isSampleKey(key)) {
          return;
        }
        const sample = HTML_TO_TEXT_SAMPLES[key];
        loadHtml(sample.html, { filename: sample.filename, sample: key });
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
      loadSeq += 1;
      activeSample = null;
      currentFileStem = "email-plain-text";
      dom.textarea.value = "";
      dom.errorAlert.hidden = true;
      clearTextareaError();
      syncEmpty();
      dom.textarea.focus();
    },
    { signal }
  );

  if (dom.textarea.value.trim() === "") {
    const initial = HTML_TO_TEXT_SAMPLES["password-reset"];
    loadHtml(initial.html, {
      filename: initial.filename,
      sample: "password-reset",
    });
  } else {
    convertNow(false);
  }
};

document.addEventListener("astro:before-swap", () => {
  activeController?.abort();
  activeController = null;
  if (activeRoot) {
    delete activeRoot.dataset.h2tReady;
    activeRoot = null;
  }
});
document.addEventListener("astro:page-load", initHtmlToText);
if (document.readyState !== "loading") {
  initHtmlToText();
}
