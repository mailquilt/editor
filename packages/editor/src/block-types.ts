import { BUILTIN_CUSTOM_BLOCKS, sanitizeEmailHtml } from "@mailquilt/core";
import type { Block, BlockType, EmailStyle } from "@mailquilt/core";
import {
  blockStyles,
  BUTTON_CORNERS,
  EMAIL_LOOK,
  linkColor,
  menuLinks,
  MERGE_TAG,
  NEW_EMAIL_WIDTH,
  playMarkColor,
  resolveCustomBlockMap,
  SOCIAL_NETWORKS,
  socialIcons,
  TABLE_LOOK,
  videoLabel,
  videoLook,
} from "@mailquilt/core/internal";
import type { BlockProps } from "@mailquilt/core/internal";
import { socialIconUrl } from "@mailquilt/renderer/internal";
import { css, html, nothing, svg, unsafeCSS } from "lit";
import type { TemplateResult } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";

import { place } from "./editor-places.js";
import { icon, ICONS } from "./icons.js";
import { styleProperties } from "./style-properties.js";
import { createTextSchema } from "./text-schema.js";
import type { TextSchema } from "./text-schema.js";
import type { Text } from "./text.js";

// The editor's part of each type of Block, in one table, so a type core adds
// and this doesn't handle is a type error. Core's part is in its `blocks.ts`.

