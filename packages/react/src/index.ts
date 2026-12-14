"use client";

import type {
  EmailDocument,
  HostAppProperties,
  ImportEmailHandler,
  LocalPresenceState,
  MailQuiltChrome,
  MailQuiltPreset,
  MailQuiltTheme,
  MailQuilt as MailQuiltElement,
  MailQuiltShell as MailQuiltShellElement,
  ShellAction,
} from "@mailquilt/editor";
import { HOST_APP_PROPERTIES } from "@mailquilt/editor/internal";
import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect as useClientLayoutEffect,
  useRef,
  useState,
} from "react";
import type {
  AriaAttributes,
  DOMAttributes,
  ForwardedRef,
  HTMLAttributes,
  Ref,
} from "react";

export {
  BUILTIN_CUSTOM_BLOCKS,
  countdownBlock,
  defineCustomBlock,
} from "@mailquilt/editor/internal";
export type {
  ApplyRemoteResult,
  AvailableLocale,
  BackgroundImage,
  BackgroundImagePosition,
  BackgroundImageRepeat,
  BackgroundImageSize,
  BlocksDocument,
  BlockTranslationOverride,
  BrandCheckOptions,
  BrandColor,
  BrandFinding,
  BrokenLinkDetail,
  BuiltinMergeTagSyntax,
  ChangeMeta,
  ChangeOrigin,
  CheckAbortSignal,
  CheckEmailFix,
  CheckRule,
  CheckRuleContext,
  CollaboratorPresence,
  CommentAuthor,
  CommentMessage,
  CommentTarget,
  CommentThread,
  CompatibilityCheckOptions,
  CompatibilityDetail,
  CompatibilityFeature,
  ConditionOperator,
  ConditionRule,
  CountdownBlockProps,
  CountdownStyle,
  CreateCommentInput,
  CustomBlockCheckProblem,
  CustomBlockDefinition,
  CustomBlockRenderContext,
  CustomBlockValidationResult,
  CustomMergeTagSyntax,
  CustomRuleFinding,
  DeleteCommentInput,
  DisplayCondition,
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
  EmailDocument,
  HostAppProperties,
  HostFont,
  HtmlDocument,
  HtmlEmailSettings,
  HtmlOperation,
  ImagePickerContext,
  ImagePickerResult,
  ImportEmailFormat,
  ImportEmailHandler,
  ImportEmailResult,
  ImportHtmlHandler,
  ImportHtmlResult,
  ImportWarningLike,
  LinkChecker,
  LinkCheckResult,
  LoadHtmlOperationsResult,
  LoadOperationsResult,
  LocalPresenceState,
  LockConfig,
  MailQuilt as MailQuiltElement,
  MailQuiltChrome,
  MailQuiltPresenceEvent,
  MailQuiltPreset,
  MailQuiltShell as MailQuiltShellElement,
  MailQuiltStrings,
  MailQuiltTheme,
  MediaItem,
  MediaLibraryProvider,
  MediaListQuery,
  MediaListResult,
  MergeTagSyntax,
  Mode,
  Operation,
  PersonaEvaluationSummary,
  PluralOverrideId,
  PluralStringId,
  PresenceTarget,
  Problem,
  ProblemCode,
  ProblemSeverity,
  PublicSettingsField,
  PublicSettingsListItemField,
  PublicSettingsSelectOption,
  RemoteRefusalCode,
  ReplyCommentInput,
  ResolveCommentInput,
  RichTextCollaborationBinding,
  RichTextPluginContext,
  RichTextPluginProvider,
  RowLoop,
  SavedRow,
  SelectionTarget,
  ShellAction,
  StarterEmail,
  StringId,
  SyncedRowChangeDetail,
  TableCell,
  TestPersona,
  TextDirection,
  TranslationProgress,
  TranslationVariant,
} from "@mailquilt/editor";

/**
 * The Host app's properties, each of them, even when left out, so one taken
 * away is taken off the element, and the props that are left for the element.
 */
const splitHostApp = <Props extends HostAppProperties>(props: Props) => ({
  hostApp: Object.fromEntries(
    HOST_APP_PROPERTIES.map((name) => [name, props[name]])
  ) as HostAppProperties,
  rest: Object.fromEntries(
    Object.entries(props).filter(
      ([name]) => !HOST_APP_PROPERTIES.includes(name as keyof HostAppProperties)
    )
  ) as Omit<Props, keyof HostAppProperties>,
});

