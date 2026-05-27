---
type: implementation-plan
description: Decision-complete v3 rebuild specification for Kraftwerk with official-Figma-MCP-aligned API surface and local plugin runtime.
last-updated: 2026-04-11
last-model: codex-gpt-5
---

# Kraftwerk V3 Rebuild Plan

## Summary

This document is the authoritative implementation specification for rebuilding Kraftwerk v3 around a new plugin runtime, an official-Figma-MCP-aligned public API surface, and a websocket/channel transport that remains wire-compatible with the old plugin connection model.

Locked defaults for this rebuild:

- Connection compatibility is full at the websocket wire level.
- Canonical public tool names are the official Figma MCP tool names only.
- Legacy-only tools and extra parameters are not merged into the canonical public surface.
- Legacy-only capabilities are documented and classified separately as helper-only, optional extensions, or dropped.
- A local `use_figma` equivalent is the primary local write path.

This plan assumes an earlier parity research pass exists and should be treated as supporting input. This file supersedes that research and is the implementation source of truth for Kraftwerk v3.

## 1. Connection Architecture

### 1.1 Required behavior

Kraftwerk v3 must keep the old connection model semantics:

- websocket transport
- `join` handshake
- channel-based routing
- `message` envelopes with request-response correlation
- heartbeat monitoring
- reconnect behavior
- progress events over the same channel flow

The new plugin must speak the same wire shape as the old connection layer so that the connection protocol remains stable even though the runtime is rewritten.

### 1.2 Runtime split

Kraftwerk v3 is split into three explicit layers:

1. MCP server surface
2. relay/socket transport
3. plugin runtime

Responsibilities are fixed:

- MCP server surface
  - exposes canonical tool names
  - validates input schemas
  - classifies tools into local runtime, wrapper, relay pass-through, or out-of-current-build
  - normalizes final MCP responses
- relay/socket transport
  - manages websocket session
  - handles join and channel state
  - forwards requests and responses
  - tracks pending requests
  - enforces timeout and heartbeat policy
- plugin runtime
  - executes local commands and local script payloads
  - owns Figma Plugin API interaction
  - emits structured progress, results, and errors

### 1.3 Connection state model

Connection is a first-class subsystem and must be modeled explicitly with these states:

- `disconnected`
- `connecting`
- `connected`
- `reconnecting`
- `error`

State must track:

- socket status
- joined channel id
- reconnect attempt count
- connected timestamp
- last heartbeat timestamp
- pending request count
- per-request timeout handles

### 1.4 Required server-native tools

These tools must exist as server-native tools in Kraftwerk v3:

- `connect_to_figma`
- `join_channel`
- `get_connection_status`

They are not plugin-runtime tools and are not implemented through the local script runner.

### 1.5 Connection message contract

The transport contract remains old-wire-compatible and uses these envelope concepts:

- `join`
  - joins a named channel
- `message`
  - carries a request or response payload through a channel
- `system`
  - transport-level status or join notifications
- `progress_update`
  - intermediate progress for long-running work

Request payloads must always carry:

- request id
- canonical tool or command name
- params

Response payloads must always carry:

- request id
- either `result` or `error`
- optional progress metadata when relevant

### 1.6 Reuse policy from the old plugin

The old plugin may be reused only for:

- websocket protocol shape
- join/message/channel structure
- reconnect and heartbeat behavior
- request-response correlation approach

The old plugin must not be reused for:

- command-switch runtime design
- public tool naming
- legacy-first API modeling
- command-per-tool implementation strategy

## 2. Official Figma MCP Parity Inventory

### 2.1 Canonical naming policy

The public Kraftwerk v3 MCP surface must use the official Figma MCP names exactly, including dotted names.

Examples:

- `use_figma`
- `get_design_context`
- `search_design_system`
- `prototype.create_link`
- `variables.import_from_json`

Old Kraftwerk or legacy relay names must stay internal only. They must never appear as canonical public tool names.

### 2.2 Official tool inventory to document in implementation work

The implementation must maintain a parity matrix for every official tool currently in scope:

- `add_code_connect_map`
- `create_design_system_rules`
- `create_new_file`
- `generate_diagram`
- `generate_figma_design`
- `get_code_connect_map`
- `get_code_connect_suggestions`
- `get_context_for_code_connect`
- `get_design_context`
- `get_figjam`
- `get_metadata`
- `get_screenshot`
- `get_variable_defs`
- `search_design_system`
- `send_code_connect_mappings`
- `use_figma`
- `whoami`

