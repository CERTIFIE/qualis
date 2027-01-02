import ts from "typescript";
import { REF } from "../references.js";
import { skipParens } from "../syntax.js";
import type { Rule } from "./context.js";
import { define } from "./define.js";
import { codeOf, containsNode, methodCall } from "./values.js";

const LOGICAL = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

/** The operators that give nothing useful with the same value on both sides. */
const REDUNDANT = new Set([
  ...LOGICAL,
  ts.SyntaxKind.MinusToken,
  ts.SyntaxKind.SlashToken,
  ts.SyntaxKind.PercentToken,
  ts.SyntaxKind.AmpersandToken,
  ts.SyntaxKind.BarToken,
  ts.SyntaxKind.CaretToken,
]);

/** The operands of a chain of the same logical operator: `a`, `b` and `c` of `a && b && c`. */
function operandsOf(node: ts.Expression, operator: ts.SyntaxKind): ts.Expression[] {
  const e = skipParens(node);

  return ts.isBinaryExpression(e) && e.operatorToken.kind === operator && LOGICAL.has(operator)
    ? [...operandsOf(e.left, operator), ...operandsOf(e.right, operator)]
    : [e];
}

/** Literals, and calls that may give another value the second time. */
const mayRepeat = (node: ts.Expression) =>
  ts.isNumericLiteral(node) || ts.isCallExpression(node) || ts.isAwaitExpression(node);

export const identicalOperands: Rule = {
  definition: define("identical-operands", {
    name: "Both sides of an operator should not be the same",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description: "Reports `&&`, `||`, `-`, `/` and similar operators that have the same expression on both sides.",
    rationale:
      "The same value twice adds nothing to a condition and gives a constant result in a calculation. It is usually a copy and paste in which one side was not changed.",
    exceptions: "A call is ignored, because it may give another value the second time.",
    noncompliantExample: "const valid = start.ready && start.ready;",
    compliantExample: "const valid = start.ready && end.ready;",
    references: [REF.cwe1164],
  }),
  visit(node, ctx) {
    if (!ts.isBinaryExpression(node) || !REDUNDANT.has(node.operatorToken.kind)) {
      return;
    }

    const operator = node.operatorToken.kind;
    const parent = node.parent;

    // A longer chain is read once, from its top.
    if (LOGICAL.has(operator) && ts.isBinaryExpression(parent) && parent.operatorToken.kind === operator) {
      return;
    }

    const seen = new Set<string>();

    for (const operand of [...operandsOf(node.left, operator), ...operandsOf(node.right, operator)]) {
      const code = codeOf(operand, ctx);

      if (seen.has(code) && !mayRepeat(operand)) {
        ctx.report(operand, "This operand is already on the other side of the operator.");
      }

      seen.add(code);
    }
  },
};

const MIRRORED = new Map<ts.SyntaxKind, ts.SyntaxKind>([
  [ts.SyntaxKind.LessThanToken, ts.SyntaxKind.GreaterThanToken],
  [ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanEqualsToken],
  [ts.SyntaxKind.GreaterThanToken, ts.SyntaxKind.LessThanToken],
  [ts.SyntaxKind.GreaterThanEqualsToken, ts.SyntaxKind.LessThanEqualsToken],
]);

const isZero = (node: ts.Expression) => ts.isNumericLiteral(node) && Number(node.text) === 0;

/** The value compared with zero and the operator, as if the zero was on the right. */
function comparedWithZero(node: ts.BinaryExpression): { value: ts.Expression; operator: ts.SyntaxKind } | undefined {
  const left = skipParens(node.left);
  const right = skipParens(node.right);
  const operator = node.operatorToken.kind;

  if (isZero(right)) {
    return { value: left, operator };
  }

  const mirrored = MIRRORED.get(operator);

  return isZero(left) && mirrored !== undefined ? { value: right, operator: mirrored } : undefined;
}

const POSITIONS = new Set(["indexOf", "lastIndexOf", "findIndex", "findLastIndex", "search"]);
const SIZES = new Set(["length", "size"]);

function boundaryProblem(value: ts.Expression, operator: ts.SyntaxKind): string | undefined {
  const isPosition = POSITIONS.has(methodCall(value)?.name ?? "");

  if (isPosition && operator === ts.SyntaxKind.GreaterThanToken) {
    return "This misses a match in the first position, which is 0; compare with >= 0 or use includes().";
  }

  const isSize = ts.isPropertyAccessExpression(value) && SIZES.has(value.name.text);

  if (isSize && operator === ts.SyntaxKind.GreaterThanEqualsToken) {
    return "A size is never negative, so this is always true; compare with > 0.";
  }

  return isSize && operator === ts.SyntaxKind.LessThanToken
    ? "A size is never negative, so this is always false; compare with === 0."
    : undefined;
}

export const boundaryComparison: Rule = {
  definition: define("boundary-comparison", {
    name: "Comparisons with zero should not miss a case",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description:
      "Reports `indexOf(x) > 0`, which misses the first position, and `length >= 0` or `length < 0`, whose result never changes.",
    rationale:
      "Positions start from 0 and a missing element gives -1, so `> 0` ignores a match at the start. A length is never negative, so comparing it with `>= 0` is always true.",
    noncompliantExample: 'if (roles.indexOf("admin") > 0) { allow(); }',
    compliantExample: 'if (roles.includes("admin")) { allow(); }',
    references: [REF.mdnIndexOf, REF.cwe570, REF.cwe571],
  }),
  visit(node, ctx) {
    const compared = ts.isBinaryExpression(node) ? comparedWithZero(node) : undefined;
    const problem = compared && boundaryProblem(compared.value, compared.operator);

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

const ARITHMETIC = new Set([
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.MinusToken,
  ts.SyntaxKind.AsteriskToken,
  ts.SyntaxKind.SlashToken,
]);

const isArithmetic = (node: ts.Expression) => {
  const e = skipParens(node);

  return ts.isBinaryExpression(e) && ARITHMETIC.has(e.operatorToken.kind);
};

const hasFraction = (node: ts.Node) =>
  containsNode(node, (n) => ts.isNumericLiteral(n) && !Number.isInteger(Number(n.text)));

export const floatEquality: Rule = {
  definition: define("float-equality", {
    name: "Calculated decimal numbers should not be compared for equality",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports equality tests between decimal numbers when one of them is the result of a calculation.",
    rationale:
      "Most decimal fractions have no exact binary form, so a calculation gives a slightly different number: `0.1 + 0.2` is not `0.3`. Compare the difference with a small tolerance instead (CWE-1077).",
    noncompliantExample: "if (price * 0.1 + 0.2 === 0.3) { pay(); }",
    compliantExample: "if (Math.abs(price * 0.1 + 0.2 - 0.3) < 1e-9) { pay(); }",
    references: [REF.mdnEpsilon, REF.cwe1077],
  }),
  visit(node, ctx) {
    if (!ts.isBinaryExpression(node) || !EQUALITY.has(node.operatorToken.kind)) {
      return;
    }

    if ((isArithmetic(node.left) || isArithmetic(node.right)) && hasFraction(node)) {
      ctx.report(node, "Compare the difference with a small tolerance: a calculated decimal is rarely exact.");
    }
  },
};
