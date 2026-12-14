# @mailquilt/core

## 0.11.0

### Minor Changes

- fe4058f: Add real-time collaboration primitives and review contracts to `@mailquilt/core`:
  
  - Export `loadOperations()`, `validateOperation()`, and `loadHtmlOperations()` using Mail Quilt's strict Valibot schemas (including URL-scheme checks and custom block validators) so untrusted remote operations are validated identically to local commands.
  - Add atomic `Editor.applyRemote()` and `HtmlEditor.applyRemote()` that apply validated remote operations without polluting local undo/redo, close any open `mergeKey`, enforce whole-document invariants, and make local `undo()`/`redo()` resilient when remote edits remove earlier targets.
  - Pass `ChangeMeta` (`{ origin: "local" | "remote" | "undo" | "redo" }`) as the second argument to `subscribe()` listeners so transports can avoid echoing remote edits.
  - Export pure TypeScript presence and threaded comment contracts (`CollaboratorPresence`, `PresenceTarget`, `CommentThread`, `CommentTarget`, `CommentMessage`, `CommentAuthor`, `ChangeMeta`, `ChangeOrigin`, `ApplyRemoteResult`).

## 0.10.0

### Minor Changes

- ba23347: Add Format `v7` with first-class `HtmlDocument` (`kind: "html"`) support alongside `BlocksDocument`:
  
  - Bump `DOCUMENT_VERSION` to `7` with lossless `v6 -> v7` migration and published `/schema/v7.json` (`oneOf` covering both `kind: "blocks"` and `kind: "html"`), keeping `/schema/v6.json` frozen.
  - Export `HtmlDocument`, `HtmlEmailSettings`, `EmailDocument` (`BlocksDocument | HtmlDocument`), `isHtmlDocument()`, `isBlocksDocument()`, `createHtmlEmail()`, `loadBlocksDocument()`, and `loadHtmlDocument()`, while `loadDocument()` validates and loads both document kinds.
  - Add `createHtmlEditor()` (`setHtml` and `updateHtmlSettings` with `mergeKey`-coalesced undo/redo) and `toHtmlDocument()` / `toBlocksDocument()` transition helpers supporting lossless `previousBlocks` revert or converted Blocks replacement.

## 0.9.0

### Minor Changes

- 92414f8: Add Document Format `v6` foundation with lossless `v1–v5 -> v6` migration and frozen `/schema/v5.json`:
  
  - Multi-ESP Merge Tag syntax (`settings.mergeTagSyntax`, `formatMergeTag()` for Handlebars, Liquid, Mailchimp, Jinja, and custom delimiters) and optional Merge Tag `fallback` attributes.
  - Structured Display Conditions (`condition` on Rows and Blocks) and Repeating Loops (`loop` on Rows) with pure `evaluateCondition()`, `evaluateLoopItems()`, and prototype-safe `resolvePathValue()`.
  - Design & Content Governance Locks (`lock: { content?, design? }`) enforced in `createEditor().apply()` (refusal code `"locked"`) with `bypassLocks` option for privileged hosts.
  - Synced Rows (`syncedRowId`, `syncedRowName`, `syncRowFromInstance` / `detachSyncedRow` Commands, and `applySyncedRowUpdate()` host helper).
  - RTL reading direction (`settings.direction`, `isRtlLanguage()`) and Translated Emails (`document.translations`, `setTranslation` / `removeTranslation` Commands, `resolveDocumentLocale()`, and `countTranslationProgress()`).

## 0.8.0

No changes in this release.

## 0.7.0

### Minor Changes

- fc20cf5: Add document format v5 foundation with lossless v1–v4 migration and frozen v4 JSON Schema:
  
  - Export pure, zero-dependency `sanitizeEmailHtml()` from `@mailquilt/core` with tag/attribute/CSS allowlisting, URL scheme validation, Merge Tag preservation, and recursive Outlook MSO conditional comment sanitization.
  - Add optional `backgroundImage` (`BackgroundImage`) on Rows and Columns, rendered with CSS and Outlook VML `<v:rect>` / `<v:fill>`, plus `checkEmail()` unknown Merge Tag validation for background image URLs.
  - Add Row `reverseOnPhone` (rendered with MJML `direction="rtl"` and Outlook MSO RTL tables) and expanded Phone overrides (`align` on Text, Heading, Button, Social, Menu, and Image; `height` on Spacer; `fontSize` on Video).
  - Add editable `settings.plainText` on `EmailSettings`, supported by `renderText(document, { sampleValues })` and checked for unknown Merge Tags in `checkEmail()`.
