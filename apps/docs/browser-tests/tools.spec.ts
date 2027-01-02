import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { PLAYGROUND_HANDOFF_KEY } from "../site/playground-handoff";
import { boxOf } from "./helpers";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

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

const setTheme = async (page: Page, theme: "dark" | "light") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((mode) => {
    document.documentElement.dataset.theme = mode;
  }, theme);
};

test("/tools hub links all 6 browser tools and passes axe-core in light and dark themes", async ({
  page,
}) => {
  await page.goto("/tools");
  await expect(
    page.getByRole("heading", { level: 1, name: "Free browser email tools" })
  ).toBeVisible();

  const expectedHrefs = [
    "/tools/email-checker",
    "/tools/html-to-text",
    "/convert",
    "/convert/mjml-to-html",
    "/convert/unlayer-to-html",
    "/convert/beefree-to-html",
  ];
  for (const href of expectedHrefs) {
    await expect(page.locator(`main a[href="${href}"]`).first()).toBeVisible();
  }

  await setTheme(page, "light");
  await expectNoAxeViolations(page, "/tools light");
  await setTheme(page, "dark");
  await expectNoAxeViolations(page, "/tools dark");
});

test("/tools/email-checker runs real checkEmail() across Clean, Clipped >102 KB, and Outlook issues, simulates Darken/Invert, centers preview bed and iframe, enforces 2 MB guard, and hands off to Playground", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await page.goto("/tools/email-checker");

  // Empty state: idle note visible, Playground disabled, dashed preview slot centered.
  await expect(page.locator("[data-checker-idle-note]")).toBeVisible();
  const playgroundBtn = page.getByRole("button", {
    name: "Edit in Playground",
  });
  await expect(playgroundBtn).toBeDisabled();

  // 1. Clean email -> 0 Problems, 0 Client notes, safe Gmail gauge.
  await page.getByRole("button", { name: "Clean email" }).click();
  await expect(playgroundBtn).toBeEnabled();
  await expect(page.locator("[data-checker-gauge]")).toHaveAttribute(
    "data-state",
    "ok"
  );
  await expect(page.locator("[data-checker-problems-count]")).toHaveText("0");
  await expect(page.locator("[data-checker-notes-count]")).toHaveText("0");
  await expect(page.locator("[data-checker-problems-list]")).toContainText(
    "Ready to send"
  );

  // 2. Clipped >102 KB -> over Gmail 102 KB gauge, blocking Problems + Client notes.
  await page.getByRole("button", { name: "Clipped >102 KB" }).click();
  await expect(page.locator("[data-checker-gauge]")).toHaveAttribute(
    "data-state",
    "over"
  );
  await expect(page.locator("[data-checker-gauge-summary]")).toContainText(
    "Gmail clips"
  );
  await expect(page.locator("[data-checker-problems-list]")).toContainText(
    "HTML exceeds Gmail 102 KB limit"
  );
  await expect(page.locator("[data-checker-problems-list]")).toContainText(
    "Image missing alt text"
  );
  await expect(page.locator("[data-checker-problems-list]")).toContainText(
    "Low text contrast"
  );
  await expect(page.locator("[data-checker-notes-list]")).toContainText(
    "rgba() background"
  );

  // Wait for sandboxed iframe to load and verify horizontal centering inside right pane at 1440px and 1920px.
  const frame = page.locator("iframe[data-checker-frame]");
  await expect
    .poll(() =>
      frame.evaluate(
        (el) =>
          (el as HTMLIFrameElement).contentDocument?.URL === "about:srcdoc"
      )
    )
    .toBe(true);

  const checkCentered = async () => {
    const paneBox = await boxOf(page.locator("[data-checker-output-pane]"));
    const slotBox = await boxOf(page.locator("[data-checker-slot]"));
    const frameBox = await boxOf(frame);
    const paneCenter = paneBox.x + paneBox.width / 2;
    const slotCenter = slotBox.x + slotBox.width / 2;
    const frameCenter = frameBox.x + frameBox.width / 2;
    expect(Math.abs(paneCenter - slotCenter)).toBeLessThanOrEqual(4);
    expect(Math.abs(paneCenter - frameCenter)).toBeLessThanOrEqual(4);
  };
  await checkCentered();

  // Phone 375px toggle stays centered too.
  await page.getByRole("button", { name: "Phone 375px" }).click();
  await expect(page.locator("[data-checker-slot]")).toHaveAttribute(
    "data-width",
    "phone"
  );
  await waitForTransitions(page);
  await checkCentered();

  // Wide monitor check (1920px) keeps both dashed bed and iframe centered.
  await page.setViewportSize({ height: 1080, width: 1920 });
  await page.getByRole("button", { name: "Desktop 600px" }).click();
  await waitForTransitions(page);
  await checkCentered();
  await page.setViewportSize({ height: 900, width: 1440 });

  // Darken & Invert dark-mode simulation inject real style tags and update legend.
  await page.getByRole("button", { name: "Darken" }).click();
  await expect(page.locator("[data-checker-legend]")).toContainText("Darken");
  await expect
    .poll(() =>
      frame.evaluate((el) =>
        Boolean(
          (el as HTMLIFrameElement).contentDocument?.querySelector(
            'style[data-mq-dark-sim="darken"]'
          )
        )
      )
    )
    .toBe(true);

  await page.getByRole("button", { name: "Invert" }).click();
  await expect(page.locator("[data-checker-legend]")).toContainText("Invert");
  await expect
    .poll(() =>
      frame.evaluate((el) =>
        Boolean(
          (el as HTMLIFrameElement).contentDocument?.querySelector(
            'style[data-mq-dark-sim="invert"]'
          )
        )
      )
    )
    .toBe(true);

  // 3. Outlook issues sample.
  await page.getByRole("button", { name: "Outlook issues" }).click();
  await expect(page.locator("[data-checker-notes-list]")).toContainText(
    "Classic Outlook"
  );

  // 4. 2 MB file size guard shows accessible error and preserves loaded HTML.
  await page.locator("[data-checker-file]").setInputFiles({
    buffer: Buffer.alloc(2 * 1024 * 1024 + 128, "a"),
    mimeType: "text/html",
    name: "huge-email.html",
  });
  await expect(page.getByRole("alert")).toContainText("2.1 MB");
  await expect(page.locator("[data-checker-input]")).toHaveValue(
    /Spring release highlights/u
  );

  // 5. Edit in Playground handoff stages the document and opens /playground.
  await page.getByRole("button", { name: "Clean email" }).click();
  await expect(playgroundBtn).toBeEnabled();
  await playgroundBtn.click();
  await page.waitForURL(/\/playground/u);
  const shell = page.locator("mailquilt-shell");
  await expect(
    shell.getByText("The quiet cost of always-on notifications").first()
  ).toBeVisible();
  const remaining = await page.evaluate(
    (key) => sessionStorage.getItem(key),
    PLAYGROUND_HANDOFF_KEY
  );
  expect(remaining).toBeNull();
});

