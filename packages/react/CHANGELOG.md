# @mailquilt/react

## 0.11.0

### Minor Changes

- 31d5e2b: Add opt-in real-time multiplayer presence, threaded review comments, `applyRemote()`, `setPresence()`, `mq-presence` / `onPresenceChange`, `ChangeMeta` in `subscribeOperations()`, and the `richTextPlugins` ProseMirror collaboration seam (supporting `y-prosemirror` with zero bundled CRDT dependency).

### Patch Changes

- Updated dependencies [31d5e2b]
  - @mailquilt/editor@0.11.0

## 0.10.0

### Minor Changes

- 25f99f3: Add opt-in Full HTML Mode and multi-format Import UI to `@mailquilt/editor` and `@mailquilt/react`:
  
  - **Breaking (types):** `value`, `mq-change` (`MailQuiltChangeEvent`), and React `onChange` now accept and emit `EmailDocument` (`BlocksDocument | HtmlDocument`) instead of `BlocksDocument` alone. Narrow with `isBlocksDocument(doc)` or `isHtmlDocument(doc)` when reading Blocks-only fields like `doc.rows`.
  - **Opt-in Full HTML Mode (`allowHtmlMode`):** Default `false` (zero extra UI and zero CodeMirror bundle loaded when unset). When enabled, adds a lazy-loaded CodeMirror 6 HTML editor alongside a live sandboxed preview (`Desktop` / `Phone`, `Light` / `Darken` / `Invert`), resizable split seam, Gmail 102 KB byte gauge, anchored `HTML settings` popover/sheet, Check Studio support, and safe `Blocks ↔ HTML` switching with lossless `previousBlocks` revert or `importHtml` conversion.
  - **Opt-in Multi-Format Import (`importEmail`):** When passed to `<mail-quilt-shell>` or `<MailQuiltShell>`, replaces the JSON-only picker with a File/Paste import dialog supporting Mail Quilt JSON plus any format handled by `@mailquilt/importers` (`unlayer`, `beefree`, `mjml`, `html`), with auto-detection, format override, conversion warnings, and an `allowHtmlFallback` switch.
  - Localize all new HTML Mode and Import UI strings across all 8 built-in locales (`en`, `ar`, `de`, `es`, `fr`, `he`, `ja`, `pt-br`).

### Patch Changes

- Updated dependencies [25f99f3]
  - @mailquilt/editor@0.10.0

## 0.9.0

### Minor Changes

- 75a56ea: Add Format `v6` Editor & React UI — Dynamic Emails, Governance & Global:
  
  - **Grouped Merge Tag Picker with Fallbacks:** Optional `group` headings and `fallback` values on `mergeTags` (with round-tripping in ProseMirror and HTML/text export).
  - **Conditions & Loops (Progressive Disclosure):** Floating Right Inspector `+`/`−` Condition and Repeat controls on Rows and Blocks, plus the flush 21px architectural selection tab (`plan = pro | order.items`) on active canvas items.
  - **Template Locking & Synced Rows:** Host props `canLock`, `canUnlock`, and `onSyncedRowChange`, a 3-way `Open | Design | All` Protection segmented control, lock refusal feedback, and single-row `Update all` / `Detach copy` Synced Row actions.
  - **RTL & Translations:** `LTR | RTL` Email direction control in Style, RTL paper canvas (`dir="rtl"` while `.ui` chrome stays LTR), Host `availableLocales` topbar Locale switcher dropdown + quiet translation context strip, and built-in Arabic (`@mailquilt/editor/locales/ar`) and Hebrew (`@mailquilt/editor/locales/he`) UI locales.
  - **Check Studio Persona Switcher & ESP Syntax:** Host `personas` and `mergeTagSyntax` props add an inline Persona dropdown pill, evaluation summary strip, and HTML ESP syntax switcher (`Handlebars | Liquid | Jinja | Mailchimp`) while preserving zero extra chrome when omitted.

### Patch Changes

- Updated dependencies [39ef40d]
- Updated dependencies [75a56ea]
  - @mailquilt/editor@0.9.0

## 0.8.0

### Minor Changes

- 95b43d6: Add Check Studio UI and Dark-Mode Simulator (`Light | Darken | Invert`) to Check Mode, plus host props `brand`, `checkLinks`, `checkRules`, and `compatibility` with 1-click undoable Brand/Custom fixes, collapsible Can I email Client notes, and on-demand async broken-link checking with `AbortController` cancellation.

### Patch Changes

- Updated dependencies [95b43d6]
- Updated dependencies [4edab7b]
  - @mailquilt/editor@0.8.0

## 0.7.0

### Minor Changes

