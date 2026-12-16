import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, watch } from "node:fs";
import type { Dirent, FSWatcher } from "node:fs";
import { mkdir, readdir, readFile, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { promisify } from "node:util";

import {
  createEditor,
  createEmail,
  loadBlocksDocument,
  loadDocument,
} from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import {
  canonicalizeRoot,
  readWorkspaceFile,
  resolveWorkspaceReadPath,
  resolveWorkspaceWritePath,
  WorkspacePathError,
  writeWorkspaceFileAtomic,
} from "@mailquilt/mcp";

import { renderDevHtml } from "./html.js";

export interface DevServerOptions {
  /** Directory containing email JSON files (default `./emails`). */
  readonly dir: string;
  /** Port to listen on `127.0.0.1` (default `4173`; `0` for ephemeral port). */
  readonly port?: number | undefined;
  /** Create a starter `welcome.json` when `dir` contains no `.json` files (default `true`). */
  readonly createStarterIfEmpty?: boolean | undefined;
  /** Optional override for `@mailquilt/editor`'s `dist/cdn` directory. */
  readonly cdnDir?: string | undefined;
}

/** Running local Mailquilt dev server handle returned by {@link startDevServer}. */
export interface DevServerHandle {
  /** Canonicalized absolute path to the watched emails directory. */
  readonly dir: string;
  /** Bound TCP port on `127.0.0.1`. */
  readonly port: number;
  /** Localhost URL (`http://127.0.0.1:<port>`) serving the editor. */
  readonly url: string;
  /** Initial list of relative `.json` email file paths found in `dir`. */
  readonly files: readonly string[];
  /** Stops the HTTP server, file watcher, and all active SSE connections. */
  readonly close: () => Promise<void>;
}

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const WATCH_DEBOUNCE_MS = 40;
const BROWSER_SAVE_TTL_MS = 2000;
const SSE_HEARTBEAT_MS = 25_000;

const HOST_HEADER_PATTERN =
  /^(?:127\.0\.0\.1|localhost)(?::(?<port>\d{1,5}))?$/iu;

const require = createRequire(import.meta.url);

const defaultEditorCdnDir = (): string => {
  let pkgPath: string;
  try {
    pkgPath = require.resolve("@mailquilt/editor/package.json");
  } catch (error) {
    throw new Error(
      'Could not find @mailquilt/editor, which is required for "mailquilt dev". Install @mailquilt/editor (or reinstall without --omit=optional).',
      { cause: error }
    );
  }
  const cdnDir = path.join(path.dirname(pkgPath), "dist", "cdn");
  if (!existsSync(path.join(cdnDir, "index.js"))) {
    throw new Error(
      `Expected @mailquilt/editor CDN bundle at "${cdnDir}/index.js". Rebuild or reinstall @mailquilt/editor.`
    );
  }
  return cdnDir;
};

const sha256 = (text: string): string =>
  createHash("sha256").update(text).digest("hex");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isJsonEmailPath = (file: string): boolean => {
  if (file.trim() === "" || file.includes("\0")) {
    return false;
  }
  const normalized = file.replaceAll("\\", "/");
  const segments = normalized.split("/");
  if (segments.some((segment) => segment.startsWith("."))) {
    return false;
  }
  return normalized.toLowerCase().endsWith(".json");
};

const createStarterEmail = (): BlocksDocument => {
  const editor = createEditor({ document: createEmail() });
  const initialDoc = editor.getDocument();
  const firstBlockId = initialDoc.rows[0]?.columns[0]?.blocks[0]?.id;

  editor.apply({
    settings: {
      language: "en",
      preheader: "Edit locally or with your AI coding agent via MCP.",
    },
    type: "updateEmailSettings",
  });
  editor.apply({
    blockType: "heading",
    props: {
      content: {
        content: [
          {
            content: [{ text: "Welcome to Mailquilt", type: "text" }],
            type: "paragraph",
          },
        ],
        type: "doc",
      },
      level: 1,
    },
    rowIndex: 0,
    type: "insertBlockInNewRow",
  });
  if (firstBlockId !== undefined) {
    editor.apply({
      blockId: firstBlockId,
      props: {
        content: {
          content: [
            {
              content: [
                {
                  text: "Changes saved here write directly to welcome.json, and edits from disk or MCP reload live.",
                  type: "text",
                },
              ],
              type: "paragraph",
            },
          ],
          type: "doc",
        },
      },
      type: "updateBlockProps",
    });
  }
  editor.apply({
    blockType: "button",
    props: {
      href: "https://editor.mailquilt.com",
      label: "Read the docs",
    },
    rowIndex: 2,
    type: "insertBlockInNewRow",
  });

  const loaded = loadBlocksDocument(editor.getDocument());
  if (!loaded.ok) {
    throw new Error(`Starter email failed validation: ${loaded.reason}`);
  }
  return loaded.document;
};

const isWithinRoot = (root: string, candidate: string): boolean => {
  const relative = path.relative(root, candidate);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
};

/** Lists all `.json` email files inside `canonicalRoot`, sorted alphabetically. */
export const listEmailFiles = async (
  canonicalRoot: string
): Promise<string[]> => {
  const collected: string[] = [];

  const walk = async (currentDir: string, visitedDirs: Set<string>) => {
    let entries: Dirent[];
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    await Promise.all(
      entries.map(async (entry) => {
        if (entry.name.startsWith(".") || entry.name === "node_modules") {
          return;
        }
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          const realDir = await realpath(fullPath).catch(() => null);
          if (
            realDir &&
            isWithinRoot(canonicalRoot, realDir) &&
            !visitedDirs.has(realDir)
          ) {
            visitedDirs.add(realDir);
            await walk(realDir, visitedDirs);
          }
          return;
        }
        if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
          collected.push(
            path.relative(canonicalRoot, fullPath).split(path.sep).join("/")
          );
          return;
        }
        if (
          entry.isSymbolicLink() &&
          entry.name.toLowerCase().endsWith(".json")
        ) {
          const realFile = await realpath(fullPath).catch(() => null);
          if (realFile && isWithinRoot(canonicalRoot, realFile)) {
            collected.push(
              path.relative(canonicalRoot, fullPath).split(path.sep).join("/")
            );
          }
        }
      })
    );
  };

  await walk(canonicalRoot, new Set([canonicalRoot]));
  return collected.toSorted((left, right) => left.localeCompare(right));
};

