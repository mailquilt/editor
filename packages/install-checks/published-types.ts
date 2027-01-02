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
  isEventInsideEditor,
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
  DynamicCapabilities,
  EditorAiClient,
  EditorAiDiffEntry,
  EditorAiDiffPlan,
  EditorAiRewriteAction,
  EditorAiTextDiffSegment,
  EmailField,
  HostAppProperties,
  ImagePickerContext,
  ImagePickerResult,
  ImportHtmlHandler,
  ImportHtmlResult,
  ImportWarningLike,
  LinkChecker as EditorLinkChecker,
  LinkCheckResult as EditorLinkCheckResult,
  LocalPresenceState,
  LockConfig as EditorLockConfig,
  MailquiltEditor,
  MailquiltChangeEvent,
  MailquiltChrome,
  MailquiltErrorEvent,
  MailquiltPresenceEvent,
  MailquiltPreset,
  MailquiltShell,
  MailquiltTheme,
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
  it as itLocale,
  ja,
  ko,
  LOCALE_CODES,
  LOCALES,
  mergeStrings,
  nl,
  pl,
  ptBR,
  sv,
  tr,
  zhCN,
  zhTW,
} from "@mailquilt/editor/locales";
import type { LocaleCode, MailquiltLocale } from "@mailquilt/editor/locales";
import { ar as arSubpath } from "@mailquilt/editor/locales/ar";
import { fr as frSubpath } from "@mailquilt/editor/locales/fr";
import { he as heSubpath } from "@mailquilt/editor/locales/he";
import { it as itSubpath } from "@mailquilt/editor/locales/it";
import { ko as koSubpath } from "@mailquilt/editor/locales/ko";
import { nl as nlSubpath } from "@mailquilt/editor/locales/nl";
import { pl as plSubpath } from "@mailquilt/editor/locales/pl";
import { sv as svSubpath } from "@mailquilt/editor/locales/sv";
import { tr as trSubpath } from "@mailquilt/editor/locales/tr";
import { zhCN as zhCNSubpath } from "@mailquilt/editor/locales/zh-cn";
import { zhTW as zhTWSubpath } from "@mailquilt/editor/locales/zh-tw";
import { STRINGS } from "@mailquilt/editor/strings";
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

export const changedRows = ({ detail }: MailquiltChangeEvent) =>
  detail.document.kind === "html" ? 0 : detail.document.rows.length;

export const reason = ({ detail }: MailquiltErrorEvent) => detail.reason;

// A type that fell back to `any` would make this line pass, and the build fail.
// @ts-expect-error An email isn't a number.
export const notANumber: number = ({} as MailquiltChangeEvent).detail.document;

// The same for core's second entry, which the editor and renderer import from.
// @ts-expect-error A link check gives a boolean, not text.
export const notText: string = isAllowedLinkHref("https://example.com");

export const themes: readonly MailquiltTheme[] = ["auto", "dark", "light"];

export const chromeAndModes: [
  MailquiltChrome,
  MailquiltPreset,
  readonly Mode[],
  HostAppProperties,
] = [
  "floating",
  "simple",
  ["edit", "check"],
  {
    blocks: ["heading", "text", "button"],
    hideEmailStyle: true,
    hideLocaleSwitcher: true,
    modes: ["edit", "check"],
  },
];

// @ts-expect-error Style Mode was removed; only "edit" and "check" are valid Modes.
export const removedStyleMode: Mode = "style";

// @ts-expect-error The preset is simple or studio.
export const unknownPreset: MailquiltPreset = "minimal";

// @ts-expect-error The theme is light, dark or auto.
export const unknownTheme: MailquiltTheme = "blue";

/** A Host app's upload, which both elements take. */
const uploadImage = async (file: File, { signal }: { signal: AbortSignal }) => {
  const response = await fetch("/uploads", {
    body: file,
    method: "PUT",
    signal,
  });
  return { url: response.url };
};

export const giveUploadImage = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
  editor.uploadImage = uploadImage;
  shell.uploadImage = uploadImage;
};

