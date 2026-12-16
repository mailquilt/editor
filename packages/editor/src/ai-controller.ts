import type { ApplyResult, BlocksDocument, Command } from "@mailquilt/core";

import {
  aiProblemKey,
  buildGeneratedEmailDiffPlan,
  collectReconciledCommands,
  isAiFixableProblem,
} from "./ai-diff-plan.js";
import type {
  EditorAiCheckProblem,
  EditorAiClient,
  EditorAiDiffEntry,
  EditorAiDiffPlan,
  EditorAiExtractEmailStyleResult,
  EditorAiFixProblemResult,
  EditorAiMergeTagInput,
  EditorAiRewriteAction,
  EditorAiRewriteTextResult,
  EditorAiSelectionTarget,
} from "./ai-types.js";
import type { Announcements } from "./announcements.js";
import type { EditorFocus } from "./focus.js";
import type { Text } from "./text.js";

/**
 * State controller for Mailquilt 0.6.0 AI features:
 * - AI Composer Drawer (empty email generation, iterative edits, style extraction)
 * - Visual Canvas Diffs (per-entry & batch accept/reject, 1-undo-step commits)
 * - Inline Text Rewrite (format bar popover / phone sheet)
 * - 1-Click Check Auto-Fix (per-Problem inline preview & apply)
 */

export type AiDrawerMode = "chat" | "extractStyle";

export interface AiChatMessage {
  readonly id: number;
  readonly preservedMergeTags?: readonly string[];
  readonly role: "assistant" | "user";
  readonly text: string;
}

export interface AiActiveDiff {
  readonly applyError:
    | { readonly id: number; readonly message: string }
    | undefined;
  readonly droppedMergeTags: readonly string[];
  readonly entries: readonly EditorAiDiffEntry[];
  readonly preservedMergeTags: readonly string[];
  readonly previewDocument: BlocksDocument;
}

export interface AiDrawerState {
  readonly error:
    | {
        readonly id: number;
        readonly message: string;
        readonly retry: () => void;
      }
    | undefined;
  readonly extractResult:
    | Extract<EditorAiExtractEmailStyleResult, { readonly ok: true }>
    | undefined;
  readonly extractSource: string;
  readonly extractUrl: string;
  readonly fromKeyboard?: boolean;
  readonly loadingKind: "edits" | "extractStyle" | "generate" | undefined;
  readonly messages: readonly AiChatMessage[];
  readonly mode: AiDrawerMode;
  readonly open: boolean;
  readonly prompt: string;
  readonly status: "error" | "idle" | "loading";
}

export interface AiRewriteState {
  readonly action: EditorAiRewriteAction | undefined;
  readonly blockId: string;
  readonly customInstruction: string;
  readonly error: { readonly id: number; readonly message: string } | undefined;
  readonly from: number;
  readonly hasPartialMarks: boolean;
  readonly isWholeBlock: boolean;
  readonly language: string;
  readonly originalText: string;
  readonly result:
    | Extract<EditorAiRewriteTextResult, { readonly ok: true }>
    | undefined;
  readonly showTranslate: boolean;
  readonly status: "error" | "idle" | "loading" | "preview";
  readonly to: number;
}

export interface AiCheckProblemFixState {
  readonly error: { readonly id: number; readonly message: string } | undefined;
  readonly problem: EditorAiCheckProblem;
  readonly result:
    | Extract<EditorAiFixProblemResult, { readonly ok: true }>
    | undefined;
  readonly status: "error" | "loading" | "preview";
}

export interface AiRewriteTarget {
  readonly blockId: string;
  readonly from: number;
  readonly hasPartialMarks?: boolean;
  readonly isWholeBlock: boolean;
  readonly text: string;
  readonly to: number;
}

