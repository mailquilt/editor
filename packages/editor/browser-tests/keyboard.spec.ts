import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addBlock,
  addPanel,
  announcement,
  barButton,
  blockWith,
  boxOf,
  canvas,
  changeCount,
  changesSince,
  checkPanel,
  deleteBlock,
  emailWith,
  inboxFrame,
  layoutOption,
  linkUrlField,
  moreAction,
  morePanel,
  moveCursorToLineEnd,
  moveCursorToLineStart,
  openAddPanel,
  openCheck,
  openEmail,
  palette,
  PHONE_VIEWPORT,
  pretendPlatform,
  redoByKey,
  selectedText,
  selectionBar,
  selectRow,
  settle,
  setValue,
  sheet,
  stopClock,
  structure,
  test,
  textOf,
  tooltip,
  topMenuButton,
  undo,
  undoButton,
  undoByKey,
  violations,
  watchPrevented,
} from "./helpers.js";

/**
 * The controls that can't show focus, of those that can take it now. A group
 * with any tabindex is one, as the floating toolbar takes focus from the editor.
 */
const controlsWithoutRing = (page: Page) =>
  canvas(page).evaluate((host) => {
    const root = host.shadowRoot as ShadowRoot;
    // Focus on a Mode chooses it, so only the chosen one, as the others share
    // its look.
    const controls = root.querySelectorAll<HTMLElement>(
      'button:not(:disabled, [role="tab"][aria-controls^="mode-panel"][aria-selected="false"]), input, select, [role="group"][tabindex], [role="textbox"]'
    );
    let examined = 0;
    const withoutRing = [...controls]
      .filter((control) => {
        control.focus();
        if (root.activeElement === control) {
          examined += 1;
        }
        // A field draws its ring on its label/input wrapper, and a rich text
        // editor draws its ring on its enclosing Block so bordered Blocks never
        // show a double outline.
        const wrapper =
          control.closest("label") ??
          (control.getAttribute("role") === "textbox"
            ? control.closest('[role="group"]')
            : null) ??
          (control.tagName === "INPUT" ? control.parentElement : null);
        const ringed =
          wrapper && getComputedStyle(wrapper).outlineStyle === "solid"
            ? wrapper
            : control;
        const { outlineStyle, outlineWidth } = getComputedStyle(ringed);
        return (
          root.activeElement === control &&
          (outlineStyle !== "solid" ||
            Number(outlineWidth.replace("px", "")) < 2)
        );
      })
      .map(
        (control) => control.getAttribute("aria-label") ?? control.textContent
      );
    // A selector or panel that matched nothing focusable would pass for nothing.
    if (examined === 0) {
      throw new Error("No control took focus, so none was checked");
    }
    return withoutRing;
  });

/**
 * How far below the sticky top bar a Block starts, and so negative if it's cut
 * off there, under the bar that sticks over the email.
 */
const gapBelowTop = async (page: Page, text: string) => {
  const block = await boxOf(blockWith(page, text));
  const bar = await boxOf(canvas(page).locator('[part="top-bar"]'));
  return block.y - Math.max(bar.y + bar.height, 0);
};

/** Where the Block "L" is in the only Column of the only Row. */
const positionOfL = async (page: Page) => {
  const [row] = await structure(page);
  return row?.[0]?.indexOf("L");
};

/** Counts every change a screen reader could be told about in the live region. */
const countAnnouncements = (page: Page) =>
  canvas(page).evaluate((host) => {
    // The editor's own live region, a child of its shadow root.
    const status = [...(host.shadowRoot?.children ?? [])].find(
      (element) => element.getAttribute("role") === "status"
    ) as Element;
    const counter = window as unknown as { announcements: number };
    counter.announcements = 0;
    new MutationObserver(() => {
      counter.announcements += 1;
    }).observe(status, { characterData: true, childList: true, subtree: true });
  });

const announcementCount = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { announcements: number }).announcements
  );

