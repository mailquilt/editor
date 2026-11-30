---
"@mailquilt/editor": patch
---

A web font that failed to load is tried again when someone picks it again, and the email draws in it if it loads, so a font whose server was down for a moment no longer stays in its fallback until the page reloads. The editor doesn't try it again each time it draws, so a server that's still down isn't asked over and over. Nothing changes for a host.
