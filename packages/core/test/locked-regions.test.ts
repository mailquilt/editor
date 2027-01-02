import { describe, expect, it } from "vitest";

import {
  CONTENT_PROP_KEYS,
  createEditor,
  createEmail,
  listLockedRegions,
  loadBlocksDocument,
  restoreLockedRegions,
  validateLockedRegions,
} from "../src/index.js";
import type {
  Block,
  BlocksDocument,
  LockedRegionViolation,
  Row,
  ValidateLockedRegionsResult,
} from "../src/index.js";
import { CONTENT_PROP_KEYS as INTERNAL_CONTENT_PROP_KEYS } from "../src/internal.js";

const paragraph = (text: string) => ({
  content: [
    { content: [{ text, type: "text" as const }], type: "paragraph" as const },
  ],
  type: "doc" as const,
});

const violationsOf = (
  result: ValidateLockedRegionsResult
): readonly LockedRegionViolation[] => (result.ok ? [] : result.violations);

const blockAt = (
  doc: BlocksDocument,
  rowIndex: number,
  colIndex: number,
  blockIndex: number
): Block => doc.rows[rowIndex]?.columns[colIndex]?.blocks[blockIndex] as Block;

const createBaseDoc = (): BlocksDocument => {
  const editor = createEditor({ document: createEmail() });
  const initialRowId = editor.getDocument().rows[0]?.id as string;
  editor.apply({ rowId: initialRowId, type: "removeRow" });

  // Row 0: unlocked header row
  editor.apply({
    columns: [
      {
        blocks: [{ props: { content: paragraph("Header") }, type: "text" }],
      },
    ],
    index: 0,
    layout: "100",
    type: "insertRow",
  });

  // Row 1: design-locked synced row with 2 columns (text + button)
  editor.apply({
    columns: [
      {
        blocks: [
          {
            props: { content: paragraph("Hero body"), paddingTop: 10 },
            type: "text",
          },
        ],
      },
      {
        blocks: [
          {
            props: {
              backgroundColor: "#111111",
              href: "https://example.com",
              label: "Read more",
            },
            type: "button",
          },
        ],
      },
    ],
    index: 1,
    layout: "50/50",
    props: {
      backgroundColor: "#fafafa",
      lock: { design: true },
      syncedRowId: "hero-sync",
      syncedRowName: "Hero Banner",
    },
    type: "insertRow",
  });

  // Row 2: unlocked middle row with two locked blocks and one unlocked block
  editor.apply({
    columns: [
      {
        blocks: [
          {
            props: {
              content: paragraph("First locked"),
              lock: { content: true },
            },
            type: "text",
          },
          {
            props: { content: paragraph("Editable middle") },
            type: "text",
          },
          {
            props: {
              backgroundColor: "#222222",
              href: "https://example.com/cta",
              label: "Locked design CTA",
              lock: { design: true },
            },
            type: "button",
          },
        ],
      },
    ],
    index: 2,
    layout: "100",
    type: "insertRow",
  });

  // Row 3: content-locked row (allows design edits on child blocks)
  editor.apply({
    columns: [
      {
        blocks: [
          {
            props: { content: paragraph("Legal notice"), paddingTop: 8 },
            type: "text",
          },
        ],
      },
    ],
    index: 3,
    layout: "100",
    props: { lock: { content: true } },
    type: "insertRow",
  });

  // Row 4: fully locked row (content + design)
  editor.apply({
    columns: [
      {
        blocks: [
          {
            props: {
              content: paragraph("Copyright 2027"),
              lock: { content: true, design: true },
            },
            type: "text",
          },
        ],
      },
    ],
    index: 4,
    layout: "100",
    props: { lock: { content: true, design: true } },
    type: "insertRow",
  });

  const doc = editor.getDocument();
  doc.translations = {
    fr: {
      blocks: {
        [blockAt(doc, 3, 0, 0).id]: { content: paragraph("Mentions légales") },
        [blockAt(doc, 2, 0, 0).id]: {
          content: paragraph("Premier verrouillé"),
        },
        [blockAt(doc, 0, 0, 0).id]: { content: paragraph("En-tête") },
      },
      direction: "ltr",
      preheader: "Bonjour",
    },
  };

  return doc;
};

