import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addBlock,
  announcement,
  blockGroup,
  blockWith,
  bottomOf,
  boxOf,
  canvas,
  centerOf,
  changeCount,
  changesSince,
  chooseLayout,
  consoleErrors,
  currentValue,
  deleteRow,
  drag,
  dragMarks,
  dropFileOn,
  dropIndicator,
  editorOf,
  emailWith,
  formatBar,
  formatButton,
  handleOf,
  hostEvents,
  layoutTile,
  letGo,
  linkUrlField,
  moveCursorToLineEnd,
  moveTo,
  openBlocks,
  openEmail,
  openAddPanel,
  openRowsDrawer,
  palette,
  pickUp,
  inboxEmail,
  openCheck,
  serveImages,
  selectedBlock,
  selectionBar,
  setEmail,
  settle,
  setValue,
  structure,
  TALL_VIEWPORT,
  test,
  textBlock,
  textOf,
  topOf,
  undoByKey,
} from "./helpers.js";
import type { Point } from "./helpers.js";

const column = (page: Page, rowIndex: number, columnIndex: number) =>
  canvas(page)
    .getByTestId("row")
    .nth(rowIndex)
    .getByTestId("column")
    .nth(columnIndex);

/**
 * The pointer pressed last on the page from here on, heard before the editor,
 * for an event of that pointer's own.
 */
const watchPointer = async (page: Page) => {
  const presses = await hostEvents(page, "pointerdown", ["pointerId"], {
    capture: true,
  });
  return async () => {
    const heard = await presses();
    const pointerId = heard.at(-1)?.pointerId;
    if (typeof pointerId !== "number") {
      throw new TypeError("No pointer was pressed");
    }
    return pointerId;
  };
};

/** A drag's copy of a Block, which is hidden from screen readers. */
const liftedBlock = (page: Page) =>
  canvas(page).locator('[role="group"][data-drag-ghost]');

test.use({ viewport: TALL_VIEWPORT });

const indicatorBox = async (page: Page) => {
  await expect(dropIndicator(page)).toBeVisible();
  return boxOf(dropIndicator(page));
};

const scrollTop = (page: Page) =>
  page.evaluate(() => document.scrollingElement?.scrollTop ?? 0);

/** Scales the editor to half its size, as a host page that zooms it would. */
const scaleCanvas = (page: Page) =>
  canvas(page).evaluate((element) => {
    element.style.transform = "scale(0.5)";
    element.style.transformOrigin = "0 0";
  });

/**
 * Puts the editor in a container fixed over the page, which scrolls it, and
 * returns the container. An editor wider than it can scroll it sideways.
 */
const inScroller = async (
  page: Page,
  {
    editorWidth,
    height,
    sideways = "auto",
    width,
  }: { editorWidth?: number; height: number; sideways?: string; width: number }
) => {
  await canvas(page).evaluate(
    (element, size) => {
      const scroller = document.createElement("section");
      scroller.dataset.testid = "scroller";
      Object.assign(scroller.style, {
        background: "white",
        height: `${size.height}px`,
        left: "0",
        overflowX: size.sideways,
        overflowY: "auto",
        position: "fixed",
        top: "0",
        width: `${size.width}px`,
        zIndex: "10",
      });
      if (size.editorWidth) {
        element.style.width = `${size.editorWidth}px`;
      }
      element.replaceWith(scroller);
      scroller.append(element);
    },
    { editorWidth, height, sideways, width }
  );
  await expect(textBlock(page).first()).toBeVisible();
  return page.getByTestId("scroller");
};

