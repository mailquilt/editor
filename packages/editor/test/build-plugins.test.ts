import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  buildPrivateCssVarMap,
  collectEditorExternals,
  generateBootEntrySource,
  manglePrivateCssVarsInCode,
  minifyCssQuasis,
  minifyHtmlQuasis,
  minifyLitTemplatesInCode,
  packStringsModule,
  wrapEditorBootChunk,
} from "../build-plugins.ts";

describe(minifyCssQuasis, () => {
  it("strips comments and redundant whitespace while keeping calc, strings, descendant pseudo-selectors, and interpolation boundaries intact", () => {
    const [first, second] = minifyCssQuasis([
      `
      /* regular comment */
      /*! keep notice */
      .host :where(.a, .b) > span {
        content: "a : b ; { }";
        width: calc(100% - 16px + 2px);
        border: 1px solid `,
      `;
        color: red;
      }
      `,
    ]);

    expect(first).toBe(
      '/*! keep notice */.host :where(.a,.b)>span{content:"a : b ; { }";width:calc(100% - 16px + 2px);border:1px solid '
    );
    expect(second).toBe(";color:red}");
  });

  it("shortens collapsible 6-digit hex colors, leading-zero decimals, paren spaces, and !important spacing without touching ID selectors or url(#...)", () => {
    const [out] = minifyCssQuasis([
      ".wrap #aabbcc, .foo:not(#ffffff) { background: #ffffff; color: #AABBCC; filter: url(#ffffff); opacity: 0.5; margin: -0.25rem; border: 1px solid #123456 !important; width: calc( 100% - 8px ); }",
    ]);

    expect(out).toBe(
      ".wrap #aabbcc,.foo:not(#ffffff){background:#fff;color:#ABC;filter:url(#ffffff);opacity:.5;margin:-.25rem;border:1px solid #123456!important;width:calc(100% - 8px)}"
    );
  });
});

describe(minifyHtmlQuasis, () => {
  it("strips comments and multi-line indentation while keeping quoted attributes, single-line spaces, and tag directive boundaries intact", () => {
    const [first, second, third] = minifyHtmlQuasis([
      `
      <!-- hidden -->
      <div
        class="row  keep"
        `,
      `
      >
        <span>A</span> <span>B</span>
        <span>`,
      `</span>
      </div>
      `,
    ]);

    expect(first).toBe('<div class="row  keep" ');
    expect(second).toBe("> <span>A</span> <span>B</span> <span>");
    expect(third).toBe("</span> </div>");
  });

  it("preserves whitespace inside <pre> and <textarea> while still minifying surrounding markup", () => {
    const [out] = minifyHtmlQuasis([
      '\n  <div\n    class="wrap"\n  >\n    <pre>\n  keep\n    indent\n</pre>\n    <textarea\n      rows="3"\n    >\n  keep\n</textarea>\n  </div>\n',
    ]);

    expect(out).toBe(
      '<div class="wrap"> <pre>\n  keep\n    indent\n</pre> <textarea rows="3">\n  keep\n</textarea> </div>'
    );
  });

  it("collapses inter-tag whitespace in svg templates", () => {
    const [out] = minifyHtmlQuasis(
      ['\n  <svg>\n    <path d="M0 0"/>\n    <circle r="1"/>\n  </svg>\n'],
      true
    );

    expect(out).toBe('<svg><path d="M0 0"/><circle r="1"/></svg>');
  });
});

const expr = (body: string) => `$${"{"}${body}}`;

