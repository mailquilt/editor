// Helpers for Mailquilt's own packages, as `@mailquilt/core/internal`. They're
// not documented, and not yet a promise to hosts, so they can change in any
// release.
export { scanHtmlAssetUrls } from "./assets.js";
export {
  BACKGROUND_IMAGE_DEFAULTS,
  backgroundImageStyles,
} from "./background-image.js";
export {
  blockBoxFields,
  blockBoxStyles,
  blockPaddingCss,
  menuLinks,
  SOCIAL_NETWORKS,
  socialIcons,
} from "./block-geometry.js";
export {
  BUTTON_CORNERS,
  EMAIL_LOOK,
  fontSizeField,
  linkColor,
  TEXT_LOOK,
} from "./block-look.js";
export { blockSettingsFields, blockStyles, phoneValueKeys } from "./blocks.js";
export type { BlockProps, PhoneValueTarget } from "./blocks.js";
export { MAX_CORNERS } from "./box-settings.js";
export {
  contrastRatio,
  isSolidColor,
  parseColor,
  relativeLuminance,
  sameColor,
} from "./color.js";
export type { Rgba } from "./color.js";
export {
  CUSTOM_BLOCK_TYPE_PATTERN,
  resolveCustomBlockMap,
} from "./custom-blocks.js";
export {
  MAX_TABLE_CELL_PADDING,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  TABLE_LOOK,
} from "./table-block.js";
export {
  playMarkColor,
  videoAlt,
  videoLabel,
  videoLook,
  videoShown,
} from "./video-block.js";
export { isHiddenOn, onPhone } from "./device-settings.js";
export type { ShowOn } from "./device-settings.js";
export { NEW_EMAIL_WIDTH } from "./create-email.js";
export { rowLayoutOf } from "./row-layouts.js";
export { findBlockPosition, findRowByColumn } from "./operations.js";
export { CONTENT_PROP_KEYS } from "./dynamic.js";
export { rewriteCommandsForLocale } from "./translations.js";
export {
  isAllowedImageSrc,
  isAllowedLinkHref,
  isMergeTagName,
  MERGE_TAG,
} from "./rich-text.js";
export { sanitizeEmailHtmlWithReport } from "./sanitize-html.js";
export type { SanitizeEmailHtmlReport } from "./sanitize-html.js";
export {
  EMAIL_SETTINGS_FIELDS,
  isFontFamily,
  isWebFont,
  sameFontName,
} from "./email-settings.js";
export { rowBackground, rowSettingsFields, rowStyles } from "./row-settings.js";
export { COLUMN_SETTINGS_FIELDS, columnStyles } from "./column-settings.js";
export { fontFamilyNames, hexColor } from "./value-schemas.js";
export type { SettingsField } from "./settings-fields.js";
export { editorOfLoaded } from "./editor.js";
export type { InternalEditor } from "./editor.js";
export { htmlEditorOfLoaded } from "./html-document.js";
export {
  parseClipboard as loadCopied,
  serializeClipboard as copiedJson,
} from "./copied.js";
export type { PasteRefusalCode } from "./copied.js";
// What the build turns into the format's JSON Schema.
export { DOCUMENT_VERSION } from "./document.js";
export {
  blocksDocumentSchema,
  documentSchema,
  htmlDocumentSchema,
} from "./load-document.js";
export { isOmittedFromJsonSchema } from "./validation.js";
