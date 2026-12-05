// Structure of a C# file: functions, their names and metrics. The metrics live in the modules under syntax/.
import type { Node, Tree } from "web-tree-sitter";
import { type FunctionMetrics } from "@qualis/plugin-api";
import { rangeOf } from "./syntax/tree.js";
import { TYPE_DECLARATIONS, isFunction, countDecisions } from "./syntax/decisions.js";
import { halstead } from "./syntax/tokens.js";
import { cognitiveComplexity, maxNestingDepth } from "./syntax/cognitive.js";

export { cognitiveComplexity, maxNestingDepth } from "./syntax/cognitive.js";
export { halstead, cpdTokens } from "./syntax/tokens.js";
export { collectTokens, codeAndCommentLines, executableLines } from "./syntax/lines.js";
export type { Tokens } from "./syntax/lines.js";
export { isFunction, isElseIf, decisionPoints } from "./syntax/decisions.js";
export { rangeOf, walk } from "./syntax/tree.js";
export type { Comment } from "./syntax/tree.js";

function ownerName(node: Node): string | undefined {
  for (let p = node.parent; p; p = p.parent) {
    if (TYPE_DECLARATIONS.has(p.type)) {
      return p.childForFieldName("name")?.text;
    }
  }

  return undefined;
}

export function functionName(node: Node): string | undefined {
  if (node.type === "accessor_declaration") {
    return undefined;
  }

  return node.childForFieldName("name")?.text;
}

function displayName(node: Node): string {
  const owner = ownerName(node);
  let own: string;

  switch (node.type) {
    case "lambda_expression":
    case "anonymous_method_expression":
      own = "<lambda>";
      break;
    case "accessor_declaration": {
      const property = node.parent?.parent;
      const propName = property?.childForFieldName("name")?.text ?? (property?.type === "indexer_declaration" ? "this[]" : "?");

      own = `${propName}.${node.childForFieldName("name")?.text ?? node.children[0]?.text ?? "get"}`;
      break;
    }
    case "property_declaration":
      own = `${node.childForFieldName("name")?.text ?? "?"}.get`;
      break;
    case "destructor_declaration":
      own = `~${node.childForFieldName("name")?.text ?? owner ?? "?"}`;
      break;
    case "operator_declaration":
      own = `operator ${node.childForFieldName("operator")?.text ?? ""}`.trim();
      break;
    case "conversion_operator_declaration":
      own = `operator ${node.childForFieldName("type")?.text ?? ""}`.trim();
      break;
    default:
      own = node.childForFieldName("name")?.text ?? "<anonymous>";
  }

  if (node.type === "local_function_statement" || node.type === "lambda_expression" || node.type === "anonymous_method_expression") {
    return own;
  }

  return owner ? `${owner}.${own}` : own;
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

export function parameterCount(node: Node): number {
  const params = node.childForFieldName("parameters");

  if (!params) {
    return 0;
  }

  if (params.type === "implicit_parameter") {
    return 1;
  }

  return params.namedChildren.filter((c) => c?.type === "parameter").length;
}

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

const NOT_COUNTED_STATEMENTS = new Set(["empty_statement", "local_function_statement", "global_statement"]);

export function analyzeStructure(tree: Tree, leaves: Node[], codeLines: Set<number>): Structure {
  const functions: FunctionInfo[] = [];
  let classes = 0;
  let statements = 0;
  const visit = (node: Node, depth: number) => {
    if (node.type === "class_declaration" || node.type === "struct_declaration" || node.type === "record_declaration") {
      classes++;
    }

    if (node.type.endsWith("_statement") && !NOT_COUNTED_STATEMENTS.has(node.type)) {
      statements++;
    }

    let nextDepth = depth;

    if (isFunction(node)) {
      const range = rangeOf(node);
      let ncloc = 0;

      for (let l = range.startLine; l <= range.endLine; l++) {
        if (codeLines.has(l)) {
          ncloc++;
        }
      }

      const inside = leaves.filter((l) => l.startIndex >= node.startIndex && l.startIndex < node.endIndex);

      functions.push({
        node,
        topLevel: depth === 0,
        metrics: {
          name: displayName(node),
          kind: functionKind(node),
          range,
          ncloc,
          parameters: parameterCount(node),
          complexity: 1 + countDecisions(node),
          cognitiveComplexity: cognitiveComplexity(node, functionName(node)),
          maxNestingDepth: maxNestingDepth(node),
          halstead: halstead(inside),
        },
      });
      nextDepth = depth + 1;
    }

    for (const c of node.children) {
      if (c) {
        visit(c, nextDepth);
      }
    }
  };

  visit(tree.rootNode, 0);
  const root = tree.rootNode;

  return {
    functions,
    classes,
    statements,
    complexity: functions.reduce((s, f) => s + f.metrics.complexity, 0) + countDecisions(root),
    cognitiveComplexity:
      functions.filter((f) => f.topLevel).reduce((s, f) => s + f.metrics.cognitiveComplexity, 0) +
      cognitiveComplexity(root, undefined, true),
  };
}
