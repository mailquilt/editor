import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  announcement,
  blockGroup,
  boxOf,
  canvas,
  checkPanel,
  checkTab,
  contrast,
  currentValue,
  emailWith,
  emailWithLink,
  exportHtml,
  field,
  focusStartOfTextBlock,
  holdRenderer,
  hostEvents,
  inboxEmail,
  inboxFrame,
  openCheck,
  openTestPage,
  selectionBar,
  serveImages,
  setBlocks,
  settle,
  setValue,
  stopClock,
  test,
  textBlock,
  undoButton,
  violations,
} from "./helpers.js";

/** Counts the times `exportHtml` runs, which is what Check renders with. */
const countExports = (page: Page) =>
  canvas(page).evaluate((element) => {
    const mailquilt = element as MailquiltEditor;
    const original = mailquilt.exportHtml.bind(mailquilt);
    window.document.documentElement.dataset.exports = "0";
    mailquilt.exportHtml = () => {
      const { dataset } = window.document.documentElement;
      dataset.exports = String(Number(dataset.exports) + 1);
      return original();
    };
  });

const exportCount = (page: Page) =>
  page.evaluate(() => window.document.documentElement.dataset.exports);

/** Gives the element what a Host app would, as properties. */
const giveHost = (page: Page, properties: Partial<MailquiltEditor>) =>
  canvas(page).evaluate((element, given) => {
    Object.assign(element, given);
  }, properties);

const editTab = (page: Page) =>
  canvas(page).getByRole("tab", { exact: true, name: "Edit" });

/**
 * Tries to reach the page around it, under the name it reports with. Its text
 * comes after the script, so once it shows, the script has had its turn.
 */
const hostileEmail = (name: string) => `<!doctype html>
  <body>
    <script>
      parent.postMessage("${name}", "*");
      parent.document.documentElement.dataset.${name} = "reached";
    </script>
    <p>${name} loaded</p>
  </body>`;

test.beforeEach(async ({ page }) => {
  await openTestPage(page);
});

test("a slow HTML compiler says it's checking, then shows the email at both widths and announces the count", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  const release = await holdRenderer(page);
  await stopClock(page);

  await openCheck(page);
  await expect(checkPanel(page)).toContainText("Checking the email…");
  await page.clock.runFor(200);
  await expect(canvas(page).getByText("Loading preview…")).toHaveCount(2);

  await release();
  await expect(inboxEmail(page)).toContainText("Hello");
  await expect(
    canvas(page)
      .getByTitle("The email on a phone")
      .contentFrame()
      .locator("body")
  ).toContainText("Hello");
  // The test email has no preheader and no language.
  await expect(announcement(page)).toHaveText("2 things to fix.");
  await expect(checkTab(page)).toHaveAccessibleName("Check 2 to fix");
});

test("an email with no Problems says so, and that it's ready", async ({
  page,
}) => {
  const email = emailWith([[["Hello"]]]);
  email.settings.preheader = "This week's news";
  email.settings.language = "en";
  await setValue(page, email);

  await openCheck(page);

  await expect(announcement(page)).toHaveText(/^\s*\d+ checks passed\.\s*$/u);
  await expect(checkPanel(page)).toContainText("Ready to export");
  await expect(checkPanel(page).getByRole("listitem").first()).toBeVisible();
  await expect(checkTab(page)).toHaveAccessibleName("Check");
});

test("HTML compiler failing to load shows the reason, Edit keeps working, and coming back to Check retries", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await page.route("**/*compile-html*", (route) => route.abort());

  await openCheck(page);

  await expect(
    canvas(page).getByText("The preview couldn't be loaded:")
  ).toHaveCount(2);
  // Said once, by the status region, so the page has no alert as well.
  await expect(canvas(page).getByRole("alert")).toHaveCount(0);
  await expect(announcement(page)).toHaveText("The email couldn't be checked.");
  await editTab(page).click();
  await focusStartOfTextBlock(page);
  await page.keyboard.type("a");
  await expect(textBlock(page)).toHaveText("aHello");
  await openCheck(page);
  await expect(
    canvas(page).getByText("The preview couldn't be loaded:").first()
  ).toBeVisible();
  await editTab(page).click();

  // With no change to the email since, as the Preview tried again.
  await page.unroute("**/*compile-html*");
  await openCheck(page);

  await expect(inboxEmail(page)).toContainText("aHello");
  await expect(
    canvas(page).getByText("The preview couldn't be loaded:")
  ).toHaveCount(0);
});

