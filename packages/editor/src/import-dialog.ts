import { isHtmlDocument, loadDocument } from "@mailquilt/core";
import type { EmailDocument } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import { place } from "./editor-places.js";
import type {
  ImportEmailFormat,
  ImportEmailHandler,
  ImportWarningLike,
} from "./host-app.js";
import { ICONS } from "./icons.js";
import { isOutside, renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

export type ImportTab = "file" | "paste";

export type DialogImportFormat = ImportEmailFormat | "mailquilt";
export type DetectedImportFormat = Exclude<DialogImportFormat, "auto">;

export interface ParsedImportState {
  readonly blockCount: number;
  readonly document: EmailDocument;
  readonly format: DetectedImportFormat;
  readonly rowCount: number;
  readonly warnings: readonly ImportWarningLike[];
}

export interface ImportDialogState {
  readonly allowHtmlFallback: boolean;
  readonly busy: boolean;
  readonly error: string | undefined;
  readonly fileName: string | undefined;
  readonly format: DialogImportFormat;
  readonly open: boolean;
  readonly parsed: ParsedImportState | undefined;
  readonly rawInput: string;
  readonly tab: ImportTab;
}

const FORMAT_OPTIONS: readonly {
  readonly format: DialogImportFormat;
  readonly label: StringId;
}[] = [
  { format: "auto", label: "import.formatAuto" },
  { format: "mailquilt", label: "import.formatMailquilt" },
  { format: "unlayer", label: "import.formatUnlayer" },
  { format: "beefree", label: "import.formatBeefree" },
  { format: "mjml", label: "import.formatMjml" },
  { format: "html", label: "import.formatHtml" },
];

const FORMAT_BADGE_LABELS: Record<DetectedImportFormat, string> = {
  beefree: "Beefree",
  html: "HTML",
  mailquilt: "Mail Quilt",
  mjml: "MJML",
  unlayer: "Unlayer",
};

const tryLoadMailQuiltJson = (raw: string): EmailDocument | undefined => {
  try {
    const parsed: unknown = JSON.parse(raw);
    const loaded = loadDocument(parsed);
    return loaded.ok ? loaded.document : undefined;
  } catch {
    return undefined;
  }
};

const countBlocks = (doc: EmailDocument) => {
  if (isHtmlDocument(doc)) {
    return { blockCount: 0, rowCount: 0 };
  }
  let blockCount = 0;
  for (const row of doc.rows) {
    for (const column of row.columns) {
      blockCount += column.blocks.length;
    }
  }
  return { blockCount, rowCount: doc.rows.length };
};

export interface ImportDialogHost {
  importEmail: () => ImportEmailHandler | undefined;
  isPhone: () => boolean;
  onApplyImport: (document: EmailDocument) => void;
  onClosed: () => void;
  requestUpdate: () => void;
  text: Text;
}

export const createImportDialogController = (host: ImportDialogHost) => {
  let state: ImportDialogState = {
    allowHtmlFallback: true,
    busy: false,
    error: undefined,
    fileName: undefined,
    format: "auto",
    open: false,
    parsed: undefined,
    rawInput: "",
    tab: "file",
  };
  let runGeneration = 0;

  const parseInput = async (
    raw: string,
    format: DialogImportFormat,
    allowHtmlFallback: boolean
  ) => {
    runGeneration += 1;
    const gen = runGeneration;
    const handler = host.importEmail();
    if (!handler || raw.trim().length === 0) {
      state = { ...state, busy: false, error: undefined, parsed: undefined };
      host.requestUpdate();
      return;
    }
    if (format === "mailquilt" || format === "auto") {
      const nativeDoc = tryLoadMailQuiltJson(raw);
      if (nativeDoc) {
        state = {
          ...state,
          busy: false,
          error: undefined,
          parsed: {
            ...countBlocks(nativeDoc),
            document: nativeDoc,
            format: "mailquilt",
            warnings: [],
          },
        };
        host.requestUpdate();
        return;
      }
      if (format === "mailquilt") {
        state = {
          ...state,
          busy: false,
          error: host.text("shell.notJson"),
          parsed: undefined,
        };
        host.requestUpdate();
        return;
      }
    }
    state = { ...state, busy: true, error: undefined };
    host.requestUpdate();
    try {
      const result = await handler(raw, {
        allowHtmlFallback,
        from: format,
      });
      if (gen !== runGeneration || !state.open) {
        return;
      }
      const validated = loadDocument(result.document);
      if (!validated.ok) {
        throw new Error(validated.reason);
      }
      const counts = countBlocks(validated.document);
      const detectedFormat: DetectedImportFormat =
        result.format ?? (format === "auto" ? "html" : format);
      state = {
        ...state,
        busy: false,
        error: undefined,
        parsed: {
          ...counts,
          document: validated.document,
          format: detectedFormat,
          warnings: result.warnings ?? [],
        },
      };
      host.requestUpdate();
    } catch (error) {
      if (gen !== runGeneration || !state.open) {
        return;
      }
      state = {
        ...state,
        busy: false,
        error:
          error instanceof Error && error.message
            ? error.message
            : host.text("import.parseFailed"),
        parsed: undefined,
      };
      host.requestUpdate();
    }
  };

  return {
    close: () => {
      if (!state.open) {
        return;
      }
      runGeneration += 1;
      state = {
        ...state,
        busy: false,
        open: false,
      };
      host.requestUpdate();
      host.onClosed();
    },
    confirm: () => {
      if (!state.parsed || state.busy) {
        return;
      }
      const doc = state.parsed.document;
      runGeneration += 1;
      state = {
        ...state,
        busy: false,
        open: false,
      };
      host.onApplyImport(doc);
      host.requestUpdate();
      host.onClosed();
    },
    onFilePicked: async (file: File | undefined) => {
      if (!file) {
        return;
      }
      try {
        const content = await file.text();
        state = {
          ...state,
          fileName: file.name,
          rawInput: content,
        };
        await parseInput(content, state.format, state.allowHtmlFallback);
      } catch {
        state = {
          ...state,
          busy: false,
          error: host.text("shell.cantRead"),
          parsed: undefined,
        };
        host.requestUpdate();
      }
    },
    onPasteInput: (nextRaw: string) => {
      state = {
        ...state,
        fileName: undefined,
        rawInput: nextRaw,
      };
      void parseInput(nextRaw, state.format, state.allowHtmlFallback);
    },
    open: () => {
      runGeneration += 1;
      state = {
        allowHtmlFallback: true,
        busy: false,
        error: undefined,
        fileName: undefined,
        format: "auto",
        open: true,
        parsed: undefined,
        rawInput: "",
        tab: "file",
      };
      host.requestUpdate();
    },
    setAllowHtmlFallback: (next: boolean) => {
      if (state.allowHtmlFallback === next) {
        return;
      }
      state = { ...state, allowHtmlFallback: next };
      if (state.rawInput.trim().length > 0) {
        void parseInput(state.rawInput, state.format, next);
      } else {
        host.requestUpdate();
      }
    },
    setFormat: (nextFormat: DialogImportFormat) => {
      if (state.format === nextFormat) {
        return;
      }
      state = { ...state, format: nextFormat };
      if (state.rawInput.trim().length > 0) {
        void parseInput(state.rawInput, nextFormat, state.allowHtmlFallback);
      } else {
        host.requestUpdate();
      }
    },
    setTab: (nextTab: ImportTab) => {
      if (state.tab === nextTab) {
        return;
      }
      state = { ...state, tab: nextTab };
      host.requestUpdate();
    },
    get state() {
      return state;
    },
  };
};

export type ImportDialogController = ReturnType<
  typeof createImportDialogController
>;

const renderParsedSummary = (
  state: ImportDialogState,
  controller: ImportDialogController,
  text: Text
) => {
  const { parsed } = state;
  if (!parsed) {
    return nothing;
  }
  const summary = isHtmlDocument(parsed.document)
    ? text("import.htmlDocumentSummary")
    : text("import.blocksSummary", {
        blocks:
          parsed.blockCount === 1
            ? text("import.blockOne")
            : text("import.blockMany", { count: parsed.blockCount }),
        rows:
          parsed.rowCount === 1
            ? text("import.rowOne")
            : text("import.rowMany", { count: parsed.rowCount }),
      });

  return html`
    <div class="imp-parsed-card" data-testid="import-parsed-card">
      <div class="imp-parsed-head">
        <div class="imp-parsed-file">
          ${ICONS.file}
          ${
            state.fileName
              ? html`<strong class="imp-file-name">${state.fileName}</strong>`
              : nothing
          }
          <span class="imp-badge" data-testid="import-detected-format">
            ${FORMAT_BADGE_LABELS[parsed.format]}
          </span>
          <span class="imp-summary">${summary}</span>
        </div>
        <select
          aria-label=${text("import.formatLabel")}
          class="imp-format-select"
          data-testid="import-format-select"
          .value=${live(state.format)}
          @change=${(event: Event) => {
            controller.setFormat(
              (event.currentTarget as HTMLSelectElement)
                .value as DialogImportFormat
            );
          }}
        >
          ${FORMAT_OPTIONS.map(
            ({ format, label }) => html`
              <option value=${format}>${text(label)}</option>
            `
          )}
        </select>
      </div>
      ${
        parsed.warnings.length > 0
          ? html`
              <div class="imp-notes" data-testid="import-warnings">
                ${parsed.warnings.map(
                  (warning) => html`
                    <div class="imp-note-line">
                      ${ICONS.alert}
                      <span>${warning.message}</span>
                    </div>
                  `
                )}
              </div>
            `
          : nothing
      }
    </div>
  `;
};

const renderImportTabs = (
  state: ImportDialogState,
  controller: ImportDialogController,
  className: string,
  text: Text
) => {
  const onTabKeydown = (event: KeyboardEvent) => {
    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    let nextTab: ImportTab;
    if (event.key === "Home") {
      nextTab = "file";
    } else if (event.key === "End") {
      nextTab = "paste";
    } else {
      nextTab = state.tab === "file" ? "paste" : "file";
    }
    controller.setTab(nextTab);
    const list = event.currentTarget as HTMLElement;
    list
      .querySelector<HTMLButtonElement>(`[data-action="import-tab-${nextTab}"]`)
      ?.focus();
  };

  return html`
    <div
      aria-label=${text("import.sourceLabel")}
      class=${`segments ${className}`}
      role="tablist"
      @keydown=${onTabKeydown}
    >
      <button
        aria-controls="import-panel-file"
        aria-selected=${state.tab === "file" ? "true" : "false"}
        class="segment"
        data-action="import-tab-file"
        id="import-tab-file"
        role="tab"
        tabindex=${state.tab === "file" ? "0" : "-1"}
        type="button"
        @click=${() => controller.setTab("file")}
      >
        ${text("import.tabFile")}
      </button>
      <button
        aria-controls="import-panel-paste"
        aria-selected=${state.tab === "paste" ? "true" : "false"}
        class="segment"
        data-action="import-tab-paste"
        id="import-tab-paste"
        role="tab"
        tabindex=${state.tab === "paste" ? "0" : "-1"}
        type="button"
        @click=${() => controller.setTab("paste")}
      >
        ${text("import.tabPaste")}
      </button>
    </div>
  `;
};

const renderDialogBody = (
  controller: ImportDialogController,
  phone: boolean,
  text: Text
) => {
  const { state } = controller;
  return html`
    ${phone ? renderImportTabs(state, controller, "imp-phone-tabs", text) : nothing}
    ${
      state.tab === "file"
        ? html`
            <div
              aria-labelledby="import-tab-file"
              id="import-panel-file"
              role="tabpanel"
            >
              <label
                class="imp-drop-slot"
                data-testid="import-dropzone"
                @dragover=${(event: DragEvent) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.dataTransfer) {
                    event.dataTransfer.dropEffect = "copy";
                  }
                }}
                @drop=${(event: DragEvent) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const file = event.dataTransfer?.files?.[0];
                  void controller.onFilePicked(file);
                }}
              >
                <input
                  accept=".json,.mjml,.html,.htm,.txt,application/json,text/html"
                  class="visually-hidden"
                  data-testid="import-dialog-file-input"
                  type="file"
                  @change=${(event: Event) => {
                    const input = event.currentTarget as HTMLInputElement;
                    const file = input.files?.[0];
                    input.value = "";
                    void controller.onFilePicked(file);
                  }}
                />
                <span aria-hidden="true" class="imp-drop-icon"
                  >${ICONS.import}</span
                >
                <span class="imp-drop-copy">
                  <strong>${text("import.dropTitle")}</strong>
                  <span>${text("import.dropHint")}</span>
                </span>
              </label>
            </div>
          `
        : html`
            <div
              aria-labelledby="import-tab-paste"
              class="imp-paste-wrap"
              id="import-panel-paste"
              role="tabpanel"
            >
              <textarea
                aria-label=${text("import.pasteLabel")}
                class="imp-paste-input"
                data-testid="import-paste-input"
                placeholder=${text("import.pastePlaceholder")}
                spellcheck="false"
                .value=${live(state.rawInput)}
                @input=${(event: Event) => {
                  controller.onPasteInput(
                    (event.currentTarget as HTMLTextAreaElement).value
                  );
                }}
              ></textarea>
            </div>
          `
    }
    ${
      state.busy
        ? html`
            <div class="imp-busy">
              <span aria-hidden="true" class="spinner"></span>
              <span>${text("import.parsing")}</span>
            </div>
          `
        : nothing
    }
    ${
      state.error
        ? html`
            <div class="imp-error-row" role="alert">
              <p class="imp-error">${ICONS.alert}<span>${state.error}</span></p>
              <select
                aria-label=${text("import.formatLabel")}
                class="imp-format-select"
                data-testid="import-format-select"
                .value=${live(state.format)}
                @change=${(event: Event) => {
                  controller.setFormat(
                    (event.currentTarget as HTMLSelectElement)
                      .value as DialogImportFormat
                  );
                }}
              >
                ${FORMAT_OPTIONS.map(
                  ({ format, label }) => html`
                    <option value=${format}>${text(label)}</option>
                  `
                )}
              </select>
            </div>
          `
        : nothing
    }
    ${renderParsedSummary(state, controller, text)}
    <label class="imp-switch-row">
      <span>${text("import.allowHtmlFallback")}</span>
      <input
        .checked=${state.allowHtmlFallback}
        data-testid="import-fallback-switch"
        role="switch"
        type="checkbox"
        @change=${(event: Event) => {
          controller.setAllowHtmlFallback(
            (event.currentTarget as HTMLInputElement).checked
          );
        }}
      />
    </label>
  `;
};

