import type { Node, Tree } from "web-tree-sitter";
import { statementsOf, walk } from "./syntax.js";

/** Statements that Ruby does not count as a line: a value alone, or a group whose statements count on their own. */
const NOT_COUNTED = new Set([
  "begin",
  "parenthesized_statements",
  "integer",
  "float",
  "simple_symbol",
  "nil",
  "true",
  "false",
  "self",
]);

/** A text without interpolation. */
const isPlainText = (node: Node) =>
  node.type === "string" && node.namedChildren.every((child) => child?.type !== "interpolation");

/**
 * The lines Ruby's own `Coverage`, and so SimpleCov, counts: the first line of each statement and definition, and the
 * condition of each `elsif`.
 */
export function executableLines(tree: Tree): number[] {
  const lines = new Set<number>();

  walk(tree.rootNode, (node) => {
    for (const statement of statementsOf(node)) {
      if (!NOT_COUNTED.has(statement.type) && !isPlainText(statement)) {
        lines.add(statement.startPosition.row + 1);
      }
    }

    if (node.type === "elsif" && node.isNamed) {
      lines.add(node.startPosition.row + 1);
    }

    return node.type !== "comment";
  });

  return [...lines].sort((a, b) => a - b);
}
