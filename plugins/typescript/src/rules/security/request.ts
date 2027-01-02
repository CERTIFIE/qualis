// What comes from an HTTP request or from the address of the page, and how far it goes in a function.
import ts from "typescript";
import { WebAddress } from "@qualis/plugin-api";
import { skipParens } from "../../syntax.js";
import { constantStringValue } from "../constants.js";
import type { RuleContext } from "../context.js";
import { definitionsOf } from "../dataflow.js";
import { isConcatenation, simpleName } from "../expressions.js";
import { bindingOf } from "../scopes.js";
import { containsNode, methodCall } from "../values.js";

/** The names a request has in the handlers of Express, Fastify, Koa, Next.js and AWS Lambda. */
const REQUESTS = /^(req|request|ctx|context|event)$/;
const FIELDS = new Set(
  "query params body headers cookies url originalUrl hostname rawBody queryStringParameters pathParameters".split(" "),
);
/** The methods that read the body or a part of the address: `request.json()`, `searchParams.get("a")`. */
const READERS = new Set("json text formData get getAll param header".split(" "));
/** The decorators of NestJS that put a part of the request in a parameter. */
const DECORATORS = new Set(["Query", "Body", "Param", "Headers", "Req"]);

/** Methods that give the value they are called on, or a part of it. */
const KEEPS = new Set(
  "toString trim trimStart trimEnd toLowerCase toUpperCase slice substring substr split concat at join get".split(" "),
);
/** Functions that give back what they receive in another form. */
const CONVERTS = new Set(
  "String decodeURIComponent decodeURI URL URLSearchParams join resolve from stringify unescape".split(" "),
);

/** How many variables deep a value is followed. */
const MAX_DEPTH = 5;

/** An expression without the parentheses, the type assertions and the `await` around it. */
export function bare(node: ts.Expression): ts.Expression {
  const e = skipParens(node);

  const inner =
    ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isAwaitExpression(e) || ts.isSatisfiesExpression(e);

  return inner ? bare(e.expression) : e;
}

/** `req.query`, `request.nextUrl.searchParams`, `window.location.search`. */
function isSource(node: ts.Expression): boolean {
  if (ts.isCallExpression(node)) {
    const call = methodCall(node);
    const reader = call && READERS.has(call.name) ? bare(call.object) : undefined;

    return reader !== undefined && (isRequestObject(reader) || simpleName(reader) === "searchParams");
  }

  if (!ts.isPropertyAccessExpression(node)) {
    return false;
  }

  const name = node.name.text;
  const isPlace = (name === "search" || name === "hash") && simpleName(node.expression) === "location";

  return isPlace || name === "searchParams" || (FIELDS.has(name) && isRequestObject(bare(node.expression)));
}

const isRequestObject = (node: ts.Expression): boolean =>
  (ts.isIdentifier(node) && REQUESTS.test(node.text)) ||
  (ts.isPropertyAccessExpression(node) && /^(req|request)$/.test(node.name.text));

/** Names of functions that check or clean a value. */
const CHECKS = /valid|allow|safe|sanit|check|verify|assert|escape|encode|purify|schema|parse/i;
const COMPARISONS = new Set([
  "has",
  "includes",
  "startsWith",
  "endsWith",
  "test",
  "match",
  "indexOf",
  "hasOwn",
  "every",
  // `path.relative(root, file)`, to see whether the result starts with `..`.
  "relative",
]);

/**
 * Whether the function looks at a variable before using it: a list of allowed values, a comparison of its start, a
 * function with a name such as `isAllowed`. What the check does is not read: the code gets the benefit of the doubt.
 */
function isChecked(name: ts.Identifier): boolean {
  const scope = ts.findAncestor(name, ts.isFunctionLike) ?? name.getSourceFile();
  const isName = (node: ts.Node) => ts.isIdentifier(node) && node.text === name.text;

  return containsNode(scope, (node) => {
    if (!ts.isCallExpression(node)) {
      return ts.isSwitchStatement(node) && containsNode(node.expression, isName);
    }

    const called = simpleName(node.expression) ?? "";
    const isGiven = node.arguments.some((arg) => containsNode(arg, isName));
    const isAsked = ts.isPropertyAccessExpression(node.expression) && containsNode(node.expression.expression, isName);

    return ((CHECKS.test(called) || COMPARISONS.has(called)) && isGiven) || (COMPARISONS.has(called) && isAsked);
  });
}

function isNestParameter(declaration: ts.ParameterDeclaration): boolean {
  return (ts.getDecorators(declaration) ?? []).some(({ expression }) => {
    const callee = ts.isCallExpression(expression) ? expression.expression : expression;

    return DECORATORS.has(simpleName(callee) ?? "");
  });
}

/** Whether a variable holds something of the request that nothing checked. */
function isTaintedName(name: ts.Identifier, ctx: RuleContext, depth: number): boolean {
  const declaration = depth > MAX_DEPTH ? undefined : bindingOf(name, ctx);

  if (!declaration || declaration.getSourceFile() !== ctx.sf || isChecked(name)) {
    return false;
  }

  if (ts.isParameter(declaration)) {
    return isNestParameter(declaration);
  }

  if (ts.isBindingElement(declaration)) {
    return isTaintedPattern(declaration, ctx, depth);
  }

  return (
    ts.isVariableDeclaration(declaration) &&
    definitionsOf(declaration, ctx).some(({ value }) => isFromRequest(value, ctx, depth + 1))
  );
}

