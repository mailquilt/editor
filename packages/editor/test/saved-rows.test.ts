import { createEmail } from "@mailquilt/core";
import type { Row } from "@mailquilt/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usableSavedRows } from "../src/saved-rows.js";
import type { SavedRow } from "../src/saved-rows.js";

const { version } = createEmail();

/** A footer of two Columns, as a Host app keeps one from an email it saved. */
const FOOTER: Row = {
  columns: [
    {
      blocks: [{ id: "b1", props: { height: 16 }, type: "spacer" }],
      id: "c1",
      props: {},
      width: 50,
    },
    { blocks: [], id: "c2", props: {}, width: 50 },
  ],
  id: "r1",
  props: { backgroundColor: "#f4efe6" },
};

describe(usableSavedRows, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps each Saved Row as a paste checks it, in the Host app's order", () => {
    const olderFooter = {
      ...FOOTER,
      props: { ...FOOTER.props, hideOnPhone: true },
    };
    const migratedFooter: Row = {
      ...FOOTER,
      props: { ...FOOTER.props, showOn: "desktop" },
    };
    const usable = usableSavedRows([
      { name: "Footer", row: FOOTER, version },
      // Version 3 has no Email style, and is migrated as a paste from it is.
      { name: "Older footer", row: olderFooter, version: 3 },
    ]);

    expect(usable).toStrictEqual([
      { name: "Footer", row: FOOTER },
      { name: "Older footer", row: migratedFooter },
    ]);
  });

  it("leaves out an empty slot of a sparse list, and offers the rest", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const given: SavedRow[] = [];
    // Its first slot is empty.
    given[1] = { name: "Footer", row: FOOTER, version };

    expect(usableSavedRows(given)).toStrictEqual([
      { name: "Footer", row: FOOTER },
    ]);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("left out a Saved Row")
    );
  });

  it.each([
    ["a Row a paste refuses", { name: "Bad", row: { columns: [] }, version }],
    ["no version", { name: "Unversioned", row: FOOTER }],
    ["no name", { name: " ", row: FOOTER, version }],
    [
      "a Row JSON can't hold",
      { name: "BigInt", row: { ...FOOTER, id: 1n }, version },
    ],
  ])(
    "leaves out a Saved Row with %s, and says why on the console",
    (_name, saved) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(usableSavedRows([saved as never])).toHaveLength(0);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("left out a Saved Row")
      );
    }
  );

  it("reports a missing row without clipboard wording", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(
      usableSavedRows([{ name: "Missing", version } as never])
    ).toHaveLength(0);
    expect(error).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("it has no row")
    );
    expect(error.mock.calls[0]?.[0]).not.toContain("Copied content");
  });

  it("treats null and undefined as an empty list without an error", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(usableSavedRows(undefined)).toStrictEqual([]);
    expect(usableSavedRows(null as never)).toStrictEqual([]);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ["a single object", { name: "Footer", row: FOOTER, version }],
    ["a number", 42],
    ["a string", "Footer"],
  ])(
    "returns empty and reports a console error when given %s instead of a list",
    (_what, given) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(usableSavedRows(given as never)).toStrictEqual([]);
      expect(error).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining("savedRows")
      );
    }
  );

  it("leaves out a primitive entry in the list", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(usableSavedRows([42 as never])).toStrictEqual([]);
    expect(error).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("left out a Saved Row in savedRows")
    );
  });
});