export const bareUrl: HostAppProperties = {
  // @ts-expect-error The URL comes in an object, so fields can be added later.
  uploadImage: () => Promise.resolve("https://cdn.example/photo.png"),
};

/** Host-supplied Media Library provider and pickImage override. */
const mediaItem: MediaItem = {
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

const media: MediaLibraryProvider = {
  list: async (query: MediaListQuery) => {
    const result: MediaListResult = {
      folders: ["Campaigns", "Logos"],
      items: query.signal.aborted ? [] : [mediaItem],
      nextCursor: null,
    };
    return await Promise.resolve(result);
  },
};

const pickImage = async (
  context: ImagePickerContext
): Promise<ImagePickerResult | null> => {
  if (context.signal.aborted) {
    return null;
  }
  return await Promise.resolve({
    alt: context.kind === "video-thumbnail" ? "Video cover" : "Hero",
    url: context.currentSrc ?? "https://cdn.example/picked.png",
  });
};

export const giveMediaAndPickImage = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
  editor.media = media;
  shell.media = media;
  editor.pickImage = pickImage;
  shell.pickImage = pickImage;
};

export const badMediaProps: HostAppProperties[] = [
  // @ts-expect-error MediaLibraryProvider requires a list() method.
  { media: {} },
  // @ts-expect-error pickImage resolves to { url, alt? } | null | undefined, not a bare URL.
  { pickImage: () => Promise.resolve("https://cdn.example/photo.png") },
];

/** Structural AI client accepted by both elements. */
const aiClient: EditorAiClient = {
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
  entry: EditorAiDiffEntry,
  plan: EditorAiDiffPlan,
  action: EditorAiRewriteAction,
  segment: EditorAiTextDiffSegment
) => ({ action, entry, plan, segment });

export const giveAi = (editor: MailquiltEditor, shell: MailquiltShell) => {
  editor.ai = aiClient;
  shell.ai = aiClient;
};

export const badAiProp: HostAppProperties = {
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

export const sendTestHostApp: HostAppProperties = { sendTest };

/** A Host app's Save Row handler, sync or async, on both elements. */
const saveRow = async (savedRow: SavedRow) => {
  await fetch("/saved-rows", {
    body: JSON.stringify(savedRow),
    method: "POST",
  });
};

export const giveSaveRow = (editor: MailquiltEditor, shell: MailquiltShell) => {
  editor.saveRow = saveRow;
  shell.saveRow = saveRow;
};

export const badSaveRowProp: HostAppProperties = {
  // @ts-expect-error saveRow receives a SavedRow, not a string.
  saveRow: (name: string) => name,
};

/** A Host app's Merge Tags, with and without a label. */
const mergeTags = [
  { label: "First name", name: "first_name" },
  { name: "company" },
] as const;

export const giveMergeTags = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
  editor.mergeTags = mergeTags;
  shell.mergeTags = mergeTags;
};

export const unnamedTag: HostAppProperties = {
  // @ts-expect-error A tag needs the name that goes between its braces.
  mergeTags: [{ label: "First name" }],
};

/** JSON from a database is `unknown` until the renderer has checked it. */
export const htmlFor = (saved: unknown): Promise<string> => renderEmail(saved);

export const emptyAndOptionalHostApp: HostAppProperties = {
  mergeTags: [
    {
      label: undefined,
      name: "first_name",
      sample: undefined,
      unsubscribe: undefined,
    },
  ],
  strings: { "topBar.undo": undefined },
};

export const giveNullValue = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
  editor.value = null;
  shell.value = null;
};

export const checkEmailOptionalUnsubscribe = (saved: unknown) =>
  checkEmail(saved, {
    mergeTags: [{ name: "unsubscribe_url", unsubscribe: undefined }],
  });

/** The rest of the Host app's properties, each of a type that isn't `any`. */
export const hostAppProps: HostAppProperties = {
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
};

