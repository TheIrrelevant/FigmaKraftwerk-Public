---
type: project
description: Public Figma plugin and local MCP bridge used by Schwarzgewalt and Kraftreich design automation workflows.
last-updated: 2026-05-27
last-model: gpt-5.5
---

# Kraftwerk

**Figma plugin bridge for design automation workflows.**

Kraftwerk connects local automation tools to Figma Desktop through a small plugin runtime, a websocket relay, and an MCP-compatible server surface. It is the companion bridge used by Schwarzgewalt to execute deterministic Figma operations such as inspecting documents, reading selections, creating nodes, importing images, and running controlled `use_figma` scripts against the Figma Plugin API.

The browser or agent controls the workflow. Kraftwerk keeps the Figma side focused: receive a structured request, execute it inside the plugin sandbox, and return a structured result.

## What It Provides

- Figma plugin runtime for local script execution.
- Local websocket transport between the plugin UI and the MCP server.
- MCP server tools for automation clients and agent workflows.
- `use_figma` execution for controlled JavaScript against the Figma Plugin API.
- Document and selection inspection helpers.
- Local image import into Figma frames.
- Runtime envelopes for success, error, and progress responses.

## Used With Schwarzgewalt

Schwarzgewalt uses Kraftwerk as its Figma execution layer. The app generates design-system instructions in the browser, then sends structured operations through Kraftwerk so Figma can build variables, schematics, component systems, product screens, and custom imported components.

You can also use Kraftwerk independently for local Figma automation experiments.

## Requirements

- Node.js 20+
- Figma Desktop
- A local automation client that can call the MCP server, or an app such as Schwarzgewalt

## Setup

```bash
npm install
npm run build
```

## Import the Plugin into Figma

1. Open Figma Desktop.
2. Go to `Plugins -> Development -> Import plugin from manifest...`.
3. Select `manifest.json` from this repository.
4. Run the `Kraftwerk` development plugin.
5. Keep the plugin UI open while using the local bridge.

## Run the Local Bridge

Start the websocket relay:

```bash
npm run socket
```

Start the MCP server:

```bash
npm run server
```

For development builds:

```bash
npm run dev
```

The default websocket port is `3055`.

## Commands

```bash
npm install       # install dependencies
npm run build    # build plugin and server output into dist/
npm run dev      # watch-build the plugin during development
npm run typecheck
npm run socket   # start the local websocket relay
npm run server   # start the MCP server from dist/server.js
```

## Runtime Tools

Kraftwerk exposes a local tool surface for Figma automation, including:

- `connect_to_figma`
- `join_channel`
- `get_connection_status`
- `get_document_info`
- `get_selection`
- `get_node_info`
- `read_my_design`
- `get_variable_defs`
- `search_design_system`
- `send_code_connect_mappings`
- `import_image`
- `use_figma`
- `whoami`

The most flexible tool is `use_figma`, which executes JavaScript inside the plugin runtime and returns a structured response envelope.

## Repository Map

```text
src/code.ts                         Figma plugin controller
src/ui.html                         Plugin UI and websocket connection shell
src/server.ts                       MCP server entrypoint
src/runtime/tool-registry.ts        Local Figma tool handlers
src/runtime/script-runner.ts        use_figma execution path
scripts/socket-server.mjs           Local websocket relay
scripts/build.mjs                   Build script
manifest.json                       Figma development plugin manifest
```

## Notes

- Kraftwerk is designed for local development and controlled automation workflows.
- Keep Figma Desktop open while running the bridge.
- The plugin must stay open while requests are being executed.
- `dist/` is generated output and is not intended to be edited by hand.

## License

Copyright (c) 2026 Kraftreich. All rights reserved.
