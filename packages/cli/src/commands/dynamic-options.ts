import { readFile } from "node:fs/promises";
import path from "node:path";

import { BUILTIN_MERGE_TAG_SYNTAXES } from "@mailquilt/core";
import type {
  BuiltinMergeTagSyntax,
  MergeTagSyntax,
  TestPersona,
} from "@mailquilt/core";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const PRESET_SET = new Set<string>(BUILTIN_MERGE_TAG_SYNTAXES);

/** Parses `--syntax` as a preset name or JSON `{ open, close }` object. */
export const parseSyntaxFlag = (raw: string): MergeTagSyntax => {
  const trimmed = raw.trim();
  if (PRESET_SET.has(trimmed)) {
    return trimmed as BuiltinMergeTagSyntax;
  }
  if (trimmed.startsWith("{")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (
      isRecord(parsed) &&
      typeof parsed.open === "string" &&
      parsed.open.length > 0 &&
      typeof parsed.close === "string" &&
      parsed.close.length > 0
    ) {
      return { close: parsed.close, open: parsed.open };
    }
  }
  throw new TypeError(
    `--syntax must be one of ${BUILTIN_MERGE_TAG_SYNTAXES.join(", ")} or a JSON {"open","close"} object.`
  );
};

/** Parses optional `--locale`, `--syntax`, and `--persona` CLI flags together. */
export const parseDynamicFlags = async (
  values: Record<string, string | boolean | undefined>,
  cwd: string
): Promise<{
  locale?: string;
  mergeTagSyntax?: MergeTagSyntax;
  persona?: TestPersona;
}> => {
  if (typeof values.locale === "string" && values.locale.trim() === "") {
    throw new TypeError("--locale must be a non-empty language code.");
  }
  const locale =
    typeof values.locale === "string" ? values.locale.trim() : undefined;
  const mergeTagSyntax =
    typeof values.syntax === "string"
      ? parseSyntaxFlag(values.syntax)
      : undefined;
  const persona =
    typeof values.persona === "string"
      ? await parsePersonaFlag(values.persona, cwd)
      : undefined;
  return {
    ...(locale === undefined ? {} : { locale }),
    ...(mergeTagSyntax === undefined ? {} : { mergeTagSyntax }),
    ...(persona === undefined ? {} : { persona }),
  };
};

/** Parses `--persona` as inline JSON or a path to a JSON file. */
export const parsePersonaFlag = async (
  raw: string,
  cwd: string
): Promise<TestPersona> => {
  const trimmed = raw.trim();
  let jsonText: string;
  if (trimmed.startsWith("{")) {
    jsonText = trimmed;
  } else {
    try {
      jsonText = await readFile(path.resolve(cwd, raw), "utf-8");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Could not read --persona file "${raw}" (${detail}). Pass an inline JSON object or a path to a JSON file.`,
        { cause: error }
      );
    }
  }
  const parsed: unknown = JSON.parse(jsonText);
  if (!isRecord(parsed)) {
    throw new TypeError("--persona must be a JSON object.");
  }
  if (
    typeof parsed.id === "string" &&
    typeof parsed.name === "string" &&
    isRecord(parsed.values)
  ) {
    return {
      id: parsed.id,
      name: parsed.name,
      values: parsed.values,
    };
  }
  // Allow passing a raw key/value data map as a convenient CLI shorthand.
  return {
    id: "cli",
    name: "CLI Persona",
    values: parsed,
  };
};
