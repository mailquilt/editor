import { describe, expect, it } from "vitest";

import { AiAdapterError } from "../src/adapter.js";
import type { AiCompletionRequest } from "../src/adapter.js";
import {
  buildAnthropicRequest,
  buildOpenAiRequest,
  parseAnthropicResponse,
  parseOpenAiResponse,
} from "../src/providers.js";

const schemaRequest: AiCompletionRequest = {
  jsonSchema: {
    additionalProperties: false,
    properties: { suggested: { type: "string" } },
    required: ["suggested"],
    type: "object",
  },
  schemaName: "MailquiltRewriteText",
  systemPrompt: "Return JSON only.",
  task: "rewrite-text",
  userPrompt: "Shorten this sentence.",
};

const plainRequest: AiCompletionRequest = {
  schemaName: "MailquiltRewriteText",
  systemPrompt: "Return JSON only.",
  task: "rewrite-text",
  userPrompt: "Shorten this sentence.",
};

describe(buildOpenAiRequest, () => {
  it("defaults to json_schema with strict: false when jsonSchema is provided", () => {
    const body = buildOpenAiRequest(schemaRequest, { model: "gpt-test" });

    expect(body).toStrictEqual({
      messages: [
        { content: "Return JSON only.", role: "system" },
        { content: "Shorten this sentence.", role: "user" },
      ],
      model: "gpt-test",
      response_format: {
        json_schema: {
          name: "MailquiltRewriteText",
          schema: schemaRequest.jsonSchema,
          strict: false,
        },
        type: "json_schema",
      },
    });
  });

  it("supports strictSchema, maxTokens, and temperature when valid", () => {
    const body = buildOpenAiRequest(schemaRequest, {
      maxTokens: 1024,
      model: "gpt-test",
      strictSchema: true,
      temperature: 0,
    });

    expect(body).toStrictEqual({
      max_tokens: 1024,
      messages: [
        { content: "Return JSON only.", role: "system" },
        { content: "Shorten this sentence.", role: "user" },
      ],
      model: "gpt-test",
      response_format: {
        json_schema: {
          name: "MailquiltRewriteText",
          schema: schemaRequest.jsonSchema,
          strict: true,
        },
        type: "json_schema",
      },
      temperature: 0,
    });
  });

  it("sanitizes invalid characters and length in json_schema.name", () => {
    const body = buildOpenAiRequest(
      {
        ...schemaRequest,
        schemaName: `  !!${"my schema/v1".repeat(8)}!!  `,
      },
      { model: "gpt-test" }
    );

    expect(body.response_format).toMatchObject({
      json_schema: {
        name: expect.stringMatching(/^[a-zA-Z0-9_-]{1,64}$/u),
      },
      type: "json_schema",
    });
  });

  it("omits response_format when jsonSchema is missing even if json_schema mode is requested", () => {
    const body = buildOpenAiRequest(plainRequest, {
      maxTokens: 0,
      model: "gpt-test",
      structuredOutput: "json_schema",
      temperature: Number.NaN,
    });

    expect(body).toStrictEqual({
      messages: [
        { content: "Return JSON only.", role: "system" },
        { content: "Shorten this sentence.", role: "user" },
      ],
      model: "gpt-test",
    });
  });

  it("supports explicit json_object and none structuredOutput modes", () => {
    expect(
      buildOpenAiRequest(plainRequest, {
        model: "gpt-test",
        structuredOutput: "json_object",
      }).response_format
    ).toStrictEqual({ type: "json_object" });

    expect(
      buildOpenAiRequest(schemaRequest, {
        model: "gpt-test",
        structuredOutput: "none",
      })
    ).not.toHaveProperty("response_format");
  });
});

