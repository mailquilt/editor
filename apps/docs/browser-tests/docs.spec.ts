import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { BLOCK_TYPES, loadBlocksDocument, loadDocument } from "@mailquilt/core";
import schema from "@mailquilt/core/schema.json" with { type: "json" };
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

import {
  DEFAULT_ACCENT,
  EDITOR_MIN_HEIGHT,
  EDITOR_PHONE_WIDTH,
} from "../site/editor-facts";
import { PLAYGROUND_HANDOFF_KEY } from "../site/playground-handoff";
import { boxOf } from "./helpers";

/** The first version of the format published with a JSON Schema. */
const FIRST_SCHEMA_VERSION = 4;

const deferred = () => {
  let release!: () => void;
  // oxlint-disable-next-line promise/avoid-new -- Deferred gate controlled by the test.
  const promise = new Promise<undefined>((resolve) => {
    release = () => resolve(undefined);
  });
  return { promise, resolve: release };
};

test("the landing page's editor is live, and shows the email it would save", async ({
  page,
}) => {
  await page.goto("/");
  const text = page.getByRole("textbox", { name: "Text Block" }).first();
  const json = page.getByLabel("The email as JSON");
  const html = page.getByLabel("The email as HTML");
  await expect(html).toContainText("{{first_name}}");

  await text.click();
  await page.keyboard.type("Typed on the landing page. ");

  await expect(json).toContainText("Typed on the landing page.");
  const exportAgain = page.getByRole("button", { name: "Export it again" });
  await exportAgain.focus();
  await page.keyboard.press("Enter");
  await expect(html).toContainText("Typed on the landing page.");
  // Focus stays where it was, and the result is said.
  await expect(exportAgain).toBeFocused();
  await expect(
    page.getByRole("status").filter({ hasText: "the email as it is now" })
  ).toBeVisible();
});

test("typing during a slow landing export keeps the snapshot marked stale", async ({
  page,
}) => {
  await page.goto("/");
  const text = page.getByRole("textbox", { name: "Text Block" }).first();
  const html = page.getByLabel("The email as HTML");
  const status = page
    .getByRole("status")
    .filter({ hasText: /You've changed the email|This is the email/u });
  await expect(text).toBeVisible();

  await text.click();
  await page.keyboard.type("First edit. ");
  const exportAgain = page.getByRole("button", { name: "Export it again" });
  await expect(exportAgain).toBeVisible();

  // Hold the lazy MJML/renderer chunk so an edit can land while export is in flight.
  let holdChunk = true;
  const chunkPaused = deferred();
  const sawChunkRequest = deferred();
  await page.route("**/_astro/*.js", async (route) => {
    const response = await route.fetch();
    if (holdChunk) {
      holdChunk = false;
      sawChunkRequest.resolve();
      await chunkPaused.promise;
    }
    await route.fulfill({ response });
  });

  await exportAgain.click();
  await sawChunkRequest.promise;
  await expect(exportAgain).toHaveAttribute("aria-busy", "true");

  await text.click();
  await page.keyboard.type("Second edit. ");
  await expect(page.getByLabel("The email as JSON")).toContainText(
    "Second edit."
  );

  chunkPaused.resolve();
  await expect(html).toContainText("First edit.");
  await expect(html).not.toContainText("Second edit.");
  await expect(exportAgain).not.toHaveAttribute("aria-busy");
  await expect(status).toContainText(
    "You've changed the email since this export."
  );

  await exportAgain.click();
  await expect(html).toContainText("Second edit.");
  await expect(status).toContainText("This is the email as it is now.");
});

test("the landing page supports skip link, theme/swatch recoloring, package tabs, and Row layout demo", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const editor = page.locator("mailquilt-editor");
  await expect(
    page.getByRole("textbox", { name: "Text Block" }).first()
  ).toBeVisible();

  // Keyboard user can skip past the live editor to the swatch controls.
  const skip = page.getByRole("link", { name: "Skip past the editor" });
  await skip.focus();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Orange, to match this site" })
  ).toBeFocused();

  // Swatches recolor the editor's accent token.
  const swatch = (name: string) =>
    page
      .getByRole("group", { name: /recolored with theme tokens/u })
      .getByRole("button", { name });
  await swatch("Violet").click();
  await expect(swatch("Violet")).toHaveAttribute("aria-pressed", "true");
  await expect(swatch("Orange, to match this site")).toHaveAttribute(
    "aria-pressed",
    "false"
  );
  await expect
    .poll(() =>
      editor.evaluate((element) =>
        getComputedStyle(element).getPropertyValue("--mq-color-accent").trim()
      )
    )
    .toBe("#7c3aed");

  // Editor follows the site's light and dark theme.
  await expect(editor).toHaveAttribute("theme", "light");
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect(editor).toHaveAttribute("theme", "dark");
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });
  await expect(editor).toHaveAttribute("theme", "light");

  // Package switcher shows one package at a time with keyboard navigation.
  const panels = page.getByRole("tabpanel", {
    name: /^(?:\+4 more|editor|core|renderer)$/u,
  });
  await expect(panels).toHaveCount(1);
  await expect(panels).toContainText("@mailquilt/editor");
  await page.getByRole("tab", { name: "core" }).click();
  await expect(panels).toContainText("@mailquilt/core");
  await page.keyboard.press("ArrowDown");
  await expect(panels).toContainText("@mailquilt/core");
  await page.keyboard.press("ArrowUp");
  await expect(panels).toContainText("Optional packages");
  await page.keyboard.press("End");
  await expect(panels).toContainText("@mailquilt/renderer");

  // Row layout picker updates the live demo columns.
  const picker = page.getByRole("group", { name: "Row layout" });
  const columns = page.getByTestId("row-demo-column");
  await picker.getByRole("button", { name: "25, 25, 25, 25 percent" }).click();
  await expect(
    picker.getByRole("button", { name: "25, 25, 25, 25 percent" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    picker.getByRole("button", { name: "33, 67 percent" })
  ).toHaveAttribute("aria-pressed", "false");
  await expect(columns).toHaveText(["25", "25", "25", "25"]);
  await picker
    .getByRole("button", { exact: true, name: "100 percent" })
    .click();
  await expect(columns.first()).toHaveText("100");
  await expect(columns.nth(1)).toBeHidden();
});

