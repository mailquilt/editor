import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { importEmail } from "@mailquilt/importers";
import type { ImportFormat } from "@mailquilt/importers";

import { DEFAULT_CLI_IO, readInputText } from "./io.js";
import type { CliIo } from "./io.js";

const IMPORT_HELP = `Usage: mailquilt-editor import <file|-> [options]

Import HTML, MJML, Unlayer JSON, or Beefree JSON (or stdin via "-") into a Mailquilt Format v7 BlocksDocument JSON.

Options:
  --from <format>         Source format: auto (default), html, mjml, unlayer, or beefree
  -o, --out <path>        Write imported JSON to a file instead of stdout
  --no-html-fallback      Downgrade unrecognized HTML widgets to plain text instead of HTML Blocks
  --language <code>       Default BCP 47 language code if the source specifies none
  --json                  Emit full machine-readable result { ok: true, format, warnings, document }
  -h, --help              Show this help message
`;

const VALID_FORMATS = new Set<string>([
  "auto",
  "beefree",
  "html",
  "mjml",
  "unlayer",
]);

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const emitImportFailure = (
  io: CliIo,
  asJson: boolean,
  error: string
): number => {
  if (asJson) {
    io.stdout.write(`${JSON.stringify({ error, ok: false }, null, 2)}\n`);
  } else {
    io.stderr.write(`mailquilt-editor import: ${error}\n`);
  }
  return 1;
};

const writeImportOutput = async (
  io: CliIo,
  cwd: string,
  outArg: string | undefined,
  asJsonEnvelope: boolean,
  imported: ReturnType<typeof importEmail>
): Promise<number> => {
  const documentJson = `${JSON.stringify(imported.document, null, 2)}\n`;
  if (outArg !== undefined) {
    const outPath = path.resolve(cwd, outArg);
    try {
      await mkdir(path.dirname(outPath), { recursive: true });
      await writeFile(outPath, documentJson, "utf-8");
    } catch (error) {
      return emitImportFailure(
        io,
        asJsonEnvelope,
        `failed to write "${outArg}": ${errorMessage(error)}`
      );
    }
    if (asJsonEnvelope) {
      io.stdout.write(
        `${JSON.stringify(
          {
            format: imported.format,
            ok: true,
            out: outArg,
            warnings: imported.warnings,
          },
          null,
          2
        )}\n`
      );
    } else {
      const noun = imported.warnings.length === 1 ? "warning" : "warnings";
      io.stdout.write(
        `✓ Imported ${imported.format} -> ${outArg} (${imported.warnings.length} ${noun})\n`
      );
      for (const warning of imported.warnings) {
        io.stderr.write(`  [${warning.code}] ${warning.message}\n`);
      }
    }
    return 0;
  }

  if (asJsonEnvelope) {
    io.stdout.write(
      `${JSON.stringify(
        {
          document: imported.document,
          format: imported.format,
          ok: true,
          warnings: imported.warnings,
        },
        null,
        2
      )}\n`
    );
    return 0;
  }

  for (const warning of imported.warnings) {
    io.stderr.write(
      `mailquilt-editor import [${warning.code}]: ${warning.message}\n`
    );
  }
  io.stdout.write(documentJson);
  return 0;
};

/** Runs `mailquilt-editor import`, converting Unlayer, Beefree, MJML, or raw HTML into Format `v7` JSON and returning `0` on success or `1` on error. */
export const runImport = async (
  args: readonly string[],
  io: CliIo = DEFAULT_CLI_IO
): Promise<number> => {
  const requestedJson = args.includes("--json");
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      args: [...args],
      options: {
        from: { type: "string" },
        help: { short: "h", type: "boolean" },
        json: { type: "boolean" },
        language: { type: "string" },
        "no-html-fallback": { type: "boolean" },
        out: { short: "o", type: "string" },
      },
      strict: true,
    });
  } catch (error) {
    return emitImportFailure(io, requestedJson, errorMessage(error));
  }

  if (parsed.values.help) {
    io.stdout.write(IMPORT_HELP);
    return 0;
  }

  const asJson = parsed.values.json === true;
  const [inputFile] = parsed.positionals;
  if (!inputFile || parsed.positionals.length > 1) {
    return emitImportFailure(io, asJson, "expected a single <file> argument.");
  }

  if (
    typeof parsed.values.out === "string" &&
    parsed.values.out.trim() === ""
  ) {
    return emitImportFailure(
      io,
      asJson,
      "--out must be a non-empty file path."
    );
  }
  if (
    typeof parsed.values.language === "string" &&
    parsed.values.language.trim() === ""
  ) {
    return emitImportFailure(
      io,
      asJson,
      "--language must be a non-empty language code."
    );
  }

  const fromRaw =
    typeof parsed.values.from === "string" ? parsed.values.from : "auto";
  if (!VALID_FORMATS.has(fromRaw)) {
    return emitImportFailure(
      io,
      asJson,
      `unsupported --from format "${fromRaw}". Expected auto, html, mjml, unlayer, or beefree.`
    );
  }

  const cwd = io.cwd ?? process.cwd();
  let rawText: string;
  try {
    rawText = await readInputText(inputFile, cwd, io);
  } catch (error) {
    return emitImportFailure(
      io,
      asJson,
      `failed to read "${inputFile}": ${errorMessage(error)}`
    );
  }

  const defaultLanguage =
    typeof parsed.values.language === "string"
      ? parsed.values.language.trim()
      : undefined;

  let imported: ReturnType<typeof importEmail>;
  try {
    imported = importEmail(rawText, {
      allowHtmlFallback: parsed.values["no-html-fallback"] !== true,
      ...(defaultLanguage === undefined ? {} : { defaultLanguage }),
      from: fromRaw as "auto" | ImportFormat,
    });
  } catch (error) {
    return emitImportFailure(io, asJson, errorMessage(error));
  }

  return await writeImportOutput(
    io,
    cwd,
    typeof parsed.values.out === "string" ? parsed.values.out : undefined,
    asJson,
    imported
  );
};
