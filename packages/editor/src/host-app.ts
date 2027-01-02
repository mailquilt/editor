import type {
  BlocksDocument,
  BlockType,
  CollaboratorPresence,
  CommentAuthor,
  CommentThread,
  ConditionOperator,
  CustomBlockDefinition,
  MergeTagSyntax,
  Row,
  TestPersona,
  TextDirection,
} from "@mailquilt/core";
import type {
  BrandCheckOptions,
  CheckRule,
  CompatibilityCheckOptions,
  LinkChecker,
} from "@mailquilt/renderer";

import type { EditorAiClient } from "./ai-types.js";
import type {
  CreateCommentInput,
  DeleteCommentInput,
  ReplyCommentInput,
  ResolveCommentInput,
  RichTextPluginProvider,
} from "./collaboration.js";
import type {
  ImagePickerContext,
  ImagePickerResult,
  MediaLibraryProvider,
} from "./media-library.js";
import type { SavedRow } from "./saved-rows.js";
import type { StarterEmail } from "./starter-emails.js";
import type { MailquiltStrings } from "./strings.js";
import type { MailquiltPreset } from "./theme.js";
import type { Mode } from "./top-bar.js";
import type { HostFont } from "./web-fonts.js";

/** Entry accepted by `blocks`: any built-in `BlockType` or `"custom:<customType>"`. */
export type AllowedBlockEntry = BlockType | `custom:${string}`;

/** Email Inspector or HTML settings field that a Host app can hide via `hideEmailFields`. */
export type EmailField = "direction" | "language" | "preheader" | "width";

/**
 * Capability gates controlling which dynamic-email creation controls and
 * Display Condition operators the Right Inspector offers.
 * Already-saved conditions and loops always remain visible and removable.
 */
export interface DynamicCapabilities {
  /**
   * Controls Display Condition creation and allowed operators:
   * - `undefined`: default (`personas !== undefined || mergeTagSyntax !== undefined`, all 8 operators)
   * - `true`: enable all 8 operators
   * - `false` or `[]`: hide creation UI while keeping saved conditions visible and removable
   * - `readonly ConditionOperator[]`: allowlist of valid operators (deduplicated; invalid-only disables creation)
   */
  readonly conditions?: boolean | readonly ConditionOperator[] | undefined;
  /**
   * Controls Repeating Row Loop creation:
   * - `undefined`: default (`personas !== undefined || mergeTagSyntax !== undefined`)
   * - `true`: enable loop creation UI
   * - `false`: hide creation UI while keeping saved loops visible and removable
   */
  readonly loops?: boolean | undefined;
}

/** One translation locale offered by the Host app's locale switcher. */
export interface AvailableLocale {
  /** BCP-47 locale code stored in `document.translations` (e.g. `"ar"`, `"fr"`). */
  readonly code: string;
  /** Human-readable label shown in the topbar Locale switcher (e.g. `"Arabic"`). */
  readonly label: string;
  /** Optional text direction (`"ltr"` or `"rtl"`). Inferred from `code` when omitted. */
  readonly direction?: TextDirection | undefined;
  /** Marks this locale as the primary/base document locale instead of a translation. */
  readonly isDefault?: boolean | undefined;
}

/** Payload passed to `updateSyncedRow` when "Update all" is clicked on a Synced Row. */
export interface SyncedRowChangeDetail {
  readonly syncedRowId: string;
  readonly row: Row;
  readonly version: number;
}

/** One non-fatal warning produced while converting HTML into Blocks. */
export interface ImportWarningLike {
  readonly code: string;
  readonly message: string;
  readonly path?: string | undefined;
}

/** Result returned by `importHtml` when converting an `HtmlDocument` into Blocks. */
export type ImportHtmlResult =
  | BlocksDocument
  | {
      readonly document: BlocksDocument;
      readonly warnings?: readonly ImportWarningLike[] | undefined;
    };

/** Host-supplied HTML → Blocks converter (e.g. `importHtml` from `@mailquilt/importers`). */
export type ImportHtmlHandler = (
  html: string,
  options?: { readonly allowHtmlFallback?: boolean | undefined }
) => ImportHtmlResult | Promise<ImportHtmlResult>;

