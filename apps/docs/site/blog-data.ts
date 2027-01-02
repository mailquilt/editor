// Single source of truth for the 4 Mailquilt Editor engineering blog essays,
// rendered on bespoke <SitePage> layouts and /blog/rss.xml.
// Every metric, file path, API symbol, and code artifact is grounded in repo
// source and measured build outputs.

import { editorSize } from "./editor-size.ts";
import { kilobytes } from "./measure.ts";

export interface BlogMetric {
  readonly label: string;
  readonly sub: string;
  readonly value: string;
}

export interface BlogCodeArtifact {
  readonly code: string;
  readonly lang: string;
  readonly meta: string;
  readonly title: string;
}

export interface BlogTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export type BlogBlock =
  | { readonly text: string; readonly type: "p" }
  | { readonly items: readonly string[]; readonly type: "ul" }
  | { readonly items: readonly string[]; readonly type: "ol" }
  | { readonly metrics: readonly BlogMetric[]; readonly type: "metrics" }
  | { readonly artifact: BlogCodeArtifact; readonly type: "code" }
  | { readonly table: BlogTable; readonly type: "table" };

export interface BlogSection {
  readonly blocks: readonly BlogBlock[];
  readonly heading: string;
  readonly id: string;
}

export interface BlogPost {
  readonly dateDisplay: string;
  readonly dateIso: string;
  readonly dateShort: string;
  readonly description: string;
  readonly featuredStats?: readonly {
    readonly detail: string;
    readonly value: string;
  }[];
  readonly leadBlocks: readonly BlogBlock[];
  readonly nextSteps: string;
  readonly readTime: string;
  readonly sections: readonly BlogSection[];
  readonly seoTitle: string;
  readonly slug: string;
  readonly standfirst: string;
  readonly summary: string;
  readonly title: string;
  readonly topics: readonly string[];
}

const sizes = editorSize();
const compilerKb = kilobytes(sizes.renderer);
const htmlModeKb = kilobytes(sizes.htmlMode);
const editorKb = kilobytes(sizes.editor);