export interface AiControllerHost {
  readonly ai: () => EditorAiClient | undefined;
  readonly announcements: Pick<Announcements, "say">;
  readonly applyBatch: (commands: readonly Command[]) => ApplyResult;
  readonly canEditMode?: () => boolean;
  readonly email: () => BlocksDocument | undefined;
  readonly ensureEditMode?: () => void;
  readonly focus: Pick<EditorFocus, "focus" | "focusWhenRendered">;
  readonly hideEmailStyle?: () => boolean;
  readonly isPhone?: () => boolean;
  readonly mergeTags: () => readonly EditorAiMergeTagInput[] | undefined;
  readonly onBeforeOpenDrawer?: () => void;
  readonly onBeforeOpenRewrite?: () => void;
  readonly onMarkStarted?: () => void;
  readonly replaceRewriteRange: (
    blockId: string,
    from: number,
    to: number,
    suggested: string,
    isWholeBlock: boolean
  ) => boolean;
  readonly requestUpdate: () => void;
  readonly rewriteTarget: () => AiRewriteTarget | undefined;
  readonly selection: () => EditorAiSelectionTarget | undefined;
  readonly text: Text;
}

const errorMessageOf = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }
  return fallback;
};

const initialDrawerState = (): AiDrawerState => ({
  error: undefined,
  extractResult: undefined,
  extractSource: "",
  extractUrl: "",
  loadingKind: undefined,
  messages: [],
  mode: "chat",
  open: false,
  prompt: "",
  status: "idle",
});

