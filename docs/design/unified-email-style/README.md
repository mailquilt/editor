# Unified Email Style in Edit Mode — UX Spec & Mockups

Design specification for removing **Style Mode** (`Edit | Style | Check` → `Edit | Check`) and unifying all email-level styling and settings into the **Email Inspector** inside Edit Mode.

Interactive full-size mockup board (Desktop 1440px & Phone 390px, Light & Dark, Direction A vs B, every state): `docs/design/unified-email-style/preview.html`.

---

## 1. Visual Craft & Restraint

- **The email stays the hero.** All chrome uses Mailquilt's exact neutral Studio v2 tokens from `packages/editor/src/theme.ts` (`--mq-color-workspace: #eceef1` light / `#0c0d10` dark, `--mq-color-surface: #ffffff` / `#15161a`, `--mq-color-accent: #2f54eb` / `#4f68f5`, `--mq-color-border`, `--mq-color-border-strong`, `--mq-color-danger`).
- **One right-hand Inspector, one mental model.** No separate Style Mode sidebar swapping out the Edit Inspector, no duplicate HSV color picker, and no `inert` canvas state.
- **No decorative chrome.** Sentence-case labels in `GLOSSARY.md` terms, no ALL-CAPS eyebrows, no colored side-border stripes, no card-inside-card nesting.

---

## 2. Screen Job, States & Copy

**Who arrives:** A marketer, founder, or operator editing an email inside a Host app (in either `preset="studio"` or `preset="simple"`, on desktop or phone).

**What they need to do:**
1. Set or adjust the email's shared look (**Colors**, **Typography**, **Button corners**) without losing their editing flow.
2. See which Blocks inherit an Email style setting and which keep their own override—and clear a Block's override directly where they edit that Block.
3. Configure email-level **Layout & Inbox** settings (`Width`, `Direction`, `Language`, `Preheader`) in the exact same place.

### 2.1 Top Bar (`Edit | Check`)
- **Desktop:** `Undo` / `Redo` · `Edit | Check` · `Simple | Studio` (when unlocked) · `Desktop | Phone` · optional `Locale` / `AI` / `Comments` · Host `header-end` (Shell Export).
- **Phone (`< 640px`):** `Undo` · `Edit | Check` · `⋯` (menu). Dropping the 3rd tab eliminates the cramped `<= 360px` padding squeeze.
- **Empty email:** `Edit` is active; `Check` stays `aria-disabled="true"` with tooltip `"Add a Row first."`. Because Email Style now lives inside Edit's Email Inspector, authors can pick page colors and fonts even on an empty email before adding their first Row.

### 2.2 Unified `Email` Inspector (when nothing is selected, or via the `Email` breadcrumb)
Sections ordered by visual priority (the controls a designer reaches for first at the top):

1. **Colors** *(hidden when `hideEmailStyle` is set)*
   - `Page` (`backgroundColor`) — outer canvas/email background
   - `Email` (`emailBackgroundColor`) — inner email card background; shows `Same as page` while unset
   - `Text` (`textColor`) — default text & heading color
   - `Buttons` (`buttonBackgroundColor`) — default Button background color
   - `Links` (`linkColor`) — default link color; shows `Same as text` while unset
   - Clicking any row opens the **shared** `color-picker.ts` popover (desktop) or Back/Done sub-sheet (phone), with `"Default"` / `"Use default"` reset when unset or customized.
2. **Typography** *(hidden when `hideEmailStyle` is set)*
   - `Headings` (`headingFontFamily`) — searchable web-font combobox (`Your fonts` / `System fonts`); shows `Same as body` while unset
   - `Body` (`fontFamily`) — searchable web-font combobox (`Your fonts` / `System fonts`)
   - **Type scale** (`H1`, `H2`, `H3`, `Body`) — compact 2×2 numeric `px` grid (`32`, `24`, `18`, `15` defaults) with direct inline editing (no extra popover hop needed!) and `Default` placeholder / clear-to-reset behavior.
3. **Buttons** *(hidden when `hideEmailStyle` is set)*
   - `Corners` (`buttonBorderRadius`) — inline 3-choice visual selector (`Square` `0px`, `Rounded` `8px`, `Pill` `999px`, plus a 4th custom value chip if a saved email stores another radius) matching `renderCornerControl` in `inspector-controls.ts`, with a quiet `Use default` link when customized.
