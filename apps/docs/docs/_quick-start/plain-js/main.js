import "@mailquilt/editor";
import { starterEmail } from "./starter-email.js";

const editor = document.querySelector("mailquilt-editor");

/** The saved email, or the starter email if none can be read. */
const savedEmail = () => {
  try {
    const saved = localStorage.getItem("email");
    return saved ? JSON.parse(saved) : starterEmail;
  } catch {
    // Storage is blocked, or what's saved isn't JSON.
    return starterEmail;
  }
};

editor.addEventListener("mq-change", (event) => {
  try {
    localStorage.setItem("email", JSON.stringify(event.detail.document));
  } catch {
    // Storage is blocked or full.
  }
});
editor.addEventListener("mq-error", (event) => {
  document.querySelector("#load-error").textContent = event.detail.reason;
});
editor.value = savedEmail();

document.querySelector("#export").addEventListener("click", async () => {
  try {
    document.querySelector("#exported-html").textContent =
      await editor.exportHtml();
  } catch (error) {
    document.querySelector("#load-error").textContent =
      error instanceof Error ? error.message : String(error);
  }
});
