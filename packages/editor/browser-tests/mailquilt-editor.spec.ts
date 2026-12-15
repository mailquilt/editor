import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import { ar } from "../src/locales/ar.js";
import {
  addPanel,
  openAddPanel,
  addSecondTextBlock,
  announcement,
  blockWith,
  boxOf,
  canvas,
  changeCount,
  changesSince,
  chooseLayout,
  copySelection,
  currentValue,
  emailWith,
  emailWithLink,
  exportHtml,
  focusStartOfTextBlock,
  hostEvents,
  inlineIn,
  latestDocument,
  linkUrlField,
  openTestPage,
  pasteHtml,
  pretendPlatform,
  redo,
  redoByKey,
  savedInline,
  setEmail,
  settle,
  setValue,
  stopClock,
  structure,
  test,
  textBlock,
  undo,
  undoByKey,
  watchPrevented,
} from "./helpers.js";

/** The text of the first Block, as the host last received it. */
const savedText = async (page: Page) => {
  const inline = await savedInline(page);
  return inline?.[0]?.text;
};

/** The text of the first Block, read synchronously from `mailquilt-editor.value`. */
const currentText = async (page: Page) =>
  inlineIn(await currentValue(page))?.[0]?.text;

test.beforeEach(async ({ page }) => {
  await openTestPage(page);
});

test("typing fires mq-change with the new document", async ({ page }) => {
  await focusStartOfTextBlock(page);

  await page.keyboard.type("Oh ");

  await expect(textBlock(page)).toHaveText("Oh Hello");
  await expect(changeCount(page)).toHaveText("3");
  await expect.poll(() => savedText(page)).toBe("Oh Hello");
});

test("a value set before the element is defined still opens", async ({
  page,
}) => {
  const html = await page.evaluate(
    async (email) => {
      const late = document.createElement(
        "mailquilt-editor-late"
      ) as MailquiltEditor;
      late.value = email;
      document.body.append(late);
      const defined = customElements.get(
        "mailquilt-editor"
      ) as typeof MailquiltEditor;
      customElements.define("mailquilt-editor-late", class extends defined {});
      return await late.exportHtml();
    },
    emailWith([[["Early"]]])
  );

  expect(html).toContain("Early");
});

test("mq-change reaches listeners outside the element", async ({ page }) => {
  const expectChanges = await changesSince(page);
  await focusStartOfTextBlock(page);

  await page.keyboard.type("A");

  await expectChanges(1);
});

test("exportHtml returns the final HTML, loading the HTML compiler only when called", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.reload();
  await focusStartOfTextBlock(page);
  await page.keyboard.type("Hi ");
  expect(requests.filter((url) => url.includes("compile-html"))).toEqual([]);

  const html = await exportHtml(page);

  expect(requests.filter((url) => url.includes("compile-html"))).toHaveLength(
    1
  );
  expect(html).toMatch(/^<!doctype html>/iu);
  expect(html).toContain("Hi Hello");
});

test("host CSS doesn't reach the canvas", async ({ page }) => {
  // Proves the unfriendly CSS and Tailwind's reset are really on the page.
  const hostParagraph = page.getByTestId("host-paragraph");
  await expect(hostParagraph).toHaveCSS("color", "rgb(255, 0, 0)");
  await expect(hostParagraph).toHaveCSS("margin-top", "50px");
  await expect(page.getByRole("main")).toHaveCSS("display", "flex");
  await expect(page.getByRole("button", { name: "Host button" })).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)"
  );

  const paragraph = textBlock(page).locator("p");
  await expect(paragraph).toBeVisible();
  const look = () =>
    paragraph.evaluate((element) => {
      const style = getComputedStyle(element);
      const text = element.closest('[role="textbox"]') ?? element;
      return {
        backgroundColor: style.backgroundColor,
        color: style.color,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        letterSpacing: style.letterSpacing,
        lineHeight: style.lineHeight,
        marginTop: style.marginTop,
        paddingTop: style.paddingTop,
        textTransform: style.textTransform,
        whiteSpaceCollapse: getComputedStyle(text).whiteSpaceCollapse,
      };
    });
  const withHostCss = await look();

  await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      sheet.disabled = true;
    }
  });

  expect(withHostCss).toStrictEqual(await look());
});

