# Mail Quilt 0.8.0 — UX Spec & Mockups (Pre-Flight Check Studio)

Design specification for **Mail Quilt 0.8.0** (GitHub Milestone `0.8.0`), covering all new Check Mode UI surfaces while staying on Document Format **v5** (zero schema migration, zero rendered-HTML change):

1. **Dark-mode inbox simulator in Check** (`Light` | `Darken` | `Invert`, matching real email client behavior in `apps/docs/docs/email-clients.mdx`)
2. **Brand Check guardrails with 1-click undoable fixes** (approved colors with nearest brand swatch replacement, approved font families with 1-click switch, disallowed words/phrases, allowed link domains)
3. **Can I email HTML/CSS compatibility advisories** (actionable client notes separated calmly from blocking "To fix" problems)
4. **Opt-in async broken-link check (`checkLinks`) & custom host rules (`checkRules`)** (idle, running + cancel, reachable, broken with HTTP status, network/callback error + retry; zero extra chrome when unconfigured)

Interactive mockup viewer: `docs/design/0.8.0/preview.html` (supports **Direction A vs B**, **Light vs Dark**, **Desktop 1440px vs Phone 390px**, and all states).

---

## 1. Visual Craft & Restraint

- **The email stays the hero.** Check's chrome uses Mail Quilt's exact neutral Studio v2 tokens from `packages/editor/src/theme.ts` (`--mq-color-workspace`, `--mq-color-surface`, `--mq-color-surface-muted`, `--mq-color-border`, `--mq-color-text`, `--mq-color-text-muted`, `--mq-color-accent`, `--mq-color-warning`, `--mq-color-danger`, `--mq-color-success`) in both Light and Dark themes.
- **No thick left colored border stripes** (`border-left: 3px solid ...`), no tracked-out ALL-CAPS eyebrows, no decorative badges, no card-inside-card nesting.
- **Zero extra chrome when unconfigured.** If the Host app passes neither `brand`, `checkLinks`, nor `checkRules`, Check Mode looks calm and familiar: only the quiet `Light | Darken | Invert` simulator toggle appears in the Inbox toolbar (and `Client notes` appears only when the email actually triggers a client caveat).
- **Plain, honest copy in `GLOSSARY.md` terms** — sentence case, active verbs, exact client names from `email-clients.mdx`.

---

## 2. Screen Job, States & Copy

**Who arrives:** A marketer, founder, or operator inside a host product who has drafted an email and clicked **Check** to verify before sending:
1. Does it stay legible in dark-mode inboxes (Outlook, Gmail mobile, Yahoo)?
2. Does it follow their organization's Brand guidelines (and can they fix off-brand colors/fonts in one click)?
3. Are there email-client rendering caveats (e.g. Classic Outlook `rgba()` or missing fallback background color)?
4. Do all links resolve without 404s or timeouts?

### 2.1 Dark-Mode Inbox Simulator (Inbox tab)
- **Controls:** 3-segment group inside `check-bar` (visible only on the `Inbox` tab):
  - `Light` — default; email rendered exactly as designed (Apple Mail, iOS Mail, Gmail web, AOL).
  - `Darken` — simulates partial inversion (light backgrounds darkened, dark text lightened; dark surfaces kept): *Outlook.com, New Outlook, Outlook Mac, Gmail Android, Yahoo*.
  - `Invert` — simulates full inversion (every color inverted, dark rows and buttons included): *Classic Outlook for Windows, Gmail iOS*.
- **States:**
  - *Light (default):* Zero disclaimer bar; inbox chrome stays clean light paper (`--_mq-inbox-*`), identical to `0.7.0`.
  - *Darken / Invert:* Both Desktop and Phone preview frames simultaneously apply the simulated preview transform (via non-mutating `<style>` inside the sandboxed `srcdoc` iframe — exported HTML is never altered), inbox chrome adapts to a dark client header (`#1c1d20`), and a quiet 1-line caption appears directly beneath the bar naming the real clients represented + noting it's a simulation.
  - *Loading / Failed render:* Waiting and error states keep the exact preview box dimensions with zero layout shift.
  - *Phone 390px:* Segmented `Light | Darken | Invert` control sits cleanly on its own row beneath `Inbox | Plain text | HTML`, full-width within `12px` gutters, 32px+ height, zero horizontal overflow.