- 09f2706: Add Format `v5` Editor and React UI following Direction A (Paper-Native Direct Authoring):
  
  - **Host API:** Add `customBlocks` and `allowHtmlBlock` (default `false`) across `<mail-quilt>`, `<mail-quilt-shell>`, `MailQuilt`, and `MailQuiltShell` (Vue and Svelte template types automatically inherit them from `element-props.ts`), and export `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, and v5 TypeScript types.
  - **Table Block:** Direct inline cell editing with keyboard activation (`Enter` on a selected Table Block, `Tab`/`Shift+Tab`/`Enter`/`Escape` across cells), desktop `+ Row` / `+` edge pills, keyboard-navigable `⋯` overflow menu targeting the active or last-focused row/column, and Inspector Structure & Appearance controls.
  - **HTML Block:** Opt-in `allowHtmlBlock` gate with Shadow-DOM-isolated sanitized live preview (`<mq-isolated-html>`) blocking link navigation, inline `Preview | Code` toggle, accurate sanitization removal count pill, disabled read-only notice, and phone modal sheet.
  - **Custom Blocks & Built-in Countdown:** First-class Add panel, `/` slash menu, and drag-and-drop tiles, self-contained live-ticking `<mq-countdown-preview>` (Boxed, Minimal, Pill, Expired, dynamic image URL), isolated custom previews with distinct unregistered/empty/error states, and auto-generated Inspector supporting all 10 `PublicSettingsField` types.
  - **Row & Column Background Images:** Compact Inspector 40×40 thumbnail strip with broken-image fallback, `Cover | Contain | Auto` sizing, 3×3 focal point grid (`radiogroup` with arrow/`Home`/`End` navigation and coalesced undo), Repeat dropdown, and live canvas rendering.
  - **Expanded Phone Overrides & `reverseOnPhone`:** Phone-specific `Align` (including Image `Align`), Spacer `Height`, Video & Table `Font size`, and Row `Reverse columns on phone` toggle and canvas stacking.
  - **Check Mode Editable Plain Text:** `Auto | Custom` switch beside `Copy text`, editable plain-text textarea with character count, blur-grouped undo, and 1-step `Reset to auto`, sample-values read-only guard, and `Fix` routing for `plainText` merge-tag issues.

### Patch Changes

- Updated dependencies [cbc97a4]
- Updated dependencies [09f2706]
  - @mailquilt/editor@0.7.0

## 0.6.0

### Minor Changes

- 2024c2a: Add built-in Media Library picker modal (`media` provider) and `pickImage` host override across `<mail-quilt>`, `<mail-quilt-shell>`, and `@mailquilt/react`.
- 162f0e3: Add optional `onSaveRow` property on `<mail-quilt>`, `<mail-quilt-shell>`, `MailQuilt`, and `MailQuiltShell` so users can save any Row from the Row Inspector or the Rows list back to the host app's Saved Rows library.
- 0098777: Add opt-in `ai` property (`EditorAiClient`) supporting Visual AI Command Diffs on the canvas, a floating bottom AI command bar (drafting empty emails, iterative edits, and matching brand styles), inline text Rewrite in the format bar, and 1-click Auto-fix for fixable Check Problems. Zero UI or runtime dependency on `@mailquilt/ai` when `ai` is unset.

### Patch Changes

- Updated dependencies [2024c2a]
- Updated dependencies [162f0e3]
- Updated dependencies [0098777]
  - @mailquilt/editor@0.6.0

## 0.5.0

### Minor Changes

- 20db0f7: Add programmatic editor methods (`apply()`, `select()`, `getSelection()`, `subscribeOperations()`) and `SelectionTarget` on `<mail-quilt>`, `<mail-quilt-shell>`, React refs, and Vue/Svelte types, and upgrade `TextBlockView` to synchronize mounted ProseMirror views with external rich-text Operations without dropping focus or breaking undo history.
- 61395bd: Add Simple writing mode (`preset="simple" | "studio"`, `MailQuiltPreset`) across `<mail-quilt>`, `<mail-quilt-shell>`, `@mailquilt/react`, and Vue/Svelte types, featuring a distraction-free Quiet Sheet canvas, inline `/` slash command block insertion inside ProseMirror Text Blocks, a floating contextual quick bar for non-text Blocks, an on-demand Right Inspector toggle, and a `Simple | Studio` switcher.

### Patch Changes

- Updated dependencies [20db0f7]
- Updated dependencies [61395bd]
  - @mailquilt/editor@0.5.0

## 0.4.1

### Patch Changes

- d427bd7: Fix Studio v2 layout, Check mode, and host-app DX issues from the full UI/UX/DX audit:
  
  - **Symmetric gaps and locked canvas across Modes:** Matched the left rail's outer `12px` margin to the right sidebar, unified Edit, Style, and Check right panel widths to `300px` (`312px` dock), and kept the email's X/Y position locked when switching Edit ↔ Style.
  - **Check mode tabs and narrow-width preview switcher:** Restored distinct active-tab contrast on `Inbox / Plain text / HTML`, aligned the bar with the preview edge, and added a compact `Desktop / Phone` toggle below side-by-side width (with automatic phone scaling at `640–659px`) instead of stacking Desktop and Phone previews vertically.
  - **Right Inspector and empty-column picker polish:** Fixed `Show on` horizontal overflow with single-line labels, grouped Row `Column 1..4` chips cleanly inside the Columns section with top spacing, hid redundant primary section legends, converted the empty-column `+` block picker into a floating `288px` popover (with click-to-toggle) so multi-column Rows never stretch, and added close/reopen + Escape keyboard focus handling for the floating Style panel on narrow desktop.
  - **Sticky scroll safety & Host-App DX:** Added `--mq-sticky-top` CSS custom property (overridden to `0px` inside `<mail-quilt-shell>` and applied across sticky chrome and scroll margins), fixed undefined `.sr-only` classes and `--mq-color-danger-soft`, refined left-rail Add (`+`) and Menu icons, omitted the empty bottom rail capsule when `blocks=[]`, removed ~47 KB of dead legacy Selection bar code, and added `children` forwarding on React's `MailQuilt` wrapper for `header-start`/`header-end` slots.
  - **Motion & interaction polish:** Unified transitions onto `--_mq-ease-out` and `--_mq-ease-drawer` (`cubic-bezier(0.32, 0.72, 0, 1)`), added velocity-based flick dismissal (`> 0.11 px/ms`), multi-touch safety, and smooth WAAPI snap-back on phone sheets, anchored Style popover `transform-origin` to each trigger (including flipped-above placement), added cohesive entrances for floating Style and Rows drawers, added tactile press feedback on the phone Inspector pill and starter cards, removed paint-heavy `box-shadow` transitions on `.add-tile`, snappier `650ms` loading spinners, and gated remaining `:hover` rules behind `@media (hover: hover) and (pointer: fine)`.
  - **Independent light/dark UI/UX audit pass:** Replaced wrapping Inspector breadcrumbs with a two-tier ancestor trail and bold title (zero dangling `/`, `>= 24px` targets), added recessed contrast tracks for Padding quick ticks and expanded Border style chips, fixed Video Play button radio-card flexbox layout, reset Inspector scroll position on selection changes, unified inline Inspector control alignment and typographic hierarchy, stacked Menu link items for readable URL editing, anchored Check tabs across `Inbox / Plain text / HTML`, fixed Style Font popover top-bar clipping inside `<mail-quilt-shell>`, suppressed competing Edit outlines in Style mode, made floating Rows/Add/Inspector drawers sticky while scrolling tall emails, balanced 3-column Blocks and Row layout grids, improved dark-mode WCAG contrast across swatches, active segment icons, row thumbnails, and the Check phone bezel, and removed the duplicate Phone Inspector `"Email"` header and touch `/` shortcut badge.
- Updated dependencies [d427bd7]
  - @mailquilt/editor@0.4.1

## 0.4.0

### Minor Changes

- 784a947: Breaking: the Preview dialog is gone, and the Check Mode takes its place. Check shows the exported email in an inbox, at the email's width and in a phone's frame at 375px, with a line for it as an inbox lists it: the host's `sender` and `subject`, then the preheader, or the email's first words without one. Beside it, "Before you export" lists the email's Problems, from `checkEmail`, each with what's wrong and why it matters, and then what passed. Each Problem but an email too large for Gmail has a fix button, which opens Edit with that part selected and focus in the field that fixes it, or for a list field, such as a Social Block's links, in its first item. With no unsubscribe link there's no field, so its button selects the last Row, where an email's footer is. With a Merge Tag that has a `sample`, "Show sample values" fills the tags with their samples. After a check, the Check tab shows how many Problems there are, and the count is announced. Problems never stop an export.
  
  What changes for a host:
  
  - The Preview dialog, and the Escape that closed it, are gone. A test of your own that clicked "Preview" now chooses the Check tab. Check's email is in sandboxed iframes titled "The email on a desktop" and "The email on a phone".
  - The floating toolbar's button below the email is "Check the email", with a tick, and opens Check.
  - MJML loads the first time someone opens Check or exports. Check's email still needs `'unsafe-inline'` in `style-src`, as the Preview did.
  - Theme tokens: `--mq-color-backdrop` is removed. `--mq-color-warning` (`#c2410c`, dark `#ff9b5e`), for the Problems' icons and the Check tab's count, `--mq-color-on-warning` (`#ffffff`, dark `#101113`), for the count's number, and `--mq-color-success` (`#15803d`, dark `#4ade80`), for the ticks of what passed and the "Ready to export" mark, are added.
  - New properties on `<mail-quilt>` and `<mail-quilt-shell>`, and props on `MailQuilt` and `MailQuiltShell`: `sender` and `subject`, for Check's inbox. A Merge Tag in `mergeTags` can have a `sample`, which Check shows in its place, and `unsubscribe: true`, which marks the unsubscribe link Check looks for. The Shell and both React components pass them to the editor.
  - The renderer's `checkEmail` takes an `html` option, the email's HTML if it's rendered already, which it measures instead of rendering the email again. A contrast Problem has `contrast`, with the `color` and `background` as `#rrggbb`, the `ratio` and the `required` ratio, and a `vague-link-text` Problem has `linkText`, what the link says. The new `Contrast` type describes the first.