test("/tools/email-checker passes axe-core WCAG 2.2 AA in light and dark at 1440px and 390px with zero mobile overflow", async ({
  page,
}) => {
  for (const viewport of [
    { height: 900, width: 1440 },
    { height: 844, width: 390 },
  ]) {
    for (const theme of ["light", "dark"] as const) {
      await page.setViewportSize(viewport);
      await page.goto("/tools/email-checker");
      await setTheme(page, theme);
      await expectNoAxeViolations(
        page,
        `email-checker ${viewport.width}px ${theme} empty`
      );

      await page.getByRole("button", { name: "Clipped >102 KB" }).click();
      await expect(page.locator("[data-checker-results]")).toBeVisible();
      await expectNoAxeViolations(
        page,
        `email-checker ${viewport.width}px ${theme} clipped`
      );

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  }
});

test("/tools/html-to-text toggles Include link URLs, copies text, downloads .txt, hands off to Email Checker, and passes axe-core", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await page.goto("/tools/html-to-text");

  const output = page.locator("[data-h2t-output]");
  await expect(output).toContainText("{{company_name}}");
  await expect(output).toContainText("Choose a new password ({{reset_url}})");

  // Toggle Include link URLs off -> URL disappears, text and Merge Tags remain.
  const checkbox = page.getByRole("checkbox", { name: "Include link URLs" });
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await expect(output).not.toContainText("({{reset_url}})");
  await expect(output).toContainText("Choose a new password");
  await expect(output).toContainText("{{user_email}}");

  // Toggle back on and switch to Newsletter sample.
  await checkbox.check();
  await page.getByRole("button", { name: "Newsletter" }).click();
  await expect(output).toContainText(
    "https://example.com/essays/quiet-notifications"
  );
  await expect(output).toContainText("{{unsubscribe_url}}");

  // Copy text copies exact plain text.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) => {
          (window as unknown as Record<string, string>).__copiedH2t = text;
          return Promise.resolve();
        },
      },
    });
  });
  const copyBtn = page.locator("[data-h2t-copy]");
  await expect(copyBtn).toHaveText("Copy text");
  await copyBtn.click();
  await expect(copyBtn).toHaveText("Copied");
  const copied = await page.evaluate(
    () => (window as unknown as Record<string, string>).__copiedH2t
  );
  expect(copied).toContain("The quiet cost of always-on notifications");

  // Download .txt produces a valid text file.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download .txt" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("kestrel-newsletter.txt");
  const downloaded = await readFile(await download.path(), "utf-8");
  expect(downloaded).toContain("{{first_name}}");

  // Axe-core light & dark on desktop and 390px phone.
  for (const viewport of [
    { height: 900, width: 1440 },
    { height: 844, width: 390 },
  ]) {
    await page.setViewportSize(viewport);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await expectNoAxeViolations(
        page,
        `html-to-text ${viewport.width}px ${theme}`
      );
    }
  }

  // 320px header reflow: zero overflow, no title/button overlap, single-line Copy text.
  await page.setViewportSize({ height: 844, width: 320 });
  const metrics320 = await page.evaluate(() => {
    const title = document.querySelector(".h2t-pane.is-output .h2t-pane-title");
    const dl = document.querySelector("[data-h2t-download]");
    const copy = document.querySelector("[data-h2t-copy]");
    if (!title || !dl || !copy) {
      throw new Error("Missing output header controls");
    }
    const tRect = title.getBoundingClientRect();
    const dRect = dl.getBoundingClientRect();
    const cRect = copy.getBoundingClientRect();
    const overlap =
      tRect.right > dRect.left + 1 &&
      tRect.bottom > dRect.top + 1 &&
      dRect.bottom > tRect.top + 1;
    return {
      copyHeight: cRect.height,
      overflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      overlap,
    };
  });
  expect(metrics320.overflow).toBeLessThanOrEqual(0);
  expect(metrics320.overlap).toBe(false);
  expect(metrics320.copyHeight).toBeLessThanOrEqual(42);

  // Handoff to Email Checker carries the HTML over via sessionStorage.
  await page.getByRole("link", { name: "Check HTML in Email Checker" }).click();
  await page.waitForURL(/\/tools\/email-checker/u);
  await expect(page.locator("[data-checker-input]")).toHaveValue(
    /The quiet cost of always-on notifications/u
  );
});

