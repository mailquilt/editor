import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  addSecondTextBlock,
  canvas,
  changeCount,
  copySelection,
  emailWith,
  field,
  formatBar,
  formatButton,
  hostEvents,
  linkUrlField,
  mergeTag,
  moveCursorToLineEnd,
  openTestPage,
  pasteHtml,
  pasteText,
  redoByKey,
  savedInline,
  savedParagraphs,
  setEmail,
  setValue,
  settle,
  stopClock,
  test,
  textBlock,
  tooltip,
  undo,
  undoByKey,
} from "./helpers.js";

const selectAll = (page: Page) => page.keyboard.press("ControlOrMeta+a");

interface SavedNode {
  content?: SavedNode[];
  text?: string;
  type: string;
}

/** A paragraph's text, with each line break as a new line. */
const paragraphText = (paragraph: SavedNode | undefined) =>
  (paragraph?.content ?? [])
    .map(({ text, type }) => (type === "hardBreak" ? "\n" : (text ?? "")))
    .join("");

/**
 * The saved text of the first Block: each paragraph's text, and each List as
 * its type and its items' text.
 */
const savedOutline = async (page: Page) => {
  const nodes = (await savedParagraphs(page)) as SavedNode[] | undefined;
  return nodes?.map((node) =>
    node.type === "paragraph"
      ? paragraphText(node)
      : {
          [node.type]: (node.content ?? []).map((item) =>
            paragraphText(item.content?.[0])
          ),
        }
  );
};

const selectAllInBlock = async (page: Page) => {
  await textBlock(page).first().click();
  await expect(textBlock(page).first()).toBeFocused();
  await selectAll(page);
};

const pressArrow = async (page: Page, key: "ArrowLeft" | "ArrowRight") => {
  await page.keyboard.press(key);
  await settle(page);
};

const cursorAtEndOfBlock = async (page: Page) => {
  await selectAllInBlock(page);
  await pressArrow(page, "ArrowRight");
};

const addLink = async (page: Page, href: string) => {
  // "Edit link" when the text is in a link already.
  await formatButton(page, "Link").or(formatButton(page, "Edit link")).click();
  await linkUrlField(page).fill(href);
  await page.keyboard.press("Enter");
};

test.beforeEach(async ({ page }) => {
  await openTestPage(page);
});

test(
  "from all the text selected, ← and → go to its start and end",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await selectAllInBlock(page);
    await pressArrow(page, "ArrowLeft");
    await page.keyboard.type("x");
    await expect(textBlock(page).first()).toHaveText("xHello");

    await selectAll(page);
    await pressArrow(page, "ArrowRight");
    await page.keyboard.type("y");
    await expect(textBlock(page).first()).toHaveText("xHelloy");
  }
);

