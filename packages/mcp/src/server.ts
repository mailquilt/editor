import type { CustomBlockDefinition } from "@mailquilt/core";

import packageJson from "../package.json" with { type: "json" };
import { dispatchTool, getToolDefinitions } from "./tools.js";
import type { McpToolDefinition, McpToolResult, ToolContext } from "./tools.js";
import { canonicalizeRoot } from "./workspace.js";

/** Minimal readable stream shape accepted by `McpServer.startStdio()` and `startMcpStdioServer()`. */
export type McpInputStream = AsyncIterable<Uint8Array | string>;

/** Minimal writable stream shape accepted by `McpServer.startStdio()` and `startMcpStdioServer()`. */
export interface McpOutputStream {
  readonly write: (chunk: string) => unknown;
}

const SUPPORTED_PROTOCOL_VERSIONS = [
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

const DEFAULT_PROTOCOL_VERSION = "2025-11-25";

const JSON_RPC_PARSE_ERROR = -32_700;
const JSON_RPC_INVALID_REQUEST = -32_600;
const JSON_RPC_METHOD_NOT_FOUND = -32_601;
const JSON_RPC_INVALID_PARAMS = -32_602;
const JSON_RPC_INTERNAL_ERROR = -32_603;

type JsonRpcId = string | number | null;

export interface JsonRpcSuccess {
  readonly jsonrpc: "2.0";
  readonly id: JsonRpcId;
  readonly result: unknown;
}

export interface JsonRpcFailure {
  readonly jsonrpc: "2.0";
  readonly id: JsonRpcId;
  readonly error: {
    readonly code: number;
    readonly message: string;
  };
}

export type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

export interface McpServerOptions {
  /** Workspace root directory; all file reads/writes are restricted inside it. */
  readonly root?: string | undefined;
  /** Optional active `mailquilt dev` preview URL (overrides MAILQUILT_DEV_URL). */
  readonly devUrl?: string | undefined;
  /** Optional Custom Block definitions registered for validation, rendering, and checks. */
  readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
}

/** Running Mailquilt MCP server instance scoped to a canonicalized workspace root. */
export interface McpServer {
  /** Canonicalized absolute workspace root directory; all file access is confined inside it. */
  readonly root: string;
  /** Returns all 9 MCP tool definitions with live schemas (including any registered `customBlocks`). */
  readonly listTools: () => readonly McpToolDefinition[];
  /**
   * Executes an MCP tool by name with JSON arguments.
   *
   * @throws {Error} If `name` is not a known tool.
   */
  readonly callTool: (
    name: string,
    args?: Record<string, unknown>
  ) => Promise<McpToolResult>;
  /** Processes a single JSON-RPC 2.0 request or batch and returns response(s), or `null` for notifications. */
  readonly handleJsonRpcMessage: (
    message: unknown
  ) => Promise<JsonRpcResponse | readonly JsonRpcResponse[] | null>;
  /** Parses and dispatches one newline-delimited JSON-RPC line from stdio. */
  readonly handleLine: (line: string) => Promise<string | null>;
  /** Connects the server to `input` (default `process.stdin`) and `output` (default `process.stdout`). */
  readonly startStdio: (
    input?: McpInputStream,
    output?: McpOutputStream
  ) => Promise<void>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isValidId = (value: unknown): value is JsonRpcId =>
  value === null ||
  typeof value === "string" ||
  (typeof value === "number" && Number.isFinite(value));

const success = (id: JsonRpcId, result: unknown): JsonRpcSuccess => ({
  id,
  jsonrpc: "2.0",
  result,
});

const failure = (
  id: JsonRpcId,
  code: number,
  message: string
): JsonRpcFailure => ({
  error: { code, message },
  id,
  jsonrpc: "2.0",
});

const negotiateProtocolVersion = (requested: unknown): string => {
  if (
    typeof requested === "string" &&
    (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
  ) {
    return requested;
  }
  return DEFAULT_PROTOCOL_VERSION;
};

const handleMethod = async (
  context: ToolContext,
  id: JsonRpcId,
  method: string,
  params: unknown
): Promise<JsonRpcResponse> => {
  switch (method) {
    case "initialize": {
      const requestedVersion = isRecord(params)
        ? params.protocolVersion
        : undefined;
      return success(id, {
        capabilities: {
          tools: { listChanged: false },
        },
        instructions:
          "Use list_block_types to inspect live Mailquilt Block types, Row layouts, and JSON Schemas. All file operations are restricted to the configured workspace root and validated through loadDocument().",
        protocolVersion: negotiateProtocolVersion(requestedVersion),
        serverInfo: {
          name: packageJson.name,
          version: packageJson.version,
        },
      });
    }
    case "ping": {
      return success(id, {});
    }
    case "tools/list": {
      return success(id, { tools: getToolDefinitions(context.customBlocks) });
    }
    case "tools/call": {
      if (!isRecord(params) || typeof params.name !== "string") {
        return failure(
          id,
          JSON_RPC_INVALID_PARAMS,
          "tools/call requires params.name as a string."
        );
      }
      const rawArgs = params.arguments ?? {};
      if (!isRecord(rawArgs)) {
        return failure(
          id,
          JSON_RPC_INVALID_PARAMS,
          "tools/call params.arguments must be an object."
        );
      }
      const result = await dispatchTool(context, params.name, rawArgs);
      if (result === null) {
        return failure(
          id,
          JSON_RPC_INVALID_PARAMS,
          `Unknown tool: ${params.name}`
        );
      }
      return success(id, result);
    }
    default: {
      return failure(
        id,
        JSON_RPC_METHOD_NOT_FOUND,
        `Method not found: ${method}`
      );
    }
  }
};

const runSequentialBatch = async (
  items: readonly unknown[],
  index: number,
  handleOne: (item: unknown) => Promise<JsonRpcResponse | null>,
  collected: JsonRpcResponse[]
): Promise<JsonRpcResponse[]> => {
  if (index >= items.length) {
    return collected;
  }
  const response = await handleOne(items[index]);
  if (response !== null) {
    collected.push(response);
  }
  return await runSequentialBatch(items, index + 1, handleOne, collected);
};

/**
 * Creates a Mailquilt MCP server scoped to `options.root` (default `process.cwd()`).
 */
export const createMcpServer = (options: McpServerOptions = {}): McpServer => {
  const root = canonicalizeRoot(options.root ?? process.cwd());
  const context: ToolContext = {
    ...(options.customBlocks === undefined
      ? {}
      : { customBlocks: options.customBlocks }),
    devUrl: options.devUrl,
    root,
  };

  const callTool = async (
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<McpToolResult> => {
    const result = await dispatchTool(context, name, args);
    if (result === null) {
      throw new Error(`Unknown tool "${name}".`);
    }
    return result;
  };

  const handleSingleMessage = async (
    message: unknown
  ): Promise<JsonRpcResponse | null> => {
    if (!isRecord(message)) {
      return failure(null, JSON_RPC_INVALID_REQUEST, "Invalid Request");
    }

    const hasId = Object.hasOwn(message, "id") && message.id !== undefined;
    const id: JsonRpcId = hasId && isValidId(message.id) ? message.id : null;

    if (message.jsonrpc !== "2.0" || typeof message.method !== "string") {
      return failure(id, JSON_RPC_INVALID_REQUEST, "Invalid Request");
    }

    // Notifications carry no `id` and MUST NOT receive a response.
    if (!hasId) {
      return null;
    }

    if (!isValidId(message.id)) {
      return failure(null, JSON_RPC_INVALID_REQUEST, "Invalid Request id");
    }

    try {
      return await handleMethod(context, id, message.method, message.params);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return failure(id, JSON_RPC_INTERNAL_ERROR, detail);
    }
  };

  const handleJsonRpcMessage = async (
    message: unknown
  ): Promise<JsonRpcResponse | readonly JsonRpcResponse[] | null> => {
    if (Array.isArray(message)) {
      if (message.length === 0) {
        return failure(null, JSON_RPC_INVALID_REQUEST, "Invalid Request");
      }
      const responses = await runSequentialBatch(
        message,
        0,
        handleSingleMessage,
        []
      );
      return responses.length > 0 ? responses : null;
    }
    return await handleSingleMessage(message);
  };

  const handleLine = async (line: string): Promise<string | null> => {
    const trimmed = line.trim();
    if (trimmed === "") {
      return null;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return JSON.stringify(failure(null, JSON_RPC_PARSE_ERROR, "Parse error"));
    }
    const response = await handleJsonRpcMessage(parsed);
    return response === null ? null : JSON.stringify(response);
  };

  const startStdio = async (
    input: McpInputStream = process.stdin,
    output: McpOutputStream = process.stdout
  ): Promise<void> => {
    const decoder = new TextDecoder();
    let buffer = "";
    const flushLine = async (rawLine: string) => {
      const response = await handleLine(rawLine);
      if (response !== null) {
        output.write(`${response}\n`);
      }
    };
    for await (const chunk of input) {
      buffer +=
        typeof chunk === "string"
          ? chunk
          : decoder.decode(chunk, { stream: true });
      let newlineIndex = buffer.indexOf("\n");
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).replace(/\r$/u, "");
        buffer = buffer.slice(newlineIndex + 1);
        // oxlint-disable-next-line no-await-in-loop -- JSON-RPC stdio lines must be handled sequentially in arrival order.
        await flushLine(line);
        newlineIndex = buffer.indexOf("\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.length > 0) {
      await flushLine(buffer.replace(/\r$/u, ""));
    }
  };

  return {
    callTool,
    handleJsonRpcMessage,
    handleLine,
    listTools: () => getToolDefinitions(context.customBlocks),
    root,
    startStdio,
  };
};

/** Starts the Mailquilt MCP stdio server and resolves once stdin closes. */
export const startMcpStdioServer = async (
  options: McpServerOptions & {
    readonly input?: McpInputStream | undefined;
    readonly output?: McpOutputStream | undefined;
  } = {}
): Promise<void> => {
  const server = createMcpServer(options);
  await server.startStdio(options.input, options.output);
};