export const BLOG_POSTS: readonly BlogPost[] = [
  {
    dateDisplay: "January 2, 2027",
    dateIso: "2027-01-02",
    dateShort: "Jan 2, 2027",
    description: `How @mailquilt/renderer compiles Format v7 JSON directly into Outlook MSO tables, VML backgrounds, and responsive CSS in a ${compilerKb} gzipped lazy chunk.`,
    featuredStats: [
      { detail: "lazy compiler", value: `${compilerKb} gz` },
      { detail: "MJML deps", value: "0" },
      { detail: "& browser", value: "Node 22+" },
    ],
    leadBlocks: [
      {
        text: "Shipping `mjml-browser` and `cheerio` inside an embedded email editor meant pulling a general-purpose template compiler and a full HTML parser into every browser bundle, then post-patching the emitted markup anyway. In version 1.0, `@mailquilt/renderer` replaced that pipeline with `packages/renderer/src/compile-html.ts`: a direct compiler from a validated Format `v7` `BlocksDocument` straight to email-client HTML.",
        type: "p",
      },
    ],
    nextSteps:
      "Next steps: inspect the full client matrix in [Tested email clients](/docs/email-clients), wire Node rendering via [Render on a server](/docs/render-on-a-server), compare trade-offs on [Mailquilt vs MJML](/compare/mjml), or test compiled HTML live in the [Playground](/playground).",
    readTime: "8 min read",
    sections: [
      {
        blocks: [
          {
            text: "A Format `v7` `BlocksDocument` is already a strict, schema-validated tree of Rows, Columns, and 12 built-in Blocks (plus Custom Blocks). Converting that tree into an MJML string only to parse XML back into an AST, run an HTML serializer, and re-parse with Cheerio to patch client quirks added bundle weight, runtime dependencies, and two extra serialization boundaries.",
            type: "p",
          },
          {
            text: 'Compiling directly in `packages/renderer/src/compile-html.ts` cuts `@mailquilt/renderer`\'s runtime dependencies down to a single package: `@mailquilt/core`. It runs without a DOM in both browsers and Node 22+, and loads lazily through `import("./compile-html.js")` in `packages/renderer/src/render-email.ts` only when a user opens Check or exports HTML.',
            type: "p",
          },
          {
            metrics: [
              {
                label: "Lazy HTML compiler",
                sub: `${sizes.renderer.toLocaleString("en-US")} B gzipped`,
                value: `~${compilerKb}`,
              },
              {
                label: "Lazy Full HTML mode",
                sub: `${sizes.htmlMode.toLocaleString("en-US")} B gzipped`,
                value: `~${htmlModeKb}`,
              },
              {
                label: "Eager editor bundle",
                sub: `${sizes.editor.toLocaleString("en-US")} B gzipped`,
                value: `~${editorKb}`,
              },
            ],
            type: "metrics",
          },
          {
            text: "For high-throughput servers rendering thousands of messages per process, `createRenderer()` in `packages/renderer/src/render-email.ts` preloads `compile-html.js` once and returns a synchronous `{ renderEmail, renderPreview, renderText }` handle. `HtmlDocument` values (raw Full HTML mode documents) bypass the block compiler completely.",
            type: "p",
          },
        ],
        heading: "Why compile straight from BlocksDocument JSON",
        id: "why-compile-straight",
      },
      {
        blocks: [
          {
            text: "Email HTML is still two renderers wearing one coat: browser-like engines (WebKit in Apple Mail and iOS Mail, Blink and Gecko in webmail) and Microsoft Word in Classic Outlook for Windows (2016 through Microsoft 365). `compile-html.ts` emits both layouts in a single pass:",
            type: "p",
          },
          {
            items: [
              "**Ghost tables and merged boundaries.** Every Row writes a `<!--[if mso | IE]>` table wrapper for Word alongside fluid `max-width` divs for modern clients. `joinRowSections()` merges adjacent `endif` / `if mso | IE` comment pairs between sibling Rows so output stays compact.",
              "**Inline shared Column widths (ADR 0005).** Each Column receives its percentage class (`mj-column-per-*`) plus `.mq-column` when sharing a Row. Responsive `<style>` blocks govern desktop widths at `min-width:480px`, `.moz-text-html` rules for Thunderbird, and `max-width:100% !important` stacking under `479px`.",
              "**VML for Row and Column background images.** Modern clients read CSS `background:` shorthand; Classic Outlook receives `<v:rect>` and `<v:fill>` blocks (`renderColumnVml` and Row VML helpers) with `mso-fit-shape-to-text:true` and a solid fallback color.",
              "**Web font isolation for Outlook.** `buildFontTags()` matches declared web fonts by whole family name against `settings.fontFamily` and `headingFontFamily`, deduplicates stylesheet URLs, and wraps `<link>` and `@import` in `<!--[if !mso]><!-->` so Outlook 2016 never falls back to Times New Roman.",
              "**Compact output for Gmail's 102 KB clip threshold.** `compileDocument()` emits unindented HTML with expanded 6-digit hex colors (`expandShortHex`), `mso-line-height-rule:exactly` pixel line heights, and invisible break opportunities inside words of 20+ characters so long URLs wrap cleanly.",
            ],
            type: "ul",
          },
          {
            text: "Here is the exact HTML `renderEmail()` emits for a single Row with a `#111113` fallback color and a cover background image (indented here for reading; production output is unindented to save bytes):",
            type: "p",
          },
          {
            artifact: {
              code: `<!--[if mso | IE]>
<table align="center" border="0" cellpadding="0" cellspacing="0"
  role="presentation" style="width:600px;" width="600" bgcolor="#111113">
  <tr>
    <td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;">
      <v:rect style="width:600px;" xmlns:v="urn:schemas-microsoft-com:vml"
        fill="true" stroke="false">
        <v:fill origin="0, 0" position="0, 0"
          src="https://cdn.example.com/hero.jpg" color="#111113"
          type="frame" size="1,1" aspect="atleast" />
        <v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0">
<![endif]-->
<div style="background:#111113 url('https://cdn.example.com/hero.jpg')
    center center / cover no-repeat;
  background-position:center center;background-repeat:no-repeat;
  background-size:cover;margin:0px auto;max-width:600px;">
  <!-- fluid table & mj-column-per-100 inner cell -->
</div>
<!--[if mso | IE]></v:textbox></v:rect></td></tr></table><![endif]-->`,
              lang: "html",
              meta: "renderEmail() output",
              title: "Emitted Outlook ghost table + VML background",
            },
            type: "code",
          },
          {
            text: "On a Node 22+ worker, warming the compiler once gives synchronous rendering alongside plain-text generation:",
            type: "p",
          },
          {
            artifact: {
              code: `import { createRenderer } from "@mailquilt/renderer";

const renderer = await createRenderer();

const html = renderer.renderEmail(savedDocument, {
  mergeTagSyntax: "handlebars",
});
const text = renderer.renderText(savedDocument);`,
              lang: "ts",
              meta: "@mailquilt/renderer",
              title: "Synchronous server rendering",
            },
            type: "code",
          },
        ],
        heading: "Tables, Outlook MSO conditionals, and VML backgrounds",
        id: "tables-mso-vml",
      },
      {
        blocks: [
          {
            text: "In December 2026 for version 1.0, Mailquilt re-ran the full Email on Acid client matrix across desktop, webmail, and mobile clients in light and dark modes (documented in [Tested email clients](/docs/email-clients)):",
            type: "p",
          },
          {
            table: {
              headers: ["Client family", "Checked environments", "Status"],
              rows: [
                [
                  "Apple Mail & iOS Mail",
                  "macOS, iPhone 14 to 18 (iOS 16 to 27)",
                  "Works",
                ],
                [
                  "Gmail",
                  "Web (Chrome, Edge, Firefox), Android 12 to 16, iOS",
                  "Works",
                ],
                [
                  "Outlook modern",
                  "Outlook.com, Microsoft 365 web, New Outlook (Win, Mac, iOS)",
                  "Works",
                ],
                [
                  "Classic Outlook for Windows",
                  "2016, 2019, 2021, 2024, Microsoft 365 desktop",
                  "Documented limits",
                ],
                [
                  "Yahoo, AOL & European webmail",
                  "Yahoo, AOL, GMX, Web.de, T-Online, Libero, Free.fr",
                  "Works",
                ],
              ],
            },
            type: "table",
          },
          {
            text: 'Phone values (`mq-phone-*` rules), device visibility (`mq-hide-phone`, `mq-show-phone`), `reverseOnPhone`, and right-to-left (`dir="rtl"`) emails with Arabic and Hebrew copy all compile through the same single pass.',
            type: "p",
          },
        ],
        heading: "Real client coverage from Email on Acid",
        id: "client-coverage",
      },
      {
        blocks: [
          {
            items: [
              "**Classic Outlook still uses Word's renderer.** Rounded corners (`border-radius`) on Blocks and Buttons draw square. Emoji render in black and white, and flag emoji display as two-letter codes. List bullets sit against the paragraph margin in Outlook 2016 and 2019, and in retired Outlook 2016 on Windows 10, RTL text inside a Button `<a>` reverses character order (fixed in Outlook 2019+).",
              "**Dark mode cannot be disabled in forcing clients.** Classic Outlook for Windows and Gmail on iOS invert colors regardless of `color-scheme` or `prefers-color-scheme` meta tags. Mid-tone buttons (orange or green) can lose contrast after inversion, and Gmail on Android can recolor light images. You can preview both transforms in [HTML Email Checker](/tools/email-checker).",
              "**No `rgba()` backgrounds in Classic Outlook.** Semi-transparent `rgba()` fills drop in Word; use solid hex colors wherever Outlook readers must see a background.",
              "**You own the compiler surface.** Unlike MJML, where upstream maintainers chase quirks across arbitrary markup tags, Mailquilt targets Format `v7` Blocks (plus sanitized Custom Blocks). If you need interactive components like `<mj-carousel>` or `<mj-accordion>`, a direct MJML pipeline still covers tags Mailquilt intentionally omits.",
            ],
            type: "ul",
          },
        ],
        heading: "What a direct compiler cannot fix",
        id: "compiler-limits",
      },
    ],
    seoTitle: "Compiling Email HTML Directly Without MJML — Mailquilt",
    slug: "direct-email-html-compiler-no-mjml",
    standfirst: `How \`@mailquilt/renderer\` compiles Format \`v7\` JSON directly into Outlook MSO tables, VML backgrounds, and responsive CSS in a ${compilerKb} gzipped lazy chunk.`,
    summary:
      "Shipping `mjml-browser` and `cheerio` inside an embedded editor meant pulling a template compiler and HTML parser into every browser bundle. In 1.0, `@mailquilt/renderer` compiles Format `v7` JSON straight into Outlook MSO tables, VML backgrounds, and responsive CSS in one pass.",
    title: "Compiling Email HTML Directly Without MJML",
    topics: ["Compiler", "Renderer"],
  },
  {
    dateDisplay: "January 2, 2027",
    dateIso: "2027-01-02",
    dateShort: "Jan 2, 2027",
    description:
      "How Mailquilt makes drag-and-drop email editing keyboard-operable: single-Tab-stop canvas, centralized focus recovery, 320 px Reflow, and axe-core CI.",
    leadBlocks: [
      {
        text: "Most drag-and-drop email editors treat keyboard support as a handful of shortcuts bolted onto pointer code. A screen-reader user or keyboard-only marketer hits a wall the moment they try to move a Block across Columns, reach the Inspector without tabbing through 70 controls, or edit at 400% zoom.",
        type: "p",
      },
      {
        text: "Mailquilt 1.0 meets WCAG 2.2 at level AA across `<mailquilt-editor>` and `<mailquilt-shell>`. Four architectural decisions made that enforceable in CI instead of brittle by hand.",
        type: "p",
      },
    ],
    nextSteps:
      "Next steps: inspect every audited criterion in the [Accessibility statement](/docs/accessibility), review the full shortcut map in [Keyboard and screen readers](/docs/keyboard), or test single-Tab-stop navigation directly in the [Playground](/playground).",
    readTime: "9 min read",
    sections: [
      {
        blocks: [
          {
            text: "Early builds placed every Block and every Block's ProseMirror text editor in the Tab order. Because focusing a Block selects it, pressing `Tab` to reach the Inspector selected every Block on the way down. In an 8-Row email, reaching settings took 71 `Tab` presses, and by the time focus arrived, the Inspector showed the last Block instead of the one the person wanted to edit.",
            type: "p",
          },
          {
            text: "[ADR 0020](https://github.com/mailquilt/editor/blob/main/docs/adr/0020-make-the-email-one-tab-stop.md) collapsed the entire email into a single Tab stop using roving `tabindex`:",
            type: "p",
          },
          {
            table: {
              headers: [
                "Selection state",
                "Block tabindex",
                "What Tab reaches next",
              ],
              rows: [
                [
                  "Block selected (or nothing selected)",
                  "Only the active (or first) Block is `0`; all others are `-1`",
                  "Active Block's text editor, its action toolbar, then Inspector",
                ],
                [
                  "Row or Column selected",
                  "Every Block is `-1` (empty Column Add buttons stay `0`)",
                  "Row/Column action toolbar, then Inspector — keeping selection intact",
                ],
                [
                  "Arrow navigation inside Canvas",
                  "`Up`/`Down` step reading order; `Left`/`Right` cross Columns",
                  "Moves selection without touching Tab order outside the Canvas",
                ],
              ],
            },
            type: "table",
          },
          {
            text: "With that rule, `Tab` from a Block lands in its text, then skips straight past the remaining Blocks to its controls and Inspector settings.",
            type: "p",
          },
        ],
        heading: "Single-Tab-stop Canvas navigation (ADR 0020)",
        id: "single-tab-stop",
      },
      {
        blocks: [
          {
            text: "Core canvas, selection, toolbar, and navigation shortcuts in `<mailquilt-editor>` live in `packages/editor/src/key-map.ts` and route through `packages/editor/src/key-dispatch.ts`. Instead of scattering `event.key` checks across components, handlers query `keyFor()` with the active `KeyScope` (the innermost Place around the event, or a state inside one such as text with the Merge Tag picker open). Self-contained widgets (`color-picker.ts`, `media-library.ts`, `html-code-editor.ts`, `tableCell`, and `commentsPanel`, marked `keys: []` in `key-map.ts`) own their local widget keys directly.",
            type: "p",
          },
          {
            artifact: {
              code: `// packages/editor/src/key-map.ts (conceptual scope precedence)
//
// Escape peels one layer and stops — never bubbling out prematurely:
//   1. Open tooltip or refusal notice
//   2. Open Merge Tag picker, Add popover, or Inspector dropdown
//   3. Text editing -> returns focus to its parent Block
//   4. Unhandled -> bubbles to Host app (e.g., to close a host modal)
//
// Keyboard parity for drag-and-drop:
//   Alt + ArrowUp / ArrowDown    -> move Block within Column or across Rows
//   Alt + ArrowLeft / ArrowRight -> move Block across Columns (stopped on Win/Linux)
//   / (on structural Place)      -> open Add panel (never inside normal text/inputs)`,
              lang: "ts",
              meta: "packages/editor/src/key-map.ts",
              title: "Declarative key scopes & layered Escape order",
            },
            type: "code",
          },
          {
            text: "Two host-friendly guarantees come for free from centralizing the map: `Ctrl`/`⌘` + `Z` and `Ctrl`/`⌘` + `K` bubble out to the Host app when the editor has no undo step or no selected text to link, and a unit test validates [Keyboard and screen readers](/docs/keyboard) against `key-map.ts` so documented shortcuts never drift from the code.",
            type: "p",
          },
        ],
        heading: "One declarative key map for every Key scope",
        id: "declarative-key-map",
      },
      {
        blocks: [
          {
            text: "Deleting a Block, exhausting Undo, closing a popover, or applying a Check Mode fix removes or disables the currently focused DOM node. Leaving focus recovery to individual click handlers awaiting Lit's `updateComplete` creates races where two updates collide and focus drops to `document.body`.",
            type: "p",
          },
          {
            text: "[ADR 0011](https://github.com/mailquilt/editor/blob/main/docs/adr/0011-move-focus-after-an-update-in-one-place.md) funnels every focus and scroll decision into one post-render step:",
            type: "p",
          },
          {
            items: [
              "**Synchronous Commands record intent.** Each editing Command stays synchronous, sets a named focus target (or scroll target), and triggers a Lit update.",
              "**Single post-render recovery.** After Lit renders, the selection module focuses the named target. If the previous control disappeared or became `:disabled`, fallback rules resolve predictably: neighbor Block after delete, Undo ↔ Redo when a stack empties, trigger button when a popover closes, or workspace/Mode tab if nothing else remains.",
              '**Live-region Position announcements.** Every move, duplicate, delete, paste, and Check fix announces what happened with the Block\'s Position in words (such as `"Text Block added, Row 3, Column 1, position 2 of 3."`).',
            ],
            type: "ol",
          },
        ],
        heading: "Centralized focus restoration after updates (ADR 0011)",
        id: "focus-restoration",
      },
      {
        blocks: [
          {
            text: 'Version 0.3 showed a "screen too narrow" notice below desktop width, which failed WCAG 1.4.10 Reflow at 400% zoom on a 1280 px monitor (320 CSS pixels wide). Below 640 px wide, `<mailquilt-editor>` now switches into its phone layout with zero dropped features and zero horizontal scroll:',
            type: "p",
          },
          {
            items: [
              "The email renders full-width above a compact bottom dock with **+** (Add) and a target **Edit** pill.",
              "Add, the Inspector (with clickable `Email / Row / Column` breadcrumbs), the Rows list, the link field, and the top bar's More menu open as native `<dialog>` modal bottom sheets via `showModal()`.",
              "Native modal dialogs trap `Tab` inside the sheet, make the background workspace inert, and return focus cleanly to the triggering button on `Escape`, Done, or backdrop tap.",
            ],
            type: "ul",
          },
          {
            text: 'In CI, Playwright runs cross-browser keyboard and sheet tests across Chromium 158, Firefox 159, and WebKit 27.2, while `axe-core` 4.14 enforces WCAG 2.2 AA rules in Chromium across light and dark themes (`theme="dark"`), desktop and 320 px widths, Studio and Simple presets, Table and HTML Blocks, Check Studio, Full HTML mode, and Collaboration panels.',
            type: "p",
          },
        ],
        heading: "320 px phone Reflow and automated axe-core CI",
        id: "phone-reflow-ci",
      },
      {
        blocks: [
          {
            items: [
              "**The Host app owns page-level criteria.** WCAG 2.4.1 (Bypass blocks), 2.4.2 (Page titled), and 2.4.5 (Multiple ways) belong to the host page embedding `<mailquilt-editor>` or `<mailquilt-shell>`.",
              "**Accessible editor chrome does not guarantee accessible emails.** Authors still need meaningful alt text on Images and descriptive labels on Buttons; Check warns on missing alt text and low contrast without blocking export.",
              "**Manual assistive-tech gaps.** Keyboard paths and VoiceOver on macOS Safari were tested by hand on 0.2 and 0.3, while 0.4 through 1.0 rely on automated browser and `axe-core` suites. NVDA, real browser zoom, and Windows High Contrast have not yet been audited by hand.",
              "**Chromium-only `axe-core` execution.** Full `axe-core` scans run in Chromium; Firefox and WebKit execute Playwright keyboard, focus, and engine-quirk suites rather than duplicating every `axe-core` pass.",
            ],
            type: "ul",
          },
        ],
        heading: "Known accessibility gaps",
        id: "known-gaps",
      },
    ],
    seoTitle: "Making a Drag-and-Drop Email Editor WCAG 2.2 AA — Mailquilt",
    slug: "wcag-2-2-aa-drag-and-drop-email-editor",
    standfirst:
      "Single-Tab-stop Canvas navigation (ADR 0020), centralized focus recovery after Lit updates (ADR 0011), 320 px phone Reflow sheets, and automated axe-core CI.",
    summary:
      "Single-Tab-stop Canvas navigation (ADR 0020), centralized focus recovery after Lit updates (ADR 0011), 320 px phone Reflow sheets, and automated axe-core checks across browsers.",
    title: "Making a Drag-and-Drop Email Editor WCAG 2.2 AA",
    topics: ["Accessibility", "Keyboard", "Focus"],
  },
  {
    dateDisplay: "January 2, 2027",
    dateIso: "2027-01-02",
    dateShort: "Jan 2, 2027",
    description:
      "Lessons shipping <mailquilt-editor> in React 19, Vue 3, Svelte 5, and Angular: renaming on* props, type-only bindings, all: initial, and CI tarballs.",
    leadBlocks: [
      {
        text: "Shipping separate React, Vue, Svelte, and Angular wrappers for an email editor usually means maintaining four runtime adapters that drift apart every time a new property or event lands. Mailquilt took a different path: `<mailquilt-editor>` and `<mailquilt-shell>` are Lit Web Components in Shadow DOM, and before 1.0 we deleted `@mailquilt/react` completely.",
        type: "p",
      },
      {
        text: "Four concrete engineering bugs across React 19, Vue 3, Svelte 5, and Angular shaped the final 1.0 API.",
        type: "p",
      },
    ],
    nextSteps:
      "Next steps: copy tested setup code from [React](/docs/react), [Next.js](/docs/nextjs), [Vue & Nuxt](/docs/vue), [Svelte & SvelteKit](/docs/svelte), or [Angular](/docs/angular), or inspect every exported package in [Packages](/docs/packages).",
    readTime: "8 min read",
    sections: [
      {
        blocks: [
          {
            text: "Web Components have two distinct channels from a Host app into an element: **DOM events** dispatched outward by the element, and **JavaScript callback properties** passed inward by the host (such as an image uploader or comment handler returning a Promise).",
            type: "p",
          },
          {
            text: "Before 1.0, six host callback properties began with `on` — names like `onSaveRow` and `onSyncedRowChange`. That collided head-on with modern framework binding rules:",
            type: "p",
          },
          {
            items: [
              '**React 19** treats any prop starting with `on` on a custom element as a DOM event listener (`addEventListener`), not a property assignment. Writing `onSaveRow={fn}` silently registered a listener for a `"SaveRow"` event that never fires instead of setting `el.onSaveRow`.',
              "**Svelte 5** uses the same `on<event>` convention for custom-element events (`onmq-change`, `onmq-error`).",
              "**Vue 3** uses `@event` in templates, yet `:on*` bindings still collide with `vnode` listener normalization inside JSX or `h()`.",
            ],
            type: "ul",
          },
          {
            text: "Renaming all six callback properties before 1.0 removed the collision completely (`onReplyComment` first became `replyComment`, then settled on `replyToComment`):",
            type: "p",
          },
          {
            table: {
              headers: [
                "Pre-1.0 on* prop (broke in React 19)",
                "1.0 property name",
              ],
              rows: [
                ["`onSaveRow`", "`saveRow`"],
                ["`onSyncedRowChange`", "`updateSyncedRow`"],
                ["`onCreateComment`", "`createComment`"],
                ["`onReplyComment`", "`replyToComment`"],
                ["`onResolveComment`", "`resolveComment`"],
                ["`onDeleteComment`", "`deleteComment`"],
              ],
            },
            type: "table",
          },
          {
            text: "Every callback (`uploadImage`, `pickImage`, `sendTest`, `saveRow`, `updateSyncedRow`, `checkLinks`, `importHtml`, and all four comment handlers) now assigns directly as a DOM property in React 19 JSX, Vue 3, Svelte 5, and Angular with zero `useRef` plumbing.",
            type: "p",
          },
        ],
        heading: "Why on* callback props broke across frameworks",
        id: "on-prefix-collision",
      },
      {
        blocks: [
          {
            text: "Once callback names stopped colliding with `on*`, React 19 assigned custom-element properties and bound `onmq-change` / `onmq-error` listeners natively. A separate `@mailquilt/react` runtime package no longer had a job.",
            type: "p",
          },
          {
            text: 'Instead, `packages/editor/package.json` ships three type-only subpath exports (`@mailquilt/editor/react`, `@mailquilt/editor/vue`, and `@mailquilt/editor/svelte`) with `react`, `vue`, and `svelte` as optional `peerDependencies` of `"*"` (so pnpm\'s strict virtual store can resolve framework types without rejecting older versions). Angular needs no subpath at all because `CUSTOM_ELEMENTS_SCHEMA` reads `HTMLElementTagNameMap` and `HTMLElementEventMap` straight from `@mailquilt/editor`.',
            type: "p",
          },
          {
            artifact: {
              code: `/// <reference types="@mailquilt/editor/react" />
import "@mailquilt/editor";
import type { EmailDocument, MailquiltEditor } from "@mailquilt/editor";

export function EmailEditor({
  email,
  onSave,
  uploadImage,
}: {
  email: EmailDocument;
  onSave: (doc: EmailDocument) => void;
  uploadImage?: MailquiltEditor["uploadImage"];
}) {
  return (
    <mailquilt-editor
      onmq-change={(event) => onSave(event.detail.document)}
      uploadImage={uploadImage}
      value={email}
    />
  );
}`,
              lang: "tsx",
              meta: "React 19 + @mailquilt/editor/react",
              title: "Zero-wrapper typed JSX usage",
            },
            type: "code",
          },
        ],
        heading: "Dropping @mailquilt/react for type-only subpaths",
        id: "type-only-subpaths",
      },
      {
        blocks: [
          {
            text: "Shadow DOM blocks a Host app's CSS selectors from reaching inside `<mailquilt-editor>`, but **inherited CSS properties** (`color`, `font-family`, `font-size`, `line-height`, `direction`, `color-scheme`) still cross the shadow boundary. Embed an unguarded custom element inside a dark Tailwind page or an RTL layout, and inherited text styles leak onto toolbar buttons and inputs.",
            type: "p",
          },
          {
            artifact: {
              code: `.ui {
  all: initial;
  direction: var(--_mq-ui-dir, ltr);
  -webkit-font-smoothing: antialiased;
  box-sizing: border-box;
  color: var(--mq-color-text);
  color-scheme: var(--mq-color-scheme);
  font-family: var(--mq-font-family);
  font-size: var(--mq-font-size);
  line-height: 1.5;
}`,
              lang: "css",
              meta: "packages/editor/src/theme.ts",
              title: "Resetting host inheritance without breaking theme tokens",
            },
            type: "code",
          },
          {
            text: "Two CSS specification details make this pattern reliable: custom properties (`--mq-*`) are **not** reset by `all: initial` (so host theme tokens on `<mailquilt-editor>` still pierce the shadow root), and `direction` is explicitly reset to `var(--_mq-ui-dir, ltr)` so editor chrome mirrors to RTL only for Arabic or Hebrew editor locales regardless of the host page's `dir`.",
            type: "p",
          },
        ],
        heading: "Shadow DOM style isolation with all: initial",
        id: "shadow-dom-isolation",
      },
      {
        blocks: [
          {
            text: 'Monorepo `workspace:*` symlinks hide real packaging mistakes: missing `"files"` entries, broken `exports` maps, unresolvable peer types, or upstream dependency regressions. `packages/install-checks/prepare.ts` packs `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/editor`, and `@mailquilt/importers` into `.tgz` tarballs, installs them with no lockfile into six standalone apps (`react-vite`, `vue`, `svelte`, `angular`, `plain-js`, `cdn`), fails if any Mailquilt package resolves from npm instead of its local tarball, runs strict type-checking with `skipLibCheck: false`, builds each app, and tests it in Playwright.',
            type: "p",
          },
          {
            text: "That lockfile-free install check caught a real regression the day `prosemirror-view@1.43.0` shipped (mouse clicks back into a Text Block placed the caret at the start in WebKit), which is why `packages/editor/package.json` pins `prosemirror-view` to `~1.42.9`.",
            type: "p",
          },
        ],
        heading: "Verifying packed tarballs in real framework builds",
        id: "tarball-install-checks",
      },
      {
        blocks: [
          {
            items: [
              "**React 18 still needs a `ref` wrapper.** React 18 does not assign custom-element properties or bind custom events from JSX props. React 18 hosts attach `mq-change`/`mq-error` listeners and set `el.value` in `useLayoutEffect` (documented in [React email editor](/docs/react#react-18)).",
              "**SSR requires client-only registration.** `@mailquilt/editor` references `HTMLElement` and calls `customElements.define()`, so Next.js, Nuxt, SvelteKit, and Angular SSR render a plain placeholder on the server and import `@mailquilt/editor` in the browser.",
              "**Angular does not type-check custom-element property bindings.** `CUSTOM_ELEMENTS_SCHEMA` types `(mq-change)` events and `#editor` template refs, but never validates `[value]` at compile time.",
              "**Framework compiler toolchains lag TypeScript 7.** While the monorepo runs TypeScript 7, the Vue (`vue-tsc`), Svelte (`svelte-check`), and Angular 22 install-check projects run TypeScript 6 because those compilers depend on TypeScript's JS API.",
            ],
            type: "ul",
          },
        ],
        heading: "Where Web Components still cost you",
        id: "web-component-costs",
      },
    ],
    seoTitle: "Shipping One Web Component Across 4 Frameworks — Mailquilt",
    slug: "web-components-react-19-vue-svelte-angular",
    standfirst:
      "Why `on*` callback props broke in React 19, Vue 3, and Svelte 5, dropping `@mailquilt/react` for type-only JSX subpaths, resetting Shadow DOM inheritance, and testing packed tarballs in CI.",
    summary:
      "Why `on*` callback props broke in React 19, Vue 3, and Svelte 5, dropping `@mailquilt/react` for type-only JSX subpaths, resetting Shadow DOM inheritance, and testing packed tarballs in CI.",
    title: "Shipping One Web Component Across 4 Frameworks",
    topics: ["Web Components", "Lit", "TypeScript"],
  },
  {
    dateDisplay: "January 2, 2027",
    dateIso: "2027-01-02",
    dateShort: "Jan 2, 2027",
    description:
      "How @mailquilt/importers maps Unlayer and Beefree JSON to Format v7 documents with structured warnings, safe HTML fallbacks, CLI tools, and /convert.",
    leadBlocks: [
      {
        text: "Switching email editors usually stalls on one problem: thousands of customer templates already stored in Unlayer JSON, Beefree JSON, MJML, or raw HTML. A lossy script that silently drops unrecognized vendor widgets corrupts live campaigns without telling anyone.",
        type: "p",
      },
      {
        text: "`@mailquilt/importers` converts Unlayer JSON, Beefree JSON, MJML, and raw HTML into schema-validated Mailquilt Format `v7` `BlocksDocument`s, and surfaces every layout change, stripped script, or unsupported widget as a structured `ImportWarning` with a source path.",
        type: "p",
      },
    ],
    nextSteps:
      "Next steps: test a real template locally in [Unlayer JSON to HTML](/convert/unlayer-to-html), [Beefree JSON to HTML](/convert/beefree-to-html), or [MJML to HTML](/convert/mjml-to-html), check the full API in [Import emails](/docs/importers) and [Editor CLI](/docs/cli), or compare options on [Mailquilt vs Unlayer](/compare/unlayer) and [Mailquilt vs Beefree](/compare/beefree).",
    readTime: "7 min read",
    sections: [
      {
        blocks: [
          {
            text: "Both Unlayer (`packages/importers/src/unlayer.ts`) and Beefree (`packages/importers/src/beefree.ts`) store row-and-column trees, with different field conventions and style nesting. Each importer normalizes those structures into one validated Format `v7` tree:",
            type: "p",
          },
          {
            items: [
              "**Unlayer JSON (`body.rows`).** Maps `body.values` (width, background, `contentBackgroundColor`, `textColor`, `linkStyle.linkColor`, `preheaderText`, web fonts), row `cells` weights, `noStackMobile` to `stackOnPhone: false`, and native Blocks: `heading`, `text`, `image`, `button`, `divider`, `spacer`, `social`, `menu`, `video`, and `html`.",
              "**Beefree JSON (`page.rows`).** Maps `page.body` container and content styles (`computedStyle.messageWidth`, `linkColor`, `page.description` preheader), column `grid-columns` normalized to 100%, `rowColStackOnMobile` / `rowReverseColStackOnMobile`, and `mailup-bee-newsletter-modules-*` modules across 13 handlers.",
              '**Shared validation gate (`finalizeImportedDocument`).** Every importer runs `normalizeEmailSettings()` and `loadBlocksDocument()` from `@mailquilt/core`. Malformed output throws a typed `ImportError("validation-failed")` instead of returning invalid JSON.',
              "**No silent column truncation (`clampRowColumns`).** Mailquilt supports up to 4 Columns per Row. When a source Row has 5+ columns, `clampRowColumns()` merges columns 5+ into column 4 so zero Blocks vanish, and records a `lossy-layout` warning with the exact row path.",
            ],
            type: "ul",
          },
          {
            text: "Passing a 5-column Unlayer Row whose fifth column contains an unsupported `timer` widget carrying a `<script>` tag produces a valid 4-column Format `v7` document alongside four explicit warnings:",
            type: "p",
          },
          {
            artifact: {
              code: `[
  {
    "code": "unknown-block",
    "message": "Unlayer block type \\"timer\\" is not natively supported in Mailquilt.",
    "path": "body.rows[0].columns[4].contents[0]"
  },
  {
    "code": "stripped-script",
    "message": "Removed <script> tags during HTML sanitization.",
    "path": "body.rows[0].columns[4].contents[0]"
  },
  {
    "code": "html-fallback",
    "message": "Preserved unknown Unlayer block \\"timer\\" via HTML fallback.",
    "path": "body.rows[0].columns[4].contents[0]"
  },
  {
    "code": "lossy-layout",
    "message": "Row had 5 columns; merged columns 5..5 into column 4 (Mailquilt supports up to 4 columns per Row).",
    "path": "body.rows[0]"
  }
]`,
              lang: "json",
              meta: "importUnlayer() warnings[]",
              title: "Real ImportWarning[] output for a 5-column Unlayer row",
            },
            type: "code",
          },
        ],
        heading: "How Unlayer and Beefree JSON map to Format v7",
        id: "json-mapping",
      },
      {
        blocks: [
          {
            text: "Every importer returns `{ document, format, warnings }`, where each warning carries `{ code, message, path? }` from seven explicit `ImportWarningCode` values:",
            type: "p",
          },
          {
            table: {
              headers: ["Warning code", "What happened"],
              rows: [
                [
                  "`html-fallback`",
                  "An HTML module or complex markup block was kept inside a sanitized `html` Block (`allowHtmlFallback: true`).",
                ],
                [
                  "`unknown-block`",
                  "A vendor-specific block, module, or unsupported MJML tag (`<mj-carousel>`, `<mj-accordion>`) has no native Mailquilt Block.",
                ],
                [
                  "`unsupported-feature`",
                  "A format-specific feature (such as `<mj-style>` rules in MJML) was skipped during import into Blocks.",
                ],
                [
                  "`lossy-layout`",
                  "A Row had more than 4 columns or nested HTML tables were flattened.",
                ],
                [
                  "`dropped-element`",
                  "An element had no safe email equivalent and was removed.",
                ],
                [
                  "`dropped-attribute`",
                  "An unsupported attribute or CSS property was ignored.",
                ],
                [
                  "`stripped-script`",
                  "Active content (`<script>`, event handlers, or disallowed URL schemes) was stripped.",
                ],
              ],
            },
            type: "table",
          },
          {
            text: 'By default (`allowHtmlFallback: true`), explicit Unlayer `type: "html"` blocks and Beefree `html` modules keep sanitized HTML in an `html` Block (`html-fallback` only). Unrecognized Unlayer blocks carrying `values.html` emit both `unknown-block` and `html-fallback`. Setting `allowHtmlFallback: false` downgrades fallback markup to plain text when your Host app restricts authors strictly to native Blocks.',
            type: "p",
          },
          {
            artifact: {
              code: `import { importEmail } from "@mailquilt/importers";

const { document, format, warnings } = importEmail(rawTemplateJson, {
  allowHtmlFallback: true,
  defaultLanguage: "en",
  from: "auto",
});

for (const warning of warnings) {
  console.warn(warning.code, warning.path ?? "", warning.message);
}`,
              lang: "ts",
              meta: "@mailquilt/importers",
              title: "Auto-detecting and auditing template imports",
            },
            type: "code",
          },
        ],
        heading: "Structured warnings and allowHtmlFallback",
        id: "structured-warnings",
      },
      {
        blocks: [
          {
            text: "Before writing migration scripts, paste or drop a real file into [Convert](/convert) (or use the dedicated [Unlayer JSON to HTML](/convert/unlayer-to-html), [Beefree JSON to HTML](/convert/beefree-to-html), and [MJML to HTML](/convert/mjml-to-html) pages). Everything runs locally in your tab with `@mailquilt/importers` and `@mailquilt/renderer` (up to a 2 MB file guard in `apps/docs/site/converter.ts`), uploads nothing to a server, lists every warning and Check Problem beside the preview, and hands the document straight to the Playground.",
            type: "p",
          },
          {
            text: "For repository or database migrations, `@mailquilt/editor-cli` wraps the same importers for Node 22+ scripts (`packages/editor-cli/src/commands/import.ts`):",
            type: "p",
          },
          {
            artifact: {
              code: `# Pipe raw Format v7 JSON to stdout (warnings go to stderr):
npx @mailquilt/editor-cli import unlayer.json --from unlayer > email.json

# Emit a JSON envelope { ok, format, warnings, document } to stdout (nothing on stderr):
npx @mailquilt/editor-cli import beefree.json --from beefree --json

# Write a file and log a human summary to stdout (warnings go to stderr):
npx @mailquilt/editor-cli import legacy.html --no-html-fallback -o legacy.json`,
              lang: "bash",
              meta: "@mailquilt/editor-cli",
              title: "Batch conversion in CI and migration scripts",
            },
            type: "code",
          },
          {
            text: "Combining `-o <file>` with `--json` writes `{ ok, format, out, warnings }` to `stdout` so migration pipelines can fail or triage on specific warning codes without parsing human logs.",
            type: "p",
          },
        ],
        heading: "Batch migration with the CLI or browser-local /convert",
        id: "batch-migration",
      },
      {
        blocks: [
          {
            items: [
              "**Unsupported vendor widgets need review.** Unlayer add-on blocks (such as timers without fallback HTML, forms, or custom vendor tools) and Beefree modules outside the 13 mapped handlers in `BEEFREE_MODULE_HANDLERS` emit `unknown-block` and skip when no safe HTML fallback exists.",
              "**Rows with more than 4 columns change geometry.** Merging columns 5+ into column 4 preserves every Block's content, but wide multi-column grids should be split into two Rows or moved to a Table Block.",
              "**Complex hand-coded HTML belongs in Full HTML mode.** Emails built on deeply nested MSO hacks flatten poorly into Blocks. When exact legacy markup matters more than drag-and-drop editing, load it as an `HtmlDocument` instead of forcing a block conversion.",
              "**Always proof converted emails before sending.** Run `checkEmail()`, `@mailquilt/editor-cli check`, or the browser-local [HTML Email Checker](/tools/email-checker) on converted templates to verify alt text, link protocols, contrast, and Gmail's 102 KB limit.",
            ],
            type: "ul",
          },
        ],
        heading: "What automated import cannot preserve",
        id: "migration-limits",
      },
    ],
    seoTitle: "Migrating From Unlayer and Beefree JSON Safely — Mailquilt",
    slug: "migrating-from-unlayer-and-beefree-json",
    standfirst:
      "Mapping Unlayer and Beefree row-and-column trees into validated Format `v7` documents with seven structured `ImportWarning` codes, safe HTML fallbacks, CLI batch pipelines, and `/convert`.",
    summary:
      "Mapping Unlayer and Beefree row-and-column trees into validated Format `v7` documents with seven structured `ImportWarning` codes, safe HTML fallbacks, CLI batch pipelines, and `/convert`.",
    title: "Migrating From Unlayer and Beefree JSON Safely",
    topics: ["Importers", "Format v7", "Migration"],
  },
];

export const getBlogPost = (slug: string): BlogPost => {
  const post = BLOG_POSTS.find((entry) => entry.slug === slug);
  if (!post) {
    throw new Error(`Unknown blog post slug: ${slug}`);
  }
  return post;
};
