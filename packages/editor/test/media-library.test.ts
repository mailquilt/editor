import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import {
  createMediaLibrary,
  formatDimensions,
  formatMediaSummary,
  mergeMediaItems,
  SEARCH_DEBOUNCE_MS,
} from "../src/media-library.js";
import type {
  ImagePickerContext,
  ImagePickerResult,
  MediaItem,
  MediaLibraryProvider,
  MediaListQuery,
} from "../src/media-library.js";
import { createText } from "../src/text.js";

const emptyGetter = (): undefined => {
  // Intentionally returns undefined.
};

const defaultText = () => createText(emptyGetter);

const docWithBlocks = (
  blocks: BlocksDocument["rows"][number]["columns"][number]["blocks"]
): BlocksDocument => ({
  ...createEmail(),
  rows: [
    {
      columns: [
        {
          blocks,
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

type HostOptions = Parameters<typeof createMediaLibrary>[0];

const makeController = (overrides: Partial<HostOptions> = {}) =>
  createMediaLibrary({
    announcements: { say: vi.fn<(words: string) => void>() },
    email: () => docWithBlocks([]),
    focus: { focusWhenRendered: vi.fn<() => void>() },
    media: emptyGetter,
    phone: () => false,
    pickImage: emptyGetter,
    requestUpdate: vi.fn<() => void>(),
    selectBlock: vi.fn<(blockId: string) => void>(),
    setImage: vi.fn<HostOptions["setImage"]>(),
    text: defaultText(),
    uploadImage: emptyGetter,
    ...overrides,
  });

describe("media-library helpers", () => {
  const text = defaultText();

  it("formats positive finite dimensions and omits invalid values", () => {
    expect(formatDimensions({ height: 640, width: 1200 }, text)).toBe(
      "1200×640"
    );
    expect(formatDimensions({ height: 0, width: 1200 }, text)).toBeUndefined();
    expect(
      formatDimensions({ height: Number.NaN, width: 1200 }, text)
    ).toBeUndefined();
    expect(formatDimensions({}, text)).toBeUndefined();
  });

  it("builds footer summary with name, optional dimensions, and alt-text note", () => {
    expect(
      formatMediaSummary(
        {
          alt: "Hero banner",
          height: 640,
          id: "1",
          name: "hero.png",
          url: "https://cdn.example/hero.png",
          width: 1200,
        },
        text
      )
    ).toBe("hero.png · 1200×640 · Alt text included");

    expect(
      formatMediaSummary(
        {
          alt: "   ",
          id: "2",
          name: "logo.png",
          url: "https://cdn.example/logo.png",
        },
        text
      )
    ).toBe("logo.png");
  });

  it("merges paginated media items without duplicating IDs", () => {
    const a: MediaItem = {
      id: "a",
      name: "a.png",
      url: "https://cdn.example/a.png",
    };
    const b: MediaItem = {
      id: "b",
      name: "b.png",
      url: "https://cdn.example/b.png",
    };
    const c: MediaItem = {
      id: "c",
      name: "c.png",
      url: "https://cdn.example/c.png",
    };
    expect(mergeMediaItems([a, b], [b, c])).toStrictEqual([a, b, c]);
  });
});

describe(createMediaLibrary, () => {
  it("gives pickImage precedence over media and passes context with AbortSignal", async () => {
    let doc = docWithBlocks([
      {
        id: "img1",
        props: { src: "https://cdn.example/old.png" },
        type: "image",
      },
    ]);
    const list = vi.fn<MediaLibraryProvider["list"]>();
    const contexts: ImagePickerContext[] = [];
    const applied: { alt?: string; blockId: string; url: string }[] = [];
    const announcements: string[] = [];

    const controller = makeController({
      announcements: { say: (words) => announcements.push(words) },
      email: () => doc,
      media: () => ({ list }),
      pickImage: () => (ctx) => {
        contexts.push(ctx);
        return Promise.resolve({
          alt: "Fresh hero",
          url: "https://cdn.example/new.png",
        });
      },
      setImage: (blockId, url, options) => {
        applied.push({ alt: options?.alt, blockId, url });
        doc = docWithBlocks([
          { id: blockId, props: { src: url }, type: "image" },
        ]);
        return { ok: true, operations: [] } as never;
      },
    });

    controller.open("img1", "image");
    expect(controller.isOpen).toBe(false);
    expect(list).not.toHaveBeenCalled();

    await vi.waitFor(
      () => {
        expect(applied).toHaveLength(1);
      },
      { interval: 1 }
    );

    expect(contexts[0]).toMatchObject({
      blockId: "img1",
      currentSrc: "https://cdn.example/old.png",
      kind: "image",
      signal: { aborted: false },
    });
    expect(applied[0]).toStrictEqual({
      alt: "Fresh hero",
      blockId: "img1",
      url: "https://cdn.example/new.png",
    });
    expect(announcements).toContain("Image selected.");
  });

  it("aborts a prior pending pickImage call when replaced or when the block is deleted", async () => {
    let doc = docWithBlocks([{ id: "img1", props: {}, type: "image" }]);
    const resolvers: ((value: ImagePickerResult | null) => void)[] = [];
    const signals: AbortSignal[] = [];
    const setImage = vi.fn<HostOptions["setImage"]>(
      () => ({ ok: true, operations: [] }) as never
    );

    const controller = makeController({
      email: () => doc,
      pickImage: () => (ctx) => {
        signals.push(ctx.signal);
        // oxlint-disable-next-line promise/avoid-new -- Controlled by test.
        return new Promise((resolve) => {
          resolvers.push(resolve);
        });
      },
      setImage,
    });

    controller.open("img1", "image");
    controller.open("img1", "image");
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    // Late resolution from the aborted first pick is ignored.
    resolvers[0]?.({ url: "https://cdn.example/stale.png" });
    await Promise.resolve();
    expect(setImage).not.toHaveBeenCalled();

    // Deleting the block aborts the active second pick.
    doc = docWithBlocks([]);
    controller.onChange();
    expect(signals[1]?.aborted).toBe(true);
  });

  it("records incrementing refusal counts when pickImage returns a refused URL or rejects", async () => {
    const doc = docWithBlocks([
      { id: "v1", props: { url: "https://example.com/v" }, type: "video" },
    ]);
    let mode: "refuse" | "reject" = "refuse";

    const controller = makeController({
      email: () => doc,
      pickImage: () => () =>
        mode === "refuse"
          ? Promise.resolve({ url: "ftp://bad.example/a.png" })
          : Promise.reject(new Error("Picker offline")),
      setImage: () => ({
        code: "invalidProps",
        ok: false,
        reason: "bad url",
      }),
    });

    controller.open("v1", "video-thumbnail");
    await vi.waitFor(
      () => {
        expect(controller.errorOf("v1")).toBeDefined();
      },
      { interval: 1 }
    );
    expect(controller.errorOf("v1")?.count).toBe(1);
    expect(controller.errorOf("v1")?.message).toContain("https:");

    mode = "reject";
    controller.open("v1", "video-thumbnail");
    await vi.waitFor(
      () => {
        expect(controller.errorOf("v1")?.message).toBe("Picker offline");
      },
      { interval: 1 }
    );
    expect(controller.errorOf("v1")?.count).toBe(1);
  });

  it("aborts in-flight list() when closing modal or switching providers", () => {
    const doc = docWithBlocks([{ id: "img1", props: {}, type: "image" }]);
    const queries: MediaListQuery[] = [];
    let hasMedia = true;

    const controller = makeController({
      email: () => doc,
      media: () =>
        hasMedia
          ? {
              list: (query) => {
                queries.push(query);
                // oxlint-disable-next-line promise/avoid-new -- Pending list request.
                return new Promise(() => {});
              },
            }
          : undefined,
    });

    controller.open("img1", "image");
    expect(controller.isOpen).toBe(true);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.signal.aborted).toBe(false);

    hasMedia = false;
    controller.onProvidersChanged();
    expect(controller.isOpen).toBe(false);
    expect(queries[0]?.signal.aborted).toBe(true);
  });

  it("aborts an in-flight search request when typing again and ignores stale responses", async () => {
    vi.useFakeTimers();
    try {
      const doc = docWithBlocks([{ id: "img1", props: {}, type: "image" }]);
      const queries: MediaListQuery[] = [];
      const resolvers: ((result: { items: readonly MediaItem[] }) => void)[] =
        [];
      const announcements: string[] = [];

      const controller = makeController({
        announcements: {
          say: (words) => {
            announcements.push(words);
          },
        },
        email: () => doc,
        media: () => ({
          list: (query) => {
            queries.push(query);
            // oxlint-disable-next-line promise/avoid-new -- Deferred list request controlled by test.
            return new Promise((resolve) => {
              resolvers.push(resolve);
            });
          },
        }),
      });

      const findSearchInputHandler = (
        template: unknown
      ):
        | ((event: { currentTarget: { value: string } }) => void)
        | undefined => {
        if (typeof template !== "object" || template === null) {
          return undefined;
        }
        const { strings, values } = template as {
          strings?: readonly string[];
          values?: readonly unknown[];
        };
        if (!(strings && values)) {
          return undefined;
        }
        const isSearchTemplate = strings.some((part) =>
          part.includes('data-action="media-search"')
        );
        if (isSearchTemplate) {
          const inputIndex = strings.findIndex((part) =>
            part.includes("@input=")
          );
          if (inputIndex !== -1 && typeof values[inputIndex] === "function") {
            return values[inputIndex] as (event: {
              currentTarget: { value: string };
            }) => void;
          }
        }
        for (const value of values) {
          const found = findSearchInputHandler(value);
          if (found) {
            return found;
          }
        }
        return undefined;
      };

      controller.open("img1", "image");
      expect({
        aborted: queries[0]?.signal.aborted,
        count: queries.length,
      }).toStrictEqual({ aborted: false, count: 1 });

      const onInput = findSearchInputHandler(controller.render());
      if (!onInput) {
        throw new Error("Expected media-search @input handler in render()");
      }

      // Typing immediately aborts the initial pending list() call and schedules a debounced search.
      onInput({ currentTarget: { value: "logo" } });
      expect({
        aborted: queries[0]?.signal.aborted,
        count: queries.length,
      }).toStrictEqual({ aborted: true, count: 1 });

      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
      expect({
        aborted: queries[1]?.signal.aborted,
        count: queries.length,
        query: queries[1]?.query,
      }).toStrictEqual({ aborted: false, count: 2, query: "logo" });

      // Typing again before the second request resolves aborts it too.
      onInput({ currentTarget: { value: "hero" } });
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
      expect({
        count: queries.length,
        query: queries[2]?.query,
        secondAborted: queries[1]?.signal.aborted,
      }).toStrictEqual({ count: 3, query: "hero", secondAborted: true });

      // Stale responses from aborted requests are ignored; the active search succeeds.
      resolvers[0]?.({
        items: [
          { id: "stale", name: "stale.png", url: "https://cdn.example/s.png" },
        ],
      });
      resolvers[1]?.({
        items: [
          { id: "logo", name: "logo.png", url: "https://cdn.example/l.png" },
        ],
      });
      await Promise.resolve();
      resolvers[2]?.({
        items: [
          { id: "hero", name: "hero.png", url: "https://cdn.example/h.png" },
        ],
      });
      await Promise.resolve();
      expect(announcements).toStrictEqual(["1 image found."]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports pickImage errors in openForCallback and keeps modal open when onPicked returns false", async () => {
    const announcements: string[] = [];
    const pickRejected = createMediaLibrary({
      announcements: {
        say: (words) => {
          announcements.push(words);
        },
      },
      email: () => docWithBlocks([]),
      focus: { focusWhenRendered: () => {} },
      media: () => {},
      phone: () => false,
      pickImage: () => () => Promise.reject(new Error("Picker crashed")),
      requestUpdate: () => {},
      selectBlock: () => {},
      setImage: () => ({ ok: true }),
      text: defaultText(),
      uploadImage: () => {},
    });

    pickRejected.openForCallback({
      onPicked: () => true,
      targetId: "r1",
    });
    await vi.waitFor(() => {
      expect(announcements).toContain("Picker crashed");
    });

    const modalAnnouncements: string[] = [];
    const modal = createMediaLibrary({
      announcements: {
        say: (words) => {
          modalAnnouncements.push(words);
        },
      },
      email: () => docWithBlocks([]),
      focus: { focusWhenRendered: () => {} },
      media: () => ({
        list: () =>
          Promise.resolve({
            items: [
              // oxlint-disable-next-line no-script-url -- Adversarial URL refusal test.
              { id: "bad", name: "bad.png", url: "javascript:alert(1)" },
            ],
          }),
      }),
      phone: () => false,
      pickImage: () => {},
      requestUpdate: () => {},
      selectBlock: () => {},
      setImage: () => ({ ok: true }),
      text: defaultText(),
      uploadImage: () => {},
    });

    modal.openForCallback({
      onPicked: () => false,
      targetId: "r1",
    });
    const findSelectHandler = (template: unknown): (() => void) | undefined => {
      if (typeof template !== "object" || template === null) {
        return undefined;
      }
      if (Array.isArray(template)) {
        for (const item of template) {
          const found = findSelectHandler(item);
          if (found) {
            return found;
          }
        }
        return undefined;
      }
      const { strings, values } = template as {
        strings?: readonly string[];
        values?: readonly unknown[];
      };
      if (!(strings && values)) {
        return undefined;
      }
      const dblIdx = strings.findIndex((s) => s.includes("@dblclick="));
      if (dblIdx !== -1 && typeof values[dblIdx] === "function") {
        return values[dblIdx] as () => void;
      }
      for (const value of values) {
        const found = findSelectHandler(value);
        if (found) {
          return found;
        }
      }
      return undefined;
    };

    let dblclick: (() => void) | undefined;
    await vi.waitFor(() => {
      dblclick = findSelectHandler(modal.render());
      expect(dblclick).toBeDefined();
    });
    dblclick?.();
    expect({
      isOpen: modal.isOpen,
      refusalCount: modalAnnouncements.length,
    }).toStrictEqual({
      isOpen: true,
      refusalCount: 1,
    });
  });
});
