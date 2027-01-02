// oxlint-disable typescript/no-explicit-any -- These tests damage documents on purpose, which the real types forbid.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  BLOCK_TYPES,
  createEditor,
  isSameDocument,
  loadBlocksDocument,
  loadDocument,
  loadRow,
} from "../src/index.js";
import { DOCUMENT_VERSION } from "../src/internal.js";
import { createDocumentLoader } from "../src/load-document.js";

const fixtureCache = new Map<string, unknown>();
const readFixture = (name: string) => {
  let cached = fixtureCache.get(name);
  if (cached === undefined) {
    cached = JSON.parse(
      readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), "utf-8")
    );
    fixtureCache.set(name, cached);
  }
  return structuredClone(cached) as any;
};

/** A synthetic email, as version 1 of the format would have it. */
const syntheticVersion1 = () => ({ ...readFixture("version-2"), version: 1 });

/**
 * A pretend version 0, which called `settings.backgroundColor`
 * `settings.background`.
 */
const pretendVersion0 = () => {
  const {
    settings: { backgroundColor, ...settings },
    ...email
  } = readFixture("version-2");
  return {
    ...email,
    settings: { ...settings, background: backgroundColor },
    version: 0,
  };
};

describe(loadDocument, () => {
  it("loads a saved email exactly as it was saved", () => {
    const document = readFixture("version-7");
    const blockTypes = new Set(
      document.rows.flatMap(
        (row: { columns: { blocks: { type: string }[] }[] }) =>
          row.columns.flatMap((column) => column.blocks.map(({ type }) => type))
      )
    );

    expect(blockTypes).toStrictEqual(
      new Set(BLOCK_TYPES.map(({ type }) => type))
    );
    expect(loadDocument(document)).toStrictEqual({
      document: readFixture("version-7"),
      ok: true,
    });
  });

  it("migrates version 5 and version 6 losslessly to version 7", () => {
    const savedV5 = readFixture("version-5");
    const savedV6 = readFixture("version-6");

    expect(loadDocument(savedV5)).toStrictEqual({
      document: { ...readFixture("version-5"), version: 7 },
      ok: true,
    });
    expect(loadDocument(savedV6)).toStrictEqual({
      document: { ...readFixture("version-6"), version: 7 },
      ok: true,
    });
  });

  it("reads Column widths that are rounded to add up to 100", () => {
    const email = readFixture("version-6");
    email.rows[1].columns = [
      { blocks: [], id: "a", props: {}, width: 33.3333333 },
      { blocks: [], id: "b", props: {}, width: 33.3333333 },
      { blocks: [], id: "c", props: {}, width: 33.3333333 },
    ];

    expect(loadDocument(email)).toMatchObject({ ok: true });
  });

  // MJML's strict check, which the export runs, takes a channel up to 999, and
  // CSS reads one past 255 as 255.
  it("reads hex, rgb(), and rgba() background colors", () => {
    for (const backgroundColor of [
      "#fff",
      "RGBA(1, 2, 3, 0.5)",
      "rgb(999, 999, 999)",
    ]) {
      const email = readFixture("version-5");
      email.settings.backgroundColor = backgroundColor;

      expect(loadDocument(email)).toMatchObject({ ok: true });
    }
  });

  // structuredClone() would throw on one.
  it("loads one wrapped in a Proxy, as Vue's reactive() makes", () => {
    const email = readFixture("version-7");

    expect(loadDocument(new Proxy(email, {}))).toStrictEqual({
      document: readFixture("version-7"),
      ok: true,
    });
  });

  it("returns a document that shares nothing with the one passed in", () => {
    const email = readFixture("version-7");
    const loaded = loadDocument(email);

    email.settings.width = 500;
    email.rows[0].props.backgroundColor = "#000000";
    email.rows[0].columns[0].blocks[0].props.content.content[0].content[0].text =
      "Changed";
    email.rows[1].columns[0].blocks.push("changed");

    expect(loaded).toStrictEqual({
      document: readFixture("version-7"),
      ok: true,
    });
  });
});