const isValidHostHeader = (
  hostHeader: string | undefined,
  port: number
): boolean => {
  if (typeof hostHeader !== "string") {
    return false;
  }
  const match = HOST_HEADER_PATTERN.exec(hostHeader.trim());
  if (!match) {
    return false;
  }
  const headerPort = match.groups?.port;
  if (headerPort === undefined) {
    return port === 80;
  }
  return headerPort === String(port);
};

const isValidOriginHeader = (
  originHeader: string | undefined,
  port: number
): boolean => {
  if (originHeader === undefined) {
    return true;
  }
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:") {
    return false;
  }
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    return false;
  }
  const expectedPort = port === 80 ? "" : String(port);
  return parsed.port === expectedPort;
};

const isValidFetchSite = (req: IncomingMessage): boolean => {
  const site = req.headers["sec-fetch-site"];
  if (site === undefined) {
    return true;
  }
  return site === "same-origin" || site === "none";
};

const sendJson = (
  res: ServerResponse,
  statusCode: number,
  payload: unknown
): void => {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "cache-control": "no-store",
    ...(statusCode === 413 ? { connection: "close" } : {}),
    "content-length": String(Buffer.byteLength(body, "utf-8")),
    "content-type": "application/json; charset=utf-8",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
};

const readBodyUtf8 = (
  req: IncomingMessage
): Promise<
  { ok: true; text: string } | { ok: false; status: number; error: string }
