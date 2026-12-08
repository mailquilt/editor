import { createEmail } from "@mailquilt/core";
import type { BlocksDocument } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { dispatchTool } from "../src/tools.js";

const buildDynamicDoc = (): BlocksDocument => {
  const email = createEmail();
  email.settings.language = "en";
  email.settings.preheader = "Hello";
  email.rows = [
    {
      columns: [
        {
          blocks: [
            {
              id: "b-text",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { text: "Hi ", type: "text" },
                        {
                          attrs: { fallback: "there", name: "first_name" },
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
              id: "b-vip",
              props: {
                condition: {
                  match: "all",
                  rules: [{ field: "plan", operator: "equals", value: "pro" }],
                },
                content: {
                  content: [
                    {
                      content: [{ text: "VIP Only", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "c-1",
          props: {},
          width: 100,
        },
      ],
      id: "r-1",
      props: {},
    },
  ];
  email.translations = {
    ar: {
      blocks: {
        "b-text": {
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
      preheader: "أهلاً",
    },
  };
  return email;
};

describe("MCP tools Format v6 options", () => {
  it("supports mergeTagSyntax, locale, and persona in render_html and render_text", async () => {
    const context = { root: process.cwd() };
    const document = buildDynamicDoc();

    const liquidRes = await dispatchTool(context, "render_html", {
      document,
      mergeTagSyntax: "liquid",
    });
    const personaRes = await dispatchTool(context, "render_text", {
      document,
      persona: { id: "free", name: "Free", values: { plan: "free" } },
    });
    const rtlRes = await dispatchTool(context, "render_html", {
      document,
      locale: "ar",
    });

    const liquidData = JSON.parse(liquidRes?.content[0].text ?? "{}") as {
      html: string;
    };
    const personaData = JSON.parse(personaRes?.content[0].text ?? "{}") as {
      text: string;
    };
    const rtlData = JSON.parse(rtlRes?.content[0].text ?? "{}") as {
      html: string;
    };

    expect(liquidData.html).toContain('{{ first_name | default: "there" }}');
    expect(liquidData.html).toContain('{% if plan == "pro" %}');
    expect(personaData.text).toContain("Hi there");
    expect(personaData.text).not.toContain("VIP Only");
    expect(rtlData.html).toMatch(/<html[^>]*\bdir="rtl"/iu);
  });

  it("supports locale and requireMergeTagFallbacks in check_email", async () => {
    const context = { root: process.cwd() };
    const document = buildDynamicDoc();
    const res = await dispatchTool(context, "check_email", {
      document,
      locale: "ar",
    });
    const data = JSON.parse(res?.content[0].text ?? "{}") as {
      passed: boolean;
      problems: { code: string }[];
    };
    expect(data.passed).toBe(false);
    expect(data.problems.map(({ code }) => code)).toContain(
      "missing-translation"
    );
  });
});