describe("refusing a document", () => {
  // Each one changes a saved email in one way that makes it untrustworthy.
  const refused: [string, (email: any) => unknown, RegExp][] = [
    ["nothing", () => null, /object/iu],
    ["a list instead of an email", () => [], /object/iu],
    [
      "a Date instead of an email",
      () => new Date(0),
      /A document must be an object/u,
    ],
    [
      "a document of another kind",
      (email) => ({ ...email, kind: "markdown" }),
      /kind/u,
    ],
    [
      "a document with no version",
      ({ version: _version, ...email }) => email,
      /version/u,
    ],
    [
      "a version that isn't a whole number",
      (email) => ({ ...email, version: 1.5 }),
      /version/u,
    ],
    [
      "a newer version",
      (email) => ({ ...email, version: DOCUMENT_VERSION + 1 }),
      new RegExp(
        `version ${DOCUMENT_VERSION + 1} is newer.*version ${DOCUMENT_VERSION}`,
        "iu"
      ),
    ],
    [
      "missing settings",
      ({ settings: _settings, ...email }) => email,
      /settings/u,
    ],
    [
      "a field this version doesn't know",
      (email) => ({ ...email, brand: { color: "red" } }),
      /brand/u,
    ],
    // Copied as it's migrated, which mustn't make it a plain object.
    [
      "Row props in an older version that are a Date",
      (email) => {
        email.rows[0].props = new Date(0);
        return { ...email, version: 1 };
      },
      /rows\.0\.props: Expected an object/u,
    ],
    [
      "an email width that isn't a positive number",
      (email) => {
        email.settings.width = "600px";
        return email;
      },
      /settings\.width/u,
    ],
    [
      "a background color that's 8-digit hex",
      (email) => {
        email.settings.backgroundColor = "#ffffff80";
        return email;
      },
      /settings\.backgroundColor.*color/u,
    ],
    [
      "a background color with CSS after it",
      (email) => {
        email.settings.backgroundColor = "#fff;background:url(x)";
        return email;
      },
      /settings\.backgroundColor.*color/u,
    ],
    // Only a version 1 email has its colors rewritten as it loads.
    [
      "a background color with a tab after a comma",
      (email) => {
        email.settings.backgroundColor = "rgb(1,\t2,3)";
        return email;
      },
      /settings\.backgroundColor.*color/u,
    ],
    [
      "an email width that's huge",
      (email) => {
        email.settings.width = 1e21;
        return email;
      },
      /settings\.width/u,
    ],
    [
      "a font family with a trailing comma",
      (email) => {
        email.settings.fontFamily = "Arial,";
        return email;
      },
      /settings\.fontFamily/u,
    ],
    [
      "a web font URL with a port above 65535",
      (email) => {
        email.settings.fonts = [
          { name: "Inter", url: "https://fonts.example.com:65536/a.css" },
        ];
        return email;
      },
      /settings\.fonts\.0\.url/u,
    ],
    [
      "a Column width too small to render",
      (email) => {
        email.rows[1].columns[0].width = 1e-7;
        email.rows[1].columns[1].width = 100 - 1e-7;
        return email;
      },
      /rows\.1\.columns\.0\.width/u,
    ],
    [
      "a Block prop named constructor",
      (email) => {
        Object.defineProperty(
          email.rows[0].columns[0].blocks[0].props,
          "constructor",
          {
            enumerable: true,
            value: "x",
          }
        );
        return email;
      },
      /blocks\.0\.props\.constructor: /u,
    ],
    [
      "a Block prop named __proto__",
      (email) => {
        Object.defineProperty(
          email.rows[0].columns[0].blocks[0].props,
          "__proto__",
          {
            enumerable: true,
            value: "x",
          }
        );
        return email;
      },
      /blocks\.0\.props\.__proto__: /u,
    ],
    [
      "Block props that aren't an object",
      (email) => {
        email.rows[0].columns[0].blocks[0].props = "Hello";
        return email;
      },
      /blocks\.0\.props: /u,
    ],
    [
      "a Block with no props",
      (email) => {
        delete email.rows[0].columns[0].blocks[0].props;
        return email;
      },
      /props/u,
    ],
    [
      "an empty ID",
      (email) => {
        email.rows[0].columns[0].blocks[0].id = "";
        return email;
      },
      /rows\.0\.columns\.0\.blocks\.0\.id/u,
    ],
    [
      "a Column prop this version doesn't know",
      (email) => {
        email.rows[0].columns[0].props = { padding: 4 };
        return email;
      },
      /rows\.0\.columns\.0\.props/u,
    ],
    [
      "an Email style field this version doesn't know",
      (email) => {
        email.settings.style.bodyFontFamily = "Georgia, serif";
        return email;
      },
      /settings\.style\.bodyFontFamily/u,
    ],
    [
      "a Row with no Columns",
      (email) => {
        email.rows[0].columns = [];
        return email;
      },
      /rows\.0\.columns/u,
    ],
    [
      "a Row with more than four Columns",
      (email) => {
        email.rows[1].columns = ["a", "b", "c", "d", "e"].map((id) => ({
          blocks: [],
          id,
          props: {},
          width: 20,
        }));
        return email;
      },
      /rows\.1\.columns/u,
    ],
    [
      "Column widths over 100 by more than rounding",
      (email) => {
        email.rows[1].columns[0].width += 0.01;
        return email;
      },
      /"row-2"/u,
    ],
    [
      "a Column width that isn't a number",
      (email) => {
        email.rows[1].columns[0].width = '50" onload="alert(1)';
        return email;
      },
      /rows\.1\.columns\.0\.width/u,
    ],
    [
      "an unknown Block type",
      (email) => {
        email.rows[0].columns[0].blocks[0].type = "hologram";
        return email;
      },
      /blocks\.0\.type: /u,
    ],
    [
      "Block props outside its schema",
      (email) => {
        email.rows[0].columns[0].blocks[0].props.colour = "red";
        return email;
      },
      /blocks\.0\.props\.colour: /u,
    ],
    [
      "text that isn't limited rich text",
      (email) => {
        email.rows[0].columns[0].blocks[0].props.content = "<p>Hello</p>";
        return email;
      },
      /blocks\.0\.props\.content: /u,
    ],
    [
      "two Blocks with the same ID",
      (email) => {
        email.rows[1].columns[0].blocks = [
          structuredClone(email.rows[0].columns[0].blocks[0]),
        ];
        return email;
      },
      /duplicate id "block-1"/iu,
    ],
    [
      "two Rows with the same ID",
      (email) => {
        email.rows[1].id = email.rows[0].id;
        return email;
      },
      /duplicate id "row-1"/iu,
    ],
    [
      "a Row and a Column with the same ID",
      (email) => {
        email.rows[1].columns[0].id = "row-1";
        return email;
      },
      /duplicate id "row-1"/iu,
    ],
  ];

  it.each(refused)("refuses %s with a reason", (_name, damage, reason) => {
    expect(loadDocument(damage(readFixture("version-4")))).toStrictEqual({
      code: expect.any(String),
      ok: false,
      reason: expect.stringMatching(reason),
    });
  });

  // Two, as no refusal writes to what it was given: one the schema refuses, and
  // one refused after the schema has read the whole email.
  const untouched = refused.filter(([name]) =>
    ["a document of another kind", "two Blocks with the same ID"].includes(name)
  );
  // A renamed case would otherwise drop out without a failure.
  if (untouched.length !== 2) {
    throw new Error("Update these names to match the refused list");
  }

  it.each(untouched)("doesn't change %s", (_name, damage) => {
    const document = damage(readFixture("version-4"));
    const before = structuredClone(document);

    loadDocument(document);

    expect(document).toStrictEqual(before);
  });
});

