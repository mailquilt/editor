# Three Modes and a Selection bar instead of a side panel

The editor has three Modes, Edit, Style and Check, each with one job: change the email, set how the whole email looks, and see it in an inbox with its Problems before exporting. In Edit, the selected Block's or Row's settings and actions are in one Selection bar above the Canvas, the Rows list is beside it, and there's no side panel. Check takes the place of the Preview dialog.

Until now one side panel did three jobs: it listed Blocks and Rows to add, showed the email's settings, and swapped both for the selected Block's or Row's settings. Adding something meant going back to a tab first, the email's settings were one tab among many, and nothing told a person what would go wrong for readers until they opened Preview and looked. A side panel also keeps about 320px of a host's page all the time, inside apps that often have a sidebar of their own.

## Considered options

- **Keep the side panel and restyle it.** Mocked up first and judged average next to competitors: it moved today's pieces around without changing what a person has to do.
- **One screen with everything in it**, a panel with Settings, Style and Problems tabs. It keeps everything in view but crowds it, as competitors' panels are.
- **Floating settings beside the selection.** It gives the email the most room, but on a laptop the card covers the email and moves with every selection.

## Consequences

- Every Block's settings have to fit the Selection bar. Today's Blocks have at most five, and settings that belong to the whole email move to Email style. A future Block with more opens a larger panel from the bar's "More" button rather than growing the bar.
- Tab from the selected Block reaches the Selection bar, one stop with arrow keys between its buttons, as the toolbars are today. This changes where ADR 0020's Tab path ends.
- Below 640px the editor works, with the Selection bar docked at the bottom and sheets for adding and the Selection bar's panels, and Style and Check at the bottom under the email, instead of the narrow notice.
- Hosts that build their own page around `<mail-quilt>` get the Modes too. The Shell adds the email's name, its save status, Export and its messages to the same top bar.

## Amendment, 2026-12-04

The Consequences above reflect the initial design before Box settings (`#323`), Show on (`#324`), and the Menu (`#326`) and Video (`#327`) Blocks shipped in `0.4.0`. Every Block now has more than five settings (including Box padding, background, border, and corners, and Show on). The Selection bar (`packages/editor/src/bar-controls.ts`) shows each Block's two to four most-used controls (and fewer on phones), while `More` (`more-panel.ts`) shows the remaining settings, Box controls, Show on, and less common actions.

## Amendment, 2026-12-04 (Studio v2)

Superseded for desktop layouts by Studio v2 (#492): keeping settings split across a top horizontal Selection bar, popovers, and a separate More drawer left users hunting for controls. On desktop (`>= 640px`), the horizontal Selection bar is replaced by a unified docked Right Inspector (`more-panel.ts` + `inspector-controls.ts`, with inline Padding, Border, Corners, and Video Play controls, breadcrumbs, and live Email settings when nothing is selected; floating behind a sticky toggle pill on narrow desktop), paired with a 44px left icon rail (`left-rail.ts`) and outer-margin Block/Row quick actions (`canvas.ts`). On phones (`< 640px`), the compact bottom dock (`selection-bar.ts`) and modal Inspector sheet remain. The three Modes (`Edit`, `Style`, `Check`) from this ADR stay unchanged.

## Amendment, 2026-12-16 (Unified Email Style in Edit Mode)

With the docked Right Inspector established in Studio v2, a dedicated **Style Mode** became redundant: it swapped the Right Inspector for a second 320px right sidebar holding the other half of the email's settings while splitting `Language` (Edit) from `Direction` (Style) and `Width` (Edit) from `Page`/`Email` colors (Style). Style Mode is removed, leaving two Modes (`Edit` and `Check`). All Email style controls (`Colors`, `Text`, `Button corners`) and `Layout & Inbox` (`Width`, `Preheader`, `Language`, `Direction`) live together in the unified `Email` Inspector inside Edit Mode, delegating color picking to the single shared `color-picker.ts` while leaving the Block/Row/Column Inspector chrome and Edit canvas unchanged. Host apps that lock brand styling externally use `hideEmailStyle` / `hide-email-style` instead of omitting `"style"` from `modes`.
