import packageJson from "../package.json" with { type: "json" };
import { runCheck } from "./commands/check.js";
import { runDev } from "./commands/dev.js";
import { runImport } from "./commands/import.js";
import { runMcp } from "./commands/mcp.js";
import { runRender } from "./commands/render.js";
import type { CliIo } from "./commands/render.js";

const MAIN_HELP = `Usage: mailquilt <command> [options]

Commands:
  render <file.json> [--out <path>] [--text] [--locale <code>] [--syntax <preset>] [--persona <json-or-file>] [--social-icons-url <url>]
      Render an email JSON file to HTML or plain text.

  check <file.json> [--merge-tags <json-or-file>] [--locale <code>] [--syntax <preset>] [--persona <json-or-file>] [--strict] [--json]
      Check an email for Problems (exits non-zero when Problems exist).

  import <file> [--from auto|html|mjml|unlayer|beefree] [-o <out.json>] [--no-html-fallback]
      Import HTML, MJML, Unlayer, or Beefree into a Mail Quilt Blocks JSON file.

  mcp [--root <dir>] [--dev-url <url>]
      Start the @mailquilt/mcp server over stdio.

  dev [dir] [--port <port>] [--open]
      Start the local live Mail Quilt editor over a folder of JSON emails.

Options:
  -h, --help      Show this help message
  -v, --version   Show CLI version
`;

const DEFAULT_IO: CliIo = {
  stderr: process.stderr,
  stdout: process.stdout,
};

/** Executes the Mail Quilt CLI for `argv` and returns the exit code. */
export const runCli = async (
  argv: readonly string[],
  io: CliIo = DEFAULT_IO
): Promise<number> => {
  const [command, ...rest] = argv;

  if (command === undefined || command === "-h" || command === "--help") {
    io.stdout.write(MAIN_HELP);
    return 0;
  }

  if (command === "-v" || command === "--version") {
    io.stdout.write(`${packageJson.version}\n`);
    return 0;
  }

  switch (command) {
    case "render": {
      return await runRender(rest, io);
    }
    case "check": {
      return await runCheck(rest, io);
    }
    case "import": {
      return await runImport(rest, io);
    }
    case "mcp": {
      return await runMcp(rest, io);
    }
    case "dev": {
      return await runDev(rest, io);
    }
    default: {
      io.stderr.write(
        `mailquilt: unknown command "${command}". Run "mailquilt --help" for usage.\n`
      );
      return 1;
    }
  }
};
