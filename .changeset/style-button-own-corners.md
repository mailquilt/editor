---
"@mailquilt/editor": patch
---

In Style, a Button with corners of its own is no longer marked as changed by Button corners, which it keeps, and is marked as keeping its own instead. Selected, it says so, with a button to give it the Email style's corners and one to give every Button its own. That adds four IDs to `STRINGS`: `style.own.buttonCorners`, `style.own.buttonCornersWhy`, `style.own.buttonCornersMatch` and `style.own.buttonCornersShare`.