### 2.2 Brand Check Guardrails + 1-Click Fixes (`brand` prop)
- **Unconfigured (`brand` omitted):** Renders zero Brand UI.
- **Configured — violations found:** Appears in **To fix** with clear, specific wording:
  - *Off-brand color* (`brand-color`): e.g. `"Off-brand button color"` — `"#D97706 isn't in your brand palette."` with an inline **1-click fix button** showing a 10px swatch dot for the nearest approved brand color (`"Use #2F54EB"` or `"Use Brand Blue (#2F54EB)"`) plus a secondary `"Show in Edit"` text link.
  - *Off-brand font* (`brand-font`): e.g. `"Off-brand font"` — `"Georgia isn't in your approved fonts."` with an inline **1-click fix button** (`"Switch to Inter"`) plus `"Show in Edit"`.
  - *Disallowed word/phrase* (`brand-word`): e.g. `"Restricted phrase"` — `"Contains “free guaranteed”, which your brand rules flag."` with `"Show in Edit"`.
  - *Disallowed link domain* (`brand-link-domain`): e.g. `"Unapproved link domain"` — `"bit.ly isn't in your allowed link domains."` with `"Fix link"`.
- **1-Click Fix Behavior:** Dispatches a real `Command` through `@mailquilt/core` (fully undoable with `Cmd/Ctrl+Z`, emits `mq-change`), immediately re-checks, removes the fixed Problem, and announces via `aria-live` (`"Changed button color to #2F54EB. Undo to revert."`). Focus moves intentionally to the next remaining fix button or the Check panel heading (`ADR 0011`).
- **Configured — all pass:** Adds `"Matches brand guidelines"` to **Passed**.

### 2.3 Can I Email HTML/CSS Compatibility (`compatibility`)
- **Job:** Surface real client limitations without inflating the blocking error count or crying wolf.
- **Placement (Direction A):** Dedicated **Client notes** collapsible `<details>` / disclosure section below **To fix** and above **Passed** (omitted completely when 0 advisories exist!).
- **States:**
  - *0 advisories:* Section is not rendered; `"Email client compatibility"` appears in **Passed**.
  - *Advisories present (e.g., `rgba()` background in Classic Outlook, `backgroundImage` missing solid fallback `backgroundColor`, `border-radius` squared in Classic Outlook, web font fallback in Gmail/Outlook, `Phones only` hidden in Classic Outlook):* Shows `Client notes` + count (`2`), expanded or expandable with a single click; each row names the feature, affected clients in plain prose (no rainbow badge soup), and an optional `"Show in Edit"` button when directly actionable (e.g. adding a solid fallback `backgroundColor`).

### 2.4 Opt-In Async Broken-Link Check (`checkLinks`) & Custom Host Rules (`checkRules`)
- **Unconfigured (`checkLinks` omitted):** Renders zero link-checker button or status row.
- **Configured (`checkLinks` provided) — States:**
  - *Idle (0 links in email):* Button hidden or disabled with tooltip `"No external links to check."`
  - *Idle (links present):* Quiet secondary `"Check links"` button in the Check panel header/action bar (beside `Send a test` when both are configured).
  - *Running:* Inline 14px spinner + `"Checking 6 links…"` + quiet `"Cancel"` button wired to `AbortController`.
  - *Success — all reachable:* Quiet inline confirmation (`"All 6 links reachable"` with green check) in **Passed** + `"Recheck"` trigger.
  - *Success — broken links found:* Each broken link appears in **To fix** with the status/reason (`"Broken link (404)"` or `"Link timed out"`), the truncated URL (`https://acme.test/old-pricing`), its location (`Row 3`), and `"Fix link"` jumping to the Block's URL field in Edit.
  - *Error (host callback threw/rejected):* Calm inline error row inside the Check header (matching existing `.test-result.failed` pattern): alert icon + host error message (or `"Couldn't check links."`) + `"Try again"` button.
  - *Document edited while/after checking:* Stale link results are cleared automatically alongside `check.forget()`, preventing false positives.
