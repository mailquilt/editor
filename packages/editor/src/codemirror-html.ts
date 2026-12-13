import { defaultKeymap } from "@codemirror/commands";
import { html as htmlLang } from "@codemirror/lang-html";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  MatchDecorator,
  placeholder as cmPlaceholder,
  ViewPlugin,
} from "@codemirror/view";
import type { DecorationSet, ViewUpdate } from "@codemirror/view";
import { tags } from "@lezer/highlight";

export interface MountHtmlCodeEditorOptions {
  ariaLabel?: string | undefined;
  onChange: (nextHtml: string) => void;
  onStepHistory?: ((step: "redo" | "undo") => boolean) | undefined;
  parent: HTMLElement;
  placeholder?: string | undefined;
  value: string;
  wrap: boolean;
}

export interface HtmlCodeEditorHandle {
  readonly destroy: () => void;
  readonly focus: () => void;
  readonly setValue: (next: string) => void;
  readonly setWrap: (wrap: boolean) => void;
}

const MERGE_TAG_DECORATOR = new MatchDecorator({
  decoration: Decoration.mark({ class: "mq-cm-merge" }),
  regexp: /\{\{[^}\n]+\}\}|\*\|[^|\n]+\|\*/gu,
});

const mergeTagHighlights = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = MERGE_TAG_DECORATOR.createDeco(view);
    }

    update(update: ViewUpdate) {
      this.decorations = MERGE_TAG_DECORATOR.updateDeco(
        update,
        this.decorations
      );
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  }
);

const mailQuiltHighlightStyle = HighlightStyle.define([
  { color: "var(--_mq-cm-tag)", tag: [tags.tagName, tags.typeName] },
  { color: "var(--_mq-cm-attr)", tag: [tags.attributeName, tags.propertyName] },
  {
    color: "var(--_mq-cm-str)",
    tag: [tags.string, tags.attributeValue, tags.color, tags.number],
  },
  {
    color: "var(--_mq-cm-cmt)",
    fontStyle: "italic",
    tag: [tags.comment, tags.meta],
  },
  {
    color: "var(--_mq-cm-punct)",
    tag: [tags.angleBracket, tags.punctuation, tags.bracket, tags.operator],
  },
]);

const mailQuiltEditorTheme = EditorView.theme({
  "&": {
    backgroundColor: "var(--_mq-cm-bg)",
    color: "var(--mq-color-text)",
    fontFamily: "var(--_mq-font-family-code)",
    fontSize: "var(--_mq-cm-font-size, 12.5px)",
    height: "100%",
    lineHeight: "1.7",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-activeLine": {
    backgroundColor: "var(--_mq-cm-active-line)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--_mq-cm-active-line)",
    color: "var(--mq-color-text-muted)",
  },
  ".cm-content": {
    caretColor: "var(--mq-color-text)",
    padding: "12px 0",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--mq-color-text)",
  },
  ".cm-gutterElement": {
    minWidth: "40px",
    padding: "0 10px 0 8px",
  },
  ".cm-gutters": {
    backgroundColor: "var(--_mq-cm-gutter)",
    borderRight: "1px solid var(--mq-color-border)",
    color: "var(--_mq-cm-gutter-text)",
    fontVariantNumeric: "tabular-nums",
    userSelect: "none",
  },
  ".cm-line": {
    padding: "0 14px",
  },
  ".cm-matchingBracket": {
    backgroundColor: "var(--mq-color-accent-soft)",
    outline: "1px solid var(--mq-color-accent-strong)",
  },
  ".cm-placeholder": {
    color: "var(--mq-color-text-muted)",
  },
  ".cm-scroller": {
    fontFamily: "var(--_mq-font-family-code)",
    lineHeight: "1.7",
    overflow: "auto",
  },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, ::selection":
    {
      backgroundColor: "var(--mq-color-accent-soft)",
    },
  ".mq-cm-merge": {
    backgroundColor: "var(--_mq-cm-merge-bg)",
    borderRadius: "3px",
    color: "var(--_mq-cm-merge-fg)",
    fontWeight: "500",
    padding: "0 2px",
  },
});

export const mountHtmlCodeEditor = ({
  ariaLabel,
  onChange,
  onStepHistory,
  parent,
  placeholder,
  value,
  wrap,
}: MountHtmlCodeEditorOptions): HtmlCodeEditorHandle => {
  const wrapCompartment = new Compartment();
  let syncingExternal = false;

  const isApple =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad|iPod/iu.test(navigator.platform);

  const historyKeymap = onStepHistory
    ? [
        {
          key: "Mod-z",
          run: () => onStepHistory("undo"),
          stopPropagation: true,
        },
        {
          key: "Mod-Shift-z",
          run: () => onStepHistory("redo"),
          stopPropagation: true,
        },
        ...(isApple
          ? []
          : [
              {
                key: "Mod-y",
                run: () => onStepHistory("redo"),
                stopPropagation: true,
              },
            ]),
      ]
    : [];

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        indentOnInput(),
        bracketMatching(),
        htmlLang({ autoCloseTags: true, matchClosingTags: true }),
        syntaxHighlighting(mailQuiltHighlightStyle),
        mailQuiltEditorTheme,
        mergeTagHighlights,
        wrapCompartment.of(wrap ? EditorView.lineWrapping : []),
        ...(placeholder ? [cmPlaceholder(placeholder)] : []),
        EditorView.contentAttributes.of({
          ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
          "data-testid": "html-code-editor",
          spellcheck: "false",
        }),
        keymap.of([...historyKeymap, ...defaultKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !syncingExternal) {
            onChange(update.state.doc.toString());
          }
        }),
      ],
    }),
  });

  return {
    destroy: () => {
      view.destroy();
    },
    focus: () => {
      view.focus();
    },
    setValue: (next) => {
      const current = view.state.doc.toString();
      if (current === next) {
        return;
      }
      syncingExternal = true;
      try {
        const anchor = Math.min(view.state.selection.main.anchor, next.length);
        view.dispatch({
          changes: { from: 0, insert: next, to: current.length },
          selection: { anchor },
        });
      } finally {
        syncingExternal = false;
      }
    },
    setWrap: (nextWrap) => {
      view.dispatch({
        effects: wrapCompartment.reconfigure(
          nextWrap ? EditorView.lineWrapping : []
        ),
      });
    },
  };
};