test("the landing page's editor stays inside its frame as the email grows", async ({
  page,
}) => {
  await page.goto("/");
  const editor = page.locator("mailquilt-editor");
  const frame = page.locator("[data-home-editor]");
  await expect(editor.getByRole("textbox").first()).toBeVisible();

  // Enough empty Rows to make the email taller than the editor starts out.
  await editor.evaluate((element) => {
    const mailquilt = element as HTMLElement & {
      value: { rows: unknown[] } | undefined;
    };
    const email = mailquilt.value;
    if (email) {
      for (let added = 0; added < 4; added += 1) {
        email.rows.push({
          columns: [
            { blocks: [], id: `grown-${added}`, props: {}, width: 100 },
          ],
          id: `grown-row-${added}`,
          props: {},
        });
      }
      mailquilt.value = { ...email };
    }
  });

  // The editor grows inside the capped home showcase frame and scrolls without overflowing it.
  await expect
    .poll(() => editor.evaluate((element) => element.clientHeight))
    .toBeGreaterThan(EDITOR_MIN_HEIGHT);
  const outer = await boxOf(frame);
  expect(outer.height).toBeLessThanOrEqual(681);
  const { clientHeight, scrollHeight } = await frame.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(scrollHeight).toBeGreaterThan(clientHeight);
});

test("the landing page's editor starts when arriving from another page", async ({
  page,
}) => {
  await page.goto("/why");

  // The logo links home, and Blume swaps the page in without a reload.
  await page
    .getByRole("banner")
    .getByRole("link", { exact: true, name: "Mailquilt" })
    .click();

  await expect(
    page.getByRole("textbox", { name: "Text Block" }).first()
  ).toBeVisible();
});

test("in a narrow window, the landing page shows a picture and starts the live editor when widened", async ({
  page,
}) => {
  await page.setViewportSize({ height: 800, width: 390 });
  await page.goto("/");
  // The page decides whether to start the editor in the same step that marks
  // its stage as started, so wait for that mark before checking it didn't.
  await expect(page.locator("[data-home-editor]")).toHaveAttribute(
    "data-started",
    "true"
  );

  await expect(
    page.getByRole("img", { name: /Mailquilt Editor/u })
  ).toBeVisible();
  await expect(page.locator("mailquilt-editor")).toHaveCount(0);
  await expect(
    page.getByText(/^This is the editor, one of the \w+ packages/u)
  ).toBeHidden();
  const phoneNote = page.getByTestId("home-phone-note");
  await expect(phoneNote).toBeVisible();
  await expect(phoneNote).not.toContainText("needs more room");
  await expect(
    phoneNote.getByRole("link", { name: "Playground" })
  ).toHaveAttribute("href", "/playground");

  await page.setViewportSize({ height: 800, width: 1280 });
  await expect(page.locator("[data-home-editor]")).toHaveAttribute(
    "data-live",
    "true"
  );
  await expect(page.locator("mailquilt-editor")).toBeVisible();
});

test("narrowing a live landing editor keeps its edits and hides the picture notes", async ({
  page,
}) => {
  await page.setViewportSize({ height: 800, width: 1280 });
  await page.goto("/");
  const text = page.getByRole("textbox", { name: "Text Block" }).first();
  await expect(text).toBeVisible();

  await text.click();
  await page.keyboard.type("Still live below 44rem. ");
  await expect(page.getByLabel("The email as JSON")).toContainText(
    "Still live below 44rem."
  );

  await page.setViewportSize({ height: 800, width: 390 });
  await expect(page.locator("mailquilt-editor")).toBeVisible();
  await expect(page.getByTestId("home-phone-note")).toBeHidden();
  await expect(
    page.getByText("which starts here once the page has loaded", {
      exact: false,
    })
  ).toBeHidden();
  await expect(
    page.getByText("Turn on JavaScript to try it here", { exact: false })
  ).toBeHidden();
  const violet = page
    .getByRole("group", { name: /recolored with theme tokens/u })
    .getByRole("button", { name: "Violet" });
  await expect(violet).toBeVisible();
  await violet.click();
  await expect(violet).toHaveAttribute("aria-pressed", "true");

  await page.setViewportSize({ height: 800, width: 1280 });
  await expect(page.getByLabel("The email as JSON")).toContainText(
    "Still live below 44rem."
  );
});

