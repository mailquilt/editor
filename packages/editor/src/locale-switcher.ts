import { countTranslationProgress, isRtlLanguage } from "@mailquilt/core";
import type { BlocksDocument, TextDirection } from "@mailquilt/core";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import type { AvailableLocale } from "./host-app.js";
import { ICONS } from "./icons.js";
import type { Text } from "./text.js";

export { rewriteCommandsForLocale } from "@mailquilt/core";

/** Normalizes a translation locale code (`""`, whitespace, `null`, or `undefined` → `undefined`). */
export const normalizeLocale = (
  value: string | null | undefined
): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
};

/**
 * Resolves the locale forwarded to the renderer during export:
 * `null` explicitly exports the primary/base document, `undefined` uses the
 * active locale, and any string exports that specific locale.
 */
export const resolveExportLocale = (
  requested: string | null | undefined,
  activeLocale: string | undefined
): string | undefined =>
  requested === null ? undefined : (requested ?? activeLocale);

export interface LocaleOption {
  readonly code: string | undefined;
  readonly label: string;
  readonly direction: TextDirection;
  readonly progress?: { readonly translated: number; readonly total: number };
}

/** Builds the Locale switcher options from Host `availableLocales` + `document.translations`. */
export const buildLocaleOptions = (
  document: BlocksDocument,
  availableLocales: readonly AvailableLocale[] | undefined,
  text: Text
): readonly LocaleOption[] => {
  const existing = Object.keys(document.translations ?? {});
  if (
    (!availableLocales || availableLocales.length === 0) &&
    existing.length === 0
  ) {
    return [];
  }
  const baseLang = document.settings.language?.trim();
  const baseDir: TextDirection =
    document.settings.direction ?? (isRtlLanguage(baseLang) ? "rtl" : "ltr");
  const options: LocaleOption[] = [
    {
      code: undefined,
      direction: baseDir,
      label: baseLang
        ? `${text("locale.default")} (${baseLang.toUpperCase()})`
        : text("locale.default"),
    },
  ];
  const seen = new Set<string>();
  const addLocale = (
    code: string,
    label: string,
    explicitDir?: TextDirection
  ) => {
    if (seen.has(code)) {
      return;
    }
    seen.add(code);
    const stored = document.translations?.[code];
    const dir: TextDirection =
      stored?.direction ?? explicitDir ?? (isRtlLanguage(code) ? "rtl" : "ltr");
    const progress = countTranslationProgress(document, code);
    options.push({
      code,
      direction: dir,
      label,
      progress: { total: progress.total, translated: progress.translated },
    });
  };
  for (const entry of availableLocales ?? []) {
    if (entry.code.trim()) {
      addLocale(entry.code.trim(), entry.label || entry.code, entry.direction);
    }
  }
  for (const code of existing) {
    addLocale(code, code.toUpperCase());
  }
  return options;
};

export const localeSwitcherStyles = css`
  .locale-anchor {
    position: relative;
  }

  .locale-trigger {
    align-items: center;
    background: transparent;
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size) / 1 var(--mq-font-family);
    gap: 5px;
    height: var(--_mq-ctrl-h);
    padding: 0 10px;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    white-space: nowrap;
  }

  .locale-trigger:active {
    transform: scale(var(--_mq-press-scale));
  }

  @media (hover: hover) and (pointer: fine) {
    .locale-trigger:hover {
      background: var(--mq-color-surface-hover);
      border-color: var(--mq-color-border-strong);
    }
  }

  .locale-trigger[aria-expanded="true"] {
    background: var(--mq-color-accent-soft);
    border-color: var(--mq-color-accent-strong);
    color: var(--mq-color-accent-strong);
  }

  .locale-trigger .icon {
    color: currentColor;
    height: 13px;
    opacity: 0.72;
    width: 13px;
  }

  .locale-menu {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    inset-block-start: calc(100% + 6px);
    inset-inline-end: 0;
    min-width: 210px;
    padding: 4px;
    position: absolute;
    transform-origin: top var(--_mq-origin-end, right);
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    z-index: calc(var(--_mq-layer-top-bar) + 2);
  }

  @starting-style {
    .locale-menu {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .locale-option {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: max(0px, calc(var(--mq-radius) - var(--mq-space-1)));
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font: inherit;
    font-size: var(--mq-font-size-small);
    gap: var(--mq-space-2);
    justify-content: space-between;
    padding: 7px 9px;
    text-align: start;
    transition: background-color 120ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .locale-option:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  .locale-option[aria-checked="true"] {
    background: var(--mq-color-accent-soft);
    color: var(--mq-color-accent-strong);
    font-weight: 600;
  }

  @media (forced-colors: active) {
    .locale-trigger[aria-expanded="true"],
    .locale-option[aria-checked="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  .locale-option-meta {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-tag);
    font-variant-numeric: tabular-nums;
  }

  .locale-strip {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    display: flex;
    flex-wrap: wrap;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    justify-content: space-between;
    margin: 0 auto var(--mq-space-3);
    max-width: var(--_mq-email-width, 600px);
    padding: 6px 12px;
    width: 100%;
  }

  .locale-strip strong {
    color: var(--mq-color-text);
    font-weight: 600;
  }

  .locale-strip-back {
    background: transparent;
    border: 0;
    color: var(--mq-color-accent-strong);
    cursor: pointer;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    padding: 2px 4px;
  }

  @media (hover: hover) and (pointer: fine) {
    .locale-strip-back:hover {
      text-decoration: underline;
    }
  }
`;

