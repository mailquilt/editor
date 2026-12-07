import {
  BUILTIN_CUSTOM_BLOCKS,
  countdownBlock,
  defineCustomBlock,
} from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { backgroundImageLabel } from "../src/background-image-control.js";
import {
  computeCountdownParts,
  customBlockIcon,
  datetimeLocalToIso,
  isoToDatetimeLocal,
} from "../src/custom-block-view.js";
import { hasCustomBlocksChanged } from "../src/host-app.js";
import { countStrippedHtmlConstructs } from "../src/html-block-view.js";
import { matchingSlashItems, slashItemsFor } from "../src/slash-menu.js";
import {
  addTableColumn,
  addTableRow,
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
    it("counts stripped script tags and event handlers", () => {
      expect(
        countStrippedHtmlConstructs(
          '<p>Hello</p><script>alert(1)</script><img src="x" onerror="boom()">',
          '<p>Hello</p><img src="x">'
        )
      ).toBeGreaterThanOrEqual(2);
      expect(countStrippedHtmlConstructs("<p>Safe</p>", "<p>Safe</p>")).toBe(0);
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

    it("maps custom block icon names cleanly", () => {
      expect(customBlockIcon("clock")).toBeDefined();
      expect(customBlockIcon("table")).toBeDefined();
      expect(customBlockIcon("unknown-icon")).toBeDefined();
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

    it("exports countdownBlock inside BUILTIN_CUSTOM_BLOCKS", () => {
      expect(BUILTIN_CUSTOM_BLOCKS).toContain(countdownBlock);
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
});
