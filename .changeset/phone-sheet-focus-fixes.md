---
"@mailquilt/editor": patch
---

Phone sheet focus, navigation, and Check fix note fixes:

- Exhausting Redo in the top bar's menu, or undoing a Row in the Rows sheet, keeps focus inside the open modal sheet rather than sending it behind the dialog.
- Duplicate, Select Row, and Paste below in More close More on a phone when they add or select, so focus lands on the new Block or the Selection bar's chip.
- Check's fix note renders inside the open More or popover sheet when fixing a field there on a phone, so the sheet doesn't cover it.
- Closing the Rows sheet with Back, Done, Escape, or a tap on the dimmed email returns to the top bar's menu with focus on Rows.
- Dragging a phone sheet's grab handle acts only on a primary button press.