export const blockTypeStyles = css`
  /* The Block's padding, its own or the built-in, as in the email output. */
  .padded-block {
    padding: var(--_mq-block-padding, ${unsafeCSS(EMAIL_LOOK.blockPadding)});
  }

  /* Like MJML: it fills the Column, and a width it's given stops at the Column. */
  .image-block img,
  .image-placeholder,
  .social-placeholder {
    display: block;
    margin-inline: auto;
    max-width: 100%;
    width: 100%;
  }

  .image-block img {
    height: auto;
    -webkit-user-select: none;
    user-select: none;
  }

  /* Only on the canvas: a stand-in until there's something the email shows. */
  .image-placeholder,
  .social-placeholder {
    align-items: center;
    background: repeating-linear-gradient(
      -45deg,
      #f4f5f7,
      #f4f5f7 8px,
      #eef0f3 8px,
      #eef0f3 16px
    );
    border-radius: 4px;
    color: #52525b;
    display: flex;
    flex-direction: column;
    font:
      500 13px/1.4 system-ui,
      sans-serif;
    gap: 8px;
    justify-content: center;
    min-height: 120px;
    overflow-wrap: anywhere;
    padding: 12px;
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }

  /* A row of icons is far shorter than a picture. */
  .social-placeholder {
    flex-direction: row;
    min-height: 56px;
  }

  .image-placeholder .icon,
  .social-placeholder .icon {
    color: #71717a;
    height: 28px;
    width: 28px;
  }

  .image-placeholder-cta {
    align-items: center;
    display: inline-flex;
    gap: 6px;
    margin-block-start: 4px;
  }

  .image-placeholder .image-placeholder-cta .icon {
    color: currentColor;
    height: 14px;
    width: 14px;
  }

  /* As MJML lines them up: in a row that wraps, with the gap between icons and between lines. */
  .social-icons {
    font-size: 0;
    line-height: 0;
  }

  .social-icons img {
    display: inline-block;
    vertical-align: middle;
    -webkit-user-select: none;
    user-select: none;
  }

  /* Left out of the email until it has a URL. */
  .social-icons img.unlinked {
    opacity: 0.35;
  }

  /* As the export writes them: a row that wraps, half the gap beside each. */
  .menu-links span {
    display: inline-block;
    overflow-wrap: anywhere;
    -webkit-user-select: none;
    user-select: none;
  }

  /* Left out of the email until it has a label and a URL. */
  .menu-links .unlinked {
    opacity: 0.35;
  }

  /*
   * Only on the canvas: the slot a new Menu's links go in, on a light fill of
   * its own, as the other stand-ins have, so it reads on a dark Row too.
   */
  .menu-placeholder {
    align-items: center;
    background: #f4f5f7;
    border: 1px dashed #a1a1aa;
    border-radius: 4px;
    color: #52525b;
    display: inline-flex;
    font:
      500 13px/1.4 system-ui,
      sans-serif;
    gap: 8px;
    max-width: 100%;
    padding: 6px 12px;
    -webkit-user-select: none;
    user-select: none;
  }

  .menu-placeholder .icon {
    color: #71717a;
    flex: none;
    height: 16px;
    width: 16px;
  }

  /* A Video's picture, as an Image's, with room for the pill over it. */
  .video-picture {
    position: relative;
  }

  /* While a play button is drawn on a copy, the picture waits behind the pill. */
  .video-picture.adding img {
    opacity: 0.5;
  }

  .video-adding {
    align-items: center;
    background: rgb(24 24 27 / 88%);
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    font:
      500 13px/1.4 system-ui,
      sans-serif;
    gap: 8px;
    left: 50%;
    padding: 6px 14px;
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    white-space: nowrap;
  }

  .video-adding .spinner {
    border: 2px solid rgb(255 255 255 / 35%);
    border-radius: 50%;
    border-top-color: #ffffff;
    height: 12px;
    width: 12px;
  }

  @media (prefers-reduced-motion: no-preference) {
    .video-adding .spinner {
      animation: video-spin 650ms linear infinite;
    }
  }

  @keyframes video-spin {
    to {
      transform: rotate(1turn);
    }
  }

  /* As the export writes it: centred under the picture, 12px below it. */
  .video-line {
    overflow-wrap: anywhere;
    padding-top: 12px;
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }

  .video-line .play {
    border-radius: 12px;
    display: inline-block;
    font-size: 10px;
    height: 24px;
    line-height: 24px;
    text-align: center;
    vertical-align: middle;
    width: 24px;
  }

  .video-line .words {
    text-decoration: underline;
    vertical-align: middle;
  }

  /*
   * Only on the canvas: the slot a new Video goes in, 16:9 as most videos
   * are, on a light fill of its own, as the other stand-ins have.
   */
  .video-placeholder {
    align-items: center;
    aspect-ratio: 16 / 9;
    background: #f4f5f7;
    border: 1px dashed #a1a1aa;
    border-radius: 4px;
    color: #52525b;
    display: flex;
    flex-direction: column;
    font:
      400 13px/1.5 system-ui,
      sans-serif;
    gap: 6px;
    justify-content: center;
    padding: 16px 24px;
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }

  .video-placeholder b {
    color: #27272a;
    font-size: 15px;
    font-weight: 600;
  }

  .video-placeholder span {
    max-width: 40ch;
  }

  .video-placeholder .icon {
    color: #71717a;
    height: 28px;
    width: 28px;
  }

  /* The color and width come from the Block, for the top border alone. */
  .divider {
    border-style: solid none none;
  }

  /* Nothing shows in the email, but a person has to be able to find it. */
  .spacer {
    background: repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 6px,
      rgb(113 113 122 / 8%) 6px,
      rgb(113 113 122 / 8%) 12px
    );
    outline: 1px dashed #a1a1aa;
    outline-offset: -1px;
  }

  /* A thin one can still be clicked, without changing the space it takes up. */
  .spacer::before {
    content: "";
    /* Only as far as makes it 12px tall, so that a taller one takes nothing. */
    inset-block: min(0px, calc((100% - 12px) / 2));
    inset-inline: 0;
    position: absolute;
  }

  /* What MJML gives a button, so that the canvas looks like the email output. */
  .button {
    border-radius: ${unsafeCSS(BUTTON_CORNERS)}px;
    display: inline-block;
    overflow-wrap: anywhere;
    padding: 10px 25px;
    /* MJML's table centers the lines of a label, wherever the Button sits. */
    text-align: center;
    -webkit-user-select: none;
    user-select: none;
  }
`;

