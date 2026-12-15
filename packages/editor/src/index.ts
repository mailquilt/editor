export { MailquiltEditor } from "./mailquilt-editor.js";
export type {
  MailquiltChangeEvent,
  MailquiltErrorEvent,
  MailquiltPresenceEvent,
} from "./mailquilt-editor.js";
export type {
  CreateCommentInput,
  DeleteCommentInput,
  LocalPresenceState,
  ReplyCommentInput,
  ResolveCommentInput,
  RichTextCollaborationBinding,
  RichTextPluginContext,
  RichTextPluginProvider,
} from "./collaboration.js";
export { MailquiltShell } from "./mailquilt-shell.js";
export type {
  EditorAiCheckContrast,
  EditorAiCheckProblem,
  EditorAiClient,
  EditorAiDiffEntry,
  EditorAiDiffEntryKind,
  EditorAiDiffEntryTarget,
  EditorAiDiffPlan,
  EditorAiErrorCode,
  EditorAiExtractEmailStyleInput,
  EditorAiExtractEmailStyleResult,
  EditorAiFailure,
  EditorAiFixProblemInput,
  EditorAiFixProblemResult,
  EditorAiGenerateEmailInput,
  EditorAiGenerateEmailResult,
  EditorAiMergeTagInput,
  EditorAiProposeEditsInput,
  EditorAiProposeEditsResult,
  EditorAiRewriteAction,
  EditorAiRewriteTextInput,
  EditorAiRewriteTextResult,
  EditorAiSelectionTarget,
  EditorAiTextDiffSegment,
} from "./ai-types.js";
export type {
  AvailableLocale,
  HostAppProperties,
  ImportHtmlHandler,
  ImportHtmlResult,
  ImportWarningLike,
  SyncedRowChangeDetail,
} from "./host-app.js";
export type {
  ImagePickerContext,
  ImagePickerResult,
  MediaItem,
  MediaLibraryProvider,
  MediaListQuery,
  MediaListResult,
} from "./media-library.js";
export { STRINGS } from "./strings.js";
export type {
  MailquiltStrings,
  PluralOverrideId,
  PluralStringId,
  StringId,
} from "./strings.js";
export type { ShellAction } from "./mailquilt-shell.js";
export type {
  MailquiltChrome,
  MailquiltPreset,
  MailquiltTheme,
} from "./theme.js";
export type { Mode } from "./top-bar.js";
export type { HostFont } from "./web-fonts.js";
export type { SavedRow } from "./saved-rows.js";
export type { SelectionTarget } from "./selection.js";
export type { StarterEmail } from "./starter-emails.js";
export {
  BUILTIN_CUSTOM_BLOCKS,
  countdownBlock,
  defineCustomBlock,
} from "@mailquilt/core";
export type {
  BrandCheckOptions,
  BrandColor,
  BrandFinding,
  BrokenLinkDetail,
  CheckAbortSignal,
  CheckEmailFix,
  CheckRule,
  CheckRuleContext,
  CompatibilityCheckOptions,
  CompatibilityDetail,
  CompatibilityFeature,
  CustomRuleFinding,
  LinkChecker,
  LinkCheckResult,
  PersonaEvaluationSummary,
  Problem,
  ProblemCode,
  ProblemSeverity,
} from "@mailquilt/renderer";
export type {
  ApplyRemoteResult,
  BackgroundImage,
  BackgroundImagePosition,
  BackgroundImageRepeat,
  BackgroundImageSize,
  BlocksDocument,
  BlockTranslationOverride,
  BuiltinMergeTagSyntax,
  ChangeMeta,
  ChangeOrigin,
  CollaboratorPresence,
  CommentAuthor,
  CommentMessage,
  CommentTarget,
  CommentThread,
  ConditionOperator,
  ConditionRule,
  CountdownBlockProps,
  CountdownStyle,
  CustomBlockCheckProblem,
  CustomBlockDefinition,
  CustomBlockRenderContext,
  CustomBlockValidationResult,
  CustomMergeTagSyntax,
  DisplayCondition,
  EmailDocument,
  HtmlDocument,
  HtmlEmailSettings,
  HtmlOperation,
  LoadHtmlOperationsResult,
  LoadOperationsResult,
  LockConfig,
  MergeTagSyntax,
  Operation,
  PresenceTarget,
  PublicSettingsField,
  PublicSettingsListItemField,
  PublicSettingsSelectOption,
  RemoteRefusalCode,
  RowLoop,
  TableCell,
  TestPersona,
  TextDirection,
  TranslationProgress,
  TranslationVariant,
} from "@mailquilt/core";
