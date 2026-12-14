import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { MailQuilt, MailQuiltShell } from "../src/index.js";
import type { MailQuiltElement, MailQuiltShellElement } from "../src/index.js";
import { afterAFrame, focusStartOfTextBlock, textBlock } from "./helpers.js";

test("onError hears a refused first document", async ({ page }) => {
  await page.goto("/?refused-first");

  await expect(page.getByTestId("errors")).toContainText("newer");
});

/**
 * Lets only the scripts the page names load, so the editor's code, which the
 * component imports once it's on the page, can't.
 */
const blockEditorCode = async (page: Page) => {
  const response = await page.request.get("/");
  const html = await response.text();
  const pageScripts = new Set(
    Array.from(
      html.matchAll(/(?:src|href)="(?<script>[^"]+\.js)"/gu),
      ({ groups }) => groups?.script
    )
  );
  await page.route("**/*.js", (route) =>
    pageScripts.has(new URL(route.request().url()).pathname)
      ? route.continue()
      : route.abort()
  );
};

// StrictMode mounts each effect twice, so each load fails twice, and these
// also cover a host without it.
test.describe("when the editor's code can't load, under StrictMode", () => {
  test("onError hears why, once", async ({ page }) => {
    await blockEditorCode(page);

    await page.goto("/?strict");

    const errors = page.getByTestId("errors");
    await expect(errors).toContainText("The editor couldn't load: ");
    // StrictMode's two loads wait on one download of the editor's code, so
    // both have failed by the frame after the first report.
    await afterAFrame(page);
    const reports = await errors.textContent();
    expect(reports?.split("\n")).toHaveLength(1);
  });

  test("with no onError, the page has one unhandled rejection", async ({
    page,
  }) => {
    const rejections: Error[] = [];
    page.on("pageerror", (error) => rejections.push(error));
    await blockEditorCode(page);

    await page.goto("/?strict&no-on-error");

    await expect.poll(() => rejections.length).toBeGreaterThan(0);
    await afterAFrame(page);
    expect(rejections).toHaveLength(1);
  });
});

const fastTyping = "The quick brown fox jumps over the lazy dog. ".repeat(3);

test("a later value replaces the email in the editor", async ({ page }) => {
  await page.goto("/");
  await expect(textBlock(page)).toHaveText("Hello");

  await page.getByRole("button", { name: "Replace email" }).click();

  await expect(textBlock(page)).toHaveText("Replaced");
});

test("boolean aria-* props render as strings on the server", () => {
  const props = { "aria-busy": true, "aria-hidden": false };
  expect(renderToString(createElement(MailQuilt, props))).toBe(
    '<mail-quilt aria-busy="true" aria-hidden="false"></mail-quilt>'
  );
  expect(renderToString(createElement(MailQuiltShell, props))).toBe(
    '<mail-quilt-shell aria-busy="true" aria-hidden="false"></mail-quilt-shell>'
  );
});

test("chrome attribute and Shell slot children render cleanly on the server", () => {
  expect(
    renderToString(
      createElement(MailQuilt, {
        blocks: ["heading", "text"],
        chrome: "docked",
        modes: ["edit"],
        preset: "simple",
      })
    )
  ).toBe('<mail-quilt chrome="docked" preset="simple"></mail-quilt>');
  expect(
    renderToString(
      createElement(
        MailQuiltShell,
        { chrome: "docked", preset: "simple" },
        createElement("button", { slot: "header-end", type: "button" }, "Save")
      )
    )
  ).toBe(
    '<mail-quilt-shell chrome="docked" preset="simple"><button slot="header-end" type="button">Save</button></mail-quilt-shell>'
  );
});

test("preset='simple' renders Quiet Sheet on MailQuilt and MailQuiltShell and updates on prop change", async ({
  page,
}) => {
  await page.goto("/?simple");
  const editor = page.locator("mail-quilt");
  await expect(editor).toHaveAttribute("preset", "simple");
  await expect(editor.getByTestId("inspector-toggle")).toBeVisible();
  await expect(editor.getByTestId("left-rail")).toHaveCount(0);

  await page.getByRole("button", { name: "Toggle preset" }).click();
  await expect(editor).toHaveAttribute("preset", "studio");
  await expect(editor.getByTestId("left-rail")).toBeVisible();

  await page.goto("/?shell&simple");
  const shell = page.locator("mail-quilt-shell");
  await expect(shell).toHaveAttribute("preset", "simple");
  await expect(shell.getByTestId("inspector-toggle")).toBeVisible();
  await expect(shell.getByTestId("left-rail")).toHaveCount(0);
});

