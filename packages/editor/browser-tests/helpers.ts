import { AxeBuilder } from "@axe-core/playwright";
import type { Block, BlocksDocument, BlockType, Row } from "@mailquilt/core";
import { contrastRatio, relativeLuminance } from "@mailquilt/core/internal";
import type { BlockProps } from "@mailquilt/core/internal";
import { expect, test as base } from "@playwright/test";
import type { BrowserContext, Locator, Page, Route } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import { emailWith, emailWithInline } from "./host/email.js";

/**
 * Playwright's `test`, where an error any page of the test doesn't catch fails
 * the test, once it has run.
 */
export const test = base.extend<{ uncaughtErrors: undefined }>({
  uncaughtErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on("weberror", (error) => errors.push(error.error().message));
      await use(undefined);
      expect(errors, "errors a page didn't catch").toStrictEqual([]);
    },
    { auto: true },
  ],
});

export const canvas = (page: Page) => page.locator("mailquilt-editor");

export const textBlock = (page: Page) =>
  page.getByRole("textbox", { name: "Text Block" });

/** A Text Block by where it is, as its name says. */
export const textBlockAt = (page: Page, where: string) =>
  canvas(page).getByRole("group", {
    exact: true,
    name: `Text Block, ${where}`,
  });

/** A Desktop or Phone button in the top bar's View group. */
export const viewButton = (page: Page, name: "Desktop" | "Phone") =>
  canvas(page).getByRole("group", { name: "View" }).getByRole("button", {
    name,
  });

/** The test host's unfriendly CSS pushes the canvas far down the page. */
export const TALL_VIEWPORT = { height: 1600, width: 1280 };

/** A phone's, below 640px, where the editor is laid out for a phone. */
export const PHONE_VIEWPORT = { height: 800, width: 375 };

/** On a phone, the sheet open in front, which is a modal dialog. */
export const sheet = (page: Page, name: string | RegExp) =>
  canvas(page).getByRole("dialog", { name });

/** On a phone, the top bar's button that opens its menu. */
export const topMenuButton = (page: Page) =>
  canvas(page).getByRole("button", { exact: true, name: "More" });

/** The test host's page, with its first email showing. */
export const openTestPage = async (page: Page) => {
  await page.goto("/");
  await expect(textBlock(page)).toHaveText("Hello");
};

/** The test host's page with no initial email, for tests that immediately call `setValue`. */
export const openBlank = async (page: Page) => {
  await page.goto("/?blank");
};

/**
 * Has the pages of the test say they're on this platform, as Windows and Linux
 * or as a Mac, from before the editor loads and reads it.
 */
export const pretendPlatform = (page: Page, platform: "MacIntel" | "Win32") =>
  page.addInitScript((name) => {
    Object.defineProperty(Navigator.prototype, "platform", { get: () => name });
  }, platform);

export const linkUrlField = (page: Page) =>
  page.getByRole("textbox", { name: "Link URL" });

/** The floating toolbar's button, which opens Check. */
export const checkButton = (page: Page) =>
  canvas(page).getByRole("button", { exact: true, name: "Check the email" });

/** The Check Mode's tab, which after a check is named with its count too. */
export const checkTab = (page: Page) =>
  canvas(page).getByRole("tab", { name: /^Check\b/u });

/** Check's panel of Problems. */
export const checkPanel = (page: Page) =>
  canvas(page).getByRole("region", { name: "Before you export" });

/** Chooses the Check Mode, and waits for its panel. */
export const openCheck = async (page: Page) => {
  await checkTab(page).click();
  await expect(checkPanel(page)).toBeVisible();
};

/** The frame of Check's desktop inbox, where the email is. */
export const inboxFrame = (page: Page) =>
  canvas(page).getByTitle("The email on a desktop");

/** The email in Check's desktop inbox. */
export const inboxEmail = (page: Page) =>
  inboxFrame(page).contentFrame().locator("body");

export const undoButton = (page: Page) =>
  canvas(page).getByRole("button", { exact: true, name: "Undo" });

export const redoButton = (page: Page) =>
  canvas(page).getByRole("button", { exact: true, name: "Redo" });

export const tooltip = (page: Page) => canvas(page).getByRole("tooltip");

/** What a drag leaves while it lasts: the copy that moves, and its empty space. */
export const dragMarks = (page: Page) =>
  canvas(page).locator("[data-drag-ghost], [data-drag-source]");

type Document = BlocksDocument;

export { emailWith } from "./host/email.js";

/** An email with one Text Block, whose text is a link to `href`. */
export const emailWithLink = (text: string, href: string) =>
  emailWithInline({
    marks: [{ attrs: { href }, type: "link" }],
    text,
    type: "text",
  });

export const currentValue = (page: Page) =>
  canvas(page).evaluate(
    (element) => (element as MailquiltEditor).value as Document
  );

/** Each Row's Columns, as the text of each Column's Blocks. */
export const structure = async (page: Page) => {
  const { rows } = await currentValue(page);
  return rows.map((row) =>
    row.columns.map((column) =>
      column.blocks.map(({ props }) => {
        const { content } = props as {
          content: { content: { content?: { text: string }[] }[] };
        };
        return content.content
          .flatMap((paragraph) => paragraph.content ?? [])
          .map(({ text }) => text)
          .join("");
      })
    )
  );
};

export const exportHtml = (page: Page) =>
  canvas(page).evaluate((element) => (element as MailquiltEditor).exportHtml());

export const setValue = (page: Page, email: unknown) =>
  canvas(page).evaluate((element, value) => {
    (element as MailquiltEditor).value = value as MailquiltEditor["value"];
  }, email);

/** On macOS, Home and End scroll the page and leave the cursor where it is. */
export const moveCursorToLineStart = (page: Page) =>
  page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowLeft" : "Home"
  );

export const moveCursorToLineEnd = (page: Page) =>
  page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowRight" : "End"
  );

/**
 * Lets the page catch up with a key or a pointer move: a frame for a drag to
 * act on the pointer, one more for what that changed, then a task, as Chromium
 * reports a moved text selection just after the key press. A person's next
 * action is always later than this.
 */
export const settle = (page: Page) =>
  page.evaluate(
    () =>
      // oxlint-disable-next-line promise/avoid-new -- These browser callbacks have no promise form.
      new Promise((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(resolve, 0))
        );
      })
  );

/**
 * Force-clicks an `aria-disabled` control and settles so any regressed async
 * render or event runs before the test asserts nothing changed.
 */
export const clickDisabledAndSettle = async (page: Page, locator: Locator) => {
  await expect(locator).toHaveAttribute("aria-disabled", "true");
  await locator.click({ force: true });
  await settle(page);
};

