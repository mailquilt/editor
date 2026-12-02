---
"@mailquilt/editor": minor
---

Accessibility, focus-ring contrast, forced-colors, and layout fixes:

- Focusable controls marked `aria-disabled` (empty-email Modes tabs, disabled More actions and phone tiles, and Send a test while waiting for Check) fade only their contents instead of the button itself, keeping `:focus-visible` focus rings at full contrast in both light and dark themes.
- Faded off-device Blocks and Rows fade only their content containers (`.padded-block` and `.text-block`) so nested toolbars, Merge Tag pickers, Add pickers, tags, and handles stay at full opacity and nested fades do not multiply.
- Disabled empty-email Modes tabs, More actions and phone tiles, Shell desktop and phone Export menu buttons, and Send a test (including while sending) expose their tooltip reason programmatically via `aria-describedby`.
- In `forced-colors: active` mode, borders and outlines keep the Add panel search focus ring, the current Row in expanded/collapsed desktop lists and the phone Rows sheet, checked Button corner tiles and previews, and selected or active Font options visible.
- Long tooltips wrap cleanly inside the viewport instead of clipping on a single line; keyboard focus overrides resting hover tooltips and Style setting highlights on the Canvas even after `Escape` dismissal; and phone tool fitting bounds Merge Tag pickers and batches DOM measurements before writes.
- In `hide` mode, Columns whose existing Blocks are all hidden show the empty-Column placeholder, keep empty-Column Add pickers open (closing them if a Row folds or hides), and map canvas drag-and-drop landing positions past hidden Blocks and Rows; folded Blocks keep inline strip margins; linkless Video Blocks keep their placeholder slot and proportional play-line spacing; and failed Social icons show a stand-in, reset when `socialIconsUrl` changes, and only set `lang` when icons render.

Breaking: `STRINGS`, `StringId` and `MailQuiltStrings` gain `check.testSending`, as with any new text:

- Still compiles: a partial translation typed `MailQuiltStrings`, and a full one spread from `STRINGS`.
- Stops compiling: a full translation typed `Record<StringId, string>` and written out ID by ID. Add the new ID to it.
