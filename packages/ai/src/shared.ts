/** Supported AI task kinds sent to the Host app's BYO model adapter. */
export const AI_TASK_KINDS = [
  "generate-email",
  "propose-edits",
  "rewrite-text",
  "extract-email-style",
  "fix-problem",
  "translate-email",
] as const;

/** The AI task kind sent to the Host app's BYO model adapter. */
export type AiTaskKind = (typeof AI_TASK_KINDS)[number];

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

/**
 * Error thrown by `createFetchAiAdapter()` (or custom `AiAdapter`s) when an
 * HTTP or transport failure occurs. Carries `status` and `retryable` so
 * `createAiClient()` does not retry non-retryable client/auth failures (such as
 * HTTP `400`, `401`, `403`, `404`, or `422`).
 */
export class AiAdapterError extends Error {
  /** HTTP status code returned by the endpoint, when applicable. */
  readonly status?: number | undefined;
  /** Whether `createAiClient()` should retry this error (defaults to `true` for 408, 429, and 5xx). */
  readonly retryable: boolean;

  constructor(
    message: string,
    options?: ErrorOptions & {
      status?: number | undefined;
      retryable?: boolean | undefined;
    }
  ) {
    super(
      message,
      options?.cause === undefined ? undefined : { cause: options.cause }
    );
    this.name = "AiAdapterError";
    if (options?.status !== undefined) {
      this.status = options.status;
    }
    this.retryable =
      options?.retryable ??
      (options?.status === undefined
        ? true
        : options.status === 408 ||
          options.status === 429 ||
          options.status >= 500);
  }
}