- e2f365b: Breaking: the editor has a built-in dark theme. Turn it on with `theme`: `light`, the default, `dark`, or `auto`, which follows the person's system. It's an attribute and a property of `<mail-quilt>` and `<mail-quilt-shell>`, which passes it to the editor inside, and a prop of both React components, and the Vue and Svelte types know it. `MailQuiltTheme`, from both packages, is the type of its value. A theme token you set on the element still wins over either theme, so give the dark theme its own accent with `mail-quilt[theme="dark"] { … }`. The email keeps its own colors. Without `theme`, nothing changes. If you set every color token for a dark theme yourself, that still works, and `theme="dark"` can replace it. The theme tokens page lists each token's dark value.
  
  What changes for a host:
  
  - Without `theme`, the editor looks as before, and reading or setting its other properties, React props and `Partial<MailQuilt>` type-check as before.
  - `MailQuilt` and `MailQuiltShell` now have a `theme` property. A subclass that declares its own `theme` of another type no longer compiles (TS2416). Rename that member.
  - Vue's templates now check `theme` on both elements, so a value other than `light`, `dark` or `auto` there is a type error.
  - A page that already put `theme="dark"` or `theme="auto"` on either element for its own use now gets the dark theme too. Its own tokens on the element still win.
- 71bb21c: Breaking, for the `HostAppProperties` type and element subclasses: every word the editor and the Shell show or read out to a screen reader can be replaced through the new `strings` property, by ID, such as to translate the editor. `STRINGS`, from `@mailquilt/editor` and from `@mailquilt/editor/strings`, which defines no elements, lists every ID with its English, which stays for any you leave out. What varies, such as a Row's number, is a placeholder such as `{row}`. `language` sets the language the editor marks its words with. The Shell and both React components pass `strings` on, and the `MailQuiltStrings` and `StringId` types describe it. A refused paste now says why in the editor's own words, such as "Can't paste. It was copied from a newer version of the editor.", rather than in core's English reason.
  
  What changes for a host:
  
  - `<mail-quilt>` and `<mail-quilt-shell>` gain the `strings` property, and `MailQuilt` and `MailQuiltShell` gain the `strings` prop. A `MailQuilt` or `MailQuiltShell` subclass that declares its own `strings` of another type no longer compiles (TS2416); rename that member.
  - The exported `HostAppProperties` type gains `strings`. Code that uses it as usual keeps compiling: `MailQuiltProps` and `MailQuiltShellProps` objects, setting properties on the element, and `implements HostAppProperties`. Code that needs every property stops compiling until it adds `strings`, such as `Required<HostAppProperties>` or a `{ [Name in keyof HostAppProperties]-?: … }` list.
  - `STRINGS`, `StringId`, and `MailQuiltStrings` are new in `0.4.0`. A partial translation typed `MailQuiltStrings`, or a full one spread from `STRINGS`, stays compatible as releases add string IDs; once `0.4.0` ships, adding new IDs breaks an exhaustive `Record<StringId, string>` written out ID by ID.
