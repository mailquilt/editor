---
"@mailquilt/editor": patch
---

Fix `<mail-quilt-shell>` menu dismissal, async import/export guards, disabled Export state, and refusal sync:

- Close open desktop Shell menus (More and Export) on outside `pointerdown`, including clicks on a disabled Export button or non-button space inside `keepsFocus` controls.
- Clear open Export menu state immediately whenever the email becomes empty or all export actions are removed.
- Guard async JSON imports and HTML exports with a monotonic document generation counter, captured `save-key`, and `isConnected` check so stale async operations cannot overwrite newer emails, write under a different key, download stale HTML, or mutate notices on detached elements.
- Clear host refusal state when importing a valid JSON file identical to the open email, restore `"Saved"` when the host re-sets an unedited already-saved email after a refusal, preserve `"Not saved"` across `save-key` switches to empty keys while refused, ignore stale deferred `mq-error` microtasks after a synchronous valid `value`, hide the orphan phone export-disabled description when no export actions exist, and update `MailQuiltShell` JSDoc.
