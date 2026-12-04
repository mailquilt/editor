import { findPlaces } from "./editor-places.js";

/**
 * Scales a picture of an email (a Starter email card in `start-screen.ts`, or
 * a Saved Row card in `adding.ts`, used in both the Add panel and the Rows
 * list's `+`) to its card's width.
 */
const scale = (picture: HTMLElement) => {
  const emailWidth = Number(picture.dataset.emailWidth);
  if (emailWidth > 0) {
    picture.style.setProperty(
      "--_mq-picture-scale",
      String(picture.clientWidth / emailWidth)
    );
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
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      scale(target as HTMLElement);
    }
  });
  return {
    destroy: () => {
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
