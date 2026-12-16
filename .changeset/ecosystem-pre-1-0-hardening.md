---
"@mailquilt/importers": patch
"@mailquilt/templates": minor
"@mailquilt/ai": patch
"@mailquilt/mcp": minor
"@mailquilt/cli": patch
"@mailquilt/editor": patch
---

Pre-1.0 ecosystem hardening across importers, templates, AI, MCP, CLI, install checks, and docs:

- `@mailquilt/importers`: strip HTML comments before format detection, guard `NAMED_COLORS`/`SOCIAL_ALIASES`/`BEEFREE_MODULE_HANDLERS` with `Object.hasOwn`, enforce an iterative `MAX_IMPORT_DEPTH` (`256`) and iterative DOM/text helpers across HTML and MJML importers, unwrap nested wrapper divs around tables in O(N) time, make `normalizeColumnWidths()` always sum to `100`, filter and prune unused web fonts, and align optional option properties with `exactOptionalPropertyTypes`.
- `@mailquilt/templates`: keep zero runtime dependencies while supporting `rgb(r, g, b)` contrast calculations, sanitizing brand color/font/URL inputs, fixing dark-paper contrast switching for default white rows, deep-freezing `STARTER_EMAILS` and `SAVED_ROWS`, making `applyBrandToDocument<T extends BrandableDocument>()` directly accept `@mailquilt/core`'s `BlocksDocument`, cloning `verticals`, fixing `headers.ts` merge-tag link construction, and aligning optional fields with `exactOptionalPropertyTypes`.
- `@mailquilt/ai`: align `buttonBorderRadius` (`0-100`) and `translateEmail` schemas (`href`, removing unsupported `links` and deprecated `title`), stop emitting buffered/synthetic events on aborted SSE streams and always cancel readers in `finally`, scan past non-JSON `{...}`/`{{tag}}` tokens when parsing LLM output, include row/column `backgroundImage.url`, `video.props.playThumbnail`, and quote-aware HTML Block `<img src>` in URL safety and image allowlists, guard `PROBLEM_CODE_MAP`/`BLOCK_TYPE_LABELS` with `Object.hasOwn`, and align all client/prompt optional properties with `exactOptionalPropertyTypes`.
- `@mailquilt/mcp`: **Breaking (types):** make `BlocksDocumentSummary.kind: "blocks"` required (and always emit it in `summarizeDocument()`) and replace Node `Readable`/`Writable` parameter types on `McpServer.startStdio()` / `startMcpStdioServer()` with structural `McpInputStream`/`McpOutputStream` (so consumers pass `skipLibCheck: false` without `@types/node`); also emit `ok: true` consistently across all 9 tools, validate and normalize custom blocks inside raw `create_email` rows, skip unchanged commands and avoid rewriting disk when `apply_commands` makes zero changes, enforce atomic `overwrite: false` via hard-link/`wx` fallback, and populate `inputPath` on all `WorkspacePathError` throws.
- `@mailquilt/cli`: harden `mailquilt dev` SSE writes/cleanup and close active connections promptly on `close()`, flush pending edits and cancel stale fetches via `openSeq`/`AbortController` in the dev client, emit `ok: true` in `mailquilt import --json`, and forward injected `io.stdin`/`io.stdout` from `mailquilt mcp` to `@mailquilt/mcp`.
- `@mailquilt/editor`: update README exports, host properties, methods, renderer note, and `mq-error` microtask timing.
