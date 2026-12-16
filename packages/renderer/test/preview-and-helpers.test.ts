import {
  createEditor,
  createEmail,
  defineCustomBlock,
  headingText,
  richText,
} from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  createRenderer,
  headingToHtml,
  renderEmail,
  renderPreview,
  richTextToHtml,
  socialIconUrl,
} from "../src/index.js";

const buildTwoColumnDoc = () => {
  const editor = createEditor({
    document: createEmail({ empty: true }),
  });
  editor.apply({ index: 0, layout: "50/50", type: "insertRow" });
  const [row] = editor.getDocument().rows;
  const [firstCol, secondCol] = row?.columns ?? [];
  if (!(row && firstCol && secondCol)) {
    throw new Error("Expected 50/50 row");
  }
  const imgRes = editor.apply({
    blockType: "image",
    columnId: firstCol.id,
    index: 0,
    type: "insertBlock",
  });
  editor.apply({
    blockType: "text",
    columnId: firstCol.id,
    index: 1,
    props: {
      condition: {
        match: "all",
        rules: [{ field: "vip", operator: "equals", value: true }],
      },
      content: richText("VIP offer"),
    },
    type: "insertBlock",
  });
  return {
    doc: editor.getDocument(),
    firstCol,
    imgId: imgRes.ok ? (imgRes.createdId ?? "") : "",
    row,
    secondCol,
  };
};

describe("renderer preview, sync renderer, and public helpers", () => {
  it("keeps renderEmail export free of editor IDs and placeholders while preserving ESP wrappers", async () => {
    const { doc } = buildTwoColumnDoc();
    const exported = await renderEmail(doc);

    expect(exported).not.toContain("data-mq-block-id");
    expect(exported).not.toContain("data-mq-placeholder");
    expect(exported).not.toContain("data-mq-empty-column");
    expect(exported).toContain("{{#if");
  });

  it("emits escaped editor IDs, placeholders, and browser-safe HTML in renderPreview", async () => {
    const { doc, firstCol, imgId, row, secondCol } = buildTwoColumnDoc();
    const preview = await renderPreview(doc);

    expect(preview).toContain(`data-mq-row-id="${row.id}"`);
    expect(preview).toContain(`data-mq-column-id="${firstCol.id}"`);
    expect(preview).toContain(`data-mq-column-id="${secondCol.id}"`);
    expect(preview).toContain(`data-mq-block-id="${imgId}"`);
    expect(
      preview.includes('data-mq-placeholder="true"') &&
        preview.includes('data-mq-empty-column="true"') &&
        !preview.includes("{{#if") &&
        !preview.includes("<!--[if mso | IE]>")
    ).toBe(true);
  });

  it("uses Custom Block renderCanvas in renderPreview and renderHtml in renderEmail", async () => {
    const widget = defineCustomBlock({
      defaults: { title: "Dynamic" },
      fields: [{ key: "title", label: "Title", type: "text" }],
      label: "Widget",
      renderCanvas: (props) => `<div>CANVAS:${props.title}</div>`,
      renderHtml: (props) => `<div>EXPORT:${props.title}</div>`,
      type: "canvas-widget",
    });
    const editor = createEditor({
      customBlocks: [widget],
      document: createEmail({ empty: true }),
    });
    editor.apply({
      blockType: "custom",
      props: { customType: "canvas-widget", data: { title: "Hi" } },
      rowIndex: 0,
      type: "insertBlockInNewRow",
    });

    const exported = await renderEmail(editor.getDocument(), {
      customBlocks: [widget],
    });
    const preview = await renderPreview(editor.getDocument(), {
      customBlocks: [widget],
    });
    expect(exported).toContain("EXPORT:Hi");
    expect(preview).toContain("CANVAS:Hi");
  });

  it("provides a synchronous preloaded createRenderer() matching async renderEmail/renderPreview", async () => {
    const editor = createEditor({ document: createEmail({ empty: true }) });
    editor.apply({
      blockType: "text",
      props: { content: richText("Hello world") },
      rowIndex: 0,
      type: "insertBlockInNewRow",
    });
    const email = editor.getDocument();
    const sync = await createRenderer();
    expect(sync.renderEmail(email)).toBe(await renderEmail(email));
    expect(sync.renderPreview(email)).toBe(await renderPreview(email));
    expect(sync.renderText(email)).toContain("Hello world");
  });

  it("exports clean richTextToHtml and headingToHtml helpers without NaN indentation", () => {
    const html = richTextToHtml(richText("Hello {{name}}"), {
      color: "#111111",
      fontSize: 18,
      linkColor: "#2563eb",
    });
    expect(html).toContain("<p ");
    expect(html).toContain("color:#111111");
    expect(html).toContain("font-size:18px");
    expect(html).not.toContain("NaN");

    const heading = headingToHtml(headingText("Welcome"), {
      align: "center",
      level: 2,
    });
    expect(heading).toContain("<h2 ");
  });

  it("exports socialIconUrl for custom canvas icon rendering", () => {
    const icon = socialIconUrl(
      "linkedin",
      "color",
      "https://cdn.example/icons/"
    );
    expect(icon).toBe("https://cdn.example/icons/linkedin-color.png");
  });

  it("emits an empty-canvas placeholder in renderPreview when rows are empty unless placeholders is false", async () => {
    const empty = createEmail({ empty: true });
    const withPlaceholder = await renderPreview(empty);
    const withoutPlaceholder = await renderPreview(empty, {
      placeholders: false,
    });
    const exported = await renderEmail(empty);

    expect(withPlaceholder).toContain('data-mq-empty-canvas="true"');
    expect(withoutPlaceholder).not.toContain("data-mq-empty-canvas");
    expect(exported).not.toContain("data-mq-empty-canvas");
  });

  it("supports fragment: true in renderPreview for Shadow DOM mounting without doctype or html wrapper", async () => {
    const { doc, row } = buildTwoColumnDoc();
    const fragment = await renderPreview(doc, { fragment: true });

    expect(fragment).toContain('data-mq-preview-root="true"');
    expect(fragment).toContain(`data-mq-row-id="${row.id}"`);
    expect(fragment).not.toContain("<!doctype html>");
    expect(fragment).not.toContain("<html");
    expect(fragment).not.toContain("<body");
  });
});
