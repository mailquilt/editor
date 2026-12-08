import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { findPlace, place } from "./editor-places.js";
import { PICKER_ID, pickerOptionId } from "./merge-tags.js";
import type { MergeTagPickerState } from "./merge-tags.js";
import type { PanelApi } from "./panel-api.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";

/** Between the picker and its line, below it or above it. */
export const PICKER_GAP_PX = 4;

export const mergeTagPickerStyles = css`
  /*
   * Below the line where the {{ was typed, starting under it, and moved from
   * here where there's no room (tool-fitting.ts).
   */
  .merge-tag-picker {
    display: flex;
    flex-direction: column;
    max-height: 280px;
    max-width: min(320px, calc(100vw - 32px));
    min-width: 220px;
    overflow: hidden;
    padding: var(--mq-space-1);
    position: absolute;
    /* Over the format bar, which it can cover while it's open. */
    z-index: calc(var(--_mq-layer-block-tools) + 1);
  }

  .merge-tag-picker .merge-tag-options {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }

  /* Under a field, in the flow, so nothing around it can cut it off. */
  .field-merge-tag-picker {
    display: block;
    max-height: 200px;
    overflow-y: auto;
    padding: var(--mq-space-1);
    /* So the highlighted tag's place is measured from the list. */
    position: relative;
  }

  .merge-tag-options {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .merge-tag-options li {
    border-radius: var(--mq-radius-small);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px var(--mq-space-2);
  }

  @media (hover: hover) and (pointer: fine) {
    .merge-tag-options li:hover {
      background: var(--mq-color-surface-hover);
    }
  }

  /* Its edge is at 3:1, as a pressed button's is, so it isn't told by color alone. */
  .merge-tag-options li[aria-selected="true"] {
    background: var(--mq-color-accent-soft);
    box-shadow: inset 0 0 0 1px var(--mq-color-accent-strong);
  }

  .merge-tag-options .merge-tag-name {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    overflow-wrap: anywhere;
  }

  .merge-tag-group {
    color: var(--mq-color-text-muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
    padding: 8px var(--mq-space-2) 4px;
    text-transform: uppercase;
  }

  .merge-tag-group:first-child {
    padding-top: 4px;
  }

  .merge-tag-fallback-row {
    align-items: center;
    border-block-start: 1px solid var(--mq-color-border);
    display: flex;
    gap: 6px;
    margin-block-start: 4px;
    padding: 6px 4px 2px;
  }

  .merge-tag-fallback-row label {
    color: var(--mq-color-text-muted);
    flex: none;
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .merge-tag-fallback-input {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border);
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    flex: 1 1 auto;
    font: inherit;
    font-size: var(--mq-font-size-small);
    height: 26px;
    min-width: 0;
    padding: 0 7px;
  }

  .app[data-phone] .merge-tag-fallback-input {
    font-size: 16px;
    height: 36px;
  }

  @media (forced-colors: active) {
    .merge-tag-options li[aria-selected="true"] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

/** The picker's tags, in text or under a field, grouped when tags provide `group`. */
const renderOptions = (
  { highlighted, options }: Omit<MergeTagPickerState, "from">,
  pick: (index: number) => void,
  text: Text
) => {
  const hasGroups = options.some(({ group }) => Boolean(group));
  let lastGroup: string | undefined;
  return html`
    <ul
      aria-label=${text("mergeTags.picker")}
      class="merge-tag-options"
      id=${PICKER_ID}
      role="listbox"
    >
      ${options.map(({ fallback, group, label, name }, index) => {
        const showGroup = hasGroups && group && group !== lastGroup;
        if (group) {
          lastGroup = group;
        }
        const subline = [
          label ? `{{${name}}}` : "",
          fallback ? `${text("mergeTags.fallback")}: ${fallback}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return html`
          ${
            showGroup
              ? html`<li
                  aria-hidden="true"
                  class="merge-tag-group"
                  role="presentation"
                >
                  ${group}
                </li>`
              : nothing
          }
          <li
            aria-selected=${index === highlighted ? "true" : "false"}
            id=${pickerOptionId(index)}
            role="option"
            @click=${() => pick(index)}
          >
            <span>${label || name}</span>
            ${
              subline
                ? html`<span class="merge-tag-name">${subline}</span>`
                : nothing
            }
          </li>
        `;
      })}
    </ul>
  `;
};

/**
 * The open Merge Tag picker, at the cursor. Focus stays in the text, which
 * names the list and its highlighted tag, so a screen reader reads that tag as
 * the arrow keys move.
 */
export const renderMergeTagPicker = ({
  mergeTagFallback,
  mergeTagPicker: picker,
  onMergeTagFallbackCancel,
  onMergeTagFallbackChange,
  pickMergeTag,
  text,
}: PanelApi) => {
  if (!picker) {
    return nothing;
  }
  const { anchor, highlighted, options } = picker;
  const activeTag = options[highlighted];
  const fallbackValue = mergeTagFallback ?? "";
  return html`
    <div
      class="ui bar merge-tag-picker"
      data-line-height=${anchor.bottom - anchor.top}
      data-place=${place("mergeTagPicker")}
      style=${styleProperties({
        "inset-block-start": `${anchor.bottom + PICKER_GAP_PX}px`,
        "inset-inline-start": `${anchor.left}px`,
      })}
    >
      ${renderOptions(
        picker,
        (index) => pickMergeTag(index, fallbackValue || undefined),
        text
      )}
      <div class="merge-tag-fallback-row">
        <label for="merge-tag-fallback-input"
          >${text("mergeTags.fallback")}</label
        >
        <input
          class="merge-tag-fallback-input"
          data-testid="merge-tag-fallback-input"
          id="merge-tag-fallback-input"
          placeholder=${activeTag?.fallback || text("mergeTags.fallbackPlaceholder")}
          type="text"
          .value=${fallbackValue}
          @input=${({ currentTarget }: InputEvent) =>
            onMergeTagFallbackChange?.(
              (currentTarget as HTMLInputElement).value
            )}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              pickMergeTag(highlighted, fallbackValue || undefined);
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              onMergeTagFallbackCancel?.();
            }
          }}
        />
      </div>
    </div>
  `;
};

/** What a field that holds text or a URL has from the Host app's Merge Tags. */
export interface FieldTags {
  /** Its attributes that name the open list and its highlighted tag. */
  activeDescendant: string | typeof nothing;
  controls: string | typeof nothing;
  /** Whether typing `{{` in it opens the list, as it has tags to offer. */
  takesTags: boolean;
  /** What its description adds: that `{{` adds a Merge Tag. It can be empty. */
  hint: string;
  /** The open list, under it. */
  list: TemplateResult | typeof nothing;
}

/** A field's, while the Host app gives no `mergeTags`, or one that takes none. */
export const NO_FIELD_TAGS: FieldTags = {
  activeDescendant: nothing,
  controls: nothing,
  hint: "",
  list: nothing,
  takesTags: false,
};

/**
 * The Merge Tags of a field that holds text or a URL, by its `id`. Focus stays
 * in the field, so a press on the list keeps it there, and the field names the
 * list and its highlighted tag.
 */
export const fieldTags =
  ({ fieldMergeTags, text }: PanelApi) =>
  (fieldId: string): FieldTags => {
    if (!fieldMergeTags) {
      return NO_FIELD_TAGS;
    }
    const { pick, shown } = fieldMergeTags;
    const hint = text("mergeTags.hint");
    if (shown?.fieldId !== fieldId) {
      return { ...NO_FIELD_TAGS, hint, takesTags: true };
    }
    return {
      activeDescendant: pickerOptionId(shown.highlighted),
      controls: PICKER_ID,
      hint,
      list: html`
        <div
          class="ui bar field-merge-tag-picker"
          data-place=${place("fieldMergeTagPicker")}
          @mousedown=${(event: MouseEvent) => event.preventDefault()}
        >
          ${renderOptions(shown, pick, text)}
        </div>
      `,
      takesTags: true,
    };
  };

/**
 * Scrolls the open picker to its highlighted tag, after an update. Only the
 * list scrolls, not the page around it, except that a list under a field is
 * scrolled into view, as it can open below what More shows.
 */
export const showHighlightedTag = (root: ParentNode) => {
  const underField = findPlace(root, "fieldMergeTagPicker");
  underField?.scrollIntoView({ block: "nearest" });
  const picker = findPlace(root, "mergeTagPicker");
  const list =
    picker?.querySelector<HTMLElement>(".merge-tag-options") ?? underField;
  const tag = list?.querySelector<HTMLElement>('[aria-selected="true"]');
  if (!(list && tag)) {
    return;
  }
  const { offsetHeight, offsetTop } = tag;
  if (offsetTop < list.scrollTop) {
    list.scrollTop = offsetTop;
  } else if (offsetTop + offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = offsetTop + offsetHeight - list.clientHeight;
  }
};
