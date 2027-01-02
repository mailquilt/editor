import type { BlocksDocument, Editor } from "@mailquilt/core";

import type {
  AiAdapter,
  AiCheckProblem,
  AiDiffPlan,
  AiErrorCode,
  AiTaskKind,
  FetchLike,
  MailquiltAiClient,
} from "../src/index.js";
import {
  AI_TASK_KINDS,
  applyAcceptedDiffs,
  computeDiffPlan,
  createAiClient,
  createFetchAiAdapter,
} from "../src/index.js";

// Structural mirror of @mailquilt/renderer's `Problem` type to ensure zero-dep compatibility.
interface RendererProblemMirror {
  code:
    | "button-without-link"
    | "empty-preheader"
    | "html-too-large"
    | "image-without-alt"
    | "image-without-src"
    | "low-button-contrast"
    | "low-link-contrast"
    | "low-text-contrast"
    | "no-language"
    | "no-unsubscribe-link"
    | "unknown-merge-tag"
    | "vague-link-text"
    | "video-without-link";
  message: string;
  rowId?: string;
  columnId?: string;
  blockId?: string;
  field?: string;
  mergeTag?: string;
  contrast?: {
    color: string;
    background: string;
    ratio: number;
    required: number;
  };
  linkText?: string;
}

const checkRendererProblemAssignability = (
  problem: RendererProblemMirror
): AiCheckProblem => problem;

const customFetch: FetchLike = (_input, _init) =>
  Promise.resolve(new Response("{}"));

const checkPublicSurface = (
  document: BlocksDocument,
  editor: Pick<Editor, "apply" | "getDocument">,
  problem: RendererProblemMirror
) => {
  const taskKind: AiTaskKind = AI_TASK_KINDS[0];
  void taskKind;
  const adapter: AiAdapter = createFetchAiAdapter("/api/ai", {
    fetch: customFetch,
  });
  const client: MailquiltAiClient = createAiClient(adapter);
  const diffResult = computeDiffPlan(document, []);
  if (diffResult.ok) {
    const plan: AiDiffPlan = diffResult.plan;
    applyAcceptedDiffs(editor, plan, []);
  }
  const code: AiErrorCode = "unsafe-url";
  void client.fixProblem({
    document,
    problem: checkRendererProblemAssignability(problem),
  });
  return code;
};

void checkPublicSurface;
