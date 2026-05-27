/**
 * @file Local use_figma-style script runner.
 * @description Executes user-provided JavaScript inside the plugin runtime with a constrained helper context.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { createProgressEnvelope, toJsonValue } from "./serializer";
import type { RuntimeProgressEnvelope } from "./types";

type KraftwerkGlobal = typeof globalThis & {
  __kraftwerkHelpers?: ReturnType<typeof import("./helpers").createRuntimeHelpers>;
  __kraftwerkFigma?: PluginAPI;
  __kraftwerkProgress?: (
    progressValue: number,
    stage?: string,
    payload?: unknown,
    status?: RuntimeProgressEnvelope["status"],
  ) => void;
  __kraftwerkParams?: Record<string, unknown>;
};

export interface ScriptRunnerContext {
  requestId: string;
  tool: string;
  params?: Record<string, unknown>;
  timeoutMs?: number;
  helpers: ReturnType<typeof import("./helpers").createRuntimeHelpers>;
  emitProgress: (envelope: RuntimeProgressEnvelope) => void;
}

export async function runLocalUseFigma(
  code: string,
  context: ScriptRunnerContext,
) {
  const timeoutMs = context.timeoutMs != null ? context.timeoutMs : 30_000;

  const progress = (
    progressValue: number,
    stage?: string,
    payload?: unknown,
    status: RuntimeProgressEnvelope["status"] = "in_progress",
  ) => {
    context.emitProgress(
      createProgressEnvelope(
        context.requestId,
        context.tool,
        status,
        progressValue,
        stage,
        payload,
      ),
    );
  };

  const bootDescription =
    context.params && context.params.description != null
      ? context.params.description
      : null;
  progress(0, "boot", { description: bootDescription }, "started");

  const runtimeSource = `"use strict";
const helpers = globalThis.__kraftwerkHelpers;
const figma = globalThis.__kraftwerkFigma;
const progress = globalThis.__kraftwerkProgress;
const params = globalThis.__kraftwerkParams;
const {
  create,
  components,
  variables,
  viewport,
  nodes,
  selection,
  document,
  styling,
  ui,
  examples,
  json,
} = helpers;
(async function () {
${code
  .split("\n")
  .map((line) => `  ${line}`)
  .join("\n")}
})();`;

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(new Error(`Script timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  const helpers = context.helpers;
  const params = context.params != null ? context.params : {};

  const g = globalThis as KraftwerkGlobal;

  const executionPromise = Promise.resolve()
    .then(() => {
      g.__kraftwerkHelpers = helpers;
      g.__kraftwerkFigma = figma;
      g.__kraftwerkProgress = progress;
      g.__kraftwerkParams = params;
      return eval(runtimeSource) as Promise<unknown>;
    })
    .then((result) => {
      progress(1, "complete", { result: toJsonValue(result) }, "completed");
      return result;
    })
    .finally(() => {
      delete g.__kraftwerkHelpers;
      delete g.__kraftwerkFigma;
      delete g.__kraftwerkProgress;
      delete g.__kraftwerkParams;
    });

  return Promise.race([executionPromise, timeoutPromise]);
}