- cbc97a4: Add 1-file declarative Custom Blocks API (`defineCustomBlock`), built-in `countdownBlock`, HTML Block (`html`), Table Block (`table`), and Custom Block (`custom`) across Format v5, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/mcp`, `@mailquilt/ai`, and compile-safe `@mailquilt/editor` support.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

### Minor Changes

- a240d3c: Breaking: every Block has a Box: optional `paddingTop`, `paddingRight`, `paddingBottom` and `paddingLeft`, `boxBackgroundColor`, `borderWidth`, `borderStyle` and `borderColor`, and `borderRadius`, which on a Button shapes the Button itself, over Email style's button corners. A Column's `props` take `backgroundColor`, the four paddings, `verticalAlign` and a border, set by the new `updateColumnProps` Command, which records a `setProps` Operation with the Column's `columnId`. `insertRow` takes each new Column's `props`. All are part of format version 4.
  
  The renderer writes each of them into the exported HTML, and `checkEmail` reads a Block's and a Column's background for text contrast. Outlook on Windows draws corners square.
  
  In the editor, More has a Block's Box, and a Column is selected from the Selection bar chip's menu, which now names it between the Row and the email, or by a press on the Column's own space. Its bar has its background, padding, alignment and border.
- b38ed55: Breaking: `@mailquilt/core` exports `RowProps` and `ColumnProps`, types `Row.props` and `Column.props` with them instead of `Record<string, unknown>`, types `Command`'s `insertBlock`/`insertBlockInNewRow` `blockType` and `NewBlock.type` as `BlockType` instead of `string`, and narrows `Operation`'s `setProps` `props` and `previousProps` by target (`EmailSettings`, `RowProps`, `ColumnProps`, or `Block["props"]`). `fontFamilySchema` (used by `EmailSettings.fontFamily` and `EmailStyle.headingFontFamily`) refuses malformed CSS font stacks (empty, leading, doubled, or trailing entries, quote concatenation, unquoted digit-leading or bare-hyphen identifiers, and unquoted CSS-wide keywords or `default`), and `webFontUrlSchema` refuses invalid host labels, ports outside `0`–`65535`, and URLs rejected by `new URL()`. Emails saved with version 3 and a legacy `settings.fontFamily` accepted by `0.3.0` are migrated on load, while version 4 documents with malformed font stacks or web-font URLs are refused.
  
  Updating a Video Block with a new `thumbnail` and `playThumbnail: null` removes the old copy and resets `play` from `"on"` to `"below"` unless `play` is explicitly set. Exported linked Video thumbnails (and clipboard HTML) fall back to the Video's `label` (or `"Watch the video"`) when `alt` is omitted or blank. `Editor.subscribe()` delivers each change to a snapshot of listeners, so a listener subscribed mid-delivery only hears subsequent changes. Saved Rows missing `row` now log `it has no row` instead of clipboard wording.
- 6dc183d: Breaking: an Image takes an optional `decorative`, part of format version 4. A decorative Image can have neither `alt` nor `href`, so marking an Image that has either is refused with `invalidProps`, as is adding either to a decorative one. It exports with `alt=""`, so screen readers skip it, and `checkEmail` doesn't report it as `image-without-alt`.
  
  In the editor, an Image with an image has a Decorative switch in the Selection bar. While it's on, "Screen readers skip it." takes the alt text field's place, and the Link button is off, with why in its tooltip. Turned on while the Image has alt text or a link, it says to remove them first, and takes effect once they're gone. Check's passed list says "Every Image and thumbnail has alt text or is decorative".
- b38ba82: Breaking: the saved format is version 4, with an optional Email style in the email's settings. `settings.style` sets the look every Block uses unless it sets its own: the email's color behind its Rows, the text, link and button colors, a heading font, the sizes of Heading 1 to 3 and body text, and button corners. A Block's own value wins, then Email style, then the built-in look. The new `updateEmailStyle` Command sets and clears its fields, and the `EmailStyle` type describes it. The renderer writes it into the exported HTML. An email saved with version 3 loads unchanged and exports exactly as before. An email saved with version 4 can't be opened by an older package, such as a render worker still on `0.3`.
- d1c9c91: A JSON Schema for the saved format, as `@mailquilt/core/schema.json`, and on the site at `https://editor.mailquilt.com/schema/v4.json`. Each version of the format from 4 on has an address of its own, which stays when a newer version comes. The build makes it from the checks `loadDocument` runs, so a version 4 email it refuses, `loadDocument` refuses too. It's JSON Schema draft 2020-12, whose patterns are JavaScript regular expressions. Seven rules compare one value with another, which JSON Schema can't express, so only `loadDocument` checks them: different IDs, Column widths that add up to 100, each mark at most once on a piece of text, each network once in a Social Block, alt text on a linked Image, neither alt text nor a link on a decorative Image, and each web font once.
  
  A Button's or the Email style's button color that isn't a solid color is now refused with one reason, "Must be a solid color written as #rgb, #rrggbb or rgb(255, 0, 0), not rgba(), with at most one space after each comma", where an `rgba()` color had a reason of its own. Which colors are accepted hasn't changed.
