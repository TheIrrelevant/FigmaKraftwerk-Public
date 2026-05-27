/**
 * @file UI-to-runtime router.
 * @description Routes UI messages into runtime execution and returns normalized envelopes to the UI.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { createRuntimeHelpers } from "./helpers";
import { RuntimeSessionManager } from "./session-manager";
import { executeRuntimeRequest } from "./tool-registry";
import type { PluginMessage, RuntimeRequest, UiMessage } from "./types";

function generateRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function createSampleRequest(): RuntimeRequest {
  return {
    id: generateRequestId(),
    tool: "use_figma",
    params: {
      description: "Create a sample frame to validate the local runtime.",
      code: `
        return await helpers.examples.createSampleFrame();
      `,
    },
  };
}

export function createUiRouter(
  postToUi: (message: PluginMessage) => void,
  closePlugin: () => void,
) {
  const manager = new RuntimeSessionManager(postToUi);

  async function runRequest(request: RuntimeRequest) {
    manager.start(request);
    const response = await executeRuntimeRequest(request, postToUi);
    if (response.type === "success") {
      postToUi({ type: "runtime-result", envelope: response.envelope });
    } else {
      postToUi({ type: "runtime-error", envelope: response.envelope });
    }
    manager.finish(request.id);
  }

  return {
    start() {
      manager.emitReady();
    },

    async handle(message: UiMessage) {
      switch (message.type) {
        case "close-plugin": {
          closePlugin();
          return;
        }
        case "notify": {
          createRuntimeHelpers().ui.notify(message.message);
          return;
        }
        case "update-settings": {
          return;
        }
        case "resize-ui": {
          return;
        }
        case "execute-command": {
          await runRequest({
            id: message.id,
            tool: message.command,
            params: message.params || {},
          });
          return;
        }
        case "run-sample-script": {
          await runRequest(createSampleRequest());
          return;
        }
        case "execute-local-script": {
          await runRequest({
            id: generateRequestId(),
            tool: "use_figma",
            params: {
              description: message.description,
              code: message.code,
            },
          });
          return;
        }
        case "relay-request": {
          await runRequest(message.envelope);
          return;
        }
        default: {
          const exhaustive: never = message;
          throw new Error(`Unhandled UI message: ${JSON.stringify(exhaustive)}`);
        }
      }
    },
  };
}