- b38ba82: Breaking: the saved format is version 4, with an optional Email style in the email's settings. `settings.style` sets the look every Block uses unless it sets its own: the email's color behind its Rows, the text, link and button colors, a heading font, the sizes of Heading 1 to 3 and body text, and button corners. A Block's own value wins, then Email style, then the built-in look. The new `updateEmailStyle` Command sets and clears its fields, and the `EmailStyle` type describes it. The renderer writes it into the exported HTML. An email saved with version 3 loads unchanged and exports exactly as before. An email saved with version 4 can't be opened by an older package, such as a render worker still on `0.3`.
- 7b3a867: Breaking: `@mailquilt/editor/vue`, `@mailquilt/editor/svelte`, and `@mailquilt/react` (`EditorProps.value`) type `value` as `BlocksDocument | null | undefined` so passing `null` to empty the editor type-checks under strict TypeScript. Optional fields on `HostAppProperties["mergeTags"]` items, `MailQuiltStrings` values, `EditorProps`, `ElementAttributes.inert`, and `MailQuiltShellProps` (`actions`, `heading`, `saveKey`) now include `| undefined` to align with `exactOptionalPropertyTypes`.
  
  - Shares the Vue and Svelte template property definitions from one helper and exposes `HOST_APP_PROPERTIES` from a side-effect-free `@mailquilt/editor/internal` entry point so `@mailquilt/react` reuses the single list without pulling the editor into server renders.
  - Avoids unnecessary Lit updates on `<mail-quilt-shell>` when inline Host app arrays, objects, or callbacks are passed on every render, and skips unchanged Host app property writes in `@mailquilt/react`.
  - Stringifies boolean `aria-*` props in `@mailquilt/react` so React 18 and 19 emit `"true"` and `"false"` consistently on client and server, guards `setLoaded(true)` after unmount, and passes an initial `createEmail()` value in the `MailQuiltShell` README example.