- 2a29572: The Menu Block, part of format version 4: a row of links, each a `label` and a `url` checked as any link is, with `align`, `color`, `fontSize` and `gap`, the space between links. Its font size can have a Phone value. A link without a label or a URL is kept, faded on the canvas, and left out of the export, plain text and copies, and a Menu with no link that has both is left out, as an Image without a `src` is.
  
  The renderer writes the links in one line that wraps, with half the gap on either side of each, so every line ends at the same place whatever the alignment, and in Outlook on Windows as a table's cells, as MJML's navbar does. `renderText` writes each link as its label and URL. `checkEmail` reports a Menu's links whose color has too little contrast as `low-link-contrast`, a link that says only something like "Learn more" as `vague-link-text` on `links`, and counts a Menu's link to the unsubscribe Merge Tag. A link the email leaves out, without a label or a URL, counts for neither, and its Merge Tags aren't checked against `mergeTags`. A long label with no spaces breaks onto the next line, as on the canvas.
  
  In the editor, a Menu's Selection bar has its Links, alignment, text color, font size and the space between links. Its links are a list in the Links popover, each a line of its label, its URL, and Move up, Move down and Remove, with Add link after them. A new Menu shows "Add the links this menu shows" on the Canvas, and the bar's Add link adds the first link with focus in its label. In Style, the text color, body size and body font reach Menus, and a Menu's own color or size is one it keeps. Check's fix for a Menu link that says too little puts focus in that link's label.
  
  Breaking: `BlockType` and `Block` gain `menu`, so an exhaustive `switch` (with a `never` check) over every type no longer compiles until it handles it.
- f9ded64: A Block or Row shows on all devices, desktop only or phones only, in its optional `showOn` prop, `"desktop"` or `"phone"`. A Block, Row or Column's optional `phone` prop holds Phone values: padding for each, a font size for Text, Heading, Button and Menu, and an Image's width. Any other key in `phone` is refused. Both are part of format version 4.
  
  The renderer writes both as rules in the email's phone media query, under 480px. What only phones show is hidden in the HTML and left out of Outlook on Windows.
  
  In the editor, More has Show on for a Block or Row. In the Phone view, the Canvas draws Phone values and stacks Columns as a phone does, and a font size, padding or Image width changes its Phone value, marked in its field with a way back to the desktop value. What isn't on the device being viewed folds to a strip, and the Shell's More menu can fade or hide it instead.
  
  Breaking: a Row's `hideOnPhone` is gone from format version 4. An email saved by 0.3.0 still opens and exports the same HTML: `hideOnPhone: true` loads as `showOn: "desktop"`, and `false` as neither. Code that writes `hideOnPhone` into a version 4 email has it refused, so write `showOn: "desktop"` instead.
  
  Two theme tokens are added, `--mq-color-stand-in` and `--mq-color-on-stand-in`, the colors of the strip in place of what isn't on the device being viewed. Both are the same in the light and dark themes, as the strip sits on the email.
  
  The Shell's More menu now always shows, as it holds Not on this device, so `actions=""` shows More alone. With `save-key`, the Shell keeps that choice in `localStorage` under `mail-quilt:not-on-device`. Without one, it stores nothing.
