// What the rules ask about a piece of code whatever its form: what it says, what it changes.
import type { Node } from "web-tree-sitter";
import { contains, namedChildrenOf, operatorOf } from "../syntax.js";
import { unwrap } from "./expressions.js";

/** The code of a node without its layout, to tell whether two pieces of code are the same. */
export const codeOf = (node: Node) => node.text.replace(/\s+/g, " ").trim();

/** Whether some code uses a name. */
export const usesName = (root: Node, name: string) =>
  contains(root, (node) => node.type === "identifier" && node.text === name);

const STEPS = new Set(["postfix_unary_expression", "prefix_unary_expression"]);

/** What a node writes to, when it is an assignment or a step such as `i++`. */
export function writtenBy(node: Node): Node | undefined {
  if (node.type === "assignment_expression") {
    return node.childForFieldName("left") ?? undefined;
  }

  const isStep = STEPS.has(node.type) && /^(\+\+|--)|(\+\+|--)$/.test(node.text);

  return isStep ? namedChildrenOf(node)[0] : undefined;
}

/** The variables some code assigns. */
export function assignedNames(roots: readonly Node[]): Set<string> {
  const names = new Set<string>();

  for (const root of roots) {
    contains(root, (node) => {
      const target = writtenBy(node);

      if (target?.type === "identifier") {
        names.add(target.text);
      }

      return false;
    });
  }

  return names;
}

/** The statements of a block, or the one written without braces. */
export const statementsOf = (node: Node): Node[] =>
  node.type === "block" ? namedChildrenOf(node).filter((child) => child.type !== "comment") : [node];

/** The expression of a statement such as `f();`. */
export const expressionOf = (statement: Node): Node | undefined => {
  const [inside] = statement.type === "expression_statement" ? namedChildrenOf(statement) : [];

  return inside && unwrap(inside);
};

/** The two sides of a binary expression or of an assignment, without the parentheses around them. */
export function sidesOf(node: Node): [left: Node, right: Node] | undefined {
  const left = node.childForFieldName("left");
  const right = node.childForFieldName("right");

  return left && right ? [unwrap(left), unwrap(right)] : undefined;
}

/** `left = right`, and not `left += right`. */
export const isPlainAssignment = (node: Node) => node.type === "assignment_expression" && operatorOf(node) === "=";
