import type { BlockProps } from "@mailquilt/core/internal";
import { expect } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import type { MailquiltEditor } from "../src/index.js";
import {
  addBlock,
  blockGroup,
  blockProps,
  canvas,
  change,
  emailWith,
  openBlank,
  selectionBar,
  serveImages,
  setValue,
  settle,
  test,
  violations,
} from "./helpers.js";

/** A thumbnail whose site lets the editor read it, as YouTube's does. */
const READABLE = "https://thumbs.example/cup.png";
/**
 * A thumbnail whose site doesn't. A page shows it, but the editor's own read
 * of it fails, as CORS makes it, which a routed response doesn't.
 */
const UNREADABLE = "https://unreadable.example/cup.png";
const LINK = "https://video.example/watch/1";

/** A 2×2 PNG, so the copy has a middle to draw in. */
const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNocFAAIgYIBQAaDgOBnA45xwAAAABJRU5ErkJggg==",
  "base64"
);

/** Serves thumbs.example; Playwright supplies CORS headers on fulfilled routes. */
const serveReadable = (context: BrowserContext) =>
  context.route("https://thumbs.example/**", (route) =>
    route.fulfill({
      body: PICTURE,
      contentType: "image/png",
    })
  );

const trackReadableFetches = (page: Page) =>
  page.evaluate((readable) => {
    const fetches: string[] = [];
    Object.assign(window, { videoFetches: fetches });
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      let url: string;
      if (typeof input === "string") {
        url = input;
      } else if (input instanceof Request) {
        ({ url } = input);
      } else {
        url = input.toString();
      }
      if (url === readable) {
        fetches.push(url);
      }
      return original(input, init);
    };
  }, READABLE);

test.beforeEach(async ({ context }) => {
  await serveImages(context);
  await serveReadable(context);
  await context.route("https://unreadable.example/**", (route) =>
    route.request().resourceType() === "fetch"
      ? route.abort()
      : route.fulfill({ body: PICTURE, contentType: "image/png" })
  );
});

declare global {
  interface Window {
    /** Each call to the test's `uploadImage`, which waits for the test. */
    videoUploads: {
      type: string;
      resolve: (result: { url: string }) => void;
    }[];
  }
}

const videoDoc = (props: BlockProps["video"], id = "video-1") => {
  const email = emailWith([[[]]]);
  email.rows[0]?.columns[0]?.blocks.push({
    id,
    props,
    type: "video",
  });
  return email;
};

/** An email of one Video with these props, with an `uploadImage` that waits for the test. */
const openVideo = async (
  page: Page,
  props: BlockProps["video"],
  { uploads = true } = {}
) => {
  await openBlank(page);
  await setValue(page, videoDoc(props));
  if (uploads) {
    await canvas(page).evaluate((element) => {
      window.videoUploads = [];
      (element as MailquiltEditor).uploadImage = (file) =>
        // oxlint-disable-next-line promise/avoid-new -- The test settles each upload.
        new Promise((resolve) => {
          window.videoUploads.push({ resolve, type: file.type });
        });
    });
  }
  await video(page).click();
};

const video = (page: Page) => blockGroup(page, "Video");

const choice = (page: Page, name: string) =>
  canvas(page).getByRole("radio", { name });

test("a new Video prompts for a link even with a thumbnail set, and setting a link shows its thumbnail", async ({
  page,
}) => {
  await page.goto("/");
  await addBlock(page, "Video");

  await expect(video(page)).toContainText("Add a video");
  const linkField = selectionBar(page).getByRole("textbox", {
    name: "Video link",
  });
  const thumbField = selectionBar(page).getByRole("textbox", {
    name: "Thumbnail URL",
  });
  await expect(linkField).toBeVisible();
  await expect(thumbField).toBeVisible();
  expect(await violations(page)).toStrictEqual([]);

  await change(thumbField, READABLE);
  await expect(video(page).getByTestId("video-slot")).toContainText(
    "Add a video"
  );
  await expect(video(page).locator("img")).toHaveCount(0);
  await expect(video(page).getByTestId("video-line")).toHaveCount(0);

  await change(linkField, LINK);
  await expect(video(page).locator("img")).toHaveAttribute("src", READABLE);
  await expect(video(page).getByTestId("video-line")).toHaveText(
    /Watch the video/u
  );
});

