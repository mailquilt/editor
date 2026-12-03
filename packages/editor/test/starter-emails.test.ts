import { createEmail, loadDocument } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { editorOfLoaded } from "@mailquilt/core/internal";
import { afterEach, describe, expect, it, vi } from "vitest";

import { startFrom, usableStarters } from "../src/starter-emails.js";

const editorFor = (document: BlocksDocument) => {
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new Error(loaded.reason);
  }
  return editorOfLoaded(loaded);
};

/** An email with no Rows, as a Host app opens one to start from. */
const emptyEmail = (): BlocksDocument => ({
  ...createEmail(),
  rows: [],
  settings: {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, Helvetica, sans-serif",
    preheader: "Left from before",
    width: 600,
  },
});

/** A Starter email of two Rows, the second of two Columns. */
const LETTER: BlocksDocument = {
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [{ id: "b1", props: { height: 32 }, type: "spacer" }],
          id: "c1",
          props: {},
          width: 100,
        },
      ],
      id: "r1",
      props: { backgroundColor: "#f4efe6" },
    },
    {
      columns: [
        {
          blocks: [{ id: "b2", props: { height: 8 }, type: "spacer" }],
          id: "c2",
          props: {},
          width: 50,
        },
        { blocks: [], id: "c3", props: {}, width: 50 },
      ],
      id: "r2",
      props: {},
    },
  ],
  settings: {
    backgroundColor: "#fbf7f1",
    fontFamily: "Georgia, serif",
    width: 640,
  },
  version: createEmail().version,
};

/** The email without its IDs, which a pick gives anew. */
const withoutIds = ({ rows, ...email }: BlocksDocument) => ({
  ...email,
  rows: rows.map(({ columns, props }) => ({
    columns: columns.map(({ blocks, props: columnProps, width }) => ({
      blocks: blocks.map(({ props: blockProps, type }) => ({
        props: blockProps,
        type,
      })),
      props: columnProps,
      width,
    })),
    props,
  })),
});

describe(startFrom, () => {
  it("makes the empty email the Starter email, in one undo step, and redoes with stable IDs", () => {
    const editor = editorFor(emptyEmail());

    expect(startFrom(editor, LETTER)).toStrictEqual({ ok: true });
    const started = editor.getDocument();
    expect(withoutIds(started)).toStrictEqual(withoutIds(LETTER));

    expect([editor.undo(), editor.canUndo(), editor.canRedo()]).toStrictEqual([
      true,
      false,
      true,
    ]);
    expect(editor.getDocument()).toStrictEqual(
      expect.objectContaining({ rows: [], settings: emptyEmail().settings })
    );
    expect([editor.redo(), editor.getDocument()]).toStrictEqual([
      true,
      started,
    ]);
  });

  it("puts the email back as it was when a later Row is refused, leaving no redo or notifications", () => {
    const editor = editorFor(emptyEmail());
    const listener = vi.fn<() => void>();
    editor.subscribe(listener);
    const [first, second] = LETTER.rows;
    const refused = {
      ...LETTER,
      rows: [
        first,
        {
          ...second,
          columns: [
            {
              ...second?.columns[0],
              blocks: [{ id: "b9", props: { height: -1 }, type: "spacer" }],
            },
          ],
        },
      ],
    } as BlocksDocument;

    const result = startFrom(editor, refused);

    expect(result).toMatchObject({ code: "invalidProps", ok: false });
    expect(editor.getDocument()).toStrictEqual(
      expect.objectContaining({ rows: [], settings: emptyEmail().settings })
    );
    expect([editor.canUndo(), editor.canRedo(), editor.redo()]).toStrictEqual([
      false,
      false,
      false,
    ]);
    expect(listener).not.toHaveBeenCalled();
  });

  it("preserves an unrelated redo step when a later Row is refused", () => {
    const editor = editorFor(emptyEmail());
    expect(
      editor.apply({
        settings: { preheader: "Prior change" },
        type: "updateEmailSettings",
      })
    ).toStrictEqual({ ok: true });
    expect(editor.undo()).toBeTruthy();

    const [first, second] = LETTER.rows;
    const refused = {
      ...LETTER,
      rows: [
        first,
        {
          ...second,
          columns: [
            {
              ...second?.columns[0],
              blocks: [{ id: "b9", props: { height: -1 }, type: "spacer" }],
            },
          ],
        },
      ],
    } as BlocksDocument;

    expect(startFrom(editor, refused).ok).toBeFalsy();
    expect([editor.canRedo(), editor.redo()]).toStrictEqual([true, true]);
    expect(editor.getDocument().settings.preheader).toBe("Prior change");
  });

  it("succeeds when settings are unchanged and a Row is inserted", () => {
    const empty = emptyEmail();
    const editor = editorFor(empty);
    const sameSettings: BlocksDocument = {
      ...LETTER,
      rows: LETTER.rows.slice(0, 1),
      settings: { ...empty.settings },
    };

    expect(startFrom(editor, sameSettings)).toStrictEqual({ ok: true });
    expect(withoutIds(editor.getDocument())).toStrictEqual(
      withoutIds(sameSettings)
    );
    expect([editor.canUndo(), editor.undo()]).toStrictEqual([true, true]);
    expect(editor.getDocument().rows).toStrictEqual([]);
  });
});

describe(usableStarters, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps each Starter email as loadDocument checks it, in the Host app's order", () => {
    const older = { ...LETTER, version: 3 };

    const usable = usableStarters([
      { description: "Heading and text", email: LETTER, name: "Letter" },
      { email: older, name: "Older" },
    ]);

    expect(usable.map(({ name }) => name)).toStrictEqual(["Letter", "Older"]);
    expect(usable[0]).toStrictEqual({
      description: "Heading and text",
      email: LETTER,
      name: "Letter",
    });
    // Migrated, as a `value` of that version is.
    expect(usable[1]?.email.version).toBe(LETTER.version);
  });

  it.each([
    [
      "an email loadDocument refuses",
      { email: { kind: "blocks" }, name: "Bad" },
    ],
    ["no name", { email: LETTER, name: "" }],
    // From plain JavaScript, such as a lookup that found nothing.
    ["nothing at all", null],
    [
      "a description that isn't text",
      { description: { text: "Hero" }, email: LETTER, name: "Odd" },
    ],
    [
      "a pick core would refuse",
      {
        email: {
          ...LETTER,
          settings: { ...LETTER.settings, language: "English" },
        },
        name: "Loose language",
      },
    ],
  ])(
    "leaves out a Starter email with %s, and says so on the console",
    (_name, starter) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(usableStarters([starter as never])).toHaveLength(0);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("left out a Starter email")
      );
    }
  );

  it("treats null and undefined as an empty list without an error", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(usableStarters(undefined)).toStrictEqual([]);
    expect(usableStarters(null as never)).toStrictEqual([]);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ["a single object", { email: LETTER, name: "Letter" }],
    ["a string", "Letter"],
    ["a number", 42],
  ])(
    "returns empty and reports a console error when given %s instead of a list",
    (_what, given) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(usableStarters(given as never)).toStrictEqual([]);
      expect(error).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining("starterEmails")
      );
    }
  );

  it("leaves out a primitive entry in the list", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(usableStarters([42 as never])).toStrictEqual([]);
    expect(error).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("left out a Starter email in starterEmails")
    );
  });
});