test.describe("bold, italic and underline", () => {
  test("the toolbar shows the formatting at the cursor", async ({ page }) => {
    await selectAllInBlock(page);
    await page.keyboard.press("ControlOrMeta+b");
    await pressArrow(page, "ArrowRight");
    const bold = formatButton(page, "Bold");
    await expect(bold).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("ControlOrMeta+b");
    await expect(bold).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.type("xy");
    await expect(bold).toHaveAttribute("aria-pressed", "false");

    await pressArrow(page, "ArrowLeft");
    await pressArrow(page, "ArrowLeft");
    await pressArrow(page, "ArrowLeft");
    await expect(bold).toHaveAttribute("aria-pressed", "true");
    await expect(formatButton(page, "Italic")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });
});

const shownTag = (page: Page) =>
  textBlock(page).first().locator("[data-merge-tag]");

test.describe("Merge Tags", () => {
  test(
    "typing }} makes a tag one unit, copied as {{name}}, stepped over, and removed whole by Backspace and Delete",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await selectAllInBlock(page);
      await page.keyboard.type("Hi {{first_name}}");

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: "Hi ", type: "text" }, mergeTag("first_name")]);

      await selectAll(page);
      await expect(
        copySelection(textBlock(page).first())
      ).resolves.toMatchObject({ text: "Hi {{first_name}}" });

      await pressArrow(page, "ArrowRight");
      await page.keyboard.press("Backspace");

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: "Hi ", type: "text" }]);

      await selectAll(page);
      await page.keyboard.type("{{a}}b");
      await pressArrow(page, "ArrowLeft");
      await pressArrow(page, "ArrowLeft");
      await page.keyboard.type("x");

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          { text: "x", type: "text" },
          mergeTag("a"),
          { text: "b", type: "text" },
        ]);

      await page.keyboard.press("Delete");

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: "xb", type: "text" }]);
    }
  );

  test("a tag typed with an input method becomes one unit once it's composed", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium composes from a test");
    await selectAllInBlock(page);
    const devTools = await page.context().newCDPSession(page);

    await devTools.send("Input.imeSetComposition", {
      selectionEnd: 5,
      selectionStart: 5,
      text: "{{a}}",
    });
    await settle(page);
    // Changing the text being composed would break the input method.
    await expect(shownTag(page)).toHaveCount(0);

    await devTools.send("Input.insertText", { text: "{{a}}" });

    await expect.poll(() => savedInline(page)).toStrictEqual([mergeTag("a")]);
  });

  // A tab would show at a tab stop on the canvas, which no email client can
  // draw, and as one space in the export.
  test(
    "pasted text turns Merge Tags into units and tabs into spaces",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await selectAllInBlock(page);

      await pasteText(textBlock(page).first(), "{{a}} and {{ b }}");

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          mergeTag("a"),
          { text: " and ", type: "text" },
          mergeTag(" b "),
        ]);

      await selectAll(page);
      await pasteText(textBlock(page).first(), "Name\tEmail");

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: "Name Email", type: "text" }]);

      await selectAll(page);
      await pasteHtml(
        textBlock(page).first(),
        `<div style="white-space:pre">\tcode</div>`
      );

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: " code", type: "text" }]);
    }
  );
});