/** Types at the start of the Text Block, so a lost cursor scrambles the text. */
export const focusStartOfTextBlock = async (page: Page) => {
  await textBlock(page).click();
  await expect(textBlock(page)).toBeFocused();
  await moveCursorToLineStart(page);
  // ProseMirror learns of the moved cursor a moment later. A key it handles
  // itself, such as Enter, would act on the old position before then.
  await settle(page);
};

/** The Add panel, while it's open. */
export const addPanel = (page: Page) => canvas(page).getByTestId("add-panel");

/** The Add panel's tile for a type of Block. */
export const palette = (page: Page, name: string) =>
  addPanel(page).getByRole("button", {
    exact: true,
    name: `Add ${name} Block`,
  });

/** The Add panel's tile for a layout. */
export const layoutTile = (page: Page, layout: string) =>
  addPanel(page).getByRole("button", {
    exact: true,
    name: `Add ${layout} Row`,
  });

const escapeRegExp = (text: string) =>
  text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, "\\$&");

/**
 * Opens the Add panel via the left rail's Add/Layouts button, phone `+` dock,
 * or `/` shortcut.
 */
export const openAddPanel = async (page: Page) => {
  if (await addPanel(page).isVisible()) {
    return;
  }
  const railAdd = canvas(page).locator('[data-action="rail-add"]');
  const phoneAdd = canvas(page).locator('[data-action="add"]');
  if (await railAdd.isVisible()) {
    await railAdd.click();
  } else if (await phoneAdd.isVisible()) {
    await phoneAdd.click();
  } else {
    await page.keyboard.press("/");
  }
  await expect(addPanel(page)).toBeVisible();
};

/** Adds a Block of this type from the Add panel, with a click. */
export const addBlock = async (page: Page, name: string) => {
  await openAddPanel(page);
  await palette(page, name).click();
};

/** Adds a Row with this layout from the Add panel. */
export const addRow = async (page: Page, layout = "100") => {
  await openAddPanel(page);
  await layoutTile(page, layout).click();
};

/** The Unified Right Inspector (desktop) or Phone Bottom Dock (phone). */
export const selectionBar = (page: Page) =>
  canvas(page)
    .getByTestId("more-panel")
    .or(canvas(page).getByTestId("selection-bar"));

/** A button in the margin actions, Unified Inspector, or phone dock. */
export const barButton = (page: Page, name: string) =>
  canvas(page)
    .getByTestId("margin-actions")
    .or(canvas(page).getByTestId("more-panel"))
    .or(canvas(page).getByTestId("selection-bar"))
    .getByRole("button", { exact: true, name })
    .first();

/**
 * Selects nothing, with a click on the workspace beside the email (right side,
 * clear of left-edge floating drawers), so the Inspector/dock shows Email settings.
 */
export const selectNothing = async (page: Page) => {
  const area = await boxOf(canvas(page).getByTestId("workspace"));
  const topBar = canvas(page).locator(".top-bar");
  const topBarBottom = (await topBar.isVisible())
    ? await boxOf(topBar).then(({ height, y }) => y + height)
    : 0;
  const clickY =
    area.y + 8 >= topBarBottom + 4
      ? area.y + 8
      : Math.min(
          area.y + area.height - 8,
          (page.viewportSize()?.height ?? 720) - 8
        );
  await page.mouse.click(area.x + area.width / 2, clickY);
  await ((await morePanel(page).isVisible())
    ? expect(morePanel(page)).toHaveAccessibleName("Email settings")
    : expect(
        canvas(page)
          .getByTestId("selection-bar")
          .or(canvas(page).getByTestId("inspector-fab"))
      ).toContainText("Email"));
};

/** Ensures the Rows drawer is open (closed by default in Studio v2 until opened). */
export const openRowsDrawer = async (page: Page) => {
  const list = canvas(page).getByTestId("rows-list");
  if (await list.isVisible()) {
    return list;
  }
  await canvas(page).locator('[data-action="rail-rows"]').click();
  await expect(list).toBeVisible();
  return list;
};

/** The selected Row's margin actions toolbar or Inspector region. */
export const rowTools = (page: Page, position: number) =>
  canvas(page)
    .getByRole("region", {
      exact: true,
      name: `Row ${position} settings`,
    })
    .first();

/** The Unified Right Inspector (desktop) or Inspector Bottom Sheet (phone). */
export const morePanel = (page: Page) => canvas(page).getByTestId("more-panel");

export const moreButton = (page: Page) =>
  canvas(page).locator('[data-action="more"]').first();

/** Ensures the Unified Inspector is open (already open on desktop; opens sheet/floating on phone/narrow). */
export const openMore = async (page: Page) => {
  if (await morePanel(page).isVisible()) {
    return morePanel(page);
  }
  await moreButton(page).click();
  await expect(morePanel(page)).toBeVisible();
  return morePanel(page);
};

/** One of More's actions, such as Copy, opening More first. */
export const moreAction = async (page: Page, name: string) => {
  const more = await openMore(page);
  return more.getByRole("button", { exact: true, name });
};

/**
 * Opens the popover a Selection bar button opens, such as Padding, if it
 * isn't open. Its name can be the start of the button's, as a color's
 * button is named with its value.
 */
export const openPopover = async (page: Page, name: string | RegExp) => {
  const button = selectionBar(page).getByRole("button", { name });
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    await button.click();
  }
  return canvas(page).getByRole("dialog");
};

/** What the editor last said to screen readers. */
export const announcement = (page: Page) =>
  canvas(page).locator('[data-testid="announcements"][role="status"]');

/** The test host's count of `mq-change` events. */
export const changeCount = (page: Page) => page.getByTestId("change-count");

/**
 * Checks how many `mq-change` events the host page has heard since this was
 * called, settling once before reading the exact count.
 */
export const changesSince = async (page: Page) => {
  const changes = await hostEvents(page, "mq-change", []);
  return async (count: number) => {
    await settle(page);
    const entries = await changes();
    expect(entries.length).toBe(count);
  };
};

/** The document the test host last received in an `mq-change`. */
export const latestDocument = async (page: Page) =>
  JSON.parse(
    (await page.getByTestId("latest-document").textContent()) ?? ""
  ) as Document;

interface SavedParagraph {
  content?: { marks?: { type: string }[]; text?: string; type: string }[];
  type: string;
}

/** The paragraphs of the Block at `index` inside a Document. */
const paragraphsIn = (doc: Document | null | undefined, index = 0) => {
  // A Block added by setting `value` is missing until the next mq-change.
  const props = doc?.rows?.[0]?.columns[0]?.blocks[index]?.props as
    | { content: { content: SavedParagraph[] } }
    | undefined;
  return props?.content.content;
};

