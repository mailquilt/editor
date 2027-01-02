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
  it("renders RTL HTML with dir=rtl on html, body, columns, headings, paragraphs, and lists without direction:ltr", async () => {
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
                id: "rtl-heading",
                props: {
                  content: {
                    content: [
                      {
                        content: [
                          { text: "العنوان الرئيسي (RTL)", type: "text" },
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
                      {
                        content: [
                          {
                            content: [
                              {
                                content: [{ text: "خطوة أولى", type: "text" }],
                                type: "paragraph",
                              },
                            ],
                            type: "listItem",
                          },
                        ],
                        type: "orderedList",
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
    expect(html).not.toContain("direction:ltr");
    expect(html).toMatch(
      /<html[^>]*\bdir="rtl"[\s\S]*<body[^>]*\bdir="rtl"[\s\S]*<div dir="rtl" class="mj-column-per-100/u
    );
    expect(html).toMatch(
      /<h1 dir="rtl" style="[^"]*direction:rtl[\s\S]*<p dir="rtl" style="[^"]*direction:rtl/u
    );
    expect(html).toMatch(
      /<ul dir="rtl" style="margin:0 24px 0 0;padding:0;direction:rtl"><li dir="rtl" style="[^"]*direction:rtl/u
    );
    expect(html).toMatch(
      /<ol dir="rtl" style="margin:0 24px 0 0;padding:0;direction:rtl"><li dir="rtl" style="[^"]*direction:rtl/u
    );
  });

  it("renders RTL tables and menus with dir=rtl without breaking multi-column Outlook wrappers", async () => {
    const doc = createEmail();
    doc.settings.language = "ar";
    doc.settings.direction = "rtl";
    doc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "rtl-table",
                props: {
                  rows: [
                    [{ text: "المحصول" }, { text: "السعر" }],
                    [{ text: "إثيوبيا" }, { text: "$18" }],
                  ],
                },
                type: "table",
              },
            ],
            id: "rtl-table-col",
            props: {},
            width: 100,
          },
        ],
        id: "rtl-table-row",
        props: {},
      },
      {
        columns: [
          {
            blocks: [
              {
                id: "rtl-menu",
                props: {
                  links: [
                    { label: "المتجر", url: "https://example.com/shop" },
                    { label: "طلباتي", url: "https://example.com/orders" },
                  ],
                },
                type: "menu",
              },
            ],
            id: "rtl-col-1",
            props: {},
            width: 50,
          },
          {
            blocks: [
              {
                id: "rtl-col-2-text",
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "عمود ثانٍ", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "text",
              },
            ],
            id: "rtl-col-2",
            props: {},
            width: 50,
          },
        ],
        id: "rtl-menu-two-col",
        props: {},
      },
    ];
    const html = await renderEmail(doc);
    expect(html).toMatch(
      /<table dir="rtl" role="table"[^>]*direction:rtl;[\s\S]*<th scope="col" align="right"/u
    );
    expect(html).toMatch(
      /<div dir="rtl" style="font-size:0px !important;line-height:0px !important;direction:rtl;">/u
    );
    expect(html).toMatch(
      /<table dir="rtl" role="presentation" border="0" cellpadding="0" cellspacing="0" align="right">/u
    );
    // Second column in a row after a Menu block must still receive Outlook dir="rtl"
    expect(html).toContain(
      '<!--[if mso | IE]></td><td dir="rtl" class="mq-column-outlook"'
    );
    // Menu cells inside MSO table must not have spurious dir attributes injected
    expect(html).not.toContain('<td dir="rtl" style="padding:0px');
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
    const problems = await checkEmail(doc, { html: "" });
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
      html: "",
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
    const problems = await checkEmail(doc, { html: "" });
    const v6Codes = problems.filter((problem) =>
      [
        "missing-merge-tag-fallback",
        "missing-translation",
        "rtl-direction-mismatch",
      ].includes(problem.code)
    );
    expect(v6Codes).toStrictEqual([]);
  });

  it("scopes loop itemAlias variables without false-positive unknown-merge-tag and validates loop/condition fields", async () => {
    const doc = buildDynamicDocument();
    doc.settings.language = "en";
    doc.settings.preheader = "Your order";

    const validProblems = await checkEmail(doc, {
      html: "",
      mergeTags: [
        { name: "first_name" },
        { name: "company" },
        { name: "user_id" },
        { name: "plan" },
        { name: "order.items" },
      ],
    });
    expect(
      validProblems.filter((problem) => problem.code === "unknown-merge-tag")
    ).toStrictEqual([]);

    const missingFields = await checkEmail(doc, {
      html: "",
      mergeTags: [
        { name: "first_name" },
        { name: "company" },
        { name: "user_id" },
      ],
    });
    const unknownFields = missingFields
      .filter((problem) => problem.code === "unknown-merge-tag")
      .map((problem) => `${problem.field}:${problem.mergeTag}`)
      .toSorted();
    expect(unknownFields).toStrictEqual([
      "condition:order.items",
      "condition:plan",
      "loop:order.items",
    ]);
  });

  it("evaluates unsubscribe and unknown-merge-tag against template tags even when a persona is active", async () => {
    const doc = createEmail();
    doc.settings.language = "en";
    doc.settings.preheader = "Update";
    doc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "t1",
                props: {
                  content: {
                    content: [
                      {
                        content: [
                          { text: "Hi ", type: "text" },
                          { attrs: { name: "typo_tag" }, type: "mergeTag" },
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
                id: "b1",
                props: {
                  href: "{{unsubscribe_url}}",
                  label: "Unsubscribe from updates",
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

    const problems = await checkEmail(doc, {
      html: "",
      mergeTags: [
        { name: "first_name" },
        { name: "unsubscribe_url", unsubscribe: true },
      ],
      persona: {
        id: "p1",
        name: "Ada",
        values: {
          typo_tag: "ResolvedByPersona",
          unsubscribe_url: "https://acme.example/unsub",
        },
      },
    });
    expect(problems.some((p) => p.code === "no-unsubscribe-link")).toBe(false);
    expect(
      problems.some(
        (p) => p.code === "unknown-merge-tag" && p.mergeTag === "typo_tag"
      )
    ).toBe(true);
  });

  it("checks rtl-direction-mismatch on the active locale and targets missing-translation fields accurately", async () => {
    const enBase = buildDynamicDocument();
    enBase.settings.language = "en";
    enBase.settings.preheader = "Order update";
    enBase.translations = {
      ar: {
        blocks: {},
        direction: "ltr",
      },
    };
    const arProblems = await checkEmail(enBase, { html: "", locale: "ar" });
    expect(arProblems.some((p) => p.code === "rtl-direction-mismatch")).toBe(
      true
    );
    const missingPreheader = arProblems.find(
      (p) => p.code === "missing-translation"
    );
    expect(missingPreheader?.field).toBe("preheader");
    expect(missingPreheader?.blockId).toBeUndefined();

    // French translation on an Arabic base left in LTR must not report rtl-direction-mismatch.
    const arBase = createEmail();
    arBase.settings.language = "ar";
    arBase.settings.preheader = "تحديث";
    arBase.translations = {
      fr: { blocks: {}, direction: "ltr", preheader: "Mise à jour" },
    };
    const frProblems = await checkEmail(arBase, { html: "", locale: "fr" });
    expect(frProblems.some((p) => p.code === "rtl-direction-mismatch")).toBe(
      false
    );
  });

  it("prevents ESP delimiter and HTML injection in condition wrappers across all syntaxes", async () => {
    const doc = createEmail();
    const [firstRow] = doc.rows;
    if (!firstRow) {
      throw new Error("Expected initial row");
    }
    doc.rows[0] = {
      ...firstRow,
      props: {
        condition: {
          match: "all",
          rules: [
            {
              field: "plan",
              operator: "equals",
              value: 'pro" %}<script>alert(1)</script>|*{{x}}*|',
            },
          ],
        },
      },
    };
    const [liquid, mailchimp, handlebars, jinja] = await Promise.all([
      renderEmail(doc, { mergeTagSyntax: "liquid" }),
      renderEmail(doc, { mergeTagSyntax: "mailchimp" }),
      renderEmail(doc, { mergeTagSyntax: "handlebars" }),
      renderEmail(doc, { mergeTagSyntax: "jinja" }),
    ]);

    expect({
      handlebarsHasScript: handlebars.includes("<script>"),
      jinjaHasScript: jinja.includes("<script>"),
      liquidHasBreakout:
        liquid.includes("%}<script>") || liquid.includes("<script>"),
      mailchimpHasBreakout:
        mailchimp.includes("<script>") || mailchimp.includes("|*<script>"),
    }).toStrictEqual({
      handlebarsHasScript: false,
      jinjaHasScript: false,
      liquidHasBreakout: false,
      mailchimpHasBreakout: false,
    });
  });

  it("rewrites mergeTagSyntax across all block types, rich-text links, background images, language, and custom blocks", async () => {
    const doc = createEmail();
    doc.settings.language = "{{lang}}";
    doc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "t1",
                props: {
                  content: {
                    content: [
                      {
                        content: [
                          {
                            marks: [
                              {
                                attrs: { href: "https://example.com/{{slug}}" },
                                type: "link",
                              },
                            ],
                            text: "Hi {{first_name}}",
                            type: "text",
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
                id: "m1",
                props: {
                  links: [
                    {
                      label: "{{nav_label}}",
                      url: "https://example.com/{{nav}}",
                    },
                  ],
                },
                type: "menu",
              },
              {
                id: "s1",
                props: {
                  links: [
                    { network: "website", url: "https://example.com/{{soc}}" },
                  ],
                },
                type: "social",
              },
              {
                id: "i1",
                props: {
                  alt: "{{img_alt}}",
                  href: "https://example.com/{{img_href}}",
                  src: "https://cdn.example/{{img_src}}.png",
                },
                type: "image",
              },
              {
                id: "tb1",
                props: {
                  rows: [[{ text: "{{cell_val}}" }]],
                },
                type: "table",
              },
              {
                id: "h1",
                props: { html: "<p>{{raw_tag}}</p>" },
                type: "html",
              },
              {
                id: "c1",
                props: {
                  customType: "countdown",
                  data: {
                    label: "{{cd_label}}",
                    targetDate: "{{cd_date}}",
                  },
                },
                type: "custom",
              },
            ],
            id: "col-all",
            props: {
              backgroundImage: { url: "https://cdn.example/{{col_bg}}.png" },
            },
            width: 100,
          },
        ],
        id: "row-all",
        props: {
          backgroundImage: { url: "https://cdn.example/{{row_bg}}.png" },
        },
      },
    ];

    const html = await renderEmail(doc, { mergeTagSyntax: "mailchimp" });
    expect({
      cell: html.includes("*|CELL_VAL|*"),
      colBg: html.includes("*|COL_BG|*"),
      countdown: html.includes("*|CD_LABEL|*"),
      htmlBlock: html.includes("*|RAW_TAG|*"),
      imgAlt: html.includes("*|IMG_ALT|*"),
      imgHref: html.includes("*|IMG_HREF|*"),
      imgSrc: html.includes("*|IMG_SRC|*"),
      lang: html.includes('lang="*|LANG|*"'),
      linkHref: html.includes("*|SLUG|*"),
      menuLabel: html.includes("*|NAV_LABEL|*"),
      menuUrl: html.includes("*|NAV|*"),
      plainText: html.includes("*|FIRST_NAME|*"),
      rowBg: html.includes("*|ROW_BG|*"),
      socialUrl: html.includes("*|SOC|*"),
    }).toStrictEqual({
      cell: true,
      colBg: true,
      countdown: true,
      htmlBlock: true,
      imgAlt: true,
      imgHref: true,
      imgSrc: true,
      lang: true,
      linkHref: true,
      menuLabel: true,
      menuUrl: true,
      plainText: true,
      rowBg: true,
      socialUrl: true,
    });
  });

  it("handles RTL phone left alignment, button/social defaults, and stackOnPhone:false MSO dir=rtl", async () => {
    const doc = createEmail();
    doc.settings.language = "ar";
    doc.settings.direction = "rtl";
    doc.rows = [
      {
        columns: [
          {
            blocks: [
              {
                id: "rtl-txt",
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "مرحبا", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                  phone: { align: "left" },
                },
                type: "text",
              },
              {
                id: "rtl-btn",
                props: { href: "https://example.com", label: "اشترِ" },
                type: "button",
              },
              {
                id: "rtl-soc",
                props: {
                  links: [{ network: "website", url: "https://example.com" }],
                },
                type: "social",
              },
            ],
            id: "c1",
            props: {},
            width: 50,
          },
          {
            blocks: [],
            id: "c2",
            props: {},
            width: 50,
          },
        ],
        id: "r1",
        props: { stackOnPhone: false },
      },
    ];
    const html = await renderEmail(doc);
    expect({
      btnRight:
        html.includes('align="right"') && !html.includes('align="left"'),
      msoGroupRtl: html.includes(
        '<table dir="rtl" border="0" cellpadding="0" cellspacing="0" role="presentation" >'
      ),
      phoneAlignLeft: html.includes("text-align:left !important;"),
    }).toStrictEqual({
      btnRight: true,
      msoGroupRtl: true,
      phoneAlignLeft: true,
    });
  });

  it("supports custom rules, deduplication, and source rowId fix mapping on expanded persona loops", async () => {
    const doc = buildDynamicDocument();
    const loopColumn = doc.rows[1]?.columns[0];
    if (!loopColumn) {
      throw new Error("Expected loop column");
    }
    loopColumn.blocks.push({
      id: "loop-img",
      props: { src: "https://cdn.example/item.png" },
      type: "image",
    });
    const persona: TestPersona = {
      id: "p-loop",
      name: "Loop",
      values: {
        company: "Acme",
        first_name: "Maya",
        order: {
          items: [
            { price: "$10", title: "A" },
            { price: "$20", title: "B" },
          ],
        },
        plan: "pro",
        user_id: "u1",
      },
    };
    let seenText = "";
    const problems = await checkEmail(doc, {
      persona,
      rules: [
        ({ text }) => {
          seenText = text;
          return [{ code: "ok-rule", message: "ran" }];
        },
      ],
    });
    const imgProblems = problems.filter((p) => p.code === "image-without-alt");
    expect({
      customRuleRan: problems.some((p) => p.customCode === "ok-rule"),
      dedupedImgCount: imgProblems.length,
      mappedRowId: imgProblems[0]?.rowId,
      textHasLoopItems:
        seenText.includes("A — $10") && seenText.includes("B — $20"),
    }).toStrictEqual({
      customRuleRan: true,
      dedupedImgCount: 1,
      mappedRowId: "row-loop",
      textHasLoopItems: true,
    });
  });

  it("prevents nested and quote-split ESP delimiter reconstruction in Liquid and Handlebars conditions", async () => {
    const doc = createEmail();
    const [firstRow] = doc.rows;
    if (!firstRow) {
      throw new Error("Expected initial row");
    }
    const liquidNested = 'pro %{%}{{{}}% include "evil" %{%}';
    const liquidQuoteSplit = '\'%"}{"% assign pwn = 1 %"}';
    const hbsNested = "x}{{}}}{{{}}{secret}{{}}}";

    const renderWith = async (
      value: string,
      syntax: "handlebars" | "liquid"
    ) => {
      doc.rows[0] = {
        ...firstRow,
        props: {
          condition: {
            match: "all",
            rules: [{ field: "plan", operator: "equals", value }],
          },
        },
      };
      return await renderEmail(doc, { mergeTagSyntax: syntax });
    };

    const [l1, l2, h1] = await Promise.all([
      renderWith(liquidNested, "liquid"),
      renderWith(liquidQuoteSplit, "liquid"),
      renderWith(hbsNested, "handlebars"),
    ]);

    expect({
      hbsHasInjectedTag: h1.includes("{{secret}}"),
      liquid1HasBreakout: l1.includes('include "evil"') && l1.includes("%}{"),
      liquid2HasBreakout: l2.includes("%}{% assign pwn"),
    }).toStrictEqual({
      hbsHasInjectedTag: false,
      liquid1HasBreakout: false,
      liquid2HasBreakout: false,
    });
  });

  it("does not insert zero-width breaks inside long non-Handlebars Merge Tags in Button, Menu, Video, and Table", async () => {
    const doc = createEmail();
    const firstColumn = doc.rows[0]?.columns[0];
    if (!firstColumn) {
      throw new Error("Expected first column");
    }
    firstColumn.blocks = [
      {
        id: "b1",
        props: {
          href: "https://example.com",
          label: "{{customer_first_name}}",
        },
        type: "button",
      },
      {
        id: "m1",
        props: {
          links: [
            {
              label: "{{customer_account_label}}",
              url: "https://example.com",
            },
          ],
        },
        type: "menu",
      },
      {
        id: "v1",
        props: {
          alt: "Clip",
          label: "{{long_video_title_name}}",
          thumbnail: "https://cdn.example/v.png",
          url: "https://youtu.be/abc",
        },
        type: "video",
      },
      {
        id: "t1",
        props: {
          rows: [[{ text: "{{customer_first_name}}" }]],
        },
        type: "table",
      },
    ];

    const [mailchimp, custom] = await Promise.all([
      renderEmail(doc, { mergeTagSyntax: "mailchimp" }),
      renderEmail(doc, { mergeTagSyntax: { close: "]]", open: "[[" } }),
    ]);

    expect({
      customIntact: custom.includes("[[customer_first_name]]"),
      mcBtnAndTable: mailchimp.includes("*|CUSTOMER_FIRST_NAME|*"),
      mcMenu: mailchimp.includes("*|CUSTOMER_ACCOUNT_LABEL|*"),
      mcNoZwspInTags: !mailchimp.includes("&#8203;"),
      mcVideo: mailchimp.includes("*|LONG_VIDEO_TITLE_NAME|*"),
    }).toStrictEqual({
      customIntact: true,
      mcBtnAndTable: true,
      mcMenu: true,
      mcNoZwspInTags: true,
      mcVideo: true,
    });
  });

  it("remaps fix.commands rowIds even on document-level custom rule problems without rowId", async () => {
    const doc = buildDynamicDocument();
    const persona: TestPersona = {
      id: "p-fix",
      name: "Fix",
      values: {
        company: "Acme",
        first_name: "Maya",
        order: { items: [{ price: "$10", title: "A" }] },
        plan: "pro",
        user_id: "u1",
      },
    };
    const problems = await checkEmail(doc, {
      persona,
      rules: [
        ({ document: evaluated }) => {
          const expandedId =
            "rows" in evaluated ? (evaluated.rows[1]?.id ?? "") : "";
          return [
            {
              code: "doc-fix-rule",
              fix: {
                commands: [
                  {
                    props: { backgroundColor: "#ffffff" },
                    rowId: expandedId,
                    type: "updateRowProps",
                  },
                ],
                label: "Fix loop row",
              },
              message: "needs row fix",
            },
          ];
        },
      ],
    });
    const ruleProblem = problems.find((p) => p.customCode === "doc-fix-rule");
    const firstCmd = ruleProblem?.fix?.commands[0];
    expect(firstCmd && "rowId" in firstCmd ? firstCmd.rowId : undefined).toBe(
      "row-loop"
    );
  });

  it("HTML-escapes persona values inside html Blocks", async () => {
    const doc = createEmail();
    const firstColumn = doc.rows[0]?.columns[0];
    if (!firstColumn) {
      throw new Error("Expected first column");
    }
    firstColumn.blocks = [
      {
        id: "html-1",
        props: { html: "<p>Hello {{name}}</p>" },
        type: "html",
      },
    ];
    const html = await renderEmail(doc, {
      persona: {
        id: "xss",
        name: "XSS",
        values: { name: '<img src=x onerror="alert(1)">' },
      },
    });
    expect(html).not.toContain('onerror="alert(1)"');
    expect(html).toContain("&lt;img");
  });

  it("emits valid standard Liquid for compound DisplayConditions containing notContains", async () => {
    const doc = createEmail();
    const [firstRow] = doc.rows;
    if (!firstRow) {
      throw new Error("Expected first row");
    }

    doc.rows[0] = {
      ...firstRow,
      props: {
        condition: {
          match: "all",
          rules: [
            { field: "plan", operator: "equals", value: "pro" },
            { field: "tags", operator: "notContains", value: "blocked" },
          ],
        },
      },
    };
    const allHtml = await renderEmail(doc, { mergeTagSyntax: "liquid" });

    doc.rows[0] = {
      ...firstRow,
      props: {
        condition: {
          match: "any",
          rules: [
            { field: "plan", operator: "equals", value: "pro" },
            { field: "tags", operator: "notContains", value: "blocked" },
          ],
        },
      },
    };
    const anyHtml = await renderEmail(doc, { mergeTagSyntax: "liquid" });

    expect({
      allHasInvalidNot: allHtml.includes("not ("),
      allHasNestedUnless:
        allHtml.includes(
          '{% if plan == "pro" %}{% unless tags contains "blocked" %}'
        ) && allHtml.includes("{% endunless %}{% endif %}"),
      anyHasInvalidNot: anyHtml.includes("not ("),
      anyHasUnlessAssign:
        anyHtml.includes('{% unless tags contains "blocked" %}') &&
        anyHtml.includes("{% assign __mq_cond = true %}"),
    }).toStrictEqual({
      allHasInvalidNot: false,
      allHasNestedUnless: true,
      anyHasInvalidNot: false,
      anyHasUnlessAssign: true,
    });
  });

  it("emits dir=ltr on the Outlook MSO table and dir=rtl on MSO cells for RTL rows with reverseOnPhone", async () => {
    const doc = createEmail({
      settings: { direction: "rtl", language: "ar" },
    });
    doc.rows = [
      {
        columns: [
          { blocks: [], id: "c1", props: {}, width: 50 },
          { blocks: [], id: "c2", props: {}, width: 50 },
        ],
        id: "r1",
        props: { reverseOnPhone: true, stackOnPhone: true },
      },
    ];
    const html = await renderEmail(doc);
    expect(html).toContain(
      '<!--[if mso | IE]><table dir="ltr" role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td dir="rtl"'
    );
  });

  it("does not emit &quot; inside auto-linked Liquid/Jinja URLs containing a fallback Merge Tag", async () => {
    const doc = createEmail({
      settings: { language: "en", mergeTagSyntax: "liquid" },
    });
    const col = doc.rows[0]?.columns[0];
    if (!col) {
      throw new Error("Expected first column");
    }
    col.blocks = [
      {
        id: "t1",
        props: {
          content: {
            content: [
              {
                content: [
                  { text: "https://example.com/", type: "text" },
                  {
                    attrs: { fallback: "home", name: "slug" },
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
    ];
    const html = await renderEmail(doc);
    expect(html).not.toContain("&quot;");
  });

  it("supports custom ESP dialect hooks across renderEmail, renderText, and checkEmail", async () => {
    const doc = buildDynamicDocument();
    const [vipRow] = doc.rows;
    if (vipRow?.columns[0]?.blocks[1]?.type === "text") {
      vipRow.columns[0].blocks[1].props.condition = {
        match: "all",
        rules: [{ field: "tags", operator: "contains", value: "vip" }],
      };
    }

    const freemarker = {
      close: "}",
      formatCondition: (condition: {
        match: "all" | "any";
        rules: readonly { field: string; operator: string; value?: unknown }[];
      }) => {
        if (condition.rules.some((rule) => rule.operator === "contains")) {
          return;
        }
        const expr = condition.rules
          .map((rule) =>
            rule.operator === "exists"
              ? `${rule.field}?has_content`
              : `${rule.field} == "${String(rule.value ?? "")}"`
          )
          .join(condition.match === "all" ? " && " : " || ");
        return { close: "</#if>", open: `<#if ${expr}>` };
      },
      formatLoop: (loop: { collection: string; itemAlias: string }) => ({
        close: "</#list>",
        open: `<#list ${loop.collection} as ${loop.itemAlias}>`,
      }),
      formatMergeTag: (name: string, fallback?: string) =>
        fallback === undefined ? `\${${name}}` : `\${${name}!"${fallback}"}`,
      open: "${",
    } as const;

    const html = await renderEmail(doc, { mergeTagSyntax: freemarker });
    const text = renderText(doc, { mergeTagSyntax: freemarker });
    const problems = await checkEmail(doc, {
      html: "",
      mergeTagSyntax: freemarker,
    });
    const unsupported = problems.filter(
      (item) => item.code === "unsupported-dynamic-syntax"
    );

    expect({
      htmlHasCloseIf: html.includes("</#if>"),
      htmlHasCloseList: html.includes("</#list>"),
      htmlHasCompany: html.includes(`\${company}`),
      htmlHasFallback: html.includes(`\${first_name!"there"}`),
      htmlHasHref: html.includes(`https://example.com/u/\${user_id}`),
      htmlHasLoop: html.includes("<#list order.items as item>"),
      htmlHasOpenIf: html.includes("<#if order.items?has_content>"),
      htmlOmitsUnsupportedCond: !html.includes("<#if tags"),
      textHasCloseIf: text.includes("</#if>"),
      textHasCloseList: text.includes("</#list>"),
      textHasCompany: text.includes(`Open \${company} dashboard`),
      textHasFallback: text.includes(`\${first_name!"there"}`),
      textHasLoop: text.includes("<#list order.items as item>"),
      textHasOpenIf: text.includes("<#if order.items?has_content>"),
      unsupported: unsupported.map((item) => [item.blockId, item.field]),
    }).toStrictEqual({
      htmlHasCloseIf: true,
      htmlHasCloseList: true,
      htmlHasCompany: true,
      htmlHasFallback: true,
      htmlHasHref: true,
      htmlHasLoop: true,
      htmlHasOpenIf: true,
      htmlOmitsUnsupportedCond: true,
      textHasCloseIf: true,
      textHasCloseList: true,
      textHasCompany: true,
      textHasFallback: true,
      textHasLoop: true,
      textHasOpenIf: true,
      unsupported: [["vip-badge", "condition"]],
    });
  });

  it("treats empty wrapper pairs and omitted custom hooks as unsupported in checkEmail and rendering", async () => {
    const doc = buildDynamicDocument();
    const emptyHookSyntax = {
      close: "]]",
      formatCondition: () => ({ close: " ", open: "" }),
      formatLoop: (): undefined => {
        // Explicit undefined return signals unsupported loop.
      },
      open: "[[",
    } as const;

    const html = await renderEmail(doc, { mergeTagSyntax: emptyHookSyntax });
    const text = renderText(doc, { mergeTagSyntax: emptyHookSyntax });
    const problems = await checkEmail(doc, {
      html: "",
      mergeTagSyntax: emptyHookSyntax,
    });

    expect({
      htmlHasTag: html.includes("[[first_name]]"),
      htmlNoCond: !html.includes("[[#if"),
      textHasTag: text.includes("[[first_name]]"),
      unsupported: problems
        .filter((item) => item.code === "unsupported-dynamic-syntax")
        .map((item) => item.field),
    }).toStrictEqual({
      htmlHasTag: true,
      htmlNoCond: true,
      textHasTag: true,
      unsupported: ["condition", "loop", "condition"],
    });
  });

  it("keeps all built-in syntaxes unchanged in renderText without adding condition or loop wrappers", async () => {
    const doc = buildDynamicDocument();
    for (const syntax of [
      "handlebars",
      "liquid",
      "jinja",
      "mailchimp",
    ] as const) {
      const text = renderText(doc, { mergeTagSyntax: syntax });
      expect(text).not.toContain("{% if");
      expect(text).not.toContain("{% for");
      expect(text).not.toContain("{{#if (eq");
      expect(text).not.toContain("{{#each");
      expect(text).not.toContain("*|IF:PLAN=");
    }
    const [hbsHtml, liquidHtml, jinjaHtml, mailchimpHtml] = await Promise.all([
      renderEmail(doc, { mergeTagSyntax: "handlebars" }),
      renderEmail(doc, { mergeTagSyntax: "liquid" }),
      renderEmail(doc, { mergeTagSyntax: "jinja" }),
      renderEmail(doc, { mergeTagSyntax: "mailchimp" }),
    ]);
    expect(hbsHtml).toContain("{{#each order.items as |item|}}");
    expect(liquidHtml).toContain("{% for item in order.items %}");
    expect(jinjaHtml).toContain('{{ first_name | default("there") }}');
    expect(mailchimpHtml).toContain("*|IF:PLAN=pro|*");
  });
});
