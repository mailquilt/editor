import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import type { Problem } from "@mailquilt/renderer";
import { describe, expect, it, vi } from "vitest";

import { emailDraftKey, blockDraftKey } from "../src/bar-sections.js";
import { createCheckFix } from "../src/check-fix.js";
import type { EmailField } from "../src/host-app.js";

const documentWith = (rows: BlocksDocument["rows"]): BlocksDocument => ({
  ...createEmail(),
  rows,
});

const makeHost = (
  email: BlocksDocument,
  options: {
    focusStyleSetting?: (field: string) => void;
    hideEmailFields?: readonly EmailField[];
    hideEmailStyle?: boolean;
  } = {}
) => {
  const select = vi.fn<(value: unknown) => void>();
  const selectRow = vi.fn<(rowId: string, fromKeyboard: boolean) => void>();
  const revealRow = vi.fn<(rowId: string) => void>();
  const focusWhenRendered =
    vi.fn<(target: unknown, options: unknown) => void>();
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
      closeMore: () => {
        state = { ...state, moreOpen: false };
      },
      closePopover: () => {
        state = { ...state, popover: undefined };
      },
      get state() {
        return state as never;
      },
      toggleMore: () => {
        state = { ...state, moreOpen: !state.moreOpen };
      },
      togglePopover: (id: string) => {
        state = { ...state, popover: state.popover === id ? undefined : id };
      },
    },
    device: () => "desktop",
    email: () => email,
    fixNote: { close, open },
    focus: { focusWhenRendered, revealBlock: () => {}, revealRow },
    focusStyleSetting: options.focusStyleSetting,
    hideEmailFields: () => options.hideEmailFields,
    hideEmailStyle: () => Boolean(options.hideEmailStyle),
    notOnDevice: () => "hide",
    phone: () => false,
    say,
    selection: {
      select,
      selectColumn: vi.fn<(columnId: string, fromKeyboard: boolean) => void>(),
      selectRow,
    },
    text: (id) => id,
    toEdit,
  });

  return {
    close,
    focusWhenRendered,
    host,
    open,
    revealRow,
    say,
    select,
    selectRow,
    toEdit,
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

  it("targets a Menu Block's color field rather than an unlabeled link for low-link-contrast", () => {
    const email = documentWith([
      {
        columns: [
          {
            blocks: [
              {
                id: "menu1",
                props: {
                  color: "#999999",
                  links: [
                    {},
                    { url: "https://example.com/unlabeled" },
                    { label: "Shop", url: "https://example.com/shop" },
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
        code: "low-link-contrast",
        field: "color",
        message: "Links are hard to read",
      },
      { title: "Links", why: "Contrast" }
    );

    expect(harness.select).toHaveBeenCalledWith({ blockId: "menu1" });
    expect(harness.focusWhenRendered).toHaveBeenCalledWith(
      { draftKey: blockDraftKey("menu1", "color"), on: "field" },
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

  it("focuses the block for HTML Block problems and targets row/column fields", () => {
    const email = documentWith([
      {
        columns: [
          {
            blocks: [
              {
                id: "h1",
                props: { html: '<img src="https://acme.example/a.png">' },
                type: "html",
              },
            ],
            id: "c1",
            props: { backgroundColor: "rgba(0, 0, 0, 0.2)" },
            width: 100,
          },
        ],
        id: "r1",
        props: { backgroundColor: "rgba(0, 0, 0, 0.1)" },
      },
    ]);
    const harness = makeHost(email);

    harness.host.fix(
      {
        blockId: "h1",
        code: "image-without-alt",
        columnId: "c1",
        field: "html",
        message: "alt",
        rowId: "r1",
      },
      { title: "No alt", why: "Add alt" }
    );
    expect(harness.select).toHaveBeenCalledWith({ blockId: "h1" });
    expect(harness.focusWhenRendered).toHaveBeenLastCalledWith(
      { blockId: "h1", on: "block" },
      { focusVisible: true }
    );

    harness.host.fix(
      {
        code: "brand-color",
        columnId: "c1",
        field: "backgroundColor",
        message: "bg",
        rowId: "r1",
      },
      { title: "Off-brand", why: "Change color" }
    );
    expect(harness.focusWhenRendered).toHaveBeenLastCalledWith(
      { draftKey: "column:c1:backgroundColor", on: "field" },
      { focusVisible: true }
    );

    harness.host.fix(
      {
        code: "brand-color",
        field: "backgroundColor",
        message: "bg",
        rowId: "r1",
      },
      { title: "Off-brand", why: "Change color" }
    );
    expect(harness.focusWhenRendered).toHaveBeenLastCalledWith(
      { draftKey: "row:r1:backgroundColor", on: "field" },
      { focusVisible: true }
    );
  });

  it("routes Email style problems into Edit's Email Inspector", () => {
    const email = documentWith([]);
    const focusStyleSetting = vi.fn<(field: string) => void>();
    const harness = makeHost(email, { focusStyleSetting });
    harness.host.fix(
      {
        code: "brand-color",
        field: "buttonBackgroundColor",
        message: "off-brand button",
      },
      { title: "Off-brand button", why: "Use approved color" }
    );
    expect(harness.toEdit).toHaveBeenCalledOnce();
    expect(harness.select).toHaveBeenCalledWith(undefined);
    expect(focusStyleSetting).toHaveBeenCalledWith("buttonBackgroundColor");
  });

  it("closes fixNote when hideEmailStyle hides a style problem, but keeps direction", () => {
    const email = documentWith([]);
    const lockedFocus = vi.fn<(field: string) => void>();
    const locked = makeHost(email, {
      focusStyleSetting: lockedFocus,
      hideEmailStyle: true,
    });
    locked.host.fix(
      {
        code: "brand-color",
        field: "buttonBackgroundColor",
        message: "off-brand button",
      },
      { title: "Off-brand button", why: "Use approved color" }
    );
    expect(lockedFocus).not.toHaveBeenCalled();
    expect(locked.open).not.toHaveBeenCalled();
    expect(locked.close).toHaveBeenCalledOnce();

    locked.host.fix(
      {
        code: "custom-rule",
        field: "direction",
        message: "direction mismatch",
      },
      { title: "Direction", why: "Set RTL" }
    );
    expect(lockedFocus).toHaveBeenCalledWith("direction");
    expect(locked.open).toHaveBeenCalledWith({
      title: "Direction",
      why: "Set RTL",
    });
  });

  it("closes fixNote without focusing when hideEmailFields hides preheader", () => {
    const email = documentWith([]);
    const harness = makeHost(email, {
      hideEmailFields: ["preheader"],
    });

    harness.host.fix(
      {
        code: "empty-preheader",
        field: "preheader",
        message: "No preheader",
      },
      { title: "No preheader", why: "Add one" }
    );
    expect(harness.focusWhenRendered).not.toHaveBeenCalled();
    expect(harness.open).not.toHaveBeenCalled();
    expect(harness.close).toHaveBeenCalledOnce();
  });

  it("closes fixNote without focusing when hideEmailFields hides direction", () => {
    const email = documentWith([]);
    const focusStyleSetting = vi.fn<(field: string) => void>();
    const harness = makeHost(email, {
      focusStyleSetting,
      hideEmailFields: ["direction"],
    });

    harness.host.fix(
      {
        code: "custom-rule",
        field: "direction",
        message: "Direction mismatch",
      },
      { title: "Direction", why: "Set RTL" }
    );
    expect(focusStyleSetting).not.toHaveBeenCalled();
    expect(harness.open).not.toHaveBeenCalled();
    expect(harness.close).toHaveBeenCalledOnce();
  });
});