describe(minifyLitTemplatesInCode, () => {
  it("minifies nested Lit tagged templates while skipping strings, comments, regexes, untagged templates, and member calls", () => {
    const source = [
      String.raw`const re = /[\`"' ]/u;`,
      "const raw = `\n  keep untagged\n`;",
      "const member = obj.html`\n  <div>keep</div>\n`;",
      `const tpl = html\`\n  <div\n    class="a"\n  >${expr("ok ? html`\n    <span>hi</span>\n  ` : ''")}</div>\n\`;`,
      "const style = css`\n  .a {\n    color: red;\n  }\n`;",
    ].join("\n");

    const output = minifyLitTemplatesInCode(source);

    expect(output).toContain(String.raw`const re = /[\`"' ]/u;`);
    expect(output).toContain("const raw = `\n  keep untagged\n`;");
    expect(output).toContain("const member = obj.html`\n  <div>keep</div>\n`;");
    expect(output).toContain(
      `const tpl = html\`<div class="a">${expr("ok ? html`<span>hi</span>` : ''")}</div>\`;`
    );
    expect(output).toContain("const style = css`.a{color:red}`;");
  });
});

describe(packStringsModule, () => {
  it("packs canonical keys in order, keeps extra plural overrides, and throws on missing keys", () => {
    const code = packStringsModule(
      ["language", "a"],
      "ar",
      { a: "أ", "a.few": "قليل", language: "ar" },
      true
    );

    expect(code).toContain(
      'export const ar=/*@__PURE__*/_u(["ar","أ"],{"a.few":"قليل"});'
    );
    expect(code).toContain("export default ar;");
    expect(() =>
      packStringsModule(["language", "missing"], "ar", { language: "ar" }, true)
    ).toThrow(/missing required key "missing"/u);
  });
});

describe(manglePrivateCssVarsInCode, () => {
  it("shortens private --_mq-* properties consistently while preserving public --mq-* tokens and --_mq-hue", () => {
    const map = buildPrivateCssVarMap([
      "var(--_mq-alpha) var(--_mq-alpha) var(--_mq-beta) var(--_mq-hue)",
    ]);
    const out = manglePrivateCssVarsInCode(
      ":host{--mq-accent:red;--_mq-alpha:1;--_mq-beta:2;--_mq-hue:200;color:var(--_mq-alpha)}",
      map
    );

    expect(out).toBe(
      ":host{--mq-accent:red;--_0:1;--_1:2;--_mq-hue:200;color:var(--_0)}"
    );
  });
});

describe(collectEditorExternals, () => {
  it("collects external imports and public value exports and generates boot entry code", () => {
    const { externals, publicExports } = collectEditorExternals(
      fileURLToPath(new URL("..", import.meta.url))
    );
    const bundlerCode = generateBootEntrySource(externals, publicExports, {
      editorImport: "./cdn/_editor.js",
      stringsImport: "./strings.js",
    });

    expect({
      hasBootImport: bundlerCode.includes(
        'import{__boot}from"./cdn/_editor.js";'
      ),
      hasCheckEmail: externals
        .get("@mailquilt/renderer")
        ?.includes("checkEmail"),
      hasLitElement: externals.get("lit")?.includes("LitElement"),
      hasMailquiltEditor: publicExports.includes("MailquiltEditor"),
      hasRenderer: bundlerCode.includes('from"@mailquilt/renderer"'),
      hasShell: publicExports.includes("MailquiltShell"),
      hasStringsExport: publicExports.includes("STRINGS"),
      hasStringsImport: bundlerCode.includes('from"./strings.js"'),
    }).toStrictEqual({
      hasBootImport: true,
      hasCheckEmail: true,
      hasLitElement: true,
      hasMailquiltEditor: true,
      hasRenderer: true,
      hasShell: true,
      hasStringsExport: true,
      hasStringsImport: true,
    });
  });
});

describe(wrapEditorBootChunk, () => {
  it("wraps top-level chunk code inside __boot without shadowing colliding export names", () => {
    const wrapped = wrapEditorBootChunk(
      "/*! notice */\nconst t=1,n=2;export{t as a,n as t};",
      { MailquiltEditor: "a" }
    );

    expect(wrapped).toBe(
      "/*! notice */\nconst __MQ_BOOT_DEPS__={};let _mqBooted;export let a,t;export function __boot(_d){if(_mqBooted)return _mqBooted;Object.assign(__MQ_BOOT_DEPS__,_d);[a,t]=((()=>{const t=1,n=2;;return[t,n]})());return _mqBooted={MailquiltEditor:a};}\n"
    );
  });
});