test("the landing page shows only the default package before its script runs", async ({
  page,
}) => {
  const paused = deferred();
  const scriptRequested = deferred();
  await page.route("**/_astro/index.astro*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes("data-home-packages")) {
      scriptRequested.resolve();
      await paused.promise;
    }
    await route.fulfill({ body, response });
  });

  const navigation = page.goto("/");
  await scriptRequested.promise;
  await expect(
    page.getByRole("heading", { name: "@mailquilt/editor" })
  ).toBeVisible();
  for (const name of [
    "Optional packages",
    "@mailquilt/core",
    "@mailquilt/renderer",
  ]) {
    await expect(page.getByRole("heading", { name })).toBeHidden();
  }

  paused.resolve();
  await navigation;
  await page.unroute("**/_astro/index.astro*.js");
  await expect(page.getByRole("tabpanel", { name: "editor" })).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the landing page renders package summaries, picture fallback, and omits script-only controls", async ({
    page,
  }) => {
    await page.goto("/");

    for (const name of [
      "Optional packages",
      "@mailquilt/editor",
      "@mailquilt/core",
      "@mailquilt/renderer",
    ]) {
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByRole("tabpanel")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copy" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Row layout" })).toBeHidden();
    for (const id of ["more", "editor", "core", "renderer"]) {
      await expect(page.locator(`#package-${id}`)).not.toHaveAttribute(
        "tabindex"
      );
    }
    await expect(
      page.getByText("This is a picture of the editor. Turn on JavaScript", {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      page.getByText("starts here once the page has loaded", { exact: false })
    ).toBeHidden();
  });
});

test("the built site sets its security headers, beside Blume's own", async () => {
  // Cloudflare reads these from the file. The server the tests use doesn't.
  const headers = await readFile(new URL("../dist/_headers", import.meta.url), {
    encoding: "utf-8",
  });

  expect(headers).toContain("Content-Type: text/markdown; charset=utf-8");
  for (const header of [
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Content-Security-Policy: frame-ancestors",
  ]) {
    expect(headers).toMatch(
      new RegExp(`^/\\*\\n(?:  .+\\n)*  ${header}`, "mu")
    );
  }
});

test("the sitemap lists /templates and all Starter email pages and omits removed /examples pages", async ({
  request,
}) => {
  const response = await request.get("/sitemap.xml");
  const sitemap = await response.text();

  expect(sitemap).toContain("/templates</loc>");
  expect(sitemap).toContain("/templates/password-reset</loc>");
  const starterUrls = sitemap.match(/\/templates\/[a-z0-9-]+<\/loc>/gu) ?? [];
  expect(starterUrls).toHaveLength(24);
  expect(sitemap).not.toContain("/examples");
});

test("legacy /examples URLs 301-redirect to /templates", async ({
  page,
  request,
}) => {
  const redirects = await readFile(
    new URL("../dist/_redirects", import.meta.url),
    "utf-8"
  );
  for (const legacyPath of [
    "/examples",
    "/examples/welcome",
    "/examples/receipt",
    "/examples/product-update",
  ]) {
    expect(redirects).toContain(`${legacyPath} /templates 301`);
    const response = await request.get(legacyPath, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toBe("/templates");
  }

  await page.goto("/examples/receipt");
  await expect(page).toHaveURL(/\/templates$/u);
});

test("the document format reference's example is an email core loads", async ({
  page,
}) => {
  await page.goto("/docs/document-format");
  const example = await page
    .getByTestId("example-email")
    .locator("pre code")
    .textContent();

  const loaded = loadBlocksDocument(JSON.parse(example ?? ""));

  expect(loaded).toMatchObject({ ok: true });
  const used = new Set(
    loaded.ok
      ? loaded.document.rows.flatMap(({ columns }) =>
          columns.flatMap(({ blocks }) => blocks.map(({ type }) => type))
        )
      : []
  );
  // So a new type of Block fails here until the example has one.
  expect(used).toStrictEqual(new Set(BLOCK_TYPES.map(({ type }) => type)));
});

test("the site serves the format's JSON Schema, and every older version's from 4 on", async ({
  request,
}) => {
  const current = await request.get(new URL(schema.$id).pathname);

  expect(current.ok()).toBe(true);
  expect(await current.json()).toStrictEqual(schema);
  // An address a host's settings point at keeps working after a new version.
  const older = Array.from(
    { length: schema.properties.version.const - FIRST_SCHEMA_VERSION },
    (_, index) => `/schema/v${FIRST_SCHEMA_VERSION + index}.json`
  );
  const statuses = await Promise.all(
    older.map(async (path) => {
      const response = await request.get(path);
      return { path, status: response.status() };
    })
  );
  expect(statuses.filter(({ status }) => status >= 400)).toStrictEqual([]);
});

/** A path to a page rather than a file, without a trailing slash. */
const pagePath = (path: string) =>
  /\.\w+$/u.test(path) ? undefined : path.replace(/(?<=.)\/$/u, "");

/** How many tabs the link test keeps open at once. */
const TABS = 6;

/** Runs `each` on every item, `TABS` at a time, and keeps the results in order. */
const fewAtATime = async <Item, Result>(
  items: Item[],
  each: (item: Item) => Promise<Result>
) => {
  const results: Result[] = [];
  let next = 0;
  const work = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await each(items[index] as Item);
    }
  };
  await Promise.all(Array.from({ length: TABS }, work));
  return results;
};