test.describe("moving a Block by its handle", () => {
  test(
    "moves between Columns and into an empty Column, announces where it went, and hides the handle from assistive tech",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["A"], ["B"]]]);
      await expect(handleOf(page, "A")).toHaveAttribute("aria-hidden", "true");
      const hostClicks = await hostEvents(page, "click", []);

      await drag(
        page,
        handleOf(page, "A"),
        await bottomOf(blockWith(page, "B"))
      );

      expect(await structure(page)).toStrictEqual([[[], ["B", "A"]]]);
      await expect(announcement(page)).toHaveText(
        "Moved to Row 1, Column 2, position 2 of 2."
      );
      // The release isn't a click the host page should see.
      expect(await hostClicks()).toStrictEqual([]);

      // Back into the now-empty first Column.
      await drag(page, handleOf(page, "A"), await centerOf(column(page, 0, 0)));
      expect(await structure(page)).toStrictEqual([[["A"], ["B"]]]);
    }
  );

  test(
    "Escape cancels the drag (including from the format bar), and Alt+↓ does nothing during a drag",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"], ["Three"]]]);
      const expectChanges = await changesSince(page);
      const hostClicks = await hostEvents(page, "click", []);

      await blockWith(page, "One").focus();
      await pickUp(page, handleOf(page, "Two"));
      await expect(canvas(page).locator("[data-drag-ghost]")).toHaveCount(1);
      await expect(blockWith(page, "One")).toBeFocused();
      await page.keyboard.press("Alt+ArrowDown");
      await moveTo(page, await topOf(blockWith(page, "Three")));
      await page.keyboard.press("Escape");
      await letGo(page);

      // The release isn't a click the host page should see.
      expect(await hostClicks()).toStrictEqual([]);
      expect(await structure(page)).toStrictEqual([
        [["One", "Two"], ["Three"]],
      ]);
      await expectChanges(0);
      await expect(dropIndicator(page)).toBeHidden();
      await expect(dragMarks(page)).toHaveCount(0);

      // Escape cancels the drag from the format bar too, keeping focus there.
      await textOf(page, "One").click();
      await page.keyboard.press("Alt+F10");
      const bold = formatButton(page, "Bold");
      await expect(bold).toBeFocused();

      await pickUp(page, handleOf(page, "Two"));
      await moveTo(page, await topOf(blockWith(page, "Three")));
      await page.keyboard.press("Escape");
      await expect(dropIndicator(page)).toBeHidden();
      await letGo(page);

      expect(await structure(page)).toStrictEqual([
        [["One", "Two"], ["Three"]],
      ]);
      await expectChanges(0);
      await expect(bold).toBeFocused();
    }
  );

  // White text on a dark email would otherwise be unreadable while it moves.
  test("what's dragged keeps its Row's color behind it, or else the email's", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    const email = emailWith([[["One"]], [["Two"]]]);
    email.settings.backgroundColor = "#101010";
    const [colored] = email.rows;
    if (colored) {
      colored.props = { backgroundColor: "#123456" };
    }
    await setValue(page, email);
    const ghostBackground = () =>
      liftedBlock(page).evaluate(
        (element) => getComputedStyle(element).backgroundColor
      );

    await pickUp(page, handleOf(page, "One"));
    expect(await ghostBackground()).toBe("rgb(18, 52, 86)");
    await page.keyboard.press("Escape");
    await letGo(page);

    await pickUp(page, handleOf(page, "Two"));
    expect(await ghostBackground()).toBe("rgb(16, 16, 16)");
    await page.keyboard.press("Escape");
    await letGo(page);
  });

  // A touch screen opens its menu for a long press that hasn't moved yet.
  test(
    "a press on the handle keeps the menu shut until it's let go",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"]]]);
      const handle = handleOf(page, "Two");
      const menuShut = () =>
        handle.evaluate(
          (element) =>
            !element.dispatchEvent(
              new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                composed: true,
              })
            )
        );
      await handle.hover();

      await page.mouse.down();
      expect(await menuShut()).toBe(true);
      await page.mouse.up();

      expect(await menuShut()).toBe(false);
    }
  );

  // As a browser does when a touch turns into scrolling the page.
  test(
    "a cancelled pointer cancels the drag, and the next one works",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"], ["Three"]]]);
      const expectChanges = await changesSince(page);
      const lastPointer = await watchPointer(page);

      await pickUp(page, handleOf(page, "Two"));
      await moveTo(page, await topOf(blockWith(page, "Three")));
      await page.evaluate(
        (pointerId) => {
          window.dispatchEvent(
            new PointerEvent("pointercancel", { pointerId })
          );
        },
        await lastPointer()
      );
      await letGo(page);

      expect(await structure(page)).toStrictEqual([
        [["One", "Two"], ["Three"]],
      ]);
      await expectChanges(0);
      await expect(dragMarks(page)).toHaveCount(0);

      await drag(
        page,
        handleOf(page, "Two"),
        await topOf(blockWith(page, "Three"))
      );
      expect(await structure(page)).toStrictEqual([
        [["One"], ["Two", "Three"]],
      ]);
    }
  );

  test(
    "a release before the next frame lands at the release",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"], ["Three"]]]);
      await pickUp(page, handleOf(page, "Two"));
      const to = await bottomOf(blockWith(page, "Three"));

      // No frame comes, so the last one saw the pointer as it was before.
      await page.evaluate(() => {
        window.requestAnimationFrame = () => 0;
      });
      await page.mouse.move(to.x, to.y);
      await page.mouse.up();

      expect(await structure(page)).toStrictEqual([
        [["One"], ["Three", "Two"]],
      ]);
    }
  );

  test("a short drag of the selected Block, let go where it started, moves nothing", async ({
    page,
  }) => {
    await openEmail(page, [[["A"], ["B", "C"]]]);
    const expectChanges = await changesSince(page);
    await blockWith(page, "B").focus();
    const handle = await boxOf(selectedBlock(page).getByTestId("drag-handle"));

    await page.mouse.move(handle.x + 5, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x + 11, handle.y + 13, { steps: 4 });
    await settle(page);
    await letGo(page);

    expect(await structure(page)).toStrictEqual([[["A"], ["B", "C"]]]);
    await expectChanges(0);
  });

  test("a drag inside a floating Add panel over the Rows list doesn't land in the list", async ({
    page,
  }) => {
    // Between the Rows dock threshold (1272px) and the Add dock threshold (1328px),
    // Rows docks beside the left rail while Add opened with / floats over it.
    await page.setViewportSize({ height: 1600, width: 1380 });
    await openEmail(page, [[["One"]], [["Two"]]]);
    await editorOf(page, 1290);
    await settle(page);
    await openRowsDrawer(page);
    await blockWith(page, "One").focus();
    await page.keyboard.press("/");
    await expect(canvas(page).getByTestId("add-panel")).toBeVisible();
    const expectChanges = await changesSince(page);

    const rowsItems = canvas(page).getByTestId("rows-items");
    const itemsBox = await boxOf(rowsItems);
    const tile = layoutTile(page, "50/50");
    await pickUp(page, tile);
    await moveTo(page, {
      x: itemsBox.x + itemsBox.width / 2,
      y: itemsBox.y + itemsBox.height / 2,
    });

    await expect(dropIndicator(page)).toBeHidden();
    await expect(canvas(page).getByTestId("rows-drop")).toBeHidden();
    await letGo(page);

    expect(await structure(page)).toStrictEqual([[["One"]], [["Two"]]]);
    await expectChanges(0);
  });

  test(
    "dragging a Block over the Selection bar, left rail, format bar, link field, or Merge Tag picker doesn't land underneath",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One"], ["Two"]]]);
      await canvas(page).evaluate((element) => {
        (element as MailquiltEditor).mergeTags = [
          { label: "First name", name: "first_name" },
        ];
      });
      const expectChanges = await changesSince(page);

      // Over the Selection bar and the left rail.
      await drag(
        page,
        handleOf(page, "One"),
        await centerOf(selectionBar(page))
      );
      await drag(
        page,
        handleOf(page, "One"),
        await centerOf(canvas(page).getByTestId("left-rail"))
      );
      expect(await structure(page)).toStrictEqual([[["One"], ["Two"]]]);
      await expectChanges(0);

      // Over the format bar.
      await textOf(page, "One").click();
      const toolbar = formatBar(page);
      await expect(toolbar).toBeVisible();
      await pickUp(page, handleOf(page, "Two"));
      await moveTo(page, await centerOf(toolbar));
      await expect(dropIndicator(page)).toBeHidden();
      await letGo(page);
      expect(await structure(page)).toStrictEqual([[["One"], ["Two"]]]);

      // Over the link field.
      await formatButton(page, "Link").click();
      const linkField = linkUrlField(page);
      await expect(linkField).toBeVisible();
      await pickUp(page, handleOf(page, "Two"));
      await moveTo(page, await centerOf(linkField));
      await expect(dropIndicator(page)).toBeHidden();
      await letGo(page);
      expect(await structure(page)).toStrictEqual([[["One"], ["Two"]]]);

      // Over the Merge Tag picker.
      await textOf(page, "One").click();
      await formatButton(page, "Merge Tag").click();
      const tagPicker = canvas(page).getByRole("listbox", {
        name: "Merge Tags",
      });
      await expect(tagPicker).toBeVisible();
      await pickUp(page, handleOf(page, "Two"));
      await moveTo(page, await centerOf(tagPicker));
      await expect(dropIndicator(page)).toBeHidden();
      await letGo(page);
      expect(await structure(page)).toStrictEqual([[["One{{"], ["Two"]]]);
    }
  );
});