for (const spec of [
  {
    format: "mjml",
    heading: "Convert MJML to HTML",
    route: "/convert/mjml-to-html",
    sampleBtn: "MJML",
    tableHeading: "MJML element mapping",
  },
  {
    format: "unlayer",
    heading: "Convert Unlayer JSON to HTML",
    route: "/convert/unlayer-to-html",
    sampleBtn: "Unlayer",
    tableHeading: "Unlayer JSON block mapping",
  },
  {
    format: "beefree",
    heading: "Convert Beefree JSON to HTML",
    route: "/convert/beefree-to-html",
    sampleBtn: "Beefree",
    tableHeading: "Beefree JSON module mapping",
  },
] as const) {
  test(`${spec.route} pre-selects ${spec.format}, converts cleanly, preserves format on Clear, and renders unique SSR mapping table`, async ({
    page,
  }) => {
    await page.goto(spec.route);
    await expect(
      page.getByRole("heading", { level: 1, name: spec.heading })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: spec.tableHeading })
    ).toBeVisible();

    const formatSelect = page.locator("[data-convert-format]");
    await expect(formatSelect).toHaveValue(spec.format);

    await page.getByRole("button", { name: spec.sampleBtn }).click();
    await expect(
      page.getByRole("button", { name: "Edit in Playground" })
    ).toBeEnabled();
    await expect(page.locator("[data-convert-verify-check]")).toHaveText(
      "0 Check Problems"
    );

    await page.getByRole("button", { name: "Clear" }).click();
    await expect(formatSelect).toHaveValue(spec.format);

    await setTheme(page, "light");
    await expectNoAxeViolations(page, `${spec.route} light`);
    await setTheme(page, "dark");
    await expectNoAxeViolations(page, `${spec.route} dark`);
  });
}
