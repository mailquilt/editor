// What the landing page does in the browser: starts the real editor, and keeps
// the page around it in step with the email being edited.

import type { MailQuilt } from "@mailquilt/editor";

import { accentTokens, EDITOR_PHONE_WIDTH } from "./editor-facts";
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
    // Said in a status region too, as a screen reader doesn't read a button's
    // new words when it's the one that changed them.
    const status = button.nextElementSibling;
    const say = (words: string) => {
      button.textContent = words;
      if (status) {
        status.textContent = words;
      }
    };
    let timer: number | undefined;
    let press = 0;
    button.addEventListener("click", async () => {
      press += 1;
      const current = press;
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(button.dataset.copy ?? "");
        if (current !== press) {
          return;
        }
        say("Copied");
      } catch {
        if (current !== press) {
          return;
        }
        // The browser refused, as it does on a page that isn't secure.
        say("Couldn't copy");
      }
      timer = window.setTimeout(() => {
        if (current !== press) {
          return;
        }
        button.textContent = "Copy";
        if (status) {
          status.textContent = "";
        }
      }, 2000);
    });
  }
};

/** The four packages, as tabs laid out like the logo's grid. */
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

/** Starts the HTML where the email's own content is, past MJML's preamble. */
const showFirstMergeTag = (output: HTMLElement) => {
  const tag = output.querySelector<HTMLElement>(".t");
  if (tag) {
    output.scrollTop = Math.max(0, tag.offsetTop - output.offsetTop - 120);
  }
};

const wireThemes = (editor: MailQuilt) => {
  const token = find("[data-home-token]");
  const buttons = findAll<HTMLButtonElement>("[data-home-themes] button");
  const apply = (button: HTMLButtonElement) => {
    const { accent = "", strong = "" } = button.dataset;
    for (const [name, value] of Object.entries(accentTokens(accent, strong))) {
      editor.style.setProperty(name, value);
    }
    for (const other of buttons) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    if (token) {
      const resolved =
        getComputedStyle(editor).getPropertyValue("--mq-color-accent").trim() ||
        accent;
      token.textContent = `--mq-color-accent: ${resolved}`;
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
  const editor = document.createElement("mail-quilt") as MailQuilt;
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
        jsonMeta.textContent = emailShape(detail.document);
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
  let cleanupWatch: (() => void) | undefined;

  const tryStartEditor = () => {
    if (starting || !stage.isConnected || !isWideEnough(stage)) {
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

  // The home page's editor is the desktop one, beside its code. A scrollbar
  // can take the stage under that width at the breakpoint, and a visitor may
  // load the page narrow and later widen or rotate it.
  tryStartEditor();
  if (!starting) {
    const media = window.matchMedia("(min-width: 44rem)");
    const observer = new ResizeObserver(tryStartEditor);
    observer.observe(stage);
    media.addEventListener("change", tryStartEditor);
    cleanupWatch = () => {
      observer.disconnect();
      media.removeEventListener("change", tryStartEditor);
    };
    document.addEventListener("astro:before-swap", cleanupWatch, {
      once: true,
    });
  }
};

// Blume moves between pages without reloading, so this runs on each arrival.
document.addEventListener("astro:before-swap", () => {
  activeStage = undefined;
});
document.addEventListener("astro:page-load", start);