const putCursorAfterTwo = async (page: Page) => {
  await textOf(page, "Two").click();
  await moveCursorToLineEnd(page);
  await page.keyboard.type("A");
};

test.describe("the text cursor during a drag", () => {
  test(
    "stays put when a drag is cancelled or dropped without change, reporting no change",
    { tag: "@cross-browser" },
    async ({ page }) => {
      const errors = consoleErrors(page);
      await openEmail(page, [[["One", "Two"]]]);
      await putCursorAfterTwo(page);
      // The one change so far is the typing.
      await expect(changeCount(page)).toHaveText("1");

      await pickUp(page, handleOf(page, "One"));
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await page.keyboard.type("B");
      expect(await structure(page)).toStrictEqual([[["One", "TwoAB"]]]);
      await expect(changeCount(page)).toHaveText("2");

      const start = await centerOf(blockWith(page, "One"));
      await drag(page, handleOf(page, "One"), start);
      await expect(changeCount(page)).toHaveText("2");
      await page.keyboard.type("C");

      expect(await structure(page)).toStrictEqual([[["One", "TwoABC"]]]);
      expect(errors).toStrictEqual([]);
    }
  );
});

test.describe("selecting text with the mouse", () => {
  test(
    "from the first letter never moves the Block and still selects text",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["Move me not", "Two"], ["Three"]]]);
      const line = await boxOf(textBlock(page).first().locator("p"));

      // Its first letter, where the text starts at the end of the handle.
      await page.mouse.move(line.x + 1, line.y + line.height / 2);
      await page.mouse.down();
      await moveTo(page, await bottomOf(blockWith(page, "Three")));
      await expect(canvas(page).locator("[data-drag-ghost]")).toHaveCount(0);
      await expect(dropIndicator(page)).toBeHidden();
      await letGo(page);

      expect(await structure(page)).toStrictEqual([
        [["Move me not", "Two"], ["Three"]],
      ]);

      // Dragging across the text selects it so typing replaces it.
      await setEmail(page, [[["Select me"]]]);
      const block = textBlock(page);
      const { height, width, x, y } = await boxOf(block);
      await page.mouse.move(x + 16, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + width - 4, y + height / 2, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.type("Typed");

      await expect(block).toHaveText("Typed");
    }
  );
});

