import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { importEmail } from "@mailquilt/importers";
import type { ImportFormat } from "@mailquilt/importers";

import type { CliIo } from "./render.js";

const IMPORT_HELP = `Usage: mailquilt import <file> [options]

Import HTML, MJML, Unlayer JSON, or Beefree JSON into a Mail Quilt Format v7 BlocksDocument JSON.

Options:
  --from <format>         Source format: auto (default), html, mjml, unlayer, or beefree
  -o, --out <path>        Write imported JSON to a file instead of stdout
  --no-html-fallback      Downgrade unrecognized HTML widgets to plain text instead of HTML Blocks
  --language <code>       Default BCP 47 language code if the source specifies none
  --json                  Emit full machine-readable result { format, warnings, document }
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
      io.stderr.write(
        `mailquilt import: failed to write "${outArg}": ${errorMessage(error)}\n`
      );
      return 1;
    }
    if (asJsonEnvelope) {
      io.stdout.write(
        `${JSON.stringify(
          {
            format: imported.format,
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
          warnings: imported.warnings,
        },
        null,
        2
      )}\n`
    );
    return 0;
  }

  for (const warning of imported.warnings) {
    io.stderr.write(`mailquilt import [${warning.code}]: ${warning.message}\n`);
  }
  io.stdout.write(documentJson);
  return 0;
};

/** Runs `mailquilt import`, converting Unlayer, Beefree, MJML, or raw HTML into Format `v7` JSON and returning `0` on success or `1` on error. */
export const runImport = async (
  args: readonly string[],
  io: CliIo
): Promise<number> => {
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
    io.stderr.write(`mailquilt import: ${errorMessage(error)}\n`);
    return 1;
  }

  if (parsed.values.help) {
    io.stdout.write(IMPORT_HELP);
    return 0;
  }

  const [inputFile] = parsed.positionals;
  if (!inputFile || parsed.positionals.length > 1) {
    io.stderr.write("mailquilt import: expected a single <file> argument.\n");
    return 1;
  }

  const fromRaw =
    typeof parsed.values.from === "string" ? parsed.values.from : "auto";
  if (!VALID_FORMATS.has(fromRaw)) {
    io.stderr.write(
      `mailquilt import: unsupported --from format "${fromRaw}". Expected auto, html, mjml, unlayer, or beefree.\n`
    );
    return 1;
  }

  const cwd = io.cwd ?? process.cwd();
  let rawText: string;
  try {
    rawText = await readFile(path.resolve(cwd, inputFile), "utf-8");
  } catch (error) {
    io.stderr.write(
      `mailquilt import: failed to read "${inputFile}": ${errorMessage(error)}\n`
    );
    return 1;
  }

  const defaultLanguage =
    typeof parsed.values.language === "string" &&
    parsed.values.language.trim() !== ""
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
    io.stderr.write(`mailquilt import: ${errorMessage(error)}\n`);
    return 1;
  }

  return await writeImportOutput(
    io,
    cwd,
    typeof parsed.values.out === "string" ? parsed.values.out : undefined,
    parsed.values.json === true,
    imported
  );
};