4. **Layout & Inbox** *(always visible)*
   - `Width` (`width`, `px`)
   - `Direction` (`direction` — `Left to right` / `Right to left` segmented control, now right beside `Language`)
   - `Language` (`language`, BCP 47 tag with helper copy)
   - `Preheader` (`preheader`, inbox preview text with helper copy)

### 2.3 Live Cascade Highlights (`styleMarks`) in Edit Mode
- Hovering or focusing any **Colors**, **Typography**, or **Buttons** control in the Email Inspector activates `styleMarks` directly on the live Edit canvas:
  - Inherited Blocks/Rows get the subtle accent outline (`data-style-mark="changes"`) and a pill on the first affected element (e.g. `Buttons · #111827`).
  - Overridden Blocks get the muted dashed outline (`data-style-mark="keeps"`) and a pill showing their own value (e.g. `Keeps #2F54EB`).
- Clicking an overridden Block on the canvas selects it immediately in Edit so the author can adjust or reset it without switching modes.

### 2.4 Block Inspector — Inline Override Reset
- Selecting a Block that sets its own value over Email style (e.g., a Button with custom background `#2F54EB` while Email `Buttons` is `#111827`) shows:
  - Breadcrumb at top: `Email / Row 2 / Column 1` (1 click on `Email` returns to Email Style).
  - Beside the overridden field's label (e.g. `Background`), a quiet inline `Use email style` button (`text-button`, `12px`, `min-height: 24px` target) that clears the Block's override in one undoable command and restores the inherited value.
- When a Block uses the inherited Email style (no override), zero extra reset UI is shown.

### 2.5 Every Required UI State
| State | Behavior & Copy |
|---|---|
| **Default (Email selected)** | Docked Right Inspector shows `Email` with `Colors`, `Typography`, `Buttons`, `Layout & Inbox`. On narrow desktop (`< 1000px`), floating `Email` pill toggles the floating Inspector. |
| **Cascade highlight active** | Hovering/focusing a Style row highlights inherited (`changes`) and overridden (`keeps`) Blocks live on the canvas; disappears cleanly on blur/leave. |
| **Color picker open** | Shared `color-picker.ts` popover opens beside the Inspector (origin-aware from swatch) with shade/hue, Hex input, colors in email, and `Use default` reset. |
| **Font loading** | Below the font row: 12px inline spinner + `"Loading Inter…"` (`role="status"`, `aria-describedby`). |
| **Font failed** | Below the font row: alert icon + danger border + `"Couldn't load Playfair Display. Showing Georgia instead."` (`role="status"`). |
| **Validation error (size / width)** | Inline refusal alert under the field (e.g. `"Enter a number between 10 and 72."`), Escape reverts typed draft. |
| **Empty email** | `Email` Inspector is fully usable before any Row is added; `Check` tab is `aria-disabled="true"`. |
| **Simple preset (`preset="simple"`)** | Inspector starts closed; clicking the top-bar Inspector button opens `Email` (when nothing is selected) or the selected Block (with `Email` breadcrumb). |
| **Locked brand (`hideEmailStyle`)** | `Colors`, `Typography`, and `Buttons` sections are omitted; `Email` Inspector cleanly shows `Layout & Inbox` only. |
| **Read-only (`readOnly`)** | Controls are read-only / disabled cleanly; cascade inspection still works. |
| **Check → Fix deep link** | Brand/contrast Problem on an Email style field switches to `Edit`, clears selection to `Email`, opens Inspector if floating/phone, focuses that control, and shows the Problem fix note. |
| **Phone (`< 640px`)** | Bottom dock shows `[ + ]` and `[ Email   Edit ]`. Tapping opens the modal `Email` bottom sheet containing `Colors`, `Typography`, `Buttons`, `Layout & Inbox`. Color & font pickers open as Back/Done sub-sheets. |

---

## 3. Directions Compared

| Aspect | **Direction A (Recommended) — Unified `Email` Inspector** | **Direction B — Two-Tab Inspector (`Selection \| Email`)** |
|---|---|---|
| **Mental model** | Selection-driven: nothing selected (or clicking `Email` breadcrumb) = Email. Matches Figma / Webflow / Framer. | Tab-driven inside the Right Inspector: `Selection` tab vs `Email` tab. |
| **Inspector header** | Single calm header: clickable `Email / Row 2 / Column 1` breadcrumb + bold target title. Zero extra tab row. | Breadcrumb + 2-segment `Selection \| Email` switcher below or above it (duplicates the `Email` breadcrumb). |
| **Switching to Email style from a Block** | 1 click on `Email` breadcrumb (or click workspace gutter). | 1 click on `Email` tab (keeps Block selected underneath, which creates ambiguity when clicking another Block on the canvas). |
| **When nothing is selected** | Shows `Email` cleanly with zero empty/disabled controls. | `Selection` tab has to be disabled or empty. |
| **Typography sizes** | Inline 2×2 compact numeric grid (`H1`, `H2`, `H3`, `Body`) — zero extra popovers for simple pixel values. | Same controls, nested under the `Email` tab. |
| **Block override handling** | Quiet inline `Use email style` reset directly on overridden Block fields + live `styleMarks` when inspecting Email. | Keeps Style Mode's separate callout card at the top of the `Email` tab while a Block is selected. |

