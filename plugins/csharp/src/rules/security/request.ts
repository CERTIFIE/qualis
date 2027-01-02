// What comes from an HTTP request, and how far it goes in a method.
import type { Node } from "web-tree-sitter";
import { WebAddress } from "@qualis/plugin-api";
import type { RuleContext } from "../../rule.js";
import { childrenOf, contains, isFunction, namedChildrenOf, operatorOf, sameNode, walk } from "../../syntax.js";
import { args, invocation, literalText, simpleName, unwrap } from "../expressions.js";
import { codeOf } from "../values.js";

/** The parts of `HttpRequest` that the client writes. */
const FIELDS = new Set(
  "Query Form Headers Cookies RouteValues QueryString Path Body BodyReader Host PathBase Params Url RawUrl".split(" "),
);

/** Methods that give the value they are called on, or a part of it. */
const KEEPS = new Set(
  (
    "ToString Trim TrimStart TrimEnd ToLower ToLowerInvariant ToUpper ToUpperInvariant Substring Split Concat " +
    "First FirstOrDefault Single Last GetValueOrDefault"
  ).split(" "),
);
/** Methods and types that give back what they receive in another form. */
const CONVERTS = new Set(
  (
    "Uri UriBuilder Combine Join Concat Format GetFullPath UnescapeDataString UrlDecode HtmlDecode GetBytes " +
    "GetString HttpRequestMessage"
  ).split(" "),
);

/** How many variables deep a value is followed. */
const MAX_DEPTH = 5;

/** An expression without the parentheses, the casts, the `!` and the `await` around it. */
export function bare(node: Node): Node {
  const e = unwrap(node);
  const isForgiven = e.type === "postfix_unary_expression" && e.text.endsWith("!");

  if (e.type === "cast_expression") {
    return bare(e.childForFieldName("value") ?? e);
  }

  const [inner] = isForgiven || e.type === "await_expression" || e.type === "as_expression" ? namedChildrenOf(e) : [];

  return inner ? bare(inner) : e;
}

/** The object and the name of `a.B` and of `a?.B`. */
export function memberOf(node: Node): { object: Node; name: string } | undefined {
  if (node.type === "member_access_expression") {
    const object = node.childForFieldName("expression");

    return object ? { object, name: simpleName(node) ?? "" } : undefined;
  }

  const [object, binding] = node.type === "conditional_access_expression" ? namedChildrenOf(node) : [];

  return object && binding?.type === "member_binding_expression"
    ? { object, name: simpleName(binding.childForFieldName("name")) ?? "" }
    : undefined;
}

/** The last name of an expression: `Url` of `model.Url` and of `model?.Url`. */
export const nameOf = (node: Node): string => memberOf(node)?.name ?? simpleName(node) ?? "";

/** The attributes of a declaration, by name, without the `Attribute` at the end. */
export const attributesOf = (declaration: Node): Node[] =>
  childrenOf(declaration)
    .filter((c) => c.type === "attribute_list")
    .flatMap(namedChildrenOf)
    .filter((c) => c.type === "attribute");

export const attributeName = (attribute: Node) =>
  (simpleName(attribute.childForFieldName("name")) ?? "").replace(/Attribute$/, "");

const VERBS = /^Map(Get|Post|Put|Delete|Patch|Methods|Fallback)?$/;

/** `app.MapGet("/a", (string url) => …)`: the handler of a minimal API. */
function isEndpoint(fn: Node): boolean {
  const call = fn.parent?.type === "argument" ? fn.parent.parent?.parent : undefined;

  return fn.type === "lambda_expression" && call?.type === "invocation_expression" && VERBS.test(nameOfCall(call));
}

const nameOfCall = (call: Node) => invocation(call).name ?? "";

/** The name of a class and of the types it extends. */
function namesOfClass(declaration: Node): string[] {
  const bases = childrenOf(declaration).find((c) => c.type === "base_list");

  return [declaration.childForFieldName("name") ?? undefined, ...namedChildrenOf(bases)].map(
    (n) => simpleName(n) ?? "",
  );
}

/** The class a method is in. */
export const classOf = (method: Node): Node | undefined =>
  method.parent?.parent?.type === "class_declaration" ? method.parent.parent : undefined;

/** A public method of a controller or a handler of a Razor page, which a request calls. */
export function isAction(method: Node): boolean {
  const owner = classOf(method);
  const isPublic = childrenOf(method).some((c) => c.type === "modifier" && c.text === "public");

  if (method.type !== "method_declaration" || !owner || !isPublic) {
    return false;
  }

  const names = namesOfClass(owner);

  if (names.some((name) => /Controller(Base)?$/.test(name))) {
    return !attributesOf(method).some((a) => attributeName(a) === "NonAction");
  }

  return names.includes("PageModel") && /^On(Get|Post|Put|Delete)/.test(method.childForFieldName("name")?.text ?? "");
}