- a3c8841: The Video Block, part of format version 4: a picture that links to a video, since email can't play one. It has the video's `url`, a `thumbnail` and `alt`, checked as an Image's are, and `play`, how the email shows it's a video: `"below"`, a line under the picture, a ▶ in a circle and `label` ("Watch the video" unless it says otherwise), in `color` or the Email style's links' color; `"on"`, a play button on the picture, which is `playThumbnail`, a copy of the thumbnail with one drawn on it; or `"none"`. A Video without both a link and a thumbnail is left out, as an Image without a `src` is, and one set to `"on"` without a drawn copy shows the line. A new `thumbnail` without a new `playThumbnail` removes the old copy and turns `"on"` back to `"below"`, in `updateBlockProps` itself.
  
  The renderer writes the picture as MJML's image, linked to the video, with the line in a row of its own under it. `renderText` writes a Video as its alt text and its line's words and link. `checkEmail` reports a Video without a link as `video-without-link` on `url`, one without a thumbnail as `image-without-src` on `thumbnail`, and one without alt text as `image-without-alt`. Its line's contrast is `low-link-contrast` on `color` and its words `vague-link-text` on `label`, and its link counts as an unsubscribe link once it shows. Only the parts of a Video the email shows are checked for unknown Merge Tags.
  
  In the editor, a Video's Selection bar has its link, a Thumbnail popover with Upload image, its alt text, and its Play button, whose three choices each say what they mean. A YouTube link fills in YouTube's own thumbnail for the video. "On the picture" draws a play button on a copy of the thumbnail in the browser and uploads it through `uploadImage`, while the canvas says "Adding the play button…". Without `uploadImage` it's off and says why, and where the thumbnail's site doesn't allow CORS, the editor says so and offers to upload the thumbnail. A new thumbnail is drawn on again. Email style's links' color, text color, body size and body font reach a Video's line. Check's passed list now counts Videos too, as "Every Image has an image, and every Video a thumbnail", "Every Image and thumbnail has alt text or is decorative" and "Every Button, Video and link goes somewhere".
  
  Breaking: `BlockType` and `Block` gain `video`, and `ProblemCode` gains `video-without-link`, so an exhaustive `switch` (with a `never` check) over every type or code no longer compiles until it handles them.
- 3a19e4e: Breaking: web fonts from the Host app's list. `<mail-quilt>` and `<mail-quilt-shell>` take `fonts`, and both React components a `fonts` prop: a list of `{ name, url, fallback }`, where `url` is an `https:` stylesheet that declares the font, such as Google Fonts', and `fallback` is the fonts a reader sees where it doesn't load. Style's Headings and Body lists offer them as "Your fonts", above the system fonts, each with "Falls back to" its first fallback. A font picked is stored in the email, in the settings' new optional `fonts`, as its `name` and `url`, and the email's font names it first, followed by its fallback, as in `'Fraunces', Georgia, serif`. The export loads only the fonts the email uses. The Canvas and the lists draw in each font once it loads, and a setting says when its font is loading, or couldn't be loaded and the email shows its fallback.
  
  What changes for a host:
  
  - The settings gain optional `fonts`, part of format version 4, and the `WebFont` type describes each. Core refuses a `url` that isn't `https:`, or holds a quote, bracket, space or backslash, and two fonts with the same name. After every `updateEmailSettings` and `updateEmailStyle`, it drops a font neither the body nor the heading font names, so picking another font takes its URL out in the same undo step.
  - The renderer writes `<link>` and `@import` tags inside a non-MSO `<mj-raw>` block in `<mj-head>` for each stored web font whose whole family name is used by the email's body font or (when the email has a Heading) heading font, deduplicating stylesheet URLs and escaping link attributes. An email with no `fonts` exports as before.
  - The editor adds each font's stylesheet to your page's `<head>`. A Content Security Policy needs `style-src` to allow the stylesheets and `font-src` the font files, such as `https://fonts.googleapis.com` and `https://fonts.gstatic.com`.
  - A font in `fonts` whose name, URL or fallback the editor can't use, or whose name an earlier one has, is left out, and said on the console.
  - `HostFont`, from `@mailquilt/editor`, is the type of each font in the list, and `HostAppProperties` gains `fonts`.
  - No theme token is added or changed.

### Patch Changes

