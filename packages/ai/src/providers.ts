import { AiAdapterError } from "./shared.js";
import type {
  AiCompletionRequest,
  AiCompletionResponse,
  AiUsage,
} from "./shared.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const DEFAULT_ANTHROPIC_MAX_TOKENS = 4096;
const OPENAI_SCHEMA_NAME_MAX_LENGTH = 64;
const ANTHROPIC_TOOL_NAME_MAX_LENGTH = 128;
const NON_IDENTIFIER_CHARS_RE = /[^a-zA-Z0-9_-]+/gu;
const EDGE_UNDERSCORES_RE = /^_+|_+$/gu;

/** Structured output strategy for OpenAI-compatible `/chat/completions` requests. */
export type OpenAiStructuredOutputMode = "json_schema" | "json_object" | "none";

/** Options for `buildOpenAiRequest`. */
export interface OpenAiRequestOptions {
  /** Model identifier sent in the request body (for example `"gpt-4o-mini"`). */
  readonly model: string;
  /**
   * Structured output mode. Defaults to `"json_schema"` when
   * `request.jsonSchema` is an object, and `"none"` otherwise.
   */
  readonly structuredOutput?: OpenAiStructuredOutputMode | undefined;
  /**
   * Sets OpenAI's `json_schema.strict` flag. Defaults to `false` so schemas
   * with optional properties or unions work across OpenAI-compatible endpoints.
   */
  readonly strictSchema?: boolean | undefined;
  /** Optional positive finite token limit mapped to `max_tokens`. */
  readonly maxTokens?: number | undefined;
  /** Optional finite sampling temperature mapped to `temperature`. */
  readonly temperature?: number | undefined;
}

/** Chat message entry in an OpenAI-compatible `/chat/completions` request body. */
export interface OpenAiChatMessage {
  readonly role: "system" | "user";
  readonly content: string;
}

/** `response_format` field for an OpenAI-compatible `/chat/completions` request body. */
export type OpenAiResponseFormat =
  | {
      readonly type: "json_schema";
      readonly json_schema: {
        readonly name: string;
        readonly schema: Record<string, unknown>;
        readonly strict: boolean;
      };
    }
  | { readonly type: "json_object" };

/** Request body shaped for an OpenAI-compatible `/chat/completions` endpoint. */
export interface OpenAiChatCompletionRequest {
  readonly model: string;
  readonly messages: readonly OpenAiChatMessage[];
  readonly response_format?: OpenAiResponseFormat;
  readonly max_tokens?: number;
  readonly temperature?: number;
}

/** Structured output strategy for Anthropic `/v1/messages` requests. */
export type AnthropicStructuredOutputMode = "tool" | "none";

/** Options for `buildAnthropicRequest`. */
export interface AnthropicRequestOptions {
  /** Model identifier sent in the request body. */
  readonly model: string;
  /**
   * Positive finite token limit mapped to `max_tokens`. Anthropic requires
   * `max_tokens`, so this defaults to `4096` when omitted.
   */
  readonly maxTokens?: number | undefined;
  /**
   * Structured output mode. Defaults to `"tool"` when `request.jsonSchema` is
   * an object, and `"none"` otherwise.
   */
  readonly structuredOutput?: AnthropicStructuredOutputMode | undefined;
  /** Optional finite sampling temperature mapped to `temperature`. */
  readonly temperature?: number | undefined;
}

/** User message entry in an Anthropic `/v1/messages` request body. */
export interface AnthropicMessage {
  readonly role: "user";
  readonly content: string;
}

/** Tool definition emitted for Anthropic structured output. */
export interface AnthropicToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly input_schema: Record<string, unknown>;
}

/** Forced tool selection emitted for Anthropic structured output. */
export interface AnthropicToolChoice {
  readonly type: "tool";
  readonly name: string;
}

