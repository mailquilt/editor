// Tests declarative React 19 initial `value` refusal with `value` passed
// before `onmq-error`.
import "@mailquilt/editor";
import type { EmailDocument } from "@mailquilt/editor";
import { useState } from "react";
import { createRoot } from "react-dom/client";

const invalidDocument = {
  kind: "blocks",
  rows: [],
  version: 999,
} as unknown as EmailDocument;

const InitialErrorApp = () => {
  const [loadError, setLoadError] = useState("");
  return (
    <main>
      <mailquilt-editor
        value={invalidDocument}
        onmq-error={(event) => setLoadError(event.detail.reason)}
      />
      <output data-testid="load-error" id="load-error">
        {loadError}
      </output>
    </main>
  );
};

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(<InitialErrorApp />);
}
