import { createEmail, defineCustomBlock } from "@mailquilt/core";
import type { Block, BlocksDocument } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { checkEmail, renderEmail, renderText } from "../src/index.js";

const emailWithBlock = (block: Block): BlocksDocument => {
  const email = createEmail();
  email.settings.language = "en";
  email.settings.preheader = "Test preheader";
  if (email.rows[0]?.columns[0]) {
    email.rows[0].columns[0].blocks = [block];
  }
  return email;
};

describe("html Block rendering and checks", () => {
  it("sanitizes HTML, preserves safe styles and MSO conditionals, and wraps in Box", async () => {
    const doc = emailWithBlock({
      id: "html-1",
      props: {
        borderColor: "#e4e4e7",
        borderStyle: "solid",
        borderWidth: 1,
        boxBackgroundColor: "#f4f5f7",
        html: '<p style="color: #14161a" onclick="alert(1)">Hi {{first_name}}</p><script>evil()</script><!--[if mso]><p>Outlook</p><![endif]-->',
        paddingTop: 20,
      },
      type: "html",
    });

    const html = await renderEmail(doc);
    expect({
      hasBorder: html.includes("border:1px solid #e4e4e7;"),
      hasBoxBg: html.includes("background:#f4f5f7;"),
      hasContent: html.includes("Hi {{first_name}}"),
      hasMso: html.includes("<!--[if mso]><p>Outlook</p><![endif]-->"),
      hasOnclick: html.includes("onclick"),
      hasScript: html.includes("<script"),
    }).toStrictEqual({
      hasBorder: true,
      hasBoxBg: true,
      hasContent: true,
      hasMso: true,
      hasOnclick: false,
      hasScript: false,
    });
    expect(renderText(doc, { sampleValues: { first_name: "Ada" } })).toBe(
      "Hi Ada"
    );
  });

  it("emits nothing for empty or script-only HTML blocks", async () => {
    const doc = emailWithBlock({
      id: "html-empty",
      props: {
        boxBackgroundColor: "#ff0000",
        html: "<script>alert(1)</script>",
      },
      type: "html",
    });

    const html = await renderEmail(doc);
    expect(html).not.toContain("#ff0000");
    expect(renderText(doc)).toBe("");
  });

  it("checks unknown Merge Tags inside html props", async () => {
    const doc = emailWithBlock({
      id: "html-tags",
      props: { html: "<p>Hello {{mystery_tag}}</p>" },
      type: "html",
    });

    const problems = await checkEmail(doc, {
      mergeTags: [{ name: "first_name" }],
    });
    expect(problems).toContainEqual(
      expect.objectContaining({
        blockId: "html-tags",
        code: "unknown-merge-tag",
        field: "html",
        mergeTag: "mystery_tag",
      })
    );
  });
});

describe("table Block rendering and checks", () => {
  it("renders an email-safe table with inline styles, escaped text, Merge Tags, striping, and phone fontSize", async () => {
    const doc = emailWithBlock({
      id: "table-1",
      props: {
        borderColor: "#d4d4d8",
        cellPadding: 8,
        color: "#14161a",
        fontSize: 15,
        headerBackgroundColor: "#14161a",
        headerRow: true,
        headerTextColor: "#ffffff",
        phone: { fontSize: 13 },
        rows: [
          [{ text: "Item" }, { align: "right", text: "Price" }],
          [{ text: "Tea & <Cake>" }, { align: "right", text: "{{price}}" }],
          [{ text: "Shipping" }, { align: "right", text: "$5" }],
        ],
        striped: true,
      },
      type: "table",
    });

    const html = await renderEmail(doc);
    expect({
      collapsed: html.includes("border-collapse:collapse;"),
      escaped: html.includes("Tea &amp; &lt;Cake&gt;"),
      hasRole: html.includes('role="table"'),
      hasTh: html.includes("<th"),
      keepsTag: html.includes("{{price}}"),
      phoneFont: html.includes("font-size:13px !important;"),
      stripedBg: html.includes("background-color:#fafafa;"),
    }).toStrictEqual({
      collapsed: true,
      escaped: true,
      hasRole: true,
      hasTh: true,
      keepsTag: true,
      phoneFont: true,
      stripedBg: true,
    });

    expect(renderText(doc, { sampleValues: { price: "$12" } })).toBe(
      [
        "Item | Price",
        "------------",
        "Tea & <Cake> | $12",
        "Shipping | $5",
      ].join("\n")
    );
  });

  it("reports contrast Problems on table header and body and unknown Merge Tags in cells", async () => {
    const doc = emailWithBlock({
      id: "table-contrast",
      props: {
        color: "#e5e5e5",
        headerBackgroundColor: "#ffffff",
        headerRow: true,
        headerTextColor: "#eeeeee",
        rows: [[{ text: "Plan" }], [{ text: "For {{unknown_user}}" }]],
      },
      type: "table",
    });

    const problems = await checkEmail(doc, {
      mergeTags: [{ name: "first_name" }],
    });
    expect(problems).toContainEqual(
      expect.objectContaining({
        blockId: "table-contrast",
        code: "low-text-contrast",
        field: "headerTextColor",
      })
    );
    expect(problems).toContainEqual(
      expect.objectContaining({
        blockId: "table-contrast",
        code: "low-text-contrast",
        field: "color",
      })
    );
    expect(problems).toContainEqual(
      expect.objectContaining({
        blockId: "table-contrast",
        code: "unknown-merge-tag",
        field: "rows",
        mergeTag: "unknown_user",
      })
    );
  });
});

