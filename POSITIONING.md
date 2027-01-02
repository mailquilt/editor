# Mailquilt Editor — Positioning Contract

> **Epistemic Status Banner:** Architecture and technical proofs in this document are `evidence-verified` from repository code and test suites (`CODE`). Market alternatives and pricing are `desk-researched` (`LIVE: 2027-01-02`). Core buyer triggers and wedge preference remain `hypothesis-only` until validated with 10–15 primary developer switch interviews (`[NEED: primary developer VoC corpus]`).

## 1. Classification Header

| Field | Value |
| --- | --- |
| Product | Mailquilt Editor (`@mailquilt/*`, `editor.mailquilt.com`, `github.com/mailquilt/editor`) |
| Archetype | `plg-devtool-ai` |
| Stage | `0to1` (Pre-PMF / early adoption) |
| Brand Maturity | `challenger` |
| Market Sophistication | Schwartz Stage 4 (commercial SDKs push AI/agentic builders; direct MIT peer Templatical already claims generic open-source phrasing) |
| Last Updated | `2027-01-03` |
| Document Version | `1.0` |

### Brand Architecture Firewall (MIT vs. AGPL-3.0)

`Mailquilt` is the parent name shared with the separate self-hosted email marketing platform (`github.com/mailquilt/mailquilt`, licensed **AGPL-3.0**). All 7 editor packages under `@mailquilt/*` (`github.com/mailquilt/editor`, `editor.mailquilt.com`) are **Mailquilt Editor**, licensed **MIT**, and have **zero runtime or license dependency** on the AGPL-3.0 platform. Always name the product **Mailquilt Editor** on site titles, metadata, About/Why pages, READMEs, and launch surfaces so commercial SaaS evaluators never confuse MIT editor packages with an AGPL-3.0 sending app.

---

## 2. Immutable Buying-Group Consensus Thesis

> **Epistemic Status:** `hypothesis-only` (technical claims `evidence-verified`; buyer wedge preference pending primary VoC)

Consensus Thesis: Mailquilt Editor is the MIT-licensed Web Component email editor with a built-in direct email HTML compiler (no MJML), WCAG 2.2 AA accessibility testing (axe-core + manual VoiceOver; NVDA & High Contrast pending), and built-in Unlayer and Beefree JSON migration, so software teams own their email builder without monthly SDK fees, MJML bloat, or framework lock-in.

Keep this thesis aligned verbatim (or with exact factual parity) across the landing page, root `README.md`, `/why`, `/compare`, and launch posts.

---

## 3. Dunford 5-Component Sequence

> **Epistemic Status:** Alternatives & Unique Attributes = `desk-researched` + `evidence-verified`; Best-Fit Triggers = `hypothesis-only`

1. **Competitive Alternatives:**
   - **Alternative #1 (Status Quo):** Hand-coded HTML tables, MJML templates, or React Email files edited only by engineers (zero vendor fee, zero non-technical editing).
   - **Commercial Hosted SDKs:** Unlayer (`$250–$2,000+/mo` + AI credits), Beefree SDK (`$400–$3,000+/mo` with server auth and 90% year-1 startup discount), Stripo Plugin (`$100–$550+/mo` metered per unique email), Topol Plugin (`$70–$300+/mo` metered per active user).
   - **Open-Source Editors:** Templatical (MIT, Vue 3 + TipTap + MJML compiler, imperative `init()`, no CDN build or starter library), GrapesJS + `grapesjs-mjml` (BSD-3 generic builder framework requiring custom panel/RTE assembly), Maily & React Email Editor (MIT React + Tiptap single-flow document editors), Easy Email (MIT OSS lacks React 19 and Safari support; Pro `$99+/mo`), EmailBuilder.js (MIT React 16–18 MUI example app you fork).