test.describe("selecting a Block", () => {
  test(
    "Tab reaches a Block and selects it, then its text, then its actions, then leaves the email",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["First"], ["Second"]]]);
      await expect(deleteBlock(page)).toHaveCount(0);

      // The left rail's last stop, before the email.
      await canvas(page)
        .locator('[data-place="leftRailBlocks"] button[tabindex="0"]')
        .focus();
      await page.keyboard.press("Tab");

      await expect(blockWith(page, "First")).toBeFocused();
      await expect(blockWith(page, "First")).toHaveAttribute(
        "aria-current",
        "true"
      );
      await expect(deleteBlock(page)).toBeVisible();
      await expect(structure(page)).resolves.toEqual([[["First"], ["Second"]]]);

      await page.keyboard.press("Tab");
      await expect(textOf(page, "First")).toBeFocused();

      // The Block's margin actions are one stop.
      await page.keyboard.press("Tab");
      await expect(barButton(page, "Move Block up")).toBeFocused();

      // The email is one stop: Tab passes the other Blocks into the Inspector,
      // and the Block stays selected.
      await page.keyboard.press("Tab");
      await expect(
        morePanel(page).getByRole("button", { exact: true, name: "Email" })
      ).toBeFocused();
      await expect(blockWith(page, "First")).toHaveAttribute(
        "aria-current",
        "true"
      );

      // And back, to the selected Block's text.
      await page.keyboard.press("Shift+Tab");
      await expect(barButton(page, "Move Block up")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(textOf(page, "First")).toBeFocused();
    }
  );

  test("an arrow key selects the next Block that way", async ({ page }) => {
    await openEmail(page, [[["A", "B"]]]);
    await blockWith(page, "A").focus();

    await page.keyboard.press("ArrowDown");

    await expect(blockWith(page, "B")).toBeFocused();
    await expect(blockWith(page, "B")).toHaveAttribute("aria-current", "true");
    await expect(blockWith(page, "A")).not.toHaveAttribute("aria-current");
  });
});

