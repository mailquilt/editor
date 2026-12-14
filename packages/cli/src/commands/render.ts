import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { loadDocument } from "@mailquilt/core";
import { renderEmail, renderText } from "@mailquilt/renderer";

import { parseDynamicFlags } from "./dynamic-options.js";

/** Stream and working-directory bindings injected into CLI command runners. */
export interface CliIo {
  readonly stdout: { write: (chunk: string) => unknown };
  readonly stderr: { write: (chunk: string) => unknown };
  readonly cwd?: string | undefined;
}

const RENDER_HELP = `Usage: mailquilt render <file.json> [options]

Render a Mail Quilt email JSON file to HTML (default) or plain text.

Options:
  --out <path>                Write output to a file instead of stdout
  --text                      Render plain text instead of HTML
  --locale <code>             Render a translation locale (e.g. ar, fr)
  --syntax <preset|json>      ESP syntax (handlebars, liquid, jinja, mailchimp, or JSON)
  --persona <json-or-file>    Evaluate Conditions, Loops & Merge Tags for a persona
  --social-icons-url <url>    Base URL for Social Block icons
  -h, --help                  Show this help message
`;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Runs `mailquilt render`, writing rendered HTML or plain text and returning the process exit code (`0` on success, `1` on error). */
export const runRender = async (
  args: readonly string[],
  io: CliIo
): Promise<number> => {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      args: [...args],
      options: {
        help: { short: "h", type: "boolean" },
        locale: { type: "string" },
        out: { type: "string" },
        persona: { type: "string" },
        "social-icons-url": { type: "string" },
        syntax: { type: "string" },
        text: { type: "boolean" },
      },
      strict: true,
    });
  } catch (error) {
    io.stderr.write(`mailquilt render: ${errorMessage(error)}\n`);
    return 1;
  }

  if (parsed.values.help) {
    io.stdout.write(RENDER_HELP);
    return 0;
  }

  const [inputFile] = parsed.positionals;
  if (!inputFile || parsed.positionals.length > 1) {
    io.stderr.write(
      "mailquilt render: expected a single <file.json> argument.\n"
    );
    return 1;
  }

  const cwd = io.cwd ?? process.cwd();
  const resolvedInput = path.resolve(cwd, inputFile);

  let rawText: string;
  try {
    rawText = await readFile(resolvedInput, "utf-8");
  } catch (error) {
    io.stderr.write(
      `mailquilt render: failed to read "${inputFile}": ${errorMessage(error)}\n`
    );
    return 1;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (error) {
    io.stderr.write(
      `mailquilt render: invalid JSON in "${inputFile}": ${errorMessage(error)}\n`
    );
    return 1;
  }

  const loaded = loadDocument(parsedJson);
  if (!loaded.ok) {
    io.stderr.write(`mailquilt render: document refused: ${loaded.reason}\n`);
    return 1;
  }

  const asText = parsed.values.text === true;
  const socialIconsUrl =
    typeof parsed.values["social-icons-url"] === "string"
      ? parsed.values["social-icons-url"]
      : undefined;

  let dynamicOpts: Awaited<ReturnType<typeof parseDynamicFlags>>;
  try {
    dynamicOpts = await parseDynamicFlags(
      parsed.values as Record<string, string | boolean | undefined>,
      cwd
    );
  } catch (error) {
    io.stderr.write(`mailquilt render: ${errorMessage(error)}\n`);
    return 1;
  }

  let output: string;
  try {
    output = asText
      ? renderText(loaded.document, dynamicOpts)
      : await renderEmail(loaded.document, {
          ...dynamicOpts,
          ...(socialIconsUrl === undefined ? {} : { socialIconsUrl }),
        });
  } catch (error) {
    io.stderr.write(`mailquilt render: ${errorMessage(error)}\n`);
    return 1;
  }

  if (typeof parsed.values.out === "string") {
    const outPath = path.resolve(cwd, parsed.values.out);
    try {
      await mkdir(path.dirname(outPath), { recursive: true });
      await writeFile(outPath, output, "utf-8");
    } catch (error) {
      io.stderr.write(
        `mailquilt render: failed to write "${parsed.values.out}": ${errorMessage(error)}\n`
      );
      return 1;
    }
    return 0;
  }

  io.stdout.write(output);
  return 0;
};
