import type { WebFont } from "@mailquilt/core";
import {
  fontFamilyNames,
  isFontFamily,
  isWebFont,
  sameFontName,
} from "@mailquilt/core/internal";

import { usableHostList } from "./host-list.js";

// The Host app's web fonts, which Style's font lists offer, and the loading of
// each into the page, so the Canvas and the lists draw in it.

/** A web font the Host app offers, as its `fonts` lists it. */
export interface HostFont {
  /** The font's family name, as its stylesheet declares it. */
  name: string;
  /** An `https:` stylesheet that declares the font, such as Google Fonts'. */
  url: string;
  /** The fonts a reader sees where it doesn't load, such as `Georgia, serif`. */
  fallback: string;
}

/**
 * The Host app's fonts the email can store, in its order: each with a name and
 * URL core takes, a fallback that's a font family, and a name no earlier one
 * has. Each other one is left out, and said on the console, so it's called
 * once for each list the Host app gives.
 */
export const usableFonts = (
  given: readonly HostFont[] | undefined
): HostFont[] => {
  const accepted: string[] = [];
  return usableHostList(given, {
    check: (entry, name) => {
      const { url } = entry;
      if (!(typeof url === "string" && isWebFont({ name, url }))) {
        return {
          ok: false,
          reason: "its name or https: URL can't be used",
        };
      }
      if (!isFontFamily(entry.fallback)) {
        return { ok: false, reason: "its fallback isn't a font family" };
      }
      if (accepted.some((taken) => sameFontName(taken, name))) {
        return { ok: false, reason: "an earlier font has its name" };
      }
      accepted.push(name);
      return {
        ok: true,
        value: { fallback: entry.fallback, name, url },
      };
    },
    item: "a font",
    property: "fonts",
  });
};

/** The font family a web font is picked as: its name, then its fallbacks. */
export const familyOf = ({ fallback, name }: HostFont) =>
  `'${name}', ${fallback}`;

/** The first of a font family's fallbacks, which a reader sees without it. */
export const fallbackOf = (family: string) => fontFamilyNames(family)[1];

/** The stored web font that a font family names first, if there's one. */
export const webFontOf = (
  family: string,
  fonts: readonly WebFont[] | undefined
) => {
  const [first = ""] = fontFamilyNames(family);
  return fonts?.find(({ name }) => sameFontName(name, first));
};

/** The email's web fonts with `font` too, in place of one with its name. */
export const withWebFont = (
  fonts: readonly WebFont[] | undefined,
  { name, url }: WebFont
): WebFont[] => [
  ...(fonts ?? []).filter((font) => !sameFontName(font.name, name)),
  { name, url },
];

export type FontLoad = "failed" | "loaded" | "loading";

/** Each stylesheet, added to the page once for every editor on it. */
const stylesheets = new Map<
  string,
  { link: HTMLLinkElement; loaded: Promise<boolean>; settled: boolean }
>();

/**
 * Adds `url`'s stylesheet to the page, or, `again`, adds it once more if it has
 * loaded or failed. The new link takes the old one's place once it loads, so
 * the fonts the old one declared are drawn meanwhile, and a new one that fails
 * goes, leaving the old, and says whether the old one loaded. A new link is
 * needed, as one that has failed isn't fetched again, and a font face that has
 * failed isn't loaded again.
 */
const loadStylesheet = (url: string, again = false) => {
  const previous = stylesheets.get(url);
  if (previous && !(again && previous.settled)) {
    return previous.loaded;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = url;
  const sheet = { link, loaded: Promise.resolve(false), settled: false };
  // oxlint-disable-next-line promise/avoid-new -- A link's load and error events, which nothing turns into a promise for us.
  sheet.loaded = new Promise<boolean>((resolve) => {
    link.addEventListener(
      "load",
      () => {
        sheet.settled = true;
        previous?.link.remove();
        resolve(true);
      },
      { once: true }
    );
    link.addEventListener(
      "error",
      () => {
        sheet.settled = true;
        if (previous) {
          link.remove();
          stylesheets.set(url, previous);
        }
        // What the old link did, for a font's first load that waited on this.
        resolve(previous?.loaded ?? false);
      },
      { once: true }
    );
  });
  stylesheets.set(url, sheet);
  // The page's, as a font declared in a shadow root isn't used in it.
  document.head.append(link);
  return sheet.loaded;
};

/** How each font has loaded, by its URL and name, for every editor on the page. */
const loads = new Map<string, { done: Promise<void>; state: FontLoad }>();
const keyOf = ({ name, url }: WebFont) => `${url} ${name.toLowerCase()}`;

/**
 * Whether the font loaded: its stylesheet did, and its regular face, which
 * load() asks for, didn't fail. A face asked for later, such as its bold, isn't
 * watched. A face for other letters only, such as a subset for one
 * script, isn't asked for until they're drawn, so it counts as loaded, and so
 * does a name the stylesheet doesn't declare, which shows the fallback.
 */
const loadFont = async (font: WebFont, again: boolean) => {
  if (!(await loadStylesheet(font.url, again))) {
    return false;
  }
  try {
    await document.fonts.load(`1em "${font.name}"`);
    return true;
  } catch {
    return false;
  }
};

/**
 * Loads web fonts into the page, and says how each has loaded, redrawing once
 * one has. A font loaded before, by this editor or another, is known at once.
 * Only a font the Host app offers, by its name and URL, is loaded, as its
 * stylesheet applies to the whole page: an email, such as one imported, can
 * name any URL.
 */
export const createWebFonts = ({
  offered,
  requestUpdate,
}: {
  offered: () => readonly HostFont[];
  requestUpdate: () => void;
}) => {
  /** The fonts this editor redraws for once they've loaded. */
  const waiting = new Set<string>();
  const redrawWhenDone = async (key: string, done: Promise<void>) => {
    await done;
    waiting.delete(key);
    requestUpdate();
  };
  const isOffered = (font: WebFont) =>
    offered().some(
      ({ name, url }) => sameFontName(name, font.name) && url === font.url
    );
  /**
   * Loads `font`, its stylesheet again too if it failed before, and says how
   * it has loaded. Only a load that has ended is replaced, so a load's end
   * never takes away the redraw of the one after it.
   */
  const startOrShare = (font: WebFont, again: boolean) => {
    const key = keyOf(font);
    let load = loads.get(key);
    if (!load || (again && load.state === "failed")) {
      const started = {
        done: Promise.resolve(),
        state: "loading" as FontLoad,
      };
      started.done = (async () => {
        started.state = (await loadFont(font, again)) ? "loaded" : "failed";
      })();
      load = started;
      loads.set(key, load);
    }
    if (load.state === "loading" && !waiting.has(key)) {
      waiting.add(key);
      redrawWhenDone(key, load.done);
    }
    return load.state;
  };
  return {
    /**
     * Starts loading `font` if nothing has, and says how it has loaded, or
     * nothing for a font the Host app doesn't offer, which isn't loaded. A
     * font that failed stays failed, as each render asks, and trying it again
     * then would try it over and over while its server is down.
     */
    load(font: WebFont): FontLoad | undefined {
      return isOffered(font) ? startOrShare(font, false) : undefined;
    },
    /**
     * As load(), but tries `font` again if it failed, as when the person
     * picks it again.
     */
    retry(font: WebFont): FontLoad | undefined {
      return isOffered(font) ? startOrShare(font, true) : undefined;
    },
  };
};

export type WebFonts = ReturnType<typeof createWebFonts>;