test.describe("the toolbar", () => {
  test(
    "keeps the selection, cursor, and focus in the Block on click or keyboard activation",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await selectAllInBlock(page);

      await formatButton(page, "Bold").click();
      await expect(textBlock(page).first()).toBeFocused();
      await formatButton(page, "Italic").click();
      await expect(textBlock(page).first()).toBeFocused();

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          {
            marks: [{ type: "bold" }, { type: "italic" }],
            text: "Hello",
            type: "text",
          },
        ]);

      // Typing replaces the whole word only if it's still selected.
      await page.keyboard.type("x");
      await expect(textBlock(page).first()).toHaveText("x");

      // By keyboard with only a cursor, typing continues where it was, formatted.
      await setEmail(page, [[["x"]]]);
      await textBlock(page).first().click();
      await moveCursorToLineEnd(page);
      await formatButton(page, "Bold").focus();
      await page.keyboard.press("Enter");

      await expect(textBlock(page).first()).toBeFocused();
      await page.keyboard.type("y");
      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          { text: "x", type: "text" },
          { marks: [{ type: "bold" }], text: "y", type: "text" },
        ]);
    }
  );

  test("advertises shortcuts only on format bar buttons that execute while focused in the toolbar", async ({
    page,
  }) => {
    await selectAllInBlock(page);
    const apple = await page.evaluate(() =>
      /Mac|iPhone|iPod|iPad/u.test(navigator.platform)
    );
    const mod = apple ? "Meta" : "Control";

    const bold = formatButton(page, "Bold");
    await bold.focus();
    await expect(formatButton(page, "Link")).toHaveAttribute(
      "aria-keyshortcuts",
      `${mod}+K`
    );
    for (const label of [
      "Bold",
      "Italic",
      "Underline",
      "Bulleted list",
      "Numbered list",
      "Line break",
    ]) {
      await expect(formatButton(page, label)).not.toHaveAttribute(
        "aria-keyshortcuts"
      );
    }

    await bold.hover();
    await expect(tooltip(page)).toHaveText("Bold");

    await page.keyboard.press("ControlOrMeta+k");
    await expect(linkUrlField(page)).toBeFocused();
  });

  test("acts on the Block focused last", async ({ page }) => {
    await addSecondTextBlock(page);
    await expect(textBlock(page).nth(1)).toHaveText("Hello");
    await textBlock(page).nth(1).click();
    await expect(textBlock(page).nth(1)).toBeFocused();
    await selectAll(page);

    await formatButton(page, "Bold").click();

    await expect(textBlock(page).nth(1)).toBeFocused();
    await expect
      .poll(() => savedInline(page, 1))
      .toStrictEqual([
        { marks: [{ type: "bold" }], text: "Hello", type: "text" },
      ]);
    expect(await savedInline(page, 0)).toStrictEqual([
      { text: "Hello", type: "text" },
    ]);
  });

  test(
    "keeps the format bar open when window loses focus, and hides it on returning to a bar control or outside",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await textBlock(page).first().click();
      await expect(formatBar(page)).toBeVisible();

      // Window loses focus (e.g. copying a URL elsewhere): format bar stays visible.
      await page.evaluate(() => {
        Object.defineProperty(document, "hasFocus", {
          configurable: true,
          value: () => false,
        });
      });
      await page.mouse.click(5, 5);
      await settle(page);
      await expect(formatBar(page)).toBeVisible();

      // Window focus returns while clicking another control for the same Block: format bar hides.
      await page.evaluate(() => {
        Object.defineProperty(document, "hasFocus", {
          configurable: true,
          value: () => true,
        });
      });
      await field(page, "Font size (px)").click();
      await expect(field(page, "Font size (px)")).toBeFocused();
      await expect(formatBar(page)).toHaveCount(0);

      // Re-enter text, lose window focus again, then regain window focus while focus is outside text.
      await textBlock(page).first().click();
      await expect(formatBar(page)).toBeVisible();
      await page.evaluate(() => {
        Object.defineProperty(document, "hasFocus", {
          configurable: true,
          value: () => false,
        });
      });
      await page.mouse.click(5, 5);
      await settle(page);
      await expect(formatBar(page)).toBeVisible();

      await page.evaluate(() => {
        Object.defineProperty(document, "hasFocus", {
          configurable: true,
          value: () => true,
        });
        window.dispatchEvent(new Event("focus"));
      });
      await settle(page);
      await expect(formatBar(page)).toHaveCount(0);

      // Regaining window focus while focus is still in text keeps the format bar open.
      await textBlock(page).first().click();
      await expect(formatBar(page)).toBeVisible();
      await page.evaluate(() => {
        window.dispatchEvent(new Event("focus"));
      });
      await settle(page);
      await expect(formatBar(page)).toBeVisible();
    }
  );
});

test.describe("line breaks", () => {
  test("Control or Command+Enter adds a line break too", async ({ page }) => {
    await cursorAtEndOfBlock(page);

    await page.keyboard.press("ControlOrMeta+Enter");
    await page.keyboard.type("x");

    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([
        { text: "Hello", type: "text" },
        { type: "hardBreak" },
        { text: "x", type: "text" },
      ]);
  });
});

/** Makes "Hello" a bulleted List's one item, with the cursor at its end. */
const helloAsList = async (page: Page) => {
  await cursorAtEndOfBlock(page);
  await formatButton(page, "Bulleted list").click();
  await expect
    .poll(() => savedOutline(page))
    .toStrictEqual([{ bulletList: ["Hello"] }]);
};

