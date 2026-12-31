// Helpers on expressions and names shared by the rules.
import ts from "typescript";
import { skipParens } from "../syntax.js";

/** Literal text of a string expression, or undefined when not a literal. */
export function stringValue(node: ts.Expression | undefined): string | undefined {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined;
}

/** Name of an identifier or of the member a property access reads (`a.b.c` → `c`). */
export function simpleName(node: ts.Expression): string | undefined {
  if (ts.isIdentifier(node)) {
    return node.text;
  }

  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }

  return undefined;
}

/** Text of a property name when static. */
export function propertyNameText(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }

  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }

  if (ts.isComputedPropertyName(name)) {
    const expr = name.expression;

    if (ts.isStringLiteral(expr) || ts.isNumericLiteral(expr)) {
      return expr.text;
    }
  }

  return undefined;
}

export const isConcatenation = (node: ts.Node): node is ts.BinaryExpression =>
  ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken;

/** `left = right`. */
export const isAssignment = (node: ts.Node): node is ts.BinaryExpression =>
  ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken;

/** True when an expression is a compile-time constant string (no interpolation, no variables). */
export function isConstantString(node: ts.Expression): boolean {
  const e = skipParens(node);

  return ts.isStringLiteralLike(e) || (isConcatenation(e) && isConstantString(e.left) && isConstantString(e.right));
}
