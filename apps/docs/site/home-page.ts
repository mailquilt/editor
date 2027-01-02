// What the landing page does in the browser: starts the real editor, and keeps
// the page around it in step with the email being edited.

import type { MailquiltEditor } from "@mailquilt/editor";

import { wireCopyButton } from "./copy-button";
import { EDITOR_PHONE_WIDTH } from "./editor-facts";
import { homeEmail } from "./home-email";
import { emailShape, htmlSize } from "./measure";
import { paintHtml, paintJson } from "./paint";
import { syncSiteTheme } from "./site-theme";

const find = <Element extends HTMLElement>(selector: string) =>
  document.querySelector<Element>(selector);

const findAll = <Element extends HTMLElement>(selector: string) => [
  ...document.querySelectorAll<Element>(selector),
];

const wireCopy = () => {
  for (const button of findAll<HTMLButtonElement>("[data-copy]")) {
    wireCopyButton(button, () => button.dataset.copy ?? "");
  }
};

/** The four package tiles, as tabs laid out like the logo's 2x2 grid. */
const wirePackages = () => {
  const container = find("[data-home-packages]")?.closest(".home-packages");
  const tabs = findAll<HTMLButtonElement>("[data-home-packages] [role=tab]");
  const select = (tab: HTMLButtonElement) => {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute("aria-selected", String(selected));
      other.tabIndex = selected ? 0 : -1;
      const panel = find(`#${other.getAttribute("aria-controls")}`);
      if (panel) {
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", other.id);
        panel.tabIndex = 0;
        panel.hidden = !selected;
      }
    }
  };
  // The tabs are in reading order, two to a row: Left and Right step in
  // reading order, and Up and Down step by row. Past an edge, nothing moves.
  const steps: Record<string, number> = {
    ArrowDown: 2,
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -2,
  };
  // Until now every panel could be read. From here, only the chosen one.
  const chosen = tabs.find(
    (tab) => tab.getAttribute("aria-selected") === "true"
  );
  if (chosen) {
    select(chosen);
  }
  if (container instanceof HTMLElement) {
    container.dataset.wired = "true";
  }
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const step = steps[event.key];
      const next =
        {
          End: tabs.at(-1),
          Home: tabs[0],
        }[event.key] ?? (step === undefined ? undefined : tabs[index + step]);
      if (next && next !== tab) {
        event.preventDefault();
        select(next);
        next.focus();
      }
    });
  }
};

/** One Row whose Columns take the layout chosen beside it. */
const wireLayouts = () => {
  const buttons = findAll<HTMLButtonElement>(
    "[data-home-layouts] [data-layout]"
  );
  const columns = findAll("[data-home-layouts] .home-column");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const widths = (button.dataset.layout ?? "").split("/");
      for (const [index, column] of columns.entries()) {
        const width = widths[index];
        column.style.flex = width ?? "0";
        const label = column.firstElementChild;
        if (label && width !== undefined) {
          label.textContent = width;
        }
      }
      for (const other of buttons) {
        other.setAttribute("aria-pressed", String(other === button));
      }
    });
  }
};

/** Starts the HTML where the email's own content is, past the preamble and styles. */
const showFirstMergeTag = (output: HTMLElement) => {
  const tag = output.querySelector<HTMLElement>(".t");
  if (tag) {
    output.scrollTop = Math.max(0, tag.offsetTop - output.offsetTop - 120);
  }
};

const wireThemes = (editor: MailquiltEditor) => {
  const token = find("[data-home-token]");
  const buttons = findAll<HTMLButtonElement>("[data-home-themes] button");
  const apply = (button: HTMLButtonElement) => {
    const { accent = "" } = button.dataset;
    editor.style.setProperty("--mq-accent", accent);
    for (const other of buttons) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    if (token) {
      const resolved =
        getComputedStyle(editor).getPropertyValue("--mq-color-accent").trim() ||
        accent;
      token.textContent = `--mq-accent: ${resolved}`;
    }
  };
  for (const button of buttons) {
    button.addEventListener("click", () => apply(button));
  }
  const [first] = buttons;
  if (first) {
    apply(first);
  }
};

let activeStage: HTMLElement | undefined;

