/**
 * @file Initial official-name-aligned tool registry.
 * @description Provides the first local plugin runtime tool implementations using canonical official-style names.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { createRuntimeHelpers } from "./helpers";
import {
  CURRENT_LOCAL_PUBLIC_TOOL_NAMES,
  isLocalPublicToolName,
  listOfficialToolDefinitions,
} from "./official-tool-registry";

import { runLocalUseFigma } from "./script-runner";
import { createErrorEnvelope, createProgressEnvelope, createSuccessEnvelope } from "./serializer";
import type {
  PluginMessage,
  RuntimeErrorEnvelope,
  RuntimeProgressEnvelope,
  RuntimeRequest,
  RuntimeSuccessEnvelope,
} from "./types";

type RuntimeResponse =
  | { type: "success"; envelope: RuntimeSuccessEnvelope }
  | { type: "error"; envelope: RuntimeErrorEnvelope };

type RestExportResult = {
  document?: unknown;
};

type ToolHandler = (
  request: RuntimeRequest,
  emitPluginMessage: (message: PluginMessage) => void,
) => Promise<RuntimeResponse>;

function emitProgress(
  emitPluginMessage: (message: PluginMessage) => void,
  envelope: RuntimeProgressEnvelope,
) {
  emitPluginMessage({
    type: "runtime-progress",
    envelope,
  });
}

function serializeMetadataNode(node: BaseNode & Partial<SceneNode>, depth = 0): string {
  const indent = "  ".repeat(depth);
  const attrs = [
    `id="${node.id}"`,
    `name="${"name" in node && typeof node.name === "string" ? node.name.replace(/"/g, "&quot;") : node.id}"`,
    `type="${node.type}"`,
    "x" in node && typeof node.x === "number" ? `x="${node.x}"` : null,
    "y" in node && typeof node.y === "number" ? `y="${node.y}"` : null,
    "width" in node && typeof node.width === "number" ? `width="${node.width}"` : null,
    "height" in node && typeof node.height === "number" ? `height="${node.height}"` : null,
  ]
    .filter(Boolean)
    .join(" ");

  if ("children" in node && Array.isArray(node.children) && node.children.length > 0) {
    const children = node.children
      .map((child) => serializeMetadataNode(child as BaseNode & Partial<SceneNode>, depth + 1))
      .join("\n");
    return `${indent}<node ${attrs}>\n${children}\n${indent}</node>`;
  }

  return `${indent}<node ${attrs} />`;
}

async function resolveBoundVariableAlias(alias: VariableAlias | undefined) {
  if (!alias) return null;
  const variable = await figma.variables.getVariableByIdAsync(alias.id);
  if (!variable) return null;
  const modeEntries = Object.entries(variable.valuesByMode);
  const firstValue = modeEntries.length > 0 ? modeEntries[0][1] : undefined;
  const resolvedValue =
    firstValue && typeof firstValue === "object" && "r" in firstValue
      ? {
          r: (firstValue as RGBA).r,
          g: (firstValue as RGBA).g,
          b: (firstValue as RGBA).b,
          a: (firstValue as RGBA).a,
          hex: `#${[firstValue.r, firstValue.g, firstValue.b]
            .map((channel) =>
              Math.max(0, Math.min(255, Math.round(channel * 255)))
                .toString(16)
                .padStart(2, "0"),
            )
            .join("")}`,
        }
      : firstValue != null ? firstValue : null;
  return {
    id: variable.id,
    name: variable.name,
    resolvedType: variable.resolvedType,
    value: resolvedValue,
  };
}

const CODE_CONNECT_KEY = "kraftwerk_code_connect_map";

async function getNodeOrThrow(nodeId: string) {
  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node) {
    throw new Error(`Node not found: ${nodeId}`);
  }
  return node;
}

function readCodeConnectMap(node: BaseNode) {
  const raw = "getPluginData" in node ? node.getPluginData(CODE_CONNECT_KEY) : "";
  if (!raw) {
    return {};
  }
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function writeCodeConnectMap(node: BaseNode, value: Record<string, unknown>) {
  if (!("setPluginData" in node)) {
    throw new Error("Node does not support plugin data");
  }
  const pluginDataNode = node as BaseNode & PluginDataMixin;
  pluginDataNode.setPluginData(CODE_CONNECT_KEY, JSON.stringify(value));
}

function normalizeComponentName(name: string) {
  return name
    .split(/[\/\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function guessCodeConnectSource(componentName: string, frameworks: string | null) {
  const normalized = normalizeComponentName(componentName || "Component");
  if (frameworks && frameworks.toLowerCase().includes("react")) {
    return `src/components/${normalized}.tsx`;
  }
  if (frameworks && frameworks.toLowerCase().includes("vue")) {
    return `src/components/${normalized}.vue`;
  }
  return `src/components/${normalized}.ts`;
}

function summarizeDesignSystemRules(frameworks: string | null, languages: string | null) {
  const frameworkText = frameworks || "unspecified framework";
  const languageText = languages || "unspecified language";
  return [
    `Use existing project components before creating new ones.`,
    `Keep implementation aligned with ${frameworkText}.`,
    `Author code in ${languageText} conventions already present in the repo.`,
    `Prefer tokens, variables, and reusable typography over inline values.`,
    `Treat design context as intent and adapt it to project architecture rather than copying raw output.`,
  ].join("\n");
}

function buildDescendantTree(node: BaseNode & Partial<SceneNode>): Record<string, unknown> {
  const result: Record<string, unknown> = {
    id: node.id,
    type: node.type,
    name: "name" in node && typeof node.name === "string" ? node.name : node.id,
  };

  if ("children" in node && Array.isArray(node.children)) {
    result.children = node.children.map((child) =>
      buildDescendantTree(child as BaseNode & Partial<SceneNode>),
    );
  }

  return result;
}

const localToolHandlers: Record<string, ToolHandler> = {
  async add_code_connect_map(request) {
    try {
      if (
        !request.params ||
        typeof request.params.nodeId !== "string" ||
        typeof request.params.componentName !== "string" ||
        typeof request.params.source !== "string" ||
        typeof request.params.label !== "string"
      ) {
        throw new Error("Missing required Code Connect parameters");
      }
      const node = await getNodeOrThrow(request.params.nodeId);
      const existing = readCodeConnectMap(node);
      const next = Object.assign({}, existing, {
        [request.params.label]: {
          componentName: request.params.componentName,
          source: request.params.source,
          label: request.params.label,
          fileKey: typeof request.params.fileKey === "string" ? request.params.fileKey : null,
          template:
            typeof request.params.template === "string" ? request.params.template : null,
          templateDataJson:
            typeof request.params.templateDataJson === "string"
              ? request.params.templateDataJson
              : null,
          clientFrameworks:
            typeof request.params.clientFrameworks === "string"
              ? request.params.clientFrameworks
              : null,
          clientLanguages:
            typeof request.params.clientLanguages === "string"
              ? request.params.clientLanguages
              : null,
        },
      });
      writeCodeConnectMap(node, next);
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          nodeId: node.id,
          mappings: next,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async create_design_system_rules(request) {
    try {
      const frameworks =
        request.params && typeof request.params.clientFrameworks === "string"
          ? request.params.clientFrameworks
          : null;
      const languages =
        request.params && typeof request.params.clientLanguages === "string"
          ? request.params.clientLanguages
          : null;
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          rules: summarizeDesignSystemRules(frameworks, languages),
          clientFrameworks: frameworks,
          clientLanguages: languages,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async create_new_file(request) {
    try {
      const fileName =
        request.params && typeof request.params.fileName === "string"
          ? request.params.fileName
          : "Untitled";
      const page = figma.createPage();
      page.name = fileName;
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          localOnly: true,
          editorType:
            request.params && typeof request.params.editorType === "string"
              ? request.params.editorType
              : "design",
          fileName,
          pageId: page.id,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async generate_diagram(request) {
    try {
      const name =
        request.params && typeof request.params.name === "string"
          ? request.params.name
          : "Diagram";
      const mermaidSyntax =
        request.params && typeof request.params.mermaidSyntax === "string"
          ? request.params.mermaidSyntax
          : "";
      const page = figma.createPage();
      page.name = name;
      await figma.setCurrentPageAsync(page);
      const title = figma.createText();
      await figma.loadFontAsync({ family: "Inter", style: "Semi Bold" });
      title.characters = name;
      title.fontName = { family: "Inter", style: "Semi Bold" };
      title.fontSize = 24;
      page.appendChild(title);
      const body = figma.createText();
      await figma.loadFontAsync({ family: "Inter", style: "Regular" });
      body.characters = mermaidSyntax || "No Mermaid syntax provided.";
      body.fontName = { family: "Inter", style: "Regular" };
      body.fontSize = 12;
      body.y = 48;
      page.appendChild(body);
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          localOnly: true,
          pageId: page.id,
          name,
          createdNodes: [title.id, body.id],
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async generate_figma_design(request) {
    try {
      const page = figma.createPage();
      page.name =
        request.params && typeof request.params.fileName === "string"
          ? request.params.fileName
          : "Generated Design";
      await figma.setCurrentPageAsync(page);
      const frame = figma.createFrame();
      frame.name = "Generated Design Placeholder";
      frame.resize(720, 480);
      frame.fills = [{ type: "SOLID", color: { r: 0.133, g: 0.129, b: 0.129 } }];
      page.appendChild(frame);
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          localOnly: true,
          pageId: page.id,
          frameId: frame.id,
          outputMode:
            request.params && typeof request.params.outputMode === "string"
              ? request.params.outputMode
              : null,
          note: "Local placeholder generated. Capture/import workflow is not implemented in the current local build.",
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_code_connect_map(request) {
    try {
      if (!request.params || typeof request.params.nodeId !== "string") {
        throw new Error("Missing nodeId parameter");
      }
      const node = await getNodeOrThrow(request.params.nodeId);
      const mappings = readCodeConnectMap(node);
      const label =
        typeof request.params.codeConnectLabel === "string"
          ? request.params.codeConnectLabel
          : null;
      const result =
        label && mappings[label] ? { [label]: mappings[label] } : mappings;
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          nodeId: node.id,
          mappings: result,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_code_connect_suggestions(request) {
    try {
      if (!request.params || typeof request.params.nodeId !== "string") {
        throw new Error("Missing nodeId parameter");
      }
      const node = await getNodeOrThrow(request.params.nodeId);
      const nodeName =
        "name" in node && typeof node.name === "string" ? node.name : "Component";
      const frameworks =
        request.params && typeof request.params.clientFrameworks === "string"
          ? request.params.clientFrameworks
          : null;
      const languages =
        request.params && typeof request.params.clientLanguages === "string"
          ? request.params.clientLanguages
          : null;
      const suggestion = {
        nodeId: node.id,
        componentName: normalizeComponentName(nodeName),
        source: guessCodeConnectSource(nodeName, frameworks),
        label:
          frameworks && frameworks.toLowerCase().includes("react")
            ? "React"
            : "Javascript",
      };
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          suggestions: [suggestion],
          prompt:
            request.params && request.params.excludeMappingPrompt === true
              ? null
              : `Map ${nodeName} to ${suggestion.source} using ${suggestion.label}.`,
          clientFrameworks: frameworks,
          clientLanguages: languages,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_context_for_code_connect(request) {
    try {
      if (!request.params || typeof request.params.nodeId !== "string") {
        throw new Error("Missing nodeId parameter");
      }
      const node = await getNodeOrThrow(request.params.nodeId);
      const componentPropertyDefinitions =
        "componentPropertyDefinitions" in node
          ? (node as ComponentNode | ComponentSetNode).componentPropertyDefinitions
          : null;
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          nodeId: node.id,
          fileKey:
            request.params && typeof request.params.fileKey === "string"
              ? request.params.fileKey
              : null,
          componentPropertyDefinitions,
          tree: buildDescendantTree(node as BaseNode & Partial<SceneNode>),
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async import_image(request) {
    try {
      const imageBase64 =
        request.params && typeof request.params.imageBase64 === "string"
          ? request.params.imageBase64
          : null;
      if (!imageBase64) {
        throw new Error("Missing imageBase64 parameter — server should have read the file");
      }

      const lookup = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      const cleanBase64 = imageBase64.replace(/[^A-Za-z0-9+/]/g, "");
      const paddedLen = cleanBase64.length;
      const bytes = new Uint8Array((paddedLen * 3) >> 2);
      let p = 0;
      for (let i = 0; i < paddedLen; i += 4) {
        const a = lookup.indexOf(cleanBase64[i]);
        const b = lookup.indexOf(cleanBase64[i + 1]);
        const c = lookup.indexOf(cleanBase64[i + 2]);
        const d = lookup.indexOf(cleanBase64[i + 3]);
        const bits = (a << 18) | (b << 12) | (c << 6) | d;
        bytes[p++] = (bits >> 16) & 0xff;
        if (c !== -1) bytes[p++] = (bits >> 8) & 0xff;
        if (d !== -1) bytes[p++] = bits & 0xff;
      }

      const image = figma.createImage(bytes);

      const frameWidth =
        request.params && typeof request.params.frameWidth === "number"
          ? request.params.frameWidth
          : 1440;
      const frameHeight =
        request.params && typeof request.params.frameHeight === "number"
          ? request.params.frameHeight
          : 900;
      const frameName =
        request.params && typeof request.params.frameName === "string"
          ? request.params.frameName
          : "Imported Image";

      const frame = figma.createFrame();
      frame.name = frameName;
      frame.resize(frameWidth, frameHeight);
      frame.fills = [
        {
          type: "IMAGE",
          imageHash: image.hash,
          scaleMode: "FILL",
        },
      ];
      figma.currentPage.appendChild(frame);

      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          frameId: frame.id,
          frameName: frame.name,
          imageHash: image.hash,
          width: frameWidth,
          height: frameHeight,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async use_figma(request, emitPluginMessage) {
    const code =
      request.params && typeof request.params.code === "string" ? request.params.code : "";
    const description =
      request.params && typeof request.params.description === "string"
        ? request.params.description
        : "Local use_figma execution";

    if (!code.trim()) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, new Error("Missing code parameter")),
      };
    }

    const timeoutMs =
      request.params && typeof request.params.timeoutMs === "number"
        ? request.params.timeoutMs
        : undefined;

    try {
      const result = await runLocalUseFigma(code, {
        requestId: request.id,
        tool: request.tool,
        params: Object.assign({}, request.params || {}, { description }),
        timeoutMs,
        helpers: createRuntimeHelpers(),
        emitProgress: (envelope) => emitProgress(emitPluginMessage, envelope),
      });

      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, result, {
          description,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_connection_status(request) {
    try {
      const inventory = listOfficialToolDefinitions();
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          runtime: "plugin_runtime",
          implementedTools: CURRENT_LOCAL_PUBLIC_TOOL_NAMES,
          officialInventoryCount: inventory.length,
          transportTools: CURRENT_LOCAL_PUBLIC_TOOL_NAMES.filter((tool) =>
            ["connect_to_figma", "join_channel", "get_connection_status"].includes(tool),
          ),
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async connect_to_figma(request) {
    return {
      type: "success",
      envelope: createSuccessEnvelope(request.id, request.tool, {
        connected: true,
        message: "Plugin runtime is ready for websocket transport; UI owns socket session.",
      }),
    };
  },

  async join_channel(request) {
    const channel =
      request.params && typeof request.params.channel === "string"
        ? request.params.channel
        : null;
    if (!channel) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, new Error("Missing channel parameter")),
      };
    }
    return {
      type: "success",
      envelope: createSuccessEnvelope(request.id, request.tool, {
        channel,
        message: `Channel ${channel} acknowledged by plugin runtime.`,
      }),
    };
  },

  async get_metadata(request) {
    try {
      const nodeId =
        request.params && typeof request.params.nodeId === "string" && request.params.nodeId
          ? request.params.nodeId
          : figma.currentPage.id;
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node) {
        throw new Error(`Node not found: ${nodeId}`);
      }
      const xml = serializeMetadataNode(node as BaseNode & Partial<SceneNode>);
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          fileKey:
            request.params && typeof request.params.fileKey === "string"
              ? request.params.fileKey
              : null,
          nodeId,
          xml,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_screenshot(request) {
    try {
      const nodeId =
        request.params && typeof request.params.nodeId === "string" && request.params.nodeId
          ? request.params.nodeId
          : null;
      if (!nodeId) {
        throw new Error("Missing nodeId parameter");
      }
      const maxDim =
        request.params && typeof request.params.maxDimension === "number"
          ? request.params.maxDimension
          : 2048;
      const helpers = createRuntimeHelpers();
      const imageBase64 = await helpers.nodes.exportPngBase64(nodeId, maxDim);
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          fileKey:
            request.params && typeof request.params.fileKey === "string"
              ? request.params.fileKey
              : null,
          nodeId,
          format: "PNG",
          mimeType: "image/png",
          imageBase64,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_design_context(request) {
    try {
      const nodeId =
        request.params && typeof request.params.nodeId === "string" && request.params.nodeId
          ? request.params.nodeId
          : null;
      if (!nodeId) {
        throw new Error("Missing nodeId parameter");
      }

      const helpers = createRuntimeHelpers();
      const [nodeInfo, screenshotBase64, starterCode] = await Promise.all([
        helpers.nodes.exportRest(nodeId),
        helpers.nodes.exportPngBase64(nodeId),
        helpers.nodes.buildStarterCode(nodeId),
      ]);
      const restInfo = nodeInfo as RestExportResult;

      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          fileKey:
            request.params && typeof request.params.fileKey === "string"
              ? request.params.fileKey
              : null,
          nodeId,
          metadata: restInfo.document,
          screenshot: {
            format: "PNG",
            mimeType: "image/png",
            imageBase64: screenshotBase64,
          },
          code: starterCode,
          assets: {},
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_variable_defs(request) {
    try {
      const nodeId =
        request.params && typeof request.params.nodeId === "string" && request.params.nodeId
          ? request.params.nodeId
          : null;
      if (!nodeId) {
        throw new Error("Missing nodeId parameter");
      }
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node) {
        throw new Error(`Node not found: ${nodeId}`);
      }

      const bound =
        (node as SceneNode).boundVariables != null
          ? ((node as SceneNode).boundVariables as Record<string, unknown>)
          : {};
      const entries = [];
      const byName: Record<string, unknown> = {};

      for (const [field, value] of Object.entries(bound)) {
        if (Array.isArray(value)) {
          for (const entry of value) {
            const resolved = await resolveBoundVariableAlias(entry);
            if (resolved) {
              entries.push({ field, variable: resolved });
              byName[resolved.name] = resolved.value;
            }
          }
          continue;
        }
        if (value && typeof value === "object" && "id" in value) {
          const resolved = await resolveBoundVariableAlias(value as VariableAlias);
          if (resolved) {
            entries.push({ field, variable: resolved });
            byName[resolved.name] = resolved.value;
          }
        }
      }

      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          nodeId,
          definitions: byName,
          variables: entries,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async search_design_system(request) {
    try {
      const query =
        request.params && typeof request.params.query === "string"
          ? request.params.query.trim().toLowerCase()
          : "";
      if (!query) {
        throw new Error("Missing query parameter");
      }

      const includeComponents = !request.params || request.params.includeComponents !== false;
      const includeVariables = !request.params || request.params.includeVariables !== false;
      const includeStyles = !request.params || request.params.includeStyles !== false;

      const result = {
        query,
        libraries: [] as Array<{ key: string; name: string }>,
        components: [] as Array<{ id: string; name: string; type: string }>,
        variables: [] as Array<{ id: string; name: string; resolvedType: string }>,
        styles: [] as Array<{ id: string; name: string; styleType: string }>,
      };

      if (includeComponents) {
        const components = figma.root.findAllWithCriteria({
          types: ["COMPONENT", "COMPONENT_SET"],
        });
        result.components = components
          .filter((node) => node.name.toLowerCase().includes(query))
          .map((node) => ({ id: node.id, name: node.name, type: node.type }));
      }

      if (includeVariables) {
        const variables = await figma.variables.getLocalVariablesAsync();
        result.variables = variables
          .filter((variable) => variable.name.toLowerCase().includes(query))
          .map((variable) => ({
            id: variable.id,
            name: variable.name,
            resolvedType: variable.resolvedType,
          }));
      }

      if (includeStyles) {
        const textStyles = await figma.getLocalTextStylesAsync();
        const paintStyles = await figma.getLocalPaintStylesAsync();
        const allStyles: Array<TextStyle | PaintStyle> = [];
        textStyles.forEach((style) => allStyles.push(style));
        paintStyles.forEach((style) => allStyles.push(style));
        result.styles = allStyles
          .filter((style) => style.name.toLowerCase().includes(query))
          .map((style) => ({
            id: style.id,
            name: style.name,
            styleType: "type" in style ? style.type : "STYLE",
          }));
      }

      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, result),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async send_code_connect_mappings(request) {
    try {
      if (
        !request.params ||
        typeof request.params.nodeId !== "string" ||
        !Array.isArray(request.params.mappings)
      ) {
        throw new Error("Missing nodeId or mappings parameter");
      }
      const saved = [];
      for (const entry of request.params.mappings as Array<Record<string, unknown>>) {
        if (
          typeof entry.nodeId !== "string" ||
          typeof entry.componentName !== "string" ||
          typeof entry.source !== "string" ||
          typeof entry.label !== "string"
        ) {
          continue;
        }
        const node = await getNodeOrThrow(entry.nodeId);
        const existing = readCodeConnectMap(node);
        const next = Object.assign({}, existing, {
          [entry.label]: {
            componentName: entry.componentName,
            source: entry.source,
            label: entry.label,
            template: typeof entry.template === "string" ? entry.template : null,
            templateDataJson:
              typeof entry.templateDataJson === "string"
                ? entry.templateDataJson
                : null,
          },
        });
        writeCodeConnectMap(node, next);
        saved.push({ nodeId: node.id, label: entry.label });
      }
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          savedCount: saved.length,
          saved,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async get_figjam(request) {
    try {
      const note =
        "Local Kraftwerk runtime is attached to a Figma design plugin context. FigJam-specific execution is not available in the current build.";
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          localOnly: true,
          supported: false,
          note,
          fileKey:
            request.params && typeof request.params.fileKey === "string"
              ? request.params.fileKey
              : null,
          nodeId:
            request.params && typeof request.params.nodeId === "string"
              ? request.params.nodeId
              : null,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },

  async whoami(request) {
    try {
      return {
        type: "success",
        envelope: createSuccessEnvelope(request.id, request.tool, {
          localOnly: true,
          plugin: "Kraftwerk",
          runtime: "plugin_runtime",
          document: figma.root.name,
          currentPage: figma.currentPage.name,
        }),
      };
    } catch (error) {
      return {
        type: "error",
        envelope: createErrorEnvelope(request.id, request.tool, error),
      };
    }
  },
};


export async function executeRuntimeRequest(
  request: RuntimeRequest,
  emitPluginMessage: (message: PluginMessage) => void,
) {
  if (!isLocalPublicToolName(request.tool)) {
    return {
      type: "error" as const,
      envelope: createErrorEnvelope(
        request.id,
        request.tool,
        new Error(`Tool is not part of the current public runtime surface: ${request.tool}`),
      ),
    };
  }

  const handler = localToolHandlers[request.tool];
  if (!handler) {
    return {
      type: "error" as const,
      envelope: createErrorEnvelope(
        request.id,
        request.tool,
        new Error(`Tool not implemented in local runtime: ${request.tool}`),
      ),
    };
  }

  emitProgress(
    emitPluginMessage,
    createProgressEnvelope(request.id, request.tool, "started", 0, "dispatch"),
  );
  return handler(request, emitPluginMessage);
}
