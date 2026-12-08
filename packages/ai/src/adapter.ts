import { isRecord } from "./inspect.js";

/** The AI task kind sent to the Host app's BYO model adapter. */
export type AiTaskKind =
  | "generate-email"
  | "propose-edits"
  | "rewrite-text"
  | "extract-email-style"
  | "fix-problem"
  | "translate-email";

/** Structured completion request handed to an `AiAdapter`. */
export interface AiCompletionRequest {
  readonly task: AiTaskKind;
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly schemaName: string;
  readonly jsonSchema?: unknown;
  readonly context?: Record<string, unknown>;
}

/** Optional token usage reported by the Host app's model endpoint. */
export interface AiUsage {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
}

/** Completion response returned by an `AiAdapter`. */
export interface AiCompletionResponse {
  /** Model output text (raw JSON or fenced JSON block). */
  readonly text: string;
  /** Optional pre-parsed structured JSON if the adapter already parsed it. */
  readonly json?: unknown;
  /** Optional model identifier returned by the Host app's endpoint. */
  readonly model?: string;
  /** Optional token usage metadata. */
  readonly usage?: AiUsage;
}

/** Event emitted by an `AiAdapter.stream` implementation. */
export type AiStreamEvent =
  | { readonly type: "delta"; readonly text: string }
  | { readonly type: "done"; readonly response: AiCompletionResponse }
  | { readonly type: "error"; readonly message: string };

/** Per-call options passed to `AiAdapter.complete` and `AiAdapter.stream`. */
export interface AiAdapterCallOptions {
  readonly signal?: AbortSignal;
}

/**
 * Provider-agnostic BYO AI adapter supplied by the Host app. Mail Quilt stores
 * no API keys and depends on no vendor SDKs; the Host app proxies requests
 * through its own backend or local model runner.
 */
export interface AiAdapter {
  readonly complete: (
    request: AiCompletionRequest,
    options?: AiAdapterCallOptions
  ) => Promise<AiCompletionResponse>;
  readonly stream?: (
    request: AiCompletionRequest,
    options?: AiAdapterCallOptions
  ) => AsyncIterable<AiStreamEvent>;
}

/** Options for `createFetchAiAdapter`. */
export interface FetchAiAdapterOptions {
  /** Static headers or an async header factory (for example, CSRF or session headers). */
  readonly headers?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);
  /** Fetch credentials policy (for example, `"same-origin"` or `"include"`). */
  readonly credentials?: RequestCredentials;
  /** Custom `fetch` implementation for tests or edge runtimes. */
  readonly fetch?: typeof fetch;
}

const resolveHeaders = async (
  headers: FetchAiAdapterOptions["headers"]
): Promise<Record<string, string>> => {
  if (!headers) {
    return {};
  }
  return typeof headers === "function" ? await headers() : { ...headers };
};

const parseUsage = (value: unknown): AiUsage | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }
  const inputTokens =
    typeof value.inputTokens === "number" ? value.inputTokens : undefined;
  const outputTokens =
    typeof value.outputTokens === "number" ? value.outputTokens : undefined;
  if (inputTokens === undefined && outputTokens === undefined) {
    return undefined;
  }
  return {
    ...(inputTokens === undefined ? {} : { inputTokens }),
    ...(outputTokens === undefined ? {} : { outputTokens }),
  };
};

const normalizeJsonResponse = (payload: unknown): AiCompletionResponse => {
  if (typeof payload === "string") {
    return { text: payload };
  }
  if (!isRecord(payload)) {
    return { json: payload, text: JSON.stringify(payload) };
  }

  const model = typeof payload.model === "string" ? payload.model : undefined;
  const usage = parseUsage(payload.usage);
  const meta = {
    ...(model === undefined ? {} : { model }),
    ...(usage === undefined ? {} : { usage }),
  };

  if (typeof payload.text === "string") {
    return {
      ...meta,
      ...(Object.hasOwn(payload, "json") ? { json: payload.json } : {}),
      text: payload.text,
    };
  }
  if (Object.hasOwn(payload, "json") && payload.json !== undefined) {
    return {
      ...meta,
      json: payload.json,
      text: JSON.stringify(payload.json),
    };
  }
  if (typeof payload.content === "string") {
    return { ...meta, text: payload.content };
  }
  if (typeof payload.output === "string") {
    return { ...meta, text: payload.output };
  }

  // Treat any other JSON object as a direct structured payload from the proxy.
  return {
    ...meta,
    json: payload,
    text: JSON.stringify(payload),
  };
};

