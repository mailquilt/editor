import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createEditor, createEmail } from "@mailquilt/core";
import { describe, expect, it, onTestFinished } from "vitest";

import { runCheck } from "../src/index.js";

const createTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-cli-check-"));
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

const buildCleanEmail = () => {
  const editor = createEditor({ document: createEmail() });
  editor.apply({
    settings: { language: "en", preheader: "Everything passes." },
    type: "updateEmailSettings",
  });
  editor.apply({
    blockType: "button",
    props: {
      href: "{{unsubscribe_url}}",
      label: "Unsubscribe",
    },
    rowIndex: 1,
    type: "insertBlockInNewRow",
  });
  return editor.getDocument();
};

describe("mailquilt-editor check", () => {
  it("exits 0 for a clean email in both human-readable and --json modes", async () => {
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, "clean.json"),
      JSON.stringify(buildCleanEmail())
    );

    const textRun = createBufferIo(dir);
    await expect(runCheck(["clean.json"], textRun.io)).resolves.toBe(0);
    expect(textRun.getStdout()).toContain("no Problems found");

    const jsonRun = createBufferIo(dir);
    await expect(
      runCheck(
        [
          "clean.json",
          "--json",
          "--merge-tags",
          '[{"name":"unsubscribe_url","unsubscribe":true}]',
        ],
        jsonRun.io
      )
    ).resolves.toBe(0);
    expect(JSON.parse(jsonRun.getStdout())).toStrictEqual({
      file: "clean.json",
      passed: true,
      problemCount: 0,
      problems: [],
    });
  });

  it("exits non-zero when Problems exist and supports --merge-tags from a file", async () => {
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, "missing.json"),
      JSON.stringify(createEmail())
    );
    writeFileSync(
      path.join(dir, "tags.json"),
      JSON.stringify([{ name: "unsubscribe_url", unsubscribe: true }])
    );

    const run = createBufferIo(dir);
    await expect(
      runCheck(["missing.json", "--json", "--merge-tags", "tags.json"], run.io)
    ).resolves.toBe(1);
    const report = JSON.parse(run.getStdout()) as {
      passed: boolean;
      problemCount: number;
      problems: { code: string }[];
    };
    expect(report.passed).toBe(false);
    expect(report.problemCount).toBeGreaterThan(0);
    expect(report.problems.map(({ code }) => code)).toContain(
      "no-unsubscribe-link"
    );
  });

  it("fails on a refused document in both modes", async () => {
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, "invalid.json"),
      JSON.stringify({ kind: "blocks", rows: [], settings: {}, version: 4 })
    );

    const textRun = createBufferIo(dir);
    await expect(runCheck(["invalid.json"], textRun.io)).resolves.toBe(1);
    expect(textRun.getStderr()).toContain("document refused");

    const jsonRun = createBufferIo(dir);
    await expect(
      runCheck(["invalid.json", "--json"], jsonRun.io)
    ).resolves.toBe(1);
    const parsed = JSON.parse(jsonRun.getStdout()) as {
      error: string;
      passed: boolean;
    };
    expect(parsed.passed).toBe(false);
    expect(parsed.error).toContain("document refused");
  });

  it("fails under --strict when a document requires version migration", async () => {
    const dir = createTempDir();
    const v3Doc = { ...buildCleanEmail(), version: 3 };
    writeFileSync(path.join(dir, "v3.json"), JSON.stringify(v3Doc));

    const normalRun = createBufferIo(dir);
    await expect(runCheck(["v3.json"], normalRun.io)).resolves.toBe(0);

    const strictRun = createBufferIo(dir);
    await expect(
      runCheck(["v3.json", "--strict", "--json"], strictRun.io)
    ).resolves.toBe(1);
    const report = JSON.parse(strictRun.getStdout()) as {
      migratedFrom: number;
      passed: boolean;
      strictFailure: string;
    };
    expect(report.passed).toBe(false);
    expect(report.migratedFrom).toBe(3);
    expect(report.strictFailure).toContain("version 3");
  });

  it("supports --brand rules and non-blocking --compatibility advisories", async () => {
    const dir = createTempDir();
    const editor = createEditor({ document: buildCleanEmail() });
    editor.apply({
      style: { buttonBorderRadius: 8 },
      type: "updateEmailStyle",
    });
    const emailFile = path.join(dir, "styled.json");
    writeFileSync(emailFile, JSON.stringify(editor.getDocument()));

    // Compatibility advisories alone keep exit code 0 and passed: true.
    const compatRun = createBufferIo(dir);
    const compatExit = await runCheck(
      ["styled.json", "--compatibility", "--json"],
      compatRun.io
    );
    const compatReport = JSON.parse(compatRun.getStdout()) as {
      advisoryCount?: number;
      passed: boolean;
      problemCount: number;
      problems: { code: string; severity?: string }[];
    };
    expect({
      advisoryCount: compatReport.advisoryCount,
      exitCode: compatExit,
      firstCode: compatReport.problems[0]?.code,
      passed: compatReport.passed,
      problemCount: compatReport.problemCount,
    }).toStrictEqual({
      advisoryCount: 1,
      exitCode: 0,
      firstCode: "client-compatibility",
      passed: true,
      problemCount: 0,
    });

    // Brand violations fail exit code 1.
    const brandFile = path.join(dir, "brand.json");
    writeFileSync(
      brandFile,
      JSON.stringify({ colors: ["#111111"], fonts: ["Georgia, serif"] })
    );
    const brandRun = createBufferIo(dir);
    const brandExit = await runCheck(
      ["styled.json", "--brand", "brand.json", "--json"],
      brandRun.io
    );
    const brandReport = JSON.parse(brandRun.getStdout()) as {
      passed: boolean;
      problems: { code: string }[];
    };
    expect({
      exitCode: brandExit,
      hasColor: brandReport.problems.some(({ code }) => code === "brand-color"),
      hasFont: brandReport.problems.some(({ code }) => code === "brand-font"),
      passed: brandReport.passed,
    }).toStrictEqual({
      exitCode: 1,
      hasColor: true,
      hasFont: true,
      passed: false,
    });

    // Invalid --brand fails gracefully.
    const badBrand = createBufferIo(dir);
    const badExit = await runCheck(
      ["styled.json", "--brand", '{"colors": 123}'],
      badBrand.io
    );
    expect({
      exitCode: badExit,
      stderr: badBrand.getStderr(),
    }).toStrictEqual({
      exitCode: 1,
      stderr: expect.stringContaining("invalid --brand"),
    });
  });

  it("rejects unknown --brand keys and supports --subject and compatibility filter flags", async () => {
    const dir = createTempDir();
    const email = createEmail();
    email.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "b1",
                props: {
                  borderRadius: 12,
                  href: "https://example.com",
                  label: "Open",
                },
                type: "button",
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
    ];
    email.settings.language = "en";
    email.settings.preheader = "Ready";
    writeFileSync(
      path.join(dir, "btn.json"),
      JSON.stringify(email, null, 2),
      "utf-8"
    );

    const unknownBrand = createBufferIo(dir);
    const unknownBrandExit = await runCheck(
      ["btn.json", "--brand", '{"unknownRule": true}'],
      unknownBrand.io
    );

    const subjectRun = createBufferIo(dir);
    const subjectExit = await runCheck(
      ["btn.json", "--subject", "Hello {{broken", "--json"],
      subjectRun.io
    );
    const subjectPayload = JSON.parse(subjectRun.getStdout()) as {
      passed: boolean;
      problems: { code: string }[];
    };

    const compatRun = createBufferIo(dir);
    const compatExit = await runCheck(
      [
        "btn.json",
        "--compatibility-features",
        "border-radius",
        "--compatibility-clients",
        "Classic Outlook",
        "--json",
      ],
      compatRun.io
    );
    const compatPayload = JSON.parse(compatRun.getStdout()) as {
      advisoryCount?: number;
      passed: boolean;
      problems: { compatibility?: { feature: string } }[];
    };

    expect({
      compatAdvisories: compatPayload.advisoryCount,
      compatExit,
      compatFeatures: compatPayload.problems.map(
        (p) => p.compatibility?.feature
      ),
      subjectExit,
      subjectHasMalformed: subjectPayload.problems.some(
        (p) => p.code === "malformed-merge-tag"
      ),
      unknownBrandExit,
    }).toStrictEqual({
      compatAdvisories: 1,
      compatExit: 0,
      compatFeatures: ["border-radius"],
      subjectExit: 1,
      subjectHasMalformed: true,
      unknownBrandExit: 1,
    });
  });

  it("supports brand.requireSelfHostedSocialIcons as a non-blocking advisory and validates its type", async () => {
    const dir = createTempDir();
    const editor = createEditor({ document: buildCleanEmail() });
    editor.apply({
      blockType: "social",
      props: {
        links: [{ network: "website", url: "https://example.com" }],
      },
      rowIndex: 2,
      type: "insertBlockInNewRow",
    });
    writeFileSync(
      path.join(dir, "social.json"),
      JSON.stringify(editor.getDocument())
    );

    const advisoryRun = createBufferIo(dir);
    const advisoryExit = await runCheck(
      [
        "social.json",
        "--brand",
        '{"requireSelfHostedSocialIcons":true}',
        "--json",
      ],
      advisoryRun.io
    );
    const advisoryReport = JSON.parse(advisoryRun.getStdout()) as {
      advisoryCount?: number;
      passed: boolean;
      problemCount: number;
      problems: { code: string; customCode?: string; severity?: string }[];
    };

    const customUrlRun = createBufferIo(dir);
    const customUrlExit = await runCheck(
      [
        "social.json",
        "--brand",
        '{"requireSelfHostedSocialIcons":true}',
        "--social-icons-url",
        "https://cdn.example.com/email-icons",
        "--json",
      ],
      customUrlRun.io
    );
    const customUrlReport = JSON.parse(customUrlRun.getStdout()) as {
      passed: boolean;
      problems: unknown[];
    };

    const invalidTypeRun = createBufferIo(dir);
    const invalidTypeExit = await runCheck(
      ["social.json", "--brand", '{"requireSelfHostedSocialIcons":"yes"}'],
      invalidTypeRun.io
    );

    expect({
      advisoryCount: advisoryReport.advisoryCount,
      advisoryExit,
      advisoryPassed: advisoryReport.passed,
      advisoryProblemCount: advisoryReport.problemCount,
      customCodes: advisoryReport.problems.map((p) => p.customCode),
      customUrlExit,
      customUrlProblems: customUrlReport.problems,
      invalidTypeExit,
    }).toStrictEqual({
      advisoryCount: 1,
      advisoryExit: 0,
      advisoryPassed: true,
      advisoryProblemCount: 0,
      customCodes: ["brand-self-hosted-social-icons"],
      customUrlExit: 0,
      customUrlProblems: [],
      invalidTypeExit: 1,
    });
    expect(invalidTypeRun.getStderr()).toContain(
      "requireSelfHostedSocialIcons must be a boolean"
    );
  });
});