test.describe("moving a Block with Alt+Arrow keys", () => {
  test("moves within and across Columns as undo steps, keeping focus on the Block", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B", "C"], ["D"]]]);
    await blockWith(page, "A").focus();

    await page.keyboard.press("Alt+ArrowDown");
    await expect(structure(page)).resolves.toEqual([[["B", "A", "C"], ["D"]]]);
    await expect(blockWith(page, "A")).toBeFocused();

    await page.keyboard.press("Alt+ArrowDown");
    await expect(structure(page)).resolves.toEqual([[["B", "C", "A"], ["D"]]]);
    await expect(blockWith(page, "A")).toBeFocused();

    await page.keyboard.press("Alt+ArrowUp");
    await expect(structure(page)).resolves.toEqual([[["B", "A", "C"], ["D"]]]);
    await expect(blockWith(page, "A")).toBeFocused();

    // Return A to index 0, then move across Columns and into a new Row above;
    // each move is one undo step.
    await page.keyboard.press("Alt+ArrowUp");
    await expect(structure(page)).resolves.toEqual([[["A", "B", "C"], ["D"]]]);
    await page.keyboard.press("Alt+ArrowRight");
    await page.keyboard.press("Alt+ArrowUp");
    await expect(structure(page)).resolves.toEqual([
      [["A"]],
      [["B", "C"], ["D"]],
    ]);

    await undoByKey(page);
    await expect(structure(page)).resolves.toEqual([
      [
        ["B", "C"],
        ["A", "D"],
      ],
    ]);
    await expect(blockWith(page, "A")).toBeFocused();

    await undoByKey(page);
    await expect(structure(page)).resolves.toEqual([[["A", "B", "C"], ["D"]]]);
    await expect(blockWith(page, "A")).toBeFocused();

    await redoByKey(page);
    await expect(structure(page)).resolves.toEqual([
      [
        ["B", "C"],
        ["A", "D"],
      ],
    ]);
    await expect(blockWith(page, "A")).toBeFocused();
  });

  test(
    "Alt+← doesn't go back a page from an empty Column, the Add panel, or a sheet on a phone",
    { tag: "@cross-browser" },
    async ({ page }) => {
      // As on Windows and Linux, where Alt+← goes back a page.
      await pretendPlatform(page, "Win32");
      await openEmail(page, [[["A"], []]]);
      await openAddPanel(page);
      const places = [
        page.getByRole("button", {
          name: "Add a Block, or drop one here, in Row 1, Column 2",
        }),
        palette(page, "Text"),
        addPanel(page).getByRole("textbox", { name: "Search Blocks and Rows" }),
      ];

      for (const place of places) {
        await place.focus();
        // Listening before the key is pressed, so the press can't come first,
        // and anew for each place, so it reads its own press.
        const leftPrevented = await watchPrevented(page, "ArrowLeft");
        await page.keyboard.press("Alt+ArrowLeft");
        expect(await leftPrevented()).toBe(true);
        await expect(place).toBeFocused();
      }

      await page.keyboard.press("Escape");
      await page.setViewportSize(PHONE_VIEWPORT);
      await topMenuButton(page).click();
      const menu = sheet(page, "More");
      const phoneLeftPrevented = await watchPrevented(page, "ArrowLeft");
      await menu.getByRole("button", { exact: true, name: "Done" }).focus();

      await page.keyboard.press("Alt+ArrowLeft");

      expect(await phoneLeftPrevented()).toBe(true);
    }
  );

  test(
    "Alt+← doesn't go back a page from the email in Check",
    { tag: "@cross-browser" },
    async ({ browserName, page }) => {
      test.skip(
        browserName === "webkit",
        "WebKit runs no listener in a document whose scripts are off"
      );
      await pretendPlatform(page, "Win32");
      await page.goto("/");
      await openCheck(page);
      const email = inboxFrame(page);
      await expect(email.contentFrame().locator("body")).toContainText("Hello");
      // The email's keys don't reach the host page, so this listens in it.
      await email.evaluate((frame) => {
        (frame as HTMLIFrameElement).contentDocument?.addEventListener(
          "keydown",
          (event) => {
            Object.assign(window, { emailPrevented: event.defaultPrevented });
          }
        );
      });
      await email.contentFrame().locator("body").click();

      await page.keyboard.press("Alt+ArrowLeft");
      expect(
        await page.evaluate(() => Reflect.get(window, "emailPrevented"))
      ).toBe(true);
    }
  );
});

test.describe("moving a Block with the Selection bar's buttons", () => {
  test("from the keyboard, focus stays on the button for the next press", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B", "C"], []]]);
    await blockWith(page, "A").focus();
    await barButton(page, "Move Block down").focus();

    await page.keyboard.press("Enter");
    await expect(structure(page)).resolves.toEqual([[["B", "A", "C"], []]]);
    await expect(barButton(page, "Move Block down")).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(structure(page)).resolves.toEqual([[["B", "C", "A"], []]]);
    await expect(barButton(page, "Move Block down")).toBeFocused();

    // Into the next Column and back, from More.
    const right = await moreAction(page, "Move to the next Column");
    await right.focus();
    await page.keyboard.press("Enter");
    await expect(structure(page)).resolves.toEqual([[["B", "C"], ["A"]]]);
    await expect(right).toBeFocused();

    const left = await moreAction(page, "Move to the Column before");
    await left.focus();
    await page.keyboard.press("Enter");
    await expect(structure(page)).resolves.toEqual([[["A", "B", "C"], []]]);

    await barButton(page, "Move Block down").focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toStrictEqual([[["B", "A", "C"], []]]);
    await barButton(page, "Move Block up").focus();
    await page.keyboard.press("Enter");
    expect(await structure(page)).toStrictEqual([[["A", "B", "C"], []]]);
  });

  test("with the mouse, the text keeps focus and its cursor", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"]]]);
    await textOf(page, "A").click();
    await page.keyboard.type("x");

    await barButton(page, "Move Block down").click();

    await expect(structure(page)).resolves.toEqual([[["B", "Ax"]]]);
    await expect(textOf(page, "Ax")).toBeFocused();
    await page.keyboard.type("y");
    await expect(structure(page)).resolves.toEqual([[["B", "Axy"]]]);
  });
});

