import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { createHtmlEmail, loadDocument } from "@mailquilt/core";
import { afterEach, describe, expect, it } from "vitest";

import { runCli } from "../src/cli.js";

const tempDirs: string[] = [];

const makeTempDir = (): string => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mailquilt-cli-trackb-"));
  tempDirs.push(dir);
  return dir;
};

const makeBufferIo = (cwd: string) => {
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

describe("mailquilt import & HtmlDocument CLI support", () => {
  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        rmSync(dir, { force: true, recursive: true });
      }
    }
  });

  it("imports MJML and writes a validated Format v7 BlocksDocument with -o", async () => {
    const dir = makeTempDir();
    writeFileSync(
      path.join(dir, "welcome.mjml"),
      `<mjml lang="en"><mj-body><mj-section><mj-column><mj-text><h1>Hello</h1></mj-text></mj-column></mj-section></mj-body></mjml>`,
      "utf-8"
    );

    const run = makeBufferIo(dir);
    const code = await runCli(
      ["import", "welcome.mjml", "-o", "out/welcome.json", "--json"],
      run.io
    );
    expect(code).toBe(0);
    const envelope = JSON.parse(run.getStdout()) as {
      format: string;
      ok?: boolean;
      out: string;
    };
    expect(envelope).toMatchObject({
      format: "mjml",
      ok: true,
      out: "out/welcome.json",
    });

    const stdoutRun = makeBufferIo(dir);
    const stdoutCode = await runCli(
      ["import", "welcome.mjml", "--json"],
      stdoutRun.io
    );
    expect(stdoutCode).toBe(0);
    expect(JSON.parse(stdoutRun.getStdout())).toMatchObject({
      format: "mjml",
      ok: true,
    });

    const saved = JSON.parse(
      readFileSync(path.join(dir, "out/welcome.json"), "utf-8")
    );
    expect(loadDocument(saved)).toMatchObject({ ok: true });
  });

  it("forwards injected stdin/stdout streams from mailquilt mcp to @mailquilt/mcp", async () => {
    const dir = makeTempDir();
    const run = makeBufferIo(dir);
    const pingInput = {
      async *[Symbol.asyncIterator]() {
        yield `${JSON.stringify({ id: 1, jsonrpc: "2.0", method: "ping" })}\n`;
      },
    };
    const code = await runCli(["mcp", "--root", dir], {
      ...run.io,
      stdin: pingInput,
    });
    expect(code).toBe(0);
    expect(JSON.parse(run.getStdout().trim())).toStrictEqual({
      id: 1,
      jsonrpc: "2.0",
      result: {},
    });
  });

  it("renders and checks HtmlDocument JSON files via mailquilt render and mailquilt check", async () => {
    const dir = makeTempDir();
    const htmlDoc = createHtmlEmail({
      html: '<html lang="en"><body><p>Hello {{first_name}}</p></body></html>',
      settings: { language: "en", preheader: "Welcome aboard" },
    });
    writeFileSync(
      path.join(dir, "raw.json"),
      JSON.stringify(htmlDoc, null, 2),
      "utf-8"
    );

    const renderRun = makeBufferIo(dir);
    const renderCode = await runCli(
      ["render", "raw.json", "--text"],
      renderRun.io
    );
    expect(renderCode).toBe(0);
    expect(renderRun.getStdout()).toBe("Hello {{first_name}}");

    const checkRun = makeBufferIo(dir);
    const checkCode = await runCli(
      ["check", "raw.json", "--json"],
      checkRun.io
    );
    expect(checkCode).toBe(0);
    const report = JSON.parse(checkRun.getStdout()) as {
      passed: boolean;
      problemCount: number;
    };
    expect(report).toMatchObject({ passed: true, problemCount: 0 });
  });
});