/** What a Block without text needs to draw, apart from its props and styles. */
interface DrawContext {
  /** The email's language, which a Block's own words take. */
  lang: string;
  /** The editor's own words, for what stands in for content. */
  text: Text;
  failedImages: ReadonlySet<string>;
  onImageError: (src: string) => void;
  /** The Host app's folder of Social icons, as the export takes it. */
  socialIconsUrl: string | undefined;
  /** The email's Email style, which a Block's own props win over. */
  style: EmailStyle;
  /** Whether an image is being uploaded for the Block. */
  uploading: boolean;
  /** Whether a play button is being drawn on a Video's thumbnail and uploaded. */
  addingPlay: boolean;
  /** Optional clickable CTA for an empty Image placeholder when `media` or `pickImage` is set. */
  openMedia?:
    | {
        hasDialog: boolean;
        label: string;
        onOpen: (opener: HTMLElement, fromKeyboard: boolean) => void;
        tabbable: boolean;
      }
    | undefined;
}

/** The editor's part of one type of Block. */
type BlockTypeView<Type extends BlockType> = {
  /** In the Add panel and the picker. */
  icon: TemplateResult;
} & (
  | {
      /** It's edited as text on the canvas, in a TextBlockView. */
      text: { canBold: boolean; schema: TextSchema };
    }
  | {
      /** What it draws on the canvas. Its stand-ins take the editor's `lang`. */
      draw: (
        props: BlockProps[Type],
        styles: Record<string, string>,
        context: DrawContext
      ) => TemplateResult;
    }
);

/**
 * A Button's face, and no link, because a click on the canvas selects it. Its
 * background belongs to this and not the whole Block, unlike a Block's other styles.
 */
const drawButton = (
  { label }: BlockProps["button"],
  { "text-align": align, ...face }: Record<string, string>,
  { lang }: DrawContext
) => html`
  <div
    class="padded-block"
    lang=${lang}
    style=${styleProperties({ "text-align": align })}
  >
    <span
      class="button"
      data-testid="button-face"
      style=${styleProperties(face)}
      >${label}</span
    >
  </div>
`;

const IMAGE_ICON = icon(
  svg`<rect height="16" rx="2" width="18" x="3" y="4" /><circle cx="9" cy="10" r="2" /><path d="m21 17-5-5-9 8" />`
);

/** What an Image without a picture to show says in its place. */
const imageStandIn = (
  src: string | undefined,
  { failedImages, text, uploading }: DrawContext
) => {
  if (uploading) {
    return text("image.uploading");
  }
  if (src === undefined) {
    return text("image.noUrl");
  }
  if (failedImages.has(src)) {
    return text("image.failed", { url: src });
  }
  return MERGE_TAG.test(src) ? src : undefined;
};

/**
 * The picture, and no link, because a click on the canvas selects it. A URL with a
 * Merge Tag has nothing to load until the email is sent, and a URL that failed
 * would otherwise collapse to nothing without alt text. While a new one uploads,
 * the old one would look like the upload's. Nor does a browser get to drag the
 * picture itself, which would take over from dragging the Block.
 */
const drawImage = (
  { alt = "", src }: BlockProps["image"],
  styles: Record<string, string>,
  context: DrawContext
) => {
  const size = styleProperties(styles);
  const standIn = imageStandIn(src, context);
  return html`
    <div class="padded-block image-block">
      ${
        standIn !== undefined || src === undefined
          ? html`
              <div class="image-placeholder" style=${size}>
                ${IMAGE_ICON}
                <span>${standIn}</span>
                ${
                  src === undefined && !context.uploading && context.openMedia
                    ? html`<button
                        aria-haspopup=${context.openMedia.hasDialog ? "dialog" : nothing}
                        class="ui text-button image-placeholder-cta"
                        data-action="canvas-choose-image"
                        data-place=${place("mediaCta")}
                        data-testid="canvas-choose-image"
                        tabindex=${context.openMedia.tabbable ? "0" : "-1"}
                        type="button"
                        @click=${(event: MouseEvent) => {
                          event.stopPropagation();
                          context.openMedia?.onOpen(
                            event.currentTarget as HTMLElement,
                            event.detail === 0
                          );
                        }}
                      >
                        ${ICONS.image}<span>${context.openMedia.label}</span>
                      </button>`
                    : nothing
                }
              </div>
            `
          : html`
              <img
                alt=${alt}
                draggable="false"
                lang=${context.lang}
                src=${src}
                style=${size}
                @error=${() => context.onImageError(src)}
              />
            `
      }
    </div>
  `;
};

