import "@mailquilt/editor";
import type { EmailDocument, MailquiltEditor } from "@mailquilt/editor";
import { useRef, useState } from "react";

import { starterEmail } from "./starter-email";

/** The email saved in this browser, or the starter email if there's none. */
const savedEmail = (): EmailDocument => {
  try {
    const saved = localStorage.getItem("email");
    return saved ? JSON.parse(saved) : starterEmail;
  } catch {
    // Storage is blocked, or what's saved isn't JSON.
    return starterEmail;
  }
};

export const Editor = () => {
  const editor = useRef<MailquiltEditor>(null);
  const [email, setEmail] = useState(savedEmail);
  const [html, setHtml] = useState("");
  const [loadError, setLoadError] = useState("");

  return (
    <main>
      <mailquilt-editor
        onmq-change={(event) => {
          const next = event.detail.document;
          setEmail(next);
          try {
            localStorage.setItem("email", JSON.stringify(next));
          } catch {
            // Storage is blocked or full.
          }
        }}
        onmq-error={(event) => setLoadError(event.detail.reason)}
        ref={editor}
        value={email}
      />
      <button
        onClick={async () => {
          try {
            setHtml((await editor.current?.exportHtml()) ?? "");
          } catch (error) {
            setLoadError(
              error instanceof Error ? error.message : String(error)
            );
          }
        }}
        type="button"
      >
        Export HTML
      </button>
      <output id="exported-html">{html}</output>
      <output id="load-error">{loadError}</output>
    </main>
  );
};