/** The inline content of the Text Block at `index` inside a Document. */
export const inlineIn = (doc: Document, index = 0) =>
  paragraphsIn(doc, index)?.[0]?.content;

/** The saved content of the Block at `index`, as the host last received it. */
export const savedParagraphs = async (page: Page, index = 0) =>
  paragraphsIn(await latestDocument(page), index);

/** The inline content of the Text Block at `index`, as the host last received it. */
export const savedInline = async (page: Page, index = 0) =>
  inlineIn(await latestDocument(page), index);

export const mergeTag = (name: string, marks?: { type: string }[]) => ({
  attrs: { name },
  ...(marks ? { marks } : {}),
  type: "mergeTag",
});

let hostListeners = 0;

/**
 * Reads the events of `type` that reach the host page's window from here on,
 * each as the fields named, as they were when it got there. With `capture`,
 * each is heard on its way in, before the editor.
 */
export const hostEvents = async (
  page: Page,
  type: string,
  fields: readonly string[],
  { capture = false } = {}
) => {
  hostListeners += 1;
  const store = `hostEvents${hostListeners}`;
  await page.evaluate(
    (listener) => {
      const heard: Record<string, unknown>[] = [];
      Reflect.set(window, listener.store, heard);
      window.addEventListener(
        listener.type,
        (event) => {
          heard.push(
            Object.fromEntries(
              listener.fields.map((name) => [name, Reflect.get(event, name)])
            )
          );
        },
        { capture: listener.capture }
      );
    },
    { capture, fields, store, type }
  );
  return () =>
    page.evaluate(
      (name) => Reflect.get(window, name) as Record<string, unknown>[],
      store
    );
};

/** Counts the Escape presses that reach the host page, from here on. */
export const countHostEscapes = async (page: Page) => {
  const presses = await hostEvents(page, "keydown", ["key"]);
  return async () => {
    const heard = await presses();
    return heard.filter(({ key }) => key === "Escape").length;
  };
};

/**
 * Whether the editor kept the browser from acting on the last press of this
 * key, from here on, as the host page sees it. Undefined until one reaches it.
 */
export const watchPrevented = async (page: Page, key: string) => {
  const presses = await hostEvents(page, "keydown", [
    "defaultPrevented",
    "key",
  ]);
  return async () => {
    const heard = await presses();
    return heard.findLast((press) => press.key === key)?.defaultPrevented;
  };
};

/**
 * The errors the page logs, from here on. One it doesn't catch fails any test
 * already.
 */
export const consoleErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  return errors;
};

/** Sets the editor's width on the test page, with no padding around it. */
export const editorOf = async (page: Page, width: number) => {
  await page.addStyleTag({
    content: `main { padding: 0 !important } mailquilt-editor { width: ${width}px !important }`,
  });
};

/** Gives the open editor an email of these Rows of Text Blocks. */
export const setEmail = async (page: Page, rows: string[][][]) => {
  await setValue(page, emailWith(rows));
  await expect(textBlock(page).first()).toBeVisible();
  // An email the editor refused would leave the test working on something else.
  expect(await structure(page)).toEqual(rows);
};

/** Opens the test page with an email of these Rows of Text Blocks. */
export const openEmail = async (page: Page, rows: string[][][]) => {
  await page.goto("/?blank");
  await setEmail(page, rows);
};

/** A Row's frame. A drag's copy of it is left out. */
export const rowFrame = (page: Page, position: number) =>
  canvas(page)
    .locator('[data-testid="row-frame"]:not([data-drag-ghost])')
    .nth(position - 1);

export const rowTag = (page: Page, position: number) =>
  rowFrame(page, position).getByTestId("row-tag");

/** A Row's tag shows on hover, so the pointer goes there first. */
export const hoverRow = (page: Page, position: number) =>
  rowFrame(page, position)
    .getByTestId("row")
    .hover({ position: { x: 4, y: 4 } });

/**
 * Selects a Row with the mouse, from its tag, so the Selection bar shows its
 * tools.
 */
export const selectRow = async (page: Page, position: number) => {
  // The Rows list takes its shape a frame after the editor's width changes,
  // which can move the Row from under the pointer.
  await settle(page);
  // More, where it floats over the Canvas, can cover the Row's tag.
  const close = canvas(page)
    .getByTestId("more-panel")
    .getByRole("button", { exact: true, name: "Close" });
  if (await close.isVisible()) {
    await close.click();
  }
  // In an editor wider than the window, the tag at the Row's end can be out
  // of sight, and scrolling to it on the click would leave the Row's hover.
  await rowTag(page, position).scrollIntoViewIfNeeded();
  await hoverRow(page, position);
  await rowTag(page, position).click();
  await expect(rowTools(page, position)).toBeVisible();
};

/** A layout in the Selection bar, with a Row selected. */
export const layoutOption = (page: Page, layout: string) =>
  selectionBar(page)
    .getByRole("group", { name: "Columns" })
    .getByRole("button", { exact: true, name: `${layout} layout` });

/** Chooses a Row's layout in the Selection bar, with the mouse. */
export const chooseLayout = async (
  page: Page,
  position: number,
  layout: string
) => {
  await selectRow(page, position);
  await layoutOption(page, layout).click();
};

/** The Delete Row button in a Row's tools. */
export const deleteRowButton = (page: Page, position: number) =>
  rowTools(page, position).getByRole("button", { name: "Delete Row" });

/** Deletes a Row from the Selection bar, with the mouse. */
export const deleteRow = async (page: Page, position: number) => {
  await selectRow(page, position);
  await deleteRowButton(page, position).click();
};

/** The format bar, which shows while a Block's text is being edited. */
export const formatBar = (page: Page) =>
  canvas(page).getByRole("toolbar", { name: "Text formatting" });

export const formatButton = (page: Page, name: string) =>
  formatBar(page).getByRole("button", { exact: true, name });

const CLIPBOARD_DISPATCHER = "__mqDispatchClipboard";

interface ClipboardOptions {
  files?: readonly DroppedFile[];
  formats?: Record<string, string>;
}

/**
 * Installs the shared browser-side clipboard event dispatcher if missing.
 * Tests copy and paste through events, as tests running at the same time
 * could share the system's clipboard.
 */
