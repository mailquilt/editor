import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";

import { describe, expect, it, onTestFinished } from "vitest";

import { startMcpStdioServer } from "../src/index.js";

const binPath = path.resolve(import.meta.dirname, "../dist/bin.js");

const createTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-mcp-stdio-"));
  onTestFinished(() => {
    rmSync(dir, { force: true, recursive: true });
  });
  return dir;
};

describe("MCP stdio protocol", () => {
  it("handles initialize, notifications, ping, tools/list, and JSON-RPC errors over streams", async () => {
    const root = createTempDir();
    const input = new PassThrough();
    const output = new PassThrough();
    const chunks: string[] = [];
    output.setEncoding("utf-8");
    output.on("data", (chunk: string) => {
      chunks.push(chunk);
    });

    const running = startMcpStdioServer({ input, output, root });

    input.write(
      `${JSON.stringify({
        id: 1,
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          capabilities: {},
          clientInfo: { name: "test-client", version: "1.0.0" },
          protocolVersion: "2025-03-26",
        },
      })}\n`
    );
    // Notification: must produce no response.
    input.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      })}\n`
    );
    input.write(
      `${JSON.stringify({ id: 2, jsonrpc: "2.0", method: "ping" })}\n`
    );
    input.write(
      `${JSON.stringify({ id: 3, jsonrpc: "2.0", method: "tools/list" })}\n`
    );
    input.write(
      `${JSON.stringify({
        id: 4,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: {}, name: "unknown_tool" },
      })}\n`
    );
    input.write(
      `${JSON.stringify({ id: 5, jsonrpc: "2.0", method: "no/such/method" })}\n`
    );
    input.write("not-json\n");
    input.end();

    await running;

    const messages = chunks
      .join("")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(messages).toHaveLength(6);
    expect(messages[0]).toMatchObject({
      id: 1,
      jsonrpc: "2.0",
      result: {
        protocolVersion: "2025-03-26",
        serverInfo: { name: "@mailquilt/mcp" },
      },
    });
    expect(messages[1]).toStrictEqual({ id: 2, jsonrpc: "2.0", result: {} });

    const toolsResult = (
      messages[2] as { result: { tools: { name: string }[] } }
    ).result;
    expect(toolsResult.tools.map(({ name }) => name)).toStrictEqual([
      "list_block_types",
      "create_email",
      "read_email",
      "apply_commands",
      "render_html",
      "render_text",
      "check_email",
      "import_email",
      "get_preview_url",
    ]);

    expect(messages.slice(3)).toMatchObject([
      { error: { code: -32_602 }, id: 4 },
      { error: { code: -32_601 }, id: 5 },
      { error: { code: -32_700 }, id: null },
    ]);
  });

  it("spawns the built mailquilt-mcp binary and runs all 8 tools over stdio", async () => {
    const root = createTempDir();
    const child = spawn(
      process.execPath,
      [binPath, "--root", root, "--dev-url", "http://127.0.0.1:4173"],
      { stdio: ["pipe", "pipe", "pipe"] }
    );

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    child.stdout.setEncoding("utf-8");
    child.stderr.setEncoding("utf-8");
    child.stdout.on("data", (chunk: string) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: string) => stderrChunks.push(chunk));

    const requests = [
      {
        id: 1,
        jsonrpc: "2.0",
        method: "initialize",
        params: { protocolVersion: "2025-06-18" },
      },
      { id: 2, jsonrpc: "2.0", method: "tools/list" },
      {
        id: 3,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: {}, name: "list_block_types" },
      },
      {
        id: 4,
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          arguments: {
            path: "hello.json",
            settings: { language: "en", preheader: "Hi there" },
          },
          name: "create_email",
        },
      },
      {
        id: 5,
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          arguments: {
            commands: [
              {
                blockType: "button",
                props: { href: "https://example.com", label: "Open" },
                rowIndex: 1,
                type: "insertBlockInNewRow",
              },
            ],
            path: "hello.json",
          },
          name: "apply_commands",
        },
      },
      {
        id: 6,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: { path: "hello.json" }, name: "read_email" },
      },
      {
        id: 7,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: { path: "hello.json" }, name: "render_html" },
      },
      {
        id: 8,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: { path: "hello.json" }, name: "render_text" },
      },
      {
        id: 9,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: { path: "hello.json" }, name: "check_email" },
      },
      {
        id: 10,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: { path: "hello.json" }, name: "get_preview_url" },
      },
    ];

    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
    child.stdin.end();

    const [exitCode] = (await once(child, "close")) as [number | null];
    const responses = stdoutChunks
      .join("")
      .trim()
      .split("\n")
      .map(
        (line) =>
          JSON.parse(line) as { id: number; result?: { isError?: boolean } }
      );

    expect(exitCode).toBe(0);
    // Node 26 emits an ExperimentalWarning when mjml-browser probes localStorage;
    // the server binary itself must not emit errors to stderr.
    expect(stderrChunks.join("")).not.toContain("mailquilt-mcp:");
    expect(responses).toHaveLength(10);
    expect(
      responses.every((response) => response.result?.isError === undefined)
    ).toBe(true);
  });
});
