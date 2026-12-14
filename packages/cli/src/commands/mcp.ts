import path from "node:path";
import { parseArgs } from "node:util";

import { startMcpStdioServer } from "@mailquilt/mcp";

import type { CliIo } from "./render.js";

const MCP_HELP = `Usage: mailquilt mcp [options]

Start the Mail Quilt MCP server over stdio.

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
  io: CliIo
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

  const cwd = io.cwd ?? process.cwd();
  const root =
    typeof parsed.values.root === "string"
      ? path.resolve(cwd, parsed.values.root)
      : cwd;
  const devUrl =
    typeof parsed.values["dev-url"] === "string"
      ? parsed.values["dev-url"]
      : undefined;

  await startMcpStdioServer({ devUrl, root });
  return 0;
};