2. **Unique Attributes (Shipped in `1.0.0` Today):**
   - **Direct email HTML compiler (no MJML or Cheerio):** `@mailquilt/renderer` depends only on `@mailquilt/core` (which uses `valibot` for schema validation), runs in Node 22+ and browsers without a DOM, and adds only `10,180` bytes (`10 KB` gz) as a lazy chunk in the editor's CDN build.
   - **Email on Acid cross-client test receipts** across Gmail, Apple Mail, iOS Mail, Yahoo, European webmail, Classic Outlook 2016–365, dark mode, and Arabic/Hebrew RTL (`apps/docs/docs/email-clients.mdx`).
   - **WCAG 2.2 AA tested including 1.4.10 Reflow at 320 px**, with keyboard and screen-reader parity for every drag action; Playwright tests run in Chromium, Firefox, and WebKit, automated `axe-core` 4.14 WCAG 2.2 AA scans run in Chromium, and manual VoiceOver/keyboard checks have been run across versions (NVDA, real browser zoom, and Windows High Contrast remain unverified) (`apps/docs/docs/accessibility.mdx`, `packages/editor/browser-tests/helpers.ts`).
   - **Standard Shadow-DOM Web Component** (`<mailquilt-editor>` and `<mailquilt-shell>`) with zero framework wrapper drift — native React 19, Vue, Angular, Svelte, and pinned CDN builds tested as packed tarballs in CI (`packages/install-checks`).
   - **Studio & Simple (`/`) Presets plus opt-in Full HTML Mode** on one versioned JSON schema (`/schema/v7.json`) with built-in **Unlayer, Beefree, MJML, HTML, and Markdown importers** (`@mailquilt/importers` + browser-local `/convert` for Unlayer/Beefree/MJML/HTML), **24 MIT Starter emails** (`@mailquilt/templates`, zero runtime dependencies), `htmlToPlainText()`, `mailquilt-editor copy-icons`, and `@mailquilt/ai/providers` OpenAI/Anthropic helpers.
3. **Differentiated Value:**
   - **Stop renting your email editor:** Replace `$3,000–$36,000/yr` hosted SDKs and per-email metering with self-hosted MIT packages and zero external servers.
   - **Ship emails that hold up in real inboxes without MJML bloat:** Render compact, Outlook-safe HTML in the browser (`+10 KB` gz lazy chunk) or on Node 22+ servers from one direct compiler.
   - **Pass accessibility and framework checks out of the box:** Meet WCAG 2.2 AA / EAA / ADA expectations on desktop and phones, isolate styles via Shadow DOM, and embed directly in React 19, Vue, Angular, Svelte, or plain HTML.
   - **Test migration in 10 seconds with zero upload:** Paste real Unlayer JSON, Beefree JSON, MJML, or HTML into `/convert` locally in the browser before installing a package.
4. **Best-Fit Target Segment & Explicit Anti-ICP:**
   - **Best-Fit ICP:** Frontend/product engineers and CTOs at B2B SaaS products (CRMs, marketing/booking tools, commerce platforms, multi-tenant dashboards) who need non-technical customers to design emails inside their app while keeping data, rendering, and UX white-labeled under their own stack.
   - **Explicit Anti-ICP (Do Not Chase):** Teams needing landing-page, popup, or PDF document builders; teams requiring AMP for Email; teams requiring a commercial support SLA or dedicated Customer Success Manager; teams whose emails are authored purely in code by engineers (use React Email, MJML, or Maizzle).
5. **Market Category:**
   - **Embeddable open-source email editor** (established category — Big Fish, Small Pond; do **not** invent a new category).

---

## 4. Messaging House & Clarity Ladder

- **1 Word:** Ownable.
- **1 Phrase:** MIT Web Component email editor — zero MJML, WCAG 2.2 AA, Unlayer/Beefree import.
- **1 Sentence:** The MIT-licensed Web Component email editor with a built-in direct email HTML compiler (no MJML), Email on Acid verification, WCAG 2.2 AA tested accessibility (axe-core + manual VoiceOver), and built-in Unlayer/Beefree migration.
- **1 Paragraph:** Mailquilt Editor drops a white-label drag-and-drop email builder into React 19, Vue, Angular, Svelte, or plain HTML without hosted servers, monthly SDK fees, or MJML runtime bloat. Emails stay in your database as strict, schema-validated JSON and compile through a direct renderer (`+10 KB` gz lazy chunk in the editor) verified in Email on Acid across Gmail, Apple Mail, and Classic Outlook. Test your existing Unlayer JSON, Beefree JSON, MJML, or HTML locally in the browser before installing a single package.