/** `const { url } = req.query`, `const { query: { url } } = req` and `({ query }, res) => …`. */
function isTaintedPattern(element: ts.BindingElement, ctx: RuleContext, depth: number): boolean {
  const holder = element.parent.parent;
  const field = (element.propertyName ?? element.name).getText(ctx.sf);

  if (ts.isBindingElement(holder)) {
    return isTaintedPattern(holder, ctx, depth);
  }

  const source = ts.isVariableDeclaration(holder) ? holder.initializer : undefined;

  return (
    source !== undefined &&
    (isFromRequest(source, ctx, depth + 1) || (isRequestObject(bare(source)) && FIELDS.has(field)))
  );
}

/** The parts of an expression that go in its value: both sides of a sum, the object a method reads, what is converted. */
function partsOf(e: ts.Expression): ts.Expression[] {
  if (ts.isPropertyAccessExpression(e)) {
    return e.name.text === "length" ? [] : [e.expression];
  }

  if (ts.isElementAccessExpression(e)) {
    return [e.expression];
  }

  if (ts.isTemplateExpression(e)) {
    return e.templateSpans.map((span) => span.expression);
  }

  if (ts.isConditionalExpression(e)) {
    return [e.whenTrue, e.whenFalse];
  }

  return partsOfOperation(e);
}

function partsOfOperation(e: ts.Expression): ts.Expression[] {
  if (ts.isBinaryExpression(e)) {
    return JOINS.has(e.operatorToken.kind) ? [e.left, e.right] : [];
  }

  return ts.isCallExpression(e) || ts.isNewExpression(e) ? partsOfCall(e) : [];
}

const JOINS = new Set([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.PlusToken]);

function partsOfCall(e: ts.CallExpression | ts.NewExpression): ts.Expression[] {
  const call = methodCall(e);
  const kept = call && KEEPS.has(call.name) ? [call.object] : [];
  const converted = CONVERTS.has(simpleName(e.expression) ?? "") ? (e.arguments ?? []) : [];

  return [...kept, ...converted];
}

/** Whether a value is, or is made with, something the client wrote in the request and nothing checked. */
export function isFromRequest(node: ts.Expression, ctx: RuleContext, depth = 0): boolean {
  const e = bare(node);

  if (ts.isIdentifier(e)) {
    return isTaintedName(e, ctx, depth);
  }

  return isSource(e) || partsOf(e).some((part) => isFromRequest(part, ctx, depth));
}

/** What a value is made of, from left to right: the texts that never change and the expressions between them. */
function piecesOf(node: ts.Expression, ctx: RuleContext): (string | ts.Expression)[] {
  const e = bare(node);
  const whole = constantStringValue(e, ctx);

  if (whole !== undefined) {
    return [whole];
  }

  if (isConcatenation(e)) {
    return [...piecesOf(e.left, ctx), ...piecesOf(e.right, ctx)];
  }

  if (ts.isTemplateExpression(e)) {
    return [e.head.text, ...e.templateSpans.flatMap((span) => [...piecesOf(span.expression, ctx), span.literal.text])];
  }

  const first = ts.isIdentifier(e) ? onlyValue(e, ctx) : convertedBy(e);

  return first && first !== e ? piecesOf(first, ctx) : [e];
}

/** The text a value always starts with: `https://a.example/` of `"https://a.example/" + id`. */
export function startOf(node: ts.Expression, ctx: RuleContext): string {
  let start = "";

  for (const piece of piecesOf(node, ctx)) {
    if (typeof piece !== "string") {
      break;
    }

    start += piece;
  }

  return start;
}

/** Whether the request can decide the site of an address, and not only what comes after a fixed one. */
export function choosesSite(address: ts.Expression, ctx: RuleContext): boolean {
  const first = piecesOf(address, ctx).find((piece) => typeof piece !== "string");

  return (
    first !== undefined &&
    typeof first !== "string" &&
    isFromRequest(address, ctx) &&
    isFromRequest(first, ctx) &&
    !WebAddress.fixesSite(startOf(address, ctx))
  );
}

/** The value of a variable that has only one. */
function onlyValue(e: ts.Identifier, ctx: RuleContext): ts.Expression | undefined {
  const declaration = bindingOf(e, ctx);
  const definitions = declaration && ts.isVariableDeclaration(declaration) ? definitionsOf(declaration, ctx) : [];
  const [only] = definitions;

  // A variable that refers to itself (`a = a + b`) has more than one value, and never a start.
  return only && definitions.length === 1 && !containsNode(only.value, (n) => ts.isIdentifier(n) && n.text === e.text)
    ? only.value
    : undefined;
}

/** What `new URL(…)` and `String(…)` make their value from. */
function convertedBy(e: ts.Expression): ts.Expression | undefined {
  const converts = ts.isNewExpression(e) || (ts.isCallExpression(e) && simpleName(e.expression) === "String");

  return converts ? e.arguments?.[0] : undefined;
}