const ensureClipboardDispatcher = async (page: Page) => {
  await page.evaluate((key) => {
    if (Reflect.has(window, key)) {
      return;
    }
    Reflect.set(
      window,
      key,
      (
        target: EventTarget,
        {
          files = [],
          formats = {},
          type,
        }: ClipboardOptions & { type: "copy" | "cut" | "paste" }
      ) => {
        const clipboardData = new DataTransfer();
        for (const [format, value] of Object.entries(formats)) {
          clipboardData.setData(format, value);
        }
        for (const file of files) {
          clipboardData.items.add(
            new File(["x"], file.name, { type: file.type })
          );
        }
        // Not a ClipboardEvent, whose constructor ignores this data in Firefox.
        const event = new Event(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        Object.defineProperty(event, "clipboardData", { value: clipboardData });
        target.dispatchEvent(event);
        return {
          "text/html": clipboardData.getData("text/html"),
          "text/plain": clipboardData.getData("text/plain"),
        };
      }
    );
  }, CLIPBOARD_DISPATCHER);
};

/** Dispatches a synthetic clipboard event at `target` and returns the copied formats. */
export const fireClipboard = async (
  target: Locator,
  type: "copy" | "cut" | "paste",
  { files = [], formats = {} }: ClipboardOptions = {}
) => {
  await ensureClipboardDispatcher(target.page());
  const { "text/html": html, "text/plain": text } = await target.evaluate(
    (element, args) => {
      const dispatch = Reflect.get(window, args.key) as (
        node: EventTarget,
        options: ClipboardOptions & { type: "copy" | "cut" | "paste" }
      ) => {
        "text/html": string;
        "text/plain": string;
      };
      return dispatch(element, {
        files: args.files,
        formats: args.formats,
        type: args.type,
      });
    },
    { files, formats, key: CLIPBOARD_DISPATCHER, type }
  );
  return { "text/html": html, "text/plain": text };
};

/** What a copy of the selection in some text would give. */
export const copySelection = async (target: Locator) => {
  const { "text/html": html, "text/plain": text } = await fireClipboard(
    target,
    "copy"
  );
  return { html, text };
};

/** Pastes into some text, as a paste of `type` from another app would. */
const paste = async (target: Locator, type: string, data: string) => {
  await fireClipboard(target, "paste", { formats: { [type]: data } });
};

/** Pastes HTML into some text, as a paste from another app would. */
export const pasteHtml = (target: Locator, html: string) =>
  paste(target, "text/html", html);

/** Pastes plain text into some text, as a paste from a text editor would. */
export const pasteText = (target: Locator, text: string) =>
  paste(target, "text/plain", text);

export const deleteBlock = (page: Page) => barButton(page, "Delete Block");

export const blockGroup = (page: Page, name: string) =>
  canvas(page).getByRole("group", { name: `${name} Block` });

/**
 * A Text Block itself, as opposed to the text inside it, found by its exact
 * text. A drag's copy of it is hidden from screen readers, so it's left out.
 */
export const blockWith = (page: Page, text: string) =>
  blockGroup(page, "Text").filter({
    has: textBlock(page).getByText(text, { exact: true }),
  });

/** The drag handle of the Text Block with this exact text. */
export const handleOf = (page: Page, text: string) =>
  blockWith(page, text).getByTestId("drag-handle");

/** Where a drag would drop what it carries. */
export const dropIndicator = (page: Page) =>
  canvas(page).getByTestId("drop-indicator");

/** The text of the Text Block with this exact text. */
export const textOf = (page: Page, text: string) =>
  blockWith(page, text).getByRole("textbox", { name: "Text Block" });

/** The picture in an Image Block. */
export const imageOf = (page: Page) => blockGroup(page, "Image").locator("img");

/** The selected Block, if there is one. */
export const selectedBlock = (page: Page) =>
  canvas(page).locator('[role="group"][aria-current="true"]');

/** The text of the selected Block. */
export const selectedText = (page: Page) =>
  selectedBlock(page).getByRole("textbox");

/**
 * A setting's field, where it shows: in the Selection bar, or in a popover
 * from it or More once that's open.
 */
export const field = (page: Page, name: string) =>
  canvas(page)
    .getByLabel(name, { exact: true })
    .and(canvas(page).locator("input, select"));

/**
 * The Selection bar's button that opens a field in a popover, by the field's
 * label: a color's is named with its value, after its label.
 */
const POPOVER_OPENERS: readonly [RegExp, RegExp][] = [
  // A Button's colors, which its bar calls Fill and Text.
  [/^Background color$/u, /^Fill:/u],
  [/^Text color$/u, /^Text:/u],
  [/^(?:Top|Right|Bottom|Left) padding \(px\)$/u, /^Padding$/u],
  [/^Stack Columns on phones$/u, /^Stack on phones$/u],
  [/^(?!Image URL$).+ URL$|^Choose a network$/u, /^Links/u],
  [/^Width \(px\)$/u, /^Width/u],
];

export const sameOnEverySide = (page: Page) =>
  canvas(page).getByRole("switch", { name: "Same on every side" });

/**
 * A setting's field, opening what shows it if it isn't showing: its popover
 * from the Selection bar, or else More. A side of a Row's padding shows once
 * "Same on every side" is off.
 */
export const setting = async (page: Page, name: string) => {
  await openMore(page);
  const control = field(page, name);
  if (await control.isVisible()) {
    const linkSides = sameOnEverySide(page);
    if (
      name.endsWith(" padding (px)") &&
      (await linkSides.isVisible()) &&
      (await linkSides.getAttribute("aria-checked")) === "true"
    ) {
      await linkSides.click();
    }
    return control;
  }
  if (name.startsWith("Border ")) {
    const addBorder = canvas(page).locator('[data-action="add-border"]');
    if (await addBorder.isVisible()) {
      await addBorder.click();
    }
  }
  if (await control.isVisible()) {
    return control;
  }
  const opener =
    POPOVER_OPENERS.find(([label]) => label.test(name))?.[1] ??
    new RegExp(`^${escapeRegExp(name)}(?::|$)`, "u");
  const button = selectionBar(page).getByRole("button", { name: opener });
  if ((await button.count()) === 1) {
    await openPopover(page, opener);
  }
  await expect(control).toBeVisible();
  return control;
};

/**
 * Chooses one of a setting's few values in the Selection bar, such as an
 * alignment, each a button in a group named for the setting.
 */
export const choose = (page: Page, name: string, option: string) =>
  selectionBar(page)
    .getByRole("group", { exact: true, name })
    .getByRole("button", { exact: true, name: option })
    .click();

/** Which of a setting's few values in the Selection bar is chosen. */
export const chosen = (page: Page, name: string) =>
  selectionBar(page)
    .getByRole("group", { exact: true, name })
    .locator('[aria-pressed="true"]');

export const change = async (control: Locator, text: string) => {
  await control.fill(text);
  await control.press("Enter");
};

export const undo = (page: Page) => undoButton(page).click();
export const redo = (page: Page) => redoButton(page).click();

export const undoByKey = (page: Page) => page.keyboard.press("ControlOrMeta+z");
export const redoByKey = (page: Page) =>
  page.keyboard.press("ControlOrMeta+Shift+z");

/** A copy of the first Block, after it in its Column. */
export const addSecondTextBlock = (page: Page) =>
  canvas(page).evaluate((element) => {
    const mailquilt = element as MailquiltEditor;
    const email = mailquilt.value;
    const column =
      email && email.kind !== "html" ? email.rows[0]?.columns[0] : undefined;
    const block = column?.blocks[0];
    if (block) {
      column?.blocks.push({ ...structuredClone(block), id: "block-2" });
    }
    mailquilt.value = email;
  });

export const blocks = async (page: Page, rowIndex = 0, columnIndex = 0) => {
  const { rows } = await currentValue(page);
  return rows[rowIndex]?.columns[columnIndex]?.blocks ?? [];
};

/** The props of a Block in that Column, counted from its end when `index` is negative. */
export const blockProps = async (page: Page, index = 0) => {
  const found = await blocks(page);
  return found.at(index)?.props;
};

export const blockTypes = async (page: Page, rowIndex = 0, columnIndex = 0) => {
  const found = await blocks(page, rowIndex, columnIndex);
  return found.map(({ type }) => type);
};

/** Sets an email whose only Row's Columns hold these Blocks, by type. */
export const setBlocks = async (page: Page, ...columns: BlockType[][]) => {
  const email = emailWith([[[]]]);
  const [row] = email.rows;
  if (row) {
    const props: { [Type in BlockType]: BlockProps[Type] } = {
      button: { label: "Buy" },
      custom: {
        customType: "countdown",
        data: {
          label: "Offer ends in",
          targetDate: "2027-12-31T23:59:59Z",
        },
      },
      divider: {},
      heading: {
        content: {
          content: [
            { content: [{ text: "Sale", type: "text" }], type: "paragraph" },
          ],
          type: "doc",
        },
        level: 2,
      },
      html: { html: "<p>Custom HTML</p>" },
      image: { src: "https://cdn.example/photo.png" },
      menu: { links: [{ label: "Shop", url: "https://shop.example" }] },
      social: { links: [] },
      spacer: {},
      table: {
        headerRow: true,
        rows: [
          [{ text: "Item" }, { align: "right", text: "Price" }],
          [{ text: "Plan" }, { align: "right", text: "$29" }],
        ],
      },
      text: {
        content: {
          content: [
            { content: [{ text: "Words", type: "text" }], type: "paragraph" },
          ],
          type: "doc",
        },
      },
      video: {
        alt: "A cup",
        thumbnail: "https://cdn.example/photo.png",
        url: "https://video.example/watch",
      },
    };
    row.columns = columns.map((types, columnIndex) => ({
      blocks: types.map(
        (type, blockIndex) =>
          // Safe, as each type's props are found by that type.
          ({
            id: `${type}-${columnIndex}-${blockIndex}`,
            props: props[type],
            type,
          }) as Block
      ),
      id: `column-${columnIndex}`,
      props: {},
      width: 100 / columns.length,
    }));
  }
  await setValue(page, email);
  // An email the editor refused would leave the test working on something else.
  expect(await currentValue(page)).toStrictEqual(email);
  if (columns.some((types) => types.length > 0)) {
    await expect(
      canvas(page)
        .getByRole("group", { name: / Block, Row /u })
        .first()
    ).toBeVisible();
  }
  // An image that's still loading would go on to move what's below it.
  for (const image of await canvas(page).locator("img").all()) {
    await expect(image).toHaveJSProperty("complete", true);
  }
};

/** An email whose only Row's Columns hold these Blocks, by type. */
export const openBlocks = async (page: Page, ...columns: BlockType[][]) => {
  await page.goto("/?blank");
  await setBlocks(page, ...columns);
};

/**
 * A page for an opened export to fill: wider than the email, so it shows whole
 * and centered, and the same size each time, so a test knows where.
 */
export const EXPORT_VIEWPORT = { height: 800, width: 800 };

/** The exported HTML, and a new page showing it, at this size if one is given. */
export const openExport = async (
  page: Page,
  viewport?: { height: number; width: number }
) => {
  const html = await exportHtml(page);
  const opened = await page.context().newPage();
  if (viewport) {
    await opened.setViewportSize(viewport);
  }
  await opened.setContent(html);
  return { html, opened };
};

/**
 * Keys typed within a second of each other are one undo step, and a slow run
 * could take longer than that. This stops the page's clock, so it can't. Timers
 * and frames wait too from then on, so it comes after anything that settles.
 */
export const stopClock = async (page: Page) => {
  await page.clock.install();
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
};

export interface Point {
  x: number;
  y: number;
}

/** A file to drop, by its name and type. */
interface DroppedFile {
  name: string;
  type: string;
}

const PHOTO_FILE = { name: "photo.png", type: "image/png" };

interface FileDrag {
  drop: boolean;
  files: readonly DroppedFile[];
  point?: Point;
}

/**
 * What the browser does with files dragged over the element, at `point` or its
 * center, and, with `drop`, dropped there. As the browser does, the drop comes
 * only if the last `dragover` was prevented and didn't refuse it. The browser
 * "opens" a file the page doesn't take, in place of the page. It runs in the
 * page, so it has nothing from outside.
 */
const fireFileDrag = (element: Element, { drop, files, point }: FileDrag) => {
  const box = element.getBoundingClientRect();
  const { x: clientX, y: clientY } = point ?? {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
  };
  const dataTransfer = new DataTransfer();
  for (const { name, type } of files) {
    dataTransfer.items.add(new File(["x"], name, { type }));
  }
  const fire = (type: string) =>
    element.dispatchEvent(
      new DragEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        composed: true,
        dataTransfer,
      })
    );
  // What the browser offers for a file from outside. Chromium ignores what the
  // page sets on a DataTransfer that isn't the browser's own, so it's kept here.
  let effect = "copy";
  Object.defineProperty(dataTransfer, "dropEffect", {
    get: () => effect,
    set: (value: string) => {
      effect = value;
    },
  });
  fire("dragenter");
  if (fire("dragover")) {
    return "opens";
  }
  if (effect === "none") {
    return "refused";
  }
  if (!drop) {
    return "allowed";
  }
  return fire("drop") ? "opens" : "taken";
};

