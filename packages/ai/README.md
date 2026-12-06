# @mailquilt/ai

Provider-agnostic BYO AI engine for Mail Quilt. Zero vendor SDK dependencies, zero API keys stored in the browser, tree-shakeable (`sideEffects: false`), and platform-neutral (browsers, edge runtimes, and Node 22+).

Every AI response is validated against `@mailquilt/core` (`loadDocument()` and `createEditor().apply()`), preserves Merge Tags, rejects unsafe or fabricated image URLs, and groups proposed edits into reviewable canvas diffs that apply in a single undo step.

## Quick start

```ts
import { createEditor } from "@mailquilt/core";
import {
  applyAcceptedDiffs,
  createAiClient,
  createFetchAiAdapter,
} from "@mailquilt/ai";

// Point at your own server endpoint so provider keys never enter the browser.
const adapter = createFetchAiAdapter("/api/ai");
const ai = createAiClient(adapter);

const generated = await ai.generateEmail({
  prompt: "Write a welcome email for new Acme Studio signups.",
  mergeTags: [{ name: "first_name" }, { name: "unsubscribe_url", unsubscribe: true }],
});

if (generated.ok) {
  const editor = createEditor({ document: generated.document });

  const edits = await ai.proposeEdits({
    document: editor.getDocument(),
    prompt: "Make the primary heading punchier and add a secondary button.",
  });

  if (edits.ok) {
    // Accept all or a subset of diff entries in one undo step.
    const acceptedIds = edits.diffPlan.entries.map((entry) => entry.id);
    applyAcceptedDiffs(editor, edits.diffPlan, acceptedIds);
  }
}
```

## Capabilities

- **BYO adapter (`AiAdapter`, `createFetchAiAdapter`)** — Small `complete` / optional `stream` interface with `AbortSignal` support, handling both JSON and `text/event-stream` SSE responses.
- **Dynamic core schemas (`getCoreSchemaSummary`, prompt builders)** — Reads `BLOCK_TYPES`, `ROW_LAYOUTS`, and `@mailquilt/core/schema.json` live at runtime so future Custom Blocks work automatically.
- **Structured canvas diffs (`computeDiffPlan`, `applyAcceptedDiffs`, `computeWordDiff`)** — Dry-runs Commands against `createEditor()`, computes added/modified/removed Row, Block, and email entries with word-level text diffs, tracks preserved/dropped Merge Tags, and applies accepted subsets in a single undo step.
- **Validated AI client (`createAiClient`)**:
  - `generateEmail()` — Prompt-to-email validated via `loadDocument()` with automatic validation retry.
  - `proposeEdits()` — Chat edits validated as `Command[]` + `AiDiffPlan` with Merge Tag preservation.
  - `rewriteText()` — Inline text rewrites (`shorten`, `expand`, `clearer`, `friendly`, `formal`, `fix-grammar`, `translate`, `custom`) with word diffs and Merge Tag verification.
  - `extractEmailStyle()` — Extracts a validated `updateEmailStyle` Command and style summary from CSS/HTML/brand notes.
  - `fixProblem()` — Targeted validated fixes for Check Problems (`missing-alt-text`, `vague-link-text`, `missing-preheader`, `missing-language`, `low-contrast`, and their `@mailquilt/renderer` `ProblemCode` equivalents).

[Docs](https://editor.mailquilt.com/docs) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
