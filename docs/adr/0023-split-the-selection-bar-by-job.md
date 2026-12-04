# Split the Selection bar by job

The Selection bar's one module, `selection-bar.ts`, was 4,372 lines and did seven jobs: the CSS for all of it, what the bar has open, the settings of what's selected, which controls the bar shows, how each control draws, the bar itself, and More. Each job is now a module of its own (#394). The bar is still the one from [ADR 0021](./0021-three-modes-and-a-selection-bar.md), and nothing it shows or does changes.

## How

- `bar-panels.ts` has what the bar has open: a popover, the chip's menu or More, and the Rows whose padding shows each side. It closes them on a press or focus outside, and says where focus goes back to.
- `bar-sections.ts` has what's selected, as a Target, and its settings as sections of fields: a Block's, its Box's, a Row's, a Column's and the email's, with what a field shows while it's unset, and in the Phone view, the Phone values.
- `bar-controls.ts` says what the bar shows: each Block's, Row's, Column's and the email's controls, which keys each shows, and so where a field is shown (`fieldShownIn`) and which fields More has. It also has the actions of what's selected, Move, Duplicate and Delete, which the bar shows and More does too where the bar is short of room, or on a phone.
- `bar-control-views.ts` draws each control and its popover: a field, a number, a switch, a choice, a color, a button that opens a popover, a Row's padding, layout, Upload and a Video's play button. More draws a popover's button and the play button with these too.
- `more-panel.ts` draws More: the settings the bar doesn't show, a Block's Box, where it shows, and the less common actions, floating, docked, or on a phone as a sheet.
- `selection-bar.ts` draws the bar: its chip and the chip's menu, its controls in a row, its actions and Add, and fits it to its room.
- `row-thumbnail.ts` draws a layout as its Column widths, which the bar, the Add panel, the Canvas and the Rows list use, and its CSS, which the element adds to its styles as it does each panel's.

Each module keeps the CSS for what it draws. `selectionBarStyles` puts them in an order: the controls', then the bar's, then More's. Some of the bar's rules for a phone have the same weight as a control's rule and win because they come later, such as the one that makes a phone's buttons 44px tall. The order keeps every rule winning where it did. Rules that two parts share, such as a menu item's look, which the chip's menu and More's actions both have, stay with the bar.

Once, by hand, for this split, the computed style of every element in the bar, More, the sheets and the layouts was compared before and after, in Chromium at 1280px, 1500px and 375px, with each type of Block, a Row, a Column and the email selected, and with a popover, the chip's menu, More or the Add panel open. Nothing changed, apart from which line of one phone sheet the pointer rested on, which differs between two runs of the old code too. With the controls' styles after the bar's, a phone's buttons were 32px tall instead of 44px, which is how the order was found. No test keeps this: the browser suites, in all three browsers, check what the bar does, not its CSS.

## Alternatives

- **One module of styles for the whole bar.** The order would stay as written, without depending on how the parts are put together, but a change to a control would mean two files far apart, as before.
- **The actions with the bar, in `selection-bar.ts`.** That's where they show, but More shows them too, and the bar draws the floating More. Each module would import the other.
- **Keep one file.** It's what the next change to the bar would have to read whole, and a change to one control was a diff in a file of seven jobs.

## Consequences

- A new control is a line in `bar-controls.ts`, and how it draws, if it's a new kind, goes in `bar-control-views.ts`.
- A new setting of a Block shows in More until `bar-controls.ts` gives it a control.
- A CSS rule that has to win over another part's at the same weight goes in the part that comes later in `selectionBarStyles`, or is given more weight.
- The modules import each other's types in both directions, but code in one direction only: the bar uses More, and both use the sections, controls and control views, none of which uses the bar or More.

## Amendment, 2026-12-04 (Studio v2)

In Studio v2 (#492), `selection-bar.ts` now renders only the compact phone bottom dock and the narrow-desktop Inspector toggle pill, while `more-panel.ts` + `inspector-controls.ts` render the unified Right Inspector (desktop) and Inspector bottom sheet (phone). `bar-sections.ts`, `bar-controls.ts`, `bar-panels.ts`, and `bar-control-views.ts` retain their single-responsibility split underneath both surfaces.