> => {
  if (req.errored) {
    return Promise.resolve({
      error: req.errored.message,
      ok: false,
      status: 400,
    });
  }
  if (req.readableEnded) {
    return Promise.resolve({ ok: true, text: "" });
  }
  if (req.destroyed || req.closed) {
    return Promise.resolve({
      error: "Request closed before body was received.",
      ok: false,
      status: 400,
    });
  }
  // oxlint-disable-next-line promise/avoid-new -- Event-driven body reader pauses cleanly on 413 without destroying the socket.
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const finish = (
      result:
        | { ok: true; text: string }
        | { ok: false; status: number; error: string }
    ) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(result);
    };
    req.on("data", (chunk: Buffer | string) => {
      if (settled) {
        return;
      }
      const buffer =
        typeof chunk === "string"
          ? Buffer.from(chunk, "utf-8")
          : Buffer.from(chunk);
      total += buffer.length;
      if (total > MAX_BODY_BYTES) {
        chunks.length = 0;
        req.pause();
        finish({
          error: `Request body exceeds ${MAX_BODY_BYTES} bytes.`,
          ok: false,
          status: 413,
        });
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      finish({ ok: true, text: Buffer.concat(chunks).toString("utf-8") });
    });
    req.on("close", () => {
      if (!req.complete) {
        finish({
          error: "Request closed before body was received.",
          ok: false,
          status: 400,
        });
      }
    });
    req.on("error", (error: Error) => {
      finish({
        error: error.message,
        ok: false,
        status: 400,
      });
    });
  });
};

const contentTypeForAsset = (assetPath: string): string | null => {
  const ext = path.extname(assetPath).toLowerCase();
  switch (ext) {
    case ".js":
    case ".mjs": {
      return "text/javascript; charset=utf-8";
    }
    case ".txt": {
      return "text/plain; charset=utf-8";
    }
    case ".map": {
      return "application/json; charset=utf-8";
    }
    default: {
      return null;
    }
  }
};

/**
 * Starts the localhost-only (`127.0.0.1`) Mailquilt dev server watching `dir`
 * for `.json` email files with live SSE reload and `loadDocument()` validation.
 */
