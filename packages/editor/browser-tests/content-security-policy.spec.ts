import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  blockWith,
  boxOf,
  canvas,
  centerOf,
  checkPanel,
  currentValue,
  dropIndicator,
  handleOf,
  inboxFrame,
  layoutTile,
  letGo,
  moveTo,
  openCheck,
  openAddPanel,
  openStyle,
  openTestPage,
  pasteHtml,
  pickUp,
  setValue,
  styleSetting,
  TALL_VIEWPORT,
  test,
  textBlock,
  tooltip,
  undoButton,
} from "./helpers.js";

test.use({ viewport: TALL_VIEWPORT });

/** Two Columns, with a Row background and Block settings that aren't defaults. */
const STYLED_EMAIL = {
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "text-one",
              props: {
                color: "#b91c1c",
                content: {
                  content: [
                    {
                      content: [{ text: "One", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
                fontSize: 20,
              },
              type: "text",
            },
          ],
          id: "column-0",
          props: {},
          width: 50,
        },
        {
          blocks: [
            {
              id: "button",
              props: { backgroundColor: "#0f766e", label: "Buy" },
              type: "button",
            },
          ],
          id: "column-1",
          props: {},
          width: 50,
        },
      ],
      id: "row-0",
      props: { backgroundColor: "#e0f2fe" },
    },
  ],
  settings: {
    backgroundColor: "#fef3c7",
    fontFamily: "Arial, Helvetica, sans-serif",
    width: 600,
  },
  version: 7,
};

/**
 * Opens the test page under `style-src 'self'`, with no `'unsafe-inline'`, and
 * `img-src 'self'`, with no `data:`, and records everything the policy blocks,
 * from the page's first script on.
 */
const openUnderStrictPolicy = async (page: Page) => {
  await page.route("/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      headers: {
        ...response.headers(),
        "content-security-policy": "style-src 'self'; img-src 'self'",
      },
      response,
    });
  });
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blockedByPolicy: blocked });
    document.addEventListener(
      "securitypolicyviolation",
      ({ effectiveDirective, target }) => {
        // In the editor, the target is <mailquilt-editor>, from outside its shadow root.
        blocked.push(
          `${effectiveDirective} in <${(target as Element).localName}>`
        );
      },
      { capture: true }
    );
  });
  await openTestPage(page);
};

const openStyledEmail = async (page: Page) => {
  await setValue(page, STYLED_EMAIL);
  await expect(textBlock(page)).toHaveText("One");
};

/**
 * Everything the policy has blocked so far. The browser reports each one a
 * task later, in order, so this blocks one more style of its own and waits for
 * it.
 */
const blockedByPolicy = async (page: Page) => {
  const marker = await page.evaluateHandle(() => {
    const element = document.createElement("output");
    document.body.append(element);
    element.setAttribute("style", "color: red");
    return element;
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        (Reflect.get(window, "blockedByPolicy") as string[]).at(-1)
      )
    )
    .toBe("style-src-attr in <output>");
  await marker.evaluate((element) => element.remove());
  return page.evaluate(() =>
    (Reflect.get(window, "blockedByPolicy") as string[]).slice(0, -1)
  );
};