export const wrongHostAppProps: HostAppProperties[] = [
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
  editor: MailquiltEditor,
  shell: MailquiltShell,
  options: ApplyOptions
) => {
  const results: ApplyResult[] = [
    editor.apply(command, options),
    shell.apply(command, options),
  ];
  const targets: readonly (SelectionTarget | null)[] = [
    { blockId: "block-1" },
    { columnId: "column-1" },
    { rowId: "row-1" },
    null,
  ];
  for (const target of targets) {
    editor.select(target);
    shell.select(target);
  }
  const selections: (SelectionTarget | null)[] = [
    editor.getSelection(),
    shell.getSelection(),
  ];
  const seen: Operation[][] = [];
  const unsubscribes: (() => void)[] = [
    editor.subscribeOperations((operations) => seen.push([...operations])),
    shell.subscribeOperations((operations) => seen.push([...operations])),
  ];
  return { results, seen, selections, unsubscribes };
};

// @ts-expect-error A SelectionTarget names blockId, columnId, or rowId.
export const badSelectionTarget: SelectionTarget = { id: "block-1" };

export const badSelectionReturn = (editor: MailquiltEditor) => {
  // @ts-expect-error getSelection returns SelectionTarget | null, not a string.
  const wrong: string = editor.getSelection();
  return wrong;
};

export const badOperationMutation = (editor: MailquiltEditor) =>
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
  countdownBlock,
  editorCountdownBlock,
  editorDefineCustomBlock,
  promoCardListItemField,
  promoCardSelectOption,
};

export const v5CustomBlocks: readonly (CustomBlockDefinition &
  EditorCustomBlockDefinition)[] = [promoCardBlock, countdownBlock];

export const v5BackgroundImage: BackgroundImage & EditorBackgroundImage = {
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

export const v5TableCell: TableCell & EditorTableCell = {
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
  editor: MailquiltEditor,
  shell: MailquiltShell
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

export const badV5Types = [
  // @ts-expect-error allowHtmlBlock must be a boolean, not a string.
  { allowHtmlBlock: "yes" } satisfies HostAppProperties,
  // @ts-expect-error customBlocks requires CustomBlockDefinition objects.
  { customBlocks: [{ type: "incomplete" }] } satisfies HostAppProperties,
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
const brandColor: BrandColor & EditorBrandColor = {
  name: "Brand Blue",
  value: "#2f54eb",
};

const brandConfig: BrandCheckOptions & EditorBrandCheckOptions = {
  allowedLinkDomains: ["acme.example"],
  colors: [brandColor, "#ffffff"],
  disallowedWords: ["free money"],
  fonts: ["Arial, Helvetica, sans-serif"],
  maxHtmlKilobytes: 80,
};

const compatibilityConfig: CompatibilityCheckOptions &
  EditorCompatibilityCheckOptions = {
  clients: ["Classic Outlook"],
  features: ["border-radius" satisfies CompatibilityFeature],
};

const linkChecker: LinkChecker & EditorLinkChecker = async (
  urls,
  options?: { readonly signal?: CheckAbortSignal | undefined }
): Promise<readonly (LinkCheckResult & EditorLinkCheckResult)[]> =>
  await Promise.resolve(
    options?.signal?.aborted
      ? []
      : urls.map((url) => ({ ok: true, status: 200, url }))
  );

const customRule: CheckRule & EditorCheckRule = (
  ctx: CheckRuleContext & EditorCheckRuleContext
): readonly (CustomRuleFinding & EditorCustomRuleFinding)[] =>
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
          } satisfies CheckEmailFix & EditorCheckEmailFix,
          message: "Preheader is required.",
          severity: "problem" satisfies ProblemSeverity & EditorProblemSeverity,
          title: "Missing preheader",
        },
      ];

