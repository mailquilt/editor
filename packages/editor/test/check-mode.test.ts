import { createEmail } from "@mailquilt/core";
import { GMAIL_CLIP_BYTES } from "@mailquilt/renderer/internal";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkFitsSideBySide,
  checkPhoneZoom,
  checkZoom,
  createCheck,
  firstWords,
  isHiddenEmailFieldProblem,
  kilobytes,
  problemWords,
  resolveProblemWordIds,
  withSamples,
} from "../src/check-mode.js";

const WIDTH = 600;

describe(checkZoom, () => {
  it("draws nothing smaller where there's no room to measure or room to spare", () => {
    expect(checkZoom(0, WIDTH)).toBe(1);
    expect(checkZoom(2000, WIDTH)).toBe(1);
  });

  it("scales both side by side, down to 80% of their size", () => {
    expect(checkZoom(788, WIDTH)).toBeCloseTo(0.8, 5);
  });

  it("switches to single preview under 80%, and scales the inbox to the room", () => {
    expect(checkFitsSideBySide(788, WIDTH)).toBe(true);
    expect(checkFitsSideBySide(787, WIDTH)).toBe(false);
    expect(checkZoom(787, WIDTH)).toBe(1);
    expect(checkZoom(500, WIDTH)).toBeCloseTo(500 / 640, 5);
  });

  it("scales single-Phone mode down when room is narrower than the phone frame", () => {
    expect(checkPhoneZoom(300)).toBe(1);
    expect(checkPhoneZoom(280)).toBeCloseTo(280 / 300, 5);
  });
});

describe(kilobytes, () => {
  it("shows an email over Gmail's cut-off as more than 102 KB, and one under as less", () => {
    expect(kilobytes(GMAIL_CLIP_BYTES + 1)).toBe(102.1);
    expect(kilobytes(GMAIL_CLIP_BYTES)).toBe(102);
    expect(kilobytes(GMAIL_CLIP_BYTES - 1)).toBe(101.9);
  });
});

class MockDOMParser {
  readonly #gap: string;
  readonly #body: unknown;
  readonly #tag = /<[^>]+>/gu;

  constructor(gap = " ", body?: unknown) {
    this.#gap = gap;
    this.#body = body;
  }

