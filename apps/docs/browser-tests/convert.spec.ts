import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { loadDocument } from "@mailquilt/core";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { PLAYGROUND_HANDOFF_KEY } from "../site/playground-handoff";
import { boxOf } from "./helpers";

const CONVERT = "/convert";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const UNLAYER_WITH_UNSUPPORTED_BLOCK = JSON.stringify({
  body: {
    rows: [
      {
        cells: [1],
        columns: [
          {
            contents: [
              { type: "text", values: { text: "<p>Sale ends soon</p>" } },
              { type: "timer", values: {} },
            ],
          },
        ],
      },
    ],
    values: {},
  },
});

const waitForTransitions = (page: Page) =>
  page.evaluate(async () => {
    const finiteRunning = document.getAnimations().filter((animation) => {
      if (animation.playState !== "running") {
        return false;
      }
      const timing = animation.effect?.getComputedTiming();
      return (
        timing !== undefined &&
        timing.iterations !== Number.POSITIVE_INFINITY &&
        Number.isFinite(timing.endTime)
      );
    });
    await Promise.allSettled(
      finiteRunning.map((animation) => animation.finished)
    );
  });

const expectNoAxeViolations = async (page: Page, context: string) => {
  await waitForTransitions(page);
  const { violations } = await new AxeBuilder({ page })
    .exclude("iframe")
    .setLegacyMode()
    .withTags(WCAG_TAGS)
    .analyze();
  expect(violations, `WCAG 2.2 AA violations in ${context}`).toEqual([]);
};

test("opens directly to a live editor, converts an example, neutralizes preview links, switches pretty HTML/JSON tabs by keyboard, copies raw output, and downloads valid files", async ({
  page,
}) => {
  await page.goto(CONVERT);

  // Top header nav does not include Convert (stays at the 5 main sections).
  await expect(
    page.locator("[data-blume-header] nav").getByRole("link", {
      name: "Convert",
    })
  ).toHaveCount(0);

  // Source textarea is immediately ready on first paint with no overlay gate.
  const input = page.getByRole("textbox", {
    name: "Source email markup or JSON",
  });
  await expect(input).toBeVisible();

  const playgroundBtn = page.getByRole("button", {
    name: "Edit in Playground",
  });
  await expect(playgroundBtn).toBeDisabled();
  await expect(page.getByRole("tab", { name: "Preview" })).toBeDisabled();
  await expect(page.getByRole("tab", { name: "HTML" })).toBeDisabled();
  await expect(
    page.getByRole("tab", { name: "Format v7 JSON" })
  ).toBeDisabled();

  // Trigger an example from the keyboard — button stays visible and keeps focus.
  const sampleBtn = page.getByRole("button", { name: "Unlayer" });
  await sampleBtn.focus();
  await page.keyboard.press("Enter");
  await expect(sampleBtn).toBeFocused();
  await expect(sampleBtn).toHaveAttribute("data-active", "true");

  await expect(playgroundBtn).toBeEnabled();
  await expect(page.locator("[data-convert-input-meta]")).toContainText(
    "Unlayer JSON"
  );
  await expect(page.locator("[data-convert-verify-check]")).toHaveText(
    "0 Check Problems"
  );

  // Sandboxed preview iframe renders with no-referrer meta and neutralized links.
  const frame = page.locator("iframe[data-convert-frame]");
  await expect(frame).toBeVisible();
  await expect
    .poll(() =>
      frame.evaluate((el) => {
        const iframe = el as HTMLIFrameElement;
        const doc = iframe.contentDocument;
        const meta = doc?.querySelector('meta[name="referrer"]');
        const links = [...(doc?.querySelectorAll("a[href]") ?? [])];
        return {
          allBlankTarget:
            links.length > 0 &&
            links.every((link) => link.getAttribute("target") === "_blank"),
          hasBody: Boolean(
            doc?.body?.textContent?.includes("Receipt for Order")
          ),
          noReferrerMeta: meta?.getAttribute("content") === "no-referrer",
        };
      })
    )
    .toEqual({ allBlankTarget: true, hasBody: true, noReferrerMeta: true });
  const desktopBox = await boxOf(frame);
  expect(desktopBox.height).toBeGreaterThanOrEqual(300);

  // Toggle Phone 375px proof width on desktop.
  const phoneBtn = page.getByRole("button", { name: "375px" });
  await phoneBtn.click();
  await expect(phoneBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-convert-slot]")).toHaveAttribute(
    "data-width",
    "phone"
  );

  // Switch output tabs via keyboard arrows and verify pretty-printed multi-line HTML.
  const previewTab = page.getByRole("tab", { name: "Preview" });
  await previewTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "HTML" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  const htmlCode = await page.locator("[data-convert-code-pre]").textContent();
  expect(htmlCode).toContain("<!doctype html>");
  expect((htmlCode ?? "").split("\n").length).toBeGreaterThan(5);

  // Copy HTML copies raw exported HTML (not display-indented HTML) and Copy JSON copies valid v7 JSON.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) => {
          (window as unknown as Record<string, string>).__copiedText = text;
          return Promise.resolve();
        },
      },
    });
  });
  const copyBtn = page.locator("[data-convert-code-copy]");
  await expect(copyBtn).toHaveText("Copy HTML");
  await copyBtn.click();
  await expect(copyBtn).toHaveText("Copied");
  const copiedHtml = await page.evaluate(
    () => (window as unknown as Record<string, string>).__copiedText
  );
  expect(copiedHtml).toMatch(/^<!doctype html>/iu);
  expect(copiedHtml).not.toContain('meta name="referrer"');
  expect((copiedHtml ?? "").split("\n").length).toBeLessThan(5);

  await page.getByRole("tab", { name: "HTML" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Format v7 JSON" })
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-convert-code-pre]")).toContainText(
    '"version": 7'
  );
  await expect(copyBtn).toHaveText("Copy JSON");
  await copyBtn.click();
  await expect(copyBtn).toHaveText("Copied");
  const copiedJson = await page.evaluate(
    () => (window as unknown as Record<string, string>).__copiedText
  );
  expect(loadDocument(JSON.parse(copiedJson ?? ""))).toMatchObject({
    ok: true,
  });

  // Download JSON and HTML via the bottom bar and verify contents.
  const download = async (selector: string) => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(selector).click(),
    ]);
    const text = await readFile(await file.path(), { encoding: "utf-8" });
    return { name: file.suggestedFilename(), text };
  };

  const json = await download("[data-convert-dl-json]");
  expect(json.name).toBe("unlayer-receipt.json");
  expect(loadDocument(JSON.parse(json.text))).toMatchObject({ ok: true });

  const html = await download("[data-convert-dl-html]");
  expect(html.name).toBe("unlayer-receipt.html");
  expect(html.text).toMatch(/^<!doctype html>/iu);
  expect(html.text).toContain("{{order_id}}");
});

