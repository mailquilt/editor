<script lang="ts">
  import "@mailquilt/editor";
  import type { EmailDocument, MailquiltEditor } from "@mailquilt/editor";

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

  let editor: MailquiltEditor;
  let email = $state.raw(savedEmail());
  let html = $state("");
  let loadError = $state("");

  const save = (next: EmailDocument) => {
    email = next;
    try {
      localStorage.setItem("email", JSON.stringify(next));
    } catch {
      // Storage is blocked or full.
    }
  };

  const exportHtml = async () => {
    try {
      html = await editor.exportHtml();
    } catch (error) {
      loadError = error instanceof Error ? error.message : String(error);
    }
  };
</script>

<main>
  <mailquilt-editor
    bind:this={editor}
    value={email}
    onmq-change={(event) => save(event.detail.document)}
    onmq-error={(event) => (loadError = event.detail.reason)}
  ></mailquilt-editor>
  <button onclick={exportHtml} type="button">Export HTML</button>
  <output id="exported-html">{html}</output>
  <output id="load-error">{loadError}</output>
</main>
