import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addBlock,
  announcement,
  blockGroup,
  blockProps,
  blockTypes,
  blockWith,
  bottomOf,
  boxOf,
  canvas,
  centerOf,
  change,
  changesSince,
  dropFileOn,
  dropFilesAt,
  dropIndicator,
  field,
  formatBar,
  formatButton,
  imageOf,
  linkUrlField,
  selectionBar,
  setting,
  openBlocks,
  openEmail,
  checkPanel,
  openCheck,
  redo,
  serveImages,
  settle,
  TALL_VIEWPORT,
  test,
  textOf,
  topOf,
  undo,
} from "./helpers.js";

const PHOTO = "https://cdn.example/photo.png";
const UPLOADED = "https://cdn.example/uploaded.png";

test.beforeEach(({ context, page }) => {
  // Playwright stops intercepting file choosers when its last listener goes,
  // and Firefox can then miss the chooser of a later pick in the same test.
  page.on("filechooser", () => null);
  return serveImages(context);
});

test.use({ viewport: TALL_VIEWPORT });

declare global {
  interface Window {
    disconnectChanges?: number;
    /** Each call to the test's `uploadImage`, which waits for the test. */
    uploads?: {
      name: string;
      type: string;
      signal: AbortSignal;
      resolve: (result: { url: string }) => void;
      reject: (reason?: unknown) => void;
    }[];
  }
}

/** Gives the editor an `uploadImage` that waits until the test settles it. */
const giveUploadImage = (page: Page) =>
  canvas(page).evaluate((element) => {
    const uploads: NonNullable<Window["uploads"]> = [];
    window.uploads = uploads;
    (element as MailquiltEditor).uploadImage = (file, { signal }) =>
      // oxlint-disable-next-line promise/avoid-new -- The test settles each upload.
      new Promise((resolve, reject) => {
        uploads.push({
          name: file.name,
          reject,
          resolve,
          signal,
          type: file.type,
        });
      });
  });

/** The Selection bar's Upload, or Replace once the Image has one. */
const uploadButton = (page: Page) =>
  selectionBar(page).getByRole("button", { name: /^(?:Upload|Replace)$/u });

/** Picks a file with the Selection bar's Upload or Replace. */
const pickFile = async (
  page: Page,
  name = "photo.png",
  mimeType = "image/png"
) => {
  const choosing = page.waitForEvent("filechooser");
  await uploadButton(page).click();
  const chooser = await choosing;
  await chooser.setFiles({ buffer: Buffer.from("x"), mimeType, name });
};

/** The calls the Host app's `uploadImage` has had, by file name and type. */
const uploadCalls = (page: Page) =>
  page.evaluate(() =>
    (window.uploads ?? []).map(({ name, type }) => ({ name, type }))
  );

/** An Image Block, selected, with its settings showing. */
const openImage = async (page: Page) => {
  await openBlocks(page, ["image"]);
  await blockGroup(page, "Image").focus();
};

/** Why the last upload failed, under the Selection bar's Upload, or else "". */
const uploadError = async (page: Page) => {
  const error = selectionBar(page).getByTestId("upload-error");
  if ((await error.count()) === 0) {
    return "";
  }
  const words = await error.textContent();
  return (words ?? "").trim();
};