describe(parseOpenAiResponse, () => {
  it("parses plain string content, model, and normalized usage", () => {
    const response = parseOpenAiResponse({
      choices: [
        {
          message: {
            content: '{"suggested":"Shorter copy."}',
          },
        },
      ],
      model: "gpt-test-2026",
      usage: { completion_tokens: 14, prompt_tokens: 42 },
    });

    expect(response).toStrictEqual({
      model: "gpt-test-2026",
      text: '{"suggested":"Shorter copy."}',
      usage: { inputTokens: 42, outputTokens: 14 },
    });
  });

  it("concatenates text content parts, falls back to fallbackModel, and filters invalid usage counts", () => {
    const response = parseOpenAiResponse(
      {
        choices: [
          {
            message: {
              content: [
                { text: '{"suggested":', type: "text" },
                { type: "other" },
                { text: '"Part two"}', type: "text" },
              ],
            },
          },
        ],
        model: "   ",
        usage: { completion_tokens: -1, prompt_tokens: 19 },
      },
      "fallback-model"
    );

    expect(response).toStrictEqual({
      model: "fallback-model",
      text: '{"suggested":"Part two"}',
      usage: { inputTokens: 19 },
    });
  });

  it("throws non-retryable AiAdapterError on API error payloads", () => {
    let caughtError: unknown;
    try {
      parseOpenAiResponse({
        error: { message: "Model not found" },
      });
    } catch (error) {
      caughtError = error;
    }
    expect(caughtError).toBeInstanceOf(AiAdapterError);
    expect((caughtError as AiAdapterError).message).toBe(
      "OpenAI API error: Model not found"
    );
    expect((caughtError as AiAdapterError).retryable).toBe(false);
  });

  it("throws non-retryable AiAdapterError on refusals", () => {
    let refusalError: unknown;
    try {
      parseOpenAiResponse({
        choices: [
          {
            message: {
              content: null,
              refusal: "Cannot fulfill this request.",
            },
          },
        ],
      });
    } catch (error) {
      refusalError = error;
    }
    expect(refusalError).toBeInstanceOf(AiAdapterError);
    expect((refusalError as AiAdapterError).message).toContain(
      "Cannot fulfill this request."
    );
    expect((refusalError as AiAdapterError).retryable).toBe(false);
  });

  it.each([
    ["non-object payload", null, false],
    ["missing choices", {}, false],
    ["empty choices", { choices: [] }, false],
    ["missing message", { choices: [{}] }, false],
    [
      "empty string content",
      { choices: [{ message: { content: "   " } }] },
      true,
    ],
    ["missing content", { choices: [{ message: { content: null } }] }, true],
    [
      "content array without text",
      { choices: [{ message: { content: [{ type: "image_url" }] } }] },
      true,
    ],
    [
      "unsupported content type",
      { choices: [{ message: { content: 123 } }] },
      false,
    ],
  ])("throws AiAdapterError on %s", (_label, payload, retryable) => {
    let caught: unknown;
    try {
      parseOpenAiResponse(payload);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiAdapterError);
    expect((caught as AiAdapterError).retryable).toBe(retryable);
  });
});

describe(buildAnthropicRequest, () => {
  it("defaults to forced tool output and max_tokens 4096 when jsonSchema is provided", () => {
    const body = buildAnthropicRequest(schemaRequest, {
      model: "sonnet-test",
    });

    expect(body).toStrictEqual({
      max_tokens: 4096,
      messages: [{ content: "Shorten this sentence.", role: "user" }],
      model: "sonnet-test",
      system: "Return JSON only.",
      tool_choice: { name: "MailquiltRewriteText", type: "tool" },
      tools: [
        {
          description:
            "Return structured output matching the MailquiltRewriteText schema.",
          input_schema: schemaRequest.jsonSchema,
          name: "MailquiltRewriteText",
        },
      ],
    });
  });

  it("respects custom maxTokens, temperature, and tool-name sanitization", () => {
    const body = buildAnthropicRequest(
      {
        ...schemaRequest,
        schemaName: "Mailquilt: Rewrite/Text v1!",
      },
      {
        maxTokens: 2048,
        model: "sonnet-test",
        temperature: 0.2,
      }
    );

    expect(body.max_tokens).toBe(2048);
    expect(body.temperature).toBe(0.2);
    expect(body.tool_choice).toStrictEqual({
      name: "Mailquilt_Rewrite_Text_v1",
      type: "tool",
    });
    expect(body.tools?.[0]?.name).toBe("Mailquilt_Rewrite_Text_v1");
  });

  it("falls back to a valid tool name when schemaName has no allowed characters", () => {
    const body = buildAnthropicRequest(
      { ...schemaRequest, schemaName: "!!!" },
      { model: "sonnet-test" }
    );

    expect(body.tool_choice).toStrictEqual({
      name: "submit_result",
      type: "tool",
    });
  });

  it("omits tools and tool_choice when structuredOutput is none or jsonSchema is omitted", () => {
    const noToolsByOption = buildAnthropicRequest(schemaRequest, {
      maxTokens: -5,
      model: "sonnet-test",
      structuredOutput: "none",
      temperature: Number.POSITIVE_INFINITY,
    });

    expect(noToolsByOption).toStrictEqual({
      max_tokens: 4096,
      messages: [{ content: "Shorten this sentence.", role: "user" }],
      model: "sonnet-test",
      system: "Return JSON only.",
    });

    const noToolsByMissingSchema = buildAnthropicRequest(plainRequest, {
      model: "sonnet-test",
      structuredOutput: "tool",
    });

    expect(noToolsByMissingSchema).not.toHaveProperty("tools");
    expect(noToolsByMissingSchema).not.toHaveProperty("tool_choice");
  });
});

