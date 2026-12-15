import { afterEach, describe, expect, it, vi } from "vitest";

import { usableHostList } from "../src/host-list.js";

const options = {
  check: (entry: { name?: unknown; value?: unknown }, name: string) =>
    typeof entry.value === "string"
      ? ({ ok: true, value: { name, value: entry.value } } as const)
      : ({ ok: false, reason: "it has no value" } as const),
  item: "an entry",
  property: "entries",
};

describe(usableHostList, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("treats null and undefined as an empty list without an error", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(usableHostList(undefined, options)).toStrictEqual([]);
    expect(usableHostList(null as never, options)).toStrictEqual([]);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ["a single object", { name: "One", value: "a" }],
    ["a string", "One"],
    ["a number", 42],
  ])(
    "returns empty and reports a console error when given %s instead of a list",
    (_what, given) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(usableHostList(given as never, options)).toStrictEqual([]);
      expect(error).toHaveBeenCalledExactlyOnceWith(
        "<mailquilt-editor> left out entries: expected a list"
      );
    }
  );

  it("leaves out primitive, null, and sparse entries while keeping valid ones", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const given: unknown[] = [];
    given[1] = 42;
    given[2] = null;
    given[3] = { name: "Valid", value: "ok" };

    expect(usableHostList(given as never, options)).toStrictEqual([
      { name: "Valid", value: "ok" },
    ]);
    expect(error).toHaveBeenCalledTimes(3);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("left out an entry in entries")
    );
  });

  it("rejects blank names by default and accepts them when allowBlankName is set", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const given = [{ name: " ", value: "ok" }];

    expect(usableHostList(given, options)).toStrictEqual([]);
    expect(error).toHaveBeenCalledExactlyOnceWith(
      '<mailquilt-editor> left out an entry in entries, " ": it has no name'
    );

    error.mockClear();
    expect(
      usableHostList(given, { ...options, allowBlankName: true })
    ).toStrictEqual([{ name: " ", value: "ok" }]);
    expect(error).not.toHaveBeenCalled();
  });
});
