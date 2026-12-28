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
import vm from "node:vm";

import { createEditor, createEmail } from "@mailquilt/core";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";

import { renderDevHtml } from "../src/dev/html.js";
import { startDevServer } from "../src/index.js";

const makeTempWorkspace = () => {
  const base = mkdtempSync(path.join(tmpdir(), "mailquilt-cli-dev-"));
  const dir = path.join(base, "emails");
  const outside = path.join(base, "outside");
  mkdirSync(dir, { recursive: true });
  mkdirSync(outside, { recursive: true });
  return { base, dir, outside };
};

const drainMicrotasks = async (steps = 32): Promise<void> => {
  if (steps <= 0) {
    return;
  }
  await Promise.resolve();
  await drainMicrotasks(steps - 1);
};

const sseListeners = new Map<string, ((event: { data: string }) => void)[]>();

const FakeEventSource = function FakeEventSource() {
  return {
    addEventListener: (type: string, fn: (event: { data: string }) => void) => {
      const list = sseListeners.get(type) ?? [];
      list.push(fn);
      sseListeners.set(type, list);
    },
    onerror: null as (() => void) | null,
  };
};

interface FakeElement {
  addEventListener: (
    type: string,
    listener: (event: Record<string, unknown>) => unknown
  ) => void;
  append: (...nodes: FakeElement[]) => void;
  attributes: Record<string, string>;
  children: FakeElement[];
  classList: {
    add: (c: string) => void;
    contains: (c: string) => boolean;
    remove: (c: string) => void;
    toggle: (c: string) => void;
  };
  className: string;
  dispatch: (type: string, event?: Record<string, unknown>) => void;
  focus: () => void;
  heading: string;
  setAttribute: (name: string, value: string) => void;
  textContent: string;
  title: string;
  type: string;
  value: unknown;
}

