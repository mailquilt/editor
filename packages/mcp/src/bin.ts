#!/usr/bin/env node
import { parseArgs } from "node:util";

import packageJson from "../package.json" with { type: "json" };

const HELP_TEXT = `Usage: mailquilt-mcp [options]

Start the Mail Quilt Model Context Protocol (MCP) server over stdio.

Options:
  --root <dir>      Workspace root directory (default: current working directory)
  --dev-url <url>   Active mailquilt dev URL (default: MAILQUILT_DEV_URL)
  -h, --help        Show this help message
  -v, --version     Show package version
`;

const run = async () => {
  const { values } = parseArgs({
    allowPositionals: false,
    args: process.argv.slice(2),
    options: {
      "dev-url": { type: "string" },
      help: { short: "h", type: "boolean" },
      root: { type: "string" },
      version: { short: "v", type: "boolean" },
    },
    strict: true,
  });

  if (values.help) {
    process.stdout.write(HELP_TEXT);
    return;
  }

  if (values.version) {
    process.stdout.write(`${packageJson.version}\n`);
    return;
  }

  if (values.root !== undefined && values.root.trim() === "") {
    throw new Error("--root must be a non-empty directory path.");
  }
  if (values["dev-url"] !== undefined && values["dev-url"].trim() === "") {
    throw new Error("--dev-url must be a non-empty http(s) URL.");
  }

  const { startMcpStdioServer } = await import("./server.js");
  await startMcpStdioServer({
    devUrl: values["dev-url"],
    root: values.root,
  });
};

try {
  await run();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`mailquilt-mcp: ${message}\n`);
  process.exitCode = 1;
}
