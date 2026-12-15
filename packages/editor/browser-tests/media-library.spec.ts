import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type {
  ImagePickerContext,
  ImagePickerResult,
  MailquiltEditor,
  MailquiltShell,
  MediaItem,
  MediaListQuery,
  MediaListResult,
} from "../src/index.js";
import {
  addBlock,
  blockGroup,
  blockProps,
  boxOf,
  canvas,
  countHostEscapes,
  field,
  imageOf,
  morePanel,
  openBlocks,
  openEmail,
  openMore,
  PHONE_VIEWPORT,
  serveImages,
  settle,
  sheet,
  TALL_VIEWPORT,
  test,
  undo,
  violations,
} from "./helpers.js";

const SAMPLE_ITEMS: readonly MediaItem[] = [
  {
    alt: "Launch announcement hero",
    folder: "Campaigns",
    height: 640,
    id: "hero",
    name: "hero-launch.png",
    url: "https://cdn.example/hero-launch.png",
    width: 1200,
  },
  {
    alt: "Company logo mark",
    folder: "Logos",
    height: 96,
    id: "logo",
    name: "brand-mark.png",
    url: "https://cdn.example/brand-mark.png",
    width: 320,
  },
  {
    folder: "Campaigns",
    height: 900,
    id: "team",
    name: "team-photo.jpg",
    url: "https://cdn.example/team-photo.jpg",
    width: 1600,
  },
  {
    folder: "Products",
    height: 600,
    id: "product",
    name: "product-card.png",
    url: "https://cdn.example/product-card.png",
    width: 800,
  },
  {
    folder: "Logos",
    height: 80,
    id: "badge",
    name: "footer-badge.png",
    url: "https://cdn.example/footer-badge.png",
    width: 240,
  },
];

const PAGE_TWO_ITEMS: readonly MediaItem[] = [
  {
    alt: "Mobile preview",
    folder: "Products",
    height: 1200,
    id: "mobile",
    name: "mobile-preview.png",
    url: "https://cdn.example/mobile-preview.png",
    width: 750,
  },
];

declare global {
  interface Window {
    mediaCalls?: {
      aborted: boolean;
      cursor?: string;
      folder?: string;
      query?: string;
      resolve?: (result: MediaListResult) => void;
      reject?: (error: unknown) => void;
    }[];
    pickCalls?: {
      aborted: boolean;
      blockId: string;
      currentSrc?: string;
      kind: "image" | "video-thumbnail";
      resolve: (result: ImagePickerResult | null | undefined) => void;
      reject: (error: unknown) => void;
    }[];
  }
}

test.beforeEach(({ context, page }) => {
  page.on("filechooser", () => null);
  return serveImages(context);
});

test.use({ viewport: TALL_VIEWPORT });