test("every page's links and assets resolve", async ({
  baseURL,
  context,
  request,
}) => {
  // It opens every page in a tab of its own, which can exceed 30s on cold CI.
  test.slow();
  const { origin } = new URL(baseURL as string);
  const failedAssets: string[] = [];
  context.on("response", (response) => {
    const url = new URL(response.url());
    if (url.origin === origin && response.status() >= 400) {
      failedAssets.push(`${response.status()} ${url.pathname}`);
    }
  });

  /** Every link to a place in a page, which has to be there. */
  const anchors = new Set<string>();
  /** Collected `[id]` targets per visited page so anchor checks need no second pass. */
  const pageIds = new Map<string, Set<string>>();
  const externalWithoutRel: string[] = [];

  /** Opens a page in a tab of its own, records its element IDs, and returns internal paths. */
  const linksFrom = async (pageUrl: string) => {
    const tab = await context.newPage();
    await tab.goto(pageUrl);
    const { ids, links } = await tab.evaluate(() => ({
      ids: [...document.querySelectorAll("[id]")].map((el) => el.id),
      links: [...document.querySelectorAll("a[href]")].map((element) => {
        const anchor = element as HTMLAnchorElement;
        return {
          href: anchor.href,
          inSiteChrome:
            anchor.closest(
              '[data-testid="site-page"], [data-testid="site-footer"]'
            ) !== null,
          rel: anchor.rel,
        };
      }),
    }));
    await tab.close();
    pageIds.set(pagePath(pageUrl) ?? pageUrl, new Set(ids));
    for (const { href, inSiteChrome, rel } of links) {
      const url = new URL(href);
      if (
        inSiteChrome &&
        url.origin !== origin &&
        (url.protocol === "https:" || url.protocol === "http:")
      ) {
        const tokens = new Set(rel.toLowerCase().split(/\s+/u));
        if (!(tokens.has("noopener") && tokens.has("noreferrer"))) {
          externalWithoutRel.push(`${pageUrl} -> ${href} (rel="${rel}")`);
        }
      }
    }
    const here = links
      .map(({ href }) => new URL(href))
      .filter((url) => url.origin === origin);
    for (const url of here) {
      if (url.hash) {
        anchors.add(`${url.pathname}${url.hash}`);
      }
    }
    return here.map((url) => url.pathname);
  };

  // From the landing page and the docs, every page each one links to is
  // opened in turn, until a round finds no page that hasn't been.
  const pages = new Set<string>();
  const linked = new Set<string>();
  let round = ["/", "/docs"];
  while (round.length > 0) {
    for (const path of round) {
      pages.add(path);
    }
    const fromRound = await fewAtATime(round, linksFrom);
    const found = fromRound.flat();
    for (const path of found) {
      linked.add(path);
    }
    round = [...new Set(found.flatMap((path) => pagePath(path) ?? []))].filter(
      (path) => !pages.has(path)
    );
  }
  const statuses = await Promise.all(
    [...linked].map(async (path) => {
      const response = await request.get(path);
      return { path, status: response.status() };
    })
  );

  expect(statuses.filter(({ status }) => status >= 400)).toStrictEqual([]);
  expect(failedAssets).toStrictEqual([]);
  expect(externalWithoutRel).toStrictEqual([]);
  const missingAnchors: string[] = [];
  for (const anchor of anchors) {
    const hashIndex = anchor.indexOf("#");
    const rawPath = anchor.slice(0, hashIndex) || "/";
    const targetPath = pagePath(rawPath);
    const id = decodeURIComponent(anchor.slice(hashIndex + 1));
    const knownIds = targetPath ? pageIds.get(targetPath) : undefined;
    if (knownIds) {
      if (!knownIds.has(id)) {
        missingAnchors.push(anchor);
      }
    } else {
      const tab = await context.newPage();
      await tab.goto(anchor);
      const found = await tab.evaluate(
        (each) => document.querySelector(`#${CSS.escape(each)}`) !== null,
        id
      );
      await tab.close();
      if (!found) {
        missingAnchors.push(anchor);
      }
    }
  }
  expect(missingAnchors).toStrictEqual([]);
  expect(anchors.size).toBeGreaterThan(0);
  // So a crawl that finds nothing can't pass, or stops a page short.
  expect([...pages]).toStrictEqual(
    expect.arrayContaining([
      "/docs",
      "/docs/quick-start",
      "/docs/shell",
      "/docs/packages",
      "/docs/theme-tokens",
      "/docs/keyboard",
      "/docs/render-on-a-server",
      "/docs/change-emails-in-code",
      "/docs/document-format",
      "/docs/email-clients",
      "/playground",
      "/templates",
      "/templates/password-reset",
      "/compare",
      "/compare/unlayer",
      "/convert",
      "/why",
    ])
  );
});

const collapse = (text: string) =>
  text
    .replaceAll(/\s+/gu, " ")
    .replaceAll("( ", "(")
    .replaceAll(" )", ")")
    .replaceAll(/\s*,\s*/gu, ", ")
    .replaceAll(
      /#(?<r>[\da-f])(?<g>[\da-f])(?<b>[\da-f])\b/giu,
      "#$<r>$<r>$<g>$<g>$<b>$<b>"
    )
    .trim();