const moveLocaleFocus = (
  menu: HTMLElement,
  step: -1 | 1 | "first" | "last"
) => {
  const items = [...menu.querySelectorAll<HTMLButtonElement>(".locale-option")];
  if (items.length === 0) {
    return;
  }
  const active =
    menu.getRootNode() instanceof ShadowRoot
      ? (menu.getRootNode() as ShadowRoot).activeElement
      : document.activeElement;
  const current = items.indexOf(active as HTMLButtonElement);
  let next = 0;
  if (step === "first") {
    next = 0;
  } else if (step === "last") {
    next = items.length - 1;
  } else if (current === -1) {
    next = step === 1 ? 0 : items.length - 1;
  } else {
    next = (current + step + items.length) % items.length;
  }
  items[next]?.focus();
};

export const renderLocaleSwitcher = ({
  activeLocale,
  onClose,
  onSelect,
  onToggle,
  open,
  options,
  text,
}: {
  activeLocale: string | undefined;
  onClose: (returnFocus: boolean) => void;
  onSelect: (locale: string | undefined, returnFocus: boolean) => void;
  onToggle: (fromKeyboard: boolean) => void;
  open: boolean;
  options: readonly LocaleOption[];
  text: Text;
}): TemplateResult | undefined => {
  if (options.length === 0) {
    return undefined;
  }
  const current =
    options.find((opt) => opt.code === activeLocale) ?? options[0];
  const shortLabel = activeLocale
    ? activeLocale.toUpperCase()
    : (current?.label ?? text("locale.default"));
  const onMenuKeydown = (event: KeyboardEvent) => {
    const menu = event.currentTarget as HTMLElement;
    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault();
        moveLocaleFocus(menu, 1);
        break;
      }
      case "ArrowUp": {
        event.preventDefault();
        moveLocaleFocus(menu, -1);
        break;
      }
      case "Home": {
        event.preventDefault();
        moveLocaleFocus(menu, "first");
        break;
      }
      case "End": {
        event.preventDefault();
        moveLocaleFocus(menu, "last");
        break;
      }
      case "Escape": {
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
        break;
      }
      case "Tab": {
        onClose(false);
        break;
      }
      default: {
        break;
      }
    }
  };
  return html`
    <div class="locale-anchor" data-testid="locale-switcher">
      <button
        aria-expanded=${open ? "true" : "false"}
        aria-haspopup="menu"
        aria-label=${`${text("locale.switch")}: ${shortLabel}`}
        class="locale-trigger"
        data-action="locale-switcher"
        type="button"
        @click=${({ detail }: MouseEvent) => onToggle(detail === 0)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            onToggle(true);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            onClose(true);
          }
        }}
      >
        <span>${shortLabel}</span>
        ${ICONS.chevronDown}
      </button>
      ${
        open
          ? html`
              <div
                aria-label=${text("locale.switch")}
                class="locale-menu"
                role="menu"
                @keydown=${onMenuKeydown}
              >
                ${options.map(
                  (opt) => html`
                    <button
                      aria-checked=${
                        opt.code === activeLocale ? "true" : "false"
                      }
                      class="locale-option"
                      data-locale=${opt.code ?? "default"}
                      role="menuitemradio"
                      tabindex="-1"
                      type="button"
                      @click=${({ detail }: MouseEvent) =>
                        onSelect(opt.code, detail === 0)}
                    >
                      <span>${opt.label}</span>
                      <span class="locale-option-meta">
                        ${opt.direction.toUpperCase()}${
                          opt.progress
                            ? ` · ${opt.progress.translated}/${opt.progress.total}`
                            : ""
                        }
                      </span>
                    </button>
                  `
                )}
              </div>
            `
          : nothing
      }
    </div>
  `;
};

/** Phone top-menu sheet section for switching email translations. */
export const renderPhoneLocaleSection = ({
  activeLocale,
  onSelect,
  options,
  text,
}: {
  activeLocale: string | undefined;
  onSelect: (locale: string | undefined) => void;
  options: readonly LocaleOption[];
  text: Text;
}): TemplateResult | undefined => {
  if (options.length === 0) {
    return undefined;
  }
  return html`
    <p class="top-menu-heading" id="top-menu-locale">
      ${text("locale.switch")}
    </p>
    <div
      aria-labelledby="top-menu-locale"
      class="phone-locale-list"
      data-testid="phone-locale-switcher"
      role="radiogroup"
    >
      ${options.map(
        (opt) => html`
          <button
            aria-checked=${opt.code === activeLocale ? "true" : "false"}
            class="sheet-item"
            data-locale=${opt.code ?? "default"}
            role="radio"
            type="button"
            @click=${() => onSelect(opt.code)}
          >
            <span>${opt.label}</span>
            <span class="count">
              ${opt.direction.toUpperCase()}${
                opt.progress
                  ? ` · ${opt.progress.translated}/${opt.progress.total}`
                  : ""
              }
            </span>
          </button>
        `
      )}
    </div>
    <hr />
  `;
};

export const renderLocaleContextStrip = ({
  activeLocale,
  onReset,
  options,
  text,
}: {
  activeLocale: string | undefined;
  onReset: () => void;
  options: readonly LocaleOption[];
  text: Text;
}): TemplateResult | typeof nothing => {
  if (!activeLocale) {
    return nothing;
  }
  const current = options.find((opt) => opt.code === activeLocale);
  const label = current?.label ?? activeLocale.toUpperCase();
  const dirLabel = (current?.direction ?? "ltr").toUpperCase();
  return html`
    <div
      class="ui locale-strip"
      data-testid="locale-context-strip"
      role="status"
    >
      <span>
        <strong>${label}</strong> · ${dirLabel} —
        ${text("locale.editing", { label })}
      </span>
      <button
        class="locale-strip-back"
        data-action="locale-back"
        type="button"
        @click=${onReset}
      >
        ${text("locale.backToDefault")}
      </button>
    </div>
  `;
};
