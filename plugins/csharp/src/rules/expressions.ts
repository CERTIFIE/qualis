import type { Node } from "web-tree-sitter";
import { namedChildrenOf } from "../syntax.js";

/** Last simple name of a (possibly qualified or generic) type or member expression. */
export function simpleName(node: Node | null | undefined): string | undefined {
  if (!node) {
    return undefined;
  }

  switch (node.type) {
    case "identifier":
      return node.text;
    case "generic_name":
      return node.namedChildren[0]?.text;
    case "qualified_name":
      return simpleName(node.namedChildren.at(-1));
    case "member_access_expression":
      return simpleName(node.childForFieldName("name"));
    case "alias_qualified_name":
      return simpleName(node.namedChildren.at(-1));
    default:
      return undefined;
  }
}

/** `{receiver, name}` of an invocation such as `MD5.Create()` or `db.Database.ExecuteSqlRaw(...)`. */
export function invocation(node: Node): { receiver: Node | null; name: string | undefined } {
  const fn = node.childForFieldName("function");

  if (fn?.type === "member_access_expression") {
    return { receiver: fn.childForFieldName("expression"), name: simpleName(fn.childForFieldName("name")) };
  }

  return { receiver: null, name: simpleName(fn) };
}

/** The expressions passed to a call or to an object creation. */
export function args(node: Node): Node[] {
  return namedChildrenOf(node.childForFieldName("arguments"))
    .filter((a) => a.type === "argument")
    .flatMap((a) => namedChildrenOf(a).slice(-1));
}

export const STRING_LITERALS = new Set(["string_literal", "verbatim_string_literal", "raw_string_literal"]);

/**
 * The text of a raw string literal. Over more lines, the line breaks next to the quotes and the indentation of the
 * closing quotes are not part of it.
 */
function rawText(content: string): string {
  const lines = content.split(/\r?\n/);

  if (lines.length === 1) {
    return content;
  }

  const indentation = lines.at(-1) ?? "";

  return lines
    .slice(1, -1)
    .map((line) => (line.startsWith(indentation) ? line.slice(indentation.length) : line.trimStart()))
    .join("\n");
}

/** The text of a string literal. */
export function literalText(node: Node): string | undefined {
  switch (node.type) {
    case "string_literal":
      return namedChildrenOf(node)
        .filter((c) => c.type === "string_literal_content" || c.type === "escape_sequence")
        .map((c) => c.text)
        .join("");
    case "verbatim_string_literal":
      return node.text.replace(/^@"/, "").replace(/"$/, "").replaceAll('""', '"');
    case "raw_string_literal":
      return rawText(namedChildrenOf(node).find((c) => c.type === "raw_string_content")?.text ?? "");
    default:
      return undefined;
  }
}

/** What is between parentheses; `this` and `base` are keywords, not named nodes. */
const insideParentheses = (node: Node) => node.namedChildren[0] ?? node.children[1];

/** An expression without the parentheses around it. */
export function unwrap(node: Node): Node {
  let n = node;

  while (n.type === "parenthesized_expression") {
    const inside = insideParentheses(n);

    if (!inside) {
      break;
    }

    n = inside;
  }

  return n;
}

/** The name of the member or variable an assignment sets. */
export function memberAssigned(node: Node): string | undefined {
  if (node.type !== "assignment_expression") {
    return undefined;
  }

  return simpleName(node.childForFieldName("left"));
}