test("on a right-to-left host page, the editor and the email stay left to right, as the export is", async ({
  page,
}) => {
  await page.evaluate(() =>
    document.documentElement.setAttribute("dir", "rtl")
  );
  await chooseLayout(page, 1, "50/50");

  const columns = canvas(page).getByTestId("column");
  const first = await boxOf(columns.nth(0));
  const second = await boxOf(columns.nth(1));
  expect(first.x).toBeLessThan(second.x);
  await openAddPanel(page);
  const rail = await boxOf(canvas(page).getByTestId("left-rail"));
  const workspace = await boxOf(canvas(page).getByTestId("workspace"));
  const inspector = await boxOf(canvas(page).getByTestId("more-panel"));
  const panel = await boxOf(addPanel(page));
  expect(rail.x).toBeLessThan(workspace.x);
  expect(workspace.x).toBeLessThan(inspector.x);
  expect(panel.x).toBeLessThan(workspace.x + workspace.width / 2);
});

test("with an RTL UI locale (Arabic), editor chrome mirrors to RTL while an LTR email canvas stays LTR and passes WCAG 2.2 AA", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await chooseLayout(page, 1, "50/50");
  await canvas(page).evaluate(async (element, arabicStrings) => {
    const editor = element as MailquiltEditor;
    editor.strings = arabicStrings;
    await editor.updateComplete;
  }, ar);

  const app = canvas(page).locator(".app");
  await expect(app).toHaveAttribute("dir", "rtl");
  await expect(app).toHaveCSS("direction", "rtl");

  // Email canvas keeps its own LTR direction when the email itself is LTR
  const email = canvas(page).getByTestId("email");
  await expect(email).toHaveAttribute("dir", "ltr");
  const columns = canvas(page).getByTestId("column");
  const first = await boxOf(columns.nth(0));
  const second = await boxOf(columns.nth(1));
  expect(first.x).toBeLessThan(second.x);

  // Chrome mirrors: rail on the right, workspace in the middle, inspector on the left,
  // with outer float gaps preserved on both outer edges and between rail and Add panel
  await openAddPanel(page);
  const appBox = await boxOf(app);
  const rail = await boxOf(canvas(page).locator(".left-rails"));
  const workspace = await boxOf(canvas(page).getByTestId("workspace"));
  const inspector = await boxOf(canvas(page).getByTestId("more-panel"));
  const panel = await boxOf(addPanel(page));
  expect(rail.x).toBeGreaterThan(workspace.x);
  expect(inspector.x).toBeLessThan(workspace.x);
  expect(panel.x).toBeGreaterThan(workspace.x + workspace.width / 2);
  expect(inspector.x - appBox.x).toBeGreaterThanOrEqual(8);
  expect(
    appBox.x + appBox.width - (rail.x + rail.width)
  ).toBeGreaterThanOrEqual(8);
  expect(rail.x - (panel.x + panel.width)).toBeGreaterThanOrEqual(4);

  // Horizontal arrow keys follow visual direction in RTL mode tabs:
  // Edit is on the right, Style in the middle, Check on the left.
  const modeTabs = canvas(page).locator('.modes [role="tab"]');
  const editTab = modeTabs.nth(0);
  const styleTab = modeTabs.nth(1);
  const checkTab = modeTabs.nth(2);
  const editTabBox = await boxOf(editTab);
  const styleTabBox = await boxOf(styleTab);
  const checkTabBox = await boxOf(checkTab);
  expect(editTabBox.x).toBeGreaterThan(styleTabBox.x);
  expect(styleTabBox.x).toBeGreaterThan(checkTabBox.x);
  await editTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(styleTab).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(checkTab).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(styleTab).toBeFocused();

  // WCAG 2.2 AA check in RTL light and dark themes
  const lightA11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(lightA11y.violations).toStrictEqual([]);

  await canvas(page).evaluate(async (element) => {
    element.setAttribute("theme", "dark");
    await (element as MailquiltEditor).updateComplete;
  });
  const darkA11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(darkA11y.violations).toStrictEqual([]);

  // HTML Mode split seam follows visual left/right direction in RTL
  await canvas(page).evaluate(async (element) => {
    const editor = element as MailquiltEditor;
    editor.allowHtmlMode = true;
    editor.setMode("edit");
    editor.value = {
      html: "<!doctype html><html><body><p>Hello</p></body></html>",
      kind: "html",
      settings: {},
      version: 7,
    };
    await editor.updateComplete;
  });
  const seam = canvas(page).locator(".html-split-seam");
  await expect(seam).toBeVisible();
  const initialSeam = await boxOf(seam);
  await seam.focus();
  await page.keyboard.press("ArrowLeft");
  const leftSeam = await boxOf(seam);
  expect(leftSeam.x).toBeLessThan(initialSeam.x);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const rightSeam = await boxOf(seam);
  expect(rightSeam.x).toBeGreaterThan(initialSeam.x);
});