export const createAiController = (host: AiControllerHost) => {
  let drawer: AiDrawerState = initialDrawerState();
  let diff: AiActiveDiff | undefined;
  let rewrite: AiRewriteState | undefined;
  const checkFixes = new Map<string, AiCheckProblemFixState>();
  const checkAborts = new Map<string, AbortController>();
  const checkGenerations = new Map<string, number>();

  let drawerAbort: AbortController | undefined;
  let drawerGeneration = 0;
  let documentVersion = 0;
  let rewriteAbort: AbortController | undefined;
  let rewriteGeneration = 0;
  let messageSeq = 0;
  let errorSeq = 0;
  let committing = false;

  const abortDrawer = () => {
    drawerGeneration += 1;
    drawerAbort?.abort();
    drawerAbort = undefined;
  };

  const abortRewrite = () => {
    rewriteGeneration += 1;
    rewriteAbort?.abort();
    rewriteAbort = undefined;
  };

  const abortAllCheckFixes = () => {
    for (const controller of checkAborts.values()) {
      controller.abort();
    }
    checkAborts.clear();
    for (const [key, gen] of checkGenerations) {
      checkGenerations.set(key, gen + 1);
    }
    checkFixes.clear();
  };

  const addMessage = (
    role: "assistant" | "user",
    text: string,
    preservedMergeTags?: readonly string[]
  ) => {
    messageSeq += 1;
    drawer = {
      ...drawer,
      messages: [
        ...drawer.messages,
        {
          id: messageSeq,
          ...(preservedMergeTags && preservedMergeTags.length > 0
            ? { preservedMergeTags }
            : {}),
          role,
          text,
        },
      ],
    };
  };

  const commitCommands = (commands: readonly Command[]): ApplyResult => {
    committing = true;
    try {
      return host.applyBatch(commands);
    } finally {
      committing = false;
    }
  };

  const openDrawer = (fromKeyboard = false) => {
    if (!host.ai()) {
      return;
    }
    const forceStyleOnly = host.canEditMode ? !host.canEditMode() : false;
    const hideStyle = Boolean(host.hideEmailStyle?.());
    if (forceStyleOnly && hideStyle) {
      return;
    }
    host.onBeforeOpenDrawer?.();
    let nextMode: AiDrawerMode = drawer.mode;
    if (forceStyleOnly) {
      nextMode = "extractStyle";
    } else if (hideStyle && drawer.mode === "extractStyle") {
      nextMode = "chat";
    }
    drawer = {
      ...drawer,
      fromKeyboard,
      mode: nextMode,
      open: true,
    };
    host.focus.focusWhenRendered(
      { on: "aiPrompt" },
      { focusVisible: fromKeyboard }
    );
    host.requestUpdate();
  };

  const closeDrawer = (returnFocus = false, fromKeyboard = false) => {
    if (!drawer.open) {
      return;
    }
    if (drawer.status === "loading") {
      abortDrawer();
    }
    drawer = {
      ...drawer,
      loadingKind: undefined,
      open: false,
      status: drawer.status === "loading" ? "idle" : drawer.status,
    };
    if (returnFocus) {
      host.focus.focusWhenRendered(
        { on: "aiToggle" },
        { focusVisible: fromKeyboard }
      );
    }
    host.requestUpdate();
  };

  const toggleDrawer = (fromKeyboard = false) => {
    if (!host.ai()) {
      return;
    }
    if (drawer.open) {
      closeDrawer(true, fromKeyboard);
    } else {
      openDrawer(fromKeyboard);
    }
  };

  const setDrawerMode = (mode: AiDrawerMode) => {
    if (mode === "extractStyle" && host.hideEmailStyle?.()) {
      return;
    }
    if (drawer.mode === mode) {
      return;
    }
    if (drawer.status === "loading") {
      abortDrawer();
    }
    drawer = {
      ...drawer,
      error: undefined,
      loadingKind: undefined,
      mode,
      status: "idle",
    };
    host.requestUpdate();
  };

  const setPrompt = (prompt: string) => {
    drawer = { ...drawer, prompt };
    host.requestUpdate();
  };

  const setExtractSource = (extractSource: string) => {
    drawer = { ...drawer, extractSource };
    host.requestUpdate();
  };

  const setExtractUrl = (extractUrl: string) => {
    drawer = { ...drawer, extractUrl };
    host.requestUpdate();
  };

  const stopDrawerRequest = () => {
    if (drawer.status !== "loading") {
      return;
    }
    abortDrawer();
    drawer = { ...drawer, loadingKind: undefined, status: "idle" };
    host.announcements.say(host.text("ai.saidStopped"));
    host.requestUpdate();
  };

  const setDrawerError = (message: string, retry: () => void) => {
    errorSeq += 1;
    drawer = {
      ...drawer,
      error: { id: errorSeq, message, retry },
      loadingKind: undefined,
      status: "error",
    };
    host.requestUpdate();
  };

  const activateDiffPlan = (plan: EditorAiDiffPlan, summaryText: string) => {
    if (plan.entries.length === 0) {
      addMessage("assistant", host.text("ai.noChanges"));
      drawer = { ...drawer, loadingKind: undefined, status: "idle" };
      host.requestUpdate();
      return;
    }
    host.ensureEditMode?.();
    diff = {
      applyError: undefined,
      droppedMergeTags: plan.droppedMergeTags,
      entries: plan.entries,
      preservedMergeTags: plan.preservedMergeTags,
      previewDocument: plan.previewDocument,
    };
    addMessage("assistant", summaryText, plan.preservedMergeTags);
    drawer = {
      ...drawer,
      loadingKind: undefined,
      open: host.isPhone?.() ? false : drawer.open,
      status: "idle",
    };
    host.announcements.say(
      plan.entries.length === 1
        ? host.text("ai.saidProposedOne")
        : host.text("ai.saidProposedMany", { count: plan.entries.length })
    );
    host.focus.focusWhenRendered({ on: "aiDiffEntry" });
    host.requestUpdate();
  };

  const runGenerateEmail = async (promptText: string, recordUser = true) => {
    const client = host.ai();
    const doc = host.email();
    if (!(client && doc)) {
      return;
    }
    abortDrawer();
    const generation = drawerGeneration;
    const startDocVersion = documentVersion;
    const controller = new AbortController();
    drawerAbort = controller;
    if (recordUser) {
      addMessage("user", promptText);
    }
    drawer = {
      ...drawer,
      error: undefined,
      loadingKind: "generate",
      mode: "chat",
      open: true,
      prompt: "",
      status: "loading",
    };
    host.announcements.say(host.text("ai.thinkingGenerate"));
    host.requestUpdate();

    try {
      const result = await client.generateEmail({
        emailStyle: doc.settings.style,
        mergeTags: host.mergeTags(),
        prompt: promptText,
        signal: controller.signal,
      });
      if (
        generation !== drawerGeneration ||
        documentVersion !== startDocVersion
      ) {
        return;
      }
      if (!result.ok) {
        if (result.code === "aborted") {
          drawer = { ...drawer, loadingKind: undefined, status: "idle" };
          host.requestUpdate();
          return;
        }
        drawer = { ...drawer, prompt: promptText };
        setDrawerError(result.message, () => {
          void runGenerateEmail(promptText, false);
        });
        return;
      }
      const plan = buildGeneratedEmailDiffPlan(doc, result.document, host.text);
      host.onMarkStarted?.();
      const count = plan.entries.length;
      const summary =
        count === 1
          ? host.text("ai.generatedSummaryOne")
          : host.text("ai.generatedSummaryMany", { count });
      activateDiffPlan(plan, summary);
    } catch (error) {
      if (generation !== drawerGeneration || controller.signal.aborted) {
        return;
      }
      drawer = { ...drawer, prompt: promptText };
      setDrawerError(
        errorMessageOf(error, host.text("ai.errorFallback")),
        () => {
          void runGenerateEmail(promptText, false);
        }
      );
    }
  };

  const runProposeEdits = async (promptText: string, recordUser = true) => {
    const client = host.ai();
    const doc = host.email();
    if (!(client && doc)) {
      return;
    }
    abortDrawer();
    const generation = drawerGeneration;
    const startDocVersion = documentVersion;
    const controller = new AbortController();
    drawerAbort = controller;
    if (recordUser) {
      addMessage("user", promptText);
    }
    drawer = {
      ...drawer,
      error: undefined,
      loadingKind: "edits",
      mode: "chat",
      open: true,
      prompt: "",
      status: "loading",
    };
    host.announcements.say(host.text("ai.thinkingEdits"));
    host.requestUpdate();

    try {
      const result = await client.proposeEdits({
        document: doc,
        mergeTags: host.mergeTags(),
        prompt: promptText,
        selection: host.selection(),
        signal: controller.signal,
      });
      if (
        generation !== drawerGeneration ||
        documentVersion !== startDocVersion
      ) {
        return;
      }
      if (!result.ok) {
        if (result.code === "aborted") {
          drawer = { ...drawer, loadingKind: undefined, status: "idle" };
          host.requestUpdate();
          return;
        }
        drawer = { ...drawer, prompt: promptText };
        setDrawerError(result.message, () => {
          void runProposeEdits(promptText, false);
        });
        return;
      }
      const count = result.diffPlan.entries.length;
      const fallbackSummary =
        count === 1
          ? host.text("ai.proposedSummaryOne")
          : host.text("ai.proposedSummaryMany", { count });
      activateDiffPlan(
        result.diffPlan,
        result.summary?.trim() || fallbackSummary
      );
    } catch (error) {
      if (generation !== drawerGeneration || controller.signal.aborted) {
        return;
      }
      drawer = { ...drawer, prompt: promptText };
      setDrawerError(
        errorMessageOf(error, host.text("ai.errorFallback")),
        () => {
          void runProposeEdits(promptText, false);
        }
      );
    }
  };

  const submitPrompt = async (overridePrompt?: string): Promise<void> => {
    const promptText = (overridePrompt ?? drawer.prompt).trim();
    const doc = host.email();
    if (!promptText || !doc || !host.ai()) {
      return;
    }
    await (doc.rows.length === 0
      ? runGenerateEmail(promptText)
      : runProposeEdits(promptText));
  };

  const runExtractEmailStyle = async () => {
    if (host.hideEmailStyle?.()) {
      return;
    }
    const client = host.ai();
    const source = drawer.extractSource.trim();
    const url = drawer.extractUrl.trim() || undefined;
    if (!(client && source)) {
      return;
    }
    abortDrawer();
    const generation = drawerGeneration;
    const controller = new AbortController();
    drawerAbort = controller;
    drawer = {
      ...drawer,
      error: undefined,
      extractResult: undefined,
      loadingKind: "extractStyle",
      status: "loading",
    };
    host.announcements.say(host.text("ai.thinkingStyle"));
    host.requestUpdate();

    try {
      const result = await client.extractEmailStyle({
        signal: controller.signal,
        source,
        ...(url ? { url } : {}),
      });
      if (generation !== drawerGeneration || host.hideEmailStyle?.()) {
        return;
      }
      if (!result.ok) {
        if (result.code === "aborted") {
          drawer = { ...drawer, loadingKind: undefined, status: "idle" };
          host.requestUpdate();
          return;
        }
        setDrawerError(result.message, () => {
          void runExtractEmailStyle();
        });
        return;
      }
      drawer = {
        ...drawer,
        extractResult: result,
        loadingKind: undefined,
        status: "idle",
      };
      host.requestUpdate();
    } catch (error) {
      if (generation !== drawerGeneration || controller.signal.aborted) {
        return;
      }
      setDrawerError(
        errorMessageOf(error, host.text("ai.errorFallback")),
        () => {
          void runExtractEmailStyle();
        }
      );
    }
  };

  const applyExtractedStyle = () => {
    if (host.hideEmailStyle?.()) {
      return;
    }
    const extracted = drawer.extractResult;
    if (!extracted) {
      return;
    }
    const commands: Command[] = [extracted.command];
    if (extracted.settingsCommand) {
      commands.push(extracted.settingsCommand);
    }
    const applied = commitCommands(commands);
    if (!applied.ok) {
      setDrawerError(host.text("ai.applyFailed"), () => applyExtractedStyle());
      return;
    }
    drawer = {
      ...drawer,
      error: undefined,
      extractResult: undefined,
      status: "idle",
    };
    host.announcements.say(host.text("ai.saidStyleApplied"));
    host.requestUpdate();
  };

  const dismissExtractedStyle = () => {
    drawer = { ...drawer, extractResult: undefined };
    host.requestUpdate();
  };

  const focusAfterDiffStep = (
    remaining: readonly EditorAiDiffEntry[],
    removedIndex: number,
    fromKeyboard: boolean
  ) => {
    if (remaining.length > 0) {
      const next =
        remaining[Math.min(removedIndex, remaining.length - 1)] ?? remaining[0];
      host.focus.focusWhenRendered(
        { entryId: next?.id, on: "aiDiffEntry" },
        { focusVisible: fromKeyboard }
      );
      return;
    }
    host.focus.focusWhenRendered(
      drawer.open ? { on: "aiPrompt" } : { on: "emailTools" },
      { focusVisible: fromKeyboard }
    );
  };

  const acceptDiffEntry = (entryId: string, fromKeyboard = false) => {
    const current = diff;
    const doc = host.email();
    if (!(current && doc)) {
      return;
    }
    const index = current.entries.findIndex((item) => item.id === entryId);
    const entry = index === -1 ? undefined : current.entries[index];
    if (!entry) {
      return;
    }
    const commands = collectReconciledCommands(doc, [entry]);
    const applied = commitCommands(commands);
    if (!applied.ok) {
      errorSeq += 1;
      diff = {
        ...current,
        applyError: { id: errorSeq, message: host.text("ai.applyFailed") },
      };
      host.requestUpdate();
      return;
    }
    const remaining = current.entries.filter((item) => item.id !== entryId);
    diff =
      remaining.length === 0
        ? undefined
        : { ...current, applyError: undefined, entries: remaining };
    host.announcements.say(host.text("ai.saidChangeApplied"));
    focusAfterDiffStep(remaining, index, fromKeyboard);
    host.requestUpdate();
  };

  const rejectDiffEntry = (entryId: string, fromKeyboard = false) => {
    const current = diff;
    if (!current) {
      return;
    }
    const index = current.entries.findIndex((item) => item.id === entryId);
    if (index === -1) {
      return;
    }
    const remaining = current.entries.filter((item) => item.id !== entryId);
    diff =
      remaining.length === 0
        ? undefined
        : { ...current, applyError: undefined, entries: remaining };
    host.announcements.say(host.text("ai.saidChangeDismissed"));
    focusAfterDiffStep(remaining, index, fromKeyboard);
    host.requestUpdate();
  };

  const acceptAllDiffs = (fromKeyboard = false) => {
    const current = diff;
    const doc = host.email();
    if (!(current && doc && current.entries.length > 0)) {
      return;
    }
    const count = current.entries.length;
    const commands = collectReconciledCommands(doc, current.entries);
    const applied = commitCommands(commands);
    if (!applied.ok) {
      errorSeq += 1;
      diff = {
        ...current,
        applyError: { id: errorSeq, message: host.text("ai.applyFailed") },
      };
      host.requestUpdate();
      return;
    }
    diff = undefined;
    host.announcements.say(
      count === 1
        ? host.text("ai.saidAppliedOne")
        : host.text("ai.saidAppliedMany", { count })
    );
    host.focus.focusWhenRendered(
      drawer.open ? { on: "aiPrompt" } : { on: "emailTools" },
      { focusVisible: fromKeyboard }
    );
    host.requestUpdate();
  };

  const rejectAllDiffs = (returnFocus = false, fromKeyboard = false) => {
    if (!diff) {
      return;
    }
    diff = undefined;
    host.announcements.say(host.text("ai.saidDismissedAll"));
    if (returnFocus) {
      host.focus.focusWhenRendered(
        drawer.open ? { on: "aiPrompt" } : { on: "emailTools" },
        { focusVisible: fromKeyboard }
      );
    }
    host.requestUpdate();
  };

  // --- Inline Text Rewrite ---

  const closeRewrite = (returnFocus = true) => {
    if (!rewrite) {
      return;
    }
    abortRewrite();
    rewrite = undefined;
    if (returnFocus) {
      host.focus.focus({ on: "text" });
    }
    host.requestUpdate();
  };

  const openRewrite = () => {
    if (!host.ai()) {
      return;
    }
    if (rewrite) {
      closeRewrite(true);
      return;
    }
    const target = host.rewriteTarget();
    if (!target || target.text.trim().length === 0) {
      return;
    }
    host.onBeforeOpenRewrite?.();
    abortRewrite();
    rewrite = {
      action: undefined,
      blockId: target.blockId,
      customInstruction: "",
      error: undefined,
      from: target.from,
      hasPartialMarks: Boolean(target.hasPartialMarks),
      isWholeBlock: target.isWholeBlock,
      language: host.text("ai.langSpanish"),
      originalText: target.text,
      result: undefined,
      showTranslate: false,
      status: "idle",
      to: target.to,
    };
    host.focus.focusWhenRendered({ on: "aiRewrite" });
    host.requestUpdate();
  };

  const setRewriteCustom = (customInstruction: string) => {
    if (!rewrite) {
      return;
    }
    rewrite = { ...rewrite, customInstruction };
    host.requestUpdate();
  };

  const setRewriteLanguage = (language: string) => {
    if (!rewrite) {
      return;
    }
    rewrite = { ...rewrite, language };
    host.requestUpdate();
  };

  const toggleRewriteTranslate = () => {
    if (!rewrite) {
      return;
    }
    rewrite = {
      ...rewrite,
      error: undefined,
      showTranslate: !rewrite.showTranslate,
    };
    host.requestUpdate();
  };

  const setRewriteError = (message: string) => {
    if (!rewrite) {
      return;
    }
    errorSeq += 1;
    rewrite = {
      ...rewrite,
      error: { id: errorSeq, message },
      status: "error",
    };
    host.requestUpdate();
  };

  const resolveRewriteArgs = (
    current: AiRewriteState,
    action: EditorAiRewriteAction,
    options?: { instruction?: string; targetLanguage?: string }
  ) => {
    const instruction =
      options?.instruction ??
      (action === "custom" ? current.customInstruction.trim() : undefined);
    const targetLanguage =
      options?.targetLanguage ??
      (action === "translate" ? current.language.trim() : undefined);
    if (
      (action === "custom" && !instruction) ||
      (action === "translate" && !targetLanguage)
    ) {
      return;
    }
    return { instruction, targetLanguage };
  };

  const runRewrite = async (
    action: EditorAiRewriteAction,
    options?: { instruction?: string; targetLanguage?: string }
  ) => {
    const client = host.ai();
    const current = rewrite;
    const args = current && resolveRewriteArgs(current, action, options);
    if (!(client && current && args)) {
      return;
    }
    abortRewrite();
    const generation = rewriteGeneration;
    const controller = new AbortController();
    rewriteAbort = controller;
    rewrite = {
      ...current,
      action,
      error: undefined,
      result: undefined,
      showTranslate: action === "translate",
      status: "loading",
    };
    host.requestUpdate();

    try {
      const result = await client.rewriteText({
        action,
        ...(args.instruction ? { instruction: args.instruction } : {}),
        mergeTags: host.mergeTags(),
        signal: controller.signal,
        ...(args.targetLanguage ? { targetLanguage: args.targetLanguage } : {}),
        text: current.originalText,
      });
      if (generation !== rewriteGeneration || !rewrite) {
        return;
      }
      if (!result.ok) {
        if (result.code === "aborted") {
          rewrite = { ...rewrite, status: "idle" };
          host.requestUpdate();
          return;
        }
        setRewriteError(result.message);
        return;
      }
      rewrite = {
        ...rewrite,
        error: undefined,
        result,
        status: "preview",
      };
      host.announcements.say(host.text("ai.saidRewriteReady"));
      host.focus.focusWhenRendered({ on: "aiRewrite" });
      host.requestUpdate();
    } catch (error) {
      if (
        generation !== rewriteGeneration ||
        controller.signal.aborted ||
        !rewrite
      ) {
        return;
      }
      setRewriteError(errorMessageOf(error, host.text("ai.errorFallback")));
    }
  };

  const cancelRewriteRequest = () => {
    if (!rewrite || rewrite.status !== "loading") {
      return;
    }
    abortRewrite();
    rewrite = { ...rewrite, status: "idle" };
    host.requestUpdate();
  };

  const retryRewrite = () => {
    if (!rewrite?.action) {
      return;
    }
    void runRewrite(rewrite.action);
  };

  const applyRewrite = () => {
    const current = rewrite;
    if (!current?.result) {
      return;
    }
    const { blockId, from, isWholeBlock, result, to } = current;
    committing = true;
    let replaced = false;
    try {
      replaced = host.replaceRewriteRange(
        blockId,
        from,
        to,
        result.suggested,
        isWholeBlock
      );
    } finally {
      committing = false;
    }
    if (!replaced) {
      errorSeq += 1;
      rewrite = {
        ...current,
        error: { id: errorSeq, message: host.text("ai.rewriteApplyFailed") },
        status: "error",
      };
      host.requestUpdate();
      return;
    }
    abortRewrite();
    rewrite = undefined;
    host.announcements.say(host.text("ai.saidReplaced"));
    host.focus.focusWhenRendered({ blockId, on: "text" });
    host.requestUpdate();
  };

  // --- Check Auto-Fix ---

  const cancelCheckFix = (problem: EditorAiCheckProblem) => {
    const key = aiProblemKey(problem);
    const controller = checkAborts.get(key);
    if (controller) {
      controller.abort();
      checkAborts.delete(key);
    }
    checkGenerations.set(key, (checkGenerations.get(key) ?? 0) + 1);
    if (checkFixes.delete(key)) {
      host.requestUpdate();
    }
  };

  const startCheckFix = async (problem: EditorAiCheckProblem) => {
    const client = host.ai();
    const doc = host.email();
    if (!(client && doc && isAiFixableProblem(problem))) {
      return;
    }
    const key = aiProblemKey(problem);
    checkAborts.get(key)?.abort();
    const controller = new AbortController();
    checkAborts.set(key, controller);
    const generation = (checkGenerations.get(key) ?? 0) + 1;
    checkGenerations.set(key, generation);

    checkFixes.set(key, {
      error: undefined,
      problem,
      result: undefined,
      status: "loading",
    });
    host.requestUpdate();

    try {
      const result = await client.fixProblem({
        document: doc,
        mergeTags: host.mergeTags(),
        problem,
        signal: controller.signal,
      });
      if (checkGenerations.get(key) !== generation) {
        return;
      }
      checkAborts.delete(key);
      if (!result.ok) {
        if (result.code === "aborted") {
          checkFixes.delete(key);
          host.requestUpdate();
          return;
        }
        errorSeq += 1;
        checkFixes.set(key, {
          error: { id: errorSeq, message: result.message },
          problem,
          result: undefined,
          status: "error",
        });
        host.requestUpdate();
        return;
      }
      checkFixes.set(key, {
        error: undefined,
        problem,
        result,
        status: "preview",
      });
      host.announcements.say(host.text("ai.saidFixReady"));
      host.requestUpdate();
    } catch (error) {
      if (
        checkGenerations.get(key) !== generation ||
        controller.signal.aborted
      ) {
        return;
      }
      checkAborts.delete(key);
      errorSeq += 1;
      checkFixes.set(key, {
        error: {
          id: errorSeq,
          message: errorMessageOf(error, host.text("ai.errorFallback")),
        },
        problem,
        result: undefined,
        status: "error",
      });
      host.requestUpdate();
    }
  };

  const applyCheckFix = (problem: EditorAiCheckProblem) => {
    const key = aiProblemKey(problem);
    const entry = checkFixes.get(key);
    const doc = host.email();
    if (!(entry?.result && doc)) {
      return;
    }
    const commands = collectReconciledCommands(doc, [
      {
        commands: entry.result.commands,
        id: key,
        kind: "modified",
        summary: entry.result.summary,
        target: "email",
      },
    ]);
    const applied = commitCommands(commands);
    if (!applied.ok) {
      errorSeq += 1;
      checkFixes.set(key, {
        ...entry,
        error: { id: errorSeq, message: host.text("ai.applyFailed") },
        status: "error",
      });
      host.requestUpdate();
      return;
    }
    abortAllCheckFixes();
    host.announcements.say(
      host.text("ai.saidFixApplied", { summary: entry.result.summary })
    );
    host.focus.focusWhenRendered({ on: "checkPanel" });
    host.requestUpdate();
  };

  /** Called when the document changes via non-AI edits or undo/redo. */
  const onDocumentMutated = () => {
    if (committing) {
      return;
    }
    let changed = false;
    documentVersion += 1;
    if (drawer.status === "loading" && drawer.loadingKind !== "extractStyle") {
      abortDrawer();
      drawer = { ...drawer, loadingKind: undefined, status: "idle" };
      changed = true;
    }
    if (diff) {
      diff = undefined;
      changed = true;
    }
    if (rewrite) {
      abortRewrite();
      rewrite = undefined;
      changed = true;
    }
    if (checkFixes.size > 0 || checkAborts.size > 0) {
      abortAllCheckFixes();
      changed = true;
    }
    if (changed) {
      host.requestUpdate();
    }
  };

  /** Resets all AI state and aborts all in-flight requests. */
  const reset = () => {
    documentVersion += 1;
    abortDrawer();
    abortRewrite();
    abortAllCheckFixes();
    const hadAnything =
      drawer.open ||
      drawer.messages.length > 0 ||
      drawer.extractResult !== undefined ||
      diff !== undefined ||
      rewrite !== undefined;
    drawer = initialDrawerState();
    diff = undefined;
    rewrite = undefined;
    if (hadAnything) {
      host.requestUpdate();
    }
  };

  return {
    abortCheckFixes: abortAllCheckFixes,
    acceptAllDiffs,
    acceptDiffEntry,
    applyCheckFix,
    applyExtractedStyle,
    applyRewrite,
    cancelCheckFix,
    cancelRewriteRequest,
    checkFixOf: (problem: EditorAiCheckProblem) =>
      checkFixes.get(aiProblemKey(problem)),
    closeDrawer,
    closeRewrite,
    destroy: reset,
    get diff() {
      return diff;
    },
    dismissExtractedStyle,
    get drawer() {
      return drawer;
    },
    onDocumentMutated,
    openDrawer,
    openRewrite,
    rejectAllDiffs,
    rejectDiffEntry,
    reset,
    retryRewrite,
    get rewrite() {
      return rewrite;
    },
    runExtractEmailStyle,
    runRewrite,
    setDrawerMode,
    setExtractSource,
    setExtractUrl,
    setPrompt,
    setRewriteCustom,
    setRewriteLanguage,
    startCheckFix,
    stopDrawerRequest,
    submitPrompt,
    toggleDrawer,
    toggleRewriteTranslate,
  };
};

export type AiController = ReturnType<typeof createAiController>;
