import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it, onTestFinished } from "vitest";

import { runCli, runCopyIcons } from "../src/index.js";

const createTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-cli-copy-icons-"));
  onTestFinished(() => {
    rmSync(dir, { force: true, recursive: true });
  });
  return dir;
};

const createBufferIo = (cwd: string) => {
  let stdout = "";
  let stderr = "";
  return {
    getStderr: () => stderr,
    getStdout: () => stdout,
    io: {
      cwd,
      stderr: {
        write: (chunk: string) => {
          stderr += chunk;
        },
      },
      stdout: {
        write: (chunk: string) => {
          stdout += chunk;
        },
      },
    },
  };
};

const rendererIconsDir = () => {
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("@mailquilt/renderer/package.json");
  return path.join(path.dirname(pkgPath), "icons");
};

describe("mailquilt-editor copy-icons", () => {
  it("copies all packaged PNG icons and NOTICE.md byte-for-byte into a nested destination and prints the wiring hint", async () => {
    const dir = createTempDir();
    const iconsDir = rendererIconsDir();
    const pngFiles = readdirSync(iconsDir)
      .filter((name) => name.endsWith(".png"))
      .toSorted();
    const expectedFiles = [...pngFiles, "NOTICE.md"].toSorted();

    const run = createBufferIo(dir);
    const code = await runCopyIcons(["assets/email-icons"], run.io);

    const destDir = path.join(dir, "assets/email-icons");
    const copiedFiles = readdirSync(destDir).toSorted();

    expect({
      code,
      copiedFiles,
      hasNotice: existsSync(path.join(destDir, "NOTICE.md")),
      stderr: run.getStderr(),
      stdout: run.getStdout(),
    }).toStrictEqual({
      code: 0,
      copiedFiles: expectedFiles,
      hasNotice: true,
      stderr: "",
      stdout: expect.stringMatching(
        new RegExp(
          `${pngFiles.length}[\\s\\S]*NOTICE\\.md[\\s\\S]*${destDir.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`)}[\\s\\S]*socialIconsUrl[\\s\\S]*renderEmail`,
          "u"
        )
      ),
    });
    expect(
      expectedFiles.every((file) =>
        readFileSync(path.join(destDir, file)).equals(
          readFileSync(path.join(iconsDir, file))
        )
      )
    ).toBe(true);
  });

  it("supports --json output with copied PNGs and NOTICE.md, count, destination, and hint", async () => {
    const dir = createTempDir();
    const iconsDir = rendererIconsDir();
    const expectedFiles = readdirSync(iconsDir)
      .filter((name) => name.endsWith(".png") || name === "NOTICE.md")
      .toSorted();

    const run = createBufferIo(dir);
    const code = await runCli(["copy-icons", "out/icons", "--json"], run.io);

    expect(code).toBe(0);
    expect(run.getStderr()).toBe("");
    const payload = JSON.parse(run.getStdout()) as {
      count: number;
      destination: string;
      files: string[];
      hint: string;
      ok: boolean;
    };
    expect(payload).toStrictEqual({
      count: expectedFiles.length,
      destination: path.join(dir, "out/icons"),
      files: expectedFiles,
      hint: expect.stringContaining("socialIconsUrl"),
      ok: true,
    });
  });

  it("refuses to overwrite the source @mailquilt/renderer icons directory", async () => {
    const iconsDir = rendererIconsDir();
    const sampleBefore = readFileSync(path.join(iconsDir, "x-color.png"));
    const run = createBufferIo(iconsDir);

    const code = await runCopyIcons(["."], run.io);

    expect(code).toBe(1);
    expect(run.getStderr()).toContain("source @mailquilt/renderer icons");
    expect(readFileSync(path.join(iconsDir, "x-color.png"))).toStrictEqual(
      sampleBefore
    );
  });

  it("shows help for copy-icons --help via runCli and rejects missing destination, extra args, invalid flags, and file targets", async () => {
    const dir = createTempDir();
    const filePath = path.join(dir, "not-a-dir");
    writeFileSync(filePath, "occupied");

    const cliHelp = createBufferIo(dir);
    const mainHelp = createBufferIo(dir);
    const missingArg = createBufferIo(dir);
    const missingArgJson = createBufferIo(dir);
    const extraArg = createBufferIo(dir);
    const badFlag = createBufferIo(dir);
    const badTarget = createBufferIo(dir);

    const [
      cliHelpCode,
      mainHelpCode,
      missingCode,
      missingJsonCode,
      extraCode,
      badFlagCode,
      badTargetCode,
    ] = await Promise.all([
      runCli(["copy-icons", "--help"], cliHelp.io),
      runCli(["--help"], mainHelp.io),
      runCopyIcons([], missingArg.io),
      runCopyIcons(["--json"], missingArgJson.io),
      runCopyIcons(["a", "b"], extraArg.io),
      runCopyIcons(["--unknown-flag"], badFlag.io),
      runCopyIcons(["not-a-dir"], badTarget.io),
    ]);

    expect({
      badFlagCode,
      badFlagStderr: badFlag.getStderr(),
      badTargetCode,
      badTargetStderr: badTarget.getStderr(),
      cliHelpCode,
      cliHelpStdout: cliHelp.getStdout(),
      extraCode,
      extraStderr: extraArg.getStderr(),
      mainHelpCode,
      mainHelpStdout: mainHelp.getStdout(),
      missingCode,
      missingJson: JSON.parse(missingArgJson.getStdout()),
      missingJsonCode,
      missingStderr: missingArg.getStderr(),
    }).toStrictEqual({
      badFlagCode: 1,
      badFlagStderr: expect.stringContaining("--unknown-flag"),
      badTargetCode: 1,
      badTargetStderr: expect.stringContaining("failed to copy icons"),
      cliHelpCode: 0,
      cliHelpStdout: expect.stringContaining(
        "Usage: mailquilt-editor copy-icons"
      ),
      extraCode: 1,
      extraStderr: expect.stringContaining("expected a single <destDir>"),
      mainHelpCode: 0,
      mainHelpStdout: expect.stringContaining("copy-icons <destDir>"),
      missingCode: 1,
      missingJson: {
        error: "expected a single <destDir> argument.",
        ok: false,
      },
      missingJsonCode: 1,
      missingStderr: expect.stringContaining("expected a single <destDir>"),
    });
  });
});
