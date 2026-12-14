import { MailQuilt } from "@mailquilt/react";
import type { EmailDocument, MailQuiltElement } from "@mailquilt/react";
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
  const editor = useRef<MailQuiltElement>(null);
  const [email, setEmail] = useState(savedEmail);
  const [html, setHtml] = useState("");
  const [loadError, setLoadError] = useState("");

  return (
    <main>
      <MailQuilt
        onChange={(next) => {
          setEmail(next);
          try {
            localStorage.setItem("email", JSON.stringify(next));
          } catch {
            // Storage is blocked or full.
          }
        }}
        onError={setLoadError}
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
