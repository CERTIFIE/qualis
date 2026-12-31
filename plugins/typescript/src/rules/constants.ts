import ts from "typescript";
import { skipParens } from "../syntax.js";
import { isConcatenation } from "./expressions.js";
import { bindingOf, type NameScope } from "./scopes.js";

/** How many constants deep a value is followed. */
const MAX_DEPTH = 8;

function constDeclaration(id: ts.Identifier, scope: NameScope): ts.VariableDeclaration | undefined {
  let declaration: ts.Declaration | undefined;

  if (scope.checker) {
    let symbol = scope.checker.getSymbolAtLocation(id);

    if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
      symbol = scope.checker.getAliasedSymbol(symbol);
    }

    declaration = symbol?.valueDeclaration;
  } else {
    // By lexical scope: an inner binding (parameter, loop variable, catch) shadows an outer const.
    declaration = bindingOf(id, scope);
  }

  if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer) {
    return undefined;
  }

  return ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const ? declaration : undefined;
}

/** The text of constant parts put together; undefined when one of them is not constant. */
function joinedValue(parts: readonly (string | ts.Expression)[], scope: NameScope, depth: number): string | undefined {
  let text = "";

  for (const part of parts) {
    const value = typeof part === "string" ? part : constantStringValue(part, scope, depth);

    if (value === undefined) {
      return undefined;
    }

    text += value;
  }

  return text;
}

/**
 * Value of a string expression that is constant: literals, `+` and templates made of
 * constant parts, and identifiers bound by `const` to such an expression (also across
 * imports when type information is available). Undefined when not constant.
 */
export function constantStringValue(node: ts.Expression, scope: NameScope, depth = 0): string | undefined {
  if (depth > MAX_DEPTH) {
    return undefined;
  }

  const e = skipParens(node);

  if (ts.isStringLiteralLike(e) || ts.isNumericLiteral(e)) {
    return e.text;
  }

  if (isConcatenation(e)) {
    return joinedValue([e.left, e.right], scope, depth + 1);
  }

  if (ts.isTemplateExpression(e)) {
    const spans = e.templateSpans.flatMap((span) => [span.expression, span.literal.text]);

    return joinedValue([e.head.text, ...spans], scope, depth + 1);
  }

  const value = ts.isIdentifier(e) ? constDeclaration(e, scope)?.initializer : undefined;

  return value && constantStringValue(value, scope, depth + 1);
}
