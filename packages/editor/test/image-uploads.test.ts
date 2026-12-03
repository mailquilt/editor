import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { createImageUploads } from "../src/image-uploads.js";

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
    expect(uploads.isUploading("img1")).toBeTruthy();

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

    expect(uploads.isUploading("img1")).toBeFalsy();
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
});