test.describe("Lists", () => {
  test(
    "Enter starts a new item, and on an empty one leaves the List",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await helloAsList(page);

      await page.keyboard.press("Enter");
      await page.keyboard.type("x");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("y");

      await expect
        .poll(() => savedOutline(page))
        .toStrictEqual([{ bulletList: ["Hello", "x"] }, "y"]);
    }
  );

  test(
    "Tab in an item moves focus on",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await helloAsList(page);

      await page.keyboard.press("Tab");

      await expect(textBlock(page).first()).not.toBeFocused();
    }
  );

  test(
    "Shift+Ctrl/⌘+8 turns on a bulleted List on any layout",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await selectAllInBlock(page);

      // As on a German layout, where Shift+8 types "(".
      await textBlock(page)
        .first()
        .evaluate((text) => {
          const apple = /Mac|iPhone|iPod|iPad/u.test(navigator.platform);
          const event = new KeyboardEvent("keydown", {
            bubbles: true,
            cancelable: true,
            code: "Digit8",
            ctrlKey: !apple,
            key: "(",
            metaKey: apple,
            shiftKey: true,
          });
          Object.defineProperty(event, "keyCode", { value: 56 });
          text.dispatchEvent(event);
        });

      await expect
        .poll(() => savedOutline(page))
        .toStrictEqual([{ bulletList: ["Hello"] }]);
    }
  );

  test("the format bar's buttons show which List the text is in, and switch it", async ({
    page,
  }) => {
    await helloAsList(page);
    await expect(formatButton(page, "Bulleted list")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(formatButton(page, "Numbered list")).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    await formatButton(page, "Numbered list").click();

    await expect
      .poll(() => savedOutline(page))
      .toStrictEqual([{ orderedList: ["Hello"] }]);
    await expect(formatButton(page, "Numbered list")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(formatButton(page, "Bulleted list")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(textBlock(page).first()).toBeFocused();
  });

  test(
    "a pasted List comes in as a List, one level deep",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await selectAllInBlock(page);

      await pasteHtml(
        textBlock(page).first(),
        "<ol><li>one<ul><li>inner</li></ul></li><li>two</li></ol>"
      );

      await expect
        .poll(() => savedOutline(page))
        .toStrictEqual([{ orderedList: ["one", "inner", "two"] }]);
    }
  );
});

