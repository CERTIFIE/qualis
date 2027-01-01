import type { Node, Tree } from "web-tree-sitter";
import type { FunctionMetrics } from "@qualis/plugin-api";
import { cognitiveComplexity } from "./cognitive-complexity.js";
import { countDecisions, maxNestingDepth } from "./cyclomatic-complexity.js";
import { childrenOf, isFunction, METHODS, namedChildrenOf, rangeOf, statementsOf } from "./syntax.js";
import { halstead } from "./tokens.js";

const OWNERS = new Set(["class", "module"]);
/** Declarations, which are not statements of the program. */
const DECLARATIONS = new Set(["method", "singleton_method", "class", "module", "singleton_class"]);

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

/** The closest node around a function that `types` lists. */
function enclosing(node: Node, types: ReadonlySet<string>): Node | undefined {
  for (let p = node.parent; p; p = p.parent) {
    if (types.has(p.type) && p.isNamed) {
      return p;
    }
  }

  return undefined;
}

/** `Order#total` for a method, `Order.find` for one of the class itself, the name alone at the top level. */
function displayName(node: Node): string {
  if (!METHODS.has(node.type)) {
    return "<lambda>";
  }

  const name = node.childForFieldName("name")?.text ?? "?";
  const owner = enclosing(node, OWNERS)?.childForFieldName("name")?.text;

  if (!owner) {
    return name;
  }

  const ofClass = node.type === "singleton_method" || enclosing(node, DECLARATIONS)?.type === "singleton_class";

  return `${owner}${ofClass ? "." : "#"}${name}`;
}

function functionKind(node: Node): FunctionMetrics["kind"] {
  if (!METHODS.has(node.type)) {
    return "lambda";
  }

  if (enclosing(node, METHODS)) {
    return "local-function";
  }

  if (node.type === "method" && node.childForFieldName("name")?.text === "initialize") {
    return "constructor";
  }

  return enclosing(node, OWNERS) ? "method" : "function";
}

const parameterCount = (node: Node): number => namedChildrenOf(node.childForFieldName("parameters")).length;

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
      cognitiveComplexity: cognitiveComplexity(node, node.childForFieldName("name")?.text),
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
  const visit = (node: Node, inFunction: boolean) => {
    const isFn = isFunction(node);

    if (node.type === "class" && node.isNamed) {
      classes++;
    }

    statements += statementsOf(node).filter((child) => !DECLARATIONS.has(child.type)).length;

    if (isFn) {
      functions.push(functionInfo(node, !inFunction, leaves, codeLines));
    }

    for (const child of childrenOf(node)) {
      visit(child, inFunction || isFn);
    }
  };

  visit(root, false);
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
