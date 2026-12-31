import ts from "typescript";
import { isFunctionWithBody } from "./functions.js";
import { isElseIf, skipParens } from "./syntax.js";

const isLogical = (node: ts.Node): node is ts.BinaryExpression =>
  ts.isBinaryExpression(node) &&
  (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
    node.operatorToken.kind === ts.SyntaxKind.BarBarToken);

/** The cost of a run of operators: 1, and 1 more each time the operator changes. */
const runCost = (operators: readonly ts.SyntaxKind[]) =>
  1 + operators.filter((operator, i) => i > 0 && operator !== operators[i - 1]).length;

/** Operators of a flattened sequence of && / || (through parentheses), in source order; its expressions go in `members`. */
function logicalOperators(expression: ts.Expression, members: Set<ts.Node>): ts.SyntaxKind[] {
  const e = skipParens(expression);

  if (!isLogical(e)) {
    return [];
  }

  members.add(e);

  return [...logicalOperators(e.left, members), e.operatorToken.kind, ...logicalOperators(e.right, members)];
}

/** The simple name a call names in its own scope: `f()` or `this.f()`. */
function calledName({ expression }: ts.CallExpression): string | undefined {
  if (ts.isIdentifier(expression)) {
    return expression.text;
  }

  const ofThis = ts.isPropertyAccessExpression(expression) && expression.expression.kind === ts.SyntaxKind.ThisKeyword;

  return ofThis ? expression.name.text : undefined;
}

/** Computes the cognitive complexity of one node; an instance counts once. */
class CognitiveCounter {
  /** Logical expressions already counted as part of a longer sequence. */
  readonly #counted = new Set<ts.Node>();
  readonly #ownName: string | undefined;
  readonly #stopAtFunctions: boolean;
  #total = 0;

  constructor(ownName: string | undefined, stopAtFunctions: boolean) {
    this.#ownName = ownName;
    this.#stopAtFunctions = stopAtFunctions;
  }

  count(root: ts.Node): number {
    this.#visitChildren(root, 0);

    return this.#total;
  }

  #visitChildren(node: ts.Node, nesting: number): void {
    ts.forEachChild(node, (child) => this.#visit(child, nesting));
  }

  #visit(node: ts.Node, nesting: number): void {
    if (ts.isIfStatement(node)) {
      this.#visitIf(node, nesting);
    } else if (ts.isConditionalExpression(node)) {
      this.#visitNesting(node, nesting, (child) => child !== node.condition);
    } else if (ts.isSwitchStatement(node)) {
      this.#visitNesting(node, nesting, (child) => child !== node.expression);
    } else if (ts.isIterationStatement(node, false)) {
      this.#visitNesting(node, nesting, (child) => child === node.statement);
    } else if (ts.isCatchClause(node)) {
      this.#visitNesting(node, nesting, () => true);
    } else if (ts.isBreakOrContinueStatement(node)) {
      this.#total += node.label ? 1 : 0;
    } else if (isFunctionWithBody(node)) {
      this.#visitFunction(node, nesting);
    } else {
      this.#total += this.#ownCost(node);
      this.#visitChildren(node, nesting);
    }
  }

  /** A structure that costs 1 plus its nesting, and nests some of its children. */
  #visitNesting(node: ts.Node, nesting: number, isNested: (child: ts.Node) => boolean): void {
    this.#total += 1 + nesting;
    ts.forEachChild(node, (child) => this.#visit(child, isNested(child) ? nesting + 1 : nesting));
  }

  #visitIf(node: ts.IfStatement, nesting: number): void {
    const { expression, thenStatement, elseStatement } = node;

    this.#total += isElseIf(node) ? 1 : 1 + nesting;
    this.#visit(expression, nesting);
    this.#visit(thenStatement, nesting + 1);

    if (elseStatement && ts.isIfStatement(elseStatement)) {
      this.#visit(elseStatement, nesting);
    } else if (elseStatement) {
      this.#total += 1;
      this.#visit(elseStatement, nesting + 1);
    }
  }

  /** Nested functions add nesting to the enclosing one (or are scored on their own). */
  #visitFunction(node: ts.Node, nesting: number): void {
    if (!this.#stopAtFunctions) {
      this.#visitChildren(node, nesting + 1);
    }
  }

  /** The cost of a sequence of logical operators or of a recursive call. */
  #ownCost(node: ts.Node): number {
    if (isLogical(node) && !this.#counted.has(node)) {
      return runCost(logicalOperators(node, this.#counted));
    }

    return this.#ownName && ts.isCallExpression(node) && calledName(node) === this.#ownName ? 1 : 0;
  }
}

/**
 * Cognitive complexity of a function (G. A. Campbell, "Cognitive Complexity: An Overview and
 * Evaluation", TechDebt 2018): +1 for each break in linear flow, plus the current
 * nesting level for structures that nest; shorthand such as `?.` and `??` is ignored.
 */
export function cognitiveComplexity(root: ts.Node, ownName?: string, stopAtFunctions = false): number {
  return new CognitiveCounter(ownName, stopAtFunctions).count(root);
}