  parseFromString(html: string) {
    if (this.#body) {
      return { body: this.#body };
    }
    return {
      body: {
        querySelectorAll: () => [],
        textContent: html
          .replaceAll(this.#tag, this.#gap)
          .replaceAll("&amp;", "&"),
      },
    };
  }
}

const textNode = (nodeValue: string) => ({ nodeType: 3, nodeValue });
const elementNode = (tagName: string, childNodes: unknown[]) => ({
  childNodes,
  nodeType: 1,
  tagName,
});

describe(firstWords, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("separates adjacent block elements with a space while keeping inline elements joined", () => {
    const body = elementNode("BODY", [
      elementNode("H1", [textNode("Welcome")]),
      elementNode("P", [
        textNode("Hi "),
        elementNode("STRONG", [textNode("Ana")]),
        textNode("!"),
      ]),
      elementNode("DIV", [
        textNode("Line one"),
        elementNode("BR", []),
        textNode("Line two"),
      ]),
    ]);
    vi.stubGlobal(
      "DOMParser",
      MockDOMParser.bind(null, " ", {
        ...body,
        querySelectorAll: () => [],
        textContent: "WelcomeHi Ana!Line oneLine two",
      })
    );

    expect(firstWords("<ignored/>", 10)).toBe(
      "Welcome Hi Ana! Line one Line two"
    );
  });

  it("returns an empty string when the email has no visible words", () => {
    vi.stubGlobal("DOMParser", MockDOMParser.bind(null, " "));

    expect(firstWords("<div></div>", 16)).toBe("");
    expect(firstWords("<div>\u200B\u034F\uFEFF \u00A0</div>", 16)).toBe("");
  });
});

describe(withSamples, () => {
  const tags = [
    { name: "first_name", sample: "Ana" },
    { name: "first&_name", sample: "Ana" },
    { name: "a&b", sample: "Ana" },
    { name: "special", sample: `A "quote" & 'single' <tag>` },
  ];

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("fills a tag in the export, including names with &, and leaves one its markup cuts in two as written", () => {
    vi.stubGlobal("DOMParser", MockDOMParser.bind(null, ""));

    expect(withSamples("Hi {{first_name}}", tags, true)).toBe("Hi Ana");
    expect(withSamples("Hi {{first&amp;_name}}", tags, true)).toBe("Hi Ana");
    expect(withSamples("Hi {{a&amp;b}}", tags, true)).toBe("Hi Ana");
    expect(withSamples("Hi {{a&b}}", tags, false)).toBe("Hi Ana");
    expect(withSamples("<strong>Hi {{first</strong>&_name}}", tags, true)).toBe(
      "<strong>Hi {{first</strong>&_name}}"
    );
  });

  it("HTML-escapes attribute samples while leaving plain text samples raw", () => {
    expect(
      withSamples(
        '<a href="https://example.com/{{special}}" title="{{special}}">x</a>',
        tags,
        true
      )
    ).toBe(
      '<a href="https://example.com/A &quot;quote&quot; &amp; &#39;single&#39; &lt;tag&gt;" title="A &quot;quote&quot; &amp; &#39;single&#39; &lt;tag&gt;">x</a>'
    );
    expect(withSamples("Hello {{special}}", tags, false)).toBe(
      `Hello A "quote" & 'single' <tag>`
    );
  });
});

describe(createCheck, () => {
  beforeEach(() => {
    vi.stubGlobal("DOMParser", MockDOMParser);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("announces a cached success when returning to Check after leaving mid-run", async () => {
    let resolveExport!: (value: string) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred export resolved by the test.
    const promise = new Promise<string>((resolve) => {
      resolveExport = resolve;
    });
    let shown = true;
    const said: string[] = [];
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => promise,
      exportText: () => "Hi",
      isShown: () => shown,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    shown = false;
    check.leave();
    resolveExport("<html><body><p>Hello</p></body></html>");
    await vi.waitFor(
      () => {
        expect(check.run?.result).toBeDefined();
      },
      { interval: 1 }
    );
    expect(said).toStrictEqual([]);

    // Re-entering Check announces once for that visit, not on repeat renders.
    shown = true;
    check.ensure();
    check.ensure();
    expect(said).toHaveLength(1);

    // Leaving and re-entering again announces once per visit.
    shown = false;
    check.leave();
    shown = true;
    check.ensure();
    expect(said).toHaveLength(2);
  });

  it("retries after an unheard late failure and announces the retry outcome once", async () => {
    let attempt = 0;
    let rejectFirstExport!: (reason?: unknown) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred export rejected by the test.
    const firstPromise = new Promise<string>((_resolve, reject) => {
      rejectFirstExport = reject;
    });
    let shown = true;
    const said: string[] = [];
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => {
        attempt += 1;
        return attempt === 1
          ? firstPromise
          : Promise.resolve("<html><body><p>Recovered</p></body></html>");
      },
      exportText: () => "Hi",
      isShown: () => shown,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    shown = false;
    check.leave();
    rejectFirstExport(new Error("boom"));
    await vi.waitFor(
      () => {
        expect(check.run?.result).toStrictEqual({ failure: "boom" });
      },
      { interval: 1 }
    );
    expect(said).toStrictEqual([]);

    shown = true;
    check.ensure();
    await vi.waitFor(
      () => {
        expect(attempt).toBe(2);
        expect(
          check.run?.result !== undefined && "html" in check.run.result
        ).toBe(true);
      },
      { interval: 1 }
    );
    expect(said).toStrictEqual(["check.toFixMany"]);
  });

  it("retries without repeating check.cantCheck when a failed check retry also fails", async () => {
    let attempt = 0;
    let shown = true;
    const said: string[] = [];
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => {
        attempt += 1;
        return Promise.reject(new Error(`boom-${attempt}`));
      },
      exportText: () => "Hi",
      isShown: () => shown,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    shown = false;
    check.leave();
    await vi.waitFor(
      () => {
        expect(check.run?.result).toStrictEqual({ failure: "boom-1" });
      },
      { interval: 1 }
    );
    expect(said).toStrictEqual([]);

    shown = true;
    check.ensure();
    await vi.waitFor(
      () => {
        expect(attempt).toBe(2);
        expect(check.run?.result).toStrictEqual({ failure: "boom-2" });
      },
      { interval: 1 }
    );
    expect(said).toStrictEqual(["check.cantCheck"]);

    // Subsequent re-renders while Check stays open must not retry or repeat the announcement.
    check.ensure();
    await Promise.resolve();
    expect(attempt).toBe(2);
    expect(said).toStrictEqual(["check.cantCheck"]);
  });

  it("treats null mergeTags from a JS host as no merge tags", async () => {
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () =>
        Promise.resolve("<html><body><p>Hello</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => null as unknown as undefined,
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result).toBeDefined();
      },
      { interval: 1 }
    );
    const { result } = check.run ?? {};
    expect(result).toHaveProperty("ran");
    if (!result || !("ran" in result)) {
      throw new Error("Expected check result to include ran summary");
    }
    expect(result.ran).toMatchObject({ mergeTags: false });
  });

  it("cancels pending loading timer when leaving Check", async () => {
    vi.useFakeTimers();
    try {
      const requestUpdate = vi.fn<() => void>();
      const check = createCheck({
        email: () => createEmail(),
        // oxlint-disable-next-line promise/avoid-new -- Intentionally pending render.
        exportHtml: () => new Promise(() => {}),
        exportText: () => "Hi",
        isShown: () => true,
        mergeTags: () => {},
        requestUpdate,
        say: () => {},
        sendTest: () => {},
        subject: () => {},
        text: (id) => id,
      });

      check.ensure();
      check.leave();
      await vi.advanceTimersByTimeAsync(200);

      expect(requestUpdate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("restarts the loading timer when re-entering Check during a pending run", async () => {
    vi.useFakeTimers();
    try {
      const requestUpdate = vi.fn<() => void>();
      const check = createCheck({
        email: () => createEmail(),
        // oxlint-disable-next-line promise/avoid-new -- Intentionally pending render.
        exportHtml: () => new Promise(() => {}),
        exportText: () => "Hi",
        isShown: () => true,
        mergeTags: () => {},
        requestUpdate,
        say: () => {},
        sendTest: () => {},
        subject: () => {},
        text: (id) => id,
      });

      check.ensure();
      await vi.advanceTimersByTimeAsync(100);
      check.leave();
      await vi.advanceTimersByTimeAsync(200);
      expect(requestUpdate).not.toHaveBeenCalled();
      expect(check.run?.saysLoading).toBeUndefined();

      check.ensure();
      await vi.advanceTimersByTimeAsync(150);
      expect(check.run?.saysLoading).toBe(true);
      expect(requestUpdate).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("records a failure instead of rejecting when exportText throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () =>
        Promise.resolve("<html><body><p>Hello</p></body></html>"),
      exportText: () => {
        throw new Error("text failed");
      },
      isShown: () => true,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result).toStrictEqual({ failure: "text failed" });
      },
      { interval: 1 }
    );
    errorSpy.mockRestore();
  });

  it("clears copied state and timers on forget(), selectView(), and destroy()", async () => {
    vi.useFakeTimers();
    let resolveExport!: (value: string) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred export resolved by the test.
    const exportPromise = new Promise<string>((resolve) => {
      resolveExport = resolve;
    });
    const requestUpdate = vi.fn<() => void>();
    const say = vi.fn<(words: string) => void>();
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => exportPromise,
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => {},
      requestUpdate,
      say,
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    // Stub window/document copy path for copy().
    let copyHandler:
      | ((e: {
          clipboardData: { setData: () => void };
          preventDefault: () => void;
        }) => void)
      | undefined;
    vi.stubGlobal("window", {
      addEventListener: (_event: string, handler: typeof copyHandler) => {
        copyHandler = handler;
      },
      removeEventListener: () => {
        copyHandler = undefined;
      },
    });
    vi.stubGlobal("document", {
      execCommand: () => {
        copyHandler?.({
          clipboardData: { setData: () => {} },
          preventDefault: () => {},
        });
        return true;
      },
    });

    check.copy("text", "Hi");
    expect(check.copied).toBe("text");
    check.forget();
    expect(check.copied).toBeUndefined();

    check.copy("text", "Hi");
    check.selectView("html");
    expect(check.copied).toBeUndefined();
    requestUpdate.mockClear();
    await vi.advanceTimersByTimeAsync(2500);
    expect(requestUpdate).not.toHaveBeenCalled();

    check.ensure();
    requestUpdate.mockClear();
    say.mockClear();
    check.destroy();
    await vi.advanceTimersByTimeAsync(2500);
    resolveExport("<html><body><p>Late</p></body></html>");
    await Promise.resolve();
    await Promise.resolve();
    expect([
      requestUpdate.mock.calls.length,
      say.mock.calls.length,
    ]).toStrictEqual([0, 0]);
    vi.useRealTimers();
  });

  it("skips parsing stale HTML when forget() runs while exportHtml is pending", async () => {
    const parseSpy = vi.spyOn(MockDOMParser.prototype, "parseFromString");
    let resolveExport!: (value: string) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred export resolved by the test.
    const exportPromise = new Promise<string>((resolve) => {
      resolveExport = resolve;
    });
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => exportPromise,
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    check.forget();
    resolveExport("<html><body><p>Stale</p></body></html>");
    await Promise.resolve();
    await Promise.resolve();
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it("checks localized links in runCheckLinks(), forwards requireMergeTagFallbacks, and aborts link checks on persona/syntax changes", async () => {
    const email = createEmail();
    email.settings.language = "en";
    email.settings.preheader = "Update";
    email.rows = [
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
                        content: [
                          { text: "Hi ", type: "text" },
                          { attrs: { name: "first_name" }, type: "mergeTag" },
                        ],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
              {
                id: "b1",
                props: { href: "https://acme.example/en", label: "Read" },
                type: "button",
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
    ];
    email.translations = {
      fr: {
        blocks: {
          b1: { href: "https://acme.example/fr", label: "Lire" },
        },
        preheader: "Mise à jour",
      },
    };

    const seenUrls: string[][] = [];
    let observedSignal: { readonly aborted: boolean } | undefined;
    const checkLinks = vi.fn<
      (
        urls: readonly string[],
        ctx: { readonly signal?: { readonly aborted: boolean } | undefined }
      ) => Promise<readonly { ok: boolean; url: string }[]>
    >((urls, ctx) => {
      seenUrls.push([...urls]);
      observedSignal = ctx.signal;
      if (seenUrls.length === 1) {
        return Promise.resolve(urls.map((url) => ({ ok: true, url })));
      }
      // oxlint-disable-next-line promise/avoid-new -- Intentionally pending link check to verify abort.
      return new Promise<readonly { ok: boolean; url: string }[]>(() => {});
    });

    const check = createCheck({
      activeLocale: () => "fr",
      checkLinks: () => checkLinks,
      email: () => email,
      exportHtml: () => Promise.resolve("<html><body><p>Hi</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => [{ name: "first_name" }],
      requestUpdate: () => {},
      requireMergeTagFallbacks: () => true,
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );
    const checked = check.run?.result;
    expect(
      checked &&
        "problems" in checked &&
        checked.problems.some((p) => p.code === "missing-merge-tag-fallback")
    ).toBe(true);

    await check.runCheckLinks();
    expect(seenUrls[0]).toStrictEqual(["https://acme.example/fr"]);

    void check.runCheckLinks();
    await vi.waitFor(
      () => {
        expect(seenUrls).toHaveLength(2);
      },
      { interval: 1 }
    );
    expect(observedSignal?.aborted).toBe(false);
    check.selectPersona("p1");
    expect(observedSignal?.aborted).toBe(true);
  });

  it("forwards subject to checkEmail() for Merge Tag and brand-word validation", async () => {
    const email = createEmail();
    email.settings.language = "en";
    email.settings.preheader = "Spring update";

    const check = createCheck({
      brand: () => ({ disallowedWords: ["free"] }),
      email: () => email,
      exportHtml: () => Promise.resolve("<html><body><p>Hi</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => [{ name: "first_name" }],
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => "Free gift for {{unknown_name}} and {{broken_tag}",
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );
    const checked = check.run?.result;
    if (!checked || !("problems" in checked)) {
      throw new Error("Expected check result with problems");
    }
    const subjectProblems = checked.problems.filter(
      (p) => p.field === "subject"
    );
    expect(subjectProblems.map((p) => p.code).toSorted()).toStrictEqual([
      "brand-word",
      "malformed-merge-tag",
      "unknown-merge-tag",
    ]);
  });

  it("keeps sending disabled across a mid-flight email change and announces the result without attaching it to the new run", async () => {
    let resolveSend!: () => void;
    const sent: unknown[] = [];
    let currentEmail = createEmail();
    let html = "<html><body><p>Initial</p></body></html>";
    const said: string[] = [];
    const check = createCheck({
      email: () => currentEmail,
      exportHtml: () => Promise.resolve(html),
      exportText: () => "Initial",
      isShown: () => true,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => (payload) => {
        sent.push(payload);
        // oxlint-disable-next-line promise/avoid-new -- Deferred send settled by the test.
        return new Promise<void>((resolve) => {
          resolveSend = resolve;
        });
      },
      subject: () => "Update",
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );

    const sendingPromise = check.sendTest();
    expect({ sending: check.sending, sent: sent.length }).toStrictEqual({
      sending: true,
      sent: 1,
    });

    // Email changes mid-flight: a new run completes, but sending stays true and ignores re-clicks.
    currentEmail = createEmail();
    html = "<html><body><p>Changed</p></body></html>";
    check.forget();
    check.ensure();
    await vi.waitFor(
      () => {
        const { result } = check.run ?? {};
        expect(result && "html" in result && result.html).toBe(html);
      },
      { interval: 1 }
    );
    await check.sendTest();
    expect({ sending: check.sending, sent: sent.length }).toStrictEqual({
      sending: true,
      sent: 1,
    });

    resolveSend();
    await sendingPromise;

    expect({
      runTest: check.run?.test,
      saidTestSent: said.includes("check.testSent"),
      sending: check.sending,
    }).toStrictEqual({
      runTest: undefined,
      saidTestSent: true,
      sending: false,
    });
  });

  it("records the host rejection message or default failure on sendTest rejection, clearing prior status on retry", async () => {
    let settleSend!: (reason: unknown) => void;
    const said: string[] = [];
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => Promise.resolve("<html><body><p>Hi</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => () =>
        // oxlint-disable-next-line promise/avoid-new -- Deferred rejection settled by the test.
        new Promise<void>((_resolve, reject) => {
          settleSend = reject;
        }),
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );

    const first = check.sendTest();
    settleSend(new Error("Your plan sends 10 tests a day."));
    await first;
    expect(check.run?.test).toStrictEqual({
      message: "Your plan sends 10 tests a day.",
      state: "failed",
    });
    expect(said.at(-1)).toBe("Your plan sends 10 tests a day.");

    const second = check.sendTest();
    expect(check.run?.test).toBeUndefined();
    settleSend({ reason: "not an Error" });
    await second;
    expect(check.run?.test).toStrictEqual({ state: "failed" });
    expect(said.at(-1)).toBe("check.testFailed");
  });

  it("records empty firstWords and empty-preheader when an email has no text blocks", async () => {
    const email = createEmail();
    email.rows = [
      {
        columns: [
          {
            blocks: [{ id: "spacer1", props: {}, type: "spacer" }],
            id: "c1",
            props: {},
            width: 100,
          },
        ],
        id: "r1",
        props: {},
      },
    ];
    const check = createCheck({
      email: () => email,
      exportHtml: () =>
        Promise.resolve(
          '<html><body><div style="height:24px;line-height:24px">\u200B</div></body></html>'
        ),
      exportText: () => "",
      isShown: () => true,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );
    const checked = check.run?.result;
    if (!checked || !("words" in checked)) {
      throw new Error("Expected checked result with words");
    }
    expect(checked.words).toBe("");
    expect(
      checked.problems.some((problem) => problem.code === "empty-preheader")
    ).toBe(true);
  });

  it("clears stale selectedPersonaId when the host removes that persona", async () => {
    const email = createEmail();
    let activePersonas: {
      id: string;
      name: string;
      values: Record<string, unknown>;
    }[] = [{ id: "p-vip", name: "VIP", values: { plan: "pro" } }];
    const check = createCheck({
      email: () => email,
      exportHtml: () => Promise.resolve("<html><body><p>Hi</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => [{ name: "first_name", sample: "Maya" }],
      personas: () => activePersonas,
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.selectPersona("p-vip");
    expect(check.personaId).toBe("p-vip");

    activePersonas = [];
    check.forget();
    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );
    expect(check.personaId).toBeUndefined();
  });

  it("uses host preheader as fallback to suppress empty-preheader and check brand words", async () => {
    const email = createEmail();
    email.settings.language = "en";
    email.settings.preheader = "";

    const check = createCheck({
      brand: () => ({ disallowedWords: ["guaranteed"] }),
      email: () => email,
      exportHtml: () => Promise.resolve("<html><body><p>Hi</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => [],
      preheader: () => "Guaranteed savings inside",
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => "Spring update",
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );
    const checked = check.run?.result;
    if (!checked || !("problems" in checked)) {
      throw new Error("Expected checked result with problems");
    }
    expect(checked.usedHostPreheader).toBe(true);
    expect(
      checked.problems.some((problem) => problem.code === "empty-preheader")
    ).toBe(false);
    expect(
      checked.problems.some(
        (problem) =>
          problem.code === "brand-word" && problem.field === "preheader"
      )
    ).toBe(true);
  });

  it("lets document and active-locale preheader take precedence over host preheader", async () => {
    const email = createEmail();
    email.settings.language = "en";
    email.settings.preheader = "";
    email.translations = {
      fr: {
        preheader: "Aperçu localisé",
      },
    };

    const check = createCheck({
      activeLocale: () => "fr",
      brand: () => ({ disallowedWords: ["forbidden"] }),
      email: () => email,
      exportHtml: () => Promise.resolve("<html><body><p>Hi</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => [],
      preheader: () => "Forbidden host preheader",
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => "Bonjour",
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(
      () => {
        expect(check.run?.result && "html" in check.run.result).toBe(true);
      },
      { interval: 1 }
    );
    const checked = check.run?.result;
    if (!checked || !("problems" in checked)) {
      throw new Error("Expected checked result with problems");
    }
    expect(checked.usedHostPreheader).toBeUndefined();
    expect(
      checked.problems.some((problem) => problem.code === "brand-word")
    ).toBe(false);
    expect(
      checked.problems.some((problem) => problem.code === "empty-preheader")
    ).toBe(false);
  });

  it.each([undefined, "fr"] as const)(
    "does not emit false missing-translation when host preheader fills an empty base preheader on a complete translation (locale: %s)",
    async (locale) => {
      const email = createEmail();
      email.settings.language = "en";
      email.settings.preheader = "";
      email.rows = [
        {
          columns: [
            {
              blocks: [
                {
                  id: "b1",
                  props: { href: "https://acme.example/en", label: "Read" },
                  type: "button",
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
      ];
      email.translations = {
        fr: {
          blocks: {
            b1: { href: "https://acme.example/fr", label: "Lire" },
          },
        },
      };

      const check = createCheck({
        activeLocale: () => locale,
        email: () => email,
        exportHtml: () =>
          Promise.resolve("<html><body><p>Hi</p></body></html>"),
        exportText: () => "Hi",
        isShown: () => true,
        mergeTags: () => [],
        preheader: () => "Host fallback preheader",
        requestUpdate: () => {},
        say: () => {},
        sendTest: () => {},
        subject: () => "Update",
        text: (id) => id,
      });

      check.ensure();
      await vi.waitFor(
        () => {
          expect(check.run?.result && "html" in check.run.result).toBe(true);
        },
        { interval: 1 }
      );
      const checked = check.run?.result;
      if (!checked || !("problems" in checked)) {
        throw new Error("Expected checked result with problems");
      }
      expect(checked.usedHostPreheader).toBe(true);
      expect(
        checked.problems.filter((p) => p.code === "missing-translation")
      ).toStrictEqual([]);
      expect(checked.problems.some((p) => p.code === "empty-preheader")).toBe(
        false
      );
    }
  );

  it.each([undefined, "fr"] as const)(
    "reports exact 1/2 missing-translation pointing to the missing block when host preheader is active (locale: %s)",
    async (locale) => {
      const email = createEmail();
      email.settings.language = "en";
      email.settings.preheader = "";
      email.rows = [
        {
          columns: [
            {
              blocks: [
                {
                  id: "b1",
                  props: { href: "https://acme.example/en", label: "Read" },
                  type: "button",
                },
                {
                  id: "b2",
                  props: { href: "https://acme.example/more", label: "More" },
                  type: "button",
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
      ];
      email.translations = {
        fr: {
          blocks: {
            b1: { href: "https://acme.example/fr", label: "Lire" },
          },
        },
      };

      const check = createCheck({
        activeLocale: () => locale,
        email: () => email,
        exportHtml: () =>
          Promise.resolve("<html><body><p>Hi</p></body></html>"),
        exportText: () => "Hi",
        isShown: () => true,
        mergeTags: () => [],
        preheader: () => "Host fallback preheader",
        requestUpdate: () => {},
        say: () => {},
        sendTest: () => {},
        subject: () => "Update",
        text: (id) => id,
      });

      check.ensure();
      await vi.waitFor(
        () => {
          expect(check.run?.result && "html" in check.run.result).toBe(true);
        },
        { interval: 1 }
      );
      const checked = check.run?.result;
      if (!checked || !("problems" in checked)) {
        throw new Error("Expected checked result with problems");
      }
      expect(checked.usedHostPreheader).toBe(true);
      const missing = checked.problems.filter(
        (p) => p.code === "missing-translation"
      );
      expect(missing).toHaveLength(1);
      expect(missing[0]).toMatchObject({
        blockId: "b2",
        code: "missing-translation",
        columnId: "c1",
        field: "label",
        rowId: "r1",
      });
      expect(missing[0]?.message).toContain("1/2 translated");
      expect(missing[0]?.field).not.toBe("preheader");
    }
  );
});

describe(isHiddenEmailFieldProblem, () => {
  it("matches updateEmailSettings fix commands targeting hidden fields even without matching problem.field", () => {
    const view = {
      hideEmailFields: ["direction", "preheader"] as const,
    } as unknown as Parameters<typeof isHiddenEmailFieldProblem>[1];

    expect(
      isHiddenEmailFieldProblem(
        {
          code: "custom-rule",
          fix: {
            commands: [
              { settings: { direction: "rtl" }, type: "updateEmailSettings" },
            ],
            label: "Fix dir",
          },
          message: "Set RTL",
        },
        view
      )
    ).toBe(true);

    expect(
      isHiddenEmailFieldProblem(
        {
          code: "custom-rule",
          fix: {
            commands: [
              { settings: { language: "fr" }, type: "updateEmailSettings" },
            ],
            label: "Fix lang",
          },
          message: "Set lang",
        },
        view
      )
    ).toBe(false);
  });
});

describe(problemWords, () => {
  it("suppresses fix label for custom-rule preheader findings when usedHostPreheader is true", () => {
    const view = {
      email: createEmail(),
      text: (id: string) => id,
    } as unknown as Parameters<typeof problemWords>[1];
    const baseChecked = {
      checkableUrlCount: 0,
      html: "",
      problems: [],
      ran: {
        brand: false,
        compatibility: true,
        mergeTags: false,
        unsubscribe: false,
      },
      size: 1,
      templateHtml: "",
      templateSize: 1,
      words: "",
    };
    const problem = {
      code: "custom-rule" as const,
      field: "preheader",
      message: "Preheader violates policy",
    };

    expect(
      problemWords(problem, view, { ...baseChecked, usedHostPreheader: true })
        .fix
    ).toBeUndefined();
    expect(problemWords(problem, view, baseChecked).fix).toBe(
      "check.showInEdit"
    );
  });
});

describe(resolveProblemWordIds, () => {
  const baseWords = {
    title: "problem.size" as const,
    why: "problem.sizeWhy" as const,
  };

  it("keeps brand size copy when maxHtmlKilobytes is stricter than Gmail's limit even above 102 KB", () => {
    expect(
      resolveProblemWordIds(
        { code: "html-too-large", message: "too large" },
        baseWords,
        {},
        {
          checkableUrlCount: 0,
          html: "",
          maxHtmlKilobytes: 80,
          problems: [],
          ran: {
            brand: true,
            compatibility: true,
            mergeTags: false,
            unsubscribe: false,
          },
          size: 120,
          templateHtml: "",
          templateSize: 120,
          words: "",
        }
      )
    ).toStrictEqual({
      titleId: "problem.sizeBrand",
      whyId: "problem.sizeBrandWhy",
    });

    expect(
      resolveProblemWordIds(
        { code: "html-too-large", message: "too large" },
        baseWords,
        {},
        {
          checkableUrlCount: 0,
          html: "",
          maxHtmlKilobytes: 150,
          problems: [],
          ran: {
            brand: true,
            compatibility: true,
            mergeTags: false,
            unsubscribe: false,
          },
          size: 120,
          templateHtml: "",
          templateSize: 120,
          words: "",
        }
      )
    ).toStrictEqual({
      titleId: "problem.size",
      whyId: "problem.sizeWhy",
    });
  });
});