test.describe("reflecting the latest edits", () => {
  test("an unchanged email isn't rendered again, and any change is, undo in Check too", async ({
    page,
  }) => {
    await countExports(page);
    // Seed an edit and collapse the Rows list so later typing runs with
    // render: false while canUndo stays true, proving forget() requests a render.
    const collapse = canvas(page).getByRole("button", {
      name: "Collapse the Rows list",
    });
    if (await collapse.isVisible()) {
      await collapse.click();
    }
    await focusStartOfTextBlock(page);
    await page.keyboard.type("First ");
    await expect(undoButton(page)).toBeEnabled();

    await openCheck(page);
    await expect(inboxEmail(page)).toContainText("First Hello");
    await expect(checkTab(page)).toHaveAccessibleName("Check 2 to fix");
    await editTab(page).click();
    await openCheck(page);
    await expect(inboxEmail(page)).toContainText("First Hello");
    expect(await exportCount(page)).toBe("1");

    await editTab(page).click();
    await focusStartOfTextBlock(page);
    await page.keyboard.type("x");
    // The count was for the email before the change.
    await expect(checkTab(page)).toHaveAccessibleName("Check");
    await openCheck(page);
    await expect(inboxEmail(page)).toContainText("xFirst Hello");
    expect(await exportCount(page)).toBe("2");

    await undoButton(page).click();

    await expect(inboxEmail(page)).not.toContainText("xFirst Hello");
    await expect(inboxEmail(page)).toContainText("First Hello");
    expect(await exportCount(page)).toBe("3");
  });

  test("leaving during a render, editing and coming back shows the edit", async ({
    page,
  }) => {
    const release = await holdRenderer(page);
    await openCheck(page);
    await editTab(page).click();

    await focusStartOfTextBlock(page);
    await page.keyboard.type("x");
    await openCheck(page);
    await release();

    await expect(inboxEmail(page)).toContainText("xHello");
    expect(await inboxFrame(page).getAttribute("srcdoc")).toBe(
      await exportHtml(page)
    );
  });

  test("a different document from the host is checked in its place", async ({
    page,
  }) => {
    await openCheck(page);
    await expect(inboxEmail(page)).toContainText("Hello");

    await setValue(page, emailWith([[["Another email"]]]));

    await expect(inboxEmail(page)).toContainText("Another email");
  });

  test("moving the element keeps Check working", async ({ page }) => {
    await openCheck(page);
    await expect(inboxEmail(page)).toContainText("Hello");

    await canvas(page).evaluate((element) => {
      document.body.append(element);
    });

    await expect(inboxEmail(page)).toContainText("Hello");
  });
});

// WebKit types into a Block's selection even with focus outside the text.
test("the email can't be typed into behind Check", async ({ page }) => {
  await focusStartOfTextBlock(page);
  await openCheck(page);
  await expect(inboxEmail(page)).toContainText("Hello");

  await page.keyboard.type("x");

  await editTab(page).click();
  await expect(textBlock(page)).toHaveText("Hello");
});

test.describe("the sandbox", () => {
  test("scripts in the email can't run or reach the host page", async ({
    page,
  }) => {
    const posted = await hostEvents(page, "message", ["data"]);
    await openCheck(page);
    await expect(inboxEmail(page)).toContainText("Hello");

    await inboxFrame(page).evaluate((frame, email) => {
      (frame as HTMLIFrameElement).srcdoc = email;
    }, hostileEmail("check"));
    await expect(inboxEmail(page)).toContainText("check loaded");

    // The same script in an ordinary frame proves it would have been caught.
    await page.evaluate((email) => {
      const control = document.createElement("iframe");
      control.srcdoc = email;
      document.body.append(control);
    }, hostileEmail("control"));
    await expect(page.locator("html")).toHaveAttribute(
      "data-control",
      "reached"
    );
    // A message arrives a task after it's sent, and the email's would have
    // been sent first, so once the control's is here, any from the email is.
    const messages = async () => {
      const heard = await posted();
      return heard.map(({ data }) => data);
    };
    await expect.poll(messages).toContain("control");
    expect(await messages()).not.toContain("check");
    await expect(page.locator("html")).not.toHaveAttribute("data-check");
  });

  test("a link in the email opens nothing and leaves the host page", async ({
    context,
    page,
  }) => {
    const opened: string[] = [];
    await context.route("https://example.com/**", async (route) => {
      opened.push(route.request().url());
      await route.fulfill({ body: "Opened" });
    });
    const url = page.url();
    await setValue(page, emailWithLink("Go there", "https://example.com/"));
    await expect(textBlock(page)).toHaveText("Go there");

    await openCheck(page);
    await inboxEmail(page).getByRole("link", { name: "Go there" }).click();

    // The same email outside Check opens the link. Check's click came
    // first, so once this one has loaded, any from it would have too.
    const control = await context.newPage();
    await control.setContent(await exportHtml(page));
    const popup = control.waitForEvent("popup");
    await control.getByRole("link", { name: "Go there" }).click();
    const opening = await popup;
    await opening.waitForLoadState();
    expect(opened).toEqual(["https://example.com/"]);
    // No token lets the frame run a script, open a popup or move the page. Its
    // origin is the host page's only so the editor can refuse a file dropped
    // on it, and keep Alt+← from going back a page.
    expect(
      await inboxFrame(page).evaluate((frame) => [
        ...(frame as HTMLIFrameElement).sandbox,
      ])
    ).toEqual(["allow-same-origin"]);
    expect(page.url()).toBe(url);
    await expect(inboxEmail(page)).toContainText("Go there");
  });
});

