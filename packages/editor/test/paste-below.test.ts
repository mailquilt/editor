import { createEmail, loadBlocksDocument } from "@mailquilt/core";
import type { BlocksDocument, Editor } from "@mailquilt/core";
import { editorOfLoaded } from "@mailquilt/core/internal";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Pasted } from "../src/clipboard.js";
import { createEditingActions } from "../src/editing-actions.js";
import { createPasteBelow } from "../src/paste-below.js";
import type { PasteTarget } from "../src/paste-below.js";
import { createText } from "../src/text.js";

/** Minimal `DataTransfer` for pure-Node unit tests of `createPasteBelow`. */
class FakeDataTransfer {
  readonly files: File[] = [];
  readonly items = {
    add: (file: File) => {
      this.files.push(file);
    },
  };
  readonly #data = new Map<string, string>();

  getData(type: string) {
    return this.#data.get(type) ?? "";
  }

  setData(type: string, value: string) {
    this.#data.set(type, value);
  }
}

interface Deferred<T> {
  promise: Promise<T>;
  reject: (reason?: unknown) => void;
  resolve: (value: T) => void;
}

const nothing = (): undefined => {
  // No value in this test.
};

const defer = <T>(): Deferred<T> => {
  let onResolve!: (value: T) => void;
  let onReject!: (reason?: unknown) => void;
  // oxlint-disable-next-line promise/avoid-new -- Deferred clipboard read controlled by the test.
  const promise = new Promise<T>((resolve, reject) => {
    onResolve = resolve;
    onReject = reject;
  });
  return { promise, reject: onReject, resolve: onResolve };
};

const paragraph = (text: string) => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const emailWithTexts = (texts: readonly string[]): BlocksDocument =>
  ({
    ...createEmail(),
    rows: [
      {
        columns: [
          {
            blocks: texts.map((text, index) => ({
              id: `block-${index + 1}`,
              props: { content: paragraph(text) },
              type: "text",
            })),
            id: "col-1",
            props: {},
            width: 100,
          },
        ],
        id: "row-1",
        props: {},
      },
    ],
  }) as BlocksDocument;

const editorFor = (texts: readonly string[]) => {
  const loaded = loadBlocksDocument(emailWithTexts(texts));
  if (!loaded.ok) {
    throw new Error(loaded.reason);
  }
  return editorOfLoaded(loaded);
};

const textsOf = (editor: Editor) =>
  editor.getDocument().rows.flatMap((row) =>
    row.columns.flatMap((column) =>
      column.blocks.map(({ props }) => {
        const { content } = props as {
          content: { content: { content?: { text: string }[] }[] };
        };
        return content.content
          .flatMap((block) => block.content ?? [])
          .map(({ text }) => text)
          .join("");
      })
    )
  );

const plainClipboardItem = (text: string) => ({
  getType: (type: string) => Promise.resolve(new Blob([text], { type })),
  types: ["text/plain"],
});

const stubClipboardRead = (read: () => Promise<unknown>) => {
  vi.stubGlobal("navigator", {
    clipboard: { read },
  });
};

const text = createText(nothing);