/**
 * What the Host app gives the editor, which it can't do itself, such as storing
 * images. Each is a property of `<mailquilt-editor>`, which `<mailquilt-shell>`
 * forwards directly.
 */
export interface HostAppProperties {
  /**
   * Optional BYO AI client (such as `createAiClient(adapter)` from
   * `@mailquilt/ai`) enabling the AI Composer drawer, Visual Canvas Diffs,
   * Inline Text Rewrite, and 1-Click Check Auto-Fix. When unset, zero AI UI is
   * rendered anywhere in the editor.
   */
  ai?: EditorAiClient | undefined;
  /**
   * Whether the HTML Block is offered in the Add panel, empty-column picker,
   * and `/` slash menu. Defaults to `false`. Already-saved HTML Blocks still
   * render their sanitized preview read-only when `false`.
   */
  allowHtmlBlock?: boolean | undefined;
  /**
   * Enables Full HTML Mode (`HtmlDocument` editing with a lazy-loaded HTML code
   * editor + live sandboxed preview and safe `Blocks ↔ HTML` switching). Defaults
   * to `false` (zero extra chrome and zero code-editor bundle weight).
   */
  allowHtmlMode?: boolean | undefined;
  /**
   * Optional list of translation locales offered in the topbar Locale switcher.
   * When omitted (and the document has no `translations`), zero translation UI
   * is rendered.
   */
  availableLocales?: readonly AvailableLocale[] | undefined;
  /**
   * Block types offered in the left rail, Add panel and insert picker. Accepts
   * built-in `BlockType` names as well as `"custom:<type>"` entries to promote
   * registered Custom Blocks directly into the left rail and control ordering.
   * Without it, all built-in Block types (except `html` unless `allowHtmlBlock`
   * is true) are offered.
   */
  blocks?: readonly AllowedBlockEntry[] | undefined;
  /**
   * Optional Brand Check guardrails (approved colors, approved fonts,
   * disallowed words, allowed link domains, and optional HTML size cap) run in
   * Check Mode with 1-click undoable fixes. Renders zero Brand UI when unset.
   */
  brand?: BrandCheckOptions | undefined;
  /**
   * When `true`, shows the 3-way Protection (`Open | Design | All`) lock control
   * in the Right Inspector for Rows and Blocks. Defaults to `false`.
   */
  canLock?: boolean | undefined;
  /**
   * When `true`, allows editing and unlocking locked Rows and Blocks (threads
   * `bypassLocks: true` into `editor.apply()`). Defaults to `false`.
   */
  canUnlock?: boolean | undefined;
  /**
   * Optional async broken-link validator run on demand from Check Mode's
   * "Check links" button. Mailquilt never makes network requests on its own.
   * Renders zero link-check UI when unset.
   */
  checkLinks?: LinkChecker | undefined;
  /**
   * Optional sync or async custom host rules evaluated in Check Mode alongside
   * built-in checks. Supports optional 1-click undoable fixes.
   */
  checkRules?: readonly CheckRule[] | undefined;
  /**
   * Optional host-owned threaded review comments anchored to Email, Row, or
   * Block IDs. Never serialized into `EmailDocument` JSON. When unset (and no
   * `createComment` handler is passed), zero comment UI is rendered.
   */
  comments?: readonly CommentThread[] | undefined;
  /**
   * Controls Can I email HTML/CSS compatibility advisories ("Client notes") in
   * Check Mode. Defaults to `true` in Check Mode; pass `false` to disable or an
   * options object to filter clients/features.
   */
  compatibility?: boolean | CompatibilityCheckOptions | undefined;
  /**
   * Current signed-in user for comment attribution, delete permissions, and
   * filtering self out of the peer presence stack.
   */
  currentUser?: CommentAuthor | undefined;
  /**
   * Host-registered Custom Block definitions, merged over
   * `BUILTIN_CUSTOM_BLOCKS` (so `countdown` works out of the box and can also
   * be overridden by passing a custom `"countdown"` definition).
   */
  customBlocks?: readonly CustomBlockDefinition[] | undefined;
  /**
   * Optional capability gates restricting Display Condition creation/operators
   * and Repeating Row Loop creation in the Right Inspector. When omitted,
   * existing behavior applies (`personas !== undefined || mergeTagSyntax !== undefined`).
   */
  dynamic?: DynamicCapabilities | undefined;
  /**
   * The Host app's web fonts, which the Email Inspector's font lists offer as "Your fonts",
   * above the system fonts. `name` is the font's family name, as its
   * stylesheet declares it. `url` is that stylesheet, such as Google Fonts',
   * and must be `https:`. `fallback` is the fonts a reader sees in an email
   * client that doesn't load web fonts, such as `Georgia, serif`. A font
   * picked is stored in the email with its URL, so it exports the same
   * anywhere, and the export loads only the fonts the email uses. A font whose
   * name, URL or fallback the editor can't use, or whose name an earlier one
   * has, is left out, and said on the console. Without the list, the lists
   * hold only system fonts.
   */
  fonts?: readonly HostFont[] | undefined;
  /**
   * Hides specific Email Inspector fields (`"preheader"`, `"language"`,
   * `"direction"`, `"width"`) so a Host app that owns those envelope or layout
   * inputs outside the editor avoids duplicate controls. Also hides matching
   * fields in Full HTML mode's settings popover/sheet and suppresses Check Mode
   * jump-to-field buttons targeting hidden email-level fields.
   */
  hideEmailFields?: readonly EmailField[] | undefined;
  /**
   * Hides the Email style sections (`Colors`, `Text`, and `Button corners`) in
   * the Email Inspector while keeping `Layout & Inbox` (`Width`, `Direction`,
   * `Language`, `Preheader`) when the Host app locks brand styling externally.
   */
  hideEmailStyle?: boolean | undefined;
  /**
   * Hides the locale switcher in the top bar and phone menu when `true` so the
   * Host app can render its own selector. Keeps the active locale context strip
   * and programmatic `locale` / `setLocale()` working.
   */
  hideLocaleSwitcher?: boolean | undefined;
  /**
   * Hides the built-in top bar when `true` so the Host app can render its own
   * app header driven by imperative methods (`undo`, `redo`, `setMode`,
   * `setDevice`, `setLocale`, `openRows`, `exitTextEditing`) and `mq-view-change`.
   */
  hideTopBar?: boolean | undefined;
  /**
   * Optional HTML → Blocks converter (such as `importHtml` from
   * `@mailquilt/importers`) enabling "Convert HTML to Blocks" inside the
   * `HTML → Blocks` switch dialog.
   */
  importHtml?: ImportHtmlHandler | undefined;
  /**
   * Host-supplied Media Library provider powering Mailquilt's built-in Media
   * Library modal (or bottom sheet on phones). Ignored when `pickImage` is set.
   */
  media?: MediaLibraryProvider | undefined;
  /**
   * The Host app's Merge Tags, which typing `{{` in text, or the format bar's
   * Merge Tag button, offers to pick from. `name` is what goes between the
   * braces, and `label`, if given, is what the picker and the Canvas show.
   * `sample` is what Check shows in its place with "Show sample values" on.
   * `unsubscribe` marks the tag that's the unsubscribe link, which Check then
   * looks for. A Merge Tag whose name text can't hold (such as empty or with
   * braces) is left out, and said on the console. Without the list, there's no
   * picker, a typed tag still becomes one unit, and Check doesn't look at Merge Tags.
   */
  mergeTags?:
    | readonly {
        name: string;
        label?: string | undefined;
        group?: string | undefined;
        fallback?: string | undefined;
        sample?: string | undefined;
        unsubscribe?: boolean | undefined;
      }[]
    | undefined;
  /**
   * Optional ESP template syntax (`"handlebars"`, `"liquid"`, `"jinja"`,
   * `"mailchimp"`, or `{ open, close }`) used for Check previews and HTML/text
   * exports. Overrides `document.settings.mergeTagSyntax`.
   */
  mergeTagSyntax?: MergeTagSyntax | undefined;
  /**
   * Modes offered in the top bar (`"edit"`, `"check"`). Without it,
   * both Modes are shown. With a single Mode, the switcher hides.
   */
  modes?: readonly Mode[] | undefined;
  /**
   * Called when the user submits a new review comment thread on a Block, Row,
   * or the whole email. Passing this enables the Comments panel and composer.
   */
  createComment?:
    | ((input: CreateCommentInput) => Promise<void> | void)
    | undefined;
  /**
   * Called when the user deletes a comment message or thread.
   */
  deleteComment?:
    | ((input: DeleteCommentInput) => Promise<void> | void)
    | undefined;
  /**
   * Called when the user submits a reply inside an existing comment thread.
   */
  replyToComment?:
    | ((input: ReplyCommentInput) => Promise<void> | void)
    | undefined;
  /**
   * Called when the user resolves or reopens an existing comment thread.
   */
  resolveComment?:
    | ((input: ResolveCommentInput) => Promise<void> | void)
    | undefined;
  /**
   * Saves a Row to the Host app's Saved Rows library, offered from the Row
   * Inspector and the Rows list. Given `{ name, row, version }`, ready to pass
   * back in `savedRows`. Rejecting or throwing an `Error` shows its message in
   * the Save Row form while keeping the entered name for retry. Without it, no
   * Save Row controls are shown.
   */
  saveRow?: ((savedRow: SavedRow) => Promise<void> | void) | undefined;
  /**
   * Called when the user clicks "Update all" on a Synced Row instance so the
   * Host app can persist and broadcast the updated Row to other templates.
   */
  updateSyncedRow?:
    | ((detail: SyncedRowChangeDetail) => Promise<void> | void)
    | undefined;
  /**
   * Optional Test Personas offered in Check Studio's inline Persona selector to
   * evaluate Display Conditions, expand Loops, and fill Merge Tags. Renders zero
   * Persona UI when omitted.
   */
  personas?: readonly TestPersona[] | undefined;
  /**
   * Host override that replaces Mailquilt's built-in Media Library modal with
   * the Host app's own asset picker. Takes precedence over `media`. Resolves to
   * `{ url, alt? }`, or `null` / `undefined` when cancelled.
   */
  pickImage?:
    | ((
        context: ImagePickerContext
      ) => Promise<ImagePickerResult | null | undefined>)
    | undefined;
  /**
   * Optional live remote collaborators currently viewing or editing this email.
   * Never serialized into `EmailDocument` JSON. When unset (and no imperative
   * `setPresence()` entries exist), zero presence UI is rendered.
   */
  presence?: readonly CollaboratorPresence[] | undefined;
  /**
   * Host-owned fallback preheader shown in Check Mode's inbox preview when the
   * document's own preheader (including the active locale's resolved preheader
   * when editing a translation) is empty or missing. When non-empty after
   * trimming, also suppresses Check Mode's `empty-preheader` problem and runs
   * brand disallowed-word and Merge Tag checks against it. A non-empty
   * document preheader always takes precedence.
   */
  preheader?: string | undefined;
  /**
   * Presets offered in the top bar and phone menu (`"studio"`, `"simple"`).
   * Without it, both presets are offered. Pass a single preset (such as
   * `["simple"]`) to lock the layout and hide the preset switcher.
   */
  presets?: readonly MailquiltPreset[] | undefined;
  /**
   * When `true`, disables all UI mutations (typing, dragging, Add, Email style,
   * Inspector edits, mutating keyboard shortcuts, file drops, and Shell Import)
   * without mutating the document. Selection, Check, comments, export, and
   * imperative `apply()` / `applyRemote()` continue to work.
   */
  readOnly?: boolean | undefined;
  /**
   * When `true`, Check Mode flags Merge Tags in Text and Heading Blocks that
   * have no fallback value (`missing-merge-tag-fallback` advisory). Defaults to
   * `false`.
   */
  requireMergeTagFallbacks?: boolean | undefined;
  /**
   * Optional ProseMirror plugin factory mounted on each Heading and Text Block
   * view so hosts can connect `y-prosemirror` or custom collaborative text
   * plugins with zero bundled CRDT dependency.
   */
  richTextPlugins?: RichTextPluginProvider | undefined;
  /**
   * Who the email is from, as Check's inbox shows it, such as the Host app's
   * name for the sender. Without it, the inbox shows no sender.
   */
  sender?: string | undefined;
  /**
   * Sends a test of the email through the Host app's own sending service, to
   * whoever it chooses, with Check's "Send a test" button. It's given the
   * email as `exportHtml()` and `exportText()` give it, and `subject`. Check
   * says it's sent once it resolves. Rejecting with an `Error` shows its
   * message to the person. Without it, there's no button.
   */
  sendTest?:
    | ((email: {
        html: string;
        text: string;
        subject: string | undefined;
      }) => Promise<unknown>)
    | undefined;
  /**
   * Ready-made Rows, such as the Host app's footer, which adding a Row offers
   * beside the empty layouts. `name` is what it's called there. `row` is a Row
   * as an email's `rows` holds one, and `version` the email's `version`. Each
   * is checked as a paste is, and added as a copy, with new IDs, in one undo
   * step. A Saved Row the editor can't take, or with no name, is left out, and
   * said on the console.
   */
  savedRows?: readonly SavedRow[] | undefined;
  /**
   * The URL of a folder of the Host app's own holding the Social Block's
   * icons, copied from `@mailquilt/renderer`'s `icons`. The Canvas, Check, and
   * `exportHtml()` load them from there. Without it, they load from
   * jsDelivr, at the renderer's exact version.
   */
  socialIconsUrl?: string | undefined;
  /**
   * Ready-made emails to begin from, which a start screen offers, after
   * "Blank", while the email has no Rows and the person hasn't started it.
   * `name` and `description` are what its card says. `email` is checked as
   * `value` is, and picking it makes the email a copy of it, with new IDs, in
   * one undo step. A Starter email the editor can't open, with no name, or
   * with a description that isn't text, is left out, and said on the console.
   * Without the list, or once the email has anything in it, there's no start
   * screen.
   */
  starterEmails?: readonly StarterEmail[] | undefined;
  /**
   * The email's subject, as Check's inbox shows it before the preheader.
   * Without it, the inbox shows the preheader alone.
   */
  subject?: string | undefined;
  /**
   * Texts that replace the editor's English, by ID, as `STRINGS` lists them,
   * with their placeholders such as `{row}`. Any left out keep their English.
   * `language` is the language they're in, a language tag such as `fr` or
   * `pt-BR`. One that isn't is left out, so it stays `en`, and said on the
   * console.
   */
  strings?: MailquiltStrings | undefined;
  /**
   * Uploads an image to the Host app's own storage and returns its URL, used
   * for an Image Block, a Video Block's thumbnail, or a copy with a play
   * button drawn on it. Rejecting with an `Error` shows its message to the
   * person. The upload is aborted through `signal` when replaced, its Block is
   * gone, or another email loads. Without it, there's no upload.
   */
  uploadImage?:
    | ((
        file: File,
        options: { signal: AbortSignal }
      ) => Promise<{ url: string }>)
    | undefined;
}

