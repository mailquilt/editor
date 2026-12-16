import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { request as httpRequest } from "node:http";
import type { IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

import { createEditor, createEmail } from "@mailquilt/core";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";

import { startDevServer } from "../src/index.js";

const makeTempWorkspace = () => {
  const base = mkdtempSync(path.join(tmpdir(), "mailquilt-cli-dev-"));
  const dir = path.join(base, "emails");
  const outside = path.join(base, "outside");
  mkdirSync(dir, { recursive: true });
  mkdirSync(outside, { recursive: true });
  return { base, dir, outside };
};

const createTempWorkspace = () => {
  const { base, dir, outside } = makeTempWorkspace();
  onTestFinished(() => {
    rmSync(base, { force: true, recursive: true });
  });
  return { dir, outside };
};

const rawHttpRequest = async (options: {
  port: number;
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}) => {
  const req = httpRequest({
    headers: options.headers,
    host: "127.0.0.1",
    method: options.method ?? "GET",
    path: options.path,
    port: options.port,
  });
  if (options.body !== undefined) {
    req.write(options.body);
  }
  req.end();

  const [res] = (await once(req, "response")) as [IncomingMessage];
  res.setEncoding("utf-8");
  let body = "";
  for await (const chunk of res) {
    body += String(chunk);
  }
  return { body, statusCode: res.statusCode ?? 0 };
};

interface SseStreamReader {
  readNextEvent: () => Promise<{
    data: Record<string, unknown>;
    event: string;
  }>;
}

const createSseReader = (
  reader: ReadableStreamDefaultReader<Uint8Array>
): SseStreamReader => {
  const decoder = new TextDecoder();
  let buffer = "";

  const readUntilDelimiter = async (): Promise<void> => {
    if (buffer.includes("\n\n")) {
      return;
    }
    const chunk = await reader.read();
    if (chunk.done) {
      throw new Error("SSE stream closed unexpectedly.");
    }
    buffer += decoder.decode(chunk.value, { stream: true });
    await readUntilDelimiter();
  };

  return {
    readNextEvent: async () => {
      await readUntilDelimiter();
      const splitIndex = buffer.indexOf("\n\n");
      const frame = buffer.slice(0, splitIndex);
      buffer = buffer.slice(splitIndex + 2);
      const lines = frame.split("\n");
      const eventLine = lines.find((line) => line.startsWith("event: "));
      const dataLine = lines.find((line) => line.startsWith("data: "));
      return {
        data: JSON.parse(
          (dataLine ?? "data: {}").slice("data: ".length)
        ) as Record<string, unknown>,
        event: (eventLine ?? "event: message").slice("event: ".length),
      };
    },
  };
};

describe("mailquilt dev server", () => {
  describe("read-only startup and header validation", () => {
    let base: string;
    let server: Awaited<ReturnType<typeof startDevServer>>;

    beforeAll(async () => {
      let dir: string;
      ({ base, dir } = makeTempWorkspace());
      server = await startDevServer({ dir, port: 0 });
    });

    afterAll(async () => {
      await server?.close();
      if (base) {
        rmSync(base, { force: true, recursive: true });
      }
    });

    it("binds to 127.0.0.1, creates a starter email when empty, and serves UI + CDN bundle", async () => {
      const [page, cdn] = await Promise.all([
        fetch(server.url),
        fetch(`${server.url}/_mailquilt/cdn/index.js`),
      ]);
      const [html, cdnJs] = await Promise.all([page.text(), cdn.text()]);

      expect({
        cdnHasCode: cdnJs.length > 1000,
        cdnStatus: cdn.status,
        cdnTypeIsJs:
          cdn.headers.get("content-type")?.includes("text/javascript") ?? false,
        files: server.files,
        pageStatus: page.status,
        url: server.url,
      }).toStrictEqual({
        cdnHasCode: true,
        cdnStatus: 200,
        cdnTypeIsJs: true,
        files: ["welcome.json"],
        pageStatus: 200,
        url: `http://127.0.0.1:${server.port}`,
      });
      expect(html).toContain("<mailquilt-shell");
      expect(html).toContain("/_mailquilt/cdn/index.js");
    });

    it("validates Host, Origin, and Sec-Fetch-Site headers against localhost", async () => {
      const [badHost, lookalikeHost, badOrigin, crossSite, validLocalhost] =
        await Promise.all([
          rawHttpRequest({
            headers: { host: `evil.com:${server.port}` },
            path: "/api/emails",
            port: server.port,
          }),
          rawHttpRequest({
            headers: { host: `127.0.0.1.evil.com:${server.port}` },
            path: "/api/emails",
            port: server.port,
          }),
          rawHttpRequest({
            headers: {
              host: `127.0.0.1:${server.port}`,
              origin: "https://evil.example",
            },
            path: "/api/emails",
            port: server.port,
          }),
          rawHttpRequest({
            headers: {
              host: `127.0.0.1:${server.port}`,
              "sec-fetch-site": "cross-site",
            },
            path: "/api/emails",
            port: server.port,
          }),
          rawHttpRequest({
            headers: {
              host: `localhost:${server.port}`,
              origin: `http://localhost:${server.port}`,
            },
            path: "/api/emails",
            port: server.port,
          }),
        ]);

      expect({
        badHost: badHost.statusCode,
        badOrigin: badOrigin.statusCode,
        crossSite: crossSite.statusCode,
        lookalikeHost: lookalikeHost.statusCode,
        validLocalhost: validLocalhost.statusCode,
      }).toStrictEqual({
        badHost: 403,
        badOrigin: 403,
        crossSite: 403,
        lookalikeHost: 403,
        validLocalhost: 200,
      });
    });
  });

  it("refuses path traversal and escaping symlinks across email and CDN routes", async () => {
    const { dir, outside } = createTempWorkspace();
    const secretFile = path.join(outside, "secret.json");
    writeFileSync(secretFile, JSON.stringify(createEmail()));
    symlinkSync(secretFile, path.join(dir, "escape.json"));

    const server = await startDevServer({ dir, port: 0 });
    onTestFinished(async () => {
      await server.close();
    });

    const [traversalGet, symlinkGet, traversalPut, nonJsonPut, cdnTraversal] =
      await Promise.all([
        fetch(
          `${server.url}/api/email?file=${encodeURIComponent("../outside/secret.json")}`
        ),
        fetch(
          `${server.url}/api/email?file=${encodeURIComponent("escape.json")}`
        ),
        fetch(
          `${server.url}/api/email?file=${encodeURIComponent("../outside/secret.json")}`,
          {
            body: JSON.stringify(createEmail()),
            headers: { "content-type": "application/json" },
            method: "PUT",
          }
        ),
        fetch(
          `${server.url}/api/email?file=${encodeURIComponent("notes.txt")}`,
          {
            body: JSON.stringify(createEmail()),
            headers: { "content-type": "application/json" },
            method: "PUT",
          }
        ),
        fetch(`${server.url}/_mailquilt/cdn/..%2F..%2Fpackage.json`),
      ]);

    expect({
      cdnTraversal: cdnTraversal.status,
      nonJsonPut: nonJsonPut.status,
      symlinkGet: symlinkGet.status,
      traversalGet: traversalGet.status,
      traversalPut: traversalPut.status,
    }).toStrictEqual({
      cdnTraversal: 403,
      nonJsonPut: 403,
      symlinkGet: 403,
      traversalGet: 403,
      traversalPut: 403,
    });
  });

  it("refuses malformed or invalid JSON saves without modifying disk", async () => {
    const { dir } = createTempWorkspace();
    const server = await startDevServer({ dir, port: 0 });
    onTestFinished(async () => {
      await server.close();
    });

    const welcomePath = path.join(dir, "welcome.json");
    const original = readFileSync(welcomePath, "utf-8");

    const malformed = await fetch(`${server.url}/api/email?file=welcome.json`, {
      body: "{not valid json",
      headers: { "content-type": "application/json" },
      method: "PUT",
    });
    const invalidDoc = await fetch(
      `${server.url}/api/email?file=welcome.json`,
      {
        body: JSON.stringify({
          kind: "blocks",
          rows: [],
          settings: {},
          version: 4,
        }),
        headers: { "content-type": "application/json" },
        method: "PUT",
      }
    );

    expect(malformed.status).toBe(400);
    expect(invalidDoc.status).toBe(400);
    expect(readFileSync(welcomePath, "utf-8")).toBe(original);
  });

  it("persists valid JSON saves and creates new emails via POST /api/emails", async () => {
    const { dir } = createTempWorkspace();
    const server = await startDevServer({ dir, port: 0 });
    onTestFinished(async () => {
      await server.close();
    });

    const editor = createEditor({ document: createEmail() });
    editor.apply({
      settings: { language: "en", preheader: "Saved from browser" },
      type: "updateEmailSettings",
    });
    const validSave = await fetch(`${server.url}/api/email?file=welcome.json`, {
      body: JSON.stringify(editor.getDocument()),
      headers: { "content-type": "application/json" },
      method: "PUT",
    });
    const created = await fetch(`${server.url}/api/emails`, {
      body: JSON.stringify({ file: "promo.json" }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
    const listResponse = await fetch(`${server.url}/api/emails`);
    const listed = (await listResponse.json()) as { files: string[] };

    expect(validSave.status).toBe(200);
    expect(created.status).toBe(201);
    expect(readFileSync(path.join(dir, "welcome.json"), "utf-8")).toContain(
      "Saved from browser"
    );
    expect(listed.files).toStrictEqual(["promo.json", "welcome.json"]);
  });

  it("broadcasts SSE email-changed events when a JSON file changes on disk", async () => {
    const { dir } = createTempWorkspace();
    const server = await startDevServer({ dir, port: 0 });
    onTestFinished(async () => {
      await server.close();
    });

    const controller = new AbortController();
    onTestFinished(() => {
      controller.abort();
    });

    const response = await fetch(`${server.url}/api/events`, {
      signal: controller.signal,
    });
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Expected SSE response stream.");
    }
    const sse = createSseReader(reader);
    const connected = await sse.readNextEvent();

    // Simulate an external edit on disk (for example, by @mailquilt/mcp).
    const editor = createEditor({ document: createEmail() });
    editor.apply({
      settings: { language: "en", preheader: "Edited by MCP on disk" },
      type: "updateEmailSettings",
    });
    writeFileSync(
      path.join(dir, "welcome.json"),
      `${JSON.stringify(editor.getDocument(), null, 2)}\n`
    );

    const changed = await sse.readNextEvent();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(connected).toMatchObject({
      data: { files: ["welcome.json"] },
      event: "connected",
    });
    expect(changed).toMatchObject({
      data: { file: "welcome.json", source: "disk" },
      event: "email-changed",
    });
  });

  it("hardens dev client script with pending-edit flush, monotonic openSeq/AbortController, and closes promptly with active connections", async () => {
    const { dir } = createTempWorkspace();
    const server = await startDevServer({ dir, port: 0 });
    const htmlRes = await fetch(server.url);
    const html = await htmlRes.text();

    // Open an SSE connection without aborting it before server.close()
    const sseRes = await fetch(`${server.url}/api/events`);
    expect(sseRes.status).toBe(200);
    await server.close();

    expect({
      hasAbortController: html.includes("AbortController"),
      hasFlushPendingSave: html.includes("flushPendingSave"),
      hasInFlightSaveFile: html.includes("inFlightSaveFile"),
      hasOpenSeq: html.includes("openSeq"),
    }).toStrictEqual({
      hasAbortController: true,
      hasFlushPendingSave: true,
      hasInFlightSaveFile: true,
      hasOpenSeq: true,
    });
  });

  it("returns 404 for missing CDN assets and clean JSON 413 with Connection: close for oversized PUT bodies", async () => {
    const { dir } = createTempWorkspace();
    const server = await startDevServer({ dir, port: 0 });
    onTestFinished(() => server.close());

    const missingCdn = await fetch(
      `${server.url}/_mailquilt/cdn/does-not-exist.js`
    );

    const oversizedPayload = Buffer.alloc(5 * 1024 * 1024 + 1024, "a");
    // oxlint-disable-next-line promise/avoid-new -- Node http.request has no promise form for reading a 413 response while writing an oversized body.
    const response413 = await new Promise<{
      body: { error?: string; ok?: boolean };
      connection: string | undefined;
      status: number | undefined;
    }>((resolve, reject) => {
      const req = httpRequest(
        `${server.url}/api/email?file=welcome.json`,
        {
          headers: {
            "content-length": String(oversizedPayload.length),
            "content-type": "application/json",
          },
          method: "PUT",
        },
        (res: IncomingMessage) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => {
            chunks.push(chunk);
          });
          res.on("end", () => {
            resolve({
              body: JSON.parse(Buffer.concat(chunks).toString("utf-8")) as {
                error?: string;
                ok?: boolean;
              },
              connection: res.headers.connection,
              status: res.statusCode,
            });
          });
        }
      );
      req.on("error", (error: NodeJS.ErrnoException) => {
        if (error.code !== "EPIPE" && error.code !== "ECONNRESET") {
          reject(error);
        }
      });
      req.end(oversizedPayload);
    });

    expect({
      cdnStatus: missingCdn.status,
      connection: response413.connection,
      ok: response413.body.ok,
      status413: response413.status,
    }).toStrictEqual({
      cdnStatus: 404,
      connection: "close",
      ok: false,
      status413: 413,
    });
  });
});