/** A ▶ kept from becoming an emoji, as the export writes it. */
const PLAY_MARK = "\u25B6\uFE0E";

const VIDEO_ICON = icon(
  svg`<rect height="16" rx="2" width="18" x="3" y="4" /><path d="m10 9 5 3-5 3z" />`
);

/** What a Video without a thumbnail to show says in its place. */
const thumbnailStandIn = (
  picture: string | undefined,
  { failedImages, text, uploading }: DrawContext
) => {
  if (uploading) {
    return text("image.uploading");
  }
  if (picture === undefined) {
    return text("video.noThumbnail");
  }
  if (failedImages.has(picture)) {
    return text("image.failed", { url: picture });
  }
  return MERGE_TAG.test(picture) ? picture : undefined;
};

/**
 * A Video as the export draws it: its picture, the copy with the play button
 * on it once there is one, and the line under it, with no link, because a
 * click on the canvas selects it. Without a video link (even if a thumbnail
 * is stored, as the export omits it without a link), shows a slot that says
 * what goes there. While a play button is drawn, the thumbnail waits behind
 * a pill that says so, and the line goes, as it will.
 */
const drawVideo = (
  props: BlockProps["video"],
  {
    color,
    "font-size": fontSize,
    "line-height": lineHeight,
  }: Record<string, string>,
  context: DrawContext
) => {
  const { alt = "", thumbnail, url } = props;
  const { addingPlay, lang, text } = context;
  if (url === undefined && !context.uploading) {
    return html`
      <div class="padded-block">
        <div class="video-placeholder" data-testid="video-slot">
          ${VIDEO_ICON}<b>${text("video.empty")}</b
          ><span>${text("video.emptyWhy")}</span>
        </div>
      </div>
    `;
  }
  const look = videoLook(props);
  const picture = addingPlay ? thumbnail : look.picture;
  const standIn = thumbnailStandIn(picture, context);
  return html`
    <div class="padded-block image-block">
      ${
        standIn !== undefined || picture === undefined
          ? html`
              <div class="image-placeholder">
                ${VIDEO_ICON}
                <span>${standIn}</span>
              </div>
            `
          : html`
              <div
                class=${addingPlay ? "video-picture adding" : "video-picture"}
              >
                <img
                  alt=${alt}
                  draggable="false"
                  lang=${lang}
                  src=${picture}
                  @error=${() => context.onImageError(picture)}
                />
                ${
                  addingPlay
                    ? html`<span class="video-adding" data-testid="adding-play"
                        ><span aria-hidden="true" class="spinner"></span
                        >${text("video.addingPlay")}</span
                      >`
                    : nothing
                }
              </div>
            `
      }
      ${
        look.line && !addingPlay
          ? html`<div
              class="video-line"
              data-testid="video-line"
              style=${styleProperties({
                color,
                "font-size": fontSize,
                "line-height": lineHeight,
              })}
            >
              <span
                aria-hidden="true"
                class="play"
                data-testid="video-play"
                style=${styleProperties({
                  "background-color": color,
                  color:
                    color && playMarkColor(color, props.boxBackgroundColor),
                })}
                >${PLAY_MARK}</span
              >${"\u00A0\u00A0"}<span
                class="words"
                data-testid="video-words"
                lang=${lang}
                >${videoLabel(props)}</span
              >
            </div>`
          : nothing
      }
    </div>
  `;
};

const SOCIAL_ICON = icon(
  svg`<circle cx="6" cy="12" r="2.5" /><circle cx="17.5" cy="5.5" r="2.5" /><circle cx="17.5" cy="18.5" r="2.5" /><path d="m8.2 10.8 7.1-4M8.2 13.2l7.1 4" />`
);

