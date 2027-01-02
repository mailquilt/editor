import { createEmail } from "@mailquilt/core";
import type { BlocksDocument, Row } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import { keyFor } from "../src/key-map.js";
import { createSaveRow, suggestRowName } from "../src/save-row.js";
import type { SavedRow } from "../src/saved-rows.js";
import { createText } from "../src/text.js";

const text = createText(() => ({}));

const rowWithBlocks = (blocks: Row["columns"][number]["blocks"]): Row => ({
  columns: [{ blocks, id: "col-1", props: {}, width: 100 }],
  id: "row-1",
  props: {},
});

const headingBlock = (value: string, id = "b-h") => ({
  id,
  props: {
    align: "left" as const,
    color: "#111111",
    content: {
      content: [
        {
          content: value ? [{ text: value, type: "text" as const }] : undefined,
          type: "paragraph" as const,
        },
      ],
      type: "doc" as const,
    },
    fontSize: 28,
    level: 1 as const,
  },
  type: "heading" as const,
});

const textBlock = (value: string, id = "b-t") => ({
  id,
  props: {
    align: "left" as const,
    color: "#111111",
    content: {
      content: [
        {
          content: value ? [{ text: value, type: "text" as const }] : undefined,
          type: "paragraph" as const,
        },
      ],
      type: "doc" as const,
    },
    fontSize: 16,
  },
  type: "text" as const,
});

const keyPress = (key: string) => ({
  altKey: false,
  code: key,
  ctrlKey: false,
  isComposing: false,
  key,
  keyCode: 0,
  metaKey: false,
  repeat: false,
  shiftKey: false,
});

const noop = () => {
  // Replaced synchronously by the Promise executor.
};

const makeDeferred = () => {
  let done: () => void = noop;
  // oxlint-disable-next-line promise/avoid-new -- Deferred promise for testing async in-flight states.
  const promise = new Promise<void>((resolve) => {
    done = resolve;
  });
  return { promise, resolve: () => done() };
};

const makeHost = (saveRow?: (savedRow: SavedRow) => Promise<void> | void) => {
  const base = createEmail();
  const doc: BlocksDocument = {
    ...base,
    rows: [rowWithBlocks([headingBlock("Product footer")])],
  };
  const said: string[] = [];
  const focusCalls: unknown[] = [];
  const updates = vi.fn<() => void>();

  const controller = createSaveRow({
    announcements: { say: (words) => said.push(words) },
    email: () => doc,
    focus: {
      focusWhenRendered: (target, options) => {
        focusCalls.push({ options, target });
      },
    },
    isPhone: () => false,
    saveRow: () => saveRow,
    requestUpdate: updates,
    text,
  });

  return { controller, doc, focusCalls, said };
};

