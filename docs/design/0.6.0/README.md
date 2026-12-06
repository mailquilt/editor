# 0.6.0 design: Visual AI Command Diffs, Media Library & Save Row (#510)

Three candidate directions for Mail Quilt **0.6.0**'s three new opt-in UI surfaces inside `<mail-quilt>` and `<mail-quilt-shell>` (zero UI rendered unless the Host app supplies `ai`, `media`/`pickImage`, or `onSaveRow`):

- **#512** — Visual AI Command Diffs, AI Composer, Inline Text Rewrite, and 1-Click Check Auto-Fix (`ai`)
- **#513** — Built-in Media Library Picker Modal (`media`) and host override (`pickImage`)
- **#514** — Save Row from the Editor (`onSaveRow`)

**Picked direction (2026-12-06):** **Direction A — Quiet Studio Extensions**. `#512`, `#513`, and `#514` build to Direction A (`preview.html`, Direction A).

---

## UX-first specification

### 1. Visual AI Command Diffs, AI Composer, Inline Rewrite & Check Auto-Fix (`#512`)

- **Job.** Let a marketer or founder draft, refine, and fix an email with their host app's AI model while keeping full control over every Block that changes — never silently overwriting work, never breaking Merge Tags, and always undoable in one step.
- **Who arrives & in what state.** A host app user in Edit (Studio or Simple) or Check mode when the host supplies `ai`. They may arrive on an empty email (prompt-to-email), an existing email needing structural or copy edits (chat edits + canvas diffs), highlighted copy in a Text Block (inline rewrite), or Check Problems (1-click AI fix).
- **What they need to know.** Whether AI is idle, generating, or awaiting review; *exactly* which Blocks are added, modified, or removed; how to accept or reject a single Block or the whole batch; that Merge Tags stay intact; and how to cancel or retry on error.
- **What they do next.** Submit a prompt or pick a quick intent (`Extract Email style`, `Shorten`, `Fix with AI`), inspect the highlighted canvas diff, accept/reject individual Blocks or click `Accept all` (committing in one undo step), or press `Escape` / `Reject all`.

| State | What shows |
| --- | --- |
| Idle / Composer open | Prompt textarea, quick prompt chips (empty email vs existing email + `Extract Email style`), optional scope note (`Whole email` or selected Block/Row), disabled Send until non-empty |
| Generating / Streaming | Spinner + status text (`Drafting changes…`), `Stop` button wired to `AbortController`, composer input disabled |
| Diff Review (Canvas) | Review bar (`3 changes` + `Accept all` / `Reject all`), Added Blocks with `--mq-color-success` edge + badge, Modified Blocks with `--mq-color-accent` edge + inline before/after preview, Removed Blocks dimmed with `--mq-color-danger` edge + strikethrough; per-Block `Accept` / `Reject` controls |
| Inline Text Rewrite | Trigger in Text format bar; preset chips (`Shorten`, `Clearer`, `Friendly`, `Formal`, `Translate`) + custom input; before/after preview card (`Replace`, `Try again`, `Cancel`) |
| Check Auto-Fix | Secondary `Fix with AI` button on fixable Problems (`missing-alt-text`, `vague-link-text`, `missing-preheader`, `missing-language`, `low-contrast`); streams proposed fix inline with `Apply` / `Dismiss` |
| Error / Refusal | Inline alert using existing refusal styling (`--mq-color-danger`), plain explanation of what failed, `Try again` button, nothing on the canvas changed |
| Phone (`390px`) | AI Composer and Rewrite open in existing bottom `<dialog class="sheet">`; Diff Review bar docks compactly above the email with ≥ 44px touch targets |
| Dark (`theme="dark"`) | Exact `theme.ts` dark tokens (`#101113` / `#161719` / `#4f68f5` / `#4ade80` / `#ff7a6e`); email paper keeps its own colors |

### 2. Media Library Picker Modal (`#513`)

- **Job.** Let a user find and pick an existing brand image (or upload a new one) without leaving the email editor or copying raw URLs.
- **Who arrives & in what state.** A user selecting an Image Block, Video Block thumbnail, empty Image placeholder on the canvas, or Image control in Simple mode's quick bar when the host provides `media` (or `pickImage`, which delegates directly to the host's picker).
- **What they need to know.** Which folder/search is active, what images are available (with dimensions and filename), whether more pages exist, and which image is currently selected before confirming.
- **What they do next.** Search or filter by folder, pick an image tile (arrow keys or click), optionally upload a new image (when `uploadImage` is also provided), and click `Use image` (filling `src` and auto-filling empty `alt` when `item.alt` is present).

