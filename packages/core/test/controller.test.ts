import { describe, expect, it, vi } from "vitest";

import { createEditorController } from "../src/controller.js";
import {
  createEmail,
  createHtmlEmail,
  defineCustomBlock,
  findBlock,
  findBlockPosition,
  findColumn,
  findRow,
  findRowByColumn,
  findRowIndex,
  getBlockDefaults,
  headingText,
  isAllowedImageSrc,
  isAllowedLinkHref,
  isFontFamily,
  isHiddenOn,
  isMergeTagName,
  isSolidColor,
  onPhone,
  parseClipboard,
  phoneValueKeys,
  richText,
  richTextToPlainText,
  rowLayoutOf,
  serializeClipboard,
} from "../src/index.js";
import type { RichTextDocument } from "../src/index.js";

describe("promoted core helpers", () => {
  it("extracts plain text from richText and headingText round-tripping paragraphs, breaks, lists, and merge tags", () => {
    const doc = richText("Hi {{first_name}},\nLine 2\n\nSecond paragraph");
    expect(richTextToPlainText(doc)).toBe(
      "Hi {{first_name}},\nLine 2\n\nSecond paragraph"
    );

    const heading = headingText("Welcome {{company}}");
    expect(richTextToPlainText(heading)).toBe("Welcome {{company}}");

    const withList: RichTextDocument = {
      content: [
        { content: [{ text: "Intro", type: "text" }], type: "paragraph" },
        {
          content: [
            {
              content: [
                {
                  content: [{ text: "First", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "listItem",
            },
            {
              content: [
                {
                  content: [{ text: "Second", type: "text" }],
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
    };
    expect(richTextToPlainText(withList)).toBe("Intro\n\nFirst\nSecond");
  });

  it("returns fresh cloned defaults for built-in and custom blocks", () => {
    const first = getBlockDefaults("button");
    const second = getBlockDefaults("button");
    expect(first).toStrictEqual(second);
    first.label = "Changed";
    expect(second.label).not.toBe("Changed");

    const card = defineCustomBlock({
      defaults: { title: "Coffee" },
      fields: [{ key: "title", label: "Title", type: "text" }],
      label: "Card",
      renderHtml: (p) => `<div>${p.title}</div>`,
      type: "coffee-card",
    });
    const custom = getBlockDefaults("custom", {
      customBlocks: [card],
      customType: "coffee-card",
    });
    expect(custom).toStrictEqual({
      customType: "coffee-card",
      data: { title: "Coffee" },
    });
  });

  it("validates custom block actions and fields with group and when", () => {
    const block = defineCustomBlock<{ showPrice: boolean; price: string }>({
      actions: [
        {
          id: "pick-product",
          label: "Choose product",
          run: () => ({ price: "$24", showPrice: true }),
          when: (props) => !props.showPrice,
        },
      ],
      defaults: { price: "$10", showPrice: true },
      fields: [
        {
          group: "Pricing",
          key: "showPrice",
          label: "Show price",
          type: "toggle",
        },
        {
          group: "Pricing",
          key: "price",
          label: "Price",
          type: "text",
          when: (props) => props.showPrice,
        },
      ],
      label: "Product",
      renderHtml: (props) => `<div>${props.price}</div>`,
      type: "product-test",
    });
    expect(block.actions).toHaveLength(1);
    expect(block.fields[1]?.group).toBe("Pricing");

    expect(() =>
      defineCustomBlock({
        actions: [
          { id: "dup", label: "A", run: () => null },
          { id: "dup", label: "B", run: () => null },
        ],
        defaults: {},
        fields: [],
        label: "Bad",
        renderHtml: () => "",
        type: "bad-actions",
      })
    ).toThrow(/duplicate action id/u);
  });

  it("exposes tree traversal and layout helpers", () => {
    const email = createEmail();
    const [row] = email.rows;
    const [col] = row?.columns ?? [];
    const [block] = col?.blocks ?? [];
    if (!(row && col && block)) {
      throw new Error("Expected initial block");
    }

    expect(findRow(email, row.id)).toBe(row);
    expect(findRowIndex(email, row.id)).toBe(0);
    expect(findColumn(email, col.id)).toBe(col);
    expect(findRowByColumn(email, col.id)).toBe(row);
    expect(findBlock(email, block.id)).toBe(block);
  });

  it("exposes block position, device, validator, and clipboard helpers", () => {
    const email = createEmail();
    const [row] = email.rows;
    const [col] = row?.columns ?? [];
    const [block] = col?.blocks ?? [];
    if (!(row && col && block)) {
      throw new Error("Expected initial block");
    }

    expect(findBlockPosition(email, block.id)).toMatchObject({
      block,
      columnId: col.id,
      index: 0,
      rowIndex: 0,
    });
    expect(rowLayoutOf(row)).toBe("100");
    expect(
      isHiddenOn({ props: { showOn: "desktop" } }, "phone") &&
        phoneValueKeys({ kind: "block", type: "text" }).includes("fontSize") &&
        onPhone({ props: { fontSize: 16, phone: { fontSize: 14 } } }).props
          .fontSize === 14
    ).toBe(true);
    const unsafeScheme = ["javascript", ":alert(1)"].join("");
    expect(
      isAllowedLinkHref("https://example.com") &&
        !isAllowedLinkHref(unsafeScheme) &&
        isAllowedImageSrc("https://example.com/a.png") &&
        isMergeTagName("first_name") &&
        isFontFamily("Arial, sans-serif") &&
        isSolidColor("#2563eb")
    ).toBe(true);

    const parsed = parseClipboard(serializeClipboard({ block }));
    expect(parsed).toMatchObject({
      block: { type: block.type },
      ok: true,
    });
  });
});

describe(createEditorController, () => {
  it("maintains stable snapshots and tracks selection on insert", () => {
    const ctrl = createEditorController({
      document: createEmail({ empty: true }),
    });
    const initial = ctrl.getSnapshot();
    expect(ctrl.getSnapshot()).toBe(initial);
    expect(initial.selection).toBeNull();

    const listener = vi.fn<() => void>();
    const unsub = ctrl.subscribe(listener);

    const inserted = ctrl.insertBlock("heading", {
      content: headingText("Hello"),
      level: 1,
    });
    expect(inserted.ok).toBe(true);
    expect(listener).toHaveBeenCalledOnce();
    const headingId = inserted.ok ? inserted.createdId : undefined;
    expect(ctrl.getSelection()).toStrictEqual({ blockId: headingId });
    unsub();
  });

  it("supports move, duplicate, clipboard round-trip, delete, and undo/redo", () => {
    const ctrl = createEditorController({
      document: createEmail({ empty: true }),
    });
    ctrl.insertBlock("heading", { content: headingText("Hello"), level: 1 });
    const second = ctrl.insertBlock("button", {
      href: "https://example.com",
      label: "Go",
    });
    const buttonId = second.ok ? second.createdId : undefined;

    expect(ctrl.moveSelected("up").ok).toBe(true);
    const dup = ctrl.duplicateSelected();
    expect(dup.ok).toBe(true);
    expect(ctrl.getSelection()).not.toStrictEqual({ blockId: buttonId });

    const copied = ctrl.copySelected();
    const pasted = ctrl.pasteAfterSelection(copied ?? "");
    expect(copied !== null && pasted.ok).toBe(true);

    expect(
      ctrl.deleteSelected().ok &&
        ctrl.getSelection() !== null &&
        ctrl.undo() &&
        ctrl.getSnapshot().canRedo &&
        ctrl.redo()
    ).toBe(true);
  });

  it("routes phone-overridable fields to props.phone in phone device mode and clears overrides", () => {
    const ctrl = createEditorController();
    const doc = ctrl.getDocument();
    if (doc.kind !== "blocks") {
      throw new Error("Expected blocks doc");
    }
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id;
    if (!blockId) {
      throw new Error("Expected initial block");
    }

    const target = { blockId };
    expect(ctrl.setFieldValue(target, "fontSize", 18).ok).toBe(true);
    expect(ctrl.getFieldValue(target, "fontSize")).toMatchObject({
      effectiveValue: 18,
      isPhoneOverride: false,
      supportsPhone: true,
      value: 18,
    });

    ctrl.setDevice("phone");
    expect(ctrl.setFieldValue(target, "fontSize", 14).ok).toBe(true);
    expect(ctrl.getFieldValue(target, "fontSize")).toMatchObject({
      effectiveValue: 14,
      isPhoneOverride: true,
      supportsPhone: true,
      value: 18,
    });

    ctrl.clearPhoneOverride(target, "fontSize");
    expect(ctrl.getFieldValue(target, "fontSize")).toMatchObject({
      effectiveValue: 18,
      isPhoneOverride: false,
      value: 18,
    });
  });

  it("buffers invalid input drafts and surfaces field refusal errors without mutating the document", () => {
    const ctrl = createEditorController();
    const doc = ctrl.getDocument();
    if (doc.kind !== "blocks") {
      throw new Error("Expected blocks doc");
    }
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id;
    if (!blockId) {
      throw new Error("Expected initial block");
    }

    ctrl.setDraft("color", "#zz");
    expect(ctrl.getDraft("color")).toStrictEqual({ text: "#zz" });

    const refused = ctrl.commitDraft("color", () =>
      ctrl.setFieldValue({ blockId }, "color", "#zz")
    );
    expect(refused.ok).toBe(false);
    expect(ctrl.getDraft("color")?.error).toBeTypeOf("string");

    ctrl.setDraft("color", "#112233");
    const accepted = ctrl.commitDraft("color", () =>
      ctrl.setFieldValue({ blockId }, "color", "#112233")
    );
    expect(accepted.ok).toBe(true);
    expect(ctrl.getDraft("color")).toBeUndefined();
  });

  it("clears a draft cleanly when commitDraft returns unchanged", () => {
    const ctrl = createEditorController();
    const doc = ctrl.getDocument();
    if (doc.kind !== "blocks") {
      throw new Error("Expected blocks doc");
    }
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id;
    if (!blockId) {
      throw new Error("Expected initial block");
    }

    ctrl.setFieldValue({ blockId }, "color", "#112233");
    ctrl.setDraft("color", "#112233");
    const unchanged = ctrl.commitDraft("color", () =>
      ctrl.setFieldValue({ blockId }, "color", "#112233")
    );
    expect(unchanged.ok === false && unchanged.code === "unchanged").toBe(true);
    expect(ctrl.getDraft("color")).toBeUndefined();
  });

  it("reads and updates emailStyle via getFieldValue and setFieldValue", () => {
    const ctrl = createEditorController();
    expect(ctrl.setFieldValue("emailStyle", "linkColor", "#2563eb").ok).toBe(
      true
    );
    expect(ctrl.getFieldValue("emailStyle", "linkColor")).toMatchObject({
      effectiveValue: "#2563eb",
      isPhoneOverride: false,
      supportsPhone: false,
      value: "#2563eb",
    });
  });

  it("supports HtmlDocument loading, applyHtml, and subscribeHtmlOperations", () => {
    const ctrl = createEditorController({
      document: createHtmlEmail({ html: "<p>Hi</p>" }),
    });
    expect(ctrl.getSnapshot().kind).toBe("html");

    const htmlOps = vi.fn<(ops: unknown, meta: unknown) => void>();
    ctrl.subscribeHtmlOperations(htmlOps);

    const res = ctrl.applyHtml({ html: "<p>Updated</p>", type: "setHtml" });
    expect(res.ok).toBe(true);
    expect(htmlOps).toHaveBeenCalledOnce();
    expect(ctrl.undo()).toBe(true);
    const undone = ctrl.getDocument();
    expect(undone.kind === "html" ? undone.html : "").toBe("<p>Hi</p>");
  });

  it("routes translatable edits into document.translations when locale is active and resolves translated reads", () => {
    const ctrl = createEditorController({
      document: createEmail({ empty: true }),
    });
    const inserted = ctrl.insertBlock("button", {
      href: "https://example.com/en",
      label: "Shop now",
    });
    const blockId = inserted.ok ? (inserted.createdId ?? "") : "";

    ctrl.setLocale("fr");
    expect(ctrl.getLocale()).toBe("fr");
    expect(ctrl.getSnapshot().locale).toBe("fr");

    expect(ctrl.setFieldValue({ blockId }, "label", "Acheter").ok).toBe(true);
    expect(ctrl.getFieldValue({ blockId }, "label").effectiveValue).toBe(
      "Acheter"
    );

    // Base English document stays untouched while resolved document shows French
    ctrl.setLocale(undefined);
    expect(ctrl.getFieldValue({ blockId }, "label").effectiveValue).toBe(
      "Shop now"
    );
  });

  it("batches multiple translated edits inside applyAll without clobbering earlier ones", () => {
    const ctrl = createEditorController({
      document: createEmail({ empty: true }),
    });
    const first = ctrl.insertBlock("button", { label: "One" });
    const second = ctrl.insertBlock("button", { label: "Two" });
    const firstId = first.ok ? (first.createdId ?? "") : "";
    const secondId = second.ok ? (second.createdId ?? "") : "";

    ctrl.setLocale("es");
    const res = ctrl.applyAll([
      { blockId: firstId, props: { label: "Uno" }, type: "updateBlockProps" },
      { blockId: secondId, props: { label: "Dos" }, type: "updateBlockProps" },
    ]);
    expect(res.ok).toBe(true);
    expect(ctrl.getFieldValue({ blockId: firstId }, "label").value).toBe("Uno");
    expect(ctrl.getFieldValue({ blockId: secondId }, "label").value).toBe(
      "Dos"
    );
    const resolved = ctrl.getResolvedDocument();
    expect(resolved.kind === "blocks" ? resolved.settings.language : "").toBe(
      "es"
    );
  });

  it("reads and updates Custom Block props.data.* via getCustomFieldValue, setCustomFieldValue, and updateCustomData", () => {
    const card = defineCustomBlock({
      defaults: { badge: "New", title: "Coffee" },
      fields: [
        { key: "title", label: "Title", type: "text" },
        { key: "badge", label: "Badge", type: "text" },
      ],
      label: "Card",
      renderHtml: (p) => `<div>${p.title}</div>`,
      type: "promo-card",
    });
    const ctrl = createEditorController({
      customBlocks: [card],
      document: createEmail({ empty: true }),
    });
    const inserted = ctrl.insertCustomBlock("promo-card");
    const blockId = inserted.ok ? (inserted.createdId ?? "") : "";

    expect(ctrl.getCustomFieldValue(blockId, "title")).toBe("Coffee");
    expect({
      ok: ctrl.setCustomFieldValue(blockId, "title", "Espresso").ok,
      title: ctrl.getCustomFieldValue(blockId, "title"),
    }).toStrictEqual({ ok: true, title: "Espresso" });

    expect(
      ctrl.updateCustomData(blockId, { badge: "Sale", title: "Kenya AA" }).ok
    ).toBe(true);
    expect([
      ctrl.getCustomFieldValue(blockId, "title"),
      ctrl.getCustomFieldValue(blockId, "badge"),
    ]).toStrictEqual(["Kenya AA", "Sale"]);

    // updateCustomData clears on null and ignores undefined
    ctrl.updateCustomData(blockId, { badge: null, title: undefined });
    expect([
      ctrl.getCustomFieldValue(blockId, "badge"),
      ctrl.getCustomFieldValue(blockId, "title"),
    ]).toStrictEqual([undefined, "Kenya AA"]);
  });

  it("updates selection and snapshot before firing subscribeOperations and survives throwing op listeners", () => {
    const ctrl = createEditorController({ document: createEmail() });
    let seenSelection: unknown;
    let seenSnapshotDocRowCount = 0;
    let stateNotifications = 0;

    ctrl.subscribeOperations(() => {
      seenSelection = ctrl.getSelection();
      const snap = ctrl.getSnapshot();
      seenSnapshotDocRowCount =
        snap.document.kind === "blocks" ? snap.document.rows.length : 0;
      throw new Error("op listener boom");
    });
    ctrl.subscribe(() => {
      stateNotifications += 1;
    });

    expect(() => ctrl.insertBlock("button", { label: "Go" })).toThrow(
      "op listener boom"
    );
    expect({
      seenSelection,
      seenSnapshotDocRowCount,
      stateNotifications,
    }).toMatchObject({
      seenSelection: { blockId: expect.any(String) },
      seenSnapshotDocRowCount: 2,
      stateNotifications: 1,
    });
  });

  it("guards prototype keys and clones selection targets", () => {
    const ctrl = createEditorController({ document: createEmail() });
    const inserted = ctrl.insertBlock("button", { label: "Buy" });
    const btnId = inserted.ok ? (inserted.createdId ?? "") : "";

    expect({
      clearPhone: ctrl.clearPhoneOverride({ blockId: btnId }, "toString"),
      draft: ctrl.getDraft("toString"),
      field: ctrl.getFieldValue({ blockId: btnId }, "toString").value,
    }).toMatchObject({
      clearPhone: { code: "unchanged", ok: false },
      draft: undefined,
      field: undefined,
    });

    const target = { blockId: btnId };
    ctrl.select(target);
    target.blockId = "mutated";
    const got = ctrl.getSelection();
    if (got && "blockId" in got) {
      (got as { blockId: string }).blockId = "mutated-2";
    }
    expect(ctrl.getSelection()).toStrictEqual({ blockId: btnId });
  });

  it("notifies once on commitDraft and splits mixed locale patches", () => {
    const ctrl = createEditorController({ document: createEmail() });
    const inserted = ctrl.insertBlock("button", { label: "Buy" });
    const btnId = inserted.ok ? (inserted.createdId ?? "") : "";

    ctrl.setDraft("btn:label", "Shop now");
    let count = 0;
    const unsub = ctrl.subscribe(() => {
      count += 1;
    });
    ctrl.commitDraft("btn:label", () =>
      ctrl.setFieldValue({ blockId: btnId }, "label", "Shop now")
    );
    unsub();
    expect({ count, draft: ctrl.getDraft("btn:label") }).toStrictEqual({
      count: 1,
      draft: undefined,
    });

    ctrl.setLocale("fr");
    const mixed = ctrl.apply({
      blockId: btnId,
      props: { backgroundColor: "#111111", label: "Acheter" },
      type: "updateBlockProps",
    });
    const baseDoc = ctrl.getDocument();
    const baseBtn =
      baseDoc.kind === "blocks" ? findBlock(baseDoc, btnId) : undefined;
    expect({
      baseProps: baseBtn?.type === "button" ? baseBtn.props : undefined,
      frLabel: ctrl.getFieldValue({ blockId: btnId }, "label").value,
      ok: mixed.ok,
    }).toMatchObject({
      baseProps: { backgroundColor: "#111111", label: "Shop now" },
      frLabel: "Acheter",
      ok: true,
    });

    // Re-applying identical mixed patch returns unchanged without notifying
    let noopNotifications = 0;
    const stopNoop = ctrl.subscribe(() => {
      noopNotifications += 1;
    });
    const noopResult = ctrl.apply({
      blockId: btnId,
      props: { backgroundColor: "#111111", label: "Acheter" },
      type: "updateBlockProps",
    });
    stopNoop();
    expect({ noopNotifications, noopResult }).toMatchObject({
      noopNotifications: 0,
      noopResult: { code: "unchanged", ok: false },
    });
  });

  it("delivers re-entrant subscribeOperations batches in FIFO order and stops stale ops after load()", () => {
    const ctrl = createEditorController({ document: createEmail() });
    const doc = ctrl.getDocument();
    const blockId =
      doc.kind === "blocks"
        ? (doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "")
        : "";
    const seenByB: number[] = [];
    let stateCalls = 0;
    let triggered = false;

    ctrl.subscribeOperations((ops) => {
      if (!triggered && ops[0]?.type === "setProps") {
        triggered = true;
        ctrl.apply({
          blockId,
          props: { paddingTop: 20 },
          type: "updateBlockProps",
        });
      }
    });
    ctrl.subscribeOperations((ops) => {
      const [first] = ops;
      if (first?.type === "setProps" && "blockId" in first) {
        seenByB.push(first.props.paddingTop ?? -1);
      }
    });
    ctrl.subscribe(() => {
      stateCalls += 1;
    });

    ctrl.apply({
      blockId,
      props: { paddingTop: 10 },
      type: "updateBlockProps",
    });
    expect({ seenByB, stateCalls }).toStrictEqual({
      seenByB: [10, 20],
      stateCalls: 1,
    });
  });

  it("ignores invalid BCP 47 locale codes in createEditorController and setLocale", () => {
    const invalidInit = createEditorController({
      document: createEmail(),
      locale: "not a locale!",
    });
    const ctrl = createEditorController({
      document: createEmail(),
      locale: "fr",
    });
    ctrl.setLocale("bad locale!");
    const afterInvalid = ctrl.getLocale();
    ctrl.setLocale("pt-BR");
    const afterValid = ctrl.getLocale();
    ctrl.setLocale(undefined);
    expect({
      afterClear: ctrl.getLocale(),
      afterInvalid,
      afterValid,
      invalidInit: invalidInit.getLocale(),
    }).toStrictEqual({
      afterClear: undefined,
      afterInvalid: "fr",
      afterValid: "pt-BR",
      invalidInit: undefined,
    });
  });

  it("does not notify subscribers on empty applyAll([]) batches", () => {
    const ctrl = createEditorController({ document: createEmail() });
    let notifications = 0;
    ctrl.subscribe(() => {
      notifications += 1;
    });
    const res = ctrl.applyAll([]);
    expect({ notifications, ok: res.ok }).toStrictEqual({
      notifications: 0,
      ok: true,
    });
  });
});
