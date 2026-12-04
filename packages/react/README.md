# @mailquilt/react

The Mail Quilt email editor for React 18 and 19: `MailQuilt`, the editor, and `MailQuiltShell`, a whole editor page with Import, Export and saving in the browser.

[![Using the Mail Quilt editor in the Playground: opening the Add panel in Edit mode, reviewing Email style in Style mode, checking Desktop and Phone inbox previews and pre-export checks in Check mode, and switching to Phone view](https://editor.mailquilt.com/editor-demo.gif)](https://editor.mailquilt.com/playground)

```bash
npm install @mailquilt/react
```

```tsx
"use client";

import { MailQuilt } from "@mailquilt/react";
import type { BlocksDocument, MailQuiltElement } from "@mailquilt/react";
import { useRef, useState } from "react";

interface EditorProps {
  savedEmail: BlocksDocument;
  send: (html: string | undefined) => void;
}

export const Editor = ({ savedEmail, send }: EditorProps) => {
  const editor = useRef<MailQuiltElement>(null);
  const [email, setEmail] = useState(savedEmail);

  return (
    <>
      <MailQuilt
        onChange={setEmail}
        onError={(reason) => console.log(reason)}
        ref={editor}
        value={email}
      />
      <button
        type="button"
        onClick={async () => send(await editor.current?.exportHtml())}
      >
        Send
      </button>
    </>
  );
};
```

Pass the email you saved for this person, or `createEmail()` for a new one, from `@mailquilt/core`, which you install too: `npm install @mailquilt/core`. Without an email, the editor is empty.

On the server it renders an empty `<mail-quilt>`, and the editor loads in the browser.

`MailQuiltShell` is a whole editor page: the editor with a header, Import and Export, and messages. Give its parent a height. With `saveKey`, it keeps the email in the browser. `actions` picks its buttons, and `heading` is the text in its header:

```tsx
import { createEmail } from "@mailquilt/core";
import { MailQuiltShell } from "@mailquilt/react";

const initialEmail = createEmail();

export const EmailPage = () => (
  <div style={{ height: "100dvh" }}>
    <MailQuiltShell
      actions={["export-html", "export-json"]}
      heading="Newsletter"
      saveKey="my-app:email"
      value={initialEmail}
    />
  </div>
);
```

[Docs](https://editor.mailquilt.com/docs/react) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
