// The options given to a library: `f(a, { secure: true })`.
import ts from "typescript";
import type { RuleContext } from "../context.js";
import { definitionsOf } from "../dataflow.js";
import { propertyNameText } from "../expressions.js";
import { bindingOf } from "../scopes.js";
import { bare } from "./request.js";

/** The object written in a call, also through a variable that holds it. */
export function objectOf(node: ts.Expression | undefined, ctx: RuleContext): ts.ObjectLiteralExpression | undefined {
  const e = node && bare(node);

  if (e && ts.isIdentifier(e)) {
    const declaration = bindingOf(e, ctx);
    const [only, ...others] =
      declaration && ts.isVariableDeclaration(declaration) ? definitionsOf(declaration, ctx) : [];
    const value = only && others.length === 0 ? bare(only.value) : undefined;

    return value && ts.isObjectLiteralExpression(value) ? value : undefined;
  }

  return e && ts.isObjectLiteralExpression(e) ? e : undefined;
}

/** The value of an option; undefined when the object does not write it. */
export function optionOf(object: ts.ObjectLiteralExpression | undefined, name: string): ts.Expression | undefined {
  for (const property of object?.properties ?? []) {
    if (ts.isPropertyAssignment(property) && propertyNameText(property.name) === name) {
      return bare(property.initializer);
    }

    if (ts.isShorthandPropertyAssignment(property) && property.name.text === name) {
      return property.name;
    }
  }

  return undefined;
}

/** Whether an object takes other options from somewhere else, so that a missing one proves nothing. */
export const hasSpread = (object: ts.ObjectLiteralExpression) => object.properties.some(ts.isSpreadAssignment);

export const isTrue = (node: ts.Expression | undefined) => node?.kind === ts.SyntaxKind.TrueKeyword;
export const isFalse = (node: ts.Expression | undefined) => node?.kind === ts.SyntaxKind.FalseKeyword;

/** The value of a number written in the code, also as `0o777` or `600_000`. */
export const numberOf = (node: ts.Expression | undefined): number | undefined =>
  node && ts.isNumericLiteral(node) ? Number(node.text) : undefined;