/** A fixture's email as the current version, once its migrations have run. */
const upgraded = (name: string) => ({
  ...readFixture(name),
  version: DOCUMENT_VERSION,
});

describe("opening an email saved with version 4", () => {
  it("migrates losslessly to version 5 without changing the saved object", () => {
    const saved = readFixture("version-4");
    const before = structuredClone(saved);

    expect(loadDocument(saved)).toStrictEqual({
      document: upgraded("version-4"),
      ok: true,
    });
    expect(saved).toStrictEqual(before);
  });
});

describe("opening an email saved with version 3", () => {
  it("loads it as the current version, rewriting hideOnPhone and changing nothing else", () => {
    const saved = readFixture("version-3");
    const before = structuredClone(saved);
    const expected = upgraded("version-3");
    const { hideOnPhone: _hidden, ...row1Props } = expected.rows[0].props;
    expected.rows[0].props = { ...row1Props, showOn: "desktop" };
    const { hideOnPhone: _shown, ...row2Props } = expected.rows[1].props;
    expected.rows[1].props = row2Props;

    expect(loadDocument(saved)).toStrictEqual({
      document: expected,
      ok: true,
    });
    expect(saved).toStrictEqual(before);
  });
});

/** The version 3 fixture with its first Row's `hideOnPhone` set to `value`. */
const withHiding = (hideOnPhone: unknown) => {
  const email = readFixture("version-3-migrated-from-2");
  email.rows[0].props = { backgroundColor: "#ffffff", hideOnPhone };
  return email;
};

