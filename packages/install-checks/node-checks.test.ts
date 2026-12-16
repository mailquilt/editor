import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";

import { Ajv2020 } from "ajv/dist/2020.js";

import { verifyInstalledPackages, workspaceFor } from "./prepare.ts";
import type { Listed } from "./prepare.ts";

const execFileAsync = promisify(execFile);
const here = import.meta.dirname;
const packages = ["core", "renderer", "editor", "importers"] as const;
const serverCode = path.join(here, "../../apps/docs/docs/_code");

const readJson = (file: string): object =>
  JSON.parse(readFileSync(file, "utf-8"));

describe("packed Node tarball checks", () => {
  let rootDir = "";
  let fixtureDir = "";

  before(async () => {
    rootDir = mkdtempSync(path.join(tmpdir(), "mailquilt-node-install-"));
    const tarballsDir = path.join(rootDir, "tarballs");
    fixtureDir = path.join(rootDir, "node-fixture");
    mkdirSync(tarballsDir, { recursive: true });
    mkdirSync(fixtureDir, { recursive: true });

    const packedEntries = await Promise.all(
      packages.map(async (name) => {
        const { stdout } = await execFileAsync(
          "pnpm",
          ["pack", "--json", "--pack-destination", tarballsDir],
          {
            cwd: path.join(here, "..", name),
            encoding: "utf-8",
          }
        );
        const { filename } = JSON.parse(stdout) as { filename: string };
        return [`@mailquilt/${name}`, filename] as const;
      })
    );
    const packed = Object.fromEntries(packedEntries);

    writeFileSync(
      path.join(fixtureDir, "package.json"),
      JSON.stringify(
        {
          dependencies: {
            "@mailquilt/core": "*",
            "@mailquilt/editor": "*",
            "@mailquilt/importers": "*",
            "@mailquilt/renderer": "*",
          },
          name: "mailquilt-node-install-check",
          private: true,
          type: "module",
        },
        null,
        2
      )
    );
    writeFileSync(
      path.join(fixtureDir, "pnpm-workspace.yaml"),
      workspaceFor("plain-js", packed)
    );
    cpSync(serverCode, path.join(fixtureDir, "server"), { recursive: true });

    await execFileAsync("pnpm", ["install"], {
      cwd: fixtureDir,
      maxBuffer: 16 * 1024 * 1024,
    });

    const { stdout } = await execFileAsync(
      "pnpm",
      ["list", "--json", "--depth", "2"],
      {
        cwd: fixtureDir,
        encoding: "utf-8",
        maxBuffer: 16 * 1024 * 1024,
      }
    );
    verifyInstalledPackages(
      JSON.parse(stdout) as Listed[],
      fixtureDir,
      "plain-js",
      packed
    );
  });

  after(() => {
    if (rootDir) {
      rmSync(rootDir, { force: true, recursive: true });
    }
  });

  it("published JSON Schema accepts version 7 emails and refuses invalid ones", () => {
    const schema = readJson(
      createRequire(path.join(fixtureDir, "package.json")).resolve(
        "@mailquilt/core/schema.json"
      )
    );
    const validate = new Ajv2020({ allErrors: true }).compile(schema);
    const emails = {
      "core's version 7 blocks fixture": readJson(
        path.join(here, "../core/test/fixtures/version-7.json")
      ),
      "core's version 7 HTML fixture": readJson(
        path.join(here, "../core/test/fixtures/version-7-html.json")
      ),
      "the docs' example email": readJson(
        path.join(
          here,
          "../../apps/docs/docs/_document-format/example-email.json"
        )
      ),
    };

    for (const [name, email] of Object.entries(emails)) {
      assert.equal(
        validate(email),
        true,
        `${name}: ${JSON.stringify(validate.errors)}`
      );
    }

    const bad = {
      ...emails["the docs' example email"],
      rows: [
        {
          columns: [
            {
              blocks: [
                {
                  id: "button",
                  // oxlint-disable-next-line no-script-url -- The link the schema must refuse.
                  props: { href: "javascript:alert(1)", label: "Buy" },
                  type: "button",
                },
              ],
              id: "c",
              props: {},
              width: 100,
            },
          ],
          id: "r",
          props: {},
        },
      ],
    };
    assert.equal(validate(bad), false);
    assert.ok(validate.errors?.some((error) => error.keyword === "pattern"));

    const v7 = structuredClone(emails["core's version 7 blocks fixture"]) as {
      settings: { fonts: { name: string; url: string }[] };
    };
    v7.settings.fonts[0] = {
      ...(v7.settings.fonts[0] as { name: string; url: string }),
      url: "https://a..b/a.css",
    };

    const schemaInvalid: [string, unknown, string][] = [
      [
        "a trailing comma in fontFamily",
        {
          ...emails["the docs' example email"],
          settings: {
            ...(emails["the docs' example email"] as { settings: object })
              .settings,
            fontFamily: "Arial,",
          },
        },
        "/settings/fontFamily",
      ],
      ["an empty host label in a web font URL", v7, "/settings/fonts/0/url"],
      [
        "a port above 65535 in a web font URL",
        {
          ...emails["the docs' example email"],
          settings: {
            ...(emails["the docs' example email"] as { settings: object })
              .settings,
            fonts: [
              { name: "Inter", url: "https://fonts.example.com:65536/a.css" },
            ],
          },
        },
        "/settings/fonts/0/url",
      ],
    ];
    for (const [name, email, instancePath] of schemaInvalid) {
      assert.equal(validate(email), false, name);
      assert.ok(
        validate.errors?.some(
          (error) =>
            error.instancePath === instancePath && error.keyword === "pattern"
        ),
        name
      );
    }
  });

  it("CDN build lists the license of each package it bundles", () => {
    const cdnDir = path.join(
      fixtureDir,
      "node_modules/@mailquilt/editor/dist/cdn"
    );
    const code = readFileSync(path.join(cdnDir, "index.js"), "utf-8");
    const [banner] = code.split("\n", 1);
    assert.ok(banner?.includes("THIRD-PARTY-LICENSES.txt"));

    const licenses = readFileSync(
      path.join(cdnDir, "THIRD-PARTY-LICENSES.txt"),
      "utf-8"
    );
    for (const name of [
      "lit",
      "prosemirror-model",
      "prosemirror-state",
      "prosemirror-view",
      "valibot",
    ]) {
      assert.match(licenses, new RegExp(`^${name}@`, "mu"));
    }
    assert.doesNotMatch(
      licenses,
      /^(?:mjml-browser|cheerio|@codemirror\/view|@lezer\/html)@/mu
    );
    const withoutText = licenses
      .split(`\n${"-".repeat(72)}\n`)
      .map((entry) => entry.trim().split("\n"))
      .filter(([, ...text]) =>
        text.every((line) => line.trim() === "" || /^copyright/iu.test(line))
      )
      .map(([header]) => header);
    assert.deepEqual(withoutText, []);
  });

  it("packed ESM exports, docs server helpers, and SSR-safe editor subpaths work in Node", async () => {
    const { stdout } = await execFileAsync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import {
           BUILTIN_CUSTOM_BLOCKS,
           countdownBlock,
           createEditor,
           createEmail,
           createHtmlEditor,
           createHtmlEmail,
           defineCustomBlock,
           isHtmlDocument,
           loadBlocksDocument,
           loadDocument,
           loadOperations,
           sanitizeEmailHtml,
           toBlocksDocument,
           toHtmlDocument,
           validateOperation,
         } from "@mailquilt/core";
         import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";
         import {
           detectImportFormat,
           importBeefree,
           importEmail,
           importHtml,
           importUnlayer,
         } from "@mailquilt/importers";
         import { STRINGS } from "@mailquilt/editor/strings";
         import { getLocale, LOCALE_CODES } from "@mailquilt/editor/locales";
         import { ar } from "@mailquilt/editor/locales/ar";
         import { fr } from "@mailquilt/editor/locales/fr";
         import { he } from "@mailquilt/editor/locales/he";
         import { email, refused } from "./server/build-an-email.js";
         import { htmlFor } from "./server/render.js";
         import { fillMergeTags, fillTextMergeTags } from "./server/fill-merge-tags.js";

         // 1. Docs server code + Merge Tag filling & escaping.
         const serverHtml = await htmlFor(email);
         const refusal = await htmlFor({ kind: "blocks" }).catch(({ message }) => message);
         const mergeEditor = createEditor({ document: email });
         const button = mergeEditor.apply({ blockType: "button", rowIndex: 0, type: "insertBlockInNewRow" });
         mergeEditor.apply({ blockId: button.createdId, props: { href: "{{ cta_url }}" }, type: "updateBlockProps" });
         const text = mergeEditor.apply({ blockType: "text", rowIndex: 0, type: "insertBlockInNewRow" });
         mergeEditor.apply({
           blockId: text.createdId,
           props: {
             content: {
               content: [
                 { content: [{ text: "Signed up as {{ customer.preferred_name }}.", type: "text" }], type: "paragraph" },
                 { content: [{ text: "Literal {{open", type: "text" }, { type: "hardBreak" }, { text: "close}} and {{p1", type: "text" }], type: "paragraph" },
                 { content: [{ text: "p2}}", type: "text" }], type: "paragraph" },
               ],
               type: "doc",
             },
           },
           type: "updateBlockProps",
         });
         const mergeDoc = mergeEditor.getDocument();
         const mergeHtml = await htmlFor(mergeDoc);
         const mergeText = renderText(mergeDoc);
         const values = {
           cta_url: "https://example.com/track?id=1&to=2",
           "customer.preferred_name": "Ada",
           first_name: "Ada <b>&</b> \\"Lovelace\\" O'Brien",
         };
         const filled = fillMergeTags(mergeHtml, values);
         const filledText = fillTextMergeTags(mergeText, values);
         const boundaries = ["{{a\\nb}}", "{{a\\rb}}", "{{a\\u2028b}}", "{{a\\u2029b}}", "{{a<b>c}}"];
         const untouchedHtml = boundaries.map((sample) => fillMergeTags(sample, values));
         const untouchedText = boundaries.map((sample) => fillTextMergeTags(sample, values));
         const catchMsg = (fn) => { try { fn(); return null; } catch (err) { return err.message; } };

         // 2. Core + Renderer + Importers packed ESM round-trip.
         const badgeBlock = defineCustomBlock({
           type: "promo-badge",
           label: "Promo badge",
           defaults: { label: "New", href: "https://example.com/new" },
           fields: [
             { key: "label", label: "Label", type: "text", required: true },
             { key: "href", label: "Link", type: "url", required: true },
           ],
           renderHtml: (props) => '<a href="' + props.href + '">' + props.label + '</a><script>alert(1)</script>',
           renderText: (props) => props.label + " -> " + props.href,
         });
         const ed = createEditor({ document: createEmail(), customBlocks: [badgeBlock] });
         const colId = ed.getDocument().rows[0].columns[0].id;
         const ins = ed.apply({ blockType: "custom", columnId: colId, index: 1, props: { customType: "promo-badge", data: { label: "Early", href: "https://example.com/e" } }, type: "insertBlock" });
         const peer = createEditor({ document: createEmail(), customBlocks: [badgeBlock] });
         let syncedOps = [];
         ed.subscribe((ops, meta) => { if (meta.origin === "local") syncedOps = ops; });
         ed.apply({ blockId: ins.createdId, props: { data: { label: "Updated", href: "https://example.com/e" } }, type: "updateBlockProps" });
         const loadedOps = loadOperations(syncedOps);
         const badOp = validateOperation({ at: { columnId: colId, index: 0 }, block: { id: "bad", props: { href: "javascript:alert(1)", label: "Bad" }, type: "button" }, type: "insert" });
         const rendered = await renderEmail(ed.getDocument(), { customBlocks: [badgeBlock], mergeTagSyntax: "liquid" });
         const problems = await checkEmail(ed.getDocument(), {
           brand: { colors: ["#2f54eb", "#ffffff"], fonts: ["Georgia, serif"] },
           compatibility: true,
           customBlocks: [badgeBlock],
           rules: [() => [{ code: "custom-check", message: "Custom", severity: "problem", title: "Custom" }]],
         });

         const htmlDoc = createHtmlEmail({ html: "<!doctype html><html><body><h1>Hi {{first_name}}</h1></body></html>", settings: { direction: "ltr", language: "en", preheader: "Pre" } });
         const htmlEd = createHtmlEditor({ document: htmlDoc });
         htmlEd.apply({ html: "<!doctype html><html><body><h1>Updated</h1></body></html>", type: "setHtml" });
         htmlEd.undo();
         const switched = toHtmlDocument(createEmail(), rendered, { keepPreviousBlocks: true });
         const restored = toBlocksDocument(switched);

         const mjmlRes = importEmail('<mjml><mj-body><mj-section><mj-column><mj-text>From MJML</mj-text></mj-column></mj-section></mj-body></mjml>');
         const htmlRes = importHtml('<table><tr><td><p>From HTML</p><script>alert(1)</script></td></tr></table>');
         const unlayerRes = importUnlayer({ body: { rows: [{ cells: [1], columns: [{ contents: [{ type: "text", values: { text: "<p>From Unlayer</p>" } }] }], values: {} }], values: { backgroundColor: "#ffffff", contentWidth: "600px" } } });
         const beefreeRes = importBeefree({ page: { body: { container: { style: { "background-color": "#ffffff" } } }, rows: [{ columns: [{ "grid-columns": 12, modules: [{ descriptor: { text: { html: "<p>From Beefree</p>" } }, type: "mailup-bee-newsletter-modules-paragraph" }] }] }] } });

         console.log("RESULT" + JSON.stringify({
           arLang: ar.language,
           badOpOk: badOp.ok,
           beefreeValid: loadBlocksDocument(beefreeRes.document).ok,
           boundaries,
           builtinCount: BUILTIN_CUSTOM_BLOCKS.length,
           countdownType: countdownBlock.type,
           detectedMjml: detectImportFormat("<mjml><mj-body></mj-body></mjml>"),
           empty: catchMsg(() => fillMergeTags(mergeHtml, { cta_url: "https://example.com", "customer.preferred_name": "Ada", first_name: undefined })),
           emptyText: catchMsg(() => fillTextMergeTags(mergeText, { cta_url: "https://example.com", "customer.preferred_name": "Ada", first_name: undefined })),
           filled,
           filledText,
           frUndo: fr["topBar.undo"],
           hasCustomElements: "customElements" in globalThis,
           hasCustomRule: problems.some((p) => p.code === "custom-rule"),
           hasEarly: rendered.includes("Updated"),
           hasScript: rendered.includes("<script"),
           heLang: he.language,
           htmlDocValid: loadDocument(htmlEd.getDocument()).ok && isHtmlDocument(htmlEd.getDocument()),
           htmlScriptStripped: htmlRes.warnings.some((w) => w.code === "stripped-script"),
           htmlValid: loadBlocksDocument(htmlRes.document).ok,
           loadedOpsOk: loadedOps.ok && peer.canUndo() === false,
           localeCount: LOCALE_CODES.length,
           missing: catchMsg(() => fillMergeTags(mergeHtml, { "customer.preferred_name": "Ada", first_name: "Ada" })),
           missingText: catchMsg(() => fillTextMergeTags(mergeText, { "customer.preferred_name": "Ada", first_name: "Ada" })),
           mjmlValid: loadBlocksDocument(mjmlRes.document).ok,
           ptBr: getLocale("pt").language,
           refusal,
           refused,
           restoredValid: Boolean(restored?.ok && restored.document.kind === "blocks"),
           sanitized: sanitizeEmailHtml('<p onclick="x()">Ok</p><script>no()</script>'),
           serverHtmlHasTag: serverHtml.includes("{{first_name}}"),
           stringsLang: STRINGS.language,
           stringsUndo: STRINGS["topBar.undo"],
           textParagraph: email.rows[1].columns[0].blocks[0].props.content.content[0].content,
           unlayerValid: loadBlocksDocument(unlayerRes.document).ok,
           untouchedHtml,
           untouchedText,
         }));`,
      ],
      { cwd: fixtureDir, encoding: "utf-8" }
    );

    const result = JSON.parse(
      stdout.slice(stdout.indexOf("RESULT") + "RESULT".length)
    );
    assert.equal(result.hasCustomElements, false);
    assert.equal(result.stringsLang, "en");
    assert.equal(result.stringsUndo, "Undo");
    assert.equal(result.localeCount, 8);
    assert.equal(result.arLang, "ar");
    assert.equal(result.heLang, "he");
    assert.equal(result.frUndo, "Annuler");
    assert.equal(result.ptBr, "pt-BR");
    assert.equal(result.serverHtmlHasTag, true);
    assert.equal(
      result.refusal,
      'This email can\'t be sent: rows: Invalid key: Expected "rows" but received undefined; settings: Invalid key: Expected "settings" but received undefined; version: Invalid key: Expected "version" but received undefined'
    );
    assert.equal(result.refused.ok, false);
    assert.equal(result.refused.code, "invalidProps");
    assert.ok(
      result.filled.includes(
        "Hi Ada &lt;b&gt;&amp;&lt;/b&gt; &quot;Lovelace&quot; O&#39;Brien, your order has shipped."
      )
    );
    assert.ok(
      result.filled.includes('href="https://example.com/track?id=1&amp;to=2"')
    );
    assert.ok(result.filled.includes("Signed up as Ada."));
    assert.ok(result.filled.includes("Literal {{open<br />close}}"));
    assert.ok(
      result.filledText.includes(
        'Hi Ada <b>&</b> "Lovelace" O\'Brien, your order has shipped.'
      )
    );
    assert.deepEqual(result.untouchedHtml, result.boundaries);
    assert.deepEqual(result.untouchedText, result.boundaries);
    assert.equal(result.missing, "No value for {{ cta_url }}");
    assert.equal(result.empty, "No value for {{first_name}}");
    assert.equal(result.missingText, "No value for {{ cta_url }}");
    assert.equal(result.emptyText, "No value for {{first_name}}");
    assert.ok(result.builtinCount >= 1);
    assert.equal(result.countdownType, "countdown");
    assert.equal(result.hasEarly, true);
    assert.equal(result.hasScript, false);
    assert.equal(result.hasCustomRule, true);
    assert.equal(result.badOpOk, false);
    assert.equal(result.loadedOpsOk, true);
    assert.equal(result.sanitized, "<p>Ok</p>");
    assert.equal(result.htmlDocValid, true);
    assert.equal(result.restoredValid, true);
    assert.equal(result.detectedMjml, "mjml");
    assert.equal(result.mjmlValid, true);
    assert.equal(result.htmlValid, true);
    assert.equal(result.htmlScriptStripped, true);
    assert.equal(result.unlayerValid, true);
    assert.equal(result.beefreeValid, true);
  });
});
