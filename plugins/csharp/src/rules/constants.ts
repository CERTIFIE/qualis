import type { Node } from "web-tree-sitter";
import { childrenOf, namedChildrenOf, walk } from "../syntax.js";
import { invocation, simpleName, STRING_LITERALS, unwrap } from "./expressions.js";

const LITERALS = new Set([...STRING_LITERALS, "integer_literal", "real_literal", "boolean_literal"]);
const INTERPOLATION_SYNTAX = new Set([
  "interpolation_brace",
  "interpolation_alignment_clause",
  "interpolation_format_clause",
]);

export const NO_CONSTANTS: ReadonlySet<string> = new Set();

const isConstDeclaration = (node: Node) =>
  (node.type === "field_declaration" || node.type === "local_declaration_statement") &&
  childrenOf(node).some((c) => c.type === "modifier" && c.text === "const");

/** Names of `const` fields and local constants declared in a file. */
export function collectConstants(root: Node): Set<string> {
  const names = new Set<string>();

  walk(root, (node) => {
    if (!isConstDeclaration(node)) {
      return;
    }

    const declaration = namedChildrenOf(node).find((c) => c.type === "variable_declaration");

    for (const d of namedChildrenOf(declaration)) {
      const name = d.type === "variable_declarator" ? d.childForFieldName("name")?.text : undefined;

      if (name) {
        names.add(name);
      }
    }
  });

  return names;
}

/** The expressions of an interpolation, without its braces, alignment and format. */
export const interpolated = (interpolation: Node) =>
  namedChildrenOf(interpolation).filter((c) => !INTERPOLATION_SYNTAX.has(c.type));

/** Whether an expression is a concatenation or a sum. */
export const isAddition = (node: Node) =>
  node.type === "binary_expression" && node.childForFieldName("operator")?.type === "+";

/**
 * Expressions that can only produce constant text: literals, `nameof`, constants
 * declared in the file (`Name` or `Type.Name`) and conditionals between them.
 */
export function isConstantValue(node: Node | null, constants: ReadonlySet<string>): boolean {
  if (!node) {
    return false;
  }

  const n = unwrap(node);

  switch (n.type) {
    case "interpolated_string_expression":
      return namedChildrenOf(n)
        .filter((c) => c.type === "interpolation")
        .every((i) => interpolated(i).every((c) => isConstantValue(c, constants)));
    case "invocation_expression":
      return invocation(n).name === "nameof";
    case "identifier":
      return constants.has(n.text);
    case "member_access_expression": {
      const owner = n.childForFieldName("expression");

      return owner?.type === "identifier" && /^[A-Z]/.test(owner.text) && constants.has(simpleName(n) ?? "");
    }
    case "conditional_expression":
      return (
        isConstantValue(n.childForFieldName("consequence"), constants) &&
        isConstantValue(n.childForFieldName("alternative"), constants)
      );
    default:
      return LITERALS.has(n.type);
  }
}
