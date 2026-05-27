---
type: guideline
description: Canonical guide for Kraftwerk tool surface, runtime flow, and current implementation behavior.
last-updated: 2026-04-12
last-model: amelia(claude-family)
---

# Kraftwerk Tools Guideline

## Purpose

This document is the canonical guide for the current Kraftwerk tool surface.

It explains:

- how requests move through the system
- which public tools currently exist
- what each tool is supposed to do
- whether each tool is direct local behavior, an adapter, or a placeholder

Tool names match the official Figma MCP 1:1. All canvas operations go through `use_figma`.

## Runtime Model

Kraftwerk runs as three layers:

1. MCP server
   - file: `src/server.ts`
   - exposes the public tool surface over stdio
2. WebSocket relay
   - file: `scripts/socket-server.mjs`
   - carries `join`, `message`, and `progress_update` traffic
3. Figma plugin runtime
   - files: `src/code.ts`, `src/runtime/tool-registry.ts`
   - owns local execution and Figma Plugin API calls

Request path:

```text
MCP host
  -> Kraftwerk MCP server
  -> WebSocket relay
  -> Kraftwerk Figma plugin UI
  -> Kraftwerk plugin runtime
  -> Figma Plugin API
```

## Public Tool Surface

Current public tool count: `20`

### Transport tools (3)

Bridge/session tools required for local WebSocket transport.

| Tool | Purpose | Status |
|---|---|---|
| `connect_to_figma` | Connect MCP server to the local websocket bridge | direct |
| `join_channel` | Join a plugin channel | direct |
| `get_connection_status` | Report current transport status | direct |

### Official Figma MCP tools (17)

These match the official Figma MCP surface 1:1 by name and purpose.

| Tool | Purpose | Status |
|---|---|---|
| `use_figma` | Execute JS against Figma Plugin API | direct |
| `get_metadata` | Return sparse XML metadata for a node/page | adapter |
| `get_screenshot` | Return screenshot for a node | adapter |
| `get_design_context` | Return metadata, screenshot, and starter code | adapter |
| `get_variable_defs` | Return variables applied to a node | adapter |
| `search_design_system` | Search components, variables, and styles | adapter |
| `add_code_connect_map` | Save node-to-code mapping | adapter |
| `get_code_connect_map` | Read node-to-code mapping | adapter |
| `get_code_connect_suggestions` | Suggest a code mapping | adapter |
| `get_context_for_code_connect` | Return component metadata for mapping templates | adapter |
| `send_code_connect_mappings` | Save multiple mappings | adapter |
| `create_design_system_rules` | Generate implementation rules | adapter |
| `create_new_file` | Create new file | placeholder |
| `generate_diagram` | Generate diagram | placeholder |
| `generate_figma_design` | Capture/import webpage or HTML | placeholder |
| `get_figjam` | Return FigJam context | placeholder |
| `whoami` | Return authenticated identity | placeholder |

## Tool Behavior Categories

- `direct` — local implementation meaningfully executes the intended behavior
- `adapter` — local behavior exists but shape or semantics are adapted
- `placeholder` — tool name exists and returns a result, but official hosted capability is not reproduced locally

## `use_figma` Execution Model

`use_figma` is the primary tool. All canvas operations (create, style, layout, components, variables) go through it.

Execution path:

1. Request enters plugin runtime
2. Runtime builds a helper prelude
3. Runtime injects `figma`, `helpers`, `progress`, and `params` into the eval scope
4. Script runs inside an async IIFE
5. Result is serialized back to the UI and then to the relay/MCP server

Relevant files:

- `src/runtime/script-runner.ts`
- `src/runtime/helpers.ts`

Available helper aliases inside `use_figma` scripts:

- `create` — `create.frame()`, `create.rectangle()`, `create.text()`
- `components` — `components.fromNode()`, `components.combineAsVariants()`, `components.addProperty()`, `components.setReference()`, `components.createInstance()`
- `variables` — `variables.collections()`, `variables.all()`, `variables.getById()`, `variables.createCollection()`, `variables.create()`, `variables.bind()`
- `nodes` — `nodes.require()`, `nodes.findByName()`, `nodes.exportPngBase64()`, `nodes.exportRest()`, `nodes.buildStarterCode()`
- `viewport` — `viewport.focus()`
- `selection`, `document`, `styling`, `ui`, `examples`, `json`

## Recommended Usage

- Use `use_figma` for all canvas write operations (creation, styling, layout, variables, components).
- Use `get_design_context`, `get_metadata`, `get_screenshot`, and `get_variable_defs` for context gathering.
- Use `search_design_system` for current-file local discovery.
- Treat `create_new_file`, `generate_diagram`, `generate_figma_design`, `get_figjam`, and `whoami` as placeholders until upgraded.

## Source of Truth

- `src/runtime/official-tool-registry.ts`
- `src/runtime/tool-registry.ts`
- `src/server.ts`
- `docs/official-figma-mcp-parity-inventory.md`
