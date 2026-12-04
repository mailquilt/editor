---
"@mailquilt/editor": patch
---

Fix pointer dragging startup, cancellation, file drop targeting, and non-Popover drag-ghost scaling; convert Merge Tags with trailing text or multiple tags committed in one IME composition; guard Paste below against concurrent reads and unrelated clipboard MIME types; preserve mixed-file paste refusal announcements and Row history reveal; and route remaining place and container lookups through `editor-places.ts`.