/** Types whose values cannot hold what an attacker writes, or that the framework gives. */
const HARMLESS =
  /^(u?int|u?long|u?short|s?byte|bool|float|double|decimal|char|Guid|Date\w*|Time\w*|CancellationToken|Http\w+|Claims\w+|I(?!FormFile|FormCollection|Enumerable|List|Collection)[A-Z]\w*|\w+(Service|Context|Client|Factory|Manager|Options|Settings|Configuration|Repository|Store|Cache))$/;

/** What a handler receives in a minimal API besides texts: services and bodies are told apart by their names. */
const BODY = /(Request|Model|Dto|Input|Command|Form|File|Query|Body)$|^(string|Uri|StringValues)$/i;

/** Whether the client decides the value of a parameter. */
function isGivenByClient(parameter: Node, fn: Node): boolean {
  const [name = ""] = (parameter.childForFieldName("type")?.text ?? "").split("<", 1);
  const type = name.replaceAll(/[?[\]]/g, "");
  const names = attributesOf(parameter).map(attributeName);

  if (HARMLESS.test(type) || names.some((n) => n.endsWith("Services"))) {
    return false;
  }

  return isAction(fn) || (isEndpoint(fn) && (names.some((n) => n.startsWith("From")) || BODY.test(type)));
}

/** Whether a file declares a name with a type: `HttpClient h`, `h = new HttpClient()`. */
export function isDeclaredAs(name: Node, type: string): boolean {
  const e = bare(name);

  if (e.type !== "identifier") {
    return false;
  }

  return new RegExp(String.raw`\b${type}(<[\w.]+>)?\??\s+${e.text}\b|\b${e.text}\s*=\s*new\s+${type}\b`).test(
    e.tree.rootNode.text,
  );
}

/** The functions a node is in, from the nearest. */
export function functionsAround(node: Node): Node[] {
  const found: Node[] = [];

  for (let n = node.parent; n; n = n.parent) {
    if (isFunction(n)) {
      found.push(n);
    }
  }

  return found;
}

/** The whole method, or the whole file for the statements written outside of one. */
export const scopeOf = (node: Node, ctx: RuleContext): Node => functionsAround(node).at(-1) ?? ctx.root;

/** The values a variable gets inside some code. */
export function valuesOf(name: string, scope: Node): Node[] {
  const values: Node[] = [];

  walk(scope, (node) => {
    const isDeclared = node.type === "variable_declarator" && node.childForFieldName("name")?.text === name;
    const isAssigned = node.type === "assignment_expression" && node.childForFieldName("left")?.text === name;
    const value = isAssigned ? node.childForFieldName("right") : isDeclared && namedChildrenOf(node).at(-1);

    if (value && !sameNode(node.childForFieldName("name"), value)) {
      values.push(value);
    }
  });

  return values;
}

/** Names of methods that check or clean a value. */
const CHECKS = /valid|allow|safe|sanit|check|verify|assert|escape|encode|purify|schema|parse|^IsLocalUrl$/i;
const COMPARISONS = /^(Contains(Key|Value)?|StartsWith|EndsWith|Equals|IsMatch|Match|IndexOf|TryGetValue|Any|All)$/;

/**
 * Whether the method looks at a value before using it: a list of allowed ones, a comparison of its start, a method with
 * a name such as `IsAllowed`. What the check does is not read: the code gets the benefit of the doubt.
 */
function isChecked(value: Node, ctx: RuleContext): boolean {
  const code = codeOf(value);
  const isValue = (node: Node) => node.type === value.type && codeOf(node) === code;

  return contains(scopeOf(value, ctx), (node) => {
    if (node.type === "switch_statement" || node.type === "switch_expression") {
      return contains(namedChildrenOf(node)[0] ?? node, isValue);
    }

    // `Regex.IsMatch(text, pattern)` does not check the pattern it is given.
    if (node.type !== "invocation_expression" || contains(node, (n) => sameNode(n, value))) {
      return false;
    }

    const { receiver, name = "" } = invocation(node);
    const isGiven = args(node).some((arg) => contains(arg, isValue));
    const isAsked = receiver !== null && contains(receiver, isValue);

    return ((CHECKS.test(name) || COMPARISONS.test(name)) && isGiven) || (COMPARISONS.test(name) && isAsked);
  });
}

const isRequest = (node: Node) => /^(Request|request|req)$/.test(nameOf(bare(node)));

/** `Request.Query`, `context.Request.Form`. */
function isSource(node: Node): boolean {
  const member = memberOf(node);

  return member !== undefined && FIELDS.has(member.name) && isRequest(member.object);
}

/** Members of a body that are numbers in most programs. */
const NUMERIC = /(Id|Count|Number|Index|Size|Length|Year|Page|Amount|Quantity)$/;

