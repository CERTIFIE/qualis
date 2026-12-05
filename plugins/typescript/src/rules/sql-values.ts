// Values a SQL string can take: constant pieces and inserted expressions, followed through variables.
import ts from "typescript";
import { constantStringValue, isConstantString, type ConstantScope, propertyNameText, skipParens, stringValue } from "./context.js";
import { bindingOf, definitionsOf, isConst, mentions, pushedInto } from "./dataflow.js";

export const SQL_START = /^\s*(select|insert|update|delete|merge|replace|with|create|alter|drop|truncate|exec|call|grant|revoke)\b/i;

export const SQL_METHODS = new Set(["query", "execute", "raw", "unsafe", "$queryRawUnsafe", "$executeRawUnsafe", "queryRaw", "executeRaw"]);

/** Text that places the next inserted expression where SQL expects a data value. */
export const VALUE_CONTEXT = /(=|<>|!=|<|>|\bin\s*\(|\blike|\bvalues\s*\(|\bbetween|\blimit|\boffset)\s*$/i;

export type Piece = { text: string } | { inserted: ts.Expression };

const SAFE_TYPE_KEYWORDS = new Set([ts.SyntaxKind.NumberKeyword, ts.SyntaxKind.BigIntKeyword, ts.SyntaxKind.BooleanKeyword]);

/** True for an annotation made of `number`, `bigint`, `boolean` and their literal types (`1 | 2`). */
function isSafeTypeNode(type: ts.TypeNode | undefined): boolean {
  if (!type) {
    return false;
  }

  if (SAFE_TYPE_KEYWORDS.has(type.kind)) {
    return true;
  }

  if (ts.isLiteralTypeNode(type)) {
    return ts.isNumericLiteral(type.literal) || type.literal.kind === ts.SyntaxKind.TrueKeyword || type.literal.kind === ts.SyntaxKind.FalseKeyword;
  }

  if (ts.isUnionTypeNode(type)) {
    return type.types.every(isSafeTypeNode);
  }

  if (ts.isParenthesizedTypeNode(type)) {
    return isSafeTypeNode(type.type);
  }

  return false;
}

/**
 * True when the inserted value is a number, bigint or boolean: its text cannot change the statement. Uses the type
 * checker when available, otherwise the type annotation of the parameter or variable, and `Number(...)`,
 * `parseInt(...)`, `parseFloat(...)` and unary `+`. TypeScript types are not checked at run time (`any`, casts,
 * unvalidated JSON typed as a number): trusting them is a deliberate trade-off against false positives.
 */
function isNumericValue(expr: ts.Expression, scope: ConstantScope | undefined): boolean {
  const e = skipParens(expr);

  if (ts.isNumericLiteral(e) || ts.isBigIntLiteral(e) || e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword) {
    return true;
  }

  if (ts.isPrefixUnaryExpression(e) && (e.operator === ts.SyntaxKind.PlusToken || e.operator === ts.SyntaxKind.MinusToken)) {
    return true;
  }

  if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && ["Number", "parseInt", "parseFloat", "BigInt"].includes(e.expression.text)) {
    return true;
  }

  if (scope?.checker) {
    const type = scope.checker.getTypeAtLocation(e);
    const safe = ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike | ts.TypeFlags.BooleanLike;

    if (type.flags & ts.TypeFlags.Any || type.flags & ts.TypeFlags.Unknown) {
      return false;
    }

    return type.isUnion() ? type.types.every((t) => (t.flags & safe) !== 0) : (type.flags & safe) !== 0;
  }

  if (ts.isIdentifier(e)) {
    const declaration = bindingOf(e, { checker: undefined });

    if (declaration && (ts.isParameter(declaration) || ts.isVariableDeclaration(declaration))) {
      return isSafeTypeNode(declaration.type);
    }
  }

  return false;
}

/** Inserted expression as SQL text: its value when constant (a `const` column list stays readable SQL), "?" for numbers. */
function constantPiece(e: ts.Expression, scope: ConstantScope | undefined): Piece | undefined {
  if (isNumericValue(e, scope)) {
    return { text: "?" };
  }

  if (isConstantString(e)) {
    return { text: "?" };
  }

  const value = scope ? constantStringValue(e, scope) : undefined;

  return value === undefined ? undefined : { text: value };
}

/** At most this many ways a statement can be built are examined (branches multiply them). */
const MAX_CANDIDATES = 32;

/** How many definitions deep a value is followed (`const b = a`, `sql = base + where`, …). */
const MAX_DEPTH = 6;

/** Every way of concatenating one candidate of each part, in order. */
function concat(parts: Piece[][][]): Piece[][] {
  let out: Piece[][] = [[]];

  for (const options of parts) {
    const next: Piece[][] = [];

    for (const prefix of out) {
      for (const option of options) {
        if (next.length < MAX_CANDIDATES) {
          next.push([...prefix, ...option]);
        }
      }
    }

    out = next;
  }

  return out;
}

interface Walk {
  scope: ConstantScope | undefined;
  depth: number;
  /** Variables being expanded: a mention of one of them inside its own definition is its previous value. */
  visiting: Set<ts.Declaration>;
}

/** The ways a variable may have been built: each initializer or assignment, followed by every `+=` append. */
function variableCandidates(declaration: ts.VariableDeclaration, w: Walk): Piece[][] {
  const scope = w.scope ?? { sf: declaration.getSourceFile(), checker: undefined };
  const defs = definitionsOf(declaration, scope);
  const inner: Walk = { ...w, depth: w.depth + 1, visiting: new Set([...w.visiting, declaration]) };
  const bases: Piece[][] = [];
  const appends: Piece[][][] = [];

  for (const d of defs) {
    // `sql = sql + "…"` appends to the previous value, like `sql += "…"`.
    if (d.kind === "append" || (d.kind === "assign" && mentions(d.value, declaration, scope))) {
      appends.push(candidates(d.value, inner));
    } else {
      bases.push(...candidates(d.value, inner));
    }
  }

  if (bases.length === 0) {
    bases.push([]);
  }

  return concat([bases.slice(0, MAX_CANDIDATES), ...appends]);
}

/** The elements of an array built by a literal and `push` calls, for `.join(separator)`. */
function joinCandidates(target: ts.Expression, separator: string | undefined, w: Walk): Piece[][] | undefined {
  const t = skipParens(target);
  let elements: ts.Expression[] | undefined;

  if (ts.isArrayLiteralExpression(t)) {
    elements = [...t.elements];
  } else if (ts.isIdentifier(t)) {
    const declaration = bindingOf(t, w.scope ?? { checker: undefined });

    if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer && ts.isArrayLiteralExpression(skipParens(declaration.initializer))) {
      elements = [...(skipParens(declaration.initializer) as ts.ArrayLiteralExpression).elements, ...pushedInto(declaration, w.scope ?? { checker: undefined })];
    }
  }

  if (!elements) {
    return undefined;
  }

  const inner: Walk = { ...w, depth: w.depth + 1 };
  const parts: Piece[][][] = [];

  for (const [i, element] of elements.entries()) {
    if (i > 0) {
      parts.push([[{ text: separator ?? "" }]]);
    }

    parts.push(ts.isSpreadElement(element) ? [[{ inserted: element.expression }]] : candidates(element, inner));
  }

  return concat(parts);
}