- **Custom host rules (`checkRules`):** Run alongside `checkEmail()`, rendered cleanly using the rule's own title, reason, severity (`problem` in **To fix**, `advisory` in **Client notes**), optional location, and optional 1-click `fix` action button.

---

## 3. Directions Compared

| Aspect | **Direction A (Recommended) — Calm Split Studio** | **Direction B — Split-Curtain & Filter Tabs** |
|---|---|---|
| **Dark-mode simulator** | Compact 3-segment `Light \| Darken \| Invert` switch in `check-bar`; updates both Desktop & Phone previews together; quiet 1-line client legend appears only when simulating dark mode | `Light / Dark` split-curtain overlay draggable across the Desktop email preview + dropdown for `Darken` vs `Invert` |
| **Check panel structure** | Single calm scrollable card grouped by urgency: **To fix** (blocking + 1-click Brand fixes + Broken links) → **Client notes** (Can I email advisories, collapsible) → **Passed** | Flat combined list with horizontal category filter pills (`All`, `Brand`, `Links`, `Clients`) and category tags on every item |
| **Action bar (`Check links` + `Send a test`)** | Compact single-row header actions (`Check links` secondary + `Send a test` secondary); zero extra row when neither is configured | Dedicated toolbar strip inside the panel body above the filter pills |
| **Phone 390px** | `Light \| Darken \| Invert` sits on one crisp segmented row; existing bottom Check sheet shows the exact same calm sections with 44px touch targets | Dropdown selector for dark mode + horizontally scrollable filter pill strip inside the bottom sheet |

**Recommendation: Direction A.**
1. Switching the whole preview (`Light | Darken | Invert`) reveals full-width layout and right-edge dark-mode contrast issues on both Desktop and Phone simultaneously without fighting a split handle on narrow screens.
2. Separating **To fix** from collapsible **Client notes** keeps the blocking count honest (`Ready to send` stays meaningful even if Classic Outlook squares a button's corners) and eliminates filter-pill chrome that would clutter simple host setups.
3. Reuses Mail Quilt's exact existing patterns (`.segments`, `.text-button`, `.check-section`, `.test-result`, phone bottom sheet) with zero new layout paradigms.

---

## 4. Browser Defaults Checked (`docs/agents/design.md` §3)

- **Segmented controls (`role="group"` + `aria-pressed`):** Reuse `.segments` / `.segment` from `theme.ts` with `min-height: 28px` on desktop and `34px` on phones (`>= 24px` WCAG 2.2 AA target size), crisp `:focus-visible` ring, `transform: scale(0.97)` on `:active`.
- **Collapsible `Client notes` (`<button aria-expanded>`):** Custom button rather than unstyled native `<details>` marker so focus ring, chevron alignment, and dark-mode contrast match Studio v2 across Chromium, Firefox, and WebKit.
- **Sandboxed preview `<iframe>`:** Continues to use `sandbox="allow-same-origin"` (zero scripts ever executed). Dark-mode simulation injects a deterministic `<style data-mq-dark-sim>` into the preview `srcdoc` only — `exportHtml()` is untouched.
- **Motion:** Instant toggle on `Light | Darken | Invert` (frequent action, per `emil-design-eng` frequency rule — no sluggish fade); subtle 160ms `ease-out` press scale on buttons; `prefers-reduced-motion: reduce` disables spinner rotation fallback / transitions.

---

## Decision

- **Picked:** **Direction A (Calm Split Studio)** by maintainer on 2026-12-08. Initial locales confirmed: `en`, `es`, `fr`, `de`, `pt-BR`, `ja`.
