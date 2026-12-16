---
"@mailquilt/editor": patch
---

Polish Media Library card and sidebar folder motion:

- Remove per-frame `box-shadow` transition on `.media-tile` cards while keeping smooth border color and press scale feedback.
- Remove press scaling on full-width sidebar folder rows and phone segmented folder strip items (`.media-folder-item`) to match other navigation rows and segmented controls, and transition `.media-folder-item .icon` opacity cleanly with label color on hover.