/** Request body shaped for an Anthropic `/v1/messages` endpoint. */
export interface AnthropicMessagesRequest {
  readonly model: string;
  readonly max_tokens: number;
  readonly system: string;
  readonly messages: readonly AnthropicMessage[];
  readonly tools?: readonly AnthropicToolDefinition[];
  readonly tool_choice?: AnthropicToolChoice;
  readonly temperature?: number;
}

const sanitizeIdentifier = (
  name: string,
  maxLength: number,
  fallback: string
): string => {
  const sanitized = name
    .replaceAll(NON_IDENTIFIER_CHARS_RE, "_")
    .replaceAll(EDGE_UNDERSCORES_RE, "")
    .slice(0, maxLength);
  return sanitized.length > 0 ? sanitized : fallback;
};

const normalizeMaxTokens = (value: number | undefined): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : undefined;

const normalizeTokenCount = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;

const resolveModel = (
  value: unknown,
  fallbackModel: string | undefined
): string | undefined => {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  if (typeof fallbackModel === "string" && fallbackModel.trim().length > 0) {
    return fallbackModel.trim();
  }
  return undefined;
};

const buildUsage = (
  rawInputTokens: unknown,
  rawOutputTokens: unknown
): AiUsage | undefined => {
  const inputTokens = normalizeTokenCount(rawInputTokens);
  const outputTokens = normalizeTokenCount(rawOutputTokens);
  if (inputTokens === undefined && outputTokens === undefined) {
    return undefined;
  }
  return {
    ...(inputTokens === undefined ? {} : { inputTokens }),
    ...(outputTokens === undefined ? {} : { outputTokens }),
  };
};

const buildResponseMeta = (
  rawModel: unknown,
  fallbackModel: string | undefined,
  usage: AiUsage | undefined
): Pick<AiCompletionResponse, "model" | "usage"> => {
  const model = resolveModel(rawModel, fallbackModel);
  return {
    ...(model === undefined ? {} : { model }),
    ...(usage === undefined ? {} : { usage }),
  };
};

const readOpenAiErrorMessage = (errorValue: unknown): string => {
  if (typeof errorValue === "string" && errorValue.trim().length > 0) {
    return `OpenAI API error: ${errorValue.trim()}`;
  }
  if (
    isRecord(errorValue) &&
    typeof errorValue.message === "string" &&
    errorValue.message.trim().length > 0
  ) {
    return `OpenAI API error: ${errorValue.message.trim()}`;
  }
  return "OpenAI API returned an error response.";
};

const readOpenAiContentParts = (
  content: readonly unknown[],
  messageRefusal: string | undefined
): string => {
  const textParts: string[] = [];
  let partRefusal: string | undefined;
  for (const part of content) {
    if (!isRecord(part)) {
      continue;
    }
    if (part.type === "text" && typeof part.text === "string") {
      textParts.push(part.text);
    } else if (
      partRefusal === undefined &&
      part.type === "refusal" &&
      typeof part.refusal === "string" &&
      part.refusal.trim().length > 0
    ) {
      partRefusal = part.refusal.trim();
    }
  }
  const combined = textParts.join("");
  if (combined.trim().length > 0) {
    return combined;
  }
  const refusal = partRefusal ?? messageRefusal;
  if (refusal !== undefined) {
    throw new AiAdapterError(`OpenAI refused request: ${refusal}`, {
      retryable: false,
    });
  }
  throw new AiAdapterError(
    "OpenAI response message content contained no text parts."
  );
};

const readOpenAiMessageContent = (message: Record<string, unknown>): string => {
  const messageRefusal =
    typeof message.refusal === "string" && message.refusal.trim().length > 0
      ? message.refusal.trim()
      : undefined;
  const { content } = message;

  if (typeof content === "string") {
    if (content.trim().length > 0) {
      return content;
    }
    if (messageRefusal !== undefined) {
      throw new AiAdapterError(`OpenAI refused request: ${messageRefusal}`, {
        retryable: false,
      });
    }
    throw new AiAdapterError("OpenAI response message content was empty.");
  }

  if (Array.isArray(content)) {
    return readOpenAiContentParts(content, messageRefusal);
  }

  if (messageRefusal !== undefined) {
    throw new AiAdapterError(`OpenAI refused request: ${messageRefusal}`, {
      retryable: false,
    });
  }
  if (content === null || content === undefined) {
    throw new AiAdapterError("OpenAI response message content was missing.");
  }
  throw new AiAdapterError(
    "OpenAI response message content had an unsupported format.",
    { retryable: false }
  );
};