test("reports malformed JSON with aria-invalid, honors explicit Format override, shows import notes, and scrubs DOM + restores focus on Clear", async ({
  page,
}) => {
  await page.goto(CONVERT);

  const input = page.getByRole("textbox", {
    name: "Source email markup or JSON",
  });
  await input.fill('{"body": {"rows": [,]}}');
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("invalid-json");
  await expect(alert).toContainText(". Fix the JSON syntax error");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveAttribute("aria-describedby", "convert-error");
  await expect(
    page.getByRole("button", { name: "Edit in Playground" })
  ).toBeDisabled();

  // Explicit Format override: switching valid Unlayer JSON to Beefree must fail structure validation,
  // proving formatSelect actually re-runs conversion under the selected format.
  await page.getByRole("button", { name: "Unlayer" }).click();
  await expect(
    page.getByRole("button", { name: "Edit in Playground" })
  ).toBeEnabled();
  await page.locator("[data-convert-format]").selectOption("beefree");
  await expect(alert).toContainText("invalid-structure");
  await page.locator("[data-convert-format]").selectOption("auto");
  await expect(alert).toBeHidden();
  await expect(input).not.toHaveAttribute("aria-invalid", "true");

  // Paste an Unlayer payload with an unsupported block to verify import notes strip and live announcement.
  await input.fill(UNLAYER_WITH_UNSUPPORTED_BLOCK);
  await expect(alert).toBeHidden();
  await expect(page.locator("[data-convert-warnings]")).toBeVisible();
  await expect(page.locator("[data-convert-warn-list]")).toContainText(
    "unknown-block"
  );
  await expect(page.locator("[data-convert-live]")).toContainText(
    "1 import note"
  );

  // Clear scrubs the hidden iframe srcdoc and deliberately moves focus back to the live textarea (ADR 0011).
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(input).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Edit in Playground" })
  ).toBeDisabled();
  const frameSrcdoc = await page
    .locator("iframe[data-convert-frame]")
    .getAttribute("srcdoc");
  expect(frameSrcdoc).toBe("");
});

