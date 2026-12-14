// No page imports this. It's copied into each project with TypeScript, whose
// build type-checks it, so each package's published types are read here as an
// app's own TypeScript reads them.
import {
  BUILTIN_CUSTOM_BLOCKS,
  BUILTIN_MERGE_TAG_SYNTAXES,
  CONDITION_OPERATORS,
  countdownBlock,
  createEditor,
  createEmail,
  createHtmlEditor,
  createHtmlEmail,
  defineCustomBlock,
  effectiveLock,
  evaluateCondition,
  isBlocksDocument,
  isHtmlDocument,
  isRtlLanguage,
  loadDocument,
  loadHtmlOperations,
  loadOperations,
  resolveDocumentLocale,
  sanitizeEmailHtml,
  toBlocksDocument,
  toHtmlDocument,
  validateOperation,
} from "@mailquilt/core";
import type {
  ApplyOptions,
  ApplyRemoteResult,
  ApplyResult,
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
  Column,
  ColumnProps,
  Command,
  CommentAuthor,
  CommentMessage,
  CommentTarget,
  CommentThread,
  ConditionOperator,
  ConditionRule,
  CountdownBlockProps,
  CountdownStyle,
  CreateEditorOptions,
  CustomBlockCheckProblem,
  CustomBlockDefinition,
  CustomBlockRenderContext,
  CustomBlockValidationResult,
  CustomMergeTagSyntax,
  DisplayCondition,
  EmailDocument,
  EmailSettings,
  HtmlDocument,
  HtmlEmailSettings,
  LoadHtmlOperationsResult,
  LoadOperationsResult,
  LockConfig,
  MergeTagSyntax,
  NewBlock,
  Operation,
  PresenceTarget,
  PublicSettingsField,
  PublicSettingsListItemField,
  PublicSettingsSelectOption,
  RemoteRefusalCode,
  Row,
  RowLoop,
  RowProps,
  SanitizeEmailHtmlOptions,
  TableCell,
  TestPersona,
  TextDirection,
  TranslationVariant,
  ValidateOperationsOptions,
} from "@mailquilt/core";
import { isAllowedLinkHref } from "@mailquilt/core/internal";
import {
  BUILTIN_CUSTOM_BLOCKS as EDITOR_BUILTIN_CUSTOM_BLOCKS,
  countdownBlock as editorCountdownBlock,
  defineCustomBlock as editorDefineCustomBlock,
} from "@mailquilt/editor";
import type {
  ApplyRemoteResult as EditorApplyRemoteResult,
  AvailableLocale,
  BackgroundImage as EditorBackgroundImage,
  BlockTranslationOverride as EditorBlockTranslationOverride,
  BrandCheckOptions as EditorBrandCheckOptions,
  BrandColor as EditorBrandColor,
  BrandFinding as EditorBrandFinding,
  BrokenLinkDetail as EditorBrokenLinkDetail,
  BuiltinMergeTagSyntax as EditorBuiltinMergeTagSyntax,
  ChangeMeta as EditorChangeMeta,
  ChangeOrigin as EditorChangeOrigin,
  CheckAbortSignal as EditorCheckAbortSignal,
  CheckEmailFix as EditorCheckEmailFix,
  CheckRule as EditorCheckRule,
  CheckRuleContext as EditorCheckRuleContext,
  CollaboratorPresence as EditorCollaboratorPresence,
  CommentAuthor as EditorCommentAuthor,
  CommentMessage as EditorCommentMessage,
  CommentTarget as EditorCommentTarget,
  CommentThread as EditorCommentThread,
  CompatibilityCheckOptions as EditorCompatibilityCheckOptions,
  CompatibilityDetail as EditorCompatibilityDetail,
  CompatibilityFeature as EditorCompatibilityFeature,
  ConditionOperator as EditorConditionOperator,
  ConditionRule as EditorConditionRule,
  CreateCommentInput,
  CustomBlockDefinition as EditorCustomBlockDefinition,
  CustomMergeTagSyntax as EditorCustomMergeTagSyntax,
  CustomRuleFinding as EditorCustomRuleFinding,
  DeleteCommentInput,
  DisplayCondition as EditorDisplayCondition,
  EditorAiClient,
  EditorAiDiffEntry,
  EditorAiDiffPlan,
  EditorAiRewriteAction,
  EditorAiTextDiffSegment,
  ImagePickerContext,
  ImagePickerResult,
  ImportEmailFormat,
  ImportEmailHandler,
  ImportEmailResult,
  ImportHtmlHandler,
  ImportHtmlResult,
  ImportWarningLike,
  LinkChecker as EditorLinkChecker,
  LinkCheckResult as EditorLinkCheckResult,
  LocalPresenceState,
  LockConfig as EditorLockConfig,
  MailQuilt,
  MailQuiltChangeEvent,
  MailQuiltChrome,
  MailQuiltErrorEvent,
  MailQuiltPresenceEvent,
  MailQuiltPreset,
  MailQuiltShell,
  MailQuiltTheme,
  MediaItem,
  MediaLibraryProvider,
  MediaListQuery,
  MediaListResult,
  MergeTagSyntax as EditorMergeTagSyntax,
  Mode,
  PresenceTarget as EditorPresenceTarget,
  Problem as EditorProblem,
  ProblemCode as EditorProblemCode,
  ProblemSeverity as EditorProblemSeverity,
  RemoteRefusalCode as EditorRemoteRefusalCode,
  ReplyCommentInput,
  ResolveCommentInput,
  RichTextCollaborationBinding,
  RichTextPluginContext,
  RichTextPluginProvider,
  RowLoop as EditorRowLoop,
  SavedRow,
  SelectionTarget,
  SyncedRowChangeDetail,
  TableCell as EditorTableCell,
  TestPersona as EditorTestPersona,
  TextDirection as EditorTextDirection,
  TranslationVariant as EditorTranslationVariant,
} from "@mailquilt/editor";
import {
  ar,
  de,
  en,
  es,
  fr,
  getLocale,
  he,
  ja,
  LOCALE_CODES,
  LOCALES,
  ptBR,
} from "@mailquilt/editor/locales";
import type { LocaleCode, MailQuiltLocale } from "@mailquilt/editor/locales";
import { ar as arSubpath } from "@mailquilt/editor/locales/ar";
import { fr as frSubpath } from "@mailquilt/editor/locales/fr";
import { he as heSubpath } from "@mailquilt/editor/locales/he";
import { STRINGS } from "@mailquilt/editor/strings";
import {
  BUILTIN_CUSTOM_BLOCKS as REACT_BUILTIN_CUSTOM_BLOCKS,
  countdownBlock as reactCountdownBlock,
  defineCustomBlock as reactDefineCustomBlock,
} from "@mailquilt/react";
import type {
  ApplyRemoteResult as ReactApplyRemoteResult,
  AvailableLocale as ReactAvailableLocale,
  BackgroundImage as ReactBackgroundImage,
  BlockTranslationOverride as ReactBlockTranslationOverride,
  BrandCheckOptions as ReactBrandCheckOptions,
  BrandColor as ReactBrandColor,
  BrandFinding as ReactBrandFinding,
  BrokenLinkDetail as ReactBrokenLinkDetail,
  BuiltinMergeTagSyntax as ReactBuiltinMergeTagSyntax,
  ChangeMeta as ReactChangeMeta,
  ChangeOrigin as ReactChangeOrigin,
  CheckAbortSignal as ReactCheckAbortSignal,
  CheckEmailFix as ReactCheckEmailFix,
  CheckRule as ReactCheckRule,
  CheckRuleContext as ReactCheckRuleContext,
  CollaboratorPresence as ReactCollaboratorPresence,
  CommentAuthor as ReactCommentAuthor,
  CommentMessage as ReactCommentMessage,
  CommentTarget as ReactCommentTarget,
  CommentThread as ReactCommentThread,
  CompatibilityCheckOptions as ReactCompatibilityCheckOptions,
  CompatibilityDetail as ReactCompatibilityDetail,
  CompatibilityFeature as ReactCompatibilityFeature,
  ConditionOperator as ReactConditionOperator,
  ConditionRule as ReactConditionRule,
  CreateCommentInput as ReactCreateCommentInput,
  CustomBlockDefinition as ReactCustomBlockDefinition,
  CustomMergeTagSyntax as ReactCustomMergeTagSyntax,
  CustomRuleFinding as ReactCustomRuleFinding,
  DeleteCommentInput as ReactDeleteCommentInput,
  DisplayCondition as ReactDisplayCondition,
  EditorAiClient as ReactEditorAiClient,
  EditorAiDiffEntry as ReactEditorAiDiffEntry,
  EditorAiDiffPlan as ReactEditorAiDiffPlan,
  ImagePickerContext as ReactImagePickerContext,
  ImagePickerResult as ReactImagePickerResult,
  LinkChecker as ReactLinkChecker,
  LinkCheckResult as ReactLinkCheckResult,
  LocalPresenceState as ReactLocalPresenceState,
  LockConfig as ReactLockConfig,
  MailQuiltElement,
  MailQuiltPresenceEvent as ReactMailQuiltPresenceEvent,
  MailQuiltProps,
  MailQuiltShellElement,
  MailQuiltShellProps,
  MediaItem as ReactMediaItem,
  MediaLibraryProvider as ReactMediaLibraryProvider,
  MediaListQuery as ReactMediaListQuery,
  MediaListResult as ReactMediaListResult,
  MergeTagSyntax as ReactMergeTagSyntax,
  PresenceTarget as ReactPresenceTarget,
  Problem as ReactProblem,
  ProblemCode as ReactProblemCode,
  ProblemSeverity as ReactProblemSeverity,
  RemoteRefusalCode as ReactRemoteRefusalCode,
  ReplyCommentInput as ReactReplyCommentInput,
  ResolveCommentInput as ReactResolveCommentInput,
  RichTextCollaborationBinding as ReactRichTextCollaborationBinding,
  RichTextPluginContext as ReactRichTextPluginContext,
  RichTextPluginProvider as ReactRichTextPluginProvider,
  RowLoop as ReactRowLoop,
  SelectionTarget as ReactSelectionTarget,
  SyncedRowChangeDetail as ReactSyncedRowChangeDetail,
  TableCell as ReactTableCell,
  TestPersona as ReactTestPersona,
  TextDirection as ReactTextDirection,
  TranslationVariant as ReactTranslationVariant,
} from "@mailquilt/react";
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";
import type {
  BrandCheckOptions,
  BrandColor,
  BrandFinding,
  BrokenLinkDetail,
  CheckAbortSignal,
  CheckEmailFix,
  CheckEmailOptions,
  CheckRule,
  CheckRuleContext,
  CompatibilityCheckOptions,
  CompatibilityDetail,
  CompatibilityFeature,
  CustomRuleFinding,
  LinkChecker,
  LinkCheckResult,
  Problem,
  ProblemCode,
  ProblemSeverity,
  RenderEmailOptions,
  RenderTextOptions,
} from "@mailquilt/renderer";

