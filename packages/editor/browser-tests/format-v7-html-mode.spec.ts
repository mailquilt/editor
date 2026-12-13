import { createHtmlEmail } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailQuilt, MailQuiltShell } from "../src/index.js";
import {
  canvas,
  openTestPage,
  settle,
  setValue,
  test,
  violations,
} from "./helpers.js";

const DESKTOP = { height: 900, width: 1440 };
const PHONE = { height: 844, width: 390 };

const checkAxe = async (page: Page, selector = "mail-quilt") => {
  await settle(page);
  expect(await violations(page, selector)).toStrictEqual([]);
};

const shell = (page: Page) => page.locator("mail-quilt-shell");

const setEditorTheme = async (page: Page, theme: "dark" | "light") => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await canvas(page).evaluate((el, next) => {
    (el as MailQuilt).theme = next;
  }, theme);
  await settle(page);
};

test.describe("Full HTML Mode & Multi-Format Importers (0.10.0)", () => {
  test("renders zero HTML Mode UI and loads zero CodeMirror chunks by default", async ({
    page,
  }) => {
    const requestedUrls: string[] = [];
    page.on("request", (req) => {
      requestedUrls.push(req.url());
    });

    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await settle(page);

    await expect(canvas(page).getByTestId("switch-to-html")).toHaveCount(0);
    await expect(canvas(page).getByTestId("html-mode-workspace")).toHaveCount(
      0
    );
    expect(requestedUrls.some((url) => url.includes("codemirror"))).toBe(false);
  });

  test("switches Blocks → HTML, edits in lazy-loaded CodeMirror 6 with live preview, Undo/Redo, Settings popover, Check Studio, and lossless Restore", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      (el as MailQuilt).allowHtmlMode = true;
    });

    const switchBtn = canvas(page).getByTestId("switch-to-html");
    await expect(switchBtn).toBeVisible();
    await switchBtn.click();

    // Paper-native confirmation modal opens with snapshot note
    const switchDialog = canvas(page).getByTestId("html-switch-dialog");
    await expect(switchDialog).toBeVisible();
    await expect(switchDialog).toContainText("Switch to HTML mode?");
    await checkAxe(page);

    await switchDialog.locator('[data-action="html-switch-confirm"]').click();
    await expect(switchDialog).toHaveCount(0);

    // Floating Studio Split renders with CodeMirror 6 and sandboxed preview
    const workspace = canvas(page).getByTestId("html-mode-workspace");
    await expect(workspace).toBeVisible();
    const cmEditor = canvas(page).getByTestId("html-code-editor");
    await expect(cmEditor).toBeVisible();

    const iframe = canvas(page).getByTestId("html-preview-iframe");
    await expect(iframe).toHaveAttribute("sandbox", "allow-same-origin");
    await expect(iframe).toHaveAttribute("srcdoc", /Hello/u);

    // Verify document is Format v7 HtmlDocument with previousBlocks snapshot
    const switchedDoc = await canvas(page).evaluate(
      (el) => (el as MailQuilt).value
    );
    expect(switchedDoc?.kind).toBe("html");
    expect(
      switchedDoc?.kind === "html" ? switchedDoc.previousBlocks : undefined
    ).toBeDefined();

    // Edit inside CodeMirror 6 -> updates value & live preview
    await cmEditor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(
      "<!doctype html><html><body><h1>Updated {{first_name}}</h1></body></html>"
    );
    await expect
      .poll(async () => {
        const doc = await canvas(page).evaluate(
          (el) => (el as MailQuilt).value
        );
        return doc?.kind === "html" ? doc.html : "";
      })
      .toContain("Updated {{first_name}}");
    await expect(iframe).toHaveAttribute(
      "srcdoc",
      /Updated \{\{first_name\}\}/u
    );

    // Undo / Redo via top bar works through HtmlEditor history
    const undoBtn = canvas(page).getByRole("button", { name: "Undo" });
    const redoBtn = canvas(page).getByRole("button", { name: "Redo" });
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();
    await expect
      .poll(async () => {
        const doc = await canvas(page).evaluate(
          (el) => (el as MailQuilt).value
        );
        return doc?.kind === "html" ? doc.html : "";
      })
      .not.toContain("Updated {{first_name}}");
    await expect(redoBtn).toBeEnabled();
    await redoBtn.click();
    await expect
      .poll(async () => {
        const doc = await canvas(page).evaluate(
          (el) => (el as MailQuilt).value
        );
        return doc?.kind === "html" ? doc.html : "";
      })
      .toContain("Updated {{first_name}}");

    // Preview toggles: Phone width & Darken simulation
    await canvas(page).locator('[data-action="html-preview-phone"]').click();
    await expect(
      canvas(page).locator('.html-paper-frame[data-device="phone"]')
    ).toBeVisible();
    await canvas(page).locator('[data-action="html-sim-darken"]').click();
    await expect(canvas(page).locator(".html-sim-caption")).toBeVisible();

    // Keyboard resize of the split separator
    const sep = canvas(page).getByRole("separator", {
      name: "Resize code and preview panes",
    });
    const beforeVal = Number(await sep.getAttribute("aria-valuenow"));
    await sep.focus();
    await page.keyboard.press("ArrowRight");
    expect(Number(await sep.getAttribute("aria-valuenow"))).toBeGreaterThan(
      beforeVal
    );

    // Anchored HTML Settings popover updates document.settings
    await canvas(page).locator('[data-action="html-settings"]').click();
    const popover = canvas(page).getByTestId("html-settings-popover");
    await expect(popover).toBeVisible();
    await popover.getByTestId("html-preheader-input").fill("Fresh roast");
    await popover.locator('[data-action="html-dir-rtl"]').click();
    await popover.getByTestId("html-syntax-select").selectOption("liquid");

    const updatedSettings = await canvas(page).evaluate((el) => {
      const doc = (el as MailQuilt).value;
      return doc?.kind === "html" ? doc.settings : undefined;
    });
    expect(updatedSettings?.preheader).toBe("Fresh roast");
    expect(updatedSettings?.direction).toBe("rtl");
    expect(updatedSettings?.mergeTagSyntax).toBe("liquid");

    await checkAxe(page);

    // Escape closes settings popover and returns focus to Settings button
    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);

    // Check Studio works on HtmlDocument
    await canvas(page).locator('[data-action="html-tab-check"]').click();
    await expect(canvas(page).getByTestId("check-stage")).toBeVisible();
    await checkAxe(page);

    // Return to Code, then Restore saved Blocks (lossless)
    await canvas(page).locator('[data-action="html-tab-code"]').click();
    await canvas(page).getByTestId("switch-to-blocks").click();
    const toBlocksDialog = canvas(page).getByTestId("html-switch-dialog");
    await expect(toBlocksDialog).toBeVisible();
    await checkAxe(page);

    await toBlocksDialog.locator('[data-action="html-switch-confirm"]').click();
    await expect(toBlocksDialog).toHaveCount(0);
    const restoredDoc = await canvas(page).evaluate(
      (el) => (el as MailQuilt).value
    );
    expect(restoredDoc?.kind).toBe("blocks");
  });

  test("converts HTML → Blocks via importHtml handler and passes Dark theme axe checks", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/shell.html?allow-html-mode=1&importers=1");
    await expect(shell(page)).toBeVisible();

    const htmlDoc = createHtmlEmail({
      html: "<!doctype html><html><body><h1>Imported title</h1><p>Imported paragraph.</p></body></html>",
    });
    await shell(page).evaluate((el, doc) => {
      const s = el as MailQuiltShell;
      s.theme = "dark";
      s.value = doc;
    }, htmlDoc);

    const editor = shell(page).locator("mail-quilt");
    await expect(editor.getByTestId("html-code-editor")).toBeVisible();
    await checkAxe(page, "mail-quilt-shell");

    await editor.getByTestId("switch-to-blocks").click();
    const dialog = editor.getByTestId("html-switch-dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.locator('[data-action="choose-convert-blocks"]')
    ).toBeEnabled();
    await dialog.locator('[data-action="html-switch-confirm"]').click();

    await expect
      .poll(async () => {
        const doc = await shell(page).evaluate(
          (el) => (el as MailQuiltShell).value
        );
        return doc?.kind;
      })
      .toBe("blocks");
  });

  test("Shell multi-format Import dialog auto-detects MJML, surfaces warnings, toggles allowHtmlFallback, and imports into editor", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/shell.html?allow-html-mode=1&importers=1");
    await expect(shell(page)).toBeVisible();

    // Wait for dynamic importer wiring on shell test host
    await expect
      .poll(() =>
        shell(page).evaluate((el) =>
          Boolean((el as MailQuiltShell).importEmail)
        )
      )
      .toBe(true);

    await shell(page)
      .getByRole("button", { exact: true, name: "More" })
      .click();
    await shell(page).getByRole("menuitem", { name: "Import email…" }).click();

    const dialog = shell(page).getByTestId("import-dialog");
    await expect(dialog).toBeVisible();

    await dialog.locator('[data-action="import-tab-paste"]').click();
    await dialog.getByTestId("import-paste-input").fill(
      `<mjml>
        <mj-head><mj-style>.x { color: red; }</mj-style></mj-head>
        <mj-body>
          <mj-section><mj-column>
            <mj-text>Welcome from MJML</mj-text>
            <mj-raw><table><tr><td>Raw HTML</td></tr></table></mj-raw>
          </mj-column></mj-section>
        </mj-body>
      </mjml>`
    );

    await expect(dialog.getByTestId("import-detected-format")).toHaveText(
      "MJML"
    );
    await expect(dialog.getByTestId("import-warnings")).toBeVisible();
    await checkAxe(page, "mail-quilt-shell");

    // Toggle allowHtmlFallback switch off and back on
    const fallbackSwitch = dialog.getByTestId("import-fallback-switch");
    await expect(fallbackSwitch).toBeChecked();
    await fallbackSwitch.click();
    await expect(fallbackSwitch).not.toBeChecked();
    await fallbackSwitch.click();
    await expect(fallbackSwitch).toBeChecked();

    await dialog.locator('[data-action="import-confirm"]').click();
    await expect(dialog).toHaveCount(0);

    const imported = await shell(page).evaluate(
      (el) => (el as MailQuiltShell).value
    );
    expect(imported?.kind).toBe("blocks");
    expect(JSON.stringify(imported)).toContain("Welcome from MJML");
  });

  test("Phone 390px: Code / Preview / Check tabs, tactile sheets, 16px inputs, and zero axe violations in Light & Dark", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      const mq = el as MailQuilt;
      mq.allowHtmlMode = true;
    });
    await setValue(
      page,
      createHtmlEmail({
        html: "<!doctype html><html><body><h1>Mobile HTML</h1><p>Clean phone layout.</p></body></html>",
      })
    );

    await expect(canvas(page).getByTestId("html-code-editor")).toBeVisible();
    await checkAxe(page);

    // Switch to Preview tab on phone
    await canvas(page).locator('[data-action="html-tab-preview"]').click();
    await expect(canvas(page).getByTestId("html-preview-iframe")).toBeVisible();
    await checkAxe(page);

    // Back to Code tab, open Settings bottom sheet in dark theme & verify >=16px input font-size
    await canvas(page).locator('[data-action="html-tab-code"]').click();
    await setEditorTheme(page, "dark");
    await canvas(page).locator('[data-action="html-settings"]').click();
    const sheetEl = canvas(page).getByTestId("html-settings-sheet");
    await expect(sheetEl).toBeVisible();
    const fontSizePx = await sheetEl
      .getByTestId("html-preheader-input")
      .evaluate((el) =>
        Number(getComputedStyle(el).fontSize.replace(/px$/u, ""))
      );
    expect(fontSizePx).toBeGreaterThanOrEqual(16);
    await checkAxe(page);
  });

  test("Keyboard accessibility: no Tab trap in HTML top bar or CodeMirror, single-step Mod+Z undo, and popover/radiogroup focus", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await canvas(page).evaluate((el) => {
      const mq = el as MailQuilt;
      mq.allowHtmlMode = true;
    });
    const baseDoc = createHtmlEmail({
      html: "<!doctype html><html><body><p>Alpha</p></body></html>",
    });
    await setValue(page, baseDoc);

    const codeEditor = canvas(page).getByTestId("html-code-editor");
    await expect(codeEditor).toBeVisible();

    // Top-bar HTML tabs use roving tabindex and ArrowRight activates Check without trapping Tab
    const codeTab = canvas(page).locator('[data-action="html-tab-code"]');
    const checkTab = canvas(page).locator('[data-action="html-tab-check"]');
    await expect(codeTab).toHaveAttribute("tabindex", "0");
    await expect(checkTab).toHaveAttribute("tabindex", "-1");

    await codeTab.focus();
    await page.keyboard.press("Tab");
    const afterModeTab = await canvas(page).evaluate((el) => {
      const active = el.shadowRoot?.activeElement;
      return active instanceof HTMLElement ? (active.dataset.action ?? "") : "";
    });
    expect(afterModeTab).not.toBe("html-tab-check");
    expect(afterModeTab).not.toBe("html-tab-code");

    await codeTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(checkTab).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(codeTab).toHaveAttribute("aria-selected", "true");

    // Tabbing out of CodeMirror does NOT trap focus
    await codeEditor.click();
    await page.keyboard.press("Tab");
    const stillInCodeMirror = await canvas(page).evaluate((el) => {
      const active = el.shadowRoot?.activeElement;
      return Boolean(active?.closest(".html-cm-host"));
    });
    expect(stillInCodeMirror).toBe(false);

    // Two separate history steps -> one Mod+Z undoes ONLY one step (no double-undo)
    await canvas(page).locator('[data-action="html-settings"]').click();
    const preheader = canvas(page).getByTestId("html-preheader-input");
    await expect(preheader).toBeFocused();
    await preheader.fill("Step one");
    await page.keyboard.press("Escape");
    await expect(
      canvas(page).locator('[data-action="html-settings"]')
    ).toBeFocused();

    await codeEditor.click();
    await page.keyboard.type("<!--step2-->");
    await expect
      .poll(async () => {
        const doc = await canvas(page).evaluate(
          (el) => (el as MailQuilt).value
        );
        return doc?.kind === "html" ? doc.html : "";
      })
      .toContain("<!--step2-->");

    const mod = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${mod}+z`);
    await expect
      .poll(async () => {
        const doc = await canvas(page).evaluate(
          (el) => (el as MailQuilt).value
        );
        return doc?.kind === "html"
          ? { html: doc.html, preheader: doc.settings.preheader }
          : undefined;
      })
      .toEqual({
        html: "<!doctype html><html><body><p>Alpha</p></body></html>",
        preheader: "Step one",
      });
  });

  test("Read-only HtmlDocument with allowHtmlMode=false shows Preview/Check top bar without Blocks controls", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await setValue(
      page,
      createHtmlEmail({
        html: "<!doctype html><html><body><h1>Read-only HTML</h1></body></html>",
      })
    );

    await expect(canvas(page).getByTestId("html-readonly-view")).toBeVisible();
    await expect(
      canvas(page).locator('[data-action="html-tab-preview"]')
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      canvas(page).locator('[data-action="html-tab-check"]')
    ).toBeVisible();
    await expect(canvas(page).getByTestId("switch-to-blocks")).toHaveCount(0);
    await expect(canvas(page).getByTestId("preset-switch")).toHaveCount(0);
    await expect(canvas(page).getByRole("tab", { name: "Style" })).toHaveCount(
      0
    );
    await checkAxe(page);
  });

  test("Shell Import dialog: ArrowRight switches tabs, drag-and-drop file works, and Escape restores focus", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/shell.html?allow-html-mode=1&importers=1");
    await expect
      .poll(() =>
        shell(page).evaluate((el) =>
          Boolean((el as MailQuiltShell).importEmail)
        )
      )
      .toBe(true);

    const moreButton = shell(page).getByRole("button", {
      exact: true,
      name: "More",
    });
    await moreButton.click();
    await shell(page).getByRole("menuitem", { name: "Import email…" }).click();

    const dialog = shell(page).getByTestId("import-dialog");
    await expect(dialog).toBeVisible();

    // Drag-and-drop a file onto the dropzone stops before Shell's refuseOutsideEditor
    const dragResult = await dialog
      .getByTestId("import-dropzone")
      .evaluate((dropzone) => {
        const host = dropzone.getRootNode() as ShadowRoot;
        let reachedShell = false;
        const spy = () => {
          reachedShell = true;
        };
        host.host.addEventListener("dragover", spy);
        try {
          const dt = new DataTransfer();
          dt.items.add(
            new File(
              [
                "<mjml><mj-body><mj-section><mj-column><mj-text>Dropped MJML</mj-text></mj-column></mj-section></mj-body></mjml>",
              ],
              "dropped.mjml",
              { type: "text/plain" }
            )
          );
          const dragOver = new DragEvent("dragover", {
            bubbles: true,
            cancelable: true,
            composed: true,
            dataTransfer: dt,
          });
          dropzone.dispatchEvent(dragOver);
          const drop = new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            composed: true,
            dataTransfer: dt,
          });
          dropzone.dispatchEvent(drop);
          return {
            defaultPrevented: dragOver.defaultPrevented,
            reachedShell,
          };
        } finally {
          host.host.removeEventListener("dragover", spy);
        }
      });
    expect(dragResult).toEqual({
      defaultPrevented: true,
      reachedShell: false,
    });

    await expect(dialog.getByTestId("import-detected-format")).toHaveText(
      "MJML"
    );

    // ArrowRight switches File -> Paste tab with roving tabindex
    const fileTab = dialog.locator('[data-action="import-tab-file"]');
    const pasteTab = dialog.locator('[data-action="import-tab-paste"]');
    await fileTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(pasteTab).toHaveAttribute("aria-selected", "true");
    await expect(pasteTab).toBeFocused();

    // Escape closes the dialog and restores focus to #more-button
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(moreButton).toBeFocused();
  });
});