- 516035e: Small fixes on rare input. A Row's Phone values or a Menu link given as a list are refused instead of loading as `{}`, and a Command whose `props`, `settings` or `style` is a Date or a Map is refused as `invalidCommand` rather than "unchanged". A copy from a newer version that adds a field of its own, or a Row copied as `null`, is named for what it is. A version 3 Row with both `hideOnPhone: true` and its own `showOn` keeps that `showOn`. Clearing a Video's thumbnail when it has none no longer changes its play button, and a decorative Image given a link is refused as decorative. `blockLabel`, `SHOW_ON` and `PastedResult` are no longer exported from `@mailquilt/core/internal`.
- f882bbb: Fix Selection bar, More panel, format bar, Style panel, and host-list handling across `<mail-quilt>`:
  
  - `@mailquilt/core`: reject non-string values in `isMergeTagName` and share `parseColor`, `sameColor`, `isSolidColor`, `rowBackground`, `BUTTON_CORNERS`, `fontSizeField`, and `TEXT_LOOK` through `@mailquilt/core/internal`.
  - `@mailquilt/renderer`: delegate color comparison and Row background resolution to `@mailquilt/core/internal`.
  - `@mailquilt/editor`:
    - Focus: skip disabled controls in bar popovers and describe all-disabled popovers (`aria-describedby`), keep More and format-bar `aria-keyshortcuts`/key hints scoped to controls that respond when focused, blur inputs cleanly on outside actions/Tab, keep Escape/Tab/Blur dismissal working for Merge Tag pickers and bar popovers after window blur, and leave a text picker open on a press that keeps focus in the text, such as a drag handle's.
    - Panels and Selection bar: keep More open when a Column is selected cleanly without leaving stale inline popovers, prune per-side padding state when its Row, Column or Block is gone, drop per-item list drafts alongside whole-field drafts, keep refused `<select>` values visible with `aria-invalid="true"` until discarded on Escape, and consolidate switch styles and text/number/toggle controls.
    - Style Mode: preserve `rgba()` alpha and Column/Box/border swatches in "In this email" (excluding non-solid swatches for solid-only settings), ignore non-primary clicks on the shade canvas, keep Style popovers open and aligned when commits shrink `.style-body` or the host applies CSS scaling, persist refused hex/size alerts under Style settings until fixed/undone/escaped, keep a Phone value when removing it would show a different desktop value, and align Video/Link/Button-Phone callouts and canvas reach marks.
    - Host lists: validate `mergeTags` and guard `fonts` against non-iterable or malformed host inputs with console errors instead of throwing, and keep a Merge Tag whose name is spaces alone, as core accepts it.
- 62b6068: Fix Video `videoLook()` drawing `playThumbnail` without a `thumbnail`, composite translucent `rgba()` colors in `playMarkColor()`, handle explicit `showOn: undefined` and non-plain objects in `loadDocument()` migrations, refuse unknown keys set to `null` in prop/settings Commands, distinguish non-plain objects in `isSameDocument()`, bust Node's ESM cache in `writeJsonSchema()`, and remove redundant internal re-exports.
- 238f678: Fix IDN link scheme completion, Check mode edge cases, and media and clipboard guards:
  
  - `@mailquilt/core`: include `EMAIL_LOOK.color` in the shared `@mailquilt/core/internal` look defaults.
  - `@mailquilt/renderer`: share `GMAIL_CLIP_BYTES` via `@mailquilt/renderer/internal` and default `contrastOf` font size to `EMAIL_LOOK.fontSize`.
  - `@mailquilt/editor`: support combining marks in IDN links and emails, reject out-of-range ports over 65535 on typed link entry, preserve Check tab count updates and queued screen reader announcements across async runs/tab switches, target Menu and Social unknown Merge Tag items on Fix, handle empty preheader descriptions without empty quotes, guard Video play-button uploads and recovery state, preserve CSS cascade specificity and skip non-queryable selectors when restoring pasted styles, ignore trailing `<br>` inside blocks when pasting HTML outside text, snapshot `Paste below` and dragged Saved Rows before async/mid-drag changes, support optional CLDR plural `MailQuiltStrings` overrides, and add `"shell.emptyEmail"` with `"topBar.emptyEmail"` fallback.
- 87591cd: The published JSON Schema's description now says that the rules JSON Schema can't express are checked by `loadDocument` in `@mailquilt/core`, rather than only by the editor.

## 0.3.0

### Minor Changes

