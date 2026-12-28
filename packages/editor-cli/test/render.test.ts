import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createEditor, createEmail } from "@mailquilt/core";
import { describe, expect, it, onTestFinished } from "vitest";

import { runRender } from "../src/index.js";

const createTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-cli-render-"));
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

const sampleEmail = () => {
  const editor = createEditor({ document: createEmail() });
  editor.apply({
    settings: { language: "en", preheader: "Render test" },
    type: "updateEmailSettings",
  });
  editor.apply({
    blockType: "heading",
    props: {
      content: {
        content: [
          {
            content: [{ text: "Quarterly Notes", type: "text" }],
            type: "paragraph",
          },
        ],
        type: "doc",
      },
      level: 1,
    },
    rowIndex: 0,
    type: "insertBlockInNewRow",
  });
  editor.apply({
    blockType: "social",
    props: {
      links: [{ network: "website", url: "https://example.com" }],
    },
    rowIndex: 2,
    type: "insertBlockInNewRow",
  });
  return editor.getDocument();
};

describe("mailquilt-editor render", () => {
  it("renders HTML to stdout with --social-icons-url", async () => {
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, "email.json"),
      JSON.stringify(sampleEmail(), null, 2)
    );

    const stdoutRun = createBufferIo(dir);
    const code = await runRender(
      ["email.json", "--social-icons-url", "https://cdn.example.com/icons/"],
      stdoutRun.io
    );

    expect(code).toBe(0);
    expect(stdoutRun.getStderr()).toBe("");
    expect(stdoutRun.getStdout()).toContain("Quarterly Notes");
    expect(stdoutRun.getStdout()).toContain(
      "https://cdn.example.com/icons/website-color.png"
    );
  });

  it("writes HTML to --out without printing to stdout", async () => {
    const dir = createTempDir();
    writeFileSync(path.join(dir, "email.json"), JSON.stringify(sampleEmail()));

    const fileRun = createBufferIo(dir);
    const outCode = await runRender(
      ["email.json", "--out", "out/email.html"],
      fileRun.io
    );

    expect(outCode).toBe(0);
    expect(fileRun.getStdout()).toBe("");
    expect(readFileSync(path.join(dir, "out/email.html"), "utf-8")).toContain(
      "Quarterly Notes"
    );
  });

  it("renders plain text with --text", async () => {
    const dir = createTempDir();
    writeFileSync(path.join(dir, "email.json"), JSON.stringify(sampleEmail()));

    const run = createBufferIo(dir);
    const code = await runRender(["email.json", "--text"], run.io);
    expect(code).toBe(0);
    expect(run.getStdout()).toContain("QUARTERLY NOTES");
    expect(run.getStdout()).toContain("Website: https://example.com");
  });

  it("exits non-zero with a clear stderr message when the document is refused or invalid JSON", async () => {
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, "refused.json"),
      JSON.stringify({ kind: "blocks", rows: [], settings: {}, version: 4 })
    );
    writeFileSync(path.join(dir, "broken.json"), "{bad");

    const refusedRun = createBufferIo(dir);
    await expect(runRender(["refused.json"], refusedRun.io)).resolves.toBe(1);
    expect(refusedRun.getStderr()).toContain("document refused");

    const brokenRun = createBufferIo(dir);
    await expect(runRender(["broken.json"], brokenRun.io)).resolves.toBe(1);
    expect(brokenRun.getStderr()).toContain("invalid JSON");
  });
});