test(
  "under a strict policy, the canvas shows the email with its settings, and nothing is blocked",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openUnderStrictPolicy(page);

    // As first shown, before any change could set its styles again.
    const email = canvas(page).getByTestId("email");
    await expect(email).toHaveCSS("width", "600px");
    await expect(email).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(email).toHaveCSS("font-family", /^Arial/u);

    await openStyledEmail(page);
    await expect(email).toHaveCSS("background-color", "rgb(254, 243, 199)");
    await expect(canvas(page).getByTestId("row")).toHaveCSS(
      "background-color",
      "rgb(224, 242, 254)"
    );
    const columns = canvas(page).getByTestId("column");
    await expect(columns).toHaveCount(2);
    for (const column of await columns.all()) {
      await expect(column).toHaveCSS("width", "300px");
    }
    await expect(blockWith(page, "One")).toHaveCSS("color", "rgb(185, 28, 28)");
    await expect(blockWith(page, "One")).toHaveCSS("font-size", "20px");
    await expect(canvas(page).getByTestId("button-face")).toHaveCSS(
      "background-color",
      "rgb(15, 118, 110)"
    );
    // Expanding inline Border in the Inspector must also stay free of inline style violations.
    await blockWith(page, "One").click();
    await canvas(page)
      .getByTestId("inline-border")
      .getByRole("button", { name: "Border: None" })
      .click();
    await expect(
      canvas(page)
        .getByTestId("inline-border")
        .getByRole("button", { name: "Solid" })
    ).toBeVisible();
    // Its pictures of the layouts set inline styles too, which nothing may block.
    await openAddPanel(page);
    await expect(layoutTile(page, "50/50")).toBeVisible();
    // Email style swatches, the shared color shade and each font's own face set
    // inline styles too.
    await openStyle(page);
    await styleSetting(page, "Buttons").click();
    await expect(
      canvas(page).getByRole("slider", { name: "Buttons shade" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await styleSetting(page, "Headings").click();
    await expect(
      canvas(page).getByRole("option", { name: "Georgia" })
    ).toBeVisible();

    expect(await blockedByPolicy(page)).toStrictEqual([]);
  }
);

test(
  "under a strict policy, a drag shows its Block and the drop line, a tooltip shows by its button, and nothing is blocked",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openUnderStrictPolicy(page);
    await openStyledEmail(page);

    await pickUp(page, handleOf(page, "One"));
    const lifted = canvas(page).locator('[role="group"][data-drag-ghost]');
    await expect(lifted).toHaveCSS("color", "rgb(185, 28, 28)");
    // Over the top of the Button, to land above it.
    const target = await boxOf(canvas(page).getByTestId("button-face"));
    await moveTo(page, { x: target.x + target.width / 2, y: target.y + 2 });
    const line = dropIndicator(page);
    await expect(line).toBeVisible();
    const shown = await boxOf(line);
    expect(Math.abs(shown.y - target.y)).toBeLessThan(24);
    expect(shown.width).toBeGreaterThan(200);
    await letGo(page);

    const { rows } = await currentValue(page);
    const [row] = rows;
    expect(
      row?.columns.map(({ blocks }) => blocks.map(({ id }) => id))
    ).toStrictEqual([[], ["text-one", "button"]]);

    await undoButton(page).hover();
    await expect(tooltip(page)).toBeVisible();
    const tip = await centerOf(tooltip(page));
    const button = await centerOf(undoButton(page));
    expect(Math.abs(tip.x - button.x)).toBeLessThan(2);

    expect(await blockedByPolicy(page)).toStrictEqual([]);
  }
);

test(
  "under a strict policy, text pasted from Google Docs or Word keeps its bold, italic and underline, and nothing is blocked",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openUnderStrictPolicy(page);
    await textBlock(page).click();
    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+a");

    // Google Docs wraps what it copies in a <b> that isn't bold, and formats with
    // inline styles. Word formats with a style sheet too, and quotes in its own way.
    await pasteHtml(
      textBlock(page),
      `<html><head><style><!-- span.Emphasis { font-style: italic } --></style></head><body><b style="font-weight:normal"><p class=MsoNormal><span style='font-weight:700'>bold</span><span class=Emphasis>italic</span><span style="text-decoration:underline">under</span><span>plain</span></p></b></body></html>`
    );

    await expect(textBlock(page)).toHaveText("bolditalicunderplain");
    const { rows } = await currentValue(page);
    const props = rows[0]?.columns[0]?.blocks[0]?.props as {
      content: { content: { content: unknown[] }[] };
    };
    expect(props.content.content[0]?.content).toStrictEqual([
      { marks: [{ type: "bold" }], text: "bold", type: "text" },
      { marks: [{ type: "italic" }], text: "italic", type: "text" },
      { marks: [{ type: "underline" }], text: "under", type: "text" },
      { text: "plain", type: "text" },
    ]);
    expect(await blockedByPolicy(page)).toStrictEqual([]);
  }
);

test(
  "under a strict policy, pasted styles respect inline vs sheet precedence, selector specificity, and skip invalid selectors",
  { tag: "@cross-browser" },
  async ({ page }) => {
    await openUnderStrictPolicy(page);
    await textBlock(page).click();
    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+a");

    await pasteHtml(
      textBlock(page),
      `<html><head><style>
      @namespace svg "http://www.w3.org/2000/svg";
      .make-bold { font-weight: bold; }
      #keep-italic { font-style: italic; }
      span { font-style: normal; }
      .important-bold { font-weight: bold !important; }
      svg|a, .safe-under { text-decoration: underline; }
      .a.b, .c.d { font-style: normal; }
      :nth-child(1 of #kept), :nth-last-child(1 of #last-kept) { font-style: italic; }
    </style></head><body><p>
      <span class="make-bold" style="font-weight: normal">plain</span>
      <span id="keep-italic">italic</span>
      <span class="important-bold" style="font-weight: normal">imp-sheet</span>
      <span class="safe-under">under</span>
      <span class="a b" id="kept">nth</span>
      <span class="c d" id="last-kept">last</span>
    </p></body></html>`
    );

    const { rows } = await currentValue(page);
    const props = rows[0]?.columns[0]?.blocks[0]?.props as {
      content: { content: { content: unknown[] }[] };
    };
    expect(props.content.content[0]?.content).toStrictEqual([
      { text: "plain ", type: "text" },
      { marks: [{ type: "italic" }], text: "italic", type: "text" },
      { text: " ", type: "text" },
      { marks: [{ type: "bold" }], text: "imp-sheet", type: "text" },
      { text: " ", type: "text" },
      { marks: [{ type: "underline" }], text: "under", type: "text" },
      { text: " ", type: "text" },
      { marks: [{ type: "italic" }], text: "nth", type: "text" },
      { text: " ", type: "text" },
      { marks: [{ type: "italic" }], text: "last", type: "text" },
    ]);
    expect(await blockedByPolicy(page)).toStrictEqual([]);
  }
);

