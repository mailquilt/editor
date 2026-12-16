// Balanced Playwright shard runner using greedy LPT bin-packing on per-file
// test counts from `playwright test --list`, avoiding multi-minute shard skew
// caused by default file-order sharding.
import { execFileSync, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
let project = "";
let shardSpec = "";
let dryRun = false;
const passthrough = [];
const listFilters = [];

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i] ?? "";
  if (arg === "--dry-run") {
    dryRun = true;
  } else if (arg.startsWith("--project=")) {
    project = arg.slice("--project=".length);
  } else if (arg === "--project" && args[i + 1]) {
    project = args[i + 1] ?? "";
    i += 1;
  } else if (arg.startsWith("--shard=")) {
    shardSpec = arg.slice("--shard=".length);
  } else if (arg === "--shard" && args[i + 1]) {
    shardSpec = args[i + 1] ?? "";
    i += 1;
  } else if (
    arg.startsWith("--grep=") ||
    arg.startsWith("--grep-invert=") ||
    arg.startsWith("-g=")
  ) {
    passthrough.push(arg);
    listFilters.push(arg);
  } else if (
    (arg === "--grep" || arg === "--grep-invert" || arg === "-g") &&
    args[i + 1]
  ) {
    const value = args[i + 1] ?? "";
    passthrough.push(arg, value);
    listFilters.push(arg, value);
    i += 1;
  } else {
    passthrough.push(arg);
  }
}

if (!project) {
  console.error(
    "Usage: shard-playwright.mjs --project=<name> --shard=<k>/<n> [--dry-run]"
  );
  process.exit(1);
}

const runPlaywright = (pwArgs) => {
  if (dryRun) {
    console.log(["playwright", "test", ...pwArgs].join(" "));
    process.exit(0);
  }
  const result = spawnSync("pnpm", ["exec", "playwright", "test", ...pwArgs], {
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
};

if (!shardSpec || shardSpec === "1/1") {
  runPlaywright([`--project=${project}`, ...passthrough]);
}

const match = /^(?<index>\d+)\/(?<total>\d+)$/u.exec(shardSpec);
if (!match?.groups) {
  console.error(`Invalid --shard value: ${shardSpec}`);
  process.exit(1);
}
const shardIndex = Number(match.groups.index);
const shardTotal = Number(match.groups.total);
if (shardIndex < 1 || shardIndex > shardTotal) {
  console.error(`Shard index out of range: ${shardSpec}`);
  process.exit(1);
}

const listOutput = execFileSync(
  "pnpm",
  [
    "exec",
    "playwright",
    "test",
    "--list",
    `--project=${project}`,
    ...listFilters,
  ],
  { encoding: "utf-8", maxBuffer: 16 * 1024 * 1024 }
);

const counts = new Map();
for (const line of listOutput.split("\n")) {
  // Format: "  [chromium] › adding.spec.ts:50:3 › ..."
  const fileMatch = /›\s+(?<file>[^\s:]+\.(?:spec|test)\.[cm]?[jt]sx?):/u.exec(
    line
  );
  const file = fileMatch?.groups?.file;
  if (file) {
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
}

if (counts.size === 0) {
  console.error(
    `Failed to parse any test files from \`playwright test --list --project=${project}\`.`
  );
  process.exit(1);
}

// Sort descending by test count, breaking ties deterministically by file name.
const sortedFiles = [...counts.entries()].toSorted(
  ([fileA, countA], [fileB, countB]) =>
    countB - countA || fileA.localeCompare(fileB)
);

const buckets = Array.from({ length: shardTotal }, () => ({
  files: [],
  weight: 0,
}));

for (const [file, count] of sortedFiles) {
  let [lightest] = buckets;
  for (const bucket of buckets) {
    if (lightest && bucket.weight < lightest.weight) {
      lightest = bucket;
    }
  }
  if (lightest) {
    lightest.files.push(file);
    lightest.weight += count;
  }
}

const chosen = buckets[shardIndex - 1];
if (!chosen || chosen.files.length === 0) {
  console.log(
    `Shard ${shardIndex}/${shardTotal} for ${project} has 0 assigned files (${counts.size} total files); skipping.`
  );
  process.exit(0);
}

// Anchor each file pattern so e.g. `rows.spec.ts` never matches `move-rows.spec.ts`.
const escapeRegex = (value) => value.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const filePatterns = chosen.files.map((file) => `[/\\\\]${escapeRegex(file)}$`);

console.log(
  `Shard ${shardIndex}/${shardTotal} (${project}): ${chosen.files.length} files, ${chosen.weight} tests (${chosen.files.join(", ")})`
);
runPlaywright([`--project=${project}`, ...passthrough, ...filePatterns]);