### 3 Locked Value Pillars (Vary Proof Order by Role, Never Invent New Pillars)

1. **Direct Email HTML Compiler (No MJML Bloat):** `+10 KB` gzipped lazy chunk in the editor CDN build, `@mailquilt/renderer` depends only on `@mailquilt/core` (zero MJML or DOM deps), Node 22+ SSR + browser parity, Email on Acid test receipts across desktop/mobile/dark-mode/RTL.
2. **True Ownership & Stack Independence:** Pure MIT across all 7 packages (separate from the AGPL-3.0 Mailquilt platform), Shadow-DOM CSS isolation, typed React 19 / Vue / Svelte / Angular / CDN support, versioned JSON schema (`/schema/v7.json`), and browser-local Unlayer/Beefree/MJML/HTML importers.
3. **Production-Grade Authoring & Accessibility Out of the Box:** Studio drag-and-drop, distraction-free Simple (`/`) mode, opt-in Full HTML mode, Check Studio (Dark-Mode Simulator, Test Personas, Brand Check, Can I email advisories), WCAG 2.2 AA + 320 px phone Reflow, plus optional Starter templates, BYO AI diffs, CLI, and CRDT-agnostic collaboration primitives.

### Say-This-Not-That Lexicon (Synced with `GLOSSARY.md`)

| Say This | Not That | Why |
| --- | --- | --- |
| **Mailquilt Editor** (MIT) | Bare **"Mailquilt"** on first reference | Prevents AGPL-3.0 confusion with `mailquilt/mailquilt` sending platform |
| **Strict, schema-validated JSON** (mention `Format v7` in docs/schema links) | Bare **"Format v7 JSON (Blocks or HTML)"** in hero facts | Cold buyers read "v7" on a `1.0.0` hero as 6 breaking rewrites |
| **Ready-made editor page (`<mailquilt-shell>`)** | Unexplained **"Take the Shell"** | Cold buyers mistake "Shell" + browser draft saving for a `localStorage` toy |
| **Direct email HTML compiler (no MJML)** | **"MJML renderer"** or conflating **`+10 KB` lazy CDN chunk** with standalone Node package | Eliminates legacy MJML confusion and keeps bundle-size scope exact |
| **Row / Column / Block / Merge Tag / Inspector / Check** | Section / widget / component / variable / linter | Enforces `GLOSSARY.md` consistency |

---

## 5. Capability-Claim Register & Proof Ledger

