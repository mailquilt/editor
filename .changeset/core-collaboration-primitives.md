---
"@mailquilt/core": minor
---

Add real-time collaboration primitives and review contracts to `@mailquilt/core`:

- Export `loadOperations()`, `validateOperation()`, and `loadHtmlOperations()` using Mail Quilt's strict Valibot schemas (including URL-scheme checks and custom block validators) so untrusted remote operations are validated identically to local commands.
- Add atomic `Editor.applyRemote()` and `HtmlEditor.applyRemote()` that apply validated remote operations without polluting local undo/redo, close any open `mergeKey`, enforce whole-document invariants, and make local `undo()`/`redo()` resilient when remote edits remove earlier targets.
- Pass `ChangeMeta` (`{ origin: "local" | "remote" | "undo" | "redo" }`) as the second argument to `subscribe()` listeners so transports can avoid echoing remote edits.
- Export pure TypeScript presence and threaded comment contracts (`CollaboratorPresence`, `PresenceTarget`, `CommentThread`, `CommentTarget`, `CommentMessage`, `CommentAuthor`, `ChangeMeta`, `ChangeOrigin`, `ApplyRemoteResult`).