test(
  "under a strict policy, the inbox's first words skip what only phones show",
  { tag: "@cross-browser" },
  async ({ page }) => {
    await openUnderStrictPolicy(page);
    const email = structuredClone(STYLED_EMAIL);
    const [first] = email.rows[0]?.columns[0]?.blocks ?? [];
    (first as { props: object }).props = {
      ...first?.props,
      showOn: "phone",
    };
    await setValue(page, email);
    await openCheck(page);

    await expect(checkPanel(page)).toContainText("“Buy");
    await expect(checkPanel(page)).not.toContainText("“One");
    await expect(inboxFrame(page)).toBeVisible();
    expect(await blockedByPolicy(page)).toStrictEqual([]);
  }
);

test(
  "under a strict policy, HTML Block isolated shadow root, Check brand swatches, AI style drawer, and Full HTML Mode emit zero CSP violations",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openUnderStrictPolicy(page);

    // 1. HTML Block (<mq-isolated-html> via adoptedStyleSheets), AI Match Brand drawer, + Check Mode brand swatch
    await canvas(page).evaluate(async (el) => {
      const editor = el as HTMLElement & {
        ai?: unknown;
        allowHtmlBlock?: boolean;
        allowHtmlMode?: boolean;
        brand?: { colors?: { name: string; value: string }[] };
        openAi: () => void;
        updateComplete: Promise<boolean>;
        value: unknown;
      };
      editor.allowHtmlBlock = true;
      editor.allowHtmlMode = true;
      editor.brand = { colors: [{ name: "Primary", value: "#112233" }] };
      editor.ai = {
        editEmail: () => Promise.resolve({ commands: [], ok: true }),
        extractEmailStyle: () =>
          Promise.resolve({
            ok: true,
            rationale: "Stub",
            style: {},
          }),
        generateEmail: () => Promise.resolve({ ok: false, reason: "stub" }),
        insertRow: () => Promise.resolve({ ok: false, reason: "stub" }),
        rewriteText: () => Promise.resolve({ ok: false, reason: "stub" }),
      };
      editor.value = {
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "html-csp",
                    props: {
                      html: '<p id="styled-csp" style="color:#0f766e;font-weight:700">Isolated CSP preview</p>',
                    },
                    type: "html",
                  },
                  {
                    id: "btn-csp",
                    props: {
                      backgroundColor: "#ff0000",
                      href: "https://example.com",
                      label: "Shop now",
                    },
                    type: "button",
                  },
                ],
                id: "col-csp",
                props: {},
                width: 100,
              },
            ],
            id: "row-csp",
            props: {},
          },
        ],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          language: "en",
          preheader: "CSP check",
          width: 600,
        },
        version: 7,
      };
      await editor.updateComplete;
      editor.openAi();
      await editor.updateComplete;
    });
    await expect(canvas(page).getByTestId("html-block")).toBeVisible();
    await expect(
      canvas(page).getByTestId("html-block").locator("#styled-csp")
    ).toHaveCSS("color", "rgb(15, 118, 110)");
    const styleModeBtn = canvas(page).getByTestId("ai-mode-style");
    await expect(styleModeBtn).toBeVisible();
    await styleModeBtn.click();
    await expect(canvas(page).locator(".ai-style-form")).toBeVisible();

    await openCheck(page);
    await expect(
      checkPanel(page).locator('[data-action="apply-check-fix"]').first()
    ).toBeVisible();

    // 2. Full HTML Mode (byte meter, split pane, preview iframe + link click guard)
    await canvas(page).evaluate(async (el) => {
      const editor = el as HTMLElement & {
        setMode: (mode: "check" | "edit") => void;
        updateComplete: Promise<boolean>;
        value: unknown;
      };
      editor.value = {
        html: '<html lang="en"><body><p>Full HTML CSP <a id="preview-link" href="https://example.com/nav">Link</a></p></body></html>',
        kind: "html",
        settings: { language: "en", preheader: "CSP" },
        version: 7,
      };
      editor.setMode("edit");
      await editor.updateComplete;
    });
    await expect(canvas(page).getByTestId("html-mode-workspace")).toBeVisible();
    const previewIframe = canvas(page).getByTestId("html-preview-iframe");
    await expect(previewIframe).toBeVisible();
    const previewLink = previewIframe.contentFrame().locator("#preview-link");
    await expect(previewLink).toBeVisible();
    await expect(previewLink).not.toHaveAttribute("href");
    await previewLink.click();
    await expect(previewLink).toBeVisible();

    expect(await blockedByPolicy(page)).toStrictEqual([]);
  }
);
