import ts from "typescript";
import { isFunctionWithBody, type FunctionNode } from "./functions.js";

const DECISION_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

const DECISIONS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ConditionalExpression,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.CaseClause,
  ts.SyntaxKind.CatchClause,
]);

/** Decision points counted by the cyclomatic complexity (McCabe; NIST SP 500-235). */
const isDecisionPoint = (node: ts.Node) =>
  DECISIONS.has(node.kind) || (ts.isBinaryExpression(node) && DECISION_OPERATORS.has(node.operatorToken.kind));

/** Counts the decision points inside `root`, not entering nested functions. */
export function countDecisions(root: ts.Node): number {
  let n = 0;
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
  return 1 + countDecisions(fn);
}