describe(suggestRowName, () => {
  it("uses the first Heading block's plain text with collapsed whitespace", () => {
    const row = rowWithBlocks([
      { id: "b-sp", props: { height: 16 }, type: "spacer" },
      headingBlock("  Spring   launch\n\tis live  "),
      textBlock("Secondary body copy"),
    ]);

    expect(suggestRowName(row, "Row 1")).toBe("Spring launch is live");
  });

  it("extracts plain text from Text blocks including hard breaks, lists, and Merge Tags", () => {
    const row = rowWithBlocks([
      headingBlock("   "),
      {
        id: "b-list",
        props: {
          align: "left",
          color: "#111111",
          content: {
            content: [
              {
                content: [
                  { text: "Hi ", type: "text" },
                  { attrs: { name: "first_name" }, type: "mergeTag" },
                  { type: "hardBreak" },
                  { text: "welcome", type: "text" },
                ],
                type: "paragraph",
              },
              {
                content: [
                  {
                    content: [
                      {
                        content: [{ text: "First item", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "listItem",
                  },
                ],
                type: "bulletList",
              },
            ],
            type: "doc",
          },
          fontSize: 16,
        },
        type: "text",
      },
    ]);

    expect(suggestRowName(row, "Row 2")).toBe(
      "Hi {{first_name}} welcome First item"
    );
  });

  it("caps long snippets cleanly at 40 characters", () => {
    const row = rowWithBlocks([
      textBlock(
        "Quarterly product release highlights and customer stories for spring"
      ),
    ]);

    const suggested = suggestRowName(row, "Row 1");
    expect([...suggested].length).toBeLessThanOrEqual(40);
    expect(suggested).toBe("Quarterly product release highlights and");
  });

  it("falls back when the Row has no Heading or Text content", () => {
    const row = rowWithBlocks([
      { id: "b-sp", props: { height: 24 }, type: "spacer" },
    ]);

    expect(suggestRowName(row, "Row 3")).toBe("Row 3");
  });
});

describe(createSaveRow, () => {
  it("opens with suggested default name, trims on submit, clones row, announces, and restores focus", async () => {
    const received: SavedRow[] = [];
    const { controller, doc, focusCalls, said } = makeHost((savedRow) => {
      received.push(savedRow);
      // Mutating the delivered copy must never affect the open document.
      (savedRow.row as Row).id = "mutated";
    });

    controller.open("row-1", "inspector", true);
    expect({
      focus: focusCalls.at(-1),
      name: controller.state?.name,
    }).toStrictEqual({
      focus: {
        options: { focusVisible: true },
        target: { on: "saveRowInput", select: true },
      },
      name: "Product footer",
    });

    controller.setName("  Footer block  ");
    await controller.submit();

    expect({
      docRowId: doc.rows[0]?.id,
      focus: focusCalls.at(-1),
      received: received.map(({ name, version }) => ({ name, version })),
      said,
      state: controller.state,
    }).toStrictEqual({
      docRowId: "row-1",
      focus: {
        options: { focusVisible: false },
        target: { action: "more-save-row", on: "more" },
      },
      received: [{ name: "Footer block", version: doc.version }],
      said: ["Saved “Footer block” to Saved Rows."],
      state: undefined,
    });
  });

  it("refuses blank names with incrementing validation count and clears on valid input", async () => {
    const onSave = vi.fn<(savedRow: SavedRow) => void>();
    const { controller } = makeHost(onSave);

    controller.open("row-1", "rowsList", false);
    controller.setName("   ");
    await controller.submit();

    expect(onSave).not.toHaveBeenCalled();
    expect(controller.state?.validationRefusals).toBe(1);

    await controller.submit();
    expect(controller.state?.validationRefusals).toBe(2);

    controller.setName("Hero");
    expect(controller.state?.validationRefusals).toBe(0);
  });

  it("guards double submits and blocks close while saving is in flight", async () => {
    const deferred = makeDeferred();
    const onSave = vi.fn<() => Promise<void>>(async () => {
      await deferred.promise;
    });
    const { controller, said } = makeHost(onSave);

    controller.open("row-1", "inspector", false);
    const first = controller.submit();
    expect(controller.state?.busy).toBe(true);

    // Double submit and close attempts while busy are ignored.
    await controller.submit();
    controller.close(true);
    expect(controller.state?.busy).toBe(true);
    expect(onSave).toHaveBeenCalledOnce();

    deferred.resolve();
    await first;

    expect({ said, state: controller.state }).toStrictEqual({
      said: ["Saved “Product footer” to Saved Rows."],
      state: undefined,
    });
  });

  it("shows host error message (or fallback), preserves entered name, and supports retry", async () => {
    let attempt = 0;
    const onSave = vi.fn<() => void>(() => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error("Server returned 500.");
      }
      if (attempt === 2) {
        throw new Error("   ");
      }
    });
    const { controller, said } = makeHost(onSave);

    controller.open("row-1", "rowsList", false);
    controller.setName("Promo banner");

    await controller.submit();
    expect({
      busy: controller.state?.busy,
      error: controller.state?.hostError?.message,
      name: controller.state?.name,
    }).toStrictEqual({
      busy: false,
      error: "Server returned 500.",
      name: "Promo banner",
    });

    await controller.submit();
    expect({
      error: controller.state?.hostError?.message,
      name: controller.state?.name,
    }).toStrictEqual({
      error: "Couldn't save this Row. Try again.",
      name: "Promo banner",
    });

    await controller.submit();
    expect({ said, state: controller.state }).toStrictEqual({
      said: ["Saved “Promo banner” to Saved Rows."],
      state: undefined,
    });
  });

  it("ignores late async settlement after reset", async () => {
    const deferred = makeDeferred();
    const { controller, said } = makeHost(async () => {
      await deferred.promise;
    });

    controller.open("row-1", "inspector", false);
    const pending = controller.submit();
    controller.reset();
    deferred.resolve();
    await pending;

    expect({ said, state: controller.state }).toStrictEqual({
      said: [],
      state: undefined,
    });
  });

  it("prunes when the open Row is removed while idle", () => {
    const { controller } = makeHost(vi.fn<(savedRow: SavedRow) => void>());

    controller.open("row-1", "inspector", false);
    expect(controller.state).toBeDefined();

    controller.prune(new Set(["other-row"]));
    expect(controller.state).toBeUndefined();
  });

  it("strips syncedRowId and syncedRowName on submit while keeping lock and original Row intact", async () => {
    const received: SavedRow[] = [];
    const { controller, doc } = makeHost((savedRow) => {
      received.push(savedRow);
    });
    const row = doc.rows[0] as Row;
    row.props = {
      backgroundColor: "#fafafa",
      lock: { content: true },
      syncedRowId: "footer-sync",
      syncedRowName: "Global footer",
    };

    controller.open("row-1", "inspector", false);
    await controller.submit();

    const saved = received[0]?.row as Row;
    expect({
      hasSyncedId: "syncedRowId" in saved.props,
      hasSyncedName: "syncedRowName" in saved.props,
      originalProps: row.props,
      savedProps: saved.props,
    }).toStrictEqual({
      hasSyncedId: false,
      hasSyncedName: false,
      originalProps: {
        backgroundColor: "#fafafa",
        lock: { content: true },
        syncedRowId: "footer-sync",
        syncedRowName: "Global footer",
      },
      savedProps: {
        backgroundColor: "#fafafa",
        lock: { content: true },
      },
    });
  });
});

describe("saveRowPopover key scope", () => {
  it("closes on Escape and leaves typing keys to the input", () => {
    expect(keyFor("saveRowPopover", keyPress("Escape"))).toStrictEqual({
      action: "closeSaveRow",
      keepsDefault: false,
      stops: true,
    });
    expect(keyFor("saveRowPopover", keyPress("/"))).toBeUndefined();
    expect(keyFor("saveRowPopover", keyPress("Backspace"))).toBeUndefined();
  });
});