- 8ba2552: Breaking: `MailQuilt` and `MailQuiltShell` are now made with `forwardRef`, so `@mailquilt/react` works with React 18 as well as 19. React 18 gives a function component no `ref` prop.
  
  What changes for an app:
  
  - JSX, `ref`, `createElement(MailQuilt, props)`, `ComponentProps<typeof MailQuilt>`, `ComponentType<MailQuiltProps>` and `FC<MailQuiltProps>` work as before.
  - Calling a component as a function, such as `MailQuilt(props)`, now throws "MailQuilt is not a function". TypeScript doesn't catch it. Render it with JSX or `createElement` instead.
  - A variable typed as a plain function, such as `(props: MailQuiltProps) => ReactElement`, no longer accepts a component. Type it as `ComponentType<MailQuiltProps>`.
  - With React 19, the element's HTML is the same as before.
  
  What React 18 apps get, besides `ref`: `className` reaches the element as its `class`, and `hidden={false}` or `inert={false}` leaves the attribute off. Before, React 18 would write a `classname` attribute, or the text "false", which still hides the editor or makes it inert. `MailQuiltProps` and `MailQuiltShellProps` declare `inert` themselves, as React 18's types don't have it.
- 596bd67: Breaking: Saved Rows. `<mail-quilt>` and `<mail-quilt-shell>` take `savedRows`, and both React components a `savedRows` prop: a list of `{ name, row, version }`, such as your footer. Adding a Row offers them after the empty layouts, in the Rows list's +, the Add panel and the phone's Add sheet, each as a card with a picture of its top and its name. Picking one adds a copy, with new IDs, where an empty Row would go, in one undo step, with one `mq-change`, selects it and says "Footer added, position 2 of 3." In the Add panel, one can also be dragged onto the email, between two Rows, and the search finds one by its name.
  
  What changes for a host:
  
  - Each `row` is checked as a paste is, and brought up to date from its `version`. One the editor can't take, with no `version`, or with no `name`, isn't offered, and the console says why.
  - A Saved Row whose Column widths aren't a layout's gets even Columns, as a pasted Row does.
  - `SavedRow`, from `@mailquilt/editor` and `@mailquilt/react`, is the type of each, and `HostAppProperties` gains `savedRows`. An object typed `HostAppProperties` still compiles.
  - The Rows list's + opens its popover level with the +, moved up as far as it needs to fit, and it scrolls where the window is too short. On the collapsed list it used to open upwards from the +.
  - No theme token is added or changed.
- 3dd65b3: Breaking, for the `HostAppProperties` type only: send a test from Check. A host passes `sendTest`, a function that gets `{ html, text, subject }`, the email as `exportHtml()` and `exportText()` give it and the host's `subject`, and sends it through its own sending service to whoever it chooses. Check then has a Send a test button in "Before you export", off until the email is checked. While the test sends it says "Sending…". Once the promise resolves, Check shows and announces "Test sent.". When it rejects with an `Error`, Check shows and announces its message, or "The test wasn't sent. Try again." when it has none, as an upload failure does.
  
  What changes for a host:
  
  - A new optional property `sendTest` on `<mail-quilt>` and `<mail-quilt-shell>`, and prop on `MailQuilt` and `MailQuiltShell`. The Shell and both React components pass it to the editor. Without it, there's no button. Nothing is removed or renamed.
  - The exported `HostAppProperties` type gains `sendTest`. Code that uses it as usual keeps compiling: `MailQuiltProps` objects, setting properties on the element, and `implements HostAppProperties`. Code that needs every property stops compiling until it adds `sendTest`, such as `Required<HostAppProperties>` or a `{ [Name in keyof HostAppProperties]-?: … }` list.
  - No theme token is added or changed.
- d2c54f9: Breaking: Starter emails. `<mail-quilt>` and `<mail-quilt-shell>` take `starterEmails`, and both React components a `starterEmails` prop: a list of `{ name, description, email }`. While the email has no Rows and the person hasn't started it, a start screen in Edit offers Blank and then each one as a card with a picture of its top. Picking one makes the email a copy of it, settings and Rows with new IDs, in one undo step, with one `mq-change`, and says "Started from" its name. Blank shows the empty email, with focus on its first layout. Once the email has had a Row, or Blank is picked, the start screen doesn't come back until a new `value` is set.
  
  What changes for a host:
  
  - Each `email` is checked as `value` is, and brought up to date from an older version. One the editor can't open, or with no `name`, isn't offered, and the console says why.
  - A Starter email's Row whose Column widths aren't a layout's gets even Columns, as a pasted Row does.
  - `createEmail()` gives an email with one Row, so the start screen needs one with `rows: []`.
  - `StarterEmail`, from `@mailquilt/editor` and `@mailquilt/react`, is the type of each, and `HostAppProperties` gains `starterEmails`.
  - No theme token is added or changed.
