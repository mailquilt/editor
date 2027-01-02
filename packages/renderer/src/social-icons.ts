import type { SocialIconStyle, SocialNetwork } from "@mailquilt/core";

import packageJson from "../package.json" with { type: "json" };

/**
 * Where an email loads the Social Block's icons from, unless the Host app gives
 * `socialIconsUrl`: this package, on jsDelivr, at its exact version, so a later
 * release can't change an email already sent (ADR 0019).
 */
const PUBLISHED_ICONS = `https://cdn.jsdelivr.net/npm/${packageJson.name}@${packageJson.version}/icons/`;

const DEFAULT_SOCIAL_ICONS_HOST = "cdn.jsdelivr.net";
const DEFAULT_SOCIAL_ICONS_PATH_PREFIX = `/npm/${packageJson.name}`;

type RuntimeUrlCtor = new (url: string) => {
  readonly hostname: string;
  readonly pathname: string;
  readonly protocol: string;
};

/**
 * Returns `true` when `url` points to `@mailquilt/renderer` on jsDelivr
 * (any version, with or without a trailing slash or icon filename).
 */
export const isMailquiltJsDelivrIconUrl = (url: string): boolean => {
  const trimmed = url.trim();
  if (trimmed === "") {
    return false;
  }
  const UrlCtor = (globalThis as { readonly URL?: RuntimeUrlCtor }).URL;
  if (typeof UrlCtor !== "function") {
    return false;
  }
  try {
    const parsed = new UrlCtor(
      trimmed.startsWith("//") ? `https:${trimmed}` : trimmed
    );
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.hostname.toLowerCase() !== DEFAULT_SOCIAL_ICONS_HOST
    ) {
      return false;
    }
    const { pathname } = parsed;
    return (
      pathname === DEFAULT_SOCIAL_ICONS_PATH_PREFIX ||
      pathname.startsWith(`${DEFAULT_SOCIAL_ICONS_PATH_PREFIX}@`) ||
      pathname.startsWith(`${DEFAULT_SOCIAL_ICONS_PATH_PREFIX}/`)
    );
  } catch {
    return false;
  }
};

/**
 * Returns `true` when `base` is unset, empty, or points to Mailquilt's
 * default jsDelivr CDN folder.
 */
export const isDefaultSocialIconsUrl = (base: string | undefined): boolean =>
  base === undefined || base.trim() === "" || isMailquiltJsDelivrIconUrl(base);

/**
 * Returns the URL of a Social Block icon under `base` (with or without a
 * trailing slash), defaulting to Mailquilt's version-pinned CDN folder.
 */
export const socialIconUrl = (
  network: SocialNetwork,
  style: SocialIconStyle,
  base?: string
) => {
  const folder = base || PUBLISHED_ICONS;
  return `${folder.endsWith("/") ? folder : `${folder}/`}${network}-${style}.png`;
};