test("a fix button reaches its field from the Phone view too, where fields keep their names", async ({
  context,
  page,
}) => {
  await serveImages(context);
  await setBlocks(page, ["image"]);
  await canvas(page)
    .getByRole("group", { name: "View" })
    .getByRole("button", { name: "Phone" })
    .click();
  await openCheck(page);

  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "Image has no alt text" })
    .getByRole("button", { name: "Add alt text" })
    .click();

  await expect(
    canvas(page).getByRole("textbox", { name: "Alt text" })
  ).toBeFocused();
});

test("a fix button opens Edit with focus in the field to fix, and the Problem under it", async ({
  context,
  page,
}) => {
  await serveImages(context);
  // An Image with an image and no alt text.
  await setBlocks(page, ["image"]);
  await openCheck(page);
  await expect(checkPanel(page)).toContainText("3 things to fix.");
  expect(
    await violations(page, "mailquilt-editor", { excludeIframe: true })
  ).toEqual([]);
  const problem = checkPanel(page).getByRole("listitem").filter({
    hasText: "Image has no alt text",
  });
  await expect(problem).toContainText("Row 1");

  await problem.getByRole("button", { name: "Add alt text" }).click();

  await expect(editTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(
    canvas(page).getByRole("textbox", { name: "Alt text" })
  ).toBeFocused();
  await expect(
    canvas(page).getByText("Image has no alt text", { exact: true })
  ).toBeVisible();
  await expect(announcement(page)).toContainText(
    "Image has no alt text. If images are blocked"
  );

  await page.keyboard.type("A cup of coffee");
  await page.keyboard.press("Enter");
  await openCheck(page);
  await expect(checkPanel(page)).toContainText(
    "Every Image and thumbnail has alt text or is decorative"
  );
});

const linkMark = (href: string) => [{ attrs: { href }, type: "link" as const }];

test("a content fix on an undrawn text Block falls back to its strip or bar chip without an invisible note", async ({
  page,
}) => {
  const email = emailWith([[["click here"]], [["click here"]]]);
  const [row1, row2] = email.rows;
  const block1 = row1?.columns[0]?.blocks[0];
  if (block1 && block1.type === "text") {
    block1.props = {
      content: {
        content: [
          {
            content: [
              {
                marks: linkMark("https://example.com"),
                text: "click here",
                type: "text",
              },
            ],
            type: "paragraph",
          },
        ],
        type: "doc",
      },
      showOn: "phone",
    };
  }
  const block2 = row2?.columns[0]?.blocks[0];
  if (row2 && block2 && block2.type === "text") {
    row2.props = { showOn: "phone" };
    block2.props = {
      content: {
        content: [
          {
            content: [
              {
                marks: linkMark("https://example.org"),
                text: "click here",
                type: "text",
              },
            ],
            type: "paragraph",
          },
        ],
        type: "doc",
      },
    };
  }
  await setValue(page, email);
  await openCheck(page);

  const fixButtons = checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "doesn't say where it goes" })
    .getByRole("button", { name: "Change the text" });
  await expect(fixButtons).toHaveCount(2);

  // First Problem is a folded Block in a visible Row: focuses its strip with no fix note.
  await fixButtons.first().click();
  await expect(editTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(blockGroup(page, "Text").first()).toBeFocused();
  await expect(selectionBar(page)).toHaveAccessibleName("Text settings");
  await expect(
    canvas(page).getByText("“click here” doesn't say where it goes", {
      exact: true,
    })
  ).toHaveCount(0);
  await expect(announcement(page)).toContainText(
    "“click here” doesn't say where it goes."
  );

  // Second Problem is in a folded Row: keeps the Block selected and focuses the Inspector.
  await openCheck(page);
  await fixButtons.nth(1).click();
  await expect(editTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(selectionBar(page)).toHaveAccessibleName("Text settings");
  await expect(
    canvas(page).locator('[data-testid="more-panel"] :focus')
  ).toBeVisible();
  await expect(
    canvas(page).getByText("“click here” doesn't say where it goes", {
      exact: true,
    })
  ).toHaveCount(0);
  await expect(announcement(page)).toContainText(
    "“click here” doesn't say where it goes."
  );

  // Switching to Phone view makes that text visible, so fixing focuses the text and shows the note.
  await canvas(page)
    .getByRole("group", { name: "View" })
    .getByRole("button", { name: "Phone" })
    .click();
  await openCheck(page);
  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "doesn't say where it goes" })
    .first()
    .getByRole("button", { name: "Change the text" })
    .click();
  await expect(textBlock(page).first()).toBeFocused();
  await expect(
    canvas(page).getByText("“click here” doesn't say where it goes", {
      exact: true,
    })
  ).toBeVisible();
});

test("the Mode tabs open Check from the keyboard, with focus on Check's tab", async ({
  page,
}) => {
  await editTab(page).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");

  await expect(checkPanel(page)).toBeVisible();
  await expect(checkTab(page)).toBeFocused();
});