test("other props reach the element, and a key pressed inside it reaches onKeyDown", async ({
  page,
}) => {
  for (const [query, tag] of [
    ["/", "mail-quilt"],
    ["/?shell", "mail-quilt-shell"],
  ] as const) {
    await page.goto(query);
    const element = page.locator(tag);
    await expect(element).toHaveClass("host-editor");
    await expect(element).toHaveAttribute("aria-busy", "true");
    await expect(element).toHaveAttribute("aria-hidden", "false");
    await expect(element).toHaveAttribute("aria-label", "Newsletter");
    await expect(element).toHaveAttribute("id", "newsletter");
    await expect(element).toHaveAttribute("role", "region");
    await expect(element).toHaveAttribute("theme", "dark");
    await expect(element).toHaveAttribute("title", "Weekly");
    await expect(element).toHaveCSS("min-height", "123px");
    // `false` leaves them off, as React 18 would write the text "false".
    await expect(element).not.toHaveAttribute("hidden");
    await expect(element).not.toHaveAttribute("inert");

    if (query === "/") {
      await page.getByRole("button", { name: "Toggle hidden" }).click();
      await expect(element).toHaveAttribute("hidden");
      await page.getByRole("button", { name: "Toggle hidden" }).click();
      await expect(element).not.toHaveAttribute("hidden");

      await page.getByRole("button", { name: "Toggle inert" }).click();
      await expect(element).toHaveAttribute("inert");
      await page.getByRole("button", { name: "Toggle inert" }).click();
      await expect(element).not.toHaveAttribute("inert");
    }

    await expect(textBlock(page)).toHaveText("Hello");
    await textBlock(page).click();
    await page.keyboard.press("Shift");
    await expect(page.getByTestId("key-count")).not.toHaveText("0");
  }
});

test("theme can change after the editor has started", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("mail-quilt")).toHaveAttribute("theme", "dark");

  await page.getByRole("button", { name: "Change theme" }).click();

  await expect(page.locator("mail-quilt")).toHaveAttribute("theme", "light");
});

test("Host app properties reach the element, unchanged ones aren't rewritten, and removing one clears it", async ({
  page,
}) => {
  for (const [query, tag] of [
    ["/", "mail-quilt"],
    ["/?shell", "mail-quilt-shell"],
  ] as const) {
    await page.goto(query);
    await expect(textBlock(page)).toHaveText("Hello");

    const element = page.locator(tag);
    const snapshot = await element.evaluate(
      async (el: MailQuiltElement | MailQuiltShellElement) => ({
        fonts: el.fonts,
        mergeTags: el.mergeTags,
        savedRows: el.savedRows?.map(({ name }) => name),
        sender: el.sender,
        sent: await el.sendTest?.({
          html: "<p>Hello</p>",
          subject: "Spring roast",
          text: "Hello",
        }),
        socialIconsUrl: el.socialIconsUrl,
        starterEmails: el.starterEmails?.map(({ name }) => name),
        strings: el.strings,
        subject: el.subject,
        uploaded: await el.uploadImage?.(new File(["x"], "photo.png"), {
          signal: new AbortController().signal,
        }),
      })
    );

    expect(snapshot).toEqual({
      fonts: [
        {
          fallback: "Georgia, serif",
          name: "Fraunces",
          url: "https://fonts.googleapis.com/css2?family=Fraunces",
        },
      ],
      mergeTags: [
        { label: "First name", name: "first_name", sample: "Ana" },
        { name: "unsubscribe_url", unsubscribe: true },
      ],
      savedRows: ["Footer"],
      sender: "Northbound",
      sent: "Sent Spring roast",
      socialIconsUrl: "https://cdn.example/mail-icons/",
      starterEmails: ["Letter"],
      strings: { "topBar.undo": "Annuler" },
      subject: "Spring roast",
      uploaded: { url: "https://cdn.example/photo.png" },
    });

    if (query === "/") {
      await element.evaluate((el) => {
        const counts = { sender: 0, socialIconsUrl: 0 };
        for (const name of ["sender", "socialIconsUrl"] as const) {
          let proto: object | null = Object.getPrototypeOf(el);
          let descriptor: PropertyDescriptor | undefined;
          while (proto && !descriptor) {
            descriptor = Object.getOwnPropertyDescriptor(proto, name);
            proto = Object.getPrototypeOf(proto);
          }
          Object.defineProperty(el, name, {
            configurable: true,
            get() {
              return descriptor?.get?.call(this);
            },
            set(next: unknown) {
              counts[name] += 1;
              descriptor?.set?.call(this, next);
            },
          });
        }
        (
          window as unknown as { __setterCounts: typeof counts }
        ).__setterCounts = counts;
      });

      await page.getByRole("button", { name: "Replace email" }).click();
      await expect(textBlock(page)).toHaveText("Replaced");
      const afterValueChange = await page.evaluate(
        () =>
          (window as unknown as { __setterCounts: Record<string, number> })
            .__setterCounts
      );
      expect(afterValueChange).toEqual({ sender: 0, socialIconsUrl: 0 });
    }

    await page
      .getByRole("button", { name: "Remove optional host props" })
      .click();
    await expect
      .poll(() =>
        element.evaluate((el: MailQuiltElement | MailQuiltShellElement) => [
          el.sender,
          el.uploadImage,
        ])
      )
      .toEqual([undefined, undefined]);

    if (query === "/") {
      const afterRemoval = await page.evaluate(
        () =>
          (window as unknown as { __setterCounts: Record<string, number> })
            .__setterCounts
      );
      expect(afterRemoval).toEqual({ sender: 1, socialIconsUrl: 0 });
    }
  }
});