- 6e7db51: Launch the Studio v2 editor interface and Host-App DX controls:
  
  - **Unified Right Inspector & inline controls:** Replaces the split desktop Selection bar + hidden More panel with a single docked Right Inspector (sticky toggle pill on narrow desktop, modal sheet on phones) featuring clickable breadcrumbs, Column quick-links, architectural inline Padding schematic, progressive inline Border, inline Video Play radio group, and SVG corner presets.
  - **Floating icon-only left rail & outer-margin chrome:** Compact `44px` left rail for Rows, Add, and direct draggable blocks; outer-margin Block/Row tag, drag grip, and quick-action capsule.
  - **1-line `--mq-accent` theming:** Setting `--mq-accent` automatically derives the accent palette in both light and dark themes while honoring all existing `--mq-*` tokens.
  - **Host-App DX props & Shell slots:** Adds `blocks`, `modes`, and `chrome="floating" | "docked"` on `<mail-quilt>`, `<mail-quilt-shell>`, and React wrappers (`MailQuilt`, `MailQuiltShell`), plus `slot="header-start"` and `slot="header-end"` (visible in the desktop top bar and phone menu).
  - **Breaking (public TypeScript types only):** Adds optional `blocks` and `modes` fields to the shipped `HostAppProperties` type in `@mailquilt/editor`, and adds optional `chrome` (`MailQuiltProps`, `MailQuiltShellProps`) and `children` (`MailQuiltShellProps`) props to the shipped React wrapper prop types in `@mailquilt/react`. Existing runtime applications and optional-prop consumers require no changes, but custom TypeScript implementations that exhaustively implement `HostAppProperties` or mirror these prop interfaces may need to account for the new optional fields.
- 3a19e4e: Breaking: web fonts from the Host app's list. `<mail-quilt>` and `<mail-quilt-shell>` take `fonts`, and both React components a `fonts` prop: a list of `{ name, url, fallback }`, where `url` is an `https:` stylesheet that declares the font, such as Google Fonts', and `fallback` is the fonts a reader sees where it doesn't load. Style's Headings and Body lists offer them as "Your fonts", above the system fonts, each with "Falls back to" its first fallback. A font picked is stored in the email, in the settings' new optional `fonts`, as its `name` and `url`, and the email's font names it first, followed by its fallback, as in `'Fraunces', Georgia, serif`. The export loads only the fonts the email uses. The Canvas and the lists draw in each font once it loads, and a setting says when its font is loading, or couldn't be loaded and the email shows its fallback.
  
  What changes for a host:
  
  - The settings gain optional `fonts`, part of format version 4, and the `WebFont` type describes each. Core refuses a `url` that isn't `https:`, or holds a quote, bracket, space or backslash, and two fonts with the same name. After every `updateEmailSettings` and `updateEmailStyle`, it drops a font neither the body nor the heading font names, so picking another font takes its URL out in the same undo step.
  - The renderer writes `<link>` and `@import` tags inside a non-MSO `<mj-raw>` block in `<mj-head>` for each stored web font whose whole family name is used by the email's body font or (when the email has a Heading) heading font, deduplicating stylesheet URLs and escaping link attributes. An email with no `fonts` exports as before.
  - The editor adds each font's stylesheet to your page's `<head>`. A Content Security Policy needs `style-src` to allow the stylesheets and `font-src` the font files, such as `https://fonts.googleapis.com` and `https://fonts.gstatic.com`.
  - A font in `fonts` whose name, URL or fallback the editor can't use, or whose name an earlier one has, is left out, and said on the console.
  - `HostFont`, from `@mailquilt/editor`, is the type of each font in the list, and `HostAppProperties` gains `fonts`.
  - No theme token is added or changed.

### Patch Changes

- 21204d3: Align key-map `stops` propagation on acted-on keys with the keyboard documentation, clarify settings-field undo and Selection-bar Merge Tag hint contracts in the docs, add kebab-case `save-key` to Svelte's `<mail-quilt-shell>` element types, re-export `PluralStringId` and `PluralOverrideId`, and fix hidden-column `Escape`, multi-editor clipboard ownership, link boundary handling, and text/focus edge cases.
- bde4ed1: `HostFont`, the type of one of `fonts`, is now exported from `@mailquilt/react` as well, like `SavedRow` and `StarterEmail`. On a React 18 server, in development, the components no longer log React's "useLayoutEffect does nothing on the server" warning. The rendered empty element is the same.
- Updated dependencies [2c89191]
- Updated dependencies [e192c9d]
- Updated dependencies [a240d3c]
- Updated dependencies [a4611b4]
- Updated dependencies [9f996bf]
- Updated dependencies [784a947]
- Updated dependencies [b38ed55]
- Updated dependencies [a1f6ca8]
- Updated dependencies [e2f365b]
- Updated dependencies [6dc183d]
- Updated dependencies [2a6cd58]
- Updated dependencies [32a5761]
- Updated dependencies [6a094be]
- Updated dependencies [71bb21c]
- Updated dependencies [f882bbb]
- Updated dependencies [62fac04]
- Updated dependencies [e99631a]
- Updated dependencies [6364579]
- Updated dependencies [a8770dd]
- Updated dependencies [21204d3]
- Updated dependencies [238f678]
- Updated dependencies [fd2cde8]
- Updated dependencies [3fa9838]
- Updated dependencies [960d72c]
- Updated dependencies [d978a30]
- Updated dependencies [b38ba82]
- Updated dependencies [7b3a867]
- Updated dependencies [89fa30d]
- Updated dependencies [68ac1b1]
- Updated dependencies [598eb9d]
- Updated dependencies [db2ed8e]
- Updated dependencies [9ab089c]
- Updated dependencies [2a29572]
- Updated dependencies [b815bbb]
- Updated dependencies [bd2b9b0]
- Updated dependencies [8034a69]
- Updated dependencies [8f00b20]
- Updated dependencies [5bcc5ba]
- Updated dependencies [715566b]
- Updated dependencies [50d2205]
- Updated dependencies [be8bc42]
- Updated dependencies [04ac8c7]
- Updated dependencies [596bd67]
- Updated dependencies [568a4c4]
- Updated dependencies [3dd65b3]
- Updated dependencies [2eafb43]
- Updated dependencies [f9ded64]
- Updated dependencies [d2c54f9]
- Updated dependencies [6e7db51]
- Updated dependencies [56282fe]
- Updated dependencies [7338641]
- Updated dependencies [a3c8841]
- Updated dependencies [69b9126]
- Updated dependencies [3a19e4e]
  - @mailquilt/editor@0.4.0

