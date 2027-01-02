// What the rules ask about a piece of code whatever its form: what it says, and who uses its value.
import type { Node } from "web-tree-sitter";
import { contains, namedChildrenOf, sameNode, statementsOf } from "../syntax.js";
import { callOf } from "./expressions.js";

/** The code of a node without its layout, to tell whether two pieces of code are the same. */
export const codeOf = (node: Node) => node.text.replace(/\s+/g, " ").trim();

/** Whether some code uses a name. */
export const usesName = (root: Node, name: string) =>
  contains(root, (node) => node.type === "identifier" && node.text === name);

/** The methods that ignore the value of their block. */
const LOOPS = new Set(
  "each each_with_index each_pair each_key each_value each_slice times upto downto step loop".split(" "),
);

const MODIFIERS = new Set(["if_modifier", "unless_modifier"]);

/**
 * Whether something uses the value of a statement. In Ruby the last one of a method, of a block or of a branch is its
 * value, so only a statement with another after it, or in a loop, is run for what it does.
 */
export function isValueUsed(statement: Node): boolean {
  const { parent } = statement;

  if (!parent || parent.type === "program") {
    return false;
  }

  if (MODIFIERS.has(parent.type)) {
    return !sameNode(parent.childForFieldName("body"), statement) || isValueUsed(parent);
  }

  const statements = statementsOf(parent);

  if (!statements.some((s) => sameNode(s, statement))) {
    return true;
  }

  if (!sameNode(statements.at(-1), statement) || parent.type === "do" || parent.type === "ensure") {
    return false;
  }

  if (parent.type === "block_body") {
    const call = parent.parent?.parent;

    return !call || !LOOPS.has(callOf(call).name ?? "");
  }

  const isBranch = parent.type === "then" || parent.type === "else";

  return !isBranch || !parent.parent || isValueUsed(parent.parent);
}

/** The body of the method around a node, or the whole file. */
export function bodyAround(node: Node): Node {
  let n = node;

  while (n.parent && n.type !== "method" && n.type !== "singleton_method") {
    n = n.parent;
  }

  return n;
}

/** The names of the parameters of a method that are given by position. */
export const positionalParameters = (method: Node): string[] =>
  namedChildrenOf(method.childForFieldName("parameters"))
    .filter((p) => p.type === "identifier" || p.type === "optional_parameter")
    .map((p) => p.childForFieldName("name")?.text ?? p.text);
