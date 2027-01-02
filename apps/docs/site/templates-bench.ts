// Interactive Specimen Bench controller for /templates.
// Drives data-driven collection switching, category & search filtering,
// instant keyboard Up/Down proofing, Desktop/Phone width toggling, auto-fit
// same-origin iframe proofing, URL hash deep-linking, and copy buttons.

import { wireCopyButton } from "./copy-button";

export interface BenchItemData {
  readonly category: string;
  readonly categoryLabel: string;
  readonly description: string;
  readonly exportName: string;
  readonly htmlUrl: string;
  readonly id: string;
  readonly importCode: string;
  readonly jsonUrl: string;
  readonly kind: string;
  readonly name: string;
  readonly pageUrl?: string;
  readonly previewUrl: string;
  readonly rowWidths: readonly (readonly number[])[];
  readonly shape: string;
  readonly size: string;
  readonly slug: string;
  readonly tags: readonly string[];
}

interface BenchDom {
  readonly catSelect: HTMLSelectElement;
  readonly clearSearchBtn: HTMLButtonElement;
  readonly colTabs: readonly HTMLButtonElement[];
  readonly copyInstallButtons: readonly HTMLButtonElement[];
  readonly desk: HTMLElement;
  readonly deskCounter: HTMLElement;
  readonly deskDesc: HTMLElement;
  readonly deskFrame: HTMLIFrameElement;
  readonly deskHtml: HTMLAnchorElement;
  readonly deskImportBtn: HTMLButtonElement;
  readonly deskImportCode: HTMLElement;
  readonly deskJson: HTMLAnchorElement;
  readonly deskLive: HTMLElement;
  readonly deskOpenHtml: HTMLAnchorElement;
  readonly deskPlaygroundNote: HTMLElement;
  readonly deskShapeDiagram: HTMLElement;
  readonly deskShapeText: HTMLElement;
  readonly deskSize: HTMLElement;
  readonly deskSlot: HTMLElement;
  readonly deskTags: HTMLElement;
  readonly deskTitle: HTMLElement;
  readonly emptyReset: HTMLButtonElement;
  readonly emptySlot: HTMLElement;
  readonly emptyText: HTMLElement;
  readonly frameError: HTMLElement;
  readonly frameErrorLink: HTMLAnchorElement;
  readonly groupEls: readonly HTMLElement[];
  readonly indexList: HTMLElement;
  readonly nextBtn: HTMLButtonElement;
  readonly panel: HTMLElement;
  readonly prevBtn: HTMLButtonElement;
  readonly root: HTMLElement;
  readonly rowItems: readonly HTMLElement[];
  readonly searchInput: HTMLInputElement;
  readonly split: HTMLElement;
  readonly statusEl: HTMLElement;
  readonly widthBtns: readonly HTMLButtonElement[];
}

const fitProofFrame = (frame: HTMLIFrameElement, kind: string) => {
  const doc = frame.contentDocument;
  const root = doc?.documentElement;
  if (!doc || !root || doc.URL === "about:blank") {
    return false;
  }
  const hasContent = (doc.body?.textContent?.trim().length ?? 0) > 0;
  if (!hasContent) {
    return false;
  }
  root.style.overflow = "hidden";
  const minHeight = kind === "row" ? 84 : 420;
  const measured = Math.ceil(root.getBoundingClientRect().height);
  const border = frame.offsetHeight - frame.clientHeight;
  frame.style.height = `${Math.max(minHeight, measured) + border}px`;
  return true;
};

const renderShapeDiagram = (
  container: HTMLElement,
  rowWidths: readonly (readonly number[])[]
) => {
  container.replaceChildren();
  for (const cols of rowWidths) {
    const rowEl = document.createElement("span");
    for (const width of cols) {
      const colEl = document.createElement("span");
      colEl.style.flex = String(width);
      rowEl.append(colEl);
    }
    container.append(rowEl);
  }
};

const renderMergeTags = (container: HTMLElement, tags: readonly string[]) => {
  container.replaceChildren();
  if (tags.length === 0) {
    const none = document.createElement("span");
    none.className = "site-muted";
    none.textContent = "None";
    container.append(none);
    return;
  }
  for (const tag of tags) {
    const chip = document.createElement("span");
    chip.className = "t";
    chip.textContent = tag;
    container.append(chip);
  }
};

