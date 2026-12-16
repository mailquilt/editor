import { once } from "node:events";

import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

import { starterEmail } from "../../../apps/docs/docs/_quick-start/starter-email.js";
import { freshProjects } from "../ports.ts";
import { focusStartOfTextBlock } from "./load-save-export.ts";

const url = `http://localhost:${freshProjects["plain-js"].port}/save/`;
const EMAIL_URL = "**/api/emails/welcome";
/** How long the example waits after the last change before it saves. */
const SAVE_AFTER_MS = 1000;
const opened = new Date("2026-01-01T09:00:00Z");

interface Save {
  body: string;
  end: number;
  start: number;
}

/**
 * Stands in for the app's server: GET answers the starter email, as the saved
 * one, and each PUT is kept and answered with the status `answer` gives.
 */
const fakeServer = async (
  page: Page,
  answer: () => number | Promise<number> = () => 204
) => {
  const saves: Save[] = [];
  await page.route(EMAIL_URL, async (route: Route) => {
    const request = route.request();
    if (request.method() === "GET") {
      await route.fulfill({ json: starterEmail });
      return;
    }
    const save: Save = {
      body: request.postData() ?? "",
      end: 0,
      start: Date.now(),
    };
    saves.push(save);
    const status = await answer();
    save.end = Date.now();
    await route.fulfill({ status });
  });
  return saves;
};

/**
 * Counts each save as the page sends it. The route only hears of one later, so
 * it can't show that none was sent by a given time.
 */
const countSavesSent = async (page: Page) => {
  await page.addInitScript(() => {
    const send = window.fetch;
    const counted = window as unknown as { savesSent: number };
    counted.savesSent = 0;
    window.fetch = (input, init) => {
      if (init?.method === "PUT") {
        counted.savesSent += 1;
      }
      return send(input, init);
    };
  });
  return () =>
    page.evaluate(() => (window as unknown as { savesSent: number }).savesSent);
};

/**
 * Opens the page, then stops its clock before typing, so the save pause ends
 * only when a test runs the clock on, however long typing takes.
 */
const openAndTypeAtStart = async (page: Page, text: string) => {
  await page.clock.install({ time: opened });
  await page.goto(url);
  await focusStartOfTextBlock(page);
  await page.clock.pauseAt(opened.getTime() + 60 * 60 * 1000);
  await page.keyboard.type(text);
};

test("with nothing saved, the starter email opens", async ({ page }) => {
  await page.route(EMAIL_URL, (route) => route.fulfill({ status: 404 }));
  await page.goto(url);

  await expect(page.getByRole("textbox", { name: "Text Block" })).toHaveText(
    "Hello"
  );
});

test("a failed load says so, and opens no email to save over the saved one", async ({
  page,
}) => {
  await page.route(EMAIL_URL, (route) => route.fulfill({ status: 500 }));
  await page.goto(url);

  await expect(page.getByTestId("load-error")).toHaveText(
    "Not opened: The server answered 500"
  );
  await expect(page.getByRole("textbox", { name: "Text Block" })).toHaveCount(
    0
  );
});

test("typing saves once, after a pause, with every keystroke in it", async ({
  page,
}) => {
  const saves = await fakeServer(page);
  const savesSent = await countSavesSent(page);
  await openAndTypeAtStart(page, "Saved ");

  await page.clock.runFor(SAVE_AFTER_MS - 1);
  expect(await savesSent()).toBe(0);
  await page.clock.runFor(1);

  await expect(page.getByTestId("save-status")).toHaveText("Saved");
  expect(saves).toHaveLength(1);
  expect(saves[0]?.body).toContain("Saved Hello");
});

test("a save waits for a slow one before it, so the newest email lands last", async ({
  page,
}) => {
  // The first save is answered only once the second is waiting for it.
  const answer = new EventTarget();
  let answers = 0;
  const saves = await fakeServer(page, async () => {
    answers += 1;
    if (answers === 1) {
      await once(answer, "first");
    }
    return 204;
  });
  await openAndTypeAtStart(page, "One ");
  await page.clock.runFor(SAVE_AFTER_MS);
  await expect.poll(() => saves.length).toBe(1);

  await page.keyboard.type("Two ");
  await page.clock.runFor(SAVE_AFTER_MS);
  answer.dispatchEvent(new Event("first"));

  await expect.poll(() => saves.length).toBe(2);
  const [first, second] = saves;
  expect(second?.start).toBeGreaterThanOrEqual(first?.end ?? Infinity);
  expect(second?.body).toContain("One Two Hello");
});

