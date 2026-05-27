/**
 * @file MCP server entrypoint for Kraftwerk.
 * @description Exposes the current official-local public surface over stdio and relays requests to the Kraftwerk websocket bridge.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { WebSocket } from "ws";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";

import {
  CURRENT_LOCAL_PUBLIC_TOOL_NAMES,
  getOfficialToolDefinition,
  listOfficialToolDefinitions,
  type OfficialToolDefinition,
} from "./runtime/official-tool-registry.js";

const DEFAULT_PORT = 3055;
const WS_URL = "ws://localhost";
const MAX_RECONNECT_ATTEMPTS = 10;
const BASE_RECONNECT_DELAY = 2_000;

const logger = {
  info: (...args: unknown[]) => console.error("[INFO]", ...args),
  warn: (...args: unknown[]) => console.error("[WARN]", ...args),
  error: (...args: unknown[]) => console.error("[ERROR]", ...args),
};

const server = new McpServer({
  name: "Kraftwerk",
  version: "1.0.0",
  description: "Kraftwerk MCP server with official Figma MCP parity surface.",
});

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  timeout: ReturnType<typeof setTimeout>;
}

interface BridgeState {
  ws: WebSocket | null;
  channel: string | null;
  reconnectAttempts: number;
  connectedAt: number | null;
  lastPongAt: number | null;
  pendingRequests: Map<string, PendingRequest>;
}

const bridge: BridgeState = {
  ws: null,
  channel: null,
  reconnectAttempts: 0,
  connectedAt: null,
  lastPongAt: null,
  pendingRequests: new Map(),
};

function buildSchemaFromParams(params: string[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  params.forEach((param) => {
    const optional = param.endsWith("?");
    const key = optional ? param.slice(0, -1) : param;
    shape[key] = optional ? z.any().optional() : z.any();
  });
  return z.object(shape).passthrough();
}

function connectToBridge(port = DEFAULT_PORT) {
  if (bridge.ws && bridge.ws.readyState === WebSocket.OPEN) {
    return;
  }

  if (bridge.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    logger.error(`Max reconnect attempts reached (${MAX_RECONNECT_ATTEMPTS})`);
    return;
  }

  const wsUrl = `${WS_URL}:${port}`;
  logger.info(`Connecting to Kraftwerk bridge at ${wsUrl}`);
  bridge.ws = new WebSocket(wsUrl);

  bridge.ws.on("open", () => {
    bridge.reconnectAttempts = 0;
    bridge.connectedAt = Date.now();
    bridge.lastPongAt = Date.now();
    logger.info(`Connected to ${wsUrl}`);
  });

  bridge.ws.on("pong", () => {
    bridge.lastPongAt = Date.now();
  });

  bridge.ws.on("message", (raw: WebSocket.RawData) => {
    try {
      const data = JSON.parse(raw.toString());

      if (data.type === "progress_update") {
        const requestId = data.id;
        if (!requestId || !bridge.pendingRequests.has(requestId)) {
          return;
        }
        return;
      }

      if (data.type === "broadcast" && data.sender === "You") {
        return;
      }

      const payload = data.message;
      if (payload && payload.id && bridge.pendingRequests.has(payload.id)) {
        const pending = bridge.pendingRequests.get(payload.id);
        if (!pending) {
          return;
        }
        clearTimeout(pending.timeout);
        bridge.pendingRequests.delete(payload.id);
        if (payload.error) {
          pending.reject(new Error(payload.error));
        } else {
          pending.resolve(payload.result);
        }
      }
    } catch (error) {
      logger.warn("Bridge message parse failure:", error);
    }
  });

  bridge.ws.on("error", (error: Error) => {
    logger.error("Bridge socket error:", error);
  });

  bridge.ws.on("close", () => {
    bridge.ws = null;
    bridge.connectedAt = null;
    bridge.lastPongAt = null;
    bridge.channel = null;

    for (const [requestId, pending] of bridge.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(new Error("Bridge connection closed"));
      bridge.pendingRequests.delete(requestId);
    }

    bridge.reconnectAttempts += 1;
    if (bridge.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      const delay = Math.min(
        BASE_RECONNECT_DELAY * Math.pow(2, bridge.reconnectAttempts - 1),
        30_000,
      );
      setTimeout(() => connectToBridge(port), delay);
    }
  });
}

function sendToolRequest(tool: string, params: Record<string, unknown>) {
  return new Promise((resolve, reject) => {
    if (!bridge.ws || bridge.ws.readyState !== WebSocket.OPEN) {
      reject(new Error("Not connected to Kraftwerk bridge"));
      return;
    }

    if (!bridge.channel) {
      reject(new Error("No joined channel"));
      return;
    }

    const id = uuidv4();
    const timeout = setTimeout(() => {
      bridge.pendingRequests.delete(id);
      reject(new Error(`Request timed out: ${tool}`));
    }, 60_000);

    bridge.pendingRequests.set(id, { resolve, reject, timeout });

    bridge.ws.send(
      JSON.stringify({
        id,
        type: "message",
        channel: bridge.channel,
        message: {
          id,
          tool,
          params,
        },
      }),
    );
  });
}

function registerRuntimeTool(definition: OfficialToolDefinition | null, name: string) {
  const params = definition ? definition.params : [];
  const schema = buildSchemaFromParams(params);
  const shape = schema.shape;

  server.tool(
    name,
    definition ? definition.purpose : `Kraftwerk local tool: ${name}`,
    shape,
    async (input: Record<string, unknown>) => {
      try {
        const result = await sendToolRequest(name, input);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [
            {
              type: "text",
              text: message,
              isError: true,
            },
          ],
          isError: true,
        };
      }
    },
  );
}

server.tool(
  "connect_to_figma",
  "Connect or reconnect to the Kraftwerk websocket bridge.",
  {
    port: z.number().default(DEFAULT_PORT).describe("WebSocket bridge port"),
  },
  async ({ port }: { port: number }) => {
    bridge.reconnectAttempts = 0;
    if (bridge.ws) {
      try {
        bridge.ws.terminate();
      } catch {
        // noop
      }
      bridge.ws = null;
    }
    connectToBridge(port);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const connected =
      bridge.ws !== null &&
      (bridge.ws as unknown as { readyState: number }).readyState === 1;
    return {
      content: [
        {
          type: "text",
          text: connected
            ? `Connected to Kraftwerk bridge on port ${port}`
            : `Connection initiated on port ${port}`,
        },
      ],
    };
  },
);

server.tool(
  "join_channel",
  "Join a specific Kraftwerk channel.",
  {
    channel: z.string().describe("Channel id"),
  },
  async ({ channel }: { channel: string }) => {
    if (!bridge.ws || bridge.ws.readyState !== WebSocket.OPEN) {
      throw new Error("Not connected to Kraftwerk bridge");
    }

    bridge.ws.send(
      JSON.stringify({
        type: "join",
        channel,
      }),
    );
    bridge.channel = channel;
    return {
      content: [{ type: "text", text: `Joined channel: ${channel}` }],
    };
  },
);

server.tool(
  "get_connection_status",
  "Get current Kraftwerk bridge connection status.",
  {},
  async () => {
    const connected = bridge.ws !== null && bridge.ws.readyState === WebSocket.OPEN;
    const status = {
      connected,
      channel: bridge.channel,
      uptimeSeconds:
        bridge.connectedAt != null ? Math.floor((Date.now() - bridge.connectedAt) / 1000) : null,
      lastPongSecondsAgo:
        bridge.lastPongAt != null ? Math.floor((Date.now() - bridge.lastPongAt) / 1000) : null,
      reconnectAttempts: bridge.reconnectAttempts,
      pendingRequests: bridge.pendingRequests.size,
      officialToolCount: listOfficialToolDefinitions().length,
    };

    return {
      content: [{ type: "text", text: JSON.stringify(status, null, 2) }],
    };
  },
);

server.tool(
  "import_image",
  "Import a local image file into a Figma frame as an image fill. The server reads the file from disk and sends base64 bytes to the plugin.",
  {
    filePath: z.string().describe("Absolute path to the image file on disk"),
    frameWidth: z.number().optional().describe("Frame width in pixels (default: image native or 1440)"),
    frameHeight: z.number().optional().describe("Frame height in pixels (default: image native or 900)"),
    frameName: z.string().optional().describe("Name for the created frame (default: imported file name)"),
  },
  async (input: Record<string, unknown>) => {
    try {
      const filePath = resolvePath(input.filePath as string);
      const fileBytes = await readFile(filePath);
      const imageBase64 = fileBytes.toString("base64");

      const result = await sendToolRequest("import_image", {
        ...input,
        imageBase64,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: message,
            isError: true,
          },
        ],
        isError: true,
      };
    }
  },
);

for (const toolName of CURRENT_LOCAL_PUBLIC_TOOL_NAMES) {
  if (
    toolName === "connect_to_figma" ||
    toolName === "join_channel" ||
    toolName === "get_connection_status" ||
    toolName === "import_image"
  ) {
    continue;
  }
  registerRuntimeTool(getOfficialToolDefinition(toolName), toolName);
}

async function main() {
  connectToBridge(DEFAULT_PORT);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info(`Kraftwerk MCP server running on stdio with ${CURRENT_LOCAL_PUBLIC_TOOL_NAMES.length} public tools`);
}

main().catch((error) => {
  logger.error("Fatal MCP server error:", error);
  process.exit(1);
});
