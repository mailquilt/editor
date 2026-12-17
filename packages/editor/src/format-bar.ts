import { css, html, nothing } from "lit";

import { place } from "./editor-places.js";
import { renderLinkSaves, renderRefusalAlert } from "./field-controls.js";
import { ICONS } from "./icons.js";
import { keyLabel, withKeys } from "./key-map.js";
import { isAllowedLinkEntry, linkToSave } from "./links.js";
import { fieldTags } from "./merge-tag-picker.js";
import type { OwnPanelsApi, PanelApi } from "./panel-api.js";
import { renderFieldInfoTip } from "./settings-panel.js";
import { renderSheet, renderSheetHead } from "./sheet.js";
import type { StringId } from "./strings.js";
import type { TextBlockView } from "./text-block-view.js";
import type { ListType, ToggleableMark } from "./text-commands.js";

export const formatBarStyles = css`
  /*
   * Below the text being edited, at its end: clear of where the next Block's
   * text starts, and of its drag handle. Moved from here where there's no room
   * (tool-fitting.ts).
   */
  .format-bar {
    flex-wrap: wrap;
    inset-block-start: calc(100% + 6px);
    inset-inline-end: 0;
    max-width: min(360px, calc(100vw - 32px));
    position: absolute;
    width: max-content;
    /* Over the floating toolbar, as the Block's toolbar is. */
    z-index: var(--_mq-layer-block-tools);
  }

  .format-bar:has(.link-form) {
    max-width: min(312px, calc(100vw - 32px));
  }

  /*
   * On a phone, at the bottom of the screen, above the keyboard, while the
   * text is typed in, as frame p06 draws it.
   */
  .app[data-phone] .format-bar {
    border-inline: 0;
    border-block-end: 0;
    border-radius: 0;
    bottom: var(--_mq-keyboard-inset, 0px);
    flex-wrap: nowrap;
    inset-block-start: auto;
    inset-inline: 0;
    justify-content: space-between;
    max-width: none;
    overflow-x: auto;
    padding: var(--mq-space-1) var(--mq-space-2)
      calc(var(--mq-space-1) + env(safe-area-inset-bottom));
    position: fixed;
    /* Over where tool-fitting.ts would move it beside the text. */
    translate: none !important;
    width: auto;
    z-index: var(--_mq-layer-top-bar);
  }

  .app[data-phone][data-keyboard-open] .format-bar {
    padding-block-end: var(--mq-space-1);
  }

  .app[data-phone] .format-bar > .separator {
    background: color-mix(in srgb, var(--mq-color-text-muted) 28%, transparent);
  }

  .app[data-phone] .format-bar > .icon-button {
    color: var(--mq-color-text);
    flex: 1 1 0;
    height: 44px;
    max-width: 44px;
    min-width: 32px;
    width: auto;
  }

  /* On a phone, the link field is a sheet, as frame p17 draws it. */
  dialog.sheet .link-form {
    border: 0;
    margin: 0;
    padding: 0;
  }

  dialog.sheet .link-form input {
    height: 44px;
  }

  /* A refused link has the error's edge, as frame p17 draws it. */
  .link-form input[aria-invalid="true"] {
    border-color: var(--mq-color-danger);
  }

  /* The sheet's title names it, so its label isn't shown again. */
  dialog.sheet .link-form .link-label {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  dialog.sheet .link-form .text-button {
    flex: 1 1 100%;
    height: 44px;
  }

  .link-form {
    align-items: center;
    border-top: 1px solid var(--mq-color-border);
    display: flex;
    flex-basis: 100%;
    flex-wrap: wrap;
    gap: 6px;
    margin-block-start: 2px;
    padding: 10px 8px 6px;
  }

  .link-form .link-field {
    display: flex;
    flex: 1 1 100%;
    flex-direction: column;
    gap: 4px;
  }

  .link-form label {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    font-weight: 500;
  }

  .link-form input {
    background: var(--_mq-surface-well);
    border: 1px solid var(--_mq-ctrl-border);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--_mq-ctrl-shadow);
    color: var(--mq-color-text);
    height: var(--_mq-ctrl-h-input);
    min-width: 0;
    padding: 0 8px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .link-form input:hover:not(:disabled, :focus) {
      border-color: var(--_mq-ctrl-border-hover);
    }
  }

  .link-form input:focus {
    background: var(--_mq-surface-raised);
    border-color: transparent;
    box-shadow: 0 0 0 4px var(--mq-color-accent-soft);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: -1px;
  }

  .link-form input[aria-invalid="true"]:focus {
    border-color: transparent;
    box-shadow: 0 0 0 4px
      color-mix(in srgb, var(--mq-color-danger) 14%, transparent);
    outline: 2px solid var(--mq-color-danger);
    outline-offset: -1px;
  }

  .link-form p {
    color: var(--mq-color-danger);
    flex-basis: 100%;
    font-size: var(--mq-font-size-small);
    margin: 0;
  }

  .link-form .description {
    color: var(--mq-color-text-muted);
  }

  .link-form .link-saves {
    flex-basis: 100%;
  }

  .link-form .field-merge-tag-picker {
    flex-basis: 100%;
  }

  .format-bar .ai-rewrite-btn {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    flex: none;
    font: 500 var(--mq-font-size-small) / 1 var(--mq-font-family);
    gap: 4px;
    height: 28px;
    padding: 0 8px;
    transition:
      background-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
  }

  .format-bar .ai-rewrite-btn .icon {
    display: none;
    height: 14px;
    width: 14px;
  }

  .format-bar .ai-rewrite-btn:active:not(:disabled) {
    transform: scale(var(--_mq-press-scale));
  }

  .format-bar .ai-rewrite-btn[aria-expanded="true"] {
    background: var(--mq-color-surface-hover);
    color: var(--mq-color-text);
  }

  @media (hover: hover) and (pointer: fine) {
    .format-bar .ai-rewrite-btn:hover:not(:disabled) {
      background: var(--mq-color-surface-hover);
      color: var(--mq-color-text);
    }
  }

  .app[data-phone] .format-bar .ai-rewrite-btn {
    height: 44px;
    justify-content: center;
    min-width: 44px;
    padding: 0 8px;
  }

  .app[data-phone] .format-bar .ai-rewrite-btn .icon {
    display: inline-block;
  }

  .app[data-phone] .format-bar .ai-rewrite-btn > .ai-rewrite-label {
    display: none;
  }
`;

