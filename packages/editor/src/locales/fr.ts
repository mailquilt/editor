import type { MailquiltLocale } from "./types.js";

/**
 * French (`fr`) UI translations for `@mailquilt/editor`.
 *
 * Covers every `StringId` in `STRINGS` plus CLDR `.one` plural overrides where
 * French singular (`0` or `1`) differs from plural.
 */
// oxlint-disable-next-line sort-keys -- Matches STRINGS grouping.
export const fr: MailquiltLocale = {
  /** The language of these words, for screen readers and lists such as "A, B or C". */
  language: "fr",

  // Kinds of Block, as a person calls them.
  "block.button": "Bouton",
  "block.custom": "Personnalisé",
  "block.divider": "Séparateur",
  "block.heading": "Titre",
  "block.html": "HTML",
  "block.image": "Image",
  "block.menu": "Menu",
  "block.social": "Réseaux sociaux",
  "block.spacer": "Espacement",
  "block.table": "Tableau",
  "block.text": "Texte",
  "block.video": "Vidéo",

  // Key names in tooltips and in what a screen reader is told to press.
  "key.alt": "Alt",
  "key.ctrl": "Ctrl",
  "key.shift": "Maj",
  "key.backspace": "Retour arrière",
  "key.delete": "Suppr",
  "key.end": "Fin",
  "key.enter": "Entrée",
  "key.escape": "Échap",
  "key.home": "Début",
  "key.tab": "Tab",
  "key.arrowDown": "Flèche bas",
  "key.arrowLeft": "Flèche gauche",
  "key.arrowRight": "Flèche droite",
  "key.arrowUp": "Flèche haut",
  /** A control and the keys that do the same, in its tooltip. */
  withKeys: "{label} ({keys})",

  // The top bar, above every Mode.
  "topBar.undo": "Annuler",
  "topBar.redo": "Rétablir",
  "topBar.modes": "Modes",
  "topBar.edit": "Éditer",
  "topBar.style": "Style",
  "topBar.check": "Vérifier",
  /** A Mode's tooltip, which says how to reach the others. */
  "topBar.modeKeys": "{mode} (← → pour changer de mode)",
  /** Why Style, Check and the Shell's Export are off. */
  "topBar.emptyEmail": "Ajoutez d'abord du contenu à l'e-mail",
  "topBar.view": "Affichage",
  "topBar.desktop": "Ordinateur",
  "topBar.phone": "Téléphone",
  /** Editor layout preset switch in the top bar and phone menu. */
  "topBar.preset": "Mode d'édition",
  "topBar.simple": "Simple",
  "topBar.studio": "Studio",
  /** On-demand Right Inspector drawer toggle in Simple mode. */
  "topBar.inspector": "Inspecteur",
  /** On a phone, the menu of what the top bar has no room for. */
  "topBar.menu": "Plus",
  /** On a phone, leaves the text being typed in. */
  "topBar.doneTyping": "Terminé",
  /** In the phone menu, under the View switch. */
  "topBar.phoneValues":
    "La taille de police, les marges internes et la largeur d'image modifiées en vue Téléphone ne s'appliquent que sur téléphone.",

  // Sheets, which open from the bottom of a phone's screen.
  "sheet.done": "Terminé",
  "sheet.back": "Retour",

  // The Canvas.
  "canvas.block":
    "Bloc {type}, ligne {row}, colonne {column}, position {position} sur {count}",
  /** A Block that shows on one device: "… position 2 of 3. Phones only". */
  "canvas.blockShownOn":
    "Bloc {type}, ligne {row}, colonne {column}, position {position} sur {count}. {words}",
  "canvas.dragBlock": "Déplacer le bloc",
  "canvas.moveBlockUp": "Monter le bloc",
  "canvas.moveBlockDown": "Descendre le bloc",
  "canvas.duplicateBlock": "Dupliquer le bloc",
  "canvas.deleteBlock": "Supprimer le bloc",
  "canvas.row": "Ligne {row}",
  "canvas.column": "Colonne {column}",
  "canvas.rowTag": "Ligne",
  "canvas.moveRowUp": "Monter la ligne",
  "canvas.moveRowDown": "Descendre la ligne",
  "canvas.duplicateRow": "Dupliquer la ligne",
  "canvas.deleteRow": "Supprimer la ligne",
  /** In place of a folded Block or Row: "Row 5 · Phones only". */
  "canvas.notHere": "{name} · {words}",
  "canvas.dropHere": "Ajoutez un bloc ou déposez-en un ici",
  /** An empty Column's button, which shows `canvas.dropHere`, named with where it is. */
  "canvas.addToColumn":
    "Ajoutez un bloc ou déposez-en un ici, ligne {row}, colonne {column}",
  "canvas.emailTools": "Outils de l'e-mail",
  "canvas.check": "Vérifier l'e-mail",
  "canvas.textOf": "Bloc {type}",
  "canvas.blockKeys":
    "Appuyez sur {editText} pour modifier le texte, puis sur {backToBlock} pour revenir. Dans le texte, appuyez sur {formatBar} pour accéder à la mise en forme. Appuyez sur {selectBlock} pour sélectionner un autre bloc et sur {moveBlock} pour déplacer celui-ci.",
  "canvas.blockKeysNoText":
    "Appuyez sur {selectBlock} pour sélectionner un autre bloc et sur {moveBlock} pour déplacer celui-ci.",
  /** On a phone, in the Selection bar with nothing selected. */
  "canvas.tapBlock": "Touchez un bloc pour le modifier",

  // What Blocks show on the Canvas before they have content.
  "image.uploading": "Importation…",
  "image.noUrl": "Aucune URL d'image",
  "image.failed": "Impossible de charger {url}",
  "social.noLinks": "Aucun lien social",
  "social.noUrls": "Aucun lien social n'a encore d'URL",
  "social.iconWithoutUrl": "{network}, aucune URL",
  "menu.noLinks": "Ajoutez les liens à afficher dans ce menu",
  "video.empty": "Ajouter une vidéo",
  "video.emptyWhy": "Ajoutez un lien vidéo et une miniature dans les réglages.",
  "video.noThumbnail": "Ajouter une miniature",
  "video.addingPlay": "Ajout du bouton de lecture…",
  "html.empty": "Bloc HTML vide",
  "html.addTitle": "Ajouter du HTML",
  "html.addHint":
    "Collez du HTML compatible e-mail. Les scripts et le CSS non sécurisé sont supprimés.",
  "html.edit": "Modifier le HTML",
  "html.preview": "Aperçu",
  "html.code": "Code",
  "html.mode": "Vue HTML",
  "html.codeLabel": "Code HTML",
  "html.codePlaceholder": "<p>Collez du HTML compatible e-mail…</p>",
  "html.footer": "Nettoyé à l'export — scripts et CSS non sécurisé supprimés",
  "html.inspectorHint":
    "Modifiez le HTML compatible e-mail directement sur le canevas.",
  "html.inspectorHintPhone":
    "Modifiez le HTML compatible e-mail dans l'éditeur de code.",
  "html.mergeTagsSupported": "Balises de fusion prises en charge",
  "html.disabledNote": "L'édition HTML est désactivée par cette application.",
  "html.sanitizedRemovedOne": "1 élément non sécurisé supprimé",
  "html.sanitizedRemovedMany": "{count} éléments non sécurisés supprimés",
  "custom.unregistered": "Bloc personnalisé ({type})",
  "custom.unregisteredBody":
    "Cette application n'a pas enregistré ce bloc — il est conservé tel quel à l'enregistrement.",
  "custom.renderError": "Impossible d'afficher l'aperçu de ce bloc.",
  "custom.emptyPreview": "{label} — aperçu vide",
  "custom.addItem": "Ajouter {item}",
  "custom.itemName": "{item} {position}",
  "custom.invalidUrl":
    "Utilisez un lien https:, http:, mailto:, tel: ou une balise de fusion.",
  "custom.invalidNumber": "Saisissez un nombre valide.",
  "custom.numberBetween": "Doit être compris entre {min} et {max}.",
  "custom.numberAtLeast": "Doit être au moins égal à {min}.",
  "custom.numberAtMost": "Doit être au plus égal à {max}.",
  "custom.urlPlaceholder": "https://example.com",
  "add.customBlocks": "Personnalisés",
  "countdown.days": "Jours",
  "countdown.hours": "Heures",
  "countdown.min": "Min",
  "countdown.sec": "Sec",
  "countdown.expiredDefault": "Offre terminée",
  "countdown.imageAlt": "Compte à rebours jusqu'au {date}",
  "countdown.imageAltNoDate": "Compte à rebours",
  "table.structure": "Structure",
  "table.appearance": "Apparence",
  "table.headerRow": "Ligne d'en-tête",
  "table.striped": "Lignes alternées",
  "table.headerFill": "Fond de l'en-tête",
  "table.headerText": "Texte de l'en-tête",
  "table.borders": "Bordures",
  "table.cellPadding": "Marge des cellules",
  "table.columnHeading": "Colonne {number}",
  "table.addRow": "Ajouter une ligne",
  "table.addRowShort": "+ Ligne",
  "table.removeRow": "Supprimer la ligne",
  "table.removeRowAt": "Supprimer la ligne {row}",
  "table.addColumn": "Ajouter une colonne",
  "table.removeColumn": "Supprimer la colonne",
  "table.removeColumnAt": "Supprimer la colonne {column}",
  "table.minCell": "Un tableau doit contenir au moins une cellule.",
  "table.maxRows": "Un tableau peut contenir au maximum {max} lignes.",
  "table.maxColumns": "Un tableau peut contenir au maximum {max} colonnes.",
  "table.cellLabel": "Ligne {row}, colonne {column}",
  "table.cellActions": "Lignes et colonnes du tableau",
  "table.rowAddedOne": "Ligne ajoutée, 1 ligne.",
  "table.rowAdded": "Ligne ajoutée, {count} lignes.",
  "table.rowRemovedOne": "Ligne supprimée, 1 ligne restante.",
  "table.rowRemoved": "Ligne supprimée, {count} lignes restantes.",
  "table.rowRemovedAtOne": "Ligne {row} supprimée, 1 ligne restante.",
  "table.rowRemovedAtMany": "Ligne {row} supprimée, {count} lignes restantes.",
  "table.columnAddedOne": "Colonne ajoutée, 1 colonne.",
  "table.columnAdded": "Colonne ajoutée, {count} colonnes.",
  "table.columnRemovedOne": "Colonne supprimée, 1 colonne restante.",
  "table.columnRemoved": "Colonne supprimée, {count} colonnes restantes.",
  "table.columnRemovedAtOne": "Colonne {column} supprimée, 1 colonne restante.",
  "table.columnRemovedAtMany":
    "Colonne {column} supprimée, {count} colonnes restantes.",
  "bgImage.label": "Image d'arrière-plan",
  "bgImage.short": "Image",
  "bgImage.choose": "Choisir une image",
  "bgImage.urlPlaceholder": "https://example.com/hero.jpg",
  "bgImage.apply": "Appliquer",
  "bgImage.replace": "Remplacer l'image d'arrière-plan",
  "bgImage.remove": "Supprimer l'image d'arrière-plan",
  "bgImage.removed": "Image d'arrière-plan supprimée.",
  "bgImage.vmlIncluded": "VML Outlook inclus",
  "bgImage.size": "Taille",
  "bgImage.sizeCover": "Couvrir",
  "bgImage.sizeContain": "Contenir",
  "bgImage.sizeAuto": "Auto",
  "bgImage.position": "Position",
  "bgImage.pos.topLeft": "En haut à gauche",
  "bgImage.pos.topCenter": "En haut au centre",
  "bgImage.pos.topRight": "En haut à droite",
  "bgImage.pos.centerLeft": "Au centre à gauche",
  "bgImage.pos.center": "Au centre",
  "bgImage.pos.centerRight": "Au centre à droite",
  "bgImage.pos.bottomLeft": "En bas à gauche",
  "bgImage.pos.bottomCenter": "En bas au centre",
  "bgImage.pos.bottomRight": "En bas à droite",
  "bgImage.repeat": "Répétition",
  "bgImage.repeatNone": "Aucune",
  "bgImage.repeatAll": "Répéter",
  "bgImage.repeatX": "Répéter horizontalement",
  "bgImage.repeatY": "Répéter verticalement",
  "bgImage.fallbackHint":
    "La couleur d'arrière-plan s'affiche pendant le chargement de l'image.",

  // The format bar and its link field.
  "format.bar": "Mise en forme du texte",
  "format.bold": "Gras",
  "format.italic": "Italique",
  "format.underline": "Souligné",
  "format.bulletList": "Liste à puces",
  "format.numberedList": "Liste numérotée",
  "format.link": "Lien",
  "format.editLink": "Modifier le lien",
  "format.lineBreak": "Saut de ligne",
  "format.mergeTag": "Balise de fusion",
  "format.mergeTagKeys": "Balise de fusion (tapez {{)",
  "format.linkUrl": "URL du lien",
  "format.applyLink": "Appliquer",
  "format.removeLink": "Supprimer le lien",
  "format.cancelLink": "Annuler",
  /** Under a link field, while what's typed will be saved with a scheme added. */
  "field.link.saves": "Renvoie vers {href}",

  // The Merge Tag picker.
  "mergeTags.picker": "Balises de fusion",
  /** With no-break spaces, so the braces never end or start a line. */
  "mergeTags.hint": "Tapez\u00A0{{\u00A0pour ajouter une balise de fusion.",

  // Simple writing mode and inline / slash command menu.
  "simple.emptyEmailHint":
    "Rédigez votre e-mail ou tapez / pour insérer un bloc…",
  "simple.emptyParagraphHint": "Tapez / pour insérer un bloc",
  "simple.phoneHint": "Tapez / ou touchez + pour insérer",
  /** Accessible name for a non-text Block's floating quick bar in Simple mode. */
  "simple.quickBar": "Réglages rapides de {name}",
  "simple.inspector": "Inspecteur",
  "simple.addAlt": "Ajouter un texte alternatif",
  "simple.addLinks": "Ajouter des liens",
  "simple.oneLink": "1 lien",
  "simple.linksCount": "{count} liens",
  "slash.picker": "Insérer un bloc",
  "slash.desc.heading": "Titre de section",
  "slash.desc.text": "Paragraphe de texte",
  "slash.desc.bulletList": "Éléments de liste à puces",
  "slash.desc.orderedList": "Éléments de liste numérotée",
  "slash.desc.image": "Image ou logo",
  "slash.desc.button": "Bouton d'appel à l'action",
  "slash.desc.divider": "Ligne horizontale",
  "slash.desc.spacer": "Espace vertical",
  "slash.desc.social": "Icônes de réseaux sociaux",
  "slash.desc.menu": "Liens de navigation",
  "slash.desc.video": "Miniature vidéo avec lien",
  "slash.desc.html": "Extrait HTML personnalisé",
  "slash.desc.table": "Tableau de données structurées",
  "slash.desc.custom": "Bloc personnalisé",

  // The Selection bar.
  /** The Selection bar, named for what it's the settings of. */
  "bar.of": "Paramètres de {name}",
  "bar.email": "E-mail",
  "bar.row": "Ligne",
  "bar.column": "Colonne",
  "bar.background": "Arrière-plan",
  "bar.align": "Aligner",
  "bar.border": "Bordure",
  "bar.border.solid": "{width}px continu",
  "bar.border.dashed": "{width}px tirets",
  "bar.border.dotted": "{width}px pointillés",
  "bar.pixels": "{value}\u00A0px",
  /** Before the selected Block's type, on the bar's chip: "Row 3 /". */
  "bar.path": "{row} /",
  /** The chip's menu, of what's around what's selected. */
  "bar.around": "Sélectionner",
  "bar.aroundBlock": "Le bloc {block} ou son conteneur",
  "bar.aroundColumn": "{column} ou son conteneur",
  "bar.more": "Plus de paramètres et d'actions",
  "bar.close": "Fermer",
  /** A color button's name: what it shows, such as "Fill", and its value. */
  "bar.valueOf": "{label}\u00A0: {value}",
  "bar.fill": "Fond",
  "bar.textColor": "Texte",
  "bar.color": "Couleur",
  "bar.addLink": "Ajouter un lien",
  "bar.alt": "Alt",
  "bar.decorative": "Ignorée par les lecteurs d'écran.",
  "bar.upload": "Importer",
  "bar.replace": "Remplacer",
  "bar.uploadImage": "Importer une image",
  "bar.imageUrl": "Coller l'URL d'une image",
  "bar.pasteImageUrl": "Ou coller l'URL d'une image",
  "bar.widthFill": "Largeur\u00A0: remplir la colonne",
  "bar.widthOf": "Largeur\u00A0: {width}px",
  "bar.width": "Largeur",
  "bar.thickness": "Épaisseur",
  "bar.height": "Hauteur",
  "bar.links": "Liens",
  "bar.videoUrl": "Coller le lien de la vidéo",
  "bar.thumbnail": "Miniature",
  "bar.addThumbnail": "Ajouter une miniature",
  "bar.thumbnailWaits": "Collez d'abord le lien de la vidéo",
  "bar.describeThumbnail": "Décrire la miniature",
  "bar.playButton": "Bouton de lecture",
  "bar.uploadThumbnail": "Importer une miniature",
  "bar.columns": "Colonnes",
  "bar.layout": "Disposition {layout}",
  "bar.padding": "Marge interne",
  "bar.everySide": "Tous les côtés",
  "bar.sameOnEverySide": "Identique sur chaque côté",
  "bar.stackOnPhones": "Empiler sur téléphone",
  "bar.preheader": "Pré-en-tête",
  "bar.language": "Langue",

  "more.blockPlace": "Ligne {row}, colonne {column}",
  "more.columns": "{count} colonnes",
  "more.columns.one": "{count} colonne",
  "more.columnOf": "Dans la ligne {row}",
  "more.box": "Bloc",
  /** Where a Block or Row shows, in More. */
  "more.showOn": "Afficher sur",
  "showOn.all": "Tous les appareils",
  /** A Block or Row that shows on one device, as More, the Rows list and the Canvas say it. */
  "device.desktopOnly": "Ordinateur uniquement",
  "device.phonesOnly": "Téléphone uniquement",
  /** A field's Phone value, in the Phone view: "Font size on phones". */
  "phone.title": "{field} sur téléphone",
  "phone.values": "{phone} sur téléphone, {desktop} sur ordinateur.",
  "phone.description": "{title}. {values}",
  "phone.useDesktop": "Utiliser la valeur ordinateur ({desktop})",
  /** The desktop value of an Image's width it doesn't set. */
  "phone.fillsColumn": "remplir la colonne",
  /** A field without Phone values, in the Phone view. */
  "phone.everyDevice": "S'applique à tous les appareils",
  "more.squareInOutlook": "Outlook sur Windows affiche des coins carrés.",
  "more.oneColumn": "1 colonne",
  "more.actions": "Actions",
  "more.moveUp": "Monter",
  "more.moveDown": "Descendre",
  "more.duplicate": "Dupliquer",
  "more.delete": "Supprimer",
  "more.copy": "Copier",
  "more.cut": "Couper",
  "more.paste": "Coller en dessous",
  "more.moveLeft": "Déplacer dans la colonne précédente",
  "more.moveRight": "Déplacer dans la colonne suivante",
  "more.onlyColumn": "C'est l'unique colonne",
  "more.firstColumn": "C'est la première colonne",
  "more.lastColumn": "C'est la dernière colonne",
  "more.firstRow": "C'est la première ligne",
  "more.lastRow": "C'est la dernière ligne",
  "more.selectRow": "Sélectionner la ligne {row}",

  // Saving a Row to the Host app's Saved Rows library (`saveRow`).
  "saveRow.action": "Enregistrer la ligne",
  "saveRow.rowButton": "Enregistrer la ligne {position}",
  "saveRow.title": "Enregistrer dans les lignes enregistrées",
  "saveRow.nameLabel": "Nom de la ligne",
  "saveRow.placeholder": "ex.\u00A0: Pied de page",
  "saveRow.cancel": "Annuler",
  "saveRow.saving": "Enregistrement…",
  "saveRow.emptyName": "Saisissez un nom pour cette ligne.",
  "saveRow.failed": "Impossible d'enregistrer cette ligne. Réessayez.",
  "saveRow.saved": "«\u00A0{name}\u00A0» ajoutée aux lignes enregistrées.",

  // Adding Blocks and Rows: the Add panel, and the picker on the Canvas.
  "add.add": "Ajouter",
  "add.panel": "Ajouter",
  "add.searchAll": "Rechercher des blocs et des lignes",
  "add.searchBlocks": "Rechercher des blocs",
  "add.blocks": "Blocs",
  "add.emptyRows": "Lignes vides",
  "add.addBlock": "Ajouter un bloc {type}",
  "add.addLayout": "Ajouter une ligne {layout}",
  "add.savedRows": "Lignes enregistrées",
  "add.here": "Ajouter un bloc ici",
  /** Under the picker, where what's picked goes: "Adds below the Text, in Row 3". */
  "add.below": "Ajoute sous {type}, dans la ligne {row}",
  "add.noBlock": "Aucun bloc nommé «\u00A0{query}\u00A0»",
  "add.noBlockSaid":
    "Aucun bloc nommé «\u00A0{query}\u00A0». Essayez Texte, Image ou Bouton.",
  "add.nothing": "Aucun résultat pour «\u00A0{query}\u00A0»",
  "add.nothingSaid":
    "Aucun résultat pour «\u00A0{query}\u00A0». Essayez Texte, Image ou Bouton.",
  "add.try": "Essayez Texte, Image ou Bouton.",

  // The Style Mode: the email's Email style, beside the Canvas.
  "style.title": "Style de l'e-mail",
  "style.lead": "Chaque bloc utilise ces réglages sauf s'il définit les siens.",
  "style.colors": "Couleurs",
  "style.sections": "Paramètres de style",
  "style.page": "Page",
  "style.email": "E-mail",
  "style.text": "Texte",
  "style.buttons": "Boutons",
  "style.links": "Liens",
  "style.type": "Typographie",
  "style.headings": "Titres",
  "style.body": "Corps",
  "style.heading1": "Titre 1",
  "style.heading2": "Titre 2",
  "style.heading3": "Titre 3",
  "style.bodyText": "Texte courant",
  "style.corners": "Coins des boutons",
  "style.square": "Carrés",
  "style.rounded": "Arrondis",
  "style.pill": "Pilule",
  /** Beside a setting that isn't set, before the built-in value. */
  "style.default": "Par défaut",
  "style.sameAsPage": "Identique à la page",
  "style.sameAsText": "Identique au texte",
  "style.sameAsBody": "Identique au corps",
  /** Under "Same as body" in the Headings font list. */
  "style.bodyFont": "{font}, la police du corps",
  "style.useDefault": "Utiliser la valeur par défaut ({value})",
  "style.pixels": "{value}px",
  /** A size's field: "Heading 1 size". */
  "style.size": "Taille\u00A0: {label}",
  "style.defaultIs": "Par défaut\u00A0: {value}",
  /** A size's field, for screen readers: "Heading 1 size (px)". */
  "style.sizeField": "{size} ({unit})",
  "style.hex": "Hex",
  "style.inThisEmail": "Dans cet e-mail",
  /** The square that picks how saturated and bright a color is. */
  "style.shade": "Nuance ({label})",
  "style.shadeValue":
    "Saturation {saturation}\u00A0%, luminosité {brightness}\u00A0%",
  "style.hue": "Teinte",
  "style.searchFonts": "Rechercher une police",
  /** The Host app's web fonts, above the system fonts. */
  "style.yourFonts": "Vos polices",
  "style.systemFonts": "Polices système",
  /** Under a web font in a font list, and the first of its fallbacks. */
  "style.fallsBackTo": "Police de secours\u00A0: {font}",
  /** Under a font setting, while its web font loads. */
  "style.fontLoading": "Chargement de {font}…",
  /** Under a font setting whose web font didn't load. */
  "style.fontFailed":
    "Impossible de charger {font}, affichage de {fallback} à la place. Les destinataires pourraient également voir {fallback}.",
  "style.noFont": "Aucune police nommée «\u00A0{query}\u00A0»",
  /** On the email, over the first Block a hovered setting changes: "Heading 1 · 32px". */
  "style.reaches": "{label} · {value}",
  /** On the email, over a Block that keeps its own value as a setting changes. */
  "style.keepsOwn": "Conserve sa valeur · {value}",
  // A selected Block's own values, each with a way to match the rest or share it.
  "style.own.makeIt": "Passer à {shared}",
  "style.own.headingSize": "Ce titre est en {own}",
  "style.own.headingSizeWhy":
    "Tous les autres titres {level} sont en {shared}.",
  "style.own.headingSizeShare": "Passer tous les titres {level} à {own}",
  "style.own.headingColor": "Le texte de ce titre est en {own}",
  "style.own.textSize": "Ce texte est en {own}",
  "style.own.textSizeWhy": "Le reste du texte courant est en {shared}.",
  "style.own.textSizeShare": "Passer tout le texte courant à {own}",
  "style.own.textColor": "La couleur de ce texte est {own}",
  "style.own.menuSize": "Ce menu est en {own}",
  "style.own.menuColor": "Les liens de ce menu sont en {own}",
  "style.own.videoColor": "Le lien de cette vidéo est en {own}",
  "style.own.headingLinkColor": "Les liens de ce titre sont en {own}",
  "style.own.textLinkColor": "Les liens de ce texte sont en {own}",
  "style.own.linkColorWhy": "Les autres liens sont en {shared}.",
  "style.own.linkColorMatch": "Passer à {shared}",
  "style.own.linkColorShare": "Passer tous les liens à {own}",
  "style.own.buttonSize": "Le texte de ce bouton est en {own}",
  "style.own.colorWhy": "Le reste du texte est en {shared}.",
  "style.own.colorShare": "Passer tout le texte à {own}",
  "style.own.button": "Ce bouton est en {own}",
  "style.own.buttonWhy": "Les autres boutons sont en {shared}.",
  "style.own.buttonShare": "Passer tous les boutons à {own}",
  "style.own.buttonCorners": "Coins de ce bouton\u00A0: {own}",
  "style.own.buttonCornersWhy": "Coins des autres boutons\u00A0: {shared}.",
  "style.own.buttonCornersMatch": "Utiliser les coins ({shared})",
  "style.own.buttonCornersShare": "Appliquer à tous les boutons ({own})",

  // The Rows list, beside the Canvas, and the email with no Rows.
  "rows.list": "Lignes",
  /** A Row in the list: "Row 3 of 6: Heading, Text, Button". */
  "rows.item": "Ligne {position} sur {count}\u00A0: {blocks}",
  /** A Row in the list that shows on one device: "…: Text. Phones only". */
  "rows.itemShownOn": "Ligne {position} sur {count}\u00A0: {blocks}. {words}",
  "rows.noBlocks": "aucun bloc",
  /** Move buttons in the phone Rows sheet: "Move Row 2 of 3 up". */
  "rows.moveUp": "Monter la ligne {position} sur {count}",
  "rows.moveDown": "Descendre la ligne {position} sur {count}",
  /** A Row's tooltip from the keyboard, with the keys that move it. */
  "rows.moveKeys":
    "Ligne {position} sur {count} ({up} ou {down} pour déplacer)",
  "rows.collapse": "Réduire la liste des lignes",
  "rows.expand": "Développer la liste des lignes",
  "rows.add": "Ajouter une ligne",
  "rows.emptyRow": "Ligne vide",
  "rows.addsBelow": "Ajoute sous la ligne {row}",
  "rows.addsAtEnd": "Ajoute à la fin",
  "rows.none": "Aucune ligne",
  "rows.noneHint": "Ajoutez-en une ici ou directement dans l'e-mail.",
  "canvas.startTitle": "Commencez par une ligne",
  "canvas.startText":
    "Choisissez le nombre de colonnes. Vous pourrez le modifier ensuite.",

  // The start screen, which offers the Host app's Starter emails.
  "start.title": "Créer un e-mail",
  "start.text":
    "Partez d'un modèle de départ ou d'un e-mail vierge. Vous pourrez tout modifier ensuite.",
  "start.blank": "Vierge",
  "start.blankText": "Un e-mail vide",

  // Settings fields.
  "settings.none": "Aucun",
  "settings.fieldInfo": "À propos de {label}",
  "settings.picker": "Sélecteur ({label})",
  "settings.unit": "({unit})",
  "settings.numberLabel": "{label} ({unit})",
  "settings.add": "Ajouter",
  /** A list item's field, such as a Social link's URL, named with its item. */
  "settings.listItem": "{name} — {label}",
  "settings.moveUp": "Monter {name}",
  "settings.moveDown": "Descendre {name}",
  "settings.remove": "Supprimer {name}",
  "unit.px": "px",

  "field.alignment": "Alignement",
  "field.altText": "Texte alternatif",
  "field.altText.description":
    "Lu par les lecteurs d'écran et affiché si les images sont bloquées.",
  "field.backgroundColor": "Couleur d'arrière-plan",
  "field.borderColor": "Couleur de bordure",
  "field.borderRadius": "Coins",
  "field.borderStyle": "Style de bordure",
  "field.borderWidth": "Épaisseur de bordure",
  "field.decorative": "Décorative",
  "field.boxBackgroundColor": "Arrière-plan",
  "field.buttonLabel": "Libellé",
  "field.color": "Couleur",
  "field.font": "Police",
  "field.fontSize": "Taille de police",
  "field.height": "Hauteur",
  "field.iconSize": "Taille des icônes",
  "field.iconStyle": "Style des icônes",
  "field.iconStyle.description":
    "Le blanc convient aux fonds sombres. Le mode sombre de certaines messageries éclaircit les fonds sombres, rendant les icônes blanches invisibles. Les icônes en couleur restent lisibles sur fond clair comme sur fond sombre.",
  "field.imageUrl": "URL de l'image",
  "field.imageUrl.description":
    "Une URL ou une balise de fusion comme {{logo_url}}.",
  "field.imageWidth.description": "Laissez vide pour remplir la colonne.",
  "field.language": "Langue",
  "field.language.description":
    "Un code de langue, comme fr ou fr-CA, ou une balise de fusion.",
  "field.level": "Niveau",
  "field.lineColor": "Couleur de ligne",
  "field.link": "Lien",
  "field.play": "Bouton de lecture",
  "field.thumbnail": "URL de la miniature",
  "field.thumbnail.description":
    "Une URL ou une balise de fusion comme {{video_thumbnail}}. Un lien YouTube la remplit automatiquement.",
  "field.videoAlt.description":
    "Ce que montre la miniature. Un lecteur d'écran le lit pour le lien vers la vidéo.",
  "field.videoLabel": "Texte sous la miniature",
  "field.videoUrl": "Lien de la vidéo",
  "field.videoUrl.description":
    "Où les destinataires la regardent, ou une balise de fusion comme {{video_url}}.",
  "play.below": "Sous l'image",
  "play.below.description":
    "Une ligne sous la miniature avec une icône de lecture et un texte. Fonctionne dans toutes les messageries.",
  "play.on": "Sur l'image",
  "play.on.description":
    "Un bouton de lecture dessiné sur une copie de la miniature, importée automatiquement.",
  "play.on.noUploads":
    "Nécessite l'import d'images, non pris en charge par cette application.",
  "play.none": "Aucun",
  "play.none.description":
    "Uniquement l'image. Certains destinataires pourraient ne pas voir qu'il s'agit d'une vidéo.",
  "play.failed": "Impossible d'ajouter le bouton de lecture",
  /** `{reason}` is a sentence explaining why adding the play button failed. */
  "play.failedSaid": "Impossible d'ajouter le bouton de lecture. {reason}",
  "play.cantDraw":
    "Impossible de lire {site}, ou ce site interdit de dessiner sur ses images. Importez la miniature à la place, ou gardez la ligne en dessous.",
  "play.cantDrawThis":
    "L'éditeur ne peut pas dessiner sur cette image. Importez la miniature à la place, ou gardez la ligne en dessous.",
  "play.added": "Bouton de lecture ajouté.",
  "field.link.description":
    "Une URL ou une balise de fusion comme {{cta_url}}.",
  "field.link.needsAltText":
    "Ajoutez d'abord un texte alternatif, car un lecteur d'écran le lit pour le lien.",
  "field.link.decorative": "Une image décorative ne peut pas avoir de lien",
  "field.menuGap": "Espace entre les liens",
  "field.menuLabel": "Libellé",
  "field.menuLinks": "Liens",
  "field.menuLinks.add": "Ajouter un lien",
  "field.menuLinks.description":
    "Dans l'ordre d'affichage. Chacun peut être une balise de fusion comme {{shop_url}}. Un lien sans libellé ni URL apparaît estompé et n'est pas envoyé.",
  "field.menuLinks.item": "Lien {position}",
  "field.paddingBottom": "Marge interne basse",
  "field.paddingLeft": "Marge interne gauche",
  "field.paddingRight": "Marge interne droite",
  "field.paddingTop": "Marge interne haute",
  "field.preheader": "Pré-en-tête",
  "field.preheader.description":
    "Le court texte affiché par les boîtes de réception après l'objet.",
  "field.socialLinks": "Liens",
  "field.socialLinks.allAdded": "Tous les réseaux ont été ajoutés.",
  "field.socialLinks.choose": "Choisir un réseau",
  "field.socialLinks.description":
    "Chaque URL peut être une balise de fusion comme {{facebook_url}}. Un lien sans URL apparaît estompé et n'est pas envoyé.",
  "field.socialUrl": "URL",
  "field.stackOnPhone": "Empiler les colonnes sur téléphone",
  "field.stackOnPhone.description":
    "Sur les écrans de moins de 480px de large. Désactivé, les colonnes restent côte à côte.",
  "field.reverseOnPhone": "Inverser les colonnes sur téléphone",
  "field.reverseOnPhone.description":
    "Affiche la dernière colonne en premier lorsque les colonnes s'empilent sur téléphone.",
  "field.textColor": "Couleur du texte",
  "field.thickness": "Épaisseur",
  "field.verticalAlign": "Alignement vertical",
  "field.width": "Largeur",

  "invalid.alignment": "Choisissez un alignement dans la liste.",
  "invalid.showOn": "Choisissez un affichage dans la liste.",
  "invalid.altText":
    "Une image avec lien doit avoir un texte alternatif. Pour laisser ce champ vide, supprimez d'abord le lien.",
  "invalid.borderStyle": "Choisissez un style dans la liste.",
  "invalid.buttonLabel": "Saisissez le texte affiché sur le bouton.",
  "invalid.decorative":
    "Une image décorative ne peut avoir ni texte alternatif ni lien. Supprimez d'abord son lien éventuel et son texte alternatif.",
  "invalid.color":
    "Utilisez une couleur comme #ff0000, rgb(255, 0, 0) ou rgba(255, 0, 0, 0.5).",
  "invalid.font": "Choisissez une police dans la liste.",
  "invalid.iconSize": "Choisissez une taille dans la liste.",
  "invalid.iconStyle": "Choisissez un style dans la liste.",
  "invalid.imageUrl":
    "Utilisez une URL commençant par https: ou http:, comme https://example.com/logo.png, ou une balise de fusion comme {{logo_url}}.",
  "invalid.language":
    "Utilisez un code de langue comme fr ou fr-CA, ou une balise de fusion comme {{language}}.",
  "invalid.level": "Choisissez un niveau dans la liste.",
  "invalid.link":
    "Ce n'est pas une adresse web valide. Essayez example.com/shop, une adresse e-mail ou une balise de fusion comme {{cta_url}}.",
  "invalid.menuLabel": "Saisissez le texte affiché pour le lien.",
  "invalid.menuLinks": "Indiquez un libellé et une URL pour chaque lien.",
  "invalid.play": "Choisissez un bouton de lecture dans la liste.",
  "invalid.videoLabel": "Saisissez le texte affiché sous la miniature.",
  "invalid.pixelsAtLeast":
    "Utilisez un nombre entier de pixels, supérieur ou égal à {min}.",
  "invalid.pixelsBetween":
    "Utilisez un nombre entier compris entre {min} et {max}.",
  "invalid.preheader": "Utilisez du texte brut.",
  "invalid.socialLinks": "Chaque réseau ne peut être ajouté qu'une seule fois.",
  "invalid.solidColor":
    "Utilisez une couleur opaque comme #ff0000 ou rgb(255, 0, 0).",
  "invalid.toggle": "Activez ou désactivez cette option.",
  "invalid.verticalAlign": "Choisissez haut, milieu ou bas.",

  "align.left": "Gauche",
  "align.center": "Centre",
  "align.right": "Droite",
  "verticalAlign.top": "Haut",
  "verticalAlign.middle": "Milieu",
  "verticalAlign.bottom": "Bas",
  "borderStyle.solid": "Continu",
  "borderStyle.dashed": "Tirets",
  "borderStyle.dotted": "Pointillés",
  "level.1": "Titre 1",
  "level.2": "Titre 2",
  "level.3": "Titre 3",
  "iconStyle.color": "Couleur",
  "iconStyle.white": "Blanc",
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
  "network.website": "Site web",
  "network.x": "X",
  "network.youtube": "YouTube",

  // What a screen reader is told about changes it can't see.
  "said.blockMoved":
    "Déplacé vers la ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.rowMoved": "Ligne déplacée en position {position} sur {count}.",
  "said.blockAdded":
    "Bloc {type} ajouté, ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.slashListAdded": "{list} ajoutée.",
  "said.blockDeleted": "Bloc supprimé.",
  "said.rowDeleted": "Ligne supprimée.",
  "said.blockCopied":
    "Bloc copié, ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.rowCopied": "Ligne copiée, position {position} sur {count}.",
  "said.blockCut":
    "Bloc coupé, ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.rowCut": "Ligne coupée, position {position} sur {count}.",
  "said.blockDuplicated":
    "Bloc dupliqué, ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.rowDuplicated": "Ligne dupliquée, position {position} sur {count}.",
  "said.blockPasted":
    "Bloc collé, ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.rowPasted": "Ligne collée, position {position} sur {count}.",
  "said.savedRowAdded": "{name} ajoutée, position {position} sur {count}.",
  "said.started": "Créé à partir de {name}.",
  "said.undoMovedBlock":
    "Annulation\u00A0: bloc déplacé vers la ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.redoMovedBlock":
    "Rétablissement\u00A0: bloc déplacé vers la ligne {row}, colonne {column}, position {position} sur {count}.",
  "said.undoMovedRow":
    "Annulation\u00A0: ligne déplacée en position {position} sur {count}.",
  "said.redoMovedRow":
    "Rétablissement\u00A0: ligne déplacée en position {position} sur {count}.",
  "said.blockCantMoveUp": "Impossible de monter le bloc.",
  "said.blockCantMoveDown": "Impossible de descendre le bloc.",
  "said.blockCantMoveLeft": "Impossible de déplacer le bloc à gauche.",
  "said.blockCantMoveRight": "Impossible de déplacer le bloc à droite.",
  "said.rowCantMoveUp": "Impossible de monter la ligne.",
  "said.rowCantMoveDown": "Impossible de descendre la ligne.",
  "said.itemAdded": "{name} ajouté, position {position} sur {count}.",
  "said.itemMoved": "{name} déplacé en position {position} sur {count}.",
  "said.itemRemoved": "{name} supprimé.",

  // Pasting.
  "paste.notCopied":
    "Impossible de coller. Le contenu copié n'est ni un bloc ni une ligne.",
  "paste.newerVersion":
    "Impossible de coller. Ce contenu provient d'une version plus récente de l'éditeur.",
  "paste.invalid":
    "Impossible de coller. Le contenu copié comporte un élément invalide.",
  "paste.nothing":
    "Impossible de coller. Aucun élément copié ne peut être inséré dans l'e-mail.",
  "paste.noUploads":
    "Impossible de coller. Cet éditeur ne prend pas en charge l'import d'images.",
  "paste.notAllowed":
    "Impossible de coller. Le navigateur n'autorise pas l'éditeur à lire le presse-papiers. Utilisez le clavier ou le menu Édition du navigateur.",

  // Uploading images.
  "upload.wrongType": "Utilisez une image PNG, JPEG ou GIF.",
  "upload.failed": "Impossible d'importer l'image.",
  "upload.ofFiles": "{files}\u00A0: {message}",
  "upload.started": "Importation de l'image.",
  "upload.done": "Image importée.",

  // Media Library and host image picker.
  "media.title": "Médiathèque",
  "media.chooseFromLibrary": "Choisir dans la médiathèque",
  "media.chooseImage": "Choisir une image",
  "media.quickBar": "Médiathèque",
  "media.search": "Rechercher des images",
  "media.searchPlaceholder": "Rechercher des images…",
  "media.clearSearch": "Effacer la recherche",
  "media.folders": "Dossiers",
  "media.allImages": "Toutes les images",
  "media.images": "Images",
  "media.loading": "Chargement des images…",
  "media.loadingMore": "Chargement…",
  "media.loadMore": "Charger plus",
  "media.uploading": "Importation…",
  "media.emptyTitle": "Aucune image dans votre médiathèque",
  "media.emptyHint":
    "Importez une image pour l'ajouter, ou collez l'URL d'une image dans l'inspecteur.",
  "media.emptyNoUpload":
    "Collez l'URL d'une image dans l'inspecteur pour l'ajouter.",
  "media.noSearchMatch": "Aucune image ne correspond à «\u00A0{query}\u00A0»",
  "media.noSearchHint": "Essayez un autre terme ou effacez la recherche.",
  "media.emptyFolder": "Aucune image dans «\u00A0{folder}\u00A0»",
  "media.showAllImages": "Afficher toutes les images",
  "media.loadFailed": "Impossible de charger votre médiathèque.",
  "media.pickFailed": "Impossible de sélectionner une image.",
  "media.tryAgain": "Réessayer",
  "media.noSelection": "Aucune image sélectionnée",
  "media.altIncluded": "Texte alternatif inclus",
  "media.cancel": "Annuler",
  "media.useImage": "Utiliser cette image",
  "media.selected": "Image sélectionnée.",
  "media.resultsOne": "1 image trouvée.",
  "media.resultsCount": "{count} images trouvées.",
  "media.moreLoaded": "{count} images supplémentaires chargées.",
  "media.dimensions": "{width}×{height}",
  "media.imagePreviewFailed": "Aperçu indisponible",

  // Check: the email in an inbox, and its Problems.
  "check.samples": "Afficher des exemples",
  /** Check's tabs, which show the email in an inbox, as plain text or as HTML. */
  "check.views": "Afficher l'e-mail en",
  "check.viewInbox": "Boîte de réception",
  "check.viewText": "Texte brut",
  "check.viewHtml": "HTML",
  "check.textNote":
    "Ce que reçoivent les messageries affichant uniquement le texte. Généré depuis l'e-mail\u00A0; passez en Personnalisé pour modifier.",
  "check.textNoteCustom":
    "Ce que reçoivent les messageries affichant uniquement le texte. Votre version texte brut personnalisée.",
  "check.plainTextMode": "Mode texte brut",
  "check.plainTextAuto": "Auto",
  "check.plainTextCustom": "Personnalisé",
  "check.plainTextCustomNoteOne":
    "Texte brut personnalisé · 1 caractère · Les balises de fusion restent intactes",
  "check.plainTextCustomNoteMany":
    "Texte brut personnalisé · {count} caractères · Les balises de fusion restent intactes",
  "check.plainTextReset": "Réinitialiser en auto",
  "check.plainTextSamplesReadOnly":
    "Désactivez les exemples pour modifier le texte brut personnalisé.",
  "check.plainTextLabel": "Texte brut personnalisé",
  "check.plainTextResetSaid": "Texte brut réinitialisé en mode automatique.",
  "check.htmlNote": "{size}\u00A0Ko · lecture seule",
  "check.copyText": "Copier le texte",
  "check.copyHtml": "Copier le HTML",
  /** On a copy button once it has copied, and said. */
  "check.copied": "Copié",
  "check.copiedText": "Texte brut copié.",
  "check.copiedHtml": "HTML copié.",
  /** Said when the browser makes no copy. */
  "check.cantCopy":
    "Impossible de copier. Sélectionnez le texte et copiez-le manuellement.",
  "check.desktop": "Ordinateur, {width}px",
  "check.phone": "Téléphone, {width}px",
  "check.desktopFrame": "L'e-mail sur ordinateur",
  "check.phoneFrame": "L'e-mail sur téléphone",
  /** The phone's link back to its inbox, drawn above the email. */
  "check.inbox": "Boîte de réception",
  "check.loading": "Chargement de l'aperçu…",
  "check.failed": "Impossible de charger l'aperçu\u00A0: {reason}",
  "check.title": "Avant d'exporter",
  /** On a phone, the grab that shows or hides what Check found. */
  "check.showProblems": "Afficher les résultats de la vérification",
  "check.hideProblems": "Masquer les résultats de la vérification",
  "check.checking": "Vérification de l'e-mail…",
  "check.toFixOne": "1 point à corriger.",
  "check.toFixMany": "{count} points à corriger.",
  "check.toFixMany.one": "{count} point à corriger.",
  "check.allPassed": "{count} vérifications réussies.",
  "check.allPassed.one": "{count} vérification réussie.",
  "check.cantCheck": "Impossible de vérifier l'e-mail.",
  "check.ready": "Prêt à exporter",
  "check.readyText":
    "Rien à corriger. La mise en page est conçue pour fonctionner dans Gmail, Apple Mail, Outlook et Yahoo.",
  "check.toFix": "À corriger",
  "check.passed": "Validé",
  /** Where a Problem is, beside its fix button. */
  "check.inEmail": "E-mail",
  "check.inRow": "Ligne {row}",
  "check.inColumn": "Ligne {row}, colonne {column}",
  /** Said as a fix button moves focus to the field, which shows the Problem under it. */
  "check.fixSaid": "{title}. {why}",
  /** The Check tab's count, after its name, for screen readers. */
  "check.tabCount": "{count} points à corriger",
  "check.tabCount.one": "{count} point à corriger",
  /** Sending a test through the Host app's `sendTest`. */
  "check.sendTest": "Envoyer un test",
  "check.sendingTest": "Envoi…",
  /** Why Send a test is off while the email is checked. */
  "check.testWaits": "Attendez la fin de la vérification",
  /** Why Send a test is off while a test is already sending. */
  "check.testSending": "Attendez la fin de l'envoi du test",
  "check.testSent": "Test envoyé.",
  /** When the Host app's rejection has no message of its own. */
  "check.testFailed": "Le test n'a pas pu être envoyé. Réessayez.",
  "check.darkSim": "Simulation du mode sombre",
  "check.darkSimLight": "Clair",
  "check.darkSimDarken": "Assombrir",
  "check.darkSimInvert": "Inverser",
  "check.darkSimDarkenNote":
    "Mode sombre simulé — Outlook.com, nouvel Outlook, Outlook Mac, Gmail Android et Yahoo (le HTML exporté reste inchangé).",
  "check.darkSimInvertNote":
    "Inversion complète simulée — Outlook classique pour Windows et Gmail iOS (toutes les couleurs sont inversées, y compris les lignes sombres et les boutons).",
  "check.checkLinks": "Vérifier les liens",
  "check.recheckLinks": "Revérifier les liens",
  "check.checkingLinks": "Vérification des liens…",
  "check.cancelLinks": "Annuler",
  "check.noLinksToCheck": "Aucun lien externe à vérifier",
  "check.linksCheckedAllOk": "Les {count} liens sont accessibles.",
  "check.linksCheckedAllOkOne": "1 lien est accessible.",
  "check.linksCheckedBrokenOne": "1 lien cassé détecté.",
  "check.linksCheckedBrokenMany": "{count} liens cassés détectés.",
  "check.linksCancelled": "Vérification des liens annulée.",
  "check.linksFailed": "Impossible de vérifier les liens.",
  "check.linksTryAgain": "Réessayer",
  "check.clientNotes": "Notes de compatibilité",
  "check.whereDetail": "{where} · {detail}",
  "check.subjectField": "Objet",
  "check.showInEdit": "Voir dans Modifier",
  "check.undoFix": "Annuler",
  "check.fixUseColor": "Utiliser {color}",
  "check.fixUseFont": "Passer à {font}",
  "check.fixChanged": "Remplacé par {value}",
  "check.fixChangedSaid": "Remplacé par {value}. Annuler pour revenir.",
  "check.fixApplied": "Appliqué\u00A0: {label}",
  "check.fixAppliedSaid": "{label} appliqué. Annuler pour revenir.",
  "check.fixUndoneSaid": "Correction annulée.",

  // Each check that passed, in Check's list.
  "passed.imageAlt":
    "Chaque image et miniature a un texte alternatif ou est décorative",
  "passed.links": "Chaque bouton, vidéo et lien pointe vers une destination",
  "passed.imageSrc":
    "Chaque bloc image a une image et chaque vidéo a une miniature",
  "passed.preheader": "Le pré-en-tête est défini",
  "passed.mergeTags": "Chaque balise de fusion sera remplie",
  "passed.size": "{size}\u00A0Ko, sous la limite de 102\u00A0Ko de Gmail",
  "passed.language": "La langue est définie",
  "passed.contrast": "Le texte est lisible",
  "passed.linkText": "Chaque lien indique sa destination",
  "passed.unsubscribe": "Un lien de désinscription est présent",
  "passed.brand": "Conforme à la charte de marque",
  "passed.linksReachableOne": "1 lien externe est accessible",
  "passed.linksReachableMany": "Les {count} liens sont accessibles",
  "passed.compatibility": "Aucune remarque de compatibilité client",

  // Each kind of Problem: what's wrong, why it matters, and its fix button.
  "problem.imageSrc": "Image manquante",
  "problem.imageSrcWhy":
    "Les destinataires ne verront rien à cet endroit dans la ligne {row}.",
  "problem.imageSrcFix": "Ajouter une image",
  "problem.imageAlt": "Texte alternatif manquant",
  "problem.imageAltWhy":
    "Si les images sont bloquées ou avec un lecteur d'écran, la ligne {row} n'indique rien.",
  "problem.imageAltFix": "Ajouter un texte alternatif",
  "problem.videoThumbnail": "Miniature vidéo manquante",
  "problem.videoThumbnailWhy":
    "Elle est omise de l'e-mail\u00A0: les destinataires ne verront pas la vidéo de la ligne {row}.",
  "problem.videoThumbnailFix": "Ajouter une miniature",
  "problem.videoAlt": "Texte alternatif de la miniature manquant",
  "problem.videoAltWhy":
    "Si les images sont bloquées ou avec un lecteur d'écran, le lien vidéo de la ligne {row} utilise son libellé au lieu de décrire l'image.",
  "problem.videoLink": "Lien vidéo manquant",
  "problem.videoLinkWhy":
    "Elle reste omise de l'e-mail tant qu'elle n'a pas de lien\u00A0: les destinataires ne verront pas la vidéo de la ligne {row}.",
  "problem.videoLinkFix": "Ajouter le lien",
  "problem.buttonLink": "«\u00A0{label}\u00A0» n'a pas de lien",
  "problem.buttonLinkWhy":
    "Les destinataires qui cliquent dessus ne sont redirigés nulle part.",
  "problem.buttonLinkFix": "Ajouter un lien",
  "problem.mergeTag": "{name} ne fait pas partie de vos balises de fusion",
  /** `{tag}` is the Merge Tag as it's written, in its braces. */
  "problem.mergeTagWhy":
    "Les destinataires verraient {tag} à la place de sa valeur.",
  "problem.mergeTagFix": "Corriger la balise de fusion",
  "problem.preheader": "Aucun pré-en-tête",
  "problem.preheaderWhy":
    "Les boîtes de réception affichent les premiers mots de l'e-mail à la place\u00A0: «\u00A0{words}\u00A0».",
  "problem.preheaderWhyEmpty":
    "Les boîtes de réception n'affichent rien après l'objet.",
  "problem.preheaderFix": "Ajouter un pré-en-tête",
  "problem.size":
    "{size}\u00A0Ko, au-delà de la limite de 102\u00A0Ko de Gmail",
  "problem.sizeWhy":
    "Gmail masque la fin de l'e-mail, y compris le lien de désinscription, derrière «\u00A0Afficher l'intégralité du message\u00A0».",
  "problem.sizeBrand":
    "{size}\u00A0Ko, au-delà de votre limite de marque de {limit}\u00A0Ko",
  "problem.sizeBrandWhy":
    "Votre charte de marque limite le HTML de l'e-mail à {limit}\u00A0Ko.",
  "problem.language": "Aucune langue définie",
  "problem.languageWhy":
    "Les lecteurs d'écran pourraient utiliser la mauvaise voix.",
  "problem.languageFix": "Définir la langue",
  "problem.textContrast": "Texte difficile à lire",
  "problem.linkContrast": "Liens difficiles à lire",
  "problem.buttonContrast": "«\u00A0{label}\u00A0» est difficile à lire",
  "problem.contrastWhy":
    "{color} sur {background} donne un contraste de {ratio} pour 1. Cette taille de texte nécessite {required} pour 1.",
  "problem.contrastFix": "Changer la couleur",
  "problem.linkText": "«\u00A0{text}\u00A0» n'indique pas sa destination",
  "problem.linkTextWhy":
    "Les utilisateurs de lecteurs d'écran passent souvent d'un lien à l'autre et n'entendent que ce texte.",
  "problem.linkTextFix": "Modifier le texte",
  "problem.unsubscribe": "Aucun lien de désinscription",
  "problem.unsubscribeWhy":
    "Votre service d'envoi ou la réglementation applicable à vos destinataires peut en exiger un.",
  "problem.unsubscribePlainTextWhy":
    "Votre texte brut personnalisé n'inclut pas la balise de désinscription.",
  "problem.unsubscribeFix": "Ajouter le lien",
  "problem.emptyPlainText": "Le texte brut personnalisé est vide",
  "problem.emptyPlainTextWhy":
    "Les clients texte uniquement recevront un message vide. Rédigez un texte ou revenez au mode auto.",
  "problem.emptyPlainTextFix": "Modifier le texte brut",
  "problem.malformedMergeTag": "Balise de fusion mal formée",
  "problem.malformedMergeTagWhy":
    "Les accolades non fermées ou vides comme {tag} ne seront pas remplacées par votre service d'envoi.",
  "problem.placeholderLink": "Le lien pointe vers un emplacement fictif",
  "problem.placeholderLinkWhy":
    "Les liens vers # ou localhost ne fonctionnent pas pour les destinataires.",
  "problem.styleTooLarge": "Les styles CSS ne se chargeront pas dans Gmail",
  "problem.styleTooLargeWhy":
    "Gmail supprime les blocs <style> dépassant 16 Ko ou placés dans <body>.",
  "problem.unsupportedDynamic":
    "Logique dynamique non prise en charge par la syntaxe",
  "problem.unsupportedDynamicWhy":
    "La syntaxe sélectionnée ne prend pas en charge les boucles ni les conditions d'affichage multi-règles.",
  "problem.customBlock": "Problème dans un bloc personnalisé",
  "problem.customBlockWhy":
    "Vérifiez les paramètres de ce bloc avant d'exporter.",
  "problem.brandColor": "Couleur hors marque",
  "problem.brandColorWhy":
    "{actual} ne fait pas partie de votre palette de marque approuvée.",
  "problem.brandFont": "Police hors marque",
  "problem.brandFontWhy":
    "{actual} ne fait pas partie de vos polices de marque approuvées.",
  "problem.brandWord": "Expression restreinte",
  "problem.brandWordWhy":
    "Contient « {actual} », signalé par vos règles de marque.",
  "problem.brandLinkDomain": "Domaine de lien non approuvé",
  "problem.brandLinkDomainWhy":
    "{actual} ne fait pas partie de vos domaines de lien autorisés.",
  "problem.brandLinkDomainFix": "Corriger le lien",
  "problem.brokenLink": "Lien cassé",
  "problem.brokenLinkStatus": "Lien cassé ({status})",
  "problem.brokenLinkWhy": "Impossible d'atteindre {url}.",
  "problem.brokenLinkWhyReason": "{url} — {reason}.",
  "problem.brokenLinkFix": "Corriger le lien",
  "problem.compatRgba": "Arrière-plan transparent (rgba)",
  "problem.compatRgbaWhy":
    "Outlook classique pour Windows ne prend pas en charge les arrière-plans RGBA transparents et peut les ignorer ou les aplatir.",
  "problem.compatBgFallback":
    "L'image d'arrière-plan n'a pas de couleur de secours",
  "problem.compatBgFallbackWhy":
    "Définissez une couleur d'arrière-plan unie derrière l'image afin que le texte reste lisible lorsque les images sont bloquées ou en mode sombre.",
  "problem.compatBorderRadius": "Coins arrondis",
  "problem.compatBorderRadiusWhy":
    "Outlook classique pour Windows ne prend pas en charge border-radius et affiche des coins carrés.",
  "problem.compatWebFont": "Police de secours",
  "problem.compatWebFontWhy":
    "Gmail, Outlook et Yahoo ne chargent pas les polices web personnalisées et basculent vers une police système.",
  "problem.compatPhoneOnly": "Visible uniquement sur téléphone",
  "problem.compatPhoneOnlyWhy":
    "Certains clients mobiles ignorent les requêtes média et peuvent afficher ou masquer les lignes réservées aux téléphones.",
  "problem.compatHtmlCss": "Prise en charge CSS limitée dans le bloc HTML",
  "problem.compatHtmlCssWhy":
    "Les règles <style> intégrées ou le CSS complexe dans un bloc HTML peuvent être supprimés par Gmail et Outlook classique.",
  "problem.compatDarkContrast": "Contraste du bouton en mode sombre",
  "problem.compatDarkContrastWhy":
    "Ce bouton passe en mode clair, mais l'assombrissement automatique peut rendre son texte difficile à lire.",
  "problem.compatEmailWide": "E-mail plus large que 680 px",
  "problem.compatEmailWideWhy":
    "Au-delà de 680 px, l'e-mail peut imposer un défilement horizontal dans les boîtes de réception sur ordinateur.",
  "problem.compatGmailSize": "Proche de la limite de troncature Gmail (102 Ko)",
  "problem.compatGmailSizeWhy":
    "Le HTML dépasse 85 Ko. Le suivi des liens et les valeurs dynamiques à l'envoi peuvent faire dépasser 102 Ko.",
  "problem.compatHeadingOrder": "Niveau de titre sauté",
  "problem.compatHeadingOrderWhy":
    "Sauter un niveau de titre (par exemple de H1 à H3) perturbe le plan du document pour les lecteurs d'écran.",
  "problem.compatHtmlTags": "Balisage HTML non pris en charge ou incomplet",
  "problem.compatHtmlTagsWhy":
    'Les clients suppriment les balises interactives comme <form> ou <script>, exigent width sur <img> pour Outlook et attendent role="presentation" sur les tableaux de mise en page.',
  "problem.compatImageFormat": "Format d'image non pris en charge",
  "problem.compatImageFormatWhy":
    "Les images SVG, AVIF, WebP et data: échouent dans Gmail ou Outlook. Utilisez des images PNG, JPEG ou GIF hébergées.",
  "problem.compatInsecureImage": "URL d'image http:// non sécurisée",
  "problem.compatInsecureImageWhy":
    "Les webmails peuvent bloquer les images http:// comme contenu mixte. Utilisez des URL https://.",
  "problem.compatSmallFont": "Taille de texte trop petite (moins de 13 px)",
  "problem.compatSmallFontWhy":
    "Un texte inférieur à 13 px est difficile à lire sur mobile et déclenche un zoom automatique dans iOS Mail.",
  "problem.compatUrlShortener": "Le lien utilise un raccourcisseur d'URL",
  "problem.compatUrlShortenerWhy":
    "Les raccourcisseurs publics (comme bit.ly ou tinyurl.com) déclenchent souvent les filtres anti-spam.",
  "problem.customRule": "Problème de règle personnalisée",

  // The Shell.
  "shell.email": "E-mail",
  "shell.emptyEmail": "Ajoutez d'abord du contenu à l'e-mail",
  "shell.saved": "Enregistré",
  "shell.notSaved": "Non enregistré",
  "shell.export": "Exporter",
  "shell.exportHtml": "Fichier HTML",
  "shell.exportHtmlHelp": "L'e-mail, prêt à être envoyé",
  "shell.exportJson": "Fichier JSON",
  "shell.exportJsonHelp": "Pour le rouvrir dans Mailquilt",
  /** On a phone, an Export menu item on its own: "Export HTML file". */
  "shell.exportFile": "Exporter ({file})",
  "shell.more": "Plus",
  "shell.importJson": "Importer un JSON…",
  /** The ⋯ menu's choice of how the email shows what isn't on the device being viewed. */
  "shell.notOnDevice": "Masqué sur cet appareil",
  "shell.fold": "Replier",
  "shell.foldHelp": "Une fine bande qui reste sélectionnable",
  "shell.fade": "Estomper",
  "shell.fadeHelp": "Taille réelle, estompée, avec un badge",
  "shell.hide": "Masquer",
  "shell.hideHelp": "Non affiché. Toujours indiqué dans la liste des lignes.",
  /** The button in the message that the browser can't save. */
  "shell.exportJsonNow": "Exporter en JSON",
  "shell.cantSave":
    "Ce navigateur ne peut pas enregistrer votre e-mail ici. Exportez-le en JSON pour le conserver.",
  "shell.cantSaveNoExport":
    "Ce navigateur ne peut pas enregistrer votre e-mail ici.",
  "shell.cantOpen": "Impossible d'ouvrir cet e-mail\u00A0: {reason}",
  "shell.cantOpenSaved":
    "Impossible d'ouvrir votre e-mail enregistré\u00A0: {reason}",
  "shell.cantImport": "Impossible d'importer ce fichier\u00A0: {reason}",
  "shell.notJson": "JSON invalide",
  "shell.cantRead": "Impossible de lire le fichier",
  "shell.nothingToExport": "Aucun e-mail à exporter.",
  "shell.cantExport": "Impossible d'exporter le HTML\u00A0: {reason}",
  "shell.showDetails": "Afficher les détails",
  "shell.hideDetails": "Masquer les détails",

  // Opt-in AI assistant, Visual Canvas Diffs, Inline Rewrite, and Check Auto-Fix.
  "ai.askAi": "Demander à l'IA",
  "ai.close": "Fermer l'assistant IA",
  "ai.tabAssistant": "Assistant",
  "ai.tabExtractStyle": "Reprendre le style de marque",
  "ai.scopeWholeEmail": "Tout l'e-mail",
  "ai.scopeRow": "Ligne",
  "ai.scopeColumn": "Colonne",
  "ai.starterLaunch": "Lancement produit",
  "ai.starterLaunchPrompt":
    "Rédige un e-mail concis d'annonce de lancement produit avec un titre, une courte introduction, un emplacement d'image principale et un bouton d'appel à l'action.",
  "ai.starterDigest": "Newsletter",
  "ai.starterDigestPrompt":
    "Rédige une newsletter hebdomadaire claire avec une actualité mise en avant, deux courts résumés d'articles et une formule de conclusion.",
  "ai.starterWelcome": "E-mail de bienvenue",
  "ai.starterWelcomePrompt":
    "Crée un e-mail de bienvenue chaleureux pour les nouveaux utilisateurs avec un message d'accueil, trois étapes de démarrage rapide et un bouton pour commencer.",
  "ai.suggestTighten": "Raccourcir le texte",
  "ai.suggestTightenPrompt":
    "Raccourcis le texte de cet e-mail pour qu'il soit plus concis et plus facile à parcourir tout en conservant toutes les balises de fusion.",
  "ai.suggestFriendly": "Rendre plus chaleureux",
  "ai.suggestFriendlyPrompt":
    "Rends le ton plus chaleureux et amical sans supprimer aucune balise de fusion ni aucun lien.",
  "ai.suggestCta": "Ajouter un CTA",
  "ai.suggestCtaPrompt":
    "Ajoute un bloc Bouton d'appel à l'action clair vers le bas de l'e-mail.",
  "ai.promptLabel": "Instruction pour l'IA",
  "ai.promptPlaceholderEmpty": "Décrivez l'e-mail souhaité…",
  "ai.promptPlaceholderEdit": "Demandez une modification…",
  "ai.generate": "Générer",
  "ai.send": "Envoyer",
  "ai.stop": "Arrêter",
  "ai.cancel": "Annuler",
  "ai.tryAgain": "Réessayer",
  "ai.dismiss": "Ignorer",
  "ai.apply": "Appliquer",
  "ai.accept": "Accepter",
  "ai.reject": "Refuser",
  "ai.acceptAll": "Tout accepter",
  "ai.rejectAll": "Tout refuser",
  "ai.replace": "Remplacer",
  "ai.thinkingGenerate": "Génération de l'e-mail…",
  "ai.thinkingEdits": "Préparation des modifications validées…",
  "ai.thinkingStyle": "Extraction du style de l'e-mail…",
  "ai.errorFallback":
    "Une erreur s'est produite. Votre e-mail n'a pas été modifié.",
  "ai.applyFailed":
    "Impossible d'appliquer cette modification IA. Votre e-mail n'a pas été modifié.",
  "ai.noChanges": "Aucune modification proposée pour cet e-mail.",
  "ai.reviewRegion": "Révision des modifications IA",
  "ai.changesCountOne": "1 modification",
  "ai.changesCountMany": "{count} modifications",
  "ai.droppedMergeTags": "Balises de fusion supprimées\u00A0: {tags}",
  "ai.acceptEntryAria": "Accepter\u00A0: {summary}",
  "ai.rejectEntryAria": "Refuser\u00A0: {summary}",
  "ai.generatedSettingsSummary":
    "Appliquer les paramètres et le style de l'e-mail générés",
  "ai.generatedRowSummaryOne": "Ajouter la ligne {row} (1 bloc)",
  "ai.generatedRowSummaryMany": "Ajouter la ligne {row} ({blocks} blocs)",
  "ai.generatedSummaryOne":
    "1 ligne préparée sur le canevas. Vérifiez et acceptez pour appliquer.",
  "ai.generatedSummaryMany":
    "{count} modifications préparées sur le canevas. Vérifiez ligne par ligne ou acceptez tout.",
  "ai.proposedSummaryOne": "1 modification validée proposée sur le canevas.",
  "ai.proposedSummaryMany":
    "{count} modifications validées proposées sur le canevas.",
  "ai.extractSourceLabel": "CSS de marque, HTML ou notes",
  "ai.extractSourcePlaceholder":
    "Collez des variables CSS, des couleurs hex de marque ou du HTML…",
  "ai.extractUrlLabel": "URL source (facultatif)",
  "ai.extractUrlPlaceholder": "https://example.com",
  "ai.extractAction": "Extraire",
  "ai.applyStyle": "Appliquer le style de l'e-mail",
  "ai.swatchPage": "Page",
  "ai.swatchEmail": "E-mail",
  "ai.swatchText": "Texte",
  "ai.swatchLink": "Lien",
  "ai.swatchButton": "Bouton",
  "ai.styleHeadingFont": "Titres\u00A0: {font}",
  "ai.styleBodyFont": "Corps\u00A0: {font}",
  "ai.styleButtonRadius": "Coins des boutons\u00A0: {radius}px",
  "ai.rewrite": "Réécrire",
  "ai.rewritePresets": "Options de réécriture",
  "ai.rewriteShorten": "Raccourcir",
  "ai.rewriteClearer": "Clarifier",
  "ai.rewriteFriendly": "Amical",
  "ai.rewriteFormal": "Formel",
  "ai.rewriteTranslate": "Traduire",
  "ai.rewriteTranslateGo": "Traduire",
  "ai.rewriteLanguageLabel": "Langue cible",
  "ai.rewriteLanguagePlaceholder": "Langue (ex.\u00A0: espagnol)",
  "ai.langSpanish": "Espagnol",
  "ai.langFrench": "Français",
  "ai.langGerman": "Allemand",
  "ai.langJapanese": "Japonais",
  "ai.rewriteCustomLabel": "Instruction de réécriture personnalisée",
  "ai.rewriteCustomPlaceholder": "Demandez une réécriture…",
  "ai.rewriteApplyPrompt": "Valider",
  "ai.rewriting": "Réécriture…",
  "ai.rewritePartialMarksNote":
    "Le remplacement supprime les liens ou mises en forme partielles de cette sélection.",
  "ai.rewriteApplyFailed": "Impossible d'appliquer la réécriture à ce bloc.",
  "ai.fixWithAi": "Correction auto",
  "ai.checkFixing": "Préparation du correctif…",
  "ai.saidStopped": "Requête IA arrêtée.",
  "ai.saidProposedOne": "1 modification IA prête à être vérifiée.",
  "ai.saidProposedMany": "{count} modifications IA prêtes à être vérifiées.",
  "ai.saidChangeApplied": "Modification IA appliquée.",
  "ai.saidChangeDismissed": "Modification IA ignorée.",
  "ai.saidAppliedOne": "1 modification IA appliquée.",
  "ai.saidAppliedMany": "{count} modifications IA appliquées.",
  "ai.saidDismissedAll": "Modifications IA ignorées.",
  "ai.saidStyleApplied": "Style de l'e-mail mis à jour.",
  "ai.saidRewriteReady": "Suggestion de réécriture prête.",
  "ai.saidReplaced": "Texte remplacé.",
  "ai.saidFixReady": "Suggestion de correction auto prête.",
  "ai.saidFixApplied": "Correctif appliqué\u00A0: {summary}",
  "check.allPersonas": "Modèle d'origine",
  "check.persona": "Persona",
  "check.personaSummary": "{name} · {hidden} masqué(s), {items} répété(s)",
  "check.syntax": "Syntaxe du modèle",
  "check.syntaxHandlebars": "Handlebars",
  "check.syntaxJinja": "Jinja",
  "check.syntaxLiquid": "Liquid",
  "check.syntaxMailchimp": "Mailchimp",
  "dynamic.addCondition": "Ajouter une condition",
  "dynamic.addRepeat": "Ajouter une répétition",
  "dynamic.addRule": "Ajouter une règle",
  "dynamic.collection": "Liste",
  "dynamic.condition": "Condition",
  "dynamic.detachCopy": "Détacher la copie",
  "dynamic.field": "Champ",
  "dynamic.itemName": "Nom de l'élément",
  "dynamic.lockAll": "Tout",
  "dynamic.lockAllNote":
    "Verrouillé — le texte et le design ne peuvent pas être modifiés.",
  "dynamic.lockDesign": "Design",
  "dynamic.lockDesignNote": "Design verrouillé — le texte reste modifiable.",
  "dynamic.lockOpen": "Ouvert",
  "dynamic.matchAll": "Toutes les règles",
  "dynamic.matchAny": "Au moins une règle",
  "dynamic.opContains": "contient",
  "dynamic.opEquals": "est égal à",
  "dynamic.opExists": "existe",
  "dynamic.opGt": "supérieur à",
  "dynamic.opLt": "inférieur à",
  "dynamic.opNotContains": "ne contient pas",
  "dynamic.opNotEquals": "est différent de",
  "dynamic.opNotExists": "est vide",
  "dynamic.protection": "Protection",
  "dynamic.removeCondition": "Supprimer la condition",
  "dynamic.removeRepeat": "Supprimer la répétition",
  "dynamic.removeRule": "Supprimer la règle",
  "dynamic.repeat": "Répéter",
  "dynamic.syncedRow": "Ligne synchronisée",
  "dynamic.updateAll": "Tout mettre à jour",
  "dynamic.value": "Valeur",
  "locale.backToDefault": "Revenir à la langue par défaut",
  "locale.default": "Par défaut",
  "locale.editing": "Modification de la traduction ({label})",
  "locale.switch": "Langue",
  "mergeTags.fallback": "Valeur par défaut",
  "mergeTags.fallbackPlaceholder": "Texte de remplacement facultatif",
  "problem.missingFallback": "Balise de fusion sans valeur par défaut",
  "problem.missingFallbackWhy":
    "Lorsqu'un destinataire n'a pas ce champ, une valeur par défaut évite des blancs maladroits.",
  "problem.missingTranslation": "Traduction incomplète",
  "problem.missingTranslationWhy":
    "Les champs non traduits reviennent à la langue par défaut dans l'e-mail envoyé.",
  "problem.rtlMismatch": "Le sens de l'e-mail est de gauche à droite",
  "problem.rtlMismatchFix": "Définir le sens sur RTL",
  "problem.rtlMismatchWhy":
    "Les langues s'écrivant de droite à gauche s'affichent à l'envers si le sens de l'e-mail n'est pas défini sur RTL.",
  "refusal.locked": "Cet élément est verrouillé et ne peut pas être modifié.",
  "style.direction": "Sens d'écriture",
  "style.ltr": "LTR",
  "style.rtl": "RTL",
  "style.layoutAndInbox": "Mise en page et boîte de réception",
  "htmlMode.blocks": "Blocs",
  "htmlMode.cancel": "Annuler",
  "htmlMode.codeLabel": "Code source HTML de l'e-mail",
  "htmlMode.convertConfirm": "Convertir en Blocs",
  "htmlMode.convertDesc":
    "Convertit le HTML actuel en lignes et blocs modifiables. Le balisage non reconnu reste dans des blocs HTML.",
  "htmlMode.convertFailed": "Impossible de convertir ce HTML en Blocs.",
  "htmlMode.convertedBlocks": "HTML converti en Blocs.",
  "htmlMode.convertTitle": "Convertir le HTML en Blocs",
  "htmlMode.convertUnavailable":
    "Aucun convertisseur HTML n'est configuré dans cette application.",
  "htmlMode.direction": "Direction",
  "htmlMode.emptyPlaceholder": "<!doctype html>\n<html>…</html>",
  "htmlMode.htmlLabel": "HTML",
  "htmlMode.language": "Langue",
  "htmlMode.loadFailed":
    "Impossible de charger l'éditeur de code. Utilisation du texte brut.",
  "htmlMode.loading": "Préparation de l'éditeur…",
  "htmlMode.lossless": "Sans perte",
  "htmlMode.mergeTagSyntax": "Syntaxe des balises",
  "htmlMode.noSavedBlocks": "Aucun instantané de Blocs enregistré.",
  "htmlMode.preheader": "Pré-en-tête",
  "htmlMode.preheaderPlaceholder":
    "Ligne d'aperçu affichée dans la boîte de réception",
  "htmlMode.previewTitle": "Aperçu en direct de l'e-mail HTML",
  "htmlMode.resizeSplit": "Redimensionner le code et l'aperçu",
  "htmlMode.restoreConfirm": "Restaurer les Blocs",
  "htmlMode.restoreDesc":
    "Revenir exactement à l'e-mail en Blocs d'avant le mode HTML. Les modifications HTML brutes seront abandonnées.",
  "htmlMode.restoredBlocks": "E-mail en Blocs précédent restauré.",
  "htmlMode.restoreTitle": "Restaurer les Blocs enregistrés",
  "htmlMode.settings": "Réglages",
  "htmlMode.settingsTitle": "Réglages HTML",
  "htmlMode.sizeMeter": "{size} / {limit} Ko",
  "htmlMode.switchedToHtml": "Passé en mode HTML.",
  "htmlMode.switchFailed": "Impossible de passer en mode HTML.",
  "htmlMode.switchToBlocksTip": "Revenir aux Blocs",
  "htmlMode.switchToHtmlTip": "Passer en mode HTML",
  "htmlMode.syntax.handlebars": "Handlebars ({{tag}})",
  "htmlMode.syntax.jinja": "Jinja ({{ tag }})",
  "htmlMode.syntax.liquid": "Liquid ({{ tag }})",
  "htmlMode.syntax.mailchimp": "Mailchimp (*|TAG|*)",
  "htmlMode.tabCode": "Code",
  "htmlMode.tabPreview": "Aperçu",
  "htmlMode.toBlocksTitle": "Revenir aux Blocs",
  "htmlMode.toHtmlBody":
    "Votre e-mail sera compilé en HTML brut afin que vous puissiez modifier le code directement. Les modifications faites ici ne se synchronisent pas automatiquement avec les Blocs.",
  "htmlMode.toHtmlConfirm": "Passer en HTML",
  "htmlMode.toHtmlSnapshotNote":
    "Un instantané sans perte de votre e-mail en Blocs actuel est conservé pour revenir en arrière à tout moment.",
  "htmlMode.toHtmlTitle": "Passer en mode HTML ?",
  "htmlMode.wrap": "Retour à la ligne",
  "collab.actionFailed": "Impossible d'effectuer cette action.",
  "collab.closeComments": "Fermer les commentaires",
  "collab.collaborators": "Collaborateurs",
  "collab.commentingOn": "Commentaire sur",
  "collab.comments": "Commentaires",
  "collab.commentsCount": "Commentaires ({count} ouverts)",
  "collab.deleteMessage": "Supprimer la réponse",
  "collab.deleteThread": "Supprimer la discussion",
  "collab.editingWhere": "En cours d'édition · {where}",
  "collab.emptyOpenHint":
    "Sélectionnez un Bloc ou une Ligne, ou laissez une note sur tout l'e-mail.",
  "collab.emptyOpenTitle": "Aucun commentaire ouvert",
  "collab.emptyResolvedHint":
    "Les discussions résolues apparaissent ici pour référence.",
  "collab.emptyResolvedTitle": "Aucun commentaire résolu",
  "collab.filterLabel": "Filtrer les commentaires",
  "collab.filterOpen": "Ouverts ({count})",
  "collab.filterResolved": "Résolus ({count})",
  "collab.justNow": "À l'instant",
  "collab.newPlaceholder": "Écrire un commentaire…",
  "collab.onlineMany": "{count} collaborateurs en ligne",
  "collab.onlineOne": "1 collaborateur en ligne",
  "collab.pinLabelMany": "{count} commentaires sur {target}",
  "collab.pinLabelOne": "1 commentaire sur {target}",
  "collab.post": "Publier",
  "collab.postFailed": "Impossible de publier le commentaire.",
  "collab.posting": "Publication…",
  "collab.reopen": "Rouvrir la discussion",
  "collab.reply": "Répondre",
  "collab.replyPlaceholder": "Écrire une réponse…",
  "collab.resolve": "Résoudre la discussion",
  "collab.resolvedBy": "Résolu par {name}",
  "collab.sendHint": "⌘↵ pour publier",
  "collab.targetDeleted": "Élément supprimé",
  "collab.wholeEmail": "Tout l'e-mail",
} as const;

export default fr;
