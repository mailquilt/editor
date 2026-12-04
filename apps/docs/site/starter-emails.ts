import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const QUICK_START_DIR = path.join(
  import.meta.dirname,
  "..",
  "docs",
  "_quick-start"
);

const TARGET_SPECS = [
  {
    packageName: "@mailquilt/react",
    relativePath: "starter-email.ts",
  },
  {
    packageName: "@mailquilt/editor",
    relativePath: path.join("other-frameworks", "starter-email.ts"),
  },
] as const;

const EXPORT_LINE = "export const starterEmail =";
const TYPED_EXPORT_LINE = "export const starterEmail: BlocksDocument =";

/**
 * Builds a typed starter-email module from the canonical JavaScript payload so
 * all framework quick starts share one document without changing their copyable
 * imports.
 */
const renderTypedStarterEmail = (
  source: string,
  packageName: "@mailquilt/editor" | "@mailquilt/react",
  sourcePath: string
) => {
  if (!source.includes(EXPORT_LINE)) {
    throw new Error(`Expected "${EXPORT_LINE}" in ${sourcePath}`);
  }
  return `import type { BlocksDocument } from "${packageName}";\n\n${source.replace(EXPORT_LINE, TYPED_EXPORT_LINE)}`;
};

/**
 * Generates or verifies the typed starter-email files from
 * `docs/_quick-start/starter-email.js`.
 */
export const syncStarterEmails = ({
  check = false,
  quickStartDir = QUICK_START_DIR,
}: { check?: boolean; quickStartDir?: string } = {}) => {
  const sourcePath = path.join(quickStartDir, "starter-email.js");
  const source = readFileSync(sourcePath, "utf-8");
  const stale: string[] = [];

  for (const target of TARGET_SPECS) {
    const targetPath = path.join(quickStartDir, target.relativePath);
    const expected = renderTypedStarterEmail(
      source,
      target.packageName,
      sourcePath
    );
    const current = existsSync(targetPath)
      ? readFileSync(targetPath, "utf-8")
      : undefined;
    if (current !== expected) {
      if (check) {
        stale.push(path.relative(quickStartDir, targetPath));
      } else {
        mkdirSync(path.dirname(targetPath), { recursive: true });
        writeFileSync(targetPath, expected);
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