/**
 * Builds a JSON request body for an OpenAI-compatible `/chat/completions`
 * endpoint from a Mailquilt `AiCompletionRequest`. Pure and transport-agnostic.
 */
export const buildOpenAiRequest = (
  request: AiCompletionRequest,
  options: OpenAiRequestOptions
): OpenAiChatCompletionRequest => {
  const hasSchema = isRecord(request.jsonSchema);
  const mode = options.structuredOutput ?? (hasSchema ? "json_schema" : "none");

  let responseFormat: OpenAiResponseFormat | undefined;
  if (mode === "json_schema" && hasSchema) {
    responseFormat = {
      json_schema: {
        name: sanitizeIdentifier(
          request.schemaName,
          OPENAI_SCHEMA_NAME_MAX_LENGTH,
          "response"
        ),
        schema: request.jsonSchema as Record<string, unknown>,
        strict: options.strictSchema ?? false,
      },
      type: "json_schema",
    };
  } else if (mode === "json_object") {
    responseFormat = { type: "json_object" };
  }

  const maxTokens = normalizeMaxTokens(options.maxTokens);

  return {
    ...(maxTokens === undefined ? {} : { max_tokens: maxTokens }),
    messages: [
      { content: request.systemPrompt, role: "system" },
      { content: request.userPrompt, role: "user" },
    ],
    model: options.model,
    ...(responseFormat === undefined
      ? {}
      : { response_format: responseFormat }),
    ...(typeof options.temperature === "number" &&
    Number.isFinite(options.temperature)
      ? { temperature: options.temperature }
      : {}),
  };
};

/**
 * Parses an OpenAI-compatible `/chat/completions` JSON response into a
 * Mailquilt `AiCompletionResponse`. Throws `AiAdapterError` on invalid,
 * error, refusal, or empty payloads.
 */
export const parseOpenAiResponse = (
  payload: unknown,
  fallbackModel?: string
): AiCompletionResponse => {
  if (!isRecord(payload)) {
    throw new AiAdapterError("OpenAI response payload must be a JSON object.", {
      retryable: false,
    });
  }
  if (payload.error !== undefined && payload.error !== null) {
    throw new AiAdapterError(readOpenAiErrorMessage(payload.error), {
      retryable: false,
    });
  }
  if (!Array.isArray(payload.choices) || payload.choices.length === 0) {
    throw new AiAdapterError(
      "OpenAI response payload did not include any choices.",
      { retryable: false }
    );
  }
  const [firstChoice] = payload.choices;
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
    throw new AiAdapterError(
      "OpenAI response choice did not include a valid message object.",
      { retryable: false }
    );
  }

  const text = readOpenAiMessageContent(firstChoice.message);
  const usage = isRecord(payload.usage)
    ? buildUsage(payload.usage.prompt_tokens, payload.usage.completion_tokens)
    : undefined;
  return {
    ...buildResponseMeta(payload.model, fallbackModel, usage),
    text,
  };
};

/**
 * Builds a JSON request body for an Anthropic `/v1/messages` endpoint from a
 * Mailquilt `AiCompletionRequest`. Pure and transport-agnostic.
 */
