/**
 * @file Plugin runtime helpers.
 * @description Provides common helper functions to local runtime tools and the local use_figma runner.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { toJsonValue } from "./serializer";

function parseHexColor(input: string) {
  const hex = input.replace("#", "");
  const normalized = hex.length === 3
    ? hex.split("").map((char) => `${char}${char}`).join("")
    : hex;

  if (normalized.length !== 6 && normalized.length !== 8) {
    throw new Error(`Unsupported hex color: ${input}`);
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16) / 255;
  const green = Number.parseInt(normalized.slice(2, 4), 16) / 255;
  const blue = Number.parseInt(normalized.slice(4, 6), 16) / 255;
  const alpha =
    normalized.length === 8
      ? Number.parseInt(normalized.slice(6, 8), 16) / 255
      : 1;

  return { r: red, g: green, b: blue, a: alpha };
}

function normalizeColorInput(input: unknown) {
  if (typeof input === "string") {
    return parseHexColor(input);
  }

  if (input && typeof input === "object") {
    const value = input as { r?: number; g?: number; b?: number; a?: number };
    return {
      r: value.r != null ? value.r : 0,
      g: value.g != null ? value.g : 0,
      b: value.b != null ? value.b : 0,
      a: value.a != null ? value.a : 1,
    };
  }

  throw new Error("Invalid color input");
}

function serializeNode(node: BaseNode | null): Record<string, unknown> | null {
  if (!node) {
    return null;
  }

  const namedNode = node as BaseNode & { name?: string };
  const nodeName = namedNode.name != null ? namedNode.name : node.id;

  const base: Record<string, unknown> = {
    id: node.id,
    name: nodeName,
    type: node.type,
  };

  if ("x" in node && typeof node.x === "number") {
    base.x = node.x;
  }
  if ("y" in node && typeof node.y === "number") {
    base.y = node.y;
  }
  if ("width" in node && typeof node.width === "number") {
    base.width = node.width;
  }
  if ("height" in node && typeof node.height === "number") {
    base.height = node.height;
  }
  if ("visible" in node) {
    base.visible = node.visible;
  }
  if ("children" in node && Array.isArray(node.children)) {
    base.children = node.children.map((child) => serializeNode(child));
  }

  return base;
}

async function ensureInterFont(style = "Regular") {
  await figma.loadFontAsync({ family: "Inter", style });
}

async function createSampleFrame() {
  const frame = figma.createFrame();
  frame.name = "Kraftwerk Sample";
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisAlignItems = "MIN";
  frame.counterAxisAlignItems = "MIN";
  frame.paddingTop = 24;
  frame.paddingRight = 24;
  frame.paddingBottom = 24;
  frame.paddingLeft = 24;
  frame.itemSpacing = 12;
  frame.cornerRadius = 16;
  frame.resize(320, 160);
  frame.fills = [{ type: "SOLID", color: { r: 0.133, g: 0.129, b: 0.129 } }];

  await ensureInterFont("Semi Bold");
  const title = figma.createText();
  title.characters = "Kraftwerk";
  title.fontName = { family: "Inter", style: "Semi Bold" };
  title.fontSize = 24;
  title.fills = [{ type: "SOLID", color: { r: 0.976, g: 0.996, b: 1 } }];

  await ensureInterFont("Regular");
  const body = figma.createText();
  body.characters = "Kraftwerk bridge is installed and ready for local automation.";
  body.fontName = { family: "Inter", style: "Regular" };
  body.fontSize = 14;
  body.resize(272, body.height);
  body.fills = [{ type: "SOLID", color: { r: 0.886, g: 0.906, b: 0.914 } }];

  frame.appendChild(title);
  frame.appendChild(body);
  figma.currentPage.appendChild(frame);
  figma.viewport.scrollAndZoomIntoView([frame]);

  return serializeNode(frame);
}

function bytesToBase64(bytes: Uint8Array) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";

  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] != null ? bytes[index] : 0;
    const b = bytes[index + 1] != null ? bytes[index + 1] : 0;
    const c = bytes[index + 2] != null ? bytes[index + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;

    output += alphabet[(triple >> 18) & 0x3f];
    output += alphabet[(triple >> 12) & 0x3f];
    output += index + 1 < bytes.length ? alphabet[(triple >> 6) & 0x3f] : "=";
    output += index + 2 < bytes.length ? alphabet[triple & 0x3f] : "=";
  }

  return output;
}

function buildStarterCodeForNode(node: BaseNode | null) {
  if (!node) {
    return "";
  }

  if (node.type === "FRAME") {
    const frame = node as FrameNode;
    return [
      "const frame = figma.createFrame();",
      `frame.name = ${JSON.stringify(frame.name)};`,
      `frame.resize(${Math.round(frame.width)}, ${Math.round(frame.height)});`,
      `frame.x = ${Math.round(frame.x)};`,
      `frame.y = ${Math.round(frame.y)};`,
      frame.layoutMode !== "NONE" ? `frame.layoutMode = ${JSON.stringify(frame.layoutMode)};` : "",
      "figma.currentPage.appendChild(frame);",
      "return { id: frame.id, name: frame.name };",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (node.type === "TEXT") {
    const text = node as TextNode;
    return [
      "const text = figma.createText();",
      "await figma.loadFontAsync({ family: \"Inter\", style: \"Regular\" });",
      `text.characters = ${JSON.stringify(text.characters)};`,
      `text.x = ${Math.round(text.x)};`,
      `text.y = ${Math.round(text.y)};`,
      "figma.currentPage.appendChild(text);",
      "return { id: text.id, name: text.name };",
    ].join("\n");
  }

  return [
    `// Starter code for node type ${JSON.stringify(node.type)}`,
    "// Use figma.getNodeByIdAsync(...) or recreate this node manually.",
  ].join("\n");
}

function appendNode(node: SceneNode, parentId?: string) {
  if (parentId) {
    const parent = figma.getNodeById(parentId);
    if (!parent || !("appendChild" in parent)) {
      throw new Error(`Parent does not support children: ${parentId}`);
    }
    const childParent = parent as BaseNode & ChildrenMixin;
    childParent.appendChild(node);
    return childParent;
  }

  figma.currentPage.appendChild(node);
  return figma.currentPage;
}

function applyFill(node: BaseNode, fill: unknown) {
  if (!("fills" in node)) {
    throw new Error(`Node does not support fills: ${node.id}`);
  }
  const color = normalizeColorInput(fill);
  node.fills = [
    {
      type: "SOLID",
      color: { r: color.r, g: color.g, b: color.b },
      opacity: color.a,
    },
  ];
}

function applyStroke(node: BaseNode, stroke: unknown, strokeWeight?: number) {
  if (!("strokes" in node)) {
    throw new Error(`Node does not support strokes: ${node.id}`);
  }
  const color = normalizeColorInput(stroke);
  node.strokes = [
    {
      type: "SOLID",
      color: { r: color.r, g: color.g, b: color.b },
      opacity: color.a,
    },
  ];
  if ("strokeWeight" in node && typeof strokeWeight === "number") {
    node.strokeWeight = strokeWeight;
  }
}

async function createFrame(params: {
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  parentId?: string;
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL" | "GRID";
  primaryAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  counterAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "BASELINE";
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  itemSpacing?: number;
  cornerRadius?: number;
  clipsContent?: boolean;
  fill?: unknown;
  stroke?: unknown;
  strokeWeight?: number;
}) {
  const frame = figma.createFrame();
  frame.name = params.name != null ? params.name : "Frame";
  frame.resize(params.width != null ? params.width : 100, params.height != null ? params.height : 100);
  frame.x = params.x != null ? params.x : 0;
  frame.y = params.y != null ? params.y : 0;
  if (params.layoutMode) frame.layoutMode = params.layoutMode;
  if (params.primaryAxisAlignItems) frame.primaryAxisAlignItems = params.primaryAxisAlignItems;
  if (params.counterAxisAlignItems) frame.counterAxisAlignItems = params.counterAxisAlignItems;
  if (typeof params.paddingTop === "number") frame.paddingTop = params.paddingTop;
  if (typeof params.paddingRight === "number") frame.paddingRight = params.paddingRight;
  if (typeof params.paddingBottom === "number") frame.paddingBottom = params.paddingBottom;
  if (typeof params.paddingLeft === "number") frame.paddingLeft = params.paddingLeft;
  if (typeof params.itemSpacing === "number") frame.itemSpacing = params.itemSpacing;
  if (typeof params.cornerRadius === "number") frame.cornerRadius = params.cornerRadius;
  if (typeof params.clipsContent === "boolean") frame.clipsContent = params.clipsContent;
  if (params.fill !== undefined) applyFill(frame, params.fill);
  if (params.stroke !== undefined) applyStroke(frame, params.stroke, params.strokeWeight);
  appendNode(frame, params.parentId);
  return frame;
}

async function createRectangle(params: {
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  parentId?: string;
  cornerRadius?: number;
  fill?: unknown;
  stroke?: unknown;
  strokeWeight?: number;
}) {
  const rectangle = figma.createRectangle();
  rectangle.name = params.name != null ? params.name : "Rectangle";
  rectangle.resize(params.width != null ? params.width : 100, params.height != null ? params.height : 100);
  rectangle.x = params.x != null ? params.x : 0;
  rectangle.y = params.y != null ? params.y : 0;
  if (typeof params.cornerRadius === "number") {
    rectangle.cornerRadius = params.cornerRadius;
  }
  if (params.fill !== undefined) applyFill(rectangle, params.fill);
  if (params.stroke !== undefined) applyStroke(rectangle, params.stroke, params.strokeWeight);
  appendNode(rectangle, params.parentId);
  return rectangle;
}

async function createTextNode(params: {
  name?: string;
  text?: string;
  characters?: string;
  x?: number;
  y?: number;
  parentId?: string;
  fontFamily?: string;
  fontStyle?: string;
  fontSize?: number;
  fill?: unknown;
}) {
  const textNode = figma.createText();
  const fontFamily = params.fontFamily != null ? params.fontFamily : "Inter";
  const fontStyle = params.fontStyle != null ? params.fontStyle : "Regular";
  await figma.loadFontAsync({ family: fontFamily, style: fontStyle });
  textNode.fontName = { family: fontFamily, style: fontStyle };
  if (typeof params.fontSize === "number") {
    textNode.fontSize = params.fontSize;
  }
  textNode.name = params.name != null ? params.name : "Text";
  textNode.characters = params.text != null ? params.text : params.characters != null ? params.characters : "Text";
  textNode.x = params.x != null ? params.x : 0;
  textNode.y = params.y != null ? params.y : 0;
  if (params.fill !== undefined) applyFill(textNode, params.fill);
  appendNode(textNode, params.parentId);
  return textNode;
}

async function getNodeByIdOrThrow(nodeId: string) {
  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node) {
    throw new Error(`Node not found: ${nodeId}`);
  }
  return node;
}

async function exportRestNode(nodeId: string) {
  const node = await getNodeByIdOrThrow(nodeId);
  if (!("exportAsync" in node)) {
    throw new Error(`Node cannot be exported as REST JSON: ${nodeId}`);
  }
  return node.exportAsync({ format: "JSON_REST_V1" });
}

export function createRuntimeHelpers() {
  return {
    document: {
      getInfo: () => ({
        name: figma.root.name,
        pages: figma.root.children.map((page) => ({
          id: page.id,
          name: page.name,
        })),
        currentPageId: figma.currentPage.id,
        currentPageName: figma.currentPage.name,
      }),
    },
    selection: {
      get: () => figma.currentPage.selection.map((node) => serializeNode(node)),
    },
    nodes: {
      getById: async (nodeId: string) => {
        const node = await figma.getNodeByIdAsync(nodeId);
        return serializeNode(node);
      },
      require: async (nodeId: string) => getNodeByIdOrThrow(nodeId),
      exportRest: async (nodeId: string) => exportRestNode(nodeId),
      findByName: (name: string) =>
        figma.root.findAll((node) => "name" in node && node.name === name).map((node) => serializeNode(node)),
      serialize: (node: BaseNode | null) => serializeNode(node),
      exportPngBase64: async (nodeId: string, maxDimension = 2048) => {
        const node = await figma.getNodeByIdAsync(nodeId);
        if (!node || !("exportAsync" in node)) {
          throw new Error(`Node cannot be exported: ${nodeId}`);
        }
        const sceneNode = node as SceneNode;
        const nodeWidth = "width" in sceneNode ? (sceneNode as any).width : 0;
        const nodeHeight = "height" in sceneNode ? (sceneNode as any).height : 0;
        const longest = Math.max(nodeWidth, nodeHeight, 1);
        const scale = longest > maxDimension ? maxDimension / longest : 1;
        const bytes = await sceneNode.exportAsync({
          format: "PNG",
          constraint: { type: "SCALE", value: scale },
        });
        return bytesToBase64(bytes);
      },
      buildStarterCode: async (nodeId: string) => {
        const node = await figma.getNodeByIdAsync(nodeId);
        return buildStarterCodeForNode(node);
      },
    },
    create: {
      frame: createFrame,
      rectangle: createRectangle,
      text: createTextNode,
    },
    styling: {
      setFill: (node: BaseNode, fill: unknown) => applyFill(node, fill),
      setStroke: (node: BaseNode, stroke: unknown, strokeWeight?: number) =>
        applyStroke(node, stroke, strokeWeight),
    },
    components: {
      fromNode: async (nodeId: string, name?: string) => {
        const node = (await getNodeByIdOrThrow(nodeId)) as SceneNode;
        const component = figma.createComponentFromNode(node);
        if (name) component.name = name;
        return component;
      },
      combineAsVariants: async (componentIds: string[], name?: string) => {
        const components = await Promise.all(
          componentIds.map(async (componentId) => (await getNodeByIdOrThrow(componentId)) as ComponentNode),
        );
        const firstComponent = components[0];
        const parent =
          firstComponent &&
          firstComponent.parent &&
          "appendChild" in firstComponent.parent
            ? (firstComponent.parent as BaseNode & ChildrenMixin)
            : figma.currentPage;
        const set = figma.combineAsVariants(components, parent);
        if (name) set.name = name;
        return set;
      },
      addProperty: (
        node: ComponentNode | ComponentSetNode,
        propertyName: string,
        type: ComponentPropertyType,
        defaultValue: string | boolean,
      ) => node.addComponentProperty(propertyName, type, defaultValue),
      setReference: (
        node: SceneNode,
        references: { visible?: string; characters?: string; mainComponent?: string },
      ) => {
        node.componentPropertyReferences = references;
      },
      createInstance: async (componentId: string, parentId?: string) => {
        const component = (await getNodeByIdOrThrow(componentId)) as ComponentNode;
        const instance = component.createInstance();
        appendNode(instance, parentId);
        return instance;
      },
    },
    variables: {
      collections: async () => figma.variables.getLocalVariableCollectionsAsync(),
      all: async (resolvedType?: VariableResolvedDataType) =>
        figma.variables.getLocalVariablesAsync(resolvedType),
      getById: async (variableId: string) => figma.variables.getVariableByIdAsync(variableId),
      createCollection: (name: string) => figma.variables.createVariableCollection(name),
      create: async (
        name: string,
        collectionId: string,
        resolvedType: VariableResolvedDataType,
      ) => {
        const collection = await figma.variables.getVariableCollectionByIdAsync(collectionId);
        if (!collection) {
          throw new Error(`Variable collection not found: ${collectionId}`);
        }
        return figma.variables.createVariable(name, collection, resolvedType);
      },
      bind: async (
        nodeId: string,
        property: VariableBindableNodeField | VariableBindableTextField,
        variableId: string,
      ) => {
        const node = (await getNodeByIdOrThrow(nodeId)) as SceneNode;
        const variable = await figma.variables.getVariableByIdAsync(variableId);
        if (!variable) {
          throw new Error(`Variable not found: ${variableId}`);
        }
        node.setBoundVariable(property, variable);
        return node.boundVariables != null ? node.boundVariables : null;
      },
    },
    viewport: {
      focus: (node: SceneNode | SceneNode[]) => {
        const nodes = Array.isArray(node) ? node : [node];
        figma.viewport.scrollAndZoomIntoView(nodes);
      },
    },
    ui: {
      notify: (message: string) => figma.notify(message),
    },
    examples: {
      createSampleFrame,
    },
    json: {
      safe: (value: unknown) => toJsonValue(value),
    },
  };
}