export const command: Command = {
  blockId: "block-1",
  props: { color: "#ff0000" },
  type: "updateBlockProps",
};

export const rowPropsFromRow = (row: Row): RowProps => row.props;
export const columnPropsFromColumn = (column: Column): ColumnProps =>
  column.props;

export const badInsertType: Command = {
  // @ts-expect-error BlockType forbids misspelled insertion types.
  blockType: "imgae",
  columnId: "c1",
  index: 0,
  type: "insertBlock",
};

export const badNewBlockType: NewBlock = {
  // @ts-expect-error NewBlock.type forbids misspelled Block types.
  type: "imgae",
};

export const readOperationSettings = (operation: Operation) => {
  if (operation.type === "setProps" && "emailSettings" in operation) {
    const settings: EmailSettings = operation.props;
    // @ts-expect-error EmailSettings has no stackOnPhone field.
    const invalid: boolean | undefined = operation.previousProps.stackOnPhone;
    return [settings, invalid];
  }
};

export const changedRows = ({ detail }: MailQuiltChangeEvent) =>
  detail.document.kind === "html" ? 0 : detail.document.rows.length;

export const reason = ({ detail }: MailQuiltErrorEvent) => detail.reason;

// A type that fell back to `any` would make this line pass, and the build fail.
// @ts-expect-error An email isn't a number.
export const notANumber: number = ({} as MailQuiltChangeEvent).detail.document;

// The same for core's second entry, which the editor and renderer import from.
// @ts-expect-error A link check gives a boolean, not text.
export const notText: string = isAllowedLinkHref("https://example.com");

