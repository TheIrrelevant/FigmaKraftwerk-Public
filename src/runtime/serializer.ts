/**
 * @file Runtime serialization helpers.
 * @description Converts plugin runtime values and errors into JSON-safe envelopes.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import type {
  JsonValue,
  RuntimeErrorEnvelope,
  RuntimeProgressEnvelope,
  RuntimeSuccessEnvelope,
} from "./types";

function normalizePrimitive(value: unknown): JsonValue {
  if (value === null) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  return String(value);
}

export function toJsonValue(value: unknown, depth = 0): JsonValue {
  if (depth > 6) {
    return "[MaxDepth]";
  }

  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "number"
  ) {
    return normalizePrimitive(value);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => toJsonValue(entry, depth + 1));
  }

  if (typeof value === "object") {
    const output: Record<string, JsonValue> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === "function" || typeof entry === "undefined") {
        continue;
      }
      output[key] = toJsonValue(entry, depth + 1);
    }
    return output;
  }

  return normalizePrimitive(value);
}

export function createSuccessEnvelope(
  id: string,
  tool: string,
  result: unknown,
  meta?: unknown,
): RuntimeSuccessEnvelope {
  return {
    id,
    tool,
    result: toJsonValue(result),
    meta: meta == null ? undefined : toJsonValue(meta),
  };
}

export function createProgressEnvelope(
  id: string,
  tool: string,
  status: RuntimeProgressEnvelope["status"],
  progress: number,
  stage?: string,
  payload?: unknown,
): RuntimeProgressEnvelope {
  return {
    id,
    tool,
    status,
    progress,
    stage,
    payload: payload == null ? undefined : toJsonValue(payload),
  };
}

export function createErrorEnvelope(
  id: string,
  tool: string,
  error: unknown,
): RuntimeErrorEnvelope {
  if (error instanceof Error) {
    return {
      id,
      tool,
      error: {
        code: "RUNTIME_ERROR",
        message: error.message,
        details: toJsonValue({
          name: error.name,
          stack: error.stack != null ? error.stack : null,
        }),
      },
    };
  }

  return {
    id,
    tool,
    error: {
      code: "RUNTIME_ERROR",
      message: typeof error === "string" ? error : "Unknown runtime error",
      details: typeof error === "string" ? undefined : toJsonValue(error),
    },
  };
}