test.describe("announcing a move", () => {
  // At a Row's edge, and alone in a Row at the top, where every press would
  // otherwise add an empty Row.
  test("says when a Block can't go further, and changes nothing", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    const expectChanges = await changesSince(page);
    await blockWith(page, "A").focus();

    await page.keyboard.press("Alt+ArrowLeft");
    await expect(announcement(page)).toHaveText("The Block can't move left.");

    await page.keyboard.press("Alt+ArrowUp");
    await expect(announcement(page)).toHaveText("The Block can't move up.");
    await expect(structure(page)).resolves.toEqual([[["A"]]]);
    await expectChanges(0);
  });

  test(
    "the same words twice are still two announcements",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["A", "B", "C"]]]);
      await countAnnouncements(page);
      await blockWith(page, "A").focus();
      await page.keyboard.press("Alt+ArrowDown");
      await expect(announcement(page)).toHaveText(
        "Moved to Row 1, Column 1, position 2 of 3."
      );
      await expect.poll(() => announcementCount(page)).toBe(1);

      await blockWith(page, "C").focus();
      await page.keyboard.press("Alt+ArrowUp");
      await expect(structure(page)).resolves.toEqual([[["B", "C", "A"]]]);
      await expect(announcement(page)).toHaveText(
        "Moved to Row 1, Column 1, position 2 of 3."
      );

      await expect.poll(() => announcementCount(page)).toBe(2);
    }
  );

  test("undo and redo of a move say where the Block went, and loading another email clears it", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"], ["C"]]]);
    await blockWith(page, "A").focus();
    await page.keyboard.press("Alt+ArrowRight");

    await undoByKey(page);
    await expect(announcement(page)).toHaveText(
      "Undo moved a Block to Row 1, Column 1, position 1 of 2."
    );

    await redoByKey(page);
    await expect(announcement(page)).toHaveText(
      "Redo moved a Block to Row 1, Column 2, position 1 of 2."
    );
    // The controlled host sets `value` from the move, which would replace this.
    await expect(changeCount(page)).toHaveText("3");

    await setValue(page, emailWith([[["D"]]]));

    await expect(blockWith(page, "D")).toBeVisible();
    await expect(announcement(page)).toBeEmpty();
  });
});