/** Drags a file over the element's center and drops it there. */
export const dropFileOn = (target: Locator) =>
  target.evaluate(fireFileDrag, { drop: true, files: [PHOTO_FILE] });

/**
 * Drags files over a point in the window, onto whatever's there, even inside
 * the editor's shadow root, and drops them there unless `drop` is false.
 */
export const dropFilesAt = async (
  page: Page,
  point: Point,
  files: readonly DroppedFile[] = [PHOTO_FILE],
  { drop = true } = {}
) => {
  const target = await page.evaluateHandle(({ x, y }) => {
    let element = document.elementFromPoint(x, y);
    while (element?.shadowRoot) {
      const inner = element.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === element) {
        break;
      }
      element = inner;
    }
    if (!element) {
      throw new Error("Nothing is at that point");
    }
    return element;
  }, point);
  return target.evaluate(fireFileDrag, { drop, files, point });
};

export const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("The element has no box");
  }
  return box;
};

export const centerOf = async (locator: Locator): Promise<Point> => {
  const { height, width, x, y } = await boxOf(locator);
  return { x: x + width / 2, y: y + height / 2 };
};

/** The upper part of an element, so a drop there lands before it. */
export const topOf = async (locator: Locator): Promise<Point> => {
  const { height, width, x, y } = await boxOf(locator);
  return { x: x + width / 2, y: y + height / 4 };
};

