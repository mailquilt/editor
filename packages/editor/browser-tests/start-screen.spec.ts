import type { BlocksDocument } from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { MailQuilt, StarterEmail } from "../src/index.js";
import {
  announcement,
  canvas,
  consoleErrors,
  emailWith,
  hostEvents,
  PHONE_VIEWPORT,
  setValue,
  settle,
  structure,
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
    (element as MailQuilt).starterEmails = given;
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
  const changes = await hostEvents(page, "mq-change", ["type"]);

  await card(page, "Letter").click();

  // At once, as a Command's result is, rather than once the screen has gone.
  expect(await structure(page)).toStrictEqual([
    [["Dear Ana"]],
    [["See you"], ["Jonah"]],
  ]);
  expect(await changes()).toHaveLength(1);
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
      (element as MailQuilt).starterEmails = given;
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

test("picking a Starter email from the keyboard focuses the email's toolbar, or Edit on a phone", async ({
  page,
}) => {
  await openEmpty(page, [LETTER]);
  await card(page, "Letter").focus();
  await page.keyboard.press("Enter");
  await expect(
    canvas(page).getByRole("group", { name: "Email tools" })
  ).toBeFocused();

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
    (element as MailQuilt).starterEmails = [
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
  const base = emailWith([[["Tall"], ["Short"]]]);
  const styled: BlocksDocument = {
    ...base,
    rows: [
      {
        columns: [
          {
            blocks: [
              {
                id: "s-text",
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
              { id: "s-spacer", props: { height: 24 }, type: "spacer" },
            ],
            id: "s-c1",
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
                id: "s-short",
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
            id: "s-c2",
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
        id: "s-r1",
        props: {},
      },
    ],
  };

  await openEmpty(page, [{ email: styled, name: "Styled" }]);
  await expect(card(page, "Styled")).toBeVisible();
  await settle(page);

  const cardPicture = await card(page, "Styled").evaluate((button) => {
    const readStyles = (el: Element | null | undefined) => {
      if (!(button && el)) {
        return null;
      }
      const s = getComputedStyle(el);
      return {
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
    };
    const cols = button.querySelectorAll('[data-testid="picture-column"]');
    const boxes = button.querySelectorAll('[data-testid="picture-column-box"]');
    const blocks = button.querySelectorAll('[data-testid="picture-block"]');
    const col2Rect = cols[1]?.getBoundingClientRect();
    const box2Rect = boxes[1]?.getBoundingClientRect();
    if (!(col2Rect && box2Rect)) {
      return null;
    }
    return {
      col1Box: readStyles(boxes[0]),
      col2: readStyles(cols[1]),
      col2BottomGap: Math.abs(col2Rect.bottom - box2Rect.bottom),
      col2ShiftedDown: box2Rect.top > col2Rect.top,
      spacerPad: readStyles(
        blocks[1]?.querySelector('[data-testid="spacer-pad"]')
      ),
      textBlock: readStyles(blocks[0]),
      textProse: readStyles(
        blocks[0]?.querySelector('[data-testid="picture-text"]')
      ),
    };
  });

  await card(page, "Styled").click();
  await settle(page);

  const onCanvas = await canvas(page).evaluate((element) => {
    const root = element.shadowRoot;
    const readStyles = (el: Element | null | undefined) => {
      if (!(root && el)) {
        return null;
      }
      const s = getComputedStyle(el);
      return {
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
    };
    const cols = root?.querySelectorAll('[data-testid="column"]');
    const boxes = root?.querySelectorAll('[data-testid="column-box"]');
    const blocks = root?.querySelectorAll('[data-place="block"]');
    return {
      col1Box: readStyles(boxes?.[0]),
      col2: readStyles(cols?.[1]),
      spacerPad: readStyles(
        blocks?.[1]?.querySelector('[data-testid="spacer-pad"]')
      ),
      textBlock: readStyles(blocks?.[0]),
      textProse: readStyles(blocks?.[0]?.querySelector('[role="textbox"]')),
    };
  });

  expect(cardPicture).not.toBeNull();
  expect(cardPicture?.col1Box).toStrictEqual(onCanvas.col1Box);
  expect(cardPicture?.col2?.justifyContent).toBe(onCanvas.col2?.justifyContent);
  expect(cardPicture?.col2ShiftedDown).toBeTruthy();
  expect(cardPicture?.col2BottomGap).toBeLessThan(1);
  expect(cardPicture?.textBlock).toStrictEqual(onCanvas.textBlock);
  expect(cardPicture?.textProse).toStrictEqual(onCanvas.textProse);
  expect(cardPicture?.spacerPad?.paddingTop).toBe("0px");
  expect(cardPicture?.spacerPad).toStrictEqual(onCanvas.spacerPad);
});

test("a non-iterable starterEmails value logs a console error without breaking, and recovers with an array", async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.goto("/");
  await canvas(page).evaluate((element, single) => {
    (element as MailQuilt).starterEmails = single as never;
  }, LETTER);
  await setValue(page, emailWith([]));

  await expect(canvas(page).getByTestId("start-row")).toBeVisible();
  expect(errors).toStrictEqual([
    expect.stringContaining("left out starterEmails"),
  ]);

  await canvas(page).evaluate(
    (element, list) => {
      (element as MailQuilt).starterEmails = list;
    },
    [LETTER]
  );
  await expect(card(page, "Letter")).toBeVisible();
});