test.describe("uploading an image from the Image settings", () => {
  test("isn't offered until the Host app gives uploadImage", async ({
    page,
  }) => {
    await openImage(page);

    await expect(await setting(page, "Image URL")).toBeVisible();
    await expect(uploadButton(page)).toHaveCount(0);

    await giveUploadImage(page);

    await expect(uploadButton(page)).toBeVisible();
  });

  test("with no image yet, the bar's Image URL says it's the other way, only after Upload", async ({
    page,
  }) => {
    await openEmail(page, [[["A"]]]);
    await addBlock(page, "Image");
    const url = field(page, "Image URL");
    await expect(url).toHaveAttribute("placeholder", "Paste an image URL");

    await giveUploadImage(page);

    await expect(url).toHaveAttribute("placeholder", "Or paste an image URL");
  });

  test("calls the Host app's latest uploadImage, which a re-render may replace", async ({
    page,
  }) => {
    await openImage(page);
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).uploadImage = () =>
        Promise.resolve({ url: "https://cdn.example/old.png" });
    });
    await expect(uploadButton(page)).toBeVisible();
    await giveUploadImage(page);

    await pickFile(page);

    await expect
      .poll(() => uploadCalls(page))
      .toEqual([{ name: "photo.png", type: "image/png" }]);
  });

  test("refuses a file that isn't a PNG, JPEG or GIF before the Host app has it", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);

    await pickFile(page, "logo.svg", "image/svg+xml");

    await expect
      .poll(() => uploadError(page))
      .toBe("Use a PNG, JPEG or GIF image.");
    await expect(announcement(page)).toHaveText(
      "Use a PNG, JPEG or GIF image."
    );
    await expect(uploadCalls(page)).resolves.toEqual([]);
    await expect(imageOf(page)).toHaveAttribute("src", PHOTO);
  });

  test("says why the editor refused a file in the Host app's words, as strings changes", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);
    await pickFile(page, "logo.svg", "image/svg+xml");
    await expect
      .poll(() => uploadError(page))
      .toBe("Use a PNG, JPEG or GIF image.");

    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = {
        "upload.wrongType": "Utilisez une image PNG, JPEG ou GIF.",
      };
    });

    await expect
      .poll(() => uploadError(page))
      .toBe("Utilisez une image PNG, JPEG ou GIF.");
  });

  test("refusing a file leaves the upload already running", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);
    await pickFile(page);

    await pickFile(page, "logo.svg", "image/svg+xml");
    await settle(page);
    expect(await uploadError(page)).toBe("");
    await page.evaluate(
      (url) => window.uploads?.[0]?.resolve({ url }),
      UPLOADED
    );

    await expect(imageOf(page)).toHaveAttribute("src", UPLOADED);
    await expect.poll(() => uploadError(page)).toBe("");
  });

  test("says why the Host app's upload failed, until the URL changes", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);
    const changes = await changesSince(page);

    await pickFile(page, "big.jpg", "image/jpeg");
    await page.evaluate(() =>
      window.uploads?.[0]?.reject(new Error("Images can be up to 5 MB."))
    );

    await expect
      .poll(() => uploadError(page))
      .toBe("Images can be up to 5 MB.");
    await expect(announcement(page)).toHaveText("Images can be up to 5 MB.");
    await expect(imageOf(page)).toHaveAttribute("src", PHOTO);
    await changes(0);

    await change(await setting(page, "Image URL"), UPLOADED);

    await expect.poll(() => uploadError(page)).toBe("");
  });

  test("says the image couldn't be uploaded when the Host app gives no reason", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);

    await pickFile(page);
    await page.evaluate(() => window.uploads?.[0]?.reject());

    await expect
      .poll(() => uploadError(page))
      .toBe("The image couldn't be uploaded.");
  });

  test("fails with a URL the Image URL refuses", async ({ page }) => {
    await openImage(page);
    await giveUploadImage(page);

    await pickFile(page);
    await page.evaluate(() =>
      // oxlint-disable-next-line no-script-url -- What's being refused.
      window.uploads?.[0]?.resolve({ url: "javascript:alert(1)" })
    );

    await expect
      .poll(() => uploadError(page))
      .toContain("Use a URL that starts with https: or http:");
    await expect(blockProps(page)).resolves.toEqual({ src: PHOTO });
  });

  test("shows the uploaded URL in place of a refused one typed before", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);
    // oxlint-disable-next-line no-script-url -- What's being refused.
    await change(await setting(page, "Image URL"), "javascript:alert(1)");
    await expect(await setting(page, "Image URL")).toHaveAttribute(
      "aria-invalid",
      "true"
    );

    await pickFile(page);
    await page.evaluate(
      (url) => window.uploads?.[0]?.resolve({ url }),
      UPLOADED
    );

    await expect(await setting(page, "Image URL")).toHaveValue(UPLOADED);
    await expect(await setting(page, "Image URL")).toHaveAttribute(
      "aria-invalid",
      "false"
    );
  });

  test("shows an image that couldn't load before, once it's uploaded to the same URL", async ({
    context,
    page,
  }) => {
    const missing = "https://cdn.example/missing.png";
    await context.route(missing, (route) => route.abort());
    await openImage(page);
    await giveUploadImage(page);
    await change(await setting(page, "Image URL"), missing);
    await expect(blockGroup(page, "Image")).toContainText(
      `Couldn't load ${missing}`
    );

    await context.unroute(missing);
    await pickFile(page);
    await page.evaluate(
      (url) => window.uploads?.[0]?.resolve({ url }),
      missing
    );

    await expect(imageOf(page)).toHaveAttribute("src", missing);
  });

  test("is aborted when its Block is deleted, and what it gives is dropped", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);
    await pickFile(page);
    await expect.poll(() => uploadCalls(page)).toHaveLength(1);
    const changes = await changesSince(page);

    await blockGroup(page, "Image").focus();
    await page.keyboard.press("Delete");

    await expect
      .poll(() => page.evaluate(() => window.uploads?.[0]?.signal.aborted))
      .toBe(true);

    await page.evaluate(
      (url) => window.uploads?.[0]?.resolve({ url }),
      UPLOADED
    );
    await settle(page);

    await expect(announcement(page)).toHaveText("Block deleted.");
    await changes(1);
  });

  test("sets the Block's image in one change and one undo step", async ({
    page,
  }) => {
    await openImage(page);
    await giveUploadImage(page);
    const changes = await changesSince(page);

    await pickFile(page);

    await expect
      .poll(() => uploadCalls(page))
      .toEqual([{ name: "photo.png", type: "image/png" }]);
    await expect(blockGroup(page, "Image")).toContainText("Uploading…");
    await expect(announcement(page)).toHaveText("Uploading image.");
    await expect(imageOf(page)).toHaveCount(0);

    await page.evaluate(
      (url) => window.uploads?.[0]?.resolve({ url }),
      UPLOADED
    );

    await expect(imageOf(page)).toHaveAttribute("src", UPLOADED);
    await expect(announcement(page)).toHaveText("Image uploaded.");
    await expect(await setting(page, "Image URL")).toHaveValue(UPLOADED);
    await expect(await setting(page, "Image URL")).toBeEditable();
    await changes(1);

    await undo(page);

    await expect(blockProps(page)).resolves.toEqual({ src: PHOTO });
  });
});

