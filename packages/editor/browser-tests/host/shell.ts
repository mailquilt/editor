import "../../src/index.js";
import { emailWith } from "./email.js";

const params = new URLSearchParams(window.location.search);

/** A newer version than this editor can read, so it's refused. */
const refusedEmail = { ...emailWith([[["Refused"]]]), version: 999 };

const shell = document.createElement("mail-quilt-shell");
const actions = params.get("actions");
if (actions !== null) {
  shell.setAttribute("actions", actions);
}
const saveKey = params.get("save-key");
if (saveKey) {
  shell.setAttribute("save-key", saveKey);
}
if (params.has("allow-html-mode")) {
  shell.allowHtmlMode = true;
}
if (params.has("importers")) {
  const loadImporters = async () => {
    const { importEmail } = await import("@mailquilt/importers");
    shell.importEmail = importEmail;
  };
  void loadImporters();
}
const frame = document.querySelector<HTMLElement>('[data-testid="frame"]');
// Narrower than 640px, where the editor is laid out for a phone.
if (params.has("narrow")) {
  frame?.style.setProperty("width", "500px");
}
frame?.append(shell);

/** Many Rows, so the email is taller than the Shell and scrolls inside it. */
const longEmail = () =>
  emailWith(Array.from({ length: 30 }, () => [["Hello"]]));

const firstEmail = () => {
  if (params.has("refused-first")) {
    return refusedEmail;
  }
  return params.has("long") ? longEmail() : emailWith([[["Hello"]]]);
};

// The listener straight after `value`, as the quick start does. A host that
// sets `value` only later, as React does, leaves it out.
if (!params.has("late-value")) {
  shell.value = firstEmail();
}
shell.addEventListener("mq-error", ({ detail }) => {
  const errors = document.querySelector('[data-testid="errors"]');
  if (errors) {
    errors.textContent += detail.reason;
  }
});

let changes = 0;
shell.addEventListener("mq-change", () => {
  changes += 1;
  const count = document.querySelector('[data-testid="change-count"]');
  if (count) {
    count.textContent = String(changes);
  }
});
