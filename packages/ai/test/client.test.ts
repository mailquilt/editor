import { createEditor, createEmail, defineCustomBlock } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { describe, expect, it, vi } from "vitest";

import { createFetchAiAdapter } from "../src/adapter.js";
import type { AiAdapter, AiCompletionResponse } from "../src/adapter.js";
import {
  createAiClient,
  extractJsonFromText,
  normalizeProblemCode,
} from "../src/client.js";
import {
  buildExtractEmailStylePrompt,
  buildTranslateEmailPrompt,
} from "../src/prompts.js";
import type { AiCheckProblem } from "../src/prompts.js";

const UNSAFE_SCRIPT_URL = ["javascript", "alert(1)"].join(":");

const richDoc = (...parts: (string | { readonly mergeTag: string })[]) => ({
  content: [
    {
      content: parts.map((part) =>
        typeof part === "string"
          ? { text: part, type: "text" as const }
          : { attrs: { name: part.mergeTag }, type: "mergeTag" as const }
      ),
      type: "paragraph" as const,
    },
  ],
  type: "doc" as const,
});

const makeHtmlBlockEmail = (html: string): BlocksDocument => {
  const doc = createEmail();
  doc.rows = [
    {
      columns: [
        {
          blocks: [{ id: "h1", props: { html }, type: "html" }],
          id: "c1",
          props: {},
          width: 100,
        },
      ],
      id: "r1",
      props: {},
    },
  ];
  return doc;
};

const stubAdapter = (
  responses: readonly (AiCompletionResponse | Error)[]
): {
  adapter: AiAdapter;
  complete: ReturnType<typeof vi.fn<AiAdapter["complete"]>>;
} => {
  let index = 0;
  const complete = vi.fn<AiAdapter["complete"]>(() => {
    const next = responses[index] ?? responses.at(-1);
    index += 1;
    if (next instanceof Error) {
      return Promise.reject(next);
    }
    return Promise.resolve(next ?? { text: "" });
  });
  return { adapter: { complete }, complete };
};

const validGeneratedEmail = (
  imageSrc?: string,
  buttonHref = "https://acme.example/start"
): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "b-head",
              props: {
                content: richDoc("Welcome ", { mergeTag: "first_name" }),
                level: 1,
              },
              type: "heading",
            },
            {
              id: "b-img",
              props:
                imageSrc === undefined
                  ? { alt: "Product preview" }
                  : ({ alt: "Product preview", src: imageSrc } as never),
              type: "image",
            },
            {
              id: "b-btn",
              props: {
                href: buttonHref,
                label: "Open workspace",
              },
              type: "button",
            },
          ],
          id: "c-1",
          props: {},
          width: 100,
        },
      ],
      id: "r-1",
      props: {},
    },
  ],
  settings: {
    backgroundColor: "#f4f4f5",
    fontFamily: "Arial, Helvetica, sans-serif",
    language: "en",
    preheader: "Get started with Acme Studio",
    width: 600,
  },
  version: 4,
});

describe(extractJsonFromText, () => {
  it("parses raw JSON, fenced ```json blocks, and JSON embedded in prose", () => {
    expect(extractJsonFromText('{"a":1}')).toStrictEqual({
      ok: true,
      value: { a: 1 },
    });
    expect(
      extractJsonFromText('Here you go:\n```json\n{"a":2}\n```\nDone!')
    ).toStrictEqual({
      ok: true,
      value: { a: 2 },
    });
    expect(
      extractJsonFromText('Sure, use {"a":3,"msg":"brace } inside"} please.')
    ).toStrictEqual({
      ok: true,
      value: { a: 3, msg: "brace } inside" },
    });
    expect(extractJsonFromText("not json at all").ok).toBe(false);
  });
});