test.describe("typing inside a Block", () => {
  test("arrow keys move the cursor, and Alt+Arrow keys don't move the Block or go back a page", async ({
    page,
  }) => {
    // As on Windows and Linux, where Alt+← goes back a page.
    await pretendPlatform(page, "Win32");
    await openEmail(page, [[["one two", "B"], ["C"]]]);
    await textOf(page, "one two").click();
    // Listening before the key is pressed, so the press can't come first.
    const leftPrevented = await watchPrevented(page, "ArrowLeft");

    await page.keyboard.press("Alt+ArrowDown");
    await page.keyboard.press("Alt+ArrowUp");
    await page.keyboard.press("Alt+ArrowLeft");

    await expect(structure(page)).resolves.toEqual([[["one two", "B"], ["C"]]]);
    await expect(textOf(page, "one two")).toBeFocused();
    expect(await leftPrevented()).toBe(true);

    await moveCursorToLineStart(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("x");
    await expect(structure(page)).resolves.toEqual([
      [["oxne two", "B"], ["C"]],
    ]);
    await expect(textOf(page, "oxne two")).toBeFocused();
  });

  test("text typed through an input method reaches the email", async ({
    browserName,
    page,
  }) => {
    test.skip(
      browserName !== "chromium",
      "Only Chromium lets a test drive an input method"
    );
    await openEmail(page, [[["A"]]]);
    await textOf(page, "A").click();
    await moveCursorToLineEnd(page);
    const session = await page.context().newCDPSession(page);

    for (const text of ["に", "にほ"]) {
      await session.send("Input.imeSetComposition", {
        selectionEnd: text.length,
        selectionStart: text.length,
        text,
      });
    }
    await session.send("Input.insertText", { text: "日本" });

    // ProseMirror reads the text a moment after the composition ends.
    await expect.poll(() => structure(page)).toEqual([[["A日本"]]]);
    await expect(textOf(page, "A日本")).toBeFocused();
  });

  test(
    "Escape returns to the Block, typing on it changes nothing, and Enter returns to where the cursor was",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["A", "B"]]]);
      await textOf(page, "A").click();
      await page.keyboard.type("x");

      await page.keyboard.press("Escape");
      await expect(blockWith(page, "Ax")).toBeFocused();

      // With focus on the Block itself, typing changes nothing.
      await page.keyboard.type("z");
      await expect(structure(page)).resolves.toEqual([[["Ax", "B"]]]);

      await page.keyboard.press("Enter");
      await expect(textOf(page, "Ax")).toBeFocused();
      await page.keyboard.type("y");
      await expect(structure(page)).resolves.toEqual([[["Axy", "B"]]]);
    }
  );

  test(
    "keys the editor acts on stop before host document listeners, while unclaimed keys reach them",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["A", "B"]]]);
      await page.evaluate(() => {
        const seen: string[] = [];
        (window as unknown as { __hostKeys?: string[] }).__hostKeys = seen;
        document.addEventListener("keydown", (event) => {
          if (event.key === "Alt" || event.key === "Shift") {
            return;
          }
          seen.push(`${event.altKey ? "Alt+" : ""}${event.key}`);
        });
      });

      await blockWith(page, "A").focus();
      await page.keyboard.press("ArrowDown");
      await expect(blockWith(page, "B")).toBeFocused();

      await page.keyboard.press("Alt+ArrowUp");
      await expect(structure(page)).resolves.toEqual([[["B", "A"]]]);

      await page.keyboard.press("Enter");
      await expect(textOf(page, "B")).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(blockWith(page, "B")).toBeFocused();

      // Unclaimed key on a Block reaches the host page as a positive control.
      await page.keyboard.press("Escape");
      await settle(page);

      const seen = await page.evaluate(
        () => (window as unknown as { __hostKeys?: string[] }).__hostKeys ?? []
      );
      expect(seen).toEqual(["Escape"]);
    }
  );

  test(
    "Ctrl/⌘+Z that an input method handled doesn't undo",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["A"]]]);
      await textOf(page, "A").click();
      await page.keyboard.type("B");
      await expect(structure(page)).resolves.toEqual([[["AB"]]]);

      // The shortcut on this platform, ⌘ on Apple devices and Ctrl elsewhere, as
      // WebKit can send it after ending a composition.
      await textOf(page, "AB").evaluate((text) => {
        const apple = /Mac|iPhone|iPod|iPad/u.test(navigator.platform);
        text.dispatchEvent(
          new KeyboardEvent("keydown", {
            bubbles: true,
            code: "KeyZ",
            composed: true,
            ctrlKey: !apple,
            key: "z",
            keyCode: 229,
            metaKey: apple,
          })
        );
      });
      await settle(page);

      await expect(structure(page)).resolves.toEqual([[["AB"]]]);
    }
  );

  test(
    "holding Enter on a Block goes to its text and adds nothing",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["A"]]]);
      const expectChanges = await changesSince(page);
      await blockWith(page, "A").focus();

      await page.keyboard.down("Enter");
      await page.keyboard.down("Enter");
      await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");

      await expect(textOf(page, "A")).toBeFocused();
      await expect(textOf(page, "A").locator("p")).toHaveCount(1);
      await expectChanges(0);

      await page.keyboard.press("Enter");
      await expect(textOf(page, "A").locator("p")).toHaveCount(2);
    }
  );
});

