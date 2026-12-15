import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailquiltEditor, StarterEmail } from "../src/index.js";
import {
  announcement,
  canvas,
  changesSince,
  consoleErrors,
  emailWith,
  expectPictureMatchesCanvas,
  PHONE_VIEWPORT,
  readCanvasRowStyles,
  readPictureRowStyles,
  setValue,
  settle,
  structure,
  styledParityEmail,
  test,
  undo,
  violations,
} from "./helpers.js";

const LETTER = {
  description: "Heading, text, sign-off",
  email: emailWith([[["Dear Ana"]], [["See you"], ["Jonah"]]]),
  name: "Letter",
} satisfies StarterEmail;

const startScreen = (page: Page) => canvas(page).getByTestId("start-screen");

const card = (page: Page, name: string) =>
  startScreen(page).getByRole("button", { name });

/** The test page, with an email of no Rows, and Starter emails if given. */
const openEmpty = async (page: Page, starters?: StarterEmail[]) => {
  await page.goto("/");
  await canvas(page).evaluate((element, given) => {
    (element as MailquiltEditor).starterEmails = given;
  }, starters);
  await setValue(page, emailWith([]));
};

test("picking a Starter email makes the email a copy of it, in one undo step", async ({
  page,
}) => {
  await openEmpty(page, [LETTER]);
  await expect(
    startScreen(page).getByRole("heading", { name: "Start an email" })
  ).toBeVisible();
  await expect(card(page, "Blank")).toHaveAccessibleDescription(
    "An empty email"
  );
  await expect(card(page, "Letter")).toHaveAccessibleDescription(
    "Heading, text, sign-off"
  );
  expect(await violations(page)).toStrictEqual([]);
  const expectChanges = await changesSince(page);

  await card(page, "Letter").click();

  // At once, as a Command's result is, rather than once the screen has gone.
  expect(await structure(page)).toStrictEqual([
    [["Dear Ana"]],
    [["See you"], ["Jonah"]],
  ]);
  await expectChanges(1);
  await expect(startScreen(page)).toHaveCount(0);
  await expect(announcement(page)).toHaveText("Started from Letter.");

  await undo(page);

  // Started, so the empty email shows rather than the start screen.
  expect(await structure(page)).toStrictEqual([]);
  await expect(canvas(page).getByTestId("start-row")).toBeVisible();
  await expect(startScreen(page)).toHaveCount(0);
});

test("Blank closes the start screen, with focus on the email's first layout", async ({
  page,
}) => {
  await openEmpty(page, [LETTER]);
  await card(page, "Blank").focus();

  await page.keyboard.press("Enter");

  await expect(startScreen(page)).toHaveCount(0);
  await expect(
    canvas(page).getByTestId("start-row").getByRole("button").first()
  ).toBeFocused();
});

test("there's no start screen without Starter emails, or once the email has a Row", async ({
  page,
}) => {
  await openEmpty(page);
  await expect(canvas(page).getByTestId("start-row")).toBeVisible();

  await setValue(page, emailWith([[["Hello"]]]));
  await canvas(page).evaluate(
    (element, given) => {
      (element as MailquiltEditor).starterEmails = given;
    },
    [LETTER]
  );

  await expect(canvas(page).getByText("Hello")).toBeVisible();
  await expect(startScreen(page)).toHaveCount(0);
});

test("a Starter email with no Rows closes the start screen too", async ({
  page,
}) => {
  const branded = {
    email: {
      ...emailWith([]),
      settings: { ...emailWith([]).settings, backgroundColor: "#fbf7f1" },
    },
    name: "Branded blank",
  } satisfies StarterEmail;
  await openEmpty(page, [branded]);

  await card(page, "Branded blank").click();

  await expect(startScreen(page)).toHaveCount(0);
  await expect(canvas(page).getByTestId("start-row")).toBeVisible();
});

test("picking a Starter email from the keyboard focuses the workspace, or Edit on a phone", async ({
  page,
}) => {
  await openEmpty(page, [LETTER]);
  await card(page, "Letter").focus();
  await page.keyboard.press("Enter");
  await expect(canvas(page).getByTestId("workspace")).toBeFocused();

  await page.setViewportSize(PHONE_VIEWPORT);
  await openEmpty(page, [LETTER]);
  await card(page, "Letter").focus();
  await page.keyboard.press("Enter");
  await expect(
    canvas(page).getByRole("tab", { exact: true, name: "Edit" })
  ).toBeFocused();
});

test("a Starter email JSON can't hold, such as one with a BigInt, is left out, and the rest are offered", async ({
  page,
}) => {
  await page.goto("/");
  await canvas(page).evaluate((element, letter) => {
    (element as MailquiltEditor).starterEmails = [
      { email: { version: 10n }, name: "BigInt" },
      letter,
    ];
  }, LETTER);
  await setValue(page, emailWith([]));

  await expect(card(page, "Letter")).toBeVisible();
  await expect(card(page, "BigInt")).toHaveCount(0);
});

test("a Starter email card renders Column, Box, alignment, and 0px Spacer styles matching the Canvas", async ({
  page,
}) => {
  await openEmpty(page, [{ email: styledParityEmail("s"), name: "Styled" }]);
  await expect(card(page, "Styled")).toBeVisible();
  await settle(page);

  const cardPicture = await readPictureRowStyles(card(page, "Styled"));

  await card(page, "Styled").click();
  await settle(page);

  const onCanvas = await readCanvasRowStyles(page);

  expectPictureMatchesCanvas(cardPicture, onCanvas);
});

test("a non-iterable starterEmails value logs a console error without breaking, and recovers with an array", async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.goto("/");
  await canvas(page).evaluate((element, single) => {
    (element as MailquiltEditor).starterEmails = single as never;
  }, LETTER);
  await setValue(page, emailWith([]));

  await expect(canvas(page).getByTestId("start-row")).toBeVisible();
  expect(errors).toStrictEqual([
    expect.stringContaining("left out starterEmails"),
  ]);

  await canvas(page).evaluate(
    (element, list) => {
      (element as MailquiltEditor).starterEmails = list;
    },
    [LETTER]
  );
  await expect(card(page, "Letter")).toBeVisible();
});