test.describe("links", () => {
  test("applying a link returns focus and the selection to the Block", async ({
    page,
  }) => {
    await selectAllInBlock(page);

    await addLink(page, "https://example.com");

    await expect(linkUrlField(page)).toBeHidden();
    await expect(textBlock(page).first()).toBeFocused();
    await page.keyboard.type("x");
    await expect(textBlock(page).first()).toHaveText("x");
  });

  test(
    "refuses javascript:alert(1) and says why",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await selectAllInBlock(page);

      // oxlint-disable-next-line eslint/no-script-url -- This is what the test refuses.
      await addLink(page, "javascript:alert(1)");

      await expect(page.getByRole("alert")).toContainText("Merge Tag");
      await expect(linkUrlField(page)).toBeVisible();
      await expect(linkUrlField(page)).toHaveAttribute("aria-invalid", "true");
      await expect(linkUrlField(page)).toHaveAccessibleDescription(
        /Merge Tag/u
      );
      await settle(page);
      expect(await savedInline(page)).toStrictEqual([
        { text: "Hello", type: "text" },
      ]);

      // The same reason again is a new alert, so it's read out again.
      await page.getByRole("alert").evaluate((element) => {
        element.dataset.seen = "true";
      });
      await linkUrlField(page).press("Enter");
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByRole("alert")).not.toHaveAttribute("data-seen");
    }
  );

  test("an address typed without https:// shows, then saves, the link with it", async ({
    page,
  }) => {
    await selectAllInBlock(page);
    await formatButton(page, "Link").click();
    await linkUrlField(page).fill("example.com/shop");

    await expect(
      page.getByText("Links to https://example.com/shop")
    ).toBeVisible();
    await expect(linkUrlField(page)).toHaveAccessibleDescription(
      /Links to https:\/\/example\.com\/shop/u
    );

    await page.keyboard.press("Enter");

    // The host page shows what it last received once React renders it.
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([
        {
          marks: [
            { attrs: { href: "https://example.com/shop" }, type: "link" },
          ],
          text: "Hello",
          type: "text",
        },
      ]);
  });

  test(
    "Escape, Cancel, or clicking back into the Block closes the field unchanged",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await selectAllInBlock(page);
      await formatButton(page, "Link").click();
      await linkUrlField(page).fill("https://example.com");

      await page.keyboard.press("Escape");

      await expect(linkUrlField(page)).toBeHidden();
      await expect(textBlock(page).first()).toBeFocused();
      await settle(page);
      expect(await savedInline(page)).toStrictEqual([
        { text: "Hello", type: "text" },
      ]);

      // Clicking back into the Block closes the field too.
      await formatButton(page, "Link").click();
      await expect(linkUrlField(page)).toBeFocused();
      await textBlock(page).first().click();
      await expect(linkUrlField(page)).toBeHidden();

      // Cancel does the same and keeps the selection.
      await selectAllInBlock(page);
      await formatButton(page, "Link").click();
      await linkUrlField(page).fill("https://example.com");
      await formatButton(page, "Cancel").click();

      await expect(linkUrlField(page)).toBeHidden();
      await expect(textBlock(page).first()).toBeFocused();
      await settle(page);
      expect(await savedInline(page)).toStrictEqual([
        { text: "Hello", type: "text" },
      ]);
      await page.keyboard.type("x");
      await expect(textBlock(page).first()).toHaveText("x");
    }
  );

  test("moving the element closes the field, because its selection is gone", async ({
    page,
  }) => {
    await selectAllInBlock(page);
    await formatButton(page, "Link").click();
    await expect(linkUrlField(page)).toBeFocused();

    await canvas(page).evaluate((element) => {
      const parent = element.parentElement;
      element.remove();
      parent?.append(element);
    });

    await expect(textBlock(page).first()).toHaveText("Hello");
    await expect(linkUrlField(page)).toBeHidden();
    await expect(formatButton(page, "Bold")).toHaveCount(0);
  });

  test.describe("with a link already there", () => {
    test.beforeEach(async ({ page }) => {
      await selectAllInBlock(page);
      await addLink(page, "https://example.com");
      await expect(textBlock(page).first()).toBeFocused();
      await expect(formatButton(page, "Edit link")).toBeVisible();
    });

    test(
      "the field shows its URL, and changing it changes the whole link and keeps the cursor",
      { tag: "@cross-browser" },
      async ({ page }) => {
        // A cursor in the middle of the link, with no selection.
        await pressArrow(page, "ArrowLeft");
        await pressArrow(page, "ArrowRight");
        await pressArrow(page, "ArrowRight");
        await expect(formatButton(page, "Edit link")).toBeVisible();

        await formatButton(page, "Edit link").click();
        await expect(formatButton(page, "Edit link")).toHaveAttribute(
          "aria-expanded",
          "true"
        );
        await expect(linkUrlField(page)).toHaveValue("https://example.com");
        await linkUrlField(page).fill("https://example.org");
        await page.keyboard.press("Enter");

        await expect
          .poll(() => savedInline(page))
          .toStrictEqual([
            {
              marks: [{ attrs: { href: "https://example.org" }, type: "link" }],
              text: "Hello",
              type: "text",
            },
          ]);
        // With only a cursor, the cursor stays where it was.
        await expect(textBlock(page).first()).toBeFocused();
        await page.keyboard.type("x");
        await expect(textBlock(page).first()).toHaveText("Hexllo");
      }
    );

    test(
      "clicking it puts the cursor in it, and a page's router doesn't follow it",
      { tag: "@cross-browser" },
      async ({ page }) => {
        // From outside the editor, as when the text isn't being edited.
        await page.mouse.click(5, 5);
        // A router follows a link click that no one has handled.
        const clicks = await hostEvents(page, "click", ["defaultPrevented"]);

        await textBlock(page).first().getByRole("link").click();

        expect(await clicks()).toStrictEqual([{ defaultPrevented: true }]);
        await expect(formatButton(page, "Edit link")).toBeVisible();
      }
    );
  });
});

