# @mailquilt/templates

24 production-ready Starter emails, 20 composable Saved Rows, a lightweight metadata catalog, and pure brand-hydration helpers for Mailquilt Editor, in Format `v7` with zero runtime dependencies and full tree-shaking.

Every entry is verified in CI against `loadDocument()`, `renderEmail()`, `renderText()`, and stream-aware `checkEmail()` with zero blocking Problems. Checks cover WCAG AA contrast, Merge Tags, descriptive link text, Gmail clipping ceilings (≤30 KB transactional, ≤80 KB marketing), and proper transactional vs. marketing footer compliance.

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app. [Preview all 24 Starter emails and 20 Saved Rows live](https://editor.mailquilt.com/templates).

## Prerequisites

- **Node.js `>=22`** or any modern browser.
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.
- **Zero runtime dependencies.**

## Install

```bash
npm install @mailquilt/templates
```

## Quick start

### Wire into `<mailquilt-editor>` or `<mailquilt-shell>`

```js
import { createEmail } from "@mailquilt/core";
import "@mailquilt/editor";
import {
  SAVED_ROWS,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";

const editor = document.querySelector("mailquilt-editor");
editor.starterEmails = STARTER_EMAILS;
editor.savedRows = SAVED_ROWS;
editor.mergeTags = TEMPLATE_MERGE_TAGS;

// Opening an email with zero Rows displays the Starter email picker
editor.value = createEmail({ empty: true });
```

### Rebrand the catalog for each customer (`applyBrand`)

Turn static starters into a white-label template library in one pure call. `applyBrand()` updates `settings.style` tokens, clamps button corners, picks WCAG-readable foreground ink on buttons and links, and optionally bakes static company values while leaving dynamic recipient Merge Tags untouched:

```ts
import { applyBrand, STARTER_EMAILS } from "@mailquilt/templates";

const brandedStarters = STARTER_EMAILS.map((starter) =>
  applyBrand(starter, {
    accentColor: "#0f766e",
    buttonBorderRadius: 6,
    headingFontFamily: "Georgia, 'Times New Roman', serif",
    values: {
      company_name: "Loomis Labs",
      website_url: "https://loomis.example",
    },
  })
);
```

### Filter by stream, vertical, tier, or search query

Import from `@mailquilt/templates/catalog` to render a picker or search index without bundling document JSON:

```ts
import {
  filterStarters,
  STARTER_EMAIL_CATALOG,
} from "@mailquilt/templates/catalog";

const transactional = filterStarters(STARTER_EMAIL_CATALOG, {
  stream: "transactional",
  vertical: "saas",
});
```

### Subpath exports (tree-shakeable)

- `@mailquilt/templates`: Full package (tree-shakeable individual exports)
- `@mailquilt/templates/starters`: All 24 Starter emails and `STARTER_EMAIL_CATEGORIES`
- `@mailquilt/templates/rows`: All 20 Saved Rows and `SAVED_ROW_CATEGORIES`
- `@mailquilt/templates/merge-tags`: `TEMPLATE_MERGE_TAGS`, `TRANSACTIONAL_MERGE_TAGS`, `SUBSCRIPTION_MERGE_TAGS`, `mergeTagsForStream()`
- `@mailquilt/templates/brand`: `applyBrand()`, `applyBrandToDocument()`, `applyBrandToRow()`, `contrastTextColor()`
- `@mailquilt/templates/catalog`: Metadata-only `STARTER_EMAIL_CATALOG`, `SAVED_ROW_CATALOG`, `filterStarters()`, `filterSavedRows()`

```ts
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";
import { mergeTagsForStream } from "@mailquilt/templates/merge-tags";
import { saasInvoice } from "@mailquilt/templates/starters";

const html = await renderEmail(saasInvoice.email);
const text = renderText(saasInvoice.email);
const problems = await checkEmail(saasInvoice.email, {
  html,
  mergeTags: mergeTagsForStream(saasInvoice.stream),
});
// problems.length === 0
```

## Included Starter emails (24)

| Export | Name | Category | Stream | Tier |
| --- | --- | --- | --- | --- |
| `wireframePlainLetter` | Plain letter | `wireframes` | `lifecycle` | `wireframe` |
| `wireframeSingleColumn` | Single-column layout | `wireframes` | `marketing` | `wireframe` |
| `wireframeFeatureSplit` | Two-column split | `wireframes` | `marketing` | `wireframe` |
| `wireframeDigestGrid` | Three-column grid | `wireframes` | `editorial` | `wireframe` |
| `verifyEmail` | Verify email | `auth` | `transactional` | `designed` |
| `oneTimeCode` | Verification code | `auth` | `transactional` | `designed` |
| `passwordReset` | Password reset | `auth` | `transactional` | `designed` |
| `teamInvite` | Team invitation | `auth` | `transactional` | `designed` |
| `securityAlert` | New sign-in alert | `auth` | `transactional` | `designed` |
| `saasInvoice` | Subscription receipt | `billing` | `transactional` | `designed` |
| `paymentFailed` | Payment failed | `billing` | `transactional` | `designed` |
| `orderConfirmation` | Order confirmation | `billing` | `transactional` | `designed` |
| `shippingUpdate` | Shipment dispatched | `billing` | `transactional` | `designed` |
| `welcomeEmail` | Welcome | `lifecycle` | `lifecycle` | `designed` |
| `trialEnding` | Trial ending | `lifecycle` | `lifecycle` | `designed` |
| `abandonedCart` | Saved cart reminder | `lifecycle` | `lifecycle` | `designed` |
| `winbackCheckIn` | Account check-in | `lifecycle` | `lifecycle` | `designed` |
| `editorialNewsletter` | Editorial newsletter | `editorial` | `editorial` | `designed` |
| `releaseNotes` | Monthly changelog | `editorial` | `editorial` | `designed` |
| `activityDigest` | Activity summary | `editorial` | `editorial` | `designed` |
| `productLaunch` | Product launch | `campaigns` | `marketing` | `designed` |
| `seasonalSale` | Promotional offer | `campaigns` | `marketing` | `designed` |
| `eventInvite` | Event invitation | `campaigns` | `marketing` | `designed` |
| `feedbackSurvey` | Feedback check-in | `campaigns` | `lifecycle` | `designed` |

## Included Saved Rows (20)

Neutral Saved Rows omit hardcoded button fills and radii so they automatically inherit the host email's **Email style** when dropped onto the canvas.

| Export | Name | Category | Inherits Email style |
| --- | --- | --- | --- |
| `headerWordmark` | Brand wordmark | `headers` | Yes |
| `headerNavigation` | Header with navigation | `headers` | Yes |
| `headerAnnouncement` | Announcement strip | `headers` | No (dark band) |
| `heroMinimal` | Left-aligned hero | `heroes` | Yes |
| `heroCentered` | Centered hero | `heroes` | Yes |
| `heroDarkBand` | Dark hero band | `heroes` | No (dark band) |
| `twoColumnCards` | Two-column highlights | `content` | Yes |
| `threeColumnRow` | Three-column grid | `content` | Yes |
| `pullQuote` | Pull quote | `content` | Yes |
| `numberedSteps` | Three-step checklist | `content` | Yes |
| `lineItemsTable` | Line-items table | `data` | Yes |
| `metadataTable` | Key-value details table | `data` | Yes |
| `codeBox` | Verification / promo code box | `data` | No (framed box) |
| `metricsStrip` | Key metrics strip | `data` | Yes |
| `ctaCard` | Action card | `conversion` | Yes |
| `ctaBandDark` | Dark CTA band | `conversion` | No (dark band) |
| `planCard` | Plan highlight card | `conversion` | Yes |
| `footerMarketing` | Marketing footer | `footers` | Yes |
| `footerTransactional` | Transactional footer | `footers` | Yes |
| `personalSignOff` | Personal sign-off | `footers` | Yes |

## Important defaults and gotchas

- **Stream-aware unsubscribe checks:** Transactional Starter emails (`auth` and `billing`) intentionally omit marketing unsubscribe links so recipients cannot opt out of password resets or receipts. Pass `mergeTagsForStream(starter.stream)` (or `TRANSACTIONAL_MERGE_TAGS`) when checking transactional emails with `checkEmail()`.
- **Why `createEmail({ empty: true })`:** `createEmail()` creates one Row with an empty Text Block by default. The editor only shows the Starter email start screen when `rows` is empty (`rows.length === 0`).
- **Native Format `v7`:** Every Starter email and Saved Row ships natively in Format `v7` (including semantic `Table` Blocks) with zero third-party images, zero Base64 strings, and zero SVGs.
- **Immutability:** Starter emails and Saved Rows are shared module-level constants. Use `applyBrand()` or `structuredClone()` before mutating them in place (passing them to `<mailquilt-editor>` or `createEditor()` clones automatically).

## Related packages

- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor): `<mailquilt-editor>` and `<mailquilt-shell>` Web Components.
- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core): `createEmail()`, `loadDocument()`, and Commands.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer): Render templates to HTML/plain text and run `checkEmail()`.

[Docs](https://editor.mailquilt.com/docs/templates) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
