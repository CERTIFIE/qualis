import ts from "typescript";
import { REF } from "../references.js";
import { skipParens } from "../syntax.js";
import type { Rule } from "./context.js";
import { define } from "./define.js";
import { assignedNames } from "./values.js";

const ORDERED = new Set([
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
]);

/** The variables a loop compares to know whether to go on. */
function comparedNames(condition: ts.Expression | undefined): string[] {
  const e = condition && skipParens(condition);

  if (!e || !ts.isBinaryExpression(e) || !ORDERED.has(e.operatorToken.kind)) {
    return [];
  }

  return [e.left, e.right].map(skipParens).flatMap((side) => (ts.isIdentifier(side) ? [side.text] : []));
}

export const wrongLoopCounter: Rule = {
  definition: define("wrong-loop-counter", {
    name: "A for loop should change the variable it tests",
    type: "bug",
    severity: "critical",
    effortMinutes: 5,
    description: "Reports a `for` whose update changes a variable other than the one its condition compares.",
    rationale:
      "When nothing changes the compared variable, the loop never ends or never starts. It is common in nested loops, where the inner one increments the counter of the outer one (CWE-835).",
    exceptions: "A loop whose body changes the compared variable is ignored.",
    noncompliantExample: "for (let j = 0; j < columns; i++) { draw(i, j); }",
    compliantExample: "for (let j = 0; j < columns; j++) { draw(i, j); }",
    references: [REF.cwe835],
  }),
  visit(node, ctx) {
    if (!ts.isForStatement(node) || !node.incrementor) {
      return;
    }

    const compared = comparedNames(node.condition);
    const updated = assignedNames(node.incrementor);
    const changed = new Set([...updated, ...assignedNames(node.statement)]);

    if (compared.length > 0 && updated.size > 0 && !compared.some((name) => changed.has(name))) {
      ctx.report(node.incrementor, `The loop tests ${compared.join(" and ")}, which this update does not change.`);
    }
  },
};