const MARK_BUTTONS: {
  label: StringId;
  mark: ToggleableMark;
}[] = [
  { label: "format.bold", mark: "bold" },
  { label: "format.italic", mark: "italic" },
  { label: "format.underline", mark: "underline" },
];

const LIST_BUTTONS: {
  label: StringId;
  list: ListType;
}[] = [
  { label: "format.bulletList", list: "bulletList" },
  { label: "format.numberedList", list: "orderedList" },
];

const LINK_KEYS = keyLabel("formatBar", "openLinkField");

interface LinkFormHost {
  /** The selected Block's text, where the link goes. */
  view: () => TextBlockView | undefined;
  /** Whether focus is in that text, so the format bar already shows. */
  editingText: () => boolean;
  /** Moves focus to the field, once the next update has rendered it. */
  focusField: () => void;
  /** Moves focus back to the text. */
  focusText: () => void;
  isReadOnly?: () => boolean;
  requestUpdate: () => void;
}

/** The link field: open or closed, and what its buttons do. */
export const createLinkForm = ({
  editingText,
  focusField,
  focusText,
  isReadOnly,
  requestUpdate,
  view,
}: LinkFormHost) => {
  let state: OwnPanelsApi["linkField"];

  const close = () => {
    if (state) {
      state = undefined;
      requestUpdate();
    }
  };

  /**
   * From the Block itself too: its text takes focus, and shows the format bar.
   * Focus in the text closes the field, so the text takes it first.
   */
  const open = () => {
    if (isReadOnly?.() || !view()) {
      return;
    }
    if (!editingText()) {
      focusText();
    }
    state = { refusals: 0 };
    requestUpdate();
    focusField();
  };

  const cancel = () => {
    close();
    focusText();
  };

  const remove = () => {
    close();
    if (isReadOnly?.()) {
      return;
    }
    view()?.removeLink();
  };

  const submit = (typed: string) => {
    if (isReadOnly?.()) {
      close();
      return;
    }
    const href = linkToSave(typed);
    if (!isAllowedLinkEntry(href)) {
      state = { refusals: (state?.refusals ?? 0) + 1, typed };
      requestUpdate();
      return;
    }
    close();
    view()?.setLink(href);
  };

  const type = (typed: string) => {
    if (state) {
      state = { ...state, typed };
      requestUpdate();
    }
  };

  return {
    cancel,
    close,
    open,
    remove,
    get state() {
      return state;
    },
    submit,
    type,
  };
};

