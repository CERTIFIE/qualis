// What the rules ask about an expression whatever its form: what it says, what it changes, what type it has.
import ts from "typescript";
import { skipParens } from "../syntax.js";
import type { RuleContext } from "./context.js";

/** The code of a node without its layout, to tell whether two pieces of code are the same. */
export const codeOf = (node: ts.Node, ctx: RuleContext) => node.getText(ctx.sf).replace(/\s+/g, " ").trim();

/** Whether a node or something inside it matches; the walk stops at the first. */
export function containsNode(root: ts.Node, matches: (node: ts.Node) => boolean): boolean {
  return matches(root) || (ts.forEachChild(root, (child) => containsNode(child, matches) || undefined) ?? false);
}

/** Whether some code uses a name. */
export const usesName = (root: ts.Node, name: string) =>
  containsNode(root, (node) => ts.isIdentifier(node) && node.text === name);

const STEPS = new Set([ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken]);

/** Whether an operator stores its result in its left side: `=`, `+=`, `??=`. */
export const isAssignmentOperator = (kind: ts.SyntaxKind) =>
  kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;

/** What a node writes to, when it is an assignment or a step such as `i++`. */
export function writtenBy(node: ts.Node): ts.Expression | undefined {
  if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) {
    return skipParens(node.left);
  }

  const isStep =
    (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (STEPS.has(node.operator) || undefined);

  return isStep ? skipParens(node.operand) : undefined;
}

/** The variables some code assigns. */
export function assignedNames(root: ts.Node): Set<string> {
  const names = new Set<string>();

  containsNode(root, (node) => {
    const target = writtenBy(node);

    if (target && ts.isIdentifier(target)) {
      names.add(target.text);
    }

    return false;
  });

  return names;
}

/** The object and the name of a method call: `a.b` and `c` of `a.b.c()`. */
export function methodCall(
  node: ts.Node,
): { object: ts.Expression; name: string; args: readonly ts.Expression[] } | undefined {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
    return undefined;
  }

  return { object: node.expression.expression, name: node.expression.name.text, args: node.arguments };
}

/** What kind of value an expression has, when the type checker knows. */
export function typeOf(
  node: ts.Expression,
  { checker }: RuleContext,
): "string" | "array" | "number" | "other" | undefined {
  const type = checker?.getTypeAtLocation(node);

  if (!checker || !type || type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
    return undefined;
  }

  const plain = checker.getNonNullableType(type);

  if (checker.isArrayType(plain) || checker.isTupleType(plain)) {
    return "array";
  }

  const base = checker.getBaseTypeOfLiteralType(plain);

  if (base.flags & ts.TypeFlags.StringLike) {
    return "string";
  }

  return base.flags & ts.TypeFlags.NumberLike ? "number" : "other";
}