export const renderImportDialog = ({
  controller,
  phone,
  text,
}: {
  controller: ImportDialogController;
  phone: boolean;
  text: Text;
}) => {
  const { state } = controller;
  if (!state.open) {
    return nothing;
  }
  const titleId = "shell-import-dialog-title";
  const canConfirm = state.parsed !== undefined && !state.busy;

  if (phone) {
    return renderSheet({
      body: html`
        <div class="imp-sheet-stack">
          ${renderDialogBody(controller, true, text)}
          <button
            class="text-button ink imp-phone-confirm"
            data-action="import-confirm"
            ?disabled=${!canConfirm}
            type="button"
            @click=${() => controller.confirm()}
          >
            ${text("import.confirm")}
          </button>
        </div>
      `,
      className: "imp-sheet",
      head: renderSheetHead(
        {
          done: () => controller.close(),
          title: text("import.title"),
          titleId,
        },
        text
      ),
      labelledBy: titleId,
      onClose: () => controller.close(),
      sheetPlace: "importDialog",
      testId: "import-dialog",
    });
  }

  return html`
    <dialog
      aria-labelledby=${titleId}
      class="ui imp-modal"
      data-place=${place("importDialog")}
      data-testid="import-dialog"
      @cancel=${(event: Event) => {
        event.preventDefault();
        controller.close();
      }}
      @pointerdown=${(event: PointerEvent) => {
        const dialog = event.currentTarget as HTMLDialogElement;
        dialog.toggleAttribute(
          "data-pressed-outside",
          isOutside(dialog, event)
        );
      }}
      @click=${(event: MouseEvent) => {
        const dialog = event.currentTarget as HTMLDialogElement;
        if (
          Object.hasOwn(dialog.dataset, "pressedOutside") &&
          isOutside(dialog, event)
        ) {
          controller.close();
        }
      }}
    >
      <div class="imp-modal-head">
        <h2 class="imp-modal-title" id=${titleId}>${text("import.title")}</h2>
        <div class="imp-modal-head-end">
          ${renderImportTabs(state, controller, "imp-tabs", text)}
          <button
            aria-label=${text("htmlMode.cancel")}
            class="icon-button"
            type="button"
            @click=${() => controller.close()}
          >
            ${ICONS.close}
          </button>
        </div>
      </div>
      <div class="imp-modal-body">
        ${renderDialogBody(controller, false, text)}
      </div>
      <div class="imp-modal-foot">
        <button
          class="text-button"
          data-action="import-cancel"
          type="button"
          @click=${() => controller.close()}
        >
          ${text("htmlMode.cancel")}
        </button>
        <button
          class="text-button ink"
          data-action="import-confirm"
          ?disabled=${!canConfirm}
          type="button"
          @click=${() => controller.confirm()}
        >
          ${text("import.confirm")}
        </button>
      </div>
    </dialog>
  `;
};

