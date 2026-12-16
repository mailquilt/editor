import { describe, expect, it } from "vitest";

import {
  BUILTIN_CUSTOM_BLOCKS,
  countdownBlock,
  createEditor,
  createEmail,
  defineCustomBlock,
  loadDocument,
} from "../src/index.js";

const setup = (
  customBlocks?: Parameters<typeof createEditor>[0]["customBlocks"]
) => {
  const email = createEmail();
  const editor = createEditor({
    ...(customBlocks === undefined ? {} : { customBlocks }),
    document: email,
  });
  const columnId = editor.getDocument().rows[0]?.columns[0]?.id as string;
  return { columnId, editor };
};

interface ProductCardProps {
  title: string;
  price: number;
}

const productCardBlock = defineCustomBlock<ProductCardProps>({
  category: "Commerce",
  defaults: { price: 29, title: "Starter Kit" },
  description: "Displays a product with price.",
  fields: [
    { key: "title", label: "Title", required: true, type: "text" },
    { key: "price", label: "Price", min: 0, type: "number" },
  ],
  label: "Product Card",
  renderHtml: (props) =>
    `<div><strong>${props.title}</strong><span>$${props.price}</span></div>`,
  type: "acme:product-card",
  validate: (raw) => {
    if (typeof raw.title !== "string" || raw.title.trim() === "") {
      return { ok: false, reason: "Product title must be a non-empty string" };
    }
    if (typeof raw.price !== "number" || raw.price < 0) {
      return {
        ok: false,
        reason: "Product price must be a non-negative number",
      };
    }
    return { ok: true, value: { price: raw.price, title: raw.title } };
  },
});

describe(defineCustomBlock, () => {
  it("freezes a valid definition and preserves its metadata", () => {
    expect(Object.isFrozen(productCardBlock)).toBe(true);
    expect(Object.isFrozen(productCardBlock.fields)).toBe(true);
    expect(productCardBlock.type).toBe("acme:product-card");
    expect(BUILTIN_CUSTOM_BLOCKS).toContain(countdownBlock);
  });

  it.each([
    ["uppercase letters", "Acme:Card", /Invalid custom block type/u],
    ["built-in text collision", "text", /collides with a built-in/u],
  ])("refuses %s", (_case, badType, message) => {
    expect(() =>
      defineCustomBlock({
        defaults: {},
        fields: [],
        label: "Bad",
        renderHtml: () => "",
        type: badType,
      })
    ).toThrow(message);
  });

  it("refuses blank labels", () => {
    expect(() =>
      defineCustomBlock({
        defaults: {},
        fields: [],
        label: "   ",
        renderHtml: () => "",
        type: "acme:blank",
      })
    ).toThrow(/non-empty string label/u);
  });
});

