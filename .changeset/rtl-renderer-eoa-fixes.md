---
"@mailquilt/renderer": patch
---

Fix RTL email rendering across clients (caught in Email on Acid #2): rewrite MJML's hardcoded `direction:ltr;text-align:left;` on `.mj-column-*` wrappers to `dir="rtl"` and `direction:rtl;text-align:right;`, add explicit `dir="rtl"` and `direction:rtl` on RTL paragraphs, headings, lists, list items, tables, and menus, and scope `reverseOutlookColumns` to section column cells so Menu Outlook tables aren't corrupted.
