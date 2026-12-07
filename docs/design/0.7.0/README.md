# Mail Quilt 0.7.0 — UX Spec & Mockups (Format v5)

Design specification for Wave 3 (`0.7.0`, GitHub milestone `0.7.0`, issue `#523` / `#526`), covering all new UI surfaces introduced by Document Format `v5`:

1. **Table Block** (inline grid editor + Inspector styling)
2. **HTML Block** (sanitized live preview + inline code surface, gated by `allowHtmlBlock`)
3. **Custom Blocks & Countdown Block** (first-class Add panel / `/` menu / Inspector fields / live canvas preview + unregistered fallback slot)
4. **Row & Column Background Images** (compact Inspector controls with Media Library/Upload + 9-point focal grid)
5. **Expanded Phone Values & Row `reverseOnPhone`**
6. **Editable Plain Text in Check Mode** (`Auto` vs `Custom` with live character count & Reset)

Interactive mockup viewer: `docs/design/0.7.0/preview.html` (supports **Direction A vs B**, **Light vs Dark**, **Desktop 1440px vs Phone 390px**, and all states).

---

## 1. Visual Craft Principles (No AI-Slop Tells)

- **Zero thick left accent stripes** (`border-left: 3px solid ...`) on cards, blocks, or notices.
- **Exact neutral Studio v2 tokens** from `packages/editor/src/theme.ts` (`--mq-color-workspace`, `--mq-color-surface`, `--mq-color-surface-muted`, `--mq-color-border`, `--mq-color-text`, `--mq-color-accent`, etc.) in both light and dark themes.
- **The email stays the hero.** New controls stay quiet around the paper; every new block looks like part of a real sent email on the canvas until selected.
- **Plain, honest copy in `GLOSSARY.md` terms** — sentence case, active verbs, zero decorative eyebrows or filler.

---

## 2. Screen Jobs, States & Copy

### 2.1 Table Block
- **Job:** Let a marketer build structured data (receipts, pricing comparisons, schedules) directly on the email paper without writing HTML `<table>` tags.
- **States:**
  - *Default (2×3 with header row)*: Clean email table with subtle horizontal rules.
  - *Selected (editing cell)*: Single crisp focus outline on the active cell; whisper-quiet `+` edge pills on the right edge (add column, up to 6) and bottom edge (add row); tiny `⋯` cell menu for insert/delete row/column.
  - *Inspector*: Header row toggle, Striped rows toggle, Border color, Header fill & text color, Cell padding ticks (`6 / 10 / 14 px`), Font size (with Phone override).
  - *Phone 390px*: Tap a cell to edit inline; bottom Inspector sheet has `Add row`, `Add column`, and styling controls; table scrolls cleanly inside its frame if wider than 390px.
  - *Empty / min bounds*: Cannot delete the last remaining row or column (button disabled with tooltip `"A table needs at least one cell."`).

### 2.2 HTML Block (`allowHtmlBlock`)
- **Job:** Let advanced users insert safe custom email HTML (custom badges, VML callouts, bespoke layouts) while guaranteeing scripts and unsafe CSS never run on the canvas or in exports.
- **States:**
  - *Host default (`allowHtmlBlock` unset / `false`)*: Not listed in Add panel or `/` slash menu. If a loaded email already contains an HTML Block, it renders its sanitized live preview on canvas and shows a calm read-only note in the Inspector: `"HTML editing is turned off by this app."`
  - *Empty (`allowHtmlBlock: true`)*: Calm dashed slot on canvas (`"Add HTML"` + `"Paste email-safe HTML. Scripts and unsafe CSS are removed."`) with a single `"Edit HTML"` button.
  - *Preview mode (default once non-empty)*: Renders sanitized email HTML inline on the canvas so the email reads naturally. Selecting the block shows a quiet `Preview | Code` segmented toggle on its top-right corner (or in Inspector).
  - *Code mode*: Clean monospace `<textarea>` surface with line numbers optional/subtle, `Preview | Code` toggle, and a calm 1-line footer (`"Sanitized on export — scripts and unsafe styles are removed."`).
  - *Sanitization feedback*: When unsafe markup is stripped, a quiet muted pill (`"Removed 1 unsafe tag"`) informs without shouting or blocking.
  - *Phone 390px*: Tapping `"Edit HTML"` opens the clean full-height Code sheet (`<dialog>`), matching Studio v2's existing phone sheet pattern.

### 2.3 Custom Blocks & Countdown Block (`defineCustomBlock`)
- **Job:** Let host apps register domain-specific blocks (Product Card, Event Ticket, Countdown Timer) in one file, appearing indistinguishable from built-in blocks to marketers.
- **States:**
  - *Add panel & `/` slash menu*: `Countdown` appears under built-ins (dogfooding `defineCustomBlock`); host-registered `customBlocks` appear in a clean `Custom` group in the Add panel and seamlessly in `/` slash search.
  - *Canvas (registered)*: Renders `renderCanvas()` (e.g., live ticking tabular-numeral `Countdown` digits in `Boxed`, `Minimal`, or `Pill` style, or dynamic data-backed Product Card) or falls back to sanitized `renderHtml()`.
  - *Canvas (expired Countdown)*: Shows `expiredMessage` (e.g. `"Offer ended"`) cleanly.
  - *Canvas (unregistered custom block in saved email)*: Calm dashed Mail Quilt slot showing the `customType` name and `"This app hasn't registered this block — kept intact on save."` Delete/move/duplicate still work.
  - *Inspector*: Auto-rendered from `PublicSettingsField[]` (`text`, `textarea`, `number`, `color`, `select`, `toggle`, `url`, `image`, `datetime`, `list`) using the exact same Studio v2 Inspector controls (including `media` / `pickImage` / `uploadImage` wiring for `image` fields!).

