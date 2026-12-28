import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { parseArgs } from "node:util";

import { startDevServer } from "../dev/server.js";
import { DEFAULT_CLI_IO } from "./io.js";
import type { CliIo } from "./io.js";

const DEV_HELP = `Usage: mailquilt-editor dev [dir] [options]

Start the localhost-only Mailquilt live editor & preview server over a folder
of email JSON files (default: ./emails).

Options:
  --port <port>   Port to bind on 127.0.0.1 (default: 4173)
  --open          Open the editor URL in your default browser
  -h, --help      Show this help message
`;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const browserOpenCommand = (
  url: string
): { args: string[]; command: string } => {
  if (process.platform === "darwin") {
    return { args: [url], command: "open" };
  }
  if (process.platform === "win32") {
    return { args: ["/c", "start", "", url], command: "cmd" };
  }
  return { args: [url], command: "xdg-open" };
};

const openInBrowser = (url: string): void => {
  const opener = browserOpenCommand(url);
  try {
    const child = spawn(opener.command, opener.args, {
      detached: true,
      stdio: "ignore",
    });
    child.on("error", () => {
      // Ignore missing browser opener in headless environments.
    });
    child.unref();
  } catch {
    // Ignore spawn errors in restricted environments.
  }
};

const waitForTerminationSignal = async (): Promise<void> => {
  const controller = new AbortController();
  try {
    await Promise.race([
      once(process, "SIGINT", { signal: controller.signal }),
      once(process, "SIGTERM", { signal: controller.signal }),
    ]);
  } finally {
    controller.abort();
  }
};

/** Runs `mailquilt-editor dev`, starting the localhost-only (`127.0.0.1`) live editor server over a folder of JSON emails until interrupted (`SIGINT`/`SIGTERM`). */
export const runDev = async (
  args: readonly string[],
  io: CliIo = DEFAULT_CLI_IO
): Promise<number> => {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      args: [...args],
      options: {
        help: { short: "h", type: "boolean" },
        open: { type: "boolean" },
        port: { type: "string" },
      },
      strict: true,
    });
  } catch (error) {
    io.stderr.write(`mailquilt-editor dev: ${errorMessage(error)}\n`);
    return 1;
  }

  if (parsed.values.help) {
    io.stdout.write(DEV_HELP);
    return 0;
  }

  if (parsed.positionals.length > 1) {
    io.stderr.write(
      "mailquilt-editor dev: expected at most one [dir] argument.\n"
    );
    return 1;
  }

  let port = 4173;
  if (typeof parsed.values.port === "string") {
    if (!/^\d+$/u.test(parsed.values.port)) {
      io.stderr.write(
        `mailquilt-editor dev: invalid --port "${parsed.values.port}".\n`
      );
      return 1;
    }
    port = Number(parsed.values.port);
    if (!Number.isInteger(port) || port < 0 || port > 65_535) {
      io.stderr.write(
        "mailquilt-editor dev: --port must be between 0 and 65535.\n"
      );
      return 1;
    }
  }

  const cwd = io.cwd ?? process.cwd();
  const dir = path.resolve(cwd, parsed.positionals[0] ?? "./emails");

  let handle: Awaited<ReturnType<typeof startDevServer>>;
  try {
    handle = await startDevServer({ dir, port });
  } catch (error) {
    io.stderr.write(`mailquilt-editor dev: ${errorMessage(error)}\n`);
    return 1;
  }

  const count = handle.files.length;
  const noun = count === 1 ? "email" : "emails";
  io.stdout.write(`Mailquilt dev server running at ${handle.url}\n`);
  io.stdout.write(`Watching: ${handle.dir} (${count} ${noun})\n`);

  if (parsed.values.open === true) {
    openInBrowser(handle.url);
  }

  try {
    await waitForTerminationSignal();
  } finally {
    await handle.close();
  }

  return 0;
};
