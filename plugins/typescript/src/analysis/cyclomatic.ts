// Cyclomatic complexity: decision points of a function.
import ts from "typescript";
import { isFunctionWithBody } from "./functions.js";
import type { FunctionNode } from "./functions.js";

export const LOGICAL = new Set<ts.SyntaxKind>([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken]);

const DECISION_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

/** Decision points counted by the cyclomatic complexity (McCabe; NIST SP 500-235). */
export function isDecisionPoint(node: ts.Node): boolean {
  switch (node.kind) {
    case ts.SyntaxKind.IfStatement:
    case ts.SyntaxKind.ConditionalExpression:
    case ts.SyntaxKind.ForStatement:
    case ts.SyntaxKind.ForInStatement:
    case ts.SyntaxKind.ForOfStatement:
    case ts.SyntaxKind.WhileStatement:
    case ts.SyntaxKind.DoStatement:
    case ts.SyntaxKind.CaseClause:
    case ts.SyntaxKind.CatchClause:
      return true;
    case ts.SyntaxKind.BinaryExpression:
      return DECISION_OPERATORS.has((node as ts.BinaryExpression).operatorToken.kind);
    default:
      return false;
  }
}

/** Counts decision points under `root`, not entering nested functions. */
export function countDecisions(root: ts.Node, includeRoot: boolean): number {
  let n = includeRoot && isDecisionPoint(root) ? 1 : 0;
  const visit = (node: ts.Node) => {
    if (isFunctionWithBody(node)) {
      return;
    }

    if (isDecisionPoint(node)) {
      n++;
    }

    ts.forEachChild(node, visit);
  };

  ts.forEachChild(root, visit);

  return n;
}

export function cyclomaticComplexity(fn: FunctionNode): number {
  return 1 + countDecisions(fn, false);
}