test("moving the element keeps the email editable", async ({ page }) => {
  await focusStartOfTextBlock(page);
  await page.keyboard.type("ab");

  await canvas(page).evaluate((element) => {
    const parent = element.parentElement;
    element.remove();
    parent?.append(element);
  });

  await expect(textBlock(page)).toHaveText("abHello");
  await focusStartOfTextBlock(page);
  await page.keyboard.type("c");
  await expect(textBlock(page)).toHaveText("cabHello");
  await expect.poll(() => savedText(page)).toBe("cabHello");
});

test("a detached element creates no text editors until it's attached again", async ({
  page,
}) => {
  const editorsWhileDetached = await canvas(page).evaluate(async (element) => {
    const mailquilt = element as MailquiltEditor;
    // A different document, so the element has an update waiting when it leaves.
    const different = mailquilt.value;
    if (different && different.kind !== "html") {
      different.settings.width = 500;
    }
    mailquilt.value = different;
    const parent = mailquilt.parentElement;
    mailquilt.remove();
    await mailquilt.updateComplete;
    const count =
      mailquilt.shadowRoot?.querySelectorAll("[contenteditable]").length;
    parent?.append(mailquilt);
    return count;
  });

  expect(editorsWhileDetached).toBe(0);
  await expect(textBlock(page)).toHaveText("Hello");
});

test("repeated spaces typed in a Text Block are saved as typed", async ({
  page,
}) => {
  await focusStartOfTextBlock(page);

  await page.keyboard.type("a   b ");
  await expect(textBlock(page)).toHaveText("a   b Hello");

  expect(await structure(page)).toStrictEqual([[["a   b Hello"]]]);
});

