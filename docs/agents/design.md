# Designing and building UI

Mailquilt has two kinds of UI, and they're designed differently:

- **The editor** (`<mailquilt-editor>`, `<mailquilt-shell>`, the panels, toolbars, format bar and Check, in `packages/editor`) runs inside other people's apps. It's a Lit Web Component in Shadow DOM (ADR 0002), styled only through its theme tokens (`packages/editor/src/theme.ts`, documented in `apps/docs/docs/theme-tokens.mdx`). Its default theme is neutral, not Mailquilt's brand, so it sits well in any host app, and a host restyles it by setting tokens.
- **The site** (`apps/docs`: the landing page, the docs, Templates, Convert, Compare, Why and the Playground) is Mailquilt's own face, built with Blume and styled in `theme.css` and `styles/` from the logo's language.

This page sets the bar, the process and the checklist every UI change passes before it's called done, on either. Settled visual and UX decisions live in [`docs/agents/decisions.md`](decisions.md) — check the relevant section before proposing a redesign, relocation, or removal so new passes don't undo intentional work.

## Skill-First Rule & Precedence

- **Invoke `frontend-receipts` first** for all UI, UX, frontend, and animation work (`frontend.py inspect`, `lint --brownfield` / `--git-diff <base>`, `verify`, plus its UX, accessibility, and motion references).
- **Keep `editor-screens`** (`.claude/skills/editor-screens/SKILL.md`) as the primary capture harness for built editor and Playground screenshot matrices (including `--editor both` dark-theme shots) and frame-by-frame load filmstrips (`filmstrip.mjs`). Use `frontend-receipts` (`frontend.py verify`/`lint`) alongside it for static a11y/CSS/motion checks and general site surfaces.
- **When rules disagree, resolve in this strict order:**
  1. **Mailquilt docs** (`docs/agents/design.md`, `docs/agents/decisions.md`, `apps/docs/README.md`) — always win.
  2. **`lit-best-practices` skill** — Shadow DOM, Lit reactive properties, lifecycle, and performance in `packages/editor`.
  3. **`frontend-receipts` skill** — craft, UX, accessibility, motion, and verification; never overrides the editor's neutral white-label default theme, the site's grid/slot/lift brand grammar, or settled decisions.

## The bar

- **Start from a concept, not from components.** On the site, the concept is the logo's: a visible **grid** that Blocks sit in, a dashed **slot** for anything empty, planned or untested, and a **lift** for whatever the pointer picks up. The orange marks one thing at a time. In the editor, the concept is the email itself: the canvas shows the email as it will be sent, and the editor's own chrome stays quiet around it.
- **Every screen has one job.** Before drawing it, write down who arrives there, in what state, what they need to know, and what they do next. For the editor, that person is the host app's user, a marketer or founder designing an email without code, inside someone else's product.
- **Content is design.** Every heading, label and sentence is specific and true. Name things the way users think of them, in `GLOSSARY.md` terms.
- **Never promise what isn't built.** A section that doesn't work yet is shown as coming, or left out. It's never filled with placeholders that look real.
- **Never draw a guess.** A screen waits for what it needs rather than drawing a state and changing it a moment later.
- **Ask "would a senior designer sign this?",** not "is it clean?". Clean but generic is not done, and neither is loud for its own sake.

## Process

1. **UX first (zero "UI later" debt).** Write down the screen's job, who arrives and in what state, every state it has (loading, empty, error, success, disabled), and its copy (using `writing-receipts` with `--surface ux` and `GLOSSARY.md` terms), before any styling. UX changes must meet the visual grammar, tokens, and a11y bar in the same PR.
2. **Mock up anything new, then stop.** Every new screen, panel, toolbar, menu, dialog or site section is shown as rendered PNG mockups before it's built: desktop and phone (1440 and 390 px), light and dark, every state from step 1 (for multi-screen redesigns, generate a single offline `file://`-safe HTML Review Studio with Before/After views and click-to-pin export). The full set of widths in step 6 is for the build, not the mockups. Show two or three directions with a recommendation, and wait for the maintainer's pick. This holds on a `ready-for-agent` ticket too. Only copy, spacing and token changes inside an existing component skip this step.
3. **Question every default.** For each browser, Lit or Blume default the design leans on, check how it renders on a phone, its type size, its focus and its motion, and keep it only when it's right. Say which you kept. Ones that matter here:
   - Inherited CSS properties (`color`, `font`, `color-scheme`) cross the Shadow DOM boundary, so `packages/editor/src/theme.ts` resets them on `.ui` (`all: initial; direction: var(--_mq-ui-dir, ltr);`) and re-applies the editor's theme tokens (`--mq-color-scheme` for what the browser draws itself, such as a dropdown's open list).
   - Blume's own header, sidebar and docs styles are restyled by selectors in `theme.css`, which a Blume upgrade can break (`apps/docs/README.md`, "Before upgrading Blume").
   - Inputs under 16px make Safari on iPhone and iPad zoom the page.
4. **Build** with the existing tokens and pieces. In the editor, each module keeps its CSS beside its template, shared styles are `theme.ts`'s, every shadow is a token's (apart from the white rings that keep a selection and the drop line visible on a dark email, a color swatch's edge, and Style's color-picker shade and hue thumbs), and a property of the editor's own that isn't a token is named `--_mq-…` (`docs/agents/decisions.md`). On the site, use `theme.css`'s `--site-*` tokens and the pieces in `styles/site.css`.
   - The picked mockup is the visual spec. The build matches it screen by screen, and any visible difference fails unless it's named as better. Don't redesign while building.
   - Before building any confirmation, error, empty or busy state, find how the editor or site already does it and reuse that. Say in the design notes which existing pattern a new screen follows.
   - Use `frontend-receipts` for visual direction, UX craft, accessibility, and interaction/motion polish (press and hover states, where a popover grows from, tooltip timing, transitions), paired with `lit-best-practices` in `packages/editor`.
