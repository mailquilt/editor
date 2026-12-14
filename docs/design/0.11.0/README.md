# Mail Quilt 0.11.0 — Multiplayer & Review (UX Spec & Mockups)

Design specification for **Track B (`#570`)**: opt-in **Live Collaborator Presence**, **Threaded Comment Pins & Review Panel**, imperative `applyRemote()` / `setPresence()`, and the ProseMirror (`y-prosemirror`) collaboration seam across `<mail-quilt>`, `<mail-quilt-shell>`, `<MailQuilt>`, and `<MailQuiltShell>`.

**Rendered mockup board:** [`preview.html`](./preview.html)

---

## 1. Design Principles (Mail Quilt Studio v2)

1. **Zero extra chrome when unset.** When `presence` and `comments` / `onCreateComment` are omitted, `<mail-quilt>` and `<mail-quilt-shell>` render identically to `0.10.0` with zero extra top-bar buttons, overlays, or runtime dependencies.
2. **The email stays unobstructed.** Presence outlines and comment pins sit quietly at Block/Row edges or in the paper margin gutter — never covering editable copy or colliding with the local user's blue selection ring.
3. **One calm center switch.** The top bar keeps its single center Mode switch (`Edit | Style | Check`); collaborator avatars and the Comments toggle sit quietly in `top-bar-end` beside the Device toggle.
4. **Neutral Studio tokens only.** Uses Mail Quilt's exact `theme.ts` light (`#eeeff1` dot-grid desk, `#ffffff` cards) and dark (`#101113` / `#161719`) tokens, architectural-ink primary CTAs (`#14161a` / `#ededef`), and accessible collaborator palette hues (`>= 4.5:1` white text on pill badges).
5. **Host-owned data, Format `v7` intact.** Comments and presence are host-owned props/callbacks — never serialized into the saved `EmailDocument` JSON, so internal team notes never leak into exported templates.

---

## 2. Screen Job, States & Copy

**Who arrives:** Marketers, designers, and reviewers collaborating on the same email inside a host app (backed by Yjs, Liveblocks, PartyKit, or custom WebSockets).

**States designed across Desktop (`1440px`) and Phone (`390px`), Light & Dark:**
- **Active Collaboration + Open Comments:** Overlapping collaborator avatar stack (`max 4 + +N`) in `top-bar-end`, live collaborator colored outline + flush `18px` top-end name pill on Blocks/Rows, margin comment pins on commented targets, and threaded discussion with target jump chip (`Heading · Row 1`), inline replies (`Cmd+Enter`), Resolve, and Delete.
- **Presence Popover:** Anchored popover from the avatar stack showing each collaborator's name, current Mode or Block/Row target, and 1-click jump to their selection.
- **New Comment Composer:** Anchored composer for a selected Block, Row, or the whole email (`Comment on Heading · Row 1`) with `Post comment` primary CTA and `Cancel`.
- **Empty & Resolved States:** Calm empty state (`No open comments yet`) inviting a comment on the email or any selected Block/Row; `Resolved` tab showing resolved threads (`Resolved by Priya`) with 1-click `Reopen`.
- **Submitting & Error States:** Inline busy state (`Posting…`) and inline refusal notice (`Couldn't post comment. Try again.`) that preserves the typed draft so work is never lost.
- **Phone (`390px`):** Quiet phone top bar (`Undo` | `[ Edit | Style | Check ]` | `Comments` count button + `⋯`), clean canvas presence indicators, and native `<dialog class="sheet">` bottom sheets for Collaborators, Comments list, and Thread Reply with `16px` inputs (zero iOS zoom) and `44px` tap targets.

---

## 3. Three Directions Compared

| Aspect | **Direction A (Recommended) — Margin Pins + Studio Review Card** | **Direction B — Inline Canvas Popover Threads** | **Direction C — Editorial Margin Notes** |
|---|---|---|---|
| **Comment placement** | Crisp `24px` pin badges floating in the right desk gutter beside commented Blocks/Rows; clicking opens/highlights the thread in a `320px` floating Review card on the right | Circular numbered pins (`1`, `2`) on Block corners; clicking opens an anchored `300px` thread popover right beside the Block on the desk | Full thread cards float vertically beside their target Row/Block in the right desk margin on wide screens (`>= 1280px`), collapsing to a drawer below |
| **Relationship with Inspector** | Clean swap in the `320px` right slot (Comments card replaces Inspector while open, keeping the email centered and avoiding dual-sidebar squeeze) | Coexists with the Right Inspector so you can read a comment while editing Block styles | Competes with the docked Right Inspector on `1280–1440px` screens |
| **Scanning multiple threads** | Instant — `Open | Resolved` list shows every thread across the email with click-to-jump target chips | Requires opening a separate list popover or clicking pins one by one | Good for 1–3 sparse comments; threads collide vertically when a Row has multiple comments |
| **Narrow desktop (`1024px`) & Phone (`390px`)** | Identical Studio pattern (`More` / `Style` floating card on desktop, `<dialog class="sheet">` on phone) | Popover requires collision-shifting over the email on narrow screens | Always collapses to Direction A's drawer below `1280px` |

**Recommendation: Direction A (Margin Pins + Studio Review Card).**
1. Matches Mail Quilt Studio v2's exact `320px` floating right-panel rhythm (`More`, `Style`) and never squeezes the 600px email paper with competing sidebars.
2. Margin gutter pins keep the email surface 100% readable while making commented Blocks/Rows immediately obvious at a glance.
3. Gives reviewers a scannable `Open | Resolved` inbox across the whole email (including whole-email comments that have no Block pin) and collapses seamlessly into native `<dialog class="sheet">` bottom sheets on phones (`390px`).

---

## 4. Existing Patterns Reused & Defaults Checked (`docs/agents/design.md` §3–4)

- **Reused patterns:** `.top-bar` (`top-bar.ts`), `.segments` / `.segment` (`theme.ts`), floating `320px` right panel (`more-panel.ts`, `style-panel.ts`), flush architectural canvas tab (`inspector-dynamic.ts`), anchored popover (`locale-switcher.ts`, `save-row.ts`), tactile phone `<dialog class="sheet">` (`sheet.ts`), inline refusal notice (`refusal-notice.ts`).
- **Browser defaults questioned & kept:**
  - `<textarea>` at `16px` on phones (`< 640px`) to prevent iOS Safari auto-zoom.
  - Native `<dialog>` bottom sheet on phones for focus trapping, inert backdrop, and Escape handling.
  - `prefers-reduced-motion: reduce` disables popover/pin transitions while preserving instant focus & selection cues.
  - Collaborator pill contrast: host-supplied colors are paired with luminance-computed text (`#ffffff` or `#14161a`) so labels always meet WCAG AA `>= 4.5:1`.

---

## Decision

- **Picked:** **Direction A (Margin Pins + Studio Review Card)** by maintainer on 2026-12-14, with explicit craft refinements:
  - Zero emoji icons — use crisp `16px`, `1.75px`-stroke architectural SVG icons matching `icons.ts`.
  - No noisy outer capsule around the top-bar avatar stack; clean overlapping `24px` circles with `2px` surface cutout rings and `tabular-nums` `+N` overflow.
  - No nested card-in-card SaaS clutter inside the `320px` Comments panel — hairline-divided editorial feed with a crisp `2px` accent left rail for the active thread, quiet icon-only Resolve/Delete actions, and an inline composer that expands only for the active thread.
  - Clean architectural margin pin badges (`24px`) with a subtle hairline connector tick on hover/active — no pulsing dots or glowing halo rings.

