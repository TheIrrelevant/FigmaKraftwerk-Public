/**
 * @file Main runtime entrypoint for Kraftwerk.
 * @description Boots the plugin UI and routes runtime messages into the new modular local execution layer.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { createUiRouter } from "./runtime/router";
import type { PluginMessage, UiMessage } from "./runtime/types";

const DEFAULT_SERVER_PORT = 3055;
const DEFAULT_MINIMIZED = false;

figma.showUI(__html__, {
  width: 420,
  height: 620,
  themeColors: true,
});

function postToUi(message: PluginMessage) {
  if (message.type === "runtime-progress") {
    figma.ui.postMessage({
      type: "command-progress",
      commandId: message.envelope.id,
      commandType: message.envelope.tool,
      status: message.envelope.status,
      progress: message.envelope.progress,
      message: message.envelope.stage,
    } satisfies PluginMessage);
    return;
  }

  if (message.type === "runtime-result") {
    figma.ui.postMessage({
      type: "command-result",
      id: message.envelope.id,
      result: message.envelope.result,
    } satisfies PluginMessage);
    return;
  }

  if (message.type === "runtime-error") {
    figma.ui.postMessage({
      type: "command-error",
      id: message.envelope.id,
      error: message.envelope.error.message,
    } satisfies PluginMessage);
    return;
  }

  if (message.type === "runtime-ready" || message.type === "runtime-status") {
    return;
  }

  figma.ui.postMessage(message);
}

const router = createUiRouter(postToUi, () => figma.closePlugin());
router.start();

async function loadSettings() {
  const stored =
    (await figma.clientStorage.getAsync("settings")) as
      | { serverPort?: number; minimized?: boolean }
      | undefined;
  const serverPort =
    stored && typeof stored.serverPort === "number"
      ? stored.serverPort
      : DEFAULT_SERVER_PORT;
  const minimized =
    stored && typeof stored.minimized === "boolean"
      ? stored.minimized
      : DEFAULT_MINIMIZED;

  postToUi({
    type: "init-settings",
    settings: { serverPort, minimized },
  });
}

figma.on("run", () => {
  postToUi({ type: "auto-connect" });
});

void loadSettings();

figma.ui.onmessage = async (message: UiMessage) => {
  if (message.type === "update-settings") {
    const serverPort =
      typeof message.serverPort === "number"
        ? message.serverPort
        : DEFAULT_SERVER_PORT;
    const minimized =
      typeof message.minimized === "boolean"
        ? message.minimized
        : DEFAULT_MINIMIZED;
    await figma.clientStorage.setAsync("settings", { serverPort, minimized });
    return;
  }

  if (message.type === "resize-ui") {
    figma.ui.resize(
      Math.max(64, Math.round(message.width)),
      Math.max(64, Math.round(message.height)),
    );
    if (typeof message.minimized === "boolean") {
      const stored =
        (await figma.clientStorage.getAsync("settings")) as
          | { serverPort?: number; minimized?: boolean }
          | undefined;
      await figma.clientStorage.setAsync("settings", {
        serverPort:
          stored && typeof stored.serverPort === "number"
            ? stored.serverPort
            : DEFAULT_SERVER_PORT,
        minimized: message.minimized,
      });
    }
    return;
  }

  await router.handle(message);
};
