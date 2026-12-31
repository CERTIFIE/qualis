// How the text of an SQL statement was built, for the rules on SQL.
import ts from "typescript";
import { skipParens } from "../syntax.js";
import { constantStringValue } from "./constants.js";
import { definitionsOf, isConst, mentions, pushedInto } from "./dataflow.js";
import { isConcatenation, propertyNameText } from "./expressions.js";
import { bindingOf, type NameScope } from "./scopes.js";

const SQL_START =
  /^\s*(select|insert|update|delete|merge|replace|with|create|alter|drop|truncate|exec|call|grant|revoke)\b/i;

/** Text that places the next inserted expression where SQL expects a data value. */
const VALUE_CONTEXT = /(=|<>|!=|<|>|\bin\s*\(|\blike|\bvalues\s*\(|\bbetween|\blimit|\boffset)\s*$/i;

type Piece = { text: string } | { inserted: ts.Expression };

const SAFE_TYPE_KEYWORDS = new Set([
  ts.SyntaxKind.NumberKeyword,
  ts.SyntaxKind.BigIntKeyword,
  ts.SyntaxKind.BooleanKeyword,
]);

/** True for an annotation made of `number`, `bigint`, `boolean` and their literal types (`1 | 2`). */
function isSafeTypeNode(type: ts.TypeNode | undefined): boolean {
  if (!type) {
    return false;
  }

  if (SAFE_TYPE_KEYWORDS.has(type.kind)) {
    return true;
  }

  if (ts.isLiteralTypeNode(type)) {
    return (
      ts.isNumericLiteral(type.literal) ||
      type.literal.kind === ts.SyntaxKind.TrueKeyword ||
      type.literal.kind === ts.SyntaxKind.FalseKeyword
    );
  }

  if (ts.isUnionTypeNode(type)) {
    return type.types.every(isSafeTypeNode);
  }

  if (ts.isParenthesizedTypeNode(type)) {
    return isSafeTypeNode(type.type);
  }

  return false;
}

const CONVERSIONS = new Set(["Number", "parseInt", "parseFloat", "BigInt"]);

/** Whether the syntax alone tells that an expression is a number or a boolean. */
function isNumericExpression(e: ts.Expression): boolean {
  if (ts.isPrefixUnaryExpression(e)) {
    return e.operator === ts.SyntaxKind.PlusToken || e.operator === ts.SyntaxKind.MinusToken;
  }

  if (ts.isCallExpression(e)) {
    return ts.isIdentifier(e.expression) && CONVERSIONS.has(e.expression.text);
  }

  return (
    ts.isNumericLiteral(e) ||
    ts.isBigIntLiteral(e) ||
    e.kind === ts.SyntaxKind.TrueKeyword ||
    e.kind === ts.SyntaxKind.FalseKeyword
  );
}

const SAFE_TYPES = ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike | ts.TypeFlags.BooleanLike;

function hasNumericType(e: ts.Expression, checker: ts.TypeChecker): boolean {
  const type = checker.getTypeAtLocation(e);
  const types = type.isUnion() ? type.types : [type];

  return types.every((t) => (t.flags & SAFE_TYPES) !== 0);
}

/**
 * True when the inserted value is a number, bigint or boolean: its text cannot change the statement. Uses the type
 * checker when available, otherwise the type annotation of the parameter or variable, and `Number(...)`,
 * `parseInt(...)`, `parseFloat(...)` and unary `+`. TypeScript types are not checked at run time (`any`, casts,
 * unvalidated JSON typed as a number): trusting them is a deliberate trade-off against false positives.
 */
function isNumericValue(e: ts.Expression, scope: NameScope): boolean {
  if (isNumericExpression(e)) {
    return true;
  }

  if (scope.checker) {
    return hasNumericType(e, scope.checker);
  }

  const declaration = ts.isIdentifier(e) ? bindingOf(e, scope) : undefined;

  return (
    declaration !== undefined &&
    (ts.isParameter(declaration) || ts.isVariableDeclaration(declaration)) &&
    isSafeTypeNode(declaration.type)
  );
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
  scope: NameScope;
  depth: number;
  /** Variables being expanded: a mention of one of them inside its own definition is its previous value. */
  visiting: Set<ts.Declaration>;
}

const deeper = (w: Walk): Walk => ({ ...w, depth: w.depth + 1 });

/** The ways a variable may have been built: each initializer or assignment, followed by every `+=` append. */
function variableCandidates(declaration: ts.VariableDeclaration, w: Walk): Piece[][] {
  const { scope } = w;
  const inner: Walk = { ...deeper(w), visiting: new Set([...w.visiting, declaration]) };
  const bases: Piece[][] = [];
  const appends: Piece[][][] = [];

  for (const d of definitionsOf(declaration, scope)) {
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

/** What an identifier may have been built from; undefined when it is not a variable of this file. */
function identifierCandidates(e: ts.Identifier, w: Walk): Piece[][] | undefined {
  const declaration = bindingOf(e, w.scope);

  if (!declaration) {
    return undefined;
  }

  if (w.visiting.has(declaration)) {
    return [[]];
  }

  const isBuilt =
    ts.isVariableDeclaration(declaration) &&
    ts.isIdentifier(declaration.name) &&
    (declaration.initializer !== undefined || !isConst(declaration));

  return isBuilt ? variableCandidates(declaration, w) : undefined;
}

/** The elements of an array literal, or of a variable that holds one with those pushed into it. */
function arrayElements(array: ts.Expression, scope: NameScope): ts.Expression[] | undefined {
  const e = skipParens(array);

  if (ts.isArrayLiteralExpression(e)) {
    return [...e.elements];
  }

  const declaration = ts.isIdentifier(e) ? bindingOf(e, scope) : undefined;

  if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer) {
    return undefined;
  }

  const initial = skipParens(declaration.initializer);

  return ts.isArrayLiteralExpression(initial) ? [...initial.elements, ...pushedInto(declaration, scope)] : undefined;
}

/** The elements of an array built by a literal and `push` calls, put together by `.join(separator)`. */
function joinCandidates(array: ts.Expression, separator: ts.Expression | undefined, w: Walk): Piece[][] | undefined {
  const elements = arrayElements(array, w.scope);

  if (!elements) {
    return undefined;
  }

  const text = separator ? (constantStringValue(separator, w.scope) ?? "") : ",";
  const inner = deeper(w);
  const parts: Piece[][][] = [];

  for (const [i, element] of elements.entries()) {
    if (i > 0) {
      parts.push([[{ text }]]);
    }

    parts.push(ts.isSpreadElement(element) ? [[{ inserted: element.expression }]] : candidates(element, inner));
  }

  return concat(parts);
}

/** The value of a property of a `const` object literal. */
function propertyCandidates(e: ts.PropertyAccessExpression, w: Walk): Piece[][] | undefined {
  const declaration = ts.isIdentifier(e.expression) ? bindingOf(e.expression, w.scope) : undefined;

  if (!declaration || !ts.isVariableDeclaration(declaration) || !isConst(declaration) || !declaration.initializer) {
    return undefined;
  }

  const object = skipParens(declaration.initializer);
  const property = ts.isObjectLiteralExpression(object)
    ? object.properties.filter(ts.isPropertyAssignment).find((p) => propertyNameText(p.name) === e.name.text)
    : undefined;

  return property && candidates(property.initializer, deeper(w));
}

/** Follows an expression to the definitions it was built from; undefined when it cannot be followed. */
function followed(e: ts.Expression, w: Walk): Piece[][] | undefined {
  if (w.depth >= MAX_DEPTH) {
    return undefined;
  }

  if (ts.isIdentifier(e)) {
    return identifierCandidates(e, w);
  }

  if (ts.isCallExpression(e)) {
    const { expression: callee, arguments: args } = e;
    const isJoin = ts.isPropertyAccessExpression(callee) && callee.name.text === "join" && args.length <= 1;

    return isJoin ? joinCandidates(callee.expression, args[0], w) : undefined;
  }

  return ts.isPropertyAccessExpression(e) ? propertyCandidates(e, w) : undefined;
}

/** An inserted value as SQL text: "?" for a number, its value when constant (a `const` column list stays readable SQL). */
const constantText = (e: ts.Expression, scope: NameScope) =>
  isNumericValue(e, scope) ? "?" : constantStringValue(e, scope);

/**
 * The ways an expression used as SQL text may have been built, as sequences of constant text and inserted values.
 * Variables are followed to their definitions in the same function: `const` and `let`/`var` initializers,
 * reassignments, `+=` appends, `[…].join()` of arrays built with `push`, and properties of a `const` object literal.
 */
function candidates(expr: ts.Expression, w: Walk): Piece[][] {
  const e = skipParens(expr);

  if (ts.isStringLiteralLike(e)) {
    return [[{ text: e.text }]];
  }

  if (ts.isTemplateExpression(e)) {
    const spans = e.templateSpans.flatMap((span) => [candidates(span.expression, w), [[{ text: span.literal.text }]]]);

    return concat([[[{ text: e.head.text }]], ...spans]);
  }

  if (isConcatenation(e)) {
    return concat([candidates(e.left, w), candidates(e.right, w)]);
  }

  const text = constantText(e, w.scope);

  return text === undefined ? (followed(e, w) ?? [[{ inserted: e }]]) : [[{ text }]];
}

/** Classifies one way of building a statement (see {@link classifySql}). */
function classifyPieces(parts: Piece[]): "value" | "structure" | undefined {
  const first = parts.find((p) => !("text" in p) || p.text.trim() !== "");

  if (!first || !("text" in first) || !SQL_START.test(first.text)) {
    return undefined;
  }

  let before = "";
  let kind: "structure" | undefined;

  for (const part of parts) {
    if ("text" in part) {
      before += part.text;
      continue;
    }

    if ((before.match(/'/g)?.length ?? 0) % 2 === 1 || VALUE_CONTEXT.test(before)) {
      return "value";
    }

    kind = "structure";
    before += "x";
  }

  return kind;
}

/**
 * Classifies a string expression used as SQL text: "value" when variable data is inserted where a data value is
 * expected, "structure" when only identifiers or fragments are inserted, undefined when the SQL is constant or not
 * SQL. The expression is followed through the variables it was built from (see {@link candidates}); when it may
 * have been built in several ways, the worst one counts.
 */
export function classifySql(expr: ts.Expression, scope: NameScope): "value" | "structure" | undefined {
  let result: "structure" | undefined;

  for (const parts of candidates(expr, { scope, depth: 0, visiting: new Set() })) {
    const kind = classifyPieces(parts);

    if (kind === "value") {
      return "value";
    }

    result ??= kind;
  }

  return result;
}
