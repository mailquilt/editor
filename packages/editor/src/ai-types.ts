import type {
  BlocksDocument,
  BlockType,
  Command,
  EmailStyle,
} from "@mailquilt/core";

/**
 * Structural AI client and diff types accepted by `<mail-quilt>`,
 * `<mail-quilt-shell>`, and `@mailquilt/react`.
 *
 * These interfaces mirror `@mailquilt/ai`'s `MailQuiltAiClient` 100%
 * structurally without adding a runtime dependency on `@mailquilt/ai`, so AI
 * remains opt-in with zero bundle overhead when unused.
 */

/** Structured error codes returned by an AI client. */
export type EditorAiErrorCode =
  | "aborted"
  | "adapter-error"
  | "invalid-json"
  | "validation-failed"
  | "merge-tags-lost"
  | "unsafe-url";

/** Structured failure result returned by every AI client method. */
export interface EditorAiFailure {
  readonly ok: false;
  readonly code: EditorAiErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
}

/** Merge Tag metadata passed to AI operations. */
export interface EditorAiMergeTagInput {
  readonly name: string;
  readonly label?: string;
  readonly sample?: string;
  readonly unsubscribe?: boolean;
}

/** Selected canvas target passed to `proposeEdits`. */
export type EditorAiSelectionTarget =
  | { readonly blockId: string }
  | { readonly columnId: string }
  | { readonly rowId: string };

/** Contrast data attached to a Check Problem. */
export interface EditorAiCheckContrast {
  readonly color: string;
  readonly background: string;
  readonly ratio: number;
  readonly required: number;
}

/** Structural Check Problem input passed to `fixProblem`. */
export interface EditorAiCheckProblem {
  readonly code: string;
  readonly message: string;
  readonly rowId?: string;
  readonly columnId?: string;
  readonly blockId?: string;
  readonly field?: string;
  readonly mergeTag?: string;
  readonly contrast?: EditorAiCheckContrast;
  readonly linkText?: string;
}

/** Rewrite actions supported by `rewriteText`. */
export type EditorAiRewriteAction =
  | "shorten"
  | "expand"
  | "clearer"
  | "friendly"
  | "formal"
  | "fix-grammar"
  | "translate"
  | "custom";

/** One segment of an inline word-level diff for Text/Heading Blocks. */
export interface EditorAiTextDiffSegment {
  readonly kind: "equal" | "added" | "removed";
  readonly text: string;
}

export type EditorAiDiffEntryKind = "added" | "modified" | "removed";
export type EditorAiDiffEntryTarget = "row" | "block" | "email";

/** One user-reviewable change unit on the canvas. */
export interface EditorAiDiffEntry {
  readonly id: string;
  readonly kind: EditorAiDiffEntryKind;
  readonly target: EditorAiDiffEntryTarget;
  readonly rowId?: string;
  readonly blockId?: string;
  readonly blockType?: BlockType;
  readonly summary: string;
  readonly before?: unknown;
  readonly after?: unknown;
  readonly textDiff?: readonly EditorAiTextDiffSegment[];
  readonly commands: readonly Command[];
}

/** Validated diff plan returned by `proposeEdits` and `fixProblem`. */
export interface EditorAiDiffPlan {
  readonly entries: readonly EditorAiDiffEntry[];
  readonly previewDocument: BlocksDocument;
  readonly preservedMergeTags: readonly string[];
  readonly droppedMergeTags: readonly string[];
}

export interface EditorAiGenerateEmailInput {
  readonly prompt: string;
  readonly emailStyle?: EmailStyle;
  readonly mergeTags?: readonly EditorAiMergeTagInput[];
  readonly allowedImageUrls?: readonly string[];
  readonly signal?: AbortSignal;
}

export type EditorAiGenerateEmailResult =
  | {
      readonly ok: true;
      readonly document: BlocksDocument;
      readonly attempts: number;
    }
  | EditorAiFailure;

export interface EditorAiProposeEditsInput {
  readonly document: BlocksDocument;
  readonly prompt: string;
  readonly selection?: EditorAiSelectionTarget;
  readonly mergeTags?: readonly EditorAiMergeTagInput[];
  readonly preserveMergeTags?: boolean;
  readonly allowedImageUrls?: readonly string[];
  readonly signal?: AbortSignal;
}

export type EditorAiProposeEditsResult =
  | {
      readonly ok: true;
      readonly commands: readonly Command[];
      readonly diffPlan: EditorAiDiffPlan;
      readonly summary?: string;
      readonly attempts: number;
    }
  | EditorAiFailure;

export interface EditorAiRewriteTextInput {
  readonly text: string;
  readonly action: EditorAiRewriteAction;
  readonly instruction?: string;
  readonly targetLanguage?: string;
  readonly mergeTags?: readonly EditorAiMergeTagInput[];
  readonly signal?: AbortSignal;
}

export type EditorAiRewriteTextResult =
  | {
      readonly ok: true;
      readonly original: string;
      readonly suggested: string;
      readonly wordDiff: readonly EditorAiTextDiffSegment[];
      readonly attempts: number;
    }
  | EditorAiFailure;

export interface EditorAiExtractEmailStyleInput {
  readonly source: string;
  readonly url?: string;
  readonly signal?: AbortSignal;
}

export type EditorAiExtractEmailStyleResult =
  | {
      readonly ok: true;
      readonly style: EmailStyle;
      readonly command: Extract<Command, { type: "updateEmailStyle" }>;
      readonly settingsCommand?: Extract<
        Command,
        { type: "updateEmailSettings" }
      >;
      readonly summary: string;
      readonly attempts: number;
    }
  | EditorAiFailure;

export interface EditorAiFixProblemInput {
  readonly document: BlocksDocument;
  readonly problem: EditorAiCheckProblem;
  readonly mergeTags?: readonly EditorAiMergeTagInput[];
  readonly signal?: AbortSignal;
}

export type EditorAiFixProblemResult =
  | {
      readonly ok: true;
      readonly summary: string;
      readonly proposedValue: string;
      readonly commands: readonly Command[];
      readonly diffPlan: EditorAiDiffPlan;
      readonly attempts: number;
    }
  | EditorAiFailure;

/**
 * Validated AI client passed to `<mail-quilt>`'s `ai` property.
 * Structurally compatible with `MailQuiltAiClient` from `@mailquilt/ai`.
 */
export interface EditorAiClient {
  readonly generateEmail: (
    input: EditorAiGenerateEmailInput
  ) => Promise<EditorAiGenerateEmailResult>;
  readonly proposeEdits: (
    input: EditorAiProposeEditsInput
  ) => Promise<EditorAiProposeEditsResult>;
  readonly rewriteText: (
    input: EditorAiRewriteTextInput
  ) => Promise<EditorAiRewriteTextResult>;
  readonly extractEmailStyle: (
    input: EditorAiExtractEmailStyleInput
  ) => Promise<EditorAiExtractEmailStyleResult>;
  readonly fixProblem: (
    input: EditorAiFixProblemInput
  ) => Promise<EditorAiFixProblemResult>;
}