test.describe("undo and redo while typing", () => {
  test("Control+Y also redoes", async ({ page }) => {
    test.skip(process.platform === "darwin", "On a Mac, Ctrl+Y edits the text");
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("abc");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");

    await page.keyboard.press("Control+y");

    await expect(textBlock(page)).toHaveText("abcHello");
  });

  test("keys the editor acts on don't reach the host page as well", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("abc");
    const presses = await hostEvents(page, "keydown", ["key"]);

    await page.keyboard.press("ControlOrMeta+z");
    await expect(textBlock(page)).toHaveText("Hello");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(linkUrlField(page)).toBeVisible();

    const heard = await presses();
    expect(heard.filter(({ key }) => key === "z" || key === "k")).toEqual([]);
  });

  test.describe("on a Mac", () => {
    test.beforeEach(async ({ page }) => {
      await pretendPlatform(page, "MacIntel");
      await openTestPage(page);
    });

    // Ctrl+K deletes to the end of the line.
    test("⌘ makes the shortcuts, and Ctrl+K is left to the text", async ({
      page,
    }) => {
      await focusStartOfTextBlock(page);
      await stopClock(page);
      await page.keyboard.type("abc");
      await page.keyboard.press("Meta+z");
      await expect(textBlock(page)).toHaveText("Hello");
      await page.keyboard.press("Meta+Shift+z");
      await expect(textBlock(page)).toHaveText("abcHello");

      const linkField = linkUrlField(page);
      const kPrevented = await watchPrevented(page, "k");
      await page.keyboard.press("Control+k");
      expect(await kPrevented()).toBe(false);
      await expect(linkField).toBeHidden();
      await page.keyboard.press("Meta+k");
      await expect(linkField).toBeVisible();
    });
  });

  test("the Undo and Redo buttons step back and forward", async ({ page }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("abc");

    await undo(page);
    await expect(textBlock(page)).toHaveText("Hello");
    await redo(page);
    await expect(textBlock(page)).toHaveText("abcHello");
  });

  test("undo and redo fire mq-change with the new document", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("abc");
    await expect(changeCount(page)).toHaveText("3");

    await undoByKey(page);
    await expect(changeCount(page)).toHaveText("4");
    await expect.poll(() => savedText(page)).toBe("Hello");

    await redoByKey(page);
    await expect(changeCount(page)).toHaveText("5");
    await expect.poll(() => savedText(page)).toBe("abcHello");
  });

  test("undo with nothing to undo changes nothing, and the keys reach the host page", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    // Typed, so the browser has an undo of its own, which mustn't run.
    await page.keyboard.type("a");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
    await expect(changeCount(page)).toHaveText("2");
    const presses = await hostEvents(page, "keydown", ["key"]);

    await undoByKey(page);
    await undoByKey(page);

    await expect(textBlock(page)).toHaveText("Hello");
    await page.clock.runFor(50);
    await expect(changeCount(page)).toHaveText("2");
    const heard = await presses();
    expect(heard.filter(({ key }) => key === "z")).toHaveLength(2);
  });

  test("a pause in typing starts a new undo step", async ({ page }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("ab");
    await expect(textBlock(page)).toHaveText("abHello");

    await page.clock.fastForward(1500);
    await page.keyboard.type("cd");
    await expect(textBlock(page)).toHaveText("abcdHello");

    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("abHello");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
  });

  test("edits in different Blocks share one history", async ({ page }) => {
    await addSecondTextBlock(page);
    const first = textBlock(page).first();
    const second = textBlock(page).last();
    await first.click();
    await page.keyboard.type("a");
    await expect(first).toHaveText("Helloa");
    await second.click();
    await page.keyboard.type("b");
    await expect(second).toHaveText("Hellob");
    await first.click();
    await page.keyboard.type("c");
    await expect(first).toHaveText("Helloac");

    await undoByKey(page);
    await expect(first).toHaveText("Helloa");
    await undoByKey(page);
    await expect(second).toHaveText("Hello");
    await expect(first).toHaveText("Helloa");
    await undoByKey(page);
    await expect(first).toHaveText("Hello");
  });

  test("leaving a Block and coming back starts a new undo step", async ({
    page,
  }) => {
    await addSecondTextBlock(page);
    await stopClock(page);
    const first = textBlock(page).first();
    const second = textBlock(page).last();
    await first.click();
    await page.keyboard.type("a");
    await expect(first).toHaveText("Helloa");

    await second.click();
    await expect(second).toBeFocused();
    await first.click();
    await expect(first).toBeFocused();
    await page.keyboard.type("b");
    await expect(first).toHaveText("Helloab");

    await undoByKey(page);
    await expect(first).toHaveText("Helloa");
  });

  test("typing after undo goes where the undone text was, as a new step", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("abc");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");

    await page.keyboard.type("x");
    await expect(textBlock(page)).toHaveText("xHello");

    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
  });

  test("undo puts the cursor back between repeated letters", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("l");
    await expect(textBlock(page)).toHaveText("Helllo");

    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
    await page.keyboard.type("x");

    await expect(textBlock(page)).toHaveText("Helxlo");
  });

  test("redo puts the cursor back between repeated letters", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("l");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");

    await redoByKey(page);
    await expect(textBlock(page)).toHaveText("Helllo");
    await page.keyboard.type("x");

    await expect(textBlock(page)).toHaveText("Hellxlo");
  });

  test("redoing a new paragraph leaves the cursor in that text", async ({
    page,
  }) => {
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning") {
        warnings.push(message.text());
      }
    });
    await focusStartOfTextBlock(page);
    await page.keyboard.press("Enter");
    await expect(textBlock(page).locator("p")).toHaveCount(2);
    await undoByKey(page);
    await expect(textBlock(page).locator("p")).toHaveCount(1);

    await redoByKey(page);
    await expect(textBlock(page).locator("p")).toHaveCount(2);
    await page.keyboard.type("x");

    await expect(textBlock(page).locator("p").last()).toHaveText("xHello");
    expect(warnings).toStrictEqual([]);
  });

  test("the browser's own undo and redo commands use the same history", async ({
    page,
  }) => {
    const sendHistoryCommand = (inputType: string) =>
      textBlock(page).evaluate((element, type) => {
        element.dispatchEvent(
          new InputEvent("beforeinput", {
            bubbles: true,
            cancelable: true,
            composed: true,
            inputType: type,
          })
        );
      }, inputType);
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("abc");
    await expect(textBlock(page)).toHaveText("abcHello");

    await sendHistoryCommand("historyUndo");
    await expect(textBlock(page)).toHaveText("Hello");
    await expect(changeCount(page)).toHaveText("4");

    await sendHistoryCommand("historyRedo");
    await expect(textBlock(page)).toHaveText("abcHello");
    await expect(changeCount(page)).toHaveText("5");
  });

  test("moving the cursor starts a new undo step", async ({ page }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("a");
    await page.keyboard.press("ArrowRight");
    // Let Chromium report the selection move without advancing the paused clock.
    await page.evaluate(
      () =>
        // oxlint-disable-next-line promise/avoid-new -- Macrotask yields to selectionchange.
        new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.addEventListener("message", () => resolve(undefined), {
            once: true,
          });
          channel.port1.start();
          channel.port2.postMessage(null);
        })
    );
    await page.keyboard.type("b");
    await expect(textBlock(page)).toHaveText("aHbello");

    await undoByKey(page);

    await expect(textBlock(page)).toHaveText("aHello");
  });

  test("a paste is its own undo step", async ({ page }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.press("ControlOrMeta+a");
    const { html } = await copySelection(textBlock(page));
    await page.keyboard.press("ArrowRight");
    await page.clock.runFor(50);
    await page.keyboard.type("x");
    await pasteHtml(textBlock(page), html);
    await expect(textBlock(page)).toHaveText("HelloxHello");
    await page.keyboard.type("y");
    await expect(textBlock(page)).toHaveText("HelloxHelloy");

    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("HelloxHello");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hellox");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
  });
});

