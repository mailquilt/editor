export const DEFAULT_SITE_URL = "https://editor.mailquilt.com";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_WAIT_ATTEMPTS = 24;
export const INDEXNOW_WAIT_INTERVAL_MS = 20_000;

const INDEXNOW_KEY_RE = /^[A-Za-z0-9-]{8,128}$/u;
const SITEMAP_LOC_RE = /<loc>(?<url>[^<]+)<\/loc>/gu;
const MAX_URLS_PER_BATCH = 10_000;

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&apos;": "'",
  "&gt;": ">",
  "&lt;": "<",
  "&quot;": '"',
};

const decodeXmlEntities = (value: string): string =>
  value.replaceAll(
    /&(?:amp|apos|gt|lt|quot);/gu,
    (entity) => XML_ENTITIES[entity] ?? entity
  );

const normalizeSiteBase = (siteUrl: string | undefined): string => {
  const trimmed = (siteUrl ?? "").trim();
  const base = trimmed.length > 0 ? trimmed : DEFAULT_SITE_URL;
  return base.replace(/\/+$/u, "");
};

/**
 * Validate and trim an IndexNow key (8–128 ASCII alphanumeric or hyphen chars
 * per the IndexNow protocol specification). Returns `null` when missing or invalid.
 */
export const parseIndexNowKey = (raw: string | undefined): string | null => {
  const trimmed = (raw ?? "").trim();

  return INDEXNOW_KEY_RE.test(trimmed) ? trimmed : null;
};

/** Filter and deduplicate a list of candidate URLs to valid same-origin HTTPS/HTTP URLs. */
export const filterSameOriginUrls = (
  rawUrls: readonly string[],
  siteUrl: string = DEFAULT_SITE_URL
): string[] => {
  const targetOrigin = new URL(normalizeSiteBase(siteUrl)).origin;
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const entry of rawUrls) {
    const trimmed = entry.trim();
    if (!trimmed) {
      continue;
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      continue;
    }

    if (parsed.origin !== targetOrigin) {
      continue;
    }

    const normalized = parsed.toString();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      urls.push(normalized);
    }
  }

  return urls;
};

/** Extract unique same-origin `<loc>` URLs from a `sitemap.xml` document. */
export const extractSitemapUrls = (
  sitemapXml: string,
  siteUrl: string = DEFAULT_SITE_URL
): string[] => {
  const rawUrls: string[] = [];
  for (const match of sitemapXml.matchAll(SITEMAP_LOC_RE)) {
    const rawUrl = match.groups?.url?.trim();
    if (rawUrl) {
      rawUrls.push(decodeXmlEntities(rawUrl));
    }
  }
  return filterSameOriginUrls(rawUrls, siteUrl);
};

export interface IndexNowBatch {
  readonly host: string;
  readonly key: string;
  readonly keyLocation: string;
  readonly urlList: string[];
}

/** Build spec-compliant IndexNow batch payloads (capped at 10,000 URLs each). */
export const buildIndexNowPayloads = (input: {
  readonly key: string;
  readonly siteUrl?: string;
  readonly urls: readonly string[];
}): IndexNowBatch[] => {
  const siteBase = normalizeSiteBase(input.siteUrl);
  const { host } = new URL(siteBase);
  const keyLocation = `${siteBase}/${input.key}.txt`;
  const validUrls = filterSameOriginUrls(input.urls, siteBase);

  const batches: IndexNowBatch[] = [];

  for (let i = 0; i < validUrls.length; i += MAX_URLS_PER_BATCH) {
    const slice = validUrls.slice(i, i + MAX_URLS_PER_BATCH);
    if (slice.length > 0) {
      batches.push({
        host,
        key: input.key,
        keyLocation,
        urlList: slice,
      });
    }
  }

  return batches;
};
