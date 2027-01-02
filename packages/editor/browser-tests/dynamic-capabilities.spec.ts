import type { BlocksDocument } from "@mailquilt/core";
import { expect } from "@playwright/test";

import type { MailquiltEditor } from "../src/mailquilt-editor.js";
import type { MailquiltShell } from "../src/mailquilt-shell.js";
import {
  canvas,
  currentValue,
  morePanel,
  openBlank,
  setValue,
  test,
} from "./helpers.js";

const buildDoc = (): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "b-plain",
              props: {
                content: {
                  content: [
                    {
                      content: [{ text: "Plain row copy.", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "c-plain",
          props: {},
          width: 100,
        },
      ],
      id: "r-plain",
      props: {},
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "b-saved",
              props: {
                content: {
                  content: [
                    {
                      content: [{ text: "Saved dynamic copy.", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "c-saved",
          props: {},
          width: 100,
        },
      ],
      id: "r-saved",
      props: {
        condition: {
          match: "all",
          rules: [{ field: "tags", operator: "contains", value: "vip" }],
        },
        loop: { collection: "order.items", itemAlias: "item" },
      },
    },
  ],
  settings: {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    width: 600,
  },
  version: 7,
});

test.describe("Dynamic capability gates", () => {
  test("restricts operator choices, defaults new conditions/rules to first allowed operator, hides loop creation, and keeps saved rules visible and removable", async ({
    page,
  }) => {
    await openBlank(page);
    await setValue(page, buildDoc());
    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      mq.mergeTagSyntax = "liquid";
      mq.personas = [{ id: "p1", name: "Ada", values: { plan: "pro" } }];
      mq.dynamic = { conditions: ["exists", "notExists"], loops: false };
      mq.select({ rowId: "r-plain" });
    });

    const inspector = morePanel(page);
    await expect(inspector.getByTestId("inspector-condition")).toBeVisible();
    await expect(inspector.getByTestId("inspector-repeat")).toHaveCount(0);

    // Creating a new condition uses "exists" (the first allowed operator), not "equals".
    await inspector.locator('[data-action="add-condition"]').click();
    const afterAdd = await currentValue(page);
    expect(afterAdd.rows[0]?.props.condition).toStrictEqual({
      match: "all",
      rules: [{ field: "plan", operator: "exists" }],
    });
    const firstSelect = inspector
      .locator('[data-testid="inspector-condition"] select')
      .first();
    await expect(firstSelect.locator("option")).toHaveText([
      "exists",
      "is empty",
    ]);

    // Adding a second rule also uses the first allowed operator.
    await inspector.locator('[data-action="add-condition-rule"]').click();
    const afterRule = await currentValue(page);
    expect(afterRule.rows[0]?.props.condition?.rules[1]).toStrictEqual({
      field: "tier",
      operator: "exists",
    });

    // Existing saved "contains" condition and existing saved loop remain visible and removable.
    await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).select({ rowId: "r-saved" })
    );
    await expect(inspector.getByTestId("inspector-condition")).toBeVisible();
    await expect(inspector.getByTestId("inspector-repeat")).toBeVisible();
    const savedSelect = inspector
      .locator('[data-testid="inspector-condition"] select')
      .first();
    await expect(savedSelect).toHaveValue("contains");
    await expect(savedSelect.locator("option")).toHaveText([
      "contains",
      "exists",
      "is empty",
    ]);

    // Switching an out-of-allowlist saved operator to the first allowed operator
    // keeps the select's rendered value synced with the saved document.
    await savedSelect.selectOption("exists");
    await expect(savedSelect).toHaveValue("exists");
    await expect(savedSelect.locator("option")).toHaveText([
      "exists",
      "is empty",
    ]);
    const afterSwitch = await currentValue(page);
    expect(afterSwitch.rows[1]?.props.condition?.rules[0]).toStrictEqual({
      field: "tags",
      operator: "exists",
    });

    await inspector.locator('[data-action="remove-condition"]').click();
    await inspector.locator('[data-action="remove-repeat"]').click();
    const afterRemove = await currentValue(page);
    expect(afterRemove.rows[1]?.props.condition).toBeUndefined();
    expect(afterRemove.rows[1]?.props.loop).toBeUndefined();
    // Conditions remain creatable (allowlist non-empty), while loops are hidden.
    await expect(
      inspector.locator('[data-action="add-condition"]')
    ).toBeVisible();
    await expect(inspector.getByTestId("inspector-repeat")).toHaveCount(0);
  });

  test("hides both creation sections cleanly when conditions and loops are false even with personas and mergeTagSyntax set", async ({
    page,
  }) => {
    await openBlank(page);
    await setValue(page, buildDoc());
    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      mq.mergeTagSyntax = "liquid";
      mq.personas = [{ id: "p1", name: "Ada", values: { plan: "pro" } }];
      mq.dynamic = { conditions: false, loops: false };
      mq.select({ rowId: "r-plain" });
    });

    const inspector = morePanel(page);
    await expect(inspector.getByTestId("inspector-condition")).toHaveCount(0);
    await expect(inspector.getByTestId("inspector-repeat")).toHaveCount(0);
  });

  test("forwards dynamic capabilities from mailquilt-shell to mailquilt-editor", async ({
    page,
  }) => {
    await openBlank(page);
    const result = await page.evaluate(async (doc) => {
      const shell = document.createElement("mailquilt-shell") as MailquiltShell;
      shell.mergeTagSyntax = "liquid";
      shell.personas = [{ id: "p1", name: "Ada", values: { plan: "pro" } }];
      shell.dynamic = { conditions: ["exists"], loops: false };
      shell.value = doc;
      document.body.append(shell);
      await shell.updateComplete;
      const inner = shell.shadowRoot?.querySelector(
        "mailquilt-editor"
      ) as MailquiltEditor | null;
      await inner?.updateComplete;
      const forwarded = inner?.dynamic;
      inner?.select({ rowId: "r-plain" });
      await inner?.updateComplete;
      const hasCondition =
        inner?.shadowRoot?.querySelectorAll(
          '[data-testid="inspector-condition"]'
        ).length ?? -1;
      const hasRepeat =
        inner?.shadowRoot?.querySelectorAll('[data-testid="inspector-repeat"]')
          .length ?? -1;
      shell.remove();
      return { forwarded, hasCondition, hasRepeat };
    }, buildDoc());

    expect(result).toStrictEqual({
      forwarded: { conditions: ["exists"], loops: false },
      hasCondition: 1,
      hasRepeat: 0,
    });
  });

  test("refreshes Full HTML Mode preview when swapping custom mergeTagSyntax hook functions", async ({
    page,
  }) => {
    await openBlank(page);
    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      mq.allowHtmlMode = true;
      mq.mergeTagSyntax = {
        close: "}",
        formatMergeTag: (name) => `DIALECT_A_${name}`,
        open: "${",
      };
      mq.value = {
        html: "<p>Hello {{first_name}}</p>",
        kind: "html",
        settings: { language: "en", preheader: "Hi" },
        version: 7,
      };
    });

    const previewFrame = canvas(page).locator("iframe.html-preview-iframe");
    await expect(previewFrame).toHaveAttribute(
      "srcdoc",
      /DIALECT_A_first_name/u
    );

    await canvas(page).evaluate((el) => {
      const mq = el as MailquiltEditor;
      mq.mergeTagSyntax = {
        close: "}",
        formatMergeTag: (name) => `DIALECT_B_${name}`,
        open: "${",
      };
    });

    await expect(previewFrame).toHaveAttribute(
      "srcdoc",
      /DIALECT_B_first_name/u
    );
  });
});
