import { afterEach, describe, expect, it, vi } from "vitest";

import { createWebFonts, usableFonts } from "../src/web-fonts.js";

const INTER = {
  fallback: "Arial, Helvetica, sans-serif",
  name: "Inter",
  url: "https://fonts.googleapis.com/css2?family=Inter&display=swap",
};

describe(usableFonts, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps each font the email can store, in the Host app's order", () => {
    const fraunces = {
      fallback: "Georgia, serif",
      name: "Fraunces",
      url: "https://fonts.googleapis.com/css2?family=Fraunces",
    };

    expect(usableFonts([fraunces, INTER])).toStrictEqual([fraunces, INTER]);
  });

  // Core's checks of a name and a URL have their own table; one case of each
  // shows they're used here.
  it.each([
    ["a URL core refuses", { ...INTER, url: "http://example.com/inter.css" }],
    ["a name core refuses", { ...INTER, name: "Inter, Arial" }],
    ["a fallback that isn't a font family", { ...INTER, fallback: "a;b" }],
    ["a name an earlier font has", { ...INTER, name: "inter" }],
    // From plain JavaScript, such as a lookup that found nothing.
    ["nothing at all", null],
  ])("leaves out a font with %s, and says so on the console", (_name, font) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(usableFonts([INTER, font as never])).toStrictEqual([INTER]);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("left out a font in fonts")
    );
  });

  it.each([INTER, "Inter", 42])(
    "leaves out a non-list fonts property without crashing (%o)",
    (given) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(usableFonts(given as never)).toStrictEqual([]);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("left out fonts: expected a list")
      );
    }
  );
});

describe(createWebFonts, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("normalizes font name case in its load cache so different casings share state and retry", async () => {
    const url = "https://fonts.example/case-test.css";
    const hostFont = { ...INTER, name: "CaseFont", url };
    let shouldFail = true;
    const loadCalls: string[] = [];

    const stubDocument = {
      createElement: () => {
        const listeners = new Map<string, () => void>();
        return {
          addEventListener: (event: string, fn: () => void) => {
            listeners.set(event, fn);
          },
          href: "",
          rel: "",
          remove: () => {},
          trigger: () => {
            listeners.get(shouldFail ? "error" : "load")?.();
          },
        };
      },
      fonts: {
        load: (spec: string) => {
          loadCalls.push(spec);
          return Promise.resolve([]);
        },
      },
      head: {
        append: (link: { trigger: () => void }) => {
          queueMicrotask(() => link.trigger());
        },
      },
    };
    vi.stubGlobal("document", stubDocument);

    const requestUpdate = vi.fn<() => void>();
    const webFonts = createWebFonts({
      offered: () => [hostFont],
      requestUpdate,
    });

    // Load with lowercase name (as from a saved email) and let it fail.
    expect(webFonts.load({ name: "casefont", url })).toBe("loading");
    await vi.waitFor(() => {
      expect(webFonts.load({ name: "casefont", url })).toBe("failed");
    });

    // Different casing must see the same cached "failed" state without starting a duplicate load.
    expect(webFonts.load({ name: "CaseFont", url })).toBe("failed");

    // Retrying with the host casing must update the shared cache entry for both casings.
    shouldFail = false;
    expect(webFonts.retry({ name: "CaseFont", url })).toBe("loading");
    await vi.waitFor(() => {
      expect(webFonts.load({ name: "CaseFont", url })).toBe("loaded");
    });
    expect(webFonts.load({ name: "casefont", url })).toBe("loaded");
    expect(loadCalls).toHaveLength(1);
  });
});