const withText = (email: unknown, text: string) => {
  // oxlint-disable-next-line typescript/no-explicit-any -- Saved JSON, reached along a path this test's email is known to have.
  const copy = structuredClone(email) as any;
  copy.rows[0].columns[0].blocks[0].props.content.content[0].content[0].text =
    text;
  return copy;
};

/** Sets `value` and returns the reasons from any `mq-error` that follows. */
const setValueAndCollectErrors = (page: Page, email: unknown) =>
  canvas(page).evaluate(async (element, value) => {
    const mailquilt = element as MailquiltEditor;
    const reasons: string[] = [];
    const onError = (event: HTMLElementEventMap["mq-error"]) => {
      reasons.push(event.detail.reason);
    };
    mailquilt.addEventListener("mq-error", onError);
    mailquilt.value = value as MailquiltEditor["value"];
    await mailquilt.updateComplete;
    mailquilt.removeEventListener("mq-error", onError);
    return reasons;
  }, email);

test.describe("setting value", () => {
  test("a clone of the document just loaded, or of the last one sent out, keeps undo and the cursor", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await setValue(page, await currentValue(page));
    await expect(textBlock(page)).toBeFocused();
    await stopClock(page);
    await page.keyboard.type("ab");
    await expect(textBlock(page)).toHaveText("abHello");
    await expect(changeCount(page)).toHaveText("2");

    await setValue(page, await latestDocument(page));

    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.type("c");
    await expect(textBlock(page)).toHaveText("abcHello");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
  });

  test("setting an equivalent older-version email keeps undo and the cursor, while a different one loads", async ({
    page,
  }) => {
    const older = { ...(await currentValue(page)), version: 3 };
    await setValue(page, older);
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("ab");
    await expect(textBlock(page)).toHaveText("abHello");
    await expect(changeCount(page)).toHaveText("2");

    const equivalentOlder = { ...(await latestDocument(page)), version: 3 };
    await setValue(page, equivalentOlder);

    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.type("c");
    await expect(textBlock(page)).toHaveText("abcHello");
    await undoByKey(page);
    expect(await currentText(page)).toBe("Hello");
    await expect(textBlock(page)).toHaveText("Hello");

    const differentOlder = {
      ...withText(await currentValue(page), "Different"),
      version: 3,
    };
    await setValue(page, differentOlder);
    await expect(textBlock(page)).toHaveText("Different");
    await undoByKey(page);
    expect(await currentText(page)).toBe("Different");
    await expect(textBlock(page)).toHaveText("Different");
  });

  test("a different document loads and clears undo history, and focus stays in the editor", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await page.keyboard.type("ab");
    await expect(changeCount(page)).toHaveText("2");

    await setValue(page, withText(await currentValue(page), "Another email"));
    await expect(textBlock(page)).toHaveText("Another email");
    // The text it was in is gone, so the workspace takes focus.
    await expect(canvas(page).getByTestId("workspace")).toBeFocused();

    await focusStartOfTextBlock(page);
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Another email");
    await redoByKey(page);
    await expect(textBlock(page)).toHaveText("Another email");
    // Loading isn't a change, so a host's auto-save has nothing to overwrite.
    await settle(page);
    await expect(changeCount(page)).toHaveText("2");
  });

  test("a document the host changed after it was sent out loads", async ({
    page,
  }) => {
    await canvas(page).evaluate((element) => {
      const mailquilt = element as MailquiltEditor;
      mailquilt.addEventListener(
        "mq-change",
        ({ detail: { document: email } }) => {
          const block =
            email.kind === "html"
              ? undefined
              : email.rows[0]?.columns[0]?.blocks[0];
          if (block?.type === "text") {
            block.props.content = {
              content: [
                {
                  content: [{ text: "Host's own text", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            };
          }
          mailquilt.value = email;
        }
      );
    });
    await focusStartOfTextBlock(page);

    await page.keyboard.type("a");

    await expect(textBlock(page)).toHaveText("Host's own text");
  });

  // Null, as JSON.parse gives for nothing saved.
  test("clearing value empties the canvas with no error, and a document loads again after", async ({
    page,
  }) => {
    const saved = await currentValue(page);

    const reasons = await setValueAndCollectErrors(page, null);
    expect(reasons).toStrictEqual([]);
    await expect(textBlock(page)).toHaveCount(0);
    await expect(exportHtml(page)).rejects.toThrow("has no document to export");

    await setValue(page, saved);
    await expect(textBlock(page)).toHaveText("Hello");
  });
});

test.describe("refusing a document", () => {
  test("a newer version fires mq-error and leaves the email as it was", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("ab");
    await expect(changeCount(page)).toHaveText("2");
    const before = await currentValue(page);

    const reasons = await setValueAndCollectErrors(page, {
      ...before,
      version: 999,
    });

    expect(reasons).toStrictEqual([
      expect.stringMatching(/version 999 is newer/iu),
    ]);
    await expect(textBlock(page)).toHaveText("abHello");
    expect(await currentValue(page)).toStrictEqual(before);
    expect(await exportHtml(page)).toContain("abHello");
    await page.clock.runFor(50);
    await expect(changeCount(page)).toHaveText("2");

    // The email is still the same one, with its cursor and undo history.
    await expect(textBlock(page)).toBeFocused();
    await page.keyboard.type("c");
    await expect(textBlock(page)).toHaveText("abcHello");
    await undoByKey(page);
    await expect(textBlock(page)).toHaveText("Hello");
  });

  // So a host that saves each change to the record it set can't write the
  // email still open over the one it refused.
  test("after a refusal, edits send no mq-change until the host sets a value the editor takes", async ({
    page,
  }) => {
    await focusStartOfTextBlock(page);
    await stopClock(page);
    await page.keyboard.type("ab");
    const before = await currentValue(page);
    await setValueAndCollectErrors(page, { ...before, version: 999 });
    const changes = await hostEvents(page, "mq-change", ["detail"]);

    await page.keyboard.type("c");
    await expect(textBlock(page)).toHaveText("abcHello");
    await page.clock.runFor(50);
    expect(await changes()).toStrictEqual([]);

    await setValue(page, await currentValue(page));
    await page.keyboard.type("d");
    await expect(textBlock(page)).toHaveText("abcdHello");
    await page.clock.runFor(50);
    expect(await changes()).toStrictEqual([
      { detail: { document: await currentValue(page) } },
    ]);
  });

  test("a link that isn't allowed fires mq-error and leaves the email as it was", async ({
    page,
  }) => {
    const before = await currentValue(page);

    const reasons = await setValueAndCollectErrors(
      page,
      // oxlint-disable-next-line eslint/no-script-url -- This is what's refused.
      emailWithLink("Click", "javascript:alert(1)")
    );

    expect(reasons).toStrictEqual([
      expect.stringMatching(/A link must start with http:/u),
    ]);
    await expect(textBlock(page)).toHaveText("Hello");
    expect(await currentValue(page)).toStrictEqual(before);
  });

  test("mq-error reaches a listener added just after setting value", async ({
    page,
  }) => {
    const reason = await page.evaluate(
      () =>
        // oxlint-disable-next-line promise/avoid-new -- Events have no promise form.
        new Promise((resolve) => {
          const element = document.createElement("mailquilt-editor");
          element.value = {
            version: 999,
          } as unknown as MailquiltEditor["value"];
          // Outside the element, as a host's page-level handler would be.
          document.addEventListener("mq-error", (event) => {
            resolve((event as HTMLElementEventMap["mq-error"]).detail.reason);
          });
          document.body.append(element);
        })
    );

    expect(reason).toMatch(/version 999 is newer/iu);
  });

  test("a refused first document leaves nothing to edit or export", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const element = document.createElement("mailquilt-editor");
      element.value = { version: 999 } as unknown as MailquiltEditor["value"];
      document.body.append(element);
      await element.updateComplete;
      return {
        editors:
          element.shadowRoot?.querySelectorAll("[contenteditable]").length,
        exported: await element.exportHtml().catch(String),
        value: element.value ?? null,
      };
    });

    expect(result).toStrictEqual({
      editors: 0,
      exported: "Error: <mailquilt-editor> has no document to export",
      value: null,
    });
  });
});

