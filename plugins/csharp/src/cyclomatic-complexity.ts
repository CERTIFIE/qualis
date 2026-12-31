import type { Node } from "web-tree-sitter";
import { bodyOf, childrenOf, isElseIf, isFunction, operatorOf, walk } from "./syntax.js";

const DECISION_OPERATORS = new Set(["&&", "||", "??"]);

/**
 * Decision points counted by the cyclomatic complexity. Guards and pattern combinators are decisions too:
 * `case X when c:`, `catch (E e) when (c)`, `is A or B`, `is > 0 and < 9`.
 */
function decisionPoints(node: Node): number {
  switch (node.type) {
    case "if_statement":
    case "conditional_expression":
    case "for_statement":
    case "foreach_statement":
    case "while_statement":
    case "do_statement":
    case "catch_clause":
    case "when_clause":
    case "catch_filter_clause":
    case "and_pattern":
    case "or_pattern":
      return 1;
    case "switch_section":
      return node.children.filter((c) => c?.type === "case").length;
    case "switch_expression_arm": {
      const pattern = node.namedChildren[0];

      return pattern && pattern.text.trim() === "_" ? 0 : 1;
    }
    case "binary_expression":
      return DECISION_OPERATORS.has(operatorOf(node) ?? "") ? 1 : 0;
    case "assignment_expression":
      return operatorOf(node) === "??=" ? 1 : 0;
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
  "if_statement",
  "for_statement",
  "foreach_statement",
  "while_statement",
  "do_statement",
  "switch_statement",
  "try_statement",
]);

/** How deep the statements of a function nest; an `else if` is at the depth of its `if`. */
export function maxNestingDepth(fn: Node): number {
  const depthOf = (node: Node, depth: number): number => {
    if (node.id !== fn.id && isFunction(node)) {
      return 0;
    }

    const own = NESTING.has(node.type) && !isElseIf(node) ? depth + 1 : depth;

    return childrenOf(node).reduce((max, child) => Math.max(max, depthOf(child, own)), own);
  };
  const body = bodyOf(fn) ?? fn.childForFieldName("value");

  return body ? depthOf(body, 0) : 0;
}