test("the theme tokens page lists every token, with its default and its dark value", async ({
  page,
}) => {
  await page.goto("/playground");
  await expect(
    page.getByRole("textbox", { name: "Text Block" }).first()
  ).toBeVisible();
  /**
   * The editor's own tokens, from its stylesheet: name, then default, then the
   * dark theme's value if it has one.
   */
  const tokens = await page.locator("mailquilt-editor").evaluate((host) => {
    const root = host.shadowRoot as ShadowRoot;
    const sheets = [
      ...root.adoptedStyleSheets,
      ...[...root.querySelectorAll("style")].flatMap(({ sheet }) =>
        sheet ? [sheet] : []
      ),
    ];
    const rules = sheets.flatMap((sheet) =>
      [...sheet.cssRules].filter((rule) => rule instanceof CSSStyleRule)
    );
    const tokensOf = (selector: string) =>
      new Map(
        rules
          .filter((rule) => rule.selectorText === selector)
          .flatMap((rule) =>
            [...rule.style]
              .filter((name) => name.startsWith("--mq-"))
              .map((name) => [name, rule.style.getPropertyValue(name)] as const)
          )
      );
    const dark = tokensOf(':host([theme="dark"])');
    return [...tokensOf(":host")].map(([name, value]) => ({
      dark: dark.get(name),
      name,
      value,
    }));
  });

  await page.goto("/docs/theme-tokens");
  const rows = page.getByRole("main").getByRole("row");

  // So a stylesheet the test can't read can't pass.
  expect(tokens.length).toBeGreaterThan(20);
  expect(tokens.filter(({ dark }) => dark).length).toBeGreaterThan(15);
  for (const { dark, name, value } of tokens) {
    const row = rows.filter({
      has: page.getByRole("cell", { exact: true, name }),
    });
    await expect(row).toHaveCount(1);
    const cells = row.getByRole("cell");
    expect(collapse((await cells.nth(1).textContent()) ?? "")).toBe(
      collapse(value)
    );
    if (dark) {
      expect(collapse((await cells.nth(2).textContent()) ?? "")).toBe(
        collapse(dark)
      );
    }
  }
  // And each table's header row.
  await expect(rows).toHaveCount(
    tokens.length + (await page.getByRole("main").getByRole("table").count())
  );
});

test("an address the site doesn't have gets its own not-found page", async ({
  page,
}) => {
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Nothing has been dropped here.",
    })
  ).toBeVisible();
});

test("a template's downloads are its email, as JSON core loads and as HTML", async ({
  page,
}) => {
  await page.goto("/templates#starter-welcome-email");
  await expect(page.locator("[data-desk-title]")).toHaveText("Welcome");
  const download = async (name: string) => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name }).click(),
    ]);
    const text = await readFile(await file.path(), { encoding: "utf-8" });
    return { name: file.suggestedFilename(), text };
  };

  const json = await download("Download the JSON");
  const html = await download("Download the HTML");

  expect(json.name).toBe("welcome-email.json");
  expect(loadDocument(JSON.parse(json.text))).toMatchObject({ ok: true });
  expect(html.name).toBe("welcome-email.html");
  // The export itself, with its Merge Tags still to fill, not the preview.
  expect(html.text).toMatch(/^<!doctype html>/iu);
  expect(html.text).toContain("{{company_name}}");
});

/** Stands in for the system's clipboard, which tests running at once share. */
const stubClipboard = (page: Page, refuse: boolean) =>
  page.addInitScript((refusing) => {
    const copied: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text: string) => {
          if (refusing) {
            return Promise.reject(new DOMException("", "NotAllowedError"));
          }
          copied.push(text);
          return Promise.resolve();
        },
      },
    });
    Object.defineProperty(window, "copied", { value: copied });
  }, refuse);

const copyButton = (page: Page) =>
  page
    .getByRole("tabpanel", { name: "editor" })
    .getByRole("button", { name: "Copy" });

test("the landing page copies a package's install command and resets the two-second timer on repeat click", async ({
  page,
}) => {
  await stubClipboard(page, false);
  await page.goto("/");
  const panel = page.getByRole("tabpanel", { name: "editor" });
  const button = panel.getByRole("button");
  const status = panel.getByRole("status");
  await expect(button).toBeVisible();
  await page.clock.install();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);

  await button.click();
  await expect(button).toHaveText("Copied");
  // A screen reader hears it from the status region, not the button.
  await expect(status).toHaveText("Copied");
  const copied = await page.evaluate(
    () => (window as unknown as { copied: string[] }).copied
  );
  expect(copied).toStrictEqual(["npm install @mailquilt/editor"]);

  await page.clock.runFor(1500);
  await button.click();
  await page.clock.runFor(600);

  // Past the first 2s deadline, the second press's window is still active.
  await expect(button).toHaveText("Copied");
  await expect(status).toHaveText("Copied");

  await page.clock.runFor(1500);
  await expect(button).toHaveText("Copy");
  await expect(status).toHaveText("");
});

test("the landing page says when the browser refuses to copy", async ({
  page,
}) => {
  await stubClipboard(page, true);
  await page.goto("/");

  await copyButton(page).click();

  await expect(
    page.getByRole("tabpanel", { name: "editor" }).getByRole("button")
  ).toHaveText("Couldn't copy");
});

test("in the dark theme, the footer shows the logo drawn for it", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/why");
  const home = page.getByRole("link", { name: "Mailquilt Editor home" });

  await expect(home.getByTestId("logo-dark")).toBeVisible();
  await expect(home.getByTestId("logo-light")).toBeHidden();
});