| ID | Capability / Claim | Grade | Lifecycle | Verdict | Source & Date |
| --- | --- | --- | --- | --- | --- |
| `EV-1` | Direct email HTML compiler adds `10 KB` gzipped (`10,180` bytes lazy chunk in the editor CDN build); `@mailquilt/renderer` depends only on `@mailquilt/core` (transitive `valibot`) with zero MJML or DOM dependencies | `WORKS` | `current` | `SUPPORTED` | `CODE`: `apps/docs/site/editor-size.ts`, `packages/renderer/package.json`, `packages/core/package.json` (`2027-01-03`) |
| `EV-2` | Exported HTML checked in Email on Acid across Gmail, Apple Mail, iOS Mail, Yahoo, European webmail, and Classic Outlook 2016–365 (including Dec 2026 1.0 direct compiler run, dark mode, and Arabic/Hebrew RTL) | `LIMITS` *(Classic Outlook B&W emoji, square corners, forced dark inversion)* | `current` | `SUPPORTED` | `CODE`: `apps/docs/docs/email-clients.mdx` (`2027-01-02`) |
| `EV-3` | `<mailquilt-editor>` and `<mailquilt-shell>` are tested to WCAG 2.2 AA including 1.4.10 Reflow at 320 px; Playwright runs in Chromium, Firefox, and WebKit, with automated `axe-core` 4.14 scans in Chromium and manual VoiceOver/keyboard checks across versions | `LIMITS` *(NVDA, real browser zoom & Windows High Contrast not confirmed by hand)* | `current` | `SUPPORTED` | `CODE`: `apps/docs/docs/accessibility.mdx` & `packages/editor/browser-tests/helpers.ts` (`2027-01-03`) |
| `EV-4` | Works in React 19, Vue, Angular, Svelte, plain JS, and pinned CDN — verified by installing packed tarballs into fresh framework projects in CI | `WORKS` | `current` | `SUPPORTED` | `CODE`: `packages/install-checks/` & `docs/agents/decisions.md` (`2027-01-02`) |
| `EV-5` | Pure TypeScript importers convert Unlayer JSON, Beefree JSON, MJML, raw HTML, and Markdown (`importMarkdown()` / `/markdown`) into validated JSON locally in Node or browser (`/convert` covers Unlayer/Beefree/MJML/HTML) | `LIMITS` *(unsupported source widgets emit structured warnings rather than silent loss; Markdown is explicit, not auto-detected)* | `current` | `SUPPORTED` | `CODE`: `packages/importers/package.json`, `packages/importers/src/markdown.ts` & `apps/docs/pages/convert.astro` (`2027-01-03`) |
| `EV-6` | 24 MIT Starter emails and 20 Saved Rows with `applyBrand()` hydration and zero runtime dependencies | `WORKS` | `current` | `SUPPORTED` | `CODE`: `packages/templates/README.md` & `apps/docs/pages/templates.astro` (`2027-01-02`) |
| `EV-7` | Safe React/host controlled updates (`isSameDocument()` deduplication prevents cursor/undo resets on echoed `value`), zero-DOM HTML sanitization (`sanitizeEmailHtml()`), hardened `htmlToPlainText()`, `mailquilt-editor copy-icons`, and `@mailquilt/ai/providers` OpenAI/Anthropic helpers | `WORKS` | `current` | `SUPPORTED` | `CODE`: `PROJECT.md` §6 & §11, `packages/renderer/src/render-text.ts`, `packages/editor-cli/src/commands/copy-icons.ts`, `packages/ai/src/providers.ts` (`2027-01-03`) |
| `EV-8` | Sending email, contact lists, campaign analytics, AMP emails, page/popup builders, hosted collaboration backend | `ABSENT` | `unavailable` | `SUPPORTED` | `CODE`: `PROJECT.md` §2 Non-goals (`2027-01-02`) |
| `EV-9` | Commercial SDK pricing ranges (Unlayer `$250–$2,000+/mo`, Beefree `$400–$3,000+/mo` + 90% year-1 startup discount, Stripo `$100–$550+/mo`, Topol `$70–$300+/mo`) | — | `current` | `SUPPORTED` | `LIVE`: vendor sites & pricing summaries (`2027-01-03`) |
| `EV-10` | Primary developer switch triggers and win/loss rates vs Templatical and Unlayer | — | `planned` | `ASSUMPTION` | `[NEED: 10–15 primary developer switch interviews]` |

---

## 6. Cost-Enforced Brand Values

1. **Zero Lock-In & Pure MIT Forever** — *What it costs us:* No paywalled features, no enterprise license tier, no hosted SaaS meter, and no vendor account telemetry. *Enforcement:* All 7 packages ship under MIT with published JSON Schema (`/schema/v7.json`) and zero remote calls (`PROJECT.md` §2, §14).
2. **Honest Limits Over Marketing Hype** — *What it costs us:* We publish every Classic Outlook quirk, unverified screen-reader gap (NVDA/Windows High Contrast), and solo-maintainer bus factor up front, even when risk-averse buyers walk away. *Enforcement:* Dedicated "Before you rely on it", "Choose something else when", `email-clients.mdx`, and `accessibility.mdx` disclosures.
3. **White-Label Neutrality Inside Host Apps** — *What it costs us:* Zero "Powered by Mailquilt" viral watermarks inside embedded editors or exported HTML. *Enforcement:* Neutral default blue (`#2f54eb`) and zero branding in `packages/editor` (`docs/agents/design.md`).
4. **Refuse Corrupt Data, Never Guess** — *What it costs us:* Strict schema validation rejects malformed documents instead of silently "auto-fixing" sloppy integrations. *Enforcement:* `loadDocument()` refusal contract and `mq-error` event (`PROJECT.md` §4).