/** What both components take, the Host app's properties among them. */
interface EditorProps<Host> extends HostAppProperties {
  /** Optional slotted content for `slot="header-start"` and `slot="header-end"`. */
  children?: import("react").ReactNode;
  /** Floating Studio cards (`"floating"`, default) or flush docked rails (`"docked"`). */
  chrome?: MailQuiltChrome | undefined;
  /** Full Studio layout (`"studio"`, default) or distraction-free Simple writing sheet (`"simple"`). */
  preset?: MailQuiltPreset | undefined;
  /** Called after every edit (including undo, redo, and imports) with the updated Format `v7` `EmailDocument`. */
  onChange?: ((document: EmailDocument) => void) | undefined;
  /**
   * Why the editor refused a document, as `mq-error` says it, or why the
   * editor's code couldn't load.
   */
  onError?: ((reason: string) => void) | undefined;
  /**
   * Called whenever the local user's selection target, editing state, or mode
   * changes (`mq-presence`), ready to broadcast to collaborators.
   */
  onPresenceChange?: ((state: LocalPresenceState) => void) | undefined;
  /** The element, once the editor has loaded in the browser. */
  ref?: Ref<Host> | undefined;
  /**
   * The editor's built-in theme: `light`, the default, `dark`, or `auto`,
   * which follows the person's system. An attribute, so it's in the server's
   * HTML too.
   */
  theme?: MailQuiltTheme | undefined;
  /**
   * The Format `v7` `EmailDocument` (`BlocksDocument | HtmlDocument`) to open.
   * Passing back the exact document from `onChange` is ignored; passing a
   * different document loads it and clears undo history. `null`/`undefined`
   * empties the editor.
   */
  value?: EmailDocument | null | undefined;
}

/**
 * What else the element takes: `aria-*`, React's events, and the attributes
 * that mean something on it. Not those of form fields, such as `defaultValue`,
 * or of editable text, or `dir`, as the editor is left to right on any page.
 */
type ElementAttributes = AriaAttributes & {
  /** Declared here, because React 18's types don't have it. */
  inert?: boolean | undefined;
} & Omit<
    DOMAttributes<HTMLElement>,
    "children" | "dangerouslySetInnerHTML" | "onChange" | "onError"
  > &
  Pick<
    HTMLAttributes<HTMLElement>,
    | "className"
    | "hidden"
    | "id"
    | "lang"
    | "role"
    | "slot"
    | "style"
    | "suppressHydrationWarning"
    | "title"
  >;

/** Props accepted by the `<MailQuilt>` React component. */
export type MailQuiltProps = EditorProps<MailQuiltElement> & ElementAttributes;

/** Props accepted by the `<MailQuiltShell>` React component. */
export interface MailQuiltShellProps
  extends EditorProps<MailQuiltShellElement>, ElementAttributes {
  /** The Shell's buttons to show. All of them when left out, none when empty. */
  actions?: readonly ShellAction[] | undefined;
  /** The text in the Shell's header. "Email" when left out. */
  heading?: string | undefined;
  /** Opt-in multi-format importer (e.g. `importEmail` from `@mailquilt/importers`). */
  importEmail?: ImportEmailHandler | undefined;
  /** Where the Shell keeps the email in the browser. Without it, nothing is stored. */
  saveKey?: string | undefined;
}

/**
 * A layout effect in the browser. React 18 warns of one on a server, where
 * effects never run, so there it's `useEffect`, which doesn't.
 */
const useLayoutEffect =
  typeof window === "undefined" ? useEffect : useClientLayoutEffect;

/** Only called from an effect, so a server never runs the editor. */
const loadEditor = () => import("@mailquilt/editor");

/**
 * Connects `<mail-quilt>` or `<mail-quilt-shell>` to the props they share, once
 * the editor has loaded. Returns the ref for the rendered element.
 */
const useEditorElement = <
  Host extends MailQuiltElement | MailQuiltShellElement,