/** Whether a variable holds something of the request that nothing checked. */
function isTaintedName(name: Node, ctx: RuleContext, depth: number): boolean {
  if (depth > MAX_DEPTH || isChecked(name, ctx)) {
    return false;
  }

  for (const fn of functionsAround(name)) {
    const parameter = namedChildrenOf(fn.childForFieldName("parameters")).find(
      (p) => p.childForFieldName("name")?.text === name.text,
    );

    if (parameter) {
      return isGivenByClient(parameter, fn);
    }

    const values = valuesOf(name.text, fn);

    if (values.length > 0) {
      return values.some((value) => isFromRequest(value, ctx, depth + 1));
    }
  }

  return false;
}

/** The parts of an expression that go in its value: both sides of a sum, the object a method reads, what is converted. */
function partsOf(e: Node): Node[] {
  switch (e.type) {
    case "binary_expression":
      return ["+", "??"].includes(operatorOf(e) ?? "") ? namedChildrenOf(e).slice(0, 2) : [];
    case "interpolated_string_expression":
      return namedChildrenOf(e)
        .filter((c) => c.type === "interpolation")
        .flatMap((c) => namedChildrenOf(c).filter((part) => part.type !== "interpolation_brace"));
    case "conditional_expression":
      return namedChildrenOf(e).slice(1);
    case "element_access_expression":
      return namedChildrenOf(e).slice(0, 1);
    case "object_creation_expression":
      return CONVERTS.has(nameOf(e.childForFieldName("type") ?? e)) ? args(e) : [];
    case "invocation_expression":
      return partsOfCall(e);
    default:
      return [];
  }
}

function partsOfCall(call: Node): Node[] {
  const fn = call.childForFieldName("function");
  const member = fn ? memberOf(fn) : undefined;
  const kept = member && KEEPS.has(member.name) ? [member.object] : [];

  return [...kept, ...(member && CONVERTS.has(member.name) ? args(call) : [])];
}

/** Whether a value is, or is made with, something the client wrote in the request and nothing checked. */
export function isFromRequest(node: Node, ctx: RuleContext, depth = 0): boolean {
  const e = bare(node);

  if (e.type === "identifier") {
    return isTaintedName(e, ctx, depth);
  }

  const member = memberOf(e);

  if (member) {
    const isText = !NUMERIC.test(member.name);

    return isSource(e) || (isText && isFromRequest(member.object, ctx, depth) && !isChecked(e, ctx));
  }

  return partsOf(e).some((part) => isFromRequest(part, ctx, depth));
}

/** The text of a literal, or of the constant or the variable that has only that value. */
export function textOf(node: Node, ctx: RuleContext): string | undefined {
  const e = bare(node);
  const [only, ...others] = e.type === "identifier" ? valuesOf(e.text, ctx.root) : [];

  return literalText(only && others.length === 0 ? only : e);
}

/** The pieces of an interpolated text: what is written, and the expressions in the braces. */
const interpolated = (text: Node): (string | Node)[] =>
  namedChildrenOf(text).flatMap((part): (string | Node)[] => {
    if (part.type === "interpolation") {
      return namedChildrenOf(part).slice(1, 2);
    }

    return part.type === "string_content" ? [part.text] : [];
  });

/** What a value is made of, from left to right: the texts that never change and the expressions between them. */
function piecesOf(node: Node, ctx: RuleContext, depth = 0): (string | Node)[] {
  const e = bare(node);
  const whole = textOf(e, ctx);

  if (whole !== undefined) {
    return [whole];
  }

  if (e.type === "binary_expression" && operatorOf(e) === "+") {
    return partsOf(e).flatMap((side) => piecesOf(side, ctx, depth));
  }

  if (e.type === "interpolated_string_expression") {
    return interpolated(e).flatMap((part) => (typeof part === "string" ? [part] : piecesOf(part, ctx, depth)));
  }

  const first = depth > MAX_DEPTH ? undefined : beginningOf(e, ctx);

  return first ? piecesOf(first, ctx, depth + 1) : [e];
}

/** What a value starts with: the only value of a variable, what `new Uri(…)` receives. */
function beginningOf(e: Node, ctx: RuleContext): Node | undefined {
  if (e.type === "object_creation_expression") {
    return /^Uri(Builder)?$/.test(nameOf(e.childForFieldName("type") ?? e)) ? args(e)[0] : undefined;
  }

  const values = e.type === "identifier" ? valuesOf(e.text, scopeOf(e, ctx)) : [];

  return values.length === 1 ? values[0] : undefined;
}

/** The text a value always starts with: `https://a.example/` of `"https://a.example/" + id`. */
export function startOf(node: Node, ctx: RuleContext): string {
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
export function choosesSite(address: Node, ctx: RuleContext): boolean {
  const first = piecesOf(address, ctx).find((piece) => typeof piece !== "string");

  return (
    first !== undefined &&
    typeof first !== "string" &&
    isFromRequest(address, ctx) &&
    isFromRequest(first, ctx) &&
    !WebAddress.fixesSite(startOf(address, ctx))
  );
}

/** Whether some code runs only in some cases. */
export function isInCondition(node: Node): boolean {
  for (let n = node.parent; n; n = n.parent) {
    if (n.type === "if_statement") {
      return true;
    }
  }

  return false;
}