const requireEl = <El extends HTMLElement>(root: HTMLElement, attr: string) => {
  const el = root.querySelector<El>(`[${attr}]`);
  if (!el) {
    throw new Error(`Missing [${attr}]`);
  }
  return el;
};

const queryDom = (): BenchDom | null => {
  const root = document.querySelector<HTMLElement>("[data-bench-root]");
  if (!root) {
    return null;
  }
  const allByAttr = <El extends HTMLElement>(attr: string) => [
    ...root.querySelectorAll<El>(`[${attr}]`),
  ];

  try {
    return {
      catSelect: requireEl<HTMLSelectElement>(root, "data-bench-category"),
      clearSearchBtn: requireEl<HTMLButtonElement>(
        root,
        "data-bench-search-clear"
      ),
      colTabs: allByAttr<HTMLButtonElement>("data-bench-tab"),
      copyInstallButtons: [
        ...document.querySelectorAll<HTMLButtonElement>("[data-copy]"),
      ],
      desk: requireEl<HTMLElement>(root, "data-bench-desk"),
      deskCounter: requireEl<HTMLElement>(root, "data-desk-counter"),
      deskDesc: requireEl<HTMLElement>(root, "data-desk-desc"),
      deskFrame: requireEl<HTMLIFrameElement>(root, "data-desk-frame"),
      deskHtml: requireEl<HTMLAnchorElement>(root, "data-desk-html"),
      deskImportBtn: requireEl<HTMLButtonElement>(
        root,
        "data-desk-import-copy"
      ),
      deskImportCode: requireEl<HTMLElement>(root, "data-desk-import-code"),
      deskJson: requireEl<HTMLAnchorElement>(root, "data-desk-json"),
      deskLive: requireEl<HTMLElement>(root, "data-desk-live"),
      deskOpenHtml: requireEl<HTMLAnchorElement>(root, "data-desk-open-html"),
      deskPlaygroundNote: requireEl<HTMLElement>(
        root,
        "data-desk-playground-note"
      ),
      deskShapeDiagram: requireEl<HTMLElement>(root, "data-desk-shape-diagram"),
      deskShapeText: requireEl<HTMLElement>(root, "data-desk-shape-text"),
      deskSize: requireEl<HTMLElement>(root, "data-desk-size"),
      deskSlot: requireEl<HTMLElement>(root, "data-desk-slot"),
      deskTags: requireEl<HTMLElement>(root, "data-desk-tags"),
      deskTitle: requireEl<HTMLElement>(root, "data-desk-title"),
      emptyReset: requireEl<HTMLButtonElement>(root, "data-bench-reset"),
      emptySlot: requireEl<HTMLElement>(root, "data-bench-empty"),
      emptyText: requireEl<HTMLElement>(root, "data-bench-empty-text"),
      frameError: requireEl<HTMLElement>(root, "data-desk-error"),
      frameErrorLink: requireEl<HTMLAnchorElement>(
        root,
        "data-desk-error-link"
      ),
      groupEls: allByAttr<HTMLElement>("data-bench-group"),
      indexList: requireEl<HTMLElement>(root, "data-bench-list"),
      nextBtn: requireEl<HTMLButtonElement>(root, "data-desk-next"),
      panel: requireEl<HTMLElement>(root, "data-bench-panel"),
      prevBtn: requireEl<HTMLButtonElement>(root, "data-desk-prev"),
      root,
      rowItems: allByAttr<HTMLElement>("data-bench-item"),
      searchInput: requireEl<HTMLInputElement>(root, "data-bench-search"),
      split: requireEl<HTMLElement>(root, "data-bench-split"),
      statusEl: requireEl<HTMLElement>(root, "data-bench-status"),
      widthBtns: allByAttr<HTMLButtonElement>("data-desk-width"),
    };
  } catch {
    return null;
  }
};

const parseCatalog = (root: HTMLElement): Map<string, BenchItemData> => {
  const script = root.querySelector<HTMLScriptElement>(
    "script[data-bench-catalog]"
  );
  if (!script?.textContent) {
    return new Map();
  }
  const items = JSON.parse(script.textContent) as BenchItemData[];
  return new Map(items.map((item) => [item.id, item]));
};