- f08e0bc: Copy, cut and paste Blocks and Rows. Ctrl/⌘+C, X and V, or the browser's Edit menu, copy, cut and paste a Block that has focus, or a Row from its toolbar, and paste from the toolbar below the email with nothing selected. A copy puts plain text on the clipboard, with each Merge Tag as `{{name}}`, and simple HTML made without MJML, whose wrapper holds the Block or Row and the format version as JSON in a `data-mail-quilt` attribute. Pasted into a Mail Quilt editor, in the same email, another email or another tab, it keeps every setting: the JSON is checked as an email from outside is, an older version is migrated, a newer one is refused with the reason `value` gives, and every Row, Column and Block gets a new ID. Text or HTML from another app becomes a Text Block, read as a paste into text is, and an image file becomes an Image Block uploaded through `uploadImage`, as a dropped file is, and is refused without it. A paste goes after the selected Block, or in a new Row after the selected Row, or at the end, and is selected. A pasted Block, Row or text is one undo step. Cut is copy, then Delete Block or Delete Row. Each is announced with where it happened. Paste inside a Block's text is unchanged.
- 9925d65: Duplicate, and Delete or Backspace, for a selected Block or Row. The Block's and Row's toolbars get a Duplicate button, and Ctrl/⌘+D on a Block, in its toolbar or in a Row's toolbar duplicates it there instead of bookmarking the page. The copy goes right after the original, is selected, and the editor says where it went, such as "Block duplicated, Row 1, Column 1, position 2 of 3". A Row whose Column widths aren't one of the layouts is copied with even Columns, as many as it has. Delete and Backspace on a Block, or in a Row's toolbar, delete it as the Delete buttons do. In text and fields these keys are unchanged. Underneath, `insertBlock` and `insertBlockInNewRow` take optional `props`, checked against the Block type's schema, and `insertRow` takes optional `props` for the Row and `columns`, one for each of the layout's Columns, with their Blocks as `{ type, props }`. Core makes every new ID, and each is one undo step. The new `NewBlock` and `NewColumn` types describe `columns`.
- 703bc4e: Breaking: a Text Block can hold bulleted and numbered Lists, one level deep, with one paragraph in each item. In rich text they're `bulletList` and `orderedList` nodes holding `listItem`s, part of format version 3, and `RichTextDocument`'s `content` can now hold a `RichTextList` as well as a `RichTextParagraph`. A Heading can't have Lists, and its text is the new `RichTextHeadingDocument` type. The export writes each List as `<ul>` or `<ol>` with its margins and padding inline, and each item with a paragraph's styles and line height. A numbered List starts at 1. The format bar gets Bulleted list and Numbered list buttons, which show when they're on, and Shift+Ctrl/⌘+8 and Shift+Ctrl/⌘+7 turn them on and off on any keyboard layout. Enter in an empty item leaves the List, Backspace at the start of an item makes it a paragraph, and Backspace at the start of the paragraph after a List joins it to the last item. Delete at the end of a List's last item, or of the paragraph before a List, pulls in the next paragraph or the next List's first item, and that List keeps its type. Two Lists of one type left next to each other by Backspace or Delete become one. A pasted List comes in as a List, with any List inside it flattened to one level. Typing "- " or "1. " stays as typed.
- 77b334b: Breaking: the saved format is version 3, and a Merge Tag in a Text or Heading Block is one unit. In rich text it's a `mergeTag` node, `{ "type": "mergeTag", "attrs": { "name": "first_name" } }`, whose name is what goes between the braces, exactly as written. Backspace and Delete remove a tag whole, the cursor can't go inside it, and formatting goes on all of it. A tag becomes a node when its `}}` is typed, and each tag in pasted text does too. On the canvas a tag shows its name, and a screen reader, its tooltip and a plain-text copy give `{{name}}`. An email saved with version 2 is upgraded as it loads, and exports exactly as before. An email saved with version 3 can't be opened by an older package. Every email saved with `0.3` is version 3, even one that uses none of the new features, so where a web app and a render worker are on different versions, such as a web app that saves emails with `0.3` and a worker that renders them with `0.2`, the worker refuses them. Update the worker first, or both together. The new `RichTextMergeTag` type describes the node.
- 151b5dc: Merge Tags in every setting that holds text or a URL. With `mergeTags`, typing `{{` in a settings field such as a Button's label or link, an Image's alt text, or the email's preheader, or in the link field in text, opens the same list as in text, under the field. A tag goes in as the text `{{name}}`. Enter puts in the tag without applying the field, and the first Escape closes the list before the next one takes back what was typed or closes the link field. Each of these fields says under it that `{{` adds a Merge Tag. The email's language can now be one Merge Tag as its whole value, such as `{{language}}`, as well as a code. A URL that starts with a tag followed by a scheme, such as `{{#if vip}}https://…{{/if}}`, is still refused.
- 1a5332b: Breaking: a Row has padding on each side, can be hidden on phones, and can keep its Columns side by side on phones. Its props in format version 3 can hold `paddingTop`, `paddingRight`, `paddingBottom` and `paddingLeft`, whole pixels from 0 to 200 that default to 0, `hideOnPhone`, which defaults to `false`, and `stackOnPhone`, which defaults to `true`. An email without them exports as before. The export gives the Row its padding, and each Column's desktop width is its share of the email's width less the Row's left and right padding. A Row hidden on phones is hidden on screens under 480px wide, though a client that drops the email's styles on a phone, such as the Gmail app with an account that isn't Google's, still shows it. A Row that doesn't stack puts its Columns in MJML's `mj-group`, with their widths inline, so they stay side by side in every client. The Row's settings get the four paddings and a switch for each choice, with Stack Columns on phones only for a Row with more than one Column. The canvas shows the padding, and a Row hidden on phones has a "Hidden on phones" mark in its toolbar.
- 647bc11: Breaking: a Social Block, in format version 3, shows linked icons for Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest, Threads, Bluesky and a website. Its props are `links`, a list of `{ network, url }` in the order the icons show, with each network at most once, `iconStyle`, `"color"` or `"white"`, `iconSize`, 32, 40 or 48, and `align`. Each URL is checked as a link, so it can hold a Merge Tag. A link without a URL stays in the list, faded on the canvas, and is left out of the export, and a Social Block with no URL at all is left out, as an Image without one is. A new Social Block has no links, and the Side panel sets its links, style, size and alignment. There, a person adds a network not yet in the list, types its URL, and moves it up or down or removes it with buttons. Each link's buttons are one toolbar, one stop for Tab with the arrow keys across it, focus stays with a link that moves, and each change is announced.
  
  The export writes the icons with MJML's social element, each one's image given, so nothing loads from Mailjet, with the network's name as its alt text and a gap of half the icon's size. The icons are PNGs in the renderer's `icons` folder, and emails load them from jsDelivr at the renderer's exact version. `renderEmail` takes a `socialIconsUrl` option, and `<mail-quilt>`, `<mail-quilt-shell>` and both React components take a `socialIconsUrl` property, so a Host app can serve the icons from its own storage. The canvas and Preview load the same URLs as the export, and an empty `socialIconsUrl` counts as none. On the canvas, a faded icon's name says it has no URL yet. A Social Block copied into another app gives its linked networks' names. The logos are their owners' trademarks, and `icons/NOTICE.md` credits each source and its licence.