/**
 * Each link's icon, from the same URL as the export, and no link, because a
 * click on the canvas selects the Block. A link without a URL is faded, as the
 * email leaves it out. With none that has a URL, the email has nothing, so a
 * stand-in says so.
 */
const drawSocial = (
  props: BlockProps["social"],
  { "text-align": align }: Record<string, string>,
  { failedImages, lang, onImageError, socialIconsUrl, text }: DrawContext
) => {
  const { links } = props;
  if (!links.some(({ url }) => url !== undefined)) {
    return html`
      <div class="padded-block">
        <div class="social-placeholder">
          ${SOCIAL_ICON}
          <span
            >${
              links.length === 0
                ? text("social.noLinks")
                : text("social.noUrls")
            }</span
          >
        </div>
      </div>
    `;
  }
  const { blockPadding, iconPadding, size, style } = socialIcons(props);
  const icons = links.map((link) => ({
    ...link,
    src: socialIconUrl(link.network, style, socialIconsUrl),
  }));
  const failed = icons.find(
    ({ src, url }) => url !== undefined && failedImages.has(src)
  )?.src;
  if (failed !== undefined) {
    return html`
      <div class="padded-block">
        <div class="social-placeholder">
          ${SOCIAL_ICON}
          <span>${text("image.failed", { url: failed })}</span>
        </div>
      </div>
    `;
  }
  return html`
    <div
      class="padded-block social-icons"
      style=${styleProperties({
        padding: blockPadding,
        "text-align": align,
      })}
    >
      ${icons.map(
        ({ network, src, url }) =>
          html`<img
            alt=${
              url === undefined
                ? text("social.iconWithoutUrl", {
                    network: text(`network.${network}`),
                  })
                : SOCIAL_NETWORKS[network]
            }
            class=${url === undefined ? "unlinked" : ""}
            draggable="false"
            lang=${url === undefined ? nothing : lang}
            src=${src}
            style=${styleProperties({
              height: `${size}px`,
              margin: `${iconPadding}px`,
              width: `${size}px`,
            })}
            @error=${() => onImageError(src)}
          />`
      )}
    </div>
  `;
};

const MENU_ICON = icon(
  svg`<path d="M3 7h18M3 17h18" stroke-opacity="0.35" /><path d="M4 12h3.5M10.25 12h3.5M16.5 12h3.5" />`
);

/**
 * Each link's label, as the export writes it, and no link, because a click on
 * the canvas selects the Block. A link without a label or a URL is faded, as
 * the email leaves it out, and one without a label shows its name. With no
 * links, a slot says what goes there.
 */
const drawMenu = (
  props: BlockProps["menu"],
  { "text-align": align, ...text }: Record<string, string>,
  { lang, text: textOf }: DrawContext
) => {
  if (props.links.length === 0) {
    return html`
      <div
        class="padded-block"
        style=${styleProperties({ "text-align": align })}
      >
        <span class="menu-placeholder">
          ${ICONS.plus}<span>${textOf("menu.noLinks")}</span>
        </span>
      </div>
    `;
  }
  const { blockPadding, linkPadding } = menuLinks(props);
  return html`
    <div
      class="padded-block menu-links"
      style=${styleProperties({ ...text, padding: blockPadding, "text-align": align })}
    >
      ${props.links.map(
        ({ label, url }, index) =>
          html`<span
            class=${label === undefined || url === undefined ? "unlinked" : ""}
            data-testid="menu-link"
            lang=${label === undefined ? nothing : lang}
            style=${styleProperties({ padding: `0 ${linkPadding}px` })}
            >${
              label ??
              textOf("field.menuLinks.item", { position: String(index + 1) })
            }</span
          >`
      )}
    </div>
  `;
};

const drawDivider = (
  _props: BlockProps["divider"],
  styles: Record<string, string>
) => html`
  <div class="padded-block">
    <div
      class="divider"
      data-testid="divider-line"
      style=${styleProperties(styles)}
    ></div>
  </div>
`;