export const checkStudioTypes = (
  editor: MailquiltEditor,
  shell: MailquiltShell,
  finding: BrandFinding & EditorBrandFinding,
  compat: CompatibilityDetail & EditorCompatibilityDetail,
  broken: BrokenLinkDetail & EditorBrokenLinkDetail,
  feature: CompatibilityFeature & EditorCompatibilityFeature,
  signal: CheckAbortSignal & EditorCheckAbortSignal,
  problem: Problem & EditorProblem,
  code: ProblemCode & EditorProblemCode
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

export const builtInLocales = {
  all: {
    ar,
    arSubpath,
    de,
    en,
    es,
    fr,
    frSubpath,
    he,
    heSubpath,
    itLocale,
    itSubpath,
    ja,
    ko,
    koSubpath,
    nl,
    nlSubpath,
    pl,
    plSubpath,
    ptBR,
    sv,
    svSubpath,
    tr,
    trSubpath,
    zhCN,
    zhCNSubpath,
    zhTW,
    zhTWSubpath,
  },
  arabic: LOCALES.ar satisfies MailquiltLocale,
  code: "pt-BR" satisfies LocaleCode,
  codes: LOCALE_CODES,
  french: LOCALES.fr satisfies MailquiltLocale,
  hebrew: LOCALES.he satisfies MailquiltLocale,
  merged: mergeStrings("zh-Hans", { "check.title": "检查邮件" }),
  mergedFromObj: mergeStrings(pl, { "topBar.undo": "Cofnij zmianę" }),
  polish: LOCALES.pl satisfies MailquiltLocale,
  resolved: getLocale("fr-CA"),
  zhCode: "zh-CN" satisfies LocaleCode,
};

/** 0.9.0: Format v6 Dynamic Emails, Governance, Synced Rows, RTL & Translations. */
const v6Condition: DisplayCondition & EditorDisplayCondition = {
  match: "all",
  rules: [
    {
      field: "plan",
      operator: "equals" satisfies ConditionOperator & EditorConditionOperator,
      value: "pro",
    } satisfies ConditionRule & EditorConditionRule,
  ],
};

const v6Loop: RowLoop & EditorRowLoop = {
  collection: "order.items",
  itemAlias: "item",
};

const v6Lock: LockConfig & EditorLockConfig = {
  content: false,
  design: true,
};

const v6Persona: TestPersona & EditorTestPersona = {
  id: "pro",
  name: "Pro VIP",
  values: { first_name: "Maya", plan: "pro" },
};

const v6Syntax: MergeTagSyntax & EditorMergeTagSyntax =
  "liquid" satisfies BuiltinMergeTagSyntax & EditorBuiltinMergeTagSyntax;

const v6CustomSyntax: CustomMergeTagSyntax & EditorCustomMergeTagSyntax = {
  close: "]]",
  open: "[[",
};

const v6Locale: AvailableLocale = {
  code: "ar",
  direction: "rtl" satisfies TextDirection & EditorTextDirection,
  isDefault: false,
  label: "Arabic",
};

const v6Translation: TranslationVariant & EditorTranslationVariant = {
  blocks: {
    b1: { label: "عرض الطلب" } satisfies BlockTranslationOverride &
      EditorBlockTranslationOverride,
  },
  direction: "rtl",
  preheader: "ملخص طلبك",
};

const v6SyncedRowHandler = (detail: SyncedRowChangeDetail): void => {
  detail.syncedRowId.trim();
};

export const v6EditorAndRenderer = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
  editor.availableLocales = [v6Locale];
  editor.canLock = true;
  editor.canUnlock = true;
  editor.hideLocaleSwitcher = false;
  editor.mergeTagSyntax = v6Syntax;
  editor.updateSyncedRow = v6SyncedRowHandler;
  editor.personas = [v6Persona];
  editor.requireMergeTagFallbacks = true;
  shell.availableLocales = [v6Locale];
  shell.canLock = true;
  shell.canUnlock = false;
  shell.hideLocaleSwitcher = true;
  editor.locale = "fr";
  editor.locale = undefined;
  shell.locale = "ar";
  shell.locale = undefined;
  shell.mergeTagSyntax = v6CustomSyntax;
  shell.updateSyncedRow = v6SyncedRowHandler;
  shell.personas = [v6Persona];
  shell.requireMergeTagFallbacks = true;

  const doc = createEmail();
  const evaluated = evaluateCondition(v6Condition, v6Persona.values);
  const locked = effectiveLock(v6Lock);
  const rtl = isRtlLanguage("ar");
  const resolvedDoc = resolveDocumentLocale(doc, "ar");

  return {
    baseHtml: editor.exportHtml({ locale: null }),
    baseShellHtml: shell.exportHtml({ locale: null }),
    baseShellText: shell.exportText({ locale: null }),
    baseText: editor.exportText({ locale: null }),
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

export const badV6Types = [
  // @ts-expect-error TextDirection is "ltr" | "rtl".
  "ttb" satisfies TextDirection,
  // @ts-expect-error BuiltinMergeTagSyntax only allows handlebars, liquid, jinja, or mailchimp.
  "mustache" satisfies BuiltinMergeTagSyntax,
  // @ts-expect-error canLock must be a boolean.
  { canLock: "yes" } satisfies HostAppProperties,
];

export const badCheckStudioTypes = [
  // @ts-expect-error compatibility.features only accepts known CompatibilityFeature names.
  { features: ["unknown-feature"] } satisfies CompatibilityCheckOptions,
  // @ts-expect-error ProblemSeverity is "problem" | "advisory".
  "info" satisfies ProblemSeverity,
  // @ts-expect-error LocaleCode only allows shipped locale codes.
  "tlh" satisfies LocaleCode,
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

export const v7HtmlModeAndImporters = (
  editor: MailquiltEditor,
  shell: MailquiltShell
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

export const badV7Types = [
  // @ts-expect-error allowHtmlMode must be a boolean.
  { allowHtmlMode: "yes" } satisfies HostAppProperties,
];

/** 0.11.0: Multiplayer collaboration, live presence, review comments & richTextPlugins. */
const collabOrigin: ChangeOrigin & EditorChangeOrigin = "remote";
const collabMeta: ChangeMeta & EditorChangeMeta = {
  origin: collabOrigin,
};
const collabTarget: PresenceTarget & EditorPresenceTarget = {
  blockId: "b1",
  type: "block",
};
const collabPeer: CollaboratorPresence & EditorCollaboratorPresence = {
  color: "#2563eb",
  editing: true,
  mode: "edit",
  name: "Maya Lin",
  target: collabTarget,
  userId: "user-maya",
};
const collabAuthor: CommentAuthor & EditorCommentAuthor = {
  color: "#059669",
  id: "user-ada",
  name: "Ada Lovelace",
};
const collabMessage: CommentMessage & EditorCommentMessage = {
  author: collabAuthor,
  body: "Tighten the CTA label.",
  createdAt: "2026-12-14T10:00:00Z",
  id: "msg-1",
};
const collabCommentTarget: CommentTarget & EditorCommentTarget = {
  blockId: "b1",
  type: "block",
};
const collabThread: CommentThread & EditorCommentThread = {
  id: "thread-1",
  messages: [collabMessage],
  resolved: false,
  target: collabCommentTarget,
};
const collabRichTextProvider: RichTextPluginProvider = (
  ctx: RichTextPluginContext
): RichTextCollaborationBinding => ({
  destroy: () => {
    ctx.blockId.trim();
  },
  managesRemoteSync: true,
  plugins: [],
});

export const v11Collaboration = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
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
  const coreRemoteResult: ApplyRemoteResult & EditorApplyRemoteResult =
    coreEditor.applyRemote(loadedOps.ok ? loadedOps.operations : []);
  const coreUnsub = coreEditor.subscribe((_ops, meta: ChangeMeta) => {
    const origin: ChangeOrigin = meta.origin;
    void origin;
  });

  editor.presence = [collabPeer];
  editor.comments = [collabThread];
  editor.currentUser = collabAuthor;
  editor.richTextPlugins = collabRichTextProvider;
  editor.createComment = (input: CreateCommentInput) => {
    input.body.trim();
  };
  editor.replyToComment = (input: ReplyCommentInput) => {
    input.threadId.trim();
  };
  editor.resolveComment = (input: ResolveCommentInput) => {
    void input.resolved;
  };
  editor.deleteComment = (input: DeleteCommentInput) => {
    void input.messageId;
  };
  editor.setPresence("user-sam", {
    color: "#7c3aed",
    name: "Sam",
    target: { type: "email" },
  });
  editor.setPresence("user-sam", null);
  editor.clearPresence();
  editor.addEventListener("mq-presence", (event: MailquiltPresenceEvent) => {
    const state: LocalPresenceState = event.detail;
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

  const refusalCode: RemoteRefusalCode & EditorRemoteRefusalCode = "conflict";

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

export const badV11Types = [
  // @ts-expect-error ChangeOrigin only allows local, undo, redo, or remote.
  "server" satisfies ChangeOrigin,
  // @ts-expect-error CommentTarget only allows email, row, or block.
  { columnId: "c1", type: "column" } satisfies CommentTarget,
  // @ts-expect-error presence expects CollaboratorPresence[].
  { presence: "maya" } satisfies HostAppProperties,
];

/** Host-owned envelope & Shadow DOM embedding helpers (#661). */
export const hostEnvelopeAndEmbeddingTypes = (
  editor: MailquiltEditor,
  shell: MailquiltShell,
  event: Event
) => {
  const fields: readonly EmailField[] = [
    "preheader",
    "language",
    "direction",
    "width",
  ];
  editor.preheader = "Spring launch preview";
  shell.preheader = "Spring launch preview";
  editor.hideEmailFields = fields;
  shell.hideEmailFields = fields;
  const inside: boolean = isEventInsideEditor(event);
  const first: boolean = editor.focusFirst();
  const last: boolean = editor.focusLast();
  const shellFirst: boolean = shell.focusFirst();
  const shellLast: boolean = shell.focusLast();
  return { first, inside, last, shellFirst, shellLast };
};

/** Dynamic capability gates and custom ESP dialect hooks (#660). */
export const dynamicCapabilitiesAndDialectTypes = (
  editor: MailquiltEditor,
  shell: MailquiltShell
) => {
  const dialect: CustomMergeTagSyntax & EditorCustomMergeTagSyntax = {
    close: "}",
    formatCondition: (condition) =>
      condition.rules.some((rule) => rule.operator === "contains")
        ? undefined
        : { close: "</#if>", open: "<#if ok>" },
    formatLoop: (loop) => ({
      close: "</#list>",
      open: `<#list ${loop.collection} as ${loop.itemAlias}>`,
    }),
    formatMergeTag: (name, fallback) =>
      fallback === undefined ? `\${${name}}` : `\${${name}!"${fallback}"}`,
    open: "${",
  };
  const capabilities: DynamicCapabilities = {
    conditions: ["exists", "notExists"],
    loops: false,
  };
  editor.dynamic = capabilities;
  shell.dynamic = { conditions: false, loops: true };
  editor.mergeTagSyntax = dialect;
  shell.mergeTagSyntax = dialect;
  return { capabilities, dialect };
};

export const badDynamicCapabilitiesTypes = [
  // @ts-expect-error dynamic.conditions only accepts boolean or ConditionOperator[].
  { dynamic: { conditions: ["invalidOp"] } } satisfies HostAppProperties,
  // @ts-expect-error dynamic.loops must be a boolean or undefined.
  { dynamic: { loops: "yes" } } satisfies HostAppProperties,
];

export const badHostEnvelopeTypes = [
  // @ts-expect-error EmailField only allows preheader, language, direction, or width.
  "subject" satisfies EmailField,
  // @ts-expect-error preheader must be a string or undefined.
  { preheader: 123 } satisfies HostAppProperties,
  // @ts-expect-error hideEmailFields only accepts EmailField names.
  { hideEmailFields: ["subject"] } satisfies HostAppProperties,
];
