// What the options of the middleware Helmet make of the headers of the answers.
import ts from "typescript";
import { HttpHeaders, type HeaderProblems } from "@qualis/plugin-api";
import { skipParens } from "../../syntax.js";
import { knownString } from "../callees.js";
import type { RuleContext } from "../context.js";
import { propertyNameText } from "../expressions.js";
import { methodCall } from "../values.js";
import { isFalse, numberOf, objectOf, optionOf } from "./options.js";
import { bare } from "./request.js";

/** Something wrong in the code that sets a header, and where. */
export interface HeaderFinding {
  node: ts.Node;
  problems: HeaderProblems;
}

const MODULES = new Set(["helmet", "@fastify/helmet", "fastify-helmet", "koa-helmet"]);

/** The header each option of Helmet sets. */
const HEADERS: Readonly<Record<string, string>> = {
  contentSecurityPolicy: "Content-Security-Policy",
  strictTransportSecurity: "Strict-Transport-Security",
  hsts: "Strict-Transport-Security",
  xFrameOptions: "X-Frame-Options",
  frameguard: "X-Frame-Options",
  xContentTypeOptions: "X-Content-Type-Options",
  noSniff: "X-Content-Type-Options",
  referrerPolicy: "Referrer-Policy",
};

/** The options without which Express keeps saying that it is Express. */
const SIGNATURE = new Set(["xPoweredBy", "hidePoweredBy"]);

/** A number written in the code, also as a product: `60 * 60 * 24`. */
export function computed(node: ts.Expression | undefined): number | undefined {
  const e = node && skipParens(node);

  if (e && ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AsteriskToken) {
    const [left, right] = [computed(e.left), computed(e.right)];

    return left === undefined || right === undefined ? undefined : left * right;
  }

  return numberOf(e);
}

/** The sources of a directive that are written in the code. */
function sourcesOf(value: ts.Expression, ctx: RuleContext): string {
  const e = bare(value);
  const sources = ts.isArrayLiteralExpression(e) ? [...e.elements] : [e];

  // A source the code works out can be a nonce: then 'unsafe-inline' is there for the old browsers.
  return sources
    .map((source) => knownString(source, ctx) ?? (ts.isArrowFunction(source) ? "'nonce-computed'" : ""))
    .join(" ");
}

/** The policy that `{ directives: { scriptSrc: ["'self'"] } }` sends. */
function policyOf(options: ts.ObjectLiteralExpression, ctx: RuleContext): string {
  const directives = objectOf(optionOf(options, "directives"), ctx)?.properties.filter(ts.isPropertyAssignment);

  return (directives ?? [])
    .map(({ name, initializer }) => {
      const directive = (propertyNameText(name) ?? "").replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

      return `${directive} ${sourcesOf(initializer, ctx)}`;
    })
    .join("; ");
}

/** The value an option gives to its header; undefined when it is the one of Helmet, or is not known. */
function valueOf(header: string, given: ts.Expression | undefined, ctx: RuleContext): string | undefined {
  const options = objectOf(given, ctx);

  if (!options) {
    return undefined;
  }

  if (header === "Content-Security-Policy") {
    return policyOf(options, ctx);
  }

  if (header === "Strict-Transport-Security") {
    const seconds = computed(optionOf(options, "maxAge"));

    return seconds === undefined ? undefined : `max-age=${seconds}`;
  }

  const policy = header === "Referrer-Policy" ? optionOf(options, "policy") : undefined;

  return policy && sourcesOf(policy, ctx).replaceAll(" ", ",");
}

/** What one option of Helmet does to its header. */
function optionFinding(
  option: ts.PropertyAssignment,
  options: ts.ObjectLiteralExpression,
  ctx: RuleContext,
): HeaderFinding | undefined {
  const name = propertyNameText(option.name) ?? "";
  const header = Object.hasOwn(HEADERS, name) ? HEADERS[name] : undefined;
  const isOff = isFalse(bare(option.initializer));

  if (SIGNATURE.has(name) && isOff) {
    return { node: option, problems: HttpHeaders.written("X-Powered-By", "Express") };
  }

  // The policy of Helmet has its own `frame-ancestors`, so that the old header can go while the policy stays.
  const isSpare = header === "X-Frame-Options" && !isFalse(optionOf(options, "contentSecurityPolicy"));

  if (header === undefined || (isOff && isSpare)) {
    return undefined;
  }

  const value = isOff ? undefined : valueOf(header, option.initializer, ctx);

  if (!isOff && value === undefined) {
    return undefined;
  }

  return {
    node: option,
    problems: value === undefined ? HttpHeaders.removed(header) : HttpHeaders.written(header, value),
  };
}

const isHelmet = (node: ts.Expression, ctx: RuleContext) => {
  const e = bare(node);

  return ts.isIdentifier(e) && MODULES.has(ctx.imports.get(e.text)?.module ?? "");
};

/** `helmet({ … })`, `app.register(helmet, { … })` and `helmet.hsts({ … })`. */
export function helmetFindings(call: ts.CallExpression, ctx: RuleContext): HeaderFinding[] {
  const method = methodCall(call);
  const [first, second] = call.arguments;

  if (method && isHelmet(method.object, ctx)) {
    const header = Object.hasOwn(HEADERS, method.name) ? HEADERS[method.name] : undefined;
    const value = header === undefined ? undefined : valueOf(header, first, ctx);

    return header === undefined || value === undefined
      ? []
      : [{ node: call, problems: HttpHeaders.written(header, value) }];
  }

  const isRegistered = method?.name === "register" && first !== undefined && isHelmet(first, ctx);
  const given = isRegistered ? second : first;
  const options = isRegistered || isHelmet(call.expression, ctx) ? objectOf(given, ctx) : undefined;

  return options
    ? options.properties.filter(ts.isPropertyAssignment).flatMap((option) => optionFinding(option, options, ctx) ?? [])
    : [];
}