test.describe("while dragging", () => {
  test(
    "the Block stays under and follows the pointer on a scrolled page without selecting text or shifting siblings",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"], ["Three"]]]);
      await page.evaluate(() => {
        // Taller than the window, whatever else the page has.
        document.body.style.minHeight = "200vh";
        window.scrollBy(0, 200);
      });
      expect(await scrollTop(page)).toBeGreaterThanOrEqual(100);
      const before = await boxOf(blockWith(page, "Two"));
      const beforeThree = await boxOf(blockWith(page, "Three"));
      const start = await centerOf(handleOf(page, "Two"));

      await pickUp(page, handleOf(page, "Two"));

      // Where pickUp left the pointer (on the outer-margin handle).
      const pointer = { x: start.x + 8, y: start.y + 8 };
      const liftedLocator = liftedBlock(page);
      const lifted = await boxOf(liftedLocator);
      const liftedHandle = await boxOf(
        liftedLocator.getByTestId("drag-handle")
      );
      expect(lifted.x).toBeCloseTo(before.x + 8, 0);
      expect(lifted.y).toBeCloseTo(before.y + 8, 0);
      expect(pointer.x).toBeGreaterThan(liftedHandle.x);
      expect(pointer.x).toBeLessThan(liftedHandle.x + liftedHandle.width);
      expect(pointer.y).toBeGreaterThan(lifted.y);
      expect(pointer.y).toBeLessThan(lifted.y + lifted.height);
      await expect(liftedLocator).toContainText("Two");

      // Follows pointer movement without selecting text or shifting other Blocks.
      const email = await boxOf(canvas(page).getByTestId("email"));
      await page.mouse.move(email.x + 100, email.y + 100, { steps: 8 });
      await settle(page);
      const second = await boxOf(liftedLocator);
      await page.mouse.move(email.x + 200, email.y + 200, { steps: 8 });
      await settle(page);
      const third = await boxOf(liftedLocator);
      expect(third.x - second.x).toBeCloseTo(100, 0);
      expect(third.y - second.y).toBeCloseTo(100, 0);
      expect(second.x).not.toBeCloseTo(lifted.x, 0);

      await moveTo(page, await bottomOf(blockWith(page, "Three")));
      const selected = await page.evaluate(() => String(window.getSelection()));
      expect(selected).toBe("");
      expect(await boxOf(blockWith(page, "Three"))).toStrictEqual(beforeThree);
      await page.keyboard.press("Escape");
      await page.mouse.up();
    }
  );

  test(
    "the Block keeps its size on a page that scales the editor",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"]]]);
      await scaleCanvas(page);
      const before = await boxOf(blockWith(page, "One"));
      const text = await boxOf(textOf(page, "One"));

      await pickUp(page, handleOf(page, "One"));

      const lifted = liftedBlock(page);
      const after = await boxOf(lifted);
      expect(after.width).toBeCloseTo(before.width, 0);
      expect(after.height).toBeCloseTo(before.height, 0);
      const copied = await boxOf(
        lifted.getByRole("textbox", { includeHidden: true })
      );
      expect(copied.height).toBeCloseTo(text.height, 0);
      await page.keyboard.press("Escape");
    }
  );

  test(
    "the Block keeps its size on a scaled page without the Popover API",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"]]]);
      await scaleCanvas(page);
      const before = await boxOf(blockWith(page, "One"));
      await page.evaluate(() => {
        const proto = HTMLElement.prototype as {
          showPopover?: (() => void) | undefined;
        };
        (
          window as { __origShowPopover?: (() => void) | undefined }
        ).__origShowPopover = proto.showPopover;
        Object.defineProperty(proto, "showPopover", {
          configurable: true,
          value: undefined,
          writable: true,
        });
      });
      try {
        await pickUp(page, handleOf(page, "One"));

        const after = await boxOf(liftedBlock(page));
        expect(after.width).toBeCloseTo(before.width, 0);
        expect(after.height).toBeCloseTo(before.height, 0);
        await page.keyboard.press("Escape");
      } finally {
        await page.evaluate(() => {
          const win = window as {
            __origShowPopover?: (() => void) | undefined;
          };
          if (win.__origShowPopover) {
            Object.defineProperty(HTMLElement.prototype, "showPopover", {
              configurable: true,
              value: win.__origShowPopover,
              writable: true,
            });
          }
        });
      }
    }
  );

  test("disconnecting the grabbed Block before crossing drag threshold aborts cleanly", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]]]);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const start = await centerOf(handleOf(page, "One"));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();

    // Replace the email with an empty one so the grabbed Block disconnects before drag starts.
    await setValue(page, emailWith([]));
    await settle(page);

    await page.mouse.move(start.x + 24, start.y + 24, { steps: 3 });
    await settle(page);
    await page.mouse.up();
    await settle(page);

    expect(pageErrors).toStrictEqual([]);
    await expect(dragMarks(page)).toHaveCount(0);
    await expect(canvas(page).getByTestId("email")).not.toHaveAttribute(
      "data-dragging"
    );

    // A later drag on a fresh email still works normally.
    await setValue(page, emailWith([[["Alpha", "Beta"]]]));
    await settle(page);
    await drag(
      page,
      handleOf(page, "Beta"),
      await topOf(blockWith(page, "Alpha"))
    );
    expect(await structure(page)).toStrictEqual([[["Beta", "Alpha"]]]);
  });

  test(
    "file dragover during an active pointer drag keeps the pointer drag indicator",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"]]]);
      await pickUp(page, handleOf(page, "One"));
      await moveTo(page, await topOf(blockWith(page, "Two")));
      await expect(dropIndicator(page)).toBeVisible();

      const point = await centerOf(blockWith(page, "Two"));
      await canvas(page).evaluate((host, pt) => {
        const target = host.shadowRoot?.querySelector('[data-place="block"]');
        if (!target) {
          throw new Error("Expected block");
        }
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(
          new File(["x"], "pic.png", { type: "image/png" })
        );
        target.dispatchEvent(
          new DragEvent("dragover", {
            bubbles: true,
            cancelable: true,
            clientX: pt.x,
            clientY: pt.y,
            composed: true,
            dataTransfer,
          })
        );
      }, point);

      await expect(dropIndicator(page)).toBeVisible();
      await expect(canvas(page).getByTestId("email")).toHaveAttribute(
        "data-dragging",
        "block"
      );
      await page.keyboard.press("Escape");
    }
  );

  test(
    "cancelling a drag with Escape ignores an unrelated pointer and cleans up on teardown",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"]]]);
      const lastPointer = await watchPointer(page);
      await pickUp(page, handleOf(page, "One"));
      const pointerId = await lastPointer();
      await page.keyboard.press("Escape");

      // An unrelated pointerup must not consume the Escape release guard.
      await page.evaluate(
        ({ otherId }) => {
          window.dispatchEvent(
            new PointerEvent("pointerup", {
              bubbles: true,
              pointerId: otherId,
            })
          );
        },
        { otherId: pointerId + 99 }
      );

      // The real pointerup still guards the trailing click.
      const suppressed = await page.evaluate(
        ({ activeId }) => {
          let reached = false;
          const onClick = () => {
            reached = true;
          };
          document.body.addEventListener("click", onClick);
          window.dispatchEvent(
            new PointerEvent("pointerup", {
              bubbles: true,
              pointerId: activeId,
            })
          );
          document.body.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              detail: 1,
            })
          );
          document.body.removeEventListener("click", onClick);
          return !reached;
        },
        { activeId: pointerId }
      );
      expect(suppressed).toBeTruthy();

      // Now start another drag, cancel with Escape, remove the editor, and verify
      // no leaked pointerup guard suppresses clicks after teardown.
      await pickUp(page, handleOf(page, "One"));
      const secondPointerId = await lastPointer();
      await page.keyboard.press("Escape");
      const reachedAfterTeardown = await canvas(page).evaluate(
        (host, activeId) => {
          host.remove();
          let reached = false;
          const onClick = () => {
            reached = true;
          };
          document.body.addEventListener("click", onClick);
          window.dispatchEvent(
            new PointerEvent("pointerup", {
              bubbles: true,
              pointerId: activeId,
            })
          );
          document.body.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              detail: 1,
            })
          );
          document.body.removeEventListener("click", onClick);
          return reached;
        },
        secondPointerId
      );
      expect(reachedAfterTeardown).toBeTruthy();
    }
  );

  test(
    "picking up a tall Block keeps the page where it is, scrolled to its end",
    { tag: "@cross-browser-smoke" },
    async ({ context, page }) => {
      await serveImages(context);
      await openBlocks(page, ["text", "image"]);
      const block = blockGroup(page, "Image");
      await block.hover();
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight)
      );
      const scrolled = await page.evaluate(() => window.scrollY);
      expect(scrolled).toBeGreaterThan(0);
      const start = await boxOf(block.getByTestId("drag-handle"));

      await page.mouse.move(start.x + 8, start.y + 12);
      await page.mouse.down();
      await page.mouse.move(start.x + 16, start.y + 20, { steps: 2 });
      await settle(page);

      await expect(page.evaluate(() => window.scrollY)).resolves.toBe(scrolled);
      await page.mouse.up();
    }
  );

  test(
    "the indicator shows the position between two Blocks",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two", "Three"], ["Four"]]]);
      await pickUp(page, handleOf(page, "Four"));
      const two = await boxOf(blockWith(page, "Two"));
      const left = await boxOf(column(page, 0, 0));

      await moveTo(page, await topOf(blockWith(page, "Two")));
      const before = await indicatorBox(page);
      expect(before.y + before.height / 2).toBeCloseTo(two.y, 0);
      expect(before.x).toBeCloseTo(left.x, 0);
      expect(before.width).toBeCloseTo(left.width, 0);

      await moveTo(page, await bottomOf(blockWith(page, "Two")));
      const after = await indicatorBox(page);
      expect(after.y + after.height / 2).toBeCloseTo(two.y + two.height, 0);
      // The Column it would land in is highlighted, and no other.
      await expect(canvas(page).getByTestId("email")).toHaveAttribute(
        "data-dragging"
      );
      await expect(column(page, 0, 0)).toHaveAttribute("data-drop-target");
      await expect(column(page, 0, 1)).not.toHaveAttribute("data-drop-target");

      await letGo(page);
      expect(await structure(page)).toStrictEqual([
        [["One", "Two", "Four", "Three"], []],
      ]);
      await expect(canvas(page).locator("[data-drop-target]")).toHaveCount(0);
      await expect(canvas(page).getByTestId("email")).not.toHaveAttribute(
        "data-dragging"
      );
    }
  );

  test(
    "on a page that scales the editor, the indicator is where the drop lands, as wide as its Column",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"], ["Three"]]]);
      await scaleCanvas(page);
      await pickUp(page, handleOf(page, "Three"));
      const two = await boxOf(blockWith(page, "Two"));
      const left = await boxOf(column(page, 0, 0));

      await moveTo(page, await topOf(blockWith(page, "Two")));

      const box = await indicatorBox(page);
      expect(box.y + box.height / 2).toBeCloseTo(two.y, 0);
      expect(box.x).toBeCloseTo(left.x, 0);
      expect(box.width).toBeCloseTo(left.width, 0);
      await letGo(page);
      expect(await structure(page)).toStrictEqual([
        [["One", "Three", "Two"], []],
      ]);
    }
  );
});