test.describe("dropping image files", () => {
  test("a PNG dropped on an Image Block uploads and sets its image, and other files are refused by name", async ({
    page,
  }) => {
    await openBlocks(page, ["text", "image"]);
    await giveUploadImage(page);

    await expect(
      dropFilesAt(page, await centerOf(blockGroup(page, "Image")), [
        { name: "notes.pdf", type: "application/pdf" },
        { name: "photo.png", type: "image/png" },
      ])
    ).resolves.toBe("taken");

    await expect
      .poll(() => uploadCalls(page))
      .toEqual([{ name: "photo.png", type: "image/png" }]);
    await expect(blockGroup(page, "Image")).toContainText("Uploading…");
    await expect(blockGroup(page, "Image")).toHaveAttribute(
      "aria-current",
      "true"
    );

    await expect(announcement(page)).toContainText(
      "notes.pdf: Use a PNG, JPEG or GIF image."
    );
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "notes.pdf: Use a PNG, JPEG or GIF image."
    );

    await page.evaluate(
      (url) => window.uploads?.[0]?.resolve({ url }),
      UPLOADED
    );

    await expect(imageOf(page)).toHaveAttribute("src", UPLOADED);
    await expect(blockTypes(page)).resolves.toEqual(["text", "image"]);
    // Companion upload completing must not dismiss the refused-file notice.
    await expect(notice).toBeVisible();

    await notice.getByRole("button", { exact: true, name: "Close" }).click();
    await expect(notice).toHaveCount(0);

    // Alone, the file is refused by the Block, and still by its name.
    await blockGroup(page, "Image").scrollIntoViewIfNeeded();
    await dropFilesAt(page, await centerOf(blockGroup(page, "Image")), [
      { name: "logo.svg", type: "image/svg+xml" },
    ]);

    await expect(announcement(page)).toHaveText(
      "logo.svg: Use a PNG, JPEG or GIF image."
    );
    await expect
      .poll(() => uploadError(page))
      .toBe("Use a PNG, JPEG or GIF image.");
  });

  test("files dropped in a Column each add an Image Block where they land, in order, and the last is selected", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]]]);
    await giveUploadImage(page);
    const two = await boxOf(blockWith(page, "Two"));
    const point = await topOf(blockWith(page, "Two"));
    const files = [
      { name: "first.png", type: "image/png" },
      { name: "second.gif", type: "image/gif" },
    ];

    await expect(
      dropFilesAt(page, point, files, { drop: false })
    ).resolves.toBe("allowed");

    await expect(dropIndicator(page)).toBeVisible();
    const line = await boxOf(dropIndicator(page));
    expect(line.y + line.height / 2).toBeCloseTo(two.y, 0);

    await expect(dropFilesAt(page, point, files)).resolves.toBe("taken");

    await expect(dropIndicator(page)).toBeHidden();
    await expect(blockTypes(page)).resolves.toEqual([
      "text",
      "image",
      "image",
      "text",
    ]);
    await expect
      .poll(() => uploadCalls(page))
      .toEqual([
        { name: "first.png", type: "image/png" },
        { name: "second.gif", type: "image/gif" },
      ]);
    const first = blockGroup(page, "Image").first();
    const second = blockGroup(page, "Image").nth(1);
    await expect(second).toHaveAttribute("aria-current", "true");

    // Each uploads on its own.
    await page.evaluate(
      (url) => window.uploads?.[1]?.resolve({ url }),
      UPLOADED
    );

    await expect(second.locator("img")).toHaveAttribute("src", UPLOADED);
    await expect(first).toContainText("Uploading…");
  });

  test("files dropped on a floating panel over the Canvas add nothing behind it", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 920 });
    await openEmail(page, [[["One", "Two", "Three"]]]);
    await giveUploadImage(page);
    await blockWith(page, "One").focus();
    await canvas(page).getByTestId("inspector-fab").click();
    const panel = canvas(page).getByTestId("more-panel");
    await expect(panel).toBeVisible();
    const { height, width, x, y } = await boxOf(panel);
    const point = { x: x + width / 2, y: y + Math.min(height - 8, 120) };

    await expect(dropFilesAt(page, point)).resolves.toBe("refused");
    await expect(uploadCalls(page)).resolves.toStrictEqual([]);
    await expect(blockTypes(page)).resolves.toEqual(["text", "text", "text"]);
  });

  test("files dropped outside any Column add their Image Blocks in a new Row", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await giveUploadImage(page);
    const email = await boxOf(canvas(page).getByTestId("email"));

    await dropFilesAt(
      page,
      { x: email.x + email.width / 2, y: email.y + email.height + 20 },
      [
        { name: "first.png", type: "image/png" },
        { name: "second.jpg", type: "image/jpeg" },
      ]
    );

    await expect(blockTypes(page, 1)).resolves.toEqual(["image", "image"]);
    await expect(blockTypes(page, 0)).resolves.toEqual(["text"]);
  });

  test("new Image Blocks whose uploads fail stay, empty, and each failure is heard with its file's name", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await giveUploadImage(page);

    await dropFilesAt(page, await bottomOf(blockWith(page, "One")), [
      { name: "big.png", type: "image/png" },
      // A name that ends another one.
      { name: "g.png", type: "image/png" },
    ]);
    await expect.poll(() => uploadCalls(page)).toHaveLength(2);
    // At once, as a Host app that checks each file's size itself fails them.
    await page.evaluate(() => {
      for (const upload of window.uploads ?? []) {
        upload.reject(new Error("Images can be up to 5 MB."));
      }
    });

    await expect(announcement(page)).toHaveText(
      "big.png: Images can be up to 5 MB. g.png: Images can be up to 5 MB."
    );
    await expect(blockGroup(page, "Image").nth(1)).toHaveAttribute(
      "aria-current",
      "true"
    );
    await expect(imageOf(page)).toHaveCount(0);
    await expect
      .poll(() => uploadError(page))
      .toBe("Images can be up to 5 MB.");
  });

  test("a file of another type dropped on the canvas adds no Block, and is refused by its name", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await giveUploadImage(page);

    await dropFilesAt(page, await bottomOf(blockWith(page, "One")), [
      { name: "photo.png", type: "image/png" },
      { name: "logo.svg", type: "image/svg+xml" },
      { name: "other.png", type: "image/png" },
    ]);

    // Each upload starting is said once.
    await expect(announcement(page)).toHaveText(
      "Uploading image. logo.svg: Use a PNG, JPEG or GIF image."
    );
    const notice = canvas(page).getByTestId("refusal-notice");
    await expect(notice).toContainText(
      "logo.svg: Use a PNG, JPEG or GIF image."
    );
    await expect(blockTypes(page)).resolves.toEqual(["text", "image", "image"]);
    await expect
      .poll(() => uploadCalls(page))
      .toEqual([
        { name: "photo.png", type: "image/png" },
        { name: "other.png", type: "image/png" },
      ]);

    // Stays visible after the parallel uploads finish, follows strings, and closes.
    await page.evaluate((url) => {
      for (const each of window.uploads ?? []) {
        each.resolve({ url });
      }
    }, UPLOADED);
    await expect(imageOf(page)).toHaveCount(2);
    for (const img of await imageOf(page).all()) {
      await expect(img).toHaveAttribute("src", UPLOADED);
    }
    await expect(notice).toContainText(
      "logo.svg: Use a PNG, JPEG or GIF image."
    );
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = {
        "upload.wrongType": "Not an image.",
      };
    });
    await expect(notice).toContainText("logo.svg: Not an image.");
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).strings = undefined;
    });
    // Subsequent accepted edit (undo) clears the drop refusal notice.
    await undo(page);
    await expect(notice).toHaveCount(0);
  });

  test("redo after undoing a new Image Block puts it back empty, without uploading again", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await giveUploadImage(page);
    await dropFilesAt(page, await bottomOf(blockWith(page, "One")));
    await expect.poll(() => uploadCalls(page)).toHaveLength(1);

    await undo(page);

    await expect(blockTypes(page)).resolves.toEqual(["text"]);
    await expect
      .poll(() => page.evaluate(() => window.uploads?.[0]?.signal.aborted))
      .toBe(true);

    await redo(page);

    await expect(blockTypes(page)).resolves.toEqual(["text", "image"]);
    await expect(blockGroup(page, "Image")).not.toContainText("Uploading…");
    await expect(uploadCalls(page)).resolves.toHaveLength(1);
  });

  test("a file dropped on Check is still refused", async ({ page }) => {
    await openEmail(page, [[["One"]]]);
    await giveUploadImage(page);
    await openCheck(page);

    await expect(dropFileOn(checkPanel(page))).resolves.toBe("refused");
  });

  test("a file dropped on the email in Style is refused", async ({ page }) => {
    await openBlocks(page, ["text", "image"]);
    await giveUploadImage(page);
    await canvas(page).getByRole("tab", { exact: true, name: "Style" }).click();

    await expect(
      dropFilesAt(page, await centerOf(blockGroup(page, "Text")))
    ).resolves.toBe("refused");
    await expect(
      dropFilesAt(page, await centerOf(blockGroup(page, "Image")))
    ).resolves.toBe("refused");
    await expect(uploadCalls(page)).resolves.toStrictEqual([]);
    await expect(blockTypes(page)).resolves.toStrictEqual(["text", "image"]);
  });

  test("a file dropped over the format bar or link field is refused", async ({
    page,
  }) => {
    await openEmail(page, [[["One"], ["Two"]]]);
    await giveUploadImage(page);
    await textOf(page, "One").click();
    const toolbar = formatBar(page);
    await expect(toolbar).toBeVisible();

    await expect(dropFilesAt(page, await centerOf(toolbar))).resolves.toBe(
      "refused"
    );

    await formatButton(page, "Link").click();
    const linkField = linkUrlField(page);
    await expect(linkField).toBeVisible();
    await expect(dropFilesAt(page, await centerOf(linkField))).resolves.toBe(
      "refused"
    );
    await expect(uploadCalls(page)).resolves.toStrictEqual([]);
    await expect(
      canvas(page).getByRole("group", { name: /^Text Block/u })
    ).toHaveCount(2);
  });

  test("internal child dragleave during a file drag keeps its scroll lookup and still uploads", async ({
    page,
  }) => {
    await openEmail(page, [[["One"]]]);
    await giveUploadImage(page);
    const point = await bottomOf(blockWith(page, "One"));

    const stats = await page.evaluate((pt) => {
      const host = document.querySelector<HTMLElement>("mailquilt-editor");
      if (!host?.shadowRoot) {
        throw new Error("No host");
      }
      const rootBlock = host.shadowRoot.querySelector(
        '[role="group"][aria-label^="Text Block"]'
      );
      const childText = rootBlock?.querySelector('[role="textbox"]');
      if (!(rootBlock && childText)) {
        throw new Error("No block/text");
      }
      const slotted = document.createElement("span");
      host.append(slotted);
      let internalLeavesReachedHost = 0;
      const onHostDragLeave = (event: DragEvent) => {
        if (event.relatedTarget === slotted) {
          internalLeavesReachedHost += 1;
        }
      };
      host.addEventListener("dragleave", onHostDragLeave, { capture: true });
      let docStyleReads = 0;
      const original = window.getComputedStyle.bind(window);
      window.getComputedStyle = (element, pseudo) => {
        if (element === host) {
          docStyleReads += 1;
        }
        return original(element, pseudo);
      };

      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(
        new File(["x"], "photo.png", { type: "image/png" })
      );
      const eventInit = (relatedTarget: EventTarget | null = null) => ({
        bubbles: true,
        cancelable: true,
        clientX: pt.x,
        clientY: pt.y,
        composed: true,
        dataTransfer,
        relatedTarget,
      });

      try {
        childText.dispatchEvent(new DragEvent("dragover", eventInit()));
        const afterFirst = docStyleReads;
        docStyleReads = 0;

        // Crossing from shadow DOM into a light-DOM child of host reaches onFileDrag,
        // where staysInside() keeps fileScroll.
        childText.dispatchEvent(new DragEvent("dragleave", eventInit(slotted)));
        rootBlock.dispatchEvent(new DragEvent("dragover", eventInit()));
        const afterInternalLeave = docStyleReads;

        // Leaving to document.body exits editor and resets fileScroll.
        rootBlock.dispatchEvent(
          new DragEvent("dragleave", eventInit(document.body))
        );
        rootBlock.dispatchEvent(new DragEvent("dragover", eventInit()));
        const afterExternalLeave = docStyleReads;

        rootBlock.dispatchEvent(new DragEvent("drop", eventInit()));
        return {
          afterExternalLeave,
          afterFirst,
          afterInternalLeave,
          internalLeavesReachedHost,
        };
      } finally {
        window.getComputedStyle = original;
        host.removeEventListener("dragleave", onHostDragLeave, {
          capture: true,
        });
        slotted.remove();
      }
    }, point);

    expect(stats.afterFirst).toBeGreaterThan(0);
    expect(stats.internalLeavesReachedHost).toBe(1);
    expect(stats.afterInternalLeave).toBe(0);
    expect(stats.afterExternalLeave).toBeGreaterThan(0);
    await expect
      .poll(() => uploadCalls(page))
      .toStrictEqual([{ name: "photo.png", type: "image/png" }]);
  });

  test("disconnecting the editor aborts an in-flight image upload and fires no mq-change", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await giveUploadImage(page);
    await blockGroup(page, "Image").focus();
    await pickFile(page);
    await expect
      .poll(() => uploadCalls(page))
      .toStrictEqual([{ name: "photo.png", type: "image/png" }]);

    const aborted = await canvas(page).evaluate((element) => {
      window.disconnectChanges = 0;
      element.addEventListener("mq-change", () => {
        window.disconnectChanges = (window.disconnectChanges ?? 0) + 1;
      });
      element.remove();
      const upload = window.uploads?.[0];
      const wasAborted = upload?.signal.aborted ?? false;
      upload?.resolve({ url: "https://cdn.example/uploaded.png" });
      return wasAborted;
    });
    await settle(page);
    const changes = await page.evaluate(() => window.disconnectChanges ?? 0);

    expect(aborted).toBe(true);
    expect(changes).toBe(0);
  });

  test("dropping an image file over a Text Block's Text node lands and uploads", async ({
    page,
  }) => {
    await openEmail(page, [[["One", "Two"]]]);
    await giveUploadImage(page);
    const point = await centerOf(textOf(page, "Two"));

    const dropEffect = await canvas(page).evaluate((host, pt) => {
      const textBoxes = host.shadowRoot?.querySelectorAll(
        '[data-place="text"] p'
      );
      const paragraph = textBoxes?.[1];
      const textNode = paragraph?.firstChild;
      if (!(textNode && textNode.nodeType === Node.TEXT_NODE)) {
        throw new Error("Expected a Text node inside the Text Block");
      }
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(
        new File(["x"], "from-text-node.png", { type: "image/png" })
      );
      let effect = "none";
      Object.defineProperty(dataTransfer, "dropEffect", {
        get: () => effect,
        set: (value: string) => {
          effect = value;
        },
      });
      const dragover = new DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
        clientX: pt.x,
        clientY: pt.y,
        composed: true,
        dataTransfer,
      });
      textNode.dispatchEvent(dragover);
      textNode.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          clientX: pt.x,
          clientY: pt.y,
          composed: true,
          dataTransfer,
        })
      );
      return effect;
    }, point);

    expect(dropEffect).toBe("copy");
    await expect
      .poll(() => uploadCalls(page))
      .toStrictEqual([{ name: "from-text-node.png", type: "image/png" }]);
  });
});