test.describe("Enter on a Block in the Add panel", () => {
  test("inserts after the selected Block, in its Column, as one undo step", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"], ["C"]]]);
    await blockWith(page, "A").focus();
    await openAddPanel(page);
    await palette(page, "Text").focus();

    await page.keyboard.press("Enter");

    await expect(selectedText(page)).toBeFocused();
    await stopClock(page);
    await page.keyboard.type("New");
    await expect(structure(page)).resolves.toEqual([
      [["A", "New", "B"], ["C"]],
    ]);

    await undo(page);
    await undo(page);
    await expect(structure(page)).resolves.toEqual([[["A", "B"], ["C"]]]);
  });

  test("holding it adds one Block and no empty paragraphs", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await openAddPanel(page);
    await palette(page, "Text").focus();

    await page.keyboard.down("Enter");
    await expect(selectedText(page)).toBeFocused();
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");

    await expect(structure(page)).resolves.toEqual([[["A", ""]]]);
    await expect(selectedText(page).locator("p")).toHaveCount(1);
  });

  test("with no Block selected, adds to the last Column, and shows it", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 500, width: 1280 });
    const above = Array.from({ length: 10 }, (_, index) => [[`R${index}`]]);
    await openEmail(page, [...above, [["A"], ["B"]]]);
    await openAddPanel(page);
    await palette(page, "Text").focus();
    await expect(blockWith(page, "B")).not.toBeInViewport();

    await page.keyboard.press("Enter");

    await expect(selectedText(page)).toBeFocused();
    await expect(selectedText(page)).toBeInViewport();
    await page.keyboard.type("New");
    await expect(structure(page)).resolves.toEqual([
      ...above,
      [["A"], ["B", "New"]],
    ]);
  });
});