test("a new onChange each render replaces the last, so each edit calls it once", async ({
  page,
}) => {
  await page.goto("/");
  await focusStartOfTextBlock(page);

  await page.keyboard.type("Oh ");

  await expect(page.getByTestId("latest-document")).toContainText("Oh Hello");
  await expect(page.getByTestId("change-count")).toHaveText("3");
});

test("a controlled editor removed and shown again opens the latest email, and its changes still reach onChange", async ({
  page,
}) => {
  await page.goto("/");
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Oh ");
  await expect(page.getByTestId("latest-document")).toContainText("Oh Hello");

  const toggle = page.getByRole("button", { name: "Toggle editor" });
  await toggle.click();
  await expect(textBlock(page)).toHaveCount(0);
  await toggle.click();

  await expect(textBlock(page)).toHaveText("Oh Hello");
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Back ");
  await expect(page.getByTestId("latest-document")).toContainText(
    "Back Oh Hello"
  );
});

const calls = (page: Page) => page.getByTestId("ref-calls");

test.describe("a callback ref", () => {
  test("is only called once the element has its email, and cleaned up when the editor is removed", async ({
    page,
  }) => {
    await page.goto("/?callback-ref");
    await expect(calls(page)).toContainText("email");

    await page.getByRole("button", { name: "Toggle editor" }).click();

    await expect(calls(page)).toHaveText("email, cleanup");
  });
});

// StrictMode mounts each effect twice, so it also covers a host without it.
test("passing each onChange document back into value keeps the cursor, under StrictMode", async ({
  page,
}) => {
  await page.goto("/?strict");
  await focusStartOfTextBlock(page);

  // As fast as it goes, so keys land between each commit and its effects. A
  // document that reaches `value` after the next key would load, losing that
  // key, the cursor and undo history.
  await page.keyboard.type(fastTyping);

  await expect(textBlock(page)).toHaveText(`${fastTyping}Hello`);
  await expect(textBlock(page)).toBeFocused();
});

