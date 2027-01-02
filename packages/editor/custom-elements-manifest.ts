// Generates Custom Elements Manifest (v2.1.0) and VS Code HTML/CSS custom data
// directly from @mailquilt/editor's theme tokens and public element contract.
// Runs at the end of `tsdown` so IDE completions and docs stay in lockstep with
// the published package without adding third-party build dependencies.
import { readFileSync, writeFileSync } from "node:fs";

interface CssPropertyMeta {
  readonly default: string;
  readonly description: string;
  readonly name: string;
}

interface CemAttribute {
  readonly default?: string;
  readonly description: string;
  readonly fieldName: string;
  readonly name: string;
  readonly type: { readonly text: string };
}

interface CemField {
  readonly attribute?: string;
  readonly default?: string;
  readonly description: string;
  readonly kind: "field";
  readonly name: string;
  readonly readonly?: boolean;
  readonly type: { readonly text: string };
}

interface CemMethod {
  readonly description: string;
  readonly kind: "method";
  readonly name: string;
  readonly parameters?: readonly {
    readonly description?: string;
    readonly name: string;
    readonly optional?: boolean;
    readonly type: { readonly text: string };
  }[];
  readonly return?: { readonly type: { readonly text: string } };
}

interface CemEvent {
  readonly description: string;
  readonly name: string;
  readonly type: { readonly text: string };
}

interface CemSlot {
  readonly description: string;
  readonly name: string;
}

interface CemCssPart {
  readonly description: string;
  readonly name: string;
}

const TOKEN_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "--mq-accent":
    "Shorthand accent color that auto-derives --mq-color-accent, --mq-color-accent-strong, --mq-color-accent-soft, and --mq-color-outline-hover in both light and dark themes.",
  "--mq-color-accent":
    "Primary accent color for interactive controls and focus.",
  "--mq-color-accent-soft":
    "Translucent accent tint used for active buttons and selected highlights.",
  "--mq-color-accent-strong":
    "High-contrast accent color used for text, borders, and active icons on soft tints.",
  "--mq-color-border": "Subtle hairline border color for cards and dividers.",
  "--mq-color-border-strong":
    "WCAG 3:1 contrast border color for inputs, selects, and controls.",
  "--mq-color-danger": "Destructive action and error color.",
  "--mq-color-on-accent":
    "Foreground color rendered on top of --mq-color-accent.",
  "--mq-color-on-stand-in":
    "Foreground color rendered on top of --mq-color-stand-in placeholders.",
  "--mq-color-on-tooltip": "Text color inside editor tooltips.",
  "--mq-color-on-warning": "Text color rendered on top of --mq-color-warning.",
  "--mq-color-outline-hover":
    "Hover outline color around canvas Blocks and Rows.",
  "--mq-color-scheme":
    "CSS color-scheme value (light or dark) for native controls.",
  "--mq-color-scrim":
    "Backdrop scrim color behind phone bottom sheets and dialogs.",
  "--mq-color-stand-in":
    "Background color for empty image/video placeholder surfaces.",
  "--mq-color-success": "Success state color for completed checks and actions.",
  "--mq-color-surface": "Primary card, panel, and top-bar background color.",
  "--mq-color-surface-hover":
    "Hover background color for buttons and list items.",
  "--mq-color-surface-muted":
    "Recessed surface color for tracks, wells, and tags.",
  "--mq-color-text": "Primary UI text color.",
  "--mq-color-text-muted": "Secondary and label UI text color.",
  "--mq-color-tooltip": "Background color for editor tooltips.",
  "--mq-color-warning": "Warning accent color for non-blocking notices.",
  "--mq-color-workspace":
    "Outer desk/workspace background behind the email paper.",
  "--mq-font-family":
    "UI font stack for the editor chrome (not the email content).",
  "--mq-font-size": "Base UI font size.",
  "--mq-font-size-small":
    "Small UI font size for captions, tags, and tooltips.",
  "--mq-radius":
    "Standard corner radius for floating panels and the outer frame.",
  "--mq-radius-large": "Large corner radius for modals and sheets.",
  "--mq-radius-small": "Small corner radius for buttons, inputs, and chips.",
  "--mq-shadow": "Primary elevation shadow for floating panels and popovers.",
  "--mq-shadow-small": "Subtle elevation shadow for controls and active chips.",
  "--mq-space-1": "Spacing scale step 1 (4px default).",
  "--mq-space-2": "Spacing scale step 2 (8px default).",
  "--mq-space-3": "Spacing scale step 3 (12px default).",
  "--mq-space-4": "Spacing scale step 4 (16px default).",
  "--mq-space-5": "Spacing scale step 5 (24px default).",
  "--mq-min-height":
    "Minimum height of the editor frame when not stretched by a parent container.",
  "--mq-sticky-top":
    "Top offset for sticky editor chrome when embedded under a sticky page header.",
};

