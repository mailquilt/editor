import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import {
  buildIndexNowPayloads,
  DEFAULT_SITE_URL,
  extractSitemapUrls,
  filterSameOriginUrls,
  INDEXNOW_ENDPOINT,
  INDEXNOW_WAIT_ATTEMPTS,
  INDEXNOW_WAIT_INTERVAL_MS,
  parseIndexNowKey,
} from "../site/indexnow.ts";
import type { IndexNowBatch } from "../site/indexnow.ts";

const DOCS_ROOT = path.resolve(import.meta.dirname, "..");
const DIST_SITEMAP_PATH = path.resolve(DOCS_ROOT, "dist", "sitemap.xml");
const SUBMIT_TIMEOUT_MS = 15_000;

const parseCliUrls = (argv: readonly string[]): string[] | null => {
  const collected: string[] = [];
  let sawFlag = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg?.startsWith("--urls=")) {
      sawFlag = true;
      collected.push(
        ...arg
          .slice("--urls=".length)
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean)
      );
    } else if (arg === "--urls") {
      sawFlag = true;
      const next = argv[index + 1];
      if (next && !next.startsWith("--")) {
        collected.push(
          ...next
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean)
        );
        index += 1;
      }
    }
  }

  return sawFlag ? collected : null;
};

const readTargetUrls = async (
  argv: readonly string[],
  siteUrl: string
): Promise<string[]> => {
  const cliUrls = parseCliUrls(argv);
  if (cliUrls !== null) {
    return filterSameOriginUrls(cliUrls, siteUrl);
  }

  const normalizedSite = siteUrl.replace(/\/+$/u, "");
  if (normalizedSite === DEFAULT_SITE_URL && existsSync(DIST_SITEMAP_PATH)) {
    return extractSitemapUrls(
      readFileSync(DIST_SITEMAP_PATH, "utf-8"),
      siteUrl
    );
  }

  const sitemapUrl = `${normalizedSite}/sitemap.xml`;
  const response = await fetch(sitemapUrl, {
    headers: { "user-agent": "mailquilt-indexnow-ci/1.0" },
    signal: AbortSignal.timeout(SUBMIT_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${sitemapUrl}: HTTP ${response.status}`);
  }
  const xml = await response.text();
  return extractSitemapUrls(xml, siteUrl);
};

const submitBatch = async (
  payload: IndexNowBatch,
  index: number,
  total: number,
  dryRun: boolean
) => {
  if (dryRun) {
    process.stdout.write(
      `[dry-run] IndexNow batch ${index + 1}/${total}: ${payload.urlList.length} URLs for ${payload.host}\n`
    );
    return;
  }

  const response = await fetch(INDEXNOW_ENDPOINT, {
    body: JSON.stringify(payload),
    headers: {
      "content-type": "application/json; charset=utf-8",
      "user-agent": "mailquilt-indexnow-ci/1.0",
    },
    method: "POST",
    signal: AbortSignal.timeout(SUBMIT_TIMEOUT_MS),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `IndexNow submission failed (HTTP ${response.status}): ${body.slice(0, 200)}`
    );
  }

  process.stdout.write(
    `IndexNow batch ${index + 1}/${total} accepted (HTTP ${response.status}): ${payload.urlList.length} URLs.\n`
  );
};

const verifyLiveKeyFile = async (
  siteUrl: string,
  key: string,
  attempt: number,
  maxAttempts: number,
  strict: boolean
): Promise<boolean> => {
  const siteBase = siteUrl.replace(/\/+$/u, "");
  const keyLocation = `${siteBase}/${key}.txt`;
  const redactedLocation = `${siteBase}/<INDEXNOW_KEY>.txt`;

  try {
    const response = await fetch(keyLocation, {
      headers: { "user-agent": "mailquilt-indexnow-ci/1.0" },
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(SUBMIT_TIMEOUT_MS),
    });

    if (response.ok) {
      const rawBody = await response.text();
      if (rawBody.trim() === key) {
        return true;
      }
      process.stdout.write(
        `Attempt ${attempt}/${maxAttempts}: ${redactedLocation} content did not match INDEXNOW_KEY.\n`
      );
    } else {
      process.stdout.write(
        `Attempt ${attempt}/${maxAttempts}: ${redactedLocation} returned HTTP ${response.status}.\n`
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stdout.write(
      `Attempt ${attempt}/${maxAttempts}: could not reach ${redactedLocation} (${message}).\n`
    );
  }

  if (attempt >= maxAttempts) {
    const detail = `${redactedLocation} was still unavailable after ${maxAttempts} attempt(s).`;
    if (strict) {
      throw new Error(`IndexNow submission failed (--strict): ${detail}`);
    }
    process.stdout.write(
      `::warning::IndexNow submission skipped: ${detail} Re-run the IndexNow workflow once Cloudflare finishes deploying.\n`
    );
    return false;
  }

  await delay(INDEXNOW_WAIT_INTERVAL_MS);
  return verifyLiveKeyFile(siteUrl, key, attempt + 1, maxAttempts, strict);
};

const run = async () => {
  const rawKey = process.env.INDEXNOW_KEY;
  const key = parseIndexNowKey(rawKey);
  const dryRun = process.argv.includes("--dry-run");
  const waitForDeploy = process.argv.includes("--wait");
  const strict = process.argv.includes("--strict");
  const trimmedSiteUrl = (process.env.INDEXNOW_SITE_URL ?? "").trim();
  const siteUrl = trimmedSiteUrl.length > 0 ? trimmedSiteUrl : DEFAULT_SITE_URL;

  if (!key) {
    if (rawKey && rawKey.trim().length > 0) {
      throw new Error(
        "INDEXNOW_KEY is invalid (expected 8–128 ASCII letters, digits, or hyphens)."
      );
    }
    if (strict) {
      throw new Error("INDEXNOW_KEY is not set (--strict).");
    }
    process.stdout.write(
      "INDEXNOW_KEY is not set; skipping IndexNow submission.\n"
    );
    return;
  }

  if (
    !dryRun &&
    !(await verifyLiveKeyFile(
      siteUrl,
      key,
      1,
      waitForDeploy ? INDEXNOW_WAIT_ATTEMPTS : 1,
      strict
    ))
  ) {
    return;
  }

  const urls = await readTargetUrls(process.argv.slice(2), siteUrl);
  if (urls.length === 0) {
    process.stdout.write("No URLs found to submit to IndexNow.\n");
    return;
  }

  const batches = buildIndexNowPayloads({ key, siteUrl, urls });
  await Promise.all(
    batches.map((payload, index) =>
      submitBatch(payload, index, batches.length, dryRun)
    )
  );
};

await run();
