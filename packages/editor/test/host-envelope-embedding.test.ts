import { describe, expect, it, vi } from "vitest";

import { focusBoundaryElement, isEventInsideEditor } from "../src/focus.js";

interface FakeNode {
  tagName?: string;
  parentNode?: FakeNode | null;
  host?: FakeNode | null;
}

const makeFakeElement = (
  tagName: string,
  options: {
    attrs?: Record<string, string>;
    children?: FakeElement[];
    focus?: () => void;
    shadowRoot?: { children: FakeElement[]; host: FakeElement };
    slotAssigned?: FakeElement[];
  } = {}
) => {
  const attrs = new Map(Object.entries(options.attrs ?? {}));
  const element = {
    assignedElements: options.slotAssigned
      ? () => options.slotAssigned ?? []
      : undefined,
    children: options.children ?? [],
    focus: options.focus ?? vi.fn<() => void>(),
    getAttribute: (name: string) => attrs.get(name) ?? null,
    getClientRects: () => [],
    hasAttribute: (name: string) => attrs.has(name),
    matches: (selector: string) =>
      selector === ":disabled" && attrs.has("disabled"),
    ownerDocument: {
      documentElement: {
        getClientRects: () => [],
      },
    },
    shadowRoot: options.shadowRoot,
    tagName,
  };
  return element as unknown as FakeElement;
};

type FakeElement = Omit<HTMLElement, "children" | "shadowRoot"> & {
  children: FakeElement[];
  shadowRoot?: { children: FakeElement[]; host: FakeElement };
};

describe(isEventInsideEditor, () => {
  it("returns true when composedPath contains mailquilt-editor or mailquilt-shell", () => {
    const inner: FakeNode = { tagName: "BUTTON" };
    const editor: FakeNode = { tagName: "MAILQUILT-EDITOR" };
    const shell: FakeNode = { tagName: "MAILQUILT-SHELL" };
    const eventEditor = {
      composedPath: () => [inner, editor],
      target: inner,
    } as unknown as Event;
    const eventShell = {
      composedPath: () => [inner, shell],
      target: inner,
    } as unknown as Event;

    expect(isEventInsideEditor(eventEditor)).toBe(true);
    expect(isEventInsideEditor(eventShell)).toBe(true);
  });

  it("falls back to walking target parentNode and ShadowRoot.host links", () => {
    const editor: FakeNode = { parentNode: null, tagName: "MAILQUILT-EDITOR" };
    const shadowRoot: FakeNode = { host: editor, parentNode: null };
    const panel: FakeNode = { parentNode: shadowRoot, tagName: "DIV" };
    const input: FakeNode = { parentNode: panel, tagName: "INPUT" };
    const event = {
      composedPath: () => [],
      target: input,
    } as unknown as Event;

    expect(isEventInsideEditor(event)).toBe(true);
  });

  it("returns false for events outside the editor or with no target", () => {
    const outsideButton: FakeNode = {
      parentNode: { parentNode: null, tagName: "BODY" },
      tagName: "BUTTON",
    };
    const event = {
      composedPath: () => [outsideButton, { tagName: "BODY" }],
      target: outsideButton,
    } as unknown as Event;
    const nullEvent = {
      composedPath: () => [],
      target: null,
    } as unknown as Event;

    expect(isEventInsideEditor(event)).toBe(false);
    expect(isEventInsideEditor(nullEvent)).toBe(false);
  });
});

describe(focusBoundaryElement, () => {
  it("skips disabled, hidden, inert, aria-hidden, tabindex=-1, and closed dialogs while descending into shadowRoot and slots", () => {
    const firstFocus = vi.fn<() => void>();
    const lastFocus = vi.fn<() => void>();
    const skippedFocus = vi.fn<() => void>();

    const slottedButton = makeFakeElement("BUTTON", { focus: firstFocus });
    const slot = makeFakeElement("SLOT", { slotAssigned: [slottedButton] });
    const nestedLast = makeFakeElement("INPUT", {
      attrs: { type: "text" },
      focus: lastFocus,
    });
    const hostChild = makeFakeElement("DIV");
    hostChild.shadowRoot = {
      children: [
        makeFakeElement("BUTTON", {
          attrs: { disabled: "" },
          focus: skippedFocus,
        }),
        makeFakeElement("DIV", {
          attrs: { hidden: "" },
          children: [makeFakeElement("BUTTON", { focus: skippedFocus })],
        }),
        makeFakeElement("DIV", {
          attrs: { inert: "" },
          children: [makeFakeElement("BUTTON", { focus: skippedFocus })],
        }),
        makeFakeElement("DIV", {
          attrs: { "aria-hidden": "true" },
          children: [makeFakeElement("BUTTON", { focus: skippedFocus })],
        }),
        makeFakeElement("BUTTON", {
          attrs: { tabindex: "-1" },
          focus: skippedFocus,
        }),
        makeFakeElement("INPUT", {
          attrs: { type: "hidden" },
          focus: skippedFocus,
        }),
        makeFakeElement("DIALOG", {
          children: [makeFakeElement("BUTTON", { focus: skippedFocus })],
        }),
        nestedLast,
      ],
      host: hostChild,
    };

    const root = {
      children: [slot, hostChild],
      host: makeFakeElement("MAILQUILT-EDITOR"),
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(root, "first")).toBe(true);
    expect(firstFocus).toHaveBeenCalledOnce();
    expect(focusBoundaryElement(root, "last")).toBe(true);
    expect(lastFocus).toHaveBeenCalledOnce();
    expect(skippedFocus).not.toHaveBeenCalled();
  });

  it("returns false when no focusable element exists", () => {
    const emptyRoot = {
      children: [makeFakeElement("BUTTON", { attrs: { disabled: "" } })],
      host: makeFakeElement("MAILQUILT-EDITOR"),
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(emptyRoot, "first")).toBe(false);
    expect(focusBoundaryElement(emptyRoot, "last")).toBe(false);
  });
});
