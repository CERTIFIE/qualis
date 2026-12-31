import ts from "typescript";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";
import { isAssignment, stringValue } from "./expressions.js";

const EQUALITY = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

const isNaNReference = (node: ts.Expression): boolean => {
  const n = skipParens(node);

  if (ts.isIdentifier(n)) {
    return n.text === "NaN";
  }

  return (
    ts.isPropertyAccessExpression(n) &&
    n.name.text === "NaN" &&
    ts.isIdentifier(n.expression) &&
    n.expression.text === "Number"
  );
};

export const noCompareNaN: Rule = {
  definition: {
    id: "typescript:no-compare-nan",
    equivalents: { eslint: ["use-isnan"] },
    name: "NaN should be tested with Number.isNaN()",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-570", "cwe-571"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports comparisons with `==`, `===`, `!=` or `!==` against `NaN` or `Number.NaN`.",
    rationale:
      "MDN explains that `NaN` compares unequal to every value, itself included, and that `Number.isNaN()` must be used to test for it. An equality test against `NaN` is therefore always false (CWE-570) and an inequality test always true (CWE-571).",
    noncompliantExample: "if (value === NaN) { reset(); }",
    compliantExample: "if (Number.isNaN(value)) { reset(); }",
    references: [REF.mdnNaN, REF.cwe570, REF.cwe571],
  },
  visit(node, ctx) {
    if (
      ts.isBinaryExpression(node) &&
      EQUALITY.has(node.operatorToken.kind) &&
      (isNaNReference(node.left) || isNaNReference(node.right))
    ) {
      ctx.report(node, "Use Number.isNaN() instead; comparisons with NaN are never true.");
    }
  },
};

const TYPEOF_RESULTS = new Set(["undefined", "object", "boolean", "number", "bigint", "string", "symbol", "function"]);

export const validTypeof: Rule = {
  definition: {
    id: "typescript:valid-typeof",
    equivalents: { eslint: ["valid-typeof"] },
    name: "typeof should be compared with a valid type name",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-570"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports comparisons of a `typeof` expression with a string literal that `typeof` can never return.",
    rationale:
      'MDN lists the only strings `typeof` can produce: "undefined", "object", "boolean", "number", "bigint", "string", "symbol" and "function". Comparing with any other string (often a typo such as "strnig") gives a condition that is always false (CWE-570) or always true.',
    noncompliantExample: 'if (typeof name === "strnig") { greet(name); }',
    compliantExample: 'if (typeof name === "string") { greet(name); }',
    references: [REF.mdnTypeof, REF.cwe570],
  },
  visit(node, ctx) {
    if (!ts.isBinaryExpression(node) || !EQUALITY.has(node.operatorToken.kind)) {
      return;
    }

    const pairs: [ts.Expression, ts.Expression][] = [
      [node.left, node.right],
      [node.right, node.left],
    ];

    for (const [a, b] of pairs) {
      if (ts.isTypeOfExpression(skipParens(a))) {
        const text = stringValue(skipParens(b));

        if (text !== undefined && !TYPEOF_RESULTS.has(text)) {
          ctx.report(b, `"${text}" is not a possible result of typeof.`);
        }
      }
    }
  },
};

/** Operands without side effects whose identical text means identical value. */
const isPureReference = (node: ts.Expression): boolean => {
  const n = skipParens(node);

  if (ts.isIdentifier(n) || n.kind === ts.SyntaxKind.ThisKeyword) {
    return true;
  }

  if (ts.isPropertyAccessExpression(n)) {
    return isPureReference(n.expression);
  }

  return false;
};

const COMPARISON = new Set<ts.SyntaxKind>([
  ...EQUALITY,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
]);

export const noSelfCompare: Rule = {
  definition: {
    id: "typescript:no-self-compare",
    equivalents: { eslint: ["no-self-compare"] },
    name: "A value should not be compared with itself",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-570", "cwe-571"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports comparisons whose two operands are the same variable or property, such as `x === x` or `a.b < a.b`.",
    rationale:
      "Comparing a value with itself is always true or always false (CWE-570, CWE-571) except for `NaN`; it is usually a typo for another operand. When the intent is to detect `NaN`, MDN recommends `Number.isNaN()`, which states the intent explicitly.",
    noncompliantExample: "if (order.total !== order.total) { return; }",
    compliantExample: "if (Number.isNaN(order.total)) { return; }",
    references: [REF.mdnNaN, REF.cwe570, REF.cwe571],
  },
  visit(node, ctx) {
    if (
      ts.isBinaryExpression(node) &&
      COMPARISON.has(node.operatorToken.kind) &&
      isPureReference(node.left) &&
      skipParens(node.left).getText(ctx.sf) === skipParens(node.right).getText(ctx.sf)
    ) {
      ctx.report(node, "Both sides of this comparison are the same; the result is constant.");
    }
  },
};

export const noCondAssign: Rule = {
  definition: {
    id: "typescript:no-cond-assign",
    equivalents: { eslint: ["no-cond-assign"] },
    name: "Conditions should not contain assignments",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-481"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports an assignment (`=`) used directly as the condition of `if`, `while`, `do...while`, `for` or a conditional expression.",
    rationale:
      "Writing `=` where `==` or `===` was meant makes the condition test the assigned value and silently changes the variable. MITRE lists this as Assigning instead of Comparing (CWE-481).",
    exceptions:
      "An assignment wrapped in an extra pair of parentheses, e.g. `while ((match = re.exec(s)))`, is considered intentional.",
    noncompliantExample: 'if (user.role = "admin") { grant(); }',
    compliantExample: 'if (user.role === "admin") { grant(); }',
    references: [REF.cwe481],
  },
  visit(node, ctx) {
    let condition: ts.Expression | undefined;

    if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) {
      condition = node.expression;
    } else if (ts.isForStatement(node)) {
      condition = node.condition;
    } else if (ts.isConditionalExpression(node)) {
      condition = node.condition;
    }

    if (condition && isAssignment(condition)) {
      ctx.report(condition, "Did you mean to compare instead of assign? Wrap in extra parentheses if intended.");
    }
  },
};

const LOOSE_EQUALITY = new Set<ts.SyntaxKind>([ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);

export const strictEquality: Rule = {
  definition: {
    id: "typescript:strict-equality",
    equivalents: { eslint: ["eqeqeq"] },
    name: "Strict equality operators should be used",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["confusing"],
    enabledByDefault: true,
    effortMinutes: 2,
    description: "Reports `==` and `!=`, except comparisons with the `null` literal.",
    rationale:
      'Loose equality converts operands of different types before comparing them, following rules that are easy to get wrong (`"" == 0` is true). MDN recommends strict equality as the comparison to use in almost every case.',
    exceptions: "`x == null` and `x != null` are accepted as the idiomatic test for both null and undefined.",
    noncompliantExample: 'if (count == "0") { reset(); }',
    compliantExample: "if (count === 0) { reset(); }",
    references: [REF.mdnEquality],
  },
  visit(node, ctx) {
    if (!ts.isBinaryExpression(node) || !LOOSE_EQUALITY.has(node.operatorToken.kind)) {
      return;
    }

    const isNull = (e: ts.Expression) => skipParens(e).kind === ts.SyntaxKind.NullKeyword;

    if (isNull(node.left) || isNull(node.right)) {
      return;
    }

    const strict = node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken ? "===" : "!==";

    ctx.report(node.operatorToken, `Use "${strict}" instead of "${node.operatorToken.getText(ctx.sf)}".`);
  },
};