/**
 * Each of them, so the Shell passes on every one. A property the interface adds
 * and this leaves out is a type error.
 */
export const HOST_APP_PROPERTIES = Object.keys({
  ai: true,
  allowHtmlBlock: true,
  allowHtmlMode: true,
  availableLocales: true,
  blocks: true,
  brand: true,
  canLock: true,
  canUnlock: true,
  checkLinks: true,
  checkRules: true,
  comments: true,
  compatibility: true,
  createComment: true,
  currentUser: true,
  customBlocks: true,
  deleteComment: true,
  dynamic: true,
  fonts: true,
  hideEmailFields: true,
  hideEmailStyle: true,
  hideLocaleSwitcher: true,
  hideTopBar: true,
  importHtml: true,
  media: true,
  mergeTags: true,
  mergeTagSyntax: true,
  modes: true,
  personas: true,
  pickImage: true,
  preheader: true,
  presence: true,
  presets: true,
  readOnly: true,
  requireMergeTagFallbacks: true,
  replyToComment: true,
  resolveComment: true,
  richTextPlugins: true,
  savedRows: true,
  saveRow: true,
  sender: true,
  sendTest: true,
  socialIconsUrl: true,
  starterEmails: true,
  strings: true,
  subject: true,
  updateSyncedRow: true,
  uploadImage: true,
} satisfies {
  [Name in keyof HostAppProperties]-?: true;
}) as readonly (keyof HostAppProperties)[];