export const buildAnthropicRequest = (
  request: AiCompletionRequest,
  options: AnthropicRequestOptions
): AnthropicMessagesRequest => {
  const hasSchema =
    isRecord(request.jsonSchema) && request.jsonSchema.type === "object";
  const mode = options.structuredOutput ?? (hasSchema ? "tool" : "none");
  const maxTokens =
    normalizeMaxTokens(options.maxTokens) ?? DEFAULT_ANTHROPIC_MAX_TOKENS;

  const toolFields =
    mode === "tool" && hasSchema
      ? (() => {
          const toolName = sanitizeIdentifier(
            request.schemaName,
            ANTHROPIC_TOOL_NAME_MAX_LENGTH,
            "submit_result"
          );
          const schemaLabel =
            request.schemaName.trim().length > 0
              ? request.schemaName.trim()
              : toolName;
          return {
            tool_choice: { name: toolName, type: "tool" as const },
            tools: [
              {
                description: `Return structured output matching the ${schemaLabel} schema.`,
                input_schema: request.jsonSchema as Record<string, unknown>,
                name: toolName,
              },
            ],
          };
        })()
      : {};

  return {
    max_tokens: maxTokens,
    messages: [{ content: request.userPrompt, role: "user" }],
    model: options.model,
    system: request.systemPrompt,
    ...(typeof options.temperature === "number" &&
    Number.isFinite(options.temperature)
      ? { temperature: options.temperature }
      : {}),
    ...toolFields,
  };
};

const throwAnthropicApiError = (errorField: unknown): never => {
  const errorType =
    isRecord(errorField) && typeof errorField.type === "string"
      ? errorField.type
      : undefined;
  const retryable =
    errorType === "overloaded_error" ||
    errorType === "rate_limit_error" ||
    errorType === "api_error";
  const message =
    isRecord(errorField) &&
    typeof errorField.message === "string" &&
    errorField.message.trim().length > 0
      ? `Anthropic API error: ${errorField.message.trim()}`
      : "Anthropic API returned an error response.";
  throw new AiAdapterError(message, { retryable });
};

/**
 * Parses an Anthropic `/v1/messages` JSON response into a Mailquilt
 * `AiCompletionResponse`. Prefers `tool_use` blocks when present and falls back
 * to concatenating `text` blocks. Throws `AiAdapterError` on invalid, error, or
 * empty payloads.
 */
export const parseAnthropicResponse = (
  payload: unknown,
  fallbackModel?: string
): AiCompletionResponse => {
  if (!isRecord(payload)) {
    throw new AiAdapterError(
      "Anthropic response payload must be a JSON object.",
      { retryable: false }
    );
  }
  if (payload.type === "error") {
    throwAnthropicApiError(payload.error);
  }
  if (!Array.isArray(payload.content)) {
    throw new AiAdapterError(
      "Anthropic response payload did not include a content array.",
      { retryable: false }
    );
  }

  const usage = isRecord(payload.usage)
    ? buildUsage(payload.usage.input_tokens, payload.usage.output_tokens)
    : undefined;
  const meta = buildResponseMeta(payload.model, fallbackModel, usage);

  const textParts: string[] = [];
  for (const block of payload.content) {
    if (!isRecord(block)) {
      continue;
    }
    if (
      block.type === "tool_use" &&
      Object.hasOwn(block, "input") &&
      block.input !== undefined
    ) {
      const serialized = JSON.stringify(block.input);
      if (serialized === undefined) {
        throw new AiAdapterError(
          "Anthropic tool_use block input could not be serialized as JSON.",
          { retryable: false }
        );
      }
      return {
        ...meta,
        json: block.input,
        text: serialized,
      };
    }
    if (block.type === "text" && typeof block.text === "string") {
      textParts.push(block.text);
    }
  }

  const combined = textParts.join("");
  if (payload.stop_reason === "refusal") {
    const reason = combined.trim();
    throw new AiAdapterError(
      reason.length > 0
        ? `Anthropic refused request: ${reason}`
        : "Anthropic refused request.",
      { retryable: false }
    );
  }
  if (combined.trim().length === 0) {
    throw new AiAdapterError(
      "Anthropic response contained no usable text or tool_use content."
    );
  }
  return {
    ...meta,
    text: combined,
  };
};