describe("custom Block", () => {
  it("loads an unregistered custom block without refusing it", () => {
    const email = createEmail();
    email.rows[0]?.columns[0]?.blocks.push({
      id: "custom-1",
      props: {
        customType: "vendor:widget",
        data: { count: 3, nested: { ok: true } },
      },
      type: "custom",
    });

    const loaded = loadDocument(email);
    expect(loaded).toStrictEqual({ document: email, ok: true });
  });

  it("refuses invalid customType or non-object data", () => {
    const base = createEmail();
    const badType = structuredClone(base);
    badType.rows[0]?.columns[0]?.blocks.push({
      id: "c1",
      props: { customType: "Bad Type", data: {} },
      type: "custom",
    });
    expect(loadDocument(badType)).toMatchObject({ ok: false });

    const arrayData = structuredClone(base);
    arrayData.rows[0]?.columns[0]?.blocks.push({
      id: "c2",
      props: { customType: "acme:ok", data: ["not-an-object"] as never },
      type: "custom",
    });
    expect(loadDocument(arrayData)).toMatchObject({ ok: false });
  });

  it("applies registered defaults when data is omitted and validates on insert and update", () => {
    const { columnId, editor } = setup([productCardBlock]);

    const inserted = editor.apply({
      blockType: "custom",
      columnId,
      index: 0,
      props: { customType: "acme:product-card" },
      type: "insertBlock",
    });
    expect(inserted).toMatchObject({ ok: true });
    const blockId = inserted.ok ? (inserted.createdId as string) : "";
    const block = editor.getDocument().rows[0]?.columns[0]?.blocks[0];
    expect(block).toMatchObject({
      props: {
        customType: "acme:product-card",
        data: { price: 29, title: "Starter Kit" },
      },
      type: "custom",
    });

    expect(
      editor.apply({
        blockId,
        props: { data: { price: -5, title: "Starter Kit" } },
        type: "updateBlockProps",
      })
    ).toMatchObject({
      code: "invalidProps",
      ok: false,
      reason: expect.stringContaining("non-negative"),
    });

    expect(
      editor.apply({
        blockId,
        props: { data: { price: 49, title: "Pro Kit" } },
        type: "updateBlockProps",
      })
    ).toStrictEqual({ ok: true });
  });

  it("validates built-in countdownBlock dates and image URLs", () => {
    const { columnId, editor } = setup();

    expect(
      editor.apply({
        blockType: "custom",
        columnId,
        index: 0,
        props: {
          customType: "countdown",
          data: { targetDate: "not-a-date" },
        },
        type: "insertBlock",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });

    expect(
      editor.apply({
        blockType: "custom",
        columnId,
        index: 0,
        props: {
          customType: "countdown",
          data: {
            // oxlint-disable-next-line no-script-url -- Security test ensuring javascript: imageUrl is rejected.
            imageUrl: "javascript:alert(1)",
            targetDate: "2027-01-01T00:00:00Z",
          },
        },
        type: "insertBlock",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });

    expect(
      editor.apply({
        blockType: "custom",
        columnId,
        index: 0,
        props: {
          customType: "countdown",
          data: { targetDate: "{{sale_end}}" },
        },
        type: "insertBlock",
      })
    ).toMatchObject({ ok: true });
  });

  it("enforces WCAG AA 4.5:1 contrast for 18px pill digits and checks label contrast", () => {
    const email = createEmail();
    // 3.95:1 passes 3:1 (24px boxed) but fails 4.5:1 (18px bold pill).
    const pillProblems = countdownBlock.check?.(
      {
        backgroundColor: "#ffffff",
        digitColor: "#808080",
        label: "Ends soon",
        labelColor: "#14161a",
        style: "pill",
        targetDate: "2027-01-01T00:00:00Z",
      },
      { settings: email.settings, style: email.settings.style ?? {} }
    );
    expect(pillProblems).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "low-countdown-contrast",
          field: "digitColor",
        }),
      ])
    );

    // 3.95:1 passes 3:1 for 24px bold boxed digits, while #e5e5e5 fails label contrast.
    const boxedProblems = countdownBlock.check?.(
      {
        backgroundColor: "#ffffff",
        digitColor: "#808080",
        label: "Ends soon",
        labelColor: "#e5e5e5",
        style: "boxed",
        targetDate: "2027-01-01T00:00:00Z",
      },
      { settings: email.settings, style: email.settings.style ?? {} }
    );
    expect(boxedProblems?.some((p) => p.field === "digitColor")).toBe(false);
    expect(boxedProblems).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "low-countdown-contrast",
          field: "labelColor",
        }),
      ])
    );
  });

  it("handles malformed unvalidated Custom Block data safely in check, renderHtml, and renderText", () => {
    const malformed = {
      backgroundColor: 123,
      digitColor: null,
      expiredMessage: true,
      imageUrl: 456,
      label: 789,
      labelColor: {},
      style: 99,
      targetDate: 123,
    } as never;
    const renderCtx = {
      settings: {
        backgroundColor: "#ffffff",
        fontFamily: "Arial, sans-serif",
        width: 600,
      },
      style: {},
    };
    const checkCtx = {
      settings: renderCtx.settings,
      style: {},
    };

    expect(() => countdownBlock.check?.(malformed, checkCtx)).not.toThrow();
    expect(() => countdownBlock.renderHtml(malformed, renderCtx)).not.toThrow();
    expect(() =>
      countdownBlock.renderText?.(malformed, renderCtx)
    ).not.toThrow();

    const unsafeUrlHtml = countdownBlock.renderHtml(
      {
        // oxlint-disable-next-line no-script-url -- Adversarial XSS test case.
        imageUrl: "javascript:alert(1)",
        targetDate: "2099-01-01T00:00:00Z",
      },
      renderCtx
    );
    // oxlint-disable-next-line no-script-url -- Adversarial XSS test assertion.
    expect(unsafeUrlHtml).not.toContain("javascript:");
  });

  it("rejects non-JSON values and prototype keys in Custom Block data", () => {
    const { editor } = setup();
    const doc = editor.getDocument();

    const withData = (id: string, data: Record<string, unknown>) => {
      const next = structuredClone(doc);
      next.rows[0]?.columns[0]?.blocks.push({
        id,
        props: { customType: "any-custom", data },
        type: "custom",
      });
      return next;
    };

    expect({
      fn: loadDocument(withData("custom-fn", { cb: () => "nope" })).ok,
      nan: loadDocument(withData("custom-nan", { score: Number.NaN })).ok,
      proto: loadDocument(
        withData(
          "custom-proto",
          JSON.parse('{"nested":{"__proto__":{"polluted":true}}}')
        )
      ).ok,
    }).toStrictEqual({ fn: false, nan: false, proto: false });
  });

  it("deep-clones nested Custom Block data on insert, update, and loadDocument", () => {
    const { columnId, editor } = setup();
    const getCustomData = (
      doc: ReturnType<typeof editor.getDocument>,
      id: string
    ) => {
      const block = doc.rows[0]?.columns[0]?.blocks.find((b) => b.id === id);
      return block?.type === "custom" ? block.props.data : undefined;
    };

    const nested = { tag: "v1" };
    const inserted = editor.apply({
      blockType: "custom",
      columnId,
      index: 0,
      props: { customType: "free-custom", data: { nested } },
      type: "insertBlock",
    });
    nested.tag = "mutated-after-insert";
    const blockId = inserted.ok ? (inserted.createdId ?? "") : "";
    expect(getCustomData(editor.getDocument(), blockId)).toStrictEqual({
      nested: { tag: "v1" },
    });

    const nextNested = { tag: "v2" };
    editor.apply({
      blockId,
      props: { data: { nested: nextNested } },
      type: "updateBlockProps",
    });
    nextNested.tag = "mutated-after-update";
    expect(getCustomData(editor.getDocument(), blockId)).toStrictEqual({
      nested: { tag: "v2" },
    });

    const rawDoc = editor.getDocument();
    const loaded = loadDocument(rawDoc);
    const rawData = getCustomData(rawDoc, blockId);
    if (rawData) {
      (rawData.nested as { tag: string }).tag = "mutated-input";
    }
    expect(
      loaded.ok && loaded.document.kind === "blocks"
        ? getCustomData(loaded.document, blockId)
        : undefined
    ).toStrictEqual({ nested: { tag: "v2" } });
  });
});