export const elementProps: MailQuiltProps = {
  "aria-label": "Newsletter",
  className: "editor",
  onKeyDown: (event) => event.key,
};

export const themes: [MailQuiltTheme, MailQuiltProps, MailQuiltShellProps] = [
  "auto",
  { chrome: "docked", theme: "dark" },
  { chrome: "floating", theme: "light" },
];

export const chromeAndModes: [
  MailQuiltChrome,
  MailQuiltPreset,
  readonly Mode[],
  MailQuiltProps,
  MailQuiltShellProps,
] = [
  "floating",
  "simple",
  ["edit", "check"],
  { blocks: ["heading", "text", "button"], modes: ["edit"], preset: "simple" },
  {
    blocks: ["text", "image"],
    modes: ["edit", "style", "check"],
    preset: "studio",
  },
];

// @ts-expect-error The preset is simple or studio.
export const unknownPreset: MailQuiltPreset = "minimal";

// @ts-expect-error The theme is light, dark or auto.
export const unknownTheme: MailQuiltTheme = "blue";

// @ts-expect-error A form field's prop means nothing on the editor.
export const formFieldProps: MailQuiltProps = { defaultValue: "Hello" };

/** A Host app's upload, which both elements and both components take. */
const uploadImage = async (file: File, { signal }: { signal: AbortSignal }) => {
  const response = await fetch("/uploads", {
    body: file,
    method: "PUT",
    signal,
  });
  return { url: response.url };
};

export const giveUploadImage = (editor: MailQuilt, shell: MailQuiltShell) => {
  editor.uploadImage = uploadImage;
  shell.uploadImage = uploadImage;
};

export const uploadProps: [MailQuiltProps, MailQuiltShellProps] = [
  { uploadImage },
  { uploadImage },
];

export const bareUrl: MailQuiltProps = {
  // @ts-expect-error The URL comes in an object, so fields can be added later.
  uploadImage: () => Promise.resolve("https://cdn.example/photo.png"),
};

/** Host-supplied Media Library provider and pickImage override. */
const mediaItem: MediaItem & ReactMediaItem = {
  alt: "Launch hero",
  folder: "Campaigns",
  height: 640,
  id: "img-1",
  mimeType: "image/png",
  name: "hero-launch.png",
  sizeBytes: 42_000,
  thumbnailUrl: "https://cdn.example/hero-thumb.png",
  url: "https://cdn.example/hero-launch.png",
  width: 1200,
};

const media: MediaLibraryProvider & ReactMediaLibraryProvider = {
  list: async (query: MediaListQuery & ReactMediaListQuery) => {
    const result: MediaListResult & ReactMediaListResult = {
      folders: ["Campaigns", "Logos"],
      items: query.signal.aborted ? [] : [mediaItem],
      nextCursor: null,
    };
    return await Promise.resolve(result);
  },
};

const pickImage = async (
  context: ImagePickerContext & ReactImagePickerContext
): Promise<(ImagePickerResult & ReactImagePickerResult) | null> => {
  if (context.signal.aborted) {
    return null;
  }
  return await Promise.resolve({
    alt: context.kind === "video-thumbnail" ? "Video cover" : "Hero",
    url: context.currentSrc ?? "https://cdn.example/picked.png",
  });
};

export const giveMediaAndPickImage = (
  editor: MailQuilt,
  shell: MailQuiltShell
) => {
  editor.media = media;
  shell.media = media;
  editor.pickImage = pickImage;
  shell.pickImage = pickImage;
};

export const mediaProps: [MailQuiltProps, MailQuiltShellProps] = [
  { media, pickImage },
  { media, pickImage },
];

export const badMediaProps: MailQuiltProps[] = [
  // @ts-expect-error MediaLibraryProvider requires a list() method.
  { media: {} },
  // @ts-expect-error pickImage resolves to { url, alt? } | null | undefined, not a bare URL.
  { pickImage: () => Promise.resolve("https://cdn.example/photo.png") },
];

/** Structural AI client accepted by both elements and both React components. */
const aiClient: EditorAiClient & ReactEditorAiClient = {
  extractEmailStyle: async () =>
    await Promise.resolve({
      code: "adapter-error" as const,
      message: "offline",
      ok: false as const,
      retryable: true,
    }),
  fixProblem: async () =>
    await Promise.resolve({
      code: "adapter-error" as const,
      message: "offline",
      ok: false as const,
      retryable: true,
    }),
  generateEmail: async () =>
    await Promise.resolve({
      code: "adapter-error" as const,
      message: "offline",
      ok: false as const,
      retryable: true,
    }),
  proposeEdits: async () =>
    await Promise.resolve({
      code: "adapter-error" as const,
      message: "offline",
      ok: false as const,
      retryable: true,
    }),
  rewriteText: async () =>
    await Promise.resolve({
      code: "adapter-error" as const,
      message: "offline",
      ok: false as const,
      retryable: true,
    }),
};

export const aiTypesCheck = (
  entry: EditorAiDiffEntry & ReactEditorAiDiffEntry,
  plan: EditorAiDiffPlan & ReactEditorAiDiffPlan,
  action: EditorAiRewriteAction,
  segment: EditorAiTextDiffSegment
) => ({ action, entry, plan, segment });

export const giveAi = (editor: MailQuilt, shell: MailQuiltShell) => {
  editor.ai = aiClient;
  shell.ai = aiClient;
};

export const aiProps: [MailQuiltProps, MailQuiltShellProps] = [
  { ai: aiClient },
  { ai: aiClient },
];

export const badAiProp: MailQuiltProps = {
  // @ts-expect-error EditorAiClient requires generateEmail, proposeEdits, rewriteText, extractEmailStyle, and fixProblem.
  ai: {},
};