test.describe("dropping outside any Row", () => {
  test("below the email spans the email with its indicator and adds a Row at the end, as one change", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]], [["Three"]]]);
    const expectChanges = await changesSince(page);
    const { height, width, x, y } = await boxOf(
      canvas(page).getByTestId("row").last()
    );

    await pickUp(page, handleOf(page, "Two"));
    await moveTo(page, {
      x: x + width / 2,
      y: y + height + 30,
    });
    const box = await indicatorBox(page);
    expect(box.y + box.height / 2).toBeCloseTo(y + height, 0);
    expect(box.x).toBeCloseTo(x, 0);
    expect(box.width).toBeCloseTo(width, 0);
    await letGo(page);

    expect(await structure(page)).toStrictEqual([
      [["One"]],
      [["Three"]],
      [["Two"]],
    ]);
    const { rows } = await currentValue(page);
    expect(rows[2]?.columns.map(({ width: w }) => w)).toStrictEqual([100]);
    await expectChanges(1);
  });

  test("beside the first Row, above its middle, adds a Row at the start", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]]]);
    const row = await boxOf(canvas(page).getByTestId("row").first());

    // In the gutter beside the email, near the Row's top.
    await drag(page, handleOf(page, "Two"), {
      x: row.x + row.width + 20,
      y: row.y + 4,
    });

    expect(await structure(page)).toStrictEqual([[["Two"]], [["One"]]]);
  });
});

test.describe("letting go far from the editor", () => {
  test(
    "a release the window missed ends the drag",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[["One", "Two"]]]);
      const lastPointer = await watchPointer(page);
      await pickUp(page, handleOf(page, "One"));
      await moveTo(page, await bottomOf(blockWith(page, "Two")));

      // As the next move would be after a release outside the window.
      await page.evaluate(
        (pointerId) => {
          window.dispatchEvent(
            new PointerEvent("pointermove", { buttons: 0, pointerId })
          );
        },
        await lastPointer()
      );

      await expect(dragMarks(page)).toHaveCount(0);
      await letGo(page);
      expect(await structure(page)).toStrictEqual([[["One", "Two"]]]);
    }
  );
});

test.describe("a file dropped doesn't open in the page", () => {
  test("on the email", { tag: "@cross-browser-smoke" }, async ({ page }) => {
    await openBlocks(page, ["text"]);

    await expect(dropFileOn(blockGroup(page, "Text"))).resolves.toBe("refused");
  });

  test(
    "on the email in Check",
    { tag: "@cross-browser" },
    async ({ browserName, page }) => {
      test.skip(
        browserName === "webkit",
        "WebKit runs no listener in a document whose scripts are off"
      );
      await page.goto("/");
      await openCheck(page);
      const email = inboxEmail(page);
      await expect(email).toContainText("Hello");

      // From inside the email's own document, where a real drop over it goes.
      await expect(dropFileOn(email)).resolves.toBe("refused");
    }
  );
});

test(
  "text dragged within a Block's text still moves",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openEmail(page, [[["One Two"]]]);
    const words = textBlock(page).getByText("One Two");
    await words.dblclick({ position: { x: 4, y: 8 } });
    // ProseMirror learns of the selection a moment later.
    await settle(page);

    // The selected first word goes after the second, as the browser sends a drag
    // of selected text.
    await words.evaluate((line) => {
      const text = line.firstChild;
      if (!text) {
        throw new Error("The line has no text");
      }
      /** Halfway along the character at `offset`. */
      const pointAt = (offset: number) => {
        const range = document.createRange();
        range.setStart(text, offset);
        range.setEnd(text, offset + 1);
        const { height, left, top, width } = range.getBoundingClientRect();
        return { clientX: left + width / 2, clientY: top + height / 2 };
      };
      const inOne = pointAt(1);
      const afterTwo = { ...pointAt(6), clientX: pointAt(6).clientX + 20 };
      const dataTransfer = new DataTransfer();
      const events = [
        ["dragstart", inOne],
        ["dragover", afterTwo],
        ["drop", afterTwo],
        ["dragend", afterTwo],
      ] as const;
      for (const [type, point] of events) {
        line.dispatchEvent(
          new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            dataTransfer,
            ...point,
          })
        );
      }
    });

    await expect(textBlock(page)).toHaveText(/^ ?TwoOne ?$/u);
  }
);

