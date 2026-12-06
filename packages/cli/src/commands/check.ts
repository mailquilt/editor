import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { loadDocument } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { checkEmail } from "@mailquilt/renderer";
import type { CheckEmailOptions, Problem } from "@mailquilt/renderer";

import type { CliIo } from "./render.js";

const CHECK_HELP = `Usage: mailquilt check <file.json> [options]

Check a Mail Quilt email JSON file for Problems (CI gate).
Exits non-zero when Problems exist or the document is refused.

Options:
  --merge-tags <json-or-file>   JSON array or path to JSON file of Merge Tags
  --strict                      Also fail if the email used a migrated older version
  --json                        Emit machine-readable JSON output
  -h, --help                    Show this help message
`;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseMergeTagsInput = async (
  raw: string,
  cwd: string
): Promise<NonNullable<CheckEmailOptions["mergeTags"]>> => {
  const trimmed = raw.trim();
  const jsonText =
    trimmed.startsWith("[") || trimmed.startsWith("{")
      ? trimmed
      : await readFile(path.resolve(cwd, raw), "utf-8");

  const parsed: unknown = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new TypeError("--merge-tags must be a JSON array.");
  }

  const tags: { name: string; unsubscribe?: boolean }[] = [];
  for (const [index, item] of parsed.entries()) {
    if (typeof item === "string" && item.trim() !== "") {
      tags.push({ name: item.trim() });
      continue;
    }
    if (
      isRecord(item) &&
      typeof item.name === "string" &&
      item.name.trim() !== ""
    ) {
      if (
        item.unsubscribe !== undefined &&
        typeof item.unsubscribe !== "boolean"
      ) {
        throw new TypeError(
          `--merge-tags[${index}].unsubscribe must be a boolean.`
        );
      }
      tags.push(
        item.unsubscribe === undefined
          ? { name: item.name }
          : { name: item.name, unsubscribe: item.unsubscribe }
      );
      continue;
    }
    throw new TypeError(
      `--merge-tags[${index}] must be a non-empty string or { name, unsubscribe? } object.`
    );
  }
  return tags;
};

const formatProblemLine = (problem: Problem): string => {
  const details: string[] = [];
  if (problem.blockId !== undefined) {
    details.push(`block: ${problem.blockId}`);
  }
  if (problem.field !== undefined) {
    details.push(`field: ${problem.field}`);
  }
  if (problem.mergeTag !== undefined) {
    details.push(`tag: {{${problem.mergeTag}}}`);
  }
  const suffix = details.length > 0 ? ` (${details.join(", ")})` : "";
  return `  - [${problem.code}]${suffix} ${problem.message}\n`;
};

const loadEmailFile = async (
  inputFile: string,
  cwd: string
): Promise<
  | {
      ok: true;
      document: BlocksDocument;
      migratedFrom?: number;
    }
  | { ok: false; error: string }