### 2.4 Row & Column Background Images
- **Job:** Add a hero or card background image with Outlook VML support and reliable fallback color, without cluttering the Row/Column Inspector when unused.
- **States:**
  - *Unset*: Inside the existing **Background** section right under `Color`, a single compact row: `Image` + quiet `"Choose image"` button (opens `pickImage` / `media` Library / URL input).
  - *Set*: Shows a crisp 40×40 thumbnail + truncated filename/URL + `Replace` / `Remove` icons, and expands 3 compact controls below:
    - **Size**: `Cover | Contain | Auto` segmented control
    - **Position**: tactile 3×3 9-point focal grid (`top left` … `bottom right`)
    - **Repeat**: compact dropdown (`No repeat`, `Repeat`, `Horizontal`, `Vertical`)
    - Quiet 1-line hint: `"Background color shows while the image loads."`
  - *Invalid URL*: Inline field error matching existing Image URL validation.

### 2.5 Expanded Phone Values & Row `reverseOnPhone`
- **Job:** Give marketers precise mobile alignment, spacer height, and alternating image/text stacking order without inventing a new UI paradigm.
- **States:**
  - *Phone view active*: Existing subtle phone-override dot/reset pill appears on `Align` (Text, Heading, Button, Social, Menu, Image), `Height` (Spacer), and `Font size` (Video).
  - *Multi-column Row Inspector*: Right under `Stack on phone`, when stacking is ON, reveals `Reverse columns on phone` toggle (hidden when `Stack on phone` is off or Row has 1 Column).

### 2.6 Editable Plain Text in Check Mode
- **Job:** Let marketers inspect or override the plain-text version sent alongside HTML without leaving Check mode.
- **States:**
  - *`Auto` (default)*: Identical to today's read-only Plain text view in Check, with a quiet `Auto | Custom` segmented control placed beside `Copy text`.
  - *`Custom`*: Unlocks the same paper surface into an editable monospace `<textarea>` pre-populated from the current auto-generated text (on first switch), with live character count, Merge Tag note (`"Merge Tags stay intact when exported"`), and a quiet `Reset to auto` button (clears `settings.plainText` in one undoable step).
  - *Show sample values active while in `Custom`*: Displays a calm read-only preview note (`"Turn off sample values to edit custom plain text"`) so sample data is never accidentally saved into the document.

---

## 3. Directions Compared

| Aspect | **Direction A (Recommended) — Paper-Native Direct Authoring** | **Direction B — Inspector-Centric Utility** |
|---|---|---|
| **Table editing** | Click any cell right on the paper; subtle `+` pills on right/bottom edges when selected; Inspector handles style only | Read-only canvas; rows/columns matrix edited inside the Right Inspector |
| **HTML Block** | Live sanitized preview on canvas; quiet `Preview \| Code` toggle flips the block inline into a clean monospace code editor (phone uses a sheet) | Always preview on canvas; clicking Edit opens a wider 420px right-side code drawer |
| **Custom Blocks** | First-class tiles in Add panel (`Custom` group only when hosts register blocks) & `/` menu; Inspector auto-rendered identically to built-in fields | Separate `Custom` tab inside the Add panel |
| **Background Image** | Compact row inside existing Background section; expands Size + 3×3 focal grid + Repeat only when an image is set | Dedicated collapsible `Background image` accordion section |
| **Editable Plain Text** | Quiet `Auto \| Custom` segmented switch in Check's Plain text bar; edits directly in the same paper frame | Separate `Edit plain text` modal dialog from Check |

**Recommendation: Direction A.** It keeps the email paper as the single source of truth, avoids modal/drawer ping-pong, keeps the Inspector quiet when advanced options aren't used, and harmonizes 1:1 with Mail Quilt's Studio v2 language.

---

## 4. Browser Defaults Checked (`docs/agents/design.md` §3)

- **Native `<input type="datetime-local">` (Countdown):** Styled with `color-scheme: var(--mq-color-scheme)` and `font-size: 16px` below 640px so iOS Safari never auto-zooms; paired with clear ISO fallback display.
- **Native `<textarea>` (HTML Block & Custom Plain Text):** `resize: none` (auto-grows up to sensible max-height with clean scroll), `spellcheck="false"` for HTML, `font-size: 16px` on phones (`< 640px`), tabular monospace stack.
- **Phone sheets (`<dialog>`):** Reuse Studio v2's `showModal()` bottom sheet with flick-dismissal and focus restoration (`ADR 0011`).

---

## Decision

- **Picked:** **Direction A (Paper-Native Direct Authoring)** across all 5 screens by maintainer on 2026-12-07.
