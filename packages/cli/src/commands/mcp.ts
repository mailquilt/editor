import path from "node:path";
import { parseArgs } from "node:util";

import { startMcpStdioServer } from "@mailquilt/mcp";

import { DEFAULT_CLI_IO } from "./io.js";
import type { CliIo } from "./io.js";

const MCP_HELP = `Usage: mailquilt mcp [options]

Start the Mailquilt MCP server over stdio.

Options:
  --root <dir>      Workspace root directory (default: current working directory)
  --dev-url <url>   Active mailquilt dev URL (default: MAILQUILT_DEV_URL)
  -h, --help        Show this help message
`;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Runs `mailquilt mcp`, starting `@mailquilt/mcp` over stdio scoped to `--root` and returning `0` on clean exit or `1` on invalid flags/startup error. */
export const runMcp = async (
  args: readonly string[],
  io: CliIo = DEFAULT_CLI_IO
): Promise<number> => {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      allowPositionals: false,
      args: [...args],
      options: {
        "dev-url": { type: "string" },
        help: { short: "h", type: "boolean" },
        root: { type: "string" },
      },
      strict: true,
    });
  } catch (error) {
    io.stderr.write(`mailquilt mcp: ${errorMessage(error)}\n`);
    return 1;
  }

  if (parsed.values.help) {
    io.stdout.write(MCP_HELP);
    return 0;
  }

  if (
    typeof parsed.values.root === "string" &&
    parsed.values.root.trim() === ""
  ) {
    io.stderr.write(
      "mailquilt mcp: --root must be a non-empty directory path.\n"
    );
    return 1;
  }
  if (
    typeof parsed.values["dev-url"] === "string" &&
    parsed.values["dev-url"].trim() === ""
  ) {
    io.stderr.write(
      "mailquilt mcp: --dev-url must be a non-empty http(s) URL.\n"
    );
    return 1;
  }

  const cwd = io.cwd ?? process.cwd();
  const root =
    typeof parsed.values.root === "string"
      ? path.resolve(cwd, parsed.values.root)
      : cwd;
  const devUrl =
    typeof parsed.values["dev-url"] === "string"
      ? parsed.values["dev-url"]
      : undefined;

  try {
    await startMcpStdioServer({
      devUrl,
      ...(io.stdin === undefined ? {} : { input: io.stdin }),
      output: io.stdout,
      root,
    });
  } catch (error) {
    io.stderr.write(`mailquilt mcp: ${errorMessage(error)}\n`);
    return 1;
  }
  return 0;
};