> => {
  const resolvedInput = path.resolve(cwd, inputFile);
  let rawText: string;
  try {
    rawText = await readFile(resolvedInput, "utf-8");
  } catch (error) {
    return {
      error: `failed to read "${inputFile}": ${errorMessage(error)}`,
      ok: false,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (error) {
    return {
      error: `invalid JSON in "${inputFile}": ${errorMessage(error)}`,
      ok: false,
    };
  }

  const originalVersion =
    isRecord(parsedJson) && typeof parsedJson.version === "number"
      ? parsedJson.version
      : undefined;

  const loaded = loadDocument(parsedJson);
  if (!loaded.ok) {
    return { error: `document refused: ${loaded.reason}`, ok: false };
  }

  const migratedFrom =
    originalVersion !== undefined && originalVersion < loaded.document.version
      ? originalVersion
      : undefined;

  return {
    document: loaded.document,
    ...(migratedFrom === undefined ? {} : { migratedFrom }),
    ok: true,
  };
};

const emitCheckResult = (
  io: CliIo,
  inputFile: string,
  asJson: boolean,
  report: {
    readonly documentVersion: number;
    readonly migratedFrom?: number;
    readonly problems: readonly Problem[];
    readonly strict: boolean;
  }
): number => {
  const strictMigrationFailure =
    report.strict && report.migratedFrom !== undefined;
  const passed = report.problems.length === 0 && !strictMigrationFailure;

  if (asJson) {
    io.stdout.write(
      `${JSON.stringify(
        {
          file: inputFile,
          ...(report.migratedFrom === undefined
            ? {}
            : { migratedFrom: report.migratedFrom }),
          passed,
          problemCount: report.problems.length,
          problems: report.problems,
          ...(strictMigrationFailure
            ? {
                strictFailure: `Document is format version ${report.migratedFrom}; current version is ${report.documentVersion}.`,
              }
            : {}),
        },
        null,
        2
      )}\n`
    );
    return passed ? 0 : 1;
  }

  if (passed) {
    io.stdout.write(`✓ ${inputFile}: no Problems found.\n`);
    return 0;
  }

  if (report.problems.length > 0) {
    const noun = report.problems.length === 1 ? "Problem" : "Problems";
    io.stdout.write(
      `✗ ${inputFile}: ${report.problems.length} ${noun} found\n`
    );
    for (const problem of report.problems) {
      io.stdout.write(formatProblemLine(problem));
    }
  }
  if (strictMigrationFailure) {
    io.stdout.write(
      `✗ ${inputFile}: --strict refused migrated format version ${report.migratedFrom} (current version is ${report.documentVersion}).\n`
    );
  }
  return 1;
};

const emitFailure = (
  io: CliIo,
  inputFile: string,
  asJson: boolean,
  error: string
): number => {
  if (asJson) {
    io.stdout.write(
      `${JSON.stringify(
        {
          error,
          file: inputFile,
          passed: false,
          problemCount: 0,
          problems: [],
        },
        null,
        2
      )}\n`
    );
  } else {
    io.stderr.write(`mailquilt check: ${error}\n`);
  }
  return 1;
};

export const runCheck = async (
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
        json: { type: "boolean" },
        "merge-tags": { type: "string" },
        strict: { type: "boolean" },
      },
      strict: true,
    });
  } catch (error) {
    io.stderr.write(`mailquilt check: ${errorMessage(error)}\n`);
    return 1;
  }

  if (parsed.values.help) {
    io.stdout.write(CHECK_HELP);
    return 0;
  }

  const [inputFile] = parsed.positionals;
  if (!inputFile || parsed.positionals.length > 1) {
    io.stderr.write(
      "mailquilt check: expected a single <file.json> argument.\n"
    );
    return 1;
  }

  const cwd = io.cwd ?? process.cwd();
  const asJson = parsed.values.json === true;
  const strict = parsed.values.strict === true;

  let mergeTags: CheckEmailOptions["mergeTags"];
  if (typeof parsed.values["merge-tags"] === "string") {
    try {
      mergeTags = await parseMergeTagsInput(parsed.values["merge-tags"], cwd);
    } catch (error) {
      return emitFailure(
        io,
        inputFile,
        asJson,
        `invalid --merge-tags: ${errorMessage(error)}`
      );
    }
  }

  const loaded = await loadEmailFile(inputFile, cwd);
  if (!loaded.ok) {
    return emitFailure(io, inputFile, asJson, loaded.error);
  }

  try {
    const problems = await checkEmail(
      loaded.document,
      mergeTags === undefined ? {} : { mergeTags }
    );
    return emitCheckResult(io, inputFile, asJson, {
      documentVersion: loaded.document.version,
      ...(loaded.migratedFrom === undefined
        ? {}
        : { migratedFrom: loaded.migratedFrom }),
      problems,
      strict,
    });
  } catch (error) {
    return emitFailure(io, inputFile, asJson, errorMessage(error));
  }
};