/** The lower part of an element, so a drop there lands after it. */
export const bottomOf = async (locator: Locator): Promise<Point> => {
  const { height, width, x, y } = await boxOf(locator);
  return { x: x + width / 2, y: y + (height * 3) / 4 };
};

/** Presses on an element, and moves just far enough to start a drag. */
export const pickUp = async (page: Page, from: Locator) => {
  const start = await centerOf(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 2 });
  await settle(page);
};

export const moveTo = async (
  page: Page,
  { x, y }: Point,
  { steps = 2 }: { steps?: number } = {}
) => {
  await page.mouse.move(x, y, { steps });
  await settle(page);
};

export const letGo = async (
  page: Page,
  { settle: shouldSettle = true }: { settle?: boolean } = {}
) => {
  await page.mouse.up();
  if (shouldSettle) {
    await settle(page);
  }
};

export const drag = async (page: Page, from: Locator, to: Point) => {
  await pickUp(page, from);
  await moveTo(page, to);
  await letGo(page);
};

/** A 1×1 PNG, which any box scales it to: its height shows its width was kept. */
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==",
  "base64"
);

/** Stops the lazy HTML compiler chunk loading until the returned function is called. */
export const holdRenderer = async (page: Page) => {
  const held: Route[] = [];
  let released = false;
  await page.route("**/*compile-html*", async (route) => {
    // The request can arrive after the page shows its loading message.
    if (released) {
      await route.continue();
    } else {
      held.push(route);
    }
  });
  return async () => {
    released = true;
    await Promise.all(held.map((route) => route.continue()));
  };
};

/**
 * Serves every image from https://cdn.example, to the whole context, so that an
 * export opened in a new page has its images too.
 */
export const serveImages = (context: BrowserContext) =>
  context.route("https://cdn.example/**", (route) =>
    route.fulfill({ body: PIXEL, contentType: "image/png" })
  );

/**
 * Legacy mode, because the default mode opens a new page to finish, which
 * hangs in Chromium and WebKit while Check's sandboxed iframes are showing.
 * The iframe itself, the email, can be left out too, and so can rules.
 */
export const violations = async (
  page: Page,
  element = "mailquilt-editor",
  {
    contrastOnly = false,
    excludeIframe = false,
    skipRules = [],
  }: {
    contrastOnly?: boolean;
    excludeIframe?: boolean;
    skipRules?: string[];
  } = {}
): Promise<{ id: string; targets: unknown[] }[]> => {
  // axe-core checks ARIA tree structure and computed token contrast, which are
  // engine-independent; Chromium runs every scan so Firefox and WebKit skip the
  // multi-second axe pass without losing WCAG 2.2 AA coverage.
  if (page.context().browser()?.browserType().name() !== "chromium") {
    return [];
  }
  // What's opening, such as a popover that grows into place, is read once
  // it's there, rather than at a size it has only on the way. Infinite
  // spinners, paused effects and already-ended animations are skipped.
  await page.evaluate((selector) => {
    const scopeQueue: ParentNode[] = [document];
    const scopes: Element[] = [];
    while (scopeQueue.length > 0) {
      const root = scopeQueue.pop();
      if (!root) {
        continue;
      }
      scopes.push(...root.querySelectorAll(selector));
      for (const child of root.querySelectorAll("*")) {
        if (child.shadowRoot) {
          scopeQueue.push(child.shadowRoot);
        }
      }
    }
    const animations: Animation[] = [];
    for (const scope of scopes) {
      animations.push(...scope.getAnimations({ subtree: true }));
      const shadowContainers: ParentNode[] = [scope];
      if (scope.shadowRoot) {
        animations.push(...scope.shadowRoot.getAnimations());
        shadowContainers.push(scope.shadowRoot);
      }
      while (shadowContainers.length > 0) {
        const container = shadowContainers.pop();
        if (!container) {
          continue;
        }
        for (const child of container.querySelectorAll("*")) {
          if (child.shadowRoot) {
            animations.push(...child.shadowRoot.getAnimations());
            shadowContainers.push(child.shadowRoot);
          }
        }
      }
    }
    const finiteRunning = animations.filter((animation) => {
      if (animation.playState !== "running") {
        return false;
      }
      const timing = animation.effect?.getComputedTiming();
      return (
        timing !== undefined &&
        timing.iterations !== Infinity &&
        Number.isFinite(timing.endTime)
      );
    });
    return Promise.allSettled(finiteRunning.map(({ finished }) => finished));
  }, element);
  const builder = new AxeBuilder({ page }).include(element);
  if (skipRules.length > 0) {
    builder.disableRules(skipRules);
  }
  if (excludeIframe) {
    builder.exclude("iframe");
  }
  const configured = builder.setLegacyMode();
  const { violations: found } = await (
    contrastOnly
      ? configured.withRules(["color-contrast"])
      : configured.withTags([
          "wcag2a",
          "wcag2aa",
          "wcag21a",
          "wcag21aa",
          "wcag22aa",
        ])
  ).analyze();
  return found.map(({ id, nodes }) => ({
    id,
    targets: nodes.map(({ target }) => target),
  }));
};

interface Rgba {
  a: number;
  b: number;
  g: number;
  r: number;
}