const drawSpacer = (
  _props: BlockProps["spacer"],
  styles: Record<string, string>
) => html`
  <div class="padded-block" data-testid="spacer-pad">
    <div class="spacer" style=${styleProperties(styles)}></div>
  </div>
`;

const HTML_ICON = icon(svg`<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16" />`);
const TABLE_ICON = icon(
  svg`<rect height="16" rx="2" width="18" x="3" y="4" /><path d="M3 10h18M9 4v16M15 4v16" />`
);
const CUSTOM_ICON = icon(
  svg`<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" /><path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />`
);

const BUILTIN_CUSTOM_MAP = resolveCustomBlockMap(
  undefined,
  BUILTIN_CUSTOM_BLOCKS
);

const drawHtml = (
  { html: rawHtml }: BlockProps["html"],
  _styles: Record<string, string>,
  { lang, text }: DrawContext
) => {
  const sanitized = sanitizeEmailHtml(rawHtml, { allowMsoConditionals: false });
  if (sanitized.trim() === "") {
    return html`
      <div class="padded-block">
        <div class="social-placeholder" lang=${text("language")}>
          ${HTML_ICON}
          <span>${text("html.empty")}</span>
        </div>
      </div>
    `;
  }
  return html`
    <div class="padded-block" lang=${lang}>${unsafeHTML(sanitized)}</div>
  `;
};

const drawTable = (
  props: BlockProps["table"],
  styles: Record<string, string>,
  { lang, style }: DrawContext
) => {
  const {
    borderColor = TABLE_LOOK.borderColor,
    cellPadding = TABLE_LOOK.cellPadding,
    headerBackgroundColor = TABLE_LOOK.headerBackgroundColor,
    headerRow = TABLE_LOOK.headerRow,
    headerTextColor = style.textColor ?? TABLE_LOOK.headerTextColor,
    rows,
    striped = TABLE_LOOK.striped,
  } = props;
  const headRows = headerRow ? rows.slice(0, 1) : [];
  const bodyRows = headerRow ? rows.slice(1) : rows;
  const baseCell = {
    border: `1px solid ${borderColor}`,
    "font-size": styles["font-size"],
    "line-height": styles["line-height"],
    padding: `${cellPadding}px`,
  };
  return html`
    <div class="padded-block" lang=${lang}>
      <table
        role="table"
        style=${styleProperties({
          "border-collapse": "collapse",
          width: "100%",
        })}
      >
        ${
          headRows.length > 0
            ? html`
                <thead>
                  ${headRows.map(
                    (row) => html`
                      <tr>
                        ${row.map(
                          (cell) => html`
                            <th
                              scope="col"
                              style=${styleProperties({
                                ...baseCell,
                                "background-color": headerBackgroundColor,
                                color: headerTextColor,
                                "font-weight": "700",
                                "text-align": cell.align ?? "left",
                              })}
                            >
                              ${cell.text}
                            </th>
                          `
                        )}
                      </tr>
                    `
                  )}
                </thead>
              `
            : nothing
        }
        ${
          bodyRows.length > 0
            ? html`
                <tbody>
                  ${bodyRows.map(
                    (row, index) => html`
                      <tr>
                        ${row.map(
                          (cell) => html`
                            <td
                              style=${styleProperties({
                                ...baseCell,
                                ...(striped && index % 2 === 1
                                  ? {
                                      "background-color":
                                        TABLE_LOOK.stripeBackgroundColor,
                                    }
                                  : {}),
                                color: styles.color,
                                "text-align": cell.align ?? "left",
                              })}
                            >
                              ${cell.text}
                            </td>
                          `
                        )}
                      </tr>
                    `
                  )}
                </tbody>
              `
            : nothing
        }
      </table>
    </div>
  `;
};