const syncCategorySelect = (
  select: HTMLSelectElement,
  kind: string,
  items: readonly BenchItemData[]
) => {
  const seen = new Map<string, { count: number; label: string }>();
  for (const item of items) {
    if (item.kind !== kind) {
      continue;
    }
    const existing = seen.get(item.category);
    if (existing) {
      existing.count += 1;
    } else {
      seen.set(item.category, { count: 1, label: item.categoryLabel });
    }
  }
  select.replaceChildren();
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.textContent = "All categories";
  select.append(allOpt);
  for (const [id, info] of seen) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = `${info.label} (${info.count})`;
    select.append(opt);
  }
  select.value = "all";
};

let activeController: AbortController | null = null;

const initSpecimenBench = () => {
  const dom = queryDom();
  if (!dom || dom.root.dataset.benchReady === "true") {
    return;
  }
  dom.root.dataset.benchReady = "true";

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;

  const catalog = parseCatalog(dom.root);
  const allItems = [...catalog.values()];
  if (allItems.length === 0) {
    return;
  }

  const collectionLabels = new Map(
    dom.colTabs.map((tab) => [
      tab.dataset.benchTab ?? "",
      tab.dataset.collectionLabel ?? tab.textContent?.trim() ?? "Templates",
    ])
  );

  let activeKind = dom.colTabs[0]?.dataset.benchTab ?? allItems[0]?.kind ?? "";
  let activeCategory = "all";
  let activeId = allItems[0]?.id ?? "";
  let visibleIds: string[] = [];
  let previewWidth: "desktop" | "phone" = "desktop";
  const previewCache = new Map<string, string>();
  const initialPreviewUrl = dom.deskFrame.dataset.previewUrl ?? "";
  if (initialPreviewUrl && dom.deskFrame.hasAttribute("srcdoc")) {
    previewCache.set(initialPreviewUrl, dom.deskFrame.srcdoc);
  }
  let loadedUrl = initialPreviewUrl;
  let loadingTimer: number | undefined;
  let previewFetchController: AbortController | null = null;
  let previewRequestSeq = 0;

  signal.addEventListener("abort", () => {
    clearTimeout(loadingTimer);
    previewFetchController?.abort();
    previewFetchController = null;
  });

  for (const btn of dom.copyInstallButtons) {
    wireCopyButton(btn, () => btn.dataset.copy ?? "", signal);
  }
  wireCopyButton(
    dom.deskImportBtn,
    () => catalog.get(activeId)?.importCode ?? "",
    signal
  );

  const showFrameError = () => {
    clearTimeout(loadingTimer);
    delete dom.deskSlot.dataset.loading;
    dom.deskSlot.hidden = true;
    dom.frameError.hidden = false;
  };

  const applyPreviewHtml = (url: string, html: string) => {
    loadedUrl = url;
    dom.deskFrame.dataset.previewUrl = url;
    dom.deskFrame.srcdoc = html;
  };

  const loadPreview = (item: BenchItemData) => {
    previewFetchController?.abort();
    previewFetchController = null;
    clearTimeout(loadingTimer);
    delete dom.deskSlot.dataset.loading;
    previewRequestSeq += 1;

    dom.deskFrame.title = `${item.name} email preview`;
    if (loadedUrl === item.previewUrl) {
      fitProofFrame(dom.deskFrame, item.kind);
      return;
    }

    const cached = previewCache.get(item.previewUrl);
    if (cached !== undefined) {
      applyPreviewHtml(item.previewUrl, cached);
      return;
    }

    const seq = previewRequestSeq;
    const fetchController = new AbortController();
    previewFetchController = fetchController;
    // Delay dimming so cached/fast keyboard stepping never flickers.
    loadingTimer = window.setTimeout(() => {
      dom.deskSlot.dataset.loading = "true";
    }, 150);

    const fetchAndApplyPreview = async () => {
      try {
        const response = await fetch(item.previewUrl, {
          signal: fetchController.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const html = await response.text();
        if (seq !== previewRequestSeq || signal.aborted) {
          return;
        }
        previewCache.set(item.previewUrl, html);
        applyPreviewHtml(item.previewUrl, html);
      } catch (error: unknown) {
        if (
          seq !== previewRequestSeq ||
          signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        loadedUrl = "";
        showFrameError();
      }
    };

    // oxlint-disable-next-line typescript/no-floating-promises -- Handled inside fetchAndApplyPreview.
    fetchAndApplyPreview();
  };

  const renderActiveSpecimen = (
    item: BenchItemData,
    indexInVisible: number,
    options: { announce?: boolean; scrollRow?: boolean } = {}
  ) => {
    dom.deskTitle.textContent = item.name;
    dom.deskDesc.textContent = item.description;
    dom.deskCounter.textContent = `${indexInVisible + 1} / ${visibleIds.length}`;
    dom.deskImportCode.textContent = item.importCode;
    dom.deskShapeText.textContent = item.shape;
    dom.deskSize.textContent = item.size;
    dom.deskJson.href = item.jsonUrl;
    dom.deskJson.download = `${item.slug}.json`;
    dom.deskHtml.href = item.htmlUrl;
    dom.deskHtml.download = `${item.slug}.html`;
    dom.deskOpenHtml.href = item.htmlUrl;
    dom.frameErrorLink.href = item.htmlUrl;
    dom.deskPlaygroundNote.hidden = item.kind !== "starter";
    dom.frameError.hidden = true;
    dom.deskSlot.hidden = false;
    renderShapeDiagram(dom.deskShapeDiagram, item.rowWidths);
    renderMergeTags(dom.deskTags, item.tags);

    dom.prevBtn.disabled = indexInVisible <= 0;
    dom.nextBtn.disabled = indexInVisible >= visibleIds.length - 1;

    if (options.announce) {
      dom.deskLive.textContent = `${item.name}, ${indexInVisible + 1} of ${visibleIds.length}`;
    }

    loadPreview(item);

    for (const row of dom.rowItems) {
      const isCurrent = row.dataset.benchItem === item.id;
      row.setAttribute("aria-selected", String(isCurrent));
      row.tabIndex = isCurrent ? 0 : -1;
      if (isCurrent && options.scrollRow) {
        row.scrollIntoView({ block: "nearest" });
      }
    }
  };

  const selectItem = (
    id: string,
    options: {
      announce?: boolean;
      focusRow?: boolean;
      scrollRow?: boolean;
      updateHash?: boolean;
    } = {}
  ) => {
    const item = catalog.get(id);
    if (!item) {
      return;
    }
    const idx = visibleIds.indexOf(id);
    if (idx === -1) {
      return;
    }
    activeId = id;
    renderActiveSpecimen(item, idx, {
      announce: options.announce,
      scrollRow: options.scrollRow,
    });
    if (options.updateHash !== false) {
      history.replaceState(null, "", `#${item.id}`);
    }
    if (options.focusRow) {
      const rowEl = dom.rowItems.find((row) => row.dataset.benchItem === id);
      rowEl?.focus();
    }
  };

  const syncClearButton = () => {
    dom.clearSearchBtn.hidden = dom.searchInput.value.length === 0;
  };

  const applyFilters = (
    options: { preserveActive?: boolean; scrollRow?: boolean } = {}
  ) => {
    syncClearButton();
    const query = dom.searchInput.value.trim().toLowerCase();
    const totalInKind = allItems.filter((i) => i.kind === activeKind).length;
    const nextVisible: string[] = [];

    for (const row of dom.rowItems) {
      const id = row.dataset.benchItem ?? "";
      const item = catalog.get(id);
      if (!item) {
        continue;
      }
      const matchesKind = item.kind === activeKind;
      const matchesCategory =
        activeCategory === "all" || item.category === activeCategory;
      const matchesQuery =
        query === "" || (row.dataset.search ?? "").includes(query);
      const show = matchesKind && matchesCategory && matchesQuery;
      row.hidden = !show;
      if (show) {
        nextVisible.push(id);
      }
    }

    for (const group of dom.groupEls) {
      const { groupKind } = group.dataset;
      const visibleChildren = [
        ...group.querySelectorAll<HTMLElement>(
          "[data-bench-item]:not([hidden])"
        ),
      ].length;
      group.hidden = groupKind !== activeKind || visibleChildren === 0;
      const badge = group.querySelector<HTMLElement>("[data-group-count]");
      if (badge) {
        badge.textContent = String(visibleChildren);
      }
    }

    visibleIds = nextVisible;
    const kindName = collectionLabels.get(activeKind) ?? "Templates";
    dom.statusEl.textContent = `${visibleIds.length} / ${totalInKind}`;

    const isEmpty = visibleIds.length === 0;
    dom.split.hidden = isEmpty;
    dom.emptySlot.hidden = !isEmpty;

    if (isEmpty) {
      dom.emptyText.textContent =
        query === ""
          ? `No ${kindName} in this category.`
          : `No ${kindName} match "${dom.searchInput.value.trim()}".`;
      return;
    }

    const keepCurrent = options.preserveActive && visibleIds.includes(activeId);
    const targetId = keepCurrent ? activeId : (visibleIds[0] ?? "");
    selectItem(targetId, {
      scrollRow: options.scrollRow,
      updateHash: false,
    });
  };

  const syncTabs = (kind: string) => {
    for (const tab of dom.colTabs) {
      const selected = tab.dataset.benchTab === kind;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && tab.id) {
        dom.panel.setAttribute("aria-labelledby", tab.id);
      }
    }
  };

  const switchCollection = (kind: string) => {
    activeKind = kind;
    activeCategory = "all";
    syncTabs(kind);
    syncCategorySelect(dom.catSelect, kind, allItems);
    applyFilters({ preserveActive: false, scrollRow: true });
  };

  // Iframe load, error, and resize auto-fit.
  dom.deskFrame.addEventListener(
    "load",
    () => {
      clearTimeout(loadingTimer);
      delete dom.deskSlot.dataset.loading;
      const item = catalog.get(activeId);
      const ok = fitProofFrame(dom.deskFrame, item?.kind ?? activeKind);
      if (!ok) {
        showFrameError();
      }
    },
    { signal }
  );
  dom.deskFrame.addEventListener("error", showFrameError, { signal });

  let fitRaf = 0;
  window.addEventListener(
    "resize",
    () => {
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(() => {
        const item = catalog.get(activeId);
        fitProofFrame(dom.deskFrame, item?.kind ?? activeKind);
      });
    },
    { signal }
  );

  // Collection tabs (click + Left/Right keyboard support).
  const handleTabClick = (tab: HTMLButtonElement) => {
    const kind = tab.dataset.benchTab;
    if (kind) {
      switchCollection(kind);
    }
  };
  const handleTabKeydown = (tab: HTMLButtonElement, event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    const idx = dom.colTabs.indexOf(tab);
    const nextIdx =
      event.key === "ArrowRight"
        ? (idx + 1) % dom.colTabs.length
        : (idx - 1 + dom.colTabs.length) % dom.colTabs.length;
    const nextTab = dom.colTabs[nextIdx];
    const kind = nextTab?.dataset.benchTab;
    if (nextTab && kind) {
      switchCollection(kind);
      nextTab.focus();
    }
  };
  for (const tab of dom.colTabs) {
    tab.addEventListener("click", () => handleTabClick(tab), { signal });
    tab.addEventListener("keydown", (event) => handleTabKeydown(tab, event), {
      signal,
    });
  }

  // Category select, search input, and monochrome clear button.
  dom.catSelect.addEventListener(
    "change",
    () => {
      activeCategory = dom.catSelect.value;
      applyFilters({ preserveActive: true });
    },
    { signal }
  );
  dom.searchInput.addEventListener(
    "input",
    () => {
      applyFilters({ preserveActive: true });
    },
    { signal }
  );
  dom.clearSearchBtn.addEventListener(
    "click",
    () => {
      dom.searchInput.value = "";
      applyFilters({ preserveActive: true });
      dom.searchInput.focus();
    },
    { signal }
  );

  // Empty-slot reset (moves focus deliberately to search input per ADR 0011).
  dom.emptyReset.addEventListener(
    "click",
    () => {
      dom.searchInput.value = "";
      activeCategory = "all";
      dom.catSelect.value = "all";
      applyFilters({ preserveActive: false });
      dom.searchInput.focus();
    },
    { signal }
  );

  // Catalog row selection (click + Up/Down/Home/End instant navigation).
  // Starter rows are progressive-enhancement <a> links: plain click previews
  // in-place, while Cmd/Ctrl/Shift/Alt/middle-click opens the template page.
  const handleRowClick = (row: HTMLElement, event: MouseEvent) => {
    if (
      row instanceof HTMLAnchorElement &&
      (event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0)
    ) {
      return;
    }
    if (row instanceof HTMLAnchorElement) {
      event.preventDefault();
    }
    const id = row.dataset.benchItem ?? "";
    selectItem(id);
    if (window.innerWidth < 1024) {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      dom.desk.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "nearest",
      });
    }
  };
  for (const row of dom.rowItems) {
    row.addEventListener("click", (event) => handleRowClick(row, event), {
      signal,
    });
  }
  dom.indexList.addEventListener(
    "keydown",
    (event) => {
      if (visibleIds.length === 0) {
        return;
      }
      if (event.key === " ") {
        const focused =
          event.target instanceof HTMLElement
            ? event.target.closest<HTMLElement>("[data-bench-item]")
            : null;
        if (focused?.dataset.benchItem) {
          event.preventDefault();
          selectItem(focused.dataset.benchItem);
        }
        return;
      }
      const currentIdx = Math.max(0, visibleIds.indexOf(activeId));
      let nextIdx = -1;
      if (event.key === "ArrowDown") {
        nextIdx = Math.min(visibleIds.length - 1, currentIdx + 1);
      } else if (event.key === "ArrowUp") {
        nextIdx = Math.max(0, currentIdx - 1);
      } else if (event.key === "Home") {
        nextIdx = 0;
      } else if (event.key === "End") {
        nextIdx = visibleIds.length - 1;
      }
      if (nextIdx >= 0 && nextIdx !== currentIdx) {
        event.preventDefault();
        const target = visibleIds[nextIdx];
        if (target) {
          selectItem(target, { focusRow: true });
        }
      }
    },
    { signal }
  );

  // Prev / Next stepper buttons (ADR 0011: move focus if pressed button disables).
  dom.prevBtn.addEventListener(
    "click",
    () => {
      const idx = visibleIds.indexOf(activeId);
      if (idx > 0) {
        const target = visibleIds[idx - 1];
        if (target) {
          selectItem(target, { announce: true, scrollRow: true });
          if (dom.prevBtn.disabled && !dom.nextBtn.disabled) {
            dom.nextBtn.focus();
          }
        }
      }
    },
    { signal }
  );
  dom.nextBtn.addEventListener(
    "click",
    () => {
      const idx = visibleIds.indexOf(activeId);
      if (idx !== -1 && idx < visibleIds.length - 1) {
        const target = visibleIds[idx + 1];
        if (target) {
          selectItem(target, { announce: true, scrollRow: true });
          if (dom.nextBtn.disabled && !dom.prevBtn.disabled) {
            dom.prevBtn.focus();
          }
        }
      }
    },
    { signal }
  );

  // Desktop (600px) / Phone (375px) width toggle — snaps cleanly without reflow animation.
  const handleWidthClick = (btn: HTMLButtonElement) => {
    const nextWidth = btn.dataset.deskWidth === "phone" ? "phone" : "desktop";
    if (nextWidth === previewWidth) {
      return;
    }
    previewWidth = nextWidth;
    dom.deskSlot.dataset.width = previewWidth;
    for (const other of dom.widthBtns) {
      other.setAttribute("aria-pressed", String(other === btn));
    }
    requestAnimationFrame(() => {
      const item = catalog.get(activeId);
      fitProofFrame(dom.deskFrame, item?.kind ?? activeKind);
    });
  };
  for (const btn of dom.widthBtns) {
    btn.addEventListener("click", () => handleWidthClick(btn), { signal });
  }

  // Deep link via URL hash (#starter-receipt or #row-cta-banner-dark).
  const initialHash = window.location.hash.replace(/^#/u, "");
  const hashItem = catalog.get(initialHash);
  if (hashItem) {
    activeKind = hashItem.kind;
    activeId = hashItem.id;
  }
  syncTabs(activeKind);
  syncCategorySelect(dom.catSelect, activeKind, allItems);
  applyFilters({ preserveActive: true, scrollRow: Boolean(hashItem) });
};

document.addEventListener("astro:before-swap", () => {
  activeController?.abort();
  activeController = null;
});
document.addEventListener("astro:page-load", initSpecimenBench);
if (document.readyState !== "loading") {
  initSpecimenBench();
}
