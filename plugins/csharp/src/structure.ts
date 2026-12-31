import type { Node, Tree } from "web-tree-sitter";
import type { FunctionMetrics } from "@qualis/plugin-api";
import { cognitiveComplexity } from "./cognitive-complexity.js";
import { countDecisions, maxNestingDepth } from "./cyclomatic-complexity.js";
import { childrenOf, isFunction, rangeOf } from "./syntax.js";
import { halstead } from "./tokens.js";

const TYPE_DECLARATIONS = new Set([
  "class_declaration",
  "struct_declaration",
  "record_declaration",
  "interface_declaration",
]);

const CLASSES = new Set(["class_declaration", "struct_declaration", "record_declaration"]);
const NOT_COUNTED_STATEMENTS = new Set(["empty_statement", "local_function_statement", "global_statement"]);
/** Functions whose name does not say the type they are in. */
const UNOWNED = new Set(["local_function_statement", "lambda_expression", "anonymous_method_expression"]);

export interface FunctionInfo {
  node: Node;
  metrics: FunctionMetrics;
  topLevel: boolean;
}

export interface Structure {
  functions: FunctionInfo[];
  classes: number;
  statements: number;
  complexity: number;
  cognitiveComplexity: number;
}

function ownerName(node: Node): string | undefined {
  for (let p = node.parent; p; p = p.parent) {
    if (TYPE_DECLARATIONS.has(p.type)) {
      return p.childForFieldName("name")?.text;
    }
  }

  return undefined;
}

function functionName(node: Node): string | undefined {
  if (node.type === "accessor_declaration") {
    return undefined;
  }

  return node.childForFieldName("name")?.text;
}

/** `Property.get`, `this[].set`. */
function accessorName(node: Node): string {
  const property = node.parent?.parent;
  const unnamed = property?.type === "indexer_declaration" ? "this[]" : "?";
  const name = property?.childForFieldName("name")?.text ?? unnamed;

  return `${name}.${node.childForFieldName("name")?.text ?? node.children[0]?.text ?? "get"}`;
}

/** The name of a function in its type. */
function memberName(node: Node, owner: string | undefined): string {
  const name = node.childForFieldName("name")?.text;

  switch (node.type) {
    case "lambda_expression":
    case "anonymous_method_expression":
      return "<lambda>";
    case "accessor_declaration":
      return accessorName(node);
    case "property_declaration":
      return `${name ?? "?"}.get`;
    case "destructor_declaration":
      return `~${name ?? owner ?? "?"}`;
    case "operator_declaration":
      return `operator ${node.childForFieldName("operator")?.text ?? ""}`.trim();
    case "conversion_operator_declaration":
      return `operator ${node.childForFieldName("type")?.text ?? ""}`.trim();
    default:
      return name ?? "<anonymous>";
  }
}

function displayName(node: Node): string {
  const owner = ownerName(node);
  const name = memberName(node, owner);

  return owner && !UNOWNED.has(node.type) ? `${owner}.${name}` : name;
}

function functionKind(node: Node): FunctionMetrics["kind"] {
  switch (node.type) {
    case "method_declaration":
    case "operator_declaration":
    case "conversion_operator_declaration":
      return "method";
    case "constructor_declaration":
    case "destructor_declaration":
      return "constructor";
    case "accessor_declaration":
    case "property_declaration":
      return "accessor";
    case "local_function_statement":
      return "local-function";
    default:
      return "lambda";
  }
}

function parameterCount(node: Node): number {
  const params = node.childForFieldName("parameters");

  if (!params) {
    return 0;
  }

  if (params.type === "implicit_parameter") {
    return 1;
  }

  return params.namedChildren.filter((c) => c?.type === "parameter").length;
}

function functionInfo(node: Node, topLevel: boolean, leaves: Node[], codeLines: Set<number>): FunctionInfo {
  const range = rangeOf(node);
  const inside = leaves.filter((l) => l.startIndex >= node.startIndex && l.startIndex < node.endIndex);

  return {
    node,
    topLevel,
    metrics: {
      name: displayName(node),
      kind: functionKind(node),
      range,
      ncloc: [...codeLines].filter((l) => l >= range.startLine && l <= range.endLine).length,
      parameters: parameterCount(node),
      complexity: 1 + countDecisions(node),
      cognitiveComplexity: cognitiveComplexity(node, functionName(node)),
      maxNestingDepth: maxNestingDepth(node),
      halstead: halstead(inside),
    },
  };
}

/** The functions, classes and statements of a file, with the complexity of its code in and out of functions. */
export function analyzeStructure(tree: Tree, leaves: Node[], codeLines: Set<number>): Structure {
  const root = tree.rootNode;
  const functions: FunctionInfo[] = [];
  let classes = 0;
  let statements = 0;
  const visit = (node: Node, depth: number) => {
    const isFn = isFunction(node);

    if (CLASSES.has(node.type)) {
      classes++;
    } else if (node.type.endsWith("_statement") && !NOT_COUNTED_STATEMENTS.has(node.type)) {
      statements++;
    }

    if (isFn) {
      functions.push(functionInfo(node, depth === 0, leaves, codeLines));
    }

    for (const child of childrenOf(node)) {
      visit(child, isFn ? depth + 1 : depth);
    }
  };

  visit(root, 0);
  const topLevel = functions.filter((f) => f.topLevel);

  return {
    functions,
    classes,
    statements,
    complexity: functions.reduce((s, f) => s + f.metrics.complexity, 0) + countDecisions(root),
    cognitiveComplexity:
      topLevel.reduce((s, f) => s + f.metrics.cognitiveComplexity, 0) + cognitiveComplexity(root, undefined, true),
  };
}