### Patch Changes

- 729d5d7: Two details of the export, found by the 0.3.0 Email on Acid run. Each paragraph and List item has the email's font on its own tag, as a heading does, because Libero gave paragraphs a font of its own while List items kept the email's. And a Social Block's icons that wrap onto a second line now line up the same on every line: right-aligned, each line ends at the Block's edge, where before the last line ended further right. Half the gap between icons is on every side of each icon, and the Block's padding is that much less, so a single line sits where it did, on the canvas and in the email.
- be4a8a2: A Social Block's icons that wrap onto a second line, as on a phone, have the same gap between the lines as between the icons. Before, the lines touched. Half the gap is above and below each icon, and the Block's padding above and below is that much less, so a single line of icons is as tall as before, in the email and on the canvas.
- 9b3ac5e: The Social Block's color icons can be seen in dark mode. X, Threads and TikTok are white on a black rounded square, and the website icon white on dark grey. Drawn black on their own, they disappeared where an email app's dark mode turned a white background near-black, as Outlook, Outlook.com, Yahoo and the Gmail app on iPhone do. The Side panel says that white icons need their dark background, which some email apps' dark modes make light, and that color icons show on light and dark backgrounds.

## 0.2.0

### Minor Changes

- 7c1e04c: A link or image URL that starts with `httpſ:` in place of `https:`, or a color with anything but a plain space after a comma, such as `rgb(0,\n0,0)` or a no-break space, is refused when set. Neither is a link or a color the docs describe. The same goes for a new language code with `ſ` or the Kelvin sign `K` in place of s or k. A saved language still loads whatever it is.
  
  An email saved with 0.1.0 that holds one of these still opens. **Breaking:** emails are now saved as version 2 of the format, and a version 1 email is upgraded as it loads: such a color gets a plain space after each comma, and such a URL starts with `https:`. Mail Quilt 0.1.0 refuses a version 2 email as newer, so update every package that reads your emails, such as a renderer on your server, at the same time.
