import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createEditor, createEmail } from "@mailquilt/core";
import { describe, expect, it, onTestFinished } from "vitest";

import { runCli } from "../src/cli.js";

const binPath = path.resolve(import.meta.dirname, "../dist/bin.js");

const createTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-cli-bin-"));
  onTestFinished(() => {
    rmSync(dir, { force: true, recursive: true });
  });
  return dir;
};

const captureCli = async (argv: readonly string[]) => {
  let stdout = "";
  let stderr = "";
  const code = await runCli(argv, {
    cwd: process.cwd(),
    stderr: {
      write: (chunk) => {
        stderr += chunk;
      },
    },
    stdout: {
      write: (chunk) => {
        stdout += chunk;
      },
    },
  });
  return { code, stderr, stdout };
};

const runBin = async (
  args: readonly string[],
  options: { cwd: string; stdin?: string }
) => {
  const child = spawn(process.execPath, [binPath, ...args], {
    cwd: options.cwd,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf-8");
  child.stderr.setEncoding("utf-8");
  child.stdout.on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });
  if (options.stdin !== undefined) {
    child.stdin.write(options.stdin);
  }
  child.stdin.end();
  const [code] = (await once(child, "close")) as [number | null];
  return { code, stderr, stdout };
};

describe("mailquilt-editor CLI binary", () => {
  it("runs render and check end-to-end via the built binary", async () => {
    const dir = createTempDir();
    const editor = createEditor({ document: createEmail() });
    editor.apply({
      settings: { language: "en", preheader: "CLI binary smoke test" },
      type: "updateEmailSettings",
    });
    writeFileSync(
      path.join(dir, "hello.json"),
      JSON.stringify(editor.getDocument(), null, 2)
    );

    const [rendered, checked] = await Promise.all([
      runBin(["render", "hello.json"], { cwd: dir }),
      runBin(["check", "hello.json", "--json"], { cwd: dir }),
    ]);

    expect({
      checkCode: checked.code,
      renderCode: rendered.code,
    }).toStrictEqual({
      checkCode: 0,
      renderCode: 0,
    });
    expect(rendered.stdout).toContain("<!doctype html>");
    expect(JSON.parse(checked.stdout)).toMatchObject({
      file: "hello.json",
      passed: true,
      problemCount: 0,
    });
  });

  it("handles help -h and help --help cleanly while rejecting unknown flags", async () => {
    const shortHelp = await captureCli(["help", "-h"]);
    const longHelp = await captureCli(["help", "--help"]);
    const badFlag = await captureCli(["help", "--version"]);

    expect({
      badCode: badFlag.code,
      longCode: longHelp.code,
      shortCode: shortHelp.code,
    }).toStrictEqual({ badCode: 1, longCode: 0, shortCode: 0 });
    expect(shortHelp.stdout).toContain("Usage: mailquilt-editor <command>");
    expect(longHelp.stdout).toContain("Usage: mailquilt-editor <command>");
    expect(badFlag.stderr).toContain('unknown command "--version"');
  });
});