/**
 * The ways an expression used as SQL text may have been built, as sequences of constant text and inserted values.
 * Variables are followed to their definitions in the same function: `const` and `let`/`var` initializers,
 * reassignments, `+=` appends, `[…].join()` of arrays built with `push`, and properties of a `const` object literal.
 */
export function candidates(expr: ts.Expression, w: Walk): Piece[][] {
  const e = skipParens(expr);

  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) {
    return [[{ text: e.text }]];
  }

  if (ts.isTemplateExpression(e)) {
    const parts: Piece[][][] = [[[{ text: e.head.text }]]];

    for (const span of e.templateSpans) {
      parts.push(candidates(span.expression, w));
      parts.push([[{ text: span.literal.text }]]);
    }

    return concat(parts);
  }

  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return concat([candidates(e.left, w), candidates(e.right, w)]);
  }

  const constant = constantPiece(e, w.scope);

  if (constant) {
    return [[constant]];
  }

  if (w.depth < MAX_DEPTH) {
    const scope = w.scope ?? { checker: undefined };

    if (ts.isIdentifier(e)) {
      const declaration = bindingOf(e, scope);

      if (declaration && w.visiting.has(declaration)) {
        return [[]];
      }

      if (declaration && ts.isVariableDeclaration(declaration) && ts.isIdentifier(declaration.name) && (declaration.initializer !== undefined || !isConst(declaration))) {
        return variableCandidates(declaration, w);
      }
    } else if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === "join" && e.arguments.length <= 1) {
      const separator = e.arguments[0] ? (w.scope ? constantStringValue(e.arguments[0], w.scope) : stringValue(e.arguments[0])) : ",";
      const joined = joinCandidates(e.expression.expression, separator, w);

      if (joined) {
        return joined;
      }
    } else if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression)) {
      const declaration = bindingOf(e.expression, scope);
      const init = declaration && ts.isVariableDeclaration(declaration) && isConst(declaration) && declaration.initializer ? skipParens(declaration.initializer) : undefined;
      const property = init && ts.isObjectLiteralExpression(init)
        ? init.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && propertyNameText(p.name) === e.name.text)
        : undefined;

      if (property) {
        return candidates(property.initializer, { ...w, depth: w.depth + 1 });
      }
    }
  }

  return [[{ inserted: e }]];
}