// The texts are filled the same everywhere, so one on screen and one
// announced show the wiring. Filling them has unit tests.
test("a Host app's strings replace the editor's English, on screen and when announced", async ({
  page,
}) => {
  await setEmail(page, [[["A", "B"]]]);
  await canvas(page).evaluate((element) => {
    (element as MailquiltEditor).strings = {
      "canvas.moveBlockDown": "Descendre le bloc",
      language: "fr",
      "said.blockMoved": "Déplacé : ligne {row}, place {position} sur {count}.",
    };
  });
  await blockWith(page, "A").click();

  await canvas(page)
    .getByRole("button", { exact: true, name: "Descendre le bloc" })
    .click();

  await expect(announcement(page)).toHaveText(
    "Déplacé : ligne 1, place 2 sur 2."
  );
  await expect(announcement(page)).toHaveAttribute("lang", "fr");
  // A text it doesn't name keeps its English.
  await expect(
    canvas(page)
      .getByTestId("margin-actions")
      .getByRole("button", { exact: true, name: "Delete Block" })
  ).toBeVisible();
});

test("a host's fixed height never cuts the email short", async ({ page }) => {
  await setValue(
    page,
    emailWith(Array.from({ length: 20 }, (_, index) => [[`Row ${index}`]]))
  );
  await expect(textBlock(page)).toHaveCount(20);

  await canvas(page).evaluate((element) => {
    (element as HTMLElement).style.setProperty("height", "800px");
  });

  // The whole email shows, overflowing the host as it always has.
  const editor = await boxOf(canvas(page).locator('[part="frame"]'));
  const lastRow = await boxOf(canvas(page).getByTestId("row-frame").last());
  expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(
    editor.y + editor.height
  );
});

