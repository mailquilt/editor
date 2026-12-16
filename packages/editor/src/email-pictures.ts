import { findPlaces } from "./editor-places.js";

/**
 * Scales a picture of an email (a Starter email card in `start-screen.ts`, or
 * a Saved Row card in `adding.ts`, used in both the Add panel and the Rows
 * list's `+`) to its card's width.
 */
const SAVED_ROW_MIN_HEIGHT_PX = 36;
const SAVED_ROW_MAX_HEIGHT_PX = 136;

const setPropertyIfChanged = (
  element: HTMLElement,
  name: string,
  value: string
) => {
  if (element.style.getPropertyValue(name) !== value) {
    element.style.setProperty(name, value);
  }
};

const scale = (picture: HTMLElement) => {
  const emailWidth = Number(picture.dataset.emailWidth);
  if (emailWidth <= 0 || picture.clientWidth <= 0) {
    return;
  }
  const ratio = picture.clientWidth / emailWidth;
  setPropertyIfChanged(picture, "--_mq-picture-scale", String(ratio));
  if (picture.classList.contains("saved-row-picture")) {
    const content = picture.firstElementChild as HTMLElement | null;
    if (content && content.offsetHeight > 0) {
      const scaled = Math.ceil(content.offsetHeight * ratio);
      const height = Math.max(
        SAVED_ROW_MIN_HEIGHT_PX,
        Math.min(SAVED_ROW_MAX_HEIGHT_PX, scaled)
      );
      const offset = Math.max(0, Math.floor((height - scaled) / 2));
      setPropertyIfChanged(picture, "--_mq-saved-height", `${height}px`);
      setPropertyIfChanged(picture, "--_mq-saved-top", `${offset}px`);
    }
  }
};

/**
 * Scales each Starter email and Saved Row card's picture to its card, whose
 * width the layout decides, as it changes and after each update (which can give
 * a card another email or Row). A ResizeObserver reports before the page is
 * painted, so a picture is never drawn at a guessed size.
 */
export const createEmailPictures = (root: ShadowRoot) => {
  const observed = new Set<Element>();
  const pending = new Set<HTMLElement>();
  let frame = 0;

  const flush = () => {
    frame = 0;
    for (const picture of pending) {
      if (picture.isConnected) {
        scale(picture);
      }
    }
    pending.clear();
  };

  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      pending.add(target as HTMLElement);
    }
    if (!frame) {
      frame = requestAnimationFrame(flush);
    }
  });
  return {
    destroy: () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      pending.clear();
      sizes.disconnect();
      observed.clear();
    },

    /** After an update: the pictures it drew, and none it took away. */
    sync() {
      for (const picture of observed) {
        if (!picture.isConnected) {
          observed.delete(picture);
          sizes.unobserve(picture);
        }
      }
      for (const picture of findPlaces(root, "emailPicture")) {
        if (observed.has(picture)) {
          scale(picture);
        } else {
          observed.add(picture);
          sizes.observe(picture);
        }
      }
    },
  };
};
