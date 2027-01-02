// Generates RSS 2.0 feeds with Atom self-links for /blog/rss.xml and
// /changelog/rss.xml from our structured site data modules.

import { mkdir, writeFile } from "node:fs/promises";

import { BLOG_POSTS } from "./blog-data.ts";
import { CHANGELOG_RELEASES } from "./changelog-data.ts";
import { SITE_URL } from "./project.ts";

interface RssItem {
  readonly description: string;
  readonly guid: string;
  readonly link: string;
  readonly pubDate: string;
  readonly title: string;
}

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const toRfc2822 = (isoDate: string): string =>
  new Date(`${isoDate}T00:00:00.000Z`).toUTCString();

const renderRssXml = (options: {
  readonly description: string;
  readonly items: readonly RssItem[];
  readonly link: string;
  readonly selfUrl: string;
  readonly title: string;
}): string => {
  const lastBuildDate = options.items[0]?.pubDate ?? new Date().toUTCString();
  const itemsXml = options.items
    .map(
      (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.guid)}</guid>
      <pubDate>${escapeXml(item.pubDate)}</pubDate>
      <description>${escapeXml(item.description)}</description>
    </item>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(options.title)}</title>
    <link>${escapeXml(options.link)}</link>
    <description>${escapeXml(options.description)}</description>
    <language>en</language>
    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
    <atom:link href="${escapeXml(options.selfUrl)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
};

export const buildBlogRssXml = (): string =>
  renderRssXml({
    description:
      "Architecture notes, benchmarks, and postmortems from building Mailquilt Editor in the open.",
    items: BLOG_POSTS.map((post) => {
      const url = `${SITE_URL}/blog/${post.slug}`;
      return {
        description: post.description,
        guid: url,
        link: url,
        pubDate: toRfc2822(post.dateIso),
        title: post.title,
      };
    }),
    link: `${SITE_URL}/blog`,
    selfUrl: `${SITE_URL}/blog/rss.xml`,
    title: "Mailquilt Editor Engineering Blog",
  });

export const buildChangelogRssXml = (): string =>
  renderRssXml({
    description:
      "Every release of Mailquilt Editor from 0.1.0 to 1.0.0 and @mailquilt/editor-cli 1.0.0.",
    items: CHANGELOG_RELEASES.map((release) => {
      const url = `${SITE_URL}/changelog#${release.id}`;
      return {
        description: release.summary.replaceAll("`", ""),
        guid: url,
        link: url,
        pubDate: toRfc2822(release.dateIso),
        title: `${release.version} — ${release.title}`,
      };
    }),
    link: `${SITE_URL}/changelog`,
    selfUrl: `${SITE_URL}/changelog/rss.xml`,
    title: "Mailquilt Editor Changelog",
  });

export const writeSiteRssFeeds = async (publicDir: URL): Promise<void> => {
  const blogDir = new URL("blog/", publicDir);
  const changelogDir = new URL("changelog/", publicDir);
  await Promise.all([
    mkdir(blogDir, { recursive: true }),
    mkdir(changelogDir, { recursive: true }),
  ]);
  await Promise.all([
    writeFile(new URL("rss.xml", blogDir), buildBlogRssXml(), "utf-8"),
    writeFile(
      new URL("rss.xml", changelogDir),
      buildChangelogRssXml(),
      "utf-8"
    ),
  ]);
};
