import type { Node } from "web-tree-sitter";
import { childrenOf, isFunction, namedChildrenOf, operatorOf, walk } from "./syntax.js";

const BRANCHES = new Set([
  "if",
  "elsif",
  "unless",
  "if_modifier",
  "unless_modifier",
  "conditional",
  "while",
  "until",
  "while_modifier",
  "until_modifier",
  "for",
  "rescue",
  "rescue_modifier",
  "if_guard",
  "unless_guard",
]);

const DECISION_OPERATORS = new Set(["&&", "||", "and", "or", "&&=", "||="]);

/** The decision points of one node: each value of a `when` and each alternative of a pattern is one. */
function decisionPoints(node: Node): number {
  // A keyword has the type of the node it starts: only the named one is the construct.
  if (BRANCHES.has(node.type)) {
    return node.isNamed ? 1 : 0;
  }

  switch (node.type) {
    case "when":
      return namedChildrenOf(node).filter((child) => child.type === "pattern").length;
    case "in_clause":
      return node.childForFieldName("pattern")?.text === "_" ? 0 : 1;
    case "alternative_pattern":
      return namedChildrenOf(node).length - 1;
    case "binary":
    case "operator_assignment":
      return DECISION_OPERATORS.has(operatorOf(node) ?? "") ? 1 : 0;
    default:
      return 0;
  }
}

/** The decision points of the code of a node, without those of the functions inside it. */
export function countDecisions(root: Node): number {
  let n = 0;

  for (const child of childrenOf(root)) {
    walk(child, (node) => {
      if (isFunction(node)) {
        return false;
      }

      n += decisionPoints(node);

      return true;
    });
  }

  return n;
}

const NESTING = new Set([
  "if",
  "unless",
  "if_modifier",
  "unless_modifier",
  "while",
  "until",
  "while_modifier",
  "until_modifier",
  "for",
  "case",
  "case_match",
  "begin",
]);

/** How deep the statements of a function nest; an `elsif` is at the depth of its `if`. */
export function maxNestingDepth(fn: Node): number {
  const depthOf = (node: Node, depth: number): number => {
    if (node.id !== fn.id && isFunction(node)) {
      return 0;
    }

    const own = node.isNamed && NESTING.has(node.type) ? depth + 1 : depth;

    return Math.max(own, ...childrenOf(node).map((child) => depthOf(child, own)));
  };

  return depthOf(fn, 0);
}
