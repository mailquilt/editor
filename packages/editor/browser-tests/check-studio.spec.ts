import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  announcement,
  canvas,
  checkPanel,
  checkTab,
  currentValue,
  emailWith,
  exportHtml,
  inboxFrame,
  openCheck,
  openTestPage,
  setValue,
  test,
  violations,
} from "./helpers.js";

const giveHost = (page: Page, properties: Partial<MailquiltEditor>) =>
  canvas(page).evaluate((element, given) => {
    Object.assign(element, given);
  }, properties);

const cleanEmailWithButton = () => {
  const email = emailWith([[["Spring release update"]]]);
  email.rows[0]?.columns[0]?.blocks.push({
    id: "btn-release",
    props: {
      backgroundColor: "#1d4ed8",
      borderRadius: 8,
      color: "#ffffff",
      href: "https://acme.example/release",
      label: "Explore release",
    },
    type: "button",
  });
  email.settings.preheader = "What is new in 4.2";
  email.settings.language = "en";
  email.settings.fontFamily = "Georgia, 'Times New Roman', serif";
  return email;
};

test.beforeEach(async ({ page }) => {
  await openTestPage(page);
});

test("dark-mode inbox simulator updates desktop and phone previews without mutating exported HTML", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await setValue(page, cleanEmailWithButton());
  const baselineHtml = await exportHtml(page);

  await openCheck(page);
  await expect(checkPanel(page)).toContainText("Ready to export");

  const simGroup = canvas(page).getByTestId("check-dark-sim");
  await expect(simGroup).toBeVisible();
  await expect(canvas(page).getByTestId("check-sim-legend")).toBeHidden();

  // Switch to Darken: both Desktop & Phone frames get darken simulation, legend appears.
  await simGroup.getByRole("button", { name: "Darken" }).click();
  await expect(canvas(page).getByTestId("check-sim-legend")).toContainText(
    "Outlook.com"
  );
  await expect
    .poll(() =>
      inboxFrame(page)
        .contentFrame()
        .locator('style[data-mq-dark-sim="darken"]')
        .count()
    )
    .toBe(1);
  await expect
    .poll(() =>
      canvas(page)
        .getByTitle("The email on a phone")
        .contentFrame()
        .locator('style[data-mq-dark-sim="darken"]')
        .count()
    )
    .toBe(1);

  // Switch to Invert: full inversion style injected, exported HTML remains untouched.
  await simGroup.getByRole("button", { name: "Invert" }).click();
  await expect(canvas(page).getByTestId("check-sim-legend")).toContainText(
    "Classic Outlook"
  );
  await expect
    .poll(() =>
      inboxFrame(page)
        .contentFrame()
        .locator('style[data-mq-dark-sim="invert"]')
        .count()
    )
    .toBe(1);
  expect(await exportHtml(page)).toBe(baselineHtml);
});