test.describe("Merge Tags", () => {
  test("Show sample values fills each tag with its sample, and off shows it as written", async ({
    page,
  }) => {
    await setValue(page, emailWith([[["Hi {{first_name}}, {{city}}"]]]));
    await giveHost(page, {
      mergeTags: [{ name: "first_name", sample: "Ana" }, { name: "city" }],
    });
    await openCheck(page);
    const samples = canvas(page).getByRole("switch", {
      name: "Show sample values",
    });

    await expect(samples).toBeChecked();
    await expect(inboxEmail(page)).toContainText("Hi Ana, {{city}}");

    await samples.click();

    await expect(inboxEmail(page)).toContainText("Hi {{first_name}}, {{city}}");
  });

  test("with no samples, there's no switch and the email shows tags as written", async ({
    page,
  }) => {
    await setValue(page, emailWith([[["Hi {{first_name}}"]]]));
    await giveHost(page, { mergeTags: [{ name: "first_name" }] });

    await openCheck(page);

    await expect(inboxEmail(page)).toContainText("Hi {{first_name}}");
    await expect(canvas(page).getByRole("switch")).toHaveCount(0);
  });

  test("a sample with HTML in it shows as text", async ({ page }) => {
    await setValue(page, emailWith([[["Hi {{first_name}}"]]]));
    await giveHost(page, {
      mergeTags: [{ name: "first_name", sample: "<b>Ana</b>" }],
    });

    await openCheck(page);

    await expect(inboxEmail(page)).toContainText("Hi <b>Ana</b>");
    await expect(inboxEmail(page).locator("b")).toHaveCount(0);
  });

  // The export writes the tag's & as &amp;, as it does any text's.
  test("a tag whose name has an & in it gets its sample", async ({ page }) => {
    await setValue(page, emailWith([[["Hi {{a&b}}"]]]));
    await giveHost(page, { mergeTags: [{ name: "a&b", sample: "Ana" }] });

    await openCheck(page);

    await expect(inboxEmail(page)).toContainText("Hi Ana");
  });

  // Without a list, tags aren't checked; an empty one has none of them.
  test("an empty list of tags is checked, and no list again isn't", async ({
    page,
  }) => {
    await setValue(page, emailWith([[["Hi {{first_name}}"]]]));
    await openCheck(page);
    await expect(checkPanel(page)).toContainText("2 things to fix.");
    await expect(checkPanel(page)).not.toContainText("Merge Tag");

    await giveHost(page, { mergeTags: [] });

    await expect(checkPanel(page)).toContainText(
      "first_name isn't one of your Merge Tags"
    );

    await giveHost(page, { mergeTags: undefined });

    await expect(checkPanel(page)).toContainText("2 things to fix.");
    await expect(checkPanel(page)).not.toContainText("Merge Tag");

    // null from a JS host disables the Merge Tag check too.
    await giveHost(page, { mergeTags: [] });
    await expect(checkPanel(page)).toContainText("Merge Tags");
    await giveHost(page, { mergeTags: null as unknown as undefined });
    await expect(checkPanel(page)).toContainText("2 things to fix.");
    await expect(checkPanel(page)).not.toContainText("Merge Tag");
  });

  test("attribute Merge Tag samples are HTML-escaped in the inbox while keeping raw tags in exportHtml", async ({
    page,
  }) => {
    await setValue(page, emailWithLink("Read", "https://example.com/{{q}}"));
    await giveHost(page, {
      mergeTags: [{ name: "q", sample: `a"b&c'd<x>` }],
    });

    await openCheck(page);

    expect(await exportHtml(page)).toContain("https://example.com/{{q}}");
    await expect(
      inboxEmail(page).getByRole("link", { name: "Read" })
    ).toHaveAttribute("href", `https://example.com/a"b&c'd<x>`);
  });
});

test("the inbox shows the host's sender and subject, or else the preheader alone", async ({
  page,
}) => {
  const email = emailWith([[["Hello"]]]);
  email.settings.preheader = "This week's news";
  await setValue(page, email);
  await openCheck(page);
  await expect(canvas(page).getByText("This week's news")).toBeVisible();
  await expect(canvas(page).getByText("—")).toHaveCount(0);

  await giveHost(page, { sender: "Northbound", subject: "Spring roast" });

  await expect(canvas(page).getByText("Northbound")).toBeVisible();
  await expect(
    canvas(page).getByText("Spring roast — This week's news")
  ).toBeVisible();
});

test("a Problem's words are the host's, through strings", async ({ page }) => {
  await giveHost(page, {
    strings: {
      "problem.preheader": "Pas de pré-en-tête",
      "problem.preheaderWhy": "Les boîtes montrent « {words} ».",
    },
  });

  await openCheck(page);

  await expect(checkPanel(page)).toContainText("Pas de pré-en-tête");
  await expect(checkPanel(page)).toContainText(
    "Les boîtes montrent « Hello »."
  );
});