In addition, the local Kraftwerk runtime must inventory the full official Figma write/query surface currently represented in this environment for plugin-side parity planning, including:

- document and selection tools
- shape creation tools
- layout tools
- styling tools
- text and style tools
- variable tools
- component tools
- prototype tools
- export tools
- table tools
- batch tools

### 2.3 Required parity matrix fields

Every tool row in the official parity matrix must include:

- official tool name
- purpose
- full parameter list
- output contract summary
- classification
  - read-only
  - write
  - file-management
  - Code Connect
  - remote capture/import
- backend placement
  - plugin runtime
  - MCP wrapper
  - relay pass-through
  - out-of-current-build or future local parity classification
- implementation status target
  - `direct parity`
  - `adapter required`
  - `future local parity`
  - `out of current build`

### 2.4 Backend placement rules

Backend placement is fixed by capability type:

- plugin runtime
  - local Figma canvas read/write operations
  - shape, layout, style, text, component, variable, export, prototype, selection operations
- MCP wrapper
  - schema adaptation, normalization, composition, or compatibility wrappers over plugin-runtime functionality
- relay pass-through
  - tools whose runtime execution is plugin-owned but whose request must move transparently through websocket transport
- out-of-current-build
  - official tools that remain documented but are not part of the current local implementation milestone

### 2.5 Out-of-current-build scope

These classes of behavior remain documented but are not part of the current local implementation milestone:

- hosted file creation workflows
- hosted UI capture/import workflows
- hosted Code Connect suggestions
- account-identity or plan-management operations tied to Figma cloud

These tools must still be present in the parity matrix but are not required for current local parity delivery.

## 3. Runtime and Function Implementation Plan

### 3.1 Primary local write path

Kraftwerk v3 must define a local `use_figma` equivalent as the primary local write surface.

This tool is the main execution model for local parity because it allows:

- one script payload
- one execution scope
- one normalized result path
- less fidelity loss than multi-tool relay orchestration

Granular official tool names remain exposed publicly, but they may internally:

- execute directly against plugin-runtime handlers, or
- route through the local script runtime where that reduces duplication

### 3.2 Plugin runtime module layout

The plugin runtime must be organized into explicit modules with these responsibilities:

- `connection/session manager`
  - plugin-side channel and request tracking
- `relay message router`
  - inbound/outbound envelope handling
- `official tool registry`
  - canonical tool metadata, schemas, and placement
- `plugin command handlers`
  - direct local runtime functions for supported canvas operations
- `script runner`
  - local `use_figma` execution
- `serializer`
  - normalized success, error, and progress payload formatting

### 3.3 Normalized execution envelope

Every local plugin operation must use one normalized execution envelope.

Request fields:

- `id`
- `tool`
- `params`
- optional execution metadata

Progress fields:

- `id`
- `tool`
- `status`
- `progress`
- optional stage label
- optional payload

Success fields:

- `id`
- `result`
- optional `meta`

Error fields:

- `id`
- `error.code`
- `error.message`
- optional `error.details`

All plugin results must be JSON-serializable before they leave the plugin runtime.

### 3.4 Local `use_figma` contract

The local script runner must accept:

- `code`
- `description`
- optional execution context fields when needed

Required behavior:

- execute inside the Figma Plugin API runtime
- return JSON-serializable output
- support structured progress events
- enforce timeouts
- normalize thrown errors into the shared error shape

The local script runner is not an unrestricted legacy-command tunnel. It is the new canonical local execution engine.

### 3.5 Validation strategy

Validation is shared and centralized:

- MCP layer validates external schemas
- plugin runtime validates execution prerequisites
- serializer normalizes outputs and failures

Validation must not be duplicated in multiple incompatible places.

### 3.6 Direct plugin-runtime implementation group

These behaviors are implemented directly in the plugin runtime:

- shape creation
- layout mutations
- styling mutations
- text operations
- component and property operations
- variable operations
- export operations
- prototype operations
- selection/document operations

These are local-canvas capabilities and must not depend on hosted Figma services.

### 3.7 MCP-wrapper-only implementation group

These behaviors are wrapper-owned:

- schema adaptations
- multi-step composition helpers
- normalized response shaping
- compatibility wrappers over script-runner execution

Wrappers must not invent new public names outside the official canonical surface.

### 3.8 Internal helper functions

Internal helpers are allowed and expected for:

- node lookup
- component and property binding
- variable resolution
- export packaging
- response normalization
- progress emission

These helpers remain internal implementation detail and do not become public tools automatically.

## 4. Legacy Comparison and Extension Matrix

