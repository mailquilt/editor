import { CONDITION_OPERATORS, defineCustomBlock } from "@mailquilt/core";
import type { ConditionOperator } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  hasCustomBlocksChanged,
  hasHostListChanged,
  hasMergeTagSyntaxChanged,
} from "../src/host-app.js";
import { resolveDynamicCapabilities } from "../src/inspector-dynamic.js";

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

const tagA = (name: string) => `\${${name}}`;
const tagB = (name: string) => `{{${name}}}`;
const condA = () => ({ close: "</#if>", open: "<#if x>" });
const condB = () => ({ close: "</#unless>", open: "<#unless x>" });

describe(hasMergeTagSyntaxChanged, () => {
  it("detects changes to custom dialect hook function references", () => {
    const base = {
      close: "}",
      formatCondition: condA,
      formatMergeTag: tagA,
      open: "${",
    };

    expect(hasMergeTagSyntaxChanged(base, { ...base })).toBe(false);
    expect(
      hasMergeTagSyntaxChanged(base, { ...base, formatMergeTag: tagB })
    ).toBe(true);
    expect(
      hasMergeTagSyntaxChanged(base, { ...base, formatCondition: condB })
    ).toBe(true);
    expect(hasMergeTagSyntaxChanged("liquid", "liquid")).toBe(false);
    expect(hasMergeTagSyntaxChanged("liquid", "jinja")).toBe(true);
  });
});

describe(resolveDynamicCapabilities, () => {
  it("preserves default behavior when dynamic is omitted or fields are undefined", () => {
    expect(resolveDynamicCapabilities(undefined, false)).toStrictEqual({
      allowedOperators: [],
      canAddCondition: false,
      canAddLoop: false,
    });
    expect(resolveDynamicCapabilities(undefined, true)).toStrictEqual({
      allowedOperators: CONDITION_OPERATORS,
      canAddCondition: true,
      canAddLoop: true,
    });
    expect(resolveDynamicCapabilities({ loops: false }, true)).toStrictEqual({
      allowedOperators: CONDITION_OPERATORS,
      canAddCondition: true,
      canAddLoop: false,
    });
  });

  it("handles boolean flags, deduplicated allowlists, empty arrays, and invalid-only arrays", () => {
    expect(
      resolveDynamicCapabilities({ conditions: false, loops: true }, false)
    ).toStrictEqual({
      allowedOperators: [],
      canAddCondition: false,
      canAddLoop: true,
    });
    expect(
      resolveDynamicCapabilities({ conditions: true, loops: false }, false)
    ).toStrictEqual({
      allowedOperators: CONDITION_OPERATORS,
      canAddCondition: true,
      canAddLoop: false,
    });
    expect(resolveDynamicCapabilities({ conditions: [] }, true)).toStrictEqual({
      allowedOperators: [],
      canAddCondition: false,
      canAddLoop: true,
    });
    expect(
      resolveDynamicCapabilities(
        {
          conditions: [
            "exists",
            "notExists",
            "exists",
            "bogus" as ConditionOperator,
          ],
        },
        false
      )
    ).toStrictEqual({
      allowedOperators: ["exists", "notExists"],
      canAddCondition: true,
      canAddLoop: false,
    });
    expect(
      resolveDynamicCapabilities(
        { conditions: ["bogus" as ConditionOperator] },
        true
      )
    ).toStrictEqual({
      allowedOperators: [],
      canAddCondition: false,
      canAddLoop: true,
    });
  });

  it("handles null and non-array dynamic.conditions safely without throwing", () => {
    expect({
      nonArray: resolveDynamicCapabilities(
        { conditions: "exists" as unknown as ConditionOperator[] },
        true
      ),
      nullish: resolveDynamicCapabilities(
        {
          conditions: null as unknown as boolean,
          loops: null as unknown as boolean,
        },
        true
      ),
    }).toStrictEqual({
      nonArray: {
        allowedOperators: [],
        canAddCondition: false,
        canAddLoop: true,
      },
      nullish: {
        allowedOperators: CONDITION_OPERATORS,
        canAddCondition: true,
        canAddLoop: true,
      },
    });
  });
});
