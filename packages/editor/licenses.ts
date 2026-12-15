import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** Each license's standard text, after its copyright line. */
const STANDARD_TEXTS = {
  ISC: `Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`,
  MIT: `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const nonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

/** For a package with no license file: its copyright line, then its license. */
const standardText = (name: string, license: string, author?: string) => {
  // Such as slick's "MIT (http://mootools.net/license.txt)", but not "MIT-0"
  // or compound SPDX expressions like "MIT AND BSD-3-Clause".
  const match = /^(?<id>ISC|MIT)(?:\s+\(https?:\/\/\S+\))?$/u.exec(license);
  const id = match?.groups?.id as keyof typeof STANDARD_TEXTS | undefined;
  if (!(id && author)) {
    throw new Error(
      `${name} has no license file. Add the standard text for ${license}, with its copyright holder.`
    );
  }
  return `${id} License\n\nCopyright (c) ${author}\n\n${STANDARD_TEXTS[id]}`;
};

const legacyLicenses = (value: unknown): string | undefined => {
  if (!Array.isArray(value)) {
    return;
  }
  const types = value.flatMap((entry) => {
    const type = isRecord(entry) ? nonEmptyString(entry.type) : undefined;
    return type ? [type] : [];
  });
  return types.length > 0 ? types.join(" OR ") : undefined;
};

/** A package's name, version and license, from its folder. */
export const licenseOf = (root: string) => {
  const manifest: unknown = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf-8")
  );
  if (!isRecord(manifest)) {
    throw new Error(`Invalid package.json in ${root}.`);
  }
  const name = nonEmptyString(manifest.name);
  if (!name) {
    throw new Error(`Invalid package name in ${root}/package.json.`);
  }
  const version = nonEmptyString(manifest.version);
  if (!version) {
    throw new Error(`${name} has no valid version in its package.json.`);
  }
  const license =
    nonEmptyString(manifest.license) ??
    (isRecord(manifest.license)
      ? nonEmptyString(manifest.license.type)
      : undefined) ??
    legacyLicenses(manifest.licenses);
  if (!license) {
    throw new Error(`${name} has no license in its package.json.`);
  }
  const author =
    nonEmptyString(manifest.author) ??
    (isRecord(manifest.author)
      ? nonEmptyString(manifest.author.name)
      : undefined);
  const [file] = readdirSync(root, { withFileTypes: true })
    .filter((each) => each.isFile() && /^licen[cs]e/iu.test(each.name))
    .map((each) => each.name)
    .toSorted();
  return `${name}@${version} (${license})\n\n${
    file
      ? readFileSync(path.join(root, file), "utf-8")
          .replaceAll(/\r\n?/gu, "\n")
          .trim()
      : standardText(name, license, author)
  }`;
};

const PACKAGE_ROOT = /^.*[/\\]node_modules[/\\](?:@[^/\\]+[/\\])?[^/\\]+/u;

/**
 * Collects deduplicated, deterministically sorted license notices from bundle
 * module IDs, skipping virtual module IDs prefixed with `\0`.
 */
export const collectThirdPartyLicenses = (moduleIds: readonly string[]) => {
  const roots = moduleIds.flatMap((id) =>
    id.startsWith("\0") ? [] : (PACKAGE_ROOT.exec(id)?.[0] ?? [])
  );
  const notices = [...new Set(roots)].map((root) => licenseOf(root));
  return [...new Set(notices)].toSorted();
};

const SEPARATOR = `\n\n${"-".repeat(72)}\n\n`;
const COPYRIGHT_OR_TITLE =
  /^(?:copyright\b|\(c\)|©|the\s+mit\s+license|mit\s+license|isc\s+license|bsd\b|apache\b|blue\s*oak\b|0bsd\b|license\b|=+$|-+$)/iu;

const normalizeBody = (body: string): string =>
  body.replaceAll(/\s+/gu, " ").trim();

const splitLicenseEntry = (
  entry: string
): { body: string; prefix: string } | undefined => {
  const lines = entry.trim().split("\n");
  if (lines.length < 3) {
    return undefined;
  }
  // Keep header line (`pkg@ver (License)`), any `Bundled in ...` prefix, and
  // leading copyright/title lines; everything after is the license body.
  let bodyStart = 1;
  while (bodyStart < lines.length) {
    const trimmed = (lines[bodyStart] ?? "").trim();
    if (
      trimmed === "" ||
      /^bundled in /iu.test(trimmed) ||
      /^@?[^\s@]+@\d[^\n]*\(/u.test(trimmed) ||
      COPYRIGHT_OR_TITLE.test(trimmed)
    ) {
      bodyStart += 1;
    } else {
      break;
    }
  }
  const body = lines.slice(bodyStart).join("\n").trim();
  if (body.length < 200) {
    return undefined;
  }
  const prefix = lines.slice(0, bodyStart).join("\n").trimEnd();
  return { body, prefix };
};

/**
 * Formats collected third-party license notices into a single text file,
 * hoisting identical standard license bodies (such as repeated MIT/ISC texts)
 * into a numbered appendix at the end while keeping every package header and
 * copyright notice intact.
 */
export const formatThirdPartyLicenses = (
  notices: readonly string[]
): string => {
  const rawEntries = notices.map((entry) => entry.trim()).filter(Boolean);

  const parsed = rawEntries.map((entry) => ({
    entry,
    parts: splitLicenseEntry(entry),
  }));

  const bodyCounts = new Map<string, { canonical: string; count: number }>();
  for (const item of parsed) {
    if (!item.parts) {
      continue;
    }
    const key = normalizeBody(item.parts.body);
    const existing = bodyCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      bodyCounts.set(key, { canonical: item.parts.body, count: 1 });
    }
  }

  const appendixIds = new Map<string, number>();
  const appendixTexts: string[] = [];
  for (const [key, info] of bodyCounts) {
    if (info.count >= 2) {
      const id = appendixTexts.length + 1;
      appendixIds.set(key, id);
      appendixTexts.push(`License Appendix [${id}]\n\n${info.canonical}`);
    }
  }

  const compactEntries = parsed.map(({ entry, parts }) => {
    if (!parts) {
      return entry;
    }
    const id = appendixIds.get(normalizeBody(parts.body));
    if (id === undefined) {
      return entry;
    }
    return `${parts.prefix}\n\nSee full license text in License Appendix [${id}] below.`;
  });

  return `${[...compactEntries, ...appendixTexts].join(SEPARATOR)}\n`;
};
