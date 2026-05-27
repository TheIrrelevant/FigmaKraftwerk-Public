/**
 * @file Canonical official Figma MCP tool registry for Kraftwerk.
 * @description Defines the official public tool inventory, parameter names, capability class, backend placement, and implementation target.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

export type ToolCapabilityClass =
  | "read_only"
  | "write"
  | "file_management"
  | "code_connect"
  | "capture_import";

export type BackendPlacement =
  | "plugin_runtime"
  | "mcp_wrapper"
  | "relay_pass_through";

export type ImplementationTarget =
  | "direct_parity"
  | "adapter_required"
  | "future_local_parity"
  | "out_of_current_build";

export interface OfficialToolDefinition {
  name: string;
  purpose: string;
  params: string[];
  capabilityClass: ToolCapabilityClass;
  backendPlacement: BackendPlacement;
  implementationTarget: ImplementationTarget;
}

export const OFFICIAL_FIGMA_MCP_TOOLS: OfficialToolDefinition[] = [
  {
    name: "add_code_connect_map",
    purpose: "Add a Code Connect mapping from a Figma node to a code component.",
    params: [
      "fileKey",
      "nodeId",
      "componentName",
      "source",
      "label",
      "clientFrameworks?",
      "clientLanguages?",
      "template?",
      "templateDataJson?",
    ],
    capabilityClass: "code_connect",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "create_design_system_rules",
    purpose: "Generate design-system rules guidance for a connected repo.",
    params: ["clientFrameworks?", "clientLanguages?"],
    capabilityClass: "read_only",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "adapter_required",
  },
  {
    name: "create_new_file",
    purpose: "Create a new Figma or FigJam file in the authenticated account.",
    params: ["editorType", "fileName", "planKey"],
    capabilityClass: "file_management",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "generate_diagram",
    purpose: "Generate a FigJam diagram from Mermaid syntax.",
    params: ["name", "mermaidSyntax", "userIntent?"],
    capabilityClass: "file_management",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "generate_figma_design",
    purpose: "Capture or import a live webpage or HTML into a Figma design file.",
    params: ["captureId?", "outputMode?", "fileName?", "planKey?", "fileKey?", "nodeId?"],
    capabilityClass: "capture_import",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "get_code_connect_map",
    purpose: "Fetch Code Connect mapping for a Figma node.",
    params: ["fileKey", "nodeId", "codeConnectLabel?"],
    capabilityClass: "code_connect",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "get_code_connect_suggestions",
    purpose: "Fetch AI-suggested Code Connect mappings for a Figma node.",
    params: [
      "fileKey",
      "nodeId",
      "clientFrameworks?",
      "clientLanguages?",
      "excludeMappingPrompt?",
    ],
    capabilityClass: "code_connect",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "get_context_for_code_connect",
    purpose: "Return component metadata and descendant context for Code Connect template authoring.",
    params: ["fileKey", "nodeId", "clientFrameworks?", "clientLanguages?"],
    capabilityClass: "code_connect",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "get_design_context",
    purpose: "Return structured design context and starter code for a specific Figma node.",
    params: [
      "fileKey",
      "nodeId",
      "clientFrameworks?",
      "clientLanguages?",
      "disableCodeConnect?",
      "excludeScreenshot?",
      "forceCode?",
    ],
    capabilityClass: "read_only",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "adapter_required",
  },
  {
    name: "get_figjam",
    purpose: "Generate UI code or structured context for a FigJam node.",
    params: ["fileKey", "nodeId", "includeImagesOfNodes?"],
    capabilityClass: "read_only",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "get_metadata",
    purpose: "Return sparse XML metadata for a Figma node or page.",
    params: ["fileKey", "nodeId", "clientFrameworks?", "clientLanguages?"],
    capabilityClass: "read_only",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "future_local_parity",
  },
  {
    name: "get_screenshot",
    purpose: "Return a screenshot for a Figma node.",
    params: ["fileKey", "nodeId", "maxDimension?"],
    capabilityClass: "read_only",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "adapter_required",
  },
  {
    name: "get_variable_defs",
    purpose: "Return variable definitions resolved for a Figma node.",
    params: ["fileKey", "nodeId", "clientFrameworks?", "clientLanguages?"],
    capabilityClass: "read_only",
    backendPlacement: "plugin_runtime",
    implementationTarget: "future_local_parity",
  },
  {
    name: "search_design_system",
    purpose: "Search components, variables, and styles across design-system libraries.",
    params: [
      "fileKey",
      "query",
      "disableCodeConnect?",
      "includeComponents?",
      "includeVariables?",
      "includeStyles?",
      "includeLibraryKeys?",
    ],
    capabilityClass: "read_only",
    backendPlacement: "plugin_runtime",
    implementationTarget: "future_local_parity",
  },
  {
    name: "send_code_connect_mappings",
    purpose: "Persist one or more Code Connect mappings to Figma.",
    params: ["fileKey", "nodeId", "mappings", "clientFrameworks?", "clientLanguages?"],
    capabilityClass: "code_connect",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
  {
    name: "import_image",
    purpose: "Import a local image file into a Figma frame as an image fill. The MCP server reads the file from disk and sends base64 bytes to the plugin.",
    params: ["filePath", "frameWidth?", "frameHeight?", "frameName?"],
    capabilityClass: "capture_import",
    backendPlacement: "plugin_runtime",
    implementationTarget: "direct_parity",
  },
  {
    name: "use_figma",
    purpose: "Execute JavaScript against the Figma Plugin API to create, edit, inspect, or delete design content.",
    params: ["fileKey", "description", "code", "skillNames?"],
    capabilityClass: "write",
    backendPlacement: "plugin_runtime",
    implementationTarget: "direct_parity",
  },
  {
    name: "whoami",
    purpose: "Return authenticated-user and plan information for the Figma account.",
    params: [],
    capabilityClass: "file_management",
    backendPlacement: "mcp_wrapper",
    implementationTarget: "out_of_current_build",
  },
];

export const LOCAL_TRANSPORT_TOOL_NAMES = [
  "connect_to_figma",
  "join_channel",
  "get_connection_status",
] as const;

export const CURRENT_LOCAL_PUBLIC_TOOL_NAMES = [
  // Official Figma MCP tools
  "add_code_connect_map",
  "create_design_system_rules",
  "create_new_file",
  "generate_diagram",
  "generate_figma_design",
  "get_code_connect_map",
  "get_code_connect_suggestions",
  "get_context_for_code_connect",
  "get_design_context",
  "get_figjam",
  "get_metadata",
  "get_screenshot",
  "get_variable_defs",
  "search_design_system",
  "send_code_connect_mappings",
  "import_image",
  "use_figma",
  "whoami",
  // Transport tools (required for local WebSocket bridge)
  "connect_to_figma",
  "join_channel",
  "get_connection_status",
] as const;

export function getOfficialToolDefinition(name: string) {
  return OFFICIAL_FIGMA_MCP_TOOLS.find((tool) => tool.name === name) ?? null;
}

export function listOfficialToolDefinitions() {
  return OFFICIAL_FIGMA_MCP_TOOLS.slice();
}

export function isLocalPublicToolName(name: string) {
  return (CURRENT_LOCAL_PUBLIC_TOOL_NAMES as readonly string[]).includes(name);
}
