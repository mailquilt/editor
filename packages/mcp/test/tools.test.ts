import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  BLOCK_TYPES,
  createEmail,
  defineCustomBlock,
  ROW_LAYOUTS,
} from "@mailquilt/core";
import { GMAIL_CLIP_BYTES } from "@mailquilt/renderer/internal";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { createMcpServer } from "../src/index.js";
import type { McpToolResult } from "../src/index.js";

const createTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-mcp-tools-"));
  onTestFinished(() => {
    rmSync(dir, { force: true, recursive: true });
  });
  return dir;
};

const parseToolJson = <T = Record<string, unknown>>(result: McpToolResult): T =>
  JSON.parse(result.content[0].text) as T;

describe("@mailquilt/mcp tools", () => {
  it("list_block_types derives Block types, Row layouts, and JSON Schemas dynamically from core", async () => {
    const server = createMcpServer({ root: createTempDir() });

    const all = await server.callTool("list_block_types");
    const payload = parseToolJson<{
      blockTypes: {
        propsSchema: Record<string, unknown> | null;
        type: string;
      }[];
      columnPropsSchema: Record<string, unknown> | null;
      documentVersion: number | null;
      rowLayouts: string[];
      rowPropsSchema: Record<string, unknown> | null;
      settingsSchema: Record<string, unknown> | null;
    }>(all);

    expect(all.isError).toBeUndefined();
    expect({
      allHaveSchemas: payload.blockTypes.every(
        (entry) => entry.propsSchema !== null
      ),
      blockTypes: payload.blockTypes.map(({ type }) => type),
      documentVersion: payload.documentVersion,
      hasDanglingRefs: JSON.stringify(payload).includes('"$ref"'),
      hasSharedSchemas:
        payload.rowPropsSchema !== null &&
        payload.columnPropsSchema !== null &&
        payload.settingsSchema !== null,
      rowLayouts: payload.rowLayouts,
    }).toStrictEqual({
      allHaveSchemas: true,
      blockTypes: BLOCK_TYPES.map(({ type }) => type),
      documentVersion: 7,
      hasDanglingRefs: false,
      hasSharedSchemas: true,
      rowLayouts: [...ROW_LAYOUTS],
    });
  });

  it("list_block_types filters by blockType and refuses unknown types", async () => {
    const server = createMcpServer({ root: createTempDir() });

    const filtered = await server.callTool("list_block_types", {
      blockType: "button",
    });
    const buttonCatalog = parseToolJson<{
      blockTypes: { requiredProps: string[]; type: string }[];
    }>(filtered);
    const unknown = await server.callTool("list_block_types", {
      blockType: "nonexistent",
    });

    expect(filtered.isError).toBeUndefined();
    expect(buttonCatalog.blockTypes).toMatchObject([
      { requiredProps: ["label"], type: "button" },
    ]);
    expect(unknown.isError).toBe(true);
  });

  it("create_email and read_email create, validate, summarize, and guard overwrites", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });

    const created = await server.callTool("create_email", {
      path: "emails/welcome.json",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Welcome aboard", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                    level: 1,
                  },
                  type: "heading",
                },
                {
                  props: {
                    href: "https://example.com/start",
                    label: "Get started",
                  },
                  type: "button",
                },
              ],
            },
          ],
          layout: "100",
        },
      ],
      settings: { language: "en", preheader: "Your workspace is ready." },
    });

    expect(created.isError).toBeUndefined();
    expect(parseToolJson(created)).toMatchObject({
      ok: true,
      path: "emails/welcome.json",
      summary: {
        blockCount: 2,
        rowCount: 1,
        rows: [
          {
            columns: [
              {
                blocks: [
                  { preview: "Welcome aboard", type: "heading" },
                  { preview: "Get started", type: "button" },
                ],
              },
            ],
          },
        ],
      },
    });

    const duplicate = await server.callTool("create_email", {
      path: "emails/welcome.json",
    });
    expect(duplicate.isError).toBe(true);

    const read = await server.callTool("read_email", {
      path: "emails/welcome.json",
    });
    expect(parseToolJson(read)).toMatchObject({
      document: { version: 7 },
      path: "emails/welcome.json",
      summary: { blockCount: 2 },
    });
  });

  it("read_email refuses malformed JSON and invalid documents without repairing them", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });

    writeFileSync(path.join(root, "broken.json"), "{not-json");
    writeFileSync(
      path.join(root, "invalid.json"),
      JSON.stringify({ kind: "blocks", rows: [], settings: {}, version: 4 })
    );

    const broken = await server.callTool("read_email", { path: "broken.json" });
    const invalid = await server.callTool("read_email", {
      path: "invalid.json",
    });

    expect({
      brokenCode: parseToolJson<{ code: string }>(broken).code,
      brokenError: broken.isError,
      invalidCode: parseToolJson<{ code: string }>(invalid).code,
      invalidError: invalid.isError,
    }).toStrictEqual({
      brokenCode: "invalid_json",
      brokenError: true,
      invalidCode: "invalid_document",
      invalidError: true,
    });
  });

  it("apply_commands writes updated JSON and returns createdIds and summary", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });
    const emailPath = path.join(root, "newsletter.json");
    writeFileSync(emailPath, `${JSON.stringify(createEmail(), null, 2)}\n`);

    const applied = await server.callTool("apply_commands", {
      commands: [
        {
          settings: { language: "en", preheader: "April update" },
          type: "updateEmailSettings",
        },
        {
          blockType: "button",
          props: { href: "https://example.com/news", label: "View archive" },
          rowIndex: 1,
          type: "insertBlockInNewRow",
        },
      ],
      path: "newsletter.json",
    });
    const data = parseToolJson<{
      appliedCount: number;
      createdIds: string[];
      ok: boolean;
      summary: { blockCount: number; rowCount: number };
    }>(applied);

    expect(applied.isError).toBeUndefined();
    expect(data).toMatchObject({
      appliedCount: 2,
      ok: true,
      summary: { blockCount: 2, rowCount: 2 },
    });
    expect(data.createdIds).toHaveLength(1);
    expect(readFileSync(emailPath, "utf-8")).toContain("April update");
  });

  it("apply_commands rolls back atomically when a later Command is refused", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });
    const emailPath = path.join(root, "atomic.json");
    const original = `${JSON.stringify(createEmail(), null, 2)}\n`;
    writeFileSync(emailPath, original);

    const refused = await server.callTool("apply_commands", {
      commands: [
        {
          settings: { preheader: "Should never be persisted" },
          type: "updateEmailSettings",
        },
        {
          blockId: "missing-block-id",
          props: { label: "Nope" },
          type: "updateBlockProps",
        },
      ],
      path: "atomic.json",
    });

    expect(refused.isError).toBe(true);
    expect(parseToolJson(refused)).toMatchObject({
      code: "noSuchBlock",
      index: 1,
      ok: false,
      rolledBack: true,
    });
    expect(parseToolJson<{ reason: string }>(refused).reason).toContain(
      "missing-block-id"
    );
    expect(readFileSync(emailPath, "utf-8")).toBe(original);
  });

  it("render_html and render_text render files with UTF-8 size and Gmail 102 KB status", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });

    await server.callTool("create_email", {
      path: "promo.json",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  props: {
                    content: {
                      content: [
                        {
                          content: [{ text: "Spring Release", type: "text" }],
                          type: "paragraph",
                        },
                      ],
                      type: "doc",
                    },
                    level: 1,
                  },
                  type: "heading",
                },
                {
                  props: {
                    href: "{{unsubscribe_url}}",
                    label: "Unsubscribe",
                  },
                  type: "button",
                },
              ],
            },
          ],
          layout: "100",
        },
      ],
      settings: { language: "en", preheader: "New features inside" },
    });

    const renderedHtml = await server.callTool("render_html", {
      path: "promo.json",
    });
    const htmlData = parseToolJson<{
      bytes: number;
      gmailClipped: boolean;
      gmailLimitBytes: number;
      gmailStatus: string;
      html: string;
    }>(renderedHtml);
    const renderedText = await server.callTool("render_text", {
      path: "promo.json",
    });
    const textData = parseToolJson<{ text: string }>(renderedText);

    expect(htmlData.html).toContain("Spring Release");
    expect({
      bytesMatch: htmlData.bytes === Buffer.byteLength(htmlData.html, "utf-8"),
      gmailClipped: htmlData.gmailClipped,
      gmailLimitBytes: htmlData.gmailLimitBytes,
      gmailStatus: htmlData.gmailStatus,
    }).toStrictEqual({
      bytesMatch: true,
      gmailClipped: false,
      gmailLimitBytes: GMAIL_CLIP_BYTES,
      gmailStatus: "ok",
    });
    expect(textData.text).toContain("SPRING RELEASE");
    expect(textData.text).toContain("Unsubscribe: {{unsubscribe_url}}");
  });

  it("check_email returns pass/fail status and Problems for files and inline documents", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });

    await server.callTool("create_email", {
      path: "valid.json",
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  props: {
                    href: "{{unsubscribe_url}}",
                    label: "Unsubscribe",
                  },
                  type: "button",
                },
              ],
            },
          ],
          layout: "100",
        },
      ],
      settings: { language: "en", preheader: "Ready to send" },
    });

    const clean = await server.callTool("check_email", {
      mergeTags: [{ name: "unsubscribe_url", unsubscribe: true }],
      path: "valid.json",
    });
    const inline = await server.callTool("check_email", {
      document: createEmail(),
    });
    const inlineData = parseToolJson<{
      passed: boolean;
      problems: { code: string }[];
    }>(inline);

    expect(parseToolJson(clean)).toMatchObject({
      passed: true,
      problemCount: 0,
    });
    expect(inlineData.passed).toBe(false);
    expect(inlineData.problems.map(({ code }) => code)).toContain(
      "empty-preheader"
    );
  });

  it("get_preview_url returns dev URL when configured, instructions when absent, and rejects traversal", async () => {
    const root = createTempDir();
    vi.stubEnv("MAILQUILT_DEV_URL", "");

    const inactive = await createMcpServer({ root }).callTool(
      "get_preview_url"
    );
    const activeServer = createMcpServer({
      devUrl: "http://127.0.0.1:4173",
      root,
    });
    const active = await activeServer.callTool("get_preview_url", {
      path: "emails/welcome.json",
    });
    const traversal = await activeServer.callTool("get_preview_url", {
      path: "../secret.json",
    });

    expect(parseToolJson(inactive)).toMatchObject({ active: false, url: null });
    expect(parseToolJson<{ message: string }>(inactive).message).toContain(
      "mailquilt dev"
    );
    expect(parseToolJson(active)).toMatchObject({
      active: true,
      url: "http://127.0.0.1:4173/?file=emails%2Fwelcome.json",
    });
    expect(traversal.isError).toBe(true);
  });

  it("refuses path traversal across read_email, create_email, and apply_commands", async () => {
    const base = createTempDir();
    const root = path.join(base, "root");
    const outside = path.join(base, "outside");
    mkdirSync(root);
    mkdirSync(outside);
    writeFileSync(
      path.join(outside, "escape.json"),
      JSON.stringify(createEmail())
    );

    const server = createMcpServer({ root });

    const [readAttempt, createAttempt, applyAttempt] = await Promise.all([
      server.callTool("read_email", { path: "../outside/escape.json" }),
      server.callTool("create_email", { path: "../outside/new.json" }),
      server.callTool("apply_commands", {
        commands: [
          { settings: { language: "en" }, type: "updateEmailSettings" },
        ],
        path: "../outside/escape.json",
      }),
    ]);

    expect([
      {
        code: parseToolJson<{ code: string }>(readAttempt).code,
        isError: readAttempt.isError,
      },
      {
        code: parseToolJson<{ code: string }>(createAttempt).code,
        isError: createAttempt.isError,
      },
      {
        code: parseToolJson<{ code: string }>(applyAttempt).code,
        isError: applyAttempt.isError,
      },
    ]).toStrictEqual([
      { code: "outside_root", isError: true },
      { code: "outside_root", isError: true },
      { code: "outside_root", isError: true },
    ]);
  });

  it("supports html, table, countdown, and custom blocks across list_block_types, create_email, render_html, render_text, and check_email", async () => {
    const promoBlock = defineCustomBlock<{ code: string }>({
      defaults: { code: "SAVE20" },
      description: "Displays a promo code pill.",
      fields: [
        { key: "code", label: "Promo code", required: true, type: "text" },
      ],
      label: "Promo Code",
      renderHtml: (props) => `<p>Use code <strong>${props.code}</strong></p>`,
      renderText: (props) => `Use code ${props.code}`,
      type: "acme:promo",
    });

    const server = createMcpServer({
      customBlocks: [promoBlock],
      root: createTempDir(),
    });

    const catalogResult = await server.callTool("list_block_types");
    const catalog = parseToolJson<{
      blockTypes: { type: string }[];
      customBlocks: { type: string }[];
    }>(catalogResult);
    const filteredCustom = parseToolJson<{
      blockTypes: { type: string }[];
      customBlocks: { type: string }[];
    }>(await server.callTool("list_block_types", { blockType: "acme:promo" }));
    const plainPersonaRender = parseToolJson<{ text: string }>(
      await server.callTool("render_text", {
        document: {
          html: "<p>Hello {{name}}</p>",
          kind: "html",
          settings: {},
          version: 7,
        },
        persona: { name: "Ada" },
      })
    );
    expect({
      blockTypes: ["html", "table", "custom"].every((type) =>
        catalog.blockTypes.some((entry) => entry.type === type)
      ),
      customBlocks: ["countdown", "acme:promo"].every((type) =>
        catalog.customBlocks.some((entry) => entry.type === type)
      ),
      filteredCustomTypes: filteredCustom.customBlocks.map(({ type }) => type),
      plainPersonaText: plainPersonaRender.text,
    }).toStrictEqual({
      blockTypes: true,
      customBlocks: true,
      filteredCustomTypes: ["acme:promo"],
      plainPersonaText: "Hello Ada",
    });

    const created = await server.callTool("create_email", {
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  props: { html: "<p>Special offer</p>" },
                  type: "html",
                },
                {
                  props: {
                    headerRow: true,
                    rows: [
                      [{ text: "Plan" }, { align: "right", text: "Cost" }],
                      [{ text: "Pro" }, { align: "right", text: "$29" }],
                    ],
                  },
                  type: "table",
                },
                {
                  props: {
                    customType: "countdown",
                    data: {
                      label: "Offer ends in",
                      targetDate: "2099-01-01T00:00:00Z",
                    },
                  },
                  type: "custom",
                },
                {
                  props: { customType: "acme:promo" },
                  type: "custom",
                },
              ],
            },
          ],
          layout: "100",
        },
      ],
      settings: { language: "en", preheader: "Limited time offer" },
    });
    const { document } = parseToolJson<{ document: Record<string, unknown> }>(
      created
    );

    const [renderedHtml, renderedText, checked] = await Promise.all([
      server.callTool("render_html", { document }),
      server.callTool("render_text", { document }),
      server.callTool("check_email", { document }),
    ]);
    const htmlPayload = parseToolJson<{ html: string }>(renderedHtml);
    const textPayload = parseToolJson<{ text: string }>(renderedText);

    expect({
      createdOk: created.isError === undefined,
      htmlOk:
        htmlPayload.html.includes("Special offer") &&
        htmlPayload.html.includes('role="table"') &&
        htmlPayload.html.includes("Offer ends in") &&
        htmlPayload.html.includes("SAVE20"),
      passed: parseToolJson<{ passed: boolean }>(checked).passed,
      textOk:
        textPayload.text.includes("Special offer") &&
        textPayload.text.includes("Plan | Cost") &&
        textPayload.text.includes("Offer ends in: Ends 2099-01-01T00:00:00Z") &&
        textPayload.text.includes("Use code SAVE20"),
    }).toStrictEqual({
      createdOk: true,
      htmlOk: true,
      passed: true,
      textOk: true,
    });
  });

  it("check_email supports brand guardrails and compatibility advisories", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });

    const created = await server.callTool("create_email", {
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  props: {
                    backgroundColor: "#92400e",
                    borderRadius: 6,
                    color: "#ffffff",
                    href: "https://acme.example/go",
                    label: "Explore",
                  },
                  type: "button",
                },
              ],
            },
          ],
          layout: "100",
        },
      ],
      settings: { language: "en", preheader: "Spring release" },
    });
    const { document } = parseToolJson<{ document: Record<string, unknown> }>(
      created
    );

    const compatOnly = await server.callTool("check_email", {
      compatibility: true,
      document,
    });
    const compatPayload = parseToolJson<{
      advisoryCount?: number;
      passed: boolean;
      problemCount: number;
      problems: { code: string }[];
    }>(compatOnly);

    const brandChecked = await server.callTool("check_email", {
      brand: {
        colors: [{ name: "Brand Blue", value: "#2f54eb" }, "#ffffff"],
        fonts: ["Georgia, serif"],
      },
      document,
    });
    const brandPayload = parseToolJson<{
      passed: boolean;
      problems: { code: string }[];
    }>(brandChecked);

    const invalid = await server.callTool("check_email", {
      brand: { colors: "not-an-array" },
      document,
    });

    expect({
      brandHasColor: brandPayload.problems.some(
        ({ code }) => code === "brand-color"
      ),
      brandHasFont: brandPayload.problems.some(
        ({ code }) => code === "brand-font"
      ),
      brandPassed: brandPayload.passed,
      compatAdvisoryCount: compatPayload.advisoryCount,
      compatPassed: compatPayload.passed,
      compatProblemCount: compatPayload.problemCount,
      invalidIsError: invalid.isError,
    }).toStrictEqual({
      brandHasColor: true,
      brandHasFont: true,
      brandPassed: false,
      compatAdvisoryCount: 1,
      compatPassed: true,
      compatProblemCount: 0,
      invalidIsError: true,
    });
  });

  it("validates custom blocks in raw rows, skips unchanged commands without touching disk, emits ok:true across all tools and kind:'blocks' in summaries", async () => {
    const root = createTempDir();
    const couponBlock = defineCustomBlock({
      defaults: { code: "SAVE10" },
      fields: [{ key: "code", label: "Code", type: "text" }],
      label: "Coupon",
      renderHtml: (props) => `<p>${String(props.code)}</p>`,
      type: "coupon",
      validate: (props) => {
        const trimmed =
          typeof props.code === "string" ? props.code.trim().toUpperCase() : "";
        return trimmed.startsWith("SAVE")
          ? { ok: true, value: { code: trimmed } }
          : { ok: false, reason: "Coupon code must start with SAVE" };
      },
    });
    const server = createMcpServer({ customBlocks: [couponBlock], root });

    const invalidRawRow = await server.callTool("create_email", {
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "cb-bad",
                  props: { customType: "coupon", data: { code: "BAD" } },
                  type: "custom",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
    });
    const normalizedRawRow = await server.callTool("create_email", {
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "cb-ok",
                  props: {
                    customType: "coupon",
                    data: { code: "  save25  ", extraKey: "strip-me" },
                  },
                  type: "custom",
                },
              ],
              id: "c1",
              props: {},
              width: 100,
            },
          ],
          id: "r1",
          props: {},
        },
      ],
    });
    const normalizedPayload = parseToolJson<{
      document: {
        rows: {
          columns: { blocks: { props: { data: Record<string, unknown> } }[] }[];
        }[];
      };
    }>(normalizedRawRow);
    const normalizedData =
      normalizedPayload.document.rows[0]?.columns[0]?.blocks[0]?.props.data;

    const created = await server.callTool("create_email", {
      path: "noop.json",
    });
    const createdPayload = parseToolJson<{
      ok: boolean;
      summary: { kind?: string };
    }>(created);
    const noopPath = path.join(root, "noop.json");
    const fixedTime = new Date("2020-01-01T00:00:00.000Z");
    utimesSync(noopPath, fixedTime, fixedTime);
    const beforeMtime = statSync(noopPath).mtimeMs;

    const noopApply = await server.callTool("apply_commands", {
      commands: [
        {
          settings: { backgroundColor: "#ffffff" },
          type: "updateEmailSettings",
        },
      ],
      path: "noop.json",
    });
    const noopPayload = parseToolJson<{
      appliedCount: number;
      ok: boolean;
    }>(noopApply);
    const afterMtime = statSync(noopPath).mtimeMs;

    const [catalogRes, readRes, htmlRes, textRes, checkRes, previewRes] =
      await Promise.all([
        server.callTool("list_block_types"),
        server.callTool("read_email", { path: "noop.json" }),
        server.callTool("render_html", { path: "noop.json" }),
        server.callTool("render_text", { path: "noop.json" }),
        server.callTool("check_email", { path: "noop.json" }),
        server.callTool("get_preview_url", { path: "noop.json" }),
      ]);

    const allOk = [
      catalogRes,
      readRes,
      htmlRes,
      textRes,
      checkRes,
      previewRes,
    ].every((res) => parseToolJson<{ ok?: boolean }>(res).ok === true);

    expect({
      allOk,
      invalidRawRowIsError: invalidRawRow.isError,
      noopAppliedCount: noopPayload.appliedCount,
      noopOk: noopPayload.ok,
      normalizedData,
      summaryKind: createdPayload.summary.kind,
      untouchedDisk: beforeMtime === afterMtime,
    }).toStrictEqual({
      allOk: true,
      invalidRawRowIsError: true,
      noopAppliedCount: 0,
      noopOk: true,
      normalizedData: { code: "SAVE25" },
      summaryKind: "blocks",
      untouchedDisk: true,
    });
  });

  it("supports subject, compatibility.features, and trimmed mergeTags in check_email", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });
    await server.callTool("create_email", { path: "sub.json" });

    const checked = await server.callTool("check_email", {
      compatibility: { clients: ["Gmail"], features: ["  border-radius  "] },
      mergeTags: [
        "  first_name  ",
        { name: "  unsub_url  ", unsubscribe: true },
      ],
      path: "sub.json",
      subject: "Hi {{broken",
    });
    const invalidFeature = await server.callTool("check_email", {
      compatibility: { features: ["border_radius"] },
      path: "sub.json",
    });
    const payload = parseToolJson<{
      ok: boolean;
      problems: { code: string; message: string }[];
    }>(checked);
    const unsubProblem = payload.problems.find(
      (p) => p.code === "no-unsubscribe-link"
    );
    expect({
      hasMalformedSubjectTag: payload.problems.some(
        (p) => p.code === "malformed-merge-tag"
      ),
      hasMissingUnsub: unsubProblem !== undefined,
      invalidFeatureError: invalidFeature.isError === true,
      ok: payload.ok,
      trimmedUnsubInMessage:
        unsubProblem?.message.includes("{{unsub_url}}") ?? false,
    }).toStrictEqual({
      hasMalformedSubjectTag: true,
      hasMissingUnsub: true,
      invalidFeatureError: true,
      ok: true,
      trimmedUnsubInMessage: true,
    });
  });

  it("rejects unknown argument keys on MCP tools (honoring additionalProperties: false)", async () => {
    const root = createTempDir();
    const server = createMcpServer({ root });
    await server.callTool("create_email", { path: "strict.json" });

    const [badRead, badCheck] = await Promise.all([
      server.callTool("read_email", {
        path: "strict.json",
        unexpectedFlag: true,
      }),
      server.callTool("check_email", {
        path: "strict.json",
        unknownOpt: 42,
      }),
    ]);

    expect({
      badCheckError: badCheck.isError === true,
      badCheckMentionsKey: badCheck.content[0].text.includes("unknownOpt"),
      badReadError: badRead.isError === true,
      badReadMentionsKey: badRead.content[0].text.includes("unexpectedFlag"),
    }).toStrictEqual({
      badCheckError: true,
      badCheckMentionsKey: true,
      badReadError: true,
      badReadMentionsKey: true,
    });
  });
});
