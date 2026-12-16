import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import { createImageUploads, uploadWithHost } from "../src/image-uploads.js";
import { createText } from "../src/text.js";

const docWithImage = (src?: string): BlocksDocument => ({
  ...createEmail(),
  rows: [
    {
      columns: [
        {
          blocks: [{ id: "img1", props: src ? { src } : {}, type: "image" }],
          id: "c1",
          props: {},
          width: 100,
        },
      ],
      id: "r1",
      props: {},
    },
  ],
});

describe(createImageUploads, () => {
  it("refuses a wrong-type file without writing an error over an active upload", async () => {
    let resolveUpload!: (value: { url: string }) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred upload resolved by the test.
    const promise = new Promise<{ url: string }>((resolve) => {
      resolveUpload = resolve;
    });
    let doc = docWithImage();
    const announcements: string[] = [];
    const uploads = createImageUploads({
      addImageBlocks: () => [],
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      email: () => doc,
      select: () => {},
      setImage: (_id, url) => {
        doc = docWithImage(url);
        return { ok: true, operations: [] } as never;
      },
      text: (id) => id,
      uploadImage: () => () => promise,
    });

    const pending = uploads.upload(
      "img1",
      new File(["png"], "pic.png", { type: "image/png" })
    );
    expect(uploads.isUploading("img1")).toBe(true);

    // Dropping/picking an unsupported file during the active upload announces
    // the refusal, without sticking an error on the running upload.
    await uploads.upload(
      "img1",
      new File(["pdf"], "doc.pdf", { type: "application/pdf" })
    );
    expect(uploads.errorOf("img1")).toBeUndefined();
    expect(announcements).toContain("upload.wrongType");

    resolveUpload({ url: "https://cdn.example/pic.png" });
    await pending;

    expect(uploads.isUploading("img1")).toBe(false);
    expect(doc.rows[0]?.columns[0]?.blocks[0]?.props).toStrictEqual({
      src: "https://cdn.example/pic.png",
    });
  });

  it("reports invalid.imageUrl when the Host app returns a URL refused by setImage", async () => {
    const doc = docWithImage("https://cdn.example/old.png");
    const announcements: string[] = [];
    const uploads = createImageUploads({
      addImageBlocks: () => [],
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      email: () => doc,
      select: () => {},
      setImage: () => ({
        code: "invalidProps",
        ok: false,
        reason: "bad image URL",
      }),
      text: (id) => id,
      uploadImage: () => () => Promise.resolve({ url: "/uploads/local.png" }),
    });

    await uploads.upload(
      "img1",
      new File(["png"], "pic.png", { type: "image/png" })
    );

    expect(uploads.errorOf("img1")).toBe("invalid.imageUrl");
    expect(announcements.at(-1)).toBe("invalid.imageUrl");
  });

  it("calls the latest uploadImage returned by the host getter", async () => {
    let doc = docWithImage();
    const first = vi.fn<() => Promise<{ url: string }>>(() =>
      Promise.resolve({ url: "https://cdn.example/old.png" })
    );
    const second = vi.fn<() => Promise<{ url: string }>>(() =>
      Promise.resolve({ url: "https://cdn.example/latest.png" })
    );
    let currentUpload: typeof first | typeof second = first;
    const uploads = createImageUploads({
      addImageBlocks: () => [],
      announcements: { say: () => {} },
      email: () => doc,
      select: () => {},
      setImage: (_id, url) => {
        doc = docWithImage(url);
        return { ok: true, operations: [] } as never;
      },
      text: (id) => id,
      uploadImage: () => currentUpload,
    });

    currentUpload = second;
    await uploads.upload(
      "img1",
      new File(["png"], "photo.png", { type: "image/png" })
    );

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    expect(doc.rows[0]?.columns[0]?.blocks[0]?.props).toStrictEqual({
      src: "https://cdn.example/latest.png",
    });
  });

  it("uses the host error message or default fallback on rejection, clearing when the image URL changes", async () => {
    let doc = docWithImage("https://cdn.example/initial.png");
    const announcements: string[] = [];
    const text = createText(() => ({}));
    let mode: "empty-reject" | "message" | "no-url" = "message";
    const uploads = createImageUploads({
      addImageBlocks: () => [],
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      email: () => doc,
      select: () => {},
      setImage: () => ({ ok: true, operations: [] }) as never,
      text,
      uploadImage: () => () => {
        if (mode === "message") {
          return Promise.reject(new Error("Images can be up to 5 MB."));
        }
        if (mode === "empty-reject") {
          // oxlint-disable-next-line prefer-promise-reject-errors -- Testing a non-Error rejection from a JS host.
          return Promise.reject();
        }
        return Promise.resolve({} as { url: string });
      },
    });

    const file = new File(["png"], "photo.png", { type: "image/png" });
    await uploads.upload("img1", file);
    expect({
      announced: announcements.at(-1),
      error: uploads.errorOf("img1"),
    }).toStrictEqual({
      announced: "Images can be up to 5 MB.",
      error: "Images can be up to 5 MB.",
    });

    // Changing the block's URL clears the stored failure.
    doc = docWithImage("https://cdn.example/other.png");
    expect(uploads.errorOf("img1")).toBeUndefined();

    mode = "empty-reject";
    await uploads.upload("img1", file);
    expect({
      announced: announcements.at(-1),
      error: uploads.errorOf("img1"),
    }).toStrictEqual({
      announced: "The image couldn't be uploaded.",
      error: "The image couldn't be uploaded.",
    });

    mode = "no-url";
    const noUrl = await uploadWithHost(
      () => Promise.resolve({} as { url: string }),
      file,
      new AbortController().signal
    );
    expect(noUrl).toStrictEqual({ ok: false });
  });

  it("aborts an in-flight upload when its Block is deleted or cleared, and drops late results", async () => {
    let doc = docWithImage();
    let capturedSignal: AbortSignal | undefined;
    let resolveUpload!: (value: { url: string }) => void;
    const setImage = vi.fn<() => { ok: true; operations: never[] }>(() => ({
      ok: true,
      operations: [],
    }));
    const announcements: string[] = [];
    const uploads = createImageUploads({
      addImageBlocks: () => [],
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      email: () => doc,
      select: () => {},
      setImage: setImage as never,
      text: (id) => id,
      uploadImage:
        () =>
        (_file, { signal }) => {
          capturedSignal = signal;
          // oxlint-disable-next-line promise/avoid-new -- Deferred upload settled after abort.
          return new Promise<{ url: string }>((resolve) => {
            resolveUpload = resolve;
          });
        },
    });

    const pending = uploads.upload(
      "img1",
      new File(["png"], "photo.png", { type: "image/png" })
    );
    expect({
      aborted: capturedSignal?.aborted,
      uploading: uploads.isUploading("img1"),
    }).toStrictEqual({ aborted: false, uploading: true });

    // Deleting the Block aborts the upload.
    doc = { ...createEmail(), rows: [] };
    uploads.onChange();
    expect({
      aborted: capturedSignal?.aborted,
      uploading: uploads.isUploading("img1"),
    }).toStrictEqual({ aborted: true, uploading: false });

    resolveUpload({ url: "https://cdn.example/late.png" });
    await pending;
    expect(setImage).not.toHaveBeenCalled();
    expect(announcements).not.toContain("upload.done");
  });

  it("formats multi-file drop refusals and uploads valid files in order", () => {
    const doc = docWithImage();
    const announcements: string[] = [];
    const refusedCalls: (readonly string[])[] = [];
    const selected: string[] = [];
    const uploadedNames: string[] = [];
    const text = createText(() => ({}));
    const uploads = createImageUploads({
      addImageBlocks: (count) =>
        Array.from({ length: count }, (_unused, index) => `added-${index + 1}`),
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      email: () => doc,
      onRefusedFiles: (files) => {
        refusedCalls.push(files);
      },
      select: (blockId) => {
        selected.push(blockId);
      },
      setImage: () => ({ ok: true, operations: [] }) as never,
      text,
      uploadImage: () => (file) => {
        uploadedNames.push(file.name);
        // oxlint-disable-next-line promise/avoid-new -- Intentionally pending upload.
        return new Promise(() => {});
      },
    });

    const dropped = uploads.drop(
      [
        new File(["png"], "first.png", { type: "image/png" }),
        new File(["svg"], "logo.svg", { type: "image/svg+xml" }),
        new File(["pdf"], "notes.pdf", { type: "application/pdf" }),
        new File(["gif"], "second.gif", { type: "image/gif" }),
      ],
      { columnId: "c1", index: 1 }
    );

    expect(dropped).toStrictEqual({ blockId: "added-2", refusedFiles: true });
    expect(selected).toStrictEqual(["added-2"]);
    expect(uploadedNames).toStrictEqual(["first.png", "second.gif"]);
    expect(refusedCalls).toStrictEqual([["logo.svg", "notes.pdf"]]);
    expect(announcements).toContain(
      "logo.svg and notes.pdf: Use a PNG, JPEG or GIF image."
    );
    uploads.clear();
  });
});