---

## 7. Voice Contrast Spec & Same-Fact Tone Invariance

| Dimension | Standard |
| --- | --- |
| We are | Direct, concrete, technically literate, candid about trade-offs, plain-spoken. |
| We are not | Hype-driven SaaS marketers, coy or punny (*no sewing/quilting puns in copy*, per `docs/agents/design.md`), defensive about rivals, or vague about constraints. |
| Sounds like | *"Compiles to table-and-MSO email HTML directly (+10 KB gz lazy chunk in the editor): no MJML runtime, no hosted server, and verified in Email on Acid."* |
| Does NOT sound like | *"An AI-powered all-in-one email platform that supercharges customer engagement seamlessly."* |
| Anti-references | Unverified superlative SaaS hero pages; all-green checkmark comparison tables; passive-aggressive rival takedowns. |
| Same-Fact Tone Invariance | Whether writing the homepage, GitHub README, Show HN comment, or docs reference, every factual claim (license, bundle size, Outlook limits, solo maintainer, non-goals) stays identical. |

### Visual Brand Equity (DBAs — Protect, Do Not Rebrand)
- **Priority DBAs:** `#D4380F` accent orange (verified `0` CIEDE2000 ΔE00 collisions against rival blues/purples/indigos/greens and WCAG AA compliant via `positioning.py dba-vis`), visible grid + dashed slot + lifted card grammar, and Space Grotesk display headings (`docs/brand/README.md`, `docs/agents/design.md`).

---

## 8. `§Corrections` (Withdrawn-Proof Blocklist)

| Date | Withdrawn / Retired Claim or Tag | Replacement / Rule |
| --- | --- | --- |
| `2027-01-02` | `"MJML renderer"` / GitHub topic `mjml` on `mailquilt/editor` / npm keyword `mjml` on `@mailquilt/editor` | Replaced in `1.0.0` by zero-dependency direct HTML compiler (`@mailquilt/renderer`). Keep `mjml` only when describing `@mailquilt/importers` (`importMjml`) or `@mailquilt/editor-cli`. |
| `2027-01-02` | `@mailquilt/mcp` / GitHub topic `mcp` / `@mailquilt/cli` / `@mailquilt/react` | Dropped or renamed before/at `1.0.0` (`#624`, `@mailquilt/editor-cli`, `@mailquilt/editor/react`). Never reference retired package names. |

## 9. `§Learnings` Ledger

| Date | Learning | Evidence | Status |
| --- | --- | --- | --- |
| `2027-01-02` | Hero H1 ("Build an email editor into your app") and title ("an open-source drag-and-drop email editor for your app") collided directly with Unlayer and Templatical and failed an independent Zero-Context Cold Buyer Logo-Swap pass. | `LIVE` competitor audit + `COLD_BUYER` subagent (`2027-01-02`) | `active` |
| `2027-01-02` | Listing 11 major capabilities in a single Finale fine-print sentence triggered cold-buyer skepticism ("too much surface area for a solo 1.0.0") rather than trust. | `COLD_BUYER` subagent (`2027-01-02`) | `active` |
| `2027-01-02` | Searching `"mailquilt"` surfaced the sibling AGPL-3.0 platform (`mailquilt/mailquilt`) ahead of MIT `mailquilt/editor`, creating commercial license-contagion risk unless "Mailquilt Editor (MIT)" is named explicitly. | `LIVE` search + `gh repo view` (`2027-01-02`) | `active` |
