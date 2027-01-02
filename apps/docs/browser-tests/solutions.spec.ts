import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const SOLUTIONS = [
  {
    breadcrumb: "Self-hosted email editor",
    command: "npm install @mailquilt/editor",
    heading: "A self-hosted email editor you bundle with your app",
    path: "/solutions/self-hosted-email-editor",
  },
  {
    breadcrumb: "White-label email editor",
    command: "npm install @mailquilt/editor",
    heading: "A white-label email editor that fits your product",
    path: "/solutions/white-label-email-editor",
  },
  {
    breadcrumb: "AI email builder",
    command: "npm install @mailquilt/editor @mailquilt/ai",
    heading: "An AI email builder SDK powered by your own LLM",
    path: "/solutions/ai-email-builder",
  },
] as const;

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
    .setLegacyMode()
    .withTags(WCAG_TAGS)
    .analyze();
  expect(violations, `WCAG 2.2 AA violations in ${context}`).toEqual([]);
};

const expectNoHorizontalOverflow = async (page: Page, context: string) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow, `Horizontal overflow in ${context}`).toBeLessThanOrEqual(0);
};

for (const solution of SOLUTIONS) {
  test(`${solution.path} renders cleanly, copies install command, and emits WebPage + BreadcrumbList JSON-LD`, async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await stubClipboard(page, false);
    await page.setViewportSize({ height: 900, width: 1440 });
    await page.goto(solution.path);

    await expect(
      page.getByRole("heading", { level: 1, name: solution.heading })
    ).toBeVisible();

    // Verify WebPage + BreadcrumbList JSON-LD (Home -> Solutions -> <Title>).
    const jsonLdNodes = await page.evaluate(() => {
      const scripts = [
        ...document.querySelectorAll('script[type="application/ld+json"]'),
      ];
      return scripts.flatMap((script) => {
        const parsed = JSON.parse(script.textContent ?? "{}") as {
          "@graph"?: Record<string, unknown>[];
        };
        return Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
      });
    });

    expect(
      jsonLdNodes.some((node) => {
        const type = node["@type"];
        return Array.isArray(type)
          ? type.includes("WebPage")
          : type === "WebPage";
      })
    ).toBe(true);

    const breadcrumbNode = jsonLdNodes.find(
      (node) => node["@type"] === "BreadcrumbList"
    ) as
      | { itemListElement?: { name?: string; position?: number }[] }
      | undefined;
    expect(breadcrumbNode?.itemListElement).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Home", position: 1 }),
        expect.objectContaining({ name: "Solutions", position: 2 }),
        expect.objectContaining({ name: solution.breadcrumb, position: 3 }),
      ])
    );

    // Copy command button works and announces state to sibling live region.
    const copyButton = page.getByRole("button", { exact: true, name: "Copy" });
    await expect(copyButton).toBeVisible();
    await copyButton.click();
    await expect(
      page.getByRole("button", { exact: true, name: "Copied" })
    ).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: "Copied" })
    ).toHaveCount(1);
    const copied = await page.evaluate(
      () => (window as unknown as { copied: string[] }).copied
    );
    expect(copied).toStrictEqual([solution.command]);

    expect(consoleErrors).toStrictEqual([]);
    expect(pageErrors).toStrictEqual([]);
  });

  test(`${solution.path} passes WCAG 2.2 AA and has zero horizontal overflow at 1440px and 390px in light and dark themes`, async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      for (const width of [1440, 390]) {
        await page.setViewportSize({ height: 900, width });
        await page.goto(solution.path);
        await page.evaluate((mode) => {
          document.documentElement.dataset.theme = mode;
        }, theme);

        const label = `${solution.path} (${width}px, ${theme})`;
        await expectNoHorizontalOverflow(page, label);
        await expectNoAxeViolations(page, label);
      }
    }

    expect(consoleErrors).toStrictEqual([]);
    expect(pageErrors).toStrictEqual([]);
  });
}

test("solution page copy button reports clipboard refusal cleanly", async ({
  page,
}) => {
  await stubClipboard(page, true);
  await page.goto(SOLUTIONS[0].path);
  await page.getByRole("button", { exact: true, name: "Copy" }).click();
  await expect(
    page.getByRole("button", { exact: true, name: "Couldn't copy" })
  ).toBeVisible();
});
