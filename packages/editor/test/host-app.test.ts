import { defineCustomBlock } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { hasCustomBlocksChanged, hasHostListChanged } from "../src/host-app.js";

const renderCardHtml = () => "<div>Card</div>";
const showWhenTrue = (p: { show: boolean }) => p.show;
const showWhenFalse = (p: { show: boolean }) => !p.show;
const runSetTrue = () => ({ show: true });
const runSetFalse = () => ({ show: false });

const makeCardBlock = (
  whenFn: (props: { show: boolean }) => boolean,
  runFn: () => { show: boolean }
) =>
  defineCustomBlock<{ show: boolean }>({
    actions: [{ id: "pick", label: "Pick", run: runFn }],
    defaults: { show: true },
    fields: [{ key: "show", label: "Show", type: "toggle", when: whenFn }],
    label: "Card",
    renderHtml: renderCardHtml,
    type: "card-v2",
  });

describe(hasHostListChanged, () => {
  it("short-circuits identical references without calling JSON.stringify", () => {
    const throwingToJson = [
      {
        toJSON: () => {
          throw new Error("should not serialize");
        },
      },
    ];
    expect(hasHostListChanged(throwingToJson, throwingToJson)).toBe(false);
  });

  it("treats equal-content arrays as unchanged", () => {
    expect(hasHostListChanged([{ name: "a" }], [{ name: "a" }])).toBe(false);
  });

  it("treats distinct Set instances as changed", () => {
    expect(hasHostListChanged(new Set(["b"]), new Set(["a"]))).toBe(true);
    const same = new Set(["a"]);
    expect(hasHostListChanged(same, same)).toBe(false);
  });

  it("treats distinct custom Iterable instances as changed without consuming them", () => {
    let reads = 0;
    const makeIterable = (value: string) => ({
      [Symbol.iterator]() {
        reads += 1;
        return [value][Symbol.iterator]();
      },
    });
    expect(
      hasHostListChanged(makeIterable("second"), makeIterable("first"))
    ).toBe(true);
    expect(reads).toBe(0);
  });
});

describe("hasCustomBlocksChanged with v2 when/actions functions", () => {
  it("detects changed field.when and action.run function references", () => {
    const a = [makeCardBlock(showWhenTrue, runSetTrue)];
    const same = [makeCardBlock(showWhenTrue, runSetTrue)];
    const diffWhen = [makeCardBlock(showWhenFalse, runSetTrue)];
    const diffAction = [makeCardBlock(showWhenTrue, runSetFalse)];

    expect(hasCustomBlocksChanged(a, same)).toBe(false);
    expect(hasCustomBlocksChanged(a, diffWhen)).toBe(true);
    expect(hasCustomBlocksChanged(a, diffAction)).toBe(true);
  });
});