describe("custom Block and built-in countdownBlock", () => {
  it("renders built-in countdown for future, expired, and dynamic imageUrl states", async () => {
    const futureDoc = emailWithBlock({
      id: "cd-future",
      props: {
        customType: "countdown",
        data: {
          label: "Launch in",
          style: "boxed",
          targetDate: "2099-01-01T00:00:00Z",
        },
      },
      type: "custom",
    });
    const expiredDoc = emailWithBlock({
      id: "cd-expired",
      props: {
        customType: "countdown",
        data: {
          expiredMessage: "Sale closed",
          targetDate: "2020-01-01T00:00:00Z",
        },
      },
      type: "custom",
    });
    const imageDoc = emailWithBlock({
      id: "cd-image",
      props: {
        customType: "countdown",
        data: {
          imageUrl: "https://cdn.example/timer.gif",
          label: "Flash sale",
          targetDate: "2099-01-01T00:00:00Z",
        },
      },
      type: "custom",
    });

    const [futureHtml, expiredHtml, imageHtml] = await Promise.all([
      renderEmail(futureDoc),
      renderEmail(expiredDoc),
      renderEmail(imageDoc),
    ]);

    expect({
      expiredHasText: expiredHtml.includes("Sale closed"),
      futureHasDays: futureHtml.includes("Days"),
      futureHasLabel: futureHtml.includes("Launch in"),
      imageHasAlt: imageHtml.includes(
        'alt="Flash sale (2099-01-01T00:00:00Z)"'
      ),
      imageHasSrc: imageHtml.includes('src="https://cdn.example/timer.gif"'),
    }).toStrictEqual({
      expiredHasText: true,
      futureHasDays: true,
      futureHasLabel: true,
      imageHasAlt: true,
      imageHasSrc: true,
    });
    expect([renderText(futureDoc), renderText(expiredDoc)]).toStrictEqual([
      "Launch in: Ends 2099-01-01T00:00:00Z",
      "Sale closed",
    ]);
  });

  const badgeBlock = defineCustomBlock<{ text: string }>({
    check: (props) =>
      props.text.trim() === ""
        ? [
            {
              code: "empty-badge",
              field: "text",
              message: "Badge text cannot be empty.",
            },
          ]
        : [],
    defaults: { text: "New" },
    fields: [{ key: "text", label: "Text", type: "text" }],
    label: "Badge",
    renderHtml: (props) =>
      `<span onclick="bad()">${props.text}</span><script>x()</script>`,
    type: "acme:badge",
  });

  it("sanitizes custom block output, strips tags for fallback text, and ignores unregistered types", async () => {
    const doc = emailWithBlock({
      id: "custom-badge",
      props: {
        customType: "acme:badge",
        data: { text: "Hello {{ghost_tag}}" },
      },
      type: "custom",
    });

    const [unregisteredHtml, registeredHtml] = await Promise.all([
      renderEmail(doc),
      renderEmail(doc, { customBlocks: [badgeBlock] }),
    ]);

    expect({
      registeredHasOnclick: registeredHtml.includes("onclick"),
      registeredHasScript: registeredHtml.includes("<script"),
      registeredHasText: registeredHtml.includes("Hello {{ghost_tag}}"),
      unregisteredHasText: unregisteredHtml.includes("Hello"),
    }).toStrictEqual({
      registeredHasOnclick: false,
      registeredHasScript: false,
      registeredHasText: true,
      unregisteredHasText: false,
    });
    expect([
      renderText(doc),
      renderText(doc, {
        customBlocks: [badgeBlock],
        sampleValues: { ghost_tag: "World" },
      }),
    ]).toStrictEqual(["", "Hello World"]);
  });

  it("runs custom check() and flags unknown Merge Tags inside custom block data", async () => {
    const docWithUnknownTag = emailWithBlock({
      id: "custom-badge",
      props: {
        customType: "acme:badge",
        data: { text: "Hello {{ghost_tag}}" },
      },
      type: "custom",
    });
    const emptyBadgeDoc = emailWithBlock({
      id: "empty-badge",
      props: { customType: "acme:badge", data: { text: "" } },
      type: "custom",
    });

    const [tagProblems, customProblems] = await Promise.all([
      checkEmail(docWithUnknownTag, {
        customBlocks: [badgeBlock],
        mergeTags: [{ name: "first_name" }],
      }),
      checkEmail(emptyBadgeDoc, { customBlocks: [badgeBlock] }),
    ]);

    expect(tagProblems).toContainEqual(
      expect.objectContaining({
        blockId: "custom-badge",
        code: "unknown-merge-tag",
        field: "text",
        mergeTag: "ghost_tag",
      })
    );
    expect(customProblems).toContainEqual(
      expect.objectContaining({
        blockId: "empty-badge",
        code: "custom-block",
        customCode: "empty-badge",
        field: "text",
      })
    );
  });
});
