/**
 * @file Runtime session manager.
 * @description Tracks active runtime requests and emits lightweight status snapshots to the UI.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import type {
  PluginMessage,
  RuntimeRequest,
  RuntimeStatusSnapshot,
} from "./types";

export class RuntimeSessionManager {
  private readonly activeRequests = new Map<string, RuntimeRequest>();

  constructor(private readonly postToUi: (message: PluginMessage) => void) {}

  start(request: RuntimeRequest) {
    this.activeRequests.set(request.id, request);
    this.emitSnapshot();
  }

  finish(requestId: string) {
    this.activeRequests.delete(requestId);
    this.emitSnapshot();
  }

  getSnapshot(): RuntimeStatusSnapshot {
    return {
      activeRequests: this.activeRequests.size,
      runningTools: Array.from(this.activeRequests.values()).map(
        (request) => request.tool,
      ),
    };
  }

  emitReady() {
    this.postToUi({
      type: "runtime-ready",
      snapshot: this.getSnapshot(),
    });
  }

  emitSnapshot() {
    this.postToUi({
      type: "runtime-status",
      snapshot: this.getSnapshot(),
    });
  }
}