- 290cedb: **Breaking:** the helpers Mail Quilt's own packages share have moved from `@mailquilt/core` to `@mailquilt/core/internal`, so the main entry exports only what the docs describe. If you imported any of them from `@mailquilt/core`, import them from `@mailquilt/core/internal` instead. They're undocumented, and can still change in any release.
  
  The helpers that moved are `blockLabel`, `blockSettingsFields`, `blockStyles`, `EMAIL_LOOK`, `EMAIL_SETTINGS_FIELDS`, `findBlockPosition`, `hexColor`, `INVALID_LINK`, `isAllowedLinkHref`, `MERGE_TAG`, `ROW_SETTINGS_FIELDS`, `rowLayoutOf`, `rowStyles` and the `SettingsField` type.
- 2f78ecf: **Breaking:** a Command that would change nothing no longer has `unchanged: true` in its result. It's refused with `code: "unchanged"`, as before, and that's now the only way it says so. If your code checks `result.unchanged`, check `result.code === "unchanged"` instead.
  
  - A listener that applies a Command with the same `mergeKey` no longer changes what later listeners hear of the change before it. Each listener hears exactly the Operations of each change.
  - Property changes under one `mergeKey` that end where they started leave no undo step, even when changes to several Blocks or Rows take turns. Before, changing a Block, then a Row, then putting both back left a step that changed nothing, and `canUndo()` was true.
  - A saved email with props that are a Date, a Map or another object JSON can't hold is refused. Before, they loaded as `{}`.
  - A language code with a one-letter subtag, such as `en-x-pirate`, is accepted.
  - `isSameDocument()` tells apart an object with a key named `__proto__` from one without.
  - A refused color's reason shows how to write one, such as `rgba(255, 0, 0, 0.5)` rather than `.5`. A saved Block with props it can't have is refused with the path to them, such as `rows.0.columns.0.blocks.0.props.colour`, as other parts of the email are.
  - The docs now say that an error from hearing of a Command a listener applies is thrown from the call that made the first change, which is what has always happened.
- 808da79: `BlockType` is exported: one of the Block types, as in `BLOCK_TYPES`, whose `type` is now a `BlockType`. A `Block` is typed by its type, so its `props` are that type's, and an email written in TypeScript as a `BlocksDocument` is checked against them. **Breaking:** a Block written without that type, whose `type` is then a `string`, no longer type-checks as a `Block`. Nothing changes when the code runs.
- abea3ec: Core's editor has `canUndo()` and `canRedo()`, and the editor's Undo and Redo buttons are disabled when there's nothing to undo or redo. A refused Command's result has a `code`, such as `noSuchBlock` or `invalidProps`, beside its `reason`, so code can tell one refusal from another. The docs list the codes.
  
  A listener that throws no longer stops later listeners hearing of a change, and its error is still thrown once they all have. The function that ends a subscription returns nothing, and the docs say that subscribing a function that's already subscribed adds nothing.

## 0.1.0

### Minor Changes

- 72b0977: First release of the document model every Mail Quilt package is built on.
  
  - **Document format:** a versioned JSON email of Rows, Columns and Blocks (Text, Heading, Image, Button, Divider and Spacer), with email settings for width, background color, font, preheader and language. `createEmail()` makes a new one, with one empty Text Block.
  - **Loading:** `loadDocument()` checks any input, such as JSON read back from a database, and gives a reason instead of throwing. Unsafe values are refused, such as a `javascript:` link or CSS hidden in a color or font.
  - **Commands:** 12 serializable Commands add, move and remove Blocks and Rows, set a Row's layout (1 to 4 Columns), and update Block props, Row props and email settings. `createEditor()` applies them and reports each change as Operations.
  - **Undo and redo:** typing merges into one step, and a change that ends where it started leaves no step.
  - **Rich text:** bold, italic, underline, links and line breaks, stored as limited JSON. Merge Tags such as `{{first_name}}` stay intact.