const readHttpErrorMessage = async (response: Response): Promise<string> => {
  const statusSummary = `${response.status}${response.statusText ? ` ${response.statusText}` : ""}`;
  try {
    const raw = await response.text();
    const text = raw.trim();
    if (!text) {
      return `AI endpoint responded with HTTP ${statusSummary}`;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      if (isRecord(parsed)) {
        if (typeof parsed.error === "string" && parsed.error.length > 0) {
          return `AI endpoint responded with HTTP ${statusSummary}: ${parsed.error}`;
        }
        if (
          isRecord(parsed.error) &&
          typeof parsed.error.message === "string" &&
          parsed.error.message.length > 0
        ) {
          return `AI endpoint responded with HTTP ${statusSummary}: ${parsed.error.message}`;
        }
        if (typeof parsed.message === "string" && parsed.message.length > 0) {
          return `AI endpoint responded with HTTP ${statusSummary}: ${parsed.message}`;
        }
      }
    } catch {
      // Plain text error body.
    }
    return `AI endpoint responded with HTTP ${statusSummary}: ${text}`;
  } catch {
    return `AI endpoint responded with HTTP ${statusSummary}`;
  }
};

const parseSseDataPayload = (
  data: string,
  accumulated: string
):
  | { readonly kind: "ignore" }
  | { readonly kind: "sentinel-done" }
  | { readonly kind: "event"; readonly event: AiStreamEvent } => {
  const trimmed = data.trim();
  if (trimmed === "") {
    return { kind: "ignore" };
  }
  if (trimmed === "[DONE]") {
    return { kind: "sentinel-done" };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (isRecord(parsed)) {
      if (parsed.type === "delta" && typeof parsed.text === "string") {
        return {
          event: { text: parsed.text, type: "delta" },
          kind: "event",
        };
      }
      if (parsed.type === "done") {
        const response = isRecord(parsed.response)
          ? normalizeJsonResponse(parsed.response)
          : normalizeJsonResponse(
              typeof parsed.text === "string" || Object.hasOwn(parsed, "json")
                ? parsed
                : { text: accumulated }
            );
        return { event: { response, type: "done" }, kind: "event" };
      }
      if (parsed.type === "error") {
        const message =
          typeof parsed.message === "string"
            ? parsed.message
            : "AI stream reported an error";
        return { event: { message, type: "error" }, kind: "event" };
      }
      if (typeof parsed.delta === "string") {
        return {
          event: { text: parsed.delta, type: "delta" },
          kind: "event",
        };
      }
      if (typeof parsed.text === "string") {
        return {
          event: { text: parsed.text, type: "delta" },
          kind: "event",
        };
      }
    }
  } catch {
    // Non-JSON SSE data line; treat as a plain text delta.
  }
  return { event: { text: data, type: "delta" }, kind: "event" };
};

const extractSseFrames = (
  buffer: string
): { readonly frames: string[]; readonly rest: string } => {
  const normalized = buffer.replaceAll("\r\n", "\n");
  const parts = normalized.split("\n\n");
  const rest = parts.pop() ?? "";
  return { frames: parts, rest };
};

const frameDataLines = (frame: string): string | undefined => {
  const dataLines: string[] = [];
  for (const line of frame.split("\n")) {
    if (line.startsWith(":") || line.trim() === "") {
      continue;
    }
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).replace(/^ /u, ""));
    }
  }
  return dataLines.length > 0 ? dataLines.join("\n") : undefined;
};

const streamChunks = (
  reader: ReadableStreamDefaultReader<Uint8Array>
): AsyncIterable<Uint8Array> => ({
  [Symbol.asyncIterator]: () => ({
    next: async () => {
      const result = await reader.read();
      return result.done
        ? { done: true, value: undefined }
        : { done: false, value: result.value };
    },
  }),
});