const LINK_URL_ID = "link-url";

const renderLinkForm = (
  { refusals, typed }: NonNullable<PanelApi["linkField"]>,
  href: string | undefined,
  api: PanelApi
) => {
  const tags = fieldTags(api)(LINK_URL_ID);
  const saves = renderLinkSaves(
    { key: "href" },
    { refusals, text: typed },
    tags,
    "link-saves",
    api.text
  );
  const describedBy = [
    saves.describedBy,
    tags.hint ? "link-description" : "",
    refusals ? "link-error" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const linkForm = html`
    <form
      class="link-form"
      data-place=${place("linkField")}
      novalidate
      @submit=${(event: SubmitEvent) => {
        event.preventDefault();
        const form = event.target as HTMLFormElement;
        api.submitLink(String(new FormData(form).get("href")).trim());
      }}
    >
      <div class="link-field">
        <div class="field-label-row">
          <label class="link-label" for=${LINK_URL_ID}
            >${api.text("format.linkUrl")}</label
          >
          ${renderFieldInfoTip(
            api.text("format.linkUrl"),
            tags.hint,
            false,
            api.text
          )}
        </div>
        <input
          aria-activedescendant=${tags.activeDescendant}
          aria-controls=${tags.controls}
          aria-describedby=${describedBy || nothing}
          aria-invalid=${refusals ? "true" : "false"}
          autocomplete="off"
          ?data-merge-tags=${tags.takesTags}
          id=${LINK_URL_ID}
          name="href"
          placeholder="https://example.com"
          spellcheck="false"
          type="text"
          value=${typed ?? href ?? ""}
          @input=${({ currentTarget }: Event) =>
            api.typeLink((currentTarget as HTMLInputElement).value)}
        />
      </div>
      ${saves.hint} ${tags.list}
      ${
        tags.hint
          ? html`<span class="visually-hidden" id="link-description"
              >${tags.hint}</span
            >`
          : nothing
      }
      <button class="text-button primary" ?hidden=${api.phone} type="submit">
        ${api.text("format.applyLink")}
      </button>
      ${
        href === undefined
          ? nothing
          : html`
              <button
                class="text-button"
                type="button"
                @click=${api.removeLink}
              >
                ${api.text("format.removeLink")}
              </button>
            `
      }
      <button
        class="text-button"
        ?hidden=${api.phone}
        type="button"
        @click=${api.cancelLink}
      >
        ${api.text("format.cancelLink")}
      </button>
      ${renderRefusalAlert("link-error", refusals, api.text("invalid.link"))}
    </form>
  `;
  if (!api.phone) {
    return linkForm;
  }
  // Apply is the sheet's own button, in Done's place, as frame p17 draws it.
  return renderSheet({
    body: linkForm,
    className: "link-sheet",
    head: renderSheetHead(
      {
        done: ({ currentTarget }: MouseEvent) =>
          (currentTarget as Element)
            .closest("dialog")
            ?.querySelector("form")
            ?.requestSubmit(),
        doneLabel: api.text("format.applyLink"),
        title: api.text("format.link"),
        titleId: "link-title",
      },
      api.text
    ),
    labelledBy: "link-title",
    onClose: api.cancelLink,
    // So Escape anywhere in it cancels the link, as in its field.
    sheetPlace: "linkField",
  });
};

/**
 * Next to the text being edited. Alt+F10 reaches it from the text and Escape
 * goes back, so it takes no stop of its own from Tab.
 */
export const renderFormatBar = (api: PanelApi) => {
  const { formats, linkField, text } = api;
  // Its name, not a pressed state, says the text is in a link, as pressing it
  // opens the link field rather than taking the link away.
  const linkLabel = text(
    formats?.linkHref === undefined ? "format.link" : "format.editLink"
  );
  return html`
    <div
      aria-label=${text("format.bar")}
      class="ui bar format-bar"
      data-place=${place("formatBar")}
      role="toolbar"
    >
      ${MARK_BUTTONS.map(
        ({ label, mark }) => html`
          <button
            aria-label=${text(label)}
            aria-pressed=${formats?.[mark] ? "true" : "false"}
            class="icon-button"
            data-tooltip=${text(label)}
            ?disabled=${!formats || (mark === "bold" && !formats.canBold)}
            tabindex="-1"
            type="button"
            @click=${() => api.toggleMark(mark)}
          >
            ${ICONS[mark]}
          </button>
        `
      )}
      <span class="separator"></span>
      ${LIST_BUTTONS.map(
        ({ label, list }) => html`
          <button
            aria-label=${text(label)}
            aria-pressed=${formats?.list === list ? "true" : "false"}
            class="icon-button"
            data-tooltip=${text(label)}
            ?disabled=${!formats?.canList}
            tabindex="-1"
            type="button"
            @click=${() => api.toggleList(list)}
          >
            ${ICONS[list]}
          </button>
        `
      )}
      <span class="separator"></span>
      <button
        aria-expanded=${linkField ? "true" : "false"}
        aria-haspopup=${api.phone ? "dialog" : nothing}
        aria-keyshortcuts=${LINK_KEYS.shortcuts}
        aria-label=${linkLabel}
        class="icon-button"
        ?data-active=${formats?.linkHref !== undefined}
        data-tooltip=${withKeys(linkLabel, LINK_KEYS.keys, text)}
        ?disabled=${!formats}
        tabindex="-1"
        type="button"
        @click=${api.openLinkField}
      >
        ${ICONS.link}
      </button>
      <button
        aria-label=${text("format.lineBreak")}
        class="icon-button"
        data-tooltip=${text("format.lineBreak")}
        ?disabled=${!formats}
        tabindex="-1"
        type="button"
        @click=${api.insertLineBreak}
      >
        ${ICONS.lineBreak}
      </button>
      ${
        api.insertMergeTag
          ? html`
              <button
                aria-label=${text("format.mergeTag")}
                class="icon-button"
                data-tooltip=${text("format.mergeTagKeys")}
                ?disabled=${!formats}
                tabindex="-1"
                type="button"
                @click=${api.insertMergeTag}
              >
                ${ICONS.mergeTag}
              </button>
            `
          : nothing
      }
      ${
        api.ai
          ? html`
              <span class="separator"></span>
              <button
                aria-expanded=${api.ai.rewrite ? "true" : "false"}
                aria-haspopup=${api.phone ? "dialog" : "true"}
                aria-label=${text("ai.rewrite")}
                class="ai-rewrite-btn"
                data-action="ai-rewrite"
                data-testid="format-ai-rewrite"
                data-tooltip=${text("ai.rewrite")}
                ?disabled=${!formats}
                tabindex="-1"
                type="button"
                @click=${() => api.ai?.openRewrite()}
              >
                ${ICONS.sparkles}<span
                  aria-hidden="true"
                  class="ai-rewrite-label"
                  >${text("ai.rewrite")}</span
                >
              </button>
            `
          : nothing
      }
      ${linkField ? renderLinkForm(linkField, formats?.linkHref, api) : nothing}
      ${
        api.ai && api.renderAiRewrite
          ? api.renderAiRewrite(api.ai, text, api.phone)
          : nothing
      }
    </div>
  `;
};
