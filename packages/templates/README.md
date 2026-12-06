# @mailquilt/templates

Production-ready Starter emails and Saved Rows for the Mail Quilt email editor, written in format v4 with zero runtime dependencies. Every Starter email and Saved Row is verified against `loadDocument()`, `renderEmail()`, `renderText()`, and `checkEmail()` with zero Problems — including WCAG AA contrast, Merge Tags, link clarity, and Gmail clip size.

```bash
npm install @mailquilt/templates
```

## Use with `<mail-quilt>`

```js
import "@mailquilt/editor";
import {
  SAVED_ROWS,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";

const editor = document.querySelector("mail-quilt");
editor.starterEmails = STARTER_EMAILS;
editor.savedRows = SAVED_ROWS;
editor.mergeTags = TEMPLATE_MERGE_TAGS;
```

## Use with `<mail-quilt-shell>`

```js
import "@mailquilt/editor";
import {
  SAVED_ROWS,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";

const shell = document.querySelector("mail-quilt-shell");
shell.starterEmails = STARTER_EMAILS;
shell.savedRows = SAVED_ROWS;
shell.mergeTags = TEMPLATE_MERGE_TAGS;
```

## Use with React

```tsx
"use client";

import { createEmail } from "@mailquilt/core";
import { MailQuiltShell } from "@mailquilt/react";
import {
  SAVED_ROWS,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";

const emptyEmail = { ...createEmail(), rows: [] };

export const EmailStudio = () => (
  <div style={{ height: "100dvh" }}>
    <MailQuiltShell
      heading="Campaigns"
      mergeTags={TEMPLATE_MERGE_TAGS}
      savedRows={SAVED_ROWS}
      starterEmails={STARTER_EMAILS}
      value={emptyEmail}
    />
  </div>
);
```

## Pick only what you need

Every Starter email and Saved Row is exported individually so bundlers tree-shake unused entries:

```ts
import {
  footerDark,
  founderLetter,
  headerWithNav,
  saasWelcome,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

const html = await renderEmail(saasWelcome.email);
const text = renderText(saasWelcome.email);
const problems = await checkEmail(saasWelcome.email, {
  html,
  mergeTags: TEMPLATE_MERGE_TAGS,
});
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

`STARTER_EMAIL_CATEGORIES` and `SAVED_ROW_CATEGORIES` provide display labels and descriptions for grouping items in your own UI, and `TEMPLATE_MERGE_TAGS` exports the shared Merge Tag list (including `unsubscribe: true` on `unsubscribe_url`).

[Docs](https://editor.mailquilt.com/docs) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
