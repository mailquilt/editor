import { describe, expect, it, vi } from "vitest";

import { createFetchAiAdapter } from "../src/adapter.js";
import type { AiCompletionRequest, AiStreamEvent } from "../src/adapter.js";

const sampleRequest: AiCompletionRequest = {
  schemaName: "MailQuiltRewriteText",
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
});