export const startDevServer = async (
  options: DevServerOptions
): Promise<DevServerHandle> => {
  const requestedPort = options.port ?? 4173;
  const createStarterIfEmpty = options.createStarterIfEmpty ?? true;
  const cdnDir = canonicalizeRoot(options.cdnDir ?? defaultEditorCdnDir());

  await mkdir(options.dir, { recursive: true });
  const canonicalRoot = canonicalizeRoot(options.dir);

  let initialFiles = await listEmailFiles(canonicalRoot);
  if (initialFiles.length === 0 && createStarterIfEmpty) {
    const starter = createStarterEmail();
    await writeWorkspaceFileAtomic(
      canonicalRoot,
      "welcome.json",
      `${JSON.stringify(starter, null, 2)}\n`,
      { overwrite: false }
    );
    initialFiles = await listEmailFiles(canonicalRoot);
  }

  const sseClients = new Set<ServerResponse>();
  const recentBrowserSaves = new Map<
    string,
    { hash: string; expiresAt: number }
  >();
  const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const writeSseFrame = (client: ServerResponse, frame: string): void => {
    if (client.destroyed || client.writableEnded) {
      sseClients.delete(client);
      return;
    }
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  };

  const broadcast = (event: string, data: unknown) => {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      writeSseFrame(client, frame);
    }
  };

  let actualPort = requestedPort;
  let actualUrl = `http://127.0.0.1:${actualPort}`;

  const handleCdnAsset = async (
    pathname: string,
    res: ServerResponse
  ): Promise<void> => {
    let relativeAsset: string;
    try {
      relativeAsset = decodeURIComponent(
        pathname.slice("/_mailquilt/cdn/".length)
      );
    } catch {
      sendJson(res, 400, { error: "Malformed asset path.", ok: false });
      return;
    }

    const contentType = contentTypeForAsset(relativeAsset);
    if (contentType === null) {
      sendJson(res, 403, { error: "Unsupported asset type.", ok: false });
      return;
    }

    let resolved: Awaited<ReturnType<typeof resolveWorkspaceReadPath>>;
    try {
      resolved = await resolveWorkspaceReadPath(cdnDir, relativeAsset);
    } catch (error) {
      if (error instanceof WorkspacePathError) {
        sendJson(res, error.code === "not_found" ? 404 : 403, {
          error: error.message,
          ok: false,
        });
        return;
      }
      sendJson(res, 500, { error: "Failed to resolve asset.", ok: false });
      return;
    }

    let data: Buffer;
    try {
      data = await readFile(resolved.absolutePath);
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: unknown }).code
          : undefined;
      sendJson(res, code === "ENOENT" ? 404 : 500, {
        error: code === "ENOENT" ? "Asset not found." : "Failed to read asset.",
        ok: false,
      });
      return;
    }
    res.writeHead(200, {
      "cache-control": "no-cache",
      "content-length": String(data.length),
      "content-type": contentType,
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    });
    res.end(data);
  };

  const handleGetEmail = async (
    fileParam: string | null,
    res: ServerResponse
  ): Promise<void> => {
    if (fileParam === null || !isJsonEmailPath(fileParam)) {
      sendJson(res, 403, {
        error: "Invalid or non-JSON email file path.",
        ok: false,
      });
      return;
    }

    let content: string;
    let relativePath: string;
    try {
      const read = await readWorkspaceFile(canonicalRoot, fileParam);
      ({ content, relativePath } = read);
    } catch (error) {
      if (error instanceof WorkspacePathError) {
        sendJson(res, error.code === "not_found" ? 404 : 403, {
          code: error.code,
          error: error.message,
          ok: false,
        });
        return;
      }
      sendJson(res, 500, { error: "Failed to read email.", ok: false });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      sendJson(res, 400, {
        error: "Invalid JSON",
        ok: false,
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    const loaded = loadDocument(parsed);
    if (!loaded.ok) {
      sendJson(res, 400, {
        error: "Document refused",
        ok: false,
        reason: loaded.reason,
      });
      return;
    }

    sendJson(res, 200, {
      document: loaded.document,
      file: relativePath,
      ok: true,
    });
  };

  const handlePutEmail = async (
    fileParam: string | null,
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> => {
    if (fileParam === null || !isJsonEmailPath(fileParam)) {
      sendJson(res, 403, {
        error: "Invalid or non-JSON email file path.",
        ok: false,
      });
      return;
    }

    // Check path containment before reading body.
    try {
      await resolveWorkspaceWritePath(canonicalRoot, fileParam);
    } catch (error) {
      if (error instanceof WorkspacePathError) {
        sendJson(res, 403, {
          code: error.code,
          error: error.message,
          ok: false,
        });
        return;
      }
      sendJson(res, 500, { error: "Failed to validate path.", ok: false });
      return;
    }

    const body = await readBodyUtf8(req);
    if (!body.ok) {
      sendJson(res, body.status, { error: body.error, ok: false });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch (error) {
      sendJson(res, 400, {
        error: "Invalid JSON",
        ok: false,
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    const loaded = loadDocument(parsed);
    if (!loaded.ok) {
      sendJson(res, 400, {
        error: "Document refused",
        ok: false,
        reason: loaded.reason,
      });
      return;
    }

    const serialized = `${JSON.stringify(loaded.document, null, 2)}\n`;
    try {
      const written = await writeWorkspaceFileAtomic(
        canonicalRoot,
        fileParam,
        serialized,
        { overwrite: true }
      );
      recentBrowserSaves.set(written.relativePath, {
        expiresAt: Date.now() + BROWSER_SAVE_TTL_MS,
        hash: sha256(serialized),
      });
      sendJson(res, 200, {
        document: loaded.document,
        file: written.relativePath,
        ok: true,
      });
    } catch (error) {
      if (error instanceof WorkspacePathError) {
        sendJson(res, 403, {
          code: error.code,
          error: error.message,
          ok: false,
        });
        return;
      }
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : String(error),
        ok: false,
      });
    }
  };

  const handleCreateEmail = async (
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> => {
    const body = await readBodyUtf8(req);
    if (!body.ok) {
      sendJson(res, body.status, { error: body.error, ok: false });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch (error) {
      sendJson(res, 400, {
        error: "Invalid JSON",
        ok: false,
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    if (!isRecord(parsed) || typeof parsed.file !== "string") {
      sendJson(res, 400, {
        error: 'Request body must include a string "file" path.',
        ok: false,
      });
      return;
    }

    if (!isJsonEmailPath(parsed.file)) {
      sendJson(res, 403, {
        error: "Email file path must be a non-hidden .json path.",
        ok: false,
      });
      return;
    }

    const candidateDoc = parsed.document ?? createEmail();
    const loaded = loadDocument(candidateDoc);
    if (!loaded.ok) {
      sendJson(res, 400, {
        error: "Document refused",
        ok: false,
        reason: loaded.reason,
      });
      return;
    }

    const serialized = `${JSON.stringify(loaded.document, null, 2)}\n`;
    try {
      const written = await writeWorkspaceFileAtomic(
        canonicalRoot,
        parsed.file,
        serialized,
        { overwrite: false }
      );
      recentBrowserSaves.set(written.relativePath, {
        expiresAt: Date.now() + BROWSER_SAVE_TTL_MS,
        hash: sha256(serialized),
      });
      sendJson(res, 201, {
        document: loaded.document,
        file: written.relativePath,
        ok: true,
      });
    } catch (error) {
      if (error instanceof WorkspacePathError) {
        sendJson(res, error.code === "already_exists" ? 409 : 403, {
          code: error.code,
          error: error.message,
          ok: false,
        });
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      sendJson(res, 500, {
        error: message,
        ok: false,
      });
    }
  };

  const handleSseEvents = async (
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> => {
    res.writeHead(200, {
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "content-type": "text/event-stream; charset=utf-8",
      "x-content-type-options": "nosniff",
    });
    const cleanup = () => {
      sseClients.delete(res);
    };
    sseClients.add(res);
    req.on("close", cleanup);
    res.on("close", cleanup);
    res.on("error", cleanup);
    const files = await listEmailFiles(canonicalRoot);
    if (res.destroyed || res.writableEnded || !sseClients.has(res)) {
      cleanup();
      return;
    }
    writeSseFrame(
      res,
      `event: connected\ndata: ${JSON.stringify({ files })}\n\n`
    );
  };

  const handleApiRoute = async (
    method: string,
    url: URL,
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<boolean> => {
    const { pathname } = url;
    if (method === "GET" && pathname === "/api/emails") {
      const files = await listEmailFiles(canonicalRoot);
      sendJson(res, 200, { files, ok: true, root: canonicalRoot });
      return true;
    }
    if (method === "POST" && pathname === "/api/emails") {
      await handleCreateEmail(req, res);
      return true;
    }
    if (method === "GET" && pathname === "/api/email") {
      await handleGetEmail(url.searchParams.get("file"), res);
      return true;
    }
    if (method === "PUT" && pathname === "/api/email") {
      await handlePutEmail(url.searchParams.get("file"), req, res);
      return true;
    }
    if (method === "GET" && pathname === "/api/events") {
      await handleSseEvents(req, res);
      return true;
    }
    return false;
  };

  const handleRequest = async (
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> => {
    if (!isValidHostHeader(req.headers.host, actualPort)) {
      sendJson(res, 403, { error: "Forbidden Host header.", ok: false });
      return;
    }
    if (!isValidOriginHeader(req.headers.origin, actualPort)) {
      sendJson(res, 403, { error: "Forbidden Origin header.", ok: false });
      return;
    }

    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", actualUrl);
    const { pathname } = url;

    if (
      (pathname.startsWith("/api/") || method === "PUT" || method === "POST") &&
      !isValidFetchSite(req)
    ) {
      sendJson(res, 403, { error: "Cross-site request refused.", ok: false });
      return;
    }

    if (method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      const html = renderDevHtml(canonicalRoot, actualUrl);
      res.writeHead(200, {
        "cache-control": "no-store",
        "content-length": String(Buffer.byteLength(html, "utf-8")),
        "content-type": "text/html; charset=utf-8",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "x-frame-options": "SAMEORIGIN",
      });
      res.end(html);
      return;
    }

    if (method === "GET" && pathname.startsWith("/_mailquilt/cdn/")) {
      await handleCdnAsset(pathname, res);
      return;
    }

    if (await handleApiRoute(method, url, req, res)) {
      return;
    }

    sendJson(res, 404, { error: "Not found.", ok: false });
  };

  const runRequest = async (
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> => {
    try {
      await handleRequest(req, res);
    } catch (error) {
      if (!res.headersSent) {
        sendJson(res, 500, {
          error: error instanceof Error ? error.message : String(error),
          ok: false,
        });
      }
    }
  };

  const server: Server = createServer((req, res) => {
    void runRequest(req, res);
  });

  server.listen(requestedPort, "127.0.0.1");
  await once(server, "listening");

  const address = server.address() as AddressInfo;
  actualPort = address.port;
  actualUrl = `http://127.0.0.1:${actualPort}`;

  const scheduleWatchEvent = (filename: string | null) => {
    if (!filename) {
      return;
    }
    const relative = filename.replaceAll("\\", "/");
    if (!isJsonEmailPath(relative)) {
      return;
    }
    const existing = pendingTimers.get(relative);
    if (existing !== undefined) {
      clearTimeout(existing);
    }
    const timer = setTimeout(() => {
      pendingTimers.delete(relative);
      void (async () => {
        const files = await listEmailFiles(canonicalRoot);
        if (!files.includes(relative)) {
          broadcast("files-changed", { file: relative, files });
          return;
        }
        let source: "browser" | "disk" = "disk";
        const recorded = recentBrowserSaves.get(relative);
        if (recorded !== undefined) {
          if (Date.now() > recorded.expiresAt) {
            recentBrowserSaves.delete(relative);
          } else {
            const diskText = await readFile(
              path.join(canonicalRoot, relative),
              "utf-8"
            ).catch(() => null);
            if (diskText !== null && sha256(diskText) === recorded.hash) {
              source = "browser";
            }
          }
        }
        broadcast("email-changed", { file: relative, files, source });
      })();
    }, WATCH_DEBOUNCE_MS);
    timer.unref();
    pendingTimers.set(relative, timer);
  };

  let watcher: FSWatcher | undefined;
  try {
    watcher = watch(canonicalRoot, { recursive: true }, (_event, filename) => {
      scheduleWatchEvent(typeof filename === "string" ? filename : null);
    });
  } catch {
    watcher = watch(canonicalRoot, (_event, filename) => {
      scheduleWatchEvent(typeof filename === "string" ? filename : null);
    });
  }
  watcher.on("error", () => {
    // Avoid unhandled watcher errors during shutdown or temporary FS hiccups.
  });

  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      writeSseFrame(client, ": keepalive\n\n");
    }
  }, SSE_HEARTBEAT_MS);
  heartbeat.unref();

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    clearInterval(heartbeat);
    for (const timer of pendingTimers.values()) {
      clearTimeout(timer);
    }
    pendingTimers.clear();
    watcher?.close();
    for (const client of sseClients) {
      client.end();
    }
    sseClients.clear();
    const closePromise = promisify(server.close.bind(server))();
    server.closeIdleConnections?.();
    server.closeAllConnections?.();
    await closePromise;
  };

  return {
    close,
    dir: canonicalRoot,
    files: initialFiles,
    port: actualPort,
    url: actualUrl,
  };
};
