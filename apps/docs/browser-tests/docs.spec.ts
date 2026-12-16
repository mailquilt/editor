import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import nodePath from "node:path";

import { BLOCK_TYPES, loadBlocksDocument, loadDocument } from "@mailquilt/core";
import schema from "@mailquilt/core/schema.json" with { type: "json" };
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  DEFAULT_ACCENT,
  EDITOR_MIN_HEIGHT,
  EDITOR_PHONE_WIDTH,
} from "../site/editor-facts";
import { examples } from "../site/examples";
import { pageLastModified } from "../site/last-modified";
import { paintHtml, paintJson } from "../site/paint";
import { syncStarterEmails } from "../site/starter-emails";
import { PAGE_SCRIPT_ONLY, SAME_IN_EVERY_BROWSER } from "./chromium-only";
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
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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

test("a keyboard user can skip past the landing page's editor", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("textbox", { name: "Text Block" }).first()
  ).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip past the editor" });

  await skip.focus();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");

  await expect(
    page.getByRole("button", { name: "Orange, to match this site" })
  ).toBeFocused();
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

test("the landing page recolors its editor with the swatch chosen", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", PAGE_SCRIPT_ONLY);
  await page.goto("/");
  const editor = page.locator("mailquilt-editor");
  await expect(editor.getByRole("textbox").first()).toBeVisible();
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
});

test("each example shows its whole email, with nothing to scroll inside it", async ({
  page,
}) => {
  await page.goto("/examples");
  const frames = page.locator("iframe[data-example]");
  await expect(frames).toHaveCount(examples.length);

  const checkAllFit = async () => {
    for (let index = 0; index < examples.length; index += 1) {
      const frame = frames.nth(index);
      await frame.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          frame.evaluate((element) => {
            const iframe = element as HTMLIFrameElement;
            const root = iframe.contentDocument?.documentElement;
            return root && iframe.contentDocument?.URL === "about:srcdoc"
              ? Math.abs(root.scrollHeight - iframe.clientHeight)
              : Number.POSITIVE_INFINITY;
          })
        )
        .toBeLessThanOrEqual(1);
    }
  };

  await checkAllFit();
  await page.setViewportSize({ height: 800, width: 390 });
  await checkAllFit();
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

test("in a narrow window, the landing page shows a picture of the editor", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await page.setViewportSize({ height: 800, width: 390 });
  await page.goto("/");
  // The page decides whether to start the editor in the same step that marks
  // its stage as started, so wait for that mark before checking it didn't.
  await expect(page.locator("[data-home-editor]")).toHaveAttribute(
    "data-started",
    "true"
  );

  await expect(
    page.getByRole("img", { name: /Mailquilt editor/u })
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
});

test("widening a narrow landing page starts the live editor", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await page.setViewportSize({ height: 800, width: 390 });
  await page.goto("/");
  await expect(page.locator("[data-home-editor]")).toHaveAttribute(
    "data-started",
    "true"
  );
  await expect(page.locator("mailquilt-editor")).toHaveCount(0);

  await page.setViewportSize({ height: 800, width: 1280 });
  await expect(page.locator("[data-home-editor]")).toHaveAttribute(
    "data-live",
    "true"
  );
  await expect(page.locator("mailquilt-editor")).toBeVisible();
});

test("the landing page's editor follows the site's light and dark theme", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const editor = page.locator("mailquilt-editor");
  await expect(editor).toBeVisible();
  await expect(editor).toHaveAttribute("theme", "light");

  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect(editor).toHaveAttribute("theme", "dark");

  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });
  await expect(editor).toHaveAttribute("theme", "light");
});

