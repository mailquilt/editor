// Keeps embedded Mail Quilt editors in step with the docs site's light and dark
// theme, whether chosen through Blume's toggle (`data-theme`) or the system.

export type SiteTheme = "dark" | "light";

const DARK_MEDIA = "(prefers-color-scheme: dark)";

/** The site's active color theme in the browser. */
export const readSiteTheme = (): SiteTheme => {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "dark" || explicit === "light") {
    return explicit;
  }
  return window.matchMedia(DARK_MEDIA).matches ? "dark" : "light";
};

/**
 * Calls `onChange` whenever the site's active theme changes, via either
 * `data-theme` on `<html>` or the system color-scheme preference.
 */
export const watchSiteTheme = (onChange: (theme: SiteTheme) => void) => {
  let current = readSiteTheme();
  const notify = () => {
    const next = readSiteTheme();
    if (next !== current) {
      current = next;
      onChange(next);
    }
  };
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-theme"],
    attributes: true,
  });
  const media = window.matchMedia(DARK_MEDIA);
  media.addEventListener("change", notify);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", notify);
  };
};

/** Sets an editor element's `theme` now and keeps it synced to the site. */
export const syncSiteTheme = (element: { theme?: "auto" | SiteTheme }) => {
  element.theme = readSiteTheme();
  return watchSiteTheme((theme) => {
    element.theme = theme;
  });
};