test("Brand Check applies 1-click undoable fixes, separates Client notes, and passes axe-core in light and dark", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await setValue(page, cleanEmailWithButton());
  await giveHost(page, {
    brand: {
      colors: [
        { name: "Paper", value: "#ffffff" },
        { name: "Ink", value: "#000000" },
        { name: "Brand Blue", value: "#2f54eb" },
      ],
      fonts: ["Arial, Helvetica, sans-serif"],
    },
  });

  await openCheck(page);
  // Off-brand button color & off-brand font show in To fix; rounded corners show in Client notes.
  await expect(checkPanel(page)).toContainText("Off-brand color");
  await expect(checkPanel(page)).toContainText("Off-brand font");
  const notes = canvas(page).getByTestId("check-client-notes");
  await expect(notes).toContainText("Client notes");
  await expect(notes).toContainText("Rounded corners");

  // 1-click color fix applies command, announces, shows Undo banner, moves focus to next remaining fix (not Undo), and removes the problem.
  await checkPanel(page)
    .getByRole("button", { name: /Use Brand Blue/u })
    .click();
  await expect(canvas(page).getByTestId("check-fix-banner")).toContainText(
    "Changed to Brand Blue"
  );
  await expect(announcement(page)).toContainText("Changed to Brand Blue");
  const focusedAction = await canvas(page).evaluate(
    (el) =>
      (el.shadowRoot?.activeElement as HTMLElement | null)?.dataset.action ?? ""
  );
  expect(focusedAction).not.toBe("undo-check-fix");
  const afterFix = await currentValue(page);
  const button = afterFix?.rows[0]?.columns[0]?.blocks[1];
  expect(
    button?.type === "button" ? button.props.backgroundColor : undefined
  ).toBe("#2f54eb");

  // Undo reverts the 1-click fix cleanly.
  await canvas(page)
    .getByTestId("check-fix-banner")
    .getByRole("button", { name: "Undo" })
    .click();
  const afterUndo = await currentValue(page);
  const reverted = afterUndo?.rows[0]?.columns[0]?.blocks[1];
  expect(
    reverted?.type === "button" ? reverted.props.backgroundColor : undefined
  ).toBe("#1d4ed8");

  // Keyboard undo clears the Applied/Undo banner so it can never undo an unrelated step.
  await checkPanel(page)
    .getByRole("button", { name: /Use Brand Blue/u })
    .click();
  await expect(canvas(page).getByTestId("check-fix-banner")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(canvas(page).getByTestId("check-fix-banner")).toBeHidden();
  await expect(checkPanel(page)).toContainText("Off-brand color");

  // "Show in Edit" on Email fontFamily opens Edit mode and focuses the Body font setting.
  await checkPanel(page)
    .locator('[data-problem-code="brand-font"] [data-action="fix-problem"]')
    .click();
  await expect
    .poll(() =>
      canvas(page).evaluate(
        (el) =>
          (el.shadowRoot?.activeElement as HTMLElement | null)?.dataset
            .action ?? ""
      )
    )
    .toBe("style-fontFamily");

  // Return to Check to verify Client notes toggle & axe-core in Light & Dark.
  await openCheck(page);
  const toggleNotes = notes.getByRole("button", { name: /Client notes/u });
  await toggleNotes.click();
  await expect(toggleNotes).toHaveAttribute("aria-expanded", "false");
  await toggleNotes.click();
  await expect(toggleNotes).toHaveAttribute("aria-expanded", "true");

  // Accessibility check in Light and Dark themes.
  expect(await violations(page)).toStrictEqual([]);
  await canvas(page).evaluate((el) => el.setAttribute("theme", "dark"));
  expect(await violations(page)).toStrictEqual([]);
});

test("opt-in checkLinks runs on demand, handles errors and broken links, and renders zero UI when omitted", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await setValue(page, cleanEmailWithButton());

  // Without checkLinks, no "Check links" button is rendered.
  await openCheck(page);
  await expect(checkPanel(page)).toContainText("Ready to export");
  await expect(
    checkPanel(page).getByRole("button", { name: "Check links" })
  ).toHaveCount(0);

  // Wire a checkLinks callback that fails once, then returns a 404, then passes.
  await canvas(page).evaluate((element) => {
    const mailquilt = element as MailquiltEditor;
    let attempt = 0;
    mailquilt.checkLinks = (urls) => {
      attempt += 1;
      if (attempt === 1) {
        return Promise.reject(new Error("503 Service Unavailable"));
      }
      if (attempt === 2) {
        return Promise.resolve(
          urls.map((url) => ({
            ok: false,
            reason: "Not Found",
            status: 404,
            url,
          }))
        );
      }
      return Promise.resolve(
        urls.map((url) => ({ ok: true, status: 200, url }))
      );
    };
  });

  const checkLinksBtn = checkPanel(page).getByRole("button", {
    name: "Check links",
  });
  await expect(checkLinksBtn).toBeVisible();

  // Attempt 1: error notice + Try again
  await checkLinksBtn.click();
  const errorBox = canvas(page).getByTestId("check-links-error");
  await expect(errorBox).toContainText("503 Service Unavailable");

  // Attempt 2: broken link appears in To fix + Check tab badge updates to 1
  await errorBox.getByRole("button", { name: "Try again" }).click();
  await expect(checkPanel(page)).toContainText("Broken link (404)");
  await expect(checkTab(page)).toContainText("1");

  // Attempt 3: all links reachable clears broken link & adds Passed entry (singular announcement!)
  await checkPanel(page).getByRole("button", { name: "Recheck links" }).click();
  await expect(checkPanel(page)).toContainText("Ready to export");
  await expect(checkPanel(page)).toContainText("1 external link is reachable");
  await expect(announcement(page)).toContainText("1 link is reachable.");
});