describe(createPasteBelow, () => {
  beforeEach(() => {
    vi.stubGlobal("DataTransfer", FakeDataTransfer);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("drops what it read (or a denial) when the host gave another email meanwhile", async () => {
    let currentEditor: Editor = editorFor(["A"]);
    const firstRead = defer<unknown[]>();
    const secondRead = defer<unknown[]>();
    let reads = 0;
    stubClipboardRead(() => {
      reads += 1;
      return reads === 1 ? firstRead.promise : secondRead.promise;
    });

    const paste =
      vi.fn<
        (pasted: Pasted, target: PasteTarget, fromKeyboard: boolean) => void
      >();
    const say = vi.fn<(words: string) => void>();
    const onNotAllowed = vi.fn<() => void>();
    const pasteBelow = createPasteBelow({
      editor: () => currentEditor,
      onNotAllowed,
      paste,
      say,
      target: () => ({ id: "block-1", kind: "block" }),
      text,
    });

    const pendingPaste = pasteBelow(false);
    currentEditor = editorFor(["Other"]);
    firstRead.resolve([plainClipboardItem("Pasted")]);
    await pendingPaste;

    expect({
      notAllowed: onNotAllowed.mock.calls.length,
      pasted: paste.mock.calls.length,
      said: say.mock.calls.length,
      texts: textsOf(currentEditor),
    }).toStrictEqual({
      notAllowed: 0,
      pasted: 0,
      said: 0,
      texts: ["Other"],
    });

    const pendingDenied = pasteBelow(false);
    currentEditor = editorFor(["Third"]);
    secondRead.reject(new DOMException("Denied", "NotAllowedError"));
    await pendingDenied;

    expect({
      notAllowed: onNotAllowed.mock.calls.length,
      pasted: paste.mock.calls.length,
      said: say.mock.calls.length,
      texts: textsOf(currentEditor),
    }).toStrictEqual({
      notAllowed: 0,
      pasted: 0,
      said: 0,
      texts: ["Third"],
    });
  });

  it("keeps the Block it started on when selection changes meanwhile, and drops if that Block is deleted", async () => {
    const editor = editorFor(["A", "B"]);
    let selectedBlockId: string | undefined = "block-1";
    let pendingRead = defer<unknown[]>();
    stubClipboardRead(() => pendingRead.promise);

    const actions = createEditingActions({
      announcements: {
        blockMoved: vi.fn<() => void>(),
        rowMoved: vi.fn<() => void>(),
        say: vi.fn<() => void>(),
      },
      apply: (command) => editor.apply(command),
      drawableEmail: () => editor.getDocument(),
      drawnEmail: () => editor.getDocument(),
      email: () => editor.getDocument(),
      focus: {
        focus: vi.fn<() => boolean>(() => true),
        focusWhenRendered: vi.fn<() => void>(),
        revealBlock: vi.fn<() => void>(),
        revealRow: vi.fn<() => void>(),
      },
      pasteFiles: nothing,
      selection: {
        get blockId() {
          return selectedBlockId;
        },
        columnId: undefined,
        rowId: undefined,
        select: (selected) => {
          selectedBlockId =
            selected && "blockId" in selected ? selected.blockId : undefined;
        },
        selectLanded: (blockId) => {
          selectedBlockId = blockId;
        },
        selectRow: vi.fn<() => void>(),
      },
      text,
    });

    const pasteBelow = createPasteBelow({
      editor: () => editor,
      paste: (pasted, target, fromKeyboard) => {
        actions.paste(pasted, { fromKeyboard, target });
      },
      say: vi.fn<(words: string) => void>(),
      target: () =>
        selectedBlockId === undefined
          ? undefined
          : { id: selectedBlockId, kind: "block" },
      text,
    });

    // Selection moves to Block B while waiting for clipboard permission.
    const first = pasteBelow(false);
    selectedBlockId = "block-2";
    pendingRead.resolve([plainClipboardItem("Pasted")]);
    await first;

    expect(textsOf(editor)).toStrictEqual(["A", "Pasted", "B"]);

    // Starting Paste below on "Pasted", then deleting "Pasted" before read finishes, drops it.
    const pastedId = editor.getDocument().rows[0]?.columns[0]?.blocks[1]?.id;
    if (!pastedId) {
      throw new Error("Expected pasted block ID");
    }
    selectedBlockId = pastedId;
    pendingRead = defer<unknown[]>();
    const second = pasteBelow(false);
    expect(editor.apply({ blockId: pastedId, type: "removeBlock" }).ok).toBe(
      true
    );
    pendingRead.resolve([plainClipboardItem("Dropped")]);
    await second;

    expect(textsOf(editor)).toStrictEqual(["A", "B"]);
  });

  it("ignores a clipboard result or denial once the user switches out of Edit", async () => {
    const editor = editorFor(["A"]);
    let active = true;
    let pendingRead = defer<unknown[]>();
    stubClipboardRead(() => pendingRead.promise);

    const paste =
      vi.fn<
        (pasted: Pasted, target: PasteTarget, fromKeyboard: boolean) => void
      >();
    const say = vi.fn<(words: string) => void>();
    const onNotAllowed = vi.fn<() => void>();
    const pasteBelow = createPasteBelow({
      active: () => active,
      editor: () => editor,
      onNotAllowed,
      paste,
      say,
      target: () => ({ id: "block-1", kind: "block" }),
      text,
    });

    const denied = pasteBelow(false);
    active = false;
    pendingRead.reject(new DOMException("Denied", "NotAllowedError"));
    await denied;

    expect({
      notAllowed: onNotAllowed.mock.calls.length,
      pasted: paste.mock.calls.length,
      said: say.mock.calls.length,
    }).toStrictEqual({ notAllowed: 0, pasted: 0, said: 0 });

    active = true;
    pendingRead = defer<unknown[]>();
    const resolved = pasteBelow(false);
    active = false;
    pendingRead.resolve([plainClipboardItem("Pasted")]);
    await resolved;

    expect({
      notAllowed: onNotAllowed.mock.calls.length,
      pasted: paste.mock.calls.length,
      said: say.mock.calls.length,
      texts: textsOf(editor),
    }).toStrictEqual({ notAllowed: 0, pasted: 0, said: 0, texts: ["A"] });
  });

  it("ignores a second call while a clipboard read is pending and allows a later paste after settling", async () => {
    const editor = editorFor(["A"]);
    const reads: Deferred<unknown[]>[] = [];
    stubClipboardRead(() => {
      const next = defer<unknown[]>();
      reads.push(next);
      return next.promise;
    });

    const pastedTexts: string[] = [];
    const pasteBelow = createPasteBelow({
      editor: () => editor,
      paste: (pasted) => {
        if ("block" in pasted && pasted.block.type === "text") {
          const doc = pasted.block.props?.content as
            | { content: { content?: { text: string }[] }[] }
            | undefined;
          pastedTexts.push(
            (doc?.content ?? [])
              .flatMap((block) => block.content ?? [])
              .map(({ text: chunk }) => chunk)
              .join("")
          );
        }
      },
      say: vi.fn<(words: string) => void>(),
      target: () => ({ id: "block-1", kind: "block" }),
      text,
    });

    const first = pasteBelow(false);
    const ignored = pasteBelow(false);
    expect(reads).toHaveLength(1);

    reads[0]?.resolve([plainClipboardItem("Pasted 1")]);
    await Promise.all([first, ignored]);
    expect(reads).toHaveLength(1);
    expect(pastedTexts).toStrictEqual(["Pasted 1"]);

    // Once settled, a later Paste below can start again.
    const second = pasteBelow(false);
    expect(reads).toHaveLength(2);
    reads[1]?.resolve([plainClipboardItem("Pasted 2")]);
    await second;
    expect(pastedTexts).toStrictEqual(["Pasted 1", "Pasted 2"]);
  });

  it("reads only supported MIME types and ignores unrelated clipboard formats", async () => {
    const editor = editorFor(["A"]);
    const requested: string[] = [];
    stubClipboardRead(() =>
      Promise.resolve([
        {
          getType: (type: string) => {
            requested.push(type);
            if (type === "text/plain") {
              return Promise.resolve(
                new Blob(["Clean text"], { type: "text/plain" })
              );
            }
            return Promise.reject(new DOMException("Unsupported type"));
          },
          types: ["text/plain", "text/rtf", "web application/custom"],
        },
      ])
    );

    const paste =
      vi.fn<
        (pasted: Pasted, target: PasteTarget, fromKeyboard: boolean) => void
      >();
    const say = vi.fn<(words: string) => void>();
    const onNotAllowed = vi.fn<() => void>();
    const pasteBelow = createPasteBelow({
      editor: () => editor,
      onNotAllowed,
      paste,
      say,
      target: () => ({ id: "block-1", kind: "block" }),
      text,
    });

    await pasteBelow(false);

    expect(requested).toStrictEqual(["text/plain"]);
    expect(say).not.toHaveBeenCalled();
    expect(onNotAllowed).not.toHaveBeenCalled();
    expect(paste).toHaveBeenCalledExactlyOnceWith(
      {
        block: {
          props: {
            content: paragraph("Clean text"),
          },
          type: "text",
        },
      },
      { id: "block-1", kind: "block" },
      false
    );
  });
});
