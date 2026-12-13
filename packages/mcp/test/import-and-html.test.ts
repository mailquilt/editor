import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { createHtmlEmail, loadDocument } from "@mailquilt/core";
import { afterEach, describe, expect, it } from "vitest";

import { createMcpServer } from "../src/index.js";

const tempDirs: string[] = [];

const makeTempDir = (): string => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mailquilt-mcp-trackb-"));
  tempDirs.push(dir);
  return dir;
};

const parseToolJson = <T>(result: {
  readonly content: readonly [{ readonly text: string }];
}): T => JSON.parse(result.content[0].text) as T;

describe("@mailquilt/mcp import_email & HtmlDocument tools", () => {
  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        rmSync(dir, { force: true, recursive: true });
      }
    }
  });

  it("imports HTML via import_email and writes a valid Blocks JSON file in the workspace", async () => {
    const root = makeTempDir();
    const server = createMcpServer({ root });

    const res = await server.callTool("import_email", {
      content:
        '<html lang="en"><body><h1>Launch</h1><p>Shipped today.</p></body></html>',
      path: "emails/launch.json",
    });
    expect(res.isError).toBeUndefined();
    const payload = parseToolJson<{
      format: string;
      ok: boolean;
      path: string;
    }>(res);
    expect(payload).toMatchObject({
      format: "html",
      ok: true,
      path: "emails/launch.json",
    });

    const saved = JSON.parse(
      readFileSync(path.join(root, "emails/launch.json"), "utf-8")
    );
    expect(loadDocument(saved)).toMatchObject({ ok: true });
  });

  it("supports HtmlDocument in read_email, render_html, render_text, check_email and refuses apply_commands", async () => {
    const root = makeTempDir();
    const server = createMcpServer({ root });
    const htmlDoc = createHtmlEmail({
      html: '<html lang="en"><body><p>Hello {{name}}</p></body></html>',
      settings: { language: "en", preheader: "Hi" },
    });
    writeFileSync(
      path.join(root, "custom.json"),
      JSON.stringify(htmlDoc, null, 2),
      "utf-8"
    );

    const readRes = await server.callTool("read_email", {
      path: "custom.json",
    });
    expect(
      parseToolJson<{ summary: { kind: string } }>(readRes).summary.kind
    ).toBe("html");

    const htmlRes = await server.callTool("render_html", {
      path: "custom.json",
      persona: { id: "p1", name: "Ada", values: { name: "Ada" } },
    });
    expect(parseToolJson<{ html: string }>(htmlRes).html).toContain(
      "Hello Ada"
    );

    const textRes = await server.callTool("render_text", {
      path: "custom.json",
    });
    expect(parseToolJson<{ text: string }>(textRes).text).toBe(
      "Hello {{name}}"
    );

    const checkRes = await server.callTool("check_email", {
      path: "custom.json",
    });
    expect(parseToolJson<{ passed: boolean }>(checkRes).passed).toBe(true);

    const applyRes = await server.callTool("apply_commands", {
      commands: [],
      path: "custom.json",
    });
    expect(applyRes.isError).toBe(true);
  });
});