test("Check's email is the email at both widths: Columns side by side, and stacked on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1440 });
  await setValue(page, emailWith([[["Left"], ["Right"]]]));
  await openCheck(page);
  const phone = canvas(page)
    .getByTitle("The email on a phone")
    .contentFrame()
    .locator("body");
  await expect(inboxEmail(page).getByText("Left")).toBeVisible();
  await expect(inboxEmail(page).getByText("Right")).toBeVisible();
  await expect(phone.getByText("Left")).toBeVisible();
  await expect(phone.getByText("Right")).toBeVisible();
  const boxesIn = async (email: typeof phone) => {
    const left = await email.getByText("Left").boundingBox();
    const right = await email.getByText("Right").boundingBox();
    return left && right ? { left, right } : null;
  };

  await expect
    .poll(async () => {
      const boxes = await boxesIn(inboxEmail(page));
      return (
        boxes !== null &&
        boxes.left.x + boxes.left.width <= boxes.right.x &&
        boxes.left.y < boxes.right.y + boxes.right.height &&
        boxes.right.y < boxes.left.y + boxes.left.height
      );
    })
    .toBe(true);
  await expect
    .poll(async () => {
      const boxes = await boxesIn(phone);
      return (
        boxes !== null && boxes.right.y >= boxes.left.y + boxes.left.height
      );
    })
    .toBe(true);
});

const viewTab = (page: Page, name: string) =>
  canvas(page).getByRole("tab", { exact: true, name });

/** What Check's tab `name` shows. */
const shown = (page: Page, name: string) =>
  canvas(page).getByRole("tabpanel", { exact: true, name });

/**
 * Keeps what the next copy puts on the clipboard as text, read as the copy
 * event leaves the page, so the system's clipboard isn't used.
 */
const keepNextCopy = (page: Page) =>
  page.evaluate(() => {
    window.addEventListener(
      "copy",
      (event) => {
        document.documentElement.dataset.copied =
          event.clipboardData?.getData("text/plain") ?? "";
      },
      { once: true }
    );
  });

const copiedText = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.copied);