/** Extracts every public `--mq-*` CSS custom property from `src/theme.ts`. */
export const extractCssProperties = (
  themeSource: string
): CssPropertyMeta[] => {
  const hostMatch =
    /export const themeTokens = css`[\s\S]*?:host \{(?<body>[\s\S]*?)\n {2}\}/u.exec(
      themeSource
    );
  const hostBody = hostMatch?.groups?.body;
  if (!hostBody) {
    throw new Error(
      "Could not locate :host block in packages/editor/src/theme.ts"
    );
  }
  const found = new Map<string, string>([
    ["--mq-accent", "#2f54eb"],
    ["--mq-min-height", "600px"],
  ]);

  const propPattern = /(?<name>--mq-[a-z0-9-]+)\s*:\s*(?<value>[^;]+);/gu;
  for (const match of hostBody.matchAll(propPattern)) {
    const name = match.groups?.name;
    const rawValue = match.groups?.value;
    if (!name || !rawValue) {
      continue;
    }
    const normalized = rawValue.replaceAll(/\s+/gu, " ").trim();
    found.set(name, normalized);
  }

  return [...found.entries()]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([name, defaultValue]) => ({
      default: defaultValue,
      description:
        TOKEN_DESCRIPTIONS[name] ?? `Mailquilt editor theme token ${name}.`,
      name,
    }));
};

const SHARED_EVENTS: readonly CemEvent[] = [
  {
    description:
      "Fired after every accepted edit, undo, redo, remote operation, or import. `event.detail.document` holds the latest EmailDocument.",
    name: "mq-change",
    type: { text: "MailquiltChangeEvent" },
  },
  {
    description:
      "Fired when an assigned `value` is refused during validation. `event.detail.reason` describes why.",
    name: "mq-error",
    type: { text: "MailquiltErrorEvent" },
  },
  {
    description:
      "Fired whenever the local user's selection target, editing state, or active Mode changes. `event.detail` is a LocalPresenceState.",
    name: "mq-presence",
    type: { text: "MailquiltPresenceEvent" },
  },
  {
    description:
      "Fired whenever the selected Block, Column, or Row changes. `event.detail.selection` is `SelectionTarget | null`.",
    name: "mq-selection-change",
    type: { text: "MailquiltSelectionChangeEvent" },
  },
  {
    description:
      "Fired whenever editor view state (`mode`, `device`, `preset`, `locale`, `canUndo`, `canRedo`) changes.",
    name: "mq-view-change",
    type: { text: "MailquiltViewChangeEvent" },
  },
];

const SHARED_SLOTS: readonly CemSlot[] = [
  {
    description:
      "Leading host controls placed in the desktop top bar (and inside the phone top-bar menu).",
    name: "header-start",
  },
  {
    description:
      "Trailing host controls placed in the desktop top bar (and inside the phone top-bar menu).",
    name: "header-end",
  },
  {
    description:
      "Host controls rendered at the top of the Right Inspector (and phone Inspector sheet).",
    name: "inspector-start",
  },
  {
    description:
      "Host controls rendered at the bottom of the Right Inspector (and phone Inspector sheet).",
    name: "inspector-end",
  },
  {
    description:
      "Extra host controls placed at the bottom of the floating left rail.",
    name: "left-rail-end",
  },
  {
    description:
      'Custom empty-canvas onboarding content replacing the default "Start with a Row" layouts.',
    name: "canvas-empty",
  },
];

const EDITOR_ATTRIBUTES: readonly CemAttribute[] = [
  {
    default: '"floating"',
    description:
      'Surface chrome style: "floating" (default Studio cards over a dot-grid desk) or "docked" (flush rails with a flat workspace).',
    fieldName: "chrome",
    name: "chrome",
    type: { text: '"floating" | "docked"' },
  },
  {
    default: "false",
    description:
      "Hides the Email style sections (Colors, Text, Button corners) in the Email Inspector when the Host app locks brand styling externally.",
    fieldName: "hideEmailStyle",
    name: "hide-email-style",
    type: { text: "boolean" },
  },
  {
    default: "false",
    description:
      "Hides the locale switcher in the top bar and phone menu while keeping the active locale context strip and programmatic locale controls working.",
    fieldName: "hideLocaleSwitcher",
    name: "hide-locale-switcher",
    type: { text: "boolean" },
  },
  {
    default: "false",
    description:
      "Hides the built-in top bar so the Host app can render its own header driven by imperative methods and mq-view-change.",
    fieldName: "hideTopBar",
    name: "hide-top-bar",
    type: { text: "boolean" },
  },
  {
    description:
      'Active translation locale code (for example "fr" or "ar"), or undefined for the primary email.',
    fieldName: "locale",
    name: "locale",
    type: { text: "string | undefined" },
  },
  {
    description:
      "Host-owned fallback preheader shown in Check mode's inbox preview when the document's resolved preheader is empty.",
    fieldName: "preheader",
    name: "preheader",
    type: { text: "string | undefined" },
  },
  {
    default: '"studio"',
    description:
      'Layout preset: "studio" (full Studio layout) or "simple" (distraction-free writing sheet with inline slash commands).',
    fieldName: "preset",
    name: "preset",
    type: { text: '"studio" | "simple"' },
  },
  {
    default: "false",
    description:
      "Disables all UI mutations (typing, drag-and-drop, Inspector edits, file drops, Shell Import) without modifying the document.",
    fieldName: "readOnly",
    name: "read-only",
    type: { text: "boolean" },
  },
  {
    default: '"light"',
    description:
      'Editor UI color theme: "light", "dark", or "auto" (follows prefers-color-scheme).',
    fieldName: "theme",
    name: "theme",
    type: { text: '"light" | "dark" | "auto"' },
  },
];

const SHELL_ONLY_ATTRIBUTES: readonly CemAttribute[] = [
  {
    description:
      'Space-separated list of Shell actions to offer: "export-html", "export-json", and "import-json". Omit to show all three.',
    fieldName: "actions",
    name: "actions",
    type: { text: "string | null | undefined" },
  },
  {
    description: "Email title displayed at the start of the Shell header.",
    fieldName: "heading",
    name: "heading",
    type: { text: "string | null | undefined" },
  },
  {
    description:
      "Browser storage key used by the Shell to persist the open email locally. Scope per app, user, and email.",
    fieldName: "saveKey",
    name: "save-key",
    type: { text: "string | null | undefined" },
  },
];

const SHARED_FIELDS: readonly CemField[] = [
  {
    description:
      "Opt-in AI assistant client powering drafting, edits, rewrite, and auto-fix.",
    kind: "field",
    name: "ai",
    type: { text: "EditorAiClient | undefined" },
  },
  {
    default: "false",
    description:
      "Allow users to insert and edit raw HTML Blocks inside Blocks emails.",
    kind: "field",
    name: "allowHtmlBlock",
    type: { text: "boolean | undefined" },
  },
  {
    default: "false",
    description: "Enable Full HTML editing mode alongside Blocks mode.",
    kind: "field",
    name: "allowHtmlMode",
    type: { text: "boolean | undefined" },
  },
  {
    description: "Locale definitions for multi-language translated emails.",
    kind: "field",
    name: "availableLocales",
    type: { text: "readonly AvailableLocale[] | undefined" },
  },
  {
    description:
      'Optional allowlist and ordering of Block types (including `"custom:<type>"`) available in the Add panel and left rail.',
    kind: "field",
    name: "blocks",
    type: { text: "readonly AllowedBlockEntry[] | undefined" },
  },
  {
    description: "Whether a local edit step is available to undo.",
    kind: "field",
    name: "canUndo",
    readonly: true,
    type: { text: "boolean" },
  },
  {
    description: "Whether an undone edit step is available to redo.",
    kind: "field",
    name: "canRedo",
    readonly: true,
    type: { text: "boolean" },
  },
  {
    description:
      "Hides specific Email Inspector and HTML settings fields ('preheader' | 'language' | 'direction' | 'width').",
    kind: "field",
    name: "hideEmailFields",
    type: { text: "readonly EmailField[] | undefined" },
  },
  {
    attribute: "hide-email-style",
    default: "false",
    description:
      "Hides the Email style sections (Colors, Text, Button corners) in the Email Inspector when the Host app locks brand styling externally.",
    kind: "field",
    name: "hideEmailStyle",
    type: { text: "boolean | undefined" },
  },
  {
    attribute: "hide-locale-switcher",
    default: "false",
    description:
      "Hides the locale switcher in the top bar and phone menu while keeping the active locale context strip and programmatic locale controls working.",
    kind: "field",
    name: "hideLocaleSwitcher",
    type: { text: "boolean | undefined" },
  },
  {
    attribute: "hide-top-bar",
    default: "false",
    description:
      "Hides the built-in top bar so the Host app can render its own header.",
    kind: "field",
    name: "hideTopBar",
    type: { text: "boolean | undefined" },
  },
  {
    description:
      'Allowed editor presets (`"studio"`, `"simple"`). Pass a single preset to hide the preset switcher.',
    kind: "field",
    name: "presets",
    type: { text: "readonly MailquiltPreset[] | undefined" },
  },
  {
    attribute: "read-only",
    default: "false",
    description: "Disables all UI mutations without modifying the document.",
    kind: "field",
    name: "readOnly",
    type: { text: "boolean | undefined" },
  },
  {
    default: "false",
    description:
      "When true, Check Mode flags Merge Tags in Text and Heading Blocks that have no fallback value.",
    kind: "field",
    name: "requireMergeTagFallbacks",
    type: { text: "boolean | undefined" },
  },
  {
    description:
      "Brand check guardrails (approved colors, fonts, domains, required footer links).",
    kind: "field",
    name: "brand",
    type: { text: "BrandCheckOptions | undefined" },
  },
  {
    default: "false",
    description:
      "Allow users to apply Design or All template locks to Rows and Blocks.",
    kind: "field",
    name: "canLock",
    type: { text: "boolean | undefined" },
  },
  {
    default: "false",
    description: "Allow users to unlock and edit locked Rows and Blocks.",
    kind: "field",
    name: "canUnlock",
    type: { text: "boolean | undefined" },
  },
  {
    description: "On-demand broken-link checker callback used in Check mode.",
    kind: "field",
    name: "checkLinks",
    type: { text: "LinkChecker | undefined" },
  },
  {
    description:
      "Custom Check Studio validation rules run alongside built-in checks.",
    kind: "field",
    name: "checkRules",
    type: { text: "readonly CheckRule[] | undefined" },
  },
  {
    attribute: "chrome",
    default: '"floating"',
    description: 'Surface chrome style: "floating" or "docked".',
    kind: "field",
    name: "chrome",
    type: { text: "MailquiltChrome | undefined" },
  },
  {
    description:
      "Host-owned review comment threads anchored to Email, Row, or Block IDs.",
    kind: "field",
    name: "comments",
    type: { text: "readonly CommentThread[] | undefined" },
  },
  {
    default: "true",
    description: "Can I email compatibility check configuration in Check mode.",
    kind: "field",
    name: "compatibility",
    type: { text: "boolean | CompatibilityCheckOptions | undefined" },
  },
  {
    description:
      "Callback invoked when a user creates a new review comment thread.",
    kind: "field",
    name: "createComment",
    type: {
      text: "((input: CreateCommentInput) => Promise<void> | void) | undefined",
    },
  },
  {
    description:
      "Signed-in user metadata for comment attribution and filtering self from presence.",
    kind: "field",
    name: "currentUser",
    type: { text: "CommentAuthor | undefined" },
  },
  {
    description: "Custom Block definitions created with defineCustomBlock().",
    kind: "field",
    name: "customBlocks",
    type: { text: "readonly CustomBlockDefinition[] | undefined" },
  },
  {
    description:
      "Callback invoked when a user deletes a comment message or thread.",
    kind: "field",
    name: "deleteComment",
    type: {
      text: "((input: DeleteCommentInput) => Promise<void> | void) | undefined",
    },
  },
  {
    description:
      "Optional capability gates controlling Display Condition creation/operators and Repeating Row Loop creation in the Right Inspector.",
    kind: "field",
    name: "dynamic",
    type: { text: "DynamicCapabilities | undefined" },
  },
  {
    description:
      "Host-supplied web fonts offered in the Email Inspector's typography settings.",
    kind: "field",
    name: "fonts",
    type: { text: "readonly HostFont[] | undefined" },
  },
  {
    description:
      "HTML-to-Blocks converter callback for switching from Full HTML mode back to Blocks.",
    kind: "field",
    name: "importHtml",
    type: { text: "ImportHtmlHandler | undefined" },
  },
  {
    attribute: "locale",
    description:
      "Active translation locale code, or undefined for the primary email.",
    kind: "field",
    name: "locale",
    type: { text: "string | undefined" },
  },
  {
    description:
      "Media library provider powering the built-in image picker modal.",
    kind: "field",
    name: "media",
    type: { text: "MediaLibraryProvider | undefined" },
  },
  {
    description:
      "Merge Tags offered in the `{{` picker and validated by Check mode.",
    kind: "field",
    name: "mergeTags",
    type: { text: 'HostAppProperties["mergeTags"]' },
  },
  {
    description: "Default ESP Merge Tag syntax used for export and Check mode.",
    kind: "field",
    name: "mergeTagSyntax",
    type: { text: "MergeTagSyntax | undefined" },
  },
  {
    description: 'Optional allowlist of Modes ("edit", "check").',
    kind: "field",
    name: "modes",
    type: { text: "readonly Mode[] | undefined" },
  },
  {
    description:
      "Test Personas evaluated live in Check mode for Conditions, Loops, and Merge Tags.",
    kind: "field",
    name: "personas",
    type: { text: "readonly TestPersona[] | undefined" },
  },
  {
    description:
      "Custom host image picker callback overriding the built-in Media Library modal.",
    kind: "field",
    name: "pickImage",
    type: {
      text: "((context: ImagePickerContext) => Promise<ImagePickerResult | null | undefined>) | undefined",
    },
  },
  {
    attribute: "preheader",
    description:
      "Host-owned fallback preheader shown in Check mode's inbox preview when the document's resolved preheader is empty.",
    kind: "field",
    name: "preheader",
    type: { text: "string | undefined" },
  },
  {
    description: "Remote collaborators currently viewing or editing the email.",
    kind: "field",
    name: "presence",
    type: { text: "readonly CollaboratorPresence[] | undefined" },
  },
  {
    attribute: "preset",
    default: '"studio"',
    description: 'Layout preset: "studio" or "simple".',
    kind: "field",
    name: "preset",
    type: { text: "MailquiltPreset | undefined" },
  },
  {
    description:
      "Callback invoked when a user replies inside a review comment thread.",
    kind: "field",
    name: "replyToComment",
    type: {
      text: "((input: ReplyCommentInput) => Promise<void> | void) | undefined",
    },
  },
  {
    description:
      "Callback invoked when a user resolves or reopens a review comment thread.",
    kind: "field",
    name: "resolveComment",
    type: {
      text: "((input: ResolveCommentInput) => Promise<void> | void) | undefined",
    },
  },
  {
    description:
      "ProseMirror plugin factory mounted per Text/Heading Block for collaborative rich text.",
    kind: "field",
    name: "richTextPlugins",
    type: { text: "RichTextPluginProvider | undefined" },
  },
  {
    description: "Reusable Saved Rows offered in the Add panel.",
    kind: "field",
    name: "savedRows",
    type: { text: "readonly SavedRow[] | undefined" },
  },
  {
    description:
      "Callback invoked when a user saves a Row back to the host Saved Rows library.",
    kind: "field",
    name: "saveRow",
    type: {
      text: "((savedRow: SavedRow) => Promise<void> | void) | undefined",
    },
  },
  {
    description: "Sender name shown in Check mode's inbox preview.",
    kind: "field",
    name: "sender",
    type: { text: "string | undefined" },
  },
  {
    description: "Callback invoked by Check mode's Send a test button.",
    kind: "field",
    name: "sendTest",
    type: {
      text: "((email: { html: string; subject: string | undefined; text: string }) => Promise<unknown>) | undefined",
    },
  },
  {
    description: "Base URL for self-hosted Social Block icons.",
    kind: "field",
    name: "socialIconsUrl",
    type: { text: "string | undefined" },
  },
  {
    description:
      "Starter emails offered on the start screen when the document has zero Rows.",
    kind: "field",
    name: "starterEmails",
    type: { text: "readonly StarterEmail[] | undefined" },
  },
  {
    description: "Partial or full UI string overrides / locale dictionary.",
    kind: "field",
    name: "strings",
    type: { text: "MailquiltStrings | undefined" },
  },
  {
    description: "Email subject line displayed in Check mode's inbox preview.",
    kind: "field",
    name: "subject",
    type: { text: "string | undefined" },
  },
  {
    attribute: "theme",
    default: '"light"',
    description: 'Editor UI theme: "light", "dark", or "auto".',
    kind: "field",
    name: "theme",
    type: { text: "MailquiltTheme | undefined" },
  },
  {
    description:
      "Callback invoked when a user clicks Update all on a Synced Row.",
    kind: "field",
    name: "updateSyncedRow",
    type: {
      text: "((detail: SyncedRowChangeDetail) => Promise<void> | void) | undefined",
    },
  },
  {
    description:
      "Image upload handler returning a Promise resolving to `{ url }`.",
    kind: "field",
    name: "uploadImage",
    type: {
      text: "((file: File, options: { signal: AbortSignal }) => Promise<{ url: string }>) | undefined",
    },
  },
  {
    description:
      "Current EmailDocument loaded in the editor. Pass `null` or `undefined` to clear.",
    kind: "field",
    name: "value",
    type: { text: "EmailDocument | null | undefined" },
  },
];

const SHELL_ONLY_FIELDS: readonly CemField[] = [
  {
    attribute: "actions",
    description:
      'Space-separated Shell actions ("export-html export-json import-json").',
    kind: "field",
    name: "actions",
    type: { text: "string | null | undefined" },
  },
  {
    attribute: "heading",
    description: "Email heading shown in the Shell header.",
    kind: "field",
    name: "heading",
    type: { text: "string | null | undefined" },
  },
  {
    attribute: "save-key",
    description: "Browser localStorage key for auto-saving the email.",
    kind: "field",
    name: "saveKey",
    type: { text: "string | null | undefined" },
  },
];

const SHARED_METHODS: readonly CemMethod[] = [
  {
    description:
      "Applies a Blocks Command to the open email, updating the canvas and emitting mq-change when accepted.",
    kind: "method",
    name: "apply",
    parameters: [
      { name: "command", type: { text: "Command" } },
      { name: "options", optional: true, type: { text: "ApplyOptions" } },
    ],
    return: { type: { text: "ApplyResult" } },
  },
  {
    description:
      "Applies validated remote Operations without altering local undo/redo history or moving focus.",
    kind: "method",
    name: "applyRemote",
    parameters: [
      {
        name: "operations",
        type: { text: "readonly Operation[] | readonly HtmlOperation[]" },
      },
    ],
    return: { type: { text: "ApplyRemoteResult" } },
  },
  {
    description: "Clears all imperatively added collaborator presence entries.",
    kind: "method",
    name: "clearPresence",
    return: { type: { text: "void" } },
  },
  {
    description: "Renders and returns email-client HTML for the open email.",
    kind: "method",
    name: "exportHtml",
    parameters: [
      {
        name: "options",
        optional: true,
        type: {
          text: "{ locale?: string | null | undefined; mergeTagSyntax?: MergeTagSyntax; persona?: TestPersona }",
        },
      },
    ],
    return: { type: { text: "Promise<string>" } },
  },
  {
    description: "Renders and returns plain text for the open email.",
    kind: "method",
    name: "exportText",
    parameters: [
      {
        name: "options",
        optional: true,
        type: {
          text: "{ locale?: string | null | undefined; mergeTagSyntax?: MergeTagSyntax; persona?: TestPersona }",
        },
      },
    ],
    return: { type: { text: "string" } },
  },
  {
    description:
      "Returns the currently selected Block, Column, or Row target, or null.",
    kind: "method",
    name: "getSelection",
    return: { type: { text: "SelectionTarget | null" } },
  },
  {
    description:
      "Selects a Block, Column, or Row programmatically (or clears with null).",
    kind: "method",
    name: "select",
    parameters: [{ name: "target", type: { text: "SelectionTarget | null" } }],
    return: { type: { text: "void" } },
  },
  {
    description:
      "Sets or removes a single remote collaborator's presence imperatively.",
    kind: "method",
    name: "setPresence",
    parameters: [
      { name: "userId", type: { text: "string" } },
      {
        name: "state",
        type: { text: "Omit<CollaboratorPresence, 'userId'> | null" },
      },
    ],
    return: { type: { text: "void" } },
  },
  {
    description:
      "Validates and executes multiple Commands atomically as one undo step.",
    kind: "method",
    name: "applyAll",
    parameters: [
      { name: "commands", type: { text: "readonly Command[]" } },
      {
        name: "options",
        optional: true,
        type: { text: 'Pick<ApplyOptions, "bypassLocks">' },
      },
    ],
    return: { type: { text: "ApplyResult" } },
  },
  {
    description:
      "Applies an HtmlCommand when a Full HTML Mode document is open.",
    kind: "method",
    name: "applyHtml",
    parameters: [
      { name: "command", type: { text: "HtmlCommand" } },
      { name: "options", optional: true, type: { text: "HtmlApplyOptions" } },
    ],
    return: { type: { text: "HtmlApplyResult" } },
  },
  {
    description: "Undoes the last local edit step.",
    kind: "method",
    name: "undo",
    return: { type: { text: "boolean" } },
  },
  {
    description: "Redoes the last undone edit step.",
    kind: "method",
    name: "redo",
    return: { type: { text: "boolean" } },
  },
  {
    description: "Returns the active editor Mode.",
    kind: "method",
    name: "getMode",
    return: { type: { text: "Mode" } },
  },
  {
    description: "Switches the active editor Mode if allowed.",
    kind: "method",
    name: "setMode",
    parameters: [{ name: "mode", type: { text: "Mode" } }],
    return: { type: { text: "void" } },
  },
  {
    description: "Returns the active Canvas preview device.",
    kind: "method",
    name: "getDevice",
    return: { type: { text: "Device" } },
  },
  {
    description: "Sets the Canvas preview device.",
    kind: "method",
    name: "setDevice",
    parameters: [{ name: "device", type: { text: "Device" } }],
    return: { type: { text: "void" } },
  },
  {
    description: "Returns the active translation locale code, or undefined.",
    kind: "method",
    name: "getLocale",
    return: { type: { text: "string | undefined" } },
  },
  {
    description: "Switches the active translation locale.",
    kind: "method",
    name: "setLocale",
    parameters: [{ name: "locale", type: { text: "string | undefined" } }],
    return: { type: { text: "void" } },
  },
  {
    description: "Returns the active layout preset ('studio' or 'simple').",
    kind: "method",
    name: "getPreset",
    return: { type: { text: "MailquiltPreset" } },
  },
  {
    description: "Switches the active layout preset if allowed by presets.",
    kind: "method",
    name: "setPreset",
    parameters: [{ name: "preset", type: { text: "MailquiltPreset" } }],
    return: { type: { text: "void" } },
  },
  {
    description:
      "Opens the Rows drawer on desktop or the Rows sheet on phones.",
    kind: "method",
    name: "openRows",
    return: { type: { text: "void" } },
  },
  {
    description: "Closes the Rows drawer on desktop or active phone sheet.",
    kind: "method",
    name: "closeRows",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Opens the Inspector panel (on-demand drawer in Simple mode, or More sheet on phones).",
    kind: "method",
    name: "openInspector",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Opens the Add panel (or phone Add sheet) when in Edit Mode and not readOnly.",
    kind: "method",
    name: "openAddPanel",
    return: { type: { text: "void" } },
  },
  {
    description: "Closes the Add panel (or phone Add sheet) if open.",
    kind: "method",
    name: "closeAddPanel",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Opens the floating AI command bar when ai is configured, not in Check Mode, and not readOnly.",
    kind: "method",
    name: "openAi",
    return: { type: { text: "void" } },
  },
  {
    description: "Closes the floating AI command bar if open.",
    kind: "method",
    name: "closeAi",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Opens the threaded review Comments panel when Comments are enabled.",
    kind: "method",
    name: "openComments",
    return: { type: { text: "void" } },
  },
  {
    description: "Closes the review Comments panel if open.",
    kind: "method",
    name: "closeComments",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Opens the Blocks / Full HTML switch dialog when allowHtmlMode is enabled and not readOnly.",
    kind: "method",
    name: "openHtmlSwitch",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Exits inline text editing in the selected Text or Heading Block.",
    kind: "method",
    name: "exitTextEditing",
    return: { type: { text: "void" } },
  },
  {
    description:
      "Focuses the first visible, enabled, tabbable control inside the Shadow DOM. Returns false if none exists.",
    kind: "method",
    name: "focusFirst",
    return: { type: { text: "boolean" } },
  },
  {
    description:
      "Focuses the last visible, enabled, tabbable control inside the Shadow DOM. Returns false if none exists.",
    kind: "method",
    name: "focusLast",
    return: { type: { text: "boolean" } },
  },
  {
    description:
      "Subscribes to batches of Blocks Operations emitted by local edits, undo/redo, or remote sync. Returns an unsubscribe function.",
    kind: "method",
    name: "subscribeOperations",
    parameters: [
      {
        name: "listener",
        type: {
          text: "(operations: readonly Operation[], meta: ChangeMeta) => void",
        },
      },
    ],
    return: { type: { text: "() => void" } },
  },
  {
    description:
      "Subscribes to batches of HtmlOperations emitted in Full HTML Mode. Returns an unsubscribe function.",
    kind: "method",
    name: "subscribeHtmlOperations",
    parameters: [
      {
        name: "listener",
        type: {
          text: "(operations: readonly HtmlOperation[], meta: ChangeMeta) => void",
        },
      },
    ],
    return: { type: { text: "() => void" } },
  },
];

const SHARED_CANVAS_CSS_PARTS: readonly CemCssPart[] = [
  {
    description: "Scrollable workspace desk around the email paper.",
    name: "workspace",
  },
  { description: "The email paper canvas container.", name: "canvas" },
  { description: "Floating or docked left quick-add rail.", name: "left-rail" },
  { description: "Right Inspector panel card.", name: "inspector" },
  {
    description: "Right Inspector header containing breadcrumbs and title.",
    name: "inspector-head",
  },
  {
    description: "Scrollable body of the Right Inspector.",
    name: "inspector-body",
  },
  { description: "Add Blocks / Rows / Saved Rows panel.", name: "add-panel" },
  { description: "Rows outline drawer.", name: "rows-list" },
  {
    description: "Problems & pre-flight checklist panel in Check mode.",
    name: "check-panel",
  },
  {
    description:
      "Starter email picker screen when starting from an empty email.",
    name: "start-screen",
  },
];

const EDITOR_CSS_PARTS: readonly CemCssPart[] = [
  {
    description: "Outer editor frame container.",
    name: "frame",
  },
  {
    description:
      "Sticky editor top bar containing mode switchers, undo/redo, and header slots.",
    name: "top-bar",
  },
  ...SHARED_CANVAS_CSS_PARTS,
];

const SHELL_CSS_PARTS: readonly CemCssPart[] = [
  {
    description: "Outer Shell frame container.",
    name: "frame",
  },
  {
    description: "Exported top-bar header surface of the inner editor.",
    name: "header",
  },
  ...SHARED_CANVAS_CSS_PARTS,
  {
    description: "Shell email heading element.",
    name: "heading",
  },
  {
    description: 'Browser save status indicator ("Saved" / "Not saved").',
    name: "status",
  },
  {
    description: "Trailing Shell actions container (Export and More menus).",
    name: "actions",
  },
  {
    description: "Primary Export menu trigger button in the Shell header.",
    name: "export",
  },
  {
    description: "Export HTML action item inside the Shell Export menu.",
    name: "export-html",
  },
  {
    description: "Export JSON action item inside the Shell Export menu.",
    name: "export-json",
  },
  {
    description: "Import JSON action item inside the Shell More menu.",
    name: "import-json",
  },
  {
    description:
      "Container holding active Shell status or error message banners.",
    name: "messages",
  },
  {
    description: "Individual Shell status or error message banner.",
    name: "message",
  },
];

const toHtmlAttributes = (attrs: readonly CemAttribute[]) =>
  attrs.map((attr) => {
    const base = {
      description: attr.description,
      name: attr.name,
    };
    if (attr.name === "theme") {
      return {
        ...base,
        values: [{ name: "light" }, { name: "dark" }, { name: "auto" }],
      };
    }
    if (attr.name === "chrome") {
      return {
        ...base,
        values: [{ name: "floating" }, { name: "docked" }],
      };
    }
    if (attr.name === "preset") {
      return {
        ...base,
        values: [{ name: "studio" }, { name: "simple" }],
      };
    }
    if (attr.name === "not-on-device") {
      return {
        ...base,
        values: [{ name: "fold" }, { name: "fade" }, { name: "hide" }],
      };
    }
    return base;
  });

const EDITOR_ONLY_ATTRIBUTES: readonly CemAttribute[] = [
  {
    default: '"fold"',
    description:
      'How Rows and Blocks hidden on the active preview device display on the Canvas: "fold" (default), "fade", or "hide".',
    fieldName: "notOnDevice",
    name: "not-on-device",
    type: { text: '"fold" | "fade" | "hide"' },
  },
];

const EDITOR_ONLY_FIELDS: readonly CemField[] = [
  {
    attribute: "not-on-device",
    default: '"fold"',
    description:
      'How Rows and Blocks hidden on the active preview device display on the Canvas: "fold" (default), "fade", or "hide".',
    kind: "field",
    name: "notOnDevice",
    type: { text: "NotOnDevice | undefined" },
  },
];

/** Builds the CEM v2.1.0, VS Code HTML Custom Data, and VS Code CSS Custom Data payloads. */
export const buildEditorManifests = (themeSource: string) => {
  const cssProperties = extractCssProperties(themeSource);

  const customElementsManifest = {
    modules: [
      {
        declarations: [
          {
            attributes: [...EDITOR_ATTRIBUTES, ...EDITOR_ONLY_ATTRIBUTES],
            cssParts: EDITOR_CSS_PARTS,
            cssProperties,
            customElement: true,
            description:
              "Embeddable drag-and-drop email editor Web Component. Works in plain HTML, React, Vue, Svelte, and Angular.",
            events: SHARED_EVENTS,
            kind: "class",
            members: [
              ...SHARED_FIELDS,
              ...EDITOR_ONLY_FIELDS,
              ...SHARED_METHODS,
            ],
            name: "MailquiltEditor",
            slots: SHARED_SLOTS,
            superclass: { name: "LitElement", package: "lit" },
            tagName: "mailquilt-editor",
          },
          {
            attributes: [...EDITOR_ATTRIBUTES, ...SHELL_ONLY_ATTRIBUTES],
            cssParts: SHELL_CSS_PARTS,
            cssProperties,
            customElement: true,
            description:
              "Ready-made full email editor page wrapping <mailquilt-editor> with Export, Import, status banners, and optional browser saving.",
            events: SHARED_EVENTS,
            kind: "class",
            members: [
              ...SHARED_FIELDS,
              ...SHELL_ONLY_FIELDS,
              ...SHARED_METHODS,
            ],
            name: "MailquiltShell",
            slots: SHARED_SLOTS,
            superclass: { name: "LitElement", package: "lit" },
            tagName: "mailquilt-shell",
          },
        ],
        exports: [
          {
            declaration: { module: "dist/index.js", name: "MailquiltEditor" },
            kind: "js",
            name: "MailquiltEditor",
          },
          {
            declaration: { module: "dist/index.js", name: "MailquiltEditor" },
            kind: "custom-element-definition",
            name: "mailquilt-editor",
          },
          {
            declaration: { module: "dist/index.js", name: "MailquiltShell" },
            kind: "js",
            name: "MailquiltShell",
          },
          {
            declaration: { module: "dist/index.js", name: "MailquiltShell" },
            kind: "custom-element-definition",
            name: "mailquilt-shell",
          },
        ],
        kind: "javascript-module",
        path: "dist/index.js",
      },
    ],
    readme: "README.md",
    schemaVersion: "2.1.0",
  };

  const htmlCustomData = {
    tags: [
      {
        attributes: toHtmlAttributes([
          ...EDITOR_ATTRIBUTES,
          ...EDITOR_ONLY_ATTRIBUTES,
        ]),
        description:
          "Embeddable Mailquilt drag-and-drop email editor Web Component.",
        name: "mailquilt-editor",
        references: [
          {
            name: "Mailquilt Editor API",
            url: "https://editor.mailquilt.com/docs/api",
          },
        ],
      },
      {
        attributes: toHtmlAttributes([
          ...EDITOR_ATTRIBUTES,
          ...SHELL_ONLY_ATTRIBUTES,
        ]),
        description:
          "Full-page Mailquilt email editor Shell with Export, Import, messages, and browser saving.",
        name: "mailquilt-shell",
        references: [
          {
            name: "Mailquilt Shell Docs",
            url: "https://editor.mailquilt.com/docs/shell",
          },
        ],
      },
    ],
    version: 1.1,
  };

  const allParts = new Map<string, string>();
  for (const part of [...EDITOR_CSS_PARTS, ...SHELL_CSS_PARTS]) {
    if (!allParts.has(part.name)) {
      allParts.set(part.name, part.description);
    }
  }

  const cssCustomData = {
    properties: cssProperties.map((prop) => ({
      description: `${prop.description} Default: \`${prop.default}\`.`,
      name: prop.name,
      references: [
        {
          name: "Mailquilt Theme Tokens",
          url: "https://editor.mailquilt.com/docs/theme-tokens",
        },
      ],
    })),
    pseudoElements: [...allParts.entries()].map(([name, description]) => ({
      description,
      name: `::part(${name})`,
    })),
    version: 1.1,
  };

  return { cssCustomData, customElementsManifest, htmlCustomData };
};

/** Writes CEM and VS Code HTML/CSS custom data files into `outDir`. */
export const writeEditorManifests = (outDir: URL) => {
  const themeSource = readFileSync(
    new URL("src/theme.ts", import.meta.url),
    "utf-8"
  );
  const { cssCustomData, customElementsManifest, htmlCustomData } =
    buildEditorManifests(themeSource);

  writeFileSync(
    new URL("custom-elements.json", outDir),
    `${JSON.stringify(customElementsManifest)}\n`
  );
  writeFileSync(
    new URL("html-custom-data.json", outDir),
    `${JSON.stringify(htmlCustomData)}\n`
  );
  writeFileSync(
    new URL("css-custom-data.json", outDir),
    `${JSON.stringify(cssCustomData)}\n`
  );
};