test("ref exposes apply(), select(), getSelection(), and subscribeOperations() synced with controlled React state", async ({
  page,
}) => {
  await page.goto("/");
  await expect(textBlock(page)).toHaveText("Hello");
  await textBlock(page).click();
  await expect(textBlock(page)).toBeFocused();

  const result = await page.evaluate(() => {
    const editor = (
      window as unknown as { __editorRef?: MailQuiltElement | null }
    ).__editorRef;
    if (!editor) {
      throw new Error("Expected MailQuilt ref to be attached");
    }
    const batches: string[][] = [];
    const stop = editor.subscribeOperations((operations) => {
      batches.push(operations.map((operation) => operation.type));
    });
    editor.select({ blockId: "block-1" });
    const selection = editor.getSelection();
    const applied = editor.apply({
      blockId: "block-1",
      props: {
        content: {
          content: [
            {
              content: [{ text: "Via React ref", type: "text" }],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
      },
      type: "updateBlockProps",
    });
    stop();
    return { applied, batches, selection };
  });

  expect(result).toStrictEqual({
    applied: { ok: true },
    batches: [["setProps"]],
    selection: { blockId: "block-1" },
  });
  await expect(textBlock(page)).toHaveText("Via React ref");
  await expect(textBlock(page)).toBeFocused();
  await expect(page.getByTestId("change-count")).toHaveText("1");
  await expect(page.getByTestId("latest-document")).toContainText(
    "Via React ref"
  );
});

test("forwards customBlocks and allowHtmlBlock props on MailQuilt and MailQuiltShell", async ({
  page,
}) => {
  await page.goto("/?v5");
  await expect(textBlock(page)).toHaveText("Hello");
  await expect(page.getByTestId("v5-exports")).toHaveText("1:countdown");

  const editor = page.locator("mail-quilt");
  await expect
    .poll(() =>
      editor.evaluate((el: MailQuiltElement) => ({
        allowHtmlBlock: el.allowHtmlBlock,
        customTypes: el.customBlocks?.map((def) => def.type),
      }))
    )
    .toEqual({ allowHtmlBlock: true, customTypes: ["promo-card"] });

  // Add panel shows both HTML (opted in) and Custom Promo Card.
  await editor
    .getByTestId("left-rail")
    .getByRole("button", { exact: true, name: "Add" })
    .click();
  const addPanel = editor.getByTestId("add-panel");
  await expect(
    addPanel.getByRole("button", { name: "Add HTML Block" })
  ).toBeVisible();
  await expect(
    addPanel.getByRole("button", { name: "Add Promo Card Block" })
  ).toBeVisible();

  // Toggling allowHtmlBlock off hides HTML block immediately.
  await page.getByRole("button", { name: "Toggle HTML block" }).click();
  await expect(
    addPanel.getByRole("button", { name: "Add HTML Block" })
  ).toHaveCount(0);

  // MailQuiltShell forwards both props as well.
  await page.goto("/?shell&v5");
  await expect(textBlock(page)).toHaveText("Hello");
  const shell = page.locator("mail-quilt-shell");
  await expect
    .poll(() =>
      shell.evaluate((el: MailQuiltShellElement) => ({
        allowHtmlBlock: el.allowHtmlBlock,
        customTypes: el.customBlocks?.map((def) => def.type),
      }))
    )
    .toEqual({ allowHtmlBlock: true, customTypes: ["promo-card"] });
});

test("forwards presence, comments, onPresenceChange, and ref.applyRemote() on MailQuilt", async ({
  page,
}) => {
  await page.goto("/?collab");
  await expect(textBlock(page)).toHaveText("Hello");

  const editor = page.locator("mail-quilt");
  await expect(editor.getByTestId("presence-stack")).toBeVisible();
  await expect(editor.getByTestId("comments-toggle")).toContainText("1");

  await textBlock(page).click();
  await expect(page.getByTestId("presence-log")).toContainText("edit:block:");

  const applied = await page.evaluate(() => {
    const el = (window as unknown as { __editorRef?: MailQuiltElement | null })
      .__editorRef;
    const doc = el?.value;
    const block =
      doc && doc.kind === "blocks"
        ? doc.rows[0]?.columns[0]?.blocks[0]
        : undefined;
    if (!(el && block && block.type === "text")) {
      return null;
    }
    return el.applyRemote([
      {
        blockId: block.id,
        previousProps: { content: block.props.content },
        props: {
          content: {
            content: [
              {
                content: [{ text: "Remote via React ref", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        type: "setProps",
      },
    ]);
  });

  expect(applied).toStrictEqual({ appliedCount: 1, ok: true });
  await expect(textBlock(page)).toHaveText("Remote via React ref");
});