test.describe("the Plain text and HTML tabs", () => {
  test("Plain text shows exportText() with sample values, and Copy text copies it with its Merge Tags and says so", async ({
    page,
  }) => {
    await setValue(page, emailWith([[["Hi {{first_name}}"]]]));
    await giveHost(page, {
      mergeTags: [{ name: "first_name", sample: "Ana" }],
    });
    await openCheck(page);

    await viewTab(page, "Plain text").click();

    await expect(shown(page, "Plain text")).toHaveText("Hi Ana");
    expect(
      await violations(page, "mailquilt-editor", { excludeIframe: true })
    ).toEqual([]);

    // As it's sent, so a sample never goes to every reader.
    await keepNextCopy(page);
    await canvas(page).getByRole("button", { name: "Copy text" }).click();

    expect(await copiedText(page)).toBe("Hi {{first_name}}");
    await expect(announcement(page)).toHaveText("Plain text copied.");
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Copied" })
    ).toBeVisible();

    await canvas(page)
      .getByRole("switch", { name: "Show sample values" })
      .click();
    await expect(shown(page, "Plain text")).toHaveText(
      await canvas(page).evaluate((element) =>
        (element as MailquiltEditor).exportText()
      )
    );
    await expect(shown(page, "Plain text")).toHaveText("Hi {{first_name}}");
  });

  test("a copy the browser doesn't make is said and shown inline for text and HTML, dismissible and checked", async ({
    page,
  }) => {
    await page.clock.install();
    await openCheck(page);
    // As a browser that refuses the copy fires no copy event.
    await page.evaluate(() => {
      document.execCommand = () => false;
    });

    for (const [tabName, buttonName] of [
      ["Plain text", "Copy text"],
      ["HTML", "Copy HTML"],
    ] as const) {
      await viewTab(page, tabName).click();
      const copyButton = canvas(page).getByRole("button", { name: buttonName });
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
      await copyButton.click();

      await expect(announcement(page)).toHaveText(
        "Couldn't copy. Select the text and copy it instead."
      );
      const notice = canvas(page).getByTestId("refusal-notice");
      await expect(notice).toBeVisible();
      // Read once while the clock is paused so a false "Copied" label cannot expire first.
      expect(await copyButton.isVisible()).toBe(true);
      expect(
        await canvas(page)
          .getByRole("button", { exact: true, name: "Copied" })
          .count()
      ).toBe(0);
      await page.clock.resume();
      await expect(notice).toContainText(
        "Couldn't copy. Select the text and copy it instead."
      );
      // Inline strip sits directly between the code header and body.
      const [headBox, noticeBox, bodyBox] = await Promise.all([
        boxOf(canvas(page).getByTestId("check-code-head")),
        boxOf(notice),
        boxOf(
          canvas(page).getByRole("tabpanel", { exact: true, name: tabName })
        ),
      ]);
      expect(noticeBox.y).toBeGreaterThanOrEqual(
        headBox.y + headBox.height - 1
      );
      expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(bodyBox.y + 1);
      // Single live-region announcement only.
      await expect(canvas(page).getByRole("status")).toHaveCount(1);

      for (const theme of ["light", "dark"]) {
        await canvas(page).evaluate((element, chosen) => {
          element.setAttribute("theme", chosen);
        }, theme);
        expect(
          await violations(page, "mailquilt-editor", { excludeIframe: true })
        ).toStrictEqual([]);
      }
      await canvas(page).evaluate((element) => {
        element.setAttribute("theme", "light");
      });

      const close = notice.getByRole("button", { exact: true, name: "Close" });
      await close.focus();
      await page.keyboard.press("Enter");
      await expect(notice).toHaveCount(0);
      await expect(copyButton).toBeFocused();

      // Escape directly on Copy dismisses the notice while leaving Copy focused.
      await copyButton.focus();
      await page.keyboard.press("Enter");
      await expect(notice).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(notice).toHaveCount(0);
      await expect(copyButton).toBeFocused();

      // Re-open by keyboard, Tab to Close (opens its focus tooltip), and test
      // two-step Escape (first closes tooltip, second closes notice).
      await copyButton.focus();
      await page.keyboard.press("Enter");
      await expect(notice).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(notice).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(notice).toHaveCount(0);
      await expect(copyButton).toBeFocused();
    }

    await viewTab(page, "Plain text").click();
    await canvas(page).getByRole("button", { name: "Copy text" }).click();
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await viewTab(page, "HTML").click();
    await expect(notice).toHaveCount(0);

    // A subsequent copy that succeeds clears any copy refusal notice.
    await canvas(page).getByRole("button", { name: "Copy HTML" }).click();
    await expect(notice).toBeVisible();
    await page.evaluate(() => {
      delete (document as { execCommand?: unknown }).execCommand;
    });
    await keepNextCopy(page);
    await canvas(page).getByRole("button", { name: "Copy HTML" }).click();
    await expect(notice).toHaveCount(0);
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Copied" })
    ).toBeVisible();
  });

  test("HTML shows the export read-only with its size, without sample values, and Copy HTML copies the export", async ({
    page,
  }) => {
    await setValue(page, emailWith([[["Hi {{first_name}}"]]]));
    await giveHost(page, {
      mergeTags: [{ name: "first_name", sample: "Ana" }],
    });
    await openCheck(page);
    const html = await exportHtml(page);

    await viewTab(page, "HTML").click();

    await expect(shown(page, "HTML")).toContainText("Hi {{first_name}}");
    await expect(canvas(page)).toContainText(/\d+(?:\.\d+)? KB · read only/u);
    await expect(
      canvas(page).getByRole("switch", { name: "Show sample values" })
    ).toHaveCount(0);
    expect(
      await violations(page, "mailquilt-editor", { excludeIframe: true })
    ).toEqual([]);

    await keepNextCopy(page);
    await canvas(page).getByRole("button", { name: "Copy HTML" }).click();

    expect(await copiedText(page)).toBe(html);
    await expect(announcement(page)).toHaveText("HTML copied.");
  });

  test("HTML shows a web font's @import", async ({ page }) => {
    const email = emailWith([[["Hello"]]]);
    email.settings.fontFamily = "'Inter', Arial, Helvetica, sans-serif";
    const inter = {
      fallback: "Arial, Helvetica, sans-serif",
      name: "Inter",
      url: "https://fonts.googleapis.com/css2?family=Inter&display=swap",
    };
    email.settings.fonts = [{ name: inter.name, url: inter.url }];
    await page.route("https://fonts.googleapis.com/**", (route) =>
      route.fulfill({ body: "", contentType: "text/css" })
    );
    await giveHost(page, { fonts: [inter] });
    await setValue(page, email);
    await openCheck(page);

    await viewTab(page, "HTML").click();

    await expect(shown(page, "HTML")).toContainText(
      "@import url(https://fonts.googleapis.com/css2?family=Inter&display=swap);"
    );
  });

  test("the tabs are one Tab stop, chosen as the arrow keys reach them, with the text's box after them", async ({
    page,
  }) => {
    await openCheck(page);
    await viewTab(page, "Inbox").focus();

    await page.keyboard.press("ArrowRight");

    await expect(viewTab(page, "Plain text")).toBeFocused();
    await expect(viewTab(page, "Plain text")).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await page.keyboard.press("Tab");
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Auto" })
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      canvas(page).getByRole("button", { exact: true, name: "Custom" })
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      canvas(page).getByRole("button", { name: "Copy text" })
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(shown(page, "Plain text")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(viewTab(page, "Plain text")).toBeFocused();
  });
});

const sendTestButton = (page: Page) =>
  checkPanel(page).getByRole("button", { name: "Send a test" });

/**
 * Gives the element a `sendTest` that keeps what it's given and waits for
 * `settleTest`, which resolves it, or rejects it with `rejection`.
 */