test.describe("dragging from the Add panel", () => {
  test("leaves the tile in place, selects the new Block ready to type in, and a click still adds one", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await openAddPanel(page);
    const tileInPanel = async () => {
      const [tile, panel] = await Promise.all([
        boxOf(palette(page, "Text")),
        boxOf(canvas(page).getByTestId("add-panel")),
      ]);
      return {
        height: tile.height,
        width: tile.width,
        x: Math.round(tile.x - panel.x),
        y: Math.round(tile.y - panel.y),
      };
    };
    const before = await tileInPanel();

    await pickUp(page, palette(page, "Text"));
    await moveTo(page, await bottomOf(blockWith(page, "One")));
    await expect(palette(page, "Text")).toBeVisible();
    await letGo(page);

    expect(await tileInPanel()).toStrictEqual(before);
    await expect(dragMarks(page)).toHaveCount(0);

    await page.keyboard.type("Typed");
    await expect(textBlock(page).nth(1)).toHaveText("Typed");
    expect(await structure(page)).toStrictEqual([[["One", "Typed"]]]);

    await addBlock(page, "Text");
    expect(await structure(page)).toStrictEqual([[["One", "Typed", ""]]]);
  });

  test("into an email with no Rows", async ({ page }) => {
    await openEmail(page, [[["One"]]]);
    await deleteRow(page, 1);
    await expect(textBlock(page)).toHaveCount(0);
    await openAddPanel(page);
    const email = await boxOf(canvas(page).getByTestId("email"));

    await drag(page, palette(page, "Text"), {
      x: email.x + 300,
      y: email.y + 20,
    });

    expect(await structure(page)).toStrictEqual([[[""]]]);
    await undoByKey(page);
    expect(await structure(page)).toStrictEqual([]);
  });

  test("let go back on the Add panel, adds nothing and leaves the text cursor", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]]]);
    await openAddPanel(page);
    await putCursorAfterTwo(page);
    const start = await centerOf(palette(page, "Text"));

    await pickUp(page, palette(page, "Text"));
    await moveTo(page, start);
    await expect(dropIndicator(page)).toBeHidden();
    await letGo(page);
    await page.keyboard.type("B");

    expect(await structure(page)).toStrictEqual([[["One", "TwoAB"]]]);
  });

  test("a click still adds a Block, however long the press", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await openAddPanel(page);
    const { x, y } = await centerOf(palette(page, "Text"));

    await page.clock.install();

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.clock.runFor(1000);
    await page.mouse.up();

    expect(await structure(page)).toStrictEqual([[["One", ""]]]);
  });
});

test.describe("text after a move", () => {
  test("includes what was typed just before, and the moved Block can be clicked and edited", async ({
    page,
  }) => {
    await openEmail(page, [[["One"], ["Two"]]]);
    await textOf(page, "One").click();
    await moveCursorToLineEnd(page);
    await page.keyboard.type(" more");

    await drag(
      page,
      handleOf(page, "One more"),
      await topOf(blockWith(page, "Two"))
    );
    expect(await structure(page)).toStrictEqual([[[], ["One more", "Two"]]]);

    // Where its text starts, as the moved Block's format bar covers its top end.
    await textOf(page, "Two").click({ position: { x: 24, y: 8 } });
    await textOf(page, "One more").click();
    await moveCursorToLineEnd(page);
    await page.keyboard.type("!");

    expect(await structure(page)).toStrictEqual([[[], ["One more!", "Two"]]]);
  });
});

test.describe("undo", () => {
  test("works after pressing a handle with no focus in the editor", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]]]);
    await drag(
      page,
      handleOf(page, "One"),
      await bottomOf(blockWith(page, "Two"))
    );
    await page.getByTestId("host-paragraph").click();
    const { x, y } = await centerOf(handleOf(page, "Two"));

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.up();
    await undoByKey(page);

    expect(await structure(page)).toStrictEqual([[["One", "Two"]]]);
  });
});