test.describe("undo and redo", () => {
  test("a formatting change is one undo step, and keeps the selection", async ({
    page,
  }) => {
    await selectAllInBlock(page);
    await formatButton(page, "Bold").click();
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([
        { marks: [{ type: "bold" }], text: "Hello", type: "text" },
      ]);

    await undoByKey(page);
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([{ text: "Hello", type: "text" }]);
    await expect(formatButton(page, "Bold")).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    await redoByKey(page);
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([
        { marks: [{ type: "bold" }], text: "Hello", type: "text" },
      ]);
    await expect(formatButton(page, "Bold")).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await page.keyboard.type("x");
    await expect(textBlock(page).first()).toHaveText("x");
  });

  test(
    "undoing a text edit of the same length still moves the cursor to it",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await selectAllInBlock(page);
      await pressArrow(page, "ArrowLeft");
      await page.keyboard.press("Shift+ArrowRight");
      await settle(page);
      await page.keyboard.type("x");
      await expect(textBlock(page).first()).toHaveText("xello");
      await selectAll(page);
      await pressArrow(page, "ArrowRight");

      await undoByKey(page);
      await expect(textBlock(page).first()).toHaveText("Hello");
      await page.keyboard.type("!");

      await expect(textBlock(page).first()).toHaveText("H!ello");
    }
  );

  test("turning a List on doesn't merge with the typing before or after it", async ({
    page,
  }) => {
    await cursorAtEndOfBlock(page);
    await stopClock(page);
    await page.keyboard.type("!");
    await formatButton(page, "Bulleted list").click();
    await page.keyboard.type("x");
    await expect(textBlock(page).first()).toContainText("x");

    await undoByKey(page);
    await expect
      .poll(() => savedOutline(page))
      .toStrictEqual([{ bulletList: ["Hello!"] }]);
    await undoByKey(page);
    await expect.poll(() => savedOutline(page)).toStrictEqual(["Hello!"]);

    // The cursor is where it was, after the same text.
    await page.keyboard.type("y");
    await expect.poll(() => savedOutline(page)).toStrictEqual(["Hello!y"]);
  });

  test(
    "redoing bold that made a typed tag one unit shows it, and keeps the text",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await setValue(page, emailWith([[["{{x}}"]]]));
      await selectAllInBlock(page);
      await page.keyboard.press("ControlOrMeta+b");
      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          { attrs: { name: "x" }, marks: [{ type: "bold" }], type: "mergeTag" },
        ]);
      await undoByKey(page);
      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: "{{x}}", type: "text" }]);
      // After the text's last brace, past where the tag ends.
      await selectAll(page);
      await pressArrow(page, "ArrowRight");

      await redoByKey(page);

      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          { attrs: { name: "x" }, marks: [{ type: "bold" }], type: "mergeTag" },
        ]);
      await expect(
        textBlock(page).first().locator("strong [data-merge-tag]")
      ).toHaveCount(1);
    }
  );

  test(
    "undo in the link field undoes only the field, while the Undo button closes it and undoes the Block",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await textBlock(page).first().click();
      await page.keyboard.type("x");
      await expect(changeCount(page)).toHaveText("1");
      await selectAll(page);
      await formatButton(page, "Link").click();
      const linkField = linkUrlField(page);
      await expect(linkField).toBeFocused();
      // Typed, because a filled value leaves nothing for the field's own undo.
      await page.keyboard.type("https");
      await expect(linkField).toHaveValue("https");

      await undoByKey(page);

      await settle(page);
      await expect(textBlock(page).first()).toHaveText("Hellox");
      // The field's own undo ran.
      await expect(linkField).not.toHaveValue("https");

      await undo(page);

      await expect(linkField).toHaveCount(0);
      await expect(textBlock(page).first()).toHaveText("Hello");
      await expect(textBlock(page).first()).toBeFocused();
    }
  );

  test("adding and removing a link can each be undone", async ({ page }) => {
    await selectAllInBlock(page);
    await addLink(page, "https://example.com");
    await expect(textBlock(page).first()).toBeFocused();
    await formatButton(page, "Edit link").click();
    await page.getByRole("button", { name: "Remove link" }).click();
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([{ text: "Hello", type: "text" }]);
    await expect(linkUrlField(page)).toBeHidden();
    await expect(textBlock(page).first()).toBeFocused();

    await undoByKey(page);
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([
        {
          marks: [{ attrs: { href: "https://example.com" }, type: "link" }],
          text: "Hello",
          type: "text",
        },
      ]);

    await undoByKey(page);
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([{ text: "Hello", type: "text" }]);
  });
});