const isNonArrayIterable = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Symbol.iterator in value;

/**
 * Whether a value from the host, such as `starterEmails`, changed. A React host
 * gives a new one at each render. One JSON can't hold, such as with a BigInt,
 * is a change, so the check leaves it out.
 */
export const hasHostListChanged = (next: unknown, previous: unknown) => {
  if (next === previous) {
    return false;
  }
  if (isNonArrayIterable(next) || isNonArrayIterable(previous)) {
    return true;
  }
  try {
    return JSON.stringify(next) !== JSON.stringify(previous);
  } catch {
    return true;
  }
};

/** Whether the Host app's `checkRules` array changed (compares function refs). */
export const hasCheckRulesChanged = (
  next: readonly CheckRule[] | undefined,
  previous: readonly CheckRule[] | undefined
): boolean => {
  if (next === previous) {
    return false;
  }
  const nextList = next ?? [];
  const prevList = previous ?? [];
  if (nextList.length !== prevList.length) {
    return true;
  }
  return nextList.some((rule, index) => rule !== prevList[index]);
};

/** Whether the Host app's `strings` changed, treating unset as empty. */
export const hasStringsChanged = (
  next: MailquiltStrings | undefined,
  previous: MailquiltStrings | undefined
) => hasHostListChanged(next ?? {}, previous ?? {});

