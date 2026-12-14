import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { loadDocument } from "@mailquilt/core";
import type { EmailDocument } from "@mailquilt/core";
import { checkEmail } from "@mailquilt/renderer";
import type {
  BrandCheckOptions,
  BrandColor,
  CheckEmailOptions,
  Problem,
} from "@mailquilt/renderer";

import { parseDynamicFlags } from "./dynamic-options.js";
import type { CliIo } from "./render.js";

const CHECK_HELP = `Usage: mailquilt check <file.json> [options]

Check a Mail Quilt email JSON file for Problems (CI gate).
Exits non-zero when blocking Problems exist or the document is refused.

Options:
  --merge-tags <json-or-file>   JSON array or path to JSON file of Merge Tags
  --brand <json-or-file>        JSON object or path to JSON file of Brand Check rules
  --compatibility               Include Can I email HTML/CSS compatibility advisories
  --locale <code>               Check a specific translation locale (e.g. ar, fr)
  --syntax <preset|json>        ESP syntax (handlebars, liquid, jinja, mailchimp, or JSON)
  --persona <json-or-file>      Evaluate Conditions, Loops & Merge Tags for a persona
  --require-fallbacks           Flag Merge Tags without a fallback value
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

const parseStringArray = (
  value: unknown,
  field: string
): readonly string[] | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (
    !Array.isArray(value) ||
    !value.every((entry) => typeof entry === "string" && entry.trim() !== "")
  ) {
    throw new TypeError(
      `--brand.${field} must be an array of non-empty strings.`
    );
  }
  return value;
};

const parseBrandColors = (
  value: unknown
): readonly BrandColor[] | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new TypeError("--brand.colors must be an array.");
  }
  const colors: BrandColor[] = [];
  for (const [index, entry] of value.entries()) {
    if (typeof entry === "string" && entry.trim() !== "") {
      colors.push(entry);
      continue;
    }
    if (
      isRecord(entry) &&
      typeof entry.value === "string" &&
      entry.value.trim() !== ""
    ) {
      if (entry.name !== undefined && typeof entry.name !== "string") {
        throw new TypeError(`--brand.colors[${index}].name must be a string.`);
      }
      colors.push(
        entry.name === undefined
          ? { value: entry.value }
          : { name: entry.name, value: entry.value }
      );
      continue;
    }
    throw new TypeError(
      `--brand.colors[${index}] must be a color string or { value, name? } object.`
    );
  }
  return colors;
};

const parseBrandInput = async (
  raw: string,
  cwd: string
): Promise<BrandCheckOptions> => {
  const trimmed = raw.trim();
  const jsonText = trimmed.startsWith("{")
    ? trimmed
    : await readFile(path.resolve(cwd, raw), "utf-8");
  const parsed: unknown = JSON.parse(jsonText);
  if (!isRecord(parsed)) {
    throw new TypeError("--brand must be a JSON object.");
  }
  const colors = parseBrandColors(parsed.colors);
  const fonts = parseStringArray(parsed.fonts, "fonts");
  const disallowedWords = parseStringArray(
    parsed.disallowedWords,
    "disallowedWords"
  );
  const allowedLinkDomains = parseStringArray(
    parsed.allowedLinkDomains,
    "allowedLinkDomains"
  );
  if (
    parsed.maxHtmlKilobytes !== undefined &&
    (typeof parsed.maxHtmlKilobytes !== "number" ||
      !Number.isFinite(parsed.maxHtmlKilobytes) ||
      parsed.maxHtmlKilobytes <= 0)
  ) {
    throw new TypeError(
      "--brand.maxHtmlKilobytes must be a positive finite number."
    );
  }
  return {
    ...(allowedLinkDomains === undefined ? {} : { allowedLinkDomains }),
    ...(colors === undefined ? {} : { colors }),
    ...(disallowedWords === undefined ? {} : { disallowedWords }),
    ...(fonts === undefined ? {} : { fonts }),
    ...(parsed.maxHtmlKilobytes === undefined
      ? {}
      : { maxHtmlKilobytes: parsed.maxHtmlKilobytes }),
  };
};

const formatProblemLine = (problem: Problem): string => {
  const details: string[] = [];
  if (problem.severity === "advisory") {
    details.push("advisory");
  }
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
      document: EmailDocument;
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
  const blockingProblems = report.problems.filter(
    (problem) => problem.severity !== "advisory"
  );
  const advisories = report.problems.filter(
    (problem) => problem.severity === "advisory"
  );
  const strictMigrationFailure =
    report.strict && report.migratedFrom !== undefined;
  const passed = blockingProblems.length === 0 && !strictMigrationFailure;

  if (asJson) {
    io.stdout.write(
      `${JSON.stringify(
        {
          ...(advisories.length > 0
            ? { advisoryCount: advisories.length }
            : {}),
          file: inputFile,
          ...(report.migratedFrom === undefined
            ? {}
            : { migratedFrom: report.migratedFrom }),
          passed,
          problemCount: blockingProblems.length,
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
    if (advisories.length > 0) {
      const noteNoun = advisories.length === 1 ? "note" : "notes";
      io.stdout.write(
        `ℹ ${inputFile}: ${advisories.length} client compatibility ${noteNoun}\n`
      );
      for (const advisory of advisories) {
        io.stdout.write(formatProblemLine(advisory));
      }
    }
    return 0;
  }

  if (blockingProblems.length > 0) {
    const noun = blockingProblems.length === 1 ? "Problem" : "Problems";
    io.stdout.write(
      `✗ ${inputFile}: ${blockingProblems.length} ${noun} found\n`
    );
    for (const problem of blockingProblems) {
      io.stdout.write(formatProblemLine(problem));
    }
  }
  if (advisories.length > 0) {
    const noteNoun = advisories.length === 1 ? "note" : "notes";
    io.stdout.write(
      `ℹ ${inputFile}: ${advisories.length} client compatibility ${noteNoun}\n`
    );
    for (const advisory of advisories) {
      io.stdout.write(formatProblemLine(advisory));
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

/** Runs `mailquilt check`, returning `0` when zero blocking Problems exist (advisories do not fail) and `1` on blocking Problems, `--strict` failure, or invalid input. */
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
        brand: { type: "string" },
        compatibility: { type: "boolean" },
        help: { short: "h", type: "boolean" },
        json: { type: "boolean" },
        locale: { type: "string" },
        "merge-tags": { type: "string" },
        persona: { type: "string" },
        "require-fallbacks": { type: "boolean" },
        strict: { type: "boolean" },
        syntax: { type: "string" },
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

  let brand: BrandCheckOptions | undefined;
  if (typeof parsed.values.brand === "string") {
    try {
      brand = await parseBrandInput(parsed.values.brand, cwd);
    } catch (error) {
      return emitFailure(
        io,
        inputFile,
        asJson,
        `invalid --brand: ${errorMessage(error)}`
      );
    }
  }

  const compatibility = parsed.values.compatibility === true;
  const requireMergeTagFallbacks = parsed.values["require-fallbacks"] === true;

  let dynamicOpts: Awaited<ReturnType<typeof parseDynamicFlags>>;
  try {
    dynamicOpts = await parseDynamicFlags(
      parsed.values as Record<string, string | boolean | undefined>,
      cwd
    );
  } catch (error) {
    return emitFailure(io, inputFile, asJson, errorMessage(error));
  }

  const loaded = await loadEmailFile(inputFile, cwd);
  if (!loaded.ok) {
    return emitFailure(io, inputFile, asJson, loaded.error);
  }

  try {
    const problems = await checkEmail(loaded.document, {
      ...dynamicOpts,
      ...(brand === undefined ? {} : { brand }),
      ...(compatibility ? { compatibility: true } : {}),
      ...(mergeTags === undefined ? {} : { mergeTags }),
      ...(requireMergeTagFallbacks ? { requireMergeTagFallbacks: true } : {}),
    });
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
