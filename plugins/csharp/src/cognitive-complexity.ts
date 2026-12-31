import type { Node } from "web-tree-sitter";
import { childrenOf, isElseIf, isFunction, namedChildrenOf, operatorOf, sameNode } from "./syntax.js";

const LOGICAL = new Set(["&&", "||"]);
const LOOPS = new Set(["for_statement", "foreach_statement", "while_statement", "do_statement"]);
/** Structures that cost 1 plus their nesting, and nest all they contain. */
const NESTING = new Set(["conditional_expression", "switch_statement", "switch_expression", "catch_clause"]);
const PATTERNS = new Set(["and_pattern", "or_pattern"]);

const isLogical = (node: Node | null) => node?.type === "binary_expression" && LOGICAL.has(operatorOf(node) ?? "");

/** The cost of a run of operators: 1, and 1 more each time the operator changes. */
const runCost = (operators: readonly string[]) =>
  1 + operators.filter((operator, i) => i > 0 && operator !== operators[i - 1]).length;

function unwrapParent(node: Node): Node | null {
  let p = node.parent;

  while (p && p.type === "parenthesized_expression") {
    p = p.parent;
  }

  return p;
}

/** The operators of a logical expression in source order; the binary expressions they join go in `members`. */
function logicalOperators(node: Node | null, members: Set<number>): string[] {
  let n = node;

  while (n?.type === "parenthesized_expression") {
    n = n.namedChildren[0] ?? null;
  }

  if (!n || !isLogical(n)) {
    return [];
  }

  members.add(n.id);

  return [
    ...logicalOperators(n.childForFieldName("left"), members),
    operatorOf(n) ?? "",
    ...logicalOperators(n.childForFieldName("right"), members),
  ];
}

/** The `and` and `or` of a pattern in source order. */
function patternOperators(node: Node | undefined): string[] {
  if (node?.type === "parenthesized_pattern") {
    return patternOperators(namedChildrenOf(node)[0]);
  }

  if (!node || !PATTERNS.has(node.type)) {
    return [];
  }

  const [left, right] = namedChildrenOf(node);

  return [...patternOperators(left), node.type, ...patternOperators(right)];
}

/** The simple name a call names in its own type: `M()` or `this.M()`. */
function calledName(call: Node): string | undefined {
  const fn = call.childForFieldName("function");

  if (fn?.type === "identifier") {
    return fn.text;
  }

  const ofThis = fn?.type === "member_access_expression" && fn.childForFieldName("expression")?.text === "this";

  return ofThis ? fn.childForFieldName("name")?.text : undefined;
}

/** Computes the cognitive complexity (G. A. Campbell) of one node. */
class CognitiveCounter {
  private total = 0;
  /** The logical expressions already counted as part of a longer one. */
  private readonly counted = new Set<number>();

  constructor(
    private readonly root: Node,
    private readonly ownName: string | undefined,
    private readonly stopAtFunctions: boolean,
  ) {}

  count(): number {
    this.visitChildren(this.root, 0);

    return this.total;
  }

  private visitChildren(node: Node, nesting: number): void {
    for (const child of childrenOf(node)) {
      this.visit(child, nesting);
    }
  }

  private visit(node: Node, nesting: number): void {
    if (node.id !== this.root.id && isFunction(node)) {
      if (!this.stopAtFunctions) {
        this.visitChildren(node, nesting + 1);
      }
    } else if (node.type === "if_statement") {
      this.visitIf(node, nesting);
    } else if (LOOPS.has(node.type)) {
      this.visitLoop(node, nesting);
    } else if (NESTING.has(node.type)) {
      this.total += 1 + nesting;
      this.visitChildren(node, nesting + 1);
    } else if (node.type === "goto_statement") {
      this.total += 1;
    } else {
      this.total += this.flatCost(node);
      this.visitChildren(node, nesting);
    }
  }

  private visitIf(node: Node, nesting: number): void {
    const condition = node.childForFieldName("condition");
    const consequence = node.childForFieldName("consequence");
    const alternative = node.childForFieldName("alternative");

    this.total += isElseIf(node) ? 1 : 1 + nesting;

    if (condition) {
      this.visit(condition, nesting);
    }

    if (consequence) {
      this.visit(consequence, nesting + 1);
    }

    if (alternative?.type === "if_statement") {
      this.visit(alternative, nesting);
    } else if (alternative) {
      this.total += 1;
      this.visit(alternative, nesting + 1);
    }
  }

  private visitLoop(node: Node, nesting: number): void {
    const body = node.childForFieldName("body");

    this.total += 1 + nesting;

    for (const child of childrenOf(node)) {
      this.visit(child, sameNode(body, child) ? nesting + 1 : nesting);
    }
  }

  /** What a node costs whatever its nesting: a run of operators or of pattern combinators, a recursive call. */
  private flatCost(node: Node): number {
    if (PATTERNS.has(node.type)) {
      const parent = node.parent?.type ?? "";
      const isInside = PATTERNS.has(parent) || parent === "parenthesized_pattern";

      // Like && and ||: +1 for a sequence of the same combinator, +1 each time it changes.
      return isInside ? 0 : runCost(patternOperators(node));
    }

    if (isLogical(node)) {
      const isInside = this.counted.has(node.id) || isLogical(unwrapParent(node));

      return isInside ? 0 : runCost(logicalOperators(node, this.counted));
    }

    const isRecursive =
      node.type === "invocation_expression" && Boolean(this.ownName) && calledName(node) === this.ownName;

    return isRecursive ? 1 : 0;
  }
}

/** Cognitive complexity of a function or, with `stopAtFunctions`, of code outside functions. */
export function cognitiveComplexity(root: Node, ownName: string | undefined, stopAtFunctions = false): number {
  return new CognitiveCounter(root, ownName, stopAtFunctions).count();
}
