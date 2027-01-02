# Agent skills

Skills are only for areas where they change how an agent works, not for every package. Third-party skills are installed per project in `.agents/skills/`, pinned in `skills-lock.json`, and symlinked into `.claude/skills/`. See the **Skill-First Dispatch** table in `AGENTS.md` for which skill runs first for each kind of task.

The manual planning and build flow is `/grill-with-docs` → `/to-spec` → `/to-tickets` → `/implement` for each ticket (with `/triage` for issue triage).

UI, copy, positioning, SEO, code review, and release audit work route through `frontend-receipts`, `writing-receipts`, `positioning-receipts`, `seo-receipts`, `review-receipts`, and `audit-receipts` respectively, alongside framework/tooling skills (`lit-best-practices`, `tsdown`, `vitest`, `playwright-best-practices`, `ultracite`). Mailquilt docs and decision ledgers always win when a generic skill default disagrees.

## Historical skill notes

Earlier build phases planned separate third-party skills for MCP (`mcp-builder`), React Email export (since dropped), and Yjs collaboration (`yjs-best-practices`); all shipped features now live in the repo without requiring extra external skills.

## Mailquilt's own skills

`.claude/skills/editor-screens/` makes the screenshots, filmstrips and load recordings that `docs/agents/design.md` asks for before UI work is done. It's the project's own, not copied from anywhere, so it's in `.claude/skills/` and not linked from `.agents/skills/`.

### The `mailquilt` skill

`skills/mailquilt/` is the skill people install to use Mailquilt in their own apps: `npx skills add mailquilt/editor --skill mailquilt`. The docs site publishes it too, through `agents.skills` in `apps/docs/blume.config.ts`, at `/skill.md` and `/.well-known/agent-skills/`.

It holds what the docs don't: which package to pick, the order of work and the mistakes to avoid. Facts stay in the docs, and the skill links to them. Update it in the same PR when a change:

- renames or moves a docs page it links to
- changes the API it names, such as `value`, `mq-error`, `save-key` or a theme token
- fixes or adds a mistake people make, such as a new pairing of theme tokens

Test a change by giving an agent a real task with and without the skill, as in #87, and check the code it writes.