const drawCustom = (
  { customType, data }: BlockProps["custom"],
  _styles: Record<string, string>,
  { lang, style, text }: DrawContext
) => {
  const definition = BUILTIN_CUSTOM_MAP.get(customType);
  if (definition) {
    const renderer = definition.renderCanvas ?? definition.renderHtml;
    const raw = renderer(data, {
      device: "desktop",
      settings: {
        backgroundColor: "#ffffff",
        fontFamily: "Arial, Helvetica, sans-serif",
        width: NEW_EMAIL_WIDTH,
      },
      style,
    });
    const sanitized = sanitizeEmailHtml(raw, { allowMsoConditionals: false });
    if (sanitized.trim() !== "") {
      return html`
        <div class="padded-block" lang=${lang}>${unsafeHTML(sanitized)}</div>
      `;
    }
  }
  return html`
    <div class="padded-block">
      <div class="social-placeholder" lang=${text("language")}>
        ${CUSTOM_ICON}
        <span>${text("custom.unregistered", { type: customType })}</span>
      </div>
    </div>
  `;
};

/**
 * Each type of Block's view. Text and Heading each have a text schema of their
 * own so one can differ from the other (Text allows lists; Heading doesn't).
 */
export const BLOCK_VIEWS = {
  button: {
    draw: drawButton,
    icon: icon(
      svg`<rect height="8" rx="3" width="18" x="3" y="8" /><path d="M8 12h8" />`
    ),
  },
  custom: { draw: drawCustom, icon: CUSTOM_ICON },
  divider: {
    draw: drawDivider,
    icon: icon(
      svg`<path d="M7 6h10M7 18h10" stroke-opacity="0.45" /><path d="M3 12h18" />`
    ),
  },
  heading: {
    icon: icon(svg`<path d="M6 4v16M18 4v16M6 12h12" />`),
    // A Heading is bold already, so the mark would change nothing.
    text: { canBold: false, schema: createTextSchema({ lists: false }) },
  },
  html: { draw: drawHtml, icon: HTML_ICON },
  image: { draw: drawImage, icon: IMAGE_ICON },
  menu: { draw: drawMenu, icon: MENU_ICON },
  social: { draw: drawSocial, icon: SOCIAL_ICON },
  spacer: {
    draw: drawSpacer,
    icon: icon(svg`<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4" />`),
  },
  table: { draw: drawTable, icon: TABLE_ICON },
  text: {
    icon: icon(svg`<path d="M4 7V5h16v2M9 19h6M12 5v14" />`),
    text: { canBold: true, schema: createTextSchema({ lists: true }) },
  },
  video: { draw: drawVideo, icon: VIDEO_ICON },
} satisfies { [Type in BlockType]: BlockTypeView<Type> };

/** The same table, typed so that a Block's own type picks what draws it. */
const VIEWS: { [Type in BlockType]: BlockTypeView<Type> } = BLOCK_VIEWS;

type TextBlockType = {
  [Type in BlockType]: (typeof BLOCK_VIEWS)[Type] extends { text: object }
    ? Type
    : never;
}[BlockType];

/** Whether a Block has text to edit on the canvas, and so a TextBlockView. */
export const hasRichText = (
  block: Block
): block is Extract<Block, { type: TextBlockType }> =>
  "text" in BLOCK_VIEWS[block.type];

const drawContent = <Type extends BlockType>(
  type: Type,
  props: BlockProps[Type],
  context: DrawContext
) => {
  const view = VIEWS[type];
  return "draw" in view
    ? view.draw(props, blockStyles({ props, type }, context.style), context)
    : nothing;
};

/**
 * A Text Block's or Heading's look, as the export writes it: core's styles,
 * a Heading's font, and the color its links take.
 */
export const textBlockLook = (
  block: Extract<Block, { type: TextBlockType }>,
  style: EmailStyle
): Record<string, string | undefined> => {
  const styles = blockStyles(block, style);
  return {
    ...styles,
    "--_mq-link-color": linkColor(block.props, style, styles.color ?? ""),
    "font-family":
      block.type === "heading" ? style.headingFontFamily : undefined,
  };
};

/** What a Block without text draws on the canvas. */
export const renderBlockContent = (block: Block, context: DrawContext) =>
  drawContent(block.type, block.props, context);
