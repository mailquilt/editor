import { describe, expect, it, vi } from "vitest";

import { focusBoundaryElement, isEventInsideEditor } from "../src/focus.js";

interface FakeNode {
  tagName?: string;
  parentNode?: FakeNode | null;
  host?: FakeNode | null;
}

interface FakeDocument {
  activeElement: FakeElement | null;
  documentElement: { getClientRects: () => readonly unknown[] };
}

const createFakeDocument = (): FakeDocument => ({
  activeElement: null,
  documentElement: {
    getClientRects: () => [],
  },
});

const makeFakeElement = (
  tagName: string,
  options: {
    acceptsFocus?: boolean;
    attrs?: Record<string, string>;
    children?: FakeElement[];
    doc?: FakeDocument;
    focus?: () => void;
    modal?: boolean;
    parentElement?: FakeElement | null;
    shadowRoot?: { children: FakeElement[]; host: FakeElement };
    slotAssigned?: FakeElement[];
  } = {}
) => {
  const attrs = new Map(Object.entries(options.attrs ?? {}));
  const doc = options.doc ?? createFakeDocument();
  const acceptsFocus = options.acceptsFocus ?? true;
  const children = options.children ?? [];
  const customFocus = options.focus;
  const element = {
    assignedElements: options.slotAssigned
      ? () => options.slotAssigned ?? []
      : undefined,
    children,
    focus: vi.fn<() => void>(() => {
      customFocus?.();
      if (acceptsFocus) {
        doc.activeElement = element;
      }
    }),
    getAttribute: (name: string) => attrs.get(name) ?? null,
    getClientRects: () => [],
    hasAttribute: (name: string) => attrs.has(name),
    matches: (selector: string) => {
      if (selector === ":disabled") {
        return attrs.has("disabled");
      }
      if (selector === ":modal") {
        return Boolean(options.modal && attrs.has("open"));
      }
      return false;
    },
    ownerDocument: doc,
    parentElement: options.parentElement ?? null,
    shadowRoot: options.shadowRoot,
    tagName,
  } as unknown as FakeElement;
  for (const child of children) {
    child.parentElement = element;
  }
  return element;
};

type FakeElement = Omit<
  HTMLElement,
  "children" | "ownerDocument" | "parentElement" | "shadowRoot"
