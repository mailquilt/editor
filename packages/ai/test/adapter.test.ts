import { describe, expect, it, vi } from "vitest";

import { AiAdapterError, createFetchAiAdapter } from "../src/adapter.js";
import type {
  AiCompletionRequest,
  AiStreamEvent,
  FetchLike,
} from "../src/adapter.js";
import { AI_TASK_KINDS } from "../src/index.js";

const sampleRequest: AiCompletionRequest = {
  schemaName: "MailquiltRewriteText",
  systemPrompt: "Return JSON only.",
  task: "rewrite-text",
  userPrompt: "Shorten this sentence.",
};

const sseResponse = (chunks: readonly string[]): Response => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8" },
    status: 200,
  });
};

const plainFetch = (
  _input: RequestInfo | URL,
  _init?: RequestInit
): Promise<Response> =>
  Promise.resolve(Response.json({ text: '{"suggested":"Ok"}' }));

describe(createFetchAiAdapter, () => {
  it("POSTs the request with dynamic headers and parses a JSON response", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        model: "gpt-test",
        text: '{"suggested":"Hi!"}',
        usage: { inputTokens: 12, outputTokens: 5 },
      })
    );

    const adapter = createFetchAiAdapter("/api/ai", {
      credentials: "same-origin",
      fetch: fetchMock,
      headers: () => Promise.resolve({ "x-csrf-token": "tok_123" }),
    });

    const response = await adapter.complete(sampleRequest);

    expect(response).toStrictEqual({
      model: "gpt-test",
      text: '{"suggested":"Hi!"}',
      usage: { inputTokens: 12, outputTokens: 5 },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [calledUrl, init] = fetchMock.mock.calls[0] ?? [];
    expect({
      body: JSON.parse(String(init?.body)),
      credentials: init?.credentials,
      headers: init?.headers,
      method: init?.method,
      url: calledUrl,
    }).toMatchObject({
      body: sampleRequest,
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": "tok_123",
      },
      method: "POST",
      url: "/api/ai",
    });
  });

  it("streams text/event-stream SSE deltas and emits a final done event", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        sseResponse([
          ': keep-alive\n\ndata: {"type":"delta","text":"{\\"suggested\\":"}\n\n',
          'data: {"type":"delta","text":"\\"Hello\\"}"}\n\n',
          "data: [DONE]\n\n",
        ])
      );

    const adapter = createFetchAiAdapter("/api/ai", { fetch: fetchMock });
    const streamFn = adapter.stream;
    if (!streamFn) {
      throw new Error("Expected createFetchAiAdapter to expose stream()");
    }
    const events: AiStreamEvent[] = [];
    for await (const event of streamFn(sampleRequest)) {
      events.push(event);
    }

    expect(events).toStrictEqual([
      { text: '{"suggested":', type: "delta" },
      { text: '"Hello"}', type: "delta" },
      { response: { text: '{"suggested":"Hello"}' }, type: "done" },
    ]);
  });

  it("accumulates SSE responses when complete() calls an SSE endpoint", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        sseResponse([
          'data: {"delta":"{\\"suggested\\":"}\n\n',
          'data: {"delta":"\\"Done\\"}"}\n\n',
        ])
      );

    const adapter = createFetchAiAdapter("/api/ai", { fetch: fetchMock });
    const result = await adapter.complete(sampleRequest);

    expect(result).toStrictEqual({ text: '{"suggested":"Done"}' });
  });

  it("throws a clear error on non-2xx HTTP responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json(
          { error: "Rate limited" },
          { status: 429, statusText: "Too Many Requests" }
        )
      );

    const adapter = createFetchAiAdapter("/api/ai", { fetch: fetchMock });
    await expect(adapter.complete(sampleRequest)).rejects.toThrow(
      /429.*Rate limited/u
    );
  });

  it("forwards AbortSignal to fetch", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_url, init) => {
      expect(init?.signal).toBe(controller.signal);
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });

    const adapter = createFetchAiAdapter("/api/ai", { fetch: fetchMock });
    controller.abort();

    await expect(
      adapter.complete(sampleRequest, { signal: controller.signal })
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("throws on mid-stream abort instead of emitting synthetic done, and cancels reader on early done", async () => {
    const controller = new AbortController();
    const abortStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(new TextEncoder().encode('data: {"delta":"partial"}\n\n'));
      },
    });
    const abortFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(abortStream, {
        headers: { "content-type": "text/event-stream" },
        status: 200,
      })
    );
    const abortAdapter = createFetchAiAdapter("/api/ai", { fetch: abortFetch });
    const consumeAborted = async () => {
      const events: unknown[] = [];
      for await (const ev of abortAdapter.stream?.(sampleRequest, {
        signal: controller.signal,
      }) ?? []) {
        events.push(ev);
        controller.abort();
      }
      return events;
    };
    await expect(consumeAborted()).rejects.toMatchObject({
      name: "AbortError",
    });

    let readerCancelled = false;
    const earlyDoneStream = new ReadableStream<Uint8Array>({
      cancel() {
        readerCancelled = true;
      },
      start(ctrl) {
        ctrl.enqueue(
          new TextEncoder().encode(
            'data: {"type":"done","text":"{\\"ok\\":true}"}\n\n'
          )
        );
      },
    });
    const doneFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(earlyDoneStream, {
        headers: { "content-type": "text/event-stream" },
        status: 200,
      })
    );
    const doneAdapter = createFetchAiAdapter("/api/ai", { fetch: doneFetch });
    for await (const _ev of doneAdapter.stream?.(sampleRequest) ?? []) {
      // Drain stream
    }
    expect(readerCancelled).toBe(true);

    const multiFrameController = new AbortController();
    const multiFrameFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('data: {"delta":"one"}\n\ndata: [DONE]\n\n', {
        headers: { "content-type": "text/event-stream" },
        status: 200,
      })
    );
    const multiFrameAdapter = createFetchAiAdapter("/api/ai", {
      fetch: multiFrameFetch,
    });
    const seenTypes: string[] = [];
    const consumeMultiFrame = async () => {
      for await (const ev of multiFrameAdapter.stream?.(sampleRequest, {
        signal: multiFrameController.signal,
      }) ?? []) {
        seenTypes.push(ev.type);
        multiFrameController.abort();
      }
    };
    await expect(consumeMultiFrame()).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(seenTypes).toStrictEqual(["delta"]);
  });

  it("parses RFC 7807 detail and title fields with detail taking precedence", async () => {
    const fetchWithDetail = vi.fn<FetchLike>().mockResolvedValue(
      Response.json(
        {
          detail: "Prompt exceeds limit",
          title: "Invalid Request",
        },
        { status: 400, statusText: "Bad Request" }
      )
    );
    const detailAdapter = createFetchAiAdapter("/api/ai", {
      fetch: fetchWithDetail,
    });
    await expect(detailAdapter.complete(sampleRequest)).rejects.toMatchObject({
      message:
        "AI endpoint responded with HTTP 400 Bad Request: Prompt exceeds limit",
      retryable: false,
      status: 400,
    });

    const fetchWithTitle = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        Response.json({ title: "Service Unavailable" }, { status: 503 })
      );
    const titleAdapter = createFetchAiAdapter("/api/ai", {
      fetch: fetchWithTitle,
    });
    await expect(titleAdapter.complete(sampleRequest)).rejects.toMatchObject({
      message: "AI endpoint responded with HTTP 503: Service Unavailable",
      retryable: true,
      status: 503,
    });

    const fetchWithEmptyDetail = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        Response.json(
          { detail: "   ", title: "Payload Too Large" },
          { status: 413 }
        )
      );
    const emptyDetailAdapter = createFetchAiAdapter("/api/ai", {
      fetch: fetchWithEmptyDetail,
    });
    await expect(
      emptyDetailAdapter.complete(sampleRequest)
    ).rejects.toMatchObject({
      message: "AI endpoint responded with HTTP 413: Payload Too Large",
      retryable: false,
      status: 413,
    });
  });

  it("uses parseError when it returns a string or AiAdapterError", async () => {
    const stringFetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        Response.json({ code: "quota_exceeded" }, { status: 429 })
      );
    const stringAdapter = createFetchAiAdapter("/api/ai", {
      fetch: stringFetch,
      parseError: async (response) => {
        const body = (await response.json()) as { code: string };
        return `Custom error: ${body.code}`;
      },
    });
    await expect(stringAdapter.complete(sampleRequest)).rejects.toMatchObject({
      message: "Custom error: quota_exceeded",
      name: "AiAdapterError",
      retryable: true,
      status: 429,
    });

    const customError = new AiAdapterError("Permanent rate block", {
      retryable: false,
      status: 403,
    });
    const errorInstanceFetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(Response.json({ error: "ignored" }, { status: 429 }));
    const errorInstanceAdapter = createFetchAiAdapter("/api/ai", {
      fetch: errorInstanceFetch,
      parseError: () => customError,
    });
    await expect(errorInstanceAdapter.complete(sampleRequest)).rejects.toBe(
      customError
    );
  });

  it("falls back to readHttpErrorMessage when parseError returns undefined or empty string after reading the body", async () => {
    const undefinedFetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        Response.json({ detail: "Fallback detail" }, { status: 422 })
      );
    let readText = "";
    const undefinedAdapter = createFetchAiAdapter("/api/ai", {
      fetch: undefinedFetch,
      parseError: async (response) => {
        readText = await response.text();
      },
    });
    await expect(
      undefinedAdapter.complete(sampleRequest)
    ).rejects.toMatchObject({
      message: "AI endpoint responded with HTTP 422: Fallback detail",
      retryable: false,
      status: 422,
    });
    expect(readText).toBe('{"detail":"Fallback detail"}');

    const emptyFetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        Response.json({ title: "Fallback title" }, { status: 400 })
      );
    const emptyAdapter = createFetchAiAdapter("/api/ai", {
      fetch: emptyFetch,
      parseError: () => "   ",
    });
    await expect(emptyAdapter.complete(sampleRequest)).rejects.toMatchObject({
      message: "AI endpoint responded with HTTP 400: Fallback title",
      retryable: false,
      status: 400,
    });
  });

  it("cancels unread response streams when parseError handles an error", async () => {
    const encoder = new TextEncoder();
    let handledCancelled = false;
    const handledStream = new ReadableStream<Uint8Array>({
      cancel() {
        handledCancelled = true;
      },
      start(controller) {
        controller.enqueue(encoder.encode('{"code":"blocked"}'));
      },
    });

    const handledAdapter = createFetchAiAdapter("/api/ai", {
      fetch: vi
        .fn<FetchLike>()
        .mockResolvedValue(new Response(handledStream, { status: 403 })),
      parseError: () =>
        new AiAdapterError("Forbidden", { retryable: false, status: 403 }),
    });
    await expect(handledAdapter.complete(sampleRequest)).rejects.toMatchObject({
      message: "Forbidden",
      retryable: false,
      status: 403,
    });
    expect(handledCancelled).toBe(true);

    const parsedResponse = new Response('{"code":"quota"}', { status: 429 });
    const parsedStringAdapter = createFetchAiAdapter("/api/ai", {
      fetch: vi.fn<FetchLike>().mockResolvedValue(parsedResponse),
      parseError: async (res) => {
        const body = (await res.json()) as { code: string };
        return `  Quota: ${body.code}  `;
      },
    });
    await expect(
      parsedStringAdapter.complete(sampleRequest)
    ).rejects.toMatchObject({
      message: "Quota: quota",
      retryable: true,
      status: 429,
    });
    await expect(
      parsedResponse.body?.getReader().read()
    ).resolves.toStrictEqual({
      done: true,
      value: undefined,
    });
  });

  it("cancels unread clone on fallback and handles parseError exceptions safely", async () => {
    const encoder = new TextEncoder();
    let thrownCancelled = false;
    const thrownStream = new ReadableStream<Uint8Array>({
      cancel() {
        thrownCancelled = true;
      },
      start(controller) {
        controller.enqueue(encoder.encode('{"error":"ignored"}'));
      },
    });

    let clonedCancelSpy: ReturnType<typeof vi.spyOn> | undefined;
    const unreadFallbackAdapter = createFetchAiAdapter("/api/ai", {
      fetch: vi
        .fn<FetchLike>()
        .mockResolvedValue(
          Response.json({ detail: "Unread fallback" }, { status: 422 })
        ),
      parseError: (res) => {
        if (res.body) {
          clonedCancelSpy = vi.spyOn(res.body, "cancel");
        }
      },
    });
    await expect(
      unreadFallbackAdapter.complete(sampleRequest)
    ).rejects.toMatchObject({
      message: "AI endpoint responded with HTTP 422: Unread fallback",
      retryable: false,
      status: 422,
    });
    expect(clonedCancelSpy).toHaveBeenCalledOnce();

    const syntaxFallbackAdapter = createFetchAiAdapter("/api/ai", {
      fetch: vi
        .fn<FetchLike>()
        .mockResolvedValue(
          new Response("<html>403 Forbidden</html>", { status: 403 })
        ),
      parseError: async (res) => {
        const body = (await res.json()) as { code?: string };
        return body.code;
      },
    });
    await expect(
      syntaxFallbackAdapter.complete(sampleRequest)
    ).rejects.toMatchObject({
      message:
        "AI endpoint responded with HTTP 403: <html>403 Forbidden</html>",
      name: "AiAdapterError",
      retryable: false,
      status: 403,
    });

    const thrownError = new AiAdapterError("Explicit abort", {
      retryable: false,
      status: 401,
    });
    const thrownAdapter = createFetchAiAdapter("/api/ai", {
      fetch: vi
        .fn<FetchLike>()
        .mockResolvedValue(new Response(thrownStream, { status: 401 })),
      parseError: () => {
        throw thrownError;
      },
    });
    await expect(thrownAdapter.complete(sampleRequest)).rejects.toBe(
      thrownError
    );
    expect(thrownCancelled).toBe(true);
  });

  it("applies parseError and RFC 7807 fallback on stream() failures", async () => {
    const streamAdapter = createFetchAiAdapter("/api/ai", {
      fetch: vi
        .fn<FetchLike>()
        .mockResolvedValue(
          Response.json({ detail: "Stream rejected" }, { status: 422 })
        ),
      parseError: async (res) => {
        await res.text();
      },
    });

    const consumeStream = async () => {
      if (!streamAdapter.stream) {
        throw new Error("Expected stream method");
      }
      for await (const _event of streamAdapter.stream(sampleRequest)) {
        // Expect failure before yielding events.
      }
    };

    await expect(consumeStream()).rejects.toMatchObject({
      message: "AI endpoint responded with HTTP 422: Stream rejected",
      retryable: false,
      status: 422,
    });
  });

  it("accepts a plain fetch wrapper without runtime-specific properties", async () => {
    const adapter = createFetchAiAdapter("/api/ai", { fetch: plainFetch });
    const response = await adapter.complete(sampleRequest);

    expect(response).toStrictEqual({ text: '{"suggested":"Ok"}' });
  });

  it("exports AI_TASK_KINDS with the supported task kinds", () => {
    expect(AI_TASK_KINDS).toStrictEqual([
      "generate-email",
      "propose-edits",
      "rewrite-text",
      "extract-email-style",
      "fix-problem",
      "translate-email",
    ]);
  });
});