test.describe("labels and focus states", () => {
  test("a Block says where it is and what its keys do", async ({ page }) => {
    await openEmail(page, [[["A"], ["B", "C"]]]);

    await expect(blockWith(page, "C")).toHaveAccessibleName(
      "Text Block, Row 1, Column 2, position 2 of 2"
    );
    await expect(blockWith(page, "C")).toHaveAccessibleDescription(
      /Enter to edit.*ArrowUp.*Alt\+ArrowUp/u
    );

    await blockWith(page, "C").focus();
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(blockWith(page, "C")).toHaveAccessibleName(
      "Text Block, Row 1, Column 1, position 2 of 2"
    );
  });

  test(
    "every control shows where focus is, and a focused Block looks different from one only selected",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["A"], []]]);
      await blockWith(page, "A").focus();
      await page.keyboard.press("Alt+ArrowLeft");

      const outlineWidth = () =>
        blockWith(page, "A").evaluate(
          (element) => getComputedStyle(element).outlineWidth
        );
      const focusedOutline = await outlineWidth();
      await barButton(page, "Move Block up").focus();
      expect(await outlineWidth()).not.toBe(focusedOutline);

      await textOf(page, "A").click();
      await page.getByRole("button", { exact: true, name: "Link" }).click();
      await expect(linkUrlField(page)).toBeFocused();
      // Browsers only show focus from a script after keyboard use.
      await page.keyboard.press("Tab");

      await expect(controlsWithoutRing(page)).resolves.toEqual([]);

      // The Block's Column, Row, and email settings in the Inspector, all from
      // the keyboard, as a press with the pointer turns the rings off.
      await morePanel(page)
        .getByRole("button", { exact: true, name: "Column 1" })
        .focus();
      await page.keyboard.press("Enter");
      await expect(morePanel(page)).toHaveAccessibleName("Column 1 settings");
      await expect(controlsWithoutRing(page)).resolves.toEqual([]);

      await morePanel(page)
        .getByRole("button", { exact: true, name: "Row 1" })
        .focus();
      await page.keyboard.press("Enter");
      await expect(morePanel(page)).toHaveAccessibleName("Row 1 settings");
      await expect(controlsWithoutRing(page)).resolves.toEqual([]);

      await morePanel(page)
        .getByRole("button", { exact: true, name: "Email" })
        .focus();
      await page.keyboard.press("Enter");
      await expect(morePanel(page)).toHaveAccessibleName("Email settings");
      await expect(controlsWithoutRing(page)).resolves.toEqual([]);
    }
  );

  test("Check's fix buttons and switch show where focus is", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await canvas(page).evaluate((element) => {
      Object.assign(element, { mergeTags: [{ name: "a", sample: "b" }] });
    });
    // From the keyboard, as only focus from the keys shows its ring.
    await canvas(page).getByRole("tab", { name: "Edit" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(checkPanel(page)).toContainText("2 things to fix.");

    await expect(controlsWithoutRing(page)).resolves.toEqual([]);
  });

  const TWELVE = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"];

  test(
    "a selected, keyboard-moved, or redone Block stays in view below the Selection bar",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await page.setViewportSize({ height: 500, width: 1000 });
      await openEmail(page, [[TWELVE]]);
      await blockWith(page, "L").focus();

      for (const text of ["K", "J", "I", "H", "G", "F", "E", "D", "C", "B"]) {
        await page.keyboard.press("ArrowUp");
        await expect(blockWith(page, text)).toBeFocused();
        await expect
          .poll(() => gapBelowTop(page, text))
          .toBeGreaterThanOrEqual(0);
      }

      await blockWith(page, "L").focus();
      for (const expected of [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) {
        await page.keyboard.press("Alt+ArrowUp");
        expect(await positionOfL(page)).toBe(expected);
        await expect
          .poll(() => gapBelowTop(page, "L"))
          .toBeGreaterThanOrEqual(0);
      }
      await expect(blockWith(page, "L")).toBeFocused();
      await expect(blockWith(page, "L")).toBeInViewport();

      // Redo brings it back into view too.
      await undoByKey(page);
      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      await expect(blockWith(page, "L")).not.toBeInViewport();

      // The neighbour is what moves in the DOM here, so focus alone wouldn't scroll.
      await redoByKey(page);

      await expect(blockWith(page, "L")).toBeInViewport();
    }
  );
});

