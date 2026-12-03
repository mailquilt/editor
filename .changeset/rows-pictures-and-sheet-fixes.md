---
"@mailquilt/editor": minor
---

Row picture fidelity, phone Rows sheet accessibility, and host list fixes:

- Row thumbnails in the Rows list, Starter email cards, and Saved Row cards now share the Canvas's Column and Block Box styles, vertical alignment, folded-block strip offsets, and `0px` Spacer padding.
- In the phone Rows sheet, an empty Row's accessible name now includes its visible `"Empty Row"` label, and each Row's Move up and Move down buttons name which Row they move.
- Deleting text Blocks now prunes their detached DOM from the Rows list cache even when the list is collapsed.
- Scaled host pages now convert screen and layout units when scrolling the current Row into view and positioning the Rows list `+` popover.
- Non-iterable `savedRows` and `starterEmails` values report a property-specific console error instead of throwing, and refused Starter email picks no longer leave partial rollbacks on the redo stack.

Breaking: `STRINGS`, `StringId` and `MailQuiltStrings` gain `rows.moveUp` and `rows.moveDown`, as with any new text:

- Still compiles: a partial translation typed `MailQuiltStrings`, and a full one spread from `STRINGS`.
- Stops compiling: a full translation typed `Record<StringId, string>` and written out ID by ID. Add the new IDs to it.