test("supports file upload, refuses >2 MB files while preserving existing input, and accepts drops onto a visible preview iframe", async ({
  page,
}) => {
  await page.goto(CONVERT);

  const fileInput = page.locator("[data-convert-file]");
  await fileInput.setInputFiles({
    buffer: Buffer.from(
      "<mjml><mj-body><mj-section><mj-column><mj-text>Uploaded MJML</mj-text></mj-column></mj-section></mj-body></mjml>",
      "utf-8"
    ),
    mimeType: "text/plain",
    name: "uploaded-welcome.mjml",
  });

  await expect(page.locator("[data-convert-input-meta]")).toContainText("MJML");
  await expect(
    page.getByRole("button", { name: "Edit in Playground" })
  ).toBeEnabled();

  // Wait for the preview iframe to render visibly.
  const frame = page.locator("iframe[data-convert-frame]");
  await expect
    .poll(() =>
      frame.evaluate((el) =>
        Boolean(
          (
            el as HTMLIFrameElement
          ).contentDocument?.body?.textContent?.includes("Uploaded MJML")
        )
      )
    )
    .toBe(true);

  // Refusing a >2 MB file reports the rounded-up size cleanly without destroying the loaded input.
  await fileInput.setInputFiles({
    buffer: Buffer.alloc(2 * 1024 * 1024 + 64, "a"),
    mimeType: "application/json",
    name: "huge-template.json",
  });
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("2.1 MB");
  await expect(page.locator("[data-convert-output-pane]")).not.toHaveAttribute(
    "aria-busy",
    "true"
  );
  const alertText = await alert.textContent();
  expect(alertText).not.toContain("`");
  await expect(page.locator("[data-convert-input]")).toHaveValue(
    /Uploaded MJML/u
  );

  // Dropping a new file directly inside the visible preview iframe converts instead of navigating away.
  await frame.evaluate((el) => {
    const doc = (el as HTMLIFrameElement).contentDocument;
    if (!doc) {
      throw new Error("Missing preview contentDocument");
    }
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [
          "<!doctype html><html><body><p>Dropped onto visible preview iframe</p></body></html>",
        ],
        "dropped.html",
        { type: "text/html" }
      )
    );
    doc.dispatchEvent(
      new DragEvent("drop", { bubbles: true, dataTransfer: dt })
    );
  });
  await expect(page).toHaveURL(/\/convert/u);
  await expect(page.locator("[data-convert-input-meta]")).toContainText("HTML");
  await expect(page.locator("[data-convert-input]")).toHaveValue(
    /Dropped onto visible preview iframe/u
  );
});

test("Edit in Playground hands off the converted email even when a saved Playground draft exists", async ({
  page,
}) => {
  await page.goto(CONVERT);
  await page.evaluate(() => {
    localStorage.setItem(
      "mailquilt:playground:email",
      JSON.stringify({
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "stale-text",
                    props: {
                      content: {
                        content: [
                          {
                            content: [
                              { text: "Old stale draft", type: "text" },
                            ],
                            type: "paragraph",
                          },
                        ],
                        type: "doc",
                      },
                    },
                    type: "text",
                  },
                ],
                id: "stale-col",
                props: {},
                width: 100,
              },
            ],
            id: "stale-row",
            props: {},
          },
        ],
        settings: { language: "en" },
        version: 7,
      })
    );
  });

  await page.getByRole("button", { name: "Unlayer" }).click();
  const playgroundBtn = page.getByRole("button", {
    name: "Edit in Playground",
  });
  await expect(playgroundBtn).toBeEnabled();
  await playgroundBtn.click();

  await page.waitForURL(/\/playground/u);
  const shell = page.locator("mailquilt-shell");
  await expect(
    shell.getByText("Receipt for Order #{{order_id}}").first()
  ).toBeVisible();

  // Handoff storage key was consumed and cleared.
  const remaining = await page.evaluate(
    (key) => sessionStorage.getItem(key),
    PLAYGROUND_HANDOFF_KEY
  );
  expect(remaining).toBeNull();
});