const createFakeElement = (): FakeElement => {
  const classes = new Set<string>();
  const listeners = new Map<
    string,
    ((event: Record<string, unknown>) => unknown)[]
  >();
  const el: FakeElement = {
    addEventListener: (type, listener) => {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
    append: (...nodes) => {
      el.children.push(...nodes);
    },
    attributes: {},
    children: [],
    classList: {
      add: (c) => {
        classes.add(c);
      },
      contains: (c) => classes.has(c),
      remove: (c) => {
        classes.delete(c);
      },
      toggle: (c) => {
        if (classes.has(c)) {
          classes.delete(c);
        } else {
          classes.add(c);
        }
      },
    },
    className: "",
    dispatch: (type, event = {}) => {
      for (const fn of listeners.get(type) ?? []) {
        fn(event);
      }
    },
    focus: () => {},
    heading: "",
    setAttribute: (name, value) => {
      el.attributes[name] = value;
    },
    textContent: "",
    title: "",
    type: "",
    value: "",
  };
  Object.defineProperty(el, "textContent", {
    get: () => el.attributes.__text ?? "",
    set: (val: string) => {
      el.attributes.__text = val;
      if (val === "") {
        el.children.length = 0;
      }
    },
  });
  return el;
};

const emitSseEvent = (type: string, payload: Record<string, unknown>): void => {
  const data = JSON.stringify(payload);
  for (const fn of sseListeners.get(type) ?? []) {
    fn({ data });
  }
};

const extractDevClientScript = (): string => {
  const html = renderDevHtml("/tmp/emails", "http://127.0.0.1:4173");
  const scriptMatch = /<script type="module">(?<code>[\s\S]*?)<\/script>/u.exec(
    html
  );
  return (scriptMatch?.groups?.code ?? "").replace(
    'import "/_mailquilt/cdn/index.js";',
    ""
  );
};

const createDevElements = (): Record<string, FakeElement> => ({
  "editor-shell": createFakeElement(),
  "error-banner": createFakeElement(),
  "file-list": createFakeElement(),
  "live-dot": createFakeElement(),
  "live-label": createFakeElement(),
  "new-email-cancel": createFakeElement(),
  "new-email-form": createFakeElement(),
  "new-email-name": createFakeElement(),
  "new-email-toggle": createFakeElement(),
  "save-status": createFakeElement(),
});

const findDevFileButton = (
  elements: Record<string, FakeElement>,
  name: string
): FakeElement | undefined =>
  elements["file-list"]?.children
    .map((li) => li.children[0])
    .find((btn) => btn?.textContent === name);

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

describe("mailquilt-editor dev server", () => {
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

    // Simulate an external edit on disk (for example, by a coding agent).
    const editor = createEditor({ document: createEmail() });
    editor.apply({
      settings: { language: "en", preheader: "Edited externally on disk" },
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

  it("never overwrites a refused file on click and serializes/recovers PUT saves without dropping failed edits", async () => {
    const code = extractDevClientScript();
    const elements = createDevElements();

    const docGood = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "v0" },
      version: 7,
    };
    const docOther = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "other" },
      version: 7,
    };
    const putLog: { body: string; file: string }[] = [];
    let inFlightPuts = 0;
    let maxConcurrentPuts = 0;
    let failNextPut = false;
    let releaseFirstPut: (() => void) | undefined;
    let holdNextPut = false;
    let holdNextGet = false;
    let releaseHeldGet: (() => void) | undefined;
    sseListeners.clear();

    const fakeFetch = async (
      url: string,
      init?: { body?: string; method?: string }
    ) => {
      const parsed = new URL(url, "http://127.0.0.1:4173");
      const method = init?.method ?? "GET";
      if (parsed.pathname === "/api/emails" && method === "GET") {
        return {
          json: () =>
            Promise.resolve({
              files: ["good.json", "broken.json", "other.json"],
            }),
          ok: true,
          statusText: "OK",
        };
      }
      const file = parsed.searchParams.get("file") ?? "";
      if (parsed.pathname === "/api/email" && method === "GET") {
        if (holdNextGet) {
          holdNextGet = false;
          // oxlint-disable-next-line promise/avoid-new -- Test barrier to hold GET open during SSE echo / in-flight edits.
          await new Promise<void>((resolve) => {
            releaseHeldGet = resolve;
          });
        }
        if (file === "broken.json") {
          return {
            json: () => Promise.resolve({ error: "Invalid JSON" }),
            ok: false,
            statusText: "Bad Request",
          };
        }
        return {
          json: () =>
            Promise.resolve({
              document: file === "other.json" ? docOther : docGood,
            }),
          ok: true,
          statusText: "OK",
        };
      }
      if (parsed.pathname === "/api/email" && method === "PUT") {
        inFlightPuts += 1;
        maxConcurrentPuts = Math.max(maxConcurrentPuts, inFlightPuts);
        putLog.push({ body: init?.body ?? "", file });
        if (holdNextPut) {
          holdNextPut = false;
          // oxlint-disable-next-line promise/avoid-new -- Test barrier to hold the first PUT open while a second edit fires.
          await new Promise<void>((resolve) => {
            releaseFirstPut = resolve;
          });
        }
        inFlightPuts -= 1;
        if (failNextPut) {
          failNextPut = false;
          return {
            json: () => Promise.resolve({ error: "Disk full" }),
            ok: false,
            statusText: "Internal Server Error",
          };
        }
        return {
          json: () =>
            Promise.resolve({ document: JSON.parse(init?.body ?? "{}") }),
          ok: true,
          statusText: "OK",
        };
      }
      return {
        json: () => Promise.resolve({}),
        ok: false,
        statusText: "Not Found",
      };
    };

    const timers = new Map<number, () => void>();
    let nextTimerId = 1;
    const flushTimers = () => {
      const pending = [...timers.entries()];
      timers.clear();
      for (const [, fn] of pending) {
        fn();
      }
    };

    const fakeWindow = {
      history: {
        replaceState: (_s: unknown, _t: string, nextUrl: URL) => {
          fakeWindow.location.href = nextUrl.toString();
        },
      },
      location: { href: "http://127.0.0.1:4173/" },
    };

    const context = vm.createContext({
      AbortController,
      EventSource: FakeEventSource,
      Map,
      URL,
      clearTimeout: (id: number) => {
        timers.delete(id);
      },
      document: {
        createElement: () => createFakeElement(),
        getElementById: (id: string) => elements[id],
      },
      encodeURIComponent,
      fetch: fakeFetch,
      setTimeout: (fn: () => void) => {
        const id = nextTimerId;
        nextTimerId += 1;
        timers.set(id, fn);
        return id;
      },
      window: fakeWindow,
    });

    const boot = vm.runInContext(
      `(async () => {\n${code}\n})()`,
      context
    ) as Promise<void>;
    await boot;

    // 1. Clicking malformed broken.json must NOT flip activeFile or let edits overwrite broken.json.
    findDevFileButton(elements, "broken.json")?.dispatch("click");
    await drainMicrotasks();

    const editAfterRefusal = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "v1" },
      version: 7,
    };
    elements["editor-shell"]?.dispatch("mq-change", {
      detail: { document: editAfterRefusal },
    });
    flushTimers();
    await drainMicrotasks();

    // 2. Overlapping edits must serialize (never >1 concurrent PUT), saving v2 then v3 in order.
    holdNextPut = true;
    const docV2 = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "v2" },
      version: 7,
    };
    const docV3 = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "v3" },
      version: 7,
    };
    elements["editor-shell"]?.dispatch("mq-change", {
      detail: { document: docV2 },
    });
    flushTimers();
    elements["editor-shell"]?.dispatch("mq-change", {
      detail: { document: docV3 },
    });
    flushTimers();
    await drainMicrotasks();
    releaseFirstPut?.();
    await drainMicrotasks();

    // 3. A failed save must restore pendingSave so clicking another file retries it instead of silently dropping it.
    failNextPut = true;
    const docV4 = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "v4" },
      version: 7,
    };
    elements["editor-shell"]?.dispatch("mq-change", {
      detail: { document: docV4 },
    });
    flushTimers();
    await drainMicrotasks();

    // Now fail again on switch attempt -> switch must be blocked; then succeed -> v4 saved before opening other.json.
    failNextPut = true;
    findDevFileButton(elements, "other.json")?.dispatch("click");
    await drainMicrotasks();
    const headingAfterFailedSwitch = elements["editor-shell"]?.heading;

    findDevFileButton(elements, "other.json")?.dispatch("click");
    await drainMicrotasks();
    const headingAfterRecoveredSwitch = elements["editor-shell"]?.heading;

    // 4. SSE email-changed echo during a user file switch must NOT abort switching,
    //    and edits made while GET is in flight must flush before switching without loss.
    holdNextGet = true;
    findDevFileButton(elements, "good.json")?.dispatch("click");
    await drainMicrotasks();
    emitSseEvent("email-changed", {
      file: "other.json",
      files: ["good.json", "broken.json", "other.json"],
      source: "browser",
    });
    const editDuringSwitch = {
      kind: "blocks",
      rows: [],
      settings: { preheader: "saved-during-switch" },
      version: 7,
    };
    elements["editor-shell"]?.dispatch("mq-change", {
      detail: { document: editDuringSwitch },
    });
    releaseHeldGet?.();
    await drainMicrotasks();
    const headingAfterSseAndEditSwitch = elements["editor-shell"]?.heading;

    expect({
      brokenWasWritten: putLog.some((entry) => entry.file === "broken.json"),
      headingAfterFailedSwitch,
      headingAfterRecoveredSwitch,
      headingAfterSseAndEditSwitch,
      lastSavedPreheader: (
        JSON.parse(putLog.at(-1)?.body ?? "{}") as {
          settings?: { preheader?: string };
        }
      ).settings?.preheader,
      maxConcurrentPuts,
      savedDuringSwitchOnOther: putLog.some(
        (entry) =>
          entry.file === "other.json" &&
          entry.body.includes("saved-during-switch")
      ),
    }).toStrictEqual({
      brokenWasWritten: false,
      headingAfterFailedSwitch: "good.json",
      headingAfterRecoveredSwitch: "other.json",
      headingAfterSseAndEditSwitch: "good.json",
      lastSavedPreheader: "saved-during-switch",
      maxConcurrentPuts: 1,
      savedDuringSwitchOnOther: true,
    });
  });
});
