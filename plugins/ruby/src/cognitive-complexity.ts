import type { Node } from "web-tree-sitter";
import { childrenOf, isFunction, isPlainBlock, namedChildrenOf, operatorOf, sameNode } from "./syntax.js";

/** `and` and `or` join conditions as `&&` and `||` do. */
const LOGICAL: Readonly<Record<string, string>> = { "&&": "&&", and: "&&", "||": "||", or: "||" };

/** Structures that cost 1 plus their nesting; the field that holds what they nest, or `all` of it. */
const STRUCTURES: Readonly<Record<string, string | undefined>> = {
  if: "consequence",
  unless: "consequence",
  if_modifier: "body",
  unless_modifier: "body",
  while: "body",
  until: "body",
  while_modifier: "body",
  until_modifier: "body",
  for: "body",
  conditional: "all",
  case: "all",
  case_match: "all",
  rescue: "all",
  rescue_modifier: "all",
};

/** The structures whose `else` is a branch of its own: the one of a `case` or of a `begin` is not. */
const WITH_ELSE = new Set(["if", "unless", "elsif"]);

const logicalOperator = (node: Node | null): string | undefined =>
  node?.type === "binary" ? LOGICAL[operatorOf(node) ?? ""] : undefined;

/** The expression inside parentheses that hold only that. */
function unwrapped(node: Node | null): Node | null {
  let n = node;

  while (n?.type === "parenthesized_statements") {
    const inside = namedChildrenOf(n);

    if (inside.length !== 1) {
      return n;
    }

    n = inside[0] ?? null;
  }

  return n;
}

/** The logical operators of an expression in source order; the binary expressions they join go in `members`. */
function logicalOperators(node: Node | null, members: Set<number>): string[] {
  const n = unwrapped(node);
  const operator = logicalOperator(n);

  if (!n || !operator) {
    return [];
  }

  members.add(n.id);

  return [
    ...logicalOperators(n.childForFieldName("left"), members),
    operator,
    ...logicalOperators(n.childForFieldName("right"), members),
  ];
}

/** Adds up the cognitive complexity (G. A. Campbell) of the code in a node. */
class CognitiveCounter {
  /** The logical expressions already counted as part of a longer one. */
  private readonly counted = new Set<number>();

  constructor(
    private readonly ownName: string | undefined,
    private readonly stopAtFunctions: boolean,
  ) {}

  /** The cost of what a node holds: one level deeper in the child `deeper`, or in all of them. */
  inside(node: Node, nesting: number, deeper: Node | "all" | null = null): number {
    const costs = childrenOf(node).map((child) => {
      const isDeeper = deeper === "all" || sameNode(deeper, child);

      return this.costOf(child, isDeeper ? nesting + 1 : nesting);
    });

    return costs.reduce((sum, cost) => sum + cost, 0);
  }

  private costOf(node: Node, nesting: number): number {
    if (!node.isNamed) {
      return 0;
    }

    if (isFunction(node)) {
      return this.stopAtFunctions ? 0 : this.inside(node, nesting, "all");
    }

    const field = STRUCTURES[node.type];

    if (field !== undefined) {
      return 1 + nesting + this.inside(node, nesting, field === "all" ? field : node.childForFieldName(field));
    }

    if (node.type === "elsif") {
      return 1 + this.inside(node, nesting, node.childForFieldName("consequence"));
    }

    if (node.type === "else" && WITH_ELSE.has(node.parent?.type ?? "")) {
      return 1 + this.inside(node, nesting, "all");
    }

    // A block passed to a method nests what it holds, as a loop or a lambda does.
    return this.flatCost(node) + this.inside(node, nesting, isPlainBlock(node) ? "all" : null);
  }

  /** What a node costs whatever its nesting: a run of logical operators, a recursive call. */
  private flatCost(node: Node): number {
    if (logicalOperator(node) !== undefined) {
      if (this.counted.has(node.id)) {
        return 0;
      }

      const operators = logicalOperators(node, this.counted);

      return 1 + operators.filter((operator, i) => i > 0 && operator !== operators[i - 1]).length;
    }

    return this.isRecursive(node) ? 1 : 0;
  }

  /** `name(…)` or `self.name(…)`; a bare `name` may be a local variable. */
  private isRecursive(node: Node): boolean {
    const receiver = node.type === "call" ? node.childForFieldName("receiver") : undefined;

    return (
      (receiver === null || receiver?.type === "self") &&
      this.ownName !== undefined &&
      node.childForFieldName("method")?.text === this.ownName
    );
  }
}

/** Cognitive complexity of a function or, with `stopAtFunctions`, of code outside functions. */
export function cognitiveComplexity(root: Node, ownName: string | undefined, stopAtFunctions = false): number {
  return new CognitiveCounter(ownName, stopAtFunctions).inside(root, 0);
}
