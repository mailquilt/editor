import { createHtmlEmail } from "@mailquilt/core";
import { expect } from "@playwright/test";

import {
  canvas,
  checkPanel,
  openCheck,
  openTestPage,
  test,
} from "./helpers.js";

test.describe("host-owned envelope and embedding helpers", () => {
  test("preheader falls back in Check Mode inbox preview, suppresses empty-preheader, and lets document preheader win", async ({
    page,
  }) => {
    await openTestPage(page);
    await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        preheader?: string;
        subject?: string;
        value: unknown;
      };
      const doc = editor.value as {
        settings: { preheader?: string };
      };
      editor.subject = "Spring update";
      editor.preheader = "Host fallback preheader";
      editor.value = {
        ...doc,
        settings: { ...doc.settings, preheader: "" },
      };
    });

    await openCheck(page);
    await expect(canvas(page).locator(".inbox-snippet")).toContainText(
      "Host fallback preheader"
    );
    await expect(
      checkPanel(page).locator('[data-problem-code="empty-preheader"]')
    ).toHaveCount(0);

    await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        value: unknown;
      };
      const doc = editor.value as {
        settings: { preheader?: string };
      };
      editor.value = {
        ...doc,
        settings: { ...doc.settings, preheader: "Document wins" },
      };
    });

    await expect(canvas(page).locator(".inbox-snippet")).toContainText(
      "Document wins"
    );
    await expect(canvas(page).locator(".inbox-snippet")).not.toContainText(
      "Host fallback preheader"
    );
  });

  test("hideEmailFields hides requested Email Inspector fields without empty wrappers", async ({
    page,
  }) => {
    await openTestPage(page);
    const inspector = canvas(page).getByTestId("more-panel");
    await expect(
      inspector.getByRole("textbox", { name: "Preheader" })
    ).toBeVisible();
    await expect(
      inspector.getByRole("textbox", { name: "Language" })
    ).toBeVisible();
    await expect(inspector.getByText("Layout & Inbox")).toBeVisible();

    await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        hideEmailFields?: readonly string[];
      };
      editor.hideEmailFields = ["preheader", "language"];
    });

    await expect(
      inspector.getByRole("textbox", { name: "Preheader" })
    ).toHaveCount(0);
    await expect(
      inspector.getByRole("textbox", { name: "Language" })
    ).toHaveCount(0);
    // Direction stays visible even when language is hidden.
    await expect(inspector.getByRole("button", { name: "LTR" })).toBeVisible();
    await expect(inspector.getByLabel("Width")).toBeVisible();

    await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        hideEmailFields?: readonly string[];
      };
      editor.hideEmailFields = ["preheader", "language", "direction", "width"];
    });

    await expect(inspector.getByText("Layout & Inbox")).toHaveCount(0);
  });

  test("hideEmailFields hides 1-click, Show in Edit, and AI fix buttons for hidden fields in Check Mode", async ({
    page,
  }) => {
    await openTestPage(page);
    await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        ai?: unknown;
        hideEmailFields?: readonly string[];
        value: unknown;
      };
      const doc = editor.value as {
        settings: Record<string, unknown>;
      };
      editor.ai = {
        fixProblem: () => Promise.resolve({ commands: [], summary: "Fixed" }),
      };
      editor.hideEmailFields = ["direction", "preheader", "language"];
      editor.value = {
        ...doc,
        settings: {
          ...doc.settings,
          direction: "ltr",
          language: "ar",
          preheader: "",
        },
      };
    });

    await openCheck(page);
    const panel = checkPanel(page);
    await expect(
      panel.locator('[data-problem-code="rtl-direction-mismatch"]')
    ).toBeVisible();
    await expect(
      panel.locator('[data-problem-code="rtl-direction-mismatch"] button')
    ).toHaveCount(0);
    await expect(
      panel.locator('[data-problem-code="empty-preheader"]')
    ).toBeVisible();
    await expect(
      panel.locator('[data-problem-code="empty-preheader"] button')
    ).toHaveCount(0);

    await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        value: unknown;
      };
      const doc = editor.value as {
        settings: Record<string, unknown>;
      };
      editor.value = {
        ...doc,
        settings: {
          ...doc.settings,
          language: "",
          preheader: "",
        },
      };
    });

    await expect(
      panel.locator('[data-problem-code="no-language"]')
    ).toBeVisible();
    await expect(
      panel.locator('[data-problem-code="no-language"] button')
    ).toHaveCount(0);
  });

  test("isEventInsideEditor distinguishes editor Shadow DOM events from outside clicks and keys", async ({
    page,
  }) => {
    await openTestPage(page);
    const result = await page.evaluate(() => {
      const { isEventInsideEditor } = (
        window as unknown as {
          __mailquiltTest: { isEventInsideEditor: (event: Event) => boolean };
        }
      ).__mailquiltTest;
      const editor = document.querySelector("mailquilt-editor");
      const insideButton = editor?.shadowRoot?.querySelector("button");
      if (!(editor && insideButton)) {
        throw new Error("Expected editor and inside button");
      }
      const outsideButton = document.createElement("button");
      outsideButton.textContent = "Outside";
      document.body.append(outsideButton);

      const seen: boolean[] = [];
      const listener = (event: Event) => {
        seen.push(isEventInsideEditor(event));
      };
      window.addEventListener("keydown", listener, true);
      window.addEventListener("click", listener, true);

      insideButton.focus();
      insideButton.dispatchEvent(
        new KeyboardEvent("keydown", {
          bubbles: true,
          composed: true,
          key: "a",
        })
      );
      // Clicking outside while focus was previously inside must return false.
      outsideButton.dispatchEvent(
        new MouseEvent("click", { bubbles: true, composed: true })
      );
      outsideButton.dispatchEvent(
        new KeyboardEvent("keydown", {
          bubbles: true,
          composed: true,
          key: "b",
        })
      );

      window.removeEventListener("keydown", listener, true);
      window.removeEventListener("click", listener, true);
      outsideButton.remove();
      return seen;
    });

    expect(result).toStrictEqual([true, false, false]);
  });

  test("focusFirst and focusLast move focus inside mailquilt-editor and mailquilt-shell", async ({
    page,
  }) => {
    await openTestPage(page);
    const editorFocus = await page.evaluate(() => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        focusFirst: () => boolean;
        focusLast: () => boolean;
      };
      const firstOk = editor.focusFirst();
      const firstTag = editor.shadowRoot?.activeElement?.tagName ?? "";
      const lastOk = editor.focusLast();
      const lastTag = editor.shadowRoot?.activeElement?.tagName ?? "";
      const detached = document.createElement(
        "mailquilt-editor"
      ) as HTMLElement & {
        focusFirst: () => boolean;
      };
      return {
        detachedOk: detached.focusFirst(),
        firstOk,
        firstTag,
        lastOk,
        lastTag,
      };
    });

    expect(editorFocus.firstOk).toBe(true);
    expect(editorFocus.firstTag).not.toBe("");
    expect(editorFocus.lastOk).toBe(true);
    expect(editorFocus.lastTag).not.toBe("");
    expect(editorFocus.detachedOk).toBe(false);

    // Also verify focusFirst/focusLast work when hosted inside a modal <dialog>.
    const dialogFocus = await page.evaluate(async () => {
      const dialog = document.createElement("dialog");
      const editor = document.createElement(
        "mailquilt-editor"
      ) as HTMLElement & {
        focusFirst: () => boolean;
        focusLast: () => boolean;
        updateComplete: Promise<boolean>;
        value: unknown;
      };
      const existing = document.querySelector("mailquilt-editor") as
        | (HTMLElement & { value: unknown })
        | null;
      if (!existing) {
        throw new Error("Expected existing mailquilt-editor");
      }
      editor.value = existing.value;
      dialog.append(editor);
      document.body.append(dialog);
      dialog.showModal();
      await editor.updateComplete;
      const firstOk = editor.focusFirst();
      const firstInEditor = Boolean(editor.shadowRoot?.activeElement);
      const lastOk = editor.focusLast();
      const lastInEditor = Boolean(editor.shadowRoot?.activeElement);
      dialog.close();
      dialog.remove();
      return { firstInEditor, firstOk, lastInEditor, lastOk };
    });

    expect(dialogFocus).toStrictEqual({
      firstInEditor: true,
      firstOk: true,
      lastInEditor: true,
      lastOk: true,
    });

    await page.goto("/shell.html");
    const shellFocus = await page.evaluate(async () => {
      const shell = document.querySelector("mailquilt-shell") as HTMLElement & {
        focusFirst: () => boolean;
        focusLast: () => boolean;
        updateComplete: Promise<boolean>;
      };
      await shell.updateComplete;
      const firstOk = shell.focusFirst();
      const firstActive = Boolean(
        shell.shadowRoot?.activeElement ||
        shell.shadowRoot?.querySelector("mailquilt-editor")?.shadowRoot
          ?.activeElement
      );
      const lastOk = shell.focusLast();
      const lastActive = Boolean(
        shell.shadowRoot?.activeElement ||
        shell.shadowRoot?.querySelector("mailquilt-editor")?.shadowRoot
          ?.activeElement
      );
      return { firstActive, firstOk, lastActive, lastOk };
    });

    expect(shellFocus).toStrictEqual({
      firstActive: true,
      firstOk: true,
      lastActive: true,
      lastOk: true,
    });
  });

  test("focusFirst and focusLast return false inside inert ancestor and target open internal modal dialog", async ({
    page,
  }) => {
    await openTestPage(page);
    const inertResult = await page.evaluate(async () => {
      const existing = document.querySelector("mailquilt-editor") as
        | (HTMLElement & { value: unknown })
        | null;
      if (!existing) {
        throw new Error("Expected existing mailquilt-editor");
      }
      const wrapper = document.createElement("div");
      wrapper.inert = true;
      const editor = document.createElement(
        "mailquilt-editor"
      ) as HTMLElement & {
        focusFirst: () => boolean;
        focusLast: () => boolean;
        updateComplete: Promise<boolean>;
        value: unknown;
      };
      editor.value = existing.value;
      wrapper.append(editor);
      document.body.append(wrapper);
      await editor.updateComplete;
      const firstOk = editor.focusFirst();
      const firstActive = editor.shadowRoot?.activeElement ?? null;
      const lastOk = editor.focusLast();
      const lastActive = editor.shadowRoot?.activeElement ?? null;
      wrapper.remove();
      return {
        firstActive: firstActive !== null,
        firstOk,
        lastActive: lastActive !== null,
        lastOk,
      };
    });

    expect(inertResult).toStrictEqual({
      firstActive: false,
      firstOk: false,
      lastActive: false,
      lastOk: false,
    });

    const modalResult = await page.evaluate(async () => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        allowHtmlMode: boolean;
        focusFirst: () => boolean;
        focusLast: () => boolean;
        openHtmlSwitch: () => void;
        updateComplete: Promise<boolean>;
      };
      editor.allowHtmlMode = true;
      editor.openHtmlSwitch();
      await editor.updateComplete;
      const dialog = editor.shadowRoot?.querySelector(
        '[data-testid="html-switch-dialog"]'
      );
      if (!dialog) {
        throw new Error("Expected html-switch-dialog");
      }
      const buttons = [...dialog.querySelectorAll("button:not(:disabled)")];
      const firstOk = editor.focusFirst();
      const firstActive = editor.shadowRoot?.activeElement;
      const lastOk = editor.focusLast();
      const lastActive = editor.shadowRoot?.activeElement;
      return {
        firstIsModalFirst: firstActive === buttons[0],
        firstOk,
        lastIsModalLast: lastActive === buttons.at(-1),
        lastOk,
      };
    });

    expect(modalResult).toStrictEqual({
      firstIsModalFirst: true,
      firstOk: true,
      lastIsModalLast: true,
      lastOk: true,
    });
  });

  test("focusLast in Full HTML Mode skips read-only html-preview-iframe", async ({
    page,
  }) => {
    await openTestPage(page);
    const htmlDoc = createHtmlEmail({
      html: "<!doctype html><html><body><p>Hello</p></body></html>",
    });
    const result = await page.evaluate(async (doc) => {
      const editor = document.querySelector(
        "mailquilt-editor"
      ) as HTMLElement & {
        allowHtmlMode: boolean;
        focusLast: () => boolean;
        updateComplete: Promise<boolean>;
        value: unknown;
      };
      editor.allowHtmlMode = true;
      editor.value = doc;
      await editor.updateComplete;
      const iframe = editor.shadowRoot?.querySelector(
        '[data-testid="html-preview-iframe"]'
      );
      const iframeTabIndex = iframe?.getAttribute("tabindex") ?? null;
      const lastOk = editor.focusLast();
      let active: Element | null | undefined = document.activeElement;
      while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
      }
      return {
        activeIsIframe: active === iframe,
        activeTag: active?.tagName ?? "",
        iframeTabIndex,
        lastOk,
      };
    }, htmlDoc);

    expect(result.iframeTabIndex).toBe("-1");
    expect(result.lastOk).toBe(true);
    expect(result.activeIsIframe).toBe(false);
    expect(result.activeTag).not.toBe("IFRAME");
  });

  test("--mq-min-height overrides default 600px and inherits from parent containers on editor and shell", async ({
    page,
  }) => {
    await openTestPage(page);
    const heights = await page.evaluate(() => {
      const editor = document.querySelector("mailquilt-editor");
      const app = editor?.shadowRoot?.querySelector(".app");
      if (!(editor && app)) {
        throw new Error("Expected editor and .app");
      }
      const defaultMinHeight = getComputedStyle(app).minHeight;
      const parent = editor.parentElement;
      parent?.style.setProperty("--mq-min-height", "420px");
      const inheritedMinHeight = getComputedStyle(app).minHeight;
      parent?.style.removeProperty("--mq-min-height");
      editor.style.setProperty("--mq-min-height", "480px");
      const customMinHeight = getComputedStyle(app).minHeight;
      return { customMinHeight, defaultMinHeight, inheritedMinHeight };
    });
    expect(heights).toStrictEqual({
      customMinHeight: "480px",
      defaultMinHeight: "600px",
      inheritedMinHeight: "420px",
    });

    await page.goto("/shell.html");
    const shellHeights = await page.evaluate(async () => {
      const shell = document.querySelector("mailquilt-shell") as HTMLElement & {
        updateComplete: Promise<boolean>;
        value: unknown;
      };
      await shell.updateComplete;
      const app = shell.shadowRoot
        ?.querySelector("mailquilt-editor")
        ?.shadowRoot?.querySelector(".app");
      if (!app) {
        throw new Error("Expected inner editor .app inside shell");
      }
      const defaultMinHeight = getComputedStyle(app).minHeight;
      const parent = shell.parentElement;
      parent?.style.setProperty("--mq-min-height", "420px");
      const inheritedMinHeight = getComputedStyle(app).minHeight;
      parent?.style.removeProperty("--mq-min-height");
      shell.style.setProperty("--mq-min-height", "480px");
      const customMinHeight = getComputedStyle(app).minHeight;
      return { customMinHeight, defaultMinHeight, inheritedMinHeight };
    });
    expect(shellHeights).toStrictEqual({
      customMinHeight: "480px",
      defaultMinHeight: "600px",
      inheritedMinHeight: "420px",
    });
  });
});