test("the sizes and accent the site states are the editor's own", async ({
  page,
}) => {
  await page.goto("/playground");
  const shell = page.locator("mailquilt-shell");
  await expect(
    shell.getByRole("textbox", { name: "Text Block" }).first()
  ).toBeVisible();
  // An editor of its own, without the Playground's theme, given its email.
  await page.evaluate(() => {
    const bare = document.createElement("mailquilt-editor");
    bare.dataset.testid = "bare-editor";
    const full = document.querySelector("mailquilt-shell")?.value;
    if (full && full.kind !== "html") {
      bare.value = { ...full, rows: full.rows.slice(1, 2) };
    }
    document.body.append(bare);
  });
  const bare = page.getByTestId("bare-editor");
  // Only the desktop top bar has Redo, which the phone's has in its menu.
  const redo = bare.getByRole("button", { exact: true, name: "Redo" });
  const setWidth = (width: number) =>
    bare.evaluate((element, px) => {
      (element as HTMLElement).style.width = `${px}px`;
    }, width);

  await setWidth(EDITOR_PHONE_WIDTH - 1);
  await expect(redo).toBeHidden();
  await setWidth(EDITOR_PHONE_WIDTH);
  await expect(redo).toBeVisible();

  // Wide enough for the short starter email and its controls: with Email style
  // hidden so the Inspector fits inside the floor, EDITOR_MIN_HEIGHT sets the height.
  await setWidth(1200);
  await bare.evaluate((element) => {
    (element as HTMLElement & { hideEmailStyle?: boolean }).hideEmailStyle =
      true;
  });
  await expect
    .poll(() => bare.evaluate((element) => element.clientHeight))
    .toBe(EDITOR_MIN_HEIGHT);
  const accent = await bare.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      accent: style.getPropertyValue("--mq-color-accent").trim(),
      strong: style.getPropertyValue("--mq-color-accent-strong").trim(),
    };
  });
  expect({
    accent: collapse(accent.accent),
    strong: collapse(accent.strong),
  }).toStrictEqual(DEFAULT_ACCENT);
});

const SANDBOX_SRCDOC_MSG =
  "Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed and the 'allow-scripts' permission is not set.";

/**
 * Playwright's trace snapshotter injects a script into every frame, which
 * Chromium logs as a sandbox error on `about:srcdoc` even when the iframe has
 * zero scripts. Detect when trace snapshots are active for the current run so
 * `--trace=off` runs enforce unfiltered zero console errors.
 */
const hasTraceSnapshots = (testInfo: TestInfo): boolean => {
  const { trace } = testInfo.project.use;
  if (!trace || trace === "off") {
    return false;
  }
  const mode = typeof trace === "string" ? trace : trace.mode;
  const snapshots =
    typeof trace === "string" ? true : trace.snapshots !== false;
  if (!snapshots || mode === "off") {
    return false;
  }
  if (mode === "retain-on-first-failure") {
    return testInfo.retry === 0;
  }
  if (mode === "on-first-retry") {
    return testInfo.retry === 1;
  }
  if (mode === "on-all-retries") {
    return testInfo.retry > 0;
  }
  return true;
};

const countPreviewScripts = (frame: ReturnType<Page["locator"]>) =>
  frame.evaluate((el) => {
    const doc = (el as HTMLIFrameElement).contentDocument;
    if (!doc) {
      return -1;
    }
    const inlineHandlers = [...doc.querySelectorAll("*")].filter((node) =>
      [...node.attributes].some((attr) =>
        attr.name.toLowerCase().startsWith("on")
      )
    ).length;
    return doc.querySelectorAll("script").length + inlineHandlers;
  });

test("templates Specimen Bench switches collections, filters, navigates by keyboard, and proofs widths", async ({
  page,
}, testInfo) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const previewHtmlRequests: string[] = [];
  const traceSnapshots = hasTraceSnapshots(testInfo);
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() !== "error") {
      return;
    }
    if (
      traceSnapshots &&
      msg.text() === SANDBOX_SRCDOC_MSG &&
      msg.location().url === "about:srcdoc"
    ) {
      return;
    }
    consoleErrors.push(msg.text());
  });
  page.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (
      pathname.startsWith("/template-assets/") &&
      pathname.endsWith(".html")
    ) {
      previewHtmlRequests.push(pathname);
    }
  });

  await page.goto("/templates");

  const frame = page.locator("[data-desk-frame]");
  await expect(frame).not.toHaveAttribute("src");
  await expect(frame).toHaveAttribute(
    "data-preview-url",
    /\/template-assets\/starters\/.*\.preview\.txt$/u
  );
  await expect(frame).toHaveAttribute("srcdoc", /<!doctype html>/iu);
  expect(await countPreviewScripts(frame)).toBe(0);

  const visibleItems = page.locator("[data-bench-item]:visible");
  await expect(visibleItems).toHaveCount(24);
  await expect(page.locator("[data-bench-status]")).toHaveText("24 / 24");
  await expect(page.locator("[data-desk-counter]")).toHaveText("1 / 24");

  // Keyboard ArrowDown steps straight to the second specimen with zero modal.
  const firstTitle = await page.locator("[data-desk-title]").textContent();
  await visibleItems.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("[data-desk-counter]")).toHaveText("2 / 24");
  await expect(page.locator("[data-desk-title]")).not.toHaveText(
    firstTitle ?? ""
  );

  // Filter Starter emails by search query, hit the dashed empty slot, then clear.
  const search = page.getByRole("searchbox", { name: "Filter templates" });
  await search.fill("receipt");
  await expect(visibleItems).toHaveCount(2);
  await search.fill("zzz-no-such-template");
  await expect(visibleItems).toHaveCount(0);
  await expect(page.getByText("No matching templates")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(visibleItems).toHaveCount(24);
  await expect(search).toBeFocused();

  // Verify hydrated Structure schematic bars actually have non-zero rendered height.
  const barHeight = await page
    .locator("[data-desk-shape-diagram] > span > span")
    .first()
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(barHeight).toBeGreaterThan(0);

  // Toggle Phone 375px proof width.
  const phoneBtn = page.getByRole("button", { name: "Phone 375px" });
  await phoneBtn.click();
  await expect(phoneBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-desk-slot]")).toHaveAttribute(
    "data-width",
    "phone"
  );

  // Switch collection to Saved Rows.
  await page.getByRole("tab", { name: /Saved Rows/u }).click();
  await expect(visibleItems).toHaveCount(20);
  await expect(page.locator("[data-bench-status]")).toHaveText("20 / 20");
  await expect(frame).not.toHaveAttribute("src");
  await expect(frame).toHaveAttribute(
    "data-preview-url",
    /\/template-assets\/rows\/.*\.preview\.txt$/u
  );
  await expect(frame).toHaveAttribute("srcdoc", /<!doctype html>/iu);
  expect(await countPreviewScripts(frame)).toBe(0);
  expect(previewHtmlRequests).toStrictEqual([]);
  expect(pageErrors).toStrictEqual([]);
  expect(consoleErrors).toStrictEqual([]);
});