/** Whether the Host app's `mergeTagSyntax` changed (compares custom dialect hook refs). */
export const hasMergeTagSyntaxChanged = (
  next: MergeTagSyntax | undefined,
  previous: MergeTagSyntax | undefined
): boolean => {
  if (next === previous) {
    return false;
  }
  if (
    typeof next === "object" &&
    next !== null &&
    typeof previous === "object" &&
    previous !== null
  ) {
    return (
      next.open !== previous.open ||
      next.close !== previous.close ||
      next.formatMergeTag !== previous.formatMergeTag ||
      next.formatCondition !== previous.formatCondition ||
      next.formatLoop !== previous.formatLoop
    );
  }
  return true;
};

const hasCustomBlockActionsChanged = (
  a: CustomBlockDefinition["actions"],
  b: CustomBlockDefinition["actions"]
): boolean => {
  if ((a?.length ?? 0) !== (b?.length ?? 0)) {
    return true;
  }
  return (a ?? []).some((action, index) => {
    const other = b?.[index];
    return (
      !other ||
      action.id !== other.id ||
      action.label !== other.label ||
      action.description !== other.description ||
      action.when !== other.when ||
      action.run !== other.run
    );
  });
};

const hasCustomBlockMetadataChanged = (
  a: CustomBlockDefinition,
  b: CustomBlockDefinition
): boolean =>
  a.type !== b.type ||
  a.label !== b.label ||
  a.description !== b.description ||
  a.icon !== b.icon ||
  a.category !== b.category;

