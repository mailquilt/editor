export { createFetchAiAdapter } from "./adapter.js";
export type {
  AiAdapter,
  AiAdapterCallOptions,
  AiCompletionRequest,
  AiCompletionResponse,
  AiStreamEvent,
  AiTaskKind,
  AiUsage,
  FetchAiAdapterOptions,
} from "./adapter.js";
export { createAiClient, extractJsonFromText } from "./client.js";
export type {
  AiClientOptions,
  AiErrorCode,
  AiFailure,
  ExtractEmailStyleInput,
  ExtractEmailStyleResult,
  FixProblemInput,
  FixProblemResult,
  GenerateEmailInput,
  GenerateEmailResult,
  MailQuiltAiClient,
  ProposeEditsInput,
  ProposeEditsResult,
  RewriteTextInput,
  RewriteTextResult,
  TranslateEmailInput,
  TranslateEmailResult,
} from "./client.js";
export {
  applyAcceptedDiffs,
  computeDiffPlan,
  computeWordDiff,
} from "./diff.js";
export type {
  AiDiffEntry,
  AiDiffEntryKind,
  AiDiffEntryTarget,
  AiDiffPlan,
  AiDiffPlanResult,
  TextDiffSegment,
} from "./diff.js";
export {
  buildExtractEmailStylePrompt,
  buildFixProblemPrompt,
  buildGenerateEmailPrompt,
  buildProposeEditsPrompt,
  buildRewriteTextPrompt,
  buildTranslateEmailPrompt,
  getCoreSchemaSummary,
} from "./prompts.js";
export type {
  AiCheckContrast,
  AiCheckProblem,
  AiMergeTagInput,
  AiSelectionTarget,
  BlockSchemaSummary,
  BuiltAiPrompt,
  CoreSchemaSummary,
  CustomBlockSummary,
  RewriteAction,
} from "./prompts.js";