**Recommendation: Direction A.**
1. Zero redundant navigation (`Email` breadcrumb already does the exact job of an `Email` tab).
2. Eliminates the disabled-tab state when nothing is selected and the "clicked a block, why didn't the sidebar update?" confusion.
3. Inline 2×2 type-size inputs remove four unnecessary popovers while keeping font selection and color picking rich.
4. Cuts ~90 KB of parallel `style-panel.ts` docking, FAB, `inert` canvas, and duplicate color-picker machinery.

---

## 4. Browser Defaults, Accessibility & Motion (`docs/agents/design.md` §3 + `emil-design-eng`)

- **Targets & typography:** Every interactive row, segment, and reset button meets WCAG 2.2 AA (`>= 24px` desktop, `>= 40–44px` on phones). Phone inputs stay `>= 16px` (`font-size: 16px`) so iOS Safari never zooms the page.
- **Contrast:** Text `>= 4.5:1`; borders, swatches, and focus rings `>= 3:1` in both Light and Dark themes (using `--_mq-swatch-edge` and `--mq-color-border-strong`).
- **Keyboard & focus (`ADR 0011`):**
  - Top bar `Edit | Check` stays a single Tab stop (`role="tablist"`, arrow keys).
  - Clicking `Use email style` keeps focus intentionally on the field's control (announcing `"Reset to email style."` via `aria-live`).
  - Escape in a color/font popover closes the popover and returns focus to its trigger row.
- **Motion (`emil-design-eng`):**
  - Switching `Edit | Check`, selecting Blocks/Email, and hovering `styleMarks` are high-frequency actions → **no slow layout animation** (instant selection swap, subtle `120ms ease` highlight border).
  - Popovers scale from trigger origin (`scale(0.96)` → `1`, `150ms cubic-bezier(0.23, 1, 0.32, 1)`).
  - Pressable buttons use subtle `scale(0.97)` on `:active` (`140ms ease-out`), gated hover states under `@media (hover: hover) and (pointer: fine)`, and full `prefers-reduced-motion: reduce` support.

---

## 5. Host API & Migration Plan (`0.11.0` → next release)

- `Mode`: `"edit" | "check"` (clean removal of `"style"` from `modes` / `top-bar.ts` / `collaboration.ts`).
- New property & attribute: `hideEmailStyle` / `hide-email-style` (mirrors `hideTopBar` / `hide-top-bar`) so hosts that previously hid Style Mode to lock brand styling can hide `Colors`, `Typography`, and `Buttons` while preserving `Layout & Inbox`.
- Removed CSS part: `style-panel` (Email style lives inside `inspector` / `inspector-body`).
- ADRs to update upon build: amend `ADR 0021` (two Modes `Edit` and `Check`, unified Email Inspector), update `GLOSSARY.md` (`Mode`, `Email style`), `docs/agents/decisions.md`, `apps/docs/docs/presets-and-chrome.mdx`, `apps/docs/docs/api.mdx`, `apps/docs/docs/keyboard.mdx`.

---

## Decision

- **Picked:** **Direction A (Unified Email Inspector)** with clean removal of `"style"` from `Mode` (`"edit" | "check"`) and new `hideEmailStyle` / `hide-email-style` host property, confirmed by maintainer on 2026-12-16.
- **Follow-up refinements (2026-12-16):** Per maintainer feedback, removed the proposed `"Use email style"` Block Inspector reset button and canvas hover `styleMarks` pills (keeping the Block Inspector and Edit canvas unchanged from Studio v2), and capped the landing page showcase editor height (`max-height: clamp(600px, 78dvh, 680px)`). Shipped sections are **Colors**, **Text** (`Heading 1`, `Heading 2`, `Heading 3`, `Body text` with `32 / 24 / 20 / 16 px` defaults and `1–200 px` validation), **Button corners**, and **Layout & Inbox**.
