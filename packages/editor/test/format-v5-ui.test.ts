import { BUILTIN_CUSTOM_BLOCKS, defineCustomBlock } from "@mailquilt/core";
import type { BlocksDocument, Command } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import {
  backgroundImageLabel,
  createBackgroundImageController,
} from "../src/background-image-control.js";
import {
  computeCountdownParts,
  createCustomBlockController,
  datetimeLocalToIso,
  isoToDatetimeLocal,
} from "../src/custom-block-view.js";
import { hasCustomBlocksChanged } from "../src/host-app.js";
import { countStrippedHtmlConstructs } from "../src/html-block-view.js";
import { sanitizePreviewHtml } from "../src/isolated-html.js";
import { matchingSlashItems, slashItemsFor } from "../src/slash-menu.js";
import {
  addTableColumn,
  addTableRow,
  createTableController,
  removeTableColumn,
  removeTableRow,
  updateTableCellText,
} from "../src/table-block-view.js";
import { createText } from "../src/text.js";

const text = createText(() => {});
const renderPromo = () => "<p>Promo</p>";
const renderDeal = () => "<p>Deal</p>";

describe("format v5 UI helpers", () => {
  describe("table row and column mutations", () => {
    const base = [
      [{ text: "Plan" }, { text: "Price" }],
      [{ text: "Pro" }, { text: "$29" }],
    ];

    it("adds rows at the end or after a chosen row", () => {
      const added = addTableRow(base);
      expect(added).toHaveLength(3);
      expect(added?.[2]).toStrictEqual([{ text: "" }, { text: "" }]);

      const inserted = addTableRow(base, 0);
      expect(inserted).toHaveLength(3);
      expect(inserted?.[1]).toStrictEqual([{ text: "" }, { text: "" }]);
      expect(inserted?.[2]).toStrictEqual(base[1]);
    });

    it("enforces the 1-row minimum when removing rows", () => {
      const removed = removeTableRow(base, 1);
      expect(removed).toHaveLength(1);
      expect(removeTableRow(removed ?? [], 0)).toBeUndefined();
    });

    it("adds and removes columns while enforcing the 1-column minimum", () => {
      const added = addTableColumn(base);
      expect(added?.[0]).toHaveLength(3);
      expect(added?.[1]).toHaveLength(3);

      const removed = removeTableColumn(base, 1);
      expect(removed).toStrictEqual([[{ text: "Plan" }], [{ text: "Pro" }]]);
      expect(removeTableColumn(removed ?? [], 0)).toBeUndefined();
    });

    it("updates a single cell text immutably", () => {
      const next = updateTableCellText(base, 1, 1, "$39");
      expect(next?.[1]?.[1]?.text).toBe("$39");
      expect(base[1]?.[1]?.text).toBe("$29");
    });
  });

  describe("HTML sanitization counter", () => {
    it("counts stripped script tags, event handlers, and disallowed CSS from the real sanitizer", () => {
      expect(
        countStrippedHtmlConstructs(
          '<p>Hello</p><script>alert(1)</script><img src="https://example.com/a.png" onerror="boom()">'
        )
      ).toBe(2);
      expect(
        countStrippedHtmlConstructs(
          '<p>Hello</p><script>alert(1)</script><img src="x" onerror="boom()">'
        )
      ).toBe(3);
      expect(
        countStrippedHtmlConstructs(
          '<div style="position:fixed;color:red">Box</div>'
        )
      ).toBe(1);
      expect(countStrippedHtmlConstructs("<p>Safe</p>")).toBe(0);
    });

    it("caches sanitized preview reports for identical HTML input", () => {
      const first = sanitizePreviewHtml("<p>Hi</p><script>x()</script>");
      const second = sanitizePreviewHtml("<p>Hi</p><script>x()</script>");
      expect(first).toBe(second);
      expect(first.removedCount).toBe(1);
    });
  });

  describe("custom block and countdown helpers", () => {
    it("converts ISO timestamps to datetime-local and back", () => {
      const local = isoToDatetimeLocal("2030-06-15T14:30:00Z");
      expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u);
      expect(isoToDatetimeLocal("{{sale_end}}")).toBe("");
      expect(datetimeLocalToIso("")).toBeUndefined();
      const roundTripped = datetimeLocalToIso(local);
      expect(roundTripped).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/u);
    });

    it("computes live, expired, and merge-tag countdown parts", () => {
      const now = Date.parse("2030-01-01T00:00:00Z");
      const active = computeCountdownParts("2030-01-03T04:05:06Z", now);
      expect(active).toStrictEqual({
        expired: false,
        isTag: false,
        parts: { days: 2, hours: 4, minutes: 5, seconds: 6 },
      });

      const expired = computeCountdownParts("2029-12-31T23:59:59Z", now);
      expect(expired.expired).toBe(true);

      const tag = computeCountdownParts("{{sale_end}}", now);
      expect(tag.isTag).toBe(true);
      expect(tag.expired).toBe(false);
    });

    it("detects customBlocks prop changes by type, label, fields, and defaults", () => {
      const promoA = defineCustomBlock({
        defaults: { title: "Promo" },
        fields: [{ key: "title", label: "Title", type: "text" }],
        label: "Promo Card",
        renderHtml: renderPromo,
        type: "promo-card",
      });
      const promoSame = defineCustomBlock({
        defaults: { title: "Promo" },
        fields: [{ key: "title", label: "Title", type: "text" }],
        label: "Promo Card",
        renderHtml: renderPromo,
        type: "promo-card",
      });
      const promoRenamed = defineCustomBlock({
        defaults: { title: "Promo" },
        fields: [{ key: "title", label: "Title", type: "text" }],
        label: "Hero Promo",
        renderHtml: renderPromo,
        type: "promo-card",
      });
      expect(hasCustomBlocksChanged([promoA], [promoSame])).toBe(false);
      expect(hasCustomBlocksChanged([promoA], [promoRenamed])).toBe(true);
      expect(hasCustomBlocksChanged([promoA], undefined)).toBe(true);
    });
  });

  describe("slash menu v5 items", () => {
    const promo = defineCustomBlock({
      defaults: { heading: "Deal" },
      description: "Featured product card",
      fields: [{ key: "heading", label: "Heading", type: "text" }],
      label: "Product Card",
      renderHtml: renderDeal,
      type: "product-card",
    });

    it("includes table, countdown, and host custom blocks, and gates html", () => {
      const withoutHtml = slashItemsFor(
        ["heading", "text", "table"],
        [...BUILTIN_CUSTOM_BLOCKS, promo]
      );
      expect(withoutHtml.some((item) => item.id === "table")).toBe(true);
      expect(withoutHtml.some((item) => item.id === "html")).toBe(false);
      expect(
        withoutHtml.some(
          (item) => item.kind === "custom" && item.customType === "countdown"
        )
      ).toBe(true);
      expect(
        withoutHtml.some(
          (item) => item.kind === "custom" && item.customType === "product-card"
        )
      ).toBe(true);
    });

    it("matches countdown and host custom block slash commands", () => {
      const allCustom = [...BUILTIN_CUSTOM_BLOCKS, promo];
      const matched = matchingSlashItems(
        ["heading", "text", "table"],
        "product",
        text,
        allCustom
      );
      expect(matched.map((item) => item.command)).toStrictEqual([
        "/product-card",
      ]);
      expect(
        matchingSlashItems(
          ["heading", "text", "table"],
          "count",
          text,
          allCustom
        ).map((item) => item.command)
      ).toStrictEqual(["/countdown"]);
    });
  });

  describe("background image label", () => {
    it("formats URL filenames, merge tags, and fallback strings", () => {
      expect(
        backgroundImageLabel("https://cdn.example/assets/hero%20banner.jpg")
      ).toBe("hero banner.jpg");
      expect(backgroundImageLabel("{{hero_bg_url}}")).toBe("{{hero_bg_url}}");
      expect(backgroundImageLabel("https://cdn.example/")).toBe("cdn.example");
    });
  });

  describe("table last-focused cell memory", () => {
    it("deletes the last-focused middle row even after cell blur", () => {
      const applied: Command[] = [];
      const announcements: string[] = [];
      const controller = createTableController({
        apply: (command) => {
          applied.push(command);
          return { ok: true };
        },
        focusBlock: () => {},
        focusCell: () => {},
        requestUpdate: () => {},
        say: (words) => announcements.push(words),
        selectBlock: () => {},
        text,
      });
      const tableBlock = {
        id: "t1",
        props: {
          rows: [
            [{ text: "Plan" }, { text: "Price" }],
            [{ text: "Starter" }, { text: "$19" }],
            [{ text: "Agency" }, { text: "$99" }],
          ],
        },
        type: "table" as const,
      };
      controller.openCell(tableBlock, 1, 0);
      controller.closeCell(tableBlock, false, 1, 0);
      expect(controller.activeCell).toBeUndefined();
      expect(controller.targetCellOf(tableBlock)).toStrictEqual({
        col: 0,
        hasVisited: true,
        row: 1,
      });

      controller.removeRow(tableBlock);
      const lastCmd = applied.at(-1);
      expect(lastCmd).toStrictEqual({
        blockId: "t1",
        props: {
          rows: [
            [{ text: "Plan" }, { text: "Price" }],
            [{ text: "Agency" }, { text: "$99" }],
          ],
        },
        type: "updateBlockProps",
      });
      expect(announcements.at(-1)).toBe("Row 2 deleted, 2 rows left.");
    });
  });

  describe("async upload live-document commit (no stale closure clobber)", () => {
    it("preserves concurrent custom block edits and aborts cleanly if block was deleted", () => {
      const def = defineCustomBlock({
        defaults: { badge: "Initial", heroImage: "" },
        fields: [
          { key: "badge", label: "Badge", type: "text" },
          { key: "heroImage", label: "Hero image", type: "image" },
        ],
        label: "Promo",
        renderHtml: renderPromo,
        type: "promo",
      });
      let liveDoc: BlocksDocument = {
        kind: "blocks",
        rows: [
          {
            columns: [
              {
                blocks: [
                  {
                    id: "cb-1",
                    props: {
                      customType: "promo",
                      data: { badge: "Edited while uploading" },
                    },
                    type: "custom",
                  },
                ],
                id: "c1",
                props: {},
                width: 100,
              },
            ],
            id: "r1",
            props: {},
          },
        ],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          width: 600,
        },
        version: 5,
      };
      const apply = vi.fn<(command: Command) => { ok: true }>(() => ({
        ok: true,
      }));
      const controller = createCustomBlockController({
        apply,
        email: () => liveDoc,
        requestUpdate: () => {},
        say: () => {},
        text,
      });

      const [, imageField] = def.fields;
      expect(imageField).toBeDefined();
      if (!imageField) {
        return;
      }
      const committed = controller.commitFieldById(
        "cb-1",
        def,
        imageField,
        "https://cdn.example/new.png",
        "https://cdn.example/new.png"
      );
      expect(committed).toBe(true);
      expect(apply).toHaveBeenCalledWith({
        blockId: "cb-1",
        props: {
          data: {
            badge: "Edited while uploading",
            heroImage: "https://cdn.example/new.png",
          },
        },
        type: "updateBlockProps",
      });

      // Deleting the block before upload resolves aborts cleanly
      apply.mockClear();
      liveDoc = { ...liveDoc, rows: [] };
      expect(
        controller.commitFieldById(
          "cb-1",
          def,
          imageField,
          "https://cdn.example/late.png",
          "https://cdn.example/late.png"
        )
      ).toBe(false);
      expect(apply).not.toHaveBeenCalled();
    });

    it("preserves concurrent row background edits and aborts cleanly if row was deleted", () => {
      let liveDoc: BlocksDocument = {
        kind: "blocks",
        rows: [
          {
            columns: [{ blocks: [], id: "c1", props: {}, width: 100 }],
            id: "r1",
            props: {
              backgroundImage: {
                position: "bottom right",
                repeat: "repeat-x",
                size: "contain",
                url: "https://cdn.example/old.jpg",
              },
            },
          },
        ],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          width: 600,
        },
        version: 5,
      };
      const apply = vi.fn<(command: Command) => { ok: true }>(() => ({
        ok: true,
      }));
      const controller = createBackgroundImageController({
        apply,
        email: () => liveDoc,
        requestUpdate: () => {},
        say: () => {},
        text,
      });

      expect(
        controller.commitUrlById("row", "r1", "https://cdn.example/fresh.jpg")
      ).toBe(true);
      expect(apply).toHaveBeenCalledWith(
        {
          props: {
            backgroundImage: {
              position: "bottom right",
              repeat: "repeat-x",
              size: "contain",
              url: "https://cdn.example/fresh.jpg",
            },
          },
          rowId: "r1",
          type: "updateRowProps",
        },
        undefined
      );

      apply.mockClear();
      liveDoc = { ...liveDoc, rows: [] };
      expect(
        controller.commitUrlById("row", "r1", "https://cdn.example/late.jpg")
      ).toBe(false);
      expect(apply).not.toHaveBeenCalled();
    });

    it("ignores stale custom block runAction completions after clear()", async () => {
      let resolveRun!: (patch: Record<string, unknown>) => void;
      const def = defineCustomBlock({
        actions: [
          {
            id: "sync",
            label: "Sync",
            run: () =>
              // oxlint-disable-next-line promise/avoid-new -- Deferred action controlled by test.
              new Promise<Record<string, unknown>>((resolve) => {
                resolveRun = resolve;
              }),
          },
        ],
        defaults: { badge: "Initial" },
        fields: [{ key: "badge", label: "Badge", type: "text" }],
        label: "Promo",
        renderHtml: renderPromo,
        type: "promo",
      });
      const block = {
        id: "cb-1",
        props: { customType: "promo", data: { badge: "Old" } },
        type: "custom" as const,
      };
      const liveDoc: BlocksDocument = {
        kind: "blocks",
        rows: [
          {
            columns: [{ blocks: [block], id: "c1", props: {}, width: 100 }],
            id: "r1",
            props: {},
          },
        ],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          width: 600,
        },
        version: 5,
      };
      const apply = vi.fn<(command: Command) => { ok: true }>(() => ({
        ok: true,
      }));
      const controller = createCustomBlockController({
        apply,
        email: () => liveDoc,
        requestUpdate: () => {},
        say: () => {},
        text,
      });

      const action = def.actions?.[0];
      if (!action) {
        throw new Error("Expected action");
      }
      const pending = controller.runAction(block, def, action);
      controller.clear();
      resolveRun({ badge: "Stale" });
      await pending;

      expect(apply).not.toHaveBeenCalled();
    });

    it("validates color syntax and solidOnly on Custom Block color fields", () => {
      const solidField = {
        key: "accent",
        label: "Accent",
        solidOnly: true,
        type: "color" as const,
      };
      const alphaField = {
        key: "tint",
        label: "Tint",
        type: "color" as const,
      };
      const def = defineCustomBlock({
        defaults: { accent: "#111111" },
        fields: [solidField, alphaField],
        label: "Promo",
        renderHtml: renderPromo,
        type: "promo",
      });
      const block = {
        id: "cb-2",
        props: { customType: "promo", data: { accent: "#111111" } },
        type: "custom" as const,
      };
      const liveDoc: BlocksDocument = {
        kind: "blocks",
        rows: [
          {
            columns: [{ blocks: [block], id: "c1", props: {}, width: 100 }],
            id: "r1",
            props: {},
          },
        ],
        settings: {
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          width: 600,
        },
        version: 7,
      };
      const apply = vi.fn<(command: Command) => { ok: true }>(() => ({
        ok: true,
      }));
      const controller = createCustomBlockController({
        apply,
        email: () => liveDoc,
        requestUpdate: () => {},
        say: () => {},
        text,
      });

      expect({
        alphaOnNonSolid: controller.commitField(
          block,
          def,
          alphaField,
          "rgba(10, 20, 30, 0.5)",
          "rgba(10, 20, 30, 0.5)"
        ),
        alphaOnSolidViaById: controller.commitFieldById(
          block.id,
          def,
          solidField,
          "rgba(10, 20, 30, 0.5)",
          "rgba(10, 20, 30, 0.5)"
        ),
        badHex: controller.commitField(
          block,
          def,
          alphaField,
          "not-a-color",
          "not-a-color"
        ),
        solidError: Boolean(controller.draftOf(block.id, "accent")?.error),
        tintError: Boolean(controller.draftOf(block.id, "tint")?.error),
      }).toStrictEqual({
        alphaOnNonSolid: true,
        alphaOnSolidViaById: false,
        badHex: false,
        solidError: true,
        tintError: true,
      });
    });
  });
});