const giveSendTest = (page: Page) =>
  canvas(page).evaluate((element) => {
    const held = window as unknown as {
      sent: unknown[];
      settleTest: (rejection?: unknown) => void;
    };
    held.sent = [];
    (element as MailquiltEditor).sendTest = (email) => {
      held.sent.push(email);
      // oxlint-disable-next-line promise/avoid-new -- The test settles each send.
      return new Promise((resolve, reject) => {
        held.settleTest = (rejection) => {
          if (rejection === undefined) {
            resolve(undefined);
          } else {
            reject(rejection);
          }
        };
      });
    };
  });

const settleTest = (page: Page, rejection?: string | object) =>
  page.evaluate((given) => {
    const held = window as unknown as {
      settleTest: (rejection?: unknown) => void;
    };
    held.settleTest(
      typeof given === "string" ? new Error(given) : (given ?? undefined)
    );
  }, rejection ?? null);

test.describe("Send a test", () => {
  test("without sendTest there's no button", async ({ page }) => {
    await openCheck(page);
    await expect(checkPanel(page)).toContainText("things to fix.");

    await expect(sendTestButton(page)).toHaveCount(0);
  });

  test("it's off until the check ends, then sends the export, the plain text and the subject, and says it's sent", async ({
    page,
  }) => {
    const release = await holdRenderer(page);
    await giveSendTest(page);
    await giveHost(page, { subject: "Spring roast" });
    await openCheck(page);
    await expect(sendTestButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(sendTestButton(page)).toHaveAccessibleDescription(
      "Wait for the check to finish"
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.keyboard.press("Tab");
    for (const theme of ["light", "dark"] as const) {
      await canvas(page).evaluate((element, chosen) => {
        element.setAttribute("theme", chosen);
      }, theme);
      await sendTestButton(page).focus();
      await expect(sendTestButton(page)).toHaveCSS("opacity", "1");
      await expect(sendTestButton(page)).toHaveCSS("outline-style", "solid");
      await expect
        .poll(async () => {
          const [outline, surface] = await sendTestButton(page).evaluate(
            (button) => [
              getComputedStyle(button).outlineColor,
              getComputedStyle(button).backgroundColor,
            ]
          );
          return contrast(outline, surface);
        })
        .toBeGreaterThanOrEqual(3);
    }
    await sendTestButton(page).press("Enter");
    await release();
    await expect(sendTestButton(page)).not.toHaveAttribute("aria-disabled");

    // From the keyboard, as a press doesn't focus a button in Safari.
    await sendTestButton(page).press("Enter");

    const sending = checkPanel(page).getByRole("button", { name: "Sending…" });
    await expect(sending).toBeFocused();
    await expect(sending).toHaveAttribute("aria-disabled", "true");
    await expect(sending).toHaveAccessibleDescription(
      "Wait for the test to finish sending"
    );
    await expect(sending).toHaveCSS("opacity", "1");
    const sendingChildOpacities = await sending.evaluate((button) =>
      Array.from(button.children, (child) => getComputedStyle(child).opacity)
    );
    expect(sendingChildOpacities.length).toBeGreaterThan(0);
    expect(sendingChildOpacities.every((opacity) => opacity === "1")).toBe(
      true
    );
    await sending.press("Enter");
    await settleTest(page);
    await expect(checkPanel(page)).toContainText("Test sent.");
    await expect(announcement(page)).toHaveText("Test sent.");
    await expect(sendTestButton(page)).toBeFocused();
    const text = await canvas(page).evaluate((element) =>
      (element as MailquiltEditor).exportText()
    );
    expect(
      await page.evaluate(() => (window as unknown as { sent: unknown[] }).sent)
    ).toEqual([
      { html: await exportHtml(page), subject: "Spring roast", text },
    ]);
  });

  test("a change to the email while a test sends keeps the button off until it ends, and its result is said but not shown", async ({
    page,
  }) => {
    await giveSendTest(page);
    await openCheck(page);
    await expect(checkPanel(page)).toContainText("things to fix.");
    await sendTestButton(page).press("Enter");

    await setValue(page, emailWith([[["Changed"]]]));
    await expect(inboxEmail(page)).toContainText("Changed");
    const sending = checkPanel(page).getByRole("button", { name: "Sending…" });
    await expect(sending).toHaveAttribute("aria-disabled", "true");
    await expect(sending).toHaveAccessibleDescription(
      "Wait for the test to finish sending"
    );
    await sending.press("Enter");
    await settleTest(page);

    await expect(announcement(page)).toHaveText("Test sent.");
    await expect(sendTestButton(page)).not.toHaveAttribute("aria-disabled");
    await expect(checkPanel(page)).not.toContainText("Test sent.");
    expect(
      await page.evaluate(
        () => (window as unknown as { sent: unknown[] }).sent.length
      )
    ).toBe(1);
  });

  test("a rejection shows the host's message, or the default without one, and says it", async ({
    page,
  }) => {
    await giveSendTest(page);
    await openCheck(page);
    await expect(checkPanel(page)).toContainText("things to fix.");

    await sendTestButton(page).click();
    await settleTest(page, "Your plan sends 10 tests a day.");
    await expect(checkPanel(page)).toContainText(
      "Your plan sends 10 tests a day."
    );
    await expect(announcement(page)).toHaveText(
      "Your plan sends 10 tests a day."
    );

    await sendTestButton(page).click();
    await expect(checkPanel(page)).not.toContainText("Your plan");
    await settleTest(page, { reason: "not an Error" });
    await expect(checkPanel(page)).toContainText(
      "The test wasn't sent. Try again."
    );
    await expect(announcement(page)).toHaveText(
      "The test wasn't sent. Try again."
    );
  });
});

test("an email with no text and no preheader says nothing follows the subject", async ({
  page,
}) => {
  const email = await currentValue(page);
  await setValue(page, {
    ...email,
    rows: [
      {
        columns: [
          {
            blocks: [{ id: "spacer1", props: {}, type: "spacer" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ],
  });

  await openCheck(page);

  await expect(checkPanel(page)).toContainText(
    "Inboxes show nothing after the subject."
  );
  await expect(checkPanel(page)).not.toContainText("“”");
});

test("fix buttons target Text, preheader, last Row for unsubscribe, and non-first Menu and Social items", async ({
  page,
}) => {
  const email = await currentValue(page);
  await setValue(page, {
    ...email,
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "t1",
                props: {
                  content: {
                    content: [
                      {
                        content: [
                          {
                            marks: [
                              {
                                attrs: { href: "https://example.com" },
                                type: "link",
                              },
                            ],
                            text: "click here",
                            type: "text",
                          },
                        ],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
              {
                id: "m1",
                props: {
                  links: [
                    { label: "Home", url: "https://example.com" },
                    {
                      label: "Offers",
                      url: "https://example.com/{{bad_menu}}",
                    },
                  ],
                },
                type: "menu",
              },
              {
                id: "s1",
                props: {
                  links: [
                    { network: "facebook", url: "https://facebook.com/ok" },
                    {
                      network: "instagram",
                      url: "https://instagram.com/{{bad_social}}",
                    },
                  ],
                },
                type: "social",
              },
            ],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
      {
        columns: [
          {
            blocks: [
              {
                id: "footer",
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "Footer", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
            ],
            id: "c2",
            props: {},
            width: 100,
          },
        ],
        id: "r2",
        props: {},
      },
    ],
  });
  await giveHost(page, {
    mergeTags: [{ name: "unsub", sample: "https://ex.com", unsubscribe: true }],
  });
  await openCheck(page);

  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "bad_menu isn't one of your Merge Tags" })
    .getByRole("button", { name: "Fix the Merge Tag" })
    .click();
  await expect(
    canvas(page).getByRole("textbox", { exact: true, name: "Offers Link" })
  ).toBeFocused();

  await openCheck(page);
  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "bad_social isn't one of your Merge Tags" })
    .getByRole("button", { name: "Fix the Merge Tag" })
    .click();
  await expect(field(page, "Instagram URL")).toBeFocused();

  await openCheck(page);
  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "“click here” doesn't say where it goes" })
    .getByRole("button", { name: "Change the text" })
    .click();
  await expect(textBlock(page).first()).toBeFocused();

  await openCheck(page);
  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "No preheader" })
    .getByRole("button", { name: "Add a preheader" })
    .click();
  await expect(field(page, "Preheader")).toBeFocused();

  await openCheck(page);
  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "No unsubscribe link" })
    .getByRole("button", { name: "Add the link" })
    .click();
  await expect(selectionBar(page)).toHaveAccessibleName("Row 2 settings");
});

test("fix note stays inside the viewport when fixing a field in docked More near the right edge", async ({
  page,
}) => {
  await setValue(page, {
    ...emailWith([]),
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "img1",
                props: {
                  alt: "",
                  src: "https://example.com/photo.png",
                },
                type: "image",
              },
            ],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ],
  });
  await openCheck(page);
  await checkPanel(page)
    .getByRole("listitem")
    .filter({ hasText: "Image has no alt text" })
    .getByRole("button", { name: "Add alt text" })
    .click();

  const note = canvas(page).locator('[data-place="fixNote"]');
  await expect(note).toBeVisible();
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const box = await note.boundingBox();
  expect(box).not.toBeNull();
  if (box && viewport) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }

  // Scrolling the anchor below the viewport keeps the fix note clamped inside it.
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.height = "1500px";
    document.body.prepend(spacer);
    window.scrollTo(0, 1500);
  });
  await settle(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  const afterScroll = await note.boundingBox();
  expect(afterScroll).not.toBeNull();
  if (afterScroll && viewport) {
    expect(afterScroll.y).toBeGreaterThanOrEqual(0);
    expect(afterScroll.y + afterScroll.height).toBeLessThanOrEqual(
      viewport.height
    );
  }
});