5. **Review** against the checklist below. Where a rule is deliberately broken, the code or this page says why. A correctness review (`review-receipts`) is not a design review.
6. **Make the evidence on the actual built UI and look at it, to find faults.** Static mockups never substitute for post-build verification. Before calling UI done, run `frontend-receipts` (`frontend.py lint --brownfield` / `--git-diff <base>`) and produce and inspect:
   - screenshots at 320, 390, 768, 1024, 1440, 1920 and 2560 px wide, in light and dark, for every state, including errors. For the editor, that's its default theme and its built-in dark theme (`theme="dark"`), and below 640px its phone layout. The wide screens matter: a layout that looks right at 1440 can stretch badly on a wide monitor;
   - every dialog, menu and tooltip open, on desktop, and on a phone wherever it can open there: below 640px the editor is laid out for a phone, with the bottom dock and its panels as sheets, so each sheet is shot open there too;
   - a frame-by-frame recording of anything that loads, in which nothing already drawn moves or changes;
   - focus and keyboard paths checked in a real browser with real keys, against `keyboard.mdx` and the rules in `docs/agents/decisions.md`, "Keys and focus".
   While you iterate, shoot only the state you changed, at 390 and 1440 px. Shoot the full set when the build is finished, before the design review in step 7, and again for any state a review fix changes.

   The `editor-screens` skill (`.claude/skills/editor-screens/SKILL.md`) makes all of these (paired with `frontend-receipts` `frontend.py verify` where helpful on site surfaces). Tests passing is not evidence of design, and neither are screenshots alone.
7. **Get a fresh design review.** Give a reviewer agent that hasn't seen your work this page, `docs/agents/decisions.md`, the brand docs, `frontend-receipts` (and `lit-best-practices` for editor code), the code and the evidence, but not your conclusions. Fix each finding or say why it stays.
8. **Sync decisions & say what was checked in the pull request:** update `docs/agents/decisions.md` in place for newly settled patterns, list each checklist item with what showed it, what the design review found and what changed, and end with an explicit **Not Verified / Blind Spots** list. Images go in only when a human reviewer needs to see a visual change, such as a before and after.

## Brand

The official logo kit is in `docs/brand/` (see its README). The site's copies are in `apps/docs/public/`. Use these files as they are; never redraw, recolour, stretch or rearrange the logo.

- **Colours:** ink `#111113`, accent `#D4380F`, quilt grey `#71717A`. The site's light and dark values live in `apps/docs/theme.css`.
- **Type:** Space Grotesk for display headings.
- **The accent is used sparingly:** for brand moments and the one thing being picked up or placed, never for ordinary actions.
- **The editor isn't branded.** Its default accent is a neutral blue so it fits a host app, and hosts can white-label it. Mailquilt's brand belongs on the site.
- **Quilting stays in the pictures; the words stay plain.** No sewing puns in the copy.

## Review checklist

Run this on every UI change, and explain each finding in plain words: what a user would see go wrong, not only the name of the rule.

1. **UI states:** loading, empty, error, success and disabled are all handled. Try long text, missing data, an empty email, a very long one, and double clicks.
2. **Accessibility (WCAG 2.2 AA):** the editor's own status is in `apps/docs/docs/accessibility.mdx`; a change keeps it true or updates it.
   - Every control has a name and a label. Errors and refusals are announced.
   - Keyboard focus is visible, and anything a person can do by dragging they can do from the keyboard.
   - When the focused element is removed or disabled, focus moves somewhere on purpose (ADR 0011).
   - Text contrast is at least 4.5:1; icons and borders at least 3:1, in the default theme and the built-in dark theme.
   - Targets are at least 24 px.
   - Motion respects reduced motion. Decorative graphics are hidden from screen readers.
3. **Responsive:** the widths above, with no sideways scroll. A one-column page is capped and centred on wide screens, never left-aligned with an empty gap on the right.
4. **Theming:** the editor uses its tokens only, and a host token set on the element wins, in either theme. The site uses `theme.css`'s tokens. No hard-coded colours or one-off sizes; add a token instead, with its dark value in `theme.ts`, and document a new editor token in `theme-tokens.mdx`.
5. **Reuse and structure:** repeated markup or logic becomes one component or module. Each has one job, a small API and no dead code. Names say what things are.
6. **Lit and types:** no needless casts, listeners cleaned up, and state kept once (ADR 0016).
7. **Performance:** watch what each font, icon and library adds to the editor's bundle; it ships inside other apps. The HTML compiler (`compile-html.ts`) loads lazily only for Check and export. Animate `transform` and `opacity` only.
8. **Privacy and security:** no personal data in URLs or logs; no open redirects. External links use `rel="noopener noreferrer"`.
9. **Copy:** plain and true, with the same name for an action everywhere it appears. Nothing on screen promises a feature that doesn't exist.
10. **Tests:** behaviour tests at the right level (`docs/agents/testing.md`), with the automated accessibility check in the browser tests, each seen failing without its code.

Check each finding against the code before reporting it. For an independent read, give a fresh reviewer the code and this checklist, not your own conclusions.