test.describe("auto-scrolling", () => {
  const manyBlocks = Array.from({ length: 30 }, (_, index) => `Block ${index}`);

  // A window shorter than the email. The pointer goes to its middle across,
  // 640px, and to 10px from its top or bottom, inside the 60px where a drag
  // scrolls.
  test.use({ viewport: { height: 600, width: 1280 } });

  test("picking up a Block near the top of the window doesn't scroll the page", async ({
    page,
  }) => {
    await openEmail(page, [[manyBlocks]]);
    const handle = handleOf(page, "Block 10");
    await blockWith(page, "Block 10").scrollIntoViewIfNeeded();
    await handle.hover();
    // Its handle 100px from the top: below the sticky bars, inside the old
    // 20% zone (120px in a 600px window) and outside the 60px auto-scroll edge.
    const { y } = await centerOf(handle);
    await page.evaluate((by) => window.scrollBy(0, by), y - 100);
    await handle.hover();
    const before = await scrollTop(page);

    await pickUp(page, handle);
    await expect(dragMarks(page)).toHaveCount(2);
    await settle(page);
    await settle(page);

    expect(await scrollTop(page)).toBe(before);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });

  // The other tests have the container as the editor's parent.
  test(
    "a container in another component's shadow root, around its slot, scrolls",
    { tag: "@cross-browser-smoke" },
    async ({ page }) => {
      await openEmail(page, [[manyBlocks]]);
      await canvas(page).evaluate((element) => {
        const wrapper = document.createElement("div");
        wrapper.attachShadow({ mode: "open" }).innerHTML =
          '<section data-testid="scroller" style="height: 400px; overflow: auto; position: fixed; top: 0; left: 0; width: 800px; background: white; z-index: 10"><slot></slot></section>';
        element.replaceWith(wrapper);
        wrapper.append(element);
      });
      await expect(textBlock(page).first()).toBeVisible();
      const containerTop = () =>
        page.getByTestId("scroller").evaluate((scroller) => scroller.scrollTop);
      const handle = handleOf(page, "Block 1");
      await handle.hover();

      await pickUp(page, handle);
      await page.mouse.move(400, 395, { steps: 8 });

      await expect.poll(containerTop).toBeGreaterThan(100);
      await page.keyboard.press("Escape");
      await page.mouse.up();
    }
  );

  test("a container scrolls sideways when allowed, and never scrolls a hidden axis", async ({
    page,
  }) => {
    // Tall enough to scroll up and down too.
    await openEmail(page, [[manyBlocks]]);
    const scroller = await inScroller(page, {
      editorWidth: 1400,
      height: 500,
      sideways: "auto",
      width: 600,
    });
    const scrolled = () =>
      scroller.evaluate(({ scrollLeft, scrollTop: top }) => ({
        left: scrollLeft,
        top,
      }));
    const handle = handleOf(page, "Block 0");
    await handle.hover();

    await pickUp(page, handle);
    await page.mouse.move(595, 250, { steps: 8 });
    await expect
      .poll(async () => {
        const { left } = await scrolled();
        return left;
      })
      .toBeGreaterThan(100);
    await page.keyboard.press("Escape");
    await page.mouse.up();

    // Hiding sideways overflow stops horizontal scrolling while keeping vertical scrolling.
    await scroller.evaluate((element) => {
      element.style.overflowX = "hidden";
      element.scrollLeft = 0;
    });
    await handle.hover();
    await pickUp(page, handle);
    await page.mouse.move(595, 250, { steps: 8 });
    await settle(page);
    await settle(page);

    const sideways = await scrolled();
    expect(sideways.left).toBe(0);

    await page.mouse.move(300, 495, { steps: 8 });
    await expect
      .poll(async () => {
        const { top } = await scrolled();
        return top;
      })
      .toBeGreaterThan(100);
    const downwards = await scrolled();
    expect(downwards.left).toBe(0);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });

  test("the page scrolls once a container can't go further", async ({
    page,
  }) => {
    await openEmail(page, [[manyBlocks]]);
    await page.evaluate(() => {
      // Taller than the window, whatever else the page has.
      document.body.style.minHeight = "300vh";
    });
    const scroller = await inScroller(page, { height: 500, width: 800 });
    const containerTop = () =>
      scroller.evaluate((element) => element.scrollTop);
    await scroller.evaluate((element) => {
      element.scrollTo(0, element.scrollHeight);
    });
    const end = await containerTop();
    expect(end).toBeGreaterThan(0);
    const handle = handleOf(page, "Block 29");
    await handle.hover();
    const before = await scrollTop(page);

    await pickUp(page, handle);
    // Below the container, 640px across and 10px from the window's bottom.
    await page.mouse.move(640, 590, { steps: 8 });

    await expect.poll(() => scrollTop(page)).toBeGreaterThan(before + 100);
    expect(await containerTop()).toBe(end);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });

  test("letting go below a scrolling container, over what it hides, moves nothing", async ({
    page,
  }) => {
    await openEmail(page, [[manyBlocks]]);
    await inScroller(page, { height: 300, width: 800 });
    const expectChanges = await changesSince(page);
    const handle = handleOf(page, "Block 0");
    await handle.hover();

    await pickUp(page, handle);
    await moveTo(page, { x: 400, y: 360 });
    await letGo(page);

    const after = await structure(page);
    expect(after.flat().flat()).toStrictEqual(manyBlocks);
    await expectChanges(0);
  });

  test(
    "the page scrolls down near its bottom edge with the indicator keeping up, and scrolls up near its top edge",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[manyBlocks]]);
      await page.evaluate(() => {
        const editor = document.querySelector("mailquilt-editor");
        window.scrollTo(0, (editor?.getBoundingClientRect().top ?? 0) + 40);
      });
      const handle = handleOf(page, "Block 1");
      await handle.hover();
      const before = await scrollTop(page);

      await pickUp(page, handle);
      await page.mouse.move(640, 590, { steps: 8 });
      // Read in the page, as a slow browser can scroll to the email's end between
      // one call from the test and the next, which leaves the pointer past it.
      // Each frame scrolls and then moves the indicator, so the two agree.
      const found = await page.waitForFunction(
        (start) =>
          (document.scrollingElement?.scrollTop ?? 0) > start + 300 && {
            top: document
              .querySelector("mailquilt-editor")
              ?.shadowRoot?.querySelector('[data-testid="drop-indicator"]')
              ?.getBoundingClientRect().top,
          },
        before,
        { polling: "raf" }
      );
      const { top } = (await found.jsonValue()) as { top?: number };
      expect(Math.abs((top ?? Number.POSITIVE_INFINITY) - 590)).toBeLessThan(
        60
      );

      await letGo(page);
      const after = await structure(page);
      const flat = after.flat().flat();
      expect(flat.indexOf("Block 1")).toBeGreaterThan(1);
      expect(flat).toHaveLength(manyBlocks.length);

      // Dragging near the top edge scrolls back up.
      const bottomBlock = blockWith(page, "Block 29");
      await bottomBlock.scrollIntoViewIfNeeded();
      const bottomHandle = handleOf(page, "Block 29");
      await bottomHandle.hover();
      const beforeUp = await scrollTop(page);

      await pickUp(page, bottomHandle);
      await page.mouse.move(640, 10, { steps: 8 });

      await expect.poll(() => scrollTop(page)).toBeLessThan(beforeUp - 100);
      await page.keyboard.press("Escape");
      await page.mouse.up();
    }
  );

  test(
    "when html hides overflow and body scrolls, dragging near body's bottom edge auto-scrolls body",
    { tag: "@cross-browser" },
    async ({ page }) => {
      await openEmail(page, [[manyBlocks]]);
      await page.addStyleTag({
        content:
          "html { height: 100%; overflow: hidden; } body { height: 100vh; margin: 0; overflow: auto; }",
      });
      const handle = handleOf(page, "Block 1");
      await handle.hover();
      const before = await page.evaluate(() => document.body.scrollTop);

      await pickUp(page, handle);
      await page.mouse.move(640, 590, { steps: 8 });
      await expect
        .poll(() => page.evaluate(() => document.body.scrollTop))
        .toBeGreaterThan(before + 100);

      await page.keyboard.press("Escape");
      await page.mouse.up();
    }
  );
});

