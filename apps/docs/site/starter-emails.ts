import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const QUICK_START_DIR = path.join(
  import.meta.dirname,
  "..",
  "docs",
  "_quick-start"
);
const SOURCE_PATH = path.join(QUICK_START_DIR, "starter-email.js");

const TARGETS = [
  {
    packageName: "@mailquilt/react",
    path: path.join(QUICK_START_DIR, "starter-email.ts"),
  },
  {
    packageName: "@mailquilt/editor",
    path: path.join(QUICK_START_DIR, "other-frameworks", "starter-email.ts"),
  },
] as const;

const EXPORT_LINE = "export const starterEmail =";
const TYPED_EXPORT_LINE = "export const starterEmail: BlocksDocument =";

/**
 * Builds a typed starter-email module from the canonical JavaScript payload so
 * all framework quick starts share one document without changing their copyable
 * imports.
 */
export const renderTypedStarterEmail = (
  source: string,
  packageName: "@mailquilt/editor" | "@mailquilt/react"
) => {
  if (!source.includes(EXPORT_LINE)) {
    throw new Error(`Expected "${EXPORT_LINE}" in ${SOURCE_PATH}`);
  }
  return `import type { BlocksDocument } from "${packageName}";\n\n${source.replace(EXPORT_LINE, TYPED_EXPORT_LINE)}`;
};

/**
 * Generates or verifies the typed starter-email files from
 * `docs/_quick-start/starter-email.js`.
 */
export const syncStarterEmails = ({
  check = false,
}: { check?: boolean } = {}) => {
  const source = readFileSync(SOURCE_PATH, "utf-8");
  const stale: string[] = [];

  for (const target of TARGETS) {
    const expected = renderTypedStarterEmail(source, target.packageName);
    const current = readFileSync(target.path, "utf-8");
    if (current !== expected) {
      if (check) {
        stale.push(path.relative(QUICK_START_DIR, target.path));
      } else {
        writeFileSync(target.path, expected);
      }
    }
  }

  return stale;
};

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  const check = process.argv.includes("--check");
  const stale = syncStarterEmails({ check });
  if (stale.length > 0) {
    throw new Error(
      `Typed starter email files are out of date (${stale.join(", ")}). Run node apps/docs/site/starter-emails.ts`
    );
  }
}