describe("createAiClient.generateEmail", () => {
  it("validates generated email, normalizes empty image src to placeholder, and parses fenced JSON", async () => {
    const doc = validGeneratedEmail("");
    const { adapter } = stubAdapter([
      { text: `\`\`\`json\n${JSON.stringify(doc)}\n\`\`\`` },
    ]);
    const client = createAiClient(adapter);

    const result = await client.generateEmail({
      prompt: "Write a welcome email.",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const imageBlock = result.document.rows[0]?.columns[0]?.blocks[1];
    expect(result.attempts).toBe(1);
    expect(imageBlock?.type).toBe("image");
    expect(imageBlock?.props).not.toHaveProperty("src");
  });

  it("rejects fabricated image URLs and retries once with validation feedback", async () => {
    const fabricated = validGeneratedEmail("https://cdn.fake.invalid/hero.png");
    const fixed = validGeneratedEmail("");
    const { adapter, complete } = stubAdapter([
      { text: JSON.stringify(fabricated) },
      { text: JSON.stringify(fixed) },
    ]);
    const client = createAiClient(adapter, { maxRetries: 1 });

    const result = await client.generateEmail({
      prompt: "Write a welcome email.",
    });

    expect(result.ok).toBe(true);
    expect(complete).toHaveBeenCalledTimes(2);
    expect(complete.mock.calls[1]?.[0].userPrompt).toContain("unsafe-url");
  });

  it("allows an image URL explicitly supplied in the user prompt and rejects unsafe link schemes", async () => {
    const allowedDoc = validGeneratedEmail("https://cdn.acme.com/logo.png");
    const { adapter: okAdapter } = stubAdapter([
      { text: JSON.stringify(allowedDoc) },
    ]);
    const okResult = await createAiClient(okAdapter, {
      maxRetries: 0,
    }).generateEmail({
      prompt: "Create a welcome email using https://cdn.acme.com/logo.png.",
    });
    expect(okResult.ok).toBe(true);

    const unsafeLinkDoc = validGeneratedEmail(undefined, UNSAFE_SCRIPT_URL);
    const { adapter: badAdapter } = stubAdapter([
      { text: JSON.stringify(unsafeLinkDoc) },
    ]);
    const badResult = await createAiClient(badAdapter, {
      maxRetries: 0,
    }).generateEmail({
      prompt: "Create a welcome email.",
    });
    expect(badResult).toMatchObject({ code: "unsafe-url", ok: false });
  });

  it("returns invalid-json when malformed JSON exhausts retries and respects AbortSignal", async () => {
    const { adapter, complete } = stubAdapter([
      { text: "{broken" },
      { text: "{still broken" },
    ]);
    const result = await createAiClient(adapter, {
      maxRetries: 1,
    }).generateEmail({ prompt: "Write an email." });

    expect(result).toMatchObject({ code: "invalid-json", ok: false });
    expect(complete).toHaveBeenCalledTimes(2);

    const controller = new AbortController();
    controller.abort();
    const aborted = await createAiClient(adapter).generateEmail({
      prompt: "Write an email.",
      signal: controller.signal,
    });
    expect(aborted).toMatchObject({ code: "aborted", ok: false });
  });

  it("returns adapter-error when the adapter rejects", async () => {
    const { adapter } = stubAdapter([new Error("Upstream timeout")]);
    const result = await createAiClient(adapter).generateEmail({
      prompt: "Write an email.",
    });
    expect(result).toMatchObject({
      code: "adapter-error",
      message: expect.stringContaining("Upstream timeout"),
      ok: false,
    });
  });
});

describe("createAiClient.proposeEdits", () => {
  it("validates Commands, protects existing Merge Tags, and retries when tags are lost", async () => {
    const base = validGeneratedEmail(undefined);
    const { adapter, complete } = stubAdapter([
      {
        text: JSON.stringify({
          commands: [
            {
              blockId: "b-head",
              props: { content: richDoc("Welcome aboard!") },
              type: "updateBlockProps",
            },
          ],
          summary: "Rewrite heading",
        }),
      },
      {
        text: JSON.stringify({
          commands: [
            {
              blockId: "b-head",
              props: {
                content: richDoc("Welcome aboard, ", {
                  mergeTag: "first_name",
                }),
              },
              type: "updateBlockProps",
            },
          ],
          summary: "Rewrite heading while keeping Merge Tag",
        }),
      },
    ]);

    const result = await createAiClient(adapter, {
      maxRetries: 1,
    }).proposeEdits({
      document: base,
      prompt: "Make the heading friendlier.",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(complete.mock.calls[1]?.[0].userPrompt).toContain("merge-tags-lost");
    expect({
      attempts: result.attempts,
      droppedMergeTags: result.diffPlan.droppedMergeTags,
      preservedMergeTags: result.diffPlan.preservedMergeTags,
    }).toStrictEqual({
      attempts: 2,
      droppedMergeTags: [],
      preservedMergeTags: ["first_name"],
    });
  });

  it("allows dropping a Merge Tag when the user explicitly asks to remove it", async () => {
    const base = validGeneratedEmail(undefined);
    const { adapter } = stubAdapter([
      {
        text: JSON.stringify({
          commands: [
            {
              blockId: "b-head",
              props: { content: richDoc("Welcome everyone!") },
              type: "updateBlockProps",
            },
          ],
        }),
      },
    ]);

    const result = await createAiClient(adapter, {
      maxRetries: 0,
    }).proposeEdits({
      document: base,
      prompt: "Remove the {{first_name}} merge tag from the heading.",
    });

    expect(result.ok).toBe(true);
  });
});

describe("createAiClient.rewriteText", () => {
  it("returns original, suggested, and wordDiff while verifying Merge Tag preservation", async () => {
    const { adapter } = stubAdapter([
      {
        text: JSON.stringify({
          suggested: "Hi {{first_name}}, your order ships today!",
        }),
      },
    ]);

    const result = await createAiClient(adapter).rewriteText({
      action: "shorten",
      text: "Hello {{first_name}}, we are pleased to let you know your order will ship today!",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.suggested).toBe("Hi {{first_name}}, your order ships today!");
    expect(result.wordDiff.some((segment) => segment.kind === "removed")).toBe(
      true
    );
    expect(result.wordDiff.some((segment) => segment.kind === "added")).toBe(
      true
    );
  });

  it("rejects rewrites that drop Merge Tags or inject unsafe URLs", async () => {
    const { adapter: droppedTagAdapter } = stubAdapter([
      { text: JSON.stringify({ suggested: "Hi there, welcome!" }) },
    ]);
    const lost = await createAiClient(droppedTagAdapter, {
      maxRetries: 0,
    }).rewriteText({
      action: "friendly",
      text: "Hello {{first_name}}, welcome!",
    });
    expect(lost).toMatchObject({ code: "merge-tags-lost", ok: false });

    const { adapter: unsafeAdapter } = stubAdapter([
      {
        text: JSON.stringify({
          suggested: `Click ${UNSAFE_SCRIPT_URL} now`,
        }),
      },
    ]);
    const unsafe = await createAiClient(unsafeAdapter, {
      maxRetries: 0,
    }).rewriteText({
      action: "custom",
      instruction: "Make it punchy",
      text: "Click now",
    });
    expect(unsafe).toMatchObject({ code: "unsafe-url", ok: false });
  });
});

describe("createAiClient.extractEmailStyle", () => {
  it("validates extracted style via updateEmailStyle and retries invalid solid colors", async () => {
    const { adapter, complete } = stubAdapter([
      {
        text: JSON.stringify({
          style: { buttonBackgroundColor: "rgba(37, 99, 235, 0.5)" },
          summary: "Translucent blue button",
        }),
      },
      {
        text: JSON.stringify({
          settings: {
            backgroundColor: "#f8fafc",
            fontFamily: "Arial, Helvetica, sans-serif",
          },
          style: {
            buttonBackgroundColor: "#2563eb",
            buttonBorderRadius: 8,
            emailBackgroundColor: "#ffffff",
            headingFontFamily: "Georgia, 'Times New Roman', serif",
            textColor: "#0f172a",
          },
          summary:
            "Slate text on crisp white email surface, 8px rounded blue buttons, Georgia headings.",
        }),
      },
    ]);

    const result = await createAiClient(adapter, {
      maxRetries: 1,
    }).extractEmailStyle({
      source: ":root { --brand: #2563eb; --ink: #0f172a; --radius: 8px; }",
      url: "https://acme.example",
    });

    expect(complete).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      command: { type: "updateEmailStyle" },
      ok: true,
      settingsCommand: {
        settings: {
          backgroundColor: "#f8fafc",
          fontFamily: "Arial, Helvetica, sans-serif",
        },
        type: "updateEmailSettings",
      },
      style: {
        buttonBackgroundColor: "#2563eb",
        buttonBorderRadius: 8,
        headingFontFamily: "Georgia, 'Times New Roman', serif",
        textColor: "#0f172a",
      },
      summary: expect.stringContaining("Georgia"),
    });

    if (!result.ok) {
      return;
    }
    const editor = createEditor({ document: createEmail() });
    expect(editor.apply(result.command)).toStrictEqual({ ok: true });
  });
});

describe("createAiClient.fixProblem", () => {
  const cases: {
    name: string;
    problem: AiCheckProblem;
    response: {
      summary: string;
      proposedValue: string;
      commands: unknown[];
    };
  }[] = [
    {
      name: "block-targeted (missing-alt-text)",
      problem: {
        blockId: "b-img",
        code: "missing-alt-text",
        field: "alt",
        message: "Image has no alt text",
      },
      response: {
        commands: [
          {
            blockId: "b-img",
            props: { alt: "Acme Studio dashboard screenshot" },
            type: "updateBlockProps",
          },
        ],
        proposedValue: "Acme Studio dashboard screenshot",
        summary: "Add descriptive alt text to the hero Image Block",
      },
    },
    {
      name: "document-level (no-language alias)",
      problem: {
        code: "no-language",
        field: "language",
        message: "Email has no language code",
      },
      response: {
        commands: [
          {
            settings: { language: "en-US" },
            type: "updateEmailSettings",
          },
        ],
        proposedValue: "en-US",
        summary: "Set email language to en-US",
      },
    },
  ];

  it.each(cases)(
    "validates targeted Commands and returns a diffPlan for $name",
    async ({ problem, response }) => {
      const doc = validGeneratedEmail(undefined);
      const { adapter } = stubAdapter([{ text: JSON.stringify(response) }]);

      const result = await createAiClient(adapter).fixProblem({
        document: doc,
        problem,
      });

      expect(result).toMatchObject({
        ok: true,
        proposedValue: response.proposedValue,
        summary: response.summary,
      });
      if (!result.ok) {
        return;
      }
      expect(result.commands).toHaveLength(1);
      expect(result.diffPlan.entries.length).toBeGreaterThan(0);
    }
  );

  it("normalizes supported Check Problem codes and rejects unknown ones", () => {
    expect({
      emptyPreheader: normalizeProblemCode("empty-preheader"),
      imageWithoutAlt: normalizeProblemCode("image-without-alt"),
      lowButtonContrast: normalizeProblemCode("low-button-contrast"),
      lowContrast: normalizeProblemCode("low-contrast"),
      lowLinkContrast: normalizeProblemCode("low-link-contrast"),
      lowTextContrast: normalizeProblemCode("low-text-contrast"),
      missingAltText: normalizeProblemCode("missing-alt-text"),
      missingLanguage: normalizeProblemCode("missing-language"),
      missingPreheader: normalizeProblemCode("missing-preheader"),
      noLanguage: normalizeProblemCode("no-language"),
      unknown: normalizeProblemCode("html-too-large"),
      vagueLinkText: normalizeProblemCode("vague-link-text"),
    }).toStrictEqual({
      emptyPreheader: "missing-preheader",
      imageWithoutAlt: "missing-alt-text",
      lowButtonContrast: "low-contrast",
      lowContrast: "low-contrast",
      lowLinkContrast: "low-contrast",
      lowTextContrast: "low-contrast",
      missingAltText: "missing-alt-text",
      missingLanguage: "missing-language",
      missingPreheader: "missing-preheader",
      noLanguage: "missing-language",
      unknown: undefined,
      vagueLinkText: "vague-link-text",
    });
  });

  it("refuses unsupported Check Problem codes without calling the adapter", async () => {
    const doc = validGeneratedEmail(undefined);
    const { adapter, complete } = stubAdapter([{ text: "{}" }]);

    const result = await createAiClient(adapter).fixProblem({
      document: doc,
      problem: {
        code: "html-too-large",
        message: "HTML exceeds 102 KB",
      },
    });

    expect(result).toMatchObject({
      code: "validation-failed",
      ok: false,
      retryable: false,
    });
    expect(complete).not.toHaveBeenCalled();
  });

  it("proposes and validates table, html, countdown, and custom block commands end-to-end", async () => {
    const badgeBlock = defineCustomBlock<{ text: string }>({
      defaults: { text: "New" },
      fields: [{ key: "text", label: "Text", required: true, type: "text" }],
      label: "Badge",
      renderHtml: (props) => `<span>${props.text}</span>`,
      type: "acme:badge",
      validate: (raw) =>
        typeof raw.text === "string" && raw.text.trim() !== ""
          ? { ok: true, value: { text: raw.text } }
          : { ok: false, reason: "Badge text is required" },
    });

    const doc = createEmail();
    const columnId = doc.rows[0]?.columns[0]?.id as string;
    const { adapter } = stubAdapter([
      {
        text: JSON.stringify({
          commands: [
            {
              blockType: "table",
              columnId,
              index: 0,
              props: {
                headerRow: true,
                rows: [
                  [{ text: "Tier" }, { align: "right", text: "Price" }],
                  [{ text: "Team" }, { align: "right", text: "$49" }],
                ],
              },
              type: "insertBlock",
            },
            {
              blockType: "html",
              columnId,
              index: 1,
              props: { html: "<p>Custom note</p>" },
              type: "insertBlock",
            },
            {
              blockType: "custom",
              columnId,
              index: 2,
              props: {
                customType: "countdown",
                data: { targetDate: "2099-01-01T00:00:00Z" },
              },
              type: "insertBlock",
            },
            {
              blockType: "custom",
              columnId,
              index: 3,
              props: { customType: "acme:badge", data: { text: "Beta" } },
              type: "insertBlock",
            },
          ],
          summary: "Add pricing table, HTML note, countdown, and badge",
        }),
      },
    ]);

    const result = await createAiClient(adapter, {
      customBlocks: [badgeBlock],
    }).proposeEdits({
      document: doc,
      prompt: "Add pricing table, HTML note, countdown, and beta badge.",
    });

    expect(result).toMatchObject({
      commands: expect.arrayContaining([
        expect.objectContaining({ blockType: "table" }),
        expect.objectContaining({ blockType: "html" }),
        expect.objectContaining({ blockType: "custom" }),
      ]),
      ok: true,
    });
    expect(result.ok ? result.diffPlan.entries : []).toHaveLength(4);

    const { adapter: invalidAdapter } = stubAdapter([
      {
        text: JSON.stringify({
          commands: [
            {
              blockType: "custom",
              columnId,
              index: 0,
              props: { customType: "acme:badge", data: { text: "" } },
              type: "insertBlock",
            },
          ],
        }),
      },
    ]);
    const invalidResult = await createAiClient(invalidAdapter, {
      customBlocks: [badgeBlock],
      maxRetries: 0,
    }).proposeEdits({
      document: doc,
      prompt: "Add an empty badge.",
    });
    expect(invalidResult).toMatchObject({
      code: "validation-failed",
      ok: false,
    });
  });

  it("streams deltas via adapter.stream, accumulates usage/model telemetry, and respects non-retryable AiAdapterError", async () => {
    const deltas: string[] = [];
    const streamingAdapter: AiAdapter = {
      complete: vi.fn<AiAdapter["complete"]>(() =>
        Promise.resolve({ text: "{}" })
      ),
      async *stream() {
        yield { text: '{"suggested":', type: "delta" };
        yield { text: '"Hi {{first_name}}!"}', type: "delta" };
        yield {
          response: {
            model: "test-model",
            text: '{"suggested":"Hi {{first_name}}!"}',
            usage: { inputTokens: 12, outputTokens: 8 },
          },
          type: "done",
        };
      },
    };

    const result = await createAiClient(streamingAdapter).rewriteText({
      action: "shorten",
      onDelta: (chunk) => deltas.push(chunk),
      text: "Hello there {{first_name}}!",
    });

    expect(result).toMatchObject({
      attempts: 1,
      model: "test-model",
      ok: true,
      suggested: "Hi {{first_name}}!",
      usage: { inputTokens: 12, outputTokens: 8 },
    });
    expect(deltas).toStrictEqual(['{"suggested":', '"Hi {{first_name}}!"}']);

    const authFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ error: "Unauthorized" }, { status: 401 }))
    );
    const failed = await createAiClient(
      createFetchAiAdapter("https://example.test/ai", { fetch: authFetch }),
      { maxRetries: 2 }
    ).rewriteText({
      action: "shorten",
      text: "Hello",
    });

    let serverCalls = 0;
    const flakyFetch = vi.fn<typeof fetch>(() => {
      serverCalls += 1;
      if (serverCalls === 1) {
        return Promise.resolve(
          Response.json({ error: "Temporary outage" }, { status: 503 })
        );
      }
      return Promise.resolve(
        new Response(
          'data: {"type":"done","text":"{\\"suggested\\":\\"Recovered!\\"}"}\n\n',
          { headers: { "content-type": "text/event-stream" }, status: 200 }
        )
      );
    });
    const recovered = await createAiClient(
      createFetchAiAdapter("https://example.test/ai", {
        fetch: flakyFetch,
        timeoutMs: Number.POSITIVE_INFINITY,
      }),
      { maxRetries: 1 }
    ).rewriteText({
      action: "shorten",
      text: "Hello",
    });

    expect({
      authCalls: authFetch.mock.calls.length,
      failed,
      recovered,
      serverCalls,
    }).toMatchObject({
      authCalls: 1,
      failed: {
        code: "adapter-error",
        details: { status: 401 },
        ok: false,
        retryable: false,
      },
      recovered: {
        attempts: 2,
        ok: true,
        suggested: "Recovered!",
      },
      serverCalls: 2,
    });
  });

  it("hardens prompts, JSON extraction past prose braces, prototype lookups, and backgroundImage/playThumbnail/html-img URL guards", async () => {
    const translatePrompt = buildTranslateEmailPrompt({
      document: createEmail(),
      targetLocale: "fr",
    });
    const translateBlockProps = (
      (
        (translatePrompt.jsonSchema as Record<string, unknown>)
          .properties as Record<string, Record<string, unknown>>
      ).blocks?.additionalProperties as Record<string, Record<string, unknown>>
    )?.properties;
    const stylePrompt = buildExtractEmailStylePrompt({ source: "brand" });
    const parsedAfterBraces = extractJsonFromText(
      'Here is your email for {{first_name}} ({not: json}): {"suggested":"Clean"}'
    );
    const baseDoc = createEmail();
    const protoFix = await createAiClient(stubAdapter([]).adapter).fixProblem({
      document: baseDoc,
      problem: { code: "constructor", message: "bad" },
    });

    const badBgDoc = createEmail();
    badBgDoc.rows = [
      {
        columns: [{ blocks: [], id: "c1", props: {}, width: 100 }],
        id: "r1",
        props: {
          backgroundImage: { url: "https://evil.example/fabricated-bg.jpg" },
        },
      },
    ];
    const bgRes = await createAiClient(
      stubAdapter([{ json: badBgDoc, text: "" }]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft a clean hero" });

    const badHtmlImgDoc = createEmail();
    badHtmlImgDoc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "h1",
                props: { html: '<img src="https://evil.example/pixel.png">' },
                type: "html",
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
    const htmlImgRes = await createAiClient(
      stubAdapter([{ json: badHtmlImgDoc, text: "" }]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft an HTML snippet" });

    const badPlayThumbDoc = createEmail();
    badPlayThumbDoc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "v1",
                props: {
                  playThumbnail: "https://evil.example/play.png",
                  url: "https://example.com/video",
                },
                type: "video",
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
    const playThumbRes = await createAiClient(
      stubAdapter([{ json: badPlayThumbDoc, text: "" }]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft a video section" });

    expect({
      bgCode: bgRes.ok ? "ok" : bgRes.code,
      htmlImgCode: htmlImgRes.ok ? "ok" : htmlImgRes.code,
      parsedAfterBraces,
      playThumbCode: playThumbRes.ok ? "ok" : playThumbRes.code,
      protoCode: normalizeProblemCode("constructor"),
      protoFixCode: protoFix.ok ? "ok" : protoFix.code,
      styleHas100: stylePrompt.systemPrompt.includes("0-100"),
      styleHas999: stylePrompt.systemPrompt.includes("0-999"),
      translateHasHref: Boolean(translateBlockProps?.href),
      translateHasLinks: Boolean(translateBlockProps?.links),
    }).toStrictEqual({
      bgCode: "unsafe-url",
      htmlImgCode: "unsafe-url",
      parsedAfterBraces: { ok: true, value: { suggested: "Clean" } },
      playThumbCode: "unsafe-url",
      protoCode: undefined,
      protoFixCode: "validation-failed",
      styleHas100: true,
      styleHas999: false,
      translateHasHref: true,
      translateHasLinks: false,
    });
  });

  it("blocks HTML <img> URL allowlist bypasses via data-src and quoted '>' while allowing real src on data-src tags", async () => {
    const dataSrcBypass = await createAiClient(
      stubAdapter([
        {
          json: makeHtmlBlockEmail(
            '<img data-src="" src="https://evil.example/tracker.png">'
          ),
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft HTML" });

    const quotedGtBypass = await createAiClient(
      stubAdapter([
        {
          json: makeHtmlBlockEmail(
            '<img alt="a > b" src="https://evil.example/tracker2.png">'
          ),
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft HTML" });

    const allowedWithDataSrc = await createAiClient(
      stubAdapter([
        {
          json: makeHtmlBlockEmail(
            '<img data-src="https://unlisted.example/lazy.png" src="https://cdn.example/hero.png">'
          ),
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).generateEmail({
      allowedImageUrls: ["https://cdn.example/hero.png"],
      prompt: "Draft HTML",
    });

    expect({
      allowedOk: allowedWithDataSrc.ok,
      dataSrcBypassCode: dataSrcBypass.ok ? "ok" : dataSrcBypass.code,
      quotedGtBypassCode: quotedGtBypass.ok ? "ok" : quotedGtBypass.code,
    }).toStrictEqual({
      allowedOk: true,
      dataSrcBypassCode: "unsafe-url",
      quotedGtBypassCode: "unsafe-url",
    });
  });

  it("blocks HTML CSS url(), Turkish İ offset skew, and title-embedded <img bypasses; validates Custom Blocks & image fields in generateEmail; and restricts extractEmailStyle settings", async () => {
    const cssUrlBypass = await createAiClient(
      stubAdapter([
        {
          json: makeHtmlBlockEmail(
            '<div style="background-image: url(https://evil.example/pixel.png)">Hi</div>'
          ),
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft HTML" });

    const turkishIBypass = await createAiClient(
      stubAdapter([
        {
          json: makeHtmlBlockEmail(
            'İ <img src="https://evil.example/pixel2.png">'
          ),
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft HTML" });

    const titleQuoteBypass = await createAiClient(
      stubAdapter([
        {
          json: makeHtmlBlockEmail(
            '<p title="<img x=\'">Hi</p><img src="https://evil.example/pixel3.png">'
          ),
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Draft HTML" });

    const badCountdownDoc = createEmail();
    badCountdownDoc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "cd1",
                props: {
                  customType: "countdown",
                  data: { targetDate: "NOT-A-DATE" },
                },
                type: "custom",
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
    const countdownRes = await createAiClient(
      stubAdapter([{ json: badCountdownDoc, text: "" }]).adapter,
      { maxRetries: 0 }
    ).generateEmail({ prompt: "Add a countdown" });

    const heroCardBlock = defineCustomBlock({
      defaults: { heroBanner: "", title: "Offer" },
      fields: [
        { key: "title", label: "Title", type: "text" },
        { key: "heroBanner", label: "Banner", type: "image" },
      ],
      label: "Hero Card",
      renderHtml: () => "<p>Hero</p>",
      type: "hero-card",
    });
    const badCustomImgDoc = createEmail();
    badCustomImgDoc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "hc1",
                props: {
                  customType: "hero-card",
                  data: {
                    heroBanner: "https://evil.example/fabricated.png",
                    title: "Offer",
                  },
                },
                type: "custom",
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
    const customImgRes = await createAiClient(
      stubAdapter([{ json: badCustomImgDoc, text: "" }]).adapter,
      { customBlocks: [heroCardBlock], maxRetries: 0 }
    ).generateEmail({ prompt: "Draft hero card" });

    const styleRes = await createAiClient(
      stubAdapter([
        {
          json: {
            settings: {
              backgroundColor: "#f8fafc",
              language: "fr",
              style: null,
            },
            style: { buttonBackgroundColor: "#2563eb" },
            summary: "Blue",
          },
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).extractEmailStyle({ source: "Blue brand" });

    expect({
      countdownCode: countdownRes.ok ? "ok" : countdownRes.code,
      cssUrlCode: cssUrlBypass.ok ? "ok" : cssUrlBypass.code,
      customImgCode: customImgRes.ok ? "ok" : customImgRes.code,
      extractedBtnBg: styleRes.ok
        ? styleRes.style.buttonBackgroundColor
        : undefined,
      extractedSettingsKeys:
        styleRes.ok && styleRes.settingsCommand
          ? Object.keys(styleRes.settingsCommand.settings).toSorted()
          : [],
      titleQuoteCode: titleQuoteBypass.ok ? "ok" : titleQuoteBypass.code,
      turkishICode: turkishIBypass.ok ? "ok" : turkishIBypass.code,
    }).toStrictEqual({
      countdownCode: "validation-failed",
      cssUrlCode: "unsafe-url",
      customImgCode: "unsafe-url",
      extractedBtnBg: "#2563eb",
      extractedSettingsKeys: ["backgroundColor"],
      titleQuoteCode: "unsafe-url",
      turkishICode: "unsafe-url",
    });
  });

  it("blocks sanitizer-differential HTML/CSS URL bypasses and applies normalized Custom Block data", async () => {
    const bypassPayloads = [
      '<!--[if mso]><img src="https://evil.example/mso.png"><![endif]-->',
      '<!-- x --!><img src="https://evil.example/bang.png">',
      '<div style="background-image: url&lpar;https&colon;//evil.example/ent.png&rpar;">Hi</div>',
      '<div style="background-image: u&#1;rl(https://evil.example/ctrl.png)">Hi</div>',
      '<div title=x<img src="https://evil.example/lt.png">>Hi</div>',
      "<div style=\"font-family: 'url(&quot;&quot;'; background-image: url(https://evil.example/swallow.png)\">Hi</div>",
    ];

    const bypassCodes = await Promise.all(
      bypassPayloads.map(async (html) => {
        const doc = createEmail();
        doc.rows = [
          {
            columns: [
              {
                blocks: [{ id: "h1", props: { html }, type: "html" }],
                id: "c1",
                props: {},
                width: 100,
              },
            ],
            id: "r1",
            props: {},
          },
        ];
        const res = await createAiClient(
          stubAdapter([{ json: doc, text: "" }]).adapter,
          { maxRetries: 0 }
        ).generateEmail({ prompt: "Draft HTML" });
        return res.ok ? "ok" : res.code;
      })
    );

    const normalizedBlock = defineCustomBlock({
      defaults: { title: "Default" },
      fields: [{ key: "title", label: "Title", type: "text" }],
      label: "Normalized",
      renderHtml: () => "<p>OK</p>",
      type: "norm-card",
      validate: (raw) => {
        const rec = raw as Record<string, unknown>;
        return {
          ok: true,
          value: {
            title: String(rec.title ?? "")
              .trim()
              .toUpperCase(),
          },
        };
      },
    });
    const normDoc = createEmail();
    normDoc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "nc1",
                props: {
                  customType: "norm-card",
                  data: { extra: "strip-me", title: "  hello  " },
                },
                type: "custom",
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
    const normRes = await createAiClient(
      stubAdapter([{ json: normDoc, text: "" }]).adapter,
      { customBlocks: [normalizedBlock], maxRetries: 0 }
    ).generateEmail({ prompt: "Draft normalized card" });
    const normBlock = normRes.ok
      ? normRes.document.rows[0]?.columns[0]?.blocks[0]
      : undefined;

    expect({
      bypassCodes,
      normalizedData:
        normBlock?.type === "custom" ? normBlock.props.data : undefined,
    }).toStrictEqual({
      bypassCodes: [
        "unsafe-url",
        "unsafe-url",
        "unsafe-url",
        "unsafe-url",
        "unsafe-url",
        "unsafe-url",
      ],
      normalizedData: { title: "HELLO" },
    });
  });
});

describe("createAiClient.translateEmail", () => {
  it("enforces per-block Merge Tag preservation even when another block retains the same tag", async () => {
    const doc = createEmail();
    const [row] = doc.rows;
    const [col] = row?.columns ?? [];
    if (!col) {
      throw new Error("Expected starter column");
    }
    col.blocks = [
      {
        id: "t1",
        props: { content: richDoc("Hi ", { mergeTag: "first_name" }) },
        type: "text",
      },
      {
        id: "t2",
        props: {
          content: richDoc("See you soon, ", { mergeTag: "first_name" }),
        },
        type: "text",
      },
    ];
    const res = await createAiClient(
      stubAdapter([
        {
          json: {
            blocks: {
              t1: { content: richDoc("Bonjour") },
              t2: {
                content: richDoc("À bientôt, ", {
                  mergeTag: "first_name",
                }),
              },
            },
            direction: "ltr",
          },
          text: "",
        },
      ]).adapter,
      { maxRetries: 0 }
    ).translateEmail({ document: doc, targetLocale: "fr" });

    expect(res).toMatchObject({
      code: "merge-tags-lost",
      ok: false,
    });
  });
});