test("a Video play line's space between mark and words scales with the Email style's font size", async ({
  page,
}) => {
  const email = emailWith([[[]]]);
  email.rows[0]?.columns[0]?.blocks.push({
    id: "video-1",
    props: { thumbnail: READABLE, url: LINK },
    type: "video",
  });
  await openBlank(page);

  const gapForSize = async (textFontSize: number) => {
    await setValue(page, {
      ...email,
      settings: { ...email.settings, style: { textFontSize } },
    });
    const line = video(page).getByTestId("video-line");
    await expect(line).toHaveCSS("font-size", `${textFontSize}px`);
    return line.evaluate((container) => {
      const play = container.querySelector(
        '[data-testid="video-play"]'
      ) as Element;
      const words = container.querySelector(
        '[data-testid="video-words"]'
      ) as Element;
      return (
        words.getBoundingClientRect().left - play.getBoundingClientRect().right
      );
    });
  };

  const smallGap = await gapForSize(12);
  const largeGap = await gapForSize(28);
  expect(largeGap).toBeGreaterThan(smallGap);
});

test(
  "a YouTube link fills in its thumbnail, the one every video has when it has no large one",
  { tag: "@cross-browser" },
  async ({ context, page }) => {
    // As YouTube sends for a video without the large thumbnail: a small placeholder.
    await context.route("https://i.ytimg.com/**", (route) =>
      route.fulfill({ body: PICTURE, contentType: "image/png" })
    );
    await openVideo(page, {});

    await change(
      selectionBar(page).getByRole("textbox", { name: "Video link" }),
      "https://youtu.be/q8Ln2kXa_-9"
    );

    await expect
      .poll(() => blockProps(page))
      .toStrictEqual({
        thumbnail: "https://i.ytimg.com/vi/q8Ln2kXa_-9/hqdefault.jpg",
        url: "https://youtu.be/q8Ln2kXa_-9",
      });
    await expect(video(page).getByTestId("video-line")).toHaveText(
      /Watch the video/u
    );
  }
);

test(
  "On the picture draws the play button on a copy, uploads it and shows it, and Below goes back to the thumbnail",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openVideo(page, { thumbnail: READABLE, url: LINK });
    await page.clock.install();

    await expect(choice(page, "Below the picture")).toBeChecked();
    // Click (not check) so the command's immediate selection isn't required before asserting.
    await choice(page, "On the picture").click();
    await page.clock.fastForward(650);

    await expect(video(page).getByTestId("adding-play")).toHaveText(
      "Adding the play button…"
    );
    await expect
      .poll(() =>
        page.evaluate(() => window.videoUploads.map(({ type }) => type))
      )
      .toStrictEqual(["image/png"]);
    await page.evaluate(() =>
      window.videoUploads[0]?.resolve({ url: "https://cdn.example/played.png" })
    );

    await expect
      .poll(() => blockProps(page))
      .toMatchObject({
        play: "on",
        playThumbnail: "https://cdn.example/played.png",
        thumbnail: READABLE,
      });
    await expect(video(page).locator("img")).toHaveAttribute(
      "src",
      "https://cdn.example/played.png"
    );
    await expect(video(page).getByTestId("video-line")).toHaveCount(0);

    await choice(page, "Below the picture").check();
    await expect(video(page).locator("img")).toHaveAttribute("src", READABLE);
    expect(await blockProps(page)).toMatchObject({ play: "below" });
  }
);

