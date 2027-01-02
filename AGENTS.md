<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Skill-First Dispatch

Invoke the matching skill **first** (both when creating/editing and when reviewing). **Mailquilt docs and decision ledgers always win** whenever a generic skill default disagrees.

| Task | Invoke skill(s) first | Read these Mailquilt docs |
| --- | --- | --- |
| **Any new or edited copy** (landing, Templates, Convert, Compare, Why, docs, READMEs, changesets, UI strings, `skills/mailquilt/`) | `writing-receipts` (draft, edit, `scan`, `fidelity`, `drift`) | `GLOSSARY.md`, `docs/agents/design.md`, `docs/agents/skills.md` |
| **Brand/product positioning, messaging, naming, CRO, launch, & Compare strategy** (`apps/docs/pages/`, launches, battlecards) | `positioning-receipts` (`inspect`, `scan`, `map`, `voc`, `ai-vis`, `check`) + `writing-receipts` | `GLOSSARY.md`, `apps/docs/README.md`, `docs/agents/design.md` |
| **Any SEO-facing page** (writing **or** reviewing: `apps/docs/pages/`, `apps/docs/docs/`, `apps/docs/blume.config.ts`) | `seo-receipts` (`repo`, `crawl`, `fetch`, `robots`, `diff`) + `writing-receipts` | `apps/docs/README.md`, `docs/agents/design.md` |
| **Any UI, UX, frontend, or animation work** (`packages/editor` or `apps/docs`) | `frontend-receipts` (`inspect`, `lint`, `verify`, UX/a11y/motion) + `editor-screens` (editor & Playground captures/filmstrips) | `docs/agents/design.md`, `docs/agents/decisions.md`, `apps/docs/README.md` |
| **Lit Web Component implementation or refactoring** (`packages/editor`) | `lit-best-practices` | `docs/agents/design.md`, `docs/agents/decisions.md`, `docs/adr/` |
| **Code / PR / diff review** | `review-receipts` | `docs/agents/review.md`, `docs/agents/decisions.md` |
| **Whole-repo or subsystem release audit** | `audit-receipts` | `docs/agents/review.md`, `docs/agents/decisions.md`, `SECURITY.md` |
| **Library bundling & type declarations** (`packages/*/tsdown.config.ts`) | `tsdown` | `docs/agents/decisions.md` |
| **Unit tests** (`packages/*/test` with Vitest; `apps/docs/test` with `node:test`) | `vitest` (for `packages/*/test`), `tdd` (test-first loops) | `docs/agents/testing.md` |
| **Playwright browser & install-check tests** (`packages/editor/browser-tests/`, `apps/docs/browser-tests/`, `packages/install-checks/tests/`) | `playwright-best-practices` | `docs/agents/testing.md`, `playwright-policy.ts` |
| **Lint / format config & troubleshooting** | `ultracite` | `oxlint.config.mts`, `oxfmt.config.mts` |
| **Manual workflow commands** _(user-invoked only)_ | `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/triage`, `/implement` _(internally call `grilling`, `domain-modeling`, `tdd`)_ | `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md` |

## Project Routing & Gates

### Before building

- Read `GLOSSARY.md`, `docs/agents/decisions.md` (only the section you touch), and the ADRs in `docs/adr/` for the area you touch (`docs/agents/domain.md`).
- Issues and specs live in GitHub Issues at `mailquilt/editor` via `gh` (`docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`).
- See `docs/agents/skills.md` for Mailquilt's own `.claude/skills/editor-screens/` and the published user skill in `skills/mailquilt/`.

### Reviews

- Before reviewing code or acting on a review, read `docs/agents/review.md` (release bar and stopping rules) and `docs/agents/decisions.md` (settled decisions — don't re-raise them unless circumstances changed).
- On a pull request, CodeRabbit reviews once, and its findings are fixed in one push. Project rules override an installed skill's own steps, such as `implement`'s, as upstream skills can change.

### Design and UI

Before designing or changing the editor's interface or the site, read `docs/agents/design.md`. The logo kit is in `docs/brand/`.

Follow this precedence when rules disagree: **1. Mailquilt docs** (`docs/agents/design.md`, `docs/agents/decisions.md`, `apps/docs/README.md`) > **2. `lit-best-practices`** (Shadow DOM, Lit reactive properties, and performance in `packages/editor`) > **3. `frontend-receipts`** (craft, UX, a11y, motion, and verification — never overrides the editor's neutral white-label default theme, the site's grid/slot/lift brand grammar, or settled layouts). Keep `editor-screens` (`.claude/skills/editor-screens/SKILL.md`) primary for built editor/Playground screenshots (`--editor both`) and load filmstrips.

Three mandatory gates apply to every UI/UX ticket (`ready-for-agent` included):

- **Stop at rendered mockups.** Any new screen, panel, toolbar, menu, dialog, or site section is shown as rendered mockups (desktop and phone `1440` and `390` px, light and dark, every state — or an offline Review Studio HTML for redesigns) and waits for the maintainer's pick before any code. Only copy, spacing, and token changes inside an existing component skip this.
- **No "UX now, UI later" debt.** UX changes must match the editor's theme tokens or the site's `--site-*` tokens, accessibility rules, and visual checks in the same PR.
- **Done means checked.** UI is done only after the built UI is verified in a real browser (`editor-screens` + `frontend-receipts` `frontend.py lint`/`verify`), a fresh design reviewer has worked through the evidence, `docs/agents/decisions.md` is updated for newly settled patterns, and the PR summary lists what was checked, what review found, and **Not Verified / Blind Spots**.

### Editorial, copy, docs, and SEO

- Use `writing-receipts` **first** to write or edit any copy (site pages, docs, READMEs, changesets, `packages/editor` UI strings, `skills/mailquilt/`), `positioning-receipts` **first** for brand/product positioning, messaging, naming, CRO, launch, and competitive Compare strategy, and `seo-receipts` **first** to write or review any SEO-facing page (`apps/docs/pages/`, `apps/docs/docs/`, `apps/docs/blume.config.ts`).
- Ground every claim in package source, `apps/docs/site/package-facts.ts`, and `apps/docs/site/editor-facts.ts`. Keep `skills/mailquilt/` updated in the same PR when docs paths, APIs, or theme token pairings change (`docs/agents/skills.md`).

### Running commands & merging

- In non-TTY shells, run `./node_modules/.bin/turbo run <task> --ui=stream` (bare `turbo run` can hang in its interactive TUI).
- **Checks:** `pnpm lint` (`ultracite check`), `pnpm fix` (`ultracite fix`), `./node_modules/.bin/turbo run build --filter=!docs --ui=stream`, `./node_modules/.bin/turbo run check-types --filter=!docs --ui=stream`, and unit/browser tests (`docs/agents/testing.md`). Run `node .github/scripts/release-checks.mjs verify-pack` and docs/install-checks when touching published packages or `apps/docs/`.
- **Merging:** One behaviour per PR; never merge around a failed or unfinished check; add a changeset (`pnpm changeset`) whenever user-visible behaviour in a published package changes.
