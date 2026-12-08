# Mail Quilt 0.9.0 — Dynamic Emails, Governance & Global Design Spec

**Picked direction:** **Direction A (Refined) — Quiet Inspector & Flush Architectural Selection Tab**
**Interactive/static reference:** [`preview.html`](./preview.html)

## Core UX Principles

1. **Zero extra chrome by default.** When `personas`, `mergeTagSyntax`, `canLock`, `syncedRows`, and `translations` are omitted, the editor renders identically to `0.8.0`.
2. **Paper-native restraint.** No persistent banners, colored left borders, floating sticker pills, or toggle-switch stacks over the email. The email canvas stays clean and readable.
3. **Flush architectural selection chrome.** Active Rows/Blocks with a Condition or Repeat rule show a single flush 21px tab sitting directly on top of the 1.5px selection outline (`plan = pro | order.items`), aligned right in RTL and left in LTR. Locked/synced footers show a quiet monochrome inline caption.
4. **Progressive disclosure in the floating 300px Right Inspector:**
   - **Condition** & **Repeat** use Figma-style `+` / `−` headers and compact 28px hairline inputs (zero nested cards, zero blue toggle switches).
   - **Protection (Locks)** uses one 3-way segmented control (`Open | Design | All`).
   - **Synced row** uses a single quiet hairline row with `Update all` and `Detach copy` text links.
   - **Email direction (`LTR | RTL`)** lives in **Style** (and per-locale settings), never inside the Row Inspector.
5. **Anchored popovers.** The Locale switcher anchors directly under its topbar trigger; the Grouped Merge Tag Picker (with group headings and inline Fallback input) anchors directly beneath the live `{{` text caret.
6. **Check Studio + Test Persona Switcher.** Preserves Mail Quilt's exact `0.8.0` Check Studio layout (including the exact `286×626px` hairline-bezel Phone preview frame and `Inbox | Plain text | HTML` + `Light | Darken | Invert` controls), adding a quiet inline `Persona` dropdown pill and ESP syntax selector on the toolbar, plus a single persona evaluation summary strip above the hairline-divided Check list.
7. **Phone (`< 640px`).** Uses native Mail Quilt bottom Selection bar + tactile modal bottom sheets with `16px` inputs (preventing iOS Safari zoom) and full WCAG 2.2 AA touch targets.