describe("a Row hidden on phones in version 3", () => {
  it("keeps the Row's own showOn when it's also hidden", () => {
    const email = withHiding(true);
    email.rows[0].props.showOn = "phone";

    const loaded = loadBlocksDocument(email);

    expect(loaded.ok && loaded.document.rows[0]?.props).toStrictEqual({
      backgroundColor: "#ffffff",
      showOn: "phone",
    });
  });

  it("still hides on phone when showOn is explicitly undefined", () => {
    const email = withHiding(true);
    email.rows[0].props.showOn = undefined;

    const loaded = loadBlocksDocument(email);

    expect(loaded.ok && loaded.document.rows[0]?.props).toStrictEqual({
      backgroundColor: "#ffffff",
      showOn: "desktop",
    });
  });

  it("is refused when its hiding isn't yes or no, rather than dropped", () => {
    expect(loadDocument(withHiding("yes"))).toStrictEqual({
      code: "invalid-schema",
      ok: false,
      reason: expect.stringMatching(/hideOnPhone/u),
    });
  });

  it.each([
    [
      "version 1",
      () => {
        const holder = Object.assign(new Date(0), {
          backgroundColor: "rgb(0,\t0, 0)",
        });
        const email = readFixture("version-1");
        email.rows[0].props = holder;
        return {
          check: () => expect(holder.backgroundColor).toBe("rgb(0,\t0, 0)"),
          email,
        };
      },
    ],
    [
      "version 2",
      () => {
        const holder = Object.assign(new Date(0), {
          content: [{ text: "{{name}}", type: "text" }],
        });
        const email = readFixture("version-2");
        email.rows[0].props = holder;
        return {
          check: () =>
            expect(holder.content).toStrictEqual([
              { text: "{{name}}", type: "text" },
            ]),
          email,
        };
      },
    ],
    [
      "version 3",
      () => {
        const holder = Object.assign(new Date(0), {
          props: { hideOnPhone: true },
        });
        const email = readFixture("version-3-migrated-from-2");
        email.rows[0] = holder;
        return {
          check: () =>
            expect(holder.props).toStrictEqual({ hideOnPhone: true }),
          email,
        };
      },
    ],
  ])(
    "does not mutate caller-owned non-plain objects during %s migration",
    (_name, make) => {
      const { check, email } = make();
      expect(loadDocument(email).ok).toBe(false);
      check();
    }
  );
});

describe("a fontFamily saved with version 3", () => {
  it.each([
    ["Arial,", "Arial"],
    [", Arial,, Helvetica ,", "Arial, Helvetica"],
    ["'Open, Sans', '' , - , Georgia", "'Open, Sans', Georgia"],
    [
      "20th Century, inherit, default, -1, sans-serif",
      "'20th Century', 'inherit', 'default', '-1', sans-serif",
    ],
    [
      `'Foo''Bar', "O'Reilly"Sans, 'a"b'"c'd"`,
      `'FooBar', "O'ReillySans", 'a"bcd'`,
    ],
  ])("rewrites %s into %s", (fontFamily, expected) => {
    const email = readFixture("version-3");
    email.settings.fontFamily = fontFamily;

    const loaded = loadBlocksDocument(email);

    expect(loaded.ok && loaded.document.settings.fontFamily).toBe(expected);
  });

  it("still refuses values that version 3 never accepted", () => {
    for (const fontFamily of ["Arial; color: red", "'Arial", ",,,"]) {
      const email = readFixture("version-3");
      email.settings.fontFamily = fontFamily;

      expect(loadDocument(email)).toMatchObject({ ok: false });
    }
  });

  it("also upgrades a version 1 or 2 email's fontFamily", () => {
    const email = syntheticVersion1();
    email.settings.fontFamily = "Arial,";

    const loaded = loadBlocksDocument(email);

    expect(loaded.ok && loaded.document.version).toBe(DOCUMENT_VERSION);
    expect(loaded.ok && loaded.document.settings.fontFamily).toBe("Arial");
  });
});

