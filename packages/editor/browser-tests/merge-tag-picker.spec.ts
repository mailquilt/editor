import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  blockGroup,
  blockProps,
  blockWith,
  boxOf,
  canvas,
  changesSince,
  contrast,
  field,
  setting,
  formatButton,
  linkUrlField,
  mergeTag,
  morePanel,
  openTestPage,
  savedInline,
  selectionBar,
  setBlocks,
  settle,
  test,
  textBlock,
  tooltip,
  violations,
} from "./helpers.js";

const TAGS = [
  { label: "First name", name: "first_name" },
  { label: "Last name", name: "last_name" },
  { name: "company" },
];

const giveMergeTags = (page: Page, tags: MailquiltEditor["mergeTags"]) =>
  canvas(page).evaluate((element, given) => {
    (element as MailquiltEditor).mergeTags = given;
  }, tags);

const picker = (page: Page) =>
  canvas(page).getByRole("listbox", { name: "Merge Tags" });

const tagOption = (page: Page, name: string) =>
  picker(page).getByRole("option", { name });

/** Clears the Text Block and types `words` into it. */
const typeInText = async (page: Page, words: string) => {
  await textBlock(page).click();
  await expect(textBlock(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(words);
};

const describedHint = (control: Locator) =>
  control.evaluate((input) => {
    const ids = (input.getAttribute("aria-describedby") ?? "")
      .split(/\s+/u)
      .filter(Boolean);
    const root = input.getRootNode() as ShadowRoot;
    const hint = ids
      .map((id) => root.querySelector(`#${CSS.escape(id)}`))
      .find((el) => el?.textContent?.includes("{{"));
    if (!hint) {
      return null;
    }
    const rect = hint.getBoundingClientRect();
    return {
      clipPath: getComputedStyle(hint).clipPath,
      height: rect.height,
      text: hint.textContent?.trim(),
      width: rect.width,
    };
  });

test.beforeEach(async ({ page }) => {
  await openTestPage(page);
  await giveMergeTags(page, TAGS);
});

test(
  "typing {{ opens the list under it, which what's typed narrows, with focus in the text",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await typeInText(page, "Hi {{");

    await expect(picker(page).getByRole("option")).toHaveText([
      "First name {{first_name}}",
      "Last name {{last_name}}",
      "company",
    ]);
    await expect(textBlock(page)).toBeFocused();
    // Below the line, starting near where the {{ is.
    const text = await boxOf(textBlock(page));
    const list = await boxOf(picker(page));
    expect(list.y).toBeGreaterThan(text.y + 10);
    expect(list.x).toBeGreaterThan(text.x + 10);

    await page.keyboard.type("LAST");

    await expect(picker(page).getByRole("option")).toHaveText([
      "Last name {{last_name}}",
    ]);
  }
);

test("the text names the list, and the tag the arrow keys highlight", async ({
  page,
}) => {
  await typeInText(page, "{{");
  const listId = await picker(page).getAttribute("id");
  if (!listId) {
    throw new Error("Expected Merge Tag picker to have an id");
  }
  await expect(textBlock(page)).toHaveAttribute("aria-controls", listId);
  await expect(tagOption(page, "First name")).toHaveAttribute(
    "aria-selected",
    "true"
  );

  await page.keyboard.press("ArrowUp");

  const company = tagOption(page, "company");
  await expect(company).toHaveAttribute("aria-selected", "true");
  const companyId = await company.getAttribute("id");
  if (!companyId) {
    throw new Error("Expected highlighted Merge Tag option to have an id");
  }
  await expect(textBlock(page)).toHaveAttribute(
    "aria-activedescendant",
    companyId
  );
  expect(await violations(page)).toEqual([]);
});

test(
  "Enter puts in the highlighted tag in place of what's typed, and typing goes on after it",
  { tag: "@cross-browser" },
  async ({ page }) => {
    await typeInText(page, "Hi {{nam");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.type("!");

    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([
        { text: "Hi ", type: "text" },
        mergeTag("last_name"),
        { text: "!", type: "text" },
      ]);
    await expect(picker(page)).toHaveCount(0);
    await expect(textBlock(page)).not.toHaveAttribute("aria-activedescendant");
  }
);

test("an IME composition committing a tag with trailing text or multiple tags converts them into Merge Tag nodes", async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium composes from a test");
  await textBlock(page).click();
  await expect(textBlock(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");

  const devTools = await page.context().newCDPSession(page);
  await devTools.send("Input.imeSetComposition", {
    selectionEnd: 10,
    selectionStart: 10,
    text: "{{name}}さん",
  });
  await settle(page);
  // Provisional text is not converted while composing.
  await expect(textBlock(page).locator("[data-merge-tag]")).toHaveCount(0);

  await devTools.send("Input.insertText", { text: "{{name}}さん" });
  await expect
    .poll(() => savedInline(page))
    .toStrictEqual([mergeTag("name"), { text: "さん", type: "text" }]);

  // Multiple tags committed in one composition.
  await devTools.send("Input.imeSetComposition", {
    selectionEnd: 18,
    selectionStart: 18,
    text: "{{first}}と{{last}}",
  });
  await settle(page);
  await devTools.send("Input.insertText", { text: "{{first}}と{{last}}" });
  await expect
    .poll(() => savedInline(page))
    .toStrictEqual([
      mergeTag("name"),
      { text: "さん", type: "text" },
      mergeTag("first"),
      { text: "と", type: "text" },
      mergeTag("last"),
    ]);
});

test(
  "a click on a tag puts it in, and leaves focus in the text",
  { tag: "@cross-browser" },
  async ({ page }) => {
    await typeInText(page, "{{");

    await tagOption(page, "company").click();

    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([mergeTag("company")]);
    await expect(textBlock(page)).toBeFocused();
  }
);

test(
  "Escape closes the list and leaves the text, the next one goes back to the Block, and leaving the text closes it",
  { tag: "@cross-browser" },
  async ({ page }) => {
    await typeInText(page, "Hi {{fir");

    await page.keyboard.press("Escape");

    await expect(picker(page)).toHaveCount(0);
    await expect(textBlock(page)).toBeFocused();
    await expect(textBlock(page)).toHaveText("Hi {{fir");

    await page.keyboard.press("Escape");

    await expect(blockWith(page, "Hi {{fir")).toBeFocused();

    await typeInText(page, "{{");
    await expect(picker(page)).toBeVisible();

    await page.keyboard.press("Shift+Tab");

    await expect(picker(page)).toHaveCount(0);
  }
);

test(
  "window blur leaves the text Merge Tag picker open for return, and clicking a settings field after returning closes it",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await typeInText(page, "{{");
    await expect(picker(page)).toBeVisible();

    // A test's page always has focus, so this stands in for the window losing it.
    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => false,
      });
    });
    await textBlock(page).evaluate((text) => {
      text.dispatchEvent(new FocusEvent("blur"));
    });
    await settle(page);
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => true,
      });
    });
    await page.keyboard.press("Enter");
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([mergeTag("first_name")]);

    await typeInText(page, "{{");
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => false,
      });
    });
    await page.mouse.click(5, 5);
    await settle(page);
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => true,
      });
    });
    await field(page, "Font size (px)").click();

    await expect(picker(page)).toHaveCount(0);
  }
);