test.describe("copy and paste", () => {
  test(
    "formatted text keeps its formatting between Blocks",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await addSecondTextBlock(page);
      await expect(textBlock(page).nth(1)).toHaveText("Hello");
      await selectAllInBlock(page);
      await page.keyboard.press("ControlOrMeta+b");
      const { html } = await copySelection(textBlock(page).first());

      await textBlock(page).nth(1).click();
      await expect(textBlock(page).nth(1)).toBeFocused();
      await selectAll(page);
      await pasteHtml(textBlock(page).nth(1), html);

      await expect
        .poll(() => savedInline(page, 1))
        .toStrictEqual([
          { marks: [{ type: "bold" }], text: "Hello", type: "text" },
        ]);
    }
  );

  test(
    "copying gives plain text with its lines and paragraphs",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await cursorAtEndOfBlock(page);
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.type("A");
      await page.keyboard.press("Enter");
      await page.keyboard.type("B");
      await selectAll(page);

      const { text } = await copySelection(textBlock(page).first());
      expect(text).toBe("Hello\nA\n\nB");
    }
  );

  test(
    "pasted content is reduced to the allowed formatting and safe links only",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await selectAllInBlock(page);

      await pasteHtml(
        textBlock(page).first(),
        `<h1 style="color:red">Title</h1>
         <p style="font-size:40px"><b>bold</b> <i>italic</i> <u>under</u>
           <s>struck</s> <span style="color:red">red</span>
           <img src="x" onerror="window.pasteRan = true"><br><code>code</code></p>
         <table><tr><td>cell</td></tr></table>
         <script>window.pasteRan = true</script>`
      );

      // The host shows the saved email a render after the canvas has it.
      await expect(page.getByTestId("latest-document")).toContainText("Title");
      const paragraphs = (await savedParagraphs(page)) ?? [];
      const inline = paragraphs.flatMap(({ content }) => content ?? []);

      expect(new Set(paragraphs.map(({ type }) => type))).toStrictEqual(
        new Set(["paragraph"])
      );
      expect(new Set(inline.map(({ type }) => type))).toStrictEqual(
        new Set(["hardBreak", "text"])
      );
      expect(
        new Set(
          inline.flatMap(({ marks }) => (marks ?? []).map(({ type }) => type))
        )
      ).toStrictEqual(new Set(["bold", "italic", "underline"]));
      const text = await textBlock(page).first().textContent();
      expect(text).toContain("struck");
      expect(text).toContain("cell");
      expect(text).not.toContain("pasteRan");
      await expect(textBlock(page).first().locator("img")).toHaveCount(0);
      // An image the page makes now fails to load after one the paste would have
      // made, so the pasted one's error would have run by then.
      await page.evaluate(
        () =>
          // oxlint-disable-next-line promise/avoid-new -- An image's error has no promise form.
          new Promise((resolve) => {
            const image = new Image();
            image.addEventListener("error", resolve);
            image.src = "x";
          })
      );
      expect(await page.evaluate(() => Reflect.get(window, "pasteRan"))).toBe(
        undefined
      );

      // An executable link keeps its text but strips the link.
      await selectAll(page);
      await pasteHtml(
        textBlock(page).first(),
        `<a href="javascript:alert(1)">Click</a>`
      );
      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([{ text: "Click", type: "text" }]);
      await expect(textBlock(page).first().locator("a")).toHaveCount(0);

      // An allowed link keeps only its URL (no target, class, or onclick).
      await selectAll(page);
      await pasteHtml(
        textBlock(page).first(),
        `<a href="{{cta_url}}" target="_top" class="x" onclick="alert(1)">Go</a>`
      );
      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          {
            marks: [{ attrs: { href: "{{cta_url}}" }, type: "link" }],
            text: "Go",
            type: "text",
          },
        ]);
    }
  );
});