// `version-1.json` was saved with Mailquilt 0.1.0.
describe("opening an email saved with 0.1.0", () => {
  it("writes only color, backgroundColor, href and src as the current checks take them", () => {
    const email = upgraded("version-3-migrated-from-2");
    email.settings.backgroundColor = "rgb(244, 244, 245)";
    email.settings.preheader = "Welcome,\tto the team";
    email.rows[0].props.backgroundColor = "rgb(255, 255, 255)";
    email.rows[0].columns[0].blocks[0].props.color = "rgba(51, 51, 51, 0.9)";
    email.rows[0].columns[0].blocks[2].props.alt = "httpſ://{{company}} logo";
    email.rows[0].columns[0].blocks[2].props.src =
      "HTTPs://example.com/logo.png";

    const saved = readFixture("version-1");
    const before = structuredClone(saved);

    expect(loadDocument(saved)).toStrictEqual({
      document: email,
      ok: true,
    });
    expect(saved).toStrictEqual(before);
  });
});

/** The first paragraph of the first Text Block, in a fixture's email. */
const firstParagraph = (email: any) =>
  email.rows[0].columns[0].blocks[0].props.content.content[0];

describe("opening an email saved with version 2", () => {
  const bold = { type: "bold" };
  const link = { attrs: { href: "{{cta_url}}" }, type: "link" };

  it("loads it as the current version, with each Merge Tag in its text a node", () => {
    expect(loadDocument(readFixture("version-2"))).toStrictEqual({
      document: upgraded("version-3-migrated-from-2"),
      ok: true,
    });
  });

  it("makes each tag whole in one run of text a node with that run's marks, its name kept byte for byte", () => {
    const email = readFixture("version-2");
    firstParagraph(email).content = [
      { text: "{{ first name }}, {{#if vip}}gold{{/if}}", type: "text" },
      { marks: [link, bold], text: "Open {{cta_text}}", type: "text" },
    ];
    const loaded = loadDocument(email);

    expect(loaded.ok && firstParagraph(loaded.document).content).toStrictEqual([
      { attrs: { name: " first name " }, type: "mergeTag" },
      { text: ", ", type: "text" },
      { attrs: { name: "#if vip" }, type: "mergeTag" },
      { text: "gold", type: "text" },
      { attrs: { name: "/if" }, type: "mergeTag" },
      { marks: [link, bold], text: "Open ", type: "text" },
      { attrs: { name: "cta_text" }, marks: [link, bold], type: "mergeTag" },
    ]);
  });

  it("refuses a run holding only a tag with a field text can't have, rather than dropping it", () => {
    const email = readFixture("version-2");
    firstParagraph(email).content = [
      { attrs: { unexpected: true }, text: "{{first_name}}", type: "text" },
    ];

    expect(loadDocument(email)).toStrictEqual({
      code: "invalid-schema",
      ok: false,
      reason: expect.stringMatching(/attrs/u),
    });
  });

  // Only an email written outside the editor can have one, and it still
  // exports the same, as the renderer reads tags across runs.
  it("leaves a tag split across runs with different marks as text", () => {
    const email = readFixture("version-2");
    const split = [
      { marks: [bold], text: "{{first", type: "text" },
      { text: "_name}}", type: "text" },
    ];
    firstParagraph(email).content = split;
    const loaded = loadDocument(email);

    expect(loaded.ok && firstParagraph(loaded.document).content).toStrictEqual(
      split
    );
  });
});

const renameBackground = (document: any) => {
  const { background, ...settings } = document.settings;
  return {
    ...document,
    settings: { ...settings, backgroundColor: background },
  };
};

/**
 * How migrations run, with a pretend version 0 that called
 * `settings.backgroundColor` `settings.background`, and loaders that stop at
 * the version each test needs. The real migration is tested through
 * `loadDocument` above.
 */
