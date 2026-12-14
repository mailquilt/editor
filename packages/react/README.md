# @mailquilt/react

React 18 and 19 components for the Mail Quilt drag-and-drop email editor: `MailQuilt` (embeddable editor) and `MailQuiltShell` (full editor page with Export, Import, messages, and browser saving). SSR-safe for Next.js App Router and Pages Router.

[![Using the Mail Quilt editor in the Playground: opening the Add panel in Edit mode, reviewing Email style in Style mode, checking Desktop and Phone inbox previews and pre-export checks in Check mode, and switching to Phone view](https://editor.mailquilt.com/editor-demo.gif)](https://editor.mailquilt.com/playground)

Part of the [Mail Quilt](https://editor.mailquilt.com/docs/packages) suite — free, MIT-licensed packages for adding a drag-and-drop email editor to any web app.

## Prerequisites

- **React:** `^18.0.0 || ^19.0.0` (peer dependency).
- **Browsers:** Chrome/Edge 111+, Firefox 121+, Safari 16.4+. Renders an empty custom element safely on the server and loads the editor in the browser.
- **ES modules only** (`"type": "module"`). Installs `@mailquilt/editor` automatically — you don't need to install both.

## Install

```bash
npm install @mailquilt/react
```

Install `@mailquilt/core` too if you create blank emails with `createEmail()` or validate JSON in code:

```bash
npm install @mailquilt/core
```

## Quick start

### Embed `MailQuilt` in a React component

```tsx
"use client";

import { MailQuilt } from "@mailquilt/react";
import type { EmailDocument, MailQuiltElement } from "@mailquilt/react";
import { useRef, useState } from "react";

interface EditorProps {
  savedEmail: EmailDocument;
  onSend: (html: string) => Promise<void>;
}

export function EmailEditor({ savedEmail, onSend }: EditorProps) {
  const editorRef = useRef<MailQuiltElement>(null);
  const [email, setEmail] = useState<EmailDocument>(savedEmail);
  const [error, setError] = useState<string | null>(null);

  const handleSend = async () => {
    try {
      const html = await editorRef.current?.exportHtml();
      if (html) await onSend(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  };

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <MailQuilt
        onChange={setEmail}
        onError={setError}
        ref={editorRef}
        value={email}
      />
      <button onClick={handleSend} type="button">
        Send
      </button>
    </>
  );
}
```

### Drop in a full editor page with `MailQuiltShell`

Give `MailQuiltShell`'s parent a height (it scrolls internally). Include `"use client";` in Next.js App Router whenever you pass callbacks such as `onChange` or `onError`; a Shell using only `saveKey` and static props can stay a Server Component:

```tsx
"use client";

import { createEmail } from "@mailquilt/core";
import { MailQuiltShell } from "@mailquilt/react";

const initialEmail = createEmail();

export function EmailPage() {
  return (
    <div style={{ height: "100dvh" }}>
      <MailQuiltShell
        actions={["export-html", "export-json"]}
        heading="Newsletter"
        saveKey="my-app:newsletter"
        value={initialEmail}
      />
    </div>
  );
}
```

## Key exports & props

- **Components:** `MailQuilt` and `MailQuiltShell`, forwarding every `<mail-quilt>` property as a typed React prop (`value`, `onChange`, `onError`, `onPresenceChange`, `theme`, `chrome`, `preset`, `blocks`, `modes`, `uploadImage`, `media`, `pickImage`, `fonts`, `mergeTags`, `mergeTagSyntax`, `personas`, `starterEmails`, `savedRows`, `onSaveRow`, `customBlocks`, `allowHtmlBlock`, `allowHtmlMode`, `importHtml`, `brand`, `compatibility`, `checkLinks`, `checkRules`, `canLock`, `canUnlock`, `onSyncedRowChange`, `availableLocales`, `presence`, `comments`, `currentUser`, `onCreateComment`, `onReplyComment`, `onResolveComment`, `onDeleteComment`, `richTextPlugins`, `ai`, `sender`, `sendTest`, `socialIconsUrl`, `strings`, `subject`, `children` for `slot="header-start"` / `slot="header-end"` controls, and `ref`). `MailQuiltShell` adds `heading`, `actions`, `saveKey`, and `importEmail`.
- **Custom Blocks re-exports:** `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, plus all Mail Quilt TypeScript types (`EmailDocument`, `BlocksDocument`, `HtmlDocument`, `MailQuiltElement`, `MailQuiltShellElement`, `MailQuiltProps`, `MailQuiltShellProps`, etc.).

## Important defaults and gotchas

- **Type state as `EmailDocument`, not `BlocksDocument`:** `onChange` emits `EmailDocument` (`BlocksDocument | HtmlDocument`) so Format `v7` Full HTML mode works seamlessly. Typing `useState<BlocksDocument>` fails TypeScript compilation on `onChange={setEmail}`.
- **Server-side rendering:** `theme`, `chrome`, and `preset` render as HTML attributes on the server to prevent layout or theme flashes; JS object/callback props attach automatically once the custom element upgrades in the browser.
- **Avoid resetting `value` from server save responses:** Passing the latest `email` from `onChange` back to `value` is safe, but setting an older response clears undo history. For imperative edits from outside the canvas, call `editorRef.current?.apply(command)`.

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) — `createEmail()`, `loadDocument()`, Commands, and Operations.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) — Render saved JSON to HTML and plain text on your server.
- [`@mailquilt/templates`](https://www.npmjs.com/package/@mailquilt/templates) — 16 MIT Starter emails and 16 Saved Rows.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers) — Pass `importEmail` to `MailQuiltShell` to import Unlayer, Beefree, MJML, and HTML.
- [`@mailquilt/ai`](https://www.npmjs.com/package/@mailquilt/ai) — Pass `createAiClient()` to the `ai` prop for BYO AI assistance.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor) — Underlying Web Components and `@mailquilt/editor/locales` UI translations.

[Docs](https://editor.mailquilt.com/docs/react) · [Next.js guide](https://editor.mailquilt.com/docs/nextjs) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