const assertRestoredInvariants = (
  stored: BlocksDocument | null | undefined,
  incoming: BlocksDocument
): BlocksDocument => {
  const storedSnap = stored ? structuredClone(stored) : stored;
  const incomingSnap = structuredClone(incoming);
  const restored = restoreLockedRegions(stored, incoming);

  expect(stored).toStrictEqual(storedSnap);
  expect(incoming).toStrictEqual(incomingSnap);
  expect(validateLockedRegions(stored, restored)).toStrictEqual({ ok: true });
  expect(loadBlocksDocument(restored).ok).toBe(true);
  return restored;
};

const applyAllowedEdits = (incoming: BlocksDocument): void => {
  const newRow: Row = {
    columns: [
      {
        blocks: [
          {
            id: "new-unlocked-blk",
            props: { content: paragraph("Inserted top") },
            type: "text",
          },
        ],
        id: "new-unlocked-col",
        props: {},
        width: 100,
      },
    ],
    id: "new-unlocked-row",
    props: {},
  };
  incoming.rows.unshift(newRow);

  const heroText = blockAt(incoming, 2, 0, 0) as Extract<
    Block,
    { type: "text" }
  >;
  heroText.props.content = paragraph("Updated hero copy");
  const heroButton = blockAt(incoming, 2, 1, 0) as Extract<
    Block,
    { type: "button" }
  >;
  heroButton.props.label = "Explore now";
  heroButton.props.href = "https://example.com/explore";

  const frBlocks = incoming.translations?.fr?.blocks;
  if (frBlocks) {
    frBlocks[heroButton.id] = { label: "Explorer" };
  }

  const standaloneContent = blockAt(incoming, 3, 0, 0) as Extract<
    Block,
    { type: "text" }
  >;
  standaloneContent.props.paddingTop = 32;

  const standaloneDesign = blockAt(incoming, 3, 0, 2) as Extract<
    Block,
    { type: "button" }
  >;
  standaloneDesign.props.label = "Updated CTA";

  const legalBlock = blockAt(incoming, 4, 0, 0) as Extract<
    Block,
    { type: "text" }
  >;
  legalBlock.props.paddingTop = 24;
};

describe("CONTENT_PROP_KEYS public export", () => {
  it("re-exports the exact same CONTENT_PROP_KEYS set as @mailquilt/core/internal", () => {
    expect(CONTENT_PROP_KEYS).toBe(INTERNAL_CONTENT_PROP_KEYS);
    expect(CONTENT_PROP_KEYS.has("content")).toBe(true);
    expect(CONTENT_PROP_KEYS.has("href")).toBe(true);
    expect(CONTENT_PROP_KEYS.has("paddingTop")).toBe(false);
  });
});

describe("listing locked regions", () => {
  it("returns empty array when no rows or blocks have active locks", () => {
    const doc = createEmail();
    const row = doc.rows[0] as Row;
    row.props.lock = {};
    const [block] = row.columns[0]?.blocks ?? [];
    if (block) {
      block.props.lock = { content: false, design: false };
    }
    expect(listLockedRegions(doc)).toStrictEqual([]);
  });

  it("lists locked rows and explicitly locked blocks in document order with synced metadata", () => {
    const doc = createBaseDoc();
    const regions = listLockedRegions(doc);

    expect(
      regions.map(
        ({ blockId, kind, mode, rowIndex, syncedRowId, syncedRowName }) => ({
          blockId,
          kind,
          mode,
          rowIndex,
          syncedRowId,
          syncedRowName,
        })
      )
    ).toStrictEqual([
      {
        blockId: undefined,
        kind: "row",
        mode: "design",
        rowIndex: 1,
        syncedRowId: "hero-sync",
        syncedRowName: "Hero Banner",
      },
      {
        blockId: blockAt(doc, 2, 0, 0).id,
        kind: "block",
        mode: "content",
        rowIndex: 2,
        syncedRowId: undefined,
        syncedRowName: undefined,
      },
      {
        blockId: blockAt(doc, 2, 0, 2).id,
        kind: "block",
        mode: "design",
        rowIndex: 2,
        syncedRowId: undefined,
        syncedRowName: undefined,
      },
      {
        blockId: undefined,
        kind: "row",
        mode: "content",
        rowIndex: 3,
        syncedRowId: undefined,
        syncedRowName: undefined,
      },
      {
        blockId: undefined,
        kind: "row",
        mode: "all",
        rowIndex: 4,
        syncedRowId: undefined,
        syncedRowName: undefined,
      },
      {
        blockId: blockAt(doc, 4, 0, 0).id,
        kind: "block",
        mode: "all",
        rowIndex: 4,
        syncedRowId: undefined,
        syncedRowName: undefined,
      },
    ]);
  });
});