test.describe("automated accessibility checks", () => {
  test("pass in the light theme across canvas, selection, Add panel, link error, tooltip, Check, and phone", async ({
    page,
  }) => {
    await openEmail(page, [[["A", "B"], []], [["C"]]]);
    await addBlock(page, "Heading");
    await blockWith(page, "A").focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(announcement(page)).not.toBeEmpty();
    await canvas(page).getByRole("group", { name: "Heading Block" }).focus();
    await expect(
      selectionBar(page).getByRole("group", { name: "Level" })
    ).toBeVisible();
    // Keyboard modality via "/" lets programmatic focus on Undo match
    // :focus-visible and open the tooltip immediately without the 380ms hover delay.
    await page.keyboard.press("/");
    await expect(
      addPanel(page).getByRole("textbox", { name: "Search Blocks and Rows" })
    ).toBeFocused();
    await undoButton(page).focus();
    await expect(tooltip(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await addPanel(page)
      .getByRole("button", { exact: true, name: "Close" })
      .click();
    await expect(addPanel(page)).toHaveCount(0);

    await textOf(page, "A").click();
    await page.getByRole("button", { exact: true, name: "Link" }).click();
    await linkUrlField(page).fill("example");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await page.keyboard.press("Escape");

    await selectRow(page, 1);
    await expect(layoutOption(page, "100")).toBeVisible();
    expect(await violations(page)).toEqual([]);

    await canvas(page).evaluate((element) => {
      const quilt = element as MailquiltEditor;
      const email = structuredClone(quilt.value);
      if (email) {
        email.settings = { ...email.settings, language: "en", preheader: "Hi" };
        quilt.value = email;
      }
    });
    await openCheck(page);
    await expect(checkPanel(page)).toContainText("Ready to export");
    expect(
      await violations(page, "mailquilt-editor", { excludeIframe: true })
    ).toEqual([]);

    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();
    await page.setViewportSize(PHONE_VIEWPORT);
    await expect(topMenuButton(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test("pass in the dark theme across canvas, formatting, popovers, settings error, Check, and phone", async ({
    page,
  }) => {
    // With an empty Column, whose placeholder is drawn on the email.
    await openEmail(page, [[["A", "B"], []], [["C"]]]);
    await canvas(page).evaluate((element) => {
      element.setAttribute("theme", "dark");
    });
    await settle(page);

    await addBlock(page, "Heading");
    await canvas(page).getByRole("group", { name: "Heading Block" }).focus();
    await expect(
      selectionBar(page).getByRole("group", { name: "Level" })
    ).toBeVisible();
    // Shift+Tab establishes keyboard modality so focusing Undo shows the
    // tooltip immediately without waiting 380ms for hover.
    await page.keyboard.press("Shift+Tab");
    await undoButton(page).focus();
    await expect(tooltip(page)).toBeVisible();
    expect(
      await violations(page, "mailquilt-editor", { contrastOnly: true })
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(addPanel(page)).toHaveCount(0);

    await textOf(page, "A").click();
    // ProseMirror learns of the cursor a moment after the click, and Ctrl/⌘+B
    // before then sometimes left Bold unpressed.
    await settle(page);
    await page.keyboard.press("ControlOrMeta+b");
    const bold = canvas(page).getByRole("button", {
      exact: true,
      name: "Bold",
    });
    await expect(bold).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { exact: true, name: "Link" }).click();
    await linkUrlField(page).fill("example");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();
    expect(
      await violations(page, "mailquilt-editor", { contrastOnly: true })
    ).toEqual([]);

    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).mergeTags = [
        { label: "First name", name: "first_name" },
        { name: "company" },
      ];
    });
    await textOf(page, "A").click();
    await page.keyboard.type("{{");
    await page.keyboard.press("ArrowDown");
    await expect(
      canvas(page).getByRole("option", { name: "company" })
    ).toHaveAttribute("aria-selected", "true");
    expect(
      await violations(page, "mailquilt-editor", { contrastOnly: true })
    ).toEqual([]);
    await page.keyboard.press("Escape");

    await selectRow(page, 2);
    await expect(layoutOption(page, "100")).toBeVisible();
    await openAddPanel(page);
    await canvas(page)
      .getByRole("button", {
        name: "Add a Block, or drop one here, in Row 1, Column 2",
      })
      .click();
    await expect(canvas(page).getByTestId("add-picker")).toBeVisible();
    expect(
      await violations(page, "mailquilt-editor", { contrastOnly: true })
    ).toEqual([]);
    await page.keyboard.press("Escape");

    // The email's settings, with a field showing a value it refused.
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Email" })
      .click();
    await expect(morePanel(page)).toHaveAccessibleName("Email settings");
    const language = canvas(page).getByLabel("Language", { exact: true });
    await language.fill("English");
    await language.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await violations(page, "mailquilt-editor")).toEqual([]);

    await openCheck(page);
    await expect(checkPanel(page)).toContainText("2 things to fix.");
    expect(
      await violations(page, "mailquilt-editor", {
        contrastOnly: true,
        excludeIframe: true,
      })
    ).toEqual([]);
    await canvas(page).getByRole("tab", { exact: true, name: "Edit" }).click();

    // The Add panel, still open, is a sheet there.
    await page.setViewportSize(PHONE_VIEWPORT);
    await expect(sheet(page, "Add")).toBeVisible();
    expect(await violations(page, "mailquilt-editor")).toEqual([]);
  });
});