test.describe("the format bar's Merge Tag button", () => {
  test("types {{ at the cursor and opens the list, keeping focus in the text via keyboard and pointer", async ({
    page,
  }) => {
    await typeInText(page, "Hi ");
    await page.keyboard.press("Alt+F10");
    await page.keyboard.press("End");
    await expect(formatButton(page, "Merge Tag")).toBeFocused();

    await page.keyboard.press("Enter");

    await expect(textBlock(page)).toBeFocused();
    await expect(textBlock(page)).toHaveText("Hi {{");
    await expect(picker(page)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => savedInline(page))
      .toStrictEqual([{ text: "Hi ", type: "text" }, mergeTag("first_name")]);

    await typeInText(page, "Hi ");
    await formatButton(page, "Merge Tag").click();

    await expect(textBlock(page)).toBeFocused();
    await expect(picker(page)).toBeVisible();
  });
});

test("without a tag it can offer, {{ opens nothing and there's no Merge Tag button", async ({
  page,
}) => {
  // With its braces, by mistake, which text can't hold.
  await giveMergeTags(page, [{ name: "{{first_name}}" }]);
  await typeInText(page, "{{");
  await settle(page);

  await expect(picker(page)).toHaveCount(0);
  await expect(formatButton(page, "Bold")).toBeVisible();
  await expect(formatButton(page, "Merge Tag")).toHaveCount(0);
  await expect(textBlock(page)).not.toHaveAttribute("aria-controls");

  // Enter is the text's own, with nothing to pick.
  await page.keyboard.press("Enter");
  await expect(textBlock(page).locator("p")).toHaveCount(2);
});

