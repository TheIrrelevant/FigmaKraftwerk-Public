/**
 * @file Shared runtime message and result types for Kraftwerk.
 * @description Defines the local plugin runtime envelopes used by the UI, relay, and script runner.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface RuntimeRequest {
  id: string;
  tool: string;
  params?: Record<string, unknown>;
}

export interface RuntimeProgressEnvelope {
  id: string;
  tool: string;
  status: "started" | "in_progress" | "completed";
  progress: number;
  stage?: string;
  payload?: JsonValue;
}

export interface RuntimeSuccessEnvelope {
  id: string;
  tool: string;
  result: JsonValue;
  meta?: JsonValue;
}

export interface RuntimeErrorEnvelope {
  id: string;
  tool: string;
  error: {
    code: string;
    message: string;
    details?: JsonValue;
  };
}

export interface RuntimeStatusSnapshot {
  activeRequests: number;
  runningTools: string[];
}

export type UiMessage =
  | { type: "close-plugin" }
  | { type: "notify"; message: string }
  | { type: "update-settings"; serverPort?: number; minimized?: boolean }
  | { type: "resize-ui"; width: number; height: number; minimized?: boolean }
  | { type: "execute-local-script"; code: string; description: string }
  | { type: "execute-command"; id: string; command: string; params?: Record<string, unknown> }
  | { type: "run-sample-script" }
  | { type: "relay-request"; envelope: RuntimeRequest };

export type PluginMessage =
  | { type: "init-settings"; settings: { serverPort: number; minimized?: boolean } }
  | { type: "auto-connect" }
  | { type: "auto-disconnect" }
  | { type: "connection-status"; connected: boolean; message: string }
  | { type: "runtime-ready"; snapshot: RuntimeStatusSnapshot }
  | { type: "runtime-progress"; envelope: RuntimeProgressEnvelope }
  | { type: "runtime-result"; envelope: RuntimeSuccessEnvelope }
  | { type: "runtime-error"; envelope: RuntimeErrorEnvelope }
  | { type: "runtime-status"; snapshot: RuntimeStatusSnapshot }
  | { type: "command-result"; id: string; result: JsonValue }
  | { type: "command-error"; id: string; error: string }
  | {
      type: "command-progress";
      commandId: string;
      commandType: string;
      status: "started" | "in_progress" | "completed";
      progress: number;
      message?: string;
    };