const hasCustomBlockHooksChanged = (
  a: CustomBlockDefinition,
  b: CustomBlockDefinition
): boolean =>
  a.renderHtml !== b.renderHtml ||
  a.renderCanvas !== b.renderCanvas ||
  a.renderText !== b.renderText ||
  a.validate !== b.validate ||
  a.check !== b.check;

const hasCustomBlockDefinitionChanged = (
  a: CustomBlockDefinition,
  b: CustomBlockDefinition | undefined
): boolean => {
  if (a === b) {
    return false;
  }
  if (
    !b ||
    hasCustomBlockMetadataChanged(a, b) ||
    hasCustomBlockHooksChanged(a, b)
  ) {
    return true;
  }
  return (
    hasHostListChanged(a.defaults, b.defaults) ||
    hasHostListChanged(a.fields, b.fields) ||
    a.fields.some((field, index) => field.when !== b.fields[index]?.when) ||
    hasCustomBlockActionsChanged(a.actions, b.actions)
  );
};

/**
 * Whether the Host app's `customBlocks` changed. Custom Block definitions
 * include functions (`renderHtml`, `renderCanvas`, `validate`, `check`), which
 * `JSON.stringify` omits, so compare structural metadata and function refs.
 */
export const hasCustomBlocksChanged = (
  next: readonly CustomBlockDefinition[] | undefined,
  previous: readonly CustomBlockDefinition[] | undefined
): boolean => {
  if (next === previous) {
    return false;
  }
  const nextList = next ?? [];
  const prevList = previous ?? [];
  if (nextList.length !== prevList.length) {
    return true;
  }
  return nextList.some((a, index) =>
    hasCustomBlockDefinitionChanged(a, prevList[index])
  );
};
