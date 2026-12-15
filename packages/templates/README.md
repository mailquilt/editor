# @mailquilt/templates

16 production-ready Starter emails and 16 Saved Rows for the Mailquilt email editor, with zero runtime dependencies and full tree-shaking. Every entry is verified against `loadDocument()`, `renderEmail()`, `renderText()`, and `checkEmail()` with zero blocking Problems — including WCAG AA contrast, Merge Tags, descriptive link text, and Gmail 102 KB size limits.

Part of the [Mailquilt](https://editor.mailquilt.com/docs/packages) suite — free, MIT-licensed packages for adding a drag-and-drop email editor to any web app. [Preview all 16 Starter emails and 16 Saved Rows live](https://editor.mailquilt.com/templates).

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

### Wire into React

```tsx
import { createEmail } from "@mailquilt/core";
import "@mailquilt/editor";
import {
  SAVED_ROWS,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";

const emptyEmail = createEmail({ empty: true });

export function EmailStudio() {
  return (
    <div style={{ height: "100dvh" }}>
      <mailquilt-shell
        heading="Campaigns"
        mergeTags={TEMPLATE_MERGE_TAGS}
        savedRows={SAVED_ROWS}
        starterEmails={STARTER_EMAILS}
        value={emptyEmail}
      />
    </div>
  );
}
```

### Pick only what you need (tree-shakable & subpath exports)

Every Starter email and Saved Row is exported individually so bundlers drop unused entries. In Node.js or non-bundled ESM, use the subpath entrypoints (`@mailquilt/templates/starters`, `@mailquilt/templates/rows`, `@mailquilt/templates/merge-tags`) to load only what you need:

```ts
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";
import { TEMPLATE_MERGE_TAGS } from "@mailquilt/templates/merge-tags";
import { footerDark, headerWithNav } from "@mailquilt/templates/rows";
import { founderLetter, saasWelcome } from "@mailquilt/templates/starters";

const html = await renderEmail(saasWelcome.email);
const text = renderText(saasWelcome.email);
const problems = await checkEmail(saasWelcome.email, {
  html,
  mergeTags: TEMPLATE_MERGE_TAGS,
});
// problems.length === 0
```

## Included Starter emails (16)

| Export | Name | Category |
| --- | --- | --- |
| `founderLetter` | Founder letter | `editorial` |
| `saasWelcome` | SaaS welcome | `onboarding` |
| `productLaunch` | Product launch | `product` |
| `changelog` | Monthly changelog | `product` |
| `newsletter` | Editorial newsletter | `editorial` |
| `receipt` | Payment receipt | `transactional` |
| `passwordReset` | Password reset | `transactional` |
| `onboardingTip` | Onboarding tip | `onboarding` |
| `eventInvite` | Event invitation | `engagement` |
| `trialEnding` | Trial ending | `onboarding` |
| `reengagement` | Win-back check-in | `engagement` |
| `promoOffer` | Seasonal offer | `engagement` |
| `feedbackRequest` | Feedback request | `engagement` |
| `weeklyDigest` | Weekly digest | `editorial` |
| `videoSpotlight` | Video spotlight | `product` |
| `companyAnnouncement` | Company announcement | `editorial` |

## Included Saved Rows (16)

| Export | Name | Category |
| --- | --- | --- |
| `headerMinimal` | Minimal header | `header` |
| `headerWithNav` | Header with navigation | `header` |
| `heroCentered` | Centered hero | `hero` |
| `heroSplit` | Split hero | `hero` |
| `featureGridTwoCol` | Two-column features | `content` |
| `featureGridThreeCol` | Three-column benefits | `content` |
| `statStrip` | Key metrics strip | `content` |
| `testimonialQuote` | Customer testimonial | `content` |
| `ctaBannerDark` | Dark CTA banner | `cta` |
| `ctaBannerSoft` | Soft CTA card | `cta` |
| `pricingHighlight` | Pricing highlight | `content` |
| `videoCard` | Video spotlight | `content` |
| `founderSignOff` | Founder sign-off | `content` |
| `socialBar` | Social links bar | `footer` |
| `footerLight` | Light footer | `footer` |
| `footerDark` | Dark footer | `footer` |

`STARTER_EMAIL_CATEGORIES` and `SAVED_ROW_CATEGORIES` provide display labels and descriptions for grouping items in your own UI, and `TEMPLATE_MERGE_TAGS` exports the 32 shared Merge Tags used across the templates (including `unsubscribe: true` on `unsubscribe_url`).

## Important defaults and gotchas

- **Why `createEmail({ empty: true })`:** `createEmail()` creates one Row with an empty Text Block by default. The editor only shows the Starter email start screen when `rows` is empty (`rows.length === 0`).
- **Native Format `v7`:** Every Starter email and Saved Row ships natively in Format `v7`, so writing a template straight to disk passes `mailquilt check --strict` without migration.
- **Do not mutate exported singletons in place:** Starter emails and Saved Rows are shared module-level constants. Clone with `structuredClone()` before mutating them in your own code (passing them to `<mailquilt-editor>` or `createEditor()` clones automatically).
- **Custom `mergeTags` lists:** If you replace `TEMPLATE_MERGE_TAGS` with your own list that omits tags referenced in a Starter email, `checkEmail()` will flag `unknown-merge-tag` until those tags are replaced or merged.

## Related packages

- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor) — `<mailquilt-editor>` and `<mailquilt-shell>` Web Components.
- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) — `createEmail()`, `loadDocument()`, and Commands.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) — Render templates to HTML/plain text and run `checkEmail()`.

[Docs](https://editor.mailquilt.com/docs/templates) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