describe("migrating an older document", () => {
  it("loads a saved older email as the current version", () => {
    const load = createDocumentLoader(1, { 0: renameBackground });

    expect(load(pretendVersion0())).toStrictEqual({
      document: syntheticVersion1(),
      ok: true,
    });
  });

  it("migrates one wrapped in a Proxy, as Vue's reactive() makes", () => {
    const load = createDocumentLoader(1, { 0: renameBackground });

    expect(load(new Proxy(pretendVersion0(), {}))).toStrictEqual({
      document: syntheticVersion1(),
      ok: true,
    });
  });

  it("runs each migration in order, from the saved version", () => {
    const load = createDocumentLoader(3, {
      0: renameBackground,
      1: (document: any) => ({
        ...document,
        settings: { ...document.settings, language: "fr" },
      }),
      2: (document: any) => ({
        ...document,
        settings: {
          ...document.settings,
          preheader: `${document.settings.language} first`,
        },
      }),
    });

    expect(load(pretendVersion0())).toMatchObject({
      document: {
        settings: { language: "fr", preheader: "fr first" },
        version: 3,
      },
      ok: true,
    });
  });

  it("skips migrations older than the saved version", () => {
    const load = createDocumentLoader(2, {
      0: () => {
        throw new Error("Should not run");
      },
      1: (document) => document,
    });

    expect(load(syntheticVersion1())).toMatchObject({
      document: { version: 2 },
      ok: true,
    });
  });

  it("doesn't change the document passed in, even if a migration writes to it", () => {
    const load = createDocumentLoader(1, {
      0: (document: any) => {
        document.settings.backgroundColor = document.settings.background;
        delete document.settings.background;
        return document;
      },
    });
    const saved = pretendVersion0();

    expect(load(saved)).toMatchObject({ ok: true });

    expect(saved).toStrictEqual(pretendVersion0());
  });

  it("refuses a version it has no migration from", () => {
    expect(loadDocument(pretendVersion0())).toStrictEqual({
      code: "migration-failed",
      ok: false,
      reason: expect.stringMatching(/no migration from version 0/iu),
    });
  });

  it("refuses a document a migration can't handle, with the reason", () => {
    const load = createDocumentLoader(1, {
      0: () => {
        throw new Error("settings is missing");
      },
    });

    expect(load(pretendVersion0())).toStrictEqual({
      code: "migration-failed",
      ok: false,
      reason: expect.stringMatching(/version 0.*settings is missing/iu),
    });
  });

  it("refuses an older document that isn't valid once migrated", () => {
    const load = createDocumentLoader(1, { 0: (document) => document });

    expect(load(pretendVersion0())).toStrictEqual({
      code: "invalid-schema",
      ok: false,
      reason: expect.stringMatching(/background/u),
    });
  });

  it("refuses an older document that can't be copied, rather than throwing", () => {
    const load = createDocumentLoader(1, { 0: renameBackground });
    const saved = {
      ...pretendVersion0(),
      get settings() {
        throw new Error("Can't be read");
      },
    };

    expect(load(saved)).toStrictEqual({
      code: "migration-failed",
      ok: false,
      reason: expect.stringMatching(/version 0.*can't be read/iu),
    });
  });
});

describe("creating an editor from a saved document", () => {
  it("refuses a bad document with the reason", () => {
    const newer = DOCUMENT_VERSION + 1;
    const document = { ...readFixture("version-4"), version: newer };

    expect(() => createEditor({ document })).toThrow(
      new RegExp(`version ${newer} is newer`, "iu")
    );
  });

  it("edits a good document", () => {
    const document = readFixture("version-7");

    expect(createEditor({ document }).getDocument()).toStrictEqual(document);
  });
});

describe(isSameDocument, () => {
  const reorderKeys = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map(reorderKeys);
    }
    return typeof value === "object" && value !== null
      ? Object.fromEntries(
          Object.entries(value)
            .toReversed()
            .map(([key, item]) => [key, reorderKeys(item)])
        )
      : value;
  };

  it("matches a document whose stored keys came back in another order", () => {
    const email = readFixture("version-4");

    expect(isSameDocument(email, reorderKeys(email))).toBe(true);
  });

  it("matches a field set to undefined, which JSON drops", () => {
    const email = readFixture("version-4");
    delete email.settings.preheader;
    const clone = structuredClone(email);
    clone.settings.preheader = undefined;

    expect(isSameDocument(email, clone)).toBe(true);
  });

  const different: [string, (email: any) => void][] = [
    [
      "text",
      (email) => {
        email.rows[0].columns[0].blocks[0].props.content.content[0].content[0].text =
          "Changed";
      },
    ],
    [
      "a removed field",
      (email) => {
        delete email.settings.language;
      },
    ],
    [
      "a list with an extra empty entry",
      (email) => {
        email.rows.push(undefined);
      },
    ],
    // Read as `object.__proto__`, it would be the prototype on the other side.
    [
      "a key named __proto__",
      (email) => {
        Object.defineProperty(email.rows[0].props, "__proto__", {
          enumerable: true,
          value: {},
        });
      },
    ],
    [
      "a list swapped for an object",
      (email) => {
        email.rows[0].columns[0].props = [];
      },
    ],
  ];

  it.each(different)("tells apart a change to %s", (_name, change) => {
    const email = readFixture("version-4");
    const changed = structuredClone(email);
    change(changed);

    expect(isSameDocument(email, changed)).toBe(false);
    expect(isSameDocument(changed, email)).toBe(false);
  });

  it("tells a document apart from something that isn't one", () => {
    const email = readFixture("version-4");

    expect(isSameDocument(email, null)).toBe(false);
    expect(isSameDocument(undefined, email)).toBe(false);
  });

  it.each([
    ["Date and {}", new Date(1), {}],
    ["two different Dates", new Date(1), new Date(2)],
  ])("tells non-plain objects apart (%s)", (_name, first, second) => {
    expect(isSameDocument(first, second)).toBe(false);
    expect(isSameDocument(second, first)).toBe(false);
  });
});

