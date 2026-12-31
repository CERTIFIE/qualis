import type { Node, Tree } from "web-tree-sitter";
import { FUNCTION_TYPES, walk } from "./syntax.js";

/** Statements whose own line is executable; their nested statements are counted on their own. */
const COMPOUND_STATEMENTS = new Set([
  "if_statement",
  "for_statement",
  "foreach_statement",
  "while_statement",
  "do_statement",
  "switch_statement",
  "try_statement",
  "using_statement",
  "lock_statement",
  "fixed_statement",
  "checked_statement",
  "unsafe_statement",
  "labeled_statement",
]);

const NOT_EXECUTABLE = new Set(["block", "empty_statement", "local_function_statement", "global_statement"]);

/** The code of a node that is instrumented as a whole: expression bodies, initializers and their kind. */
function instrumentedCode(node: Node): Node | null {
  switch (node.type) {
    case "arrow_expression_clause":
    case "constructor_initializer":
      return node;
    case "variable_declarator":
      return node.parent?.parent?.type === "field_declaration" && node.namedChildren.length > 1 ? node : null;
    case "property_declaration": {
      const value = node.childForFieldName("value");

      return value?.type === "arrow_expression_clause" ? null : value;
    }
    default:
      return node.type.endsWith("_statement") && !NOT_EXECUTABLE.has(node.type) ? node : null;
  }
}

/**
 * Lines a .NET coverage tool would instrument: statements, the braces of method
 * bodies, expression bodies, field and property initializers and constructor initializers. Declarations
 * without code (interfaces, abstract members, enums) have none.
 */
export function executableLines(tree: Tree): number[] {
  const lines = new Set<number>();
  const mark = (node: Node) => {
    const first = node.startPosition.row + 1;
    const last = node.endPosition.row + 1;
    const code = instrumentedCode(node);

    if (COMPOUND_STATEMENTS.has(node.type)) {
      lines.add(first);
    } else if (node.type === "block" && node.parent && FUNCTION_TYPES.has(node.parent.type)) {
      // Coverage tools instrument the opening and closing braces of a method body.
      lines.add(first).add(last);
    } else if (code) {
      for (let l = code.startPosition.row + 1; l <= code.endPosition.row + 1; l++) {
        lines.add(l);
      }
    }
  };

  walk(tree.rootNode, (node) => {
    if (node.type === "comment") {
      return false;
    }

    mark(node);

    return true;
  });

  return [...lines].sort((a, b) => a - b);
}
