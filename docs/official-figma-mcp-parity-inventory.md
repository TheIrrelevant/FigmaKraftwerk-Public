---
type: inventory
description: Canonical official Figma MCP parity inventory for Kraftwerk implementation.
last-updated: 2026-04-12
last-model: amelia(claude-family)
---

# Official Figma MCP Parity Inventory

This file is the canonical implementation inventory for the official Figma MCP surface in Kraftwerk.

Rules enforced by this inventory:

- public tool names must match official Figma MCP names exactly
- no non-official tools in the public surface (canvas operations go through `use_figma`)
- transport tools are the only exception (required for local WebSocket bridge)

## Matrix

| Tool | Purpose | Params | Class | Placement | Target |
|---|---|---|---|---|---|
| `add_code_connect_map` | Save node-to-code Code Connect mapping | `fileKey`, `nodeId`, `componentName`, `source`, `label`, `clientFrameworks?`, `clientLanguages?`, `template?`, `templateDataJson?` | `code_connect` | `mcp_wrapper` | `out_of_current_build` |
| `create_design_system_rules` | Generate repo-facing design-system guidance | `clientFrameworks?`, `clientLanguages?` | `read_only` | `mcp_wrapper` | `adapter_required` |
| `create_new_file` | Create new design or FigJam file | `editorType`, `fileName`, `planKey` | `file_management` | `mcp_wrapper` | `out_of_current_build` |
| `generate_diagram` | Generate FigJam diagram from Mermaid | `name`, `mermaidSyntax`, `userIntent?` | `file_management` | `mcp_wrapper` | `out_of_current_build` |
| `generate_figma_design` | Capture/import webpage or HTML into Figma | `captureId?`, `outputMode?`, `fileName?`, `planKey?`, `fileKey?`, `nodeId?` | `capture_import` | `mcp_wrapper` | `out_of_current_build` |
| `get_code_connect_map` | Fetch existing Code Connect mapping | `fileKey`, `nodeId`, `codeConnectLabel?` | `code_connect` | `mcp_wrapper` | `out_of_current_build` |
| `get_code_connect_suggestions` | Fetch AI Code Connect suggestions | `fileKey`, `nodeId`, `clientFrameworks?`, `clientLanguages?`, `excludeMappingPrompt?` | `code_connect` | `mcp_wrapper` | `out_of_current_build` |
| `get_context_for_code_connect` | Get component metadata for Code Connect templating | `fileKey`, `nodeId`, `clientFrameworks?`, `clientLanguages?` | `code_connect` | `mcp_wrapper` | `out_of_current_build` |
| `get_design_context` | Get structured node context and starter code | `fileKey`, `nodeId`, `clientFrameworks?`, `clientLanguages?`, `disableCodeConnect?`, `excludeScreenshot?`, `forceCode?` | `read_only` | `mcp_wrapper` | `adapter_required` |
| `get_figjam` | Get FigJam context or UI code | `fileKey`, `nodeId`, `includeImagesOfNodes?` | `read_only` | `mcp_wrapper` | `out_of_current_build` |
| `get_metadata` | Get sparse XML metadata for a node/page | `fileKey`, `nodeId`, `clientFrameworks?`, `clientLanguages?` | `read_only` | `mcp_wrapper` | `future_local_parity` |
| `get_screenshot` | Get a node screenshot | `fileKey`, `nodeId` | `read_only` | `mcp_wrapper` | `adapter_required` |
| `get_variable_defs` | Get variable definitions for a node | `fileKey`, `nodeId`, `clientFrameworks?`, `clientLanguages?` | `read_only` | `plugin_runtime` | `future_local_parity` |
| `search_design_system` | Search components, styles, and variables in libraries | `fileKey`, `query`, `disableCodeConnect?`, `includeComponents?`, `includeVariables?`, `includeStyles?`, `includeLibraryKeys?` | `read_only` | `plugin_runtime` | `future_local_parity` |
| `send_code_connect_mappings` | Persist multiple Code Connect mappings | `fileKey`, `nodeId`, `mappings`, `clientFrameworks?`, `clientLanguages?` | `code_connect` | `mcp_wrapper` | `out_of_current_build` |
| `use_figma` | Execute JS against Figma Plugin API | `fileKey`, `description`, `code`, `skillNames?` | `write` | `plugin_runtime` | `direct_parity` |
| `whoami` | Return authenticated user and plan info | none | `file_management` | `mcp_wrapper` | `out_of_current_build` |

## Transport Tools

Required for the local WebSocket bridge. Not part of the official Figma MCP surface.

| Tool | Purpose |
|---|---|
| `connect_to_figma` | Connect to WebSocket relay |
| `join_channel` | Join named channel |
| `get_connection_status` | Connection state |

## Implementation Decision

- `use_figma` is the primary local write surface — all canvas operations go through it
- official tool names are canonical
- no granular canvas tools (create_frame, set_fill_color, etc.) in the public surface
- canvas operations are available as helpers inside `use_figma` scripts

## Current Status

- `20/20` public tools have runtime handlers
- `use_figma` is working end-to-end through the local runtime
- transport tools are working end-to-end