describe(parseAnthropicResponse, () => {
  it("prefers tool_use block input and returns both json and serialized text with usage", () => {
    const input = { suggested: "Tighter copy." };
    const response = parseAnthropicResponse({
      content: [
        { text: "Thinking through the edit.", type: "text" },
        {
          id: "toolu_1",
          input,
          name: "MailquiltRewriteText",
          type: "tool_use",
        },
      ],
      model: "sonnet-test-2026",
      usage: { input_tokens: 55, output_tokens: 18 },
    });

    expect(response).toStrictEqual({
      json: input,
      model: "sonnet-test-2026",
      text: JSON.stringify(input),
      usage: { inputTokens: 55, outputTokens: 18 },
    });
  });

  it("concatenates text blocks and uses fallbackModel when model is absent", () => {
    const response = parseAnthropicResponse(
      {
        content: [
          { type: "thinking" },
          { text: '{"suggested":', type: "text" },
          { text: '"Concatenated"}', type: "text" },
        ],
        usage: { input_tokens: 30, output_tokens: Number.NaN },
      },
      "fallback-anthropic"
    );

    expect(response).toStrictEqual({
      model: "fallback-anthropic",
      text: '{"suggested":"Concatenated"}',
      usage: { inputTokens: 30 },
    });
  });

  it("classifies Anthropic error payload retryability accurately", () => {
    let overloaded: unknown;
    try {
      parseAnthropicResponse({
        error: { message: "Overloaded", type: "overloaded_error" },
        type: "error",
      });
    } catch (error) {
      overloaded = error;
    }

    let invalidRequest: unknown;
    try {
      parseAnthropicResponse({
        error: { message: "Invalid API key", type: "authentication_error" },
        type: "error",
      });
    } catch (error) {
      invalidRequest = error;
    }

    expect(overloaded).toBeInstanceOf(AiAdapterError);
    expect((overloaded as AiAdapterError).message).toBe(
      "Anthropic API error: Overloaded"
    );
    expect((overloaded as AiAdapterError).retryable).toBe(true);
    expect(invalidRequest).toBeInstanceOf(AiAdapterError);
    expect((invalidRequest as AiAdapterError).retryable).toBe(false);
  });

  it("throws non-retryable AiAdapterError on Anthropic stop_reason refusal and normalizes maxTokens/object schemas", () => {
    const flooredOpenAi = buildOpenAiRequest(schemaRequest, {
      maxTokens: 1024.7,
      model: "gpt-4o-mini",
    });
    const subOneOpenAi = buildOpenAiRequest(schemaRequest, {
      maxTokens: 0.5,
      model: "gpt-4o-mini",
    });
    const nonObjectAnthropic = buildAnthropicRequest(
      { ...schemaRequest, jsonSchema: { type: "array" } },
      { maxTokens: 512.9, model: "claude-sonnet" }
    );

    let refusalErr: unknown;
    try {
      parseAnthropicResponse({
        content: [{ text: "Cannot assist with that", type: "text" }],
        stop_reason: "refusal",
      });
    } catch (error) {
      refusalErr = error;
    }

    expect({
      flooredMax: flooredOpenAi.max_tokens,
      nonObjectHasTools: "tools" in nonObjectAnthropic,
      nonObjectMax: nonObjectAnthropic.max_tokens,
      refusalMessage: (refusalErr as AiAdapterError).message,
      refusalRetryable: (refusalErr as AiAdapterError).retryable,
      subOneHasMax: "max_tokens" in subOneOpenAi,
    }).toStrictEqual({
      flooredMax: 1024,
      nonObjectHasTools: false,
      nonObjectMax: 512,
      refusalMessage: "Anthropic refused request: Cannot assist with that",
      refusalRetryable: false,
      subOneHasMax: false,
    });
  });

  it.each([
    ["non-object payload", "oops", false],
    ["missing content array", {}, false],
    ["empty content array", { content: [] }, true],
    [
      "whitespace-only text block",
      { content: [{ text: "  ", type: "text" }] },
      true,
    ],
    [
      "tool_use without input",
      { content: [{ name: "t", type: "tool_use" }] },
      true,
    ],
  ])("throws AiAdapterError on %s", (_label, payload, retryable) => {
    let caught: unknown;
    try {
      parseAnthropicResponse(payload);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiAdapterError);
    expect((caught as AiAdapterError).retryable).toBe(retryable);
  });
});
