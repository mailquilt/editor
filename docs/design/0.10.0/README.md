# Mail Quilt 0.10.0 — Full HTML Mode & Universal Importers (UX Spec & Mockups)

Design specification for **Track C (`#561`)**: opt-in **Full HTML Mode** (`allowHtmlMode`) with lazy-loaded CodeMirror 6, live sandboxed preview, safe `Blocks ↔ HTML` switching, and opt-in **multi-format Import** (`@mailquilt/importers`) in `<mail-quilt-shell>` and the Playground.

**Rendered mockup board:** [`preview.html`](./preview.html)

---

## 1. Design Principles (Mail Quilt Studio v2)

1. **The email stays the hero; chrome stays quiet.** Follows the exact neutral Studio v2 palette in `packages/editor/src/theme.ts` (`#eeeff1` dot-grid desk, `#ffffff` floating paper/cards in light; `#101113` / `#161719` in dark), architectural-ink primary CTAs (`--_mq-cta-bg` `#14161a` / `#ededef`, matching `mail-quilt-shell.ts`), and crisp 16px `1.75px`-stroke SVG icons (`icons.ts`).
2. **Zero extra chrome by default.** When `allowHtmlMode` is omitted or `false`, `<mail-quilt>` and `<mail-quilt-shell>` look and weigh identically to `0.9.0`. CodeMirror 6 loads exclusively via dynamic `import()` when a user enters HTML mode or opens an `HtmlDocument`.
3. **One calm center switch in the top bar.** Never stacks competing pill groups side-by-side in the center.
4. **Paper-native modals & switches — no rainbow alert boxes.** Reuses Mail Quilt's exact dialog surface (`--mq-radius-large`, `--mq-shadow`), native `input[role="switch"]` (`theme.ts`), anchored popovers (`save-row.ts`, `locale-switcher.ts`), and tactile `<dialog class="sheet">` phone bottom sheets (`sheet.ts`).
5. **Honest, plain copy.** Every conversion warning states plainly what happens to Blocks and HTML, in `GLOSSARY.md` terms.

---

## 2. Screen Job, States & Copy

**Who arrives:**
1. A developer or email specialist working inside a host app who needs raw HTML/MSO control on a specific campaign (or pasting an existing coded template).
2. A marketer or team migrating existing templates from Mail Quilt JSON, Unlayer JSON, Beefree JSON, MJML, or raw HTML.

**States designed across Desktop (`1440px`) and Phone (`390px`), Light & Dark:**
- **Active HTML editing:** Split CodeMirror 6 + live sandboxed preview (`Desktop | Phone` + `Light | Darken | Invert`), inline byte gauge against Gmail's 102 KB clipping threshold, `Wrap` toggle, and anchored `Settings` popover (`Preheader`, `Language`, `Direction`, `Merge tag syntax`).
- **Lazy-loading CodeMirror:** Exact final card & gutter dimensions (zero layout shift), quiet 12px inline spinner (`Preparing editor…`) in the card header while the dynamic chunk loads.
- **`Blocks → HTML` confirmation:** Plain-English explanation + subtle inline reassurance that a lossless Blocks snapshot is kept.
- **`HTML → Blocks` switch:** Two hairline radio choices — **Restore saved Blocks** (lossless, default when snapshot exists) vs **Convert HTML to Blocks** (best effort via `importHtml`).
- **Multi-format Import (`File | Paste`):** Understated hairline dropzone + single cohesive parsed-file card showing detected format, structure summary, plain-English import notes (only when warnings exist), and Mail Quilt's native `role="switch"` for `Keep unrecognized HTML as HTML Blocks`.
- **Error & empty states:** Unrecognized/invalid file shows inline error inside the Import card with format override (`Auto | Mail Quilt | Unlayer | Beefree | MJML | HTML`); empty HTML document shows a calm placeholder line in CodeMirror and empty preview prompt.
- **Phone (`390px`):** Uses Mail Quilt's native phone top bar (`Undo` | `[ Code | Preview | Check ]` | `⋯`), full-bleed code/preview panes, quiet 44px bottom utility strip (`14.2 / 102 KB · Settings`), and native `<dialog class="sheet">` bottom sheets with `16px` inputs (zero iOS zoom) and `44px` tap targets.