test("narrowing a live landing editor keeps its edits and hides the picture notes", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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

test("the landing page shows one package at a time, chosen by its tab", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await page.goto("/");
  // The code beside it has tabs of its own.
  const panels = page.getByRole("tabpanel", {
    name: /^(?:\+5 more|editor|core|renderer)$/u,
  });

  await expect(panels).toHaveCount(1);
  await expect(panels).toContainText("@mailquilt/editor");

  await page.getByRole("tab", { name: "core" }).click();
  await expect(panels).toContainText("@mailquilt/core");
  // On the bottom row, down goes nowhere.
  await page.keyboard.press("ArrowDown");
  await expect(panels).toContainText("@mailquilt/core");
  await page.keyboard.press("ArrowUp");
  await expect(panels).toContainText("Optional packages");
  await page.keyboard.press("End");
  await expect(panels).toContainText("@mailquilt/renderer");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the landing page still says what every package is for", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
    await page.goto("/");

    for (const name of [
      "Optional packages",
      "@mailquilt/editor",
      "@mailquilt/core",
      "@mailquilt/renderer",
    ]) {
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
  });

  test("the landing page leaves out the controls and tab roles that need its script", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
    await page.goto("/");

    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByRole("tabpanel")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copy" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Row layout" })).toBeHidden();
    for (const id of ["more", "editor", "core", "renderer"]) {
      await expect(page.locator(`#package-${id}`)).not.toHaveAttribute(
        "tabindex"
      );
    }
  });

  test("the landing page says its editor is only a picture without promising startup", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
    await page.goto("/");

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

test("the built site sets its security headers, beside Blume's own", async ({
  browserName,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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

test("the sitemap lists each example's own page", async ({
  browserName,
  request,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  const response = await request.get("/sitemap.xml");
  const sitemap = await response.text();

  for (const { slug } of examples) {
    expect(sitemap).toContain(`/examples/${slug}</loc>`);
  }
});

test("the document format reference's example is an email core loads", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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
  browserName,
  request,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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
const TABS = 4;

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
  browserName,
  context,
  request,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  // It opens every page in a tab of its own, which ran past 30 seconds in CI.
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
  const externalWithoutRel: string[] = [];

  /** Opens a page in a tab of its own, and returns the paths it links to on this site. */
  const linksFrom = async (pageUrl: string) => {
    const tab = await context.newPage();
    await tab.goto(pageUrl);
    const links = await tab.locator("a[href]").evaluateAll((elements) =>
      elements.map((element) => {
        const anchor = element as HTMLAnchorElement;
        return {
          href: anchor.href,
          inSiteChrome:
            anchor.closest(
              '[data-testid="site-page"], [data-testid="site-footer"]'
            ) !== null,
          rel: anchor.rel,
        };
      })
    );
    await tab.close();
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
  const missingAnchors = await fewAtATime([...anchors], async (anchor) => {
    const tab = await context.newPage();
    await tab.goto(anchor);
    const id = decodeURIComponent(anchor.slice(anchor.indexOf("#") + 1));
    const found = await tab.evaluate(
      (each) => document.querySelector(`#${CSS.escape(each)}`) !== null,
      id
    );
    await tab.close();
    return found ? [] : [anchor];
  });
  expect(missingAnchors.flat()).toStrictEqual([]);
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
      "/examples",
      "/examples/receipt",
      "/compare",
      "/compare/unlayer",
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
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Nothing has been dropped here.",
    })
  ).toBeVisible();
});

test("an example's downloads are its email, as JSON core loads and as HTML", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await page.goto("/examples/receipt");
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

  expect(json.name).toBe("receipt.json");
  expect(loadDocument(JSON.parse(json.text))).toMatchObject({ ok: true });
  expect(html.name).toBe("receipt.html");
  // The export itself, with its Merge Tags still to fill, not the preview.
  expect(html.text).toMatch(/^<!doctype html>/iu);
  expect(html.text).toContain("{{order_id}}");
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

test("the landing page copies a package's install command", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await stubClipboard(page, false);
  await page.goto("/");

  await copyButton(page).click();

  await expect(
    page.getByRole("tabpanel", { name: "editor" }).getByRole("button")
  ).toHaveText("Copied");
  // A screen reader hears it from the status region, not the button.
  await expect(
    page.getByRole("tabpanel", { name: "editor" }).getByRole("status")
  ).toHaveText("Copied");
  const copied = await page.evaluate(
    () => (window as unknown as { copied: string[] }).copied
  );
  expect(copied).toStrictEqual(["npm install @mailquilt/editor"]);
});

test("the landing page says when the browser refuses to copy", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await stubClipboard(page, true);
  await page.goto("/");

  await copyButton(page).click();

  await expect(
    page.getByRole("tabpanel", { name: "editor" }).getByRole("button")
  ).toHaveText("Couldn't copy");
});

test("clicking Copy twice resets the two-second feedback timer", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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
  await expect(status).toHaveText("Copied");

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

test("the landing page's Row takes the layout chosen beside it", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", PAGE_SCRIPT_ONLY);
  await page.goto("/");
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
  // The others close to nothing.
  await expect(columns.nth(1)).toBeHidden();
});

test("in the dark theme, the footer shows the logo drawn for it", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/why");
  const home = page.getByRole("link", { name: "Mailquilt home" });

  await expect(home.getByTestId("logo-dark")).toBeVisible();
  await expect(home.getByTestId("logo-light")).toBeHidden();
});

test("the sizes and accent the site states are the editor's own", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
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

test("paintJson and paintHtml do not match unclosed merge tags across syntax spans", ({
  browserName,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  const paintedJson = paintJson({
    first: "hello {{open",
    second: "close}} world",
  });
  expect(paintedJson).not.toContain('<span class="t">');

  const paintedHtml = paintHtml("<p>{{open</p><p>close}}</p>");
  expect(paintedHtml).not.toContain('<span class="t">');
});

test("pageLastModified returns undefined in a git repository with no commits", async ({
  browserName,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  const dir = await mkdtemp(
    nodePath.join(os.tmpdir(), "mailquilt-empty-repo-")
  );
  const previous = process.cwd();
  try {
    execFileSync("git", ["init"], { cwd: dir });
    await mkdir(nodePath.join(dir, "apps", "docs", "pages"), {
      recursive: true,
    });
    await writeFile(
      nodePath.join(dir, "apps", "docs", "pages", "index.astro"),
      "---\n---\n"
    );
    process.chdir(dir);
    expect(pageLastModified("/")).toBeUndefined();
  } finally {
    process.chdir(previous);
    await rm(dir, { force: true, recursive: true });
  }
});

test("syncStarterEmails reports missing generated files as stale and recreates them", async ({
  browserName,
}) => {
  test.skip(browserName !== "chromium", SAME_IN_EVERY_BROWSER);
  const dir = await mkdtemp(nodePath.join(os.tmpdir(), "mailquilt-starters-"));
  try {
    await writeFile(
      nodePath.join(dir, "starter-email.js"),
      "export const starterEmail = { version: 4 };\n"
    );
    expect(
      syncStarterEmails({ check: true, quickStartDir: dir })
    ).toStrictEqual(["starter-email.ts"]);
    expect(
      syncStarterEmails({ check: false, quickStartDir: dir })
    ).toStrictEqual([]);
    expect(
      syncStarterEmails({ check: true, quickStartDir: dir })
    ).toStrictEqual([]);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
});

test("templates Specimen Bench switches collections, filters, navigates by keyboard, and proofs widths", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", PAGE_SCRIPT_ONLY);
  await page.goto("/templates");

  const visibleItems = page.locator("button[data-bench-item]:visible");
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
  await expect(page.locator("[data-desk-frame]")).toHaveAttribute(
    "src",
    /\/template-assets\/rows\//u
  );
});