const startEditor = async (stage: HTMLElement) => {
  await import("@mailquilt/editor");
  if (!stage.isConnected || stage !== activeStage) {
    return;
  }
  const editor = document.createElement("mailquilt-editor") as MailquiltEditor;
  const json = find("[data-home-json]");
  const jsonMeta = find("[data-home-json-meta]");
  const html = find("[data-home-html]");
  const htmlMeta = find("[data-home-html-meta]");
  const htmlNote = find("[data-home-html-note]");
  const exportAgain = find<HTMLButtonElement>("[data-home-export]");

  // Typing changes the email on each key, so the JSON is painted once a frame.
  let painting = 0;
  let revision = 0;
  let exporting = false;
  editor.addEventListener("mq-change", ({ detail }) => {
    revision += 1;
    if (json && jsonMeta) {
      cancelAnimationFrame(painting);
      painting = requestAnimationFrame(() => {
        json.innerHTML = paintJson(detail.document);
        if (detail.document.kind !== "html") {
          jsonMeta.textContent = emailShape(detail.document);
        }
      });
    }
    // Said once, as the note is announced each time its words change.
    const changed = "You've changed the email since this export.";
    if (htmlNote && exportAgain && htmlNote.textContent !== changed) {
      htmlNote.textContent = changed;
      exportAgain.hidden = false;
    }
  });
  exportAgain?.addEventListener("click", async () => {
    if (!(html && htmlMeta && htmlNote) || exporting) {
      return;
    }
    exporting = true;
    exportAgain.setAttribute("aria-busy", "true");
    const exportedRevision = revision;
    // Emptied while it works, so the same result said again is still heard.
    htmlNote.textContent = "";
    try {
      const exported = await editor.exportHtml();
      html.innerHTML = paintHtml(exported);
      htmlMeta.textContent = htmlSize(exported);
      showFirstMergeTag(html);
      // The button stays, so focus isn't lost from under the person who pressed it.
      htmlNote.textContent =
        revision === exportedRevision
          ? "This is the email as it is now."
          : "You've changed the email since this export.";
    } catch {
      htmlNote.textContent = "The export didn't work. Try it again.";
    } finally {
      exporting = false;
      exportAgain.removeAttribute("aria-busy");
    }
  });
  editor.value = homeEmail;
  const stopThemeSync = syncSiteTheme(editor);
  document.addEventListener("astro:before-swap", stopThemeSync, { once: true });
  stage.replaceChildren(editor);
  wireThemes(editor);
  // From here the page can say the editor is real, and offer to recolor it.
  stage.dataset.live = "true";
};

const isWideEnough = (stage: HTMLElement) =>
  getComputedStyle(stage).getPropertyValue("--home-wide").trim() === "1" &&
  stage.clientWidth >= EDITOR_PHONE_WIDTH;

const start = () => {
  const stage = find("[data-home-editor]");
  if (!stage) {
    activeStage = undefined;
    return;
  }
  if (stage.dataset.started) {
    return;
  }
  activeStage = stage;
  stage.dataset.started = "true";
  wireCopy();
  wirePackages();
  wireLayouts();
  const html = find("[data-home-html]");
  if (html) {
    showFirstMergeTag(html);
  }

  let starting = false;
  let nearViewport = typeof IntersectionObserver === "undefined";
  let cleanupWatch: (() => void) | undefined;

  const tryStartEditor = () => {
    if (
      starting ||
      !nearViewport ||
      !stage.isConnected ||
      !isWideEnough(stage)
    ) {
      return;
    }
    starting = true;
    cleanupWatch?.();
    cleanupWatch = undefined;
    // oxlint-disable-next-line promise/prefer-await-to-then -- Nothing here waits on the editor.
    startEditor(stage).catch(() => {
      // The picture of the editor stays where it is.
    });
  };

  // Defer downloading @mailquilt/editor until the stage is near the viewport
  // and wide enough for the desktop editor. A scrollbar can take the stage
  // under that width at the breakpoint, and a visitor may load the page narrow
  // and later widen or rotate it.
  const media = window.matchMedia("(min-width: 44rem)");
  const resizeObserver = new ResizeObserver(tryStartEditor);
  const intersectionObserver =
    typeof IntersectionObserver === "undefined"
      ? undefined
      : new IntersectionObserver(
          (entries) => {
            const latest = entries.at(-1);
            if (!latest) {
              return;
            }
            nearViewport = latest.isIntersecting;
            if (nearViewport) {
              tryStartEditor();
            }
          },
          { rootMargin: "300px" }
        );

  const disconnectWatch = () => {
    intersectionObserver?.disconnect();
    resizeObserver.disconnect();
    media.removeEventListener("change", tryStartEditor);
    document.removeEventListener("astro:before-swap", disconnectWatch);
  };
  cleanupWatch = disconnectWatch;

  if (intersectionObserver) {
    intersectionObserver.observe(stage);
  } else {
    tryStartEditor();
  }
  if (!starting) {
    resizeObserver.observe(stage);
    media.addEventListener("change", tryStartEditor);
    document.addEventListener("astro:before-swap", disconnectWatch, {
      once: true,
    });
  }
};

// Blume moves between pages without reloading, so this runs on each arrival.
document.addEventListener("astro:before-swap", () => {
  activeStage = undefined;
});
document.addEventListener("astro:page-load", start);
