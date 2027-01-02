import { copyFile, mkdir, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";

import { DEFAULT_CLI_IO } from "./io.js";
import type { CliIo } from "./io.js";

const COPY_ICONS_HELP = `Usage: mailquilt-editor copy-icons <destDir> [options]

Copy @mailquilt/renderer's packaged social icon PNG files into <destDir>
so you can serve them from your own storage or CDN instead of jsDelivr.

Options:
  --json        Emit machine-readable JSON output
  -h, --help    Show this help message
`;

const SOCIAL_ICONS_HINT =
  'Host these PNG files and set socialIconsUrl: renderEmail(doc, { socialIconsUrl: "https://cdn.example.com/email-icons" }) or editor.socialIconsUrl = "https://cdn.example.com/email-icons".';

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const emitCopyIconsFailure = (
  io: CliIo,
  asJson: boolean,
  error: string
): number => {
  if (asJson) {
    io.stdout.write(`${JSON.stringify({ error, ok: false }, null, 2)}\n`);
  } else {
    io.stderr.write(`mailquilt-editor copy-icons: ${error}\n`);
  }
  return 1;
};

const resolveRendererIconsDir = (): string => {
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("@mailquilt/renderer/package.json");
  return path.join(path.dirname(pkgPath), "icons");
};

/** Runs `mailquilt-editor copy-icons`, copying `@mailquilt/renderer`'s PNG social icons into `<destDir>` and returning `0` on success or `1` on error. */
export const runCopyIcons = async (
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
        help: { short: "h", type: "boolean" },
        json: { type: "boolean" },
      },
      strict: true,
    });
  } catch (error) {
    return emitCopyIconsFailure(io, requestedJson, errorMessage(error));
  }

  if (parsed.values.help) {
    io.stdout.write(COPY_ICONS_HELP);
    return 0;
  }

  const asJson = parsed.values.json === true;
  const [destArg] = parsed.positionals;
  if (!destArg || parsed.positionals.length > 1) {
    return emitCopyIconsFailure(
      io,
      asJson,
      "expected a single <destDir> argument."
    );
  }
  if (destArg.trim() === "") {
    return emitCopyIconsFailure(
      io,
      asJson,
      "<destDir> must be a non-empty directory path."
    );
  }

  const cwd = io.cwd ?? process.cwd();
  const destination = path.resolve(cwd, destArg);

  let iconsDir: string;
  try {
    iconsDir = resolveRendererIconsDir();
  } catch (error) {
    return emitCopyIconsFailure(
      io,
      asJson,
      `failed to locate @mailquilt/renderer icons: ${errorMessage(error)}`
    );
  }

  let files: string[];
  try {
    const entries = await readdir(iconsDir, { withFileTypes: true });
    files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".png"))
      .map((entry) => entry.name)
      .toSorted();
  } catch (error) {
    return emitCopyIconsFailure(
      io,
      asJson,
      `failed to read icon directory "${iconsDir}": ${errorMessage(error)}`
    );
  }

  if (files.length === 0) {
    return emitCopyIconsFailure(
      io,
      asJson,
      `no PNG icon files found in "${iconsDir}".`
    );
  }

  try {
    await mkdir(destination, { recursive: true });
    await Promise.all(
      files.map((file) =>
        copyFile(path.join(iconsDir, file), path.join(destination, file))
      )
    );
  } catch (error) {
    return emitCopyIconsFailure(
      io,
      asJson,
      `failed to copy icons to "${destArg}": ${errorMessage(error)}`
    );
  }

  const count = files.length;
  if (asJson) {
    io.stdout.write(
      `${JSON.stringify(
        {
          count,
          destination,
          files,
          hint: SOCIAL_ICONS_HINT,
          ok: true,
        },
        null,
        2
      )}\n`
    );
    return 0;
  }

  const noun = count === 1 ? "file" : "files";
  io.stdout.write(
    `✓ Copied ${count} social icon PNG ${noun} to ${destination}\n${SOCIAL_ICONS_HINT}\n`
  );
  return 0;
};
