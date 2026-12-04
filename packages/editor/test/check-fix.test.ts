import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import type { Problem } from "@mailquilt/renderer";
import { describe, expect, it, vi } from "vitest";

import { emailDraftKey, blockDraftKey } from "../src/bar-sections.js";
import { createCheckFix } from "../src/check-fix.js";

const documentWith = (rows: BlocksDocument["rows"]): BlocksDocument => ({
  ...createEmail(),
  rows,
});

const makeHost = (email: BlocksDocument) => {
  const select = vi.fn<(value: unknown) => void>();
  const selectRow = vi.fn<(rowId: string, fromKeyboard: boolean) => void>();
  const revealBlock = vi.fn<(blockId: string) => void>();
  const revealRow = vi.fn<(rowId: string) => void>();
  const focusWhenRendered =
    vi.fn<(target: unknown, options: unknown) => void>();
  const togglePopover = vi.fn<(id: string) => void>();
  const closePopover = vi.fn<(returnFocus: boolean) => void>();
  const toggleMore = vi.fn<(fromKeyboard: boolean) => void>();
  const closeMore = vi.fn<(returnFocus: boolean) => void>();
  const open = vi.fn<(note: unknown) => void>();
  const close = vi.fn<() => void>();
  const say = vi.fn<(words: string) => void>();
  const toEdit = vi.fn<() => void>();
  let state: { popover?: string; moreOpen: boolean } = {
    moreOpen: false,
    popover: undefined,
  };

  const host = createCheckFix({
    barPanels: {
      closeMore: (returnFocus: boolean) => {
        state = { ...state, moreOpen: false };
        closeMore(returnFocus);
      },
      closePopover: (returnFocus: boolean) => {
        state = { ...state, popover: undefined };
        closePopover(returnFocus);
      },
      get state() {
        return state as never;
      },
      toggleMore: (fromKeyboard: boolean) => {
        state = { ...state, moreOpen: !state.moreOpen };
        toggleMore(fromKeyboard);
      },
      togglePopover: (id: string) => {
        state = { ...state, popover: state.popover === id ? undefined : id };
        togglePopover(id);
      },
    },
    device: () => "desktop",
    email: () => email,
    fixNote: { close, open },
    focus: { focusWhenRendered, revealBlock, revealRow },
    notOnDevice: () => "hide",
    phone: () => false,
    say,
    selection: { select, selectRow },
    text: (id) => id,
    toEdit,
  });

  return {
    close,
    focusWhenRendered,
    host,
    open,
    revealBlock,
    revealRow,
    say,
    select,
    selectRow,
    toEdit,
    toggleMore,
    togglePopover,
  };
};

describe(createCheckFix, () => {
  it("focuses the text content target for Text and Heading Blocks", () => {
    const email = documentWith([
      {
        columns: [
          {
            blocks: [
              {
                id: "t1",
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "Hi", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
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
    ]);
    const harness = makeHost(email);
    const problem: Problem = {
      blockId: "t1",
      code: "low-text-contrast",
      field: "content",
      message: "contrast",
    };

    harness.host.fix(problem, { title: "Text", why: "Contrast" });

    expect(harness.toEdit).toHaveBeenCalledOnce();
    expect(harness.select).toHaveBeenCalledWith({ blockId: "t1" });
    expect(harness.focusWhenRendered).toHaveBeenCalledWith(
      { blockId: "t1", on: "text" },
      { focusVisible: true }
    );
    expect(harness.open).toHaveBeenCalledWith({
      title: "Text",
      why: "Contrast",
    });
  });

  it("focuses the Menu item label or url matching an unknown Merge Tag or vague link", () => {
    const email = documentWith([
      {
        columns: [
          {
            blocks: [
              {
                id: "menu1",
                props: {
                  links: [
                    { label: "Incomplete only" },
                    {
                      label: "Shop",
                      url: "https://example.com/{{missing_tag}}",
                    },
                    { label: "click here", url: "https://example.com" },
                  ],
                },
                type: "menu",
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
    ]);
    const harness = makeHost(email);

    harness.host.fix(
      {
        blockId: "menu1",
        code: "unknown-merge-tag",
        field: "links",
        mergeTag: "missing_tag",
        message: "unknown",
      },
      { title: "Tag", why: "Missing" }
    );

    expect(harness.focusWhenRendered).toHaveBeenLastCalledWith(
      {
        draftKey: blockDraftKey("menu1", "links", { item: "1", key: "url" }),
        on: "field",
      },
      { focusVisible: true }
    );

    harness.host.fix(
      {
        blockId: "menu1",
        code: "vague-link-text",
        field: "links",
        linkText: "click here",
        message: "vague",
      },
      { title: "Vague", why: "Text" }
    );

    expect(harness.focusWhenRendered).toHaveBeenLastCalledWith(
      {
        draftKey: blockDraftKey("menu1", "links", { item: "2", key: "label" }),
        on: "field",
      },
      { focusVisible: true }
    );
  });

  it("focuses the Social item keyed by network for an unknown Merge Tag", () => {
    const email = documentWith([
      {
        columns: [
          {
            blocks: [
              {
                id: "soc1",
                props: {
                  links: [
                    { network: "facebook", url: "https://facebook.com/ok" },
                    {
                      network: "instagram",
                      url: "https://instagram.com/{{bad_ig}}",
                    },
                  ],
                },
                type: "social",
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
    ]);
    const harness = makeHost(email);

    harness.host.fix(
      {
        blockId: "soc1",
        code: "unknown-merge-tag",
        field: "links",
        mergeTag: "bad_ig",
        message: "unknown",
      },
      { title: "Tag", why: "Missing" }
    );

    expect(harness.focusWhenRendered).toHaveBeenCalledWith(
      {
        draftKey: blockDraftKey("soc1", "links", {
          item: "instagram",
          key: "url",
        }),
        on: "field",
      },
      { focusVisible: true }
    );
  });

  it("targets email settings fields and selects the last Row for no-unsubscribe-link", () => {
    const email = documentWith([
      {
        columns: [{ blocks: [], id: "c1", props: {}, width: 100 }],
        id: "r1",
        props: {},
      },
      {
        columns: [{ blocks: [], id: "c2", props: {}, width: 100 }],
        id: "r2",
        props: {},
      },
    ]);
    const harness = makeHost(email);

    harness.host.fix(
      { code: "empty-preheader", field: "preheader", message: "preheader" },
      { title: "No preheader", why: "Add one" }
    );
    expect(harness.select).toHaveBeenCalledWith(undefined);
    expect(harness.focusWhenRendered).toHaveBeenLastCalledWith(
      { draftKey: emailDraftKey("preheader"), on: "field" },
      { focusVisible: true }
    );

    harness.host.fix(
      { code: "no-unsubscribe-link", message: "unsubscribe" },
      { title: "Unsubscribe", why: "Need one" }
    );
    expect(harness.selectRow).toHaveBeenCalledWith("r2", true);
    expect(harness.revealRow).toHaveBeenCalledWith("r2");
  });

  it("does not open a fix note or announce when the target block or row is missing", () => {
    const harness = makeHost(documentWith([]));

    harness.host.fix(
      {
        blockId: "missing",
        code: "low-text-contrast",
        field: "content",
        message: "contrast",
      },
      { title: "Text", why: "Contrast" }
    );
    harness.host.fix(
      { code: "no-unsubscribe-link", message: "unsubscribe" },
      { title: "Unsubscribe", why: "Need one" }
    );
    expect(harness.open).not.toHaveBeenCalled();
    expect(harness.close).toHaveBeenCalledTimes(2);
    expect(harness.say).not.toHaveBeenCalled();
  });
});