const parseAlpha = (raw: string | undefined) => {
  if (raw === undefined) {
    return 1;
  }
  const value = raw.endsWith("%")
    ? Number(raw.slice(0, -1)) / 100
    : Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`Invalid color alpha: "${raw}"`);
  }
  return value;
};

const parseChannel = (raw: string | undefined, scale: number) => {
  const value = Number(raw);
  if (raw === undefined || !Number.isFinite(value)) {
    throw new Error(`Invalid color channel: "${raw}"`);
  }
  return value / scale;
};

const parseColor = (input: string): Rgba => {
  const trimmed = input.trim();
  const srgb =
    /^color\(\s*srgb\s+(?<r>[\d.+-]+)\s+(?<g>[\d.+-]+)\s+(?<b>[\d.+-]+)(?:\s*\/\s*(?<a>[\d.+-]+%?))?\s*\)$/u.exec(
      trimmed
    );
  if (srgb?.groups) {
    const { a, b, g, r } = srgb.groups;
    return {
      a: parseAlpha(a),
      b: parseChannel(b, 1),
      g: parseChannel(g, 1),
      r: parseChannel(r, 1),
    };
  }
  const rgb =
    /^rgba?\(\s*(?<r>[\d.+-]+)(?:,\s*|\s+)(?<g>[\d.+-]+)(?:,\s*|\s+)(?<b>[\d.+-]+)(?:(?:\s*,\s*|\s*\/\s*)(?<a>[\d.+-]+%?))?\s*\)$/u.exec(
      trimmed
    );
  if (rgb?.groups) {
    const { a, b, g, r } = rgb.groups;
    return {
      a: parseAlpha(a),
      b: parseChannel(b, 255),
      g: parseChannel(g, 255),
      r: parseChannel(r, 255),
    };
  }
  throw new Error(`Expected computed rgb() or color(srgb ...), got "${input}"`);
};

const blendOver = (top: Rgba, bottom: Rgba): Rgba => ({
  a: 1,
  b: top.b * top.a + bottom.b * (1 - top.a),
  g: top.g * top.a + bottom.g * (1 - top.a),
  r: top.r * top.a + bottom.r * (1 - top.a),
});

/**
 * The WCAG contrast ratio between `foreground` and `background` that
 * `getComputedStyle` gives as `rgb()`/`rgba()` or `color(srgb ...)`. When
 * `background` has alpha < 1, an opaque `backing` color is required.
 */
export const contrast = (
  foreground: string,
  background: string,
  backing?: string
) => {
  const fg = parseColor(foreground);
  let bg = parseColor(background);
  if (bg.a < 1) {
    if (!backing) {
      throw new Error(
        `Translucent background "${background}" requires an opaque backing color`
      );
    }
    const backingColor = parseColor(backing);
    if (backingColor.a < 1) {
      throw new Error(`Backing color "${backing}" must be opaque`);
    }
    bg = blendOver(bg, backingColor);
  }
  const resolvedFg = fg.a < 1 ? blendOver(fg, bg) : fg;
  return contrastRatio(
    relativeLuminance(resolvedFg.r, resolvedFg.g, resolvedFg.b),
    relativeLuminance(bg.r, bg.g, bg.b)
  );
};

/** The unified Right Inspector (showing Email style when Email is selected). */
export const stylePanel = (page: Page) =>
  canvas(page).getByTestId("more-panel");

/** Opens Edit's Email Inspector (selecting Email if needed) and waits for it. */
export const openStyle = async (page: Page) => {
  const editTab = canvas(page).getByRole("tab", { exact: true, name: "Edit" });
  if (
    (await editTab.count()) > 0 &&
    (await editTab.getAttribute("aria-selected")) !== "true"
  ) {
    await editTab.click();
  }
  const panel = stylePanel(page);
  if (!(await panel.isVisible())) {
    const moreBtn = canvas(page).locator('[data-action="more"]').first();
    if ((await moreBtn.count()) > 0 && (await moreBtn.isVisible())) {
      await moreBtn.click();
    } else {
      const toggle = canvas(page).locator('[data-action="inspector-toggle"]');
      if ((await toggle.count()) > 0 && (await toggle.isVisible())) {
        await toggle.click();
      }
    }
  }
  await expect(panel).toBeVisible();
  const emailCrumb = panel.locator('[data-action="crumb-email"]');
  if ((await emailCrumb.count()) > 0 && (await emailCrumb.isVisible())) {
    await emailCrumb.click();
  }
  await expect(panel.getByRole("heading", { name: "Email" })).toBeVisible();
  return panel;
};

/** A setting in the Email style sections, by its name, which its value follows. */
export const styleSetting = (page: Page, name: string) =>
  stylePanel(page).getByRole("button", {
    // "Body" isn't "Body text".
    name: new RegExp(`^${escapeRegExp(name)} (?!text )`, "u"),
  });

/** Sets an Email style color via the shared Color Picker's Hex field, and closes it. */
export const pickStyleColor = async (
  page: Page,
  name: string,
  color: string
) => {
  await styleSetting(page, name).click();
  await change(canvas(page).getByLabel("Hex"), color);
  await page.keyboard.press("Escape");
};

/** Picks a font in Email style from its setting's list. */
export const pickStyleFont = async (
  page: Page,
  name: string,
  font: string | RegExp
) => {
  await styleSetting(page, name).click();
  await canvas(page)
    .getByRole(
      "option",
      typeof font === "string" ? { exact: true, name: font } : { name: font }
    )
    .click();
};

/**
 * Two-column Row exercising Column, Box, alignment, and Spacer styles so
 * Rows list, Saved Rows, and Starter email pictures can be checked against
 * the Canvas.
 */