>({
  hostApp,
  importEmail,
  onChange,
  onError,
  onPresenceChange,
  ref,
  value,
}: Omit<EditorProps<Host>, keyof HostAppProperties> & {
  hostApp: HostAppProperties;
  importEmail?: ImportEmailHandler | undefined;
}) => {
  const [element, setElement] = useState<Host | null>(null);
  const [loaded, setLoaded] = useState(false);
  const editor = loaded ? element : null;
  // The newest, for a load that fails after a later render.
  const reportError = useRef(onError);
  const appliedHostApp = useRef<{
    editor: Host;
    values: HostAppProperties;
  } | null>(null);
  useLayoutEffect(() => {
    reportError.current = onError;
  });

  useEffect(() => {
    let unmounted = false;
    const load = async () => {
      try {
        await loadEditor();
        if (!unmounted) {
          setLoaded(true);
        }
      } catch (error) {
        // Unmounted, or mounted again by StrictMode, which reports it instead.
        if (unmounted) {
          return;
        }
        // With nowhere to report it, it stays an unhandled rejection.
        if (!reportError.current) {
          throw error;
        }
        const reason = error instanceof Error ? error.message : String(error);
        reportError.current(`The editor couldn't load: ${reason}`);
      }
    };
    load();
    return () => {
      // oxlint-disable-next-line react/immutability -- React's own pattern for ignoring an effect's late result.
      unmounted = true;
    };
  }, []);

  useLayoutEffect(() => {
    if (!(editor && onChange)) {
      return;
    }
    const listener = ({ detail }: HTMLElementEventMap["mq-change"]) =>
      onChange(detail.document);
    editor.addEventListener("mq-change", listener);
    return () => editor.removeEventListener("mq-change", listener);
  }, [editor, onChange]);

  // Before `value` is set, or a refused first document goes unheard.
  useLayoutEffect(() => {
    if (!(editor && onError)) {
      return;
    }
    const listener = ({ detail }: HTMLElementEventMap["mq-error"]) =>
      onError(detail.reason);
    editor.addEventListener("mq-error", listener);
    return () => editor.removeEventListener("mq-error", listener);
  }, [editor, onError]);

  useLayoutEffect(() => {
    if (!(editor && onPresenceChange)) {
      return;
    }
    const listener = ({ detail }: HTMLElementEventMap["mq-presence"]) =>
      onPresenceChange(detail);
    editor.addEventListener("mq-presence", listener);
    return () => editor.removeEventListener("mq-presence", listener);
  }, [editor, onPresenceChange]);

  // Only write Host app properties that changed since the last commit (or on
  // first mount of an element), avoiding redundant writes on every render.
  useLayoutEffect(() => {
    if (!editor) {
      appliedHostApp.current = null;
      return;
    }
    const previous =
      appliedHostApp.current?.editor === editor
        ? appliedHostApp.current.values
        : undefined;
    for (const name of HOST_APP_PROPERTIES) {
      const next = hostApp[name];
      if (!previous || !Object.is(previous[name], next)) {
        Object.assign(editor, { [name]: next });
      }
    }
    if (editor && "importEmail" in editor) {
      Object.assign(editor, { importEmail });
    }
    appliedHostApp.current = { editor, values: hostApp };
  });

  // In the commit, because an effect can run after the next key. The editor
  // would then see an older document, load it and lose that key and undo history.
  useLayoutEffect(() => {
    if (editor) {
      // oxlint-disable-next-line react/immutability -- A DOM element in state, not data React renders from.
      editor.value = value;
    }
  }, [editor, value]);

  // Last, so a callback ref gets an element that already has its email, and with
  // nothing until then, because a ref is otherwise never called with `null` first.
  useImperativeHandle<Host | null, Host | null>(
    editor ? ref : undefined,
    () => editor,
    [editor]
  );

  return setElement;
};

/**
 * The element's attributes, in a form React 18 and 19 render the same. React 18
 * writes a custom element's props as they're given, so `className` would be a
 * `classname` attribute, and `false` the text "false", which still hides the
 * element or makes it inert.
 */
const elementAttributes = ({
  className,
  hidden,
  inert,
  ...rest
}: ElementAttributes) => ({
  ...Object.fromEntries(
    Object.entries(rest).map(([name, value]) => [
      name,
      name.startsWith("aria-") && typeof value === "boolean"
        ? String(value)
        : value,
    ])
  ),
  class: className,
  hidden: hidden || undefined,
  inert: inert || undefined,
});

/** The editor. Its `ref` comes as an argument, as React 18 has no `ref` prop. */
const Editor = (
  {
    children,
    onChange,
    onError,
    onPresenceChange,
    value,
    ...props
  }: MailQuiltProps,
  ref: ForwardedRef<MailQuiltElement>
) => {
  const { hostApp, rest } = splitHostApp(props);
  return createElement(
    "mail-quilt",
    {
      ...elementAttributes(rest),
      ref: useEditorElement({
        hostApp,
        onChange,
        onError,
        onPresenceChange,
        ref,
        value,
      }),
    },
    children
  );
};

/** The Shell. Its `ref` comes as an argument, as React 18 has no `ref` prop. */
const Shell = (
  {
    actions,
    children,
    heading,
    importEmail,
    onChange,
    onError,
    onPresenceChange,
    saveKey,
    value,
    ...props
  }: MailQuiltShellProps,
  ref: ForwardedRef<MailQuiltShellElement>
) => {
  const { hostApp, rest } = splitHostApp(props);
  // React's types only know the attributes of built-in elements.
  const attributes: Record<string, unknown> = {
    ...elementAttributes(rest),
    actions: actions?.join(" "),
    heading,
    "save-key": saveKey,
  };
  return createElement(
    "mail-quilt-shell",
    {
      ...attributes,
      ref: useEditorElement({
        hostApp,
        importEmail,
        onChange,
        onError,
        onPresenceChange,
        ref,
        value,
      }),
    },
    children
  );
};

/**
 * Embeddable Mail Quilt drag-and-drop email editor for React 18 and 19.
 * Renders an empty `<mail-quilt>` element safely during SSR and upgrades
 * automatically in the browser.
 */
export const MailQuilt = forwardRef(Editor);
MailQuilt.displayName = "MailQuilt";

/**
 * A ready-made editor page: the editor with a header, Import and Export, and
 * messages. Its attributes are on the server's HTML, so the Shell has them
 * when it starts in the browser.
 */
export const MailQuiltShell = forwardRef(Shell);
MailQuiltShell.displayName = "MailQuiltShell";