> & {
  children: FakeElement[];
  ownerDocument: FakeDocument;
  parentElement: FakeElement | null;
  shadowRoot?: {
    activeElement?: FakeElement | null;
    children: FakeElement[];
    host: FakeElement;
  };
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
    const doc = createFakeDocument();
    const firstFocus = vi.fn<() => void>();
    const lastFocus = vi.fn<() => void>();
    const skippedFocus = vi.fn<() => void>();

    const slottedButton = makeFakeElement("BUTTON", { doc, focus: firstFocus });
    const slot = makeFakeElement("SLOT", {
      doc,
      slotAssigned: [slottedButton],
    });
    const nestedLast = makeFakeElement("INPUT", {
      attrs: { type: "text" },
      doc,
      focus: lastFocus,
    });
    const hostChild = makeFakeElement("DIV", { doc });
    hostChild.shadowRoot = {
      children: [
        makeFakeElement("BUTTON", {
          attrs: { disabled: "" },
          doc,
          focus: skippedFocus,
        }),
        makeFakeElement("DIV", {
          attrs: { hidden: "" },
          children: [makeFakeElement("BUTTON", { doc, focus: skippedFocus })],
          doc,
        }),
        makeFakeElement("DIV", {
          attrs: { inert: "" },
          children: [makeFakeElement("BUTTON", { doc, focus: skippedFocus })],
          doc,
        }),
        makeFakeElement("DIV", {
          attrs: { "aria-hidden": "true" },
          children: [makeFakeElement("BUTTON", { doc, focus: skippedFocus })],
          doc,
        }),
        makeFakeElement("BUTTON", {
          attrs: { tabindex: "-1" },
          doc,
          focus: skippedFocus,
        }),
        makeFakeElement("INPUT", {
          attrs: { type: "hidden" },
          doc,
          focus: skippedFocus,
        }),
        makeFakeElement("DIALOG", {
          children: [makeFakeElement("BUTTON", { doc, focus: skippedFocus })],
          doc,
        }),
        nestedLast,
      ],
      host: hostChild,
    };

    const root = {
      children: [slot, hostChild],
      host: makeFakeElement("MAILQUILT-EDITOR", { doc }),
      ownerDocument: doc,
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(root, "first")).toBe(true);
    expect(firstFocus).toHaveBeenCalledOnce();
    expect(focusBoundaryElement(root, "last")).toBe(true);
    expect(lastFocus).toHaveBeenCalledOnce();
    expect(skippedFocus).not.toHaveBeenCalled();
  });

  it("returns false when no candidate accepts focus and falls back to the next candidate", () => {
    const doc = createFakeDocument();
    const rejectedFirst = makeFakeElement("BUTTON", {
      acceptsFocus: false,
      doc,
    });
    const acceptedSecond = makeFakeElement("BUTTON", { doc });
    const rejectedOnly = makeFakeElement("BUTTON", {
      acceptsFocus: false,
      doc,
    });

    const partialRoot = {
      children: [rejectedFirst, acceptedSecond],
      host: makeFakeElement("MAILQUILT-EDITOR", { doc }),
      ownerDocument: doc,
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(partialRoot, "first")).toBe(true);
    expect(doc.activeElement).toBe(acceptedSecond);

    doc.activeElement = null;
    const inertRoot = {
      children: [rejectedOnly],
      host: makeFakeElement("MAILQUILT-EDITOR", { doc }),
      ownerDocument: doc,
    } as unknown as ShadowRoot;
    expect(focusBoundaryElement(inertRoot, "first")).toBe(false);
    expect(focusBoundaryElement(inertRoot, "last")).toBe(false);
    expect(doc.activeElement).toBeNull();
  });

  it("scopes focus to the topmost open modal dialog inside root", () => {
    const doc = createFakeDocument();
    const backgroundButton = makeFakeElement("BUTTON", { doc });
    const modalFirst = makeFakeElement("BUTTON", { doc });
    const modalLast = makeFakeElement("BUTTON", { doc });
    const modal = makeFakeElement("DIALOG", {
      attrs: { open: "" },
      children: [modalFirst, modalLast],
      doc,
      modal: true,
    });

    const root = {
      children: [backgroundButton, modal],
      host: makeFakeElement("MAILQUILT-EDITOR", { doc }),
      ownerDocument: doc,
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(root, "first")).toBe(true);
    expect(doc.activeElement).toBe(modalFirst);
    expect(focusBoundaryElement(root, "last")).toBe(true);
    expect(doc.activeElement).toBe(modalLast);
  });

  it("focuses only the first summary child of details and skips non-first or orphan summary", () => {
    const doc = createFakeDocument();
    const orphanSummary = makeFakeElement("SUMMARY", { doc });
    const firstSummary = makeFakeElement("SUMMARY", { doc });
    const secondSummary = makeFakeElement("SUMMARY", { doc });
    const details = makeFakeElement("DETAILS", {
      attrs: { open: "" },
      children: [firstSummary, secondSummary],
      doc,
    });

    const root = {
      children: [orphanSummary, details],
      host: makeFakeElement("MAILQUILT-EDITOR", { doc }),
      ownerDocument: doc,
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(root, "first")).toBe(true);
    expect(doc.activeElement).toBe(firstSummary);
    expect(focusBoundaryElement(root, "last")).toBe(true);
    expect(doc.activeElement).toBe(firstSummary);
  });

  it("returns false when no focusable element exists", () => {
    const doc = createFakeDocument();
    const emptyRoot = {
      children: [makeFakeElement("BUTTON", { attrs: { disabled: "" }, doc })],
      host: makeFakeElement("MAILQUILT-EDITOR", { doc }),
      ownerDocument: doc,
    } as unknown as ShadowRoot;

    expect(focusBoundaryElement(emptyRoot, "first")).toBe(false);
    expect(focusBoundaryElement(emptyRoot, "last")).toBe(false);
  });
});
