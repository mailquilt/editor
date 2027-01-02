import {
  appendFile,
  copyFile,
  mkdir,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";

import schema from "@mailquilt/core/schema.json" with { type: "json" };
import editorPkg from "@mailquilt/editor/package.json" with { type: "json" };
import type { AstroIntegration } from "astro";
import { defineConfig } from "blume";
import { filesystem } from "blume/sources";

import { codeDark, codeLight } from "./site/code-themes";
import { EDITOR_MIN_HEIGHT, EDITOR_PHONE_WIDTH } from "./site/editor-facts";
import { parseIndexNowKey } from "./site/indexnow";
import {
  BLOCK_NAMES,
  COUNTS,
  EDITOR_VERSION,
  EMAIL_WIDTH,
} from "./site/package-facts";
import { AUTHOR, DESCRIPTION, NPM, REPO, SITE_URL } from "./site/project";
import {
  appendStarterPagesToSitemap,
  writeTemplateAssets,
} from "./site/rendered-templates";
import { writeSiteRssFeeds } from "./site/rss-feeds";
import schemaV4 from "./site/schemas/v4.json" with { type: "json" };
import schemaV5 from "./site/schemas/v5.json" with { type: "json" };
import schemaV6 from "./site/schemas/v6.json" with { type: "json" };

/**
 * Security headers for every page. Cloudflare reads them from `_headers`, which
 * Blume writes with its own rules, and skips writing if `public/` has one. So
 * these are added to Blume's file once the build is done. Pages may be framed
 * only by the site itself for clickjacking protection.
 */
const SECURITY_AND_CACHE_HEADERS = `
/*
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: frame-ancestors 'self'

/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/template-assets/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800
  X-Robots-Tag: noindex, nofollow

/schema/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/*.webp
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/*.png
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/*.svg
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/*.ico
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800
`;

const securityHeaders: AstroIntegration = {
  hooks: {
    "astro:build:done": async ({ dir }) => {
      await appendFile(new URL("_headers", dir), SECURITY_AND_CACHE_HEADERS);
      const rawKey = process.env.INDEXNOW_KEY?.trim() ?? "";
      if (!rawKey) {
        return;
      }
      const key = parseIndexNowKey(rawKey);
      if (!key) {
        throw new Error(
          "INDEXNOW_KEY is invalid (expected 8–128 ASCII letters, digits, or hyphens)."
        );
      }
      await writeFile(new URL(`${key}.txt`, dir), `${key}\n`, "utf-8");
    },
  },
  name: "mailquilt-security-headers",
};

/** All JSON Schema versions served by the site, from v4 through current. */
const SUPPORTED_SCHEMAS = [schemaV4, schemaV5, schemaV6, schema] as const;
const FIRST_SCHEMA_VERSION = 4;

/**
 * The format's JSON Schema, from the @mailquilt/core the site is built with, at
 * the address its `$id` gives, which names its version. Written before the
 * site is, so every Blume command serves it and its links can be checked. When
 * the version goes up, the last release's package is added to
 * `SUPPORTED_SCHEMAS` beside the current one, so the old version's address
 * keeps working and stale files are cleaned out.
 */
const jsonSchema: AstroIntegration = {
  hooks: {
    "astro:config:setup": async ({ config }) => {
      const seenPaths = new Set<string>();
      const seenVersions = new Set<number>();
      const expectedFiles = new Set<string>();
      for (const entry of SUPPORTED_SCHEMAS) {
        const { pathname } = new URL(entry.$id);
        const fileName = pathname.slice("/schema/".length);
        if (
          !pathname.startsWith("/schema/") ||
          !fileName ||
          fileName.includes("/")
        ) {
          throw new Error(
            `Expected schema $id path directly under /schema/, got ${pathname}`
          );
        }
        if (seenPaths.has(pathname)) {
          throw new Error(`Duplicate schema $id path: ${pathname}`);
        }
        seenPaths.add(pathname);
        seenVersions.add(entry.properties.version.const);
        expectedFiles.add(fileName);
      }
      const currentVersion = schema.properties.version.const;
      for (
        let version = FIRST_SCHEMA_VERSION;
        version <= currentVersion;
        version += 1
      ) {
        if (!seenVersions.has(version)) {
          throw new Error(
            `Missing supported JSON Schema for format version ${version}`
          );
        }
      }

      const schemaDir = new URL("schema/", config.publicDir);
      await mkdir(schemaDir, { recursive: true });
      await Promise.all(
        SUPPORTED_SCHEMAS.map((entry) =>
          writeFile(
            new URL(`.${new URL(entry.$id).pathname}`, config.publicDir),
            `${JSON.stringify(entry, null, 2)}\n`
          )
        )
      );
      const entries = await readdir(schemaDir);
      await Promise.all(
        entries
          .filter((entry) => !expectedFiles.has(entry))
          .map((entry) =>
            rm(new URL(entry, schemaDir), { force: true, recursive: true })
          )
      );
    },
  },
  name: "mailquilt-json-schema",
};

/**
 * Emits static JSON, HTML, and `.preview.txt` files for every Starter email and
 * Saved Row in @mailquilt/templates so /templates stays lightweight and scales
 * to any number of templates without bloating the page HTML.
 */
const templateAssets: AstroIntegration = {
  hooks: {
    "astro:build:done": async ({ dir }) => {
      await appendStarterPagesToSitemap(dir);
    },
    "astro:config:setup": async ({ config }) => {
      await writeTemplateAssets(config.publicDir);
    },
  },
  name: "mailquilt-template-assets",
};

const siteFeeds: AstroIntegration = {
  hooks: {
    "astro:config:setup": async ({ config }) => {
      await writeSiteRssFeeds(config.publicDir);
    },
  },
  name: "mailquilt-site-feeds",
};

/**
 * Copies the hand-written `skills/mailquilt/SKILL.md` to `public/skill.md`.
 * Blume derives its auto-generated skill slug from `title`, so setting
 * `title: "Mailquilt Editor"` with `agents.skillMd: false` prevents a
 * duplicate `mailquilt-editor` skill while keeping `/skill.md` served from the
 * authoritative hand-written file.
 */
const publicSkillMd: AstroIntegration = {
  hooks: {
    "astro:config:setup": async ({ config }) => {
      await mkdir(config.publicDir, { recursive: true });
      await copyFile(
        new URL("../../skills/mailquilt/SKILL.md", import.meta.url),
        new URL("skill.md", config.publicDir)
      );
    },
  },
  name: "mailquilt-public-skill-md",
};

export default defineConfig({
  agents: {
    catalog: {
      queries: {
        "api:docs": [
          "list Mailquilt documentation pages as JSON",
          "fetch a Mailquilt guide or API reference in Markdown",
          "get the Mailquilt documentation navigation tree",
        ],
        "docs:llms-txt": [
          "what is Mailquilt",
          "open-source MIT drag-and-drop email editor for any web framework",
          "open-source alternative to Unlayer or Beefree SDK",
          "convert Unlayer JSON, Beefree JSON, or MJML to email HTML in the browser",
          "render email HTML from JSON in Node.js without a DOM",
        ],
        "skill:mailquilt": [
          "add an open-source drag-and-drop email editor to a React, Vue, Svelte, Angular or HTML app",
          "import Unlayer, Beefree, MJML or HTML email templates into Mailquilt Format v7 JSON",
          "configure Mailquilt Editor CLI checks, Custom Blocks or theme tokens",
        ],
      },
    },
    // Keep details concise and non-duplicative; Blume lists site pages and skills below.
    llmsTxt: {
      details: [
        "Mailquilt Editor ships 7 standalone MIT-licensed ES-module packages (separate from the AGPL-3.0 Mailquilt sending platform): Web Components `<mailquilt-editor>` and `<mailquilt-shell>`, direct email HTML compiler (no MJML or DOM dependencies), Email on Acid cross-client checks, WCAG 2.2 AA + 320 px Reflow, schema-validated JSON (`v7`), 12 built-in Blocks + Custom Blocks, Unlayer/Beefree/MJML/HTML importers, 24 MIT Starter emails, 8 UI locales, BYO AI, Editor CLI; Node 22+.",
        "",
        "Install: `npm install @mailquilt/editor` · Agent skill: `npx skills add mailquilt/editor --skill mailquilt`",
        "",
        `- [Agent Skill](${SITE_URL}/skill.md): setup order, package chooser, and pitfalls for coding agents.`,
        `- [Browser Converter](${SITE_URL}/convert): convert Unlayer JSON, Beefree JSON, MJML, or HTML locally in the browser.`,
        `- [Format v7 JSON Schema](${SITE_URL}/schema/v7.json): authoritative schema for BlocksDocument and HtmlDocument.`,
      ].join("\n"),
    },
    // Disable Blume's auto-generated `mailquilt-editor` site skill; `publicSkillMd`
    // publishes `skills/mailquilt/SKILL.md` at `/skill.md`, and `skills` below
    // publishes it in `/.well-known/agent-skills/index.json` under `mailquilt`.
    skillMd: false,
    // The hand-written skill, at the repo root so `npx skills add` finds it too.
    skills: "../../skills",
  },
  content: {
    // Only /docs MDX lives in Blume's docs collection; /blog, /changelog, and
    // landing/tool routes render on custom <SitePage> layouts under pages/.
    sources: [
      filesystem({
        include: ["docs/**/*.{md,mdx}"],
        root: ".",
      }),
    ],
  },
  deployment: { site: SITE_URL },
  description: DESCRIPTION,
  // With no analytics to send them to, readers' answers would go nowhere.
  feedback: false,
  github: {
    dir: "apps/docs",
    owner: "mailquilt",
    repo: "editor",
  },
  // Blume runs its own first, so `_headers` is there to add to.
  integrations: [
    securityHeaders,
    jsonSchema,
    templateAssets,
    siteFeeds,
    publicSkillMd,
  ],
  // Each docs page's date comes from the last commit that changed it, for
  // the page and the sitemap.
  lastModified: "git",
  // The wordmark is part of the image, so there is no text beside it.
  logo: {
    image: { alt: "Mailquilt", dark: "/logo-dark.svg", light: "/logo.svg" },
    text: "",
  },
  markdown: {
    code: { theme: { dark: codeDark, light: codeLight } },
  },
  navigation: {
    actions: [{ href: REPO, label: "GitHub" }],
    cta: { href: "/playground", label: "Try the Playground" },
    // One group at /docs, so the Docs tab finds its section. Its groups are
    // the sidebar's headings.
    sidebar: [
      {
        items: [
          {
            items: [
              "/docs",
              "/docs/quick-start",
              "/docs/packages",
              "/docs/let-customers-design-emails",
              "/docs/templates",
            ],
            label: "Get started",
          },
          {
            items: [
              "/docs/html",
              "/docs/react",
              "/docs/nextjs",
              "/docs/vue",
              "/docs/svelte",
              "/docs/angular",
            ],
            label: "Frameworks",
          },
          {
            items: [
              "/docs/shell",
              "/docs/presets-and-chrome",
              "/docs/design-your-editor-page",
              "/docs/theme-the-editor",
              "/docs/localization",
            ],
            label: "The editor page",
          },
          {
            items: [
              "/docs/save-emails",
              "/docs/upload-images",
              "/docs/custom-blocks",
              "/docs/html-mode",
              "/docs/importers",
              "/docs/check-studio",
              "/docs/dynamic-emails",
              "/docs/governance",
              "/docs/collaboration",
              "/docs/social-icons",
            ],
            label: "Authoring & workflows",
          },
          {
            items: ["/docs/ai-assistant", "/docs/cli", "/docs/ai-agents"],
            label: "AI & CLI",
          },
          {
            items: [
              "/docs/programmatic-api",
              "/docs/render-on-a-server",
              "/docs/send-email",
              "/docs/change-emails-in-code",
            ],
            label: "Server & programmatic API",
          },
          {
            items: [
              "/docs/integrations/resend",
              "/docs/integrations/aws-ses",
              "/docs/integrations/sendgrid",
              "/docs/integrations/postmark",
              "/docs/integrations/nodemailer",
            ],
            label: "Sending integrations",
          },
          {
            items: [
              "/docs/api",
              "/docs/document-format",
              "/docs/theme-tokens",
              "/docs/keyboard",
              "/docs/accessibility",
              "/docs/email-clients",
              { href: "/changelog", label: "Changelog" },
              { href: "/blog", label: "Engineering blog" },
            ],
            label: "Reference",
          },
        ],
        label: "Docs",
        root: "/docs",
      },
    ],
    tabs: [
      { label: "Docs", path: "/docs" },
      { label: "Templates", path: "/templates" },
      { label: "Convert", path: "/convert" },
      { label: "Compare", path: "/compare" },
      { label: "Why Mailquilt", path: "/why" },
    ],
  },
  redirects: [
    { from: "/changelog/editor-cli-1-0-0", status: 301, to: "/changelog" },
    { from: "/changelog/v0-10-0", status: 301, to: "/changelog" },
    { from: "/changelog/v0-11-0", status: 301, to: "/changelog" },
    { from: "/changelog/v0-4-0", status: 301, to: "/changelog" },
    { from: "/changelog/v0-7-0", status: 301, to: "/changelog" },
    { from: "/changelog/v0-8-0", status: 301, to: "/changelog" },
    { from: "/changelog/v0-9-0", status: 301, to: "/changelog" },
    { from: "/changelog/v1-0-0", status: 301, to: "/changelog" },
    { from: "/docs/cli-and-mcp", status: 301, to: "/docs/cli" },
    { from: "/docs/other-frameworks", status: 301, to: "/docs/quick-start" },
    { from: "/examples", status: 301, to: "/templates" },
    { from: "/examples/product-update", status: 301, to: "/templates" },
    { from: "/examples/receipt", status: 301, to: "/templates" },
    { from: "/examples/welcome", status: 301, to: "/templates" },
    { from: "/roadmap", status: 301, to: "/why" },
  ],
  seo: {
    datePublished: "git",
    jsonLd: {
      author: { "@id": "https://mailquilt.com/authors/vishal-lohar#person" },
      organizationId: "https://mailquilt.com#organization",
      publisher: { "@id": "https://mailquilt.com#organization" },
    },
    og: {
      description:
        "MIT drag-and-drop email editor Web Component: direct HTML compiler (no MJML), WCAG 2.2 AA, and Unlayer/Beefree import.",
      enabled: true,
      logo: "/favicon.svg",
      titles: {
        "/": "Mailquilt Editor: Open-source drag-and-drop email editor",
        "/blog": "Mailquilt Editor Engineering Blog",
        "/blog/direct-email-html-compiler-no-mjml":
          "Compiling Email HTML Directly Without MJML",
        "/blog/migrating-from-unlayer-and-beefree-json":
          "Migrating From Unlayer and Beefree JSON Safely",
        "/blog/wcag-2-2-aa-drag-and-drop-email-editor":
          "Making a Drag-and-Drop Email Editor WCAG 2.2 AA",
        "/blog/web-components-react-19-vue-svelte-angular":
          "Shipping One Web Component Across 4 Frameworks",
        "/changelog": "Mailquilt Editor Changelog (0.1.0 – 1.0.0)",
        "/compare": "Mailquilt Editor vs Unlayer, Beefree, Stripo & others",
        "/compare/beefree": "An MIT alternative to Beefree SDK",
        "/compare/chamaileon": "An MIT alternative to Chamaileon SDK",
        "/compare/easy-email": "Mailquilt Editor vs Easy Email (React 19)",
        "/compare/emailbuilder-js": "Mailquilt Editor vs EmailBuilder.js",
        "/compare/grapesjs": "Mailquilt Editor vs GrapesJS for email",
        "/compare/maily": "Mailquilt Editor vs Maily",
        "/compare/maizzle": "Mailquilt Editor vs Maizzle",
        "/compare/mjml": "Mailquilt Editor vs MJML",
        "/compare/react-email-editor": "Mailquilt Editor vs React Email editor",
        "/compare/stripo": "An MIT alternative to Stripo Plugin",
        "/compare/templatical": "Mailquilt Editor vs Templatical",
        "/compare/tiptap": "Mailquilt Editor vs Tiptap for email",
        "/compare/topol": "An MIT alternative to Topol Plugin",
        "/compare/unlayer": "An MIT alternative to Unlayer",
        "/convert": "Convert Unlayer, Beefree & MJML to HTML",
        "/convert/beefree-to-html": "Convert Beefree JSON to HTML Online",
        "/convert/mjml-to-html": "Convert MJML to HTML Online",
        "/convert/unlayer-to-html": "Convert Unlayer JSON to HTML Online",
        "/playground": "Mailquilt Editor Playground — try it live",
        "/solutions/ai-email-builder":
          "BYO AI email builder SDK with validated diffs",
        "/solutions/self-hosted-email-editor":
          "Self-hosted email editor you bundle with your app",
        "/solutions/white-label-email-editor":
          "White-label email editor for SaaS products",
        "/templates": "24 MIT Starter emails & 20 Saved Rows",
        "/tools": "Free Browser Email Tools — Mailquilt Editor",
        "/tools/email-checker": "Free HTML Email Checker & 102 KB Clip Test",
        "/tools/html-to-text": "HTML Email to Plain Text Converter",
        "/why": "Why Mailquilt Editor — an email editor you own, not rent",
      },
    },
    // Who publishes the site, linked into mailquilt.com's Organization @id.
    organization: {
      email: "hello@mailquilt.com",
      logo: "/logo.svg",
      name: "Mailquilt",
      sameAs: [
        "https://mailquilt.com",
        "https://github.com/mailquilt",
        "https://github.com/mailquilt/mailquilt",
        NPM,
        AUTHOR.url,
      ],
      url: "https://mailquilt.com",
    },
    // What Mailquilt Editor is, on the home page: a free, MIT-licensed library.
    software: {
      downloadUrl: "https://www.npmjs.com/package/@mailquilt/editor",
      installUrl: `${SITE_URL}/docs/quick-start`,
      license: `${REPO}/blob/main/LICENSE`,
      name: "Mailquilt Editor",
      operatingSystem: "Web, macOS, Linux, Windows",
      price: 0,
      sameAs: [REPO, NPM],
      softwareRequirements:
        "Node.js 22+, Chrome 111+, Firefox 121+, Safari 16.4+",
      softwareVersion: editorPkg.version,
    },
    x: {
      creator: "@yourcodebuddy",
    },
  },
  theme: {
    // Blume's own chrome stays ink and grey. The logo's orange is added by
    // hand in theme.css, where it marks one thing at a time.
    accent: { dark: "#f4f4f5", light: "#111113" },
    // Space Grotesk is the logo's typeface. DM Sans is from the foundry whose
    // Space Mono it was drawn from, so the two sit together.
    fonts: { body: "dm-sans", display: "space-grotesk", mono: "geist-mono" },
    radius: "md",
  },
  // Aligns WebSite.name and docs <title> suffixes with SoftwareApplication.name
  // ("Mailquilt Editor") so entity naming stays distinct from mailquilt.com.
  title: "Mailquilt Editor",
  // Counts and sizes the docs pages state, as {{name}}, from the packages.
  variables: {
    "block-count": COUNTS.blocks,
    "block-names": BLOCK_NAMES,
    "editor-min-height": String(EDITOR_MIN_HEIGHT),
    "editor-phone-width": String(EDITOR_PHONE_WIDTH),
    "editor-version": EDITOR_VERSION,
    "email-width": String(EMAIL_WIDTH),
    "most-columns": COUNTS.mostColumns,
    "package-count": COUNTS.packages,
  },
});