## 0.3.0

### Minor Changes

- 703bc4e: Breaking: a Text Block can hold bulleted and numbered Lists, one level deep, with one paragraph in each item. In rich text they're `bulletList` and `orderedList` nodes holding `listItem`s, part of format version 3, and `RichTextDocument`'s `content` can now hold a `RichTextList` as well as a `RichTextParagraph`. A Heading can't have Lists, and its text is the new `RichTextHeadingDocument` type. The export writes each List as `<ul>` or `<ol>` with its margins and padding inline, and each item with a paragraph's styles and line height. A numbered List starts at 1. The format bar gets Bulleted list and Numbered list buttons, which show when they're on, and Shift+Ctrl/⌘+8 and Shift+Ctrl/⌘+7 turn them on and off on any keyboard layout. Enter in an empty item leaves the List, Backspace at the start of an item makes it a paragraph, and Backspace at the start of the paragraph after a List joins it to the last item. Delete at the end of a List's last item, or of the paragraph before a List, pulls in the next paragraph or the next List's first item, and that List keeps its type. Two Lists of one type left next to each other by Backspace or Delete become one. A pasted List comes in as a List, with any List inside it flattened to one level. Typing "- " or "1. " stays as typed.
- 77b334b: Breaking: the saved format is version 3, and a Merge Tag in a Text or Heading Block is one unit. In rich text it's a `mergeTag` node, `{ "type": "mergeTag", "attrs": { "name": "first_name" } }`, whose name is what goes between the braces, exactly as written. Backspace and Delete remove a tag whole, the cursor can't go inside it, and formatting goes on all of it. A tag becomes a node when its `}}` is typed, and each tag in pasted text does too. On the canvas a tag shows its name, and a screen reader, its tooltip and a plain-text copy give `{{name}}`. An email saved with version 2 is upgraded as it loads, and exports exactly as before. An email saved with version 3 can't be opened by an older package. Every email saved with `0.3` is version 3, even one that uses none of the new features, so where a web app and a render worker are on different versions, such as a web app that saves emails with `0.3` and a worker that renders them with `0.2`, the worker refuses them. Update the worker first, or both together. The new `RichTextMergeTag` type describes the node.
- 20992ed: A Merge Tag picker in text. Give `<mail-quilt>` your app's Merge Tags as `mergeTags`, an array of `{ name, label }`, and typing `{{` in a Text or Heading Block opens a list of them at the cursor, which what's typed after `{{` narrows by name and label. ↑ and ↓ move through it, Enter or Tab puts in the highlighted tag as one unit in place of what was typed, and Escape closes it and leaves the text. A click on a tag puts it in too. Focus stays in the text, which names the list and its highlighted tag to a screen reader. The format bar gets a Merge Tag button that types `{{`. On the canvas a tag shows its label, or its name without one, and a change to `mergeTags` redraws the labels without changing the email. The Preview and the export still have `{{name}}`. A tag typed by hand still becomes one unit when its `}}` is typed, listed or not. Without `mergeTags`, nothing changes. `<mail-quilt-shell>` takes the same property, and `MailQuilt` and `MailQuiltShell` take it as a prop.
- 647bc11: Breaking: a Social Block, in format version 3, shows linked icons for Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest, Threads, Bluesky and a website. Its props are `links`, a list of `{ network, url }` in the order the icons show, with each network at most once, `iconStyle`, `"color"` or `"white"`, `iconSize`, 32, 40 or 48, and `align`. Each URL is checked as a link, so it can hold a Merge Tag. A link without a URL stays in the list, faded on the canvas, and is left out of the export, and a Social Block with no URL at all is left out, as an Image without one is. A new Social Block has no links, and the Side panel sets its links, style, size and alignment. There, a person adds a network not yet in the list, types its URL, and moves it up or down or removes it with buttons. Each link's buttons are one toolbar, one stop for Tab with the arrow keys across it, focus stays with a link that moves, and each change is announced.
  
  The export writes the icons with MJML's social element, each one's image given, so nothing loads from Mailjet, with the network's name as its alt text and a gap of half the icon's size. The icons are PNGs in the renderer's `icons` folder, and emails load them from jsDelivr at the renderer's exact version. `renderEmail` takes a `socialIconsUrl` option, and `<mail-quilt>`, `<mail-quilt-shell>` and both React components take a `socialIconsUrl` property, so a Host app can serve the icons from its own storage. The canvas and Preview load the same URLs as the export, and an empty `socialIconsUrl` counts as none. On the canvas, a faded icon's name says it has no URL yet. A Social Block copied into another app gives its linked networks' names. The logos are their owners' trademarks, and `icons/NOTICE.md` credits each source and its licence.
