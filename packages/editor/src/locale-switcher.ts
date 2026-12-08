import { countTranslationProgress, isRtlLanguage } from "@mailquilt/core";
import type {
  BlocksDocument,
  BlockTranslationOverride,
  Command,
  TextDirection,
  TranslationVariant,
} from "@mailquilt/core";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import type { AvailableLocale } from "./host-app.js";
import { ICONS } from "./icons.js";
import type { Text } from "./text.js";

const TRANSLATABLE_BLOCK_KEYS = new Set([
  "alt",
  "content",
  "label",
  "links",
  "rows",
]);

const rewriteSettingsForLocale = (
  existing: TranslationVariant,
  locale: string,
  settings: Record<string, unknown>
): Command | undefined => {
  const { direction, plainText, preheader, ...rest } = settings;
  const hasTranslatable =
    direction !== undefined ||
    plainText !== undefined ||
    preheader !== undefined;
  if (!hasTranslatable || Object.keys(rest).length > 0) {
    return undefined;
  }
  const next: TranslationVariant = { ...existing };
  if (typeof direction === "string") {
    next.direction = direction as TextDirection;
  }
  if (typeof plainText === "string") {
    next.plainText = plainText;
  }
  if (typeof preheader === "string") {
    next.preheader = preheader;
  }
  return { locale, type: "setTranslation", variant: next };
};

const rewriteBlockForLocale = (
  existing: TranslationVariant,
  locale: string,
  blockId: string,
  props: Record<string, unknown>
): Command | undefined => {
  const entries = Object.entries(props);
  if (
    entries.length === 0 ||
    !entries.every(([key]) => TRANSLATABLE_BLOCK_KEYS.has(key))
  ) {
    return undefined;
  }
  const currentEntries = Object.entries(existing.blocks?.[blockId] ?? {});
  const nextMap = new Map<string, unknown>(currentEntries);
  for (const [key, value] of entries) {
    if (value === null) {
      nextMap.delete(key);
    } else {
      nextMap.set(key, value);
    }
  }
  const nextBlock = Object.fromEntries(nextMap) as BlockTranslationOverride;
  return {
    locale,
    type: "setTranslation",
    variant: {
      ...existing,
      blocks: {
        ...existing.blocks,
        [blockId]: nextBlock,
      },
    },
  };
};

/**
 * Rewrites a copy/direction edit Command into a `setTranslation` Command when
 * the editor is currently editing a non-default translation `locale`. Returns
 * `undefined` when the command should run against the base document instead.
 */
export const rewriteCommandForLocale = (
  document: BlocksDocument,
  locale: string | undefined,
  command: Command
): Command | undefined => {
  if (!locale) {
    return undefined;
  }
  const existing: TranslationVariant = document.translations?.[locale] ?? {
    blocks: {},
    direction: isRtlLanguage(locale) ? "rtl" : "ltr",
  };
  if (command.type === "updateEmailSettings") {
    return rewriteSettingsForLocale(existing, locale, command.settings);
  }
  if (command.type === "updateBlockProps") {
    return rewriteBlockForLocale(
      existing,
      locale,
      command.blockId,
      command.props
    );
  }
  return undefined;
};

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
    background: var(--mq-color-surface);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    gap: 5px;
    height: 30px;
    padding: 0 9px;
    white-space: nowrap;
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
    background: var(--_mq-surface-card);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    inset-block-start: calc(100% + 6px);
    inset-inline-end: 0;
    min-width: 210px;
    padding: 4px;
    position: absolute;
    z-index: calc(var(--_mq-layer-top-bar) + 2);
  }

  .locale-option {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font: inherit;
    font-size: var(--mq-font-size-small);
    gap: 8px;
    justify-content: space-between;
    padding: 7px 9px;
    text-align: start;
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

  .locale-option-meta {
    color: var(--mq-color-text-muted);
    font-size: 11px;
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
