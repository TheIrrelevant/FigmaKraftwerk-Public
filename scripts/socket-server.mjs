/**
 * @file Local websocket relay server for Kraftwerk.
 * @description Provides old-wire-compatible join/message/progress transport for the plugin and future MCP server.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";

const PORT = Number.parseInt(process.env.PORT ?? "3055", 10);
const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_TIMEOUT_MS = 60_000;

const channels = new Map();
const clientMeta = new WeakMap();

function broadcastToChannel(channelName, payload) {
  const channelClients = channels.get(channelName);
  if (!channelClients) {
    return;
  }

  channelClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(payload));
    }
  });
}

const server = createServer((request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  if (request.url === "/health") {
    const summary = {};
    let totalClients = 0;
    let figmaConnected = false;

    channels.forEach((clients, channelName) => {
      summary[channelName] = clients.size;
      totalClients += clients.size;
      if (clients.size >= 2) {
        figmaConnected = true;
      }
    });

    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: "ok",
        figmaConnected,
        port: PORT,
        channels: summary,
        totalClients,
      }),
    );
    return;
  }

  response.writeHead(200, { "Content-Type": "text/plain" });
  response.end("Kraftwerk websocket relay is running");
});

const wss = new WebSocketServer({ server });

const heartbeatTimer = setInterval(() => {
  wss.clients.forEach((client) => {
    const meta = clientMeta.get(client);
    if (!meta) {
      return;
    }

    if (!meta.alive) {
      const silentFor = Date.now() - meta.lastPongAt;
      if (silentFor > HEARTBEAT_TIMEOUT_MS) {
        client.terminate();
        return;
      }
    }

    meta.alive = false;
    client.ping();
  });
}, HEARTBEAT_INTERVAL_MS);

wss.on("close", () => {
  clearInterval(heartbeatTimer);
});

wss.on("connection", (client) => {
  clientMeta.set(client, {
    alive: true,
    lastPongAt: Date.now(),
  });

  client.send(
    JSON.stringify({
      type: "system",
      message: "Please join a channel to start chatting",
    }),
  );

  client.on("pong", () => {
    const meta = clientMeta.get(client);
    if (meta) {
      meta.alive = true;
      meta.lastPongAt = Date.now();
    }
  });

  client.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString());

      if (data.type === "join") {
        const channelName = data.channel;
        if (!channelName || typeof channelName !== "string") {
          client.send(JSON.stringify({ type: "error", message: "Channel name is required" }));
          return;
        }

        if (!channels.has(channelName)) {
          channels.set(channelName, new Set());
        }

        const members = channels.get(channelName);
        members.add(client);

        client.send(
          JSON.stringify({
            type: "system",
            message: `Joined channel: ${channelName}`,
            channel: channelName,
          }),
        );

        client.send(
          JSON.stringify({
            type: "system",
            message: {
              id: data.id ?? null,
              result: `Connected to channel: ${channelName}`,
            },
            channel: channelName,
          }),
        );

        broadcastToChannel(channelName, {
          type: "system",
          message: "A new user has joined the channel",
          channel: channelName,
        });
        return;
      }

      if (data.type === "message" || data.type === "progress_update") {
        const channelName = data.channel;
        const members = channels.get(channelName);
        if (!members || !members.has(client)) {
          client.send(
            JSON.stringify({
              type: "error",
              message: "You must join the channel first",
            }),
          );
          return;
        }

        members.forEach((member) => {
          if (member.readyState !== WebSocket.OPEN) {
            return;
          }

          const payload =
            data.type === "progress_update"
              ? {
                  type: "progress_update",
                  id: data.id,
                  message: data.message,
                  channel: channelName,
                }
              : {
                  type: "broadcast",
                  id: data.id ?? data.message?.id ?? null,
                  message: data.message,
                  sender: member === client ? "You" : "User",
                  channel: channelName,
                };

          member.send(JSON.stringify(payload));
        });
      }
    } catch (error) {
      client.send(
        JSON.stringify({
          type: "error",
          message: error instanceof Error ? error.message : "Invalid message",
        }),
      );
    }
  });

  client.on("close", () => {
    channels.forEach((members, channelName) => {
      if (!members.has(client)) {
        return;
      }

      members.delete(client);
      if (members.size === 0) {
        channels.delete(channelName);
      } else {
        broadcastToChannel(channelName, {
          type: "system",
          message: "A user has left the channel",
          channel: channelName,
        });
      }
    });
  });
});

server.listen(PORT, () => {
  console.log(`Kraftwerk websocket relay running on port ${PORT}`);
});
