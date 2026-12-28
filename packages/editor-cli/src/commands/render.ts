import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { loadDocument } from "@mailquilt/core";
import { renderEmail, renderText } from "@mailquilt/renderer";

import { parseDynamicFlags } from "./dynamic-options.js";
import { DEFAULT_CLI_IO, readInputText } from "./io.js";
import type { CliIo } from "./io.js";

export type { CliIo } from "./io.js";

const RENDER_HELP = `Usage: mailquilt-editor render <file.json|-> [options]

Render a Mailquilt email JSON file (or stdin via "-") to HTML (default) or plain text.

Options:
  -o, --out <path>            Write output to a file instead of stdout
  --text                      Render plain text instead of HTML
  --locale <code>             Render a translation locale (e.g. ar, fr)
  --syntax <preset|json>      ESP syntax (handlebars, liquid, jinja, mailchimp, or JSON)
  --persona <json-or-file>    Evaluate Conditions, Loops & Merge Tags for a persona
  --social-icons-url <url>    Base URL for Social Block icons
  -h, --help                  Show this help message
`;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const writeRenderedOutput = async (
  io: CliIo,
  cwd: string,
  outArg: string | undefined,
  output: string
): Promise<number> => {
  if (outArg === undefined) {
    io.stdout.write(output);
    return 0;
  }
  const outPath = path.resolve(cwd, outArg);
  try {
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, output, "utf-8");
    return 0;
  } catch (error) {
    io.stderr.write(
      `mailquilt-editor render: failed to write "${outArg}": ${errorMessage(error)}\n`
    );
    return 1;
  }
};

const validateRenderValues = (
  values: Record<string, string | boolean | undefined>
): string | undefined => {
  if (typeof values.out === "string" && values.out.trim() === "") {
    return "--out must be a non-empty file path.";
  }
  if (
    typeof values["social-icons-url"] === "string" &&
    values["social-icons-url"].trim() === ""
  ) {
    return "--social-icons-url must be a non-empty URL.";
  }
  return undefined;
};

/** Runs `mailquilt-editor render`, writing rendered HTML or plain text and returning the process exit code (`0` on success, `1` on error). */
export const runRender = async (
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
        locale: { type: "string" },
        out: { short: "o", type: "string" },
        persona: { type: "string" },
        "social-icons-url": { type: "string" },
        syntax: { type: "string" },
        text: { type: "boolean" },
      },
      strict: true,
    });
  } catch (error) {
    io.stderr.write(`mailquilt-editor render: ${errorMessage(error)}\n`);
    return 1;
  }

  if (parsed.values.help) {
    io.stdout.write(RENDER_HELP);
    return 0;
  }

  const [inputFile] = parsed.positionals;
  if (!inputFile || parsed.positionals.length > 1) {
    io.stderr.write(
      "mailquilt-editor render: expected a single <file.json> argument.\n"
    );
    return 1;
  }

  const values = parsed.values as Record<string, string | boolean | undefined>;
  const validationError = validateRenderValues(values);
  if (validationError !== undefined) {
    io.stderr.write(`mailquilt-editor render: ${validationError}\n`);
    return 1;
  }

  const cwd = io.cwd ?? process.cwd();
  let rawText: string;
  try {
    rawText = await readInputText(inputFile, cwd, io);
  } catch (error) {
    io.stderr.write(
      `mailquilt-editor render: failed to read "${inputFile}": ${errorMessage(error)}\n`
    );
    return 1;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (error) {
    io.stderr.write(
      `mailquilt-editor render: invalid JSON in "${inputFile}": ${errorMessage(error)}\n`
    );
    return 1;
  }

  const loaded = loadDocument(parsedJson);
  if (!loaded.ok) {
    io.stderr.write(
      `mailquilt-editor render: document refused: ${loaded.reason}\n`
    );
    return 1;
  }

  const asText = values.text === true;
  const socialIconsUrl =
    typeof values["social-icons-url"] === "string"
      ? values["social-icons-url"]
      : undefined;

  let dynamicOpts: Awaited<ReturnType<typeof parseDynamicFlags>>;
  try {
    dynamicOpts = await parseDynamicFlags(values, cwd);
  } catch (error) {
    io.stderr.write(`mailquilt-editor render: ${errorMessage(error)}\n`);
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
    io.stderr.write(`mailquilt-editor render: ${errorMessage(error)}\n`);
    return 1;
  }

  return await writeRenderedOutput(
    io,
    cwd,
    typeof values.out === "string" ? values.out : undefined,
    output
  );
};
