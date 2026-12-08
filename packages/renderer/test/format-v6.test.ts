import { createEmail } from "@mailquilt/core";
import type { BlocksDocument, TestPersona } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { checkEmail, renderEmail, renderText } from "../src/index.js";

const buildDynamicDocument = (): BlocksDocument => {
  const email = createEmail();
  email.settings.language = "en";
  email.settings.preheader = "Order update for {{first_name}}";
  email.rows = [
    {
      columns: [
        {
          blocks: [
            {
              id: "heading-1",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { text: "Hello ", type: "text" },
                        {
                          attrs: { fallback: "there", name: "first_name" },
                          type: "mergeTag",
                        },
                        { text: "!", type: "text" },
                      ],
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
              id: "vip-badge",
              props: {
                condition: {
                  match: "all",
                  rules: [{ field: "plan", operator: "equals", value: "pro" }],
                },
                content: {
                  content: [
                    {
                      content: [{ text: "Pro Member Benefit", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
            {
              id: "cta-btn",
              props: {
                href: "https://example.com/u/{{user_id}}",
                label: "Open {{company}} dashboard",
              },
              type: "button",
            },
          ],
          id: "col-hero",
          props: {},
          width: 100,
        },
      ],
      id: "row-hero",
      props: {},
    },
    {
      columns: [
        {
          blocks: [
            {
              id: "item-line",
              props: {
                content: {
                  content: [
                    {
                      content: [
                        { attrs: { name: "item.title" }, type: "mergeTag" },
                        { text: " — ", type: "text" },
                        { attrs: { name: "item.price" }, type: "mergeTag" },
                      ],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "col-loop",
          props: {},
          width: 100,
        },
      ],
      id: "row-loop",
      props: {
        condition: {
          match: "all",
          rules: [{ field: "order.items", operator: "exists" }],
        },
        loop: {
          collection: "order.items",
          itemAlias: "item",
        },
      },
    },
  ];
  return email;
};

describe("Format v6 rendering — Multi-ESP syntax, Conditions & Loops", () => {
  it("emits Liquid syntax for Merge Tags with fallbacks, Conditions, and Loops", async () => {
    const doc = buildDynamicDocument();
    const html = await renderEmail(doc, { mergeTagSyntax: "liquid" });
    expect(html).toContain('{{ first_name | default: "there" }}');
    expect(html).toContain('{% if plan == "pro" %}');
    expect(html).toContain("{% for item in order.items %}");
    expect(html).toContain("{% endfor %}");
    expect(html).toContain("Open {{ company }} dashboard");
  });

  it("emits Handlebars syntax for Merge Tags, Conditions, and Loops", async () => {
    const doc = buildDynamicDocument();
    const html = await renderEmail(doc, { mergeTagSyntax: "handlebars" });
    expect(html).toContain("{{first_name}}");
    expect(html).toContain('{{#if (eq plan "pro")}}');
    expect(html).toContain("{{#each order.items as |item|}}");
    expect(html).toContain("{{/each}}");
  });

  it("emits Jinja and Mailchimp syntaxes with fallbacks", async () => {
    const doc = buildDynamicDocument();
    const jinjaHtml = await renderEmail(doc, { mergeTagSyntax: "jinja" });
    const mailchimpHtml = await renderEmail(doc, {
      mergeTagSyntax: "mailchimp",
    });
    expect(jinjaHtml).toContain('{{ first_name | default("there") }}');
    expect(jinjaHtml).toContain("{% for item in order.items %}");
    expect(mailchimpHtml).toContain("*|FIRST_NAME|*");
    expect(mailchimpHtml).toContain("*|IF:PLAN=pro|*");
  });

  it("supports custom Merge Tag syntax and renderText ESP formatting", async () => {
    const doc = buildDynamicDocument();
    const customSyntax = { close: "]]", open: "[[" } as const;
    const html = await renderEmail(doc, { mergeTagSyntax: customSyntax });
    const liquidText = renderText(doc, { mergeTagSyntax: "liquid" });
    expect(html).toContain("[[first_name]]");
    expect(liquidText).toContain('{{ first_name | default: "there" }}');
    expect(liquidText).toContain("Open {{ company }} dashboard");
  });
});

describe("Format v6 rendering — Persona evaluation", () => {
  it("evaluates Conditions, expands Loops, and substitutes Merge Tags for a Pro persona", async () => {
    const doc = buildDynamicDocument();
    const proPersona: TestPersona = {
      id: "pro",
      name: "Pro VIP",
      values: {
        company: "Acme",
        first_name: "Maya",
        order: {
          items: [
            { price: "$24", title: "Linen Scarf" },
            { price: "$48", title: "Wool Throw" },
          ],
        },
        plan: "pro",
        user_id: "u_99",
      },
    };
    const html = await renderEmail(doc, {
      mergeTagSyntax: "liquid",
      persona: proPersona,
    });
    expect(html).toContain("Hello Maya!");
    expect(html).toContain("Pro Member Benefit");
    expect(html).toContain("Linen Scarf — $24");
    expect(html).toContain("Wool Throw — $48");
    expect(html).not.toContain("{% if");
  });

  it("hides false Conditional blocks/rows and uses Merge Tag fallbacks for a Free persona", async () => {
    const doc = buildDynamicDocument();
    const freePersona: TestPersona = {
      id: "free",
      name: "Free User",
      values: {
        company: "Acme",
        plan: "free",
      },
    };
    const html = await renderEmail(doc, { persona: freePersona });
    const text = renderText(doc, { persona: freePersona });
    expect(html).toContain("Hello there!");
    expect(html).not.toContain("Pro Member Benefit");
    expect(html).not.toContain("item.title");
    expect(text).toContain("HELLO THERE!");
    expect(text).not.toContain("Pro Member Benefit");
  });
});

describe("Format v6 rendering — RTL & Translations", () => {
  it("renders RTL HTML with dir=rtl on html/body, right alignment, and RTL list margin", async () => {
    const doc = createEmail();
    doc.settings.language = "ar";
    doc.settings.direction = "rtl";
    doc.settings.preheader = "أهلاً بك";
    doc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "rtl-text",
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "مرحباً بكم", type: "text" }],
                        type: "paragraph",
                      },
                      {
                        content: [
                          {
                            content: [
                              {
                                content: [{ text: "بند أول", type: "text" }],
                                type: "paragraph",
                              },
                            ],
                            type: "listItem",
                          },
                        ],
                        type: "bulletList",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
            ],
            id: "rtl-col",
            props: {},
            width: 100,
          },
        ],
        id: "rtl-row",
        props: {},
      },
    ];
    const html = await renderEmail(doc);
    expect(html).toMatch(/<html[^>]*\bdir="rtl"/iu);
    expect(html).toMatch(/<body[^>]*\bdir="rtl"/iu);
    expect(html).toContain("text-align:right");
    expect(html).toContain("margin:0 24px 0 0");
  });

  it("renders a translated RTL locale from document.translations in HTML and plain text", async () => {
    const doc = buildDynamicDocument();
    doc.translations = {
      ar: {
        blocks: {
          "cta-btn": { label: "افتح لوحة التحكم" },
          "heading-1": {
            content: {
              content: [
                {
                  content: [{ text: "مرحباً!", type: "text" }],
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
    const html = await renderEmail(doc, { locale: "ar" });
    const text = renderText(doc, { locale: "ar" });
    expect(html).toMatch(/<html[^>]*\bdir="rtl"/iu);
    expect(html).toContain("مرحباً!");
    expect(html).toContain("افتح لوحة التحكم");
    expect(text).toContain("مرحباً!");
  });
});

describe("Format v6 checkEmail governance rules", () => {
  it("reports rtl-direction-mismatch with a 1-click fix for Arabic emails left in LTR", async () => {
    const doc = createEmail();
    doc.settings.language = "ar";
    doc.settings.preheader = "أهلاً بك";
    const problems = await checkEmail(doc);
    const mismatch = problems.find(
      (problem) => problem.code === "rtl-direction-mismatch"
    );
    expect(mismatch).toBeDefined();
    expect(mismatch?.fix?.commands).toStrictEqual([
      { settings: { direction: "rtl" }, type: "updateEmailSettings" },
    ]);
  });

  it("reports missing-translation for an incomplete locale and missing-merge-tag-fallback when required", async () => {
    const doc = buildDynamicDocument();
    doc.translations = {
      fr: {
        blocks: {
          "cta-btn": { label: "Ouvrir" },
        },
      },
    };
    const problems = await checkEmail(doc, {
      locale: "fr",
      requireMergeTagFallbacks: true,
    });
    const codes = problems.map(({ code }) => code);
    expect(codes).toContain("missing-translation");
    expect(codes).toContain("missing-merge-tag-fallback");
  });

  it("adds zero v6 governance problems on a standard v5-equivalent English email", async () => {
    const doc = createEmail();
    doc.settings.language = "en";
    doc.settings.preheader = "Weekly product digest";
    const problems = await checkEmail(doc);
    const v6Codes = problems.filter((problem) =>
      [
        "missing-merge-tag-fallback",
        "missing-translation",
        "rtl-direction-mismatch",
      ].includes(problem.code)
    );
    expect(v6Codes).toStrictEqual([]);
  });
});
