---
"@mailquilt/editor": minor
---

In Style, a Button with corners of its own is no longer marked as changed by Button corners, which it keeps, and is marked as keeping its own instead. Selected, it says so, with a button to give it the Email style's corners and one to give every Button its own.

Breaking: `STRINGS`, `StringId` and `MailQuiltStrings` gain `style.own.buttonCorners`, `style.own.buttonCornersWhy`, `style.own.buttonCornersMatch` and `style.own.buttonCornersShare`, as with any new text:

- Still compiles: a partial translation typed `MailQuiltStrings`, and a full one spread from `STRINGS`.
- Stops compiling: a full translation typed `Record<StringId, string>` and written out ID by ID. Add the new IDs to it.