test("multi-command 1-click fixes undo atomically in one step, cancel aborts in-flight link checks, and Japanese locale translates Brand fixes and Client notes", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await setValue(page, cleanEmailWithButton());

  // 1. Multi-command 1-click fix applies atomically and one Undo reverts both commands.
  await canvas(page).evaluate((element) => {
    const mailquilt = element as MailquiltEditor;
    mailquilt.checkRules = [
      () => [
        {
          code: "multi-fix",
          fix: {
            commands: [
              {
                settings: { preheader: "Updated preheader" },
                type: "updateEmailSettings",
              },
              {
                settings: { language: "fr" },
                type: "updateEmailSettings",
              },
            ],
            label: "Set preheader and French",
          },
          message: "Apply both settings at once.",
          title: "Multi-step rule",
        },
      ],
    ];
  });
  await openCheck(page);
  await checkPanel(page)
    .getByRole("button", { name: "Set preheader and French" })
    .click();
  await expect(canvas(page).getByTestId("check-fix-banner")).toContainText(
    "Set preheader and French"
  );
  const appliedDoc = await currentValue(page);
  expect(appliedDoc?.settings.preheader).toBe("Updated preheader");
  expect(appliedDoc?.settings.language).toBe("fr");

  await canvas(page)
    .getByTestId("check-fix-banner")
    .getByRole("button", { name: "Undo" })
    .click();
  const undoneDoc = await currentValue(page);
  expect(undoneDoc?.settings.preheader).toBe("What is new in 4.2");
  expect(undoneDoc?.settings.language).toBe("en");

  // 2. Cancelling an in-flight link check aborts its signal and announces cancellation.
  await canvas(page).evaluate((element) => {
    const mailquilt = element as MailquiltEditor;
    (window as unknown as { __aborted?: boolean }).__aborted = false;
    mailquilt.checkRules = undefined;
    mailquilt.checkLinks = (_urls, options) => {
      const abortSignal = options?.signal as AbortSignal | undefined;
      // oxlint-disable-next-line promise/avoid-new
      return new Promise((resolve) => {
        abortSignal?.addEventListener("abort", () => {
          (window as unknown as { __aborted?: boolean }).__aborted = true;
          resolve([]);
        });
      });
    };
  });
  await expect(checkPanel(page)).toContainText("Ready to export");
  await checkPanel(page).getByRole("button", { name: "Check links" }).click();
  await checkPanel(page).getByRole("button", { name: "Cancel" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __aborted?: boolean }).__aborted
      )
    )
    .toBe(true);
  await expect(announcement(page)).toContainText("Link check cancelled.");

  // 3. Non-English locale translates Brand fix buttons and Client notes with zero English leakage.
  await canvas(page).evaluate(async (element) => {
    const mailquilt = element as MailquiltEditor;
    mailquilt.checkLinks = undefined;
    mailquilt.strings = {
      "check.fixUseColor": "{color} を使用",
      "problem.compatBorderRadiusWhy":
        "Windows 版クラシック Outlook は border-radius に対応していません。",
    };
    mailquilt.brand = {
      colors: [
        { name: "Paper", value: "#ffffff" },
        { name: "Ink", value: "#000000" },
        { name: "Brand Blue", value: "#2f54eb" },
      ],
    };
    await mailquilt.updateComplete;
  });
  await expect(
    checkPanel(page).getByRole("button", { name: /Brand Blue を使用/u })
  ).toBeVisible();
  await expect(canvas(page).getByTestId("check-client-notes")).toContainText(
    "Windows 版クラシック Outlook は border-radius に対応していません。"
  );
});

test("custom checkRules display findings and apply 1-click fixes on phone 390px with zero axe violations", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await setValue(page, cleanEmailWithButton());
  await canvas(page).evaluate((element) => {
    const mailquilt = element as MailquiltEditor;
    mailquilt.setAttribute("theme", "dark");
    mailquilt.checkRules = [
      () => [
        {
          code: "require-utm",
          fix: {
            commands: [
              {
                settings: { preheader: "What is new in 4.2 — Q4" },
                type: "updateEmailSettings",
              },
            ],
            label: "Add Q4 tag",
          },
          message: "Include Q4 campaign tag in the preheader.",
          title: "Missing campaign tag",
        },
      ],
    ];
  });

  await openCheck(page);
  await expect(checkPanel(page)).toContainText("Missing campaign tag");
  await checkPanel(page).getByRole("button", { name: "Add Q4 tag" }).click();
  await expect(canvas(page).getByTestId("check-fix-banner")).toContainText(
    "Add Q4 tag"
  );

  // Switch dark mode simulation on Phone 390px and verify zero internal horizontal overflow & zero axe violations.
  await canvas(page)
    .getByTestId("check-dark-sim")
    .getByRole("button", { name: "Darken" })
    .click();
  const overflow = await canvas(page).evaluate((element) => {
    const check = element.shadowRoot?.querySelector<HTMLElement>(".check");
    return check ? check.scrollWidth > check.clientWidth + 1 : true;
  });
  expect(overflow).toBe(false);
  expect(await violations(page)).toStrictEqual([]);
});
