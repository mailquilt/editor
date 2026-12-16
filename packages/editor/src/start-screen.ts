import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { place } from "./editor-places.js";
import { ICONS } from "./icons.js";
import type { OfferedStarter } from "./starter-emails.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";
import { modePanelId, modeTabId } from "./top-bar.js";

/**
 * A card: a button named by its name, with its description, which is hidden
 * from its name, as its description.
 */
const renderCard = (
  index: number,
  name: string,
  description: string | undefined,
  content: TemplateResult,
  onClick: (fromKeyboard: boolean) => void
) => html`
  <li>
    <button
      aria-describedby=${description ? `starter-text-${index}` : nothing}
      class="starter"
      type="button"
      @click=${({ detail }: MouseEvent) => onClick(detail === 0)}
    >
      ${content}
      <span class="starter-name">${name}</span>
      ${
        description
          ? html`<span
              aria-hidden="true"
              class="starter-text"
              id=${`starter-text-${index}`}
              >${description}</span
            >`
          : nothing
      }
    </button>
  </li>
`;

/**
 * The start screen, in Edit's place while the email has no Rows and the person
 * hasn't started it: "Blank", then each of the Host app's Starter emails, as a
 * card with a picture of it. Frames 7-start and p10-start.
 */
export const renderStartScreen = ({
  hasModeTabs = true,
  onBlank,
  onPick,
  picture,
  starters,
  text,
}: {
  /** Whether the Mode tabs are rendered (false when only one Mode is enabled). */
  hasModeTabs?: boolean;
  /** From a button's click, which from a key has a `detail` of 0. */
  onBlank: (fromKeyboard: boolean) => void;
  onPick: (starter: OfferedStarter) => void;
  /** The email drawn at its own width, which the card scales to fit. */
  picture: (starter: OfferedStarter) => TemplateResult;
  starters: readonly OfferedStarter[];
  text: Text;
}) => html`
  <div
    aria-label=${hasModeTabs ? nothing : text("topBar.edit")}
    aria-labelledby=${hasModeTabs ? modeTabId("edit") : nothing}
    class="ui start-screen"
    data-testid="start-screen"
    id=${modePanelId("edit")}
    part="start-screen"
    role=${hasModeTabs ? "tabpanel" : "region"}
  >
    <div class="start-inner">
      <h2 class="start-heading" id="start-heading">${text("start.title")}</h2>
      <p class="start-intro">${text("start.text")}</p>
      <ul aria-labelledby="start-heading" class="starters">
        ${renderCard(
          0,
          text("start.blank"),
          text("start.blankText"),
          html`<span class="starter-picture blank" aria-hidden="true">
            <span class="starter-plus">${ICONS.plus}</span>
          </span>`,
          onBlank
        )}
        ${starters.map((starter, index) =>
          renderCard(
            index + 1,
            starter.name,
            starter.description,
            html`<span
              class="starter-picture"
              data-email-width=${starter.email.settings.width}
              data-place=${place("emailPicture")}
              style=${styleProperties({
                "background-color": starter.email.settings.backgroundColor,
              })}
            >
              ${picture(starter)}
            </span>`,
            () => onPick(starter)
          )
        )}
      </ul>
    </div>
  </div>
`;

export const startScreenStyles = css`
  .start-screen {
    align-items: flex-start;
    background-color: var(--mq-color-workspace);
    display: flex;
    flex: 1 0 auto;
    justify-content: center;
    padding: 40px var(--mq-space-5) 48px;
  }

  .app[data-phone] .start-screen {
    align-items: flex-start;
    padding: var(--mq-space-5) var(--mq-space-4);
  }

  /* Capped and centred, as frame 7-start draws it at 1440. */
  .start-inner {
    width: min(980px, 100%);
  }

  .start-heading {
    color: var(--mq-color-text);
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.02em;
    line-height: 1.25;
    margin: 0 0 var(--mq-space-1);
  }

  .start-intro {
    color: var(--mq-color-text-muted);
    font-size: var(--_mq-font-size-bar-title);
    line-height: 1.45;
    margin: 0 0 28px;
  }

  .starters {
    display: grid;
    gap: var(--mq-space-4);
    /* Four across at most, as frame 7-start, and none narrower than 160px. */
    grid-template-columns: repeat(
      auto-fill,
      minmax(max(160px, (100% - 3 * var(--mq-space-4)) / 4), 1fr)
    );
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .app[data-phone] .starters {
    gap: var(--mq-space-3);
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .starter {
    background-color: var(--mq-color-surface);
    border: 0;
    border-radius: var(--mq-radius-large);
    box-shadow:
      inset 0 0 0 1px var(--mq-color-border),
      var(--mq-shadow-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    font: inherit;
    height: 100%;
    padding: var(--mq-space-2);
    text-align: start;
    transition: transform var(--_mq-dur-press) var(--_mq-ease-out);
    width: 100%;
  }

  @media (hover: hover) and (pointer: fine) {
    .starter:hover {
      box-shadow:
        inset 0 0 0 1px var(--mq-color-border-strong),
        var(--mq-shadow);
    }
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .starter:hover {
      transform: translateY(-2px);
    }
  }

  .starter:active {
    background-color: var(--mq-color-surface-hover);
  }

  .starter:focus-visible {
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
    outline: 2px solid var(--mq-color-accent);
    outline-offset: 2px;
  }

  /* The top of the email, at the card's width, with concentric corners (14 - 8 = 6px). */
  .starter-picture {
    aspect-ratio: 3 / 4;
    border-radius: calc(var(--mq-radius-large) - var(--mq-space-2));
    direction: ltr;
    display: block;
    overflow: hidden;
    position: relative;
  }

  .starter-picture:not(.blank) {
    box-shadow: inset 0 0 0 1px var(--mq-color-border);
  }

  .starter-picture .rows-picture {
    inset: 0 auto auto 0;
    mask-image: linear-gradient(to bottom, #000 84%, transparent);
    position: absolute;
  }

  .starter-picture.blank {
    align-items: center;
    background-color: var(--mq-color-workspace);
    border: 1px dashed var(--mq-color-border-strong);
    display: flex;
    justify-content: center;
  }

  .starter-plus {
    align-items: center;
    background-color: var(--_mq-segment-chosen);
    border-radius: var(--mq-radius);
    box-shadow:
      inset 0 0 0 1px var(--mq-color-border),
      var(--mq-shadow-small);
    display: flex;
    height: 44px;
    justify-content: center;
    width: 44px;
  }

  /* A long word, such as a German name, wraps rather than leaving the card. */
  .starter-name,
  .starter-text {
    overflow-wrap: anywhere;
  }

  .starter-name {
    font-weight: 500;
    padding: var(--mq-space-3) var(--mq-space-1) 0;
  }

  .starter-text {
    color: var(--mq-color-text-muted);
    font-size: var(--mq-font-size-small);
    padding: 2px var(--mq-space-1) var(--mq-space-1);
  }
`;