test.describe("a Block that's removed or replaced", () => {
  test("clearing the email or removing the editor during a drag ends it safely", async ({
    page,
  }) => {
    const errors = consoleErrors(page);
    await openEmail(page, [[["One", "Two"]]]);

    await pickUp(page, handleOf(page, "One"));
    await setValue(page, undefined);
    await settle(page);
    await letGo(page);
    expect(errors).toStrictEqual([]);

    await setValue(page, emailWith([[["Three", "Four"]]]));
    await expect(textBlock(page).first()).toBeVisible();
    await drag(
      page,
      handleOf(page, "Three"),
      await bottomOf(blockWith(page, "Four"))
    );
    expect(await structure(page)).toStrictEqual([[["Four", "Three"]]]);

    // Removing and re-appending the editor during a drag also cleans up safely.
    await pickUp(page, handleOf(page, "Four"));
    const removed = await canvas(page).evaluateHandle((element) => {
      const parent = element.parentElement;
      element.remove();
      return { element, parent };
    });
    await page.mouse.up();
    await removed.evaluate(({ element, parent }) => parent?.append(element));
    await expect(textBlock(page).first()).toBeVisible();
    await settle(page);
    expect(errors).toStrictEqual([]);

    await drag(
      page,
      handleOf(page, "Four"),
      await bottomOf(blockWith(page, "Three"))
    );
    expect(await structure(page)).toStrictEqual([[["Three", "Four"]]]);
  });

  test("a Column that undo brings back during a drag takes the drop", async ({
    page,
  }) => {
    await openEmail(page, [[["One"], ["Two"]]]);
    await chooseLayout(page, 1, "100");
    expect(await structure(page)).toStrictEqual([[["One", "Two"]]]);

    await pickUp(page, handleOf(page, "One"));
    await undoByKey(page);
    await settle(page);
    await moveTo(page, await bottomOf(blockWith(page, "Two")));
    await letGo(page);

    expect(await structure(page)).toStrictEqual([[[], ["Two", "One"]]]);
  });

  test("undoing during a drag ends it where undo left things", async ({
    page,
  }) => {
    const errors = consoleErrors(page);
    await openEmail(page, [[["One"], ["Two"]]]);
    await drag(
      page,
      handleOf(page, "One"),
      await bottomOf(blockWith(page, "Two"))
    );

    await pickUp(page, handleOf(page, "One"));
    await moveTo(page, await topOf(blockWith(page, "Two")));
    await undoByKey(page);
    await settle(page);
    // The undo made the Block anew, so the drag of the old one is over.
    await expect(dragMarks(page)).toHaveCount(0);
    await expect(dropIndicator(page)).toBeHidden();
    await letGo(page);

    expect(await structure(page)).toStrictEqual([[["One"], ["Two"]]]);
    expect(errors).toStrictEqual([]);
    await drag(
      page,
      handleOf(page, "One"),
      await bottomOf(blockWith(page, "Two"))
    );
    expect(await structure(page)).toStrictEqual([[[], ["Two", "One"]]]);
  });
});

/** A finger that presses at `from`, moves to `to` and lifts. */
const touchDrag = async (page: Page, from: Point, to: Point) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", {
    touchPoints: [from],
    type: "touchStart",
  });
  await settle(page);
  const steps = 12;
  for (let step = 1; step <= steps; step += 1) {
    await session.send("Input.dispatchTouchEvent", {
      touchPoints: [
        {
          x: from.x + ((to.x - from.x) * step) / steps,
          y: from.y + ((to.y - from.y) * step) / steps,
        },
      ],
      type: "touchMove",
    });
  }
  await settle(page);
  await session.send("Input.dispatchTouchEvent", {
    touchPoints: [],
    type: "touchEnd",
  });
};

test.describe("on a touch screen", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Only Chromium's DevTools protocol can send a touch that moves"
  );
  test.use({ hasTouch: true, isMobile: true });

  test("a Block's handle drags it, and the page doesn't scroll", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two", "Three", "Four"]]]);
    // A phone shows the whole test page, so this gives it room to scroll.
    await page.evaluate(() => {
      const below = document.createElement("section");
      below.style.height = "20000px";
      document.body.append(below);
    });
    const before = await scrollTop(page);

    // Straight up and far, as that would scroll the page down. A move mostly
    // sideways would be read as one, which the page can't scroll for. Slight
    // horizontal nudge lands inside the Column past the outer-margin handle.
    const from = await centerOf(handleOf(page, "Four"));
    const one = await boxOf(blockWith(page, "One"));
    await touchDrag(page, from, {
      x: one.x + one.width / 4,
      y: one.y + one.height / 4,
    });

    expect(await structure(page)).toStrictEqual([
      [["Four", "One", "Two", "Three"]],
    ]);
    expect(await scrollTop(page)).toBe(before);
    await expect(dragMarks(page)).toHaveCount(0);
  });

  test("a tile in the Add panel swiped up scrolls the panel, and adds nothing", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 300, width: 1280 });
    await openEmail(page, [[["One"]]]);
    await openAddPanel(page);
    const tile = palette(page, "Image");
    await tile.scrollIntoViewIfNeeded();
    /** How far the nearest container that can scroll is scrolled. */
    const scrolled = () =>
      tile.evaluate((element) => {
        let container = element.parentElement;
        while (container && container.scrollHeight <= container.clientHeight) {
          container = container.parentElement;
        }
        return container?.scrollTop;
      });
    const before = await scrolled();

    const from = await centerOf(tile);
    await touchDrag(page, from, { x: from.x, y: from.y - 120 });

    await expect.poll(scrolled).toBeGreaterThan(before ?? 0);
    expect(await structure(page)).toStrictEqual([[["One"]]]);
  });

  test("a tile in the Add panel drags a new Block in", async ({ page }) => {
    await openEmail(page, [[["One"]]]);
    await openAddPanel(page);

    await touchDrag(
      page,
      await centerOf(palette(page, "Text")),
      await bottomOf(blockWith(page, "One"))
    );

    expect(await structure(page)).toStrictEqual([[["One", ""]]]);
  });
});
