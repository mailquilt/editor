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

  /* A layout is told apart by its Columns' edges and subtle fill, so edges stay at 3:1 across every surface. */
  .thumbnail > span {
    background: color-mix(in srgb, currentColor 14%, transparent);
    border: 1px solid var(--mq-color-border-strong);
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
