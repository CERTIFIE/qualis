// Decision points of a function, for cyclomatic complexity.
import type { Node } from "web-tree-sitter";
import { walk } from "./tree.js";

export const FUNCTION_TYPES = new Set([
  "method_declaration",
  "constructor_declaration",
  "destructor_declaration",
  "operator_declaration",
  "conversion_operator_declaration",
  "local_function_statement",
  "accessor_declaration",
  "lambda_expression",
  "anonymous_method_expression",
]);

export const TYPE_DECLARATIONS = new Set([
  "class_declaration",
  "struct_declaration",
  "record_declaration",
  "interface_declaration",
]);

/** Function-like nodes with a body (expression-bodied properties included). */
export function isFunction(node: Node): boolean {
  if (FUNCTION_TYPES.has(node.type)) {
    return node.childForFieldName("body") !== null;
  }

  return node.type === "property_declaration" && node.childForFieldName("value")?.type === "arrow_expression_clause";
}

export const sameNode = (a: Node | null | undefined, b: Node) => a !== null && a !== undefined && a.id === b.id;

export function isElseIf(node: Node): boolean {
  const parent = node.parent;

  return node.type === "if_statement" && parent?.type === "if_statement" && sameNode(parent.childForFieldName("alternative"), node);
}

export function operatorOf(node: Node): string | undefined {
  return node.childForFieldName("operator")?.type;
}

const DECISION_OPERATORS = new Set(["&&", "||", "??"]);

/** Decision points counted by the cyclomatic complexity. */
export function decisionPoints(node: Node): number {
  switch (node.type) {
    case "if_statement":
    case "conditional_expression":
    case "for_statement":
    case "foreach_statement":
    case "while_statement":
    case "do_statement":
    case "catch_clause":
    // Guards and pattern combinators are decisions too: `case X when c:`, `catch (E e) when (c)`, `is A or B`, `is > 0 and < 9`.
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

export function countDecisions(root: Node): number {
  let n = 0;

  for (const child of root.children) {
    if (!child) {
      continue;
    }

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