test("a failed save says so, and the next change sends the email again", async ({
  page,
}) => {
  let answers = 0;
  const saves = await fakeServer(page, () => {
    answers += 1;
    return answers === 1 ? 500 : 204;
  });
  await openAndTypeAtStart(page, "A");
  await page.clock.runFor(SAVE_AFTER_MS);
  await expect(page.getByTestId("save-status")).toHaveText(
    "Not saved: The server answered 500"
  );

  await page.keyboard.type("B");
  await page.clock.runFor(SAVE_AFTER_MS);
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
  expect(saves).toHaveLength(2);
  expect(saves[1]?.body).toContain("ABHello");
});

test("hiding the page saves straight away, without waiting for the pause", async ({
  page,
}) => {
  const saves = await fakeServer(page);
  await openAndTypeAtStart(page, "Hidden ");

  // The clock is stopped, so only hiding the page can save.
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0]?.body).toContain("Hidden Hello");
});

test("leaving before a change is saved asks first", async ({ page }) => {
  await fakeServer(page);
  await openAndTypeAtStart(page, "Unsaved ");

  const dialog = page.waitForEvent("dialog");
  const closing = page.close({ runBeforeUnload: true });
  const asked = await dialog;
  expect(asked.type()).toBe("beforeunload");
  await asked.accept();
  await closing;
});

test("leaving while a save is on its way asks first", async ({ page }) => {
  // The save is never answered, so it's still on its way when the page closes.
  const hold = new EventTarget();
  const saves = await fakeServer(page, async () => {
    await once(hold, "answer");
    return 204;
  });
  try {
    await openAndTypeAtStart(page, "Sending ");
    await page.clock.runFor(SAVE_AFTER_MS);
    await expect.poll(() => saves.length).toBe(1);

    const dialog = page.waitForEvent("dialog");
    const closing = page.close({ runBeforeUnload: true });
    const asked = await dialog;
    expect(asked.type()).toBe("beforeunload");
    await asked.accept();
    await closing;
  } finally {
    hold.dispatchEvent(new Event("answer"));
  }
});

test("a failed save with a newer one waiting doesn't send the older email again", async ({
  page,
}) => {
  // The first save fails only once the second is waiting for it.
  const answer = new EventTarget();
  let answers = 0;
  const saves = await fakeServer(page, async () => {
    answers += 1;
    if (answers === 1) {
      await once(answer, "first");
      return 500;
    }
    return 204;
  });
  const savesSent = await countSavesSent(page);
  await openAndTypeAtStart(page, "One ");
  await page.clock.runFor(SAVE_AFTER_MS);
  await expect.poll(() => saves.length).toBe(1);
  await page.keyboard.type("Two ");
  await page.clock.runFor(SAVE_AFTER_MS);
  answer.dispatchEvent(new Event("first"));
  await expect.poll(() => saves.length).toBe(2);
  await expect(page.getByTestId("save-status")).toHaveText("Saved");

  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  // A second round trip, so a save the event started has been sent by now.
  await page.evaluate(() => 0);

  expect(await savesSent()).toBe(2);
});

test("it doesn't say Saved while a newer save is still waiting", async ({
  page,
}) => {
  // The first save is answered, and the second is held, so the first ends while
  // the second waits.
  const first = new EventTarget();
  const second = new EventTarget();
  let answers = 0;
  const saves = await fakeServer(page, async () => {
    answers += 1;
    await once(answers === 1 ? first : second, "answer");
    return 204;
  });
  await openAndTypeAtStart(page, "One ");
  await page.clock.runFor(SAVE_AFTER_MS);
  await expect.poll(() => saves.length).toBe(1);
  await page.keyboard.type("Two ");
  await page.clock.runFor(SAVE_AFTER_MS);

  first.dispatchEvent(new Event("answer"));
  await expect.poll(() => saves.length).toBe(2);
  await expect(page.getByTestId("save-status")).toHaveText("");

  second.dispatchEvent(new Event("answer"));
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
});