test.describe("a tag on the Canvas", () => {
  test("shows its label, is read and shown in its tooltip as {{name}}, and goes back to its name without one", async ({
    page,
  }) => {
    await typeInText(page, "Hi {{first_name}} at {{company}}");
    const shown = textBlock(page).locator("[data-merge-tag]");

    await expect(shown).toHaveText(["{{first_name}}First name", "{{company}}"]);
    await expect(textBlock(page)).toMatchAriaSnapshot(
      `
      - textbox "Text Block":
        - paragraph: "Hi {{first_name}} at {{company}}"
      `
    );
    // The label is all that shows.
    await expect(shown.first().getByText("First name")).toBeVisible();
    await shown.first().hover();
    await expect(tooltip(page)).toHaveText("{{first_name}}");

    const changed = await changesSince(page);
    await giveMergeTags(page, [{ label: "Company", name: "company" }]);

    await expect(shown).toHaveText(["{{first_name}}", "{{company}}Company"]);
    await changed(0);
  });
});

test.describe("in a field", () => {
  test(
    "text settings expose Merge Tag hints, open the list on {{, put in {{name}} as text, and Escape closes the list before discarding",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await setBlocks(page, ["button", "text"]);
      await giveMergeTags(page, TAGS);
      await blockGroup(page, "Button").focus();

      // Inspector fields expose the Merge Tag hint via accessible description + info tooltip.
      const buttonLink = canvas(page).getByLabel("Link", { exact: true });
      const buttonLinkHint = await describedHint(buttonLink);
      expect(buttonLinkHint?.text).toContain("{{");
      await morePanel(page)
        .getByRole("button", { exact: true, name: "About Link" })
        .click();
      await expect(tooltip(page)).toContainText("{{");

      const label = await setting(page, "Label");
      await expect(label).toHaveAccessibleDescription(
        "Type {{ to add a Merge Tag."
      );
      const labelHint = await describedHint(label);
      expect(labelHint?.text).toContain("{{");

      await label.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Hi {{la");

      await expect(picker(page).getByRole("option")).toHaveText([
        "Last name {{last_name}}",
      ]);
      await expect(label).toBeFocused();
      await expect(label).toHaveAttribute(
        "aria-activedescendant",
        (await tagOption(page, "Last name").getAttribute("id")) ?? ""
      );
      expect(await violations(page)).toEqual([]);

      // Enter puts the tag in, and leaves it to be committed.
      const changed = await changesSince(page);
      await page.keyboard.press("Enter");
      await expect(label).toHaveValue("Hi {{last_name}}");
      await expect(picker(page)).toHaveCount(0);
      await expect(label).not.toHaveAttribute("aria-activedescendant");
      await changed(0);
      await page.keyboard.press("Enter");
      expect(await blockProps(page, 0)).toMatchObject({
        label: "Hi {{last_name}}",
      });

      // A click puts one in too, with focus left in the field.
      await page.keyboard.type(" {{");
      await tagOption(page, "company").click();
      await expect(label).toHaveValue("Hi {{last_name}} {{company}}");
      await expect(label).toBeFocused();

      await page.keyboard.type(" {{");
      await page.keyboard.press("Escape");
      await expect(picker(page)).toHaveCount(0);
      await expect(label).toHaveValue("Hi {{last_name}} {{company}} {{");
      await page.keyboard.press("Escape");
      await expect(label).toHaveValue("Hi {{last_name}}");

      // Link field in text exposes the hint via info tooltip + accessible description.
      await textBlock(page).click();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ControlOrMeta+k");
      const linkUrlInfo = canvas(page).getByRole("button", {
        name: "About Link URL",
      });
      await expect(linkUrlInfo).toBeVisible();
      await expect(linkUrlInfo).toHaveAttribute("data-tooltip", /\{\{/u);
      await expect(canvas(page).locator("#link-description")).toContainText(
        "{{"
      );
    }
  );

  test("the list under a field closes when the Host app takes its tags away, and reads what was typed once they're back", async ({
    page,
  }) => {
    await setBlocks(page, ["button"]);
    await giveMergeTags(page, TAGS);
    await blockGroup(page, "Button").focus();
    const label = await setting(page, "Label");
    await label.fill("{{fi");
    await expect(tagOption(page, "First name")).toBeVisible();

    await giveMergeTags(page, undefined);
    await expect(picker(page)).toHaveCount(0);
    await page.keyboard.press("Enter");
    expect(await blockProps(page)).toMatchObject({ label: "{{fi" });

    await label.fill("{{co");
    await giveMergeTags(page, TAGS);

    await expect(picker(page).getByRole("option")).toHaveText(["company"]);
  });

  test("window blur leaves a field's list open for return, and clicking another control after returning closes it", async ({
    page,
  }) => {
    await setBlocks(page, ["button"]);
    await giveMergeTags(page, TAGS);
    await blockGroup(page, "Button").focus();
    const label = await setting(page, "Label");
    await label.fill("{{");
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => false,
      });
    });
    await label.evaluate((input) => {
      input.dispatchEvent(new FocusEvent("blur"));
    });
    await settle(page);
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => true,
      });
    });
    await page.keyboard.press("Enter");
    await expect(label).toHaveValue("{{first_name}}");

    await label.fill("{{");
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => false,
      });
    });
    await page.mouse.click(5, 5);
    await settle(page);
    await expect(picker(page)).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "hasFocus", {
        configurable: true,
        value: () => true,
      });
    });
    await selectionBar(page)
      .getByRole("button", { exact: true, name: "Center" })
      .click();

    await expect(picker(page)).toHaveCount(0);
  });

  test(
    "the link field opens the list on {{, and Escape closes the list before the field",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await typeInText(page, "Hi");
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.press("ControlOrMeta+k");
      await expect(linkUrlField(page)).toBeFocused();
      await expect(linkUrlField(page)).toHaveAccessibleDescription(
        "Type {{ to add a Merge Tag."
      );
      await page.keyboard.type("{{");
      await expect(picker(page)).toBeVisible();

      await page.keyboard.press("Enter");

      await expect(linkUrlField(page)).toHaveValue("{{first_name}}");
      await expect(linkUrlField(page)).toBeFocused();
      await page.keyboard.type("/{{");
      await page.keyboard.press("Escape");
      await expect(picker(page)).toHaveCount(0);
      await expect(linkUrlField(page)).toBeFocused();
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Enter");
      await expect
        .poll(() => savedInline(page))
        .toStrictEqual([
          {
            marks: [{ attrs: { href: "{{first_name}}/" }, type: "link" }],
            text: "Hi",
            type: "text",
          },
        ]);

      await page.keyboard.press("ControlOrMeta+k");
      await page.keyboard.type("{{");
      await page.keyboard.press("Escape");
      await expect(picker(page)).toHaveCount(0);
      await expect(linkUrlField(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(linkUrlField(page)).toHaveCount(0);
      await expect(textBlock(page)).toBeFocused();
    }
  );
});

