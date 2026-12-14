import packageJson from "../package.json" with { type: "json" };
import { DEFAULT_CLI_IO } from "./commands/io.js";
import type { CliIo } from "./commands/io.js";

const SUBCOMMANDS = new Set(["check", "dev", "import", "mcp", "render"]);

const COMMANDS = [
  "render",
  "check",
  "import",
  "mcp",
  "dev",
  "help",
  "version",
] as const;

const MAIN_HELP = `Usage: mailquilt <command> [options]

Commands:
  render <file.json|-> [-o|--out <path>] [--text] [--locale <code>] [--syntax <preset|json>] [--persona <json-or-file>] [--social-icons-url <url>]
      Render an email JSON file (or stdin via "-") to HTML or plain text.

  check <file.json|-> [--merge-tags <json-or-file>] [--brand <json-or-file>] [--compatibility] [--locale <code>] [--syntax <preset|json>] [--persona <json-or-file>] [--require-fallbacks] [--social-icons-url <url>] [--strict] [--json]
      Check an email for Problems (exits non-zero when blocking Problems exist).

  import <file|-> [--from auto|html|mjml|unlayer|beefree] [-o|--out <path>] [--no-html-fallback] [--language <code>] [--json]
      Import HTML, MJML, Unlayer, or Beefree into a Mail Quilt Format v7 Blocks JSON file.

  mcp [--root <dir>] [--dev-url <url>]
      Start the @mailquilt/mcp server over stdio.

  dev [dir] [--port <port>] [--open]
      Start the local live Mail Quilt editor over a folder of JSON emails.

  help [command]
      Show general help or help for a specific command.

  version
      Show CLI version.

Options:
  -h, --help      Show this help message
  -v, --version   Show CLI version
`;

const levenshtein = (a: string, b: string): number => {
  const prev = Array.from({ length: b.length + 1 }, (_, index) => index);
  const curr = Array.from({ length: b.length + 1 }, () => 0);
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost
      );
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j] ?? 0;
    }
  }
  return prev[b.length] ?? Math.max(a.length, b.length);
};

const suggestCommand = (input: string): string | undefined => {
  const normalized = input.toLowerCase();
  let best: string | undefined;
  let bestDistance = 3;
  for (const candidate of COMMANDS) {
    const distance = levenshtein(normalized, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best;
};

/** Executes the Mail Quilt CLI for `argv` and returns the exit code. */
export const runCli = async (
  argv: readonly string[],
  io: CliIo = DEFAULT_CLI_IO
): Promise<number> => {
  const [command, ...rest] = argv;

  if (command === undefined || command === "-h" || command === "--help") {
    io.stdout.write(MAIN_HELP);
    return 0;
  }

  if (command === "-v" || command === "--version" || command === "version") {
    io.stdout.write(`${packageJson.version}\n`);
    return 0;
  }

  if (command === "help") {
    const [topic] = rest;
    if (topic === undefined || topic === "help" || topic === "version") {
      io.stdout.write(MAIN_HELP);
      return 0;
    }
    if (SUBCOMMANDS.has(topic)) {
      return await runCli([topic, "--help"], io);
    }
    const suggestion = suggestCommand(topic);
    const hint = suggestion ? ` Did you mean "${suggestion}"?` : "";
    io.stderr.write(
      `mailquilt: unknown command "${topic}".${hint} Run "mailquilt --help" for usage.\n`
    );
    return 1;
  }

  switch (command) {
    case "render": {
      const { runRender } = await import("./commands/render.js");
      return await runRender(rest, io);
    }
    case "check": {
      const { runCheck } = await import("./commands/check.js");
      return await runCheck(rest, io);
    }
    case "import": {
      const { runImport } = await import("./commands/import.js");
      return await runImport(rest, io);
    }
    case "mcp": {
      const { runMcp } = await import("./commands/mcp.js");
      return await runMcp(rest, io);
    }
    case "dev": {
      const { runDev } = await import("./commands/dev.js");
      return await runDev(rest, io);
    }
    default: {
      const suggestion = suggestCommand(command);
      const hint = suggestion ? ` Did you mean "${suggestion}"?` : "";
      io.stderr.write(
        `mailquilt: unknown command "${command}".${hint} Run "mailquilt --help" for usage.\n`
      );
      return 1;
    }
  }
};
