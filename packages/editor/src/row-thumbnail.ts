import type { RowLayout } from "@mailquilt/core";
import { css, html } from "lit";

import { styleProperties } from "./style-properties.js";

/** A layout as its Column widths, in the bar, the Add panel, the Canvas and the Rows list. */
export const rowThumbnailStyles = css`
  .thumbnail {
    display: flex;
    gap: 3px;
    height: 22px;
    width: 100%;
  }

  .thumbnail > span {
    background: var(--mq-color-surface-muted);
    border: 1px solid
      color-mix(
        in srgb,
        var(--mq-color-border-strong) 55%,
        var(--mq-color-surface)
      );
    border-radius: 3px;
    flex-basis: 0;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
  }
`;

/** A layout as its Column widths. */
export const renderThumbnail = (layout: RowLayout) => html`
  <span aria-hidden="true" class="thumbnail">
    ${layout
      .split("/")
      .map(
        (width) =>
          html`<span style=${styleProperties({ "flex-grow": width })}></span>`
      )}
  </span>
`;