/** Configures a deterministic in-memory `media` provider on `<mailquilt-editor>`. */
const giveMediaProvider = (
  page: Page,
  options: {
    deferred?: boolean;
    failTimes?: number;
    folders?: readonly string[];
    items?: readonly MediaItem[];
    pageTwo?: readonly MediaItem[];
  } = {}
) =>
  canvas(page).evaluate((element, config) => {
    const calls: NonNullable<Window["mediaCalls"]> = [];
    window.mediaCalls = calls;
    let remainingFailures = config.failTimes ?? 0;
    const allItems = config.items ?? [];
    const pageTwo = config.pageTwo ?? [];
    const folders = config.folders ?? [];

    (element as MailquiltEditor).media = {
      list: (query: MediaListQuery) => {
        const entry: NonNullable<Window["mediaCalls"]>[number] = {
          aborted: false,
          cursor: query.cursor,
          folder: query.folder,
          query: query.query,
        };
        query.signal.addEventListener("abort", () => {
          entry.aborted = true;
        });
        calls.push(entry);

        if (config.deferred) {
          // oxlint-disable-next-line promise/avoid-new -- Controlled by the test.
          return new Promise<MediaListResult>((resolve, reject) => {
            entry.resolve = resolve;
            entry.reject = reject;
          });
        }

        if (remainingFailures > 0) {
          remainingFailures -= 1;
          return Promise.reject(
            new Error("Could not load your Media Library (network timeout).")
          );
        }

        if (query.cursor === "page-2") {
          return Promise.resolve({
            folders,
            items: pageTwo,
            nextCursor: null,
          });
        }

        const q = (query.query ?? "").trim().toLowerCase();
        const filtered = allItems.filter((item) => {
          if (query.folder && item.folder !== query.folder) {
            return false;
          }
          if (q && !item.name.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        });

        return Promise.resolve({
          folders,
          items: filtered,
          nextCursor:
            !q && !query.folder && pageTwo.length > 0 ? "page-2" : null,
        });
      },
    };
  }, options);

/** Configures a test-controlled `pickImage` override on `<mailquilt-editor>`. */
const givePickImage = (page: Page) =>
  canvas(page).evaluate((element) => {
    const calls: NonNullable<Window["pickCalls"]> = [];
    window.pickCalls = calls;
    (element as MailquiltEditor).pickImage = (context: ImagePickerContext) =>
      // oxlint-disable-next-line promise/avoid-new -- Settled by the test.
      new Promise((resolve, reject) => {
        const entry: NonNullable<Window["pickCalls"]>[number] = {
          aborted: false,
          blockId: context.blockId,
          currentSrc: context.currentSrc,
          kind: context.kind,
          reject,
          resolve,
        };
        context.signal.addEventListener("abort", () => {
          entry.aborted = true;
        });
        calls.push(entry);
      });
  });

const mediaDialog = (page: Page) =>
  canvas(page).getByRole("dialog", { name: "Media Library" });

test.describe("Media Library picker modal", () => {
  test("renders zero new UI when neither media nor pickImage is set", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await addBlock(page, "Image");

    await expect(
      canvas(page).getByRole("button", { name: "Choose from library" })
    ).toHaveCount(0);
    await expect(
      canvas(page).getByRole("button", { name: "Choose image" })
    ).toHaveCount(0);
    await expect(canvas(page).getByTestId("canvas-choose-image")).toHaveCount(
      0
    );
  });

  test("opens populated modal, selects an image, carries over empty alt in one undo step, and passes axe-core in light and dark themes", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await addBlock(page, "Image");
    await giveMediaProvider(page, {
      folders: ["Campaigns", "Logos", "Products"],
      items: SAMPLE_ITEMS,
    });
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).uploadImage = () =>
        Promise.resolve({ url: "https://cdn.example/uploaded.png" });
    });

    const inspector = await openMore(page);
    const chooseBtn = inspector.getByRole("button", {
      exact: true,
      name: "Choose from library",
    });
    await expect(chooseBtn).toBeVisible();
    await expect(
      inspector.getByRole("button", { exact: true, name: "Upload image" })
    ).toBeVisible();

    await chooseBtn.click();
    const dialog = mediaDialog(page);
    await expect(dialog).toBeVisible();

    // Desktop modal is centered in the viewport (not pinned top-left by .ui reset).
    await dialog.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {})))
    );
    const dialogBox = await boxOf(dialog);
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    if (viewport) {
      expect(
        Math.abs(dialogBox.x + dialogBox.width / 2 - viewport.width / 2)
      ).toBeLessThan(8);
      expect(
        Math.abs(dialogBox.y + dialogBox.height / 2 - viewport.height / 2)
      ).toBeLessThan(8);
    }

    const tiles = dialog.getByTestId("media-tile");
    await expect(tiles).toHaveCount(5);

    const useButton = dialog.getByRole("button", {
      exact: true,
      name: "Use image",
    });
    await expect(useButton).toBeDisabled();
    await expect(dialog.getByTestId("media-summary")).toHaveText(
      "No image selected"
    );

    // Light theme accessibility audit with populated grid open.
    expect(await violations(page)).toStrictEqual([]);

    // Select hero-launch.png and verify footer metadata + aria-selected.
    const heroTile = tiles.first();
    await heroTile.click();
    await expect(heroTile).toHaveAttribute("aria-selected", "true");
    await expect(useButton).toBeEnabled();
    await expect(dialog.getByTestId("media-summary")).toHaveText(
      "hero-launch.png · 1200×640 · Alt text included"
    );

    // Dark theme accessibility audit with selected tile.
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).theme = "dark";
    });
    await settle(page);
    expect(await violations(page)).toStrictEqual([]);

    await useButton.click();
    await expect(dialog).toHaveCount(0);

    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/hero-launch.png"
    );
    await expect(blockProps(page, 1)).resolves.toMatchObject({
      alt: "Launch announcement hero",
      src: "https://cdn.example/hero-launch.png",
    });

    // Single undo step reverts both src and carried-over alt text.
    await undo(page);
    await expect(blockProps(page, 1)).resolves.toEqual({});
  });

  test("preserves existing alt text and does not set alt on decorative images", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    await giveMediaProvider(page, { items: SAMPLE_ITEMS });

    // Set existing alt text first.
    const altField = field(page, "Alt text");
    await altField.fill("Existing description");
    await altField.press("Enter");

    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    const dialog = mediaDialog(page);
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("media-tile").first().dblclick();
    await expect(dialog).toHaveCount(0);

    await expect(blockProps(page)).resolves.toMatchObject({
      alt: "Existing description",
      src: "https://cdn.example/hero-launch.png",
    });

    // Clear alt and mark decorative, then pick an item with alt.
    await altField.fill("");
    await altField.press("Enter");
    await morePanel(page).getByRole("switch", { name: "Decorative" }).click();

    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("media-tile").nth(1).dblclick();
    await expect(dialog).toHaveCount(0);

    const props = await blockProps(page);
    expect(props).toMatchObject({
      decorative: true,
      src: "https://cdn.example/brand-mark.png",
    });
    expect(props).not.toHaveProperty("alt");
  });

  test("supports debounced search with AbortSignal cancellation, clear search, folder filters, and pagination", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    await giveMediaProvider(page, {
      folders: ["Campaigns", "Logos", "Products"],
      items: SAMPLE_ITEMS,
      pageTwo: PAGE_TWO_ITEMS,
    });

    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    const dialog = mediaDialog(page);
    await expect(dialog.getByTestId("media-tile")).toHaveCount(5);

    // Pagination via Load more appends page 2.
    const loadMore = dialog.getByRole("button", {
      exact: true,
      name: "Load more",
    });
    await expect(loadMore).toBeVisible();
    await loadMore.click();
    await expect(dialog.getByTestId("media-tile")).toHaveCount(6);
    await expect(loadMore).toHaveCount(0);

    // Folder filter pills.
    const logosPill = dialog.getByRole("button", {
      exact: true,
      name: "Logos",
    });
    await logosPill.click();
    await expect(logosPill).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByTestId("media-tile")).toHaveCount(2);

    await dialog
      .getByRole("button", { exact: true, name: "All images" })
      .click();
    await expect(dialog.getByTestId("media-tile")).toHaveCount(5);

    // Debounced search -> empty search state -> Clear search.
    const search = dialog.getByRole("searchbox", { name: "Search images" });
    await search.fill("pricing");
    await expect(dialog.getByTestId("media-empty-search")).toBeVisible();
    await expect(dialog.getByTestId("media-empty-search")).toContainText(
      "No images match “pricing”"
    );

    await dialog
      .getByRole("button", { exact: true, name: "Clear search" })
      .first()
      .click();
    await expect(search).toHaveValue("");
    await expect(dialog.getByTestId("media-tile")).toHaveCount(5);

    // Search narrows to one result.
    await search.fill("hero");
    await expect(dialog.getByTestId("media-tile")).toHaveCount(1);
    await expect(dialog.getByTestId("media-tile").first()).toContainText(
      "hero-launch.png"
    );
  });

  test("aborts an in-flight search request when the user types again", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    await giveMediaProvider(page, { deferred: true });

    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    const dialog = mediaDialog(page);
    await expect(dialog.getByTestId("media-loading")).toBeVisible();
    await expect(dialog.locator(".media-skeleton-tile")).toHaveCount(8);

    // Typing cancels the initial pending list() call via AbortSignal.
    const search = dialog.getByRole("searchbox", { name: "Search images" });
    await search.fill("logo");

    await expect
      .poll(() => page.evaluate(() => window.mediaCalls?.[0]?.aborted))
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => window.mediaCalls?.length ?? 0))
      .toBe(2);

    await page.evaluate(
      (items) => {
        window.mediaCalls?.[1]?.resolve?.({ items });
      },
      SAMPLE_ITEMS.slice(1, 2)
    );

    await expect(dialog.getByTestId("media-tile")).toHaveCount(1);
  });

  test("handles empty library, error + retry, upload from modal, and refused URL inside modal", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();

    // 1) Error state + Try again recovers into empty library state.
    await giveMediaProvider(page, { failTimes: 1, items: [] });
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).uploadImage = (file) =>
        Promise.resolve({ url: `https://cdn.example/${file.name}` });
    });

    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    const dialog = mediaDialog(page);
    await expect(dialog.getByTestId("media-error")).toContainText(
      "Could not load your Media Library (network timeout)."
    );
    expect(await violations(page)).toStrictEqual([]);

    await dialog
      .getByRole("button", { exact: true, name: "Try again" })
      .click();
    await expect(dialog.getByTestId("media-empty")).toContainText(
      "No images in your library yet"
    );
    expect(await violations(page)).toStrictEqual([]);

    // 2) Upload directly from inside the modal.
    const choosing = page.waitForEvent("filechooser");
    await dialog
      .getByTestId("media-empty")
      .getByRole("button", { exact: true, name: "Upload image" })
      .click();
    const chooser = await choosing;
    await chooser.setFiles({
      buffer: Buffer.from("png"),
      mimeType: "image/png",
      name: "from-modal.png",
    });

    await expect(dialog).toHaveCount(0);
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/from-modal.png"
    );

    // 3) Refused URL inside modal shows alert without mutating the Block.
    await giveMediaProvider(page, {
      items: [
        {
          id: "bad",
          name: "bad-link.png",
          // oxlint-disable-next-line no-script-url -- Testing URL refusal.
          url: "javascript:alert(1)",
        },
      ],
    });
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    await dialog.getByTestId("media-tile").first().click();
    await dialog
      .getByRole("button", { exact: true, name: "Use image" })
      .click();

    await expect(dialog.getByRole("alert")).toContainText(
      "Use a URL that starts with https: or http:"
    );
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/from-modal.png"
    );
  });

  test("supports full keyboard grid navigation, Enter confirm, and Escape focus restore without leaking to host", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    await giveMediaProvider(page, { items: SAMPLE_ITEMS });

    const hostEscapes = await countHostEscapes(page);
    const chooseBtn = morePanel(page).getByRole("button", {
      exact: true,
      name: "Choose from library",
    });
    await chooseBtn.focus();
    await page.keyboard.press("Enter");

    const dialog = mediaDialog(page);
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("searchbox", { name: "Search images" })
    ).toBeFocused();

    // Escape closes modal, does not leak Escape to host, and restores focus to opener.
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(chooseBtn).toBeFocused();
    expect(await hostEscapes()).toBe(0);

    // Reopen and navigate grid with ArrowDown from search, ArrowRight, ArrowDown, Home, End, Enter.
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("media-tile")).toHaveCount(5);

    await page.keyboard.press("ArrowDown");
    await expect(dialog.getByTestId("media-tile").nth(0)).toBeFocused();
    await expect(dialog.getByTestId("media-tile").nth(0)).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByTestId("media-tile").nth(1)).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    await expect(dialog.getByTestId("media-tile").nth(0)).toBeFocused();

    // 4-column grid: ArrowDown from index 0 moves to index 4.
    await page.keyboard.press("ArrowDown");
    await expect(dialog.getByTestId("media-tile").nth(4)).toBeFocused();

    await page.keyboard.press("ArrowUp");
    await expect(dialog.getByTestId("media-tile").nth(0)).toBeFocused();

    await page.keyboard.press("End");
    await expect(dialog.getByTestId("media-tile").nth(4)).toBeFocused();

    await page.keyboard.press("Home");
    await expect(dialog.getByTestId("media-tile").nth(0)).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/hero-launch.png"
    );
  });

  test("opens from Canvas empty Image placeholder, Video thumbnail Inspector, and Simple mode quick bar", async ({
    page,
  }) => {
    // 1) Empty Image placeholder CTA on Canvas.
    await openEmail(page, [[["Hello"]]]);
    await addBlock(page, "Image");
    await giveMediaProvider(page, { items: SAMPLE_ITEMS });

    const canvasCta = canvas(page).getByTestId("canvas-choose-image");
    await expect(canvasCta).toBeVisible();
    await canvasCta.click();
    await expect(mediaDialog(page)).toBeVisible();
    await mediaDialog(page).getByTestId("media-tile").first().dblclick();
    await expect(mediaDialog(page)).toHaveCount(0);
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/hero-launch.png"
    );

    // 2) Simple writing mode quick bar "Library" trigger.
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).preset = "simple";
    });
    await blockGroup(page, "Image").click();
    const quickBar = canvas(page).getByTestId("simple-quick-bar");
    await expect(quickBar).toBeVisible();
    await quickBar
      .getByRole("button", { exact: true, name: "Library" })
      .click();
    await expect(mediaDialog(page)).toBeVisible();
    await mediaDialog(page).getByTestId("media-tile").nth(1).dblclick();
    await expect(mediaDialog(page)).toHaveCount(0);
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/brand-mark.png"
    );

    // 3) Video Block thumbnail Inspector.
    await canvas(page).evaluate((element) => {
      (element as MailquiltEditor).preset = "studio";
    });
    await openBlocks(page, ["video"]);
    await blockGroup(page, "Video").focus();
    await giveMediaProvider(page, { items: SAMPLE_ITEMS });

    const inspector = await openMore(page);
    await inspector
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    await expect(mediaDialog(page)).toBeVisible();
    await mediaDialog(page).getByTestId("media-tile").nth(2).dblclick();
    await expect(mediaDialog(page)).toHaveCount(0);
    await expect(blockProps(page)).resolves.toMatchObject({
      thumbnail: "https://cdn.example/team-photo.jpg",
    });
  });

  test("pickImage takes precedence over media, supports Video thumbnails, aborts replaced calls, and shows refusal alert on invalid URL", async ({
    page,
  }) => {
    await openBlocks(page, ["image"]);
    await blockGroup(page, "Image").focus();
    await giveMediaProvider(page, { items: SAMPLE_ITEMS });
    await givePickImage(page);

    const chooseBtn = morePanel(page).getByRole("button", {
      exact: true,
      name: "Choose image",
    });
    await expect(chooseBtn).toBeVisible();

    // First click invokes pickImage directly without opening the modal.
    await chooseBtn.click();
    await expect(mediaDialog(page)).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.pickCalls?.length ?? 0))
      .toBe(1);

    // Second click aborts the first pending pick.
    await chooseBtn.click();
    await expect
      .poll(() => page.evaluate(() => window.pickCalls?.[0]?.aborted))
      .toBe(true);

    // Resolve with refused URL -> visible role="alert", Block unchanged.
    await page.evaluate(() => {
      window.pickCalls?.[1]?.resolve({
        // oxlint-disable-next-line no-script-url -- Testing refused URL.
        url: "javascript:alert(1)",
      });
    });
    await expect(morePanel(page).getByRole("alert")).toContainText(
      "Use a URL that starts with https: or http:"
    );
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/photo.png"
    );

    // Resolve with valid URL + alt -> updates Block cleanly.
    await chooseBtn.click();
    await page.evaluate(() => {
      window.pickCalls?.[2]?.resolve({
        alt: "Custom picked alt",
        url: "https://cdn.example/custom-picked.png",
      });
    });
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/custom-picked.png"
    );
    await expect(blockProps(page)).resolves.toMatchObject({
      alt: "Custom picked alt",
      src: "https://cdn.example/custom-picked.png",
    });

    // Video thumbnail receives kind: "video-thumbnail".
    await openBlocks(page, ["video"]);
    await blockGroup(page, "Video").focus();
    await givePickImage(page);
    await morePanel(page)
      .getByRole("button", { exact: true, name: "Choose image" })
      .click();
    await expect
      .poll(() => page.evaluate(() => window.pickCalls?.[0]?.kind))
      .toBe("video-thumbnail");
  });

  test("opens as a phone bottom sheet with 2-column grid, 16px search input, >= 44px touch targets, and zero axe violations", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE_VIEWPORT);
    await openBlocks(page, ["image"]);
    await giveMediaProvider(page, {
      folders: ["Campaigns", "Logos"],
      items: SAMPLE_ITEMS,
    });

    await blockGroup(page, "Image").click();
    await canvas(page).locator('[data-action="more"]').click();
    const inspectorSheet = sheet(page, "Image");
    await expect(inspectorSheet).toBeVisible();

    await inspectorSheet
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();

    const librarySheet = sheet(page, "Media Library");
    await expect(librarySheet).toBeVisible();
    await expect(librarySheet.getByTestId("sheet-grab")).toBeVisible();
    // Wait for sheet-in animation to finish before measuring tile coordinates.
    await librarySheet.evaluate((el) =>
      Promise.allSettled(el.getAnimations().map(({ finished }) => finished))
    );

    // 16px minimum font size on search input prevents iOS Safari zoom.
    const searchFontSize = await librarySheet
      .getByRole("searchbox", { name: "Search images" })
      .evaluate((el) =>
        Number(getComputedStyle(el).fontSize.replace("px", ""))
      );
    expect(searchFontSize).toBeGreaterThanOrEqual(16);

    // 2-column grid on phone: tile 0 and tile 1 share row 1, tile 2 is on row 2.
    const t0 = await boxOf(librarySheet.getByTestId("media-tile").nth(0));
    const t1 = await boxOf(librarySheet.getByTestId("media-tile").nth(1));
    const t2 = await boxOf(librarySheet.getByTestId("media-tile").nth(2));
    expect(Math.abs(t0.y - t1.y)).toBeLessThan(2);
    expect(t2.y).toBeGreaterThan(t0.y + 20);

    // Sticky bottom action bar and toolbar touch targets >= 44px.
    const searchBox = await boxOf(
      librarySheet.getByRole("searchbox", { name: "Search images" })
    );
    const folderBox = await boxOf(
      librarySheet.getByRole("button", { exact: true, name: "All images" })
    );
    const cancelBox = await boxOf(
      librarySheet.getByRole("button", { exact: true, name: "Cancel" })
    );
    const useBox = await boxOf(
      librarySheet.getByRole("button", { exact: true, name: "Use image" })
    );
    expect(searchBox.height).toBeGreaterThanOrEqual(44);
    expect(folderBox.height).toBeGreaterThanOrEqual(44);
    expect(cancelBox.height).toBeGreaterThanOrEqual(44);
    expect(useBox.height).toBeGreaterThanOrEqual(44);

    expect(await violations(page)).toStrictEqual([]);

    // Pressing Escape on phone sheet closes it without leaking Escape to host window.
    const hostEscapes = await countHostEscapes(page);
    await page.keyboard.press("Escape");
    await expect(librarySheet).toHaveCount(0);
    expect(await hostEscapes()).toBe(0);

    // Reopen, pick item, and verify announcement + update.
    await inspectorSheet
      .getByRole("button", { exact: true, name: "Choose from library" })
      .click();
    await expect(librarySheet).toBeVisible();
    await librarySheet.getByTestId("media-tile").first().click();
    await librarySheet
      .getByRole("button", { exact: true, name: "Use image" })
      .click();
    await expect(librarySheet).toHaveCount(0);
    await expect(imageOf(page)).toHaveAttribute(
      "src",
      "https://cdn.example/hero-launch.png"
    );
    await expect(
      inspectorSheet.locator('[data-sheet-status][role="status"]')
    ).toContainText("Image selected.");
  });

  test("activates empty Image placeholder CTA with Enter, skips unselected CTAs in Tab order, and ignores modified grid arrows", async ({
    page,
  }) => {
    await openEmail(page, [[["Hello"]]]);
    await addBlock(page, "Image");
    await giveMediaProvider(page, { items: SAMPLE_ITEMS });

    // When Text Block is selected, the unselected empty Image placeholder CTA has tabindex="-1".
    await blockGroup(page, "Text").click();
    const cta = canvas(page).getByTestId("canvas-choose-image");
    await expect(cta).toHaveAttribute("tabindex", "-1");

    // Selecting the Image Block makes its CTA tabbable and Enter activates it cleanly.
    await blockGroup(page, "Image").focus();
    await expect(cta).toHaveAttribute("tabindex", "0");
    await cta.focus();
    await page.keyboard.press("Delete");
    await expect(blockGroup(page, "Image")).toHaveCount(1);

    await page.keyboard.press("Enter");
    const dialog = mediaDialog(page);
    await expect(dialog).toBeVisible();

    // Modified arrow keys (Alt+ArrowRight) must not move tile selection.
    await dialog.getByTestId("media-tile").nth(0).focus();
    await page.keyboard.press("Alt+ArrowRight");
    await expect(dialog.getByTestId("media-tile").nth(0)).toBeFocused();
  });

  test("forwards media and pickImage through <mailquilt-shell>", async ({
    page,
  }) => {
    await page.goto("/shell.html");
    const shell = page.locator("mailquilt-shell");
    await expect(shell).toBeVisible();

    await shell.evaluate((element, items) => {
      (element as MailquiltShell).media = {
        list: () => Promise.resolve({ items }),
      };
    }, SAMPLE_ITEMS);

    await addBlock(page, "Image");
    const chooseBtn = shell
      .getByTestId("inspector-media-actions")
      .getByRole("button", {
        exact: true,
        name: "Choose from library",
      });
    await expect(chooseBtn).toBeVisible();
    await chooseBtn.click();
    await expect(
      shell.getByRole("dialog", { name: "Media Library" })
    ).toBeVisible();
  });
});
