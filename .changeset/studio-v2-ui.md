---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Launch the Studio v2 editor interface and Host-App DX controls:

- **Unified Right Inspector & inline controls:** Replaces the split desktop Selection bar + hidden More panel with a single docked Right Inspector (sticky toggle pill on narrow desktop, modal sheet on phones) featuring clickable breadcrumbs, Column quick-links, architectural inline Padding schematic, progressive inline Border, inline Video Play radio group, and SVG corner presets.
- **Floating icon-only left rail & outer-margin chrome:** Compact `44px` left rail for Rows, Add, and direct draggable blocks; outer-margin Block/Row tag, drag grip, and quick-action capsule.
- **1-line `--mq-accent` theming:** Setting `--mq-accent` automatically derives the accent palette in both light and dark themes while honoring all existing `--mq-*` tokens.
- **Host-App DX props & Shell slots:** Adds `blocks`, `modes`, and `chrome="floating" | "docked"` on `<mail-quilt>`, `<mail-quilt-shell>`, and React wrappers (`MailQuilt`, `MailQuiltShell`), plus `slot="header-start"` and `slot="header-end"` (visible in the desktop top bar and phone menu).
- **Breaking (public TypeScript types only):** Adds optional `blocks` and `modes` fields to the shipped `HostAppProperties` type in `@mailquilt/editor`, and adds optional `chrome` (`MailQuiltProps`, `MailQuiltShellProps`) and `children` (`MailQuiltShellProps`) props to the shipped React wrapper prop types in `@mailquilt/react`. Existing runtime applications and optional-prop consumers require no changes, but custom TypeScript implementations that exhaustively implement `HostAppProperties` or mirror these prop interfaces may need to account for the new optional fields.
