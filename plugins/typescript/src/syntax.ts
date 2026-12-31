// Helpers on the syntax tree shared by the measures and the rules.
import ts from "typescript";

/** The expression inside any parentheses. */
export function skipParens(node: ts.Expression): ts.Expression {
  let n = node;

  while (ts.isParenthesizedExpression(n)) {
    n = n.expression;
  }

  return n;
}

/** Whether an `if` continues the `else` of another one. */
export const isElseIf = (node: ts.IfStatement) => ts.isIfStatement(node.parent) && node.parent.elseStatement === node;