describe("html Block", () => {
  it("accepts raw HTML strings with Box and device props and refuses non-strings", () => {
    const { columnId, editor } = setup();

    const inserted = editor.apply({
      blockType: "html",
      columnId,
      index: 0,
      props: {
        boxBackgroundColor: "#fafafa",
        html: "<p>Hello {{first_name}}</p>",
        showOn: "desktop",
      },
      type: "insertBlock",
    });
    expect(inserted).toMatchObject({ ok: true });

    expect(
      editor.apply({
        blockType: "html",
        columnId,
        index: 0,
        props: { html: 42 } as never,
        type: "insertBlock",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });
  });
});

describe("table Block", () => {
  it("inserts a valid starter table and accepts styling overrides", () => {
    const { columnId, editor } = setup();

    const inserted = editor.apply({
      blockType: "table",
      columnId,
      index: 0,
      type: "insertBlock",
    });
    expect(inserted).toMatchObject({ ok: true });

    const blockId = inserted.ok ? (inserted.createdId as string) : "";
    expect(
      editor.apply({
        blockId,
        props: {
          borderColor: "#d4d4d8",
          cellPadding: 12,
          fontSize: 15,
          headerBackgroundColor: "#14161a",
          headerRow: true,
          headerTextColor: "#ffffff",
          phone: { fontSize: 13 },
          striped: true,
        },
        type: "updateBlockProps",
      })
    ).toStrictEqual({ ok: true });
  });

  it("refuses non-rectangular rows and out-of-range table dimensions", () => {
    const { columnId, editor } = setup();
    const inserted = editor.apply({
      blockType: "table",
      columnId,
      index: 0,
      type: "insertBlock",
    });
    const blockId = inserted.ok ? (inserted.createdId as string) : "";

    expect(
      editor.apply({
        blockId,
        props: {
          rows: [[{ text: "A" }, { text: "B" }], [{ text: "Only one cell" }]],
        },
        type: "updateBlockProps",
      })
    ).toMatchObject({
      code: "invalidProps",
      ok: false,
      reason: expect.stringContaining("same number of columns"),
    });

    expect(
      editor.apply({
        blockId,
        props: { rows: [] },
        type: "updateBlockProps",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });

    expect(
      editor.apply({
        blockId,
        props: {
          rows: [Array.from({ length: 9 }, (_, i) => ({ text: `Col ${i}` }))],
        },
        type: "updateBlockProps",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });

    expect(
      editor.apply({
        blockId,
        props: { cellPadding: 33 },
        type: "updateBlockProps",
      })
    ).toMatchObject({ code: "invalidProps", ok: false });
  });
});