| State | What shows |
| --- | --- |
| Populated grid | Search input, optional folder pills, `Upload` button (when `uploadImage` is set), aspect-ratio thumbnail grid, `Load more` when `nextCursor` exists, footer showing selected filename/dimensions + `Cancel` / `Use image` |
| Loading | Stable aspect-ratio skeleton tiles (zero layout shift), search/folder controls preserved |
| Empty library | Plain message (`No images in your library yet`) with direct `Upload image` CTA when `uploadImage` is available |
| Empty search | Plain message (`No images match "hero"`) with `Clear search` action |
| Error | Inline error banner explaining the host error + `Try again` button |
| Refused URL | Visible refusal notice (`renderRefusalAlert` pattern) if a picked item fails URL validation |
| Phone (`390px`) | Opens as bottom `<dialog class="sheet">`, 2-column thumbnail grid, 16px search input (prevents iOS Safari zoom), sticky bottom `Use image` bar |

### 3. Save Row from the Editor (`#514`)

- **Job.** Let a user save any crafted Row (e.g., a custom header or footer) into the host app's Saved Rows library for reuse.
- **Who arrives & in what state.** A user with a Row selected in the Right Inspector or opening a Row's menu in the Rows list when `onSaveRow` is supplied.
- **What they need to know.** Which Row is being saved, what name it will get in Saved Rows, whether saving succeeded or failed.
- **What they do next.** Confirm or edit the suggested name, press Enter or click `Save Row`, see confirmation announcement (`Saved "Product footer" to Saved Rows`).

| State | What shows |
| --- | --- |
| Default | Anchored popover (phone: `<dialog class="sheet">`) with `Row name` input prefilled with a suggestion, `Cancel`, and `Save Row` |
| Validation error | Empty name blocked with inline error (`Enter a name for this Row`) and `aria-invalid="true"` |
| Saving (busy) | Button disabled with compact spinner (`Saving…`), input disabled |
| Host error | Inline alert showing the host `Error.message` (or fallback) while keeping the entered name for retry |
| Success | Popover closes, focus returns to trigger, screen-reader announcement confirms save |

---

## Directions

1. **Direction A — Quiet Studio Extensions *(Recommended)***
   - **AI & Diffs:** Right-docked `300px` AI drawer swapping seamlessly with the Right Inspector (zero canvas shift!), sticky review ribbon directly above the email paper (`3 changes · Accept all · Reject all`), per-Block hairline status rings + crisp `Accept | Reject` pills. Inline Rewrite popover from the existing Text format bar; quiet `Fix with AI` button beside Check Problems.
   - **Media Library:** Centered `<dialog>` modal (`840px` desktop, bottom `<dialog class="sheet">` phone) with single clean top bar (search, folder pills, `Upload`), 4-column thumbnail grid, and footer metadata/confirm bar.
   - **Save Row:** Compact popover anchored to the `Save Row` action in Row Inspector / Rows list menu (bottom sheet on phone).
   - **Why recommended:** Uses 100% of Studio v2's existing layout geometry (`300px` right card, `dialog.sheet`, floating popovers), keeps the canvas locked horizontally when opening/closing AI, avoids purple AI gimmicks, and stays visually coherent in both Studio and Simple presets.

2. **Direction B — Floating Command Bar & Split Diff**
   - **AI & Diffs:** Leaves the Right Inspector intact; docks a centered floating prompt capsule at the bottom of the canvas (expands upward for turns) and adds a `Before | Diff | After` toggle in the review ribbon.
   - **Media Library:** Two-pane modal with persistent left Folders sidebar + right selected-asset details rail (including editable alt text before insert).
   - **Save Row:** Centered mini modal showing a miniature Row preview next to the `Name` field.

3. **Direction C — Inline-First Canvas Prompts**
   - **AI & Diffs:** No side drawer; inline prompt bar opens directly above the selected Block/Row and diffs stack Old/New cards directly in column flow.
   - **Media Library:** `360px` slide-over right drawer (no backdrop scrim) so the email stays visible while browsing assets.
   - **Save Row:** Inline expandable form row inside the Row Inspector's action list.

## Existing patterns reused
- Theme tokens: `--mq-color-*`, `--mq-space-*`, `--mq-radius-*`, `--mq-shadow`, `--_mq-ease-out`, `--_mq-ease-drawer` from `packages/editor/src/theme.ts` (zero hard-coded brand colors; no new tokens unless strictly needed for diff tints via `color-mix()`).
- Phone overlays: `dialog.sheet` from `packages/editor/src/sheet.ts`.
- Errors/refusals: `renderRefusalAlert` from `packages/editor/src/field-controls.ts`.
- Glossary terms: `Email style`, `Inspector`, `Saved Row`, `Problem`, `Block`, `Row`, `Merge Tag`.