### 4.1 Comparison objective

The old plugin tool surface must be compared against the official parity matrix and classified. The goal is not to preserve the old public surface. The goal is to decide whether each old-only capability is:

- internal helper only
- optional Kraftwerk extension
- dropped entirely

### 4.2 Required matrix fields

Each legacy-only row must include:

- old tool or parameter name
- whether official Figma MCP has an equivalent
- value of the legacy capability
- classification
  - `helper-only`
  - `extension`
  - `drop`
- reason

### 4.3 Classification rules

Use these rules when comparing old behavior:

- if official MCP already covers it adequately:
  - do not preserve it as a public alias
  - route through official naming only
- if it is only an implementation convenience:
  - classify as `helper-only`
- if it provides clear additional local value not present in official MCP:
  - classify as `extension`
- if it is redundant, legacy, or low-value:
  - classify as `drop`

### 4.4 Extension policy

Any retained extension must be explicitly namespaced as Kraftwerk-specific.

It must not:

- masquerade as official parity
- leak into official schemas
- change canonical output contracts of official tools

### 4.5 Legacy-only parameters

Legacy-only parameters must be evaluated independently from tool names.

If an old parameter:

- is not part of official MCP
- and is not essential for parity

then it must not be added to the official-canonical surface.

Only extension-scoped tools may carry extension-only parameters.

## 5. Component Parity Strategy

### 5.1 Locked parity set

The component set for parity preparation is locked:

1. `Badge`
2. `Button`
3. `TextInput`
4. `Popover`
5. `Dialog`

### 5.2 Why these components

- `Badge`
  - validates simple primitive creation, text, optional icon/property behavior
- `Button`
  - validates large variant generation in a single script run
- `TextInput`
  - validates fill, border, focus, icon, text, and property coordination
- `Popover`
  - validates dependency discovery, slot composition, and composite layout
- `Dialog`
  - validates high-complexity composite behavior, dependency reuse, slot insertion, and instance mutation

### 5.3 Proof targets

The parity strategy must prove these two claims:

- `Button`
  - a single local script invocation can generate the full variant set in one run
- `Dialog`
  - local script execution can handle composite dependency and mutation complexity without falling back to fragmented legacy orchestration

### 5.4 Evaluation method

For each parity component, implementation work must compare:

- target behavior under official-style `use_figma`
- current Schwarzgewalt builder behavior
- resulting local Kraftwerk script-runner behavior

This is not a visual-only comparison. It includes:

- structure
- component properties
- slots
- variable binding
- variant naming
- dependency handling

## 6. Test and Acceptance Criteria

### 6.1 Connection tests

- plugin connects to websocket server
- channel join works with old wire contract
- request-response correlation survives reconnects
- heartbeat failures surface correctly
- timeouts surface correctly

### 6.2 Tool inventory tests

- every official tool has a parity row
- every tool is classified as plugin-runtime, MCP-wrapper, relay pass-through, future local parity, or out of current build
- no canonical public tool uses legacy naming

### 6.3 Runtime tests

- normalized success, error, and progress envelopes are consistent
- local `use_figma` executes a simple create-frame script successfully
- local `use_figma` returns serializable results
- local `use_figma` returns normalized timeout errors

### 6.4 Parity tests

- `Badge` builds successfully through one local script run
- `Button` full variant set builds successfully through one local script run
- `TextInput` preserves styling and property behavior
- `Popover` validates dependency and slot behavior
- `Dialog` validates composite dependency, slot insertion, and instance mutation behavior

### 6.5 Legacy comparison tests

- every old-only tool is classified as helper-only, extension, or drop
- no legacy-only params leak into canonical official tool schemas

## 7. Implementation Order

Implementation work should proceed in this order:

1. connection/session subsystem
2. normalized transport envelopes
3. canonical official tool registry and parity matrix
4. local `use_figma` script runner
5. direct plugin-runtime canvas handlers
6. wrapper tooling where needed
7. legacy comparison matrix
8. parity component validation in locked order:
   - `Badge`
   - `Button`
   - `TextInput`
   - `Popover`
   - `Dialog`

## Assumptions

- Old connection logic is reused only at the websocket/channel protocol level.
- The old command-switch runtime model is not carried forward as the v3 execution model.
- Official Figma MCP naming is the only canonical public API naming in v3.
- Out-of-current-build official capabilities remain documented in parity inventory even if they are not part of the current local milestone.
- Earlier parity research exists as supporting context, but this file is the decision-complete implementation specification for Kraftwerk v3.