describe(loadRow, () => {
  it("loads a valid current-version Row without migrating when version is omitted", () => {
    const [raw] = readFixture("version-7").rows;
    const [expected] = readFixture("version-7").rows;
    const result = loadRow(raw);

    expect(result).toStrictEqual({
      migrated: false,
      ok: true,
      row: expected,
    });
  });

  it("migrates an older standalone Row without mutating the input", () => {
    const [rawV3] = readFixture("version-3").rows;
    rawV3.props.hideOnPhone = true;
    const before = structuredClone(rawV3);

    const result = loadRow(rawV3, 3);

    expect({
      hasHideOnPhone: result.ok && "hideOnPhone" in result.row.props,
      migrated: result.ok ? result.migrated : undefined,
      ok: result.ok,
      showOn: result.ok ? result.row.props.showOn : undefined,
    }).toStrictEqual({
      hasHideOnPhone: false,
      migrated: true,
      ok: true,
      showOn: "desktop",
    });
    expect(rawV3).toStrictEqual(before);
  });

  it("refuses non-object inputs and invalid versions", () => {
    const [validRow] = readFixture("version-7").rows;

    expect({
      array: loadRow([]),
      float: loadRow(validRow, 6.5),
      future: loadRow(validRow, DOCUMENT_VERSION + 1),
      nan: loadRow(validRow, Number.NaN),
      nullInput: loadRow(null),
      stringVersion: loadRow(validRow, "7" as any),
      unmigratable: loadRow(validRow, 0),
    }).toMatchObject({
      array: { code: "not-an-object", ok: false },
      float: { code: "unsupported-version", ok: false },
      future: { code: "unsupported-version", ok: false },
      nan: { code: "unsupported-version", ok: false },
      nullInput: { code: "not-an-object", ok: false },
      stringVersion: { code: "unsupported-version", ok: false },
      unmigratable: { code: "migration-failed", ok: false },
    });
  });

  it("refuses invalid schemas with row-relative paths, duplicate IDs, and bad column widths", () => {
    const [badProp] = readFixture("version-7").rows;
    badProp.props.unknownField = true;
    const badPropResult = loadRow(badProp);

    const [duplicateId] = readFixture("version-7").rows;
    duplicateId.columns[0].id = duplicateId.id;

    const [badWidths] = readFixture("version-7").rows;
    badWidths.columns = [{ blocks: [], id: "only", props: {}, width: 50 }];

    const [badTableRow] = readFixture("version-7").rows;
    badTableRow.columns = [
      {
        blocks: [
          {
            id: "tbl-1",
            props: { rows: [[{ text: 123 }]] },
            type: "table",
          },
        ],
        id: "col-tbl",
        props: {},
        width: 100,
      },
    ];
    const badTableResult = loadRow(badTableRow);

    expect({
      badPropCode: badPropResult.ok ? undefined : badPropResult.code,
      badPropMentionsRows0: badPropResult.ok
        ? undefined
        : badPropResult.reason.includes("rows.0"),
      badTablePreservesNestedRows: badTableResult.ok
        ? undefined
        : badTableResult.reason.includes("props.rows.0"),
      badWidths: loadRow(badWidths),
      duplicateId: loadRow(duplicateId),
    }).toMatchObject({
      badPropCode: "invalid-schema",
      badPropMentionsRows0: false,
      badTablePreservesNestedRows: true,
      badWidths: { code: "invalid-column-widths", ok: false },
      duplicateId: { code: "duplicate-id", ok: false },
    });
  });
});