test("templates Specimen Bench cancels stale preview fetches when returning to a loaded specimen", async ({
  page,
}) => {
  await page.goto("/templates");

  const frame = page.locator("[data-desk-frame]");
  const slot = page.locator("[data-desk-slot]");
  const initialUrl = await frame.getAttribute("data-preview-url");
  const rawTitle = await page.locator("[data-desk-title]").textContent();
  const initialTitle = rawTitle?.trim() ?? "";
  expect(initialUrl).toMatch(/\/template-assets\/starters\/.*\.preview\.txt$/u);

  const fetchStarted = deferred();
  const releaseFetch = deferred();
  let heldUrl: string | undefined;

  await page.route("**/template-assets/**/*.preview.txt", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!heldUrl) {
      heldUrl = new URL(route.request().url()).pathname;
      fetchStarted.resolve();
      await releaseFetch.promise;
    }
    await route.fulfill({ body, response });
  });

  // Switch A -> uncached B (held past the 150ms loading delay), then back B -> A.
  await page.getByRole("button", { name: "Next template" }).click();
  await fetchStarted.promise;
  expect(heldUrl).toBeDefined();
  expect(heldUrl).not.toBe(initialUrl);
  await expect(slot).toHaveAttribute("data-loading", "true");

  await page.getByRole("button", { name: "Previous template" }).click();
  await expect(page.locator("[data-desk-title]")).toHaveText(
    initialTitle ?? ""
  );
  await expect(slot).not.toHaveAttribute("data-loading");

  // Release B's held response and confirm it cannot overwrite A or re-trigger loading.
  releaseFetch.resolve();
  await page.waitForTimeout(250);
  await expect(frame).toHaveAttribute("data-preview-url", initialUrl ?? "");
  await expect(slot).not.toHaveAttribute("data-loading");
});

const DETAIL_WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
];

test("starter email detail page proofs widths, copies snippet, hands off to Playground, and has zero errors or overflow", async ({
  page,
}, testInfo) => {
  await stubClipboard(page, false);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const previewHtmlRequests: string[] = [];
  const traceSnapshots = hasTraceSnapshots(testInfo);

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() !== "error") {
      return;
    }
    if (
      traceSnapshots &&
      msg.text() === SANDBOX_SRCDOC_MSG &&
      msg.location().url === "about:srcdoc"
    ) {
      return;
    }
    consoleErrors.push(msg.text());
  });
  page.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (pathname.endsWith(".preview.html")) {
      previewHtmlRequests.push(pathname);
    }
  });

  await page.setViewportSize({ height: 900, width: 1440 });
  await page.goto("/templates/password-reset");

  await expect(
    page.getByRole("heading", { level: 1, name: "Password reset" })
  ).toBeVisible();

  const frame = page.locator("iframe[data-tpl-frame]");
  await expect(frame).not.toHaveAttribute("src");
  await expect(frame).toHaveAttribute("srcdoc", /<!doctype html>/iu);
  expect(await countPreviewScripts(frame)).toBe(0);

  // Width toggle switches Desktop 600px <-> Phone 375px and updates aria-pressed.
  const desktopBtn = page.getByRole("button", { name: "Desktop 600px" });
  const phoneBtn = page.getByRole("button", { name: "Phone 375px" });
  const slot = page.locator("[data-tpl-slot]");
  await expect(desktopBtn).toHaveAttribute("aria-pressed", "true");
  await expect(phoneBtn).toHaveAttribute("aria-pressed", "false");
  await expect(slot).toHaveAttribute("data-width", "desktop");

  await phoneBtn.click();
  await expect(phoneBtn).toHaveAttribute("aria-pressed", "true");
  await expect(desktopBtn).toHaveAttribute("aria-pressed", "false");
  await expect(slot).toHaveAttribute("data-width", "phone");
  await expect(page.locator("[data-tpl-live]")).toContainText("Phone 375px");

  await desktopBtn.click();
  await expect(desktopBtn).toHaveAttribute("aria-pressed", "true");
  await expect(slot).toHaveAttribute("data-width", "desktop");

  // Copy button copies the renderEmail(passwordReset.email) snippet.
  const copyBtn = page.locator("[data-tpl-copy]");
  await copyBtn.click();
  await expect(copyBtn).toHaveText("Copied");
  const copied = await page.evaluate(
    () => (window as unknown as { copied: string[] }).copied
  );
  expect(copied).toHaveLength(1);
  expect(copied[0]).toContain("passwordReset.email");

  // Zero horizontal overflow on desktop and phone widths.
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ height: 844, width });
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(
      0
    );
  }

  // Edit in Playground stages the JSON via sessionStorage and opens it in /playground.
  await page.setViewportSize({ height: 900, width: 1440 });
  await page.getByRole("button", { name: "Edit in Playground" }).click();
  await page.waitForURL(/\/playground$/u);
  const shell = page.locator("mailquilt-shell");
  await expect(shell.getByText("Reset your password").first()).toBeVisible();
  const remaining = await page.evaluate(
    (key) => sessionStorage.getItem(key),
    PLAYGROUND_HANDOFF_KEY
  );
  expect(remaining).toBeNull();

  expect(previewHtmlRequests).toStrictEqual([]);
  expect(pageErrors).toStrictEqual([]);
  expect(consoleErrors).toStrictEqual([]);
});

