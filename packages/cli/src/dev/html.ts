const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/**
 * Renders the local `mailquilt dev` host page embedding `<mailquilt-shell>`
 * from the locally served `@mailquilt/editor` CDN bundle with a file switcher
 * sidebar and SSE live reload.
 */
export const renderDevHtml = (rootLabel: string, originUrl: string): string => {
  const safeRoot = escapeHtml(rootLabel);
  const safeOrigin = escapeHtml(originUrl);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Mailquilt Dev</title>
    <style>
      :root {
        color-scheme: light dark;
        --dev-bg: #f6f6f7;
        --dev-surface: #ffffff;
        --dev-border: #e2e4e8;
        --dev-text: #18181b;
        --dev-muted: #52525b;
        --dev-accent: #2563eb;
        --dev-accent-soft: #eff6ff;
        --dev-danger: #dc2626;
        --dev-danger-soft: #fef2f2;
        --dev-ok: #16a34a;
        --dev-warn: #d97706;
      }

      @media (prefers-color-scheme: dark) {
        :root {
          --dev-bg: #111216;
          --dev-surface: #18191f;
          --dev-border: #2a2c34;
          --dev-text: #f4f4f5;
          --dev-muted: #a1a1aa;
          --dev-accent: #60a5fa;
          --dev-accent-soft: #1e293b;
          --dev-danger: #f87171;
          --dev-danger-soft: #2c1618;
          --dev-ok: #4ade80;
          --dev-warn: #fbbf24;
        }
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        height: 100%;
        margin: 0;
        background: var(--dev-bg);
        color: var(--dev-text);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
      }

      .layout {
        display: flex;
        height: 100dvh;
        min-height: 0;
      }

      .sidebar {
        display: flex;
        flex-direction: column;
        width: 256px;
        flex: none;
        background: var(--dev-surface);
        border-inline-end: 1px solid var(--dev-border);
        min-height: 0;
      }

      .sidebar-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 12px 14px;
        border-block-end: 1px solid var(--dev-border);
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
        min-width: 0;
      }

      .badge {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 999px;
        background: var(--dev-accent-soft);
        color: var(--dev-accent);
      }

      .new-btn {
        appearance: none;
        border: 1px solid var(--dev-border);
        background: var(--dev-surface);
        color: var(--dev-text);
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
      }

      .new-btn:hover {
        border-color: var(--dev-accent);
        color: var(--dev-accent);
      }

      .new-form {
        display: none;
        padding: 10px 12px;
        border-block-end: 1px solid var(--dev-border);
        gap: 6px;
        flex-direction: column;
      }

      .new-form.open {
        display: flex;
      }

      .new-form input {
        width: 100%;
        padding: 6px 8px;
        border: 1px solid var(--dev-border);
        border-radius: 6px;
        background: var(--dev-bg);
        color: var(--dev-text);
        font-size: 13px;
      }

      .new-form-actions {
        display: flex;
        gap: 6px;
        justify-content: flex-end;
      }

      .status-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 14px;
        font-size: 12px;
        color: var(--dev-muted);
        border-block-end: 1px solid var(--dev-border);
      }

      .live-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--dev-warn);
      }

      .dot.connected {
        background: var(--dev-ok);
      }

      .file-nav {
        flex: 1;
        overflow-y: auto;
        padding: 8px;
      }

      .file-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .file-button {
        width: 100%;
        text-align: start;
        appearance: none;
        border: 0;
        background: transparent;
        color: var(--dev-text);
        border-radius: 6px;
        padding: 7px 10px;
        font-size: 13px;
        cursor: pointer;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .file-button:hover {
        background: var(--dev-bg);
      }

      .file-button[aria-current="page"] {
        background: var(--dev-accent-soft);
        color: var(--dev-accent);
        font-weight: 600;
      }

      .sidebar-foot {
        padding: 10px 14px;
        border-block-start: 1px solid var(--dev-border);
        font-size: 11px;
        color: var(--dev-muted);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .sidebar-foot code {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
      }

      .main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        height: 100%;
      }

      .banner {
        display: none;
        padding: 10px 16px;
        background: var(--dev-danger-soft);
        color: var(--dev-danger);
        border-block-end: 1px solid var(--dev-border);
        font-size: 13px;
      }

      .banner.visible {
        display: block;
      }

      mailquilt-shell {
        flex: 1;
        min-height: 0;
      }

      @media (max-width: 720px) {
        .layout {
          flex-direction: column;
        }
        .sidebar {
          width: 100%;
          max-height: 190px;
          border-inline-end: 0;
          border-block-end: 1px solid var(--dev-border);
        }
      }
    </style>
  </head>
  <body>
    <div class="layout">
      <aside class="sidebar" aria-label="Email files">
        <div class="sidebar-head">
          <div class="brand">
            <span>Mailquilt</span>
            <span class="badge">dev</span>
          </div>
          <button id="new-email-toggle" class="new-btn" type="button">+ New</button>
        </div>

        <form id="new-email-form" class="new-form">
          <input
            id="new-email-name"
            type="text"
            placeholder="campaign.json"
            aria-label="New email file name"
            autocomplete="off"
          />
          <div class="new-form-actions">
            <button id="new-email-cancel" class="new-btn" type="button">Cancel</button>
            <button class="new-btn" type="submit">Create</button>
          </div>
        </form>

        <div class="status-bar">
          <span class="live-pill">
            <span id="live-dot" class="dot" aria-hidden="true"></span>
            <span id="live-label">Connecting…</span>
          </span>
          <span id="save-status" aria-live="polite"></span>
        </div>

        <nav class="file-nav" aria-label="Workspace emails">
          <ul id="file-list" class="file-list"></ul>
        </nav>

        <div class="sidebar-foot">
          <span title="${safeRoot}">Folder: <code>${safeRoot}</code></span>
          <span title="MAILQUILT_DEV_URL=${safeOrigin}">MCP: <code>MAILQUILT_DEV_URL=${safeOrigin}</code></span>
        </div>
      </aside>

      <main class="main">
        <div id="error-banner" class="banner" role="alert"></div>
        <mailquilt-shell id="editor-shell" theme="auto"></mailquilt-shell>
      </main>
    </div>

    <script type="module">
      import "/_mailquilt/cdn/index.js";

      const shell = document.getElementById("editor-shell");
      const fileList = document.getElementById("file-list");
      const saveStatus = document.getElementById("save-status");
      const liveDot = document.getElementById("live-dot");
      const liveLabel = document.getElementById("live-label");
      const errorBanner = document.getElementById("error-banner");
      const newToggle = document.getElementById("new-email-toggle");
      const newForm = document.getElementById("new-email-form");
      const newInput = document.getElementById("new-email-name");
      const newCancel = document.getElementById("new-email-cancel");

      let files = [];
      let activeFile = null;
      let saveTimer = null;
      const pendingSaves = new Map();
      let inFlightSaveFile = null;
      let inFlightSavePromise = null;
      let openSeq = 0;
      let openAbortController = null;
      let pendingOpenFile = null;
      const lastSyncedByFile = new Map();

      const errorText = (error) =>
        error instanceof Error ? error.message : String(error);

      const showError = (message) => {
        if (!message) {
          errorBanner.textContent = "";
          errorBanner.classList.remove("visible");
          return;
        }
        errorBanner.textContent = message;
        errorBanner.classList.add("visible");
      };

      const setStatus = (text) => {
        saveStatus.textContent = text;
      };

      const renderFileList = () => {
        fileList.textContent = "";
        for (const file of files) {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "file-button";
          button.textContent = file;
          button.title = file;
          if (file === activeFile) {
            button.setAttribute("aria-current", "page");
          }
          button.addEventListener("click", () => {
            if (file !== activeFile) {
              void openFile(file);
            }
          });
          item.append(button);
          fileList.append(item);
        }
      };

      const updateUrl = (file) => {
        const nextUrl = new URL(window.location.href);
        if (file) {
          nextUrl.searchParams.set("file", file);
        } else {
          nextUrl.searchParams.delete("file");
        }
        window.history.replaceState(null, "", nextUrl);
      };

      const saveCurrentDocument = async (file, doc) => {
        const serialized = JSON.stringify(doc);
        if (serialized === lastSyncedByFile.get(file)) {
          return true;
        }
        if (file === activeFile) {
          setStatus("Saving…");
        }
        inFlightSaveFile = file;
        let response;
        let payload;
        try {
          response = await fetch(
            "/api/email?file=" + encodeURIComponent(file),
            {
              body: serialized,
              headers: { "content-type": "application/json" },
              method: "PUT",
            }
          );
          payload = await response.json();
        } catch (error) {
          showError("Save failed for " + file + ": " + errorText(error));
          if (file === activeFile) {
            setStatus("Save failed");
          }
          return false;
        } finally {
          if (inFlightSaveFile === file) {
            inFlightSaveFile = null;
          }
        }
        if (!response.ok) {
          showError(
            "Save refused for " + file + ": " + (payload.reason || payload.error || response.statusText)
          );
          if (file === activeFile) {
            setStatus("Save failed");
          }
          return false;
        }
        lastSyncedByFile.set(file, JSON.stringify(payload.document));
        if (file === activeFile) {
          showError("");
          setStatus("Saved");
        }
        return true;
      };

      const pumpSaves = () => {
        if (inFlightSavePromise) {
          return inFlightSavePromise;
        }
        const loop = (async () => {
          let lastOk = true;
          while (pendingSaves.size > 0) {
            if (saveTimer !== null) {
              clearTimeout(saveTimer);
              saveTimer = null;
            }
            const nextEntry = pendingSaves.entries().next().value;
            if (!nextEntry) {
              break;
            }
            const [nextFile, nextDoc] = nextEntry;
            pendingSaves.delete(nextFile);
            const ok = await saveCurrentDocument(nextFile, nextDoc);
            if (!ok) {
              if (!pendingSaves.has(nextFile)) {
                pendingSaves.set(nextFile, nextDoc);
              }
              lastOk = false;
              break;
            }
          }
          return lastOk;
        })().finally(() => {
          if (inFlightSavePromise === loop) {
            inFlightSavePromise = null;
          }
        });
        inFlightSavePromise = loop;
        return loop;
      };

      const flushPendingSave = async () => {
        clearTimeout(saveTimer);
        saveTimer = null;
        if (inFlightSavePromise) {
          const previousOk = await inFlightSavePromise;
          if (!previousOk) {
            return false;
          }
        }
        if (pendingSaves.size === 0) {
          return true;
        }
        return await pumpSaves();
      };

      const openFile = async (file, { fromDisk = false } = {}) => {
        if (
          fromDisk &&
          (pendingOpenFile !== null ||
            pendingSaves.has(file) ||
            inFlightSaveFile === file)
        ) {
          return;
        }
        const seq = ++openSeq;
        if (openAbortController) {
          openAbortController.abort();
          openAbortController = null;
        }
        if (!fromDisk) {
          pendingOpenFile = file;
        }
        try {
          if (!fromDisk) {
            const savedOk = await flushPendingSave();
            if (!savedOk || seq !== openSeq) {
              return;
            }
          }
          const controller = new AbortController();
          openAbortController = controller;

          let response;
          let payload;
          try {
            response = await fetch(
              "/api/email?file=" + encodeURIComponent(file),
              { cache: "no-store", signal: controller.signal }
            );
            payload = await response.json();
          } catch (error) {
            if (error && error.name === "AbortError") {
              return;
            }
            if (seq !== openSeq) {
              return;
            }
            showError("Cannot open " + file + ": " + errorText(error));
            return;
          } finally {
            if (openAbortController === controller) {
              openAbortController = null;
            }
          }

          if (seq !== openSeq) {
            return;
          }
          if (
            fromDisk &&
            (pendingOpenFile !== null ||
              file !== activeFile ||
              pendingSaves.has(file) ||
              inFlightSaveFile === file)
          ) {
            return;
          }
          if (!response.ok) {
            showError(
              "Cannot open " + file + ": " + (payload.reason || payload.error || response.statusText)
            );
            return;
          }
          if (!fromDisk && (pendingSaves.size > 0 || inFlightSavePromise)) {
            const savedOk = await flushPendingSave();
            if (!savedOk || seq !== openSeq) {
              return;
            }
          }
          showError("");
          const serialized = JSON.stringify(payload.document);
          if (fromDisk && serialized === lastSyncedByFile.get(file)) {
            return;
          }
          activeFile = file;
          updateUrl(file);
          renderFileList();
          shell.heading = file;
          lastSyncedByFile.set(file, serialized);
          shell.value = payload.document;
          setStatus(fromDisk ? "Reloaded" : "Loaded");
        } finally {
          if (!fromDisk && seq === openSeq) {
            pendingOpenFile = null;
          }
        }
      };

      const refreshFiles = async ({ selectInitial = false } = {}) => {
        let response;
        let payload;
        try {
          response = await fetch("/api/emails", { cache: "no-store" });
          payload = await response.json();
        } catch (error) {
          showError("Cannot load file list: " + errorText(error));
          return;
        }
        if (!response.ok) {
          showError(
            "Cannot load file list: " + (payload.reason || payload.error || response.statusText)
          );
          return;
        }
        files = Array.isArray(payload.files) ? payload.files : [];
        renderFileList();

        if (selectInitial) {
          const requested = new URL(window.location.href).searchParams.get("file");
          const target =
            requested && files.includes(requested) ? requested : files[0] ?? null;
          if (target) {
            await openFile(target);
          }
        }
      };

      shell.addEventListener("mq-change", (event) => {
        const file = activeFile;
        const doc = event.detail?.document;
        if (!file || !doc) {
          return;
        }
        const serialized = JSON.stringify(doc);
        if (serialized === lastSyncedByFile.get(file)) {
          return;
        }
        setStatus("Unsaved…");
        pendingSaves.set(file, doc);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          saveTimer = null;
          void pumpSaves();
        }, 200);
      });

      shell.addEventListener("mq-error", (event) => {
        if (event.detail?.reason) {
          showError(event.detail.reason);
        }
      });

      newToggle.addEventListener("click", () => {
        newForm.classList.toggle("open");
        if (newForm.classList.contains("open")) {
          newInput.value = "";
          newInput.focus();
        }
      });

      newCancel.addEventListener("click", () => {
        newForm.classList.remove("open");
      });

      newForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        let name = newInput.value.trim();
        if (!name) {
          return;
        }
        if (!name.toLowerCase().endsWith(".json")) {
          name += ".json";
        }
        if (!(await flushPendingSave())) {
          return;
        }
        let response;
        let payload;
        try {
          response = await fetch("/api/emails", {
            body: JSON.stringify({ file: name }),
            headers: { "content-type": "application/json" },
            method: "POST",
          });
          payload = await response.json();
        } catch (error) {
          showError("Could not create email: " + errorText(error));
          return;
        }
        if (!response.ok) {
          showError(payload.reason || payload.error || "Could not create email.");
          return;
        }
        showError("");
        newForm.classList.remove("open");
        await refreshFiles();
        await openFile(payload.file);
      });

      const connectEvents = () => {
        const source = new EventSource("/api/events");
        source.addEventListener("connected", (event) => {
          liveDot.classList.add("connected");
          liveLabel.textContent = "Live";
          try {
            const payload = JSON.parse(event.data);
            if (Array.isArray(payload.files)) {
              files = payload.files;
              renderFileList();
            }
          } catch {
            // Ignore malformed keepalive data.
          }
        });
        source.addEventListener("email-changed", (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (Array.isArray(payload.files)) {
              files = payload.files;
              renderFileList();
            }
            if (
              payload.file &&
              payload.file === activeFile &&
              pendingOpenFile === null &&
              !(
                payload.source === "browser" &&
                (inFlightSaveFile === activeFile ||
                  pendingSaves.has(activeFile))
              )
            ) {
              void openFile(activeFile, { fromDisk: true });
            }
          } catch {
            // Ignore malformed event payload.
          }
        });
        source.addEventListener("files-changed", (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (Array.isArray(payload.files)) {
              files = payload.files;
              renderFileList();
              if (activeFile && !files.includes(activeFile) && files[0]) {
                void openFile(files[0]);
              }
            }
          } catch {
            // Ignore malformed event payload.
          }
        });
        source.onerror = () => {
          liveDot.classList.remove("connected");
          liveLabel.textContent = "Reconnecting…";
        };
      };

      await refreshFiles({ selectInitial: true });
      connectEvents();
    </script>
  </body>
</html>
`;
};