/** A Host app's test send, through its own sending service, to whoever it chooses. */
const sendTest = async (email: {
  html: string;
  text: string;
  subject: string | undefined;
}) => {
  const response = await fetch("/tests", {
    body: JSON.stringify(email),
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
};

export const sendTestProps: [MailQuiltProps, MailQuiltShellProps] = [
  { sendTest },
  { sendTest },
];

/** A Host app's Save Row handler, sync or async, on both elements and React components. */
const onSaveRow = async (savedRow: SavedRow) => {
  await fetch("/saved-rows", {
    body: JSON.stringify(savedRow),
    method: "POST",
  });
};

export const giveSaveRow = (editor: MailQuilt, shell: MailQuiltShell) => {
  editor.onSaveRow = onSaveRow;
  shell.onSaveRow = onSaveRow;
};

export const saveRowProps: [MailQuiltProps, MailQuiltShellProps] = [
  { onSaveRow },
  {
    onSaveRow: (savedRow) => {
      savedRow.name.trim();
    },
  },
];

export const badSaveRowProp: MailQuiltProps = {
  // @ts-expect-error onSaveRow receives a SavedRow, not a string.
  onSaveRow: (name: string) => name,
};

/** A Host app's Merge Tags, with and without a label. */
const mergeTags = [
  { label: "First name", name: "first_name" },
  { name: "company" },
] as const;

export const giveMergeTags = (editor: MailQuilt, shell: MailQuiltShell) => {
  editor.mergeTags = mergeTags;
  shell.mergeTags = mergeTags;
};

export const mergeTagProps: [MailQuiltProps, MailQuiltShellProps] = [
  { mergeTags },
  { mergeTags },
];

export const unnamedTag: MailQuiltProps = {
  // @ts-expect-error A tag needs the name that goes between its braces.
  mergeTags: [{ label: "First name" }],
};

/** JSON from a database is `unknown` until the renderer has checked it. */
export const htmlFor = (saved: unknown): Promise<string> => renderEmail(saved);

export const emptyAndOptionalProps: [MailQuiltProps, MailQuiltShellProps] = [
  {
    inert: undefined,
    mergeTags: [
      {
        label: undefined,
        name: "first_name",
        sample: undefined,
        unsubscribe: undefined,
      },
    ],
    onChange: undefined,
    onError: undefined,
    ref: undefined,
    strings: { "topBar.undo": undefined },
    theme: undefined,
    value: null,
  },
  {
    actions: undefined,
    heading: undefined,
    inert: undefined,
    onChange: undefined,
    onError: undefined,
    ref: undefined,
    saveKey: undefined,
    theme: undefined,
    value: null,
  },
];

export const giveNullValue = (editor: MailQuilt, shell: MailQuiltShell) => {
  editor.value = null;
  shell.value = null;
};

export const undefinedValueProps: [MailQuiltProps, MailQuiltShellProps] = [
  { value: undefined },
  { value: undefined },
];

export const badReactValues: [MailQuiltProps, MailQuiltShellProps] = [
  // @ts-expect-error An email isn't a number.
  { value: 42 },
  // @ts-expect-error An email isn't a number.
  { value: 42 },
];

export const checkEmailOptionalUnsubscribe = (saved: unknown) =>
  checkEmail(saved, {
    mergeTags: [{ name: "unsubscribe_url", unsubscribe: undefined }],
  });

/** The rest of the Host app's properties, each of a type that isn't `any`. */
export const hostAppProps: [MailQuiltProps, MailQuiltShellProps] = [
  {
    fonts: [
      {
        fallback: "Georgia, serif",
        name: "Fraunces",
        url: "https://fonts.example/f.css",
      },
    ],
    savedRows: [{ name: "Footer", row: {}, version: 4 }],
    sender: "Northbound",
    socialIconsUrl: "https://cdn.example/icons/",
    starterEmails: [{ email: {}, name: "Letter" }],
    strings: { "topBar.undo": "Annuler" },
    subject: "Spring roast",
  },
  { sender: "Northbound" },
];

export const wrongHostAppProps: MailQuiltProps[] = [
  // @ts-expect-error A font needs its fallback.
  { fonts: [{ name: "Fraunces", url: "https://fonts.example/f.css" }] },
  // @ts-expect-error A Saved Row needs the email's version it's from.
  { savedRows: [{ name: "Footer", row: {} }] },
  // @ts-expect-error The sender is text.
  { sender: 1 },
  // @ts-expect-error The icons' folder is a URL, as text.
  { socialIconsUrl: new URL("https://cdn.example/icons/") },
  // @ts-expect-error A Starter email needs a name.
  { starterEmails: [{ email: {} }] },
  // @ts-expect-error Only the editor's texts can be replaced.
  { strings: { notAnId: "Hello" } },
  // @ts-expect-error The subject is text.
  { subject: 1 },
];

export const defaultUndoLabel: string = STRINGS["topBar.undo"];
// @ts-expect-error Only known string IDs exist on STRINGS.
export const missingStringId: string = STRINGS["not.a.string"];

export const programmaticApi = (
  editor: MailQuilt,
  shell: MailQuiltShell,
  reactEditor: MailQuiltElement,
  reactShell: MailQuiltShellElement,
  options: ApplyOptions
) => {
  const results: ApplyResult[] = [
    editor.apply(command, options),
    shell.apply(command, options),
    reactEditor.apply(command),
    reactShell.apply(command),
  ];
  const targets: readonly (SelectionTarget | ReactSelectionTarget | null)[] = [
    { blockId: "block-1" },
    { columnId: "column-1" },
    { rowId: "row-1" },
    null,
  ];
  for (const target of targets) {
    editor.select(target);
    shell.select(target);
    reactEditor.select(target);
    reactShell.select(target);
  }
  const selections: (SelectionTarget | null)[] = [
    editor.getSelection(),
    shell.getSelection(),
    reactEditor.getSelection(),
    reactShell.getSelection(),
  ];
  const seen: Operation[][] = [];
  const unsubscribes: (() => void)[] = [
    editor.subscribeOperations((operations) => seen.push([...operations])),
    shell.subscribeOperations((operations) => seen.push([...operations])),
    reactEditor.subscribeOperations((operations) => seen.push([...operations])),
    reactShell.subscribeOperations((operations) => seen.push([...operations])),
  ];
  return { results, seen, selections, unsubscribes };
};

// @ts-expect-error A SelectionTarget names blockId, columnId, or rowId.
export const badSelectionTarget: SelectionTarget = { id: "block-1" };

export const badSelectionReturn = (editor: MailQuilt) => {
  // @ts-expect-error getSelection returns SelectionTarget | null, not a string.
  const wrong: string = editor.getSelection();
  return wrong;
};

export const badOperationMutation = (editor: MailQuilt) =>
  editor.subscribeOperations((operations) => {
    // @ts-expect-error subscribeOperations delivers readonly Operation[].
    operations.pop();
  });

/** Format v5: Custom Blocks, HTML, Table, Background Images, reverseOnPhone & plainText. */
interface PromoCardProps {
  title: string;
  ctaUrl: string;
  accent?: string;
}

const promoCardFieldList: readonly PublicSettingsField[] = [
  { key: "title", label: "Title", required: true, type: "text" },
  { key: "ctaUrl", label: "Link", required: true, type: "url" },
  { key: "accent", label: "Accent", solidOnly: true, type: "color" },
];

const promoCardListItemField: PublicSettingsListItemField = {
  key: "label",
  label: "Label",
  type: "text",
};

const promoCardSelectOption: PublicSettingsSelectOption = {
  label: "Boxed",
  value: "boxed",
};

export const promoCardBlock: CustomBlockDefinition<PromoCardProps> =
  defineCustomBlock<PromoCardProps>({
    check: (props): readonly CustomBlockCheckProblem[] =>
      props.ctaUrl
        ? []
        : [{ code: "no-link", field: "ctaUrl", message: "Add a link." }],
    defaults: { ctaUrl: "https://example.com", title: "Spring roast" },
    fields: promoCardFieldList,
    label: "Promo card",
    renderCanvas: (props, ctx: CustomBlockRenderContext) =>
      `<p style="font-family:${ctx.settings.fontFamily}">${props.title}</p>`,
    renderHtml: (props, ctx: CustomBlockRenderContext) =>
      `<a href="${props.ctaUrl}" style="color:${ctx.style.linkColor ?? "#2563eb"}">${props.title}</a>`,
    renderText: (props) => `${props.title}: ${props.ctaUrl}`,
    type: "promo-card",
    validate: (raw): CustomBlockValidationResult<PromoCardProps> =>
      typeof raw.title === "string" && typeof raw.ctaUrl === "string"
        ? { ok: true, value: { ctaUrl: raw.ctaUrl, title: raw.title } }
        : { ok: false, reason: "Missing title or ctaUrl" },
  });

export const v5HelperReExports = {
  BUILTIN_CUSTOM_BLOCKS,
  EDITOR_BUILTIN_CUSTOM_BLOCKS,
  REACT_BUILTIN_CUSTOM_BLOCKS,
  countdownBlock,
  editorCountdownBlock,
  editorDefineCustomBlock,
  promoCardListItemField,
  promoCardSelectOption,
  reactCountdownBlock,
  reactDefineCustomBlock,
};

export const v5CustomBlocks: readonly (CustomBlockDefinition &
  EditorCustomBlockDefinition &
  ReactCustomBlockDefinition)[] = [promoCardBlock, countdownBlock];

export const v5BackgroundImage: BackgroundImage &
  EditorBackgroundImage &
  ReactBackgroundImage = {
  position: "center" satisfies BackgroundImagePosition,
  repeat: "no-repeat" satisfies BackgroundImageRepeat,
  size: "cover" satisfies BackgroundImageSize,
  url: "https://cdn.example/hero.jpg",
};

export const v5RowAndColumnProps: [RowProps, ColumnProps, EmailSettings] = [
  {
    backgroundColor: "#14161a",
    backgroundImage: v5BackgroundImage,
    reverseOnPhone: true,
    stackOnPhone: true,
  },
  { backgroundImage: v5BackgroundImage },
  {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, sans-serif",
    plainText: "Custom plain text",
    width: 600,
  },
];

export const v5TableCell: TableCell & EditorTableCell & ReactTableCell = {
  align: "right",
  text: "$18",
};

export const v5CountdownProps: [CountdownBlockProps, CountdownStyle] = [
  { style: "pill", targetDate: "2026-12-31T23:59:59Z" },
  "boxed",
];

export const v5Sanitize = (
  rawHtml: string,
  options?: SanitizeEmailHtmlOptions
): string => sanitizeEmailHtml(rawHtml, options);

export const v5EditorAndRenderer = (
  editor: MailQuilt,
  shell: MailQuiltShell
) => {
  editor.customBlocks = v5CustomBlocks;
  shell.customBlocks = v5CustomBlocks;
  editor.allowHtmlBlock = true;
  shell.allowHtmlBlock = false;

  const coreOptions: CreateEditorOptions = {
    customBlocks: v5CustomBlocks,
    document: createEmail(),
  };
  const coreEditor = createEditor(coreOptions);
  const doc = coreEditor.getDocument();

  const renderOptions: RenderEmailOptions = { customBlocks: v5CustomBlocks };
  const textOptions: RenderTextOptions = { customBlocks: v5CustomBlocks };
  const checkOptions: CheckEmailOptions = { customBlocks: v5CustomBlocks };

  const customProblemCode: ProblemCode = "custom-block";
  const sampleProblem: Problem = {
    code: customProblemCode,
    customCode: "no-link",
    message: "Add a link.",
  };

  return {
    checked: checkEmail(doc, checkOptions),
    html: renderEmail(doc, renderOptions),
    sampleProblem,
    text: renderText(doc, textOptions),
  };
};

export const v5ReactProps: [MailQuiltProps, MailQuiltShellProps] = [
  { allowHtmlBlock: true, customBlocks: v5CustomBlocks },
  { allowHtmlBlock: false, customBlocks: v5CustomBlocks },
];

export const badV5Types = [
  // @ts-expect-error allowHtmlBlock must be a boolean, not a string.
  { allowHtmlBlock: "yes" } satisfies MailQuiltProps,
  // @ts-expect-error customBlocks requires CustomBlockDefinition objects.
  { customBlocks: [{ type: "incomplete" }] } satisfies MailQuiltProps,
  {
    // @ts-expect-error BackgroundImage size is "cover" | "contain" | "auto".
    size: "stretch",
    url: "https://cdn.example/hero.jpg",
  } satisfies BackgroundImage,
  {
    // @ts-expect-error TableCell align is "left" | "center" | "right".
    align: "justify",
    text: "Cell",
  } satisfies TableCell,
];

/** 0.8.0: Check Studio (brand, compatibility, checkLinks, checkRules) & built-in locales. */
const brandColor: BrandColor & EditorBrandColor & ReactBrandColor = {
  name: "Brand Blue",
  value: "#2f54eb",
};

const brandConfig: BrandCheckOptions &
  EditorBrandCheckOptions &
  ReactBrandCheckOptions = {
  allowedLinkDomains: ["acme.example"],
  colors: [brandColor, "#ffffff"],
  disallowedWords: ["free money"],
  fonts: ["Arial, Helvetica, sans-serif"],
  maxHtmlKilobytes: 80,
};

const compatibilityConfig: CompatibilityCheckOptions &
  EditorCompatibilityCheckOptions &
  ReactCompatibilityCheckOptions = {
  clients: ["Classic Outlook"],
  features: ["border-radius" satisfies CompatibilityFeature],
};

const linkChecker: LinkChecker & EditorLinkChecker & ReactLinkChecker = async (
  urls,
  options?: { readonly signal?: CheckAbortSignal | undefined }
): Promise<
  readonly (LinkCheckResult & EditorLinkCheckResult & ReactLinkCheckResult)[]
> =>
  await Promise.resolve(
    options?.signal?.aborted
      ? []
      : urls.map((url) => ({ ok: true, status: 200, url }))
  );

const customRule: CheckRule & EditorCheckRule & ReactCheckRule = (
  ctx: CheckRuleContext & EditorCheckRuleContext & ReactCheckRuleContext
): readonly (CustomRuleFinding &
  EditorCustomRuleFinding &
  ReactCustomRuleFinding)[] =>
  ctx.document.settings.preheader
    ? []
    : [
        {
          code: "require-preheader",
          fix: {
            commands: [
              {
                settings: { preheader: "Added by rule" },
                type: "updateEmailSettings",
              },
            ],
            label: "Add preheader",
          } satisfies CheckEmailFix & EditorCheckEmailFix & ReactCheckEmailFix,
          message: "Preheader is required.",
          severity: "problem" satisfies ProblemSeverity &
            EditorProblemSeverity &
            ReactProblemSeverity,
          title: "Missing preheader",
        },
      ];

export const checkStudioTypes = (
  editor: MailQuilt,
  shell: MailQuiltShell,
  finding: BrandFinding & EditorBrandFinding & ReactBrandFinding,
  compat: CompatibilityDetail &
    EditorCompatibilityDetail &
    ReactCompatibilityDetail,
  broken: BrokenLinkDetail & EditorBrokenLinkDetail & ReactBrokenLinkDetail,
  feature: CompatibilityFeature &
    EditorCompatibilityFeature &
    ReactCompatibilityFeature,
  signal: CheckAbortSignal & EditorCheckAbortSignal & ReactCheckAbortSignal,
  problem: Problem & EditorProblem & ReactProblem,
  code: ProblemCode & EditorProblemCode & ReactProblemCode
) => {
  editor.brand = brandConfig;
  editor.compatibility = compatibilityConfig;
  editor.checkLinks = linkChecker;
  editor.checkRules = [customRule];
  shell.brand = brandConfig;
  shell.compatibility = true;
  shell.checkLinks = linkChecker;
  shell.checkRules = [customRule];
  const checked = checkEmail(createEmail(), {
    brand: brandConfig,
    checkLinks: linkChecker,
    compatibility: compatibilityConfig,
    rules: [customRule],
    signal,
  });
  return { broken, checked, code, compat, feature, finding, problem };
};

export const checkStudioReactProps: [MailQuiltProps, MailQuiltShellProps] = [
  {
    brand: brandConfig,
    checkLinks: linkChecker,
    checkRules: [customRule],
    compatibility: compatibilityConfig,
  },
  {
    brand: brandConfig,
    checkLinks: linkChecker,
    checkRules: [customRule],
    compatibility: true,
  },
];

export const builtInLocales = {
  all: { ar, arSubpath, de, en, es, fr, frSubpath, he, heSubpath, ja, ptBR },
  arabic: LOCALES.ar satisfies MailQuiltLocale,
  code: "pt-BR" satisfies LocaleCode,
  codes: LOCALE_CODES,
  french: LOCALES.fr satisfies MailQuiltLocale,
  hebrew: LOCALES.he satisfies MailQuiltLocale,
  resolved: getLocale("fr-CA"),
};

/** 0.9.0: Format v6 Dynamic Emails, Governance, Synced Rows, RTL & Translations. */
const v6Condition: DisplayCondition &
  EditorDisplayCondition &
  ReactDisplayCondition = {
  match: "all",
  rules: [
    {
      field: "plan",
      operator: "equals" satisfies ConditionOperator &
        EditorConditionOperator &
        ReactConditionOperator,
      value: "pro",
    } satisfies ConditionRule & EditorConditionRule & ReactConditionRule,
  ],
};

const v6Loop: RowLoop & EditorRowLoop & ReactRowLoop = {
  collection: "order.items",
  itemAlias: "item",
};

const v6Lock: LockConfig & EditorLockConfig & ReactLockConfig = {
  content: false,
  design: true,
};

const v6Persona: TestPersona & EditorTestPersona & ReactTestPersona = {
  id: "pro",
  name: "Pro VIP",
  values: { first_name: "Maya", plan: "pro" },
};

const v6Syntax: MergeTagSyntax & EditorMergeTagSyntax & ReactMergeTagSyntax =
  "liquid" satisfies BuiltinMergeTagSyntax &
    EditorBuiltinMergeTagSyntax &
    ReactBuiltinMergeTagSyntax;

const v6CustomSyntax: CustomMergeTagSyntax &
  EditorCustomMergeTagSyntax &
  ReactCustomMergeTagSyntax = {
  close: "]]",
  open: "[[",
};

const v6Locale: AvailableLocale & ReactAvailableLocale = {
  code: "ar",
  direction: "rtl" satisfies TextDirection &
    EditorTextDirection &
    ReactTextDirection,
  label: "Arabic",
};

const v6Translation: TranslationVariant &
  EditorTranslationVariant &
  ReactTranslationVariant = {
  blocks: {
    b1: { label: "عرض الطلب" } satisfies BlockTranslationOverride &
      EditorBlockTranslationOverride &
      ReactBlockTranslationOverride,
  },
  direction: "rtl",
  preheader: "ملخص طلبك",
};

const v6SyncedRowHandler = (
  detail: SyncedRowChangeDetail & ReactSyncedRowChangeDetail
): void => {
  detail.syncedRowId.trim();
};

export const v6EditorAndRenderer = (
  editor: MailQuilt,
  shell: MailQuiltShell
) => {
  editor.availableLocales = [v6Locale];
  editor.canLock = true;
  editor.canUnlock = true;
  editor.mergeTagSyntax = v6Syntax;
  editor.onSyncedRowChange = v6SyncedRowHandler;
  editor.personas = [v6Persona];
  shell.availableLocales = [v6Locale];
  shell.canLock = true;
  shell.canUnlock = false;
  shell.mergeTagSyntax = v6CustomSyntax;
  shell.onSyncedRowChange = v6SyncedRowHandler;
  shell.personas = [v6Persona];

  const doc = createEmail();
  const evaluated = evaluateCondition(v6Condition, v6Persona.values);
  const locked = effectiveLock(v6Lock);
  const rtl = isRtlLanguage("ar");
  const resolvedDoc = resolveDocumentLocale(doc, "ar");

  return {
    checked: checkEmail(doc, {
      locale: "ar",
      mergeTagSyntax: v6Syntax,
      persona: v6Persona,
      requireMergeTagFallbacks: true,
    }),
    evaluated,
    exportedHtml: editor.exportHtml({
      locale: "ar",
      mergeTagSyntax: "liquid",
      persona: v6Persona,
    }),
    exportedText: shell.exportText({
      locale: "ar",
      mergeTagSyntax: "liquid",
      persona: v6Persona,
    }),
    html: renderEmail(doc, {
      locale: "ar",
      mergeTagSyntax: v6Syntax,
      persona: v6Persona,
    }),
    locked,
    operators: CONDITION_OPERATORS,
    resolvedDoc,
    rtl,
    syntaxes: BUILTIN_MERGE_TAG_SYNTAXES,
    text: renderText(doc, {
      locale: "ar",
      mergeTagSyntax: v6Syntax,
      persona: v6Persona,
    }),
    v6Loop,
    v6Translation,
  };
};

export const v6ReactProps: [MailQuiltProps, MailQuiltShellProps] = [
  {
    availableLocales: [v6Locale],
    canLock: true,
    canUnlock: true,
    mergeTags: [
      { fallback: "there", group: "Subscriber", label: "First", name: "first" },
    ],
    mergeTagSyntax: v6Syntax,
    onSyncedRowChange: v6SyncedRowHandler,
    personas: [v6Persona],
  },
  {
    availableLocales: [v6Locale],
    canLock: false,
    canUnlock: false,
    mergeTagSyntax: v6CustomSyntax,
    onSyncedRowChange: v6SyncedRowHandler,
    personas: [v6Persona],
  },
];

export const badV6Types = [
  // @ts-expect-error TextDirection is "ltr" | "rtl".
  "ttb" satisfies TextDirection,
  // @ts-expect-error BuiltinMergeTagSyntax only allows handlebars, liquid, jinja, or mailchimp.
  "mustache" satisfies BuiltinMergeTagSyntax,
  // @ts-expect-error canLock must be a boolean.
  { canLock: "yes" } satisfies MailQuiltProps,
];

export const badCheckStudioTypes = [
  // @ts-expect-error compatibility.features only accepts known CompatibilityFeature names.
  { features: ["unknown-feature"] } satisfies CompatibilityCheckOptions,
  // @ts-expect-error ProblemSeverity is "problem" | "advisory".
  "info" satisfies ProblemSeverity,
  // @ts-expect-error LocaleCode only allows shipped locale codes.
  "zh-CN" satisfies LocaleCode,
];

const v7ImportHtml: ImportHtmlHandler = (raw, options): ImportHtmlResult => ({
  document: createEmail(),
  warnings: [
    {
      code: options?.allowHtmlFallback ? "html-fallback" : "dropped-element",
      message: raw.slice(0, 12),
    } satisfies ImportWarningLike,
  ],
});

const v7ImportEmail: ImportEmailHandler = (
  raw,
  options
): ImportEmailResult => ({
  document: createEmail(),
  format: options?.from && options.from !== "auto" ? options.from : "html",
  warnings: [{ code: "html-fallback", message: raw.slice(0, 12) }],
});

export const v7HtmlModeAndImporters = (
  editor: MailQuilt,
  shell: MailQuiltShell
) => {
  const htmlSettings: HtmlEmailSettings = {
    direction: "ltr",
    language: "en",
    mergeTagSyntax: "handlebars",
    preheader: "Preview line",
  };
  const htmlDoc: HtmlDocument = createHtmlEmail({
    html: "<!doctype html><html><body><h1>Hi</h1></body></html>",
    settings: htmlSettings,
  });
  const htmlEditor = createHtmlEditor({ document: htmlDoc });
  htmlEditor.apply({
    html: "<!doctype html><html><body><h1>Updated</h1></body></html>",
    type: "setHtml",
  });
  const blocksDoc: BlocksDocument = createEmail();
  const switched = toHtmlDocument(blocksDoc, "<html><body>Hi</body></html>", {
    keepPreviousBlocks: true,
  });
  const restored = toBlocksDocument(switched);
  const loaded = loadDocument(switched);
  const unionDoc: EmailDocument = htmlDoc;

  editor.allowHtmlMode = true;
  editor.importHtml = v7ImportHtml;
  editor.value = unionDoc;
  shell.allowHtmlMode = true;
  shell.importEmail = v7ImportEmail;
  shell.importHtml = v7ImportHtml;
  shell.value = switched;

  return {
    checked: checkEmail(htmlDoc),
    isBlocks: isBlocksDocument(unionDoc),
    isHtml: isHtmlDocument(unionDoc),
    loaded,
    renderedHtml: renderEmail(htmlDoc),
    renderedText: renderText(htmlDoc),
    restored,
  };
};

export const v7ReactProps: [MailQuiltProps, MailQuiltShellProps] = [
  {
    allowHtmlMode: true,
    importHtml: v7ImportHtml,
    value: createHtmlEmail({ html: "<html><body>Hi</body></html>" }),
  },
  {
    allowHtmlMode: true,
    importEmail: v7ImportEmail,
    importHtml: v7ImportHtml,
    value: createHtmlEmail({ html: "<html><body>Hi</body></html>" }),
  },
];

export const badV7Types = [
  // @ts-expect-error ImportEmailFormat excludes unknown formats.
  "docx" satisfies ImportEmailFormat,
  // @ts-expect-error allowHtmlMode must be a boolean.
  { allowHtmlMode: "yes" } satisfies MailQuiltProps,
];

/** 0.11.0: Multiplayer collaboration, live presence, review comments & richTextPlugins. */
const collabOrigin: ChangeOrigin & EditorChangeOrigin & ReactChangeOrigin =
  "remote";
const collabMeta: ChangeMeta & EditorChangeMeta & ReactChangeMeta = {
  origin: collabOrigin,
};
const collabTarget: PresenceTarget &
  EditorPresenceTarget &
  ReactPresenceTarget = {
  blockId: "b1",
  type: "block",
};
const collabPeer: CollaboratorPresence &
  EditorCollaboratorPresence &
  ReactCollaboratorPresence = {
  color: "#2563eb",
  editing: true,
  mode: "edit",
  name: "Maya Lin",
  target: collabTarget,
  userId: "user-maya",
};
const collabAuthor: CommentAuthor & EditorCommentAuthor & ReactCommentAuthor = {
  color: "#059669",
  id: "user-ada",
  name: "Ada Lovelace",
};
const collabMessage: CommentMessage &
  EditorCommentMessage &
  ReactCommentMessage = {
  author: collabAuthor,
  body: "Tighten the CTA label.",
  createdAt: "2026-12-14T10:00:00Z",
  id: "msg-1",
};
const collabCommentTarget: CommentTarget &
  EditorCommentTarget &
  ReactCommentTarget = {
  blockId: "b1",
  type: "block",
};
const collabThread: CommentThread & EditorCommentThread & ReactCommentThread = {
  id: "thread-1",
  messages: [collabMessage],
  resolved: false,
  target: collabCommentTarget,
};
const collabRichTextProvider: RichTextPluginProvider &
  ReactRichTextPluginProvider = (
  ctx: RichTextPluginContext & ReactRichTextPluginContext
): RichTextCollaborationBinding & ReactRichTextCollaborationBinding => ({
  destroy: () => {
    ctx.blockId.trim();
  },
  managesRemoteSync: true,
  plugins: [],
});

export const v11Collaboration = (editor: MailQuilt, shell: MailQuiltShell) => {
  const coreEditor = createEditor({ document: createEmail() });
  const opsOptions: ValidateOperationsOptions = {
    customBlocks: BUILTIN_CUSTOM_BLOCKS,
  };
  const loadedOps: LoadOperationsResult = loadOperations([], opsOptions);
  const loadedHtmlOps: LoadHtmlOperationsResult = loadHtmlOperations([]);
  const validatedSingle = validateOperation(
    {
      emailSettings: true,
      previousProps: {
        backgroundColor: "#f4f4f4",
        fontFamily: "Arial, Helvetica, sans-serif",
        width: 600,
      },
      props: {
        backgroundColor: "#f4f4f4",
        fontFamily: "Arial, Helvetica, sans-serif",
        width: 640,
      },
      type: "setProps",
    },
    opsOptions
  );
  const coreRemoteResult: ApplyRemoteResult &
    EditorApplyRemoteResult &
    ReactApplyRemoteResult = coreEditor.applyRemote(
    loadedOps.ok ? loadedOps.operations : []
  );
  const coreUnsub = coreEditor.subscribe((_ops, meta: ChangeMeta) => {
    const origin: ChangeOrigin = meta.origin;
    void origin;
  });

  editor.presence = [collabPeer];
  editor.comments = [collabThread];
  editor.currentUser = collabAuthor;
  editor.richTextPlugins = collabRichTextProvider;
  editor.onCreateComment = (
    input: CreateCommentInput & ReactCreateCommentInput
  ) => {
    input.body.trim();
  };
  editor.onReplyComment = (
    input: ReplyCommentInput & ReactReplyCommentInput
  ) => {
    input.threadId.trim();
  };
  editor.onResolveComment = (
    input: ResolveCommentInput & ReactResolveCommentInput
  ) => {
    void input.resolved;
  };
  editor.onDeleteComment = (
    input: DeleteCommentInput & ReactDeleteCommentInput
  ) => {
    void input.messageId;
  };
  editor.setPresence("user-sam", {
    color: "#7c3aed",
    name: "Sam",
    target: { type: "email" },
  });
  editor.setPresence("user-sam", null);
  editor.clearPresence();
  editor.addEventListener("mq-presence", (event: MailQuiltPresenceEvent) => {
    const state: LocalPresenceState & ReactLocalPresenceState = event.detail;
    void state.mode;
  });

  const editorRemote = editor.applyRemote([]);
  const shellRemote = shell.applyRemote([]);
  shell.setPresence("user-sam", { color: "#7c3aed", name: "Sam" });
  shell.clearPresence();
  const editorStop = editor.subscribeOperations((_ops, meta) => {
    void meta.origin;
  });
  const shellStop = shell.subscribeOperations((_ops, meta) => {
    void meta.origin;
  });

  const refusalCode: RemoteRefusalCode &
    EditorRemoteRefusalCode &
    ReactRemoteRefusalCode = "conflict";

  return {
    collabMeta,
    coreRemoteResult,
    coreUnsub,
    editorRemote,
    editorStop,
    loadedHtmlOps,
    refusalCode,
    shellRemote,
    shellStop,
    validatedSingle,
  };
};

export const v11ReactProps: [MailQuiltProps, MailQuiltShellProps] = [
  {
    comments: [collabThread],
    currentUser: collabAuthor,
    onCreateComment: (input) => {
      void input.target;
    },
    onDeleteComment: (input) => {
      void input.threadId;
    },
    onPresenceChange: (state: ReactLocalPresenceState) => {
      void state.editing;
    },
    onReplyComment: (input) => {
      void input.body;
    },
    onResolveComment: (input) => {
      void input.resolved;
    },
    presence: [collabPeer],
    richTextPlugins: collabRichTextProvider,
  },
  {
    comments: [collabThread],
    currentUser: collabAuthor,
    onPresenceChange: (state: ReactLocalPresenceState) => {
      void state.target;
    },
    presence: [collabPeer],
    richTextPlugins: collabRichTextProvider,
  },
];

export const v11PresenceEventType = (event: ReactMailQuiltPresenceEvent) =>
  event.detail.target;

export const badV11Types = [
  // @ts-expect-error ChangeOrigin only allows local, undo, redo, or remote.
  "server" satisfies ChangeOrigin,
  // @ts-expect-error CommentTarget only allows email, row, or block.
  { columnId: "c1", type: "column" } satisfies CommentTarget,
  // @ts-expect-error presence expects CollaboratorPresence[].
  { presence: "maya" } satisfies MailQuiltProps,
];
