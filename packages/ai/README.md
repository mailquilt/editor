# @mailquilt/ai

Provider-agnostic bring-your-own (BYO) AI engine for Mailquilt Editor: prompt-to-email drafting, lock-aware validated Command diffs, inline text rewrite, Email style extraction, 1-click Check Problem auto-fix, multi-language email translation (`translateEmail()`), and OpenAI/Anthropic request and response helpers (`@mailquilt/ai/providers`). Zero vendor SDK dependencies, zero API keys in the browser, tree-shakeable (`sideEffects: false`), and platform-neutral.

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app.

## Prerequisites

- **Node.js `>=22`**, modern bundlers, or browsers supporting JSON import attributes (Chrome/Edge 123+, Safari 17.2+, Firefox 138+ when unbundled; Chrome/Edge 110+, Firefox 115+, Safari 16+ when bundled).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.
- **Your own model endpoint or adapter:** Mailquilt bundles no LLM SDKs and holds no API keys. Proxy requests through your own server route.

## Install

```bash
npm install @mailquilt/ai
```

## Quick start

```ts
import {
  applyAcceptedDiffs,
  createAiClient,
  createFetchAiAdapter,
} from "@mailquilt/ai";
import { createEditor } from "@mailquilt/core";

// Point at your own server route so provider API keys stay off the client.
const adapter = createFetchAiAdapter("/api/ai", {
  credentials: "same-origin",
  timeoutMs: 30_000,
});
const ai = createAiClient(adapter, { maxRetries: 1 });

// 1. Draft a validated email from a prompt (supports optional streaming via onDelta)
const generated = await ai.generateEmail({
  mergeTags: [
    { name: "first_name" },
    { name: "unsubscribe_url", unsubscribe: true },
  ],
  onDelta: (chunk) => process.stdout.write(chunk),
  prompt: "Write a concise welcome email for new Loomis Labs signups.",
});

if (!generated.ok) {
  // generated.code is AiErrorCode ("aborted" | "adapter-error" | "invalid-json" | "validation-failed" | "merge-tags-lost" | "unsafe-url")
  throw new Error(`Draft failed (${generated.code}): ${generated.message}`);
}
// generated.model and generated.usage report model/token telemetry when returned by your endpoint

const editor = createEditor({ document: generated.document });

// 2. Propose reviewable canvas diffs and apply accepted entries in one undo step
const edits = await ai.proposeEdits({
  document: editor.getDocument(),
  prompt: "Make the primary heading punchier and add a secondary documentation button.",
});

if (edits.ok) {
  const acceptedIds = edits.diffPlan.entries.map((entry) => entry.id);
  applyAcceptedDiffs(editor, edits.diffPlan, acceptedIds);
} else {
  console.warn(`Edit failed (${edits.code}): ${edits.message}`);
}
```

Pass the same `ai` client straight to `<mailquilt-editor>` (`editor.ai = ai`, or `<mailquilt-editor ai={ai} />` in React) to enable the floating bottom AI command bar, visual canvas diffs, inline text Rewrite, and 1-click Check Auto-fix.

## Your `/api/ai` endpoint contract

`createFetchAiAdapter(url, options?)` sends an HTTP `POST` JSON body (`AiCompletionRequest`) containing `{ task, systemPrompt, userPrompt, schemaName, jsonSchema?, context? }` where `task` is one of `"generate-email" | "propose-edits" | "rewrite-text" | "extract-email-style" | "fix-problem" | "translate-email"`.

Return JSON as `{ "text": "<model output>" }` (with optional `model` and `usage: { inputTokens, outputTokens }`), `{ "json": <object> }`, `{ "content": "..." }`, `{ "output": "..." }`, or `text/event-stream` SSE events.

## Key exports & capabilities

- **`createAiClient(adapter, options?)`:** Validated client (`maxRetries` defaults to `1`; pass `customBlocks` to include your Custom Blocks in prompts and validation):
  - `generateEmail()`: Prompt-to-email validated via `loadBlocksDocument()`.
  - `proposeEdits()`: Chat edits validated as `Command[]` + `AiDiffPlan`, respecting Merge Tags and Row/Block locks.
  - `rewriteText()`: Inline text rewrites (`shorten`, `expand`, `clearer`, `friendly`, `formal`, `fix-grammar`, `translate`, `custom`) with word diffs.
  - `extractEmailStyle()`: Extracts a validated `updateEmailStyle` Command and summary from CSS/HTML/brand notes.
  - `fixProblem()`: Targeted validated fixes for Check Problems (`missing-alt-text`, `vague-link-text`, `missing-preheader`, `missing-language`, `low-contrast`, and `@mailquilt/renderer` `ProblemCode` equivalents).
  - `translateEmail()`: Translates copy into a Format `v7` locale variant (`document.translations[locale]`), returning a validated `setTranslation` Command with automatic RTL direction detection.
- **Adapters, errors & diff helpers:** `createFetchAiAdapter()`, `AiAdapterError`, `normalizeProblemCode()`, `computeDiffPlan()`, `applyAcceptedDiffs()`, `computeWordDiff()`, `extractJsonFromText()`, `getCoreSchemaSummary()`, and all `build*Prompt()` builders (`buildGenerateEmailPrompt`, `buildProposeEditsPrompt`, `buildRewriteTextPrompt`, `buildExtractEmailStylePrompt`, `buildFixProblemPrompt`, `buildTranslateEmailPrompt`).

## Important defaults and gotchas

- **Positional signature:** Call `createAiClient(adapter, options)`. `adapter` is the first argument, not an object property.
- **No fabricated image URLs (`unsafe-url`):** Models cannot invent arbitrary `https://` image URLs; any image URL must appear in the prompt, existing document, or `allowedImageUrls` (Merge Tag URLs like `{{hero_url}}` are always allowed).
- **Discriminated results, never silent mutations:** Every client method returns `{ ok: true, ... } | AiFailure` (`{ ok: false, code, message, retryable, details? }`) so callers handle `aborted`, `invalid-json`, `validation-failed`, `merge-tags-lost`, and `unsafe-url` explicitly.

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core): Document schemas, Commands, and `createEditor()`.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor): `<mailquilt-editor>` and `<mailquilt-shell>` (wire `ai` into the editor UI).
- [`@mailquilt/editor-cli`](https://www.npmjs.com/package/@mailquilt/editor-cli): Terminal `render`, `check`, `import`, and localhost `dev` commands.

[Docs](https://editor.mailquilt.com/docs/ai-assistant) · [AI coding agents](https://editor.mailquilt.com/docs/ai-agents) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