test(
  "a thumbnail whose site doesn't let the editor draw on it says so, offers upload, and clears the alert when another choice is picked",
  { tag: "@cross-browser-smoke" },
  async ({ page }) => {
    await openVideo(page, { thumbnail: UNREADABLE, url: LINK });
    await page.clock.install();

    // Clicked, as it's chosen only once the copy is uploaded, which this fails.
    await choice(page, "On the picture").click();
    await page.clock.fastForward(650);

    const failed = selectionBar(page).getByTestId("play-failed");
    await expect(failed).toContainText("The play button couldn't be added");
    await expect(failed).toContainText(
      "unreadable.example couldn't be read, or doesn't let the editor draw"
    );
    await expect(
      failed.getByRole("button", { name: "Upload a thumbnail" })
    ).toBeVisible();
    await expect(choice(page, "Below the picture")).toBeChecked();
    expect(await blockProps(page)).toStrictEqual({
      thumbnail: UNREADABLE,
      url: LINK,
    });

    // The person kept the line, so a new thumbnail isn't drawn on.
    const thumbField = canvas(page).getByRole("textbox", {
      name: "Thumbnail URL",
    });
    await change(thumbField, READABLE);
    await expect(video(page).locator("img")).toHaveAttribute("src", READABLE);
    await expect(video(page).getByTestId("adding-play")).toHaveCount(0);
    expect(await page.evaluate(() => window.videoUploads.length)).toBe(0);

    // Picking another choice clears the failure alert cleanly.
    await change(thumbField, UNREADABLE);
    await choice(page, "On the picture").click();
    await page.clock.fastForward(650);
    await expect(failed).toBeVisible();
    await choice(page, "None").click();
    expect(await blockProps(page)).toMatchObject({ play: "none" });
    await expect(failed).toHaveCount(0);
  }
);

test("going past On the picture with the arrow keys draws nothing", async ({
  page,
}) => {
  await openVideo(page, { thumbnail: READABLE, url: LINK });
  await trackReadableFetches(page);
  await choice(page, "Below the picture").focus();
  // The clock is the test's, so the wait before a draw needs no guess at how
  // long it is.
  await page.clock.install();

  await page.keyboard.press("ArrowDown");
  // As a person reads the choice before going on.
  await page.clock.fastForward(250);
  await page.keyboard.press("ArrowDown");

  await expect(choice(page, "None")).toBeFocused();
  expect(await blockProps(page)).toMatchObject({ play: "none" });
  // Well past when a draw on the picture would start.
  await page.clock.fastForward(10_000);
  await settle(page);
  expect(
    await page.evaluate(() => Reflect.get(window, "videoFetches"))
  ).toEqual([]);
  expect(await page.evaluate(() => window.videoUploads.length)).toBe(0);
});

test("without uploadImage, On the picture is disabled unless a copy is already drawn, and other choices stay usable", async ({
  page,
}) => {
  await openVideo(page, { thumbnail: READABLE, url: LINK }, { uploads: false });

  await expect(choice(page, "On the picture")).toBeDisabled();
  await expect(choice(page, "On the picture")).toHaveAccessibleDescription(
    "Needs image uploads, which this app doesn't offer."
  );
  expect(await violations(page)).toStrictEqual([]);

  // A copy already drawn can still be chosen and focused.
  await setValue(
    page,
    videoDoc(
      {
        play: "on",
        playThumbnail: "https://cdn.example/played.png",
        thumbnail: READABLE,
        url: LINK,
      },
      "video-2"
    )
  );
  await settle(page);
  await video(page).click();
  await expect(choice(page, "On the picture")).toBeEnabled();
  await expect(choice(page, "On the picture")).toBeChecked();
  await choice(page, "On the picture").focus();
  await expect(choice(page, "On the picture")).toBeFocused();

  // With play "on" and no copy drawn, the disabled choice stays off while others work.
  await setValue(
    page,
    videoDoc({ play: "on", thumbnail: READABLE, url: LINK }, "video-3")
  );
  await settle(page);
  await video(page).click();
  await expect(choice(page, "On the picture")).toBeDisabled();
  await expect(choice(page, "Below the picture")).toBeEnabled();
  await choice(page, "Below the picture").check();
  expect(await blockProps(page)).toMatchObject({ play: "below" });
  await expect(choice(page, "Below the picture")).toBeChecked();
});