describe("validateLockedRegions & restoreLockedRegions", () => {
  it("handles null/undefined stored document and blocks lock escalation", () => {
    const clean = createEmail();
    expect(validateLockedRegions(null, clean)).toStrictEqual({ ok: true });
    expect(validateLockedRegions(undefined, clean)).toStrictEqual({ ok: true });

    const escalated = structuredClone(clean);
    const row = escalated.rows[0] as Row;
    row.props.lock = { design: true };
    const [block] = row.columns[0]?.blocks ?? [];
    if (block) {
      block.props.lock = { content: true };
    }

    const result = validateLockedRegions(null, escalated);
    expect(violationsOf(result).map((v) => v.code)).toStrictEqual([
      "lock-escalated",
      "lock-escalated",
    ]);

    const restored = assertRestoredInvariants(null, escalated);
    expect(listLockedRegions(restored)).toStrictEqual([]);
  });

  it("allows unlocked edits, new unlocked rows/blocks, content edits on design-locked regions, and design edits on content-locked blocks", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);
    applyAllowedEdits(incoming);

    expect(validateLockedRegions(stored, incoming)).toStrictEqual({ ok: true });
    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored).toStrictEqual(incoming);
  });

  it("rejects and restores deleted locked rows and blocks", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    incoming.rows.splice(1, 1);
    incoming.rows[1]?.columns[0]?.blocks.splice(0, 1);

    const codes = violationsOf(validateLockedRegions(stored, incoming)).map(
      (v) => v.code
    );
    expect(codes).toContain("row-deleted");
    expect(codes).toContain("block-deleted");

    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.rows.some((r) => r.id === stored.rows[1]?.id)).toBe(true);
    const restoredStandaloneId = blockAt(stored, 2, 0, 0).id;
    const parentRow = restored.rows.find((r) => r.id === stored.rows[2]?.id);
    expect(
      parentRow?.columns[0]?.blocks.some((b) => b.id === restoredStandaloneId)
    ).toBe(true);
  });

  it("rejects and restores tampered or removed locks and escalated locks on unlocked items", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    (incoming.rows[1] as Row).props.lock = { content: true };
    delete (incoming.rows[4] as Row).props.lock;
    (incoming.rows[0] as Row).props.lock = { design: true };

    const codes = new Set(
      violationsOf(validateLockedRegions(stored, incoming)).map((v) => v.code)
    );
    expect([...codes].toSorted()).toStrictEqual([
      "lock-escalated",
      "lock-modified",
      "lock-removed",
    ]);

    const restored = assertRestoredInvariants(stored, incoming);
    expect([
      restored.rows[0]?.props.lock,
      restored.rows[1]?.props.lock,
      restored.rows[4]?.props.lock,
    ]).toStrictEqual([
      undefined,
      { design: true },
      { content: true, design: true },
    ]);
  });

  it("rejects and restores relative reordering of locked rows and locked blocks", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    const [, row1, , row3] = incoming.rows;
    if (row1 && row3) {
      incoming.rows[1] = row3;
      incoming.rows[3] = row1;
    }

    const row2Blocks = incoming.rows[2]?.columns[0]?.blocks;
    if (row2Blocks) {
      const [first, , last] = row2Blocks;
      if (first && last) {
        row2Blocks[0] = last;
        row2Blocks[2] = first;
      }
    }

    const codes = new Set(
      violationsOf(validateLockedRegions(stored, incoming)).map((v) => v.code)
    );
    expect(codes.has("row-reordered")).toBe(true);
    expect(codes.has("block-reordered")).toBe(true);

    assertRestoredInvariants(stored, incoming);
  });

  it("forbids condition, loop, showOn, syncedRowName, and column tampering under design lock", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    const heroRow = incoming.rows[1] as Row;
    heroRow.props.condition = {
      match: "all",
      rules: [{ field: "vip", operator: "equals", value: true }],
    };
    heroRow.props.loop = { collection: "items", itemAlias: "item" };
    heroRow.props.showOn = "desktop";
    heroRow.props.syncedRowName = "Renamed";
    const [heroCol0] = heroRow.columns;
    if (heroCol0) {
      heroCol0.props.backgroundColor = "#000000";
    }

    const heroButton = blockAt(incoming, 1, 1, 0) as Extract<
      Block,
      { type: "button" }
    >;
    heroButton.props.backgroundColor = "#ff0000";
    heroButton.props.showOn = "phone";
    heroButton.props.label = "Allowed copy update";

    const violations = violationsOf(validateLockedRegions(stored, incoming));
    const props = violations.map((v) => v.prop).filter(Boolean);
    expect(props).toStrictEqual(
      expect.arrayContaining([
        "condition",
        "loop",
        "showOn",
        "syncedRowName",
        "backgroundColor",
      ])
    );
    expect(violations.map((v) => v.code)).toContain("column-props-modified");

    const restored = assertRestoredInvariants(stored, incoming);
    const restoredHero = restored.rows[1] as Row;
    expect({
      backgroundColor: restoredHero.columns[0]?.props.backgroundColor,
      condition: restoredHero.props.condition,
      loop: restoredHero.props.loop,
      showOn: restoredHero.props.showOn,
      syncedRowName: restoredHero.props.syncedRowName,
    }).toStrictEqual({
      backgroundColor: undefined,
      condition: undefined,
      loop: undefined,
      showOn: undefined,
      syncedRowName: "Hero Banner",
    });
    expect(blockAt(restored, 1, 1, 0)).toMatchObject({
      props: { backgroundColor: "#111111", label: "Allowed copy update" },
      type: "button",
    });
  });

  it("forbids customType changes under design lock while allowing custom data edits", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                customType: "countdown",
                data: { style: "boxed", targetDate: "2027-01-01T00:00:00Z" },
                lock: { design: true },
              },
              type: "custom",
            },
          ],
        },
      ],
      index: 0,
      layout: "100",
      type: "insertRow",
    });
    expect(inserted.ok).toBe(true);

    const stored = editor.getDocument();
    const incoming = structuredClone(stored);
    const customBlock = blockAt(incoming, 0, 0, 0) as Extract<
      Block,
      { type: "custom" }
    >;
    customBlock.props.customType = "other-widget";
    customBlock.props.data = {
      style: "pill",
      targetDate: "2028-01-01T00:00:00Z",
    };

    const result = validateLockedRegions(stored, incoming);
    expect(violationsOf(result)).toMatchObject([
      { code: "block-design-modified", prop: "customType" },
    ]);

    const restored = assertRestoredInvariants(stored, incoming);
    expect(blockAt(restored, 0, 0, 0)).toMatchObject({
      props: {
        customType: "countdown",
        data: { style: "pill", targetDate: "2028-01-01T00:00:00Z" },
      },
      type: "custom",
    });
  });

  it("forbids content edits and translation tampering on content-locked blocks and rows", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    const legalBlock = blockAt(incoming, 3, 0, 0) as Extract<
      Block,
      { type: "text" }
    >;
    const standaloneLockedBlock = blockAt(incoming, 2, 0, 0) as Extract<
      Block,
      { type: "text" }
    >;
    const unlockedHeaderId = blockAt(incoming, 0, 0, 0).id;

    legalBlock.props.content = paragraph("Tampered legal");
    legalBlock.props.paddingTop = 20;
    standaloneLockedBlock.props.content = paragraph("Tampered standalone");

    incoming.translations = {
      es: {
        blocks: { [legalBlock.id]: { content: paragraph("Falso") } },
      },
      fr: {
        blocks: {
          [legalBlock.id]: { content: paragraph("Faux") },
          [unlockedHeaderId]: { content: paragraph("Nouvel en-tête") },
        },
        direction: "ltr",
        preheader: "Bonjour",
      },
    };

    const violations = violationsOf(validateLockedRegions(stored, incoming));
    expect({
      hasContentViolation: violations.some(
        (v) => v.code === "block-content-modified"
      ),
      translationViolations: violations.filter(
        (v) => v.code === "translation-modified"
      ).length,
    }).toStrictEqual({
      hasContentViolation: true,
      translationViolations: 3,
    });

    const restored = assertRestoredInvariants(stored, incoming);
    expect(blockAt(restored, 3, 0, 0)).toMatchObject({
      props: { content: paragraph("Legal notice"), paddingTop: 20 },
      type: "text",
    });
    expect(restored.translations).toStrictEqual({
      fr: {
        blocks: {
          [legalBlock.id]: { content: paragraph("Mentions légales") },
          [standaloneLockedBlock.id]: {
            content: paragraph("Premier verrouillé"),
          },
          [unlockedHeaderId]: { content: paragraph("Nouvel en-tête") },
        },
        direction: "ltr",
        preheader: "Bonjour",
      },
    });
  });

  it("forbids all mutations to combined content+design locked rows and blocks", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);
    const lockedBlock = blockAt(incoming, 4, 0, 0) as Extract<
      Block,
      { type: "text" }
    >;
    lockedBlock.props.content = paragraph("Changed");
    lockedBlock.props.paddingTop = 40;

    const codes = violationsOf(validateLockedRegions(stored, incoming)).map(
      (v) => v.code
    );
    expect(codes).toStrictEqual(
      expect.arrayContaining([
        "block-content-modified",
        "block-design-modified",
      ])
    );

    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.rows[4]).toStrictEqual(stored.rows[4]);
  });

  it("detects and restores moved locked blocks and ID-reuse collisions cleanly", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    const [movedBlock] =
      incoming.rows[2]?.columns[0]?.blocks.splice(0, 1) ?? [];
    if (movedBlock) {
      incoming.rows[0]?.columns[0]?.blocks.push(movedBlock);
    }

    const stolenColId = stored.rows[1]?.columns[0]?.id as string;
    const stolenBlockId = blockAt(stored, 1, 0, 0).id;
    incoming.rows.splice(1, 1);
    incoming.rows.push({
      columns: [
        {
          blocks: [
            {
              id: stolenBlockId,
              props: { content: paragraph("Impostor") },
              type: "text",
            },
          ],
          id: stolenColId,
          props: {},
          width: 100,
        },
      ],
      id: "attacker-row",
      props: {},
    });

    const codes = violationsOf(validateLockedRegions(stored, incoming)).map(
      (v) => v.code
    );
    expect(codes).toContain("block-moved");
    expect(codes).toContain("row-deleted");

    const restored = assertRestoredInvariants(stored, incoming);
    const attackerRow = restored.rows.find((r) => r.id === "attacker-row");
    expect(attackerRow?.columns[0]?.id).not.toBe(stolenColId);
    expect(
      attackerRow?.columns[0]?.blocks.some((b) => b.id === stolenBlockId)
    ).toBe(false);
  });

  it("restores column layout and widths summing to 100 when a locked block's column is removed", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                content: paragraph("Locked in col 1"),
                lock: { design: true },
              },
              type: "text",
            },
          ],
        },
        {
          blocks: [
            { props: { content: paragraph("Unlocked col 2") }, type: "text" },
          ],
        },
      ],
      index: 0,
      layout: "50/50",
      type: "insertRow",
    });
    expect(inserted.ok).toBe(true);

    const stored = editor.getDocument();
    const incoming = structuredClone(stored);
    const row = incoming.rows[0] as Row;
    const [, keptCol] = row.columns;
    if (keptCol) {
      keptCol.width = 100;
      row.columns = [keptCol];
    }

    expect(validateLockedRegions(stored, incoming).ok).toBe(false);
    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.rows[0]?.columns).toHaveLength(2);
    expect(restored.rows[0]?.columns.reduce((sum, c) => sum + c.width, 0)).toBe(
      100
    );
  });

  it("detects type swaps, added blocks inside locked rows, and deleted parent rows of locked blocks", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);

    const heroCol1 = incoming.rows[1]?.columns[1];
    if (heroCol1?.blocks[0]) {
      heroCol1.blocks[0] = {
        id: heroCol1.blocks[0].id,
        props: { content: paragraph("Swapped type") },
        type: "text",
      };
    }

    incoming.rows[1]?.columns[0]?.blocks.push({
      id: "injected-block",
      props: { content: paragraph("Injected") },
      type: "text",
    });

    incoming.rows.splice(2, 1);

    const codes = new Set(
      violationsOf(validateLockedRegions(stored, incoming)).map((v) => v.code)
    );
    expect([
      codes.has("block-type-changed"),
      codes.has("block-added"),
      codes.has("block-deleted"),
    ]).toStrictEqual([true, true, true]);

    assertRestoredInvariants(stored, incoming);
  });

  it("allocates unique column IDs when a deleted unlocked parent row's sibling column ID is reused", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                content: paragraph("Locked in col 1"),
                lock: { content: true },
              },
              type: "text",
            },
          ],
        },
        {
          blocks: [
            { props: { content: paragraph("Unlocked col 2") }, type: "text" },
          ],
        },
      ],
      index: 0,
      layout: "50/50",
      type: "insertRow",
    });
    expect(inserted.ok).toBe(true);

    const stored = editor.getDocument();
    const reusedColId = stored.rows[0]?.columns[1]?.id as string;
    const incoming: BlocksDocument = {
      ...structuredClone(stored),
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "replacement-block",
                  props: { content: paragraph("Reusing deleted col ID") },
                  type: "text",
                },
              ],
              id: reusedColId,
              props: {},
              width: 100,
            },
          ],
          id: "replacement-row",
          props: {},
        },
      ],
    };

    expect(loadBlocksDocument(incoming).ok).toBe(true);
    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.rows).toHaveLength(2);
  });

  it("allocates unique column IDs when a kept unlocked parent row drops its columns and a later row reuses the sibling column ID", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                content: paragraph("Locked in col 1"),
                lock: { design: true },
              },
              type: "text",
            },
          ],
        },
        {
          blocks: [
            { props: { content: paragraph("Unlocked col 2") }, type: "text" },
          ],
        },
      ],
      index: 0,
      layout: "50/50",
      type: "insertRow",
    });
    expect(inserted.ok).toBe(true);

    const stored = editor.getDocument();
    const parentRow = stored.rows[0] as Row;
    const reusedColId = parentRow.columns[1]?.id as string;
    const incoming: BlocksDocument = {
      ...structuredClone(stored),
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "surviving-unlocked-block",
                  props: { content: paragraph("Different column") },
                  type: "text",
                },
              ],
              id: "surviving-unlocked-col",
              props: {},
              width: 100,
            },
          ],
          id: parentRow.id,
          props: {},
        },
        {
          columns: [
            {
              blocks: [
                {
                  id: "later-block",
                  props: { content: paragraph("Reuses removed sibling ID") },
                  type: "text",
                },
              ],
              id: reusedColId,
              props: {},
              width: 100,
            },
          ],
          id: "later-row",
          props: {},
        },
      ],
    };

    expect(loadBlocksDocument(incoming).ok).toBe(true);
    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.rows[0]?.columns).toHaveLength(2);
    expect(restored.rows[1]?.columns[0]?.id).not.toBe(
      restored.rows[0]?.columns[1]?.id
    );
  });

  it("allows the automatic play reset to below when changing a design-locked Video Block thumbnail", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                lock: { design: true },
                play: "on",
                playThumbnail: "https://example.com/old-play.png",
                thumbnail: "https://example.com/old.png",
                url: "https://example.com/video",
              },
              type: "video",
            },
          ],
        },
      ],
      index: 0,
      layout: "100",
      type: "insertRow",
    });
    expect(inserted.ok).toBe(true);

    const stored = editor.getDocument();
    const videoBlockId = blockAt(stored, 0, 0, 0).id;
    const editing = createEditor({ document: stored });
    const applied = editing.apply({
      blockId: videoBlockId,
      props: { thumbnail: "https://example.com/new.png" },
      type: "updateBlockProps",
    });
    expect(applied.ok).toBe(true);

    const next = editing.getDocument();
    expect(validateLockedRegions(stored, next)).toStrictEqual({ ok: true });
    const restored = assertRestoredInvariants(stored, next);
    expect(blockAt(restored, 0, 0, 0)).toMatchObject({
      props: {
        play: "below",
        thumbnail: "https://example.com/new.png",
      },
      type: "video",
    });
    expect(
      Object.hasOwn(blockAt(restored, 0, 0, 0).props, "playThumbnail")
    ).toBe(false);
  });

  it("rejects and restores play changes on a design-locked Video Block outside the thumbnail reset", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                lock: { design: true },
                play: "on",
                playThumbnail: "https://example.com/old-play.png",
                thumbnail: "https://example.com/old.png",
                url: "https://example.com/video",
              },
              type: "video",
            },
          ],
        },
      ],
      index: 0,
      layout: "100",
      type: "insertRow",
    });
    const stored = editor.getDocument();

    const directPlayChange = structuredClone(stored);
    (
      blockAt(directPlayChange, 0, 0, 0) as Extract<Block, { type: "video" }>
    ).props.play = "below";

    const playNoneChange = structuredClone(stored);
    const playNoneProps = (
      blockAt(playNoneChange, 0, 0, 0) as Extract<Block, { type: "video" }>
    ).props;
    playNoneProps.thumbnail = "https://example.com/new.png";
    delete playNoneProps.playThumbnail;
    playNoneProps.play = "none";

    const keepPlayThumbChange = structuredClone(stored);
    const keepThumbProps = (
      blockAt(keepPlayThumbChange, 0, 0, 0) as Extract<Block, { type: "video" }>
    ).props;
    keepThumbProps.thumbnail = "https://example.com/new.png";
    keepThumbProps.play = "below";
    keepThumbProps.playThumbnail = "https://example.com/custom-play.png";

    const cases = [directPlayChange, playNoneChange, keepPlayThumbChange];
    expect(
      cases.map((candidate) => ({
        ok: validateLockedRegions(stored, candidate).ok,
        restoredPlay: (
          blockAt(
            assertRestoredInvariants(stored, candidate),
            0,
            0,
            0
          ) as Extract<Block, { type: "video" }>
        ).props.play,
      }))
    ).toStrictEqual([
      { ok: false, restoredPlay: "on" },
      { ok: false, restoredPlay: "on" },
      { ok: false, restoredPlay: "on" },
    ]);
  });

  it("rejects duplicate protected Row, Column, and Block IDs in incoming documents", () => {
    const stored = createBaseDoc();

    const dupRow = structuredClone(stored);
    dupRow.rows.push(structuredClone(stored.rows[1] as Row));
    expect(validateLockedRegions(stored, dupRow).ok).toBe(false);
    assertRestoredInvariants(stored, dupRow);

    const dupBlock = structuredClone(stored);
    const lockedBlock = structuredClone(blockAt(stored, 2, 0, 0));
    dupBlock.rows[0]?.columns[0]?.blocks.push(lockedBlock);
    expect(validateLockedRegions(stored, dupBlock).ok).toBe(false);
    assertRestoredInvariants(stored, dupBlock);

    const dupCol = structuredClone(stored);
    const lockedCol = structuredClone(stored.rows[1]?.columns[0]);
    const row0Col0 = dupCol.rows[0]?.columns[0];
    if (lockedCol && row0Col0) {
      row0Col0.width = 50;
      lockedCol.width = 50;
      lockedCol.blocks = [];
      dupCol.rows[0]?.columns.push(lockedCol);
    }
    expect(validateLockedRegions(stored, dupCol).ok).toBe(false);
    assertRestoredInvariants(stored, dupCol);
  });

  it("preserves a newly added empty locale variant when no locked override was stripped", () => {
    const stored = createBaseDoc();
    const incoming = structuredClone(stored);
    incoming.translations = {
      ...incoming.translations,
      es: {},
    };

    expect(validateLockedRegions(stored, incoming)).toStrictEqual({ ok: true });
    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.translations?.es).toStrictEqual({});
  });

  it("rejects and restores reordered Columns holding locked Blocks inside an unlocked Row", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    const inserted = editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                content: paragraph("Locked 1"),
                lock: { content: true },
              },
              type: "text",
            },
          ],
        },
        {
          blocks: [
            {
              props: { content: paragraph("Locked 2"), lock: { design: true } },
              type: "text",
            },
          ],
        },
      ],
      index: 0,
      layout: "50/50",
      type: "insertRow",
    });
    expect(inserted.ok).toBe(true);

    const stored = editor.getDocument();
    const col1Id = stored.rows[0]?.columns[0]?.id as string;
    const col2Id = stored.rows[0]?.columns[1]?.id as string;

    const incoming = structuredClone(stored);
    const [col1, col2] = incoming.rows[0]?.columns ?? [];
    if (incoming.rows[0] && col1 && col2) {
      col1.width = 70;
      col2.width = 30;
      incoming.rows[0].columns = [col2, col1];
    }

    const violations = violationsOf(validateLockedRegions(stored, incoming));
    expect(violations).toMatchObject([
      { code: "column-structure-modified", columnId: col2Id },
    ]);

    const restored = assertRestoredInvariants(stored, incoming);
    expect(restored.rows[0]?.columns.map((c) => c.id)).toStrictEqual([
      col1Id,
      col2Id,
    ]);
    expect(restored.rows[0]?.columns.map((c) => c.width)).toStrictEqual([
      70, 30,
    ]);
    expect(restored.rows[0]?.columns.reduce((sum, c) => sum + c.width, 0)).toBe(
      100
    );
  });

  it("rejects duplicated or cross-kind colliding IDs on an unlocked parent Row holding locked Blocks", () => {
    const editor = createEditor({ document: createEmail() });
    const rowId = editor.getDocument().rows[0]?.id as string;
    editor.apply({ rowId, type: "removeRow" });
    editor.apply({
      columns: [
        {
          blocks: [
            {
              props: {
                content: paragraph("Locked A"),
                lock: { content: true },
              },
              type: "text",
            },
          ],
        },
        {
          blocks: [
            {
              props: { content: paragraph("Locked B"), lock: { design: true } },
              type: "text",
            },
          ],
        },
      ],
      index: 0,
      layout: "50/50",
      type: "insertRow",
    });
    const stored = editor.getDocument();
    const parentRow = stored.rows[0] as Row;

    const splitParent = structuredClone(stored);
    splitParent.rows = [
      {
        columns: [
          {
            ...(structuredClone(parentRow.columns[1]) as Row["columns"][0]),
            width: 100,
          },
        ],
        id: parentRow.id,
        props: {},
      },
      {
        columns: [
          {
            ...(structuredClone(parentRow.columns[0]) as Row["columns"][0]),
            width: 100,
          },
        ],
        id: parentRow.id,
        props: {},
      },
    ];

    const crossKindParent = structuredClone(stored);
    crossKindParent.rows.push({
      columns: [
        {
          blocks: [
            {
              id: parentRow.id,
              props: { content: paragraph("Colliding block") },
              type: "text",
            },
          ],
          id: "c-extra",
          props: {},
          width: 100,
        },
      ],
      id: "r-extra",
      props: {},
    });

    expect({
      crossKindOk: validateLockedRegions(stored, crossKindParent).ok,
      splitOk: validateLockedRegions(stored, splitParent).ok,
    }).toStrictEqual({
      crossKindOk: false,
      splitOk: false,
    });
    assertRestoredInvariants(stored, splitParent);
    assertRestoredInvariants(stored, crossKindParent);
  });
});