test("hiding the editor with an open desktop panel never opens a modal sheet or makes the host inert", async ({
  page,
}) => {
  await openAddPanel(page);
  await expect(addPanel(page)).toBeVisible();

  await page.evaluate(() => {
    const button = document.createElement("button");
    button.id = "host-after-hide";
    button.type = "button";
    button.textContent = "Host button";
    button.addEventListener("click", () => {
      button.dataset.clicked = "yes";
    });
    document.body.prepend(button);
    const el = document.querySelector("mailquilt-editor") as HTMLElement;
    el.hidden = true;
  });
  await settle(page);

  const openDialogs = await canvas(page).evaluate(
    (el) => el.shadowRoot?.querySelectorAll("dialog[open]").length ?? 0
  );
  expect(openDialogs).toBe(0);

  await page.locator("#host-after-hide").click();
  await expect(page.locator("#host-after-hide")).toHaveAttribute(
    "data-clicked",
    "yes"
  );
});

test("replacing value closes open overlays and field Merge Tag pickers", async ({
  page,
}) => {
  await canvas(page).evaluate((el) => {
    (el as MailquiltEditor).mergeTags = [
      { label: "First name", name: "first_name" },
    ];
  });
  await openAddPanel(page);
  await expect(addPanel(page)).toBeVisible();

  const preheader = canvas(page).getByRole("textbox", { name: "Preheader" });
  await preheader.fill("{{");
  await expect(
    canvas(page).locator('[data-place="fieldMergeTagPicker"]')
  ).toBeVisible();

  await setValue(page, emailWith([[["Replaced"]]]));
  await settle(page);

  await expect(addPanel(page)).toHaveCount(0);
  await expect(
    canvas(page).locator('[data-place="fieldMergeTagPicker"]')
  ).toHaveCount(0);
});

test("a translucent page background composites over white on the Canvas", async ({
  page,
}) => {
  const email = emailWith([[["Tint"]]]);
  email.settings = {
    ...email.settings,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  };
  await setValue(page, email);
  await canvas(page).evaluate((el) => {
    el.setAttribute("theme", "dark");
  });

  const bg = await canvas(page)
    .getByTestId("email")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(128, 128, 128)");
});

test("a Starter email with a Merge Tag language omits the invalid lang attribute on its preview", async ({
  page,
}) => {
  const starter = emailWith([[["Bonjour"]]]);
  starter.settings = { ...starter.settings, language: "{{locale}}" };
  await canvas(page).evaluate((el, email) => {
    (el as MailquiltEditor).starterEmails = [
      { description: "Localized", email, name: "Localized" },
    ];
  }, starter);
  await setValue(page, emailWith([]));
  await expect(canvas(page).locator(".starter-picture")).toHaveCount(2);

  const texts = canvas(page).locator(
    '.starter-picture [data-testid="picture-text"]'
  );
  await expect(texts).toHaveCount(1);
  const langs = await texts.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("lang") ?? "")
  );
  expect(langs).toStrictEqual([""]);
});
