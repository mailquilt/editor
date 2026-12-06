# 0.5.0 design: Simple writing mode (#500)

Three candidate directions for **Simple** (`preset="simple"`), Mail Quilt's distraction-free writing layout built on the same `BlocksDocument` v4 as **Studio** (`preset="studio"`).

**Picked direction (2026-12-06):** **Direction A — Quiet Sheet**. `#500` builds to Direction A (`a01`–`a03` in `mockups.html` and Direction A in `preview.html`).

## Job, audience, and copy

- **Job.** Let a founder, product manager, or marketer write a clean email as fast as writing a note, inserting headings, buttons, images, and dividers inline with `/` without managing rows, rails, or a permanent Inspector.
- **Who arrives.** A host app user opening either a Simple-only editor (`preset="simple"`) or switching from Studio to Simple to focus on writing.
- **What they need to know.** Where the cursor is, how to insert a Block (`/`, or `+` on touch), whether they are in Simple or Studio (when switching is enabled), and how to adjust a non-text Block (Button, Image, Divider, etc.) without losing flow.
- **What they do next.** Type directly in the email, type `/` to add a Block, highlight words to format or insert a Merge Tag, click a Button/Image to tweak its link or color, or switch to Style / Check / Studio.

## States covered

| State | What shows |
| --- | --- |
| Writing (default) | Centered email, left rail and Right Inspector hidden; quiet empty-line hint `"Type / to insert a block"` |
| Slash menu open (`/`) | Origin-anchored searchable popover below cursor; arrow keys + Enter insert, Escape dismisses; respects `blocks` allowlist |
| Text selected | Existing floating text format bar (Bold, Italic, Underline, Link, List, Merge Tag) above selection |
| Non-text Block selected | Compact contextual quick bar for the Block's 2–3 core props (e.g. Button link, fill, align) + `More` to slide open the Inspector drawer |
| Empty email | Clean single-column starter sheet with cursor ready in the first paragraph and `"Write your email, or type / to insert a block…"` |
| Phone (`390px`) | Full-width email, compact top bar, bottom `+` insert pill + contextual settings trigger opening existing `<dialog>` modal sheets |
| Dark theme | Exact `theme="dark"` `--mq-*` tokens from `packages/editor/src/theme.ts`; email paper keeps its own colors |

## Directions

1. **Direction A — Quiet Sheet (Recommended).** Keeps the familiar Studio v2 workspace desk and elevated paper card, removes the left rail and permanent Right Inspector, adds an inline `/` slash menu and a floating contextual quick bar above non-text Blocks, and keeps a subtle `Simple | Studio` pill + on-demand `Inspector` toggle in the top bar. Zero visual whiplash when switching to Studio or Check.
2. **Direction B — Seamless Canvas.** Dissolves the workspace desk into a borderless Notion/Loops-style document surface with a ghost top bar, a paragraph gutter `+` handle beside `/`, and inline-expanding controls beneath non-text Blocks.
3. **Direction C — Floating Command Dock.** Moves Edit/Style/Check and `+ Insert` into a centered Figma-UI3-style floating bottom capsule that morphs into quick controls when a non-text Block is selected, keeping the top bar minimal and the email canvas 100% clear.

## Viewing the mockups

- `preview.html`: Interactive comparison viewer (rendered inline in T3 Code) switching across Directions A/B/C, Light/Dark, Desktop/Phone, and all key states.
- `mockups.html`: Full-resolution `1440px` desktop and `390px` phone frames for side-by-side archival inspection and Playwright screenshot capture once a direction is picked.