/**
 * The color of an inset edge drawn with box-shadow and the opaque background
 * behind it: the nearest ancestor backgroundColor that isn't fully transparent.
 */
const edgeAndBehind = async (element: Locator) => {
  const [edge, back] = await element.evaluate((node) => {
    const shadow = getComputedStyle(node).boxShadow;
    let parent = node.parentElement;
    while (
      parent &&
      getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)"
    ) {
      parent = parent.parentElement;
    }
    return [
      shadow.includes("inset")
        ? shadow.match(/rgba?\([^)]*\)|color\([^)]*\)/u)?.[0]
        : undefined,
      parent ? getComputedStyle(parent).backgroundColor : undefined,
    ];
  });
  if (!(edge && back)) {
    throw new Error(
      `Expected inset edge and backing color, got ${edge} on ${back}`
    );
  }
  return [edge, back] as const;
};

test("the highlighted picker tag and inline Merge Tags have >= 3:1 edge contrast in light and dark themes", async ({
  page,
}) => {
  await setBlocks(page, ["text"]);
  await giveMergeTags(page, TAGS);
  await typeInText(page, "{{");
  const highlighted = picker(page).locator('[aria-selected="true"]');
  await expect(highlighted).toHaveCount(1);

  const [edge, list] = await edgeAndBehind(highlighted);
  expect(contrast(edge, list)).toBeGreaterThanOrEqual(3);

  await typeInText(page, "Hi {{first_name}}");
  const tag = textBlock(page)
    .getByText("First name", { exact: true })
    .locator("xpath=ancestor-or-self::*[@data-merge-tag]");
  await expect(tag).toBeVisible();

  for (const theme of ["default", "dark"] as const) {
    await canvas(page).evaluate((element, chosen) => {
      if (chosen === "dark") {
        element.setAttribute("theme", "dark");
      } else {
        element.removeAttribute("theme");
      }
    }, theme);
    const [tagEdge, email] = await edgeAndBehind(tag);
    expect(contrast(tagEdge, email)).toBeGreaterThanOrEqual(3);
  }
});