- 9648b8a: Image upload. Give `<mail-quilt>` an `uploadImage` function, which uploads a file to your own storage and returns `{ url }`, and the Image settings get an Upload image button beside the Image URL. `<mail-quilt-shell>` takes the same property, and `MailQuilt` and `MailQuiltShell` take it as a prop. The picker offers PNG, JPEG and GIF, and refuses other files before your function is called. While the upload runs, the Image Block shows "Uploading…", and the URL your function returns is checked as a typed Image URL is. A rejection's `Error` message is shown by the Image URL field and read out. Image files can also be dropped: one dropped on an Image Block sets its image, and files dropped elsewhere on the email each add an Image Block where they land, with the same drop line as a Block from the Content tab. The upload is aborted through `signal` when its Image Block is deleted, undone or replaced by a new `value`. The new `HostAppProperties` type lists the properties. [Upload images](https://editor.mailquilt.com/docs/upload-images) shows a pre-signed upload.

### Patch Changes

- Updated dependencies [f08e0bc]
- Updated dependencies [9925d65]
- Updated dependencies [5e07cec]
- Updated dependencies [10b300f]
- Updated dependencies [729d5d7]
- Updated dependencies [703bc4e]
- Updated dependencies [4cb002d]
- Updated dependencies [77b334b]
- Updated dependencies [20992ed]
- Updated dependencies [151b5dc]
- Updated dependencies [63f6621]
- Updated dependencies [1a5332b]
- Updated dependencies [647bc11]
- Updated dependencies [be4a8a2]
- Updated dependencies [9b3ac5e]
- Updated dependencies [9648b8a]
  - @mailquilt/editor@0.3.0

## 0.2.0

### Minor Changes

- 7c1e04c: A link or image URL that starts with `httpſ:` in place of `https:`, or a color with anything but a plain space after a comma, such as `rgb(0,\n0,0)` or a no-break space, is refused when set. Neither is a link or a color the docs describe. The same goes for a new language code with `ſ` or the Kelvin sign `K` in place of s or k. A saved language still loads whatever it is.
  
  An email saved with 0.1.0 that holds one of these still opens. **Breaking:** emails are now saved as version 2 of the format, and a version 1 email is upgraded as it loads: such a color gets a plain space after each comma, and such a URL starts with `https:`. Mail Quilt 0.1.0 refuses a version 2 email as newer, so update every package that reads your emails, such as a renderer on your server, at the same time.
- 83b7114: **Breaking:** `MailQuilt` and `MailQuiltShell` take only the props that mean something on their element. Besides their own, those are `aria-*` attributes, React's events such as `onKeyDown`, and `className`, `hidden`, `id`, `inert`, `lang`, `role`, `slot`, `style`, `suppressHydrationWarning` and `title`. Before, they took every prop of an HTML element, such as a form field's `defaultValue`, and `dir`, though the editor is left to right on any page, and `translate`, which React set as a property, so `translate="no"` turned translation on. Those are now type errors.

### Patch Changes

- 739ee11: When the editor's code can't load, such as when its file fails to download, `onError` is called with the reason, starting "The editor couldn't load:". Before, the component stayed empty and nothing was called. Without `onError`, the failure is an unhandled rejection, as before, and only one under StrictMode, which mounts the component twice. A component removed before its load fails reports nothing, with or without `onError`.
- Updated dependencies [4154f21]
- Updated dependencies [f4c0806]
- Updated dependencies [7c1e04c]
- Updated dependencies [3eb84b6]
- Updated dependencies [146b517]
- Updated dependencies [07ac505]
- Updated dependencies [362d8c5]
- Updated dependencies [18a5e61]
- Updated dependencies [7c1e04c]
- Updated dependencies [87a4e62]
- Updated dependencies [5cbbfdc]
- Updated dependencies [27d37bf]
- Updated dependencies [27d37bf]
- Updated dependencies [2ed9203]
- Updated dependencies [4d6cd17]
- Updated dependencies [91086d5]
- Updated dependencies [5bf5d47]
- Updated dependencies [38882f8]
- Updated dependencies [5911f8e]
- Updated dependencies [e878b73]
- Updated dependencies [593d67f]
- Updated dependencies [abea3ec]
- Updated dependencies [5533e5a]
  - @mailquilt/editor@0.2.0

## 0.1.0

### Minor Changes

- 72b0977: First release of the React components.
  
  - `<MailQuilt>` and `<MailQuiltShell>` wrap the editor, with `value`, `onChange` and `onError`.
  - `className`, `style`, `id` and `aria-*` pass through to the element.
  - Works in Next.js, including Server Components, which render an empty element that the editor fills in the browser.

### Patch Changes

- Updated dependencies [72b0977]
  - @mailquilt/editor@0.1.0