test("on 320px and 390px phones, /convert has zero overflow, single-row toolbar, unclipped tabs, >= 16px inputs, >= 24px download targets, and hides the dead width toggle", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 320 });
  await page.goto(CONVERT);
  await page.getByRole("button", { name: "Unlayer" }).click();
  await expect(
    page.getByRole("button", { name: "Edit in Playground" })
  ).toBeEnabled();

  const metrics320 = await page.evaluate(() => {
    const select = document.querySelector("[data-convert-format]");
    const upload = document.querySelector("[data-convert-upload]");
    const clear = document.querySelector("[data-convert-clear]");
    const textarea = document.querySelector("[data-convert-input]");
    const jsonTab = document.querySelector('[data-convert-tab="json"]');
    const dlJson = document.querySelector("[data-convert-dl-json]");
    const dlHtml = document.querySelector("[data-convert-dl-html]");
    const widthGroup = document.querySelector("[data-convert-width-group]");
    if (!widthGroup) {
      throw new Error("Missing [data-convert-width-group]");
    }
    const selectTop = select ? select.getBoundingClientRect().top : 0;
    const uploadTop = upload ? upload.getBoundingClientRect().top : 999;
    const clearTop = clear ? clear.getBoundingClientRect().top : 999;
    return {
      dlHtmlHeight: dlHtml ? dlHtml.getBoundingClientRect().height : 0,
      dlJsonHeight: dlJson ? dlJson.getBoundingClientRect().height : 0,
      headerSingleRow:
        Math.abs(selectTop - uploadTop) < 4 &&
        Math.abs(selectTop - clearTop) < 4,
      jsonTabClipped: jsonTab
        ? jsonTab.scrollWidth > jsonTab.clientWidth + 1
        : true,
      overflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      selectFont: select
        ? Number(getComputedStyle(select).fontSize.replace(/px$/u, ""))
        : 0,
      textareaFont: textarea
        ? Number(getComputedStyle(textarea).fontSize.replace(/px$/u, ""))
        : 0,
      widthToggleVisible: getComputedStyle(widthGroup).display !== "none",
    };
  });

  expect(metrics320.overflow).toBeLessThanOrEqual(0);
  expect(metrics320.headerSingleRow).toBe(true);
  expect(metrics320.jsonTabClipped).toBe(false);
  expect(metrics320.selectFont).toBeGreaterThanOrEqual(16);
  expect(metrics320.textareaFont).toBeGreaterThanOrEqual(16);
  expect(metrics320.dlJsonHeight).toBeGreaterThanOrEqual(24);
  expect(metrics320.dlHtmlHeight).toBeGreaterThanOrEqual(24);
  expect(metrics320.widthToggleVisible).toBe(false);

  await page.setViewportSize({ height: 844, width: 390 });
  const overflow390 = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(overflow390).toBeLessThanOrEqual(0);
});

const runAxeMatrix = async (
  page: Page,
  viewport: { height: number; width: number },
  theme: "dark" | "light"
) => {
  await page.emulateMedia({ colorScheme: theme });
  await page.setViewportSize(viewport);
  await page.goto(CONVERT);
  await page.evaluate((mode) => {
    document.documentElement.dataset.theme = mode;
  }, theme);
  const label = `${viewport.width}px ${theme}`;

  // 1. Empty state
  await expectNoAxeViolations(page, `${label} empty`);

  // 2. Converted Preview state (wait until srcdoc finishes loading)
  await page.getByRole("button", { name: "Unlayer" }).click();
  await expect(
    page.getByRole("button", { name: "Edit in Playground" })
  ).toBeEnabled();
  await expect
    .poll(() =>
      page
        .locator("iframe[data-convert-frame]")
        .evaluate(
          (el) =>
            (el as HTMLIFrameElement).contentDocument?.URL === "about:srcdoc"
        )
    )
    .toBe(true);
  await expectNoAxeViolations(page, `${label} preview`);

  // 3. HTML code view + Import notes strip
  const input = page.getByRole("textbox", {
    name: "Source email markup or JSON",
  });
  await input.fill(UNLAYER_WITH_UNSUPPORTED_BLOCK);
  await expect(page.locator("[data-convert-warnings]")).toBeVisible();
  await page.getByRole("tab", { name: "HTML" }).click();
  await expect(page.locator("[data-convert-code-pre]")).toBeVisible();
  await expectNoAxeViolations(page, `${label} warnings+html`);

  // 4. Error state
  await input.fill('{"body": {"rows": [,]}}');
  await expect(page.getByRole("alert")).toContainText("invalid-json");
  await expectNoAxeViolations(page, `${label} error`);
};

test("passes axe-core WCAG 2.2 AA in light and dark themes on desktop across every state", async ({
  page,
}) => {
  await runAxeMatrix(page, { height: 900, width: 1440 }, "light");
  await runAxeMatrix(page, { height: 900, width: 1440 }, "dark");
});

test("passes axe-core WCAG 2.2 AA in light and dark themes on a 390px phone across every state", async ({
  page,
}) => {
  await runAxeMatrix(page, { height: 844, width: 390 }, "light");
  await runAxeMatrix(page, { height: 844, width: 390 }, "dark");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("hides the interactive split and Copy button, and explains how to run the CLI instead", async ({
    page,
  }) => {
    await page.goto(CONVERT);

    await expect(
      page.getByText("npx @mailquilt/cli import email.json")
    ).toBeVisible();
    await expect(page.locator("[data-convert-split]")).toBeHidden();
    await expect(page.locator(".site-command button")).toBeHidden();
  });
});
