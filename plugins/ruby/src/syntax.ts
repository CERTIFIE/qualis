import type { Node } from "web-tree-sitter";
import type { TextRange } from "@qualis/plugin-api";

/** 1-based text range of a node. */
export function rangeOf(node: Node): TextRange {
  const { startPosition: start, endPosition: end } = node;

  return { startLine: start.row + 1, startColumn: start.column + 1, endLine: end.row + 1, endColumn: end.column + 1 };
}

/** The children of a node. */
export function childrenOf(node: Node): Node[] {
  return node.children.filter((child) => child !== null);
}

/** The named children of a node without its comments; none for a node that is missing. */
export function namedChildrenOf(node: Node | null | undefined): Node[] {
  return (node?.namedChildren ?? []).filter((child) => child !== null && child.type !== "comment");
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
export const contains = (root: Node, matches: (node: Node) => boolean): boolean =>
  matches(root) || childrenOf(root).some((child) => contains(child, matches));

/** Whether two nodes are the same one: the parser gives a new object each time. */
export const sameNode = (a: Node | null | undefined, b: Node) => a !== null && a !== undefined && a.id === b.id;

export const METHODS: ReadonlySet<string> = new Set(["method", "singleton_method"]);
export const BLOCKS: ReadonlySet<string> = new Set(["block", "do_block"]);

/** The methods of Kernel that turn their block into an anonymous function. */
const LAMBDA_METHODS = new Set(["lambda", "proc"]);

/**
 * Whether a node is a function: a method, `->(x) { }`, or the block of `lambda` and `proc`. Any other block is part of
 * the method that passes it, as the body of a loop is.
 */
export function isFunction(node: Node): boolean {
  if (METHODS.has(node.type) || node.type === "lambda") {
    return true;
  }

  const call = BLOCKS.has(node.type) ? node.parent : null;

  return (
    call?.type === "call" &&
    call.childForFieldName("receiver") === null &&
    LAMBDA_METHODS.has(call.childForFieldName("method")?.text ?? "")
  );
}

/** Whether a node is a block that is not a function of its own. */
export const isPlainBlock = (node: Node) =>
  BLOCKS.has(node.type) && node.parent?.type !== "lambda" && !isFunction(node);

/** The nodes whose children are statements. */
const STATEMENT_LISTS = new Set([
  "program",
  "body_statement",
  "block_body",
  "then",
  "do",
  "else",
  "ensure",
  "begin",
  "parenthesized_statements",
  "begin_block",
  "end_block",
]);

const CLAUSES = new Set(["rescue", "else", "ensure", "empty_statement", "heredoc_body", "uninterpreted"]);

/** The statements directly inside a node. */
export function statementsOf(node: Node): Node[] {
  return STATEMENT_LISTS.has(node.type) ? namedChildrenOf(node).filter((child) => !CLAUSES.has(child.type)) : [];
}

/** The operator of a binary expression or of an assignment such as `||=`. */
export const operatorOf = (node: Node): string | undefined => node.childForFieldName("operator")?.type;

/** The node that names a function, where its issues are reported: its name, or its first token. */
export const nameNode = (fn: Node): Node => fn.childForFieldName("name") ?? childrenOf(fn)[0] ?? fn;