export const styledParityRow = (prefix = "parity"): Row => ({
  columns: [
    {
      blocks: [
        {
          id: `${prefix}-text`,
          props: {
            borderColor: "#1d4ed8",
            borderRadius: 10,
            borderStyle: "solid",
            borderWidth: 2,
            boxBackgroundColor: "#dbeafe",
            content: {
              content: [
                {
                  content: [{ text: "Tall", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
            paddingBottom: 12,
            paddingLeft: 20,
            paddingRight: 8,
            paddingTop: 4,
          },
          type: "text",
        },
        { id: `${prefix}-spacer`, props: { height: 24 }, type: "spacer" },
      ],
      id: `${prefix}-c1`,
      props: {
        backgroundColor: "#fde68a",
        borderColor: "#b45309",
        borderStyle: "dashed",
        borderWidth: 3,
        paddingBottom: 14,
        paddingLeft: 18,
        paddingRight: 10,
        paddingTop: 6,
      },
      width: 50,
    },
    {
      blocks: [
        {
          id: `${prefix}-short`,
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Short", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "text",
        },
      ],
      id: `${prefix}-c2`,
      props: {
        backgroundColor: "#dcfce7",
        borderColor: "#15803d",
        borderStyle: "dotted",
        borderWidth: 2,
        paddingBottom: 12,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 12,
        verticalAlign: "bottom",
      },
      width: 50,
    },
  ],
  id: `${prefix}-r1`,
  props: {},
});

/** Single-row email containing `styledParityRow`. */
export const styledParityEmail = (prefix = "parity"): BlocksDocument => ({
  ...emailWith([[["Tall"], ["Short"]]]),
  rows: [styledParityRow(prefix)],
});

interface ParityBoxStyles {
  backgroundColor: string;
  borderTopColor: string;
  borderTopLeftRadius: string;
  borderTopStyle: string;
  borderTopWidth: string;
  justifyContent: string;
  paddingBottom: string;
  paddingLeft: string;
  paddingRight: string;
  paddingTop: string;
}

interface CanvasRowParityStyles {
  col1Box: ParityBoxStyles;
  col2: ParityBoxStyles;
  spacerPad: ParityBoxStyles;
  textBlock: ParityBoxStyles;
  textProse: ParityBoxStyles;
}

interface PictureRowParityStyles extends CanvasRowParityStyles {
  col2BottomGap: number;
  col2ShiftedDown: boolean;
}

/**
 * Reads computed styles for the styled parity Row rendered on the Canvas.
 * Throws if any required element is missing so parity checks cannot compare
 * `null` to `null`.
 */
export const readCanvasRowStyles = (
  page: Page,
  rowIndex = 0
): Promise<CanvasRowParityStyles> =>
  canvas(page).evaluate((element, index) => {
    const root = element.shadowRoot;
    if (!root) {
      throw new Error("Missing mailquilt-editor shadowRoot");
    }
    const row = root.querySelectorAll('[data-testid="row"]')[index];
    if (!row) {
      throw new Error(`Missing canvas row at index ${index}`);
    }
    const cols = row.querySelectorAll('[data-testid="column"]');
    const boxes = row.querySelectorAll('[data-testid="column-box"]');
    const rowBlocks = row.querySelectorAll('[data-place="block"]');
    const targets = {
      col1Box: boxes[0],
      col2: cols[1],
      spacerPad: rowBlocks[1]?.querySelector('[data-testid="spacer-pad"]'),
      textBlock: rowBlocks[0],
      textProse: rowBlocks[0]?.querySelector('[role="textbox"]'),
    };
    const out = {} as CanvasRowParityStyles;
    for (const [label, el] of Object.entries(targets) as [
      keyof CanvasRowParityStyles,
      Element | null | undefined,
    ][]) {
      if (!el) {
        throw new Error(`Missing canvas element: ${label}`);
      }
      const s = getComputedStyle(el);
      out[label] = {
        backgroundColor: s.backgroundColor,
        borderTopColor: s.borderTopColor,
        borderTopLeftRadius: s.borderTopLeftRadius,
        borderTopStyle: s.borderTopStyle,
        borderTopWidth: s.borderTopWidth,
        justifyContent: s.justifyContent,
        paddingBottom: s.paddingBottom,
        paddingLeft: s.paddingLeft,
        paddingRight: s.paddingRight,
        paddingTop: s.paddingTop,
      };
    }
    return out;
  }, rowIndex);

/**
 * Reads computed styles for a styled parity Row picture (Rows list, Saved Row
 * card, or Starter email card). Throws if any required element is missing.
 */
export const readPictureRowStyles = (
  container: Locator
): Promise<PictureRowParityStyles> =>
  container.evaluate((root) => {
    const cols = root.querySelectorAll('[data-testid="picture-column"]');
    const boxes = root.querySelectorAll('[data-testid="picture-column-box"]');
    const picBlocks = root.querySelectorAll('[data-testid="picture-block"]');
    const col2Rect = cols[1]?.getBoundingClientRect();
    const box2Rect = boxes[1]?.getBoundingClientRect();
    if (!(col2Rect && box2Rect)) {
      throw new Error("Missing picture column 2 bounding boxes");
    }
    const targets = {
      col1Box: boxes[0],
      col2: cols[1],
      spacerPad: picBlocks[1]?.querySelector('[data-testid="spacer-pad"]'),
      textBlock: picBlocks[0],
      textProse: picBlocks[0]?.querySelector('[data-testid="picture-text"]'),
    };
    const styles = {} as CanvasRowParityStyles;
    for (const [label, el] of Object.entries(targets) as [
      keyof CanvasRowParityStyles,
      Element | null | undefined,
    ][]) {
      if (!el) {
        throw new Error(`Missing picture element: ${label}`);
      }
      const s = getComputedStyle(el);
      styles[label] = {
        backgroundColor: s.backgroundColor,
        borderTopColor: s.borderTopColor,
        borderTopLeftRadius: s.borderTopLeftRadius,
        borderTopStyle: s.borderTopStyle,
        borderTopWidth: s.borderTopWidth,
        justifyContent: s.justifyContent,
        paddingBottom: s.paddingBottom,
        paddingLeft: s.paddingLeft,
        paddingRight: s.paddingRight,
        paddingTop: s.paddingTop,
      };
    }
    return {
      ...styles,
      col2BottomGap: Math.abs(col2Rect.bottom - box2Rect.bottom),
      col2ShiftedDown: box2Rect.top > col2Rect.top,
    };
  });

/** Asserts that a rendered Row picture matches the Canvas's computed styles. */
export const expectPictureMatchesCanvas = (
  picture: PictureRowParityStyles,
  onCanvas: CanvasRowParityStyles
) => {
  expect(picture.col1Box.backgroundColor).toBe("rgb(253, 230, 138)");
  expect(picture.col1Box).toStrictEqual(onCanvas.col1Box);
  expect(picture.col2.justifyContent).not.toBe("normal");
  expect(picture.col2.justifyContent).toBe(onCanvas.col2.justifyContent);
  expect(picture.col2ShiftedDown).toBe(true);
  expect(picture.col2BottomGap).toBeLessThan(1);
  expect(picture.textBlock.borderTopLeftRadius).toBe("10px");
  expect(picture.textBlock).toStrictEqual(onCanvas.textBlock);
  expect(picture.textProse.paddingTop).toBe("4px");
  expect(picture.textProse).toStrictEqual(onCanvas.textProse);
  expect(picture.spacerPad.paddingTop).toBe("0px");
  expect(picture.spacerPad).toStrictEqual(onCanvas.spacerPad);
};
