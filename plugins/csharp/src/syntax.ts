import type { Node } from "web-tree-sitter";
import type { TextRange } from "@qualis/plugin-api";

/** 1-based text range of a node. */
export function rangeOf(node: Node): TextRange {
  return {
    startLine: node.startPosition.row + 1,
    startColumn: node.startPosition.column + 1,
    endLine: node.endPosition.row + 1,
    endColumn: node.endPosition.column + 1,
  };
}

/** The children of a node. */
export function childrenOf(node: Node): Node[] {
  return node.children.filter((child) => child !== null);
}

/** The named children of a node; none for a node that is missing. */
export function namedChildrenOf(node: Node | null | undefined): Node[] {
  return (node?.namedChildren ?? []).filter((child) => child !== null);
}

/** Depth-first walk; return false from `enter` to skip a subtree. */
export function walk(node: Node, enter: (node: Node) => boolean | void): void {
  if (enter(node) === false) {
    return;
  }

  for (const child of childrenOf(node)) {
    walk(child, enter);
  }
}

/** Whether a node or one of its descendants matches; the walk stops at the first. */
export function contains(root: Node, matches: (node: Node) => boolean): boolean {
  let found = false;

  walk(root, (node) => {
    found ||= matches(node);

    return !found;
  });

  return found;
}

/** The nodes that declare a function. */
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

/** The body of a function; that of an anonymous method (`delegate { }`) is a block without a field of its own. */
export function bodyOf(fn: Node): Node | null {
  if (fn.type === "anonymous_method_expression") {
    return namedChildrenOf(fn).find((child) => child.type === "block") ?? null;
  }

  return fn.childForFieldName("body");
}

/** Function-like nodes with a body (expression-bodied properties included). */
export function isFunction(node: Node): boolean {
  if (FUNCTION_TYPES.has(node.type)) {
    return bodyOf(node) !== null;
  }

  return node.type === "property_declaration" && node.childForFieldName("value")?.type === "arrow_expression_clause";
}

/** Whether two nodes are the same one: the parser gives a new object each time. */
export const sameNode = (a: Node | null | undefined, b: Node) => a !== null && a !== undefined && a.id === b.id;

export function isElseIf(node: Node): boolean {
  const parent = node.parent;

  return (
    node.type === "if_statement" &&
    parent?.type === "if_statement" &&
    sameNode(parent.childForFieldName("alternative"), node)
  );
}

/** The operator of a binary or assignment expression. */
export function operatorOf(node: Node): string | undefined {
  return node.childForFieldName("operator")?.type;
}

/** The node that names a function, where its issues are reported: its name, or its first token. */
export function nameNode(fn: Node): Node {
  return fn.childForFieldName("name") ?? childrenOf(fn)[0] ?? fn;
}