const iterateSseResponse = async function* iterateSseResponse(
  response: Response,
  signal?: AbortSignal
): AsyncIterable<AiStreamEvent> {
  if (!response.body) {
    yield { response: { text: "" }, type: "done" };
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let emittedDone = false;

  const abortListener = () => {
    reader.cancel().catch(() => {
      // Ignore cancellation errors on an already closed stream.
    });
  };
  signal?.addEventListener("abort", abortListener, { once: true });

  try {
    for await (const value of streamChunks(reader)) {
      buffer += decoder.decode(value, { stream: true });
      const { frames, rest } = extractSseFrames(buffer);
      buffer = rest;

      for (const frame of frames) {
        const data = frameDataLines(frame);
        if (data === undefined) {
          continue;
        }
        const parsed = parseSseDataPayload(data, accumulated);
        if (parsed.kind === "ignore") {
          continue;
        }
        if (parsed.kind === "sentinel-done") {
          emittedDone = true;
          yield { response: { text: accumulated }, type: "done" };
          return;
        }
        if (parsed.event.type === "delta") {
          accumulated += parsed.event.text;
          yield parsed.event;
        } else if (parsed.event.type === "done") {
          emittedDone = true;
          yield parsed.event;
          return;
        } else {
          yield parsed.event;
          return;
        }
      }
    }

    buffer += decoder.decode();
    const trailing = frameDataLines(buffer.replaceAll("\r\n", "\n"));
    if (trailing !== undefined) {
      const parsed = parseSseDataPayload(trailing, accumulated);
      if (parsed.kind === "event") {
        if (parsed.event.type === "delta") {
          accumulated += parsed.event.text;
          yield parsed.event;
        } else if (parsed.event.type === "done") {
          emittedDone = true;
          yield parsed.event;
          return;
        } else {
          yield parsed.event;
          return;
        }
      }
    }

    if (!emittedDone) {
      yield { response: { text: accumulated }, type: "done" };
    }
  } finally {
    signal?.removeEventListener("abort", abortListener);
    reader.releaseLock();
  }
};

const isEventStream = (response: Response): boolean =>
  (response.headers.get("content-type") ?? "")
    .toLowerCase()
    .includes("text/event-stream");

const parseNonStreamResponse = async (
  response: Response
): Promise<AiCompletionResponse> => {
  const contentType = (
    response.headers.get("content-type") ?? ""
  ).toLowerCase();
  const rawText = await response.text();
  if (contentType.includes("application/json")) {
    const parsed: unknown = JSON.parse(rawText);
    return normalizeJsonResponse(parsed);
  }
  const trimmed = rawText.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return normalizeJsonResponse(parsed);
    } catch {
      // Fall through to plain text response.
    }
  }
  return { text: rawText };
};

/**
 * Creates a lightweight `AiAdapter` backed by `fetch` for a Host app's own
 * JSON or `text/event-stream` SSE proxy endpoint. Never stores or requests
 * provider API keys in browser code.
 */
export const createFetchAiAdapter = (
  url: string,
  options: FetchAiAdapterOptions = {}
): AiAdapter => {
  const fetchImpl = options.fetch ?? globalThis.fetch;

  const postRequest = async (
    body: Record<string, unknown>,
    accept: string,
    callOptions?: AiAdapterCallOptions
  ): Promise<Response> => {
    const customHeaders = await resolveHeaders(options.headers);
    const response = await fetchImpl(url, {
      body: JSON.stringify(body),
      ...(options.credentials === undefined
        ? {}
        : { credentials: options.credentials }),
      headers: {
        accept,
        "content-type": "application/json",
        ...customHeaders,
      },
      method: "POST",
      ...(callOptions?.signal === undefined
        ? {}
        : { signal: callOptions.signal }),
    });

    if (!response.ok) {
      throw new Error(await readHttpErrorMessage(response));
    }
    return response;
  };

  return {
    complete: async (request, callOptions) => {
      const response = await postRequest(
        { ...request },
        "application/json, text/event-stream",
        callOptions
      );
      if (isEventStream(response)) {
        let accumulated = "";
        let finalResponse: AiCompletionResponse | undefined;
        for await (const event of iterateSseResponse(
          response,
          callOptions?.signal
        )) {
          if (event.type === "delta") {
            accumulated += event.text;
          } else if (event.type === "done") {
            finalResponse = event.response;
          } else if (event.type === "error") {
            throw new Error(event.message);
          }
        }
        return finalResponse ?? { text: accumulated };
      }
      return await parseNonStreamResponse(response);
    },

    async *stream(request, callOptions) {
      const response = await postRequest(
        { ...request, stream: true },
        "text/event-stream, application/json",
        callOptions
      );
      if (isEventStream(response)) {
        yield* iterateSseResponse(response, callOptions?.signal);
        return;
      }
      const parsed = await parseNonStreamResponse(response);
      if (parsed.text.length > 0) {
        yield { text: parsed.text, type: "delta" };
      }
      yield { response: parsed, type: "done" };
    },
  };
};
