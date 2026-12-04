import { isAllowedLinkHref } from "@mailquilt/core/internal";

/** Dot-separated names ending in one that starts with a letter, as `northbound.co`. */
const DOMAIN = String.raw`(?:[\p{L}\p{M}\p{N}-]+\.)+\p{L}[\p{L}\p{M}\p{N}-]+`;

/** A domain, then maybe a port, a path, a query or a fragment. */
const ADDRESS = new RegExp(
  String.raw`^${DOMAIN}(?::(?<port>\d+))?(?:[/?#]\S*)?$`,
  "u"
);

const EMAIL = new RegExp(String.raw`^[^\s@:/?#]+@${DOMAIN}$`, "u");

const MAX_PORT = 65_535;

/** Authority from an explicit `http:` or `https:` link, if any. */
const httpAuthority = (href: string) =>
  /^[Hh][Tt][Tt][Pp][Ss]?:[/\\]*(?<authority>[^/?#\\]*)/u.exec(href)?.groups
    ?.authority;

/** Whether an authority ends with a numeric port above 65535. */
const hasPortOverLimit = (authority: string) => {
  const at = authority.lastIndexOf("@");
  const hostPort = at === -1 ? authority : authority.slice(at + 1);
  let tail = hostPort;
  if (hostPort.startsWith("[")) {
    const close = hostPort.indexOf("]");
    tail = close === -1 ? "" : hostPort.slice(close + 1);
  }
  const port = /:(?<port>\d+)$/u.exec(tail)?.groups?.port;
  return port !== undefined && Number(port) > MAX_PORT;
};

/**
 * Whether a link typed in an editor field can be saved: core must allow it,
 * and any numeric port in an `http:` or `https:` authority must be at most
 * 65535.
 */
export const isAllowedLinkEntry = (href: string) => {
  if (!isAllowedLinkHref(href)) {
    return false;
  }
  const authority = httpAuthority(href);
  return authority === undefined || !hasPortOverLimit(authority);
};

/**
 * What a link field saves for the text typed in it, already trimmed: an
 * address typed without a scheme gets `https://`, and an email address gets
 * `mailto:`. Anything else is saved as it's typed, for core's rule for links to
 * take or refuse.
 */
export const linkToSave = (typed: string) => {
  if (isAllowedLinkHref(typed)) {
    return typed;
  }
  if (EMAIL.test(typed)) {
    return `mailto:${typed}`;
  }
  const match = ADDRESS.exec(typed);
  const port = match?.groups?.port;
  if (match && (port === undefined || Number(port) <= MAX_PORT)) {
    return `https://${typed}`;
  }
  return typed;
};

/**
 * The link a link field will save for what's typed in it, when that isn't what
 * it shows: a scheme is filled in.
 */
export const linkFilledIn = (typed: string | undefined) => {
  const text = typed?.trim() ?? "";
  const href = linkToSave(text);
  return href === text ? undefined : href;
};