export const importDialogStyles = css`
  dialog.imp-modal {
    background: var(--mq-color-surface);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow: var(--mq-shadow);
    color: var(--mq-color-text);
    display: flex;
    flex-direction: column;
    height: fit-content;
    inset: 0;
    margin: auto;
    max-height: calc(100dvh - 48px);
    max-width: calc(100vw - 32px);
    overflow: hidden;
    padding: 0;
    position: fixed;
    width: 520px;
  }

  dialog.imp-modal:focus {
    outline: none;
  }

  dialog.imp-modal:not([open]) {
    display: none;
  }

  dialog.imp-modal::backdrop {
    background: var(--mq-color-scrim);
  }

  @media (prefers-reduced-motion: no-preference) {
    dialog.imp-modal[open] {
      animation: imp-modal-in 180ms var(--_mq-ease-out);
    }

    dialog.imp-modal[open]::backdrop {
      animation: imp-scrim-in 180ms var(--_mq-ease-out);
    }
  }

  @keyframes imp-modal-in {
    from {
      opacity: 0;
      transform: scale(0.97);
    }
  }

  @keyframes imp-scrim-in {
    from {
      opacity: 0;
    }
  }

  .imp-modal-head {
    align-items: center;
    border-block-end: 1px solid var(--mq-color-border);
    display: flex;
    gap: 10px;
    justify-content: space-between;
    padding: 14px 18px;
  }

  .imp-modal-head-end {
    align-items: center;
    display: flex;
    gap: 8px;
  }

  .imp-modal-title {
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .imp-tabs > .segment {
    flex: none;
    font-size: var(--mq-font-size-small);
    height: 24px;
    padding: 0 10px;
  }

  .imp-modal-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    padding: 16px 18px 18px;
  }

  .imp-modal-foot {
    border-block-start: 1px solid var(--mq-color-border);
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    padding: 12px 18px;
  }

  .imp-drop-slot {
    align-items: center;
    background: var(--mq-color-surface-muted);
    border: 1px dashed var(--mq-color-border-strong);
    border-radius: 9px;
    cursor: pointer;
    display: flex;
    gap: 12px;
    padding: 18px 16px;
    transition: background-color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .imp-drop-slot:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .imp-drop-slot:has(input:focus-visible) {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  .imp-drop-icon {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: 8px;
    color: var(--mq-color-text-muted);
    display: inline-flex;
    flex: none;
    height: 34px;
    justify-content: center;
    width: 34px;
  }

  .imp-drop-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .imp-drop-copy strong {
    font-size: 13px;
    font-weight: 600;
  }

  .imp-drop-copy span {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  .imp-paste-wrap {
    display: flex;
  }

  .imp-paste-input {
    background: var(--mq-color-surface-muted);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: 9px;
    color: var(--mq-color-text);
    font-family: var(--_mq-font-family-code);
    font-size: 12.5px;
    line-height: 1.5;
    min-height: 120px;
    padding: 10px 12px;
    resize: vertical;
    width: 100%;
  }

  .imp-paste-input:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .imp-sheet .imp-paste-input {
    font-size: 16px;
  }

  .imp-busy {
    align-items: center;
    color: var(--mq-color-text-muted);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 8px;
  }

  .imp-error-row {
    align-items: center;
    display: flex;
    gap: 8px;
    justify-content: space-between;
  }

  .imp-error {
    align-items: flex-start;
    color: var(--mq-color-danger);
    display: flex;
    font-size: var(--mq-font-size-small);
    gap: 6px;
    margin: 0;
  }

  .imp-error .icon {
    height: 14px;
    margin-block-start: 2px;
    width: 14px;
  }

  .imp-parsed-card {
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: 9px;
    overflow: hidden;
  }

  .imp-parsed-head {
    align-items: center;
    display: flex;
    gap: 8px;
    justify-content: space-between;
    padding: 10px 12px;
  }

  .imp-parsed-file {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    min-width: 0;
  }

  .imp-parsed-file .icon {
    color: var(--mq-color-text-muted);
    height: 14px;
    width: 14px;
  }

  .imp-file-name {
    font-size: 12.5px;
    font-weight: 600;
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .imp-badge {
    background: var(--mq-color-surface-hover);
    border-radius: 5px;
    color: var(--mq-color-text-muted);
    font-size: 10.5px;
    font-weight: 600;
    padding: 1px 6px;
  }

  .imp-summary {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
  }

  .imp-format-select {
    background: transparent;
    border: 1px solid var(--mq-color-border);
    border-radius: 6px;
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    height: 26px;
    padding: 0 6px;
  }

  .imp-format-select:focus-visible {
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .imp-sheet .imp-format-select {
    font-size: 16px;
    height: 36px;
  }

  .imp-notes {
    background: var(--mq-color-surface-muted);
    border-block-start: 1px solid var(--mq-color-border);
    color: var(--mq-color-text-muted);
    display: flex;
    flex-direction: column;
    font-size: var(--mq-font-size-small);
    gap: 5px;
    max-height: 120px;
    overflow-y: auto;
    padding: 9px 12px;
  }

  .imp-note-line {
    align-items: flex-start;
    display: flex;
    gap: 7px;
    line-height: 1.45;
  }

  .imp-note-line .icon {
    color: var(--mq-color-warning);
    height: 13px;
    margin-block-start: 2px;
    width: 13px;
  }

  .imp-switch-row {
    align-items: center;
    cursor: pointer;
    display: flex;
    gap: 12px;
    justify-content: space-between;
  }

  .imp-sheet-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .imp-phone-tabs {
    width: 100%;
  }

  .imp-phone-tabs > .segment {
    height: 34px;
  }

  .imp-phone-confirm {
    height: 44px;
    width: 100%;
  }
`;