---

## 3. Three Directions Compared

| Aspect | **Direction A (Recommended) — Floating Studio Split** | **Direction B — Full-Bleed Workbench** | **Direction C — Editorial Canvas-First** |
|---|---|---|---|
| **Visual language** | Floating Code card + Email paper on Mail Quilt's signature dot-grid desk; matches Edit & Check Studio seamlessly | Edge-to-edge docked IDE split with 1px resize seam & bottom status strip (`Ln/Col`, KB, Wrap) | Full-width centered Code paper card (or Preview paper); optional side-by-side split drawer on demand |
| **Top bar** | Center stays ONE switch (`Code \| Check`); quiet hairline `Blocks` return button on right (`top-bar-end`) | Unified 4-tab center switch (`Edit \| Style \| HTML \| Check`) | Center switch (`Code \| Preview \| Check`); quiet breadcrumb `Order confirmation / HTML` on left |
| **HTML Settings** | Anchored popover from the Code card header (matches `save-row.ts` & `locale-switcher.ts`) | Toggleable 280px right Inspector drawer (`panelRight` icon, hidden by default) | Anchored popover from the Code card header |
| **Best for** | Cohesive Studio v2 experience — HTML mode feels native to Mail Quilt, not a bolted-on IDE | Developer-heavy host apps expecting VS Code / Resend docked density | Long HTML table templates or narrow embedded iframes (`900–1100px`) where 50/50 split feels tight |
| **Trade-off** | 12px desk framing uses slightly more horizontal margin than full-bleed | 4-tab center mixes view modes (`Edit/Style/Check`) with a document-format conversion (`HTML`) | Live preview requires toggling to `Preview` or opening the split drawer |

**Recommendation: Direction A (Floating Studio Split).**
1. Feels unmistakably like **Mail Quilt Studio v2** — floating paper on the dot-grid desk, crisp single center segmented control, architectural-ink primary CTA, anchored settings popover.
2. Keeps document-format switching (`Blocks ↔ HTML`) visually distinct from instant view switching (`Code | Check`) without adding a 4th tab or stacking two pills in the center.
3. Gives immediate live sandboxed preview (Desktop/Phone + Light/Darken/Invert) as you type, and collapses cleanly into Mail Quilt's native phone topbar + bottom sheets at `390px`.

---

## 4. Existing Patterns Reused & Defaults Checked (`docs/agents/design.md` §3–4)

- **Reused patterns:** `.top-bar` (`top-bar.ts`), `.segments` / `.segment` / `input[role="switch"]` / `.spinner` (`theme.ts`), `.export.primary` architectural ink CTA (`mail-quilt-shell.ts`), anchored desktop popover (`save-row.ts` / `locale-switcher.ts`), modal desktop `<dialog>` (`media-library.ts`), tactile phone `<dialog class="sheet">` (`sheet.ts`), Check Studio (`check-mode.ts` + `check-dark-sim.ts`).
- **Browser defaults questioned & kept:**
  - Sandboxed `<iframe sandbox="allow-same-origin" srcdoc="...">`: keeps scripts inert while allowing accurate email layout & dark-mode preview simulation (`simulateDarkModeHtml`).
  - Native `<dialog>` modal & bottom sheet: provides top-layer stacking, focus trapping, Escape handling, and inert backdrop.
  - Phone inputs & `<textarea>` at `16px`: prevents iOS Safari automatic viewport zoom.
  - `prefers-reduced-motion: reduce`: disables transitions and spinner animations cleanly.

---

## Decision

- **Picked:** **Direction A (Floating Studio Split)** by maintainer on 2026-12-13.

