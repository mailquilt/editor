import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { runCheck, runRender } from "../src/index.js";

const makeIo = (cwd: string) => {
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

const buildSampleEmail = (): BlocksDocument => {
  const email = createEmail();
  email.settings.language = "en";
  email.settings.preheader = "Order update";
  email.rows = [
    {
      columns: [
        {
          blocks: [
            {
              id: "greeting",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { text: "Hi ", type: "text" },
                        {
                          attrs: { fallback: "friend", name: "first_name" },
                          type: "mergeTag",
                        },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
            {
              id: "pro-only",
              props: {
                condition: {
                  match: "all",
                  rules: [{ field: "plan", operator: "equals", value: "pro" }],
                },
                content: {
                  content: [
                    {
                      content: [{ text: "VIP Discount", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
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
  email.translations = {
    ar: {
      blocks: {
        greeting: {
          content: {
            content: [
              {
                content: [{ text: "مرحباً", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
      },
      direction: "rtl",
      preheader: "تحديث الطلب",
    },
  };
  return email;
};

describe("CLI Format v6 flags (--syntax, --persona, --locale, --require-fallbacks)", () => {
  it("renders Liquid syntax and Persona evaluation via mailquilt-editor render", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "mq-cli-v6-"));
    try {
      await writeFile(
        path.join(dir, "email.json"),
        JSON.stringify(buildSampleEmail()),
        "utf-8"
      );
      const liquidRun = makeIo(dir);
      const liquidExit = await runRender(
        ["email.json", "--syntax", "liquid"],
        liquidRun.io
      );
      const personaRun = makeIo(dir);
      const personaExit = await runRender(
        ["email.json", "--persona", '{"first_name":"Sam","plan":"free"}'],
        personaRun.io
      );
      expect(liquidExit).toBe(0);
      expect(liquidRun.getStdout()).toContain(
        '{{ first_name | default: "friend" }}'
      );
      expect(personaExit).toBe(0);
      expect(personaRun.getStdout()).toContain("Hi Sam");
      expect(personaRun.getStdout()).not.toContain("VIP Discount");
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("renders a translated RTL locale and checks translation completeness via mailquilt-editor check", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "mq-cli-v6-"));
    try {
      await writeFile(
        path.join(dir, "email.json"),
        JSON.stringify(buildSampleEmail()),
        "utf-8"
      );
      const renderRun = makeIo(dir);
      const renderExit = await runRender(
        ["email.json", "--locale", "ar"],
        renderRun.io
      );
      const checkRun = makeIo(dir);
      const checkExit = await runCheck(
        ["email.json", "--locale", "ar", "--json"],
        checkRun.io
      );
      const report = JSON.parse(checkRun.getStdout()) as {
        problems: { code: string }[];
      };
      expect(renderExit).toBe(0);
      expect(renderRun.getStdout()).toMatch(/<html[^>]*\bdir="rtl"/iu);
      expect(renderRun.getStdout()).toContain("مرحباً");
      expect(checkExit).toBe(1);
      expect(report.problems.map(({ code }) => code)).toContain(
        "missing-translation"
      );
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });
});