test("starter email detail page passes axe-core WCAG 2.2 AA in light and dark themes on desktop and phone", async ({
  page,
}) => {
  const cases: { height: number; theme: "dark" | "light"; width: number }[] = [
    { height: 900, theme: "light", width: 1440 },
    { height: 900, theme: "dark", width: 1440 },
    { height: 844, theme: "light", width: 390 },
    { height: 844, theme: "dark", width: 390 },
  ];

  for (const { height, theme, width } of cases) {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ height, width });
    await page.goto("/templates/password-reset");
    await page.evaluate((mode) => {
      document.documentElement.dataset.theme = mode;
    }, theme);
    await expect(page.locator("iframe[data-tpl-frame]")).toBeVisible();

    const { violations } = await new AxeBuilder({ page })
      .exclude("iframe")
      .setLegacyMode()
      .withTags(DETAIL_WCAG_TAGS)
      .analyze();
    expect(
      violations,
      `WCAG 2.2 AA violations on /templates/password-reset (${width}px ${theme})`
    ).toEqual([]);
  }
});

test("templates bench Starter rows are progressive links that preview in place and fit tabs at 1024px", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1024 });
  await page.goto("/templates");

  // Tabs must not clip "Saved Rows 20" at 1024px.
  const tabOverflow = await page.evaluate(() => {
    const tabs = document.querySelector<HTMLElement>(".bench-tabs");
    return tabs ? tabs.scrollWidth - tabs.clientWidth : -1;
  });
  expect(tabOverflow).toBeLessThanOrEqual(0);

  // Starter rows render real <a href="/templates/<slug>"> links that preview in place on plain click.
  const passwordRow = page.locator(
    'a.bench-row[data-bench-item="starter-password-reset"]'
  );
  await expect(passwordRow).toHaveAttribute(
    "href",
    /\/templates\/password-reset$/u
  );
  await passwordRow.click();
  await expect(page).toHaveURL(/\/templates#starter-password-reset$/u);
  await expect(page.locator("[data-desk-title]")).toHaveText("Password reset");
});

test("bespoke /changelog, /blog, and /blog/<slug> render cleanly with RSS links, zero overflow, and WCAG 2.2 AA", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  // /changelog lists all 14 real tagged releases with expandable earlier details.
  await page.setViewportSize({ height: 900, width: 1440 });
  await page.goto("/changelog");
  await expect(
    page.getByRole("heading", { level: 1, name: "Changelog" })
  ).toBeVisible();
  expect(await page.locator(".chg-entry, .chg-archive-row").count()).toBe(14);
  const firstArchive = page.locator(".chg-archive-details").first();
  await firstArchive.locator("summary").click();
  await expect(firstArchive).toHaveAttribute("open", "");

  // /blog index and article expose RSS alternate links and BlogPosting schema.
  await page.goto("/blog");
  await expect(
    page.getByRole("heading", { level: 1, name: "Engineering blog" })
  ).toBeVisible();
  expect(
    await page
      .locator('link[rel="alternate"][type="application/rss+xml"]')
      .count()
  ).toBe(2);

  await page.goto("/blog/direct-email-html-compiler-no-mjml");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Compiling Email HTML Directly Without MJML",
    })
  ).toBeVisible();
  const hasBlogPosting = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')].some(
      (node) => (node.textContent ?? "").includes('"BlogPosting"')
    )
  );
  expect(hasBlogPosting).toBe(true);

  const routes = [
    "/changelog",
    "/blog",
    "/blog/direct-email-html-compiler-no-mjml",
  ];
  const cases: { height: number; theme: "dark" | "light"; width: number }[] = [
    { height: 900, theme: "light", width: 1440 },
    { height: 900, theme: "dark", width: 1440 },
    { height: 844, theme: "light", width: 390 },
    { height: 844, theme: "dark", width: 390 },
  ];

  for (const route of routes) {
    for (const { height, theme, width } of cases) {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ height, width });
      await page.goto(route);
      await page.evaluate((mode) => {
        document.documentElement.dataset.theme = mode;
      }, theme);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      );
      expect(overflow, `overflow on ${route} (${width}px)`).toBeLessThanOrEqual(
        0
      );

      const { violations } = await new AxeBuilder({ page })
        .setLegacyMode()
        .withTags(DETAIL_WCAG_TAGS)
        .analyze();
      expect(
        violations,
        `WCAG 2.2 AA violations on ${route} (${width}px ${theme})`
      ).toEqual([]);
    }
  }

  expect(pageErrors).toStrictEqual([]);
  expect(consoleErrors).toStrictEqual([]);
});
