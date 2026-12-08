/**
 * Every word the editor shows or announces, in English, by its ID. A Host app
 * replaces any of them through `strings`, and what it leaves out stays as
 * here. A word in braces, such as `{row}`, is a placeholder the editor fills
 * in, and a replacement can move it or leave it out. A Merge Tag such as
 * `{{cta_url}}` has two braces, and is never filled in.
 *
 * Kept free of anything that defines the elements, so a server can import it
 * from `@mailquilt/editor/strings`.
 */
// oxlint-disable-next-line sort-keys -- Grouped by where each text shows, which is how a host finds one.
export const STRINGS = {
  /** The language of these words, for screen readers and lists such as "A, B or C". */
  language: "en",

  // Kinds of Block, as a person calls them.
  "block.button": "Button",
  "block.custom": "Custom",
  "block.divider": "Divider",
  "block.heading": "Heading",
  "block.html": "HTML",
  "block.image": "Image",
  "block.menu": "Menu",
  "block.social": "Social",
  "block.spacer": "Spacer",
  "block.table": "Table",
  "block.text": "Text",
  "block.video": "Video",

  // Key names in tooltips and in what a screen reader is told to press.
  "key.alt": "Alt",
  "key.ctrl": "Ctrl",
  "key.shift": "Shift",
  "key.backspace": "Backspace",
  "key.delete": "Delete",
  "key.end": "End",
  "key.enter": "Enter",
  "key.escape": "Escape",
  "key.home": "Home",
  "key.tab": "Tab",
  "key.arrowDown": "ArrowDown",
  "key.arrowLeft": "ArrowLeft",
  "key.arrowRight": "ArrowRight",
  "key.arrowUp": "ArrowUp",
  /** A control and the keys that do the same, in its tooltip. */
  withKeys: "{label} ({keys})",

  // The top bar, above every Mode.
  "topBar.undo": "Undo",
  "topBar.redo": "Redo",
  "topBar.modes": "Modes",
  "topBar.edit": "Edit",
  "topBar.style": "Style",
  "topBar.check": "Check",
  /** A Mode's tooltip, which says how to reach the others. */
  "topBar.modeKeys": "{mode} (← → to move between Modes)",
  /** Why Style, Check and the Shell's Export are off. */
  "topBar.emptyEmail": "Add something to the email first",
  "topBar.view": "View",
  "topBar.desktop": "Desktop",
  "topBar.phone": "Phone",
  /** Editor layout preset switch in the top bar and phone menu. */
  "topBar.preset": "Editor preset",
  "topBar.simple": "Simple",
  "topBar.studio": "Studio",
  /** On-demand Right Inspector drawer toggle in Simple mode. */
  "topBar.inspector": "Inspector",
  /** On a phone, the menu of what the top bar has no room for. */
  "topBar.menu": "More",
  /** On a phone, leaves the text being typed in. */
  "topBar.doneTyping": "Done",
  /** In the phone menu, under the View switch. */
  "topBar.phoneValues":
    "Font size, padding and Image width you change in the Phone view apply on phones only.",

  // Sheets, which open from the bottom of a phone's screen.
  "sheet.done": "Done",
  "sheet.back": "Back",

  // The Canvas.
  "canvas.block":
    "{type} Block, Row {row}, Column {column}, position {position} of {count}",
  /** A Block that shows on one device: "… position 2 of 3. Phones only". */
  "canvas.blockShownOn":
    "{type} Block, Row {row}, Column {column}, position {position} of {count}. {words}",
  "canvas.dragBlock": "Drag Block",
  "canvas.moveBlockUp": "Move Block up",
  "canvas.moveBlockDown": "Move Block down",
  "canvas.duplicateBlock": "Duplicate Block",
  "canvas.deleteBlock": "Delete Block",
  "canvas.row": "Row {row}",
  "canvas.column": "Column {column}",
  "canvas.rowTag": "Row",
  "canvas.moveRowUp": "Move Row up",
  "canvas.moveRowDown": "Move Row down",
  "canvas.duplicateRow": "Duplicate Row",
  "canvas.deleteRow": "Delete Row",
  /** In place of a folded Block or Row: "Row 5 · Phones only". */
  "canvas.notHere": "{name} · {words}",
  "canvas.dropHere": "Add a Block, or drop one here",
  /** An empty Column's button, which shows `canvas.dropHere`, named with where it is. */
  "canvas.addToColumn":
    "Add a Block, or drop one here, in Row {row}, Column {column}",
  "canvas.emailTools": "Email tools",
  "canvas.check": "Check the email",
  "canvas.textOf": "{type} Block",
  "canvas.blockKeys":
    "Press {editText} to edit the text, and {backToBlock} to come back. In the text, press {formatBar} to reach its formatting. Press {selectBlock} to select another Block, and {moveBlock} to move this one.",
  "canvas.blockKeysNoText":
    "Press {selectBlock} to select another Block, and {moveBlock} to move this one.",
  /** On a phone, in the Selection bar with nothing selected. */
  "canvas.tapBlock": "Tap a Block to change it",

  // What Blocks show on the Canvas before they have content.
  "image.uploading": "Uploading…",
  "image.noUrl": "No image URL yet",
  "image.failed": "Couldn't load {url}",
  "social.noLinks": "No social links yet",
  "social.noUrls": "No social link has a URL yet",
  "social.iconWithoutUrl": "{network}, no URL yet",
  "menu.noLinks": "Add the links this menu shows",
  "video.empty": "Add a video",
  "video.emptyWhy":
    "Paste its link in the bar above, then add a thumbnail. Readers click the thumbnail to watch it, since email can't play video.",
  "video.noThumbnail": "Add a thumbnail",
  "video.addingPlay": "Adding the play button…",
  "html.empty": "Empty HTML block",
  "html.addTitle": "Add HTML",
  "html.addHint": "Paste email-safe HTML. Scripts and unsafe CSS are removed.",
  "html.edit": "Edit HTML",
  "html.preview": "Preview",
  "html.code": "Code",
  "html.mode": "HTML view",
  "html.codeLabel": "HTML code",
  "html.codePlaceholder": "<p>Paste email-safe HTML…</p>",
  "html.footer": "Sanitized on export — scripts & unsafe CSS removed",
  "html.inspectorHint": "Edit email-safe HTML inline on the canvas.",
  "html.inspectorHintPhone": "Edit email-safe HTML in the code editor.",
  "html.mergeTagsSupported": "Merge Tags supported",
  "html.disabledNote": "HTML editing is turned off by this app.",
  "html.sanitizedRemovedOne": "Removed 1 unsafe item",
  "html.sanitizedRemovedMany": "Removed {count} unsafe items",
  "custom.unregistered": "Custom block ({type})",
  "custom.unregisteredBody":
    "This app hasn't registered this block — kept intact on save.",
  "custom.renderError": "Couldn't preview this block.",
  "custom.emptyPreview": "{label} — empty preview",
  "custom.addItem": "Add {item}",
  "custom.itemName": "{item} {position}",
  "custom.invalidUrl":
    "Use an https:, http:, mailto:, tel: link, or a Merge Tag.",
  "custom.invalidNumber": "Enter a valid number.",
  "custom.numberBetween": "Must be between {min} and {max}.",
  "custom.numberAtLeast": "Must be at least {min}.",
  "custom.numberAtMost": "Must be at most {max}.",
  "custom.urlPlaceholder": "https://example.com",
  "add.customBlocks": "Custom",
  "countdown.days": "Days",
  "countdown.hours": "Hours",
  "countdown.min": "Min",
  "countdown.sec": "Sec",
  "countdown.expiredDefault": "Offer ended",
  "countdown.imageAlt": "Countdown ending {date}",
  "countdown.imageAltNoDate": "Countdown timer",
  "table.structure": "Structure",
  "table.appearance": "Appearance",
  "table.headerRow": "Header row",
  "table.striped": "Striped rows",
  "table.headerFill": "Header fill",
  "table.headerText": "Header text",
  "table.borders": "Borders",
  "table.cellPadding": "Cell padding",
  "table.columnHeading": "Column {number}",
  "table.addRow": "Add row",
  "table.addRowShort": "+ Row",
  "table.removeRow": "Delete row",
  "table.removeRowAt": "Delete row {row}",
  "table.addColumn": "Add column",
  "table.removeColumn": "Delete column",
  "table.removeColumnAt": "Delete column {column}",
  "table.minCell": "A table needs at least one cell.",
  "table.maxRows": "A table can have at most {max} rows.",
  "table.maxColumns": "A table can have at most {max} columns.",
  "table.cellLabel": "Row {row}, column {column}",
  "table.cellActions": "Table rows and columns",
  "table.rowAddedOne": "Row added, 1 row.",
  "table.rowAdded": "Row added, {count} rows.",
  "table.rowRemovedOne": "Row deleted, 1 row left.",
  "table.rowRemoved": "Row deleted, {count} rows left.",
  "table.rowRemovedAtOne": "Row {row} deleted, 1 row left.",
  "table.rowRemovedAtMany": "Row {row} deleted, {count} rows left.",
  "table.columnAddedOne": "Column added, 1 column.",
  "table.columnAdded": "Column added, {count} columns.",
  "table.columnRemovedOne": "Column deleted, 1 column left.",
  "table.columnRemoved": "Column deleted, {count} columns left.",
  "table.columnRemovedAtOne": "Column {column} deleted, 1 column left.",
  "table.columnRemovedAtMany": "Column {column} deleted, {count} columns left.",
  "bgImage.label": "Background image",
  "bgImage.short": "Image",
  "bgImage.choose": "Choose image",
  "bgImage.urlPlaceholder": "https://example.com/hero.jpg",
  "bgImage.apply": "Apply",
  "bgImage.replace": "Replace background image",
  "bgImage.remove": "Remove background image",
  "bgImage.removed": "Background image removed.",
  "bgImage.vmlIncluded": "Outlook VML included",
  "bgImage.size": "Size",
  "bgImage.sizeCover": "Cover",
  "bgImage.sizeContain": "Contain",
  "bgImage.sizeAuto": "Auto",
  "bgImage.position": "Position",
  "bgImage.pos.topLeft": "Top left",
  "bgImage.pos.topCenter": "Top center",
  "bgImage.pos.topRight": "Top right",
  "bgImage.pos.centerLeft": "Center left",
  "bgImage.pos.center": "Center",
  "bgImage.pos.centerRight": "Center right",
  "bgImage.pos.bottomLeft": "Bottom left",
  "bgImage.pos.bottomCenter": "Bottom center",
  "bgImage.pos.bottomRight": "Bottom right",
  "bgImage.repeat": "Repeat",
  "bgImage.repeatNone": "No repeat",
  "bgImage.repeatAll": "Repeat",
  "bgImage.repeatX": "Repeat horizontally",
  "bgImage.repeatY": "Repeat vertically",
  "bgImage.fallbackHint": "Background color shows while the image loads.",

  // The format bar and its link field.
  "format.bar": "Text formatting",
  "format.bold": "Bold",
  "format.italic": "Italic",
  "format.underline": "Underline",
  "format.bulletList": "Bulleted list",
  "format.numberedList": "Numbered list",
  "format.link": "Link",
  "format.editLink": "Edit link",
  "format.lineBreak": "Line break",
  "format.mergeTag": "Merge Tag",
  "format.mergeTagKeys": "Merge Tag (type {{)",
  "format.linkUrl": "Link URL",
  "format.applyLink": "Apply",
  "format.removeLink": "Remove link",
  "format.cancelLink": "Cancel",
  /** Under a link field, while what's typed will be saved with a scheme added. */
  "field.link.saves": "Links to {href}",

  // The Merge Tag picker.
  "mergeTags.picker": "Merge Tags",
  /** With no-break spaces, so the braces never end or start a line. */
  "mergeTags.hint": "Type\u00A0{{\u00A0to add a Merge Tag.",

  // Simple writing mode and inline / slash command menu.
  "simple.emptyEmailHint": "Write your email, or type / to insert a block…",
  "simple.emptyParagraphHint": "Type / to insert a block",
  "simple.phoneHint": "Type / or tap + to insert",
  /** Accessible name for a non-text Block's floating quick bar in Simple mode. */
  "simple.quickBar": "{name} quick settings",
  "simple.inspector": "Inspector",
  "simple.addAlt": "Add alt text",
  "simple.addLinks": "Add links",
  "simple.oneLink": "1 link",
  "simple.linksCount": "{count} links",
  "slash.picker": "Insert block",
  "slash.desc.heading": "Section title",
  "slash.desc.text": "Paragraph of text",
  "slash.desc.bulletList": "Bulleted list items",
  "slash.desc.orderedList": "Numbered list items",
  "slash.desc.image": "Picture or logo",
  "slash.desc.button": "Call-to-action button",
  "slash.desc.divider": "Horizontal line",
  "slash.desc.spacer": "Vertical space",
  "slash.desc.social": "Social network icons",
  "slash.desc.menu": "Navigation links",
  "slash.desc.video": "Video thumbnail with link",
  "slash.desc.html": "Custom HTML snippet",
  "slash.desc.table": "Structured data table",
  "slash.desc.custom": "Custom block",

  // The Selection bar.
  /** The Selection bar, named for what it's the settings of. */
  "bar.of": "{name} settings",
  "bar.email": "Email",
  "bar.row": "Row",
  "bar.column": "Column",
  "bar.background": "Background",
  "bar.align": "Align",
  "bar.border": "Border",
  "bar.border.solid": "{width}px solid",
  "bar.border.dashed": "{width}px dashed",
  "bar.border.dotted": "{width}px dotted",
  "bar.pixels": "{value} px",
  /** Before the selected Block's type, on the bar's chip: "Row 3 /". */
  "bar.path": "{row} /",
  /** The chip's menu, of what's around what's selected. */
  "bar.around": "Select",
  "bar.aroundBlock": "The {block} Block, or what it's in",
  "bar.aroundColumn": "{column}, or what it's in",
  "bar.more": "More settings and actions",
  "bar.close": "Close",
  /** A color button's name: what it shows, such as "Fill", and its value. */
  "bar.valueOf": "{label}: {value}",
  "bar.fill": "Fill",
  "bar.textColor": "Text",
  "bar.color": "Color",
  "bar.addLink": "Add a link",
  "bar.alt": "Alt",
  "bar.decorative": "Screen readers skip it.",
  "bar.upload": "Upload",
  "bar.replace": "Replace",
  "bar.uploadImage": "Upload image",
  "bar.imageUrl": "Paste an image URL",
  "bar.pasteImageUrl": "Or paste an image URL",
  "bar.widthFill": "Width: fill Column",
  "bar.widthOf": "Width: {width}px",
  "bar.width": "Width",
  "bar.thickness": "Thickness",
  "bar.height": "Height",
  "bar.links": "Links",
  "bar.videoUrl": "Paste a link to the video",
  "bar.thumbnail": "Thumbnail",
  "bar.addThumbnail": "Add a thumbnail",
  "bar.thumbnailWaits": "Paste the video's link first",
  "bar.describeThumbnail": "Describe the thumbnail",
  "bar.playButton": "Play button",
  "bar.uploadThumbnail": "Upload a thumbnail",
  "bar.columns": "Columns",
  "bar.layout": "{layout} layout",
  "bar.padding": "Padding",
  "bar.everySide": "Every side",
  "bar.sameOnEverySide": "Same on every side",
  "bar.stackOnPhones": "Stack on phones",
  "bar.preheader": "Preheader",
  "bar.language": "Language",

  "more.blockPlace": "Row {row}, Column {column}",
  "more.columns": "{count} Columns",
  "more.columnOf": "In Row {row}",
  "more.box": "Box",
  /** Where a Block or Row shows, in More. */
  "more.showOn": "Show on",
  "showOn.all": "All devices",
  /** A Block or Row that shows on one device, as More, the Rows list and the Canvas say it. */
  "device.desktopOnly": "Desktop only",
  "device.phonesOnly": "Phones only",
  /** A field's Phone value, in the Phone view: "Font size on phones". */
  "phone.title": "{field} on phones",
  "phone.values": "{phone} on phones, {desktop} on desktop.",
  "phone.description": "{title}. {values}",
  "phone.useDesktop": "Use the desktop value ({desktop})",
  /** The desktop value of an Image's width it doesn't set. */
  "phone.fillsColumn": "filling the Column",
  /** A field without Phone values, in the Phone view. */
  "phone.everyDevice": "Changes on every device",
  "more.squareInOutlook": "Outlook on Windows shows square corners.",
  "more.oneColumn": "1 Column",
  "more.actions": "Actions",
  "more.moveUp": "Move up",
  "more.moveDown": "Move down",
  "more.duplicate": "Duplicate",
  "more.delete": "Delete",
  "more.copy": "Copy",
  "more.cut": "Cut",
  "more.paste": "Paste below",
  "more.moveLeft": "Move to the Column before",
  "more.moveRight": "Move to the next Column",
  "more.onlyColumn": "It's in the only Column",
  "more.firstColumn": "It's in the first Column",
  "more.lastColumn": "It's in the last Column",
  "more.firstRow": "It's the first Row",
  "more.lastRow": "It's the last Row",
  "more.selectRow": "Select Row {row}",

  // Saving a Row to the Host app's Saved Rows library (`onSaveRow`).
  "saveRow.action": "Save Row",
  "saveRow.rowButton": "Save Row {position}",
  "saveRow.title": "Save to Saved Rows",
  "saveRow.nameLabel": "Row name",
  "saveRow.placeholder": "e.g. Company footer",
  "saveRow.cancel": "Cancel",
  "saveRow.saving": "Saving…",
  "saveRow.emptyName": "Enter a name for this Row.",
  "saveRow.failed": "Couldn't save this Row. Try again.",
  "saveRow.saved": "Saved “{name}” to Saved Rows.",

  // Adding Blocks and Rows: the Add panel, and the picker on the Canvas.
  "add.add": "Add",
  "add.panel": "Add",
  "add.searchAll": "Search Blocks and Rows",
  "add.searchBlocks": "Search Blocks",
  "add.blocks": "Blocks",
  "add.emptyRows": "Empty Rows",
  "add.addBlock": "Add {type} Block",
  "add.addLayout": "Add {layout} Row",
  "add.savedRows": "Saved Rows",
  "add.here": "Add a Block here",
  /** Under the picker, where what's picked goes: "Adds below the Text, in Row 3". */
  "add.below": "Adds below the {type}, in Row {row}",
  "add.noBlock": "No Block called “{query}”",
  "add.noBlockSaid": "No Block called “{query}”. Try Text, Image or Button.",
  "add.nothing": "Nothing called “{query}”",
  "add.nothingSaid": "Nothing called “{query}”. Try Text, Image or Button.",
  "add.try": "Try Text, Image or Button.",

  // The Style Mode: the email's Email style, beside the Canvas.
  "style.title": "Email style",
  "style.lead": "Every Block uses these unless it sets its own.",
  "style.colors": "Colors",
  "style.sections": "Style settings",
  "style.page": "Page",
  "style.email": "Email",
  "style.text": "Text",
  "style.buttons": "Buttons",
  "style.links": "Links",
  "style.type": "Text",
  "style.headings": "Headings",
  "style.body": "Body",
  "style.heading1": "Heading 1",
  "style.heading2": "Heading 2",
  "style.heading3": "Heading 3",
  "style.bodyText": "Body text",
  "style.corners": "Button corners",
  "style.square": "Square",
  "style.rounded": "Rounded",
  "style.pill": "Pill",
  /** Beside a setting that isn't set, before the built-in value. */
  "style.default": "Default",
  "style.sameAsPage": "Same as page",
  "style.sameAsText": "Same as text",
  "style.sameAsBody": "Same as body",
  /** Under "Same as body" in the Headings font list. */
  "style.bodyFont": "{font}, the body font",
  "style.useDefault": "Use the default ({value})",
  "style.pixels": "{value}px",
  /** A size's field: "Heading 1 size". */
  "style.size": "{label} size",
  "style.defaultIs": "Default is {value}",
  /** A size's field, for screen readers: "Heading 1 size (px)". */
  "style.sizeField": "{size} ({unit})",
  "style.hex": "Hex",
  "style.inThisEmail": "In this email",
  /** The square that picks how saturated and bright a color is. */
  "style.shade": "{label} shade",
  "style.shadeValue": "Saturation {saturation}%, brightness {brightness}%",
  "style.hue": "Hue",
  "style.searchFonts": "Search fonts",
  /** The Host app's web fonts, above the system fonts. */
  "style.yourFonts": "Your fonts",
  "style.systemFonts": "System fonts",
  /** Under a web font in a font list, and the first of its fallbacks. */
  "style.fallsBackTo": "Falls back to {font}",
  /** Under a font setting, while its web font loads. */
  "style.fontLoading": "Loading {font}…",
  /** Under a font setting whose web font didn't load. */
  "style.fontFailed":
    "{font} couldn't be loaded, so you see {fallback}, its fallback. Readers may see {fallback} too.",
  "style.noFont": "No font called “{query}”",
  /** On the email, over the first Block a hovered setting changes: "Heading 1 · 32px". */
  "style.reaches": "{label} · {value}",
  /** On the email, over a Block that keeps its own value as a setting changes. */
  "style.keepsOwn": "Keeps its own · {value}",
  // A selected Block's own values, each with a way to match the rest or share it.
  "style.own.makeIt": "Make it {shared}",
  "style.own.headingSize": "This Heading is {own}",
  "style.own.headingSizeWhy": "Every other Heading {level} is {shared}.",
  "style.own.headingSizeShare": "Make every Heading {level} {own}",
  "style.own.headingColor": "This Heading's text is {own}",
  "style.own.textSize": "This Text is {own}",
  "style.own.textSizeWhy": "Other body text is {shared}.",
  "style.own.textSizeShare": "Make all body text {own}",
  "style.own.textColor": "This Text's color is {own}",
  "style.own.menuSize": "This Menu is {own}",
  "style.own.menuColor": "This Menu's links are {own}",
  "style.own.videoColor": "This Video's link is {own}",
  "style.own.headingLinkColor": "This Heading's links are {own}",
  "style.own.textLinkColor": "This Text's links are {own}",
  "style.own.linkColorWhy": "Other links are {shared}.",
  "style.own.linkColorMatch": "Make them {shared}",
  "style.own.linkColorShare": "Make all links {own}",
  "style.own.buttonSize": "This Button's text is {own}",
  "style.own.colorWhy": "Other text is {shared}.",
  "style.own.colorShare": "Make all text {own}",
  "style.own.button": "This Button is {own}",
  "style.own.buttonWhy": "Other Buttons are {shared}.",
  "style.own.buttonShare": "Make every Button {own}",
  "style.own.buttonCorners": "This Button has {own} corners",
  "style.own.buttonCornersWhy": "Other Buttons have {shared} corners.",
  "style.own.buttonCornersMatch": "Give it {shared} corners",
  "style.own.buttonCornersShare": "Give every Button {own} corners",

  // The Rows list, beside the Canvas, and the email with no Rows.
  "rows.list": "Rows",
  /** A Row in the list: "Row 3 of 6: Heading, Text, Button". */
  "rows.item": "Row {position} of {count}: {blocks}",
  /** A Row in the list that shows on one device: "…: Text. Phones only". */
  "rows.itemShownOn": "Row {position} of {count}: {blocks}. {words}",
  "rows.noBlocks": "no Blocks yet",
  /** Move buttons in the phone Rows sheet: "Move Row 2 of 3 up". */
  "rows.moveUp": "Move Row {position} of {count} up",
  "rows.moveDown": "Move Row {position} of {count} down",
  /** A Row's tooltip from the keyboard, with the keys that move it. */
  "rows.moveKeys": "Row {position} of {count} ({up} or {down} to move)",
  "rows.collapse": "Collapse the Rows list",
  "rows.expand": "Expand the Rows list",
  "rows.add": "Add a Row",
  "rows.emptyRow": "Empty Row",
  "rows.addsBelow": "Adds below Row {row}",
  "rows.addsAtEnd": "Adds at the end",
  "rows.none": "No Rows yet",
  "rows.noneHint": "Add one here or on the email.",
  "canvas.startTitle": "Start with a Row",
  "canvas.startText": "Pick how many Columns it has. You can change it after.",

  // The start screen, which offers the Host app's Starter emails.
  "start.title": "Start an email",
  "start.text":
    "Begin from a starter email, or a blank one. You can change everything after.",
  "start.blank": "Blank",
  "start.blankText": "An empty email",

  // Settings fields.
  "settings.none": "None",
  "settings.picker": "{label} picker",
  "settings.unit": "({unit})",
  "settings.numberLabel": "{label} ({unit})",
  "settings.add": "Add",
  /** A list item's field, such as a Social link's URL, named with its item. */
  "settings.listItem": "{name} {label}",
  "settings.moveUp": "Move {name} up",
  "settings.moveDown": "Move {name} down",
  "settings.remove": "Remove {name}",
  "unit.px": "px",

  "field.alignment": "Alignment",
  "field.altText": "Alt text",
  "field.altText.description":
    "What a screen reader says, and what shows if images are off.",
  "field.backgroundColor": "Background color",
  "field.borderColor": "Border color",
  "field.borderRadius": "Corners",
  "field.borderStyle": "Border style",
  "field.borderWidth": "Border width",
  "field.decorative": "Decorative",
  "field.boxBackgroundColor": "Background",
  "field.buttonLabel": "Label",
  "field.color": "Color",
  "field.font": "Font",
  "field.fontSize": "Font size",
  "field.height": "Height",
  "field.iconSize": "Icon size",
  "field.iconStyle": "Icon style",
  "field.iconStyle.description":
    "White is for a dark background. Some email apps' dark modes make a dark background light, which hides white icons. Color icons show on light and dark backgrounds.",
  "field.imageUrl": "Image URL",
  "field.imageUrl.description": "A URL, or a Merge Tag such as {{logo_url}}.",
  "field.imageWidth.description": "Leave empty to fill the Column.",
  "field.language": "Language",
  "field.language.description":
    "A language code, such as en or pt-BR, or one Merge Tag.",
  "field.level": "Level",
  "field.lineColor": "Line color",
  "field.link": "Link",
  "field.play": "Play button",
  "field.thumbnail": "Thumbnail URL",
  "field.thumbnail.description":
    "A URL, or a Merge Tag such as {{video_thumbnail}}. A YouTube link fills it in.",
  "field.videoAlt.description":
    "What the thumbnail shows. A screen reader says it for the link to the video.",
  "field.videoLabel": "Line text",
  "field.videoUrl": "Video link",
  "field.videoUrl.description":
    "Where readers watch it, or a Merge Tag such as {{video_url}}.",
  "play.below": "Below the picture",
  "play.below.description":
    "A line under it, with a play mark and its words. Works in every email app.",
  "play.on": "On the picture",
  "play.on.description":
    "A play button drawn into a copy of the thumbnail, uploaded for you.",
  "play.on.noUploads": "Needs image uploads, which this app doesn't offer.",
  "play.none": "None",
  "play.none.description":
    "Just the picture. Some readers won't know it's a video.",
  "play.failed": "The play button couldn't be added",
  /** `{reason}` is a sentence explaining why adding the play button failed. */
  "play.failedSaid": "The play button couldn't be added. {reason}",
  "play.cantDraw":
    "{site} couldn't be read, or doesn't let the editor draw on its pictures. Upload the thumbnail instead, or keep the line below it.",
  "play.cantDrawThis":
    "The editor can't draw on this picture. Upload the thumbnail instead, or keep the line below it.",
  "play.added": "Play button added.",
  "field.link.description": "A URL, or a Merge Tag such as {{cta_url}}.",
  "field.link.needsAltText":
    "Add alt text first, as a screen reader says it for the link.",
  "field.link.decorative": "A decorative image can't have a link",
  "field.menuGap": "Space between links",
  "field.menuLabel": "Label",
  "field.menuLinks": "Links",
  "field.menuLinks.add": "Add link",
  "field.menuLinks.description":
    "In the order they show. Each can be a Merge Tag, such as {{shop_url}}. A link without a label or a URL shows faded, and isn't sent.",
  "field.menuLinks.item": "Link {position}",
  "field.paddingBottom": "Bottom padding",
  "field.paddingLeft": "Left padding",
  "field.paddingRight": "Right padding",
  "field.paddingTop": "Top padding",
  "field.preheader": "Preheader",
  "field.preheader.description":
    "The short text inboxes show after the subject.",
  "field.socialLinks": "Links",
  "field.socialLinks.allAdded": "Every network is added.",
  "field.socialLinks.choose": "Choose a network",
  "field.socialLinks.description":
    "Each URL can be a Merge Tag, such as {{facebook_url}}. A link without a URL shows faded, and isn't sent.",
  "field.socialUrl": "URL",
  "field.stackOnPhone": "Stack Columns on phones",
  "field.stackOnPhone.description":
    "On screens under 480px wide. Off keeps the Columns side by side.",
  "field.reverseOnPhone": "Reverse columns on phone",
  "field.reverseOnPhone.description":
    "Shows the last Column first when Columns stack on phones.",
  "field.textColor": "Text color",
  "field.thickness": "Thickness",
  "field.verticalAlign": "Align",
  "field.width": "Width",

  "invalid.alignment": "Choose an alignment from the list.",
  "invalid.showOn": "Choose where it shows from the list.",
  "invalid.altText":
    "A linked Image needs alt text. To leave this empty, remove the link first.",
  "invalid.borderStyle": "Choose a style from the list.",
  "invalid.buttonLabel": "Enter the text the Button shows.",
  "invalid.decorative":
    "A decorative image can't have alt text or a link. Remove its link, if it has one, and its alt text first.",
  "invalid.color":
    "Use a color such as #ff0000, rgb(255, 0, 0) or rgba(255, 0, 0, 0.5).",
  "invalid.font": "Choose a font from the list.",
  "invalid.iconSize": "Choose a size from the list.",
  "invalid.iconStyle": "Choose a style from the list.",
  "invalid.imageUrl":
    "Use a URL that starts with https: or http:, such as https://example.com/logo.png, or a Merge Tag such as {{logo_url}}.",
  "invalid.language":
    "Use a language code such as en or pt-BR, or one Merge Tag such as {{language}}.",
  "invalid.level": "Choose a level from the list.",
  "invalid.link":
    "That isn't a web address. Try one like example.com/shop, an email address, or a Merge Tag such as {{cta_url}}.",
  "invalid.menuLabel": "Enter the words the link shows.",
  "invalid.menuLinks": "Give each link words to show, and a URL.",
  "invalid.play": "Choose a play button from the list.",
  "invalid.videoLabel": "Enter the words the line shows.",
  "invalid.pixelsAtLeast": "Use a whole number of pixels, {min} or more.",
  "invalid.pixelsBetween": "Use a whole number from {min} to {max}.",
  "invalid.preheader": "Use plain text.",
  "invalid.socialLinks": "Each network can be linked only once.",
  "invalid.solidColor": "Use a solid color such as #ff0000, or rgb(255, 0, 0).",
  "invalid.toggle": "Turn it on or off.",
  "invalid.verticalAlign": "Choose top, middle or bottom.",

  "align.left": "Left",
  "align.center": "Center",
  "align.right": "Right",
  "verticalAlign.top": "Top",
  "verticalAlign.middle": "Middle",
  "verticalAlign.bottom": "Bottom",
  "borderStyle.solid": "Solid",
  "borderStyle.dashed": "Dashed",
  "borderStyle.dotted": "Dotted",
  "level.1": "Heading 1",
  "level.2": "Heading 2",
  "level.3": "Heading 3",
  "iconStyle.color": "Color",
  "iconStyle.white": "White",
  "iconSize.32": "32px",
  "iconSize.40": "40px",
  "iconSize.48": "48px",
  "font.arial": "Arial",
  "font.courierNew": "Courier New",
  "font.georgia": "Georgia",
  "font.tahoma": "Tahoma",
  "font.timesNewRoman": "Times New Roman",
  "font.verdana": "Verdana",
  "network.bluesky": "Bluesky",
  "network.facebook": "Facebook",
  "network.instagram": "Instagram",
  "network.linkedin": "LinkedIn",
  "network.pinterest": "Pinterest",
  "network.threads": "Threads",
  "network.tiktok": "TikTok",
  "network.website": "Website",
  "network.x": "X",
  "network.youtube": "YouTube",

  // What a screen reader is told about changes it can't see.
  "said.blockMoved":
    "Moved to Row {row}, Column {column}, position {position} of {count}.",
  "said.rowMoved": "Row moved to position {position} of {count}.",
  "said.blockAdded":
    "{type} Block added, Row {row}, Column {column}, position {position} of {count}.",
  "said.slashListAdded": "{list} added.",
  "said.blockDeleted": "Block deleted.",
  "said.rowDeleted": "Row deleted.",
  "said.blockCopied":
    "Block copied, Row {row}, Column {column}, position {position} of {count}.",
  "said.rowCopied": "Row copied, position {position} of {count}.",
  "said.blockCut":
    "Block cut, Row {row}, Column {column}, position {position} of {count}.",
  "said.rowCut": "Row cut, position {position} of {count}.",
  "said.blockDuplicated":
    "Block duplicated, Row {row}, Column {column}, position {position} of {count}.",
  "said.rowDuplicated": "Row duplicated, position {position} of {count}.",
  "said.blockPasted":
    "Block pasted, Row {row}, Column {column}, position {position} of {count}.",
  "said.rowPasted": "Row pasted, position {position} of {count}.",
  "said.savedRowAdded": "{name} added, position {position} of {count}.",
  "said.started": "Started from {name}.",
  "said.undoMovedBlock":
    "Undo moved a Block to Row {row}, Column {column}, position {position} of {count}.",
  "said.redoMovedBlock":
    "Redo moved a Block to Row {row}, Column {column}, position {position} of {count}.",
  "said.undoMovedRow": "Undo moved a Row to position {position} of {count}.",
  "said.redoMovedRow": "Redo moved a Row to position {position} of {count}.",
  "said.blockCantMoveUp": "The Block can't move up.",
  "said.blockCantMoveDown": "The Block can't move down.",
  "said.blockCantMoveLeft": "The Block can't move left.",
  "said.blockCantMoveRight": "The Block can't move right.",
  "said.rowCantMoveUp": "The Row can't move up.",
  "said.rowCantMoveDown": "The Row can't move down.",
  "said.itemAdded": "{name} added, position {position} of {count}.",
  "said.itemMoved": "{name} moved to position {position} of {count}.",
  "said.itemRemoved": "{name} removed.",

  // Pasting.
  "paste.notCopied": "Can't paste. What's copied isn't a Block or a Row.",
  "paste.newerVersion":
    "Can't paste. It was copied from a newer version of the editor.",
  "paste.invalid": "Can't paste. Something in what's copied isn't valid.",
  "paste.nothing": "Can't paste. Nothing in what's copied can go in the email.",
  "paste.noUploads": "Can't paste. This editor can't upload images.",
  "paste.notAllowed":
    "Can't paste. The browser didn't let the editor read the clipboard. Paste with the keyboard or the browser's Edit menu instead.",

  // Uploading images.
  "upload.wrongType": "Use a PNG, JPEG or GIF image.",
  "upload.failed": "The image couldn't be uploaded.",
  "upload.ofFiles": "{files}: {message}",
  "upload.started": "Uploading image.",
  "upload.done": "Image uploaded.",

  // Media Library and host image picker.
  "media.title": "Media Library",
  "media.chooseFromLibrary": "Choose from library",
  "media.chooseImage": "Choose image",
  "media.quickBar": "Library",
  "media.search": "Search images",
  "media.searchPlaceholder": "Search images…",
  "media.clearSearch": "Clear search",
  "media.folders": "Folders",
  "media.allImages": "All images",
  "media.images": "Images",
  "media.loading": "Loading images…",
  "media.loadingMore": "Loading…",
  "media.loadMore": "Load more",
  "media.uploading": "Uploading…",
  "media.emptyTitle": "No images in your library yet",
  "media.emptyHint":
    "Upload an image to add one, or paste an image URL in the Inspector.",
  "media.emptyNoUpload": "Paste an image URL in the Inspector to add one.",
  "media.noSearchMatch": "No images match “{query}”",
  "media.noSearchHint": "Try a different search term or clear your search.",
  "media.emptyFolder": "No images in “{folder}”",
  "media.showAllImages": "Show all images",
  "media.loadFailed": "Couldn't load your media library.",
  "media.pickFailed": "Couldn't pick an image.",
  "media.tryAgain": "Try again",
  "media.noSelection": "No image selected",
  "media.altIncluded": "Alt text included",
  "media.cancel": "Cancel",
  "media.useImage": "Use image",
  "media.selected": "Image selected.",
  "media.resultsOne": "1 image found.",
  "media.resultsCount": "{count} images found.",
  "media.moreLoaded": "{count} more images loaded.",
  "media.dimensions": "{width}×{height}",
  "media.imagePreviewFailed": "Preview unavailable",

  // Check: the email in an inbox, and its Problems.
  "check.samples": "Show sample values",
  /** Check's tabs, which show the email in an inbox, as plain text or as HTML. */
  "check.views": "Show the email as",
  "check.viewInbox": "Inbox",
  "check.viewText": "Plain text",
  "check.viewHtml": "HTML",
  "check.textNote":
    "What email apps that show only text get. Made from the email; switch to Custom to edit.",
  "check.textNoteCustom":
    "What email apps that show only text get. Your custom plain text.",
  "check.plainTextMode": "Plain text mode",
  "check.plainTextAuto": "Auto",
  "check.plainTextCustom": "Custom",
  "check.plainTextCustomNoteOne":
    "Custom plain text · 1 character · Merge Tags stay intact",
  "check.plainTextCustomNoteMany":
    "Custom plain text · {count} characters · Merge Tags stay intact",
  "check.plainTextReset": "Reset to auto",
  "check.plainTextSamplesReadOnly":
    "Turn off sample values to edit custom plain text.",
  "check.plainTextLabel": "Custom plain text",
  "check.plainTextResetSaid": "Plain text reset to auto.",
  "check.htmlNote": "{size} KB · read only",
  "check.copyText": "Copy text",
  "check.copyHtml": "Copy HTML",
  /** On a copy button once it has copied, and said. */
  "check.copied": "Copied",
  "check.copiedText": "Plain text copied.",
  "check.copiedHtml": "HTML copied.",
  /** Said when the browser makes no copy. */
  "check.cantCopy": "Couldn't copy. Select the text and copy it instead.",
  "check.desktop": "Desktop, {width}px",
  "check.phone": "Phone, {width}px",
  "check.desktopFrame": "The email on a desktop",
  "check.phoneFrame": "The email on a phone",
  /** The phone's link back to its inbox, drawn above the email. */
  "check.inbox": "Inbox",
  "check.loading": "Loading preview…",
  "check.failed": "The preview couldn't be loaded: {reason}",
  "check.title": "Before you export",
  /** On a phone, the grab that shows or hides what Check found. */
  "check.showProblems": "Show what Check found",
  "check.hideProblems": "Hide what Check found",
  "check.checking": "Checking the email…",
  "check.toFixOne": "1 thing to fix.",
  "check.toFixMany": "{count} things to fix.",
  "check.allPassed": "{count} checks passed.",
  "check.cantCheck": "The email couldn't be checked.",
  "check.ready": "Ready to export",
  "check.readyText":
    "Nothing to fix. The layout is built to work in Gmail, Apple Mail, Outlook and Yahoo.",
  "check.toFix": "To fix",
  "check.passed": "Passed",
  /** Where a Problem is, beside its fix button. */
  "check.inEmail": "Email",
  "check.inRow": "Row {row}",
  "check.inColumn": "Row {row}, Column {column}",
  /** Said as a fix button moves focus to the field, which shows the Problem under it. */
  "check.fixSaid": "{title}. {why}",
  /** The Check tab's count, after its name, for screen readers. */
  "check.tabCount": "{count} to fix",
  /** Sending a test through the Host app's `sendTest`. */
  "check.sendTest": "Send a test",
  "check.sendingTest": "Sending…",
  /** Why Send a test is off while the email is checked. */
  "check.testWaits": "Wait for the check to finish",
  /** Why Send a test is off while a test is already sending. */
  "check.testSending": "Wait for the test to finish sending",
  "check.testSent": "Test sent.",
  /** When the Host app's rejection has no message of its own. */
  "check.testFailed": "The test wasn't sent. Try again.",
  /** Dark-mode inbox simulator in Check's Inbox toolbar. */
  "check.darkSim": "Dark mode simulation",
  "check.darkSimLight": "Light",
  "check.darkSimDarken": "Darken",
  "check.darkSimInvert": "Invert",
  "check.darkSimDarkenNote":
    "Simulated dark mode — Outlook.com, New Outlook, Outlook Mac, Gmail Android, Yahoo (exported HTML is unchanged).",
  "check.darkSimInvertNote":
    "Simulated full inversion — Classic Outlook for Windows, Gmail iOS (every color flips, including dark rows and buttons).",
  /** Opt-in async broken-link check in Check's header. */
  "check.checkLinks": "Check links",
  "check.recheckLinks": "Recheck links",
  "check.checkingLinks": "Checking links…",
  "check.cancelLinks": "Cancel",
  "check.noLinksToCheck": "No external links to check",
  "check.linksCheckedAllOk": "All {count} links are reachable.",
  "check.linksCheckedAllOkOne": "1 link is reachable.",
  "check.linksCheckedBrokenOne": "1 broken link found.",
  "check.linksCheckedBrokenMany": "{count} broken links found.",
  "check.linksCancelled": "Link check cancelled.",
  "check.linksFailed": "Couldn't check links.",
  "check.linksTryAgain": "Try again",
  /** Collapsible Can I email client advisories section. */
  "check.clientNotes": "Client notes",
  /** Combines a Problem's location with its specific setting, e.g. "Email · Page". */
  "check.whereDetail": "{where} · {detail}",
  /** 1-click Brand/Custom fix confirmation & secondary link. */
  "check.showInEdit": "Show in Edit",
  "check.undoFix": "Undo",
  "check.fixUseColor": "Use {color}",
  "check.fixUseFont": "Switch to {font}",
  "check.fixChanged": "Changed to {value}",
  "check.fixChangedSaid": "Changed to {value}. Undo to revert.",
  "check.fixApplied": "Applied: {label}",
  "check.fixAppliedSaid": "Applied {label}. Undo to revert.",
  "check.fixUndoneSaid": "Fix undone.",

  // Each check that passed, in Check's list.
  "passed.imageAlt": "Every Image and thumbnail has alt text or is decorative",
  "passed.links": "Every Button, Video and link goes somewhere",
  "passed.imageSrc": "Every Image has an image, and every Video a thumbnail",
  "passed.preheader": "Preheader is set",
  "passed.mergeTags": "Every Merge Tag will be filled in",
  "passed.size": "{size} KB, under Gmail's 102 KB cut-off",
  "passed.language": "Language is set",
  "passed.contrast": "Text is easy to read",
  "passed.linkText": "Every link says where it goes",
  "passed.unsubscribe": "There's an unsubscribe link",
  "passed.brand": "Matches brand guidelines",
  "passed.linksReachableOne": "1 external link is reachable",
  "passed.linksReachableMany": "All {count} links are reachable",
  "passed.compatibility": "No email client caveats found",

  // Each kind of Problem: what's wrong, why it matters, and its fix button.
  "problem.imageSrc": "Image has no image",
  "problem.imageSrcWhy": "Readers see nothing in its place in Row {row}.",
  "problem.imageSrcFix": "Add an image",
  "problem.imageAlt": "Image has no alt text",
  "problem.imageAltWhy":
    "If images are blocked, or for screen readers, Row {row} says nothing.",
  "problem.imageAltFix": "Add alt text",
  "problem.videoThumbnail": "Video has no thumbnail",
  "problem.videoThumbnailWhy":
    "It's left out of the email, so readers don't see Row {row}'s video.",
  "problem.videoThumbnailFix": "Add a thumbnail",
  "problem.videoAlt": "Video's thumbnail has no alt text",
  "problem.videoAltWhy":
    "If images are blocked, or for screen readers, Row {row}'s video link falls back to its label instead of describing the picture.",
  "problem.videoLink": "Video has no link",
  "problem.videoLinkWhy":
    "It's left out of the email until it has one, so readers don't see Row {row}'s video.",
  "problem.videoLinkFix": "Add the link",
  "problem.buttonLink": "“{label}” has no link",
  "problem.buttonLinkWhy": "Readers who click it go nowhere.",
  "problem.buttonLinkFix": "Add link",
  "problem.mergeTag": "{name} isn't one of your Merge Tags",
  /** `{tag}` is the Merge Tag as it's written, in its braces. */
  "problem.mergeTagWhy": "Readers would see {tag} where its value should be.",
  "problem.mergeTagFix": "Fix the Merge Tag",
  "problem.preheader": "No preheader",
  "problem.preheaderWhy":
    "Inboxes show the email's first words instead: “{words}”.",
  "problem.preheaderWhyEmpty": "Inboxes show nothing after the subject.",
  "problem.preheaderFix": "Add a preheader",
  "problem.size": "{size} KB, over Gmail's 102 KB cut-off",
  "problem.sizeWhy":
    "Gmail hides the end of the email, unsubscribe link included, behind “View entire message”.",
  "problem.sizeBrand": "{size} KB, over your {limit} KB brand limit",
  "problem.sizeBrandWhy": "Your brand guidelines cap email HTML at {limit} KB.",
  "problem.language": "No language",
  "problem.languageWhy": "Screen readers may read it in the wrong voice.",
  "problem.languageFix": "Set the language",
  "problem.textContrast": "Text is hard to read",
  "problem.linkContrast": "Links are hard to read",
  "problem.buttonContrast": "“{label}” is hard to read",
  "problem.contrastWhy":
    "{color} on {background} is {ratio} to 1. Text this size needs {required} to 1.",
  "problem.contrastFix": "Change the color",
  "problem.linkText": "“{text}” doesn't say where it goes",
  "problem.linkTextWhy":
    "Screen reader users often jump from link to link and hear only this.",
  "problem.linkTextFix": "Change the text",
  "problem.unsubscribe": "No unsubscribe link",
  "problem.unsubscribeWhy":
    "Your sending service, or the law where your readers live, may require one.",
  "problem.unsubscribeFix": "Add the link",
  "problem.customBlock": "Custom block issue",
  "problem.customBlockWhy": "Check this block's settings before exporting.",
  "problem.brandColor": "Off-brand color",
  "problem.brandColorWhy": "{actual} isn't in your approved brand palette.",
  "problem.brandFont": "Off-brand font",
  "problem.brandFontWhy": "{actual} isn't in your approved brand fonts.",
  "problem.brandWord": "Restricted phrase",
  "problem.brandWordWhy": "Contains “{actual}”, which your brand rules flag.",
  "problem.brandLinkDomain": "Unapproved link domain",
  "problem.brandLinkDomainWhy":
    "{actual} isn't in your allowed brand link domains.",
  "problem.brandLinkDomainFix": "Fix link",
  "problem.brokenLink": "Broken link",
  "problem.brokenLinkStatus": "Broken link ({status})",
  "problem.brokenLinkWhy": "{url} couldn't be reached.",
  "problem.brokenLinkWhyReason": "{url} — {reason}.",
  "problem.brokenLinkFix": "Fix link",
  "problem.compatRgba": "Transparent background (rgba)",
  "problem.compatRgbaWhy":
    "Classic Outlook for Windows doesn't support transparent RGBA backgrounds and may ignore or flatten them.",
  "problem.compatBgFallback": "Background image has no fallback color",
  "problem.compatBgFallbackWhy":
    "Classic Outlook for Windows ignores CSS background images without a VML fallback; set a solid background color behind it.",
  "problem.compatBorderRadius": "Rounded corners",
  "problem.compatBorderRadiusWhy":
    "Classic Outlook for Windows doesn't support border-radius and draws corners square.",
  "problem.compatWebFont": "Web font fallback",
  "problem.compatWebFontWhy":
    "Gmail, Outlook, and Yahoo don't load custom web fonts and fall back to a system font.",
  "problem.compatPhoneOnly": "Phones-only visibility",
  "problem.compatPhoneOnlyWhy":
    "Some mobile clients ignore responsive media queries and may show or hide phone-only rows.",
  "problem.compatHtmlCss": "Limited CSS support in HTML block",
  "problem.compatHtmlCssWhy":
    "Embedded <style> rules or complex CSS in an HTML block may be stripped by Gmail and Classic Outlook.",
  "problem.customRule": "Custom rule issue",

  // The Shell.
  "shell.email": "Email",
  "shell.emptyEmail": "Add something to the email first",
  "shell.saved": "Saved",
  "shell.notSaved": "Not saved",
  "shell.export": "Export",
  "shell.exportHtml": "HTML file",
  "shell.exportHtmlHelp": "The email, ready to send",
  "shell.exportJson": "JSON file",
  "shell.exportJsonHelp": "To open in Mail Quilt again",
  /** On a phone, an Export menu item on its own: "Export HTML file". */
  "shell.exportFile": "Export {file}",
  "shell.more": "More",
  "shell.importJson": "Import JSON…",
  /** The ⋯ menu's choice of how the email shows what isn't on the device being viewed. */
  "shell.notOnDevice": "Not on this device",
  "shell.fold": "Fold",
  "shell.foldHelp": "A thin strip you can still select",
  "shell.fade": "Fade",
  "shell.fadeHelp": "Full size, faded, with a tag",
  "shell.hide": "Hide",
  "shell.hideHelp": "Not drawn. The Rows list still marks it.",
  /** The button in the message that the browser can't save. */
  "shell.exportJsonNow": "Export JSON",
  "shell.cantSave":
    "This browser can't save your email here. Export it as JSON to keep it.",
  "shell.cantSaveNoExport": "This browser can't save your email here.",
  "shell.cantOpen": "This email couldn't be opened: {reason}",
  "shell.cantOpenSaved": "Your saved email couldn't be opened: {reason}",
  "shell.cantImport": "That file couldn't be imported: {reason}",
  "shell.notJson": "Not valid JSON",
  "shell.cantRead": "The file couldn't be read",
  "shell.nothingToExport": "There's no email to export.",
  "shell.cantExport": "The HTML couldn't be exported: {reason}",

  // Opt-in AI assistant, Visual Canvas Diffs, Inline Rewrite, and Check Auto-Fix.
  "ai.askAi": "Ask AI",
  "ai.close": "Close AI assistant",
  "ai.tabAssistant": "Assistant",
  "ai.tabExtractStyle": "Match brand style",
  "ai.scopeWholeEmail": "Whole email",
  "ai.scopeRow": "Row",
  "ai.scopeColumn": "Column",
  "ai.starterLaunch": "Product launch",
  "ai.starterLaunchPrompt":
    "Write a concise product launch announcement email with a headline, short intro, hero image slot, and call-to-action button.",
  "ai.starterDigest": "Newsletter",
  "ai.starterDigestPrompt":
    "Draft a clean weekly newsletter digest with a top highlight, two short story summaries, and a sign-off.",
  "ai.starterWelcome": "Welcome email",
  "ai.starterWelcomePrompt":
    "Create a warm welcome email for new users with a greeting, three quick-start steps, and a getting-started button.",
  "ai.suggestTighten": "Tighten copy",
  "ai.suggestTightenPrompt":
    "Tighten the copy across this email so it is shorter and easier to scan while keeping all Merge Tags.",
  "ai.suggestFriendly": "Make warmer",
  "ai.suggestFriendlyPrompt":
    "Make the tone warmer and friendlier without dropping any Merge Tags or links.",
  "ai.suggestCta": "Add CTA",
  "ai.suggestCtaPrompt":
    "Add a clear call-to-action Button Block near the bottom of the email.",
  "ai.promptLabel": "Ask AI prompt",
  "ai.promptPlaceholderEmpty": "Describe the email you want…",
  "ai.promptPlaceholderEdit": "Ask for an edit…",
  "ai.generate": "Generate",
  "ai.send": "Send",
  "ai.stop": "Stop",
  "ai.cancel": "Cancel",
  "ai.tryAgain": "Try again",
  "ai.dismiss": "Dismiss",
  "ai.apply": "Apply",
  "ai.accept": "Accept",
  "ai.reject": "Reject",
  "ai.acceptAll": "Accept all",
  "ai.rejectAll": "Discard",
  "ai.replace": "Replace",
  "ai.thinkingGenerate": "Generating email…",
  "ai.thinkingEdits": "Drafting validated edits…",
  "ai.thinkingStyle": "Extracting Email style…",
  "ai.errorFallback": "Something went wrong. Your email was not changed.",
  "ai.applyFailed":
    "Couldn't apply this AI change. Your email was not changed.",
  "ai.noChanges": "No changes were proposed for this email.",
  "ai.reviewRegion": "AI diff review",
  "ai.changesCountOne": "1 change",
  "ai.changesCountMany": "{count} changes",
  "ai.droppedMergeTags": "Dropped Merge Tags: {tags}",
  "ai.acceptEntryAria": "Accept: {summary}",
  "ai.rejectEntryAria": "Reject: {summary}",
  "ai.generatedSettingsSummary":
    "Apply generated email settings and Email style",
  "ai.generatedRowSummaryOne": "Add Row {row} (1 Block)",
  "ai.generatedRowSummaryMany": "Add Row {row} ({blocks} Blocks)",
  "ai.generatedSummaryOne":
    "Drafted 1 Row on the canvas. Review and accept to apply.",
  "ai.generatedSummaryMany":
    "Drafted {count} changes on the canvas. Review per Row or accept all.",
  "ai.proposedSummaryOne": "Proposed 1 validated change on the canvas.",
  "ai.proposedSummaryMany": "Proposed {count} validated changes on the canvas.",
  "ai.extractSourceLabel": "Brand CSS, HTML, or notes",
  "ai.extractSourcePlaceholder":
    "Paste CSS variables, brand hex colors, or HTML…",
  "ai.extractUrlLabel": "Source URL (optional)",
  "ai.extractUrlPlaceholder": "https://example.com",
  "ai.extractAction": "Extract",
  "ai.applyStyle": "Apply Email style",
  "ai.swatchPage": "Page",
  "ai.swatchEmail": "Email",
  "ai.swatchText": "Text",
  "ai.swatchLink": "Link",
  "ai.swatchButton": "Button",
  "ai.styleHeadingFont": "Headings: {font}",
  "ai.styleBodyFont": "Body: {font}",
  "ai.styleButtonRadius": "Button corners: {radius}px",
  "ai.rewrite": "Rewrite",
  "ai.rewritePresets": "Rewrite presets",
  "ai.rewriteShorten": "Shorten",
  "ai.rewriteClearer": "Clearer",
  "ai.rewriteFriendly": "Friendly",
  "ai.rewriteFormal": "Formal",
  "ai.rewriteTranslate": "Translate",
  "ai.rewriteTranslateGo": "Translate",
  "ai.rewriteLanguageLabel": "Target language",
  "ai.rewriteLanguagePlaceholder": "Language (e.g. Spanish)",
  "ai.langSpanish": "Spanish",
  "ai.langFrench": "French",
  "ai.langGerman": "German",
  "ai.langJapanese": "Japanese",
  "ai.rewriteCustomLabel": "Custom rewrite instruction",
  "ai.rewriteCustomPlaceholder": "Ask to rewrite…",
  "ai.rewriteApplyPrompt": "Go",
  "ai.rewriting": "Rewriting…",
  "ai.rewritePartialMarksNote":
    "Replacing clears partial links or inline formatting in this selection.",
  "ai.rewriteApplyFailed": "Couldn't apply rewrite to this Block.",
  "ai.fixWithAi": "Auto-fix",
  "ai.checkFixing": "Drafting fix…",
  "ai.saidStopped": "AI request stopped.",
  "ai.saidProposedOne": "1 AI change ready to review.",
  "ai.saidProposedMany": "{count} AI changes ready to review.",
  "ai.saidChangeApplied": "AI change applied.",
  "ai.saidChangeDismissed": "AI change dismissed.",
  "ai.saidAppliedOne": "1 AI change applied.",
  "ai.saidAppliedMany": "{count} AI changes applied.",
  "ai.saidDismissedAll": "AI changes dismissed.",
  "ai.saidStyleApplied": "Email style updated.",
  "ai.saidRewriteReady": "Rewrite suggestion ready.",
  "ai.saidReplaced": "Text replaced.",
  "ai.saidFixReady": "Auto-fix suggestion ready.",
  "ai.saidFixApplied": "Fix applied: {summary}",
} as const;

/** The ID of one of the editor's texts. */
export type StringId = keyof typeof STRINGS;

/**
 * Counted texts that accept optional CLDR plural category suffixes (`.zero`,
 * `.one`, `.two`, `.few`, `.many`, `.other`) in `MailQuiltStrings` for
 * languages whose plurals go beyond singular/plural.
 */
export type PluralStringId =
  | "check.allPassed"
  | "check.tabCount"
  | "check.toFixMany"
  | "more.columns"
  | "said.itemAdded"
  | "said.itemMoved"
  | "said.savedRowAdded";

export type PluralOverrideId = `${PluralStringId}.${Intl.LDMLPluralRule}`;

/**
 * Texts that replace the editor's English, by ID, as `STRINGS` lists them,
 * plus optional CLDR plural overrides (`<id>.one`, `.few`, `.many`, ...). Any
 * left out keep their English or fall back to the base ID.
 */
export type MailQuiltStrings = Readonly<
  Partial<Record<PluralOverrideId | StringId, string | undefined>>
>;
