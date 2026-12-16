import type { BlockProps } from "@mailquilt/core";

import packageJson from "../package.json" with { type: "json" };

type SocialProps = BlockProps["social"];

/**
 * Where an email loads the Social Block's icons from, unless the Host app gives
 * `socialIconsUrl`: this package, on jsDelivr, at its exact version, so a later
 * release can't change an email already sent (ADR 0019).
 */
const PUBLISHED_ICONS = `https://cdn.jsdelivr.net/npm/${packageJson.name}@${packageJson.version}/icons/`;

/**
 * Returns the URL of a Social Block icon under `base` (with or without a
 * trailing slash), defaulting to Mailquilt's version-pinned CDN folder.
 */
export const socialIconUrl = (
  network: SocialProps["links"][number]["network"],
  style: NonNullable<SocialProps["iconStyle"]>,
  base?: string
) => {
  const folder = base || PUBLISHED_ICONS;
  return `${folder.endsWith("/") ? folder : `${folder}/`}${network}-${style}.png`;
};
